import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "../database.types";
import type { PlatformConfig, MachineRecord } from "../platform-config";
import {
  computeRangeStartIso,
  resolveInterOpGapMetrics,
  summarizeOperations,
  type DowntimeGapRow,
  type OperationCostKpiRow,
  type OperationInOpStopSummary,
  type OperationKpiRow,
  type WireKpiRow,
} from "../kpi";
import { computeExecutiveScorecard, type ExecutiveScorecard } from "../kpi-scorecard";
import {
  computePeriodComparisons,
  type PeriodComparisonSummary,
  type ComparisonPeriodKey,
} from "../analytics/trends";
import {
  buildPareto,
  buildDefectAndAbortPareto,
  type ParetoSummary,
} from "../analytics/pareto";
import {
  buildStonePerformanceMatrix,
  type StoneMatrixRow,
} from "../analytics/stone-matrix";
import {
  computePredictiveMaintenance,
  type PredictiveMaintenanceSummary,
} from "../analytics/predictive-maintenance";
import {
  computePlantForecasts,
  type PlantForecastSuite,
} from "../analytics/forecasts";
import {
  computeBenchmarkingSuite,
  type BenchmarkingSuite,
} from "../analytics/benchmarking";
import { predictWireRemainingLife } from "../wire-life";
import { DEFAULT_WORK_SHIFTS } from "../operator-shifts";
import {
  evaluatePmTask,
  type MachineCumulativeUsage,
  type PmTaskInput,
} from "../maintenance-engine";
import { buildSmartAlerts, type SmartAlert } from "../alert-center";
import type { MotorPeakStat } from "../advanced-kpis";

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
export async function loadReportFilterOptions(args: {
  supabase: SupabaseClient<Database>;
  config: PlatformConfig;
  machines: MachineRecord[];
}): Promise<ReportFilterOptions> {
  const { supabase, config, machines } = args;
  const [stonesRes, opsRes, wireKpisRes, shiftsRes, customersRes] = await Promise.all([
    supabase.from("stones").select("name").order("name", { ascending: true }).limit(200),
    supabase.from("operator_kpis").select("operator_name").order("operator_name", { ascending: true }).limit(200),
    supabase
      .from("wire_kpis")
      .select("wire_serial, operations_count, wire_status")
      .order("total_area_m2", { ascending: false })
      .limit(200),
    supabase
      .from("work_shifts")
      .select("code, name")
      .eq("is_active", true)
      .order("sort_order", { ascending: true }),
    supabase.from("customers").select("id, name").order("name", { ascending: true }).limit(300),
  ]);

  const activeMachines = machines
    .filter((m) => m.status !== "retired")
    .map((m) => ({ code: m.code, name: m.name }));

  const shifts =
    shiftsRes.data && shiftsRes.data.length > 0
      ? shiftsRes.data.map((s) => ({ code: s.code, name: s.name }))
      : DEFAULT_WORK_SHIFTS.map((s) => ({ code: s.code, name: s.name }));

  const downtimeCategories = Array.from(
    new Set([
      ...config.lookups_config.downtime_categories,
      ...config.lookups_config.in_op_stop_categories,
    ])
  );

  return {
    machines: activeMachines,
    stones: (stonesRes.data ?? []).map((s) => s.name).filter(Boolean),
    operators: (opsRes.data ?? [])
      .map((o) => o.operator_name)
      .filter((n): n is string => Boolean(n && n.trim())),
    wires: (wireKpisRes.data ?? [])
      .filter((w) => Boolean(w.wire_serial))
      .map((w) => ({
        serial: w.wire_serial as string,
        opsCount: w.operations_count ?? 0,
        status: w.wire_status ?? "active",
      })),
    shifts,
    customers: (customersRes.data ?? []).map((c) => ({ id: c.id, name: c.name })),
    downtimeCategories,
    inventoryCategories: config.lookups_config.inventory_categories,
    thicknesses: [15, 18, 20, 25, 30, 40, 50],
  };
}

/**
 * Loads and computes all reconciled datasets for the selected filter scope so every
 * printable report matches the live dashboard numbers exactly and respects every per-report filter.
 */
