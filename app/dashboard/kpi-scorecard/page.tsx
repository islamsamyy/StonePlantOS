import Link from "next/link";
import { createUserServerClient } from "@/lib/supabase/server";
import {
  fmt,
  fmtInt,
  summarizeOperations,
  type DowntimeGapRow,
  type OperationCostKpiRow,
  type OperationKpiRow,
  type WireKpiRow,
} from "@/lib/kpi";
import { formatMoney } from "@/lib/platform-config";
import { getPlatformConfig } from "@/lib/platform-config-server";
import {
  filterRowsByGlobalParams,
  parseGlobalFilters,
  type GlobalFilterParams,
} from "@/lib/filters";
import { computeExecutiveScorecard } from "@/lib/kpi-scorecard";
import { PageHeroBanner } from "../components/PageHeroBanner";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Executive KPI Scorecard & SPC | WireCut OS",
  description:
    "Industrial OEE, MTBF/MTTR, PM Compliance, Throughput Accounting, Cost of Downtime, OTD %, and Slab Thickness SPC Cpk",
};

export default async function KpiScorecardPage({
  searchParams,
}: {
  searchParams: Promise<GlobalFilterParams>;
}) {
  const [rawParams, supabase, config] = await Promise.all([
    searchParams,
    createUserServerClient(),
    getPlatformConfig(),
  ]);
  const filters = parseGlobalFilters(rawParams);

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
  ] = await Promise.all([
    supabase
      .from("operation_kpis")
      .select("*")
      .order("operation_id", { ascending: false }),
    supabase.from("wire_kpis").select("*"),
    supabase.from("downtime_gaps").select("*").limit(500),
    supabase.from("operation_cost_kpis").select("*"),
    supabase
      .from("work_orders")
      .select("task_id, status, created_at, completed_at, machine_code"),
    supabase
      .from("quality_records")
      .select("operation_id, target_thickness_mm, measured_min_mm, measured_max_mm, rejected_slabs")
      .limit(500),
    supabase
      .from("orders")
      .select("id, status, due_date, created_at"),
    supabase
      .from("order_lines")
      .select("id, order_id, required_area_m2"),
    supabase
      .from("order_allocations")
      .select("order_line_id, allocated_area_m2"),
    supabase
      .from("operation_stops")
      .select("operation_id")
      .limit(2000),
  ]);

  const { filtered: ops } = filterRowsByGlobalParams(
    (opsRes.data ?? []) as OperationKpiRow[],
    filters,
    {
      getDate: (o) => o.started_at,
      getMachine: (o) => o.machine_code,
    }
  );
  const opIdSet = new Set(
    ops.map((o) => o.operation_id).filter((id): id is number => id !== null)
  );

  const gaps = ((gapsRes.data ?? []) as DowntimeGapRow[]).filter(
    (g) => !filters.hasActiveFilter || (g.operation_id !== null && opIdSet.has(g.operation_id))
  );
  const downtimeCats: Record<number, string | null> = {};
  const blockLoadingGapsH: number[] = [];
  for (const g of gaps) {
    if (g.operation_id !== null) downtimeCats[g.operation_id] = g.category;
    if (
      g.category?.toLowerCase().includes("block loading") &&
      g.gap_hours !== null &&
      g.gap_hours >= 0
    ) {
      blockLoadingGapsH.push(g.gap_hours);
    }
  }

  const summary = summarizeOperations(
    ops,
    (wiresRes.data ?? []) as WireKpiRow[],
    undefined,
    downtimeCats
  );

  const costs = ((costsRes.data ?? []) as OperationCostKpiRow[]).filter(
    (c) => !filters.hasActiveFilter || (c.operation_id !== null && opIdSet.has(c.operation_id))
  );
  const workOrders = (woRes.data ?? []).filter(
    (w) => filters.machine === "all" || w.machine_code === filters.machine
  );
  const qualityRecords = (qcRes.data ?? []).filter(
    (q) => !filters.hasActiveFilter || opIdSet.has(q.operation_id)
  );
  const orders = ordersRes.data ?? [];
  const openOrderIds = new Set(
    orders
      .filter((o) => o.status !== "fulfilled" && o.status !== "cancelled")
      .map((o) => o.id)
  );
  const allocByLine = new Map<number, number>();
  for (const a of allocsRes.data ?? []) {
    allocByLine.set(
      a.order_line_id,
      (allocByLine.get(a.order_line_id) ?? 0) + (a.allocated_area_m2 ?? 0)
    );
  }
  const openOrderAreaM2 = (linesRes.data ?? [])
    .filter((l) => openOrderIds.has(l.order_id))
    .reduce(
      (acc, l) =>
        acc + Math.max(0, (l.required_area_m2 ?? 0) - (allocByLine.get(l.id) ?? 0)),
      0
    );

  const scorecard = computeExecutiveScorecard({
    ops,
    costs,
    workOrders,
    qualityRecords,
    orders,
    openOrderAreaM2,
    blockLoadingGapsH,
    targetRateM2H: config.kpi_config.target_rate_m2_h,
    defaultThicknessMm: config.erp_config.default_slab_thickness_mm,
    kerfMm: config.kpi_config.default_bead_initial_mm,
    workingUtilizationPct: summary.workingUtilizationPct,
    countableDowntimeH: summary.machineRestDowntimeH,
    unplannedStopCount: (stopsRes.data ?? []).filter(
      (s) => !filters.hasActiveFilter || opIdSet.has(s.operation_id)
    ).length,
  });

  const loc = config.localization_config;
  const spc = scorecard.thicknessSpc;

  return (
    <div className="p-space-lg space-y-space-lg max-w-[1720px] mx-auto w-full">
      <PageHeroBanner
        icon="analytics"
        sectionTag="EXECUTIVE KPI SCORECARD"
        title="Industrial OEE, Reliability, Throughput & SPC"
        badge={
          <span className="px-2.5 py-0.5 rounded-full bg-tertiary/15 text-tertiary font-label-sm text-[10px] tracking-wider uppercase font-bold">
            OEE: {fmt(scorecard.oeePct, 1, "%")} · {ops.length} OPS ANALYZED
          </span>
        }
        description="World-class manufacturing scorecard combining Equipment Effectiveness (OEE), MTBF/MTTR reliability, Throughput Accounting (Contribution/Saw-Hour & Cost of Downtime), OTD, and Statistical Process Control (Cpk)."
        actions={
          <Link
            href="/dashboard/optimization"
            className="px-space-sm py-1.5 rounded-lg bg-secondary text-on-secondary font-label-sm text-label-sm uppercase font-semibold flex items-center gap-1.5 hover:bg-secondary-fixed transition-colors"
          >
            <span className="material-symbols-outlined text-[16px]">hub</span>
            Open OR Optimization Hub
          </Link>
        }
      />

      {/* Section 1: OEE Breakdown */}
      <section className="bg-surface-container rounded-xl p-space-md border border-outline-variant/60 space-y-4">
        <div className="flex items-center justify-between flex-wrap gap-2">
          <div>
            <h2 className="font-headline-sm text-headline-sm text-on-surface font-semibold">
              1. Overall Equipment Effectiveness (OEE = Availability × Performance × Quality)
            </h2>
            <p className="font-mono text-[11px] text-outline">
              Target Output Rate: {config.kpi_config.target_rate_m2_h} m²/h · Target Working Utilization: {config.kpi_config.utilization_target_pct}%
            </p>
          </div>
          <div className="font-mono text-2xl font-bold text-secondary">
            {fmt(scorecard.oeePct, 1, "%")}
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 font-mono">
          {[
            {
              label: "Availability (Working Utilization)",
              val: scorecard.availabilityPct,
              color: "bg-secondary",
              sub: "Cutting h ÷ working span (excl. weekend/holidays)",
            },
            {
              label: "Performance (Speed vs Target)",
              val: scorecard.performancePct,
              color: "bg-primary",
              sub: `Actual rate vs ${config.kpi_config.target_rate_m2_h} m²/h benchmark`,
            },
            {
              label: "Quality (First-Pass Slab Yield)",
              val: scorecard.qualityPct,
              color: "bg-tertiary",
              sub: "(Total slabs − rejected slabs) ÷ total slabs",
            },
          ].map((item) => (
            <div
              key={item.label}
              className="p-3.5 rounded-lg bg-surface-container-lowest border border-outline-variant/50 space-y-2"
            >
              <div className="flex justify-between text-xs">
                <span className="text-outline uppercase text-[10px]">
                  {item.label}
                </span>
                <span className="font-bold text-on-surface">
                  {fmt(item.val, 1, "%")}
                </span>
              </div>
              <div className="w-full h-2 rounded-full bg-surface-container-high overflow-hidden">
                <div
                  className={`h-full rounded-full ${item.color}`}
                  style={{ width: `${Math.min(100, Math.round(item.val ?? 0))}%` }}
                />
              </div>
              <div className="text-[10px] text-outline">{item.sub}</div>
            </div>
          ))}
        </div>
      </section>

      {/* Section 2: Throughput Accounting & Financial Bottleneck KPIs */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-space-sm font-mono">
        <div className="bg-surface-container rounded-lg p-space-md border border-outline-variant/60">
          <span className="text-[10px] uppercase text-outline">
            Contribution Margin / Saw-Hour
          </span>
          <div className="font-data-display text-data-display text-tertiary font-bold mt-1">
            {formatMoney(scorecard.contributionPerSawHour, loc, { decimals: 0 })}
            <span className="text-xs font-normal text-outline"> / h</span>
          </div>
          <span className="text-[11px] text-outline mt-1 block">
            Revenue/h: {formatMoney(scorecard.revenuePerSawHour, loc, { decimals: 0 })}
          </span>
        </div>

        <div className="bg-surface-container rounded-lg p-space-md border border-error/40">
          <span className="text-[10px] uppercase text-error">
            Estimated Cost of Downtime
          </span>
          <div className="font-data-display text-data-display text-error font-bold mt-1">
            {formatMoney(scorecard.costOfDowntime, loc, { decimals: 0 })}
          </div>
          <span className="text-[11px] text-outline mt-1 block">
            Countable downtime × contribution/saw-h
          </span>
        </div>

        <div className="bg-surface-container rounded-lg p-space-md border border-outline-variant/60">
          <span className="text-[10px] uppercase text-outline">
            Wire Cost Share &amp; Kerf Loss
          </span>
          <div className="font-data-display text-data-display text-secondary font-bold mt-1">
            {fmt(scorecard.wireCostSharePct, 1, "%")}
          </div>
          <span className="text-[11px] text-outline mt-1 block">
            Kerf Loss @ {config.erp_config.default_slab_thickness_mm}mm:{" "}
            <strong>{fmt(scorecard.kerfLossPct, 1, "%")}</strong>
          </span>
        </div>

        <div className="bg-surface-container rounded-lg p-space-md border border-outline-variant/60">
          <span className="text-[10px] uppercase text-outline">
            On-Time Delivery &amp; Backlog
          </span>
          <div className="font-data-display text-data-display text-on-surface font-bold mt-1">
            {fmt(scorecard.otdPct, 1, "%")}
          </div>
          <span className="text-[11px] text-outline mt-1 block">
            Open Backlog: <strong>{fmt(scorecard.backlogDays, 1, "days")}</strong> ({fmt(openOrderAreaM2, 0, "m²")})
          </span>
        </div>
      </div>

      {/* Section 3: Reliability (MTBF / MTTR / PM) & SPC Capability (Cpk) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-space-md">
        <div className="lg:col-span-6 bg-surface-container rounded-xl p-space-md border border-outline-variant/60 space-y-3 font-mono">
          <h2 className="font-headline-sm text-headline-sm text-on-surface font-semibold font-sans">
            2. Maintenance Reliability (MTBF · MTTR · PM Ratio)
          </h2>
          <div className="grid grid-cols-2 gap-3 text-xs">
            <div className="p-3 rounded-lg bg-surface-container-lowest border border-outline-variant/40">
              <span className="text-[10px] uppercase text-outline block">MTBF (Mean Time Between Failures)</span>
              <span className="text-xl font-bold text-secondary mt-1 block">
                {fmt(scorecard.mtbfHours, 1, "h")}
              </span>
            </div>
            <div className="p-3 rounded-lg bg-surface-container-lowest border border-outline-variant/40">
              <span className="text-[10px] uppercase text-outline block">MTTR (Mean Time To Repair)</span>
              <span className="text-xl font-bold text-on-surface mt-1 block">
                {fmt(scorecard.mttrHours, 1, "h")}
              </span>
            </div>
            <div className="p-3 rounded-lg bg-surface-container-lowest border border-outline-variant/40">
              <span className="text-[10px] uppercase text-outline block">PM Compliance / Planned Ratio</span>
              <span className="text-lg font-bold text-tertiary mt-1 block">
                {fmt(scorecard.pmCompliancePct, 0, "%")} / {fmt(scorecard.plannedMaintRatioPct, 0, "%")}
              </span>
            </div>
            <div className="p-3 rounded-lg bg-surface-container-lowest border border-outline-variant/40">
              <span className="text-[10px] uppercase text-outline block">Avg Block Changeover Time</span>
              <span className="text-lg font-bold text-primary mt-1 block">
                {fmt(scorecard.avgChangeoverHours, 2, "h")}
              </span>
            </div>
          </div>
        </div>

        <div className="lg:col-span-6 bg-surface-container rounded-xl p-space-md border border-outline-variant/60 space-y-3 font-mono">
          <div className="flex items-center justify-between">
            <h2 className="font-headline-sm text-headline-sm text-on-surface font-semibold font-sans">
              3. Statistical Process Control (Slab Thickness SPC &amp; Cpk)
            </h2>
            <span
              className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${
                spc.status === "capable"
                  ? "bg-tertiary/15 text-tertiary"
                  : spc.status === "marginal"
                  ? "bg-warning-container text-warning"
                  : spc.status === "incapable"
                  ? "bg-error/15 text-error"
                  : "bg-surface-container-high text-outline"
              }`}
            >
              {spc.status.replace("_", " ")}
            </span>
          </div>

          <div className="grid grid-cols-3 gap-2.5 text-xs">
            <div className="p-3 rounded-lg bg-surface-container-lowest border border-outline-variant/40">
              <span className="text-[10px] text-outline block">MEAN / σ</span>
              <span className="font-bold text-on-surface mt-0.5 block">
                {fmt(spc.mean, 2)} ± {fmt(spc.stdDev, 3)} mm
              </span>
            </div>
            <div className="p-3 rounded-lg bg-surface-container-lowest border border-outline-variant/40">
              <span className="text-[10px] text-outline block">Cp / Cpk</span>
              <span className="font-bold text-secondary mt-0.5 block">
                {fmt(spc.cp, 2)} / {fmt(spc.cpk, 2)}
              </span>
            </div>
            <div className="p-3 rounded-lg bg-surface-container-lowest border border-outline-variant/40">
              <span className="text-[10px] text-outline block">SAMPLES / 3σ OOC</span>
              <span className="font-bold text-on-surface mt-0.5 block">
                {fmtInt(spc.sampleCount)} /{" "}
                <span className={spc.outOfControlCount > 0 ? "text-error" : "text-tertiary"}>
                  {fmtInt(spc.outOfControlCount)}
                </span>
              </span>
            </div>
          </div>
          <p className="text-[11px] text-outline">
            Control limits: LCL = {fmt(spc.lcl, 2, "mm")} · UCL = {fmt(spc.ucl, 2, "mm")} (evaluated against ±1.0 mm tolerance; log caliper readings in{" "}
            <Link href="/dashboard/orders" className="text-secondary underline">
              Orders → Quality
            </Link>
            ).
          </p>
        </div>
      </div>
    </div>
  );
}
