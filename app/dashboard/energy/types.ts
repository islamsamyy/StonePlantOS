export type TelemetryRange = "shift" | "24h" | "7d" | "cycle";

export interface PowerKpiData {
  fleetLoadKw: number;
  demandCapKw: number;
  loadPct: number;
  deltaKw: number;
  sawsDrawing: string;
  secKwhM2: number;
  secTargetKwhM2: number;
  secVariancePct: number;
  secStoneNote: string;
  secCutAreaM2: number;
  powerFactor: number;
  powerFactorStatus: string;
  capBankStep: string;
  thdPct: number;
  shiftCostUsd: number;
  shiftEnergyMwh: number;
  touStatus: string;
  touBreakdown: {
    offPeakPct: number;
    offPeakRate: number;
    midPeakPct: number;
    midPeakRate: number;
    onPeakPct: number;
    onPeakRate: number;
  };
}

export interface StoneEnergyIntensity {
  id: string;
  name: string;
  mohs: number;
  secKwhM2: number;
  costPerM2Usd: number;
  barWidthPct: number;
  barColor: "error" | "secondary" | "tertiary";
  mohsColor: "error" | "secondary" | "tertiary";
  sawAssignment: string;
  varianceNote: string;
  varianceHighlight: "error" | "tertiary" | "secondary" | "neutral";
}

export type SawPowerStatus = 
  | "RUNNING"
  | "IDLE ECO"
  | "HEAVY CUT"
  | "EFFICIENT"
  | "MAINT DUE"
  | "TENSION ALERT";

export interface SawTelemetryCard {
  id: string;
  unit: string;
  wireSpec: string;
  status: SawPowerStatus;
  statusColor: "tertiary" | "secondary" | "outline" | "error";
  activePowerKw: number;
  activePowerColor?: "primary" | "secondary" | "error" | "outline";
  currentA: number;
  powerFactorCosPhi: number;
  downfeedMmMin: number;
  downfeedColor?: "primary" | "tertiary" | "error" | "outline";
  secKwhM2?: number;
  secText?: string;
  statusNote: string;
  noteColor?: "tertiary" | "error" | "outline";
  isAlert?: boolean;
  isIdle?: boolean;
}

export interface PowerQualityRecord {
  id: string;
  sawId: string;
  sawName: string;
  dotColor: "tertiary" | "secondary" | "outline" | "error";
  pulseDot?: boolean;
  activeCutOp: string;
  stoneBlock: string;
  voltL1L2L3: string;
  currentA: number;
  isCurrentAlert?: boolean;
  activeKw: number;
  activeKwColor: "primary" | "secondary" | "error" | "on-surface";
  reactiveKvar: number;
  pfCosPhi: number;
  thdPct: string;
  consumedKwh: number;
  consumedKwhColor?: "primary" | "secondary" | "error" | "tertiary" | "on-surface";
  secKwhM2: number;
  isSecAlert?: boolean;
  isSecOptimal?: boolean;
  touSlab: "OFF-PEAK" | "MID-PEAK" | "ON-PEAK";
  actionType: "DIAG" | "THROTTLE";
  isRowAlert?: boolean;
}

export interface ToastNotification {
  show: boolean;
  message: string;
  icon: string;
  isError?: boolean;
}
