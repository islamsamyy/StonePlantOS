import type { WireGuardThresholds } from "../platform-config";
import {
  extractWindowStabilitySignals,
  type StabilityResolution,
  type TelemetrySamplePoint,
} from "../wire-break-guard";

export interface CalibrationBreakInput {
  operation_id: number;
  stopped_at: string; // HH:MM:SS or YYYY-MM-DDTHH:MM:SS
  feed_pos_mm: number | null;
  category: string | null;
  duration_min: number | null;
  reason?: string | null;
}

export interface CalibrationOperationTelemetry {
  operationId: number;
  machineCode: string;
  wireSerial: string | null;
  stoneName: string | null;
  plannedTensionN: number | null;
  points: TelemetrySamplePoint[];
}

export interface PreBreakForensicCase {
  operationId: number;
  machineCode: string;
  wireSerial: string | null;
  stoneName: string | null;
  stoppedAt: string;
  depthMm: number | null;
  durationMin: number | null;
  resolution: StabilityResolution;
  windowPointsCount: number;
  dancerPeak: number | null;
  dancerStd: number | null;
  tensionDriftN: number | null;
  tensionImbalanceN: number | null;
  steadyTorqueAvgPct: number | null;
  torqueImbalancePct: number | null;
  torqueFeedRatio: number | null;
}

export interface ChannelCalibrationStat {
  key:
    | "dancer"
    | "tension_drift"
    | "tension_imbalance"
    | "steady_torque"
    | "torque_imbalance"
    | "torque_feed_ratio";
  labelEn: string;
  labelAr: string;
  unit: string;
  warnKey: keyof WireGuardThresholds;
  critKey: keyof WireGuardThresholds;
  currentWarn: number;
  currentCrit: number;
  recommendedWarn: number;
  recommendedCrit: number;
  healthyP90: number | null;
  healthyP95: number | null;
  preBreakP50: number | null;
  preBreakP75: number | null;
  sampleCount: number;
  skippedLegacyCount: number;
  calibrated: boolean;
}

export interface WireBreakCalibrationReport {
  machineCode: string | null;
  totalBreakStopsAnalyzed: number;
  highResBreakCount: number;
  legacyBreakCount: number;
  healthyOperationsCount: number;
  confidence: "low" | "medium" | "high";
  forensicCases: PreBreakForensicCase[];
  channels: ChannelCalibrationStat[];
  recommendedThresholds: WireGuardThresholds;
}

const r2 = (n: number): number => Math.round(n * 100) / 100;

export function isConfirmedWireBreakStop(
  category: string | null | undefined
): boolean {
  if (!category) return false;
  const norm = category.toLowerCase();
  return (
    norm.includes("wire break") ||
    norm.includes("wire snap") ||
    norm.includes("قطع سلك") ||
    norm.includes("انقطاع سلك")
  );
}

function parseTsMs(ts: string): number | null {
  const norm = ts.includes("T")
    ? ts.endsWith("Z")
      ? ts
      : `${ts}Z`
    : ts.includes(" ")
      ? `${ts.replace(" ", "T")}Z`
      : null;
  if (!norm) return null;
  const ms = Date.parse(norm);
  return Number.isFinite(ms) ? ms : null;
}

function parseTimeOfDaySec(hms: string): number | null {
  const m = hms.trim().match(/(\d{1,2}):(\d{2})(?::(\d{2}))?/);
  if (!m) return null;
  return Number(m[1]) * 3600 + Number(m[2]) * 60 + Number(m[3] ?? 0);
}

function getNum(channels: Record<string, number>, pattern: RegExp): number | null {
  for (const [k, v] of Object.entries(channels)) {
    if (pattern.test(k) && typeof v === "number" && Number.isFinite(v)) {
      return v;
    }
  }
  return null;
}

function isActiveCuttingPoint(channels: Record<string, number>): boolean {
  const fv = getNum(channels, /^feed (?:actual )?vel/i);
  const lv = getNum(channels, /^line (?:actual )?vel/i);
  return fv !== null && fv > 0.005 && lv !== null && Math.abs(lv) > 1.0;
}

/**
 * Extracts active-cutting telemetry points in `[stopped_at - windowMin, stopped_at)`
 * supporting both full ISO timestamps and time-of-day `HH:MM:SS` (including overnight wraps).
 */
