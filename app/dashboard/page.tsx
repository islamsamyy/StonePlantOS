import type { Metadata } from "next";
import Link from "next/link";
import MaadiLogo from "@/app/components/MaadiLogo";
import ProductionKPIGrid from "./components/ProductionKPIGrid";
import ActiveSawCards from "./components/ActiveSawCards";
import DowntimeChart from "./components/DowntimeChart";
import DashboardAnalyticsSuite from "./components/DashboardAnalyticsSuite";
import OperationsTable from "./components/OperationsTable";
import { createUserServerClient } from "@/lib/supabase/server";
import {
  computeRangeStartIso,
  summarizeOperations,
  type OperationInOpStopSummary,
  type PlanVsActualRow,
} from "@/lib/kpi";
import { analyzeTelemetryStops, type InOperationStopEvent, type RecipeStepInputRow } from "@/lib/machine-log";
import { computeAdvancedKpis, type MotorPeakStat } from "@/lib/advanced-kpis";
import {
  computeAdvancedKpisFromSummaries,
  type OperationTelemetrySummaryRow,
} from "@/lib/telemetry-summary";
import { getPlatformConfig } from "@/lib/platform-config-server";
import { getDashboardLocale } from "@/lib/i18n/server";
import { createTranslator } from "@/lib/i18n";
import AdvancedKPIPanel from "./components/AdvancedKPIPanel";
import TaktPacePanel from "./components/TaktPacePanel";
import { computeTaktPace, isStopUnclassified } from "@/lib/lean";

export const metadata: Metadata = {
  title: "Multi-Wire Production Dashboard",
};

