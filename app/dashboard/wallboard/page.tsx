import { createUserServerClient } from "@/lib/supabase/server";
import { getMachinesRegistry, getPlatformConfig } from "@/lib/platform-config-server";
import {
  fmt,
  summarizeOperations,
  type DowntimeGapRow,
  type OperationCostKpiRow,
  type OperationKpiRow,
  type WireKpiRow,
} from "@/lib/kpi";
import { computeExecutiveScorecard } from "@/lib/kpi-scorecard";
import { evaluateKpiTarget } from "@/lib/analytics/targets";
import { computePlantForecasts } from "@/lib/analytics/forecasts";
import { computePredictiveMaintenance } from "@/lib/analytics/predictive-maintenance";
import { getSmartAlertFeed } from "@/lib/alert-center-server";
import { formatMoney } from "@/lib/platform-config";
import { applyAmortizedWireCost } from "@/lib/costing";
import type { MotorPeakStat } from "@/lib/advanced-kpis";
import { getDashboardLocale } from "@/lib/i18n/server";
import WallboardClient, {
  type WallboardAndonCall,
  type WallboardKpiTile,
  type WallboardSawCard,
} from "./WallboardClient";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Executive Wallboard (TV Mode) | WireCut OS",
  description: "Full-screen high-contrast executive plant KPI wallboard with live RAG targets, saw status, and anomaly feed",
};