export function extractPreBreakWindow(
  points: TelemetrySamplePoint[],
  stoppedAtIsoOrTime: string,
  windowMin = 15
): TelemetrySamplePoint[] {
  if (!points || points.length === 0 || !stoppedAtIsoOrTime) return [];

  const sorted = [...points].sort((a, b) => a.ts.localeCompare(b.ts));
  const windowMs = Math.max(1, windowMin) * 60_000;

  let stopMs = parseTsMs(stoppedAtIsoOrTime);

  // If stopped_at is HH:MM:SS only, resolve it against the operation's point timeline
  // using circular time-of-day distance (handles midnight rollover when no post-midnight points exist)
  // and preferring the latest occurrence on >24h cuts.
  if (stopMs === null) {
    const targetTod = parseTimeOfDaySec(stoppedAtIsoOrTime);
    if (targetTod === null) return [];

    let bestMs: number | null = null;
    let bestDist = Infinity;
    for (const p of sorted) {
      const pMs = parseTsMs(p.ts);
      if (pMs === null) continue;
      const tod = parseTimeOfDaySec(p.ts.slice(11, 19));
      if (tod === null) continue;
      const rawDiff = Math.abs(tod - targetTod);
      const circDist = Math.min(rawDiff, 86400 - rawDiff);
      if (circDist <= bestDist) {
        bestDist = circDist;
        let dayMs = Date.parse(`${p.ts.slice(0, 10)}T00:00:00Z`);
        // If stop is just after midnight (e.g., 00:02) while point is just before midnight (23:59), advance +1 day
        if (targetTod < tod - 43200) {
          dayMs += 86_400_000;
        } else if (targetTod > tod + 43200) {
          dayMs -= 86_400_000;
        }
        bestMs = dayMs + targetTod * 1000;
      }
    }
    stopMs = bestMs;
  }

  if (stopMs === null) return [];
  const startMs = stopMs - windowMs;

  return sorted.filter((p) => {
    const ms = parseTsMs(p.ts);
    if (ms === null) return false;
    return ms >= startMs && ms < stopMs && isActiveCuttingPoint(p.channels);
  });
}

