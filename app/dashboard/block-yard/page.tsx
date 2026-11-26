import Link from "next/link";
import { getCurrentProfile } from "@/lib/auth";
import { createUserServerClient } from "@/lib/supabase/server";
import { fmt, fmtDate, fmtInt } from "@/lib/kpi";
import { formatMoney } from "@/lib/platform-config";
import { getPlatformConfig } from "@/lib/platform-config-server";
import { calculateBlockYield } from "@/lib/or/yield";
import { PageHeroBanner } from "../components/PageHeroBanner";
import {
  BlockStatusControl,
  BundleStatusControl,
  RegisterRawBlockForm,
  RegisterSlabBundleForm,
} from "./BlockYardPanels";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Block Yard & Finished Slab Stock | WireCut OS",
  description:
    "Raw marble block yard inventory with purchase cost valuation, theoretical slab yield, and finished slab bundle stock by grade",
};

export default async function BlockYardPage() {
  const [profile, supabase, config] = await Promise.all([
    getCurrentProfile(),
    createUserServerClient(),
    getPlatformConfig(),
  ]);

  const canManageBlocks =
    profile?.role === "admin" ||
    profile?.role === "supervisor" ||
    profile?.role === "accountant";
  const canManageBundles = canManageBlocks || profile?.role === "operator";

  const [blocksRes, bundlesRes, stonesRes, opsRes] = await Promise.all([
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
    supabase.from("stones").select("id, name").order("name", { ascending: true }),
    supabase
      .from("operation_kpis")
      .select("operation_id, stone_names")
      .order("operation_id", { ascending: false })
      .limit(40),
  ]);

  const blocks = blocksRes.data ?? [];
  const bundles = bundlesRes.data ?? [];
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

  return (
    <div className="p-space-lg space-y-space-lg max-w-[1720px] mx-auto w-full">
      <PageHeroBanner
        icon="warehouse"
        sectionTag="ERP MATERIAL STOCK"
        title="Raw Block Yard & Finished Slab Stock"
        badge={
          <span className="px-2.5 py-0.5 rounded-full bg-secondary/15 text-secondary font-label-sm text-[10px] tracking-wider uppercase font-bold">
            {inYardBlocks.length} BLOCKS IN YARD · {inStockBundles.length} SLAB BUNDLES
          </span>
        }
        description="Track raw quarry blocks with purchase cost and theoretical slicing yield, plus finished slab bundles by thickness, quality grade (A/B/C), and warehouse status."
        actions={
          <Link
            href="/dashboard/optimization"
            className="px-space-sm py-1.5 rounded-lg bg-secondary text-on-secondary font-label-sm text-label-sm uppercase font-semibold flex items-center gap-1.5 hover:bg-secondary-fixed transition-colors"
          >
            <span className="material-symbols-outlined text-[16px]">hub</span>
            Run OR Block Allocation
          </Link>
        }
      />

      {/* Top KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-space-sm font-mono">
        <div className="bg-surface-container rounded-lg p-space-sm border border-outline-variant/60">
          <span className="text-[10px] uppercase text-outline">
            Raw Block Yard Valuation
          </span>
          <div className="font-data-display text-data-display text-secondary font-bold mt-1">
            {formatMoney(totalYardValue, loc, { decimals: 0 })}
          </div>
          <span className="text-[11px] text-outline mt-1 block">
            {inYardBlocks.length} blocks waiting ({fmt(totalYardVolumeM3, 2, "m³")})
          </span>
        </div>

        <div className="bg-surface-container rounded-lg p-space-sm border border-outline-variant/60">
          <span className="text-[10px] uppercase text-outline">
            Avg Block Cost / m³
          </span>
          <div className="font-data-display text-data-display text-on-surface font-bold mt-1">
            {formatMoney(
              totalYardVolumeM3 > 0 ? totalYardValue / totalYardVolumeM3 : null,
              loc,
              { decimals: 0 }
            )}
          </div>
          <span className="text-[11px] text-outline mt-1 block">
            Feeds Quote &amp; Material Costing
          </span>
        </div>

        <div className="bg-surface-container rounded-lg p-space-sm border border-outline-variant/60">
          <span className="text-[10px] uppercase text-outline">
            Finished Slab Stock (Available)
          </span>
          <div className="font-data-display text-data-display text-tertiary font-bold mt-1">
            {fmt(totalStockAreaM2, 1, "m²")}
          </div>
          <span className="text-[11px] text-tertiary mt-1 block">
            {fmtInt(totalStockSlabs)} slabs across {inStockBundles.length} bundles
          </span>
        </div>

        <div className="bg-surface-container rounded-lg p-space-sm border border-outline-variant/60">
          <span className="text-[10px] uppercase text-outline">
            Prime Grade A Share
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
            Across {bundles.length} total recorded bundles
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
          defaultThicknessMm={defaultThick}
        />
      )}

      {/* Raw Blocks Table */}
      <div className="bg-surface-container rounded-xl p-space-md border border-outline-variant/60 space-y-3">
        <h2 className="font-headline-sm text-headline-sm text-on-surface font-semibold">
          Raw Block Yard Ledger (raw_blocks)
        </h2>
        <div className="overflow-x-auto rounded-lg bg-surface-container-lowest">
          <table className="w-full text-left border-collapse text-xs font-mono">
            <thead>
              <tr className="bg-surface-container-low text-outline text-[10px] uppercase h-9">
                <th className="px-3 py-2">Block Code</th>
                <th className="px-3 py-2">Stone / Quarry</th>
                <th className="px-3 py-2 text-right">L × W × H (mm)</th>
                <th className="px-3 py-2 text-right">Vol (m³)</th>
                <th className="px-3 py-2 text-right">Est. Yield ({defaultThick}mm)</th>
                <th className="px-3 py-2 text-right">Purchase Cost</th>
                <th className="px-3 py-2">Location</th>
                <th className="px-3 py-2 text-right">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-surface-container-high/40">
              {blocks.length === 0 ? (
                <tr>
                  <td colSpan={8} className="px-4 py-6 text-center text-outline">
                    No raw blocks registered yet. Use the form above to receive quarry blocks into the yard.
                  </td>
                </tr>
              ) : (
                blocks.map((b) => {
                  const y = calculateBlockYield({
                    lengthMm: Number(b.length_mm),
                    widthMm: Number(b.width_mm),
                    heightMm: Number(b.height_mm),
                    thicknessMm: defaultThick,
                    kerfMm: defaultKerf,
                  });
                  return (
                    <tr key={b.id} className="hover:bg-surface-container-high/30">
                      <td className="px-3 py-2.5 text-secondary font-bold">
                        {b.block_code}
                      </td>
                      <td className="px-3 py-2.5 font-sans">
                        <div className="font-semibold text-on-surface">
                          {b.stone_name}
                        </div>
                        <div className="text-[10px] text-outline">
                          {[b.quarry, b.supplier].filter(Boolean).join(" · ") || "—"}
                        </div>
                      </td>
                      <td className="px-3 py-2.5 text-right">
                        {fmtInt(b.length_mm)}×{fmtInt(b.width_mm)}×{fmtInt(b.height_mm)}
                      </td>
                      <td className="px-3 py-2.5 text-right">
                        {fmt(b.volume_m3, 2)}
                      </td>
                      <td className="px-3 py-2.5 text-right text-tertiary font-semibold">
                        {fmt(y.totalAreaM2, 1, "m²")} ({y.slabCount} sl)
                      </td>
                      <td className="px-3 py-2.5 text-right font-bold">
                        {formatMoney(b.purchase_cost, loc, { decimals: 0 })}
                      </td>
                      <td className="px-3 py-2.5 font-sans text-outline">
                        {b.location ?? "—"}
                      </td>
                      <td className="px-3 py-2.5 text-right">
                        {canManageBlocks ? (
                          <BlockStatusControl id={b.id} status={b.status} />
                        ) : (
                          <span className="uppercase">{b.status}</span>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Slab Bundles Table */}
      <div className="bg-surface-container rounded-xl p-space-md border border-outline-variant/60 space-y-3">
        <h2 className="font-headline-sm text-headline-sm text-on-surface font-semibold">
          Finished Slab Bundles Stock (slab_bundles)
        </h2>
        <div className="overflow-x-auto rounded-lg bg-surface-container-lowest">
          <table className="w-full text-left border-collapse text-xs font-mono">
            <thead>
              <tr className="bg-surface-container-low text-outline text-[10px] uppercase h-9">
                <th className="px-3 py-2">Bundle #</th>
                <th className="px-3 py-2">Stone</th>
                <th className="px-3 py-2">Source OP</th>
                <th className="px-3 py-2 text-center">Thick / Grade</th>
                <th className="px-3 py-2 text-right">Slabs</th>
                <th className="px-3 py-2 text-right">Area (m²)</th>
                <th className="px-3 py-2">Produced</th>
                <th className="px-3 py-2 text-right">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-surface-container-high/40">
              {bundles.length === 0 ? (
                <tr>
                  <td colSpan={8} className="px-4 py-6 text-center text-outline">
                    No finished slab bundles logged yet.
                  </td>
                </tr>
              ) : (
                bundles.map((bn) => (
                  <tr key={bn.id} className="hover:bg-surface-container-high/30">
                    <td className="px-3 py-2.5 text-tertiary font-bold">
                      {bn.bundle_code}
                    </td>
                    <td className="px-3 py-2.5 font-sans font-semibold text-on-surface">
                      {bn.stone_name}
                    </td>
                    <td className="px-3 py-2.5">
                      {bn.operation_id ? (
                        <Link
                          href={`/dashboard/operations/${bn.operation_id}`}
                          className="text-secondary hover:underline"
                        >
                          OP #{bn.operation_id}
                        </Link>
                      ) : (
                        "—"
                      )}
                    </td>
                    <td className="px-3 py-2.5 text-center">
                      {bn.thickness_mm}mm ·{" "}
                      <span className="font-bold text-secondary">
                        Grade {bn.grade}
                      </span>
                    </td>
                    <td className="px-3 py-2.5 text-right">{fmtInt(bn.slab_count)}</td>
                    <td className="px-3 py-2.5 text-right font-bold">
                      {fmt(bn.area_m2, 1)}
                    </td>
                    <td className="px-3 py-2.5 text-outline text-[11px]">
                      {fmtDate(bn.produced_at)}
                    </td>
                    <td className="px-3 py-2.5 text-right">
                      {canManageBundles ? (
                        <BundleStatusControl id={bn.id} status={bn.status} />
                      ) : (
                        <span className="uppercase">{bn.status}</span>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
