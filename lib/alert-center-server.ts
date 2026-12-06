import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "./database.types";
import type { MachineCumulativeUsage, PmTaskInput } from "./maintenance-engine";
import {
  buildSmartAlerts,
  type AlertSummaryCounts,
  type SmartAlert,
} from "./alert-center";
import { createTranslator, type Locale } from "./i18n";
import { getPlatformConfig } from "./platform-config-server";
import type { MotorPeakStat } from "./advanced-kpis";

export interface SmartAlertFeed {
  alerts: SmartAlert[];
  counts: AlertSummaryCounts;
}

/**
 * Fetches all 5 live alert sources in parallel using lean column projections.
 * Gracefully degrades if any individual table is empty or restricted by RLS.
 */
export async function getSmartAlertFeed(
  supabase: SupabaseClient<Database>,
  locale: Locale = "en"
): Promise<SmartAlertFeed> {
  const t = createTranslator(locale);
  const [
    checksRes,
    tasksRes,
    opsRes,
    wiresRes,
    wireKpisRes,
    invRes,
    ordersRes,
    telemSumRes,
    planRes,
    config,
    wireGuardRes,
  ] = await Promise.all([
      supabase
        .from("data_checks")
        .select("id, field, severity, message, operation_id, created_at")
        .eq("status", "Open")
        .order("id", { ascending: false })
        .limit(40),
      supabase
        .from("maintenance_tasks")
        .select(
          "id, code, machine_code, title, trigger_type, interval_value, last_completed_at, last_completed_hours, last_completed_area_m2, created_at, status"
        )
        .neq("status", "completed")
        .limit(100),
      supabase
        .from("operation_kpis")
        .select("operation_id, machine_code, started_at, hours, area_m2, line_per_m2")
        .order("operation_id", { ascending: false }),
      supabase
        .from("wires")
        .select(
          "id, serial, status, bead_diameter_initial_mm, bead_diameter_min_mm"
        )
        .neq("status", "retired")
        .limit(100),
      supabase
        .from("wire_kpis")
        .select("wire_serial, estimated_bead_diameter_mm, total_area_m2")
        .limit(100),
      supabase
        .from("inventory_items")
        .select("id, sku, name, qty_on_hand, min_level, unit")
        .limit(200),
      supabase
        .from("orders")
        .select("id, order_number, status, due_date")
        .not("status", "in", "(dispatched,cancelled)")
        .limit(100),
      supabase
        .from("operation_telemetry_summary")
        .select(
          "operation_id, avg_line_speed_m_s, recipe_line_speed_m_s, spool_wire_used_m, motor_peaks"
        )
        .order("operation_id", { ascending: false })
        .limit(15),
      supabase
        .from("plan_vs_actual")
        .select("operation_id, planned_line_cost_avg_m_m2, actual_line_per_m2")
        .order("operation_id", { ascending: false })
        .limit(30),
      getPlatformConfig(),
      supabase
        .from("wire_guard_events")
        .select(
          "id, operation_id, machine_code, source, risk_score, risk_level, depth_mm, reasons_en, reasons_ar, triggered_at"
        )
        .in("risk_level", ["warning", "critical"])
        .order("triggered_at", { ascending: false })
        .limit(15),
    ]);

  // Aggregate machine cumulative usage for PM engine
  const machineUsageByCode: Record<string, MachineCumulativeUsage> = {};
  for (const op of opsRes.data ?? []) {
    const code = op.machine_code || "MWS-01";
    const cur = machineUsageByCode[code] ?? { totalHours: 0, totalAreaM2: 0 };
    cur.totalHours += Number(op.hours ?? 0);
    cur.totalAreaM2 += Number(op.area_m2 ?? 0);
    machineUsageByCode[code] = cur;
  }

  // Merge wire KPIs (estimated_bead_diameter_mm, total_area_m2) by serial
  const wireKpiBySerial = new Map<
    string,
    { latestBeadMm: number | null; totalAreaM2: number | null }
  >();
  for (const wk of wireKpisRes.data ?? []) {
    if (wk.wire_serial) {
      wireKpiBySerial.set(wk.wire_serial, {
        latestBeadMm: wk.estimated_bead_diameter_mm ?? null,
        totalAreaM2: wk.total_area_m2 ?? null,
      });
    }
  }

  const wires = (wiresRes.data ?? []).map((w) => {
    const kpi = w.serial ? wireKpiBySerial.get(w.serial) : undefined;
    return {
      id: w.id,
      serial: w.serial,
      brand: null,
      status: w.status,
      initial_bead_mm: w.bead_diameter_initial_mm,
      min_bead_mm: w.bead_diameter_min_mm,
      current_bead_mm: kpi?.latestBeadMm ?? null,
      total_area_m2: kpi?.totalAreaM2 ?? null,
    };
  });

  const dataChecks = (checksRes.data ?? []).map((c) => ({
    id: c.id,
    check_name: c.field
      ? t("alerts.msg.dqCheckPrefix", { field: c.field })
      : t("alerts.msg.dqCheckDefault"),
    severity: c.severity ?? "Check",
    message: c.message ?? "",
    op_id: c.operation_id ?? null,
    created_at: c.created_at ?? null,
  }));

  const pmTasks: PmTaskInput[] = (tasksRes.data ?? []).map((t) => ({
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
  }));

  const inventoryItems = (invRes.data ?? []).map((i) => ({
    id: i.id,
    sku: i.sku,
    name: i.name,
    qty_on_hand: Number(i.qty_on_hand ?? 0),
    min_qty: Number(i.min_level ?? 0),
    unit: i.unit,
  }));

  const openOrders = (ordersRes.data ?? []).map((o) => ({
    id: o.id,
    order_number: o.order_number,
    status: o.status,
    due_date: o.due_date,
  }));

  // Build anomaly scan payloads for the latest 15 operations
  const opMetaById = new Map(
    (opsRes.data ?? [])
      .filter((o) => o.operation_id !== null)
      .map((o) => [o.operation_id!, o])
  );
  const planByOp = new Map(
    (planRes.data ?? [])
      .filter((p) => p.operation_id !== null)
      .map((p) => [p.operation_id!, p])
  );
  const recentOperationAnomalies = (telemSumRes.data ?? []).map((ts) => {
    const opMeta = opMetaById.get(ts.operation_id);
    const plan = planByOp.get(ts.operation_id);
    const spoolPerM2 =
      ts.spool_wire_used_m && opMeta?.area_m2 && opMeta.area_m2 > 0
        ? ts.spool_wire_used_m / opMeta.area_m2
        : null;
    const actualWirePerM2 =
      spoolPerM2 ?? plan?.actual_line_per_m2 ?? opMeta?.line_per_m2 ?? null;
    const peaks = Array.isArray(ts.motor_peaks)
      ? (ts.motor_peaks as unknown as MotorPeakStat[])
      : [];
    return {
      operation_id: ts.operation_id,
      machine_code: opMeta?.machine_code ?? "MWS-01",
      started_at: opMeta?.started_at ?? null,
      avg_line_speed_m_s: ts.avg_line_speed_m_s,
      recipe_line_speed_m_s: ts.recipe_line_speed_m_s,
      actual_wire_per_m2: actualWirePerM2,
      planned_wire_per_m2: plan?.planned_line_cost_avg_m_m2 ?? null,
      motor_peaks: peaks.map((p) => ({
        motor: p.motor,
        maxTempC: p.maxTempC,
        maxTorquePct: p.maxTorquePct,
      })),
    };
  });

  const kpiCfg = config.kpi_config;
  const wireGuardEvents = wireGuardRes.error
    ? []
    : (wireGuardRes.data ?? []).map((e) => ({
        id: e.id,
        operation_id: e.operation_id,
        machine_code: e.machine_code,
        source: e.source,
        risk_score: Number(e.risk_score ?? 0),
        risk_level: e.risk_level,
        depth_mm: e.depth_mm,
        reasons_en: e.reasons_en,
        reasons_ar: e.reasons_ar,
        triggered_at: e.triggered_at,
      }));

  return buildSmartAlerts({
    dataChecks,
    pmTasks,
    machineUsageByCode,
    wires,
    inventoryItems,
    openOrders,
    recentOperationAnomalies,
    wireGuardEvents,
    anomalyThresholds: {
      minLineSpeedRatioPct: kpiCfg.min_line_speed_ratio_pct,
      wireOveruseWarnPct: kpiCfg.wire_overuse_warn_pct,
      maxWirePerM2: kpiCfg.max_wire_per_m2,
      motorTempWarnC: kpiCfg.motor_temp_warn_c,
      motorTempCritC: kpiCfg.motor_temp_crit_c,
      motorTorqueWarnPct: kpiCfg.motor_torque_warn_pct,
      motorTorqueCritPct: kpiCfg.motor_torque_crit_pct,
    },
    locale,
  });
}
