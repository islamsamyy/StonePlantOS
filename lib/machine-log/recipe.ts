import type { RecipeComparisonSummary, RecipeStepAdherenceStatus, RecipeStepComparisonRow, RecipeStepInputRow } from "./types";
import { getChannelByPattern } from "./shared";
import { computeSteadyActiveLineSpeed, extractTimePart } from "./stops";

export function comparePlannedVsActualRecipe(
  rawSteps: RecipeStepInputRow[],
  points: Array<{
    ts: string;
    epochSec?: number;
    channels: Record<string, number>;
  }>
): RecipeComparisonSummary {
  const validSteps = [...rawSteps]
    .filter(
      (s) =>
        s.step_no !== null &&
        s.step_no !== undefined &&
        s.step_no > 0 &&
        !(
          s.step_no > 1 &&
          (s.feed_pos_mm ?? 0) === 0 &&
          (s.feed_vel_mm_min ?? 0) === 0
        )
    )
    .sort((a, b) => (a.step_no ?? 0) - (b.step_no ?? 0));

  if (validSteps.length === 0) {
    return {
      steps: [],
      active_steps_planned: 0,
      steps_reached: 0,
      steps_completed: 0,
      steps_matched: 0,
      steps_deviated: 0,
      adherence_pct: null,
      planned_end_pos_mm: 0,
      actual_max_cut_pos_mm: null,
      actual_start_abs_pos_mm: null,
      actual_end_abs_pos_mm: null,
      planned_total_time_min: 0,
      actual_active_time_min: 0,
      actual_stop_time_min: 0,
      actual_elapsed_time_min: 0,
    };
  }

  // Extract timestamps, cutting positions, and abs positions from telemetry points
  const epochSecs: number[] = [];
  let dayOffset = 0;
  let prevTodSec: number | null = null;

  for (const pt of points) {
    if (typeof pt.epochSec === "number" && Number.isFinite(pt.epochSec)) {
      epochSecs.push(pt.epochSec);
      continue;
    }
    if (pt.ts.includes("T")) {
      const ms = Date.parse(pt.ts.endsWith("Z") ? pt.ts : `${pt.ts}Z`);
      epochSecs.push(Number.isFinite(ms) ? Math.floor(ms / 1000) : 0);
    } else {
      const [hh, mm, ss] = pt.ts.split(":").map((n) => Number(n) || 0);
      const tod = hh * 3600 + mm * 60 + ss;
      if (prevTodSec !== null && tod < prevTodSec - 3600) {
        dayOffset += 1;
      }
      prevTodSec = tod;
      epochSecs.push(dayOffset * 86400 + tod);
    }
  }

  const diffs: number[] = [];
  for (let i = 1; i < epochSecs.length; i++) {
    const d = epochSecs[i] - epochSecs[i - 1];
    if (d > 0) diffs.push(d);
  }
  const sortedDiffs = [...diffs].sort((a, b) => a - b);
  const medianSec =
    sortedDiffs.length > 0
      ? sortedDiffs[Math.floor(sortedDiffs.length / 2)]
      : 60;

  const firstStepPos = validSteps[0].feed_pos_mm ?? 0;
  let initialAbsPos: number | null = null;
  for (const pt of points) {
    const absRes = getChannelByPattern(pt.channels, /^feed abs pos/i);
    if (absRes.found) {
      initialAbsPos = absRes.value;
      break;
    }
  }

  interface EnrichedTelemPoint {
    idx: number;
    ts: string;
    dtMin: number;
    cutPosMm: number | null;
    absPosMm: number | null;
    feedVel: number | null;
    lineVel: number | null;
    forLen: number | null;
    backLen: number | null;
    tenA1: number | null;
    tenA2: number | null;
    state: "cutting" | "stopped" | "retracting";
  }

  const enriched: EnrichedTelemPoint[] = [];
  let globalMinCutPos: number | null = null;
  let globalMaxCutPos: number | null = null;
  let globalMaxCutIdx = points.length - 1;
  let startAbsPos: number | null = null;
  let endAbsPos: number | null = null;

  for (let i = 0; i < points.length; i++) {
    const pt = points[i];
    let dtSec = 0;
    if (i < points.length - 1) {
      const rawDiff = epochSecs[i + 1] - epochSecs[i];
      dtSec =
        rawDiff > 0 && rawDiff <= Math.max(300, medianSec * 5)
          ? rawDiff
          : medianSec;
    } else {
      dtSec = points.length > 2 && medianSec >= 30 ? medianSec : 0;
    }

    const cutRes = getChannelByPattern(pt.channels, /^feed cutting pos/i);
    const absRes = getChannelByPattern(pt.channels, /^feed abs pos/i);
    const feedVelRes = getChannelByPattern(
      pt.channels,
      /^feed (?:actual )?vel/i
    );
    const lineVelRes = getChannelByPattern(
      pt.channels,
      /^line (?:actual )?vel/i
    );
    const forRes = getChannelByPattern(pt.channels, /^forw[oa]rd length/i);
    const backRes = getChannelByPattern(pt.channels, /^backw[oa]rd length/i);
    const tenA1Res = getChannelByPattern(pt.channels, /^tension a1/i);
    const tenA2Res = getChannelByPattern(pt.channels, /^tension a2/i);

    const absPosMm = absRes.found ? absRes.value : null;
    const cutPosMm = cutRes.found
      ? cutRes.value
      : absPosMm !== null && initialAbsPos !== null
        ? absPosMm - initialAbsPos + firstStepPos
        : null;

    if (absPosMm !== null) {
      if (startAbsPos === null) startAbsPos = absPosMm;
      endAbsPos = absPosMm;
    }

    let state: "cutting" | "stopped" | "retracting" = "cutting";
    if (feedVelRes.found && feedVelRes.value < -0.005) {
      state = "retracting";
    } else if (
      (feedVelRes.found && Math.abs(feedVelRes.value) <= 0.005) ||
      (lineVelRes.found && Math.abs(lineVelRes.value) <= 0.05)
    ) {
      state = "stopped";
    }

    if (cutPosMm !== null && state !== "retracting") {
      if (globalMinCutPos === null || cutPosMm < globalMinCutPos) {
        globalMinCutPos = cutPosMm;
      }
      if (globalMaxCutPos === null || cutPosMm >= globalMaxCutPos - 0.5) {
        if (globalMaxCutPos === null || cutPosMm > globalMaxCutPos) {
          globalMaxCutPos = cutPosMm;
        }
        globalMaxCutIdx = i;
      }
    }

    enriched.push({
      idx: i,
      ts: pt.ts,
      dtMin: dtSec / 60,
      cutPosMm,
      absPosMm,
      feedVel: feedVelRes.found ? feedVelRes.value : null,
      lineVel: lineVelRes.found ? Math.abs(lineVelRes.value) : null,
      forLen: forRes.found ? forRes.value : null,
      backLen: backRes.found ? backRes.value : null,
      tenA1: tenA1Res.found ? tenA1Res.value : null,
      tenA2: tenA2Res.found ? tenA2Res.value : null,
      state,
    });
  }

  // Forward-cutting points (excluding end-of-job retraction phase after max depth)
  const forwardPoints = enriched.filter(
    (p) => p.idx <= globalMaxCutIdx && p.state !== "retracting"
  );

  const comparisonRows: RecipeStepComparisonRow[] = [];
  let activeStepsPlanned = 0;
  let stepsReached = 0;
  let stepsCompleted = 0;
  let stepsMatched = 0;
  let stepsDeviated = 0;
  let plannedTotalTimeMin = 0;

  for (let sIdx = 0; sIdx < validSteps.length; sIdx++) {
    const st = validSteps[sIdx];
    const stepNo = st.step_no ?? sIdx + 1;
    const targetPos = st.feed_pos_mm ?? 0;
    const prevStep = sIdx > 0 ? validSteps[sIdx - 1] : null;
    const prevPos = prevStep ? (prevStep.feed_pos_mm ?? 0) : targetPos;
    const plannedSpan = Math.max(0, targetPos - prevPos);

    const plannedFeedVel = st.feed_vel_mm_min ?? 0;
    const prevFeedVel = prevStep ? (prevStep.feed_vel_mm_min ?? plannedFeedVel) : plannedFeedVel;
    const plannedRampVel =
      Math.round(((prevFeedVel + plannedFeedVel) / 2) * 10000) / 10000;
    const plannedLineVel = st.line_vel_m_s ?? 0;
    const plannedForLen = st.for_length_m ?? 0;
    const plannedBackLen = st.back_length_m ?? 0;
    const plannedTenA1 = st.a1_tension_n ?? null;
    const plannedTenA2 = st.a2_tension_n ?? null;

    const rawPlannedTime =
      st.machine_cost_time_min ??
      st.cost_time_min ??
      st.recorded_cost_time_min ??
      (plannedSpan > 0 && plannedRampVel > 0
        ? plannedSpan / plannedRampVel
        : 0);
    const plannedTimeMin = Math.round(rawPlannedTime * 100) / 100;

    // Step 1 (baseline starting position at 0 mm)
    if (sIdx === 0 && plannedSpan === 0) {
      const firstPt = forwardPoints[0] ?? null;
      comparisonRows.push({
        step_no: stepNo,
        planned_start_pos_mm: targetPos,
        planned_end_pos_mm: targetPos,
        planned_span_mm: 0,
        actual_cut_start_mm:
          firstPt?.cutPosMm != null
            ? Math.round(firstPt.cutPosMm * 100) / 100
            : null,
        actual_cut_end_mm:
          firstPt?.cutPosMm != null
            ? Math.round(firstPt.cutPosMm * 100) / 100
            : null,
        actual_abs_start_mm:
          firstPt?.absPosMm != null
            ? Math.round(firstPt.absPosMm * 100) / 100
            : null,
        actual_abs_end_mm:
          firstPt?.absPosMm != null
            ? Math.round(firstPt.absPosMm * 100) / 100
            : null,
        actual_span_mm: 0,
        completion_pct: firstPt ? 100 : 0,
        entered_at: firstPt ? extractTimePart(firstPt.ts) : null,
        exited_at: firstPt ? extractTimePart(firstPt.ts) : null,
        planned_feed_vel_mm_min: plannedFeedVel,
        planned_ramp_feed_vel_mm_min: plannedRampVel,
        actual_feed_vel_mm_min:
          firstPt?.feedVel != null && firstPt.feedVel > 0
            ? Math.round(firstPt.feedVel * 1000) / 1000
            : null,
        feed_vel_diff_pct: null,
        planned_line_vel_m_s: plannedLineVel,
        actual_line_vel_m_s:
          firstPt?.lineVel != null && firstPt.lineVel > 0
            ? Math.round(firstPt.lineVel * 100) / 100
            : null,
        planned_for_length_m: plannedForLen,
        planned_back_length_m: plannedBackLen,
        actual_for_length_m: firstPt?.forLen ?? null,
        actual_back_length_m: firstPt?.backLen ?? null,
        planned_a1_tension_n: plannedTenA1,
        planned_a2_tension_n: plannedTenA2,
        actual_a1_tension_n:
          firstPt?.tenA1 != null ? Math.round(firstPt.tenA1 * 10) / 10 : null,
        actual_a2_tension_n:
          firstPt?.tenA2 != null ? Math.round(firstPt.tenA2 * 10) / 10 : null,
        planned_time_min: 0,
        actual_active_time_min: 0,
        actual_stop_time_min: 0,
        actual_elapsed_time_min: 0,
        time_diff_min: 0,
        status: "baseline",
        deviation_notes: [],
      });
      continue;
    }

    activeStepsPlanned++;
    plannedTotalTimeMin += plannedTimeMin;

    const isFirstActiveStep = sIdx === 1 || prevPos === 0;
    const isLastActiveStep = sIdx === validSteps.length - 1;

    const stepPts = forwardPoints.filter((p) => {
      if (p.cutPosMm === null) return false;
      const lowerOk = isFirstActiveStep
        ? p.cutPosMm >= prevPos - 1
        : p.cutPosMm > prevPos;
      const upperOk = isLastActiveStep
        ? p.cutPosMm <= targetPos + 10
        : p.cutPosMm <= targetPos;
      return lowerOk && upperOk;
    });

    if (stepPts.length === 0) {
      // Check if telemetry passed completely across this step window without landing inside it
      const passedThrough =
        globalMinCutPos !== null &&
        globalMaxCutPos !== null &&
        globalMinCutPos <= prevPos &&
        globalMaxCutPos >= targetPos;

      if (!passedThrough) {
        comparisonRows.push({
          step_no: stepNo,
          planned_start_pos_mm: prevPos,
          planned_end_pos_mm: targetPos,
          planned_span_mm: plannedSpan,
          actual_cut_start_mm: null,
          actual_cut_end_mm: null,
          actual_abs_start_mm: null,
          actual_abs_end_mm: null,
          actual_span_mm: null,
          completion_pct: 0,
          entered_at: null,
          exited_at: null,
          planned_feed_vel_mm_min: plannedFeedVel,
          planned_ramp_feed_vel_mm_min: plannedRampVel,
          actual_feed_vel_mm_min: null,
          feed_vel_diff_pct: null,
          planned_line_vel_m_s: plannedLineVel,
          actual_line_vel_m_s: null,
          planned_for_length_m: plannedForLen,
          planned_back_length_m: plannedBackLen,
          actual_for_length_m: null,
          actual_back_length_m: null,
          planned_a1_tension_n: plannedTenA1,
          planned_a2_tension_n: plannedTenA2,
          actual_a1_tension_n: null,
          actual_a2_tension_n: null,
          planned_time_min: plannedTimeMin,
          actual_active_time_min: null,
          actual_stop_time_min: null,
          actual_elapsed_time_min: null,
          time_diff_min: null,
          status: "not_reached",
          deviation_notes: ["Cut did not reach this step depth window."],
        });
        continue;
      }
    }

    stepsReached++;

    const cutValues = stepPts
      .map((p) => p.cutPosMm)
      .filter((v): v is number => v !== null);
    const absValues = stepPts
      .map((p) => p.absPosMm)
      .filter((v): v is number => v !== null);

    const minCutInStep =
      cutValues.length > 0 ? Math.min(...cutValues) : prevPos;
    const maxCutInStep =
      cutValues.length > 0 ? Math.max(...cutValues) : targetPos;

    const effectiveStartMm =
      globalMinCutPos !== null && globalMinCutPos <= prevPos + 3
        ? prevPos
        : minCutInStep;
    const effectiveEndMm =
      globalMaxCutPos !== null && globalMaxCutPos >= targetPos - 2
        ? targetPos
        : Math.min(targetPos, maxCutInStep);

    const actualSpanMm = Math.max(
      0,
      Math.round((effectiveEndMm - effectiveStartMm) * 100) / 100
    );
    const completionPct =
      plannedSpan > 0
        ? Math.min(
            100,
            Math.round((actualSpanMm / plannedSpan) * 1000) / 10
          )
        : 100;

    if (completionPct >= 90) {
      stepsCompleted++;
    }

    const activePts = stepPts.filter((p) => p.state === "cutting");
    const stopPts = stepPts.filter((p) => p.state === "stopped");

    const activeTimeMin =
      Math.round(activePts.reduce((a, p) => a + p.dtMin, 0) * 10) / 10;
    const stopTimeMin =
      Math.round(stopPts.reduce((a, p) => a + p.dtMin, 0) * 10) / 10;
    const elapsedTimeMin = Math.round((activeTimeMin + stopTimeMin) * 10) / 10;

    const avgOf = (vals: Array<number | null>): number | null => {
      const nums = vals.filter((v): v is number => v !== null && Number.isFinite(v));
      if (nums.length === 0) return null;
      return nums.reduce((a, b) => a + b, 0) / nums.length;
    };

    const rawActualFeedVel = avgOf(
      activePts.map((p) => (p.feedVel !== null && p.feedVel > 0.005 ? p.feedVel : null))
    );
    const actualFeedVel =
      rawActualFeedVel !== null
        ? Math.round(rawActualFeedVel * 1000) / 1000
        : null;

    const actualLineVel = computeSteadyActiveLineSpeed(
      activePts.map((p) => p.lineVel)
    );

    const rawActualFor = avgOf(stepPts.map((p) => p.forLen));
    const actualFor =
      rawActualFor !== null ? Math.round(rawActualFor * 10) / 10 : null;

    const rawActualBack = avgOf(stepPts.map((p) => p.backLen));
    const actualBack =
      rawActualBack !== null ? Math.round(rawActualBack * 10) / 10 : null;

    const rawActualTenA1 = avgOf(activePts.map((p) => p.tenA1));
    const actualTenA1 =
      rawActualTenA1 !== null ? Math.round(rawActualTenA1 * 10) / 10 : null;

    const rawActualTenA2 = avgOf(activePts.map((p) => p.tenA2));
    const actualTenA2 =
      rawActualTenA2 !== null ? Math.round(rawActualTenA2 * 10) / 10 : null;

    // Compare actual feed velocity against the planned velocity curve ([min(prevVel, targetVel), max(prevVel, targetVel)])
    const minPlannedVel = Math.min(prevFeedVel, plannedFeedVel);
    const maxPlannedVel = Math.max(prevFeedVel, plannedFeedVel);
    let feedVelDiffPct: number | null = null;
    if (actualFeedVel !== null && plannedFeedVel > 0) {
      if (
        actualFeedVel >= minPlannedVel &&
        actualFeedVel <= maxPlannedVel
      ) {
        // Inside the planned PLC ramp window -> 0% deviation from planned curve
        feedVelDiffPct = 0;
      } else {
        const refVel =
          actualFeedVel < minPlannedVel ? minPlannedVel : maxPlannedVel;
        feedVelDiffPct =
          Math.round(((actualFeedVel - refVel) / refVel) * 1000) / 10;
      }
    }

    const deviationNotes: string[] = [];
    let hasRecipeDeviation = false;

    if (
      feedVelDiffPct !== null &&
      Math.abs(feedVelDiffPct) > 10 &&
      activePts.length >= 2
    ) {
      hasRecipeDeviation = true;
      deviationNotes.push(
        `Feed velocity ${actualFeedVel} mm/min vs planned ${plannedFeedVel} mm/min (${feedVelDiffPct > 0 ? "+" : ""}${feedVelDiffPct}%)`
      );
    }

    if (
      actualLineVel !== null &&
      plannedLineVel > 0 &&
      Math.abs(actualLineVel - plannedLineVel) / plannedLineVel > 0.1 &&
      activePts.length >= 2
    ) {
      hasRecipeDeviation = true;
      deviationNotes.push(
        `Line speed ${actualLineVel} m/s vs planned ${plannedLineVel} m/s`
      );
    }

    if (
      actualFor !== null &&
      plannedForLen > 0 &&
      Math.abs(actualFor - plannedForLen) / plannedForLen > 0.05
    ) {
      hasRecipeDeviation = true;
      deviationNotes.push(
        `Forward length ${actualFor} m vs planned ${plannedForLen} m`
      );
    }

    if (
      actualBack !== null &&
      plannedBackLen > 0 &&
      Math.abs(actualBack - plannedBackLen) / plannedBackLen > 0.05
    ) {
      hasRecipeDeviation = true;
      deviationNotes.push(
        `Backward length ${actualBack} m vs planned ${plannedBackLen} m`
      );
    }

    if (stopTimeMin >= 5) {
      deviationNotes.push(
        `${stopTimeMin} min of in-step 0-velocity stops inside this depth window`
      );
    }

    let stepStatus: RecipeStepAdherenceStatus;
    if (hasRecipeDeviation) {
      stepStatus = "deviated";
      stepsDeviated++;
    } else if (completionPct < 90) {
      stepStatus = "partial";
      deviationNotes.push(
        `Partial step execution (${completionPct}% of ${plannedSpan} mm span covered)`
      );
    } else {
      stepStatus = "matched";
      stepsMatched++;
    }

    const timeDiffMin =
      completionPct >= 90
        ? Math.round((elapsedTimeMin - plannedTimeMin) * 10) / 10
        : null;

    comparisonRows.push({
      step_no: stepNo,
      planned_start_pos_mm: prevPos,
      planned_end_pos_mm: targetPos,
      planned_span_mm: plannedSpan,
      actual_cut_start_mm: Math.round(minCutInStep * 100) / 100,
      actual_cut_end_mm: Math.round(maxCutInStep * 100) / 100,
      actual_abs_start_mm:
        absValues.length > 0
          ? Math.round(absValues[0] * 100) / 100
          : null,
      actual_abs_end_mm:
        absValues.length > 0
          ? Math.round(absValues[absValues.length - 1] * 100) / 100
          : null,
      actual_span_mm: actualSpanMm,
      completion_pct: completionPct,
      entered_at: stepPts[0] ? extractTimePart(stepPts[0].ts) : null,
      exited_at: stepPts[stepPts.length - 1]
        ? extractTimePart(stepPts[stepPts.length - 1].ts)
        : null,
      planned_feed_vel_mm_min: plannedFeedVel,
      planned_ramp_feed_vel_mm_min: plannedRampVel,
      actual_feed_vel_mm_min: actualFeedVel,
      feed_vel_diff_pct: feedVelDiffPct,
      planned_line_vel_m_s: plannedLineVel,
      actual_line_vel_m_s: actualLineVel,
      planned_for_length_m: plannedForLen,
      planned_back_length_m: plannedBackLen,
      actual_for_length_m: actualFor,
      actual_back_length_m: actualBack,
      planned_a1_tension_n: plannedTenA1,
      planned_a2_tension_n: plannedTenA2,
      actual_a1_tension_n: actualTenA1,
      actual_a2_tension_n: actualTenA2,
      planned_time_min: plannedTimeMin,
      actual_active_time_min: activeTimeMin,
      actual_stop_time_min: stopTimeMin,
      actual_elapsed_time_min: elapsedTimeMin,
      time_diff_min: timeDiffMin,
      status: stepStatus,
      deviation_notes: deviationNotes,
    });
  }

  const evaluatedCount = stepsMatched + stepsDeviated;
  const adherencePct =
    evaluatedCount > 0
      ? Math.round((stepsMatched / evaluatedCount) * 1000) / 10
      : stepsReached > 0 && stepsDeviated === 0
        ? 100
        : null;

  const totalActualActive =
    Math.round(
      comparisonRows.reduce((a, r) => a + (r.actual_active_time_min ?? 0), 0) *
        10
    ) / 10;
  const totalActualStop =
    Math.round(
      comparisonRows.reduce((a, r) => a + (r.actual_stop_time_min ?? 0), 0) * 10
    ) / 10;
  const totalActualElapsed =
    Math.round((totalActualActive + totalActualStop) * 10) / 10;

  return {
    steps: comparisonRows,
    active_steps_planned: activeStepsPlanned,
    steps_reached: stepsReached,
    steps_completed: stepsCompleted,
    steps_matched: stepsMatched,
    steps_deviated: stepsDeviated,
    adherence_pct: adherencePct,
    planned_end_pos_mm: validSteps[validSteps.length - 1]?.feed_pos_mm ?? 0,
    actual_max_cut_pos_mm:
      globalMaxCutPos !== null
        ? Math.round(globalMaxCutPos * 100) / 100
        : null,
    actual_start_abs_pos_mm:
      startAbsPos !== null ? Math.round(startAbsPos * 100) / 100 : null,
    actual_end_abs_pos_mm:
      endAbsPos !== null ? Math.round(endAbsPos * 100) / 100 : null,
    planned_total_time_min: Math.round(plannedTotalTimeMin * 10) / 10,
    actual_active_time_min: totalActualActive,
    actual_stop_time_min: totalActualStop,
    actual_elapsed_time_min: totalActualElapsed,
  };
}

/**
 * Strips all uncalibrated/false PLC header rows, section divider markers, and manual
 * `right info` / `false info` annotations, aggregates telemetry to 1 row per minute
 * (preserving peak torque and max temperature per minute), fixes duplicate Main3->Main2 motor temp,
 * and appends the In-Operation Stops schedule (`Stopped At -> Resumed At`) when stops occur.
 */
