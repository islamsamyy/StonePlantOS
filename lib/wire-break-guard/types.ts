import type { RiskTier } from "../analytics/groove-intelligence";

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