export default async function WallboardPage() {
  const [supabase, config, machines, locale] = await Promise.all([
    createUserServerClient(),
    getPlatformConfig(),
    getMachinesRegistry(),
    getDashboardLocale(),
  ]);

  const [
    opsRes,
    wiresRes,
    gapsRes,
    costsRes,
    woRes,
    qcRes,
    ordersRes,
    linesRes,
    allocsRes,
    stopsRes,
    invRes,
    telemSumRes,
    costInputsRes,
    alertFeed,
    andonRes,
  ] = await Promise.all([
    supabase
      .from("operation_kpis")
      .select("*")
      .order("started_at", { ascending: false })
      .limit(500),
    supabase.from("wire_kpis").select("*"),
    supabase.from("downtime_gaps").select("*").limit(300),
    supabase.from("operation_cost_kpis").select("*").limit(500),
    supabase.from("work_orders").select("task_id, status, created_at, completed_at"),
    supabase
      .from("quality_records")
      .select("operation_id, target_thickness_mm, measured_min_mm, measured_max_mm, rejected_slabs")
      .limit(300),
    supabase.from("orders").select("id, order_number, status, due_date, created_at"),
    supabase.from("order_lines").select("id, order_id, required_area_m2"),
    supabase.from("order_allocations").select("order_line_id, allocated_area_m2"),
    supabase.from("operation_stops").select("operation_id").limit(1000),
    supabase.from("inventory_items").select("category, qty_on_hand, min_level, unit").limit(200),
    supabase
      .from("operation_telemetry_summary")
      .select("operation_id, motor_peaks")
      .order("operation_id", { ascending: false })
      .limit(60),
    supabase
      .from("cost_inputs")
      .select("wire_price_per_m, selling_price_per_m2")
      .is("stone_id", null)
      .maybeSingle(),
    getSmartAlertFeed(supabase, locale),
    supabase
      .from("andon_calls")
      .select("id, machine_code, operation_id, call_type, severity, status, notes, raised_by, created_at")
      .in("status", ["open", "acknowledged"])
      .order("created_at", { ascending: false })
      .limit(10),
  ]);

  const activeAndonCalls: WallboardAndonCall[] = andonRes.error
    ? []
    : (andonRes.data ?? []);

  const ops = (opsRes.data ?? []) as OperationKpiRow[];
  const gaps = (gapsRes.data ?? []) as DowntimeGapRow[];
  const downtimeCats: Record<number, string | null> = {};
  const blockLoadingGapsH: number[] = [];
  for (const g of gaps) {
    if (g.operation_id !== null) downtimeCats[g.operation_id] = g.category;
    if (g.category?.toLowerCase().includes("block loading") && g.gap_hours && g.gap_hours > 0) {
      blockLoadingGapsH.push(g.gap_hours);
    }
  }

  const summary = summarizeOperations(
    ops,
    (wiresRes.data ?? []) as WireKpiRow[],
    undefined,
    downtimeCats
  );

  const orders = ordersRes.data ?? [];
  const openOrderIds = new Set(
    orders.filter((o) => o.status !== "fulfilled" && o.status !== "cancelled").map((o) => o.id)
  );
  const allocByLine = new Map<number, number>();
  for (const a of allocsRes.data ?? []) {
    allocByLine.set(a.order_line_id, (allocByLine.get(a.order_line_id) ?? 0) + (a.allocated_area_m2 ?? 0));
  }
  const openOrderAreaM2 = (linesRes.data ?? [])
    .filter((ln) => openOrderIds.has(ln.order_id))
    .reduce((acc, ln) => acc + Math.max(0, (ln.required_area_m2 ?? 0) - (allocByLine.get(ln.id) ?? 0)), 0);

  const wiresList = (wiresRes.data ?? []) as WireKpiRow[];
  const amortizedCosts = applyAmortizedWireCost(
    (costsRes.data ?? []) as OperationCostKpiRow[],
    wiresList,
    costInputsRes.data?.wire_price_per_m ?? config.erp_config.default_wire_price_per_m
  );

  const scorecard = computeExecutiveScorecard({
    ops,
    costs: amortizedCosts,
    workOrders: woRes.data ?? [],
    qualityRecords: qcRes.data ?? [],
    orders,
    openOrderAreaM2,
    blockLoadingGapsH,
    targetRateM2H: config.kpi_config.target_rate_m2_h,
    defaultThicknessMm: config.erp_config.default_slab_thickness_mm,
    kerfMm: config.kpi_config.default_bead_initial_mm,
    workingUtilizationPct: summary.workingUtilizationPct,
    countableDowntimeH: summary.machineRestDowntimeH,
    unplannedStopCount: (stopsRes.data ?? []).length,
  });

  const forecasts = computePlantForecasts({
    ops,
    wireInventory: invRes.data ?? [],
    openOrders: [],
    targetRateM2H: config.kpi_config.target_rate_m2_h,
    monthlyTargetM2: config.kpi_config.monthly_area_target_m2,
    activeMachineCount: Math.max(1, machines.filter((m) => m.status === "active").length),
  });

  const opMetaMap = new Map(
    ops.filter((o) => o.operation_id !== null).map((o) => [o.operation_id!, o])
  );
  const predictive = computePredictiveMaintenance({
    summaries: (telemSumRes.data ?? []).map((row) => ({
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

  const kpiCfg = config.kpi_config;
  const loc = config.localization_config;
  const mo = forecasts.monthlyOutput;

  const tiles: WallboardKpiTile[] = [
    {
      id: "oee",
      labelEn: "Overall Equipment Effectiveness (OEE)",
      labelAr: "الفعالية الكلية للمعدات (OEE)",
      value: fmt(scorecard.oeePct, 1, "%"),
      targetTextEn: `Target ≥ ${kpiCfg.oee_target_pct}%`,
      targetTextAr: `الهدف ≥ ${kpiCfg.oee_target_pct}%`,
      subEn: `Avail ${fmt(scorecard.availabilityPct, 0, "%")} · Perf ${fmt(scorecard.performancePct, 0, "%")}`,
      subAr: `الإتاحة ${fmt(scorecard.availabilityPct, 0, "%")} · الأداء ${fmt(scorecard.performancePct, 0, "%")}`,
      status: evaluateKpiTarget(scorecard.oeePct, kpiCfg.oee_target_pct, "higher").status,
      progressPct: scorecard.oeePct,
    },
    {
      id: "monthly-output",
      labelEn: `Monthly Output (${mo.currentMonthKey})`,
      labelAr: `الإنتاج الشهري (${mo.currentMonthKey})`,
      value: `${mo.actualMtdM2.toLocaleString()} m²`,
      targetTextEn: `Target ${mo.monthlyTargetM2.toLocaleString()} m²`,
      targetTextAr: `الهدف ${mo.monthlyTargetM2.toLocaleString()} m²`,
      subEn: `Projected EOM: ${mo.projectedMonthEndM2.toLocaleString()} m²`,
      subAr: `المتوقع نهاية الشهر: ${mo.projectedMonthEndM2.toLocaleString()} m²`,
      status: evaluateKpiTarget(mo.projectedMonthEndM2, mo.monthlyTargetM2, "higher").status,
      progressPct: mo.monthlyTargetM2 > 0 ? (mo.actualMtdM2 / mo.monthlyTargetM2) * 100 : null,
    },
    {
      id: "speed",
      labelEn: "Fleet Cutting Speed",
      labelAr: "سرعة النشر بالمصنع",
      value: fmt(summary.outputRateM2H, 2, "m²/h"),
      targetTextEn: `Target ≥ ${kpiCfg.target_rate_m2_h} m²/h`,
      targetTextAr: `الهدف ≥ ${kpiCfg.target_rate_m2_h} m²/h`,
      subEn: `${summary.completedOperations} completed cuts`,
      subAr: `${summary.completedOperations} عملية مكتملة`,
      status: evaluateKpiTarget(summary.outputRateM2H, kpiCfg.target_rate_m2_h, "higher").status,
      progressPct: summary.outputRateM2H ? (summary.outputRateM2H / kpiCfg.target_rate_m2_h) * 100 : null,
    },
    {
      id: "cost",
      labelEn: "Full Production Cost / m²",
      labelAr: "التكلفة الكلية للإنتاج / m²",
      value: formatMoney(scorecard.fullCostPerM2, loc),
      targetTextEn: `Limit ≤ ${formatMoney(Math.max(kpiCfg.max_cost_per_m2, Math.round((costInputsRes.data?.selling_price_per_m2 ?? 68) * 0.65 * 100) / 100), loc)}`,
      targetTextAr: `الحد ≤ ${formatMoney(Math.max(kpiCfg.max_cost_per_m2, Math.round((costInputsRes.data?.selling_price_per_m2 ?? 68) * 0.65 * 100) / 100), loc)}`,
      subEn: `Energy ${fmt(scorecard.kwhPerM2, 1, "kWh/m²")} · Wire ${fmt(scorecard.wirePerM2, 1, "m/m²")}`,
      subAr: `طاقة ${fmt(scorecard.kwhPerM2, 1, "kWh/m²")} · سلك ${fmt(scorecard.wirePerM2, 1, "m/m²")}`,
      status: evaluateKpiTarget(
        scorecard.fullCostPerM2,
        Math.max(kpiCfg.max_cost_per_m2, Math.round((costInputsRes.data?.selling_price_per_m2 ?? 68) * 0.65 * 100) / 100),
        "lower"
      ).status,
    },
    {
      id: "otd",
      labelEn: "On-Time Delivery (OTD)",
      labelAr: "الالتزام بمواعيد التسليم (OTD)",
      value: fmt(scorecard.otdPct, 1, "%"),
      targetTextEn: `Target ≥ ${kpiCfg.otd_target_pct}%`,
      targetTextAr: `الهدف ≥ ${kpiCfg.otd_target_pct}%`,
      subEn: `Backlog: ${fmt(scorecard.backlogDays, 1, "d")} (${Math.round(openOrderAreaM2)} m²)`,
      subAr: `المتراكم: ${fmt(scorecard.backlogDays, 1, "يوم")} (${Math.round(openOrderAreaM2)} m²)`,
      status: evaluateKpiTarget(scorecard.otdPct, kpiCfg.otd_target_pct, "higher").status,
      progressPct: scorecard.otdPct,
    },
    {
      id: "alerts",
      labelEn: "Critical Alerts & Anomalies",
      labelAr: "التنبيهات الحرجة والشذوذ",
      value: String(alertFeed.counts.critical),
      targetTextEn: `${alertFeed.counts.warning} Warnings · ${alertFeed.counts.byCategory.anomaly} Anomalies`,
      targetTextAr: `${alertFeed.counts.warning} تحذير · ${alertFeed.counts.byCategory.anomaly} شذوذ`,
      subEn: `MTBF ${fmt(scorecard.mtbfHours, 1, "h")} · MTTR ${fmt(scorecard.mttrHours, 1, "h")}`,
      subAr: `MTBF ${fmt(scorecard.mtbfHours, 1, "h")} · MTTR ${fmt(scorecard.mttrHours, 1, "h")}`,
      status:
        alertFeed.counts.critical > 0
          ? "red"
          : alertFeed.counts.warning > 0
            ? "amber"
            : "green",
    },
  ];

  const saws: WallboardSawCard[] = machines
    .filter((m) => m.status !== "retired")
    .map((m) => {
      const mOps = ops.filter((o) => (o.machine_code || "MWS-01") === m.code);
      const activeOp = mOps.find((o) => o.status === "in_progress") ?? mOps[0] ?? null;
      const latestDay = mOps[0]?.started_at?.slice(0, 10) ?? "";
      const areaToday = mOps
        .filter((o) => o.started_at?.slice(0, 10) === latestDay)
        .reduce((a, o) => a + (o.area_m2 ?? 0), 0);
      return {
        machineCode: m.code,
        machineName: m.name,
        activeOpId: activeOp?.operation_id ?? null,
        status: activeOp?.status ?? "idle",
        stoneNames: activeOp?.stone_names ?? null,
        wireSerial: activeOp?.wire_serial ?? null,
        lastSpeedM2H: activeOp?.rate_m2_h ?? null,
        areaTodayM2: Math.round(areaToday * 10) / 10,
      };
    });

  return (
    <WallboardClient
      companyName={config.company_name}
      plantName={config.plant_name}
      logoUrl={config.logo_url}
      tiles={tiles}
      saws={saws}
      alerts={alertFeed.alerts}
      activeAndonCalls={activeAndonCalls}
      soonestServiceDays={predictive.soonestServiceDays}
      soonestMotor={predictive.soonestMotor}
      wireRunwayDays={forecasts.wireStock.status === "no_data" ? null : forecasts.wireStock.daysUntilStockout}
      generatedAtIso={new Date().toISOString()}
    />
  );
}