export async function loadReportDataset(args: {
  supabase: SupabaseClient<Database>;
  config: PlatformConfig;
  machines: MachineRecord[];
  filters: ReportFilterInput;
}): Promise<ReportDataset> {
  const { supabase, config, machines, filters } = args;
  const range = (filters.range ?? "30d").trim() || "30d";
  const machine = (filters.machine ?? "all").trim() || "all";
  const customFrom = (filters.from ?? "").trim();
  const customTo = (filters.to ?? "").trim();
  const stoneFilter = (filters.stone ?? "all").trim();
  const operatorFilter = (filters.operator ?? "all").trim();
  const wireFilter = (filters.wire ?? "all").trim();
  const shiftFilter = (filters.shift ?? "all").trim();
  const customerFilter = (filters.customer ?? "all").trim();
  const statusFilter = (filters.status ?? "all").trim();
  const categoryFilter = (filters.category ?? "all").trim();
  const thicknessFilter = (filters.thickness ?? "all").trim();
  const stopTypeFilter = (filters.stopType ?? "all").trim();
  const qcStatusFilter = (filters.qcStatus ?? "all").trim();
  const pmStateFilter = (filters.pmState ?? "all").trim();
  const blockStatusFilter = (filters.blockStatus ?? "all").trim();
  const lowStockOnly = filters.lowStockOnly === "1" || filters.lowStockOnly === "true";
  const searchQuery = (filters.q ?? "").trim();
  const qLower = searchQuery.toLowerCase();

  const [
    opsRes,
    costsRes,
    wiresRes,
    wireKpisRes,
    gapsRes,
    stopsRes,
    woRes,
    pmTasksRes,
    groovesRes,
    qcRes,
    ordersRes,
    linesRes,
    allocsRes,
    customersRes,
    blocksRes,
    stonesRes,
    telemSumRes,
    shiftLogsRes,
    workShiftsRes,
    invRes,
    rawBlocksRes,
    bundlesRes,
    dqRes,
    abortedRes,
    planVsActualRes,
    opKpisOpsRes,
  ] = await Promise.all([
    supabase.from("operation_kpis").select("*").order("operation_id", { ascending: false }).limit(2000),
    supabase.from("operation_cost_kpis").select("*").limit(2000),
    supabase.from("wires").select("id, serial, status, bead_diameter_initial_mm, bead_diameter_min_mm").limit(200),
    supabase.from("wire_kpis").select("*").limit(200),
    supabase.from("downtime_gaps").select("*").order("operation_id", { ascending: false }).limit(1000),
    supabase.from("operation_stops").select("*").order("operation_id", { ascending: false }).limit(2000),
    supabase.from("work_orders").select("*").order("created_at", { ascending: false }).limit(500),
    supabase.from("maintenance_tasks").select("*").order("id", { ascending: true }).limit(200),
    supabase.from("roller_groove_kpis").select("*").order("groove_set", { ascending: true }).limit(100),
    supabase.from("quality_records").select("*").order("created_at", { ascending: false }).limit(1000),
    supabase.from("orders").select("id, order_number, customer_id, status, due_date, created_at").order("created_at", { ascending: false }).limit(500),
    supabase.from("order_lines").select("id, order_id, required_area_m2, unit_price_per_m2").limit(1500),
    supabase.from("order_allocations").select("order_line_id, allocated_area_m2").limit(2000),
    supabase.from("customers").select("id, name").order("name", { ascending: true }).limit(500),
    supabase.from("operation_stones").select("id, operation_id, stone_name, stone_id, block_no, block_owner, length_mm, width_mm, height_mm, slabs, area_m2").order("operation_id", { ascending: false }).limit(4000),
    supabase.from("stones").select("name, aliases, hardness").order("name", { ascending: true }),
    supabase.from("operation_telemetry_summary").select("operation_id, avg_line_speed_m_s, recipe_line_speed_m_s, adherence_pct, stop_count, in_operation_stop_minutes, active_cutting_minutes, spool_wire_used_m, motor_peaks").limit(2000),
    supabase.from("operation_operator_shifts").select("*").order("started_at", { ascending: false }).limit(3000),
    supabase.from("work_shifts").select("code, name, start_time, end_time").eq("is_active", true).order("sort_order", { ascending: true }),
    supabase.from("inventory_items").select("sku, name, category, qty_on_hand, min_level, unit, unit_cost").order("name", { ascending: true }).limit(500),
    supabase.from("raw_blocks").select("*").order("received_at", { ascending: false }).limit(1000),
    supabase.from("slab_bundles").select("*").order("produced_at", { ascending: false }).limit(1000),
    supabase.from("data_quality_score").select("score_pct, open_errors, open_checks, total_operations").maybeSingle(),
    supabase.from("operations").select("id, status, abort_reason").eq("status", "aborted").limit(500),
    supabase.from("plan_vs_actual").select("*").order("operation_id", { ascending: false }).limit(500),
    supabase.from("operator_kpis").select("operator_name").order("operator_name", { ascending: true }).limit(200),
  ]);

  const allOps = (opsRes.data ?? []) as OperationKpiRow[];
  const allShiftLogs = shiftLogsRes.data ?? [];

  // Map operations participating in selected shift or operator via shift logs
  const shiftOpIds =
    shiftFilter !== "all"
      ? new Set(
          allShiftLogs
            .filter((sl) => (sl.shift_code ?? "").toLowerCase() === shiftFilter.toLowerCase())
            .map((sl) => sl.operation_id)
        )
      : null;

  const operatorShiftOpIds =
    operatorFilter !== "all"
      ? new Set(
          allShiftLogs
            .filter((sl) => sl.operator_name.toLowerCase() === operatorFilter.toLowerCase())
            .map((sl) => sl.operation_id)
        )
      : null;

  // Determine effective date cutoff
  let latestIso: string | null = null;
  for (const o of allOps) {
    if (o.started_at && (!latestIso || o.started_at > latestIso)) {
      latestIso = o.started_at;
    }
  }
  const rangeCutoff =
    !customFrom && range !== "all" ? computeRangeStartIso(range, latestIso) : null;

  const ops = allOps.filter((o) => {
    if (machine !== "all" && o.machine_code && o.machine_code !== machine) return false;
    const d = o.started_at?.slice(0, 10) ?? "";
    if (customFrom && d && d < customFrom) return false;
    if (customTo && d && d > customTo) return false;
    if (rangeCutoff && d && d < rangeCutoff) return false;

    if (stoneFilter !== "all") {
      const sn = (o.stone_names ?? "").toLowerCase();
      if (!sn.includes(stoneFilter.toLowerCase())) return false;
    }
    if (operatorFilter !== "all") {
      const opLow = operatorFilter.toLowerCase();
      const matchStart = (o.operator_start ?? "").toLowerCase() === opLow;
      const matchEnd = (o.operator_end ?? "").toLowerCase() === opLow;
      const matchShift = o.operation_id !== null && Boolean(operatorShiftOpIds?.has(o.operation_id));
      if (!matchStart && !matchEnd && !matchShift) return false;
    }
    if (wireFilter !== "all") {
      if ((o.wire_serial ?? "").toLowerCase() !== wireFilter.toLowerCase()) return false;
    }
    if (shiftOpIds && (o.operation_id === null || !shiftOpIds.has(o.operation_id))) {
      return false;
    }
    if (
      statusFilter !== "all" &&
      ["completed", "in_progress", "aborted"].includes(statusFilter.toLowerCase())
    ) {
      if ((o.status ?? "").toLowerCase() !== statusFilter.toLowerCase()) return false;
    }
    if (qLower) {
      const hay = `${o.operation_id ?? ""} ${o.machine_code ?? ""} ${o.stone_names ?? ""} ${o.wire_serial ?? ""} ${o.operator_start ?? ""} ${o.block_nos ?? ""}`.toLowerCase();
      if (!hay.includes(qLower)) return false;
    }
    return true;
  });

  const opIdSet = new Set(
    ops.map((o) => o.operation_id).filter((id): id is number => id !== null)
  );
  const hasOpFilter =
    machine !== "all" ||
    range !== "all" ||
    Boolean(customFrom) ||
    Boolean(customTo) ||
    stoneFilter !== "all" ||
    operatorFilter !== "all" ||
    wireFilter !== "all" ||
    shiftFilter !== "all" ||
    ["completed", "in_progress", "aborted"].includes(statusFilter.toLowerCase()) ||
    Boolean(qLower);

  const periodLabel =
    customFrom || customTo
      ? `${customFrom || "..."} → ${customTo || "Now"}`
      : range === "all"
        ? "All Time"
        : `Last ${range} (to ${latestIso?.slice(0, 10) ?? "Now"})`;

  const machineLabel = machine === "all" ? "All Saws / جميع المناشير" : machine;

  // Build active filter badges for letterhead transparency
  const activeFilterBadges: ActiveFilterBadge[] = [];
  if (stoneFilter !== "all") activeFilterBadges.push({ labelEn: "Stone", labelAr: "الحجر", value: stoneFilter });
  if (operatorFilter !== "all") activeFilterBadges.push({ labelEn: "Operator", labelAr: "المشغل", value: operatorFilter });
  if (wireFilter !== "all") activeFilterBadges.push({ labelEn: "Wire", labelAr: "السلك", value: wireFilter });
  if (shiftFilter !== "all") activeFilterBadges.push({ labelEn: "Shift", labelAr: "الوردية", value: shiftFilter });
  if (customerFilter !== "all") {
    const cust = (customersRes.data ?? []).find((c) => String(c.id) === customerFilter || c.name === customerFilter);
    activeFilterBadges.push({ labelEn: "Customer", labelAr: "العميل", value: cust?.name ?? customerFilter });
  }
  if (statusFilter !== "all") activeFilterBadges.push({ labelEn: "Status", labelAr: "الحالة", value: statusFilter });
  if (categoryFilter !== "all") activeFilterBadges.push({ labelEn: "Category", labelAr: "الفئة", value: categoryFilter });
  if (thicknessFilter !== "all") activeFilterBadges.push({ labelEn: "Thickness", labelAr: "السماكة", value: `${thicknessFilter} mm` });
  if (stopTypeFilter !== "all") activeFilterBadges.push({ labelEn: "Stop Source", labelAr: "نوع التوقف", value: stopTypeFilter });
  if (qcStatusFilter !== "all") activeFilterBadges.push({ labelEn: "QC Filter", labelAr: "فلتر الجودة", value: qcStatusFilter });
  if (pmStateFilter !== "all") activeFilterBadges.push({ labelEn: "PM State", labelAr: "حالة الصيانة", value: pmStateFilter });
  if (blockStatusFilter !== "all") activeFilterBadges.push({ labelEn: "Block Status", labelAr: "حالة الكتلة", value: blockStatusFilter });
  if (lowStockOnly) activeFilterBadges.push({ labelEn: "Stock", labelAr: "المخزون", value: "Low / Reorder Only" });
  if (searchQuery) activeFilterBadges.push({ labelEn: "Search", labelAr: "بحث", value: searchQuery });

  const costs = ((costsRes.data ?? []) as OperationCostKpiRow[]).filter(
    (c) => !hasOpFilter || (c.operation_id !== null && opIdSet.has(c.operation_id))
  );

  // Downtime gaps & In-Op stops filtered
  const gaps = ((gapsRes.data ?? []) as DowntimeGapRow[]).filter((g) => {
    if (hasOpFilter && (g.operation_id === null || !opIdSet.has(g.operation_id))) return false;
    if (categoryFilter !== "all") {
      const cat = (g.category ?? "Unclassified").toLowerCase();
      if (cat !== categoryFilter.toLowerCase()) return false;
    }
    return true;
  });

  const stops = (stopsRes.data ?? []).filter((s) => {
    if (hasOpFilter && !opIdSet.has(s.operation_id)) return false;
    if (categoryFilter !== "all") {
      const cat = (s.category ?? "Unclassified").toLowerCase();
      if (cat !== categoryFilter.toLowerCase()) return false;
    }
    return true;
  });

  const downtimeGapsDetailed: DowntimeGapReportRow[] =
    stopTypeFilter === "in_op"
      ? []
      : gaps
          .map((g) => {
            const m = resolveInterOpGapMetrics(
              g.gap_hours,
              g.gap_start,
              g.gap_end,
              g.raw_gap_hours,
              g.weekend_excluded_h
            );
            return {
              operationId: g.operation_id ?? 0,
              prevOperationId: g.prev_operation_id,
              gapStart: g.gap_start,
              gapEnd: g.gap_end,
              rawGapH: g.raw_gap_hours ?? g.gap_hours,
              weekendExcludedH: m.weekendExcludedH,
              netDowntimeH: m.netDowntimeH,
              category: g.category || "Unclassified",
              reason: g.reason,
              wireSerial: g.wire_serial,
              operatorStart: g.operator_start,
            };
          })
          .filter((g) => g.operationId > 0);

  const inOpStopsDetailed: InOpStopReportRow[] =
    stopTypeFilter === "inter_op"
      ? []
      : stops.map((s) => ({
          id: s.id,
          operationId: s.operation_id,
          stopNo: s.stop_no,
          stoppedAt: s.stopped_at,
          resumedAt: s.resumed_at,
          durationMin: Number(s.duration_min ?? 0),
          feedPosMm: s.feed_pos_mm !== null ? Number(s.feed_pos_mm) : null,
          category: s.category || "Unclassified",
          reason: s.reason,
        }));

  // Downtime categories & planned/unplanned split
  const downtimeCats: Record<number, string | null> = {};
  const blockLoadingGapsH: number[] = [];
  const PLANNED_CATS = ["block loading", "preventive maintenance", "shift handover", "holiday", "roller groove"];
  let plannedDowntimeH = 0;
  let unplannedDowntimeH = 0;
  const downtimeEvents: Array<{ category: string; value: number }> = [];

  for (const g of gaps) {
    if (g.operation_id !== null) downtimeCats[g.operation_id] = g.category;
    if (g.gap_hours !== null && g.gap_hours > 0 && !g.is_overlap) {
      const cat = g.category || "Unclassified";
      if (stopTypeFilter !== "in_op" && !cat.toLowerCase().includes("holiday")) {
        downtimeEvents.push({ category: cat, value: g.gap_hours });
      }
      if (cat.toLowerCase().includes("block loading")) {
        blockLoadingGapsH.push(g.gap_hours);
      }
      if (PLANNED_CATS.some((p) => cat.toLowerCase().includes(p))) {
        plannedDowntimeH += g.gap_hours;
      } else {
        unplannedDowntimeH += g.gap_hours;
      }
    }
  }
  if (stopTypeFilter !== "inter_op") {
    for (const st of stops) {
      if ((st.duration_min ?? 0) > 0) {
        downtimeEvents.push({
          category: st.category || "In-Op Stop",
          value: Number(st.duration_min) / 60,
        });
      }
    }
  }

  // Build in-operation stops map from telemetry summary + persisted operation_stops
  const inOpStopsByOp: Record<number, OperationInOpStopSummary> = {};
  for (const row of telemSumRes.data ?? []) {
    inOpStopsByOp[row.operation_id] = {
      in_operation_stop_minutes: Number(row.in_operation_stop_minutes ?? 0),
      active_cutting_minutes: Number(row.active_cutting_minutes ?? 0),
      stop_count: Number(row.stop_count ?? 0),
    };
  }
  const dbStopsAgg = new Map<number, { mins: number; count: number }>();
  for (const st of stopsRes.data ?? []) {
    const cur = dbStopsAgg.get(st.operation_id) ?? { mins: 0, count: 0 };
    cur.mins += Number(st.duration_min ?? 0);
    cur.count += 1;
    dbStopsAgg.set(st.operation_id, cur);
  }
  for (const [opId, agg] of dbStopsAgg.entries()) {
    const existing = inOpStopsByOp[opId];
    if (!existing || agg.mins > existing.in_operation_stop_minutes) {
      inOpStopsByOp[opId] = {
        in_operation_stop_minutes: agg.mins,
        active_cutting_minutes: existing?.active_cutting_minutes ?? 0,
        stop_count: Math.max(agg.count, existing?.stop_count ?? 0),
      };
    }
  }

  const summary = summarizeOperations(
    ops,
    (wireKpisRes.data ?? []) as WireKpiRow[],
    inOpStopsByOp,
    downtimeCats
  );

  // Quality Records filtered
  const qualityRecordsRaw = (qcRes.data ?? []).filter((q) => {
    if (hasOpFilter && !opIdSet.has(q.operation_id)) return false;
    if (stoneFilter !== "all") {
      if (!(q.stone_name ?? "").toLowerCase().includes(stoneFilter.toLowerCase())) return false;
    }
    if (qcStatusFilter === "pass" && q.status.toLowerCase() !== "pass") return false;
    if (qcStatusFilter === "fail" && q.status.toLowerCase() !== "fail") return false;
    if (qcStatusFilter === "rejected" && (q.rejected_slabs ?? 0) <= 0) return false;
    if (qLower) {
      const hay = `${q.operation_id} ${q.stone_name ?? ""} ${q.reject_cause ?? ""} ${q.inspector ?? ""}`.toLowerCase();
      if (!hay.includes(qLower)) return false;
    }
    return true;
  });

  const qualityLedger: QualityLedgerRow[] = qualityRecordsRaw.map((q) => ({
    id: q.id,
    operationId: q.operation_id,
    createdAt: q.created_at,
    stoneName: q.stone_name || "—",
    targetThicknessMm: q.target_thickness_mm,
    measuredMinMm: q.measured_min_mm,
    measuredMaxMm: q.measured_max_mm,
    bowDeflectionMm: q.bow_deflection_mm,
    rejectedSlabs: q.rejected_slabs,
    rejectCause: q.reject_cause,
    inspector: q.inspector,
    status: q.status,
  }));

  // Maintenance Tasks & Work Orders filtered
  const machineUsageByCode: Record<string, MachineCumulativeUsage> = {};
  for (const op of allOps) {
    const code = op.machine_code || "MWS-01";
    const cur = machineUsageByCode[code] ?? { totalHours: 0, totalAreaM2: 0 };
    cur.totalHours += Number(op.hours ?? 0);
    cur.totalAreaM2 += Number(op.area_m2 ?? 0);
    machineUsageByCode[code] = cur;
  }

  const pmTasksEvaluated: PmTaskReportRow[] = (pmTasksRes.data ?? [])
    .filter((t) => machine === "all" || t.machine_code === machine)
    .map((t) => {
      const input: PmTaskInput = {
        id: t.id,
        code: t.code,
        machine_code: t.machine_code,
        title: t.title,
        trigger_type: t.trigger_type,
        interval_value: Number(t.interval_value ?? 0),
        last_completed_at: t.last_completed_at,
        last_completed_hours: Number(t.last_completed_hours ?? 0),
        last_completed_area_m2: Number(t.last_completed_area_m2 ?? 0),
        created_at: t.created_at,
        status: t.status,
      };
      const ev = evaluatePmTask(
        input,
        machineUsageByCode[t.machine_code] ?? { totalHours: 0, totalAreaM2: 0 }
      );
      return {
        id: t.id,
        code: t.code,
        machineCode: t.machine_code,
        title: t.title,
        triggerType: t.trigger_type,
        intervalValue: Number(t.interval_value ?? 0),
        progressPct: Math.round(ev.progressPct),
        remainingValue: Math.round(ev.remainingValue * 10) / 10,
        unitLabel: ev.unitLabel,
        dueState: ev.dueState,
        lastCompletedAt: t.last_completed_at,
      };
    })
    .filter((t) => {
      if (pmStateFilter !== "all" && t.dueState !== pmStateFilter) return false;
      if (qLower && !`${t.code} ${t.title} ${t.machineCode}`.toLowerCase().includes(qLower)) {
        return false;
      }
      return true;
    });

  const workOrdersRaw = (woRes.data ?? []).filter((w) => {
    if (machine !== "all" && w.machine_code !== machine) return false;
    if (
      statusFilter !== "all" &&
      ["open", "in_progress", "completed", "cancelled"].includes(statusFilter.toLowerCase())
    ) {
      if (w.status.toLowerCase() !== statusFilter.toLowerCase()) return false;
    }
    if (qLower && !`${w.wo_number} ${w.title} ${w.assigned_to ?? ""} ${w.machine_code}`.toLowerCase().includes(qLower)) {
      return false;
    }
    return true;
  });

  const workOrdersLedger: WorkOrderReportRow[] = workOrdersRaw.map((w) => {
    let durH: number | null = null;
    if (w.completed_at) {
      const ms = Date.parse(w.completed_at) - Date.parse(w.created_at);
      if (Number.isFinite(ms) && ms > 0) durH = Math.round((ms / 3600000) * 10) / 10;
    }
    return {
      id: w.id,
      woNumber: w.wo_number,
      machineCode: w.machine_code,
      title: w.title,
      priority: w.priority,
      status: w.status,
      type: w.task_id ? "PM" : "Reactive",
      assignedTo: w.assigned_to,
      createdAt: w.created_at,
      completedAt: w.completed_at,
      durationHours: durH,
    };
  });

  const rollerGrooves: RollerGrooveReportRow[] = (groovesRes.data ?? []).map((rg) => ({
    grooveSet: rg.groove_set ?? 0,
    machineCode: rg.machine_code ?? null,
    drumSerial: rg.drum_serial ?? null,
    currentUses: rg.current_uses ?? 0,
    maxUses: rg.max_uses ?? 0,
    totalAreaM2: Math.round((rg.total_area_m2 ?? 0) * 10) / 10,
    totalHours: Math.round((rg.total_hours ?? 0) * 10) / 10,
    status: rg.status || "active",
    lastUsedAt: rg.last_used_at,
  }));

  // Orders & Open Backlog filtered
  const customerMap = new Map((customersRes.data ?? []).map((c) => [c.id, c.name]));
  const allocByLine = new Map<number, number>();
  for (const a of allocsRes.data ?? []) {
    allocByLine.set(
      a.order_line_id,
      (allocByLine.get(a.order_line_id) ?? 0) + (a.allocated_area_m2 ?? 0)
    );
  }
  const reqByOrder = new Map<number, number>();
  const allocByOrder = new Map<number, number>();
  const valByOrder = new Map<number, number>();
  for (const ln of linesRes.data ?? []) {
    const req = ln.required_area_m2 ?? 0;
    const al = allocByLine.get(ln.id) ?? 0;
    reqByOrder.set(ln.order_id, (reqByOrder.get(ln.order_id) ?? 0) + req);
    allocByOrder.set(ln.order_id, (allocByOrder.get(ln.order_id) ?? 0) + al);
    valByOrder.set(ln.order_id, (valByOrder.get(ln.order_id) ?? 0) + req * (ln.unit_price_per_m2 ?? 0));
  }

  const allOrders: OrderReportRow[] = (ordersRes.data ?? []).map((o) => ({
    id: o.id,
    orderNumber: o.order_number,
    customerId: o.customer_id,
    customerName: customerMap.get(o.customer_id) ?? "Customer",
    status: o.status,
    createdAt: o.created_at,
    dueDate: o.due_date,
    requestedAreaM2: Math.round((reqByOrder.get(o.id) ?? 0) * 10) / 10,
    allocatedAreaM2: Math.round((allocByOrder.get(o.id) ?? 0) * 10) / 10,
    valueTotal: Math.round((valByOrder.get(o.id) ?? 0) * 100) / 100,
  }));

  const orders = allOrders.filter((o) => {
    if (
      customerFilter !== "all" &&
      String(o.customerId) !== customerFilter &&
      o.customerName.toLowerCase() !== customerFilter.toLowerCase()
    ) {
      return false;
    }
    if (
      statusFilter !== "all" &&
      ["draft", "confirmed", "in_production", "qc_pending", "ready", "fulfilled", "dispatched", "cancelled"].includes(
        statusFilter.toLowerCase()
      )
    ) {
      if (o.status.toLowerCase() !== statusFilter.toLowerCase()) return false;
    }
    if (qLower && !`${o.orderNumber} ${o.customerName} ${o.status}`.toLowerCase().includes(qLower)) {
      return false;
    }
    return true;
  });

  const openOrdersList = orders.filter(
    (o) => o.status !== "fulfilled" && o.status !== "dispatched" && o.status !== "cancelled"
  );
  const openOrderAreaM2 = openOrdersList.reduce(
    (acc, o) => acc + Math.max(0, o.requestedAreaM2 - o.allocatedAreaM2),
    0
  );

  // Blocks & Stone Matrix filtered
  const filteredBlocks = (blocksRes.data ?? []).filter((b) => {
    if (hasOpFilter && !opIdSet.has(b.operation_id)) return false;
    if (stoneFilter !== "all" && b.stone_name.toLowerCase() !== stoneFilter.toLowerCase()) {
      return false;
    }
    if (qLower && !`${b.operation_id} ${b.stone_name} ${b.block_no ?? ""} ${b.block_owner ?? ""}`.toLowerCase().includes(qLower)) {
      return false;
    }
    return true;
  });

  const cutBlocksLedger: CutBlockReportRow[] = filteredBlocks.map((b) => {
    const vol =
      b.length_mm && b.width_mm && b.height_mm
        ? (b.length_mm * b.width_mm * b.height_mm) / 1e9
        : null;
    return {
      id: b.id,
      operationId: b.operation_id,
      stoneName: b.stone_name,
      blockNo: b.block_no,
      blockOwner: b.block_owner,
      lengthMm: b.length_mm,
      widthMm: b.width_mm,
      heightMm: b.height_mm,
      volumeM3: vol !== null ? Math.round(vol * 100) / 100 : null,
      slabs: b.slabs,
      areaM2: b.area_m2 !== null ? Math.round(b.area_m2 * 10) / 10 : null,
      yieldM2PerM3: vol && vol > 0 && b.area_m2 ? Math.round((b.area_m2 / vol) * 10) / 10 : null,
    };
  });

  const blockVolumeM3 = filteredBlocks.reduce((acc, b) => {
    if (b.length_mm && b.width_mm && b.height_mm) {
      return acc + (b.length_mm * b.width_mm * b.height_mm) / 1e9;
    }
    return acc;
  }, 0);

  const scorecard = computeExecutiveScorecard({
    ops,
    costs,
    workOrders: workOrdersRaw,
    qualityRecords: qualityRecordsRaw,
    orders: orders.map((o) => ({
      status: o.status,
      due_date: o.dueDate,
      created_at: o.createdAt,
    })),
    openOrderAreaM2,
    blockLoadingGapsH,
    targetRateM2H: config.kpi_config.target_rate_m2_h,
    defaultThicknessMm: config.erp_config.default_slab_thickness_mm,
    kerfMm: config.kpi_config.default_bead_initial_mm,
    workingUtilizationPct: summary.workingUtilizationPct,
    countableDowntimeH: summary.machineRestDowntimeH,
    unplannedStopCount: stops.length,
    plannedDowntimeH,
    unplannedDowntimeH,
    blockVolumeM3,
    dataQualityScorePct: dqRes.data?.score_pct ?? null,
  });

  const trends = computePeriodComparisons({
    ops: allOps.filter((o) => {
      if (machine !== "all" && o.machine_code && o.machine_code !== machine) return false;
      if (stoneFilter !== "all" && !(o.stone_names ?? "").toLowerCase().includes(stoneFilter.toLowerCase())) return false;
      if (operatorFilter !== "all" && (o.operator_start ?? "").toLowerCase() !== operatorFilter.toLowerCase()) return false;
      return true;
    }),
    costs: (costsRes.data ?? []) as OperationCostKpiRow[],
  });

  const downtimePareto = buildPareto(downtimeEvents);

  const slabsByOp = new Map(ops.map((o) => [o.operation_id, o.slabs ?? 1]));
  const abortedRaw = (abortedRes.data ?? []).filter(
    (a) => !hasOpFilter || opIdSet.has(a.id)
  );
  const defectPareto = buildDefectAndAbortPareto({
    qualityRecords: qualityRecordsRaw.map((q) => ({
      reject_cause: q.reject_cause,
      rejected_slabs: q.rejected_slabs,
    })),
    abortedOperations: abortedRaw.map((a) => ({
      status: a.status,
      abort_reason: a.abort_reason,
      slabs: slabsByOp.get(a.id) ?? 1,
    })),
  });

  const qcThicknessByOp = new Map<number, number>();
  for (const q of qualityRecordsRaw) {
    if (q.target_thickness_mm > 0) qcThicknessByOp.set(q.operation_id, q.target_thickness_mm);
  }
  const hardnessMap = new Map<string, number>();
  const hardnessNullableMap = new Map<string, number | null>();
  for (const s of stonesRes.data ?? []) {
    hardnessNullableMap.set(s.name.toLowerCase(), s.hardness);
    if (s.hardness !== null) hardnessMap.set(s.name.toLowerCase(), s.hardness);
    for (const al of s.aliases ?? []) {
      hardnessNullableMap.set(al.toLowerCase(), s.hardness);
      if (s.hardness !== null) hardnessMap.set(al.toLowerCase(), s.hardness);
    }
  }

  let stoneMatrix = buildStonePerformanceMatrix({
    blocks: filteredBlocks,
    ops,
    costs,
    qcThicknessByOp,
    hardnessByStoneName: hardnessNullableMap,
    kerfMm: config.kpi_config.default_bead_initial_mm,
    defaultThicknessMm: config.erp_config.default_slab_thickness_mm,
  });
  if (thicknessFilter !== "all" && Number.isFinite(Number(thicknessFilter))) {
    stoneMatrix = stoneMatrix.filter((r) => r.thicknessMm === Number(thicknessFilter));
  }

  const opMetaMap = new Map(
    allOps.filter((o) => o.operation_id !== null).map((o) => [o.operation_id!, o])
  );
  const filteredSummaries = (telemSumRes.data ?? []).filter(
    (s) => !hasOpFilter || opIdSet.has(s.operation_id)
  );
  const predictive = computePredictiveMaintenance({
    summaries: filteredSummaries.map((row) => ({
      operation_id: row.operation_id,
      machine_code: opMetaMap.get(row.operation_id)?.machine_code ?? "MWS-01",
      started_at: opMetaMap.get(row.operation_id)?.started_at ?? null,
      motor_peaks: Array.isArray(row.motor_peaks)
        ? (row.motor_peaks as unknown as MotorPeakStat[])
        : [],
    })),
    tempWarnC: config.kpi_config.motor_temp_warn_c,
    tempCritC: config.kpi_config.motor_temp_crit_c,
    torqueWarnPct: config.kpi_config.motor_torque_warn_pct,
    torqueCritPct: config.kpi_config.motor_torque_crit_pct,
  });

  const forecasts = computePlantForecasts({
    ops: allOps,
    wireInventory: invRes.data ?? [],
    openOrders: openOrdersList.map((o) => ({
      id: o.id,
      order_number: o.orderNumber,
      customer_name: o.customerName,
      status: o.status,
      due_date: o.dueDate,
      remaining_area_m2: Math.max(0, o.requestedAreaM2 - o.allocatedAreaM2),
    })),
    targetRateM2H: config.kpi_config.target_rate_m2_h,
    monthlyTargetM2: config.kpi_config.monthly_area_target_m2,
    activeMachineCount: Math.max(1, machines.filter((m) => m.status === "active").length),
  });

  const workShifts =
    workShiftsRes.data && workShiftsRes.data.length > 0
      ? workShiftsRes.data
      : DEFAULT_WORK_SHIFTS;

  const filteredShiftLogs = allShiftLogs.filter((sl) => {
    if (hasOpFilter && !opIdSet.has(sl.operation_id)) return false;
    if (operatorFilter !== "all" && sl.operator_name.toLowerCase() !== operatorFilter.toLowerCase()) {
      return false;
    }
    if (shiftFilter !== "all" && (sl.shift_code ?? "").toLowerCase() !== shiftFilter.toLowerCase()) {
      return false;
    }
    if (qLower && !`${sl.operation_id} ${sl.operator_name} ${sl.handover_notes ?? ""} ${sl.machine_condition ?? ""}`.toLowerCase().includes(qLower)) {
      return false;
    }
    return true;
  });

  const shiftHandoverLedger: ShiftHandoverReportRow[] = filteredShiftLogs.map((sl) => ({
    id: sl.id,
    operationId: sl.operation_id,
    operatorName: sl.operator_name,
    shiftCode: sl.shift_code || "day",
    startedAt: sl.started_at,
    endedAt: sl.ended_at,
    hoursWorked: sl.hours_worked,
    powerStart: sl.power_reading_start,
    powerEnd: sl.power_reading_end,
    wireA1End: sl.wire_a1_end_m,
    wireA2End: sl.wire_a2_end_m,
    machineCondition: sl.machine_condition,
    stoneCondition: sl.stone_condition,
    handoverNotes: sl.handover_notes,
  }));

  const benchmarking = computeBenchmarkingSuite({
    ops,
    costs,
    summaries: filteredSummaries.map((s) => ({
      operation_id: s.operation_id,
      avg_line_speed_m_s: s.avg_line_speed_m_s,
      recipe_line_speed_m_s: s.recipe_line_speed_m_s,
      adherence_pct: s.adherence_pct,
      stop_count: s.stop_count,
      in_operation_stop_minutes: s.in_operation_stop_minutes,
    })),
    shiftLogs: filteredShiftLogs,
    workShifts,
    stoneHardnessByName: hardnessMap,
  });

  // Wire Life Report Table
  const wireKpiMap = new Map(
    (wireKpisRes.data ?? [])
      .filter((w) => w.wire_serial)
      .map((w) => [w.wire_serial!, w])
  );
  const wires: WireReportRow[] = (wiresRes.data ?? [])
    .map((w) => {
      const wk = w.serial ? wireKpiMap.get(w.serial) : undefined;
      const pred = predictWireRemainingLife({
        initialBeadMm: w.bead_diameter_initial_mm,
        minBeadMm: w.bead_diameter_min_mm,
        currentBeadMm: wk?.estimated_bead_diameter_mm ?? null,
        totalAreaM2: wk?.total_area_m2 ?? null,
        dbStatus: w.status,
      });
      return {
        serial: w.serial || `Wire #${w.id}`,
        status: w.status || "active",
        opsCount: wk?.operations_count ?? 0,
        totalAreaM2: Math.round((wk?.total_area_m2 ?? 0) * 10) / 10,
        totalLineM: Math.round((wk?.total_line_used_m ?? 0) * 10) / 10,
        wirePerM2: wk?.line_per_m2 ?? null,
        currentBeadMm: pred.currentBeadMm,
        lifeRemainingPct: Math.round(pred.lifeRemainingPct),
        estRemainingM2:
          pred.estimatedRemainingM2 !== null ? Math.round(pred.estimatedRemainingM2) : null,
        urgency: pred.urgency,
      };
    })
    .filter((w) => {
      if (wireFilter !== "all" && w.serial.toLowerCase() !== wireFilter.toLowerCase()) return false;
      if (
        statusFilter !== "all" &&
        ["active", "retired", "worn"].includes(statusFilter.toLowerCase()) &&
        w.status.toLowerCase() !== statusFilter.toLowerCase()
      ) {
        return false;
      }
      return true;
    });

  // Inventory Valuation filtered
  const inventory: InventoryReportRow[] = (invRes.data ?? [])
    .map((it) => {
      const qty = Number(it.qty_on_hand ?? 0);
      const min = Number(it.min_level ?? 0);
      const cost = Number(it.unit_cost ?? 0);
      return {
        sku: it.sku,
        name: it.name,
        category: it.category,
        qtyOnHand: qty,
        minLevel: min,
        unit: it.unit || "pcs",
        unitCost: cost,
        totalValue: Math.round(qty * cost * 100) / 100,
        lowStock: min > 0 && qty <= min,
      };
    })
    .filter((it) => {
      if (categoryFilter !== "all" && it.category.toLowerCase() !== categoryFilter.toLowerCase()) {
        return false;
      }
      if (lowStockOnly && !it.lowStock) return false;
      if (qLower && !`${it.sku} ${it.name} ${it.category}`.toLowerCase().includes(qLower)) {
        return false;
      }
      return true;
    });
  const totalInventoryValue = inventory.reduce((a, i) => a + i.totalValue, 0);

  // Raw blocks & slab bundles filtered
  const rawBlocksFiltered = (rawBlocksRes.data ?? []).filter((b) => {
    if (stoneFilter !== "all" && b.stone_name.toLowerCase() !== stoneFilter.toLowerCase()) return false;
    if (blockStatusFilter !== "all" && b.status.toLowerCase() !== blockStatusFilter.toLowerCase()) return false;
    if (qLower && !`${b.block_code} ${b.stone_name} ${b.quarry ?? ""} ${b.supplier ?? ""}`.toLowerCase().includes(qLower)) {
      return false;
    }
    return true;
  });

  const rawBlocksLedger: RawBlockReportRow[] = rawBlocksFiltered.map((b) => ({
    id: b.id,
    blockCode: b.block_code,
    stoneName: b.stone_name,
    quarry: b.quarry,
    supplier: b.supplier,
    lengthMm: b.length_mm,
    widthMm: b.width_mm,
    heightMm: b.height_mm,
    volumeM3:
      b.volume_m3 !== null
        ? Math.round(b.volume_m3 * 100) / 100
        : Math.round(((b.length_mm * b.width_mm * b.height_mm) / 1e9) * 100) / 100,
    weightTons: b.weight_tons,
    status: b.status,
    location: b.location,
    purchaseCost: b.purchase_cost,
  }));

  const rawBlocksSummary = {
    count: rawBlocksLedger.length,
    inYardCount: rawBlocksLedger.filter((b) => b.status === "in_yard").length,
    totalVolM3: Math.round(rawBlocksLedger.reduce((acc, b) => acc + b.volumeM3, 0) * 10) / 10,
  };

  const slabBundlesLedger: SlabBundleReportRow[] = (bundlesRes.data ?? [])
    .filter((b) => {
      if (stoneFilter !== "all" && b.stone_name.toLowerCase() !== stoneFilter.toLowerCase()) return false;
      if (qLower && !`${b.bundle_code} ${b.stone_name} ${b.grade} ${b.location ?? ""}`.toLowerCase().includes(qLower)) {
        return false;
      }
      return true;
    })
    .map((b) => ({
      id: b.id,
      bundleCode: b.bundle_code,
      stoneName: b.stone_name,
      thicknessMm: b.thickness_mm,
      grade: b.grade,
      slabCount: b.slab_count,
      areaM2: Math.round(b.area_m2 * 10) / 10,
      status: b.status,
      location: b.location,
    }));

  const slabBundlesSummary = {
    count: slabBundlesLedger.length,
    totalSlabs: slabBundlesLedger.reduce((a, b) => a + b.slabCount, 0),
    totalAreaM2: Math.round(slabBundlesLedger.reduce((a, b) => a + b.areaM2, 0) * 10) / 10,
  };

  // Daily Energy Aggregation
  const energyByDay = new Map<string, { kwh: number; area: number }>();
  for (const o of ops) {
    if (!o.started_at || o.status !== "completed") continue;
    const d = o.started_at.slice(0, 10);
    const cur = energyByDay.get(d) ?? { kwh: 0, area: 0 };
    cur.kwh += o.power_used_kwh ?? 0;
    cur.area += o.area_m2 ?? 0;
    energyByDay.set(d, cur);
  }
  const dailyEnergy = Array.from(energyByDay.entries())
    .sort((a, b) => a[0].localeCompare(b[0]))
    .map(([date, st]) => ({
      date,
      kwh: Math.round(st.kwh * 10) / 10,
      areaM2: Math.round(st.area * 10) / 10,
      kwhPerM2: st.area > 0 && st.kwh > 0 ? Math.round((st.kwh / st.area) * 100) / 100 : null,
    }));

  // Anomalies, Aborted Cuts & Plan-vs-Actual Variance
  const planMap = new Map(
    (planVsActualRes.data ?? [])
      .filter((p) => p.operation_id !== null)
      .map((p) => [p.operation_id!, p])
  );
  const kpiCfg = config.kpi_config;
  const anomalyFeed = buildSmartAlerts({
    dataChecks: [],
    pmTasks: [],
    machineUsageByCode: {},
    wires: [],
    inventoryItems: [],
    openOrders: [],
    recentOperationAnomalies: filteredSummaries.slice(0, 60).map((ts) => {
      const opMeta = opMetaMap.get(ts.operation_id);
      const plan = planMap.get(ts.operation_id);
      const spoolPerM2 =
        ts.spool_wire_used_m && opMeta?.area_m2 && opMeta.area_m2 > 0
          ? ts.spool_wire_used_m / opMeta.area_m2
          : null;
      const peaks = Array.isArray(ts.motor_peaks)
        ? (ts.motor_peaks as unknown as MotorPeakStat[])
        : [];
      return {
        operation_id: ts.operation_id,
        machine_code: opMeta?.machine_code ?? "MWS-01",
        started_at: opMeta?.started_at ?? null,
        avg_line_speed_m_s: ts.avg_line_speed_m_s,
        recipe_line_speed_m_s: ts.recipe_line_speed_m_s,
        actual_wire_per_m2: spoolPerM2 ?? plan?.actual_line_per_m2 ?? opMeta?.line_per_m2 ?? null,
        planned_wire_per_m2: plan?.planned_line_cost_avg_m_m2 ?? null,
        motor_peaks: peaks.map((p) => ({
          motor: p.motor,
          maxTempC: p.maxTempC,
          maxTorquePct: p.maxTorquePct,
        })),
      };
    }),
    anomalyThresholds: {
      minLineSpeedRatioPct: kpiCfg.min_line_speed_ratio_pct,
      wireOveruseWarnPct: kpiCfg.wire_overuse_warn_pct,
      maxWirePerM2: kpiCfg.max_wire_per_m2,
      motorTempWarnC: kpiCfg.motor_temp_warn_c,
      motorTempCritC: kpiCfg.motor_temp_crit_c,
      motorTorqueWarnPct: kpiCfg.motor_torque_warn_pct,
      motorTorqueCritPct: kpiCfg.motor_torque_crit_pct,
    },
  });

  const abortReasonById = new Map(abortedRaw.map((a) => [a.id, a.abort_reason]));
  const abortedLedger: AbortedOpReportRow[] = ops
    .filter((o) => (o.status ?? "").toLowerCase() === "aborted" && o.operation_id !== null)
    .map((o) => ({
      operationId: o.operation_id!,
      startedAt: o.started_at,
      machineCode: o.machine_code || "MWS-01",
      stoneNames: o.stone_names,
      wireSerial: o.wire_serial,
      operatorStart: o.operator_start,
      hours: o.hours,
      areaM2: o.area_m2,
      abortReason: abortReasonById.get(o.operation_id!) ?? null,
    }));

  const planVsActualLedger: PlanVsActualReportRow[] = (planVsActualRes.data ?? [])
    .filter((p) => p.operation_id !== null && (!hasOpFilter || opIdSet.has(p.operation_id)))
    .map((p) => ({
      operationId: p.operation_id!,
      startedAt: p.cutting_start_time,
      plannedHours: p.planned_hours,
      actualHours: p.actual_hours,
      timePct: p.time_pct,
      plannedWirePerM2: p.planned_line_cost_avg_m_m2,
      actualWirePerM2: p.actual_line_per_m2,
      wirePct: p.wire_pct,
      plannedAreaM2: p.planned_area_m2,
      actualAreaM2: p.actual_area_m2,
      status: p.status,
    }));

  const filterOptions: ReportFilterOptions = {
    machines: machines
      .filter((m) => m.status !== "retired")
      .map((m) => ({ code: m.code, name: m.name })),
    stones: (stonesRes.data ?? []).map((s) => s.name).filter(Boolean),
    operators: (opKpisOpsRes.data ?? [])
      .map((o) => o.operator_name)
      .filter((n): n is string => Boolean(n && n.trim())),
    wires: (wireKpisRes.data ?? [])
      .filter((w) => Boolean(w.wire_serial))
      .map((w) => ({
        serial: w.wire_serial as string,
        opsCount: w.operations_count ?? 0,
        status: w.wire_status ?? "active",
      })),
    shifts: workShifts.map((s) => ({ code: s.code, name: s.name })),
    customers: (customersRes.data ?? []).map((c) => ({ id: c.id, name: c.name })),
    downtimeCategories: Array.from(
      new Set([
        ...config.lookups_config.downtime_categories,
        ...config.lookups_config.in_op_stop_categories,
      ])
    ),
    inventoryCategories: config.lookups_config.inventory_categories,
    thicknesses: [15, 18, 20, 25, 30, 40, 50],
  };

  return {
    periodLabel,
    machineLabel,
    activeFilterBadges,
    filterOptions,
    ops,
    inOpStopsByOp,
    costs,
    summary,
    scorecard,
    trends,
    downtimePareto,
    defectPareto,
    stoneMatrix,
    predictive,
    forecasts,
    benchmarking,
    wires,
    orders,
    inventory,
    totalInventoryValue,
    rawBlocksSummary,
    slabBundlesSummary,
    dqSummary: {
      scorePct: dqRes.data?.score_pct ?? null,
      openErrors: dqRes.data?.open_errors ?? 0,
      openChecks: dqRes.data?.open_checks ?? 0,
      totalOps: dqRes.data?.total_operations ?? ops.length,
    },
    dailyEnergy,
    downtimeGapsDetailed,
    inOpStopsDetailed,
    qualityLedger,
    pmTasksEvaluated,
    workOrdersLedger,
    rollerGrooves,
    cutBlocksLedger,
    rawBlocksLedger,
    slabBundlesLedger,
    shiftHandoverLedger,
    anomalyAlerts: anomalyFeed.alerts,
    abortedLedger,
    planVsActualLedger,
  };
}
