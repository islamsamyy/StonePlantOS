export type {
  WireGuardRiskLevel,
  SignalSeverity,
  StabilityResolution,
  TelemetrySamplePoint,
  WindowStabilitySignals,
  WireGuardContext,
  SignalBreakdown,
  WireGuardEvaluation,
  LiveDebounceState,
  LiveDebounceResult,
  NearMissEvent,
  WireStabilitySummary,
  PreCutRiskInput,
  PreCutRiskResult,
} from "./wire-break-guard/types";

export { extractWindowStabilitySignals } from "./wire-break-guard/signals";
export { levelFromScore, evaluateWireBreakWindow } from "./wire-break-guard/evaluator";
export { createInitialDebounceState, advanceLiveDebounceState } from "./wire-break-guard/debounce";
export { evaluateOperationStabilitySeries, evaluatePreCutWireRisk } from "./wire-break-guard/series-and-precut";
