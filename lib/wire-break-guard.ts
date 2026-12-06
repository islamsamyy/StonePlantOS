import type { WireGuardThresholds } from "./platform-config";
import type { RiskTier } from "./analytics/groove-intelligence";

export type WireGuardRiskLevel = "safe" | "watch" | "warning" | "critical";
export type SignalSeverity = "normal" | "warn" | "crit" | "extreme";
export type StabilityResolution = "high_res_5s" | "legacy_1m";

export interface TelemetrySamplePoint {
  ts: string;
  channels: Record<string, number>;
}

export interface WindowStabilitySignals {
  activeCutting: boolean;
  resolution: StabilityResolution;
  depthMm: number | null;
  feedVelMmMin: number | null;
  lineVelMS: number | null;
  dancerPeak: number | null;
  dancerStd: number | null;
  tensionDriftN: number | null;
  tensionImbalanceN: number | null;
  steadyTorqueAvgPct: number | null;
  torqueImbalancePct: number | null;
  torqueFeedRatio: number | null;
  torqueSlopePctPerMin?: number | null;
}

export interface WireGuardContext {
  wireUrgency?: "healthy" | "inspect" | "retire" | null;
  wirePriorBreaks?: number | null;
  grooveWearStage?: "early" | "mid" | "late" | "overdue" | null;
  grooveRiskTier?: RiskTier | null;
}

export interface SignalBreakdown {
  dancer: SignalSeverity;
  tension: SignalSeverity;
  steadyTorque: SignalSeverity;
  torqueImbalance: SignalSeverity;
  torqueFeedRatio: SignalSeverity;
}

export interface WireGuardEvaluation {
  activeCutting: boolean;
  resolution: StabilityResolution;
  riskScore: number;
  riskLevel: WireGuardRiskLevel;
  criticalSignalCount: number;
  hasExtremeSignal: boolean;
  signals: WindowStabilitySignals;
  breakdown: SignalBreakdown;
  reasonsEn: string[];
  reasonsAr: string[];
  recommendedActionEn: string;
  recommendedActionAr: string;
}

export interface LiveDebounceState {
  consecutive_crit_windows: number;
  consecutive_multi_crit_windows: number;
  consecutive_extreme_windows: number;
  last_andon_at: string | null;
  last_sample_ts?: string | null;
  last_risk_level?: WireGuardRiskLevel | null;
  last_event_at?: string | null;
}

export interface LiveDebounceResult {
  nextState: LiveDebounceState;
  effectiveRiskScore: number;
  effectiveRiskLevel: WireGuardRiskLevel;
  shouldTriggerAndon: boolean;
  suppressedByCooldown: boolean;
  recommendedActionEn: string;
  recommendedActionAr: string;
}

export type NearMissEvent = {
  ts: string;
  depth_mm: number | null;
  risk_score: number;
  risk_level: "warning" | "critical";
  reasons_en: string[];
  reasons_ar: string[];
  recommended_action_en: string;
  recommended_action_ar: string;
  signals: {
    dancerPeak: number | null;
    dancerStd: number | null;
    tensionDriftN: number | null;
    tensionImbalanceN: number | null;
    steadyTorqueAvgPct: number | null;
    torqueImbalancePct: number | null;
    torqueFeedRatio: number | null;
  };
};

export type WireStabilitySummary = {
  resolution: StabilityResolution;
  max_dancer_peak: number | null;
  max_dancer_std: number | null;
  max_tension_drift_n: number | null;
  max_tension_imbalance_n: number | null;
  steady_torque_avg_pct: number | null;
  steady_torque_peak_pct: number | null;
  torque_trend_pct_per_h: number | null;
  max_torque_imbalance_pct: number | null;
  peak_risk_score: number;
  peak_risk_level: WireGuardRiskLevel;
  peak_risk_at: string | null;
  peak_risk_depth_mm: number | null;
  near_miss_count: number;
  near_miss_events: NearMissEvent[];
};

export interface PreCutRiskInput {
  wireLifeRemainingPct?: number | null;
  wirePriorBreaks?: number | null;
  grooveWearStage?: "early" | "mid" | "late" | "overdue" | null;
  grooveUseWearPct?: number | null;
  stoneName?: string | null;
  stoneHardness?: number | null;
  plannedFeedVelMmMin?: number | null;
  plannedLineVelMS?: number | null;
  plannedTensionN?: number | null;
  benchmarkBreakFreeFeedMmMin?: number | null;
  benchmarkBreakFreeTensionN?: number | null;
}

export interface PreCutRiskResult {
  riskScore: number;
  riskLevel: WireGuardRiskLevel;
  factorsEn: string[];
  factorsAr: string[];
  recommendedFeedVelMmMin: number | null;
  recommendedTensionN: number | null;
  advisoryEn: string;
  advisoryAr: string;
}

