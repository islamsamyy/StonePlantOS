import Papa from "papaparse";
import { cleanNumber, cleanInteger, cleanText, cleanTime, addDays } from "../clean";
import type { ValidationCheck } from "../ingest";
import { analyzeCuttingDirection } from "../cutting-direction";
import type { InOperationStopEvent, MachineHeaderJob, MachineLogParseResult, MachineStepRow, TelemetryBucketRow } from "./types";
import { ALLOWED_FOOTER_KEYS, KEPT_HEADER_KEYS, getChannelByPattern, isAnnotationCell, isIgnoredMachineLogKey, isMachineLog, normalizeTelemetryHeaderChannelNames, trimTrailingEmpty } from "./shared";
import { aggregateMinuteBucketChannels } from "./telemetry-buckets";
import { analyzeTelemetryStops, extractFinalSpoolsAtRecipeSpeed } from "./stops";
import { comparePlannedVsActualRecipe } from "./recipe";
import { cleanMachineLogCsv } from "./clean";

export function parseMachineLogCsv(
  csvText: string,
  options: {
    operationId: number;
    cuttingDate: string; // YYYY-MM-DD
    bucketSeconds?: number; // default 60
    strict?: boolean; // when true, deny any unknown keys or malformed machine log blocks
  }
): MachineLogParseResult {
  const opId = options.operationId;
  const cuttingDate = options.cuttingDate;
  const bucketSeconds = options.bucketSeconds ?? 60;
  const strict = options.strict ?? false;

  if (!/^\d{4}-\d{2}-\d{2}$/.test(cuttingDate)) {
    throw new Error(`Invalid cuttingDate "${cuttingDate}" (expected YYYY-MM-DD).`);
  }

  if (strict && !isMachineLog(csvText)) {
    throw new Error(
      "Denied: File is not a valid Native Machine Log (must contain Cutting Start Time / Cutting Number and Step table)."
    );
  }

  const parsed = Papa.parse<string[]>(csvText.replace(/^\uFEFF/, ""), {
    header: false,
    skipEmptyLines: false,
  });

  const grid = parsed.data;
  const checks: ValidationCheck[] = [];

  // Locate Block B ("Step,...") and Block C ("Time,...") header indices
  let stepHeaderIdx = -1;
  let telemHeaderIdx = -1;

  for (let i = 0; i < grid.length; i++) {
    const firstCell = cleanText(grid[i]?.[0])?.toLowerCase();
    if (firstCell === "step" && stepHeaderIdx === -1) {
      stepHeaderIdx = i;
    } else if (
      firstCell === "time" &&
      stepHeaderIdx !== -1 &&
      i > stepHeaderIdx &&
      telemHeaderIdx === -1
    ) {
      telemHeaderIdx = i;
      break;
    }
  }

  if (stepHeaderIdx === -1) {
    throw new Error("Invalid machine log: missing Block B 'Step' header row.");
  }

  if (strict) {
    const stepHeaderJoined = (grid[stepHeaderIdx] ?? [])
      .map((c) => (cleanText(c) ?? "").toLowerCase())
      .join(",");
    if (
      !stepHeaderJoined.includes("feed position") ||
      !stepHeaderJoined.includes("feed velocity")
    ) {
      throw new Error(
        "Denied: Machine log Step table does not match allowed columns (Step, Feed Position mm, Feed Velocity mm/min, ...)."
      );
    }
    if (telemHeaderIdx !== -1) {
      const telemHeaderJoined = (grid[telemHeaderIdx] ?? [])
        .map((c) => (cleanText(c) ?? "").toLowerCase())
        .join(",");
      if (!telemHeaderJoined.includes("feed abs position")) {
        throw new Error(
          "Denied: Machine log Telemetry table does not match allowed columns (Time, Feed abs Position, ...)."
        );
      }
    }
  }

  // ---------------------------------------------------------------------------
  // 1. Parse Block A — Header key-values (rows 0 .. stepHeaderIdx - 1)
  // ---------------------------------------------------------------------------
  const kvMap = new Map<string, string[]>();
  let rowsRead = 0;
  let rowsAccepted = 0;
  let rowsRejected = 0;

  for (let i = 0; i < stepHeaderIdx; i++) {
    const row = grid[i] ?? [];
    const key = cleanText(row[0]);
    if (!key) continue;
    const keyLower = key.toLowerCase();
    if (isIgnoredMachineLogKey(keyLower)) {
      rowsRead++;
      rowsRejected++;
      continue;
    }
    if (strict && !KEPT_HEADER_KEYS.has(keyLower) && !ALLOWED_FOOTER_KEYS.has(keyLower)) {
      throw new Error(
        `Denied: Unexpected header key "${key}" is not allowed in strict machine log mode.`
      );
    }
    rowsRead++;
    rowsAccepted++;
    const vals = row
      .slice(1)
      .map((c) => cleanText(c))
      .filter((c): c is string => c !== null && !isAnnotationCell(c));
    kvMap.set(keyLower, vals);
  }

  const getSingleNum = (key: string): number | null => {
    const vals = kvMap.get(key.toLowerCase());
    if (!vals || vals.length === 0) return null;
    return cleanNumber(vals[0]);
  };

  const getSingleText = (key: string): string | null => {
    const vals = kvMap.get(key.toLowerCase());
    if (!vals || vals.length === 0) return null;
    return vals[0];
  };

  const cuttingStartTime = cleanTime(getSingleText("cutting start time")) ?? "00:00:00";

  // Time Need has 3 cells: e.g. ["21h", "28m", "0s"] -> 1288 minutes
  const timeNeedCells = kvMap.get("time need") ?? [];
  let plannedMinutes: number | null = null;
  if (timeNeedCells.length > 0) {
    let totalMin = 0;
    for (const cell of timeNeedCells) {
      const lower = cell.toLowerCase();
      const val = cleanNumber(cell) ?? 0;
      if (lower.endsWith("h")) totalMin += val * 60;
      else if (lower.endsWith("m")) totalMin += val;
      else if (lower.endsWith("s")) totalMin += val / 60;
    }
    plannedMinutes = Math.round(totalMin * 1000) / 1000;
  }

  const plannedLineCostM = getSingleNum("line cost");
  const plannedLineCostAvg = getSingleNum("line cost avg");
  const startPosMm = getSingleNum("start position");
  const endPosMm = getSingleNum("end position");
  const lineLengthA1 = getSingleNum("line length a1");
  const lineLengthA2 = getSingleNum("line length a2");
  const lineLengthB1 = getSingleNum("line length b1") ?? 0;
  const lineLengthB2 = getSingleNum("line length b2") ?? 0;

  const header: MachineHeaderJob = {
    cutting_number: null,
    cutting_start_time: cuttingStartTime,
    marble_length_mm: null,
    marble_width_mm: null,
    marble_height_mm: null,
    marble_hardness: null,
    planned_minutes: plannedMinutes,
    acc_time_s: null,
    jerk_time_s: null,
    extra_cycle: null,
    max_slices: null,
    planned_line_cost_m: plannedLineCostM,
    planned_line_cost_avg_m_m2: plannedLineCostAvg,
    web_length_m: null,
    start_pos_mm: startPosMm,
    end_pos_mm: endPosMm,
    line_length_a1_m: lineLengthA1,
    line_length_a2_m: lineLengthA2,
    line_length_b1_m: lineLengthB1,
    line_length_b2_m: lineLengthB2,
    line_length_a1_end_m: null,
    line_length_a2_end_m: null,
    line_length_b1_end_m: null,
    line_length_b2_end_m: null,
    planned_area_m2: null,
  };

  // Check planned wire > larger spool (Reversal needed -> Check)
  const largerSpoolM = Math.max(lineLengthA1 ?? 0, lineLengthA2 ?? 0);
  if (plannedLineCostM !== null && largerSpoolM > 0 && plannedLineCostM > largerSpoolM) {
    checks.push({
      operation_id: opId,
      severity: "Check",
      field: "planned_line_cost_m",
      value: `${plannedLineCostM} m > spool ${largerSpoolM.toFixed(2)} m`,
      message: `Planned wire cost (${plannedLineCostM} m) exceeds wire on larger spool (${largerSpoolM.toFixed(2)} m) — direction reversal / second pass required.`,
    });
  }

  // ---------------------------------------------------------------------------
  // 2. Parse Block B — Planned Step Table
  // ---------------------------------------------------------------------------
  const steps: MachineStepRow[] = [];
  const stepEndIdx = telemHeaderIdx !== -1 ? telemHeaderIdx : grid.length;

  for (let i = stepHeaderIdx + 1; i < stepEndIdx; i++) {
    const row = grid[i] ?? [];
    const stepNo = cleanInteger(row[0]);
    if (stepNo === null || stepNo <= 0) continue;

    rowsRead++;

    const feedPos = cleanNumber(row[1]) ?? 0;
    const feedVel = cleanNumber(row[2]) ?? 0;
    const lineVel = cleanNumber(row[3]) ?? 0;
    const forLen = cleanNumber(row[4]) ?? 0;
    const backLen = cleanNumber(row[5]) ?? 0;
    const tenA1 = cleanNumber(row[6]) ?? 0;
    const tenA2 = cleanNumber(row[7]) ?? 0;
    const tenB1 = cleanNumber(row[8]) ?? 0;
    const tenB2 = cleanNumber(row[9]) ?? 0;
    const swingAngle = cleanNumber(row[10]) ?? 0;
    const swingVelo = cleanNumber(row[11]) ?? 0;
    const timeCostMin = cleanNumber(row[12]) ?? 0;
    const lineCostM = cleanNumber(row[13]) ?? 0;
    const lineCostAvg = cleanNumber(row[14]) ?? 0;

    // AGENTS22.md §3.1: "Unused slots are all-zero rows (e.g. steps 11-12) -> ignore."
    if (
      stepNo > 1 &&
      feedPos === 0 &&
      feedVel === 0 &&
      lineVel === 0 &&
      forLen === 0 &&
      backLen === 0
    ) {
      rowsRejected++;
      continue;
    }

    rowsAccepted++;
    steps.push({
      operation_id: opId,
      step_no: stepNo,
      feed_pos_mm: feedPos,
      feed_vel_mm_min: feedVel,
      line_vel_m_s: lineVel,
      for_length_m: forLen,
      back_length_m: backLen,
      a1_tension_n: tenA1,
      a2_tension_n: tenA2,
      b1_tension_n: tenB1,
      b2_tension_n: tenB2,
      swing_angle_d: swingAngle,
      swing_velo_d_min: swingVelo,
      machine_cost_time_min: timeCostMin,
      machine_cost_line_m: lineCostM,
      machine_avg_line_m_min: lineCostAvg,
    });
  }

  // Reconcile header planned time & line cost vs Σ steps (>0.5% -> Check)
  const sumStepTime = steps.reduce((acc, s) => acc + s.machine_cost_time_min, 0);
  const sumStepLine = steps.reduce((acc, s) => acc + s.machine_cost_line_m, 0);

  if (plannedMinutes !== null && plannedMinutes > 0) {
    const diffPct = Math.abs(sumStepTime - plannedMinutes) / plannedMinutes;
    if (diffPct > 0.005) {
      checks.push({
        operation_id: opId,
        severity: "Check",
        field: "planned_minutes",
        value: `Header ${plannedMinutes} min vs Σ Steps ${sumStepTime.toFixed(2)} min`,
        message: "Header Time Need differs from sum of step times by > 0.5%.",
      });
    }
  }

  if (plannedLineCostM !== null && plannedLineCostM > 0) {
    const diffPct = Math.abs(sumStepLine - plannedLineCostM) / plannedLineCostM;
    if (diffPct > 0.005) {
      checks.push({
        operation_id: opId,
        severity: "Check",
        field: "planned_line_cost_m",
        value: `Header ${plannedLineCostM} m vs Σ Steps ${sumStepLine.toFixed(2)} m`,
        message: "Header Line Cost differs from sum of step line costs by > 0.5%.",
      });
    }
  }

  // ---------------------------------------------------------------------------
  // 3. Parse Block C — Telemetry (every 5 s, down-sampled to 60 s buckets)
  // ---------------------------------------------------------------------------
  let rawTelemetryRows = 0;
  const telemetry: TelemetryBucketRow[] = [];
  let firstTsStr = `${cuttingDate}T${cuttingStartTime}`;
  let lastTsStr: string | null = null;
  const footerMap = new Map<string, string>();
  let inOperationStops: InOperationStopEvent[] = [];
  let activeCuttingMinutes = 0;
  let inOpStopMinutes = 0;
  let retractionMinutes = 0;
  interface RawSample {
    epochSec: number;
    isoTs: string;
    values: Record<string, number>;
  }
  const rawSamples: RawSample[] = [];

  if (telemHeaderIdx !== -1) {
    const rawHeaderCells = trimTrailingEmpty(grid[telemHeaderIdx] ?? []);
    const { channelNames, renamedColumns } =
      normalizeTelemetryHeaderChannelNames(rawHeaderCells);

    for (const ren of renamedColumns) {
      checks.push({
        operation_id: opId,
        severity: "Check",
        field: "telemetry_columns",
        value: `${ren.from} -> ${ren.to}`,
        message: `Duplicate telemetry column name "${ren.from}" mapped to "${ren.to}".`,
      });
    }

    // Track raw samples for gap detection, clock wrap, and always-zero channels
    const channelNonZero = new Set<string>();

    let currentDayDate = cuttingDate;
    let prevTimeOfDaySec: number | null = null;

    for (let r = telemHeaderIdx + 1; r < grid.length; r++) {
      const row = grid[r];
      if (!row || row.length === 0) continue;

      const rawFirst = cleanText(row[0]);
      if (!rawFirst) {
        // Blank trailing rows (~12,635 rows in sample log.CSV) -> ignore
        continue;
      }

      const keyLowerCheck = rawFirst.toLowerCase();
      if (
        keyLowerCheck === "in-operation stop #" ||
        keyLowerCheck === "stop #"
      ) {
        // Reached the generated In-Operation Stops table at the bottom of a cleaned CSV -> stop reading telemetry/footer
        break;
      }

      const timeStr = cleanTime(rawFirst);
      if (!timeStr) {
        // Check if this is a footer metadata key (e.g. Cutting End Time, Line Length A1)
        const keyLower = keyLowerCheck;
        if (isIgnoredMachineLogKey(keyLower)) {
          continue;
        }
        if (ALLOWED_FOOTER_KEYS.has(keyLower) || KEPT_HEADER_KEYS.has(keyLower)) {
          const valCells = row
            .slice(1)
            .map((c) => cleanText(c))
            .filter((c): c is string => c !== null && !isAnnotationCell(c));
          const valText = valCells[0] ?? null;
          if (valText !== null) {
            footerMap.set(keyLower, valText);
          }
          rowsRead++;
          rowsAccepted++;
        } else if (strict) {
          throw new Error(
            `Denied: Unexpected footer/telemetry key "${rawFirst}" is not allowed in strict machine log mode.`
          );
        }
        continue;
      }

      rowsRead++;
      rowsAccepted++;
      rawTelemetryRows++;

      const [hh, mm, ss] = timeStr.split(":").map(Number);
      const timeOfDaySec = hh * 3600 + mm * 60 + ss;

      // Overnight clock wrap past midnight -> +1 day
      if (prevTimeOfDaySec !== null && timeOfDaySec < prevTimeOfDaySec - 3600) {
        currentDayDate = addDays(currentDayDate, 1);
      }
      prevTimeOfDaySec = timeOfDaySec;

      const isoTs = `${currentDayDate}T${timeStr}`;
      const epochSec = Math.floor(Date.parse(`${isoTs}Z`) / 1000);

      const values: Record<string, number> = {};
      for (let c = 0; c < channelNames.length; c++) {
        const chName = channelNames[c];
        const v = cleanNumber(row[c + 1]);
        if (v !== null) {
          values[chName] = v;
          if (v !== 0) {
            channelNonZero.add(chName);
          }
        }
      }

      rawSamples.push({ epochSec, isoTs, values });
    }

    if (rawSamples.length > 0) {
      firstTsStr = rawSamples[0].isoTs;
      lastTsStr = rawSamples[rawSamples.length - 1].isoTs;

      // Detect telemetry gaps > 3x median interval
      if (rawSamples.length >= 3) {
        const diffs: number[] = [];
        for (let i = 1; i < rawSamples.length; i++) {
          diffs.push(rawSamples[i].epochSec - rawSamples[i - 1].epochSec);
        }
        const sortedDiffs = [...diffs].sort((a, b) => a - b);
        const medianInterval = sortedDiffs[Math.floor(sortedDiffs.length / 2)] || 5;
        const maxGap = Math.max(...diffs);
        if (maxGap > medianInterval * 3) {
          checks.push({
            operation_id: opId,
            severity: "Check",
            field: "telemetry_gaps",
            value: `Max gap ${maxGap}s (median ${medianInterval}s)`,
            message: `Telemetry gap (${maxGap}s) exceeds 3× median interval (${medianInterval}s).`,
          });
        }
      }

      // Report always-zero channels -> Info
      const alwaysZero = channelNames.filter((ch) => !channelNonZero.has(ch));
      if (alwaysZero.length > 0) {
        checks.push({
          operation_id: opId,
          severity: "Info",
          field: "telemetry_zero_channels",
          value: alwaysZero.join(", "),
          message: `${alwaysZero.length} telemetry channels are always 0 (${alwaysZero.slice(0, 6).join(", ")}${alwaysZero.length > 6 ? "…" : ""}).`,
        });
      }

      // Analyze In-Operation Stops (when velocity in the sheet is 0 during operation)
      const stopAnalysis = analyzeTelemetryStops(
        rawSamples.map((s) => ({
          ts: s.isoTs,
          epochSec: s.epochSec,
          channels: s.values,
        }))
      );
      inOperationStops = stopAnalysis.in_operation_stops;
      activeCuttingMinutes = stopAnalysis.active_cutting_minutes;
      inOpStopMinutes = stopAnalysis.in_operation_stop_minutes;
      retractionMinutes = stopAnalysis.retraction_minutes;

      const longStops = inOperationStops.filter((s) => s.duration_min >= 5);
      if (longStops.length > 0) {
        const longStopSum = longStops.reduce((a, s) => a + s.duration_min, 0);
        const longest = [...longStops].sort(
          (a, b) => b.duration_min - a.duration_min
        )[0];
        checks.push({
          operation_id: opId,
          severity: "Check",
          field: "in_operation_stops",
          value: `${longStops.length} stops >= 5 min (${longStopSum.toFixed(1)} min; total idle ${inOpStopMinutes.toFixed(1)} min)`,
          message: `${longStops.length} in-operation stop(s) >= 5 min detected (longest: ${longest.duration_min} min from ${longest.stopped_at} to ${longest.resumed_at}).`,
        });
      } else if (inOperationStops.length > 0) {
        checks.push({
          operation_id: opId,
          severity: "Info",
          field: "in_operation_stops",
          value: `${inOperationStops.length} stops (${inOpStopMinutes.toFixed(1)} min total)`,
          message: `${inOperationStops.length} short in-operation stop(s) detected (${inOperationStops.map((s) => `${s.stopped_at}->${s.resumed_at} (${s.duration_min}m)`).join(", ")}).`,
        });
      }

      // Cutting direction check: A1 falling/A2 rising = A1→A2; a swap mid-cut = operator reversed direction
      const dirAnalysis = analyzeCuttingDirection(
        rawSamples.map((s) => ({ ts: s.isoTs, channels: s.values })),
        {
          strokeLengthM:
            steps.find((s) => s.for_length_m > 0)?.for_length_m ?? null,
        }
      );
      if (dirAnalysis.direction_changed) {
        const ch = dirAnalysis.changes[0];
        checks.push({
          operation_id: opId,
          severity: "Info",
          field: "cutting_direction",
          value: `${dirAnalysis.changes.length} change(s): ${ch.from} → ${ch.to} @ ${ch.at_cut_mm ?? "?"} mm`,
          message: `Cutting direction changed ${ch.from} → ${ch.to} at cut position ${ch.at_cut_mm ?? "?"} mm (cycle ${ch.at_cycle}).`,
        });
      }

      // Baseline Check 2: Winder A1 + A2 spool sum jump > 5 m during operation
      let minSpoolSum = Number.POSITIVE_INFINITY;
      let maxSpoolSum = Number.NEGATIVE_INFINITY;
      for (const s of rawSamples) {
        const a1 = s.values["Winder A1 Length"];
        const a2 = s.values["Winder A2 Length"];
        if (
          typeof a1 === "number" &&
          typeof a2 === "number" &&
          a1 + a2 > 0
        ) {
          const sum = a1 + a2;
          if (sum < minSpoolSum) minSpoolSum = sum;
          if (sum > maxSpoolSum) maxSpoolSum = sum;
        }
      }
      if (
        Number.isFinite(minSpoolSum) &&
        Number.isFinite(maxSpoolSum) &&
        maxSpoolSum - minSpoolSum > 5
      ) {
        const jumpM = maxSpoolSum - minSpoolSum;
        checks.push({
          operation_id: opId,
          severity: "Check",
          field: "winder_spool_sum",
          value: `Δ ${jumpM.toFixed(1)} m (${minSpoolSum.toFixed(1)} m → ${maxSpoolSum.toFixed(1)} m)`,
          message: `Winder A1 + A2 total length shifted by ${jumpM.toFixed(1)} m during operation — possible wire splice, break, or winder counter reset.`,
        });
      }

      // Baseline Check 3: Main1–4 drum motor torque balance spread > 5%
      const motorKeys = [
        "Main1 Torque",
        "Main2 Torque",
        "Main3 Torque",
        "Main4 Torque",
      ];
      if (motorKeys.every((mk) => channelNames.includes(mk))) {
        const motorAbsSums = [0, 0, 0, 0];
        const motorCounts = [0, 0, 0, 0];
        for (const s of rawSamples) {
          for (let m = 0; m < 4; m++) {
            const tv = s.values[motorKeys[m]];
            if (typeof tv === "number" && Math.abs(tv) > 5) {
              motorAbsSums[m] += Math.abs(tv);
              motorCounts[m] += 1;
            }
          }
        }
        if (motorCounts.every((c) => c > 0)) {
          const motorMeans = motorAbsSums.map((sum, idx) => sum / motorCounts[idx]);
          const avgTorque =
            motorMeans.reduce((a, b) => a + b, 0) / motorMeans.length;
          if (avgTorque > 10) {
            const spreadPct =
              ((Math.max(...motorMeans) - Math.min(...motorMeans)) / avgTorque) *
              100;
            if (spreadPct > 5) {
              checks.push({
                operation_id: opId,
                severity: "Check",
                field: "motor_torque_balance",
                value: `Spread ${spreadPct.toFixed(1)}% (${motorMeans.map((v) => v.toFixed(1)).join(" / ")})`,
                message: `Main1–4 drum motor torque spread (${spreadPct.toFixed(1)}%) exceeds 5% threshold — inspect belt slip or bearing drag.`,
              });
            }
          }
        }
      }

      // Down-sample into `bucketSeconds` (60s) buckets while preserving peak torque, max temp,
      // active wire/feed speeds, AND derived 5s wire stability metrics via shared aggregator
      const buckets = new Map<number, Array<Record<string, number>>>();
      for (const sample of rawSamples) {
        const bucketEpoch =
          Math.floor(sample.epochSec / bucketSeconds) * bucketSeconds;
        let arr = buckets.get(bucketEpoch);
        if (!arr) {
          arr = [];
          buckets.set(bucketEpoch, arr);
        }
        arr.push(sample.values);
      }

      const sortedStepsForTension = [...steps].sort(
        (a, b) => a.feed_pos_mm - b.feed_pos_mm
      );
      const resolveStepTension = (samplesInBucket: Array<Record<string, number>>): number => {
        if (sortedStepsForTension.length === 0) return 180;
        let depth: number | null = null;
        for (const s of samplesInBucket) {
          const cp = getChannelByPattern(s, /^feed cutting pos/i);
          if (cp.found) {
            depth = cp.value;
            break;
          }
        }
        let chosen = sortedStepsForTension[0];
        if (depth !== null) {
          for (const st of sortedStepsForTension) {
            if (st.feed_pos_mm <= depth) chosen = st;
          }
        }
        if (chosen.a1_tension_n > 20 && chosen.a2_tension_n > 20) {
          return (chosen.a1_tension_n + chosen.a2_tension_n) / 2;
        }
        return chosen.a1_tension_n > 20
          ? chosen.a1_tension_n
          : chosen.a2_tension_n > 20
            ? chosen.a2_tension_n
            : 180;
      };

      const sortedBucketEpochs = Array.from(buckets.keys()).sort((a, b) => a - b);
      for (const be of sortedBucketEpochs) {
        const bucketSamples = buckets.get(be)!;
        const aggChannels = aggregateMinuteBucketChannels(
          bucketSamples,
          resolveStepTension(bucketSamples)
        );
        const bucketIso = new Date(be * 1000).toISOString().slice(0, 19);
        telemetry.push({
          operation_id: opId,
          ts: bucketIso,
          channels: aggChannels,
        });
      }
    }
  }

  const footerA1End = footerMap.has("line length a1")
    ? cleanNumber(footerMap.get("line length a1"))
    : null;
  const footerA2End = footerMap.has("line length a2")
    ? cleanNumber(footerMap.get("line length a2"))
    : null;
  const footerB1End = footerMap.has("line length b1")
    ? cleanNumber(footerMap.get("line length b1"))
    : null;
  const footerB2End = footerMap.has("line length b2")
    ? cleanNumber(footerMap.get("line length b2"))
    : null;

  const finalSpoolSnap = extractFinalSpoolsAtRecipeSpeed(
    rawSamples.map((s) => ({ ts: s.isoTs, channels: s.values })),
    steps
  );

  // Prefer A1/A2 captured at the last telemetry row running at recipe Line Velocity
  // (falls back to footer Line Length A1/A2 if telemetry lacks Winder A1/A2 Length channels)
  header.line_length_a1_end_m = finalSpoolSnap.a1_end_m ?? footerA1End;
  header.line_length_a2_end_m = finalSpoolSnap.a2_end_m ?? footerA2End;
  header.line_length_b1_end_m = finalSpoolSnap.b1_end_m ?? footerB1End;
  header.line_length_b2_end_m = finalSpoolSnap.b2_end_m ?? footerB2End;

  // Determine operation status & ended_at:
  // If footer "Cutting End Time" is present, the cut completed (handle midnight rollover if end < start).
  let status: "running" | "completed" = "completed";
  let endedAtStr: string | null = lastTsStr;

  const footerEndRaw =
    footerMap.get("cutting end time") ??
    kvMap.get("cutting end time")?.[0] ??
    null;
  const footerEndTime = footerEndRaw ? cleanTime(footerEndRaw) : null;

  if (footerEndTime) {
    const endDate =
      footerEndTime < cuttingStartTime
        ? addDays(cuttingDate, 1)
        : cuttingDate;
    endedAtStr = `${endDate}T${footerEndTime}`;
    status = "completed";
  } else {
    // AGENTS22.md §4 Rule 8: "Log shorter than 95 % of planned time -> Info, operation status = running."
    let elapsedMinutes = 0;
    if (lastTsStr) {
      elapsedMinutes =
        (Date.parse(`${lastTsStr}Z`) - Date.parse(`${firstTsStr}Z`)) / 60000;
    }

    if (plannedMinutes !== null && plannedMinutes > 0) {
      if (elapsedMinutes < plannedMinutes * 0.95) {
        status = "running";
        checks.push({
          operation_id: opId,
          severity: "Info",
          field: "status",
          value: `Elapsed ${elapsedMinutes.toFixed(2)} min / Planned ${plannedMinutes} min`,
          message: `Telemetry log duration (${elapsedMinutes.toFixed(1)} min) is shorter than 95% of planned time (${plannedMinutes} min); operation marked as running.`,
        });
      }
    }
  }

  if (endedAtStr && firstTsStr) {
    const startMs = Date.parse(`${firstTsStr}Z`);
    const endMs = Date.parse(`${endedAtStr}Z`);
    if (Number.isFinite(startMs) && Number.isFinite(endMs) && endMs < startMs) {
      checks.push({
        operation_id: opId,
        severity: "Error",
        field: "ended_at",
        value: `${endedAtStr} < ${firstTsStr}`,
        message: `Operation end timestamp (${endedAtStr}) precedes start timestamp (${firstTsStr}).`,
      });
    }
  }

  // Compare Planned Recipe Steps vs Actual Telemetry Execution
  const recipeComparison = comparePlannedVsActualRecipe(
    steps,
    rawSamples.map((s) => ({
      ts: s.isoTs,
      epochSec: s.epochSec,
      channels: s.values,
    }))
  );
  if (recipeComparison.steps_deviated > 0) {
    const devSteps = recipeComparison.steps.filter(
      (s) => s.status === "deviated"
    );
    checks.push({
      operation_id: opId,
      severity: "Check",
      field: "recipe_adherence",
      value: `${devSteps.length} step(s) deviated (${devSteps.map((s) => `S${s.step_no}`).join(", ")})`,
      message: `Actual telemetry execution deviated from planned recipe on ${devSteps.length} step(s): ${devSteps.map((s) => `Step ${s.step_no} (${s.deviation_notes.join("; ")})`).join(" | ")}.`,
    });
  }

  return {
    kind: "machine_log",
    operation_id: opId,
    started_at: firstTsStr,
    ended_at: endedAtStr,
    status,
    rows_read: rowsRead,
    rows_accepted: rowsAccepted,
    rows_rejected: rowsRejected,
    raw_telemetry_rows: rawTelemetryRows,
    header,
    steps,
    telemetry,
    in_operation_stops: inOperationStops,
    active_cutting_minutes: activeCuttingMinutes,
    in_operation_stop_minutes: inOpStopMinutes,
    retraction_minutes: retractionMinutes,
    recipe_comparison: recipeComparison,
    checks,
    cleaned_csv: cleanMachineLogCsv(csvText),
  };
}

/**
 * Ensures files converted to CSV text (such as `.xlsx` uploads) always carry a `.csv` extension.
 */
