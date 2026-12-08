import type { WireGuardThresholds } from "../platform-config";
import type { SignalBreakdown, SignalSeverity, WindowStabilitySignals, WireGuardContext, WireGuardEvaluation, WireGuardRiskLevel } from "./types";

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

export function buildRecommendedActions(level: WireGuardRiskLevel, reasonsCount: number): {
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