const r2 = (n: number): number => Math.round(n * 100) / 100;

function getNum(channels: Record<string, number>, pattern: RegExp): number | null {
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

function parseIsoMs(ts: string | null | undefined): number | null {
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

function classifySignal(
  value: number | null,
  warn: number,
  crit: number,
  extreme: number
): SignalSeverity {
  if (value === null || !Number.isFinite(value)) return "normal";
  if (value >= extreme) return "extreme";
  if (value >= crit) return "crit";
  if (value >= warn) return "warn";
  return "normal";
}

function maxSeverity(a: SignalSeverity, b: SignalSeverity): SignalSeverity {
  const rank: Record<SignalSeverity, number> = {
    normal: 0,
    warn: 1,
    crit: 2,
    extreme: 3,
  };
  return rank[a] >= rank[b] ? a : b;
}

function scoreSignal(
  value: number | null,
  warn: number,
  crit: number,
  maxPts: number
): number {
  if (value === null || !Number.isFinite(value) || value <= warn * 0.6) return 0;
  if (value < warn) {
    return ((value - warn * 0.6) / Math.max(0.01, warn * 0.4)) * (maxPts * 0.35);
  }
  if (value < crit) {
    return (
      maxPts * 0.35 +
      ((value - warn) / Math.max(0.01, crit - warn)) * (maxPts * 0.45)
    );
  }
  const over = Math.min(1, (value - crit) / Math.max(0.01, crit * 0.5));
  return maxPts * 0.8 + over * (maxPts * 0.2);
}

export function levelFromScore(score: number): WireGuardRiskLevel {
  if (score >= 85) return "critical";
  if (score >= 65) return "warning";
  if (score >= 40) return "watch";
  return "safe";
}

function buildRecommendedActions(level: WireGuardRiskLevel, reasonsCount: number): {
  en: string;
  ar: string;
} {
  if (level === "critical") {
    return {
      en: "STOP SAW IMMEDIATELY — inspect wire tension, coolant flow, and rollers before resuming.",
      ar: "أوقف الماكينة فوراً — افحص شد السلك ومياه التبريد والرولر قبل استئناف القطع.",
    };
  }
  if (level === "warning") {
    return {
      en: "Reduce Feed Velocity by 15–20% and verify coolant flow & wire tension immediately.",
      ar: "خفّض سرعة النزول (Feed) بنسبة 15–20% وراجع مياه التبريد وشد السلك فوراً.",
    };
  }
  if (level === "watch" && reasonsCount > 0) {
    return {
      en: "Monitor closely — early wire stress detected; prepare to slow down feed if trend continues.",
      ar: "راقب الماكينة عن قرب — بداية إجهاد على السلك؛ استعد لتهدية النزول لو استمر الارتفاع.",
    };
  }
  return {
    en: "Cutting parameters stable — continue normal operation.",
    ar: "مؤشرات القطع مستقرة — استمر في التشغيل الطبيعي.",
  };
}

/**
 * Pure deterministic physics-based window evaluator with mathematical floor overrides.
 */
export function evaluateWireBreakWindow(
  signals: WindowStabilitySignals,
  thresholds: WireGuardThresholds,
  context?: WireGuardContext
): WireGuardEvaluation {
  if (!signals.activeCutting) {
    return {
      activeCutting: false,
      resolution: signals.resolution,
      riskScore: 0,
      riskLevel: "safe",
      criticalSignalCount: 0,
      hasExtremeSignal: false,
      signals,
      breakdown: {
        dancer: "normal",
        tension: "normal",
        steadyTorque: "normal",
        torqueImbalance: "normal",
        torqueFeedRatio: "normal",
      },
      reasonsEn: [],
      reasonsAr: [],
      recommendedActionEn: "Saw idle or retracting — monitoring paused.",
      recommendedActionAr: "الماكينة متوقفة أو في وضع الرجوع — المراقبة في وضع الاستعداد.",
    };
  }

  const reasonsEn: string[] = [];
  const reasonsAr: string[] = [];

  // 1. Dancer instability (0–30 pts)
  const dancerSev = classifySignal(
    signals.dancerPeak,
    thresholds.wbg_dancer_warn,
    thresholds.wbg_dancer_crit,
    thresholds.wbg_dancer_crit * 1.5
  );
  const dancerPts = scoreSignal(
    signals.dancerPeak,
    thresholds.wbg_dancer_warn,
    thresholds.wbg_dancer_crit,
    30
  );
  if (dancerSev !== "normal" && signals.dancerPeak !== null) {
    reasonsEn.push(
      `Dancer oscillation spike (${signals.dancerPeak.toFixed(2)} vs limit ${thresholds.wbg_dancer_crit})`
    );
    reasonsAr.push(
      `تذبذب عالي في ذراع الدانسر (${signals.dancerPeak.toFixed(2)} مقابل الحد ${thresholds.wbg_dancer_crit})`
    );
  }

  // 2. Tension drift & A1/A2 imbalance (0–25 pts)
  const driftSev = classifySignal(
    signals.tensionDriftN,
    thresholds.wbg_tension_drift_warn_n,
    thresholds.wbg_tension_drift_crit_n,
    thresholds.wbg_tension_drift_crit_n * 1.6
  );
  const imbSev = classifySignal(
    signals.tensionImbalanceN,
    thresholds.wbg_tension_imbalance_warn_n,
    thresholds.wbg_tension_imbalance_crit_n,
    thresholds.wbg_tension_imbalance_crit_n * 1.6
  );
  const tensionSev = maxSeverity(driftSev, imbSev);
  const tensionPts = Math.max(
    scoreSignal(
      signals.tensionDriftN,
      thresholds.wbg_tension_drift_warn_n,
      thresholds.wbg_tension_drift_crit_n,
      25
    ),
    scoreSignal(
      signals.tensionImbalanceN,
      thresholds.wbg_tension_imbalance_warn_n,
      thresholds.wbg_tension_imbalance_crit_n,
      25
    )
  );
  if (driftSev !== "normal" && signals.tensionDriftN !== null) {
    reasonsEn.push(
      `Tension drift ±${signals.tensionDriftN.toFixed(1)} N from recipe (limit ${thresholds.wbg_tension_drift_crit_n} N)`
    );
    reasonsAr.push(
      `انحراف شد السلك بمقدار ${signals.tensionDriftN.toFixed(1)} نيوتن عن الوصفة (الحد ${thresholds.wbg_tension_drift_crit_n} نيوتن)`
    );
  }
  if (imbSev !== "normal" && signals.tensionImbalanceN !== null) {
    reasonsEn.push(
      `A1/A2 tension imbalance ${signals.tensionImbalanceN.toFixed(1)} N (limit ${thresholds.wbg_tension_imbalance_crit_n} N)`
    );
    reasonsAr.push(
      `فرق شد بين A1 و A2 بمقدار ${signals.tensionImbalanceN.toFixed(1)} نيوتن (الحد ${thresholds.wbg_tension_imbalance_crit_n} نيوتن)`
    );
  }

  // 3. Steady-state cutting torque (0–25 pts)
  const steadyTorqueExtreme = Math.max(96, thresholds.wbg_steady_torque_crit_pct * 1.13);
  const torqueSev = classifySignal(
    signals.steadyTorqueAvgPct,
    thresholds.wbg_steady_torque_warn_pct,
    thresholds.wbg_steady_torque_crit_pct,
    steadyTorqueExtreme
  );
  const torquePts = scoreSignal(
    signals.steadyTorqueAvgPct,
    thresholds.wbg_steady_torque_warn_pct,
    thresholds.wbg_steady_torque_crit_pct,
    25
  );
  if (torqueSev !== "normal" && signals.steadyTorqueAvgPct !== null) {
    reasonsEn.push(
      `High steady cutting torque ${signals.steadyTorqueAvgPct.toFixed(1)}% (limit ${thresholds.wbg_steady_torque_crit_pct}%)`
    );
    reasonsAr.push(
      `ارتفاع عزم القطع الثابت إلى ${signals.steadyTorqueAvgPct.toFixed(1)}% (الحد ${thresholds.wbg_steady_torque_crit_pct}%)`
    );
  }

  // 4. Inter-motor torque imbalance (0–10 pts)
  const torqueImbSev = classifySignal(
    signals.torqueImbalancePct,
    thresholds.wbg_torque_imbalance_warn_pct,
    thresholds.wbg_torque_imbalance_crit_pct,
    thresholds.wbg_torque_imbalance_crit_pct * 1.5
  );
  const torqueImbPts = scoreSignal(
    signals.torqueImbalancePct,
    thresholds.wbg_torque_imbalance_warn_pct,
    thresholds.wbg_torque_imbalance_crit_pct,
    10
  );
  if (torqueImbSev !== "normal" && signals.torqueImbalancePct !== null) {
    reasonsEn.push(
      `Main motor torque spread ${signals.torqueImbalancePct.toFixed(1)}% (limit ${thresholds.wbg_torque_imbalance_crit_pct}%)`
    );
    reasonsAr.push(
      `تفاوت عزم بين المواتير الرئيسية ${signals.torqueImbalancePct.toFixed(1)}% (الحد ${thresholds.wbg_torque_imbalance_crit_pct}%)`
    );
  }

  // 5. Torque-to-Feed resistance ratio (0–10 pts)
  // Gate to full-feed steady cutting (>= 0.9 mm/min) so startup ramp-up or protective slow-down
  // never causes a false alarm, and require elevated Steady Torque before classifying as extreme.
  const effectiveRatio =
    signals.feedVelMmMin !== null && signals.feedVelMmMin >= 0.9
      ? signals.torqueFeedRatio
      : null;
  const rawRatioSev = classifySignal(
    effectiveRatio,
    thresholds.wbg_torque_feed_ratio_warn,
    thresholds.wbg_torque_feed_ratio_crit,
    Math.max(85, thresholds.wbg_torque_feed_ratio_crit * 1.3)
  );
  const ratioSev: SignalSeverity =
    rawRatioSev === "extreme" &&
    (signals.steadyTorqueAvgPct ?? 0) < thresholds.wbg_steady_torque_warn_pct
      ? "crit"
      : rawRatioSev;
  const ratioPts = scoreSignal(
    effectiveRatio,
    thresholds.wbg_torque_feed_ratio_warn,
    thresholds.wbg_torque_feed_ratio_crit,
    10
  );
  if (ratioSev !== "normal" && effectiveRatio !== null) {
    reasonsEn.push(
      `High cutting resistance Torque/Feed ratio ${effectiveRatio.toFixed(1)} (limit ${thresholds.wbg_torque_feed_ratio_crit})`
    );
    reasonsAr.push(
      `مقاومة قطع مرتفعة (نسبة العزم إلى النزول ${effectiveRatio.toFixed(1)} مقابل الحد ${thresholds.wbg_torque_feed_ratio_crit})`
    );
  }

  // Context modifier (+0..10 pts when wire or groove is near end of life)
  let contextPts = 0;
  if (context?.wireUrgency === "retire") contextPts += 6;
  else if (context?.wireUrgency === "inspect") contextPts += 3;
  if ((context?.wirePriorBreaks ?? 0) >= 2) contextPts += 2;
  if (context?.grooveWearStage === "overdue" || context?.grooveRiskTier === "critical") {
    contextPts += 4;
  } else if (context?.grooveWearStage === "late" || context?.grooveRiskTier === "warning") {
    contextPts += 2;
  }
  contextPts = Math.min(10, contextPts);

  const breakdown: SignalBreakdown = {
    dancer: dancerSev,
    tension: tensionSev,
    steadyTorque: torqueSev,
    torqueImbalance: torqueImbSev,
    torqueFeedRatio: ratioSev,
  };

  const severities = Object.values(breakdown);
  const warnOrHigherCount = severities.filter((s) => s !== "normal").length;
  const criticalSignalCount = severities.filter(
    (s) => s === "crit" || s === "extreme"
  ).length;
  const hasExtremeSignal = severities.some((s) => s === "extreme");

  let score = dancerPts + tensionPts + torquePts + torqueImbPts + ratioPts;
  // Apply context modifier only when at least one live signal is elevated
  if (warnOrHigherCount > 0) {
    score += contextPts;
  }

  // Consistency floor overrides per Spec §5.2
  if (warnOrHigherCount >= 1) score = Math.max(score, 45);
  if (criticalSignalCount >= 1) score = Math.max(score, 70);
  if (criticalSignalCount >= 2 || hasExtremeSignal) {
    // Instantaneous score shows high warning/critical; sustained confirmation in debounce elevates to >=90
    score = Math.max(score, criticalSignalCount >= 2 ? 85 : 80);
  }

  score = Math.max(0, Math.min(100, Math.round(score)));
  const riskLevel = levelFromScore(score);
  const actions = buildRecommendedActions(riskLevel, reasonsEn.length);

  return {
    activeCutting: true,
    resolution: signals.resolution,
    riskScore: score,
    riskLevel,
    criticalSignalCount,
    hasExtremeSignal,
    signals,
    breakdown,
    reasonsEn,
    reasonsAr,
    recommendedActionEn: actions.en,
    recommendedActionAr: actions.ar,
  };
}

export function createInitialDebounceState(): LiveDebounceState {
  return {
    consecutive_crit_windows: 0,
    consecutive_multi_crit_windows: 0,
    consecutive_extreme_windows: 0,
    last_andon_at: null,
  };
}

/**
 * Advances per-operation live debounce streak & cooldown logic.
 * Prevents single-sample false alarms while guaranteeing fast STOP escalation for:
 *  - Composite score >= 85 sustained across `wbg_sustain_windows`
 *  - Single catastrophic `extreme` signal sustained across `wbg_sustain_windows`
 *  - 2+ independent critical signals sustained across 2 consecutive windows (fast path)
 */
export function advanceLiveDebounceState(
  prev: LiveDebounceState,
  evaluation: WireGuardEvaluation,
  thresholds: WireGuardThresholds,
  nowIso: string
): LiveDebounceResult {
  if (!evaluation.activeCutting) {
    return {
      nextState: {
        consecutive_crit_windows: 0,
        consecutive_multi_crit_windows: 0,
        consecutive_extreme_windows: 0,
        last_andon_at: prev.last_andon_at,
      },
      effectiveRiskScore: 0,
      effectiveRiskLevel: "safe",
      shouldTriggerAndon: false,
      suppressedByCooldown: false,
      recommendedActionEn: evaluation.recommendedActionEn,
      recommendedActionAr: evaluation.recommendedActionAr,
    };
  }

  const sustain = Math.max(1, Math.round(thresholds.wbg_sustain_windows));
  const nextCrit =
    evaluation.riskScore >= 85 ? prev.consecutive_crit_windows + 1 : 0;
  const nextMultiCrit =
    evaluation.criticalSignalCount >= 2
      ? prev.consecutive_multi_crit_windows + 1
      : 0;
  const nextExtreme = evaluation.hasExtremeSignal
    ? prev.consecutive_extreme_windows + 1
    : 0;

  const sustainedStopCondition =
    nextCrit >= sustain || nextMultiCrit >= 2 || nextExtreme >= sustain;

  // Before sustain passes, cap effective level at `warning` (84) so a 1-sample glitch never emits critical stop
  let effectiveRiskScore = evaluation.riskScore;
  let effectiveRiskLevel = evaluation.riskLevel;

  if (sustainedStopCondition) {
    effectiveRiskScore = Math.max(effectiveRiskScore, 90);
    effectiveRiskLevel = "critical";
  } else if (effectiveRiskLevel === "critical") {
    effectiveRiskScore = Math.min(effectiveRiskScore, 84);
    effectiveRiskLevel = "warning";
  }

  // Cooldown check
  let suppressedByCooldown = false;
  let shouldTriggerAndon = false;
  let nextLastAndonAt = prev.last_andon_at;

  if (sustainedStopCondition) {
    const nowMs = parseIsoMs(nowIso) ?? Date.now();
    const lastMs = parseIsoMs(prev.last_andon_at);
    const cooldownMs = Math.max(1, thresholds.wbg_alert_cooldown_min) * 60_000;
    if (lastMs !== null && nowMs - lastMs < cooldownMs) {
      suppressedByCooldown = true;
      shouldTriggerAndon = false;
    } else {
      shouldTriggerAndon = true;
      nextLastAndonAt = nowIso;
    }
  }

  const actions = buildRecommendedActions(
    effectiveRiskLevel,
    evaluation.reasonsEn.length
  );

  return {
    nextState: {
      consecutive_crit_windows: nextCrit,
      consecutive_multi_crit_windows: nextMultiCrit,
      consecutive_extreme_windows: nextExtreme,
      last_andon_at: nextLastAndonAt,
    },
    effectiveRiskScore,
    effectiveRiskLevel,
    shouldTriggerAndon,
    suppressedByCooldown,
    recommendedActionEn: actions.en,
    recommendedActionAr: actions.ar,
  };
}

function plannedTensionForDepth(
  depthMm: number | null,
  steps: Array<{
    feed_pos_mm?: number | null;
    a1_tension_n?: number | null;
    a2_tension_n?: number | null;
  }>
): number {
  if (!steps || steps.length === 0) return 180;
  const sorted = [...steps]
    .filter((s) => typeof s.feed_pos_mm === "number")
    .sort((a, b) => (a.feed_pos_mm ?? 0) - (b.feed_pos_mm ?? 0));
  let chosen = sorted[0] ?? steps[0];
  if (depthMm !== null) {
    for (const s of sorted) {
      if ((s.feed_pos_mm ?? 0) <= depthMm) chosen = s;
    }
  }
  const t1 = chosen?.a1_tension_n ?? null;
  const t2 = chosen?.a2_tension_n ?? null;
  if (t1 && t1 > 20 && t2 && t2 > 20) return (t1 + t2) / 2;
  if (t1 && t1 > 20) return t1;
  if (t2 && t2 > 20) return t2;
  return 180;
}

/**
 * Evaluates a full operation's telemetry series (CSV ingest / backfill) to produce
 * `operation_telemetry_summary.wire_stability` and top Near-Miss events.
 */
export function evaluateOperationStabilitySeries(
  points: TelemetrySamplePoint[],
  steps: Array<{
    feed_pos_mm?: number | null;
    a1_tension_n?: number | null;
    a2_tension_n?: number | null;
  }>,
  thresholds: WireGuardThresholds,
  context?: WireGuardContext
): WireStabilitySummary {
  if (!points || points.length === 0) {
    return {
      resolution: "legacy_1m",
      max_dancer_peak: null,
      max_dancer_std: null,
      max_tension_drift_n: null,
      max_tension_imbalance_n: null,
      steady_torque_avg_pct: null,
      steady_torque_peak_pct: null,
      torque_trend_pct_per_h: null,
      max_torque_imbalance_pct: null,
      peak_risk_score: 0,
      peak_risk_level: "safe",
      peak_risk_at: null,
      peak_risk_depth_mm: null,
      near_miss_count: 0,
      near_miss_events: [],
    };
  }

  let resolution: StabilityResolution = "legacy_1m";
  let maxDancerPeak: number | null = null;
  let maxDancerStd: number | null = null;
  let maxTensionDrift: number | null = null;
  let maxTensionImb: number | null = null;
  let maxTorqueImb: number | null = null;
  let steadyTorquePeak: number | null = null;
  const steadyTorqueSeries: Array<{ hourOffset: number; val: number }> = [];
  const t0Ms = parseIsoMs(points[0].ts);

  let peakRiskScore = 0;
  let peakRiskLevel: WireGuardRiskLevel = "safe";
  let peakRiskAt: string | null = null;
  let peakRiskDepth: number | null = null;

  const nearMisses: NearMissEvent[] = [];

  for (const pt of points) {
    const depth =
      getNum(pt.channels, /^feed cutting pos/i) ??
      getNum(pt.channels, /^feed abs pos/i);
    const plannedT = plannedTensionForDepth(depth, steps);
    const sig = extractWindowStabilitySignals([pt], plannedT);
    if (sig.resolution === "high_res_5s") resolution = "high_res_5s";
    if (!sig.activeCutting) continue;

    if (sig.dancerPeak !== null) {
      maxDancerPeak =
        maxDancerPeak === null ? sig.dancerPeak : Math.max(maxDancerPeak, sig.dancerPeak);
    }
    if (sig.dancerStd !== null) {
      maxDancerStd =
        maxDancerStd === null ? sig.dancerStd : Math.max(maxDancerStd, sig.dancerStd);
    }
    if (sig.tensionDriftN !== null) {
      maxTensionDrift =
        maxTensionDrift === null
          ? sig.tensionDriftN
          : Math.max(maxTensionDrift, sig.tensionDriftN);
    }
    if (sig.tensionImbalanceN !== null) {
      maxTensionImb =
        maxTensionImb === null
          ? sig.tensionImbalanceN
          : Math.max(maxTensionImb, sig.tensionImbalanceN);
    }
    if (sig.torqueImbalancePct !== null) {
      maxTorqueImb =
        maxTorqueImb === null
          ? sig.torqueImbalancePct
          : Math.max(maxTorqueImb, sig.torqueImbalancePct);
    }
    if (sig.steadyTorqueAvgPct !== null) {
      steadyTorquePeak =
        steadyTorquePeak === null
          ? sig.steadyTorqueAvgPct
          : Math.max(steadyTorquePeak, sig.steadyTorqueAvgPct);
      const ms = parseIsoMs(pt.ts);
      const hourOffset = t0Ms !== null && ms !== null ? (ms - t0Ms) / 3_600_000 : steadyTorqueSeries.length / 60;
      steadyTorqueSeries.push({ hourOffset, val: sig.steadyTorqueAvgPct });
    }

    const ev = evaluateWireBreakWindow(sig, thresholds, context);
    if (ev.riskScore > peakRiskScore) {
      peakRiskScore = ev.riskScore;
      peakRiskLevel = ev.riskLevel;
      peakRiskAt = pt.ts;
      peakRiskDepth = sig.depthMm;
    }

    if (ev.riskLevel === "warning" || ev.riskLevel === "critical") {
      nearMisses.push({
        ts: pt.ts,
        depth_mm: sig.depthMm,
        risk_score: ev.riskScore,
        risk_level: ev.riskLevel,
        reasons_en: ev.reasonsEn,
        reasons_ar: ev.reasonsAr,
        recommended_action_en: ev.recommendedActionEn,
        recommended_action_ar: ev.recommendedActionAr,
        signals: {
          dancerPeak: sig.dancerPeak,
          dancerStd: sig.dancerStd,
          tensionDriftN: sig.tensionDriftN,
          tensionImbalanceN: sig.tensionImbalanceN,
          steadyTorqueAvgPct: sig.steadyTorqueAvgPct,
          torqueImbalancePct: sig.torqueImbalancePct,
          torqueFeedRatio: sig.torqueFeedRatio,
        },
      });
    }
  }

  const steadyTorqueAvg =
    steadyTorqueSeries.length > 0
      ? r2(
          steadyTorqueSeries.reduce((a, b) => a + b.val, 0) /
            steadyTorqueSeries.length
        )
      : null;

  // OLS slope (% torque per hour)
  let torqueTrendPerH: number | null = null;
  if (steadyTorqueSeries.length >= 5) {
    const n = steadyTorqueSeries.length;
    const mx = steadyTorqueSeries.reduce((a, p) => a + p.hourOffset, 0) / n;
    const my = steadyTorqueSeries.reduce((a, p) => a + p.val, 0) / n;
    let num = 0;
    let den = 0;
    for (const p of steadyTorqueSeries) {
      const dx = p.hourOffset - mx;
      num += dx * (p.val - my);
      den += dx * dx;
    }
    if (den > 1e-4) torqueTrendPerH = r2(num / den);
  }

  const topNearMisses = [...nearMisses]
    .sort((a, b) => b.risk_score - a.risk_score)
    .slice(0, 10);

  return {
    resolution,
    max_dancer_peak: maxDancerPeak,
    max_dancer_std: maxDancerStd,
    max_tension_drift_n: maxTensionDrift,
    max_tension_imbalance_n: maxTensionImb,
    steady_torque_avg_pct: steadyTorqueAvg,
    steady_torque_peak_pct: steadyTorquePeak,
    torque_trend_pct_per_h: torqueTrendPerH,
    max_torque_imbalance_pct: maxTorqueImb,
    peak_risk_score: peakRiskScore,
    peak_risk_level: peakRiskLevel,
    peak_risk_at: peakRiskAt,
    peak_risk_depth_mm: peakRiskDepth,
    near_miss_count: nearMisses.length,
    near_miss_events: topNearMisses,
  };
}

/**
 * Evaluates wire-break risk BEFORE starting a cut using mounted wire life + prior breaks,
 * roller groove wear stage, and proposed recipe vs. historical break-free stone benchmarks.
 */
export function evaluatePreCutWireRisk(input: PreCutRiskInput): PreCutRiskResult {
  let score = 0;
  const factorsEn: string[] = [];
  const factorsAr: string[] = [];
  let feedReductionFactor = 1.0;

  // 1. Wire remaining life (up to 35 pts)
  const life = input.wireLifeRemainingPct ?? null;
  if (life !== null && Number.isFinite(life)) {
    if (life <= 10) {
      score += 35;
      feedReductionFactor *= 0.8;
      factorsEn.push(`Wire bead life critical (${life.toFixed(0)}% left) — retire wire before cutting.`);
      factorsAr.push(`عمر خرزة السلك حرج (${life.toFixed(0)}% متبقي) — يُنصح بتغيير السلك قبل التشغيل.`);
    } else if (life <= 25) {
      score += 24;
      feedReductionFactor *= 0.88;
      factorsEn.push(`Wire bead life low (${life.toFixed(0)}% left) — inspect joints and reduce feed.`);
      factorsAr.push(`عمر خرزة السلك منخفض (${life.toFixed(0)}% متبقي) — افحص اللحامات وخفّض سرعة النزول.`);
    } else if (life <= 40) {
      score += 10;
      factorsEn.push(`Wire bead wear moderate (${life.toFixed(0)}% left).`);
      factorsAr.push(`تآكل متوسط للسلك (${life.toFixed(0)}% متبقي).`);
    }
  }

  // 2. Prior wire breaks / splices on this wire serial (up to 25 pts)
  const breaks = Math.max(0, Math.round(input.wirePriorBreaks ?? 0));
  if (breaks >= 3) {
    score += 25;
    feedReductionFactor *= 0.85;
    factorsEn.push(`Wire already has ${breaks} prior breaks/splices — high fatigue risk.`);
    factorsAr.push(`السلك به ${breaks} انقطاعات/لحامات سابقة — احتمالية إجهاد وانقطاع عالية جداً.`);
  } else if (breaks === 2) {
    score += 18;
    feedReductionFactor *= 0.9;
    factorsEn.push(`Wire has 2 prior splices — monitor tension closely.`);
    factorsAr.push(`السلك به لحامان سابقان — يجب مراقبة الشد بدقة.`);
  } else if (breaks === 1) {
    score += 8;
    factorsEn.push(`Wire has 1 prior splice.`);
    factorsAr.push(`السلك به لحام سابق واحد.`);
  }

  // 3. Roller groove wear stage (up to 25 pts)
  const stage = input.grooveWearStage ?? null;
  if (stage === "overdue" || (input.grooveUseWearPct ?? 0) >= 100) {
    score += 25;
    feedReductionFactor *= 0.9;
    factorsEn.push(`Selected roller groove set is overdue (${Math.round(input.grooveUseWearPct ?? 100)}% wear) — lateral wire friction risk.`);
    factorsAr.push(`طقم الجروف المختار تجاوز العمر الافتراضي (${Math.round(input.grooveUseWearPct ?? 100)}%) — خطر احتكاك جانبي يقطع السلك.`);
  } else if (stage === "late" || (input.grooveUseWearPct ?? 0) >= 80) {
    score += 14;
    feedReductionFactor *= 0.95;
    factorsEn.push(`Selected roller groove set is in late wear stage (${Math.round(input.grooveUseWearPct ?? 85)}%).`);
    factorsAr.push(`طقم الجروف المختار في المرحلة المتأخرة من التآكل (${Math.round(input.grooveUseWearPct ?? 85)}%).`);
  }

  // 4. Recipe Feed Velocity & Tension vs Stone benchmark (up to 25 pts)
  const plannedFeed = input.plannedFeedVelMmMin ?? null;
  const benchFeed = input.benchmarkBreakFreeFeedMmMin ?? null;
  if (plannedFeed !== null && benchFeed !== null && benchFeed > 0) {
    const ratio = plannedFeed / benchFeed;
    if (ratio > 1.2) {
      score += 20;
      factorsEn.push(
        `Planned feed (${plannedFeed.toFixed(2)} mm/min) exceeds ${input.stoneName || "stone"} break-free benchmark (${benchFeed.toFixed(2)} mm/min) by ${Math.round((ratio - 1) * 100)}%.`
      );
      factorsAr.push(
        `سرعة النزول المقترحة (${plannedFeed.toFixed(2)} مم/د) أعلى من المعدل الآمن لـ ${input.stoneName || "الحجر"} (${benchFeed.toFixed(2)} مم/د) بنسبة ${Math.round((ratio - 1) * 100)}%.`
      );
    } else if (ratio > 1.08) {
      score += 10;
      factorsEn.push(
        `Planned feed (${plannedFeed.toFixed(2)} mm/min) is slightly above break-free benchmark (${benchFeed.toFixed(2)} mm/min).`
      );
      factorsAr.push(
        `سرعة النزول المقترحة (${plannedFeed.toFixed(2)} مم/د) أعلى قليلاً من المعدل الآمن (${benchFeed.toFixed(2)} مم/د).`
      );
    }
  }

  const plannedTension = input.plannedTensionN ?? null;
  const benchTension = input.benchmarkBreakFreeTensionN ?? 180;
  if (plannedTension !== null && plannedTension > benchTension + 10) {
    score += 10;
    factorsEn.push(
      `Planned tension (${plannedTension} N) is above safe baseline (${benchTension} N).`
    );
    factorsAr.push(
      `الشد المقترح (${plannedTension} نيوتن) أعلى من المستوى الآمن (${benchTension} نيوتن).`
    );
  }

  if ((input.stoneHardness ?? 0) >= 12) {
    score += 6;
    feedReductionFactor *= 0.94;
    factorsEn.push(`High stone hardness (${input.stoneHardness}) increases wire fatigue.`);
    factorsAr.push(`صلابة الحجر مرتفعة (${input.stoneHardness}) مما يزيد إجهاد السلك.`);
  }

  score = Math.max(0, Math.min(100, Math.round(score)));
  const riskLevel = levelFromScore(score);

  const baseFeed =
    benchFeed !== null && plannedFeed !== null
      ? Math.min(plannedFeed, benchFeed)
      : plannedFeed ?? benchFeed;
  const recommendedFeedVelMmMin =
    baseFeed !== null ? r2(Math.max(0.8, baseFeed * feedReductionFactor)) : null;

  const recommendedTensionN =
    plannedTension !== null
      ? Math.round(
          Math.min(plannedTension, benchTension, life !== null && life <= 25 ? 175 : benchTension)
        )
      : Math.round(benchTension);

  const advisoryEn =
    riskLevel === "critical"
      ? "HIGH BREAK RISK before start — change worn wire/groove or apply the reduced safe recipe below."
      : riskLevel === "warning"
        ? "Elevated pre-cut risk — apply the recommended safe Feed & Tension before starting."
        : riskLevel === "watch"
          ? "Moderate risk — double-check wire joints and coolant flow before starting."
          : "Pre-cut conditions look healthy — proceed with planned recipe.";

  const advisoryAr =
    riskLevel === "critical"
      ? "خطر انقطاع مرتفع قبل التشغيل — يُنصح بتغيير السلك/الجروف المتآكل أو تطبيق الوصفة الآمنة المخفّضة بالأسفل."
      : riskLevel === "warning"
        ? "خطورة متوسطة إلى مرتفعة — طبّق سرعة النزول والشد الآمنين قبل البدء."
        : riskLevel === "watch"
          ? "مراقبة مطلوبة — راجع لحامات السلك ومياه التبريد قبل بدء القصة."
          : "ظروف ما قبل القصة آمنة — يمكنك البدء بالوصفة المخططة.";

  return {
    riskScore: score,
    riskLevel,
    factorsEn,
    factorsAr,
    recommendedFeedVelMmMin,
    recommendedTensionN,
    advisoryEn,
    advisoryAr,
  };
}
