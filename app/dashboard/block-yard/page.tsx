import Link from "next/link";
import { getCurrentProfile } from "@/lib/auth";
import { createUserServerClient } from "@/lib/supabase/server";
import { fmt, fmtInt } from "@/lib/kpi";
import { formatMoney } from "@/lib/platform-config";
import { getPlatformConfig } from "@/lib/platform-config-server";
import { calculateBlockYield } from "@/lib/or/yield";
import { PageHeroBanner } from "../components/PageHeroBanner";
import {
  BundleCostAndActionsPanel,
  RegisterRawBlockForm,
  RegisterSlabBundleForm,
  type BundleCostKpiRow,
  type RawBlockRecord,
  type SlabBundleRecord,
} from "./BlockYardPanels";
import { BlockYardExplorer } from "./components/BlockYardExplorer";
import type {
  RawBlockExplorerItem,
  SlabBundleExplorerItem,
} from "@/lib/block-yard-explorer";
import { getDashboardLocale } from "@/lib/i18n/server";
import { createL } from "@/lib/i18n";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Block Yard & Finished Slab Stock | WireCut OS",
  description:
    "Raw marble block yard inventory with purchase cost valuation, theoretical slab yield, and finished slab bundle stock by grade",
};

export default async function BlockYardPage() {
  const [profile, supabase, config, locale] = await Promise.all([
    getCurrentProfile(),
    createUserServerClient(),
    getPlatformConfig(),
    getDashboardLocale(),
  ]);
  const l = createL(locale);

  const canManageBlocks =
    profile?.role === "admin" ||
    profile?.role === "supervisor" ||
    profile?.role === "accountant";
  const canManageBundles = canManageBlocks || profile?.role === "operator";

  const [blocksRes, bundlesRes, bundleCostsRes, stonesRes, opsRes] = await Promise.all([
    supabase
      .from("raw_blocks")
      .select("*")
      .order("created_at", { ascending: false })
      .limit(200),
    supabase
      .from("slab_bundles")
      .select("*")
      .order("produced_at", { ascending: false })
      .limit(200),
    (supabase as unknown as {
      from: (table: string) => {
        select: (cols: string) => {
          order: (col: string, opts?: { ascending?: boolean }) => {
            limit: (n: number) => Promise<{ data: unknown[] | null }>;
          };
        };
      };
    })
      .from("bundle_cost_kpis")
      .select("*")
      .order("bundle_id", { ascending: false })
      .limit(200),
    supabase.from("stones").select("id, name").order("name", { ascending: true }),
    supabase
      .from("operation_kpis")
      .select("operation_id, stone_names")
      .order("operation_id", { ascending: false })
      .limit(40),
  ]);

  const blocks = blocksRes.data ?? [];
  const bundles = bundlesRes.data ?? [];
  const bundleCosts: BundleCostKpiRow[] = (
    (bundleCostsRes.data ?? []) as Array<Record<string, unknown>>
  ).map((r) => ({
    bundle_id: Number(r.bundle_id),
    bundle_code: String(r.bundle_code ?? ""),
    stone_name: String(r.stone_name ?? ""),
    thickness_mm: r.thickness_mm != null ? Number(r.thickness_mm) : null,
    grade: String(r.grade ?? "A"),
    current_stage: String(r.current_stage ?? "raw_sawn"),
    status: String(r.status ?? "in_stock"),
    is_serialized: Boolean(r.is_serialized),
    good_slab_count: r.good_slab_count != null ? Number(r.good_slab_count) : null,
    broken_slab_count: r.broken_slab_count != null ? Number(r.broken_slab_count) : null,
    good_area_m2: r.good_area_m2 != null ? Number(r.good_area_m2) : null,
    block_landed_cost: r.block_landed_cost != null ? Number(r.block_landed_cost) : null,
    sawing_cost: r.sawing_cost != null ? Number(r.sawing_cost) : null,
    downstream_cost: r.downstream_cost != null ? Number(r.downstream_cost) : null,
    total_accumulated_cost:
      r.total_accumulated_cost != null ? Number(r.total_accumulated_cost) : null,
    effective_cost_per_m2:
      r.effective_cost_per_m2 != null ? Number(r.effective_cost_per_m2) : null,
  }));
  const stones = stonesRes.data ?? [];
  const recentOps = opsRes.data ?? [];

  const loc = config.localization_config;
  const defaultThick = config.erp_config.default_slab_thickness_mm;
  const defaultKerf = config.kpi_config.default_bead_initial_mm;

  const inYardBlocks = blocks.filter((b) => b.status === "in_yard");
  const totalYardVolumeM3 = inYardBlocks.reduce(
    (a, b) => a + Number(b.volume_m3 ?? 0),
    0
  );
  const totalYardValue = inYardBlocks.reduce(
    (a, b) => a + Number(b.purchase_cost ?? 0),
    0
  );

  const inStockBundles = bundles.filter((b) => b.status === "in_stock");
  const totalStockAreaM2 = inStockBundles.reduce(
    (a, b) => a + Number(b.area_m2 ?? 0),
    0
  );
  const totalStockSlabs = inStockBundles.reduce(
    (a, b) => a + Number(b.slab_count ?? 0),
    0
  );

  const rawBlockMap: Record<number, RawBlockRecord> = {};
  const blockExplorerItems: RawBlockExplorerItem[] = blocks.map((b) => {
    rawBlockMap[b.id] = b as RawBlockRecord;
    const y = calculateBlockYield({
      lengthMm: Number(b.length_mm),
      widthMm: Number(b.width_mm),
      heightMm: Number(b.height_mm),
      thicknessMm: defaultThick,
      kerfMm: defaultKerf,
    });
    const vol = Number(b.volume_m3 ?? 0);
    const cost =
      b.purchase_cost !== null && b.purchase_cost !== undefined
        ? Number(b.purchase_cost)
        : null;
    return {
      id: b.id,
      blockCode: b.block_code,
      stoneName: b.stone_name,
      quarry: b.quarry ?? null,
      supplier: b.supplier ?? null,
      lengthMm: Number(b.length_mm),
      widthMm: Number(b.width_mm),
      heightMm: Number(b.height_mm),
      volumeM3: vol,
      estYieldAreaM2: y.totalAreaM2,
      estYieldSlabs: y.slabCount,
      purchaseCost: cost,
      costPerM3: cost !== null && vol > 0 ? cost / vol : null,
      costPerYieldM2:
        cost !== null && y.totalAreaM2 > 0 ? cost / y.totalAreaM2 : null,
      location: b.location ?? null,
      status: b.status,
      createdAt: b.created_at ?? null,
    };
  });

  const rawBundleMap: Record<number, SlabBundleRecord> = {};
  const bundleExplorerItems: SlabBundleExplorerItem[] = bundles.map((bn) => {
    rawBundleMap[bn.id] = bn as SlabBundleRecord;
    return {
      id: bn.id,
      bundleCode: bn.bundle_code,
      stoneName: bn.stone_name,
      operationId: bn.operation_id ?? null,
      thicknessMm: Number(bn.thickness_mm),
      grade: bn.grade,
      slabCount: Number(bn.slab_count),
      areaM2: Number(bn.area_m2),
      producedAt: bn.produced_at ?? null,
      status: bn.status,
    };
  });

  return (
    <div className="p-space-lg space-y-space-lg max-w-[1720px] mx-auto w-full">
      <PageHeroBanner
        icon="warehouse"
        sectionTag={l("ERP MATERIAL STOCK", "مخزون الخامات والمنتج التام")}
        title={l("Raw Block Yard & Finished Slab Stock", "ساحة البلوكات الخام ومخزون الألواح الجاهزة")}
        badge={
          <span className="px-2.5 py-0.5 rounded-full bg-secondary/15 text-secondary font-label-sm text-[10px] tracking-wider uppercase font-bold">
            {inYardBlocks.length} {l("BLOCKS IN YARD", "بلوك بالساحة")} · {inStockBundles.length} {l("SLAB BUNDLES", "حزمة ألواح")}
          </span>
        }
        description={l(
          "Track raw quarry blocks with purchase cost and theoretical slicing yield, plus finished slab bundles by thickness, quality grade (A/B/C), and warehouse status.",
          "تتبع بلوكات المحاجر الخام بتكلفة الشراء والعائد النظري للقص، بالإضافة إلى حزم الألواح النهائية حسب السماكة ودرجة الجودة (A/B/C) وحالة المخزن."
        )}
        actions={
          <Link
            href="/dashboard/optimization"
            className="px-space-sm py-1.5 rounded-lg bg-secondary text-on-secondary font-label-sm text-label-sm uppercase font-semibold flex items-center gap-1.5 hover:bg-secondary-fixed transition-colors"
          >
            <span className="material-symbols-outlined text-[16px]">hub</span>
            {l("Run OR Block Allocation", "تشغيل التخصيص الأمثل للبلوكات")}
          </Link>
        }
      />

      {/* Top KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-space-sm font-mono">
        <div className="bg-surface-container rounded-lg p-space-sm border border-outline-variant/60">
          <span className="text-[10px] uppercase text-outline">
            {l("Raw Block Yard Valuation", "قيمة مخزون ساحة البلوكات")}
          </span>
          <div className="font-data-display text-data-display text-secondary font-bold mt-1">
            {formatMoney(totalYardValue, loc, { decimals: 0 })}
          </div>
          <span className="text-[11px] text-outline mt-1 block">
            {inYardBlocks.length} {l("blocks waiting", "بلوك جاهز للقص")} ({fmt(totalYardVolumeM3, 2, "m³")})
          </span>
        </div>

        <div className="bg-surface-container rounded-lg p-space-sm border border-outline-variant/60">
          <span className="text-[10px] uppercase text-outline">
            {l("Avg Block Cost / m³", "متوسط تكلفة البلوك / m³")}
          </span>
          <div className="font-data-display text-data-display text-on-surface font-bold mt-1">
            {formatMoney(
              totalYardVolumeM3 > 0 ? totalYardValue / totalYardVolumeM3 : null,
              loc,
              { decimals: 0 }
            )}
          </div>
          <span className="text-[11px] text-outline mt-1 block">
            {l("Feeds Quote & Material Costing", "يغذّي التسعير وتكاليف الخامات")}
          </span>
        </div>

        <div className="bg-surface-container rounded-lg p-space-sm border border-outline-variant/60">
          <span className="text-[10px] uppercase text-outline">
            {l("Finished Slab Stock (Available)", "مخزون الألواح الجاهزة (متاح)")}
          </span>
          <div className="font-data-display text-data-display text-tertiary font-bold mt-1">
            {fmt(totalStockAreaM2, 1, "m²")}
          </div>
          <span className="text-[11px] text-tertiary mt-1 block">
            {fmtInt(totalStockSlabs)} {l("slabs across", "لوح في")} {inStockBundles.length} {l("bundles", "حزمة")}
          </span>
        </div>

        <div className="bg-surface-container rounded-lg p-space-sm border border-outline-variant/60">
          <span className="text-[10px] uppercase text-outline">
            {l("Prime Grade A Share", "نسبة الدرجة الممتازة A")}
          </span>
          <div className="font-data-display text-data-display text-primary font-bold mt-1">
            {bundles.length > 0
              ? `${fmt(
                  (bundles.filter((b) => b.grade === "A").length / bundles.length) *
                    100,
                  1
                )}%`
              : "—"}
          </div>
          <span className="text-[11px] text-outline mt-1 block">
            {l(`Across ${bundles.length} total recorded bundles`, `من إجمالي ${bundles.length} حزمة مسجلة`)}
          </span>
        </div>
      </div>

      {/* Forms */}
      {canManageBlocks && (
        <RegisterRawBlockForm stones={stones} currencySymbol={loc.currency_symbol} />
      )}
      {canManageBundles && (
        <RegisterSlabBundleForm
          stones={stones}
          recentOps={recentOps}
          rawBlocks={blocks.map((b) => ({
            id: b.id,
            block_code: b.block_code,
            stone_name: b.stone_name,
          }))}
          defaultThicknessMm={defaultThick}
        />
      )}

      {/* Interactive Raw Block Yard & Finished Slab Stock Explorer */}
      <BlockYardExplorer
        blocks={blockExplorerItems}
        rawBlockMap={rawBlockMap}
        bundles={bundleExplorerItems}
        rawBundleMap={rawBundleMap}
        stones={stones}
        recentOps={recentOps}
        rawBlocks={blocks.map((b) => ({
          id: b.id,
          block_code: b.block_code,
          stone_name: b.stone_name,
        }))}
        canManageBlocks={canManageBlocks}
        canManageBundles={canManageBundles}
        defaultThicknessMm={defaultThick}
        loc={loc}
      />

      <BundleCostAndActionsPanel
        blocks={blocks as RawBlockRecord[]}
        bundleCosts={bundleCosts}
        rawBundleMap={rawBundleMap}
        stones={stones}
        recentOps={recentOps}
        rawBlocks={blocks.map((b) => ({
          id: b.id,
          block_code: b.block_code,
          stone_name: b.stone_name,
        }))}
        canManageBundles={canManageBundles}
        loc={loc}
      />
    </div>
  );
}
