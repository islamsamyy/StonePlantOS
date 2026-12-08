import {
  summarizeOperations,
  type OperationCostKpiRow,
  type OperationInOpStopSummary,
  type OperationKpiRow,
} from "../../kpi";
import type { ExecutiveScorecard } from "../../kpi-scorecard";
import type {
  PeriodComparisonSummary,
  ComparisonPeriodKey,
} from "../../analytics/trends";
import type { ParetoSummary } from "../../analytics/pareto";
import type { StoneMatrixRow } from "../../analytics/stone-matrix";
import type { PredictiveMaintenanceSummary } from "../../analytics/predictive-maintenance";
import type { PlantForecastSuite } from "../../analytics/forecasts";
import type { BenchmarkingSuite } from "../../analytics/benchmarking";
import type { SmartAlert } from "../../alert-center";

export interface ReportFilterInput {
  range?: string;
  from?: string;
  to?: string;
  machine?: string;
  stone?: string;
  operator?: string;
  wire?: string;
  shift?: string;
  customer?: string;
  status?: string;
  category?: string;
  thickness?: string;
  stopType?: string;
  qcStatus?: string;
  pmState?: string;
  blockStatus?: string;
  lowStockOnly?: string;
  q?: string;
}

export interface ReportFilterOptions {
  machines: Array<{ code: string; name: string }>;
  stones: string[];
  operators: string[];
  wires: Array<{ serial: string; opsCount: number; status: string }>;
  shifts: Array<{ code: string; name: string }>;
  customers: Array<{ id: number; name: string }>;
  downtimeCategories: string[];
  inventoryCategories: string[];
  thicknesses: number[];
}

export interface ActiveFilterBadge {
  labelEn: string;
  labelAr: string;
  value: string;
}

export interface WireReportRow {
  serial: string;
  status: string;
  opsCount: number;
  totalAreaM2: number;
  totalLineM: number;
  wirePerM2: number | null;
  currentBeadMm: number | null;
  lifeRemainingPct: number;
  estRemainingM2: number | null;
  urgency: string;
}

export interface OrderReportRow {
  id: number;
  orderNumber: string;
  customerId: number;
  customerName: string;
  status: string;
  createdAt: string;
  dueDate: string | null;
  requestedAreaM2: number;
  allocatedAreaM2: number;
  valueTotal: number;
}

export interface InventoryReportRow {
  sku: string;
  name: string;
  category: string;
  qtyOnHand: number;
  minLevel: number;
  unit: string;
  unitCost: number;
  totalValue: number;
  lowStock: boolean;
}

export interface DowntimeGapReportRow {
  operationId: number;
  prevOperationId: number | null;
  gapStart: string | null;
  gapEnd: string | null;
  rawGapH: number | null;
  weekendExcludedH: number;
  netDowntimeH: number | null;
  category: string;
  reason: string | null;
  wireSerial: string | null;
  operatorStart: string | null;
}

export interface InOpStopReportRow {
  id: number;
  operationId: number;
  stopNo: number;
  stoppedAt: string | null;
  resumedAt: string | null;
  durationMin: number;
  feedPosMm: number | null;
  category: string;
  reason: string | null;
}

export interface QualityLedgerRow {
  id: number;
  operationId: number;
  createdAt: string;
  stoneName: string;
  targetThicknessMm: number;
  measuredMinMm: number;
  measuredMaxMm: number;
  bowDeflectionMm: number | null;
  rejectedSlabs: number;
  rejectCause: string | null;
  inspector: string | null;
  status: string;
}

export interface PmTaskReportRow {
  id: number;
  code: string;
  machineCode: string;
  title: string;
  triggerType: string;
  intervalValue: number;
  progressPct: number;
  remainingValue: number;
  unitLabel: string;
  dueState: string;
  lastCompletedAt: string | null;
}

export interface WorkOrderReportRow {
  id: number;
  woNumber: string;
  machineCode: string;
  title: string;
  priority: string;
  status: string;
  type: "PM" | "Reactive";
  assignedTo: string | null;
  createdAt: string;
  completedAt: string | null;
  durationHours: number | null;
}

export interface RollerGrooveReportRow {
  grooveSet: number;
  machineCode?: string | null;
  drumSerial?: string | null;
  currentUses: number;
  maxUses: number;
  totalAreaM2: number;
  totalHours: number;
  status: string;
  lastUsedAt: string | null;
}

