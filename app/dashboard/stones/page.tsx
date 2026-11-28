import Link from "next/link";
import { getCurrentProfile } from "@/lib/auth";
import { createUserServerClient } from "@/lib/supabase/server";
import { fmt, fmtInt, type StoneKpiRow } from "@/lib/kpi";
import { getPlatformConfig } from "@/lib/platform-config-server";
import { buildStonePerformanceMatrix } from "@/lib/analytics/stone-matrix";
import StoneMatrixPanel from "../components/StoneMatrixPanel";
import { addStoneAliasAction, createStoneAction } from "./actions";
import { PageHeroBanner } from "../components/PageHeroBanner";
import { getDashboardLocale } from "@/lib/i18n/server";
import { createL } from "@/lib/i18n";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Stones & Raw Blocks Analytics | WireCut OS",
  description:
    "Marble & granite catalog, stone hardness indices, cutting speed (m²/h), and block yield analytics",
};

export default async function StonesPage() {
  const [profile, supabase, locale] = await Promise.all([
    getCurrentProfile(),
    createUserServerClient(),
    getDashboardLocale(),
  ]);
  const l = createL(locale);

  const canManage =
    profile?.role === "admin" || profile?.role === "supervisor";

  const [
    stoneKpisRes,
    stonesTableRes,
    config,
    blocksRes,
    opsRes,
    costsRes,
    qcRes,
  ] = await Promise.all([
    supabase
      .from("stone_kpis")
      .select("*")
      .order("total_area_m2", { ascending: false }),
    supabase.from("stones").select("*").order("name", { ascending: true }),
    getPlatformConfig(),
    supabase
      .from("operation_stones")
      .select("operation_id, stone_name, stone_id, length_mm, width_mm, height_mm, slabs, area_m2")
      .limit(4000),
    supabase
      .from("operation_kpis")
      .select("operation_id, status, hours, area_m2, line_m, power_used_kwh")
      .limit(2000),
    supabase
      .from("operation_cost_kpis")
      .select("operation_id, total_cost, estimated_revenue")
      .limit(2000),
    supabase
      .from("quality_records")
      .select("operation_id, target_thickness_mm")
      .limit(1000),
  ]);

  const stones = (stoneKpisRes.data ?? []) as StoneKpiRow[];
  const rawStones = stonesTableRes.data ?? [];
  const slabFactor = config.slab_factor ?? 52;

  const qcThicknessByOp = new Map<number, number>();
  for (const q of qcRes.data ?? []) {
    if (q.target_thickness_mm > 0) {
      qcThicknessByOp.set(q.operation_id, q.target_thickness_mm);
    }
  }
  const hardnessByStoneName = new Map<string, number | null>();
  for (const rs of rawStones) {
    hardnessByStoneName.set(rs.name.toLowerCase(), rs.hardness);
    for (const al of rs.aliases ?? []) {
      hardnessByStoneName.set(al.toLowerCase(), rs.hardness);
    }
  }

  const stoneMatrixRows = buildStonePerformanceMatrix({
    blocks: blocksRes.data ?? [],
    ops: opsRes.data ?? [],
    costs: costsRes.data ?? [],
    qcThicknessByOp,
    hardnessByStoneName,
    kerfMm: config.kpi_config.default_bead_initial_mm,
    defaultThicknessMm: config.erp_config.default_slab_thickness_mm,
  });

  const stoneMetaMap = new Map<
    number,
    { aliases: string[]; hardness: number | null }
  >();
  for (const rs of rawStones) {
    stoneMetaMap.set(rs.id, {
      aliases: rs.aliases ?? [],
      hardness: rs.hardness,
    });
  }

  const totalArea = stones.reduce((acc, s) => acc + (s.total_area_m2 ?? 0), 0);
  const totalSlabs = stones.reduce((acc, s) => acc + (s.total_slabs ?? 0), 0);
  const totalHours = stones.reduce(
    (acc, s) => acc + (s.allocated_hours ?? 0),
    0
  );

  const fleetMeanRate =
    totalArea > 0 && totalHours > 0 ? totalArea / totalHours : null;

  const stonesWithWire = stones.filter(
    (s) => s.line_per_m2 !== null && s.line_per_m2 > 0
  );
  const fleetMeanWirePerM2 =
    stonesWithWire.length > 0
      ? stonesWithWire.reduce((acc, s) => acc + (s.line_per_m2 ?? 0), 0) /
        stonesWithWire.length
      : null;

  return (
    <div className="p-space-lg space-y-space-lg max-w-[1720px] mx-auto w-full">
      {/* Header Banner */}
      <PageHeroBanner
        icon="view_in_ar"
        sectionTag={l("PRODUCTION", "الإنتاج")}
        title={l("Stones & Raw Marble Blocks Catalog", "دليل الأحجار وكتل الرخام الخام")}
        badge={
          <span className="px-2 py-0.5 rounded-full bg-secondary/15 text-secondary font-label-sm text-[10px] tracking-wider uppercase font-bold">
            {l(`${stones.length} REGISTERED VARIETIES`, `${stones.length} نوع مسجل`)}
          </span>
        }
        description={l(
          "Production yield, Mohs hardness classification, pro-rata cutting speed (m²/h), and diamond wire consumption index.",
          "إنتاجية النشر، تصنيف الصلابة (موس)، سرعة النشر النسبية (m²/h)، ومؤشر استهلاك السلك الماسي لكل نوع رخام."
        )}
        actions={
          <a
            href="/api/export?dataset=stones"
            className="px-space-sm py-1.5 rounded-lg bg-surface-container hover:bg-surface-container-high text-on-surface font-label-sm text-label-sm uppercase flex items-center gap-1.5 border border-outline-variant/60 transition-colors"
          >
            <span className="material-symbols-outlined text-[15px]">
              file_download
            </span>
            {l("Export Stone KPIs", "تصدير مؤشرات الأحجار")}
          </a>
        }
      />

      {/* Top Metric Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-space-sm">
        <div className="bg-surface-container rounded-lg p-space-sm border border-outline-variant/60 flex flex-col justify-between">
          <span className="font-label-sm text-[10px] uppercase text-outline">
            {l("Total Marble Cut", "إجمالي الرخام المنشور")}
          </span>
          <div className="font-data-display text-data-display text-secondary font-bold mt-1" dir="ltr">
            {fmt(totalArea, 1)}{" "}
            <span className="text-[14px] font-normal text-on-surface-variant">
              m²
            </span>
          </div>
          <span className="font-mono text-[11px] text-tertiary mt-1">
            {l(`${fmtInt(totalSlabs)} Verified Slabs Cut`, `${fmtInt(totalSlabs)} لوح منشور موثّق`)}
          </span>
        </div>

        <div className="bg-surface-container rounded-lg p-space-sm border border-outline-variant/60 flex flex-col justify-between">
          <span className="font-label-sm text-[10px] uppercase text-outline">
            {l("Fleet Mean Cutting Speed", "متوسط سرعة النشر بالمصنع")}
          </span>
          <div className="font-data-display text-data-display text-on-surface font-bold mt-1" dir="ltr">
            {fmt(fleetMeanRate, 2)}{" "}
            <span className="text-[14px] font-normal text-on-surface-variant">
              m²/h
            </span>
          </div>
          <span className="font-mono text-[11px] text-outline mt-1">
            {l(`${fmt(totalHours, 1, "h")} Allocated Cutting Time`, `${fmt(totalHours, 1, "h")} زمن نشر مخصص`)}
          </span>
        </div>

        <div className="bg-surface-container rounded-lg p-space-sm border border-outline-variant/60 flex flex-col justify-between">
          <span className="font-label-sm text-[10px] uppercase text-outline">
            {l("Diamond Wire Consumption", "استهلاك السلك الماسي")}
          </span>
          <div className="font-data-display text-data-display text-tertiary font-bold mt-1" dir="ltr">
            {fmt(fleetMeanWirePerM2, 2)}{" "}
            <span className="text-[14px] font-normal text-on-surface-variant">
              m/m²
            </span>
          </div>
          <span className="font-mono text-[11px] text-tertiary mt-1">
            {l("Pro-rata across recipe-logged jobs", "موزع نسبياً على العمليات المسجلة بوصفة")}
          </span>
        </div>

        <div className="bg-surface-container rounded-lg p-space-sm border border-outline-variant/60 flex flex-col justify-between">
          <span className="font-label-sm text-[10px] uppercase text-outline">
            {l("Standard Slicing Pitch (slab_factor)", "معامل التقطيع القياسي (slab_factor)")}
          </span>
          <div className="font-data-display text-data-display text-primary font-bold mt-1" dir="ltr">
            {fmtInt(slabFactor)}{" "}
            <span className="text-[14px] font-normal text-on-surface-variant">
              {l("slabs/m", "لوح/m")}
            </span>
          </div>
          <span className="font-mono text-[11px] text-outline mt-1">
            {l("Configured in settings table", "مضبوط في إعدادات المصنع")}
          </span>
        </div>
      </div>

      {/* Stone × Thickness Performance Matrix */}
      <StoneMatrixPanel
        rows={stoneMatrixRows}
        kpiConfig={config.kpi_config}
        loc={config.localization_config}
      />

      {/* Stone Alias Manager (Supervisor / Admin) */}
      {canManage && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-space-md">
          <form
            action={addStoneAliasAction}
            className="bg-surface-container rounded-xl p-space-md border border-outline-variant/60 space-y-3"
          >
            <div className="flex items-center justify-between">
              <h2 className="font-headline-sm text-headline-sm text-on-surface font-semibold">
                {l("Add Alias / Update Hardness for Existing Stone", "إضافة مسمى بديل / تحديث صلابة حجر قائم")}
              </h2>
              <span className="font-mono text-[10px] uppercase text-secondary bg-secondary/10 px-2 py-0.5 rounded">
                {l("Alias Normalizer", "موحد المسميات")}
              </span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-4 gap-2 font-mono text-xs">
              <select
                name="stoneId"
                required
                className="sm:col-span-2 bg-surface-container-lowest border border-outline-variant rounded px-2.5 py-1.5 text-on-surface"
              >
                {rawStones.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name} (H:{s.hardness ?? "—"})
                  </option>
                ))}
              </select>
              <input
                type="text"
                name="alias"
                required
                placeholder={l("New spelling alias (e.g. volks)", "مسمى بديل جديد (مثل volks)")}
                className="bg-surface-container-lowest border border-outline-variant rounded px-2.5 py-1.5 text-on-surface"
              />
              <div className="flex gap-1.5">
                <input
                  type="number"
                  name="hardness"
                  min={1}
                  max={10}
                  placeholder="H (1-10)"
                  className="w-20 bg-surface-container-lowest border border-outline-variant rounded px-2 py-1.5 text-on-surface"
                />
                <button
                  type="submit"
                  className="flex-1 bg-secondary text-on-secondary rounded px-3 py-1.5 font-semibold uppercase hover:bg-secondary-fixed transition-colors cursor-pointer"
                >
                  {l("Save", "حفظ")}
                </button>
              </div>
            </div>
          </form>

          <form
            action={createStoneAction}
            className="bg-surface-container rounded-xl p-space-md border border-outline-variant/60 space-y-3"
          >
            <div className="flex items-center justify-between">
              <h2 className="font-headline-sm text-headline-sm text-on-surface font-semibold">
                {l("Register New Canonical Stone Variety", "تسجيل نوع حجر قياسي جديد")}
              </h2>
              <span className="font-mono text-[10px] uppercase text-tertiary bg-tertiary/10 px-2 py-0.5 rounded">
                {l("Master Catalog", "الدليل الرئيسي")}
              </span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-4 gap-2 font-mono text-xs">
              <input
                type="text"
                name="name"
                required
                placeholder={l("Canonical Stone Name", "الاسم القياسي للحجر")}
                className="bg-surface-container-lowest border border-outline-variant rounded px-2.5 py-1.5 text-on-surface"
              />
              <input
                type="text"
                name="aliases"
                placeholder={l("Comma-separated aliases", "مسميات بديلة مفصولة بفاصلة")}
                className="sm:col-span-2 bg-surface-container-lowest border border-outline-variant rounded px-2.5 py-1.5 text-on-surface"
              />
              <div className="flex gap-1.5">
                <input
                  type="number"
                  name="hardness"
                  min={1}
                  max={10}
                  defaultValue={5}
                  className="w-16 bg-surface-container-lowest border border-outline-variant rounded px-2 py-1.5 text-on-surface"
                />
                <button
                  type="submit"
                  className="flex-1 bg-primary text-on-primary rounded px-3 py-1.5 font-semibold uppercase hover:bg-primary-fixed transition-colors cursor-pointer"
                >
                  {l("Create", "إنشاء")}
                </button>
              </div>
            </div>
          </form>
        </div>
      )}

      {/* Stone Performance Table */}
      <div className="bg-surface-container rounded-xl p-space-md border border-outline-variant/60 space-y-space-md">
        <div className="flex items-center justify-between pb-1 flex-wrap gap-2">
          <h2 className="font-headline-sm text-headline-sm text-on-surface font-semibold">
            {l("Stone Performance Metrics", "مؤشرات أداء أنواع الأحجار")}
          </h2>
          <span className="font-mono text-[11px] text-outline">
            {l(
              "Hours & wire consumption allocated pro-rata by area share inside each multi-block operation",
              "يتم توزيع الساعات واستهلاك السلك نسبياً حسب حصة المساحة داخل كل عملية متعددة الكتل"
            )}
          </span>
        </div>

        <div className="overflow-x-auto rounded-lg bg-surface-container-lowest">
          <table className="w-full text-start border-collapse text-body-sm">
            <thead>
              <tr className="bg-surface-container-low text-outline font-label-sm text-[11px] uppercase tracking-wider h-9">
                <th className="px-4 py-2 text-start">{l("Stone Variety", "نوع الحجر")}</th>
                <th className="px-4 py-2 text-start">{l("Recognized Aliases", "المسميات البديلة")}</th>
                <th className="px-4 py-2 text-center">{l("Hardness", "الصلابة")}</th>
                <th className="px-4 py-2 text-center">{l("Ops Count", "العمليات")}</th>
                <th className="px-4 py-2 text-end">{l("Slabs Cut", "الألواح")}</th>
                <th className="px-4 py-2 text-end">{l("Total Area (m²)", "إجمالي المساحة (m²)")}</th>
                <th className="px-4 py-2 text-end">{l("Allocated Hours", "الساعات المخصصة")}</th>
                <th className="px-4 py-2 text-end">{l("Avg Speed (m²/h)", "متوسط السرعة (m²/h)")}</th>
                <th className="px-4 py-2 text-end">{l("Wire Wear (m/m²)", "استهلاك السلك (m/m²)")}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-surface-container-high/40 font-mono text-[12px]">
              {stones.map((stone) => {
                const meta = stoneMetaMap.get(stone.stone_id ?? 0);
                const h = meta?.hardness ?? 5;
                return (
                  <tr
                    key={stone.stone_id}
                    className="hover:bg-surface-container-high/40 transition-colors"
                  >
                    <td className="px-4 py-2.5 text-on-surface font-sans font-semibold text-start">
                      <Link
                        href={`/dashboard/operations?stone=${encodeURIComponent(
                          stone.stone_name ?? ""
                        )}`}
                        className="text-secondary hover:underline"
                      >
                        {stone.stone_name}
                      </Link>
                    </td>
                    <td className="px-4 py-2.5 text-outline font-sans text-[11px] max-w-xs truncate text-start">
                      {(meta?.aliases ?? []).join(", ") || "—"}
                    </td>
                    <td className="px-4 py-2.5 text-center font-bold">
                      <span
                        className={`px-2 py-0.5 rounded ${
                          h >= 8
                            ? "text-error bg-error/10"
                            : h >= 6
                              ? "text-warning bg-warning/10"
                              : "text-tertiary bg-tertiary/10"
                        }`}
                      >
                        H:{meta?.hardness ?? "—"}
                      </span>
                    </td>
                    <td className="px-4 py-2.5 text-center text-on-surface font-semibold">
                      {fmtInt(stone.operations_count)}
                    </td>
                    <td className="px-4 py-2.5 text-end text-on-surface">
                      {fmtInt(stone.total_slabs)}
                    </td>
                    <td className="px-4 py-2.5 text-end text-secondary font-bold">
                      {fmt(stone.total_area_m2, 2, "m²")}
                    </td>
                    <td className="px-4 py-2.5 text-end text-outline">
                      {fmt(stone.allocated_hours, 2, "h")}
                    </td>
                    <td className="px-4 py-2.5 text-end text-on-surface font-semibold">
                      {fmt(stone.speed_m2_h, 2)}
                    </td>
                    <td className="px-4 py-2.5 text-end text-tertiary font-semibold">
                      {fmt(stone.line_per_m2, 2)}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
