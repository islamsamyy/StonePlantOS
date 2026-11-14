export type SawId = "SAW-01" | "SAW-02" | "SAW-03" | "SAW-04" | "SAW-05" | "SAW-06";

export type HealthStatus = "OPTIMAL" | "WARNING" | "CRITICAL_DEV" | "STANDBY";

export interface SawUnitHealth {
  id: SawId;
  name: string;
  model: string;
  assignedBlock: string;
  status: HealthStatus;
  statusLabel: string;
  cuttingPercentage?: number;
  flywheelVibMmS: number;
  flywheelTempC: number;
  hydrTensionBar: number;
  hydrTensionKg: number;
  hydrTensionNote?: string;
  motorLoadKw: number;
  motorCurrentA: number;
  slurryFlowLMin: number;
  slurryPressureBar: number;
  linerWearMm: number;
  linerMaxMm: number;
  linerLifePct: number;
  linerProgressBarPct: number;
  rulHours: number;
  diagnosticNote: string;
  diagnosticIcon: string;
  hasActiveWorkOrder?: boolean;
  workOrderId?: string;
  hasTripLog?: boolean;
}

export interface MotorChannelTelemetry {
  motorName: string;
  type: string;
  powerKw: number;
  torquePct: number;
  torqueNm: number;
  bearingTemp1C: number;
  bearingTemp2C: number;
  motorTempC: number;
  vibrationMmS: number;
  status: "NORMAL" | "ELEVATED" | "ALERT";
}

export interface WinderChannelTelemetry {
  channelName: string;
  spoolNumber: string;
  wireSerial: string;
  wireLengthM: number;
  tensionN: number;
  nominalTensionN: number;
  dancerAngleDeg: number;
  dancerDisplacementMm: number;
  dancerOscillationMm: number;
  motorTempC: number;
  motorRpm: number;
  status: "ACTIVE" | "IDLE" | "DISABLED";
}

export interface AssetLedgerItem {
  id: string;
  assetTag: string;
  sawUnit: string;
  sawId: SawId;
  componentName: string;
  partNumber: string;
  loggedHours: number;
  rulHours: number;
  rulPercentage: number;
  wearMeasurement?: string;
  subMetric?: string;
  nextServiceDue: string;
  priority: "CRITICAL DUE" | "DIAGNOSTIC FAULT" | "ROUTINE OVERHAUL" | "NORMAL";
  assignedTech: string;
  status: "ALERT" | "WARNING" | "OK";
}

export interface WorkOrderData {
  id: string;
  assetTag: string;
  sawUnit: string;
  component: string;
  priority: "Critical" | "Urgent" | "Routine";
  assignedTech: string;
  scheduledWindow: string;
  scopeDescription: string;
  createdAt: string;
  status: "PENDING" | "DISPATCHED" | "RESOLVED";
}

export interface ToastState {
  show: boolean;
  message: string;
  icon: string;
  isError: boolean;
}
