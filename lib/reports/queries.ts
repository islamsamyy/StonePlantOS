import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "../database.types";
import type { PlatformConfig, MachineRecord } from "../platform-config";
import {
  computeRangeStartIso,
  summarizeOperations,
  type DowntimeGapRow,
  type OperationCostKpiRow,
  type OperationInOpStopSummary,
  type OperationKpiRow,
  type WireKpiRow,
} from "../kpi";
import { computeExecutiveScorecard, type ExecutiveScorecard } from "../kpi-scorecard";
import { computePeriodComparisons, type PeriodComparisonSummary, type ComparisonPeriodKey } from "../analytics/trends";
import { buildPareto, buildDefectAndAbortPareto, type ParetoSummary } from "../analytics/pareto";
import { buildStonePerformanceMatrix, type StoneMatrixRow } from "../analytics/stone-matrix";
import { computePredictiveMaintenance, type PredictiveMaintenanceSummary } from "../analytics/predictive-maintenance";
import { computePlantForecasts, type PlantForecastSuite } from "../analytics/forecasts";
import { computeBenchmarkingSuite, type BenchmarkingSuite } from "../analytics/benchmarking";
import { predictWireRemainingLife } from "../wire-life";
import { DEFAULT_WORK_SHIFTS } from "../operator-shifts";
import type { MotorPeakStat } from "../advanced-kpis";

