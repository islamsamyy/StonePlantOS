import Link from "next/link";
import { getCurrentProfile } from "@/lib/auth";
import { createUserServerClient } from "@/lib/supabase/server";
import {
  fmt,
  fmtInt,
  fmtDate,
  type OperationKpiRow,
  type RollerDrumKpiRow,
  type RollerGrooveSetKpiRow,
} from "@/lib/kpi";
import { formatMoney } from "@/lib/platform-config";
import { getPlatformConfig } from "@/lib/platform-config-server";
import {
  computeDrumHealth,
  computeGrooveCostAnalytics,
  computeGrooveQualityCorrelation,
  computeGrooveSetHealth,
  recommendNextGrooveByMachine,
} from "@/lib/analytics/groove-intelligence";
import { PageHeroBanner } from "../components/PageHeroBanner";
import { getDashboardLocale } from "@/lib/i18n/server";
import { createL, translateStatus } from "@/lib/i18n";
import {
  GrooveSetInlineEditForm,
  LogGrooveEventForm,
  MountSwapDrumForm,
  RegisterDrumForm,
} from "./GrooveForms";
import { GrooveSchedulerPanel } from "./GrooveSchedulerPanel";
import { GrooveQualityPanel } from "./GrooveQualityPanel";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Roller Drums & Groove Management | WireCut OS",
  description:
    "Serialized guide roller drum lifecycle, polyurethane coating wear, cross-machine next-groove scheduling, slab quality & wire breakage correlation, and regrooving cost amortization",
};

interface GroovesPageProps {
  searchParams: Promise<{
    machine?: string;
    status?: string;
    thickness?: string;
    q?: string;
  }>;
}