export default async function DashboardPage({
  searchParams,
}: {
  searchParams: Promise<{ range?: string; machine?: string; q?: string }>;
}) {
  const params = await searchParams;
  const supabase = await createUserServerClient();
  const locale = await getDashboardLocale();
  const t = createTranslator(locale);

  let opsQuery = supabase
    .from("operation_kpis")
    .select("*")
    .order("started_at", { ascending: false, nullsFirst: false })
    .order("operation_id", { ascending: false });

  if (params.machine && params.machine !== "all") {
    opsQuery = opsQuery.eq("machine_code", params.machine);
  }

  const [
    opsRes,
    wiresRes,
    dailyRes,
    gapsRes,
    dqRes,
    planRes,
    batchesRes,
    stonesRes,
    stoneKpisRes,
    operatorKpisRes,
    costKpisRes,
    grooveKpisRes,
    summaryRes,
    dbStopsRes,
    openOrdersRes,
    orderLinesRes,
    orderAllocsRes,
    platformConfig,
  ] = await Promise.all([
    opsQuery.limit(2000),
    supabase
      .from("wire_kpis")
      .select("*")
      .order("total_area_m2", { ascending: false })
      .limit(500),
    supabase
      .from("daily_kpis")
      .select("*")
      .order("cut_date", { ascending: false })
      .limit(365),
    supabase
      .from("downtime_gaps")
      .select("*")
      .order("operation_id", { ascending: false })
      .limit(500),
    supabase.from("data_quality_score").select("*").maybeSingle(),
    supabase.from("plan_vs_actual").select("*").limit(500),
    supabase
      .from("upload_batches")
      .select("filename, kind, rows_read, checks_raised, created_at")
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle(),
    supabase.from("stones").select("name").order("name", { ascending: true }).limit(500),
    supabase
      .from("stone_kpis")
      .select("*")
      .order("total_area_m2", { ascending: false })
      .limit(500),
    supabase
      .from("operator_kpis")
      .select("*")
      .order("total_area_m2", { ascending: false })
      .limit(500),
    supabase.from("operation_cost_kpis").select("*").limit(2000),
    supabase
      .from("roller_groove_kpis")
      .select("*")
      .order("groove_set", { ascending: true })
      .limit(200),
    supabase
      .from("operation_telemetry_summary")
      .select("*")
      .order("operation_id", { ascending: false })
      .limit(2000),
    supabase
      .from("operation_stops")
      .select("operation_id, stop_no, duration_min, category")
      .limit(2000),
    supabase
      .from("orders")
      .select("id, status, due_date")
      .in("status", ["confirmed", "in_production"])
      .limit(500),
    supabase
      .from("order_lines")
      .select("id, order_id, required_area_m2")
      .limit(2000),
    supabase
      .from("order_allocations")
      .select("order_line_id, allocated_area_m2")
      .limit(2000),
    getPlatformConfig(),
  ]);

  const summaryMap = new Map<number, OperationTelemetrySummaryRow>();
  for (const row of summaryRes.data ?? []) {
    summaryMap.set(row.operation_id, {
      ...row,
      motor_peaks: (row.motor_peaks ?? []) as unknown as MotorPeakStat[],
      in_op_stops: (row.in_op_stops ?? []) as unknown as InOperationStopEvent[],
    });
  }

  // Fallback to raw telemetry only when precomputed summaries table is empty/not backfilled
  const useSummaryFastPath = summaryMap.size > 0;
  const telemByOp = new Map<
    number,
    Array<{ ts: string; channels: Record<string, number> }>
  >();
  let fallbackSteps: Array<RecipeStepInputRow & { operation_id: number }> = [];
  let fallbackDetails: Array<{
    operation_id: number;
    a1_length_end_m: number | null;
    a2_length_end_m: number | null;
  }> = [];

  if (!useSummaryFastPath) {
    const [telemRes, stepsRes, detailsRes] = await Promise.all([
      supabase
        .from("telemetry")
        .select("operation_id, ts, channels")
        .order("operation_id", { ascending: true })
        .order("ts", { ascending: true })
        .limit(10000),
      supabase
        .from("operation_steps")
        .select(
          "operation_id, step_no, feed_pos_mm, feed_vel_mm_min, line_vel_m_s, for_length_m, back_length_m, a1_tension_n, a2_tension_n, machine_cost_time_min, machine_cost_line_m"
        )
        .order("operation_id", { ascending: true })
        .order("step_no", { ascending: true })
        .limit(5000),
      supabase
        .from("operation_details")
        .select("operation_id, a1_length_end_m, a2_length_end_m")
        .limit(2000),
    ]);
    for (const row of telemRes.data ?? []) {
      const list = telemByOp.get(row.operation_id) ?? [];
      list.push({
        ts: row.ts,
        channels: (row.channels ?? {}) as Record<string, number>,
      });
      telemByOp.set(row.operation_id, list);
    }
    fallbackSteps = (stepsRes.data ?? []) as Array<
      RecipeStepInputRow & { operation_id: number }
    >;
    fallbackDetails = detailsRes.data ?? [];
  }

  const dbStopsByOp = new Map<number, { totalMin: number; count: number }>();
  for (const row of dbStopsRes.data ?? []) {
    const cur = dbStopsByOp.get(row.operation_id) ?? { totalMin: 0, count: 0 };
    cur.totalMin += Number(row.duration_min ?? 0);
    cur.count += 1;
    dbStopsByOp.set(row.operation_id, cur);
  }

  const inOpStopsByOp: Record<number, OperationInOpStopSummary> = {};
  if (useSummaryFastPath) {
    for (const [opId, sum] of summaryMap.entries()) {
      inOpStopsByOp[opId] = {
        in_operation_stop_minutes: sum.in_operation_stop_minutes,
        active_cutting_minutes: sum.active_cutting_minutes,
        stop_count: sum.stop_count,
      };
    }
  } else {
    for (const [opId, pts] of telemByOp.entries()) {
      const analysis = analyzeTelemetryStops(pts);
      inOpStopsByOp[opId] = {
        in_operation_stop_minutes: analysis.in_operation_stop_minutes,
        active_cutting_minutes: analysis.active_cutting_minutes,
        stop_count: analysis.in_operation_stops.length,
      };
    }
  }
  for (const [opId, agg] of dbStopsByOp.entries()) {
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

  const allOps = opsRes.data ?? [];
  const latestStartIso = allOps[0]?.started_at ?? null;
  const cutoffDate = computeRangeStartIso(params.range, latestStartIso);

  const filteredOps = allOps.filter((op) => {
    if (
      params.machine &&
      params.machine !== "all" &&
      op.machine_code !== params.machine
    ) {
      return false;
    }
    if (cutoffDate && op.started_at && op.started_at.slice(0, 10) < cutoffDate) {
      return false;
    }
    if (params.q) {
      const q = params.q.toLowerCase();
      const match =
        String(op.operation_id ?? "").includes(q) ||
        (op.wire_serial ?? "").toLowerCase().includes(q) ||
        (op.stone_names ?? "").toLowerCase().includes(q) ||
        (op.block_nos ?? "").toLowerCase().includes(q);
      if (!match) return false;
    }
    return true;
  });

  const wires = wiresRes.data ?? [];
  const downtimeCategoriesByOp: Record<number, string | null> = {};
  for (const g of gapsRes.data ?? []) {
    if (g.operation_id !== null) {
      downtimeCategoriesByOp[g.operation_id] = g.category;
    }
  }
  const summary = summarizeOperations(
    filteredOps,
    wires,
    inOpStopsByOp,
    downtimeCategoriesByOp
  );

  const planMap: Record<number, PlanVsActualRow> = {};
  for (const p of planRes.data ?? []) {
    if (p.operation_id !== null) {
      planMap[p.operation_id] = p;
    }
  }

  const latestBatch = batchesRes.data;
  const stoneNames = (stonesRes.data ?? []).map((s) => s.name);
  const filteredOpIdSet = new Set(
    filteredOps.map((o) => o.operation_id).filter((id): id is number => id !== null)
  );
  const filteredCosts = (costKpisRes.data ?? []).filter(
    (c) => c.operation_id !== null && filteredOpIdSet.has(c.operation_id)
  );

  const plannedLineCostByOp = new Map<number, number>();
  for (const [id, p] of Object.entries(planMap)) {
    if (typeof p.planned_line_cost_m === "number") {
      plannedLineCostByOp.set(Number(id), p.planned_line_cost_m);
    }
  }

  const filteredDbStops = (dbStopsRes.data ?? []).filter((s) =>
    filteredOpIdSet.has(s.operation_id)
  );

  let advanced;
  if (useSummaryFastPath) {
    advanced = computeAdvancedKpisFromSummaries({
      ops: filteredOps,
      summaries: summaryMap,
      stops: filteredDbStops,
      plannedLineCostByOp,
      adherenceTargetPct: platformConfig.kpi_config.adherence_target_pct,
    });
  } else {
    const stepsByOp = new Map<number, RecipeStepInputRow[]>();
    for (const s of fallbackSteps) {
      if (!filteredOpIdSet.has(s.operation_id)) continue;
      const l = stepsByOp.get(s.operation_id) ?? [];
      l.push(s);
      stepsByOp.set(s.operation_id, l);
    }
    const filteredTelemByOp = new Map(
      [...telemByOp.entries()].filter(([id]) => filteredOpIdSet.has(id))
    );
    advanced = computeAdvancedKpis({
      ops: filteredOps,
      telemByOp: filteredTelemByOp,
      stepsByOp,
      details: fallbackDetails,
      stops: filteredDbStops,
      plannedLineCostByOp,
      adherenceTargetPct: platformConfig.kpi_config.adherence_target_pct,
    });
  }

  // Compute Lean Takt Time vs Actual Pace + Unclassified Stop Loss
  const allocByLine = new Map<number, number>();
  for (const a of orderAllocsRes.data ?? []) {
    allocByLine.set(
      a.order_line_id,
      (allocByLine.get(a.order_line_id) ?? 0) + Number(a.allocated_area_m2 ?? 0)
    );
  }
  const remainingByOrder = new Map<number, number>();
  for (const line of orderLinesRes.data ?? []) {
    const rem = Math.max(
      0,
      Number(line.required_area_m2 ?? 0) - (allocByLine.get(line.id) ?? 0)
    );
    remainingByOrder.set(
      line.order_id,
      (remainingByOrder.get(line.order_id) ?? 0) + rem
    );
  }
  const openOrderDemands = (openOrdersRes.data ?? []).map((o) => ({
    orderId: o.id,
    dueDate: o.due_date ?? null,
    remainingAreaM2: remainingByOrder.get(o.id) ?? 0,
  }));

  const uniqueSaws = new Set(
    filteredOps
      .map((o) => o.machine_code)
      .filter((c): c is string => Boolean(c))
  );
  const avgAreaPerSlab =
    summary.totalAreaM2 !== null &&
    summary.totalAreaM2 > 0 &&
    summary.totalSlabs !== null &&
    summary.totalSlabs > 0
      ? summary.totalAreaM2 / summary.totalSlabs
      : 4.5;

  const taktSummary = computeTaktPace({
    openOrders: openOrderDemands,
    actualRateM2H: summary.outputRateM2H,
    targetRateM2H: platformConfig.kpi_config.target_rate_m2_h,
    activeSawsCount: Math.max(1, uniqueSaws.size),
    workingDaysPerWeek: platformConfig.schedule_config.weekend_enabled ? 6 : 7,
    avgAreaPerSlabM2: avgAreaPerSlab,
  });

  const unclassifiedCategoryEntry = advanced.categories.find((c) =>
    isStopUnclassified(c.category)
  );
  const unclassifiedStopsCount = unclassifiedCategoryEntry?.count ?? 0;
  const unclassifiedStopsPct = unclassifiedCategoryEntry?.pct ?? 0;

  return (
    <main className="relative bg-surface min-h-[calc(100vh-3.5rem)]">
      <div className="w-full max-w-[1440px] mx-auto p-margin-lg">
        <div className="flex flex-col w-full space-y-space-md">
          {/* TOP STATUS BANNER: Plant Status & Latest Import */}
          <div className="relative overflow-hidden w-full bg-surface-container-low rounded-xl px-4 py-3.5 flex flex-wrap items-center justify-between gap-3 border border-outline-variant/70 shadow-xs">
            <div
              aria-hidden="true"
              className="absolute inset-x-0 top-0 h-[2px] bg-gradient-to-r from-secondary via-primary to-tertiary opacity-70"
            />
            <div className="flex items-center gap-3.5 min-w-0 flex-wrap">
              <MaadiLogo variant="section" sectionLabel={t("dash.banner.section")} />
              <div className="flex items-center gap-2">
                <span className="relative flex h-2.5 w-2.5">
                  <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-tertiary opacity-75" />
                  <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-tertiary" />
                </span>
                <span className="text-xs font-semibold text-tertiary">
                  {t("common.plantOnline")}
                </span>
              </div>
              <div className="h-3.5 w-px bg-outline-variant hidden sm:block" />
              <div className="flex items-center gap-1.5 min-w-0">
                <span className="material-symbols-outlined text-[16px] text-secondary">
                  upload_file
                </span>
                <span className="text-[13px] text-on-surface-variant truncate">
                  {t("dash.banner.latestUpload")}{" "}
                  <span className="font-mono text-on-surface font-medium" dir="ltr">
                    {latestBatch?.filename ?? "—"}
                  </span>{" "}
                  <span className="text-outline">
                    {t("dash.banner.rowsChecks", {
                      rows: latestBatch?.rows_read ?? 0,
                      checks: latestBatch?.checks_raised ?? 0,
                    })}
                  </span>
                </span>
              </div>
            </div>
            <div className="flex items-center gap-3 text-xs text-outline">
              <span>
                {t("dash.banner.operations")}{" "}
                <strong className="font-mono tabular-nums text-on-surface">
                  {filteredOps.length}
                </strong>
              </span>
              <span className="text-outline-variant">•</span>
              <span>
                {t("dash.banner.dataQuality")}{" "}
                <strong className="font-mono tabular-nums text-secondary">
                  {dqRes.data?.score_pct !== null &&
                  dqRes.data?.score_pct !== undefined
                    ? `${dqRes.data.score_pct.toFixed(1)}%`
                    : "—"}
                </strong>
              </span>
            </div>
          </div>

          {/* 1. TOP KPI STATS ROW (12 Authoritative SQL View KPIs) */}
          <ProductionKPIGrid
            summary={summary}
            dqScore={dqRes.data ?? null}
            wireCount={wires.length}
          />

          {/* 1b. LEAN TAKT TIME VS ACTUAL PACE & WASTE PULSE */}
          <TaktPacePanel
            takt={taktSummary}
            unclassifiedStopsCount={unclassifiedStopsCount}
            unclassifiedStopsPct={unclassifiedStopsPct}
          />

          {/* 2. ADVANCED ANALYTICS (new KPIs) */}
          {platformConfig.feature_flags.show_advanced_kpis && (
            <AdvancedKPIPanel data={advanced} />
          )}

          {/* 2b. ACTIVE & LATEST SAW RUNS */}
          <ActiveSawCards operations={filteredOps} planMap={planMap} />

          {/* 3. DAILY PRODUCTION & DOWNTIME ANALYTICS */}
          <DowntimeChart
            dailyKpis={dailyRes.data ?? []}
            downtimeGaps={gapsRes.data ?? []}
            summary={summary}
          />

          {/* 4. EXECUTIVE COSTING & FACTORY INTELLIGENCE SUITE */}
          <DashboardAnalyticsSuite
            stones={stoneKpisRes.data ?? []}
            wires={wires}
            dailyKpis={dailyRes.data ?? []}
            operators={operatorKpisRes.data ?? []}
            costs={filteredCosts}
            grooves={grooveKpisRes.data ?? []}
          />

          {/* 5. OPERATIONS MASTER LOG TABLE */}
          <OperationsTable operations={filteredOps} stones={stoneNames} />

          {/* 5. QUICK CSV LOG INGEST BANNER */}
          <section className="relative overflow-hidden bg-surface-container-low rounded-xl border border-outline-variant/70 p-space-md shadow-xs">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-space-md">
              <div className="flex items-start gap-space-md">
                <div className="w-10 h-10 rounded-lg bg-primary/10 border border-primary/30 flex items-center justify-center shrink-0">
                  <span className="material-symbols-outlined text-secondary text-[22px]">
                    terminal
                  </span>
                </div>
                <div className="space-y-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-headline-sm text-headline-sm text-on-surface font-semibold">
                      {t("dash.ingest.title")}
                    </span>
                    <span className="px-2 py-0.5 rounded-full bg-tertiary/10 text-tertiary text-[11px] font-medium border border-tertiary/20">
                      {t("dash.ingest.badge")}
                    </span>
                    <MaadiLogo variant="section" sectionLabel={t("dash.ingest.section")} className="hidden sm:inline-flex" />
                  </div>
                  <p className="font-body-sm text-body-sm text-on-surface-variant">
                    {t("dash.ingest.desc")}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-space-md self-end md:self-center shrink-0">
                <Link
                  href="/dashboard/upload"
                  className="h-9 px-space-md bg-secondary text-on-secondary hover:bg-secondary-fixed rounded-lg font-label-sm text-label-sm uppercase flex items-center gap-2 transition-colors font-semibold shadow-xs"
                >
                  <span className="material-symbols-outlined text-[16px]">
                    upload_file
                  </span>
                  <span>{t("dash.ingest.btn")}</span>
                </Link>
              </div>
            </div>
          </section>
        </div>
      </div>
    </main>
  );
}