export interface CutBlockReportRow {
  id: number;
  operationId: number;
  stoneName: string;
  blockNo: string | null;
  blockOwner: string | null;
  lengthMm: number | null;
  widthMm: number | null;
  heightMm: number | null;
  volumeM3: number | null;
  slabs: number | null;
  areaM2: number | null;
  yieldM2PerM3: number | null;
}

export interface RawBlockReportRow {
  id: number;
  blockCode: string;
  stoneName: string;
  quarry: string | null;
  supplier: string | null;
  lengthMm: number;
  widthMm: number;
  heightMm: number;
  volumeM3: number;
  weightTons: number | null;
  status: string;
  location: string | null;
  purchaseCost: number;
}

export interface SlabBundleReportRow {
  id: number;
  bundleCode: string;
  stoneName: string;
  thicknessMm: number;
  grade: string;
  slabCount: number;
  areaM2: number;
  status: string;
  location: string | null;
}

export interface ShiftHandoverReportRow {
  id: number;
  operationId: number;
  operatorName: string;
  shiftCode: string;
  startedAt: string;
  endedAt: string | null;
  hoursWorked: number | null;
  powerStart: number | null;
  powerEnd: number | null;
  wireA1End: number | null;
  wireA2End: number | null;
  machineCondition: string | null;
  stoneCondition: string | null;
  handoverNotes: string | null;
}

export interface AbortedOpReportRow {
  operationId: number;
  startedAt: string | null;
  machineCode: string;
  stoneNames: string | null;
  wireSerial: string | null;
  operatorStart: string | null;
  hours: number | null;
  areaM2: number | null;
  abortReason: string | null;
}

export interface PlanVsActualReportRow {
  operationId: number;
  startedAt: string | null;
  plannedHours: number | null;
  actualHours: number | null;
  timePct: number | null;
  plannedWirePerM2: number | null;
  actualWirePerM2: number | null;
  wirePct: number | null;
  plannedAreaM2: number | null;
  actualAreaM2: number | null;
  status: string | null;
}

export interface ReportDataset {
  periodLabel: string;
  machineLabel: string;
  activeFilterBadges: ActiveFilterBadge[];
  filterOptions: ReportFilterOptions;
  ops: OperationKpiRow[];
  inOpStopsByOp: Record<number, OperationInOpStopSummary>;
  costs: OperationCostKpiRow[];
  summary: ReturnType<typeof summarizeOperations>;
  scorecard: ExecutiveScorecard;
  trends: Record<ComparisonPeriodKey, PeriodComparisonSummary>;
  downtimePareto: ParetoSummary;
  defectPareto: ParetoSummary;
  stoneMatrix: StoneMatrixRow[];
  predictive: PredictiveMaintenanceSummary;
  forecasts: PlantForecastSuite;
  benchmarking: BenchmarkingSuite;
  wires: WireReportRow[];
  orders: OrderReportRow[];
  inventory: InventoryReportRow[];
  totalInventoryValue: number;
  rawBlocksSummary: { count: number; totalVolM3: number; inYardCount: number };
  slabBundlesSummary: { count: number; totalSlabs: number; totalAreaM2: number };
  dqSummary: {
    scorePct: number | null;
    openErrors: number;
    openChecks: number;
    totalOps: number;
  };
  dailyEnergy: Array<{ date: string; kwh: number; areaM2: number; kwhPerM2: number | null }>;
  // New datasets for the 6 additional reports
  downtimeGapsDetailed: DowntimeGapReportRow[];
  inOpStopsDetailed: InOpStopReportRow[];
  qualityLedger: QualityLedgerRow[];
  pmTasksEvaluated: PmTaskReportRow[];
  workOrdersLedger: WorkOrderReportRow[];
  rollerGrooves: RollerGrooveReportRow[];
  cutBlocksLedger: CutBlockReportRow[];
  rawBlocksLedger: RawBlockReportRow[];
  slabBundlesLedger: SlabBundleReportRow[];
  shiftHandoverLedger: ShiftHandoverReportRow[];
  anomalyAlerts: SmartAlert[];
  abortedLedger: AbortedOpReportRow[];
  planVsActualLedger: PlanVsActualReportRow[];
}

/**
 * Loads lightweight filter option lists for the Reports Center catalog page.
 */
