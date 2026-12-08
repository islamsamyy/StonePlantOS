import type { FinalSpoolSnapshot, InOperationStopEvent, TelemetryStopAnalysis } from "./types";
import { getChannelByPattern } from "./shared";

export function computeSteadyActiveLineSpeed(values: Array<number | null>): number | null {
  const active = values.filter(
    (v): v is number => v !== null && Number.isFinite(v) && v > 0.05
  );
  if (active.length === 0) return null;
  if (active.length < 3) {
    const mean = active.reduce((a, b) => a + b, 0) / active.length;
    return Math.round(mean * 100) / 100;
  }
  const sorted = [...active].sort((a, b) => a - b);
  const p90 = sorted[Math.floor((sorted.length - 1) * 0.9)];
  const steady = active.filter((v) => v >= p90 * 0.8);
  const pool = steady.length > 0 ? steady : active;
  const mean = pool.reduce((a, b) => a + b, 0) / pool.length;
  return Math.round(mean * 100) / 100;
}

/**
 * Captures the final Winder A1 / A2 (and B1 / B2) spool lengths at the LAST telemetry row
 * where `|Line Velocity|` matched the planned recipe line speed (e.g., ~22 m/s) during active cutting.
 * This avoids post-cut wire rewind/retraction distortion in the footer and yields accurate
 * actual wire consumption (m) and m/m² per stone block.
 */
export function extractFinalSpoolsAtRecipeSpeed(
  points: Array<{
    ts: string;
    channels: Record<string, number>;
  }>,
  steps: Array<{ line_vel_m_s?: number | null }>
): FinalSpoolSnapshot {
  const empty: FinalSpoolSnapshot = {
    a1_end_m: null,
    a2_end_m: null,
    b1_end_m: null,
    b2_end_m: null,
    captured_at: null,
    line_vel_m_s: null,
    recipe_line_vel_m_s: null,
    source: "none",
  };
  if (points.length === 0) return empty;

  const recipeSpeeds = steps
    .map((s) => s.line_vel_m_s)
    .filter((v): v is number => typeof v === "number" && Number.isFinite(v) && v > 0);
  const minRecipeSpeed =
    recipeSpeeds.length > 0 ? Math.min(...recipeSpeeds) : null;
  const maxRecipeSpeed =
    recipeSpeeds.length > 0 ? Math.max(...recipeSpeeds) : null;
  const targetRecipeSpeed =
    recipeSpeeds.length > 0 ? recipeSpeeds[recipeSpeeds.length - 1] : null;

  const readSpools = (ch: Record<string, number>) => {
    const a1 = getChannelByPattern(ch, /^winder\s*a1\s*length/i);
    const a2 = getChannelByPattern(ch, /^winder\s*a2\s*length/i);
    const b1 = getChannelByPattern(ch, /^winder\s*b1\s*length/i);
    const b2 = getChannelByPattern(ch, /^winder\s*b2\s*length/i);
    const hasA =
      (a1.found && a1.value > 0) ||
      (a2.found && a2.value > 0) ||
      (a1.found && a2.found && a1.value + a2.value > 0);
    return { a1, a2, b1, b2, hasA };
  };

  // Pass 1: Last row where |Line Velocity| matches the planned recipe speed (±15%) and not retracting
  if (minRecipeSpeed !== null && maxRecipeSpeed !== null) {
    for (let i = points.length - 1; i >= 0; i--) {
      const pt = points[i];
      const lineVel = getChannelByPattern(pt.channels, /^line (?:actual )?vel/i);
      const feedVel = getChannelByPattern(pt.channels, /^feed (?:actual )?vel/i);
      if (!lineVel.found) continue;
      if (feedVel.found && feedVel.value < -0.005) continue;
      const absLv = Math.abs(lineVel.value);
      if (absLv >= minRecipeSpeed * 0.85 && absLv <= maxRecipeSpeed * 1.15) {
        const sp = readSpools(pt.channels);
        if (sp.hasA) {
          return {
            a1_end_m: sp.a1.found ? Math.round(sp.a1.value * 100) / 100 : null,
            a2_end_m: sp.a2.found ? Math.round(sp.a2.value * 100) / 100 : null,
            b1_end_m: sp.b1.found ? Math.round(sp.b1.value * 100) / 100 : null,
            b2_end_m: sp.b2.found ? Math.round(sp.b2.value * 100) / 100 : null,
            captured_at: extractTimePart(pt.ts),
            line_vel_m_s: Math.round(absLv * 100) / 100,
            recipe_line_vel_m_s: targetRecipeSpeed,
            source: "telemetry_recipe_speed",
          };
        }
      }
    }
  }

  // Pass 2 (fallback for legacy buckets or logs without recipe speeds):
  // Last active cutting row (Feed Velocity > 0.005 and |Line Velocity| > 0.05) with Winder A1/A2
  for (let i = points.length - 1; i >= 0; i--) {
    const pt = points[i];
    const lineVel = getChannelByPattern(pt.channels, /^line (?:actual )?vel/i);
    const feedVel = getChannelByPattern(pt.channels, /^feed (?:actual )?vel/i);
    const absLv = lineVel.found ? Math.abs(lineVel.value) : 0;
    const isCutting =
      (feedVel.found ? feedVel.value > 0.005 : true) && absLv > 0.05;
    if (!isCutting) continue;
    const sp = readSpools(pt.channels);
    if (sp.hasA) {
      return {
        a1_end_m: sp.a1.found ? Math.round(sp.a1.value * 100) / 100 : null,
        a2_end_m: sp.a2.found ? Math.round(sp.a2.value * 100) / 100 : null,
        b1_end_m: sp.b1.found ? Math.round(sp.b1.value * 100) / 100 : null,
        b2_end_m: sp.b2.found ? Math.round(sp.b2.value * 100) / 100 : null,
        captured_at: extractTimePart(pt.ts),
        line_vel_m_s: Math.round(absLv * 100) / 100,
        recipe_line_vel_m_s: targetRecipeSpeed,
        source: "telemetry_last_active",
      };
    }
  }

  return empty;
}

