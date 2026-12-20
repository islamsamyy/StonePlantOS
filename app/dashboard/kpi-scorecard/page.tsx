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
import { computePeriodComparisons } from "@/lib/analytics/trends";
import { buildDefectAndAbortPareto } from "@/lib/analytics/pareto";
import { evaluateKpiTarget, ragBadgeClasses } from "@/lib/analytics/targets";
import SparklineTrendsPanel from "../components/SparklineTrendsPanel";
import ParetoChartPanel from "../components/ParetoChartPanel";
import { PageHeroBanner } from "../components/PageHeroBanner";
import { getDashboardLocale } from "@/lib/i18n/server";
import { createL } from "@/lib/i18n";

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
  const [rawParams, supabase, config, locale] = await Promise.all([
    searchParams,
    createUserServerClient(),
    getPlatformConfig(),
    getDashboardLocale(),
  ]);
  const l = createL(locale);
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
    stonesBlockRes,
    abortedOpsRes,
    dqScoreRes,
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
      .select("operation_id, target_thickness_mm, measured_min_mm, measured_max_mm, rejected_slabs, reject_cause")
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
    supabase
      .from("operation_stones")
      .select("operation_id, length_mm, width_mm, height_mm")
      .limit(3000),
    supabase
      .from("operations")
      .select("id, status, abort_reason")
      .eq("status", "aborted")
      .limit(500),
    supabase
      .from("data_quality_score")
      .select("score_pct")
      .maybeSingle(),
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

  const rawCosts = ((costsRes.data ?? []) as OperationCostKpiRow[]).filter(
    (c) => !filters.hasActiveFilter || (c.operation_id !== null && opIdSet.has(c.operation_id))
  );
  const { applyAmortizedWireCost } = await import("@/lib/costing");
  const costs = applyAmortizedWireCost(
    rawCosts,
    (wiresRes.data ?? []) as WireKpiRow[],
    config.erp_config.default_wire_price_per_m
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

  const PLANNED_CATS = ["block loading", "preventive maintenance", "shift handover", "holiday", "roller groove"];
  let plannedDowntimeH = 0;
  let unplannedDowntimeH = 0;
  for (const g of gaps) {
    if (g.gap_hours !== null && g.gap_hours > 0 && !g.is_overlap) {
      const cat = (g.category ?? "").toLowerCase();
      if (PLANNED_CATS.some((p) => cat.includes(p))) {
        plannedDowntimeH += g.gap_hours;
      } else {
        unplannedDowntimeH += g.gap_hours;
      }
    }
  }

  const blockVolumeM3 = (stonesBlockRes.data ?? [])
    .filter((b) => !filters.hasActiveFilter || opIdSet.has(b.operation_id))
    .reduce((acc, b) => {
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
    plannedDowntimeH,
    unplannedDowntimeH,
    blockVolumeM3,
    dataQualityScorePct: dqScoreRes.data?.score_pct ?? null,
  });

  const periodComparisons = computePeriodComparisons({
    ops: (opsRes.data ?? []) as OperationKpiRow[],
    costs: (costsRes.data ?? []) as OperationCostKpiRow[],
  });

  const slabsByOp = new Map(ops.map((o) => [o.operation_id, o.slabs ?? 1]));
  const defectPareto = buildDefectAndAbortPareto({
    qualityRecords: qualityRecords.map((q) => ({
      reject_cause: q.reject_cause,
      rejected_slabs: q.rejected_slabs,
    })),
    abortedOperations: (abortedOpsRes.data ?? [])
      .filter((a) => !filters.hasActiveFilter || opIdSet.has(a.id))
      .map((a) => ({
        status: a.status,
        abort_reason: a.abort_reason,
        slabs: slabsByOp.get(a.id) ?? 1,
      })),
  });

  const kpiCfg = config.kpi_config;
  const oeeEval = evaluateKpiTarget(scorecard.oeePct, kpiCfg.oee_target_pct, "higher");
  const costEval = evaluateKpiTarget(scorecard.fullCostPerM2, kpiCfg.max_cost_per_m2, "lower");
  const kwhEval = evaluateKpiTarget(scorecard.kwhPerM2, kpiCfg.max_kwh_per_m2, "lower");
  const wireEval = evaluateKpiTarget(scorecard.wirePerM2, kpiCfg.max_wire_per_m2, "lower");
  const otdEval = evaluateKpiTarget(scorecard.otdPct, kpiCfg.otd_target_pct, "higher");
  const mtbfEval = evaluateKpiTarget(scorecard.mtbfHours, kpiCfg.min_mtbf_hours, "higher");
  const mttrEval = evaluateKpiTarget(scorecard.mttrHours, kpiCfg.max_mttr_hours, "lower");

  const loc = config.localization_config;
  const spc = scorecard.thicknessSpc;
  const spcStatusLabel =
    spc.status === "capable"
      ? l("Capable", "قادر إحصائيًا")
      : spc.status === "marginal"
        ? l("Marginal", "حدّي")
        : spc.status === "incapable"
          ? l("Incapable", "غير قادر")
          : l("Insufficient Data", "بيانات غير كافية");

  return (
    <div className="p-space-lg space-y-space-lg max-w-[1720px] mx-auto w-full">
      <PageHeroBanner
        icon="analytics"
        sectionTag={l("EXECUTIVE KPI SCORECARD", "بطاقة الأداء التنفيذية")}
        title={l("Industrial OEE, Reliability, Throughput & SPC", "كفاءة المعدات OEE والاعتمادية والإنتاجية وضبط الجودة SPC")}
        badge={
          <span className="px-2.5 py-0.5 rounded-full bg-tertiary/15 text-tertiary font-label-sm text-[10px] tracking-wider uppercase font-bold">
            OEE: {fmt(scorecard.oeePct, 1, "%")} · {ops.length} {l("OPS ANALYZED", "عملية محلّلة")}
          </span>
        }
        description={l(
          "World-class manufacturing scorecard combining Equipment Effectiveness (OEE), MTBF/MTTR reliability, Throughput Accounting (Contribution/Saw-Hour & Cost of Downtime), OTD, and Statistical Process Control (Cpk).",
          "بطاقة أداء صناعية شاملة تجمع بين فعالية المعدات الكلية (OEE) واعتمادية الصيانة (MTBF/MTTR) ومحاسبة الإنتاجية (الهامش/ساعة المنشار وتكلفة التوقف) والالتزام بالتسليم (OTD) وضبط الجودة الإحصائي (SPC / Cpk)."
        )}
        actions={
          <div className="flex items-center gap-2 flex-wrap">
            <Link
              href="/dashboard/reports/management-summary/print"
              className="px-space-sm py-1.5 rounded-lg bg-surface-container hover:bg-surface-container-high border border-outline-variant/60 text-on-surface font-label-sm text-label-sm uppercase font-semibold flex items-center gap-1.5 transition-colors"
            >
              <span className="material-symbols-outlined text-[16px]">print</span>
              {l("Print Bilingual Report", "طباعة تقرير ثنائي اللغة")}
            </Link>
            <Link
              href="/dashboard/wallboard"
              className="px-space-sm py-1.5 rounded-lg bg-surface-container hover:bg-surface-container-high border border-outline-variant/60 text-on-surface font-label-sm text-label-sm uppercase font-semibold flex items-center gap-1.5 transition-colors"
            >
              <span className="material-symbols-outlined text-[16px]">tv</span>
              {l("TV Wallboard", "شاشة العرض TV")}
            </Link>
            <Link
              href="/dashboard/settings"
              className="px-space-sm py-1.5 rounded-lg bg-secondary text-on-secondary font-label-sm text-label-sm uppercase font-semibold flex items-center gap-1.5 hover:bg-secondary-fixed transition-colors"
            >
              <span className="material-symbols-outlined text-[16px]">tune</span>
              {l("KPI Targets", "إدارة الأهداف")}
            </Link>
          </div>
        }
      />

      {/* Section 1: OEE Breakdown */}
      <section className="bg-surface-container rounded-xl p-space-md border border-outline-variant/60 space-y-4">
        <div className="flex items-center justify-between flex-wrap gap-2">
          <div>
            <h2 className="font-headline-sm text-headline-sm text-on-surface font-semibold">
              {l(
                "1. Overall Equipment Effectiveness (OEE = Availability × Performance × Quality)",
                "1. الفعالية الكلية للمعدات (OEE = الإتاحة × الأداء × الجودة)"
              )}
            </h2>
            <p className="font-mono text-[11px] text-outline">
              {l("Target Output Rate:", "معدل الإنتاج المستهدف:")} {config.kpi_config.target_rate_m2_h} m²/h ·{" "}
              {l("Target Working Utilization:", "نسبة التشغيل المستهدفة:")} {config.kpi_config.utilization_target_pct}%
            </p>
          </div>
          <div className="flex items-center gap-2.5">
            {oeeEval.status !== "neutral" && (
              <span className={`px-2 py-0.5 rounded text-[11px] font-semibold ${ragBadgeClasses(oeeEval.status)}`}>
                {l(oeeEval.labelEn, oeeEval.labelAr)} ({l("Target", "الهدف")}: {kpiCfg.oee_target_pct}%)
              </span>
            )}
            <div className="font-mono text-2xl font-bold text-secondary">
              {fmt(scorecard.oeePct, 1, "%")}
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 font-mono">
          {[
            {
              label: l("Availability (Working Utilization)", "الإتاحة (نسبة التشغيل الفعلية)"),
              val: scorecard.availabilityPct,
              color: "bg-secondary",
              sub: l(
                "Cutting h ÷ working span (excl. weekend/holidays)",
                "ساعات القص ÷ نافذة العمل (باستثناء الإجازات)"
              ),
            },
            {
              label: l("Performance (Speed vs Target)", "الأداء (السرعة مقابل المستهدف)"),
              val: scorecard.performancePct,
              color: "bg-primary",
              sub: l(
                `Actual rate vs ${config.kpi_config.target_rate_m2_h} m²/h benchmark`,
                `المعدل الفعلي مقابل معيار ${config.kpi_config.target_rate_m2_h} m²/h`
              ),
            },
            {
              label: l("Quality (First-Pass Slab Yield)", "الجودة (نسبة الألواح السليمة)"),
              val: scorecard.qualityPct,
              color: "bg-tertiary",
              sub: l(
                "(Total slabs − rejected slabs) ÷ total slabs",
                "(إجمالي الألواح − الألواح المرفوضة) ÷ إجمالي الألواح"
              ),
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

      {/* Section 1B: Period Trends (WoW / MoM / YTD) with Sparklines */}
      <SparklineTrendsPanel
        comparisons={periodComparisons}
        kpiConfig={config.kpi_config}
        loc={loc}
      />

      {/* Section 1C: Extended Manufacturing KPIs (Cost/m², Energy, Wire, Yield, Cycle Time, DQ) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-space-sm font-mono">
        <div className="bg-surface-container rounded-lg p-space-md border border-outline-variant/60 space-y-1">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[10px] uppercase text-outline">{l("Full Cost / m²", "التكلفة الكلية / m²")}</span>
            <span className={`px-1.5 py-0.5 rounded text-[10px] font-semibold ${ragBadgeClasses(costEval.status)}`}>
              {l(costEval.labelEn, costEval.labelAr)}
            </span>
          </div>
          <div className="font-data-display text-data-display text-on-surface font-bold">
            {formatMoney(scorecard.fullCostPerM2, loc)}
          </div>
          <span className="text-[11px] text-outline block">
            {l("Limit:", "الحد:")} {formatMoney(kpiCfg.max_cost_per_m2, loc)} · {l("Wire/Op:", "السلك/عملية:")} {formatMoney(scorecard.wireCostPerOp, loc, { decimals: 0 })}
          </span>
        </div>

        <div className="bg-surface-container rounded-lg p-space-md border border-outline-variant/60 space-y-1">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[10px] uppercase text-outline">{l("Energy & Wire Intensity", "كثافة الطاقة والسلك")}</span>
            <span className={`px-1.5 py-0.5 rounded text-[10px] font-semibold ${ragBadgeClasses(kwhEval.status)}`}>
              {l(kwhEval.labelEn, kwhEval.labelAr)}
            </span>
          </div>
          <div className="font-data-display text-data-display text-warning font-bold">
            {fmt(scorecard.kwhPerM2, 2, "kWh/m²")}
          </div>
          <span className="text-[11px] text-outline flex items-center justify-between">
            <span>{l("Wire:", "السلك:")} <strong className="text-on-surface">{fmt(scorecard.wirePerM2, 2, "m/m²")}</strong></span>
            <span className={`px-1.5 py-0.2 rounded text-[10px] ${ragBadgeClasses(wireEval.status)}`}>
              ≤ {kpiCfg.max_wire_per_m2}
            </span>
          </span>
        </div>

        <div className="bg-surface-container rounded-lg p-space-md border border-outline-variant/60 space-y-1">
          <span className="text-[10px] uppercase text-outline block">
            {l("Block Yield & Planned Downtime Split", "استخلاص الكتلة ونسبة التوقف المخطط")}
          </span>
          <div className="font-data-display text-data-display text-tertiary font-bold">
            {fmt(scorecard.blockYieldM2PerM3, 1, "m²/m³")}
          </div>
          <span className="text-[11px] text-outline block">
            {l("Planned / Unplanned Down:", "مخطط / غير مخطط:")}{" "}
            <strong className="text-on-surface">{fmt(scorecard.plannedDowntimePct, 0, "%")}</strong> /{" "}
            <strong className="text-error">{fmt(scorecard.unplannedDowntimePct, 0, "%")}</strong>
          </span>
        </div>

        <div className="bg-surface-container rounded-lg p-space-md border border-outline-variant/60 space-y-1">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[10px] uppercase text-outline">{l("Order Cycle · DQ Score · Aborts", "دورة الطلب · جودة البيانات · الإلغاء")}</span>
            <span className={`px-1.5 py-0.5 rounded text-[10px] font-semibold ${ragBadgeClasses(otdEval.status)}`}>
              OTD {fmt(scorecard.otdPct, 0, "%")}
            </span>
          </div>
          <div className="font-data-display text-data-display text-secondary font-bold">
            {fmt(scorecard.avgOrderCycleDays, 1, l("d", "يوم"))}
          </div>
          <span className="text-[11px] text-outline block">
            {l("DQ Score:", "جودة البيانات:")} <strong className="text-tertiary">{fmt(scorecard.dataQualityScorePct, 1, "%")}</strong> ·{" "}
            {l("Aborts:", "الإلغاء:")} <strong className="text-warning">{fmt(scorecard.abortedRatePct, 1, "%")}</strong>
          </span>
        </div>
      </div>

      {/* Section 2: Throughput Accounting & Financial Bottleneck KPIs */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-space-sm font-mono">
        <div className="bg-surface-container rounded-lg p-space-md border border-outline-variant/60">
          <span className="text-[10px] uppercase text-outline">
            {l("Contribution Margin / Saw-Hour", "هامش المساهمة / ساعة المنشار")}
          </span>
          <div className="font-data-display text-data-display text-tertiary font-bold mt-1">
            {formatMoney(scorecard.contributionPerSawHour, loc, { decimals: 0 })}
            <span className="text-xs font-normal text-outline"> / h</span>
          </div>
          <span className="text-[11px] text-outline mt-1 block">
            {l("Revenue/h:", "الإيراد/ساعة:")} {formatMoney(scorecard.revenuePerSawHour, loc, { decimals: 0 })}
          </span>
        </div>

        <div className="bg-surface-container rounded-lg p-space-md border border-error/40">
          <span className="text-[10px] uppercase text-error">
            {l("Estimated Cost of Downtime", "التكلفة التقديرية للتوقفات")}
          </span>
          <div className="font-data-display text-data-display text-error font-bold mt-1">
            {formatMoney(scorecard.costOfDowntime, loc, { decimals: 0 })}
          </div>
          <span className="text-[11px] text-outline mt-1 block">
            {l("Countable downtime × contribution/saw-h", "ساعات التوقف المحتسبة × هامش ساعة المنشار")}
          </span>
        </div>

        <div className="bg-surface-container rounded-lg p-space-md border border-outline-variant/60">
          <span className="text-[10px] uppercase text-outline">
            {l("Wire Cost Share & Kerf Loss", "حصة تكلفة السلك وفاقد القطع (Kerf)")}
          </span>
          <div className="font-data-display text-data-display text-secondary font-bold mt-1">
            {fmt(scorecard.wireCostSharePct, 1, "%")}
          </div>
          <span className="text-[11px] text-outline mt-1 block">
            {l("Kerf Loss @", "فاقد القطع عند")} {config.erp_config.default_slab_thickness_mm}mm:{" "}
            <strong>{fmt(scorecard.kerfLossPct, 1, "%")}</strong>
          </span>
        </div>

        <div className="bg-surface-container rounded-lg p-space-md border border-outline-variant/60">
          <span className="text-[10px] uppercase text-outline">
            {l("On-Time Delivery & Backlog", "التسليم في الموعد وحجم الطلبات المفتوحة")}
          </span>
          <div className="font-data-display text-data-display text-on-surface font-bold mt-1">
            {fmt(scorecard.otdPct, 1, "%")}
          </div>
          <span className="text-[11px] text-outline mt-1 block">
            {l("Open Backlog:", "المتراكم المفتوح:")} <strong>{fmt(scorecard.backlogDays, 1, l("days", "يوم"))}</strong> ({fmt(openOrderAreaM2, 0, "m²")})
          </span>
        </div>
      </div>

      {/* Section 3: Reliability (MTBF / MTTR / PM) & SPC Capability (Cpk) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-space-md">
        <div className="lg:col-span-6 bg-surface-container rounded-xl p-space-md border border-outline-variant/60 space-y-3 font-mono">
          <h2 className="font-headline-sm text-headline-sm text-on-surface font-semibold font-sans">
            {l(
              "2. Maintenance Reliability (MTBF · MTTR · PM Ratio)",
              "2. اعتمادية الصيانة (MTBF · MTTR · نسبة الصيانة الوقائية)"
            )}
          </h2>
          <div className="grid grid-cols-2 gap-3 text-xs">
            <div className="p-3 rounded-lg bg-surface-container-lowest border border-outline-variant/40">
              <div className="flex items-center justify-between gap-1">
                <span className="text-[10px] uppercase text-outline">
                  {l("MTBF (Mean Time Between Failures)", "MTBF (متوسط الزمن بين الأعطال)")}
                </span>
                <span className={`px-1.5 py-0.5 rounded text-[9px] font-semibold ${ragBadgeClasses(mtbfEval.status)}`}>
                  ≥ {kpiCfg.min_mtbf_hours}h
                </span>
              </div>
              <span className="text-xl font-bold text-secondary mt-1 block">
                {fmt(scorecard.mtbfHours, 1, "h")}
              </span>
            </div>
            <div className="p-3 rounded-lg bg-surface-container-lowest border border-outline-variant/40">
              <div className="flex items-center justify-between gap-1">
                <span className="text-[10px] uppercase text-outline">
                  {l("MTTR (Mean Time To Repair)", "MTTR (متوسط زمن الإصلاح)")}
                </span>
                <span className={`px-1.5 py-0.5 rounded text-[9px] font-semibold ${ragBadgeClasses(mttrEval.status)}`}>
                  ≤ {kpiCfg.max_mttr_hours}h
                </span>
              </div>
              <span className="text-xl font-bold text-on-surface mt-1 block">
                {fmt(scorecard.mttrHours, 1, "h")}
              </span>
            </div>
            <div className="p-3 rounded-lg bg-surface-container-lowest border border-outline-variant/40">
              <span className="text-[10px] uppercase text-outline block">
                {l("PM Compliance / Planned Ratio", "الالتزام بالوقائية / نسبة المخططة")}
              </span>
              <span className="text-lg font-bold text-tertiary mt-1 block">
                {fmt(scorecard.pmCompliancePct, 0, "%")} / {fmt(scorecard.plannedMaintRatioPct, 0, "%")}
              </span>
            </div>
            <div className="p-3 rounded-lg bg-surface-container-lowest border border-outline-variant/40">
              <span className="text-[10px] uppercase text-outline block">
                {l("Avg Block Changeover Time", "متوسط زمن تبديل البلوك")}
              </span>
              <span className="text-lg font-bold text-primary mt-1 block">
                {fmt(scorecard.avgChangeoverHours, 2, "h")}
              </span>
            </div>
          </div>
        </div>

        <div className="lg:col-span-6 bg-surface-container rounded-xl p-space-md border border-outline-variant/60 space-y-3 font-mono">
          <div className="flex items-center justify-between">
            <h2 className="font-headline-sm text-headline-sm text-on-surface font-semibold font-sans">
              {l(
                "3. Statistical Process Control (Slab Thickness SPC & Cpk)",
                "3. ضبط الجودة الإحصائي (سماكة الألواح SPC و Cpk)"
              )}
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
              {spcStatusLabel}
            </span>
          </div>

          <div className="grid grid-cols-3 gap-2.5 text-xs">
            <div className="p-3 rounded-lg bg-surface-container-lowest border border-outline-variant/40">
              <span className="text-[10px] text-outline block">{l("MEAN / σ", "المتوسط / σ")}</span>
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
              <span className="text-[10px] text-outline block">{l("SAMPLES / 3σ OOC", "العينات / خارج 3σ")}</span>
              <span className="font-bold text-on-surface mt-0.5 block">
                {fmtInt(spc.sampleCount)} /{" "}
                <span className={spc.outOfControlCount > 0 ? "text-error" : "text-tertiary"}>
                  {fmtInt(spc.outOfControlCount)}
                </span>
              </span>
            </div>
          </div>
          <p className="text-[11px] text-outline">
            {l("Control limits:", "حدود التحكم:")} LCL = {fmt(spc.lcl, 2, "mm")} · UCL = {fmt(spc.ucl, 2, "mm")}{" "}
            {l("(evaluated against ±1.0 mm tolerance; log caliper readings in", "(مقيمة مقابل سماحية ±1.0 mm؛ سجّل قراءات الميكرومتر في")}{" "}
            <Link href="/dashboard/orders" className="text-secondary underline">
              {l("Orders → Quality", "الطلبات ← الجودة")}
            </Link>
            ).
          </p>
        </div>
      </div>
      {/* Section 4: Quality Defects & Aborted Cuts Pareto */}
      <ParetoChartPanel
        titleEn="4. Quality Defects, Slab Rejections & Aborted Cuts Pareto (80/20)"
        titleAr="4. مخطط باريتو لعيوب الجودة والألواح المرفوضة والعمليات الملغاة (80/20)"
        subtitleEn="Top root causes driving rejected slabs (quality_records) and aborted cuts sorted by slab impact."
        subtitleAr="أبرز الأسباب الجذرية وراء الألواح المرفوضة والعمليات الملغاة مرتبة حسب الأثر مع منحنى التراكمي 80%."
        tabs={[
          {
            key: "defects",
            labelEn: "Rejections & Aborts",
            labelAr: "المرفوضات والملغاة",
            unit: l("slabs", "لوح"),
            summary: defectPareto,
          },
        ]}
      />
    </div>
  );
}