export default async function GroovesPage({ searchParams }: GroovesPageProps) {
  const params = await searchParams;
  const machineFilter = params.machine?.trim() ?? "";
  const statusFilter = params.status?.trim() ?? "";
  const thicknessFilter =
    params.thickness && Number.isFinite(Number(params.thickness))
      ? Number(params.thickness)
      : null;
  const search = params.q?.trim().toLowerCase() ?? "";

  const [profile, supabase, locale, platformConfig] = await Promise.all([
    getCurrentProfile(),
    createUserServerClient(),
    getDashboardLocale(),
    getPlatformConfig(),
  ]);
  const l = createL(locale);

  const canManage =
    profile?.role === "admin" || profile?.role === "supervisor";
  const canInspect = canManage || profile?.role === "operator";
  const canViewCosts =
    profile?.role === "admin" ||
    profile?.role === "supervisor" ||
    profile?.role === "accountant";

  const [
    drumsRes,
    setsRes,
    eventsRes,
    costEventsRes,
    machinesRes,
    opsRes,
    opDetailsRes,
    qcRes,
    stopsRes,
  ] = await Promise.all([
    supabase
      .from("roller_drum_kpis")
      .select("*")
      .order("mounted_machine_code", { ascending: true }),
    supabase
      .from("roller_groove_set_kpis")
      .select("*")
      .order("machine_code", { ascending: true })
      .order("groove_set", { ascending: true }),
    supabase
      .from("roller_groove_events")
      .select("*")
      .order("performed_at", { ascending: false })
      .limit(80),
    supabase
      .from("roller_groove_events")
      .select("drum_id, event_type, cost"),
    supabase
      .from("machines")
      .select("code, name, status")
      .neq("status", "retired")
      .order("code", { ascending: true }),
    supabase
      .from("operation_kpis")
      .select("*")
      .order("started_at", { ascending: false })
      .limit(500),
    supabase
      .from("operation_details")
      .select("operation_id, roller_drum_id, roller_diameter_mm")
      .not("roller_diameter_mm", "is", null)
      .order("operation_id", { ascending: false })
      .limit(200),
    supabase
      .from("quality_records")
      .select(
        "operation_id, target_thickness_mm, measured_min_mm, measured_max_mm, bow_deflection_mm, rejected_slabs, status"
      )
      .order("created_at", { ascending: false })
      .limit(400),
    supabase
      .from("operation_stops")
      .select("operation_id, category, reason, duration_min")
      .order("id", { ascending: false })
      .limit(600),
  ]);

  const allDrums = (drumsRes.data ?? []) as RollerDrumKpiRow[];
  const allSets = (setsRes.data ?? []) as RollerGrooveSetKpiRow[];
  const allEvents = eventsRes.data ?? [];
  const machines = (machinesRes.data ?? []).map((m) => ({
    code: m.code,
    name: m.name,
  }));
  const operations = (opsRes.data ?? []) as OperationKpiRow[];
  const loc = platformConfig.localization_config;
  const conditionOptions = platformConfig.lookups_config.condition_options;
  const money = (v: number | null | undefined, decimals?: number) =>
    formatMoney(v, loc, decimals !== undefined ? { decimals } : undefined);

  // Latest operation-sheet roller_diameter_mm per drum (for > 2 mm discrepancy advisory)
  const latestOpDiameterByDrumId = new Map<number, number>();
  for (const row of opDetailsRes.data ?? []) {
    if (
      row.roller_drum_id !== null &&
      row.roller_diameter_mm !== null &&
      !latestOpDiameterByDrumId.has(row.roller_drum_id)
    ) {
      latestOpDiameterByDrumId.set(row.roller_drum_id, Number(row.roller_diameter_mm));
    }
  }

  const correlationReport = computeGrooveQualityCorrelation({
    grooveSets: allSets,
    operations,
    qualityRecords: qcRes.data ?? [],
    stops: stopsRes.data ?? [],
  });

  const recommendations = recommendNextGrooveByMachine({
    drums: allDrums,
    grooveSets: allSets,
    correlationBySetId: correlationReport.bySetId,
    targetSlabThicknessMm: thicknessFilter,
    latestOpDiameterByDrumId,
    plantBaselineBreakageRate: correlationReport.plantBaselineBreakagesPer100M2,
  });

  const costSummary = computeGrooveCostAnalytics(
    allDrums,
    (costEventsRes.data ?? []).map((ev) => ({
      drum_id: ev.drum_id,
      event_type: ev.event_type,
      cost: ev.cost,
    }))
  );

  // Available slab thicknesses for quick scheduler filtering
  const availableThicknesses = Array.from(
    new Set(
      allSets
        .map((s) => Number(s.target_slab_thickness_mm ?? 0))
        .filter((v) => v > 0)
    )
  ).sort((a, b) => a - b);

  // Apply page filters to drum fleet and groove sets
  const filteredDrums = allDrums.filter((d) => {
    if (machineFilter && d.mounted_machine_code !== machineFilter) return false;
    if (statusFilter && d.status !== statusFilter) return false;
    if (
      search &&
      !`${d.serial ?? ""} ${d.name ?? ""} ${d.mounted_machine_code ?? ""}`
        .toLowerCase()
        .includes(search)
    ) {
      return false;
    }
    return true;
  });

  const filteredDrumIds = new Set(filteredDrums.map((d) => d.drum_id));
  const filteredSets = allSets.filter((s) => {
    if (!filteredDrumIds.has(s.drum_id)) return false;
    if (
      thicknessFilter !== null &&
      Math.abs(Number(s.target_slab_thickness_mm ?? 0) - thicknessFilter) >= 0.5
    ) {
      return false;
    }
    return true;
  });

  // Hero KPI calculations
  const mountedCount = allDrums.filter((d) => d.status === "mounted").length;
  const spareCount = allDrums.filter((d) => d.status === "spare").length;
  const readySetsCount = allSets.filter(
    (s) =>
      s.drum_status === "mounted" &&
      (s.status === "active" || s.status === "standby")
  ).length;
  const attentionSetsCount = allSets.filter((s) => {
    if (s.drum_status !== "mounted") return false;
    const h = computeGrooveSetHealth(s);
    return h.riskTier !== "healthy";
  }).length;

  const activeDrumHealths = allDrums
    .filter((d) => d.status !== "retired")
    .map((d) => computeDrumHealth(d, latestOpDiameterByDrumId.get(d.drum_id ?? -1)));
  const avgCoatingLifePct =
    activeDrumHealths.length > 0
      ? activeDrumHealths.reduce((acc, h) => acc + h.coatingLifePct, 0) /
        activeDrumHealths.length
      : null;
  const minCoatingMarginMm =
    activeDrumHealths.length > 0
      ? Math.min(...activeDrumHealths.map((h) => h.coatingRemainingMm))
      : null;

  const drumSerialById = new Map<number, string>();
  for (const d of allDrums) {
    if (d.drum_id !== null && d.serial) drumSerialById.set(d.drum_id, d.serial);
  }

  return (
    <div className="p-space-lg space-y-space-lg max-w-[1720px] mx-auto w-full">
      <PageHeroBanner
        icon="donut_large"
        sectionTag={l("PRODUCTION · ASSET LIFECYCLE", "الإنتاج · دورة حياة الأصول")}
        title={l(
          "Roller Drums & Groove Management",
          "إدارة أسطوانات الرولر ومجموعات الأخاديد"
        )}
        description={l(
          "Serialized polyurethane drum assets, cross-machine next-groove scheduling, wear-to-quality diagnostics, and regrooving cost amortization",
          "أصول أسطوانات البولي يوريثان المرقمة، وجدولة مجموعة الأخاديد التالية عبر الماكينات، وتشخيص الجودة والانقطاعات، وإهلاك تكاليف التخديد"
        )}
        badge={l("Asset Lifecycle Engine", "محرك دورة حياة الرولر")}
        actions={
          <Link
            href="/dashboard/groove-sheet"
            className="px-space-sm py-1.5 rounded-lg bg-primary text-on-primary hover:opacity-90 font-label-sm text-label-sm uppercase flex items-center gap-1.5 transition-opacity"
          >
            <span className="material-symbols-outlined text-[15px]">grid_on</span>
            {l("Operator Groove Sheet", "ورقة سجل الجروف")}
          </Link>
        }
      />

      {/* 5-Card KPI Hero Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-space-sm">
        <div className="bg-surface-container rounded-xl p-space-sm border border-outline-variant/60">
          <span className="font-label-sm text-[10px] uppercase text-outline">
            {l("Mounted / Spare Drums", "الأسطوانات المُركّبة / الاحتياطي")}
          </span>
          <div className="font-data-display text-data-display font-bold text-on-surface mt-1">
            {fmtInt(mountedCount)}{" "}
            <span className="text-sm font-normal text-outline">
              / {fmtInt(spareCount)} {l("spare", "احتياطي")}
            </span>
          </div>
          <span className="text-[11px] font-mono text-outline mt-1 block">
            {fmtInt(allDrums.length)} {l("total tracked assets", "إجمالي الأصول")}
          </span>
        </div>

        <div className="bg-surface-container rounded-xl p-space-sm border border-outline-variant/60">
          <span className="font-label-sm text-[10px] uppercase text-outline">
            {l("Groove Sets Ready", "مجموعات الأخاديد الجاهزة")}
          </span>
          <div className="font-data-display text-data-display font-bold text-emerald-400 mt-1">
            {fmtInt(readySetsCount)}
          </div>
          <span className="text-[11px] font-mono text-amber-400 mt-1 block">
            {fmtInt(attentionSetsCount)} {l("need attention / regroove", "تحتاج انتباه / تخديد")}
          </span>
        </div>

        <div className="bg-surface-container rounded-xl p-space-sm border border-outline-variant/60">
          <span className="font-label-sm text-[10px] uppercase text-outline">
            {l("Avg Coating Life", "متوسط عمر التلبيس")}
          </span>
          <div className="font-data-display text-data-display font-bold text-secondary mt-1">
            {avgCoatingLifePct !== null ? `${fmt(avgCoatingLifePct, 0)}%` : "—"}
          </div>
          <span className="text-[11px] font-mono text-outline mt-1 block">
            {l("Min margin:", "أدنى سماكة متبقية:")}{" "}
            {fmt(minCoatingMarginMm, 1, "mm")}
          </span>
        </div>

        <div className="bg-surface-container rounded-xl p-space-sm border border-outline-variant/60">
          <span className="font-label-sm text-[10px] uppercase text-outline">
            {l("Breakages on Worn Sets (>80%)", "انقطاعات الأخاديد المتآكلة")}
          </span>
          <div
            className={`font-data-display text-data-display font-bold mt-1 ${
              correlationReport.wornStageBreakagesCount > 0
                ? "text-error"
                : "text-on-surface"
            }`}
          >
            {fmtInt(correlationReport.wornStageBreakagesCount)}
          </div>
          <span className="text-[11px] font-mono text-outline mt-1 block">
            {l("Baseline:", "المعدل:")}{" "}
            {fmt(correlationReport.plantBaselineBreakagesPer100M2, 2)} / 100 m²
          </span>
        </div>

        <div className="bg-surface-container rounded-xl p-space-sm border border-outline-variant/60">
          <span className="font-label-sm text-[10px] uppercase text-outline">
            {canViewCosts
              ? l("Amortized Groove Cost / m²", "تكلفة الأخاديد المهلكة / م²")
              : l("Logged Service Events", "إجراءات الصيانة المسجلة")}
          </span>
          <div className="font-data-display text-data-display font-bold text-tertiary mt-1">
            {canViewCosts
              ? money(costSummary.fleetAmortizedCostPerM2, 2)
              : fmtInt(allEvents.length)}
          </div>
          <span className="text-[11px] font-mono text-outline mt-1 block">
            {canViewCosts
              ? `${l("Service spend:", "الخدمات:")} ${money(costSummary.totalServiceCost, 0)}`
              : `${fmtInt(costSummary.regrooveCount)} ${l("regrooves", "تخديد")}`}
          </span>
        </div>
      </div>

      {/* Filter Bar */}
      <form
        method="GET"
        className="bg-surface-container rounded-xl border border-outline-variant/60 p-3 flex flex-wrap items-center gap-3 font-mono text-xs"
      >
        <input
          name="q"
          defaultValue={params.q ?? ""}
          placeholder={l("Search serial, drum name, machine...", "بحث بالسيريال أو الماكينة...")}
          className="flex-1 min-w-[200px] bg-surface-container-lowest border border-outline-variant rounded px-3 py-1.5 text-on-surface"
        />
        <select
          name="machine"
          defaultValue={machineFilter}
          className="bg-surface-container-lowest border border-outline-variant rounded px-2.5 py-1.5 text-on-surface"
        >
          <option value="">{l("All Machines", "كل الماكينات")}</option>
          {machines.map((m) => (
            <option key={m.code} value={m.code}>
              {m.code}
            </option>
          ))}
        </select>
        <select
          name="status"
          defaultValue={statusFilter}
          className="bg-surface-container-lowest border border-outline-variant rounded px-2.5 py-1.5 text-on-surface"
        >
          <option value="">{l("All Drum Statuses", "كل الحالات")}</option>
          {(["mounted", "spare", "regrooving", "recoating", "retired"] as const).map(
            (st) => (
              <option key={st} value={st}>
                {translateStatus(st, locale)}
              </option>
            )
          )}
        </select>
        {thicknessFilter !== null && (
          <input type="hidden" name="thickness" value={thicknessFilter} />
        )}
        <button
          type="submit"
          className="px-3.5 py-1.5 rounded bg-secondary text-on-primary font-semibold hover:opacity-90 cursor-pointer"
        >
          {l("Filter", "تصفية")}
        </button>
        {(machineFilter || statusFilter || search || thicknessFilter !== null) && (
          <Link
            href="/dashboard/grooves"
            className="text-outline hover:text-on-surface underline"
          >
            {l("Reset", "إعادة ضبط")}
          </Link>
        )}
      </form>

      {/* 1. Cross-Machine Next-Groove Scheduler */}
      <GrooveSchedulerPanel
        recommendations={recommendations}
        selectedThickness={thicknessFilter}
        availableThicknesses={availableThicknesses}
        locale={locale}
      />

      {/* 2. Management Forms (Register Drum + Log Inspection/Regroove/Recoat) */}
      {canManage && (
        <RegisterDrumForm
          machines={machines}
          currencySymbol={loc.currency_symbol}
        />
      )}

      {canInspect && allDrums.length > 0 && (
        <LogGrooveEventForm
          drums={allDrums}
          grooveSets={allSets}
          canManageAll={canManage}
          conditionOptions={conditionOptions}
          currencySymbol={loc.currency_symbol}
        />
      )}

      {/* 3. Serialized Roller Drum Fleet Table */}
      <section className="space-y-3">
        <div>
          <h2 className="font-headline-sm text-headline-sm font-semibold text-on-surface">
            {l("Serialized Roller Drum Fleet", "أسطول أسطوانات الرولر المرقمة")}
          </h2>
          <p className="text-xs text-outline">
            {l(
              "Click any drum serial for full diameter history, groove sets, quality diagnostics, and linked operations",
              "اضغط على سيريال أي أسطوانة لعرض سجل القطر والمجموعات وتشخيص الجودة والعمليات المرتبطة"
            )}
          </p>
        </div>

        <div className="bg-surface-container rounded-xl border border-outline-variant/60 overflow-x-auto">
          <table className="w-full text-left font-mono text-xs">
            <thead>
              <tr className="border-b border-outline-variant/60 text-[10px] uppercase text-outline bg-surface-container-low">
                <th className="px-4 py-2.5">{l("Serial / Name", "السيريال / الاسم")}</th>
                <th className="px-4 py-2.5">{l("Status / Machine", "الحالة / الماكينة")}</th>
                <th className="px-4 py-2.5">{l("Coating Ø (mm)", "قطر التلبيس (مم)")}</th>
                <th className="px-4 py-2.5">{l("Regrooves Left", "تخديد متبقي")}</th>
                <th className="px-4 py-2.5">{l("Sets (Active/Worn)", "المجموعات")}</th>
                <th className="px-4 py-2.5">{l("Total Area", "المساحة")}</th>
                {canViewCosts && (
                  <th className="px-4 py-2.5">{l("Lifecycle / Cost per m²", "التكلفة / م²")}</th>
                )}
                {canManage && (
                  <th className="px-4 py-2.5">{l("Mount / Swap", "تركيب / تبديل")}</th>
                )}
              </tr>
            </thead>
            <tbody className="divide-y divide-outline-variant/40">
              {filteredDrums.map((drum) => {
                const health = computeDrumHealth(
                  drum,
                  latestOpDiameterByDrumId.get(drum.drum_id ?? -1)
                );
                const lifeBarColor =
                  health.riskTier === "critical"
                    ? "bg-error"
                    : health.riskTier === "warning"
                    ? "bg-amber-400"
                    : "bg-emerald-500";
                return (
                  <tr key={drum.drum_id} className="hover:bg-surface-container-high/40">
                    <td className="px-4 py-3">
                      <Link
                        href={`/dashboard/grooves/${encodeURIComponent(drum.serial ?? "")}`}
                        className="font-semibold text-secondary hover:underline block"
                      >
                        {drum.serial}
                      </Link>
                      <span className="font-sans text-[11px] text-outline">
                        {drum.name} · {drum.coating_material}
                      </span>
                      {health.hasDiameterAdvisory && (
                        <span className="block text-[10px] text-amber-400 mt-0.5">
                          ⚠ {l("Op sheet Ø differs by", "فرق قطر ورقة التشغيل")}{" "}
                          {fmt(health.diameterDiscrepancyMm, 1, "mm")}
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={`inline-block px-2 py-0.5 rounded text-[10px] uppercase font-semibold ${
                          drum.status === "mounted"
                            ? "bg-emerald-500/15 text-emerald-400"
                            : drum.status === "spare"
                            ? "bg-secondary/15 text-secondary"
                            : drum.status === "retired"
                            ? "bg-outline/20 text-outline"
                            : "bg-amber-500/15 text-amber-400"
                        }`}
                      >
                        {translateStatus(drum.status ?? "", locale)}
                      </span>
                      {drum.mounted_machine_code && (
                        <div className="text-[11px] text-on-surface mt-1">
                          {drum.mounted_machine_code}
                        </div>
                      )}
                    </td>
                    <td className="px-4 py-3 min-w-[160px]">
                      <div className="flex items-center justify-between text-[11px]">
                        <span className="text-on-surface font-semibold">
                          {fmt(drum.current_diameter_mm, 1)} mm
                        </span>
                        <span className="text-outline">
                          {fmt(health.coatingLifePct, 0)}%
                        </span>
                      </div>
                      <div className="h-1.5 w-full bg-surface-container-lowest rounded-full overflow-hidden my-1">
                        <div
                          className={`h-full rounded-full ${lifeBarColor}`}
                          style={{ width: `${health.coatingLifePct}%` }}
                        />
                      </div>
                      <div className="text-[10px] text-outline">
                        {l("Min", "الأدنى")} {fmt(drum.min_diameter_mm, 0)} →{" "}
                        {l("Init", "الابتدائي")} {fmt(drum.initial_diameter_mm, 0)}
                      </div>
                    </td>
                    <td className="px-4 py-3 text-on-surface font-semibold">
                      {fmtInt(health.estimatedRegroovesLeft)}
                      <span className="block text-[10px] font-normal text-outline">
                        {fmt(health.coatingRemainingMm, 1, "mm")} {l("left", "متبقي")}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <span className="text-emerald-400 font-semibold">
                        {fmtInt(drum.active_sets_count)}
                      </span>
                      {" / "}
                      <span
                        className={
                          (drum.worn_sets_count ?? 0) > 0
                            ? "text-amber-400 font-semibold"
                            : "text-outline"
                        }
                      >
                        {fmtInt(drum.worn_sets_count)}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-on-surface-variant">
                      {fmt(drum.total_area_m2, 1, "m²")}
                      <span className="block text-[10px] text-outline">
                        {fmtInt(drum.total_operations)} {l("ops", "عملية")}
                      </span>
                    </td>
                    {canViewCosts && (
                      <td className="px-4 py-3 text-on-surface">
                        <div className="font-semibold">
                          {formatMoney(drum.cost_per_m2, loc, { decimals: 2, suffix: "/m²" })}
                        </div>
                        <div className="text-[10px] text-outline">
                          {money(drum.total_lifecycle_cost, 0)} {l("total", "إجمالي")}
                        </div>
                      </td>
                    )}
                    {canManage && (
                      <td className="px-4 py-3">
                        <MountSwapDrumForm drum={drum} machines={machines} />
                      </td>
                    )}
                  </tr>
                );
              })}
              {filteredDrums.length === 0 && (
                <tr>
                  <td
                    colSpan={6 + (canViewCosts ? 1 : 0) + (canManage ? 1 : 0)}
                    className="px-4 py-6 text-center text-outline"
                  >
                    {l("No roller drums match your filters.", "لا توجد أسطوانات مطابقة للتصفية.")}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* 4. Groove Set Matrix */}
      <section className="space-y-3">
        <div>
          <h2 className="font-headline-sm text-headline-sm font-semibold text-on-surface">
            {l("Groove Set Matrix (Pitch, Wear & Inline Controls)", "مصفوفة مجموعات الأخاديد (الخطوة والتآكل والتحكم)")}
          </h2>
          <p className="text-xs text-outline">
            {l(
              "Inspect use counters since last regroove, pitch/thickness specs, and jump straight to linked cutting operations",
              "متابعة عداد الاستخدام منذ آخر تخديد ومواصفات الخطوة والسماكة والانتقال مباشرة للعمليات المرتبطة"
            )}
          </p>
        </div>

        <div className="bg-surface-container rounded-xl border border-outline-variant/60 overflow-x-auto">
          <table className="w-full text-left font-mono text-xs">
            <thead>
              <tr className="border-b border-outline-variant/60 text-[10px] uppercase text-outline bg-surface-container-low">
                <th className="px-4 py-2.5">{l("Drum / Machine", "الرولر / الماكينة")}</th>
                <th className="px-4 py-2.5">{l("Set", "المجموعة")}</th>
                <th className="px-4 py-2.5">{l("Pitch / Slab", "الخطوة / اللوح")}</th>
                <th className="px-4 py-2.5">{l("Uses Since Regroove", "الاستخدام")}</th>
                <th className="px-4 py-2.5">{l("Regrooves", "التخديدات")}</th>
                <th className="px-4 py-2.5">{l("Status", "الحالة")}</th>
                <th className="px-4 py-2.5">{l("Area / Ops", "المساحة / العمليات")}</th>
                {canManage && (
                  <th className="px-4 py-2.5">
                    {l("Edit (Pitch · Slab · Max · Offset · Status)", "تعديل")}
                  </th>
                )}
              </tr>
            </thead>
            <tbody className="divide-y divide-outline-variant/40">
              {filteredSets.map((s) => {
                const health = computeGrooveSetHealth(s);
                const pct = Math.min(100, health.useWearPct);
                const barColor =
                  health.riskTier === "critical"
                    ? "bg-error"
                    : health.riskTier === "warning"
                    ? "bg-amber-400"
                    : "bg-tertiary";

                return (
                  <tr
                    key={s.groove_set_id ?? `${s.drum_id}-${s.groove_set}`}
                    className="hover:bg-surface-container-high/40"
                  >
                    <td className="px-4 py-2.5">
                      <Link
                        href={`/dashboard/grooves/${encodeURIComponent(s.drum_serial ?? "")}`}
                        className="text-secondary hover:underline font-semibold"
                      >
                        {s.drum_serial}
                      </Link>
                      <span className="block text-[10px] text-outline">
                        {s.machine_code ?? translateStatus(s.drum_status ?? "", locale)}
                      </span>
                    </td>
                    <td className="px-4 py-2.5 font-bold text-on-surface">
                      <Link
                        href={`/dashboard/operations?groove=${s.groove_set ?? ""}`}
                        className="hover:text-secondary hover:underline"
                      >
                        #{s.groove_set}
                      </Link>
                    </td>
                    <td className="px-4 py-2.5 text-on-surface-variant">
                      {fmt(s.pitch_mm, 1)} mm ·{" "}
                      <strong className="text-on-surface">
                        {fmt(s.target_slab_thickness_mm, 0)} mm
                      </strong>
                    </td>
                    <td className="px-4 py-2.5 min-w-[140px]">
                      <div className="flex justify-between text-[11px]">
                        <span className="text-on-surface font-semibold">
                          {health.currentUses} / {health.maxUses}
                        </span>
                        <span
                          className={
                            health.riskTier === "critical"
                              ? "text-error font-bold"
                              : health.riskTier === "warning"
                              ? "text-amber-400"
                              : "text-outline"
                          }
                        >
                          {fmt(health.useWearPct, 0)}%
                        </span>
                      </div>
                      <div className="h-1.5 w-full bg-surface-container-lowest rounded-full overflow-hidden mt-1">
                        <div
                          className={`h-full rounded-full ${barColor}`}
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </td>
                    <td className="px-4 py-2.5 text-on-surface-variant">
                      {fmtInt(s.regroove_count)}
                    </td>
                    <td className="px-4 py-2.5">
                      <span
                        className={`inline-block px-2 py-0.5 rounded text-[10px] uppercase font-semibold ${
                          s.status === "active"
                            ? "bg-emerald-500/15 text-emerald-400"
                            : s.status === "standby"
                            ? "bg-secondary/15 text-secondary"
                            : s.status === "retired"
                            ? "bg-outline/20 text-outline"
                            : "bg-amber-500/15 text-amber-400"
                        }`}
                      >
                        {translateStatus(s.status ?? "", locale)}
                      </span>
                    </td>
                    <td className="px-4 py-2.5 text-on-surface-variant">
                      {fmt(s.total_area_m2, 1, "m²")}
                      <span className="block text-[10px] text-outline">
                        {fmtInt(s.logged_operations)} {l("ops", "عملية")}
                      </span>
                    </td>
                    {canManage && (
                      <td className="px-4 py-2.5">
                        <GrooveSetInlineEditForm grooveSet={s} />
                      </td>
                    )}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      {/* 5. Wear vs. Slab Quality & Wire Breakages Diagnostics */}
      <GrooveQualityPanel report={correlationReport} locale={locale} />

      {/* 6. Regrooving & Coating Cost Ledger (UI-gated to admin / supervisor / accountant) */}
      {canViewCosts && (
        <section className="space-y-3">
          <div>
            <h2 className="font-headline-sm text-headline-sm font-semibold text-on-surface">
              {l(
                "Regrooving, Recoating & Lifecycle Cost Ledger",
                "سجل تكاليف إعادة التخديد والتلبيس ودورة الحياة"
              )}
            </h2>
            <p className="text-xs text-outline">
              {l(
                "Breakdown of drum acquisition, regrooving passes, polyurethane recoating, and amortized cost per m²",
                "تفصيل تكلفة شراء الأسطوانات وعمليات التخديد والتلبيس والتكلفة المهلكة لكل متر مربع"
              )}
            </p>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-space-sm font-mono">
            <div className="bg-surface-container rounded-xl p-3 border border-outline-variant/60">
              <span className="text-[10px] uppercase text-outline block">
                {l("Total Drum Acquisition", "تكلفة شراء الأسطوانات")}
              </span>
              <span className="text-base font-bold text-on-surface mt-1 block">
                {money(costSummary.totalPurchaseCost, 0)}
              </span>
            </div>
            <div className="bg-surface-container rounded-xl p-3 border border-outline-variant/60">
              <span className="text-[10px] uppercase text-outline block">
                {l("Total Regroove Spend", "إجمالي إعادة التخديد")}
              </span>
              <span className="text-base font-bold text-secondary mt-1 block">
                {money(costSummary.totalRegrooveCost, 0)}
              </span>
              <span className="text-[10px] text-outline">
                {l("Avg:", "المتوسط:")} {money(costSummary.avgRegrooveCost, 0)}
              </span>
            </div>
            <div className="bg-surface-container rounded-xl p-3 border border-outline-variant/60">
              <span className="text-[10px] uppercase text-outline block">
                {l("Total Recoat Spend", "إجمالي إعادة التلبيس")}
              </span>
              <span className="text-base font-bold text-tertiary mt-1 block">
                {money(costSummary.totalRecoatCost, 0)}
              </span>
              <span className="text-[10px] text-outline">
                {l("Avg:", "المتوسط:")} {money(costSummary.avgRecoatCost, 0)}
              </span>
            </div>
            <div className="bg-surface-container rounded-xl p-3 border border-outline-variant/60">
              <span className="text-[10px] uppercase text-outline block">
                {l("Fleet Amortized / m²", "الإهلاك للأسطول / م²")}
              </span>
              <span className="text-base font-bold text-emerald-400 mt-1 block">
                {money(costSummary.fleetAmortizedCostPerM2, 2)}
              </span>
              <span className="text-[10px] text-outline">
                {fmt(costSummary.totalFleetAreaM2, 0, "m²")}
              </span>
            </div>
          </div>

          <div className="bg-surface-container rounded-xl border border-outline-variant/60 overflow-x-auto">
            <table className="w-full text-left font-mono text-xs">
              <thead>
                <tr className="border-b border-outline-variant/60 text-[10px] uppercase text-outline bg-surface-container-low">
                  <th className="px-4 py-2.5">{l("Date", "التاريخ")}</th>
                  <th className="px-4 py-2.5">{l("Drum", "الأسطوانة")}</th>
                  <th className="px-4 py-2.5">{l("Event", "الإجراء")}</th>
                  <th className="px-4 py-2.5">{l("Ø Before → After", "القطر قبل ← بعد")}</th>
                  <th className="px-4 py-2.5">{l("Vendor / By", "المورد / المنفذ")}</th>
                  <th className="px-4 py-2.5">{l("Cost", "التكلفة")}</th>
                  <th className="px-4 py-2.5">{l("Notes", "ملاحظات")}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-outline-variant/40">
                {allEvents.slice(0, 25).map((ev) => {
                  const serial = drumSerialById.get(ev.drum_id) ?? `#${ev.drum_id}`;
                  return (
                    <tr key={ev.id} className="hover:bg-surface-container-high/40">
                      <td className="px-4 py-2 text-outline">
                        {fmtDate(ev.performed_at)}
                      </td>
                      <td className="px-4 py-2">
                        <Link
                          href={`/dashboard/grooves/${encodeURIComponent(serial)}`}
                          className="text-secondary hover:underline font-semibold"
                        >
                          {serial}
                        </Link>
                      </td>
                      <td className="px-4 py-2 uppercase font-semibold text-on-surface">
                        {ev.event_type}
                      </td>
                      <td className="px-4 py-2 text-on-surface-variant">
                        {fmt(ev.diameter_before_mm, 1)} →{" "}
                        <strong className="text-on-surface">
                          {fmt(ev.diameter_after_mm, 1)} mm
                        </strong>
                      </td>
                      <td className="px-4 py-2 text-on-surface-variant font-sans">
                        {ev.vendor || ev.performed_by || "—"}
                      </td>
                      <td className="px-4 py-2 text-on-surface font-semibold">
                        {ev.cost > 0 ? money(ev.cost, 2) : "—"}
                      </td>
                      <td className="px-4 py-2 text-outline font-sans max-w-[260px] truncate">
                        {ev.notes || "—"}
                      </td>
                    </tr>
                  );
                })}
                {allEvents.length === 0 && (
                  <tr>
                    <td colSpan={7} className="px-4 py-5 text-center text-outline">
                      {l(
                        "No service events recorded yet. Use the form above to log inspections, regrooves, or recoats.",
                        "لا توجد إجراءات مسجلة بعد. استخدم النموذج أعلاه لتسجيل الفحوصات أو التخديد أو التلبيس."
                      )}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  );
}