function percentile(values: number[], pct: number): number | null {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const idx = Math.min(
    sorted.length - 1,
    Math.max(0, Math.floor((sorted.length - 1) * pct))
  );
  return r2(sorted[idx]);
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function calibratePair(args: {
  healthyVals: number[];
  preBreakVals: number[];
  currentWarn: number;
  currentCrit: number;
  minWarn: number;
  maxWarn: number;
  minCrit: number;
  maxCrit: number;
  minGap: number;
  allowCalibration: boolean;
}): {
  calibrated: boolean;
  recommendedWarn: number;
  recommendedCrit: number;
  healthyP90: number | null;
  healthyP95: number | null;
  preBreakP50: number | null;
  preBreakP75: number | null;
} {
  const healthyP90 = percentile(args.healthyVals, 0.9);
  const healthyP95 = percentile(args.healthyVals, 0.95);
  const preBreakP50 = percentile(args.preBreakVals, 0.5);
  const preBreakP75 = percentile(args.preBreakVals, 0.75);

  if (!args.allowCalibration || args.preBreakVals.length === 0) {
    return {
      calibrated: false,
      recommendedWarn: args.currentWarn,
      recommendedCrit: args.currentCrit,
      healthyP90,
      healthyP95,
      preBreakP50,
      preBreakP75,
    };
  }

  const pb50 = preBreakP50!;
  const pb75 = preBreakP75 ?? pb50 * 1.15;
  const h95 = healthyP95 ?? pb50 * 0.65;

  // Place warn between healthy p95 and pre-break p50; place crit near pre-break p75
  const rawWarn = h95 < pb50 ? h95 + (pb50 - h95) * 0.45 : pb50 * 0.85;
  const rawCrit = Math.max(pb75, rawWarn + args.minGap);

  const recommendedWarn = r2(clamp(rawWarn, args.minWarn, args.maxWarn));
  const recommendedCrit = r2(
    clamp(Math.max(rawCrit, recommendedWarn + args.minGap), args.minCrit, args.maxCrit)
  );

  return {
    calibrated: true,
    recommendedWarn,
    recommendedCrit,
    healthyP90,
    healthyP95,
    preBreakP50,
    preBreakP75,
  };
}

/**
 * Analyzes historical confirmed `Wire Break / Splice` operations against healthy cuts
 * to produce 15-minute Pre-Break Forensic cases and legacy-safe calibrated thresholds.
 */
export function computeWireBreakCalibration(args: {
  breakStops: CalibrationBreakInput[];
  telemetryByOp: Map<number, CalibrationOperationTelemetry>;
  currentThresholds: WireGuardThresholds;
  machineCode?: string | null;
}): WireBreakCalibrationReport {
  const machineFilter = args.machineCode?.trim() || null;

  const confirmedBreaks = args.breakStops.filter((st) => {
    if (!isConfirmedWireBreakStop(st.category)) return false;
    const op = args.telemetryByOp.get(st.operation_id);
    if (!op) return false;
    if (machineFilter && op.machineCode !== machineFilter) return false;
    return true;
  });

  const breakOpIds = new Set(confirmedBreaks.map((b) => b.operation_id));
  const forensicCases: PreBreakForensicCase[] = [];

  // High-res pre-break distributions
  const pbDancer: number[] = [];
  const pbSteadyTorque: number[] = [];
  const pbTorqueImb: number[] = [];
  const pbTorqueFeed: number[] = [];
  // Tension is valid on BOTH high_res_5s and legacy_1m
  const pbTensionDrift: number[] = [];
  const pbTensionImb: number[] = [];

  let highResBreakCount = 0;
  let legacyBreakCount = 0;

  for (const br of confirmedBreaks) {
    const op = args.telemetryByOp.get(br.operation_id);
    if (!op || op.points.length === 0) continue;

    const win = extractPreBreakWindow(op.points, br.stopped_at, 15);
    if (win.length === 0) continue;

    const sig = extractWindowStabilitySignals(win, op.plannedTensionN);
    if (sig.resolution === "high_res_5s") {
      highResBreakCount++;
      if (sig.dancerPeak !== null) pbDancer.push(sig.dancerPeak);
      if (sig.steadyTorqueAvgPct !== null) pbSteadyTorque.push(sig.steadyTorqueAvgPct);
      if (sig.torqueImbalancePct !== null) pbTorqueImb.push(sig.torqueImbalancePct);
      if (sig.torqueFeedRatio !== null) pbTorqueFeed.push(sig.torqueFeedRatio);
    } else {
      legacyBreakCount++;
    }

    if (sig.tensionDriftN !== null) pbTensionDrift.push(sig.tensionDriftN);
    if (sig.tensionImbalanceN !== null) pbTensionImb.push(sig.tensionImbalanceN);

    forensicCases.push({
      operationId: op.operationId,
      machineCode: op.machineCode,
      wireSerial: op.wireSerial,
      stoneName: op.stoneName,
      stoppedAt: br.stopped_at,
      depthMm: br.feed_pos_mm ?? sig.depthMm,
      durationMin: br.duration_min,
      resolution: sig.resolution,
      windowPointsCount: win.length,
      dancerPeak: sig.dancerPeak,
      dancerStd: sig.dancerStd,
      tensionDriftN: sig.tensionDriftN,
      tensionImbalanceN: sig.tensionImbalanceN,
      steadyTorqueAvgPct: sig.steadyTorqueAvgPct,
      torqueImbalancePct: sig.torqueImbalancePct,
      torqueFeedRatio: sig.torqueFeedRatio,
    });
  }

  // Healthy baseline distributions from break-free operations
  const hDancer: number[] = [];
  const hTensionDrift: number[] = [];
  const hTensionImb: number[] = [];
  const hSteadyTorque: number[] = [];
  const hTorqueImb: number[] = [];
  const hTorqueFeed: number[] = [];
  let healthyOperationsCount = 0;

  for (const op of args.telemetryByOp.values()) {
    if (breakOpIds.has(op.operationId)) continue;
    if (machineFilter && op.machineCode !== machineFilter) continue;
    if (op.points.length === 0) continue;

    healthyOperationsCount++;
    for (const pt of op.points) {
      const sig = extractWindowStabilitySignals([pt], op.plannedTensionN);
      if (!sig.activeCutting) continue;
      if (sig.resolution === "high_res_5s") {
        if (sig.dancerPeak !== null) hDancer.push(sig.dancerPeak);
        if (sig.steadyTorqueAvgPct !== null) hSteadyTorque.push(sig.steadyTorqueAvgPct);
        if (sig.torqueImbalancePct !== null) hTorqueImb.push(sig.torqueImbalancePct);
        if (sig.torqueFeedRatio !== null) hTorqueFeed.push(sig.torqueFeedRatio);
      }
      if (sig.tensionDriftN !== null) hTensionDrift.push(sig.tensionDriftN);
      if (sig.tensionImbalanceN !== null) hTensionImb.push(sig.tensionImbalanceN);
    }
  }

  const cur = args.currentThresholds;
  const allowHighRes = highResBreakCount > 0;
  const allowTension = highResBreakCount + legacyBreakCount > 0;

  const dancerCal = calibratePair({
    healthyVals: hDancer,
    preBreakVals: pbDancer,
    currentWarn: cur.wbg_dancer_warn,
    currentCrit: cur.wbg_dancer_crit,
    minWarn: 1.0,
    maxWarn: 8.0,
    minCrit: 1.8,
    maxCrit: 12.0,
    minGap: 0.6,
    allowCalibration: allowHighRes,
  });

  const tensionDriftCal = calibratePair({
    healthyVals: hTensionDrift,
    preBreakVals: pbTensionDrift,
    currentWarn: cur.wbg_tension_drift_warn_n,
    currentCrit: cur.wbg_tension_drift_crit_n,
    minWarn: 5,
    maxWarn: 45,
    minCrit: 10,
    maxCrit: 70,
    minGap: 5,
    allowCalibration: allowTension,
  });

  const tensionImbCal = calibratePair({
    healthyVals: hTensionImb,
    preBreakVals: pbTensionImb,
    currentWarn: cur.wbg_tension_imbalance_warn_n,
    currentCrit: cur.wbg_tension_imbalance_crit_n,
    minWarn: 5,
    maxWarn: 40,
    minCrit: 10,
    maxCrit: 60,
    minGap: 4,
    allowCalibration: allowTension,
  });

  const steadyTorqueCal = calibratePair({
    healthyVals: hSteadyTorque,
    preBreakVals: pbSteadyTorque,
    currentWarn: cur.wbg_steady_torque_warn_pct,
    currentCrit: cur.wbg_steady_torque_crit_pct,
    minWarn: 55,
    maxWarn: 88,
    minCrit: 65,
    maxCrit: 98,
    minGap: 6,
    allowCalibration: allowHighRes,
  });

  const torqueImbCal = calibratePair({
    healthyVals: hTorqueImb,
    preBreakVals: pbTorqueImb,
    currentWarn: cur.wbg_torque_imbalance_warn_pct,
    currentCrit: cur.wbg_torque_imbalance_crit_pct,
    minWarn: 6,
    maxWarn: 35,
    minCrit: 12,
    maxCrit: 50,
    minGap: 4,
    allowCalibration: allowHighRes,
  });

  const torqueFeedCal = calibratePair({
    healthyVals: hTorqueFeed,
    preBreakVals: pbTorqueFeed,
    currentWarn: cur.wbg_torque_feed_ratio_warn,
    currentCrit: cur.wbg_torque_feed_ratio_crit,
    minWarn: 35,
    maxWarn: 95,
    minCrit: 45,
    maxCrit: 120,
    minGap: 8,
    allowCalibration: allowHighRes,
  });

  const channels: ChannelCalibrationStat[] = [
    {
      key: "dancer",
      labelEn: "Dancer Oscillation Peak",
      labelAr: "ذروة تذبذب الدانسر",
      unit: "idx",
      warnKey: "wbg_dancer_warn",
      critKey: "wbg_dancer_crit",
      currentWarn: cur.wbg_dancer_warn,
      currentCrit: cur.wbg_dancer_crit,
      ...dancerCal,
      sampleCount: pbDancer.length,
      skippedLegacyCount: legacyBreakCount,
    },
    {
      key: "tension_drift",
      labelEn: "Tension Drift from Recipe",
      labelAr: "انحراف شد السلك عن الوصفة",
      unit: "N",
      warnKey: "wbg_tension_drift_warn_n",
      critKey: "wbg_tension_drift_crit_n",
      currentWarn: cur.wbg_tension_drift_warn_n,
      currentCrit: cur.wbg_tension_drift_crit_n,
      ...tensionDriftCal,
      sampleCount: pbTensionDrift.length,
      skippedLegacyCount: 0,
    },
    {
      key: "tension_imbalance",
      labelEn: "A1/A2 Tension Imbalance",
      labelAr: "فرق الشد بين A1 و A2",
      unit: "N",
      warnKey: "wbg_tension_imbalance_warn_n",
      critKey: "wbg_tension_imbalance_crit_n",
      currentWarn: cur.wbg_tension_imbalance_warn_n,
      currentCrit: cur.wbg_tension_imbalance_crit_n,
      ...tensionImbCal,
      sampleCount: pbTensionImb.length,
      skippedLegacyCount: 0,
    },
    {
      key: "steady_torque",
      labelEn: "Steady-State Cutting Torque",
      labelAr: "عزم القطع الثابت (بدون عكس الاتجاه)",
      unit: "%",
      warnKey: "wbg_steady_torque_warn_pct",
      critKey: "wbg_steady_torque_crit_pct",
      currentWarn: cur.wbg_steady_torque_warn_pct,
      currentCrit: cur.wbg_steady_torque_crit_pct,
      ...steadyTorqueCal,
      sampleCount: pbSteadyTorque.length,
      skippedLegacyCount: legacyBreakCount,
    },
    {
      key: "torque_imbalance",
      labelEn: "Main1–4 Torque Imbalance",
      labelAr: "تفاوت العزم بين المواتير الأربعة",
      unit: "%",
      warnKey: "wbg_torque_imbalance_warn_pct",
      critKey: "wbg_torque_imbalance_crit_pct",
      currentWarn: cur.wbg_torque_imbalance_warn_pct,
      currentCrit: cur.wbg_torque_imbalance_crit_pct,
      ...torqueImbCal,
      sampleCount: pbTorqueImb.length,
      skippedLegacyCount: legacyBreakCount,
    },
    {
      key: "torque_feed_ratio",
      labelEn: "Torque / Feed Resistance Ratio",
      labelAr: "نسبة العزم إلى سرعة النزول",
      unit: "%/mm",
      warnKey: "wbg_torque_feed_ratio_warn",
      critKey: "wbg_torque_feed_ratio_crit",
      currentWarn: cur.wbg_torque_feed_ratio_warn,
      currentCrit: cur.wbg_torque_feed_ratio_crit,
      ...torqueFeedCal,
      sampleCount: pbTorqueFeed.length,
      skippedLegacyCount: legacyBreakCount,
    },
  ];

  const recommendedThresholds: WireGuardThresholds = {
    ...cur,
    wbg_dancer_warn: dancerCal.recommendedWarn,
    wbg_dancer_crit: dancerCal.recommendedCrit,
    wbg_tension_drift_warn_n: tensionDriftCal.recommendedWarn,
    wbg_tension_drift_crit_n: tensionDriftCal.recommendedCrit,
    wbg_tension_imbalance_warn_n: tensionImbCal.recommendedWarn,
    wbg_tension_imbalance_crit_n: tensionImbCal.recommendedCrit,
    wbg_steady_torque_warn_pct: steadyTorqueCal.recommendedWarn,
    wbg_steady_torque_crit_pct: steadyTorqueCal.recommendedCrit,
    wbg_torque_imbalance_warn_pct: torqueImbCal.recommendedWarn,
    wbg_torque_imbalance_crit_pct: torqueImbCal.recommendedCrit,
    wbg_torque_feed_ratio_warn: torqueFeedCal.recommendedWarn,
    wbg_torque_feed_ratio_crit: torqueFeedCal.recommendedCrit,
  };

  const confidence: "low" | "medium" | "high" =
    highResBreakCount >= 10
      ? "high"
      : highResBreakCount >= 3
        ? "medium"
        : "low";

  return {
    machineCode: machineFilter,
    totalBreakStopsAnalyzed: forensicCases.length,
    highResBreakCount,
    legacyBreakCount,
    healthyOperationsCount,
    confidence,
    forensicCases: forensicCases.sort((a, b) => b.operationId - a.operationId),
    channels,
    recommendedThresholds,
  };
}
