import type { WireGuardThresholds } from "../platform-config";
import type { NearMissEvent, PreCutRiskInput, PreCutRiskResult, StabilityResolution, TelemetrySamplePoint, WireGuardContext, WireGuardRiskLevel, WireStabilitySummary } from "./types";
import { extractWindowStabilitySignals, getNum, parseIsoMs, r2 } from "./signals";
import { evaluateWireBreakWindow, levelFromScore } from "./evaluator";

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

