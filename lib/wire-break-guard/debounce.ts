import type { WireGuardThresholds } from "../platform-config";
import type { LiveDebounceResult, LiveDebounceState, WireGuardEvaluation } from "./types";
import { parseIsoMs } from "./signals";
import { buildRecommendedActions } from "./evaluator";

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

