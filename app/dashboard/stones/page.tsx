import { getCurrentProfile } from "@/lib/auth";
import { createUserServerClient } from "@/lib/supabase/server";
import { fmt, fmtInt, type StoneKpiRow } from "@/lib/kpi";
import { getPlatformConfig } from "@/lib/platform-config-server";
import { buildStonePerformanceMatrix } from "@/lib/analytics/stone-matrix";
import StoneMatrixPanel from "../components/StoneMatrixPanel";
import {
  StoneManagementForms,
  type RawStoneRecord,
} from "./StonesManagerPanel";
import { StonesExplorer } from "./components/StonesExplorer";
import type { StoneExplorerItem, StoneExtremeOp } from "@/lib/stones-explorer";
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
      .select("operation_id, status, hours, area_m2, line_m, power_used_kwh, rate_m2_h, wire_serial, started_at")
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
  const rawStones = (stonesTableRes.data ?? []) as RawStoneRecord[];
  const slabFactor = config.slab_factor ?? 52;

  const kpiByStoneId = new Map<number, StoneKpiRow>();
  for (const sk of stones) {
    if (sk.stone_id !== null) kpiByStoneId.set(sk.stone_id, sk);
  }

  // Combine all registered stones with KPI rows so newly created (0-op) stones are visible & manageable
  const combinedStones = rawStones
    .map((rs) => {
      const kpi = kpiByStoneId.get(rs.id);
      return {
        raw: rs,
        kpi,
      };
    })
    .sort((a, b) => (b.kpi?.total_area_m2 ?? -1) - (a.kpi?.total_area_m2 ?? -1));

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

  // Compute best & worst cutting operation (by rate_m2_h) per stone_id
  const opById = new Map<
    number,
    { rate_m2_h: number | null; area_m2: number | null; wire_serial: string | null; started_at: string | null }
  >();
  for (const op of opsRes.data ?? []) {
    if (typeof op.operation_id === "number") {
      opById.set(op.operation_id, {
        rate_m2_h: op.rate_m2_h,
        area_m2: op.area_m2,
        wire_serial: op.wire_serial,
        started_at: op.started_at,
      });
    }
  }

  const bestOpByStoneId = new Map<number, StoneExtremeOp>();
  const worstOpByStoneId = new Map<number, StoneExtremeOp>();
  for (const blk of blocksRes.data ?? []) {
    if (typeof blk.stone_id !== "number" || typeof blk.operation_id !== "number") continue;
    const op = opById.get(blk.operation_id);
    if (!op || typeof op.rate_m2_h !== "number" || !Number.isFinite(op.rate_m2_h) || op.rate_m2_h <= 0) {
      continue;
    }
    const candidate: StoneExtremeOp = {
      operationId: blk.operation_id,
      rateM2H: op.rate_m2_h,
      areaM2: op.area_m2,
      wireSerial: op.wire_serial,
      startedAt: op.started_at,
    };
    const prevBest = bestOpByStoneId.get(blk.stone_id);
    if (!prevBest || candidate.rateM2H > prevBest.rateM2H) {
      bestOpByStoneId.set(blk.stone_id, candidate);
    }
    const prevWorst = worstOpByStoneId.get(blk.stone_id);
    if (!prevWorst || candidate.rateM2H < prevWorst.rateM2H) {
      worstOpByStoneId.set(blk.stone_id, candidate);
    }
  }

  const rawStoneMap: Record<number, RawStoneRecord> = {};
  for (const rs of rawStones) {
    rawStoneMap[rs.id] = rs;
  }

  const explorerItems: StoneExplorerItem[] = combinedStones.map(({ raw, kpi }) => ({
    id: raw.id,
    name: raw.name,
    hardness: raw.hardness ?? null,
    aliases: raw.aliases ?? [],
    kpi: kpi ?? null,
    bestOp: bestOpByStoneId.get(raw.id) ?? null,
    worstOp: worstOpByStoneId.get(raw.id) ?? null,
  }));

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

      {/* Stone Alias, Create & Merge Manager (Supervisor / Admin) */}
      {canManage && <StoneManagementForms stones={rawStones} />}

      {/* Interactive Stone Explorer */}
      <StonesExplorer
        items={explorerItems}
        rawStoneMap={rawStoneMap}
        canManage={canManage}
        fleetMeanRate={fleetMeanRate}
        fleetMeanWirePerM2={fleetMeanWirePerM2}
      />
    </div>
  );
}
