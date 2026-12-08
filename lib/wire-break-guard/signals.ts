import type { StabilityResolution, TelemetrySamplePoint, WindowStabilitySignals } from "./types";

export const r2 = (n: number): number => Math.round(n * 100) / 100;

export function getNum(channels: Record<string, number>, pattern: RegExp): number | null {
  for (const [k, v] of Object.entries(channels)) {
    if (pattern.test(k) && typeof v === "number" && Number.isFinite(v)) {
      return v;
    }
  }
  return null;
}

function getMainTorques(channels: Record<string, number>): number[] {
  const out: number[] = [];
  for (const [k, v] of Object.entries(channels)) {
    if (/^main[1-4]\s*torque/i.test(k) && typeof v === "number" && Number.isFinite(v)) {
      const mag = Math.abs(v);
      if (mag > 0.01) out.push(mag);
    }
  }
  return out;
}

function popStdDev(values: number[]): number | null {
  if (values.length < 2) return values.length === 1 ? 0 : null;
  const mean = values.reduce((a, b) => a + b, 0) / values.length;
  const variance =
    values.reduce((acc, v) => acc + (v - mean) * (v - mean), 0) / values.length;
  return Math.sqrt(variance);
}

export function parseIsoMs(ts: string | null | undefined): number | null {
  if (!ts) return null;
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

function isDerivedBucketChannelSet(channels: Record<string, number>): boolean {
  return (
    "Dancer A1 Peak" in channels ||
    "Dancer A2 Peak" in channels ||
    "Steady Torque Avg" in channels ||
    "Tension Imbalance" in channels
  );
}

/**
 * Extracts wire-stability physical signals from either:
 * 1) Pre-aggregated 1-minute high-res bucket(s) containing derived keys (`Dancer A1 Peak`, `Steady Torque Avg`, ...)
 * 2) Raw 5-second live/CSV sample window (strips direction reversals automatically)
 * 3) Legacy 1-minute bucket(s) lacking derived keys (`resolution: "legacy_1m"` — safe conservative fallback)
 */
export function extractWindowStabilitySignals(
  samples: TelemetrySamplePoint[],
  plannedTensionN?: number | null,
  options?: { evaluateLatestCount?: number }
): WindowStabilitySignals {
  const targetTension =
    typeof plannedTensionN === "number" && plannedTensionN > 20
      ? plannedTensionN
      : 180;

  if (!samples || samples.length === 0) {
    return {
      activeCutting: false,
      resolution: "legacy_1m",
      depthMm: null,
      feedVelMmMin: null,
      lineVelMS: null,
      dancerPeak: null,
      dancerStd: null,
      tensionDriftN: null,
      tensionImbalanceN: null,
      steadyTorqueAvgPct: null,
      torqueImbalancePct: null,
      torqueFeedRatio: null,
    };
  }

  const hasDerived = samples.some((s) => isDerivedBucketChannelSet(s.channels));
  // Detect multi-sample raw 5s stream (sub-minute timestamps or >=2 samples within <= 30s)
  let isRaw5s = false;
  if (!hasDerived && samples.length >= 2) {
    const t0 = parseIsoMs(samples[0].ts);
    const t1 = parseIsoMs(samples[1].ts);
    if (t0 !== null && t1 !== null && Math.abs(t1 - t0) > 0 && Math.abs(t1 - t0) <= 30_000) {
      isRaw5s = true;
    } else if (samples.some((s) => !s.ts.endsWith(":00"))) {
      isRaw5s = true;
    }
  } else if (!hasDerived && samples.length === 1 && !samples[0].ts.endsWith(":00")) {
    isRaw5s = true;
  }

  const resolution: StabilityResolution = hasDerived || isRaw5s ? "high_res_5s" : "legacy_1m";

  // Active cutting gate: check latest & active samples
  const activePoints = samples.filter((s) => {
    const fv = getNum(s.channels, /^feed (?:actual )?vel/i);
    const lv = getNum(s.channels, /^line (?:actual )?vel/i);
    return fv !== null && fv > 0.005 && lv !== null && Math.abs(lv) > 1.0;
  });

  // Immediately gate out stopped/retracting saws on the latest sample (never carry stale peaks after stop!)
  const latest = samples[samples.length - 1];
  const latestFv = getNum(latest.channels, /^feed (?:actual )?vel/i);
  const latestLv = getNum(latest.channels, /^line (?:actual )?vel/i);
  const latestIsRetractOrStop =
    (latestFv !== null && latestFv <= 0.005) ||
    (latestLv !== null && Math.abs(latestLv) <= 0.05 && (latestFv === null || latestFv <= 0.005));

  const depthMm =
    getNum(latest.channels, /^feed cutting pos/i) ??
    getNum(latest.channels, /^feed abs pos/i);

  if (
    activePoints.length === 0 ||
    (samples.length === 1 && latestIsRetractOrStop) ||
    (isRaw5s && latestFv !== null && latestFv <= 0.005)
  ) {
    return {
      activeCutting: false,
      resolution,
      depthMm,
      feedVelMmMin: latestFv,
      lineVelMS: latestLv !== null ? Math.abs(latestLv) : null,
      dancerPeak: null,
      dancerStd: null,
      tensionDriftN: null,
      tensionImbalanceN: null,
      steadyTorqueAvgPct: null,
      torqueImbalancePct: null,
      torqueFeedRatio: null,
    };
  }

  // Feed & Line speeds on active points (use full context window for steady p90LineVel)
  const lineVels = activePoints
    .map((p) => getNum(p.channels, /^line (?:actual )?vel/i))
    .filter((v): v is number => v !== null)
    .map((v) => Math.abs(v));

  const sortedLv = [...lineVels].sort((a, b) => a - b);
  const p90LineVel =
    sortedLv.length > 0
      ? sortedLv[Math.floor((sortedLv.length - 1) * 0.9)]
      : null;
  const lineVelMS = p90LineVel !== null ? r2(p90LineVel) : null;

  const evalCount =
    options?.evaluateLatestCount && options.evaluateLatestCount > 0
      ? Math.min(samples.length, options.evaluateLatestCount)
      : samples.length;
  const evalStartIdx = samples.length - evalCount;
  const evalSlice = samples.slice(evalStartIdx);
  const evalActivePoints = evalSlice.filter((s) => {
    const fv = getNum(s.channels, /^feed (?:actual )?vel/i);
    const lv = getNum(s.channels, /^line (?:actual )?vel/i);
    return fv !== null && fv > 0.005 && lv !== null && Math.abs(lv) > 1.0;
  });
  const feedPool = evalActivePoints.length > 0 ? evalActivePoints : activePoints;
  const feedVels = feedPool
    .map((p) => getNum(p.channels, /^feed (?:actual )?vel/i))
    .filter((v): v is number => v !== null && v > 0.005);
  const feedVelMmMin =
    feedVels.length > 0
      ? r2(feedVels.reduce((a, b) => a + b, 0) / feedVels.length)
      : null;

  if (hasDerived) {
    // Aggregate directly from high-res derived bucket keys
    const dancerPeaks: number[] = [];
    const dancerStds: number[] = [];
    const tensionDrifts: number[] = [];
    const tensionImbs: number[] = [];
    const steadyTorques: number[] = [];
    const torqueImbs: number[] = [];

    for (const p of activePoints) {
      const c = p.channels;
      const dp1 = c["Dancer A1 Peak"];
      const dp2 = c["Dancer A2 Peak"];
      if (typeof dp1 === "number" && Number.isFinite(dp1)) dancerPeaks.push(dp1);
      if (typeof dp2 === "number" && Number.isFinite(dp2)) dancerPeaks.push(dp2);

      const ds1 = c["Dancer A1 Std"];
      const ds2 = c["Dancer A2 Std"];
      if (typeof ds1 === "number" && Number.isFinite(ds1)) dancerStds.push(ds1);
      if (typeof ds2 === "number" && Number.isFinite(ds2)) dancerStds.push(ds2);

      const td1 = c["Tension A1 Dev"];
      const td2 = c["Tension A2 Dev"];
      if (typeof td1 === "number" && Number.isFinite(td1)) tensionDrifts.push(td1);
      if (typeof td2 === "number" && Number.isFinite(td2)) tensionDrifts.push(td2);

      const ti = c["Tension Imbalance"];
      if (typeof ti === "number" && Number.isFinite(ti)) tensionImbs.push(ti);

      const st = c["Steady Torque Avg"];
      if (typeof st === "number" && Number.isFinite(st)) steadyTorques.push(st);

      const tqi = c["Torque Imbalance"];
      if (typeof tqi === "number" && Number.isFinite(tqi)) torqueImbs.push(tqi);
    }

    const steadyTorqueAvgPct =
      steadyTorques.length > 0
        ? r2(steadyTorques.reduce((a, b) => a + b, 0) / steadyTorques.length)
        : null;
    const torqueFeedRatio =
      steadyTorqueAvgPct !== null && feedVelMmMin !== null && feedVelMmMin >= 0.9
        ? r2(steadyTorqueAvgPct / feedVelMmMin)
        : null;

    return {
      activeCutting: true,
      resolution: "high_res_5s",
      depthMm,
      feedVelMmMin,
      lineVelMS,
      dancerPeak: dancerPeaks.length > 0 ? r2(Math.max(...dancerPeaks)) : null,
      dancerStd: dancerStds.length > 0 ? r2(Math.max(...dancerStds)) : null,
      tensionDriftN: tensionDrifts.length > 0 ? r2(Math.max(...tensionDrifts)) : null,
      tensionImbalanceN: tensionImbs.length > 0 ? r2(Math.max(...tensionImbs)) : null,
      steadyTorqueAvgPct,
      torqueImbalancePct: torqueImbs.length > 0 ? r2(Math.max(...torqueImbs)) : null,
      torqueFeedRatio,
    };
  }

  if (isRaw5s) {
    // Raw 5-second window:
    //  - Score instantaneous peaks ONLY on evalSlice (latest batch) so a single 5s glitch never
    //    lingers across subsequent healthy polls in the 90s context buffer.
    //  - Strip BOTH direction reversals AND immediate post-reversal acceleration torque surges
    //    (|lv(t) - lv(t-1)| > 1.5 m/s or sign flip or |lv(t)| < 0.85 * p90).
    const dancerA1Context: number[] = [];
    const dancerA2Context: number[] = [];
    const dancerEvalAbs: number[] = [];
    const tensionDrifts: number[] = [];
    const tensionImbs: number[] = [];
    const steadyTorques: number[] = [];
    const torqueImbs: number[] = [];

    const steadyThresholdLv = p90LineVel !== null ? p90LineVel * 0.85 : 1.0;

    for (let idx = 0; idx < samples.length; idx++) {
      const p = samples[idx];
      const c = p.channels;
      const fv = getNum(c, /^feed (?:actual )?vel/i);
      const lv = getNum(c, /^line (?:actual )?vel/i);
      const isActive = fv !== null && fv > 0.005 && lv !== null && Math.abs(lv) > 1.0;
      if (!isActive) continue;

      const d1 = getNum(c, /^dancer a1$/i);
      const d2 = getNum(c, /^dancer a2$/i);
      if (d1 !== null) dancerA1Context.push(d1);
      if (d2 !== null) dancerA2Context.push(d2);

      if (idx < evalStartIdx) continue;

      if (d1 !== null) dancerEvalAbs.push(Math.abs(d1));
      if (d2 !== null) dancerEvalAbs.push(Math.abs(d2));

      const t1 = getNum(c, /^tension a1$/i);
      const t2 = getNum(c, /^tension a2$/i);
      if (t1 !== null && t1 > 0) tensionDrifts.push(Math.abs(t1 - targetTension));
      if (t2 !== null && t2 > 0) tensionDrifts.push(Math.abs(t2 - targetTension));
      if (t1 !== null && t2 !== null && t1 > 0 && t2 > 0) {
        tensionImbs.push(Math.abs(t1 - t2));
      }

      // Check steady velocity & no post-reversal acceleration surge against previous sample
      const prevLv = idx > 0 ? getNum(samples[idx - 1].channels, /^line (?:actual )?vel/i) : null;
      const sameSignPrev =
        prevLv === null || Math.abs(prevLv) <= 1.0
          ? prevLv === null
          : Math.sign(lv) === Math.sign(prevLv);
      const accelFromPrev = prevLv !== null ? Math.abs(lv - prevLv) : 0;

      const isSteady =
        Math.abs(lv) >= steadyThresholdLv &&
        sameSignPrev &&
        accelFromPrev <= 1.5;

      if (isSteady) {
        const torques = getMainTorques(c);
        if (torques.length > 0) {
          steadyTorques.push(torques.reduce((a, b) => a + b, 0) / torques.length);
          if (torques.length >= 2) {
            torqueImbs.push(Math.max(...torques) - Math.min(...torques));
          }
        }
      }
    }

    const stds = [popStdDev(dancerA1Context), popStdDev(dancerA2Context)].filter(
      (v): v is number => v !== null
    );

    const steadyTorqueAvgPct =
      steadyTorques.length > 0
        ? r2(steadyTorques.reduce((a, b) => a + b, 0) / steadyTorques.length)
        : null;
    const torqueFeedRatio =
      steadyTorqueAvgPct !== null && feedVelMmMin !== null && feedVelMmMin >= 0.9
        ? r2(steadyTorqueAvgPct / feedVelMmMin)
        : null;

    return {
      activeCutting: true,
      resolution: "high_res_5s",
      depthMm,
      feedVelMmMin,
      lineVelMS,
      dancerPeak: dancerEvalAbs.length > 0 ? r2(Math.max(...dancerEvalAbs)) : null,
      dancerStd: stds.length > 0 ? r2(Math.max(...stds)) : null,
      tensionDriftN: tensionDrifts.length > 0 ? r2(Math.max(...tensionDrifts)) : null,
      tensionImbalanceN: tensionImbs.length > 0 ? r2(Math.max(...tensionImbs)) : null,
      steadyTorqueAvgPct,
      torqueImbalancePct: torqueImbs.length > 0 ? r2(Math.max(...torqueImbs)) : null,
      torqueFeedRatio,
    };
  }

  // Legacy 1-minute bucket fallback:
  // ONLY Tension drift & Tension imbalance are physically reliable in legacy_1m buckets;
  // averaged Dancer cancels to ~0 and peak Torque captures ~108% reversals, so leave those null.
  const tensionDrifts: number[] = [];
  const tensionImbs: number[] = [];
  for (const p of activePoints) {
    const t1 = getNum(p.channels, /^tension a1$/i);
    const t2 = getNum(p.channels, /^tension a2$/i);
    if (t1 !== null && t1 > 0) tensionDrifts.push(Math.abs(t1 - targetTension));
    if (t2 !== null && t2 > 0) tensionDrifts.push(Math.abs(t2 - targetTension));
    if (t1 !== null && t2 !== null && t1 > 0 && t2 > 0) {
      tensionImbs.push(Math.abs(t1 - t2));
    }
  }

  return {
    activeCutting: true,
    resolution: "legacy_1m",
    depthMm,
    feedVelMmMin,
    lineVelMS,
    dancerPeak: null,
    dancerStd: null,
    tensionDriftN: tensionDrifts.length > 0 ? r2(Math.max(...tensionDrifts)) : null,
    tensionImbalanceN: tensionImbs.length > 0 ? r2(Math.max(...tensionImbs)) : null,
    steadyTorqueAvgPct: null,
    torqueImbalancePct: null,
    torqueFeedRatio: null,
  };
}