export interface ReportFilterInput {
  range?: string;
  from?: string;
  to?: string;
  machine?: string;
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

export interface ReportDataset {
  periodLabel: string;
  machineLabel: string;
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
}

/**
 * Loads and computes all reconciled datasets for the selected filter scope so every
 * printable report matches the live dashboard numbers exactly.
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

  const [
    opsRes,
    costsRes,
    wiresRes,
    wireKpisRes,
    gapsRes,
    stopsRes,
    woRes,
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
  ] = await Promise.all([
    supabase.from("operation_kpis").select("*").order("operation_id", { ascending: false }).limit(2000),
    supabase.from("operation_cost_kpis").select("*").limit(2000),
    supabase.from("wires").select("id, serial, status, bead_diameter_initial_mm, bead_diameter_min_mm").limit(200),
    supabase.from("wire_kpis").select("*").limit(200),
    supabase.from("downtime_gaps").select("*").limit(1000),
    supabase.from("operation_stops").select("operation_id, duration_min, category").limit(2000),
    supabase.from("work_orders").select("task_id, status, created_at, completed_at, machine_code").limit(500),
    supabase.from("quality_records").select("operation_id, target_thickness_mm, measured_min_mm, measured_max_mm, rejected_slabs, reject_cause").limit(1000),
    supabase.from("orders").select("id, order_number, customer_id, status, due_date, created_at").order("created_at", { ascending: false }).limit(500),
    supabase.from("order_lines").select("id, order_id, required_area_m2, unit_price_per_m2").limit(1500),
    supabase.from("order_allocations").select("order_line_id, allocated_area_m2").limit(2000),
    supabase.from("customers").select("id, name").limit(500),
    supabase.from("operation_stones").select("operation_id, stone_name, stone_id, length_mm, width_mm, height_mm, slabs, area_m2").limit(4000),
    supabase.from("stones").select("name, aliases, hardness"),
    supabase.from("operation_telemetry_summary").select("operation_id, avg_line_speed_m_s, recipe_line_speed_m_s, adherence_pct, stop_count, in_operation_stop_minutes, motor_peaks").limit(2000),
    supabase.from("operation_operator_shifts").select("operation_id, operator_name, shift_code, hours_worked, started_at").limit(3000),
    supabase.from("work_shifts").select("code, name, start_time, end_time").eq("is_active", true).order("sort_order", { ascending: true }),
    supabase.from("inventory_items").select("sku, name, category, qty_on_hand, min_level, unit, unit_cost").order("name", { ascending: true }).limit(500),
    supabase.from("raw_blocks").select("status, length_mm, width_mm, height_mm").limit(1000),
    supabase.from("slab_bundles").select("slab_count, area_m2").limit(1000),
    supabase.from("data_quality_score").select("score_pct, open_errors, open_checks, total_operations").maybeSingle(),
    supabase.from("operations").select("id, status, abort_reason").eq("status", "aborted").limit(500),
  ]);

  const allOps = (opsRes.data ?? []) as OperationKpiRow[];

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
    return true;
  });

  const opIdSet = new Set(
    ops.map((o) => o.operation_id).filter((id): id is number => id !== null)
  );
  const hasFilter = machine !== "all" || range !== "all" || Boolean(customFrom) || Boolean(customTo);

  const periodLabel = customFrom || customTo
    ? `${customFrom || "..."} → ${customTo || "Now"}`
    : range === "all"
      ? "All Time"
      : `Last ${range} (to ${latestIso?.slice(0, 10) ?? "Now"})`;

  const machineLabel = machine === "all" ? "All Saws / جميع المناشير" : machine;

  const costs = ((costsRes.data ?? []) as OperationCostKpiRow[]).filter(
    (c) => !hasFilter || (c.operation_id !== null && opIdSet.has(c.operation_id))
  );
  const gaps = ((gapsRes.data ?? []) as DowntimeGapRow[]).filter(
    (g) => !hasFilter || (g.operation_id !== null && opIdSet.has(g.operation_id))
  );
  const stops = (stopsRes.data ?? []).filter(
    (s) => !hasFilter || opIdSet.has(s.operation_id)
  );
  const workOrders = (woRes.data ?? []).filter(
    (w) => machine === "all" || w.machine_code === machine
  );
  const qualityRecords = (qcRes.data ?? []).filter(
    (q) => !hasFilter || opIdSet.has(q.operation_id)
  );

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
      if (!cat.toLowerCase().includes("holiday")) {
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
  for (const st of stops) {
    if ((st.duration_min ?? 0) > 0) {
      downtimeEvents.push({
        category: st.category || "In-Op Stop",
        value: Number(st.duration_min) / 60,
      });
    }
  }

  // Build in-operation stops map from telemetry summary + persisted operation_stops
  const inOpStopsByOp: Record<number, OperationInOpStopSummary> = {};
  for (const row of telemSumRes.data ?? []) {
    inOpStopsByOp[row.operation_id] = {
      in_operation_stop_minutes: Number(row.in_operation_stop_minutes ?? 0),
      active_cutting_minutes: 0,
      stop_count: Number(row.stop_count ?? 0),
    };
  }
  const dbStopsAgg = new Map<number, { totalMin: number; count: number }>();
  for (const st of stopsRes.data ?? []) {
    const cur = dbStopsAgg.get(st.operation_id) ?? { totalMin: 0, count: 0 };
    cur.totalMin += Number(st.duration_min ?? 0);
    cur.count += 1;
    dbStopsAgg.set(st.operation_id, cur);
  }
  for (const [opId, agg] of dbStopsAgg.entries()) {
    const existing = inOpStopsByOp[opId];
    if (!existing) {
      inOpStopsByOp[opId] = {
        in_operation_stop_minutes: agg.totalMin,
        active_cutting_minutes: 0,
        stop_count: agg.count,
      };
    } else if (agg.count > existing.stop_count || agg.totalMin > existing.in_operation_stop_minutes) {
      inOpStopsByOp[opId] = {
        ...existing,
        in_operation_stop_minutes: Math.max(existing.in_operation_stop_minutes, agg.totalMin),
        stop_count: Math.max(existing.stop_count, agg.count),
      };
    }
  }

  const summary = summarizeOperations(
    ops,
    (wireKpisRes.data ?? []) as WireKpiRow[],
    inOpStopsByOp,
    downtimeCats
  );

  // Orders & Open Backlog
  const customerMap = new Map((customersRes.data ?? []).map((c) => [c.id, c.name]));
  const allocByLine = new Map<number, number>();
  for (const a of allocsRes.data ?? []) {
    allocByLine.set(a.order_line_id, (allocByLine.get(a.order_line_id) ?? 0) + (a.allocated_area_m2 ?? 0));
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

  const orders: OrderReportRow[] = (ordersRes.data ?? []).map((o) => ({
    id: o.id,
    orderNumber: o.order_number,
    customerName: customerMap.get(o.customer_id) ?? "Customer",
    status: o.status,
    createdAt: o.created_at,
    dueDate: o.due_date,
    requestedAreaM2: Math.round((reqByOrder.get(o.id) ?? 0) * 10) / 10,
    allocatedAreaM2: Math.round((allocByOrder.get(o.id) ?? 0) * 10) / 10,
    valueTotal: Math.round((valByOrder.get(o.id) ?? 0) * 100) / 100,
  }));

  const openOrdersList = orders.filter(
    (o) => o.status !== "fulfilled" && o.status !== "dispatched" && o.status !== "cancelled"
  );
  const openOrderAreaM2 = openOrdersList.reduce(
    (acc, o) => acc + Math.max(0, o.requestedAreaM2 - o.allocatedAreaM2),
    0
  );

  // Blocks & Stone Matrix
  const filteredBlocks = (blocksRes.data ?? []).filter(
    (b) => !hasFilter || opIdSet.has(b.operation_id)
  );
  const blockVolumeM3 = filteredBlocks.reduce((acc, b) => {
    if (b.length_mm && b.width_mm && b.height_mm) {
      return acc + (b.length_mm * b.width_mm * b.height_mm) / 1e9;
    }
    return acc;
  }, 0);

  const scorecard = computeExecutiveScorecard({
    ops,
    costs,
    workOrders,
    qualityRecords,
    orders: (ordersRes.data ?? []).map((o) => ({
      status: o.status,
      due_date: o.due_date,
      created_at: o.created_at,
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
    ops: allOps,
    costs: (costsRes.data ?? []) as OperationCostKpiRow[],
  });

  const downtimePareto = buildPareto(downtimeEvents);

  const slabsByOp = new Map(ops.map((o) => [o.operation_id, o.slabs ?? 1]));
  const defectPareto = buildDefectAndAbortPareto({
    qualityRecords: qualityRecords.map((q) => ({
      reject_cause: q.reject_cause,
      rejected_slabs: q.rejected_slabs,
    })),
    abortedOperations: (abortedRes.data ?? [])
      .filter((a) => !hasFilter || opIdSet.has(a.id))
      .map((a) => ({
        status: a.status,
        abort_reason: a.abort_reason,
        slabs: slabsByOp.get(a.id) ?? 1,
      })),
  });

  const qcThicknessByOp = new Map<number, number>();
  for (const q of qualityRecords) {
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

  const stoneMatrix = buildStonePerformanceMatrix({
    blocks: filteredBlocks,
    ops,
    costs,
    qcThicknessByOp,
    hardnessByStoneName: hardnessNullableMap,
    kerfMm: config.kpi_config.default_bead_initial_mm,
    defaultThicknessMm: config.erp_config.default_slab_thickness_mm,
  });

  const opMetaMap = new Map(
    allOps.filter((o) => o.operation_id !== null).map((o) => [o.operation_id!, o])
  );
  const filteredSummaries = (telemSumRes.data ?? []).filter(
    (s) => !hasFilter || opIdSet.has(s.operation_id)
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
    shiftLogs: (shiftLogsRes.data ?? []).filter((sl) => !hasFilter || opIdSet.has(sl.operation_id)),
    workShifts,
    stoneHardnessByName: hardnessMap,
  });

  // Wire Life Report Table
  const wireKpiMap = new Map(
    (wireKpisRes.data ?? [])
      .filter((w) => w.wire_serial)
      .map((w) => [w.wire_serial!, w])
  );
  const wires: WireReportRow[] = (wiresRes.data ?? []).map((w) => {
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
      estRemainingM2: pred.estimatedRemainingM2 !== null ? Math.round(pred.estimatedRemainingM2) : null,
      urgency: pred.urgency,
    };
  });

  // Inventory Valuation
  const inventory: InventoryReportRow[] = (invRes.data ?? []).map((it) => {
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
  });
  const totalInventoryValue = inventory.reduce((a, i) => a + i.totalValue, 0);

  // Raw blocks & slab bundles
  const rawBlocks = rawBlocksRes.data ?? [];
  const rawBlocksSummary = {
    count: rawBlocks.length,
    inYardCount: rawBlocks.filter((b) => b.status === "in_yard").length,
    totalVolM3:
      Math.round(
        rawBlocks.reduce((acc, b) => {
          if (b.length_mm && b.width_mm && b.height_mm) {
            return acc + (b.length_mm * b.width_mm * b.height_mm) / 1e9;
          }
          return acc;
        }, 0) * 10
      ) / 10,
  };
  const bundles = bundlesRes.data ?? [];
  const slabBundlesSummary = {
    count: bundles.length,
    totalSlabs: bundles.reduce((a, b) => a + (b.slab_count ?? 0), 0),
    totalAreaM2: Math.round(bundles.reduce((a, b) => a + (b.area_m2 ?? 0), 0) * 10) / 10,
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

  return {
    periodLabel,
    machineLabel,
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
  };
}