export function extractTimePart(ts: string): string {
  const tIdx = ts.indexOf("T");
  if (tIdx !== -1) {
    return ts.slice(tIdx + 1, tIdx + 9);
  }
  return ts.slice(0, 8);
}

/**
 * Analyzes a chronological telemetry stream (either raw 5s samples or 60s buckets)
 * to extract In-Operation Stop Events (when velocity in the sheet drops to 0 during operation),
 * Active Cutting Minutes, In-Operation Stop Minutes, Retraction Minutes, and Active Cutting Efficiency.
 */
export function analyzeTelemetryStops(
  points: Array<{
    ts: string;
    epochSec?: number;
    channels: Record<string, number>;
  }>
): TelemetryStopAnalysis {
  if (points.length === 0) {
    return {
      in_operation_stops: [],
      active_cutting_minutes: 0,
      in_operation_stop_minutes: 0,
      retraction_minutes: 0,
      elapsed_minutes: 0,
      active_cutting_efficiency_pct: null,
    };
  }

  const hasVelocityChannel = points.some((pt) => {
    const f = getChannelByPattern(pt.channels, /^feed (?:actual )?vel/i);
    const l = getChannelByPattern(pt.channels, /^line (?:actual )?vel/i);
    return f.found || l.found;
  });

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

  if (!hasVelocityChannel) {
    const totalSec =
      epochSecs.length > 1
        ? Math.max(0, epochSecs[epochSecs.length - 1] - epochSecs[0])
        : 0;
    const elapsedMin = Math.round((totalSec / 60) * 10) / 10;
    return {
      in_operation_stops: [],
      active_cutting_minutes: elapsedMin,
      in_operation_stop_minutes: 0,
      retraction_minutes: 0,
      elapsed_minutes: elapsedMin,
      active_cutting_efficiency_pct: elapsedMin > 0 ? 100 : null,
    };
  }

  type PointState = "cutting" | "stopped" | "retracting";
  const states: PointState[] = [];
  const feedPositions: Array<number | null> = [];

  for (const pt of points) {
    const feedVel = getChannelByPattern(pt.channels, /^feed (?:actual )?vel/i);
    const lineVel = getChannelByPattern(pt.channels, /^line (?:actual )?vel/i);
    const cutPos = getChannelByPattern(pt.channels, /^feed cutting pos/i);
    const absPos = getChannelByPattern(pt.channels, /^feed abs pos/i);
    const pos = cutPos.found ? cutPos.value : absPos.found ? absPos.value : null;
    feedPositions.push(pos);

    if (feedVel.found && feedVel.value < -0.005) {
      states.push("retracting");
    } else if (
      (feedVel.found && Math.abs(feedVel.value) <= 0.005) ||
      (lineVel.found && Math.abs(lineVel.value) <= 0.05)
    ) {
      states.push("stopped");
    } else {
      states.push("cutting");
    }
  }

  let activeSec = 0;
  let stopSec = 0;
  let retractSec = 0;

  for (let i = 0; i < points.length; i++) {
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

    if (states[i] === "cutting") activeSec += dtSec;
    else if (states[i] === "retracting") retractSec += dtSec;
    else stopSec += dtSec;
  }

  // Group contiguous "stopped" points into InOperationStopEvent intervals (>= 60s)
  const stops: InOperationStopEvent[] = [];
  let i = 0;
  while (i < points.length) {
    if (states[i] !== "stopped") {
      i++;
      continue;
    }
    const startIdx = i;
    while (i < points.length && states[i] === "stopped") {
      i++;
    }
    const endIdx = i; // first non-stopped point after run, or points.length
    const stopStartEpoch = epochSecs[startIdx];
    const stopStartTs = points[startIdx].ts;

    let resumeTs: string;
    let runDurationSec: number;

    if (endIdx < points.length) {
      resumeTs = points[endIdx].ts;
      runDurationSec = epochSecs[endIdx] - stopStartEpoch;
    } else {
      resumeTs = points[points.length - 1].ts;
      runDurationSec = epochSecs[points.length - 1] - stopStartEpoch;
      if (runDurationSec === 0 && points.length > 2 && medianSec >= 60) {
        runDurationSec = medianSec;
      }
    }

    // Avoid counting a single pre-start 1-minute bucket in a tiny 2-bucket snippet as an in-op stop
    const isTinyInitialTick =
      startIdx === 0 && endIdx === 1 && points.length <= 3;

    if (runDurationSec >= 60 && !isTinyInitialTick) {
      const posVal = feedPositions[startIdx];
      stops.push({
        stop_no: stops.length + 1,
        stopped_at: extractTimePart(stopStartTs),
        resumed_at: extractTimePart(resumeTs),
        stopped_at_iso: stopStartTs,
        resumed_at_iso: resumeTs,
        duration_min: Math.round((runDurationSec / 60) * 10) / 10,
        feed_pos_mm: posVal !== null ? Math.round(posVal * 100) / 100 : null,
      });
    }
  }

  // If no stops >= 60s were detected (e.g. only a 5s startup tick), move tiny startup tick out of stopSec
  if (stops.length === 0 && stopSec < 60) {
    activeSec += stopSec;
    stopSec = 0;
  }

  const activeCuttingMinutes = Math.round((activeSec / 60) * 10) / 10;
  const inOpStopMinutes = Math.round((stopSec / 60) * 10) / 10;
  const retractionMinutes = Math.round((retractSec / 60) * 10) / 10;
  const elapsedMinutes =
    Math.round(((activeSec + stopSec + retractSec) / 60) * 10) / 10;
  const efficiencyPct =
    elapsedMinutes > 0
      ? Math.round((activeCuttingMinutes / elapsedMinutes) * 1000) / 10
      : null;

  return {
    in_operation_stops: stops,
    active_cutting_minutes: activeCuttingMinutes,
    in_operation_stop_minutes: inOpStopMinutes,
    retraction_minutes: retractionMinutes,
    elapsed_minutes: elapsedMinutes,
    active_cutting_efficiency_pct: efficiencyPct,
  };
}

