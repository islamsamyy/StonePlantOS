import Link from "next/link";
import { getCurrentProfile } from "@/lib/auth";
import { createUserServerClient } from "@/lib/supabase/server";
import { fmt, fmtDate, type OperationCostKpiRow } from "@/lib/kpi";
import { formatMoney } from "@/lib/platform-config";
import { getPlatformConfig } from "@/lib/platform-config-server";
import {
  filterRowsByGlobalParams,
  parseGlobalFilters,
  type GlobalFilterParams,
} from "@/lib/filters";
import { updateGlobalCostInputsAction } from "./actions";
import { PageHeroBanner } from "../components/PageHeroBanner";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Costing & Stone Margin Engine | WireCut OS",
  description:
    "Unit economic analysis, diamond wire amortized cost, electricity tariffs, labor rates, and margin per operation",
};

export default async function CostingPage({
  searchParams,
}: {
  searchParams: Promise<GlobalFilterParams>;
}) {
  const [rawParams, profile, supabase] = await Promise.all([
    searchParams,
    getCurrentProfile(),
    createUserServerClient(),
  ]);
  const filters = parseGlobalFilters(rawParams);

  const canManage =
    profile?.role === "admin" ||
    profile?.role === "supervisor" ||
    profile?.role === "accountant";

  const [costInputsRes, opCostRes, platformConfig] = await Promise.all([
    supabase
      .from("cost_inputs")
      .select("*")
      .is("stone_id", null)
      .maybeSingle(),
    supabase
      .from("operation_cost_kpis")
      .select("*")
      .order("operation_id", { ascending: false }),
    getPlatformConfig(),
  ]);

  const loc = platformConfig.localization_config;
  const erp = platformConfig.erp_config;
  const money = (v: number | null | undefined, decimals?: number) =>
    formatMoney(v, loc, decimals !== undefined ? { decimals } : undefined);

  const globalInputs = costInputsRes.data;
  const { filtered: opCosts } = filterRowsByGlobalParams(
    (opCostRes.data ?? []) as OperationCostKpiRow[],
    filters,
    {
      getDate: (o) => o.started_at,
      getSearchText: (o) =>
        `${o.operation_id ?? ""} ${o.stone_names ?? ""}`,
    }
  );

  const completedCostOps = opCosts.filter(
    (o) =>
      o.status === "completed" &&
      o.total_cost !== null &&
      (o.area_m2 ?? 0) > 0
  );

  const sumTotalCost = completedCostOps.reduce(
    (acc, o) => acc + (o.total_cost ?? 0),
    0
  );
  const sumRevenue = completedCostOps.reduce(
    (acc, o) => acc + (o.estimated_revenue ?? 0),
    0
  );
  const sumArea = completedCostOps.reduce(
    (acc, o) => acc + (o.area_m2 ?? 0),
    0
  );

  const meanCostPerM2 = sumArea > 0 ? sumTotalCost / sumArea : null;
  const blendedMarginPct =
    sumRevenue > 0 ? ((sumRevenue - sumTotalCost) / sumRevenue) * 100 : null;

  return (
    <div className="p-space-lg space-y-space-lg max-w-[1720px] mx-auto w-full">
      {/* Header Banner */}
      <PageHeroBanner
        icon="request_quote"
        sectionTag="ERP COSTING"
        title="Costing & Gross Margin Engine"
        badge={
          <span className="px-2 py-0.5 rounded-full bg-secondary/15 text-secondary font-label-sm text-[10px] tracking-wider uppercase font-bold">
            {completedCostOps.length} COSTED OPERATIONS
          </span>
        }
        description={
          <>
            Live cost allocation per cut operation and per m² from <code className="font-mono">operation_cost_kpis</code> SQL view and <code className="font-mono">cost_inputs</code> table.
          </>
        }
        actions={
          <a
            href="/api/export?dataset=costing"
            className="px-space-sm py-1.5 rounded-lg bg-surface-container hover:bg-surface-container-high text-on-surface font-label-sm text-label-sm uppercase flex items-center gap-1.5 border border-outline-variant/60 transition-colors"
          >
            <span className="material-symbols-outlined text-[15px]">
              file_download
            </span>
            Export Costing CSV
          </a>
        }
      />

      {/* KPI Blocks */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-space-sm font-mono">
        <div className="bg-surface-container rounded-lg p-space-sm border border-outline-variant/60">
          <span className="font-label-sm text-[10px] uppercase text-outline">
            Mean Production Cost
          </span>
          <div className="font-data-display text-data-display text-on-surface font-bold mt-1">
            {money(meanCostPerM2, 2)}{" "}
            <span className="text-[14px] font-normal text-on-surface-variant">
              / m²
            </span>
          </div>
          <span className="text-[11px] text-tertiary mt-1 block">
            Total Cost: {money(sumTotalCost, 0)}
          </span>
        </div>

        <div className="bg-surface-container rounded-lg p-space-sm border border-outline-variant/60">
          <span className="font-label-sm text-[10px] uppercase text-outline">
            Blended Plant Gross Margin
          </span>
          <div className="font-data-display text-data-display text-tertiary font-bold mt-1">
            {fmt(blendedMarginPct, 1)}%
          </div>
          <span className="text-[11px] text-tertiary mt-1 block">
            Est. Revenue: {money(sumRevenue, 0)}
          </span>
        </div>

        <div className="bg-surface-container rounded-lg p-space-sm border border-outline-variant/60">
          <span className="font-label-sm text-[10px] uppercase text-outline">
            Diamond Wire Unit Rate
          </span>
          <div className="font-data-display text-data-display text-secondary font-bold mt-1">
            {money(globalInputs?.wire_price_per_m ?? erp.default_wire_price_per_m, 2)}{" "}
            <span className="text-[14px] font-normal text-on-surface-variant">
              / m
            </span>
          </div>
          <span className="text-[11px] text-outline mt-1 block">
            Configured in cost_inputs ({loc.currency_code})
          </span>
        </div>

        <div className="bg-surface-container rounded-lg p-space-sm border border-outline-variant/60">
          <span className="font-label-sm text-[10px] uppercase text-outline">
            Electricity &amp; Labour Rates
          </span>
          <div className="font-data-display text-data-display text-primary font-bold mt-1">
            {money(globalInputs?.electricity_price_per_kwh ?? erp.default_electricity_price_per_kwh, 3)} /{" "}
            {money(globalInputs?.labour_rate_per_h ?? erp.default_labour_rate_per_h, 2)}
          </div>
          <span className="text-[11px] text-outline mt-1 block">
            per kWh / per Operating Hour
          </span>
        </div>
      </div>

      {/* Cost Inputs Calibration Form */}
      <form
        action={updateGlobalCostInputsAction}
        className="bg-surface-container rounded-xl p-space-md border border-outline-variant/60 space-y-space-md"
      >
        <div className="flex items-center justify-between flex-wrap gap-2">
          <div>
            <h2 className="font-headline-sm text-headline-sm text-on-surface font-semibold">
              Global Cost Inputs (cost_inputs Table)
            </h2>
            <p className="text-[11px] font-mono text-outline">
              Updating these parameters recalculates <code className="text-secondary">operation_cost_kpis</code> in real time
            </p>
          </div>
          {canManage && (
            <button
              type="submit"
              className="px-4 py-1.5 rounded bg-secondary text-on-secondary font-label-sm text-label-sm uppercase font-bold hover:bg-secondary-fixed transition-colors"
            >
              Save Cost Inputs
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 font-mono text-xs">
          <div>
            <label className="text-[10px] uppercase text-outline block mb-1">
              Wire Price ($ / m)
            </label>
            <input
              type="number"
              step="0.01"
              name="wirePricePerM"
              defaultValue={globalInputs?.wire_price_per_m ?? 18.5}
              disabled={!canManage}
              className="w-full bg-surface-container-lowest border border-outline-variant rounded px-2.5 py-1.5 text-on-surface"
            />
          </div>
          <div>
            <label className="text-[10px] uppercase text-outline block mb-1">
              Electricity ($ / kWh)
            </label>
            <input
              type="number"
              step="0.001"
              name="electricityPricePerKwh"
              defaultValue={globalInputs?.electricity_price_per_kwh ?? 0.14}
              disabled={!canManage}
              className="w-full bg-surface-container-lowest border border-outline-variant rounded px-2.5 py-1.5 text-on-surface"
            />
          </div>
          <div>
            <label className="text-[10px] uppercase text-outline block mb-1">
              Labour Rate ($ / h)
            </label>
            <input
              type="number"
              step="0.1"
              name="labourRatePerH"
              defaultValue={globalInputs?.labour_rate_per_h ?? 32.0}
              disabled={!canManage}
              className="w-full bg-surface-container-lowest border border-outline-variant rounded px-2.5 py-1.5 text-on-surface"
            />
          </div>
          <div>
            <label className="text-[10px] uppercase text-outline block mb-1">
              Depreciation ($ / h)
            </label>
            <input
              type="number"
              step="0.1"
              name="depreciationPerH"
              defaultValue={globalInputs?.depreciation_per_h ?? 45.0}
              disabled={!canManage}
              className="w-full bg-surface-container-lowest border border-outline-variant rounded px-2.5 py-1.5 text-on-surface"
            />
          </div>
          <div>
            <label className="text-[10px] uppercase text-outline block mb-1">
              Selling Price ($ / m²)
            </label>
            <input
              type="number"
              step="0.1"
              name="sellingPricePerM2"
              defaultValue={globalInputs?.selling_price_per_m2 ?? 68.0}
              disabled={!canManage}
              className="w-full bg-surface-container-lowest border border-outline-variant rounded px-2.5 py-1.5 text-on-surface"
            />
          </div>
        </div>
      </form>

      {/* Operation Cost Table */}
      <div className="bg-surface-container rounded-xl p-space-md border border-outline-variant/60 space-y-space-md">
        <div className="flex items-center justify-between pb-1 flex-wrap gap-2">
          <h2 className="font-headline-sm text-headline-sm text-on-surface font-semibold">
            Operation Cost &amp; Gross Margin Ledger (operation_cost_kpis SQL View)
          </h2>
          <span className="font-mono text-[11px] text-outline">
            Showing {opCosts.length} operations
          </span>
        </div>

        <div className="overflow-x-auto rounded-lg bg-surface-container-lowest">
          <table className="w-full text-left border-collapse text-body-sm">
            <thead>
              <tr className="bg-surface-container-low text-outline font-label-sm text-[11px] uppercase tracking-wider h-9">
                <th className="px-3 py-2">Op #</th>
                <th className="px-3 py-2">Date</th>
                <th className="px-3 py-2">Stone Variety</th>
                <th className="px-3 py-2 text-right">Area (m²)</th>
                <th className="px-3 py-2 text-right">Wire Cost</th>
                <th className="px-3 py-2 text-right">Power Cost</th>
                <th className="px-3 py-2 text-right">Labour + Depr.</th>
                <th className="px-3 py-2 text-right">Total Cost</th>
                <th className="px-3 py-2 text-right">Cost / m²</th>
                <th className="px-3 py-2 text-right">Margin %</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-surface-container-high/40 font-mono text-[12px]">
              {opCosts.map((c) => {
                const labourPlusDepr =
                  (c.labour_cost ?? 0) + (c.depreciation_cost ?? 0);
                const grossMarginPct =
                  c.estimated_revenue &&
                    c.total_cost !== null &&
                    c.estimated_revenue > 0
                    ? ((c.estimated_revenue - c.total_cost) /
                      c.estimated_revenue) *
                    100
                    : null;
                return (
                  <tr
                    key={c.operation_id}
                    className="hover:bg-surface-container-high/40 transition-colors"
                  >
                    <td className="px-3 py-2.5 text-secondary font-bold">
                      <Link
                        href={`/dashboard/operations/${c.operation_id}`}
                        className="hover:underline"
                      >
                        OP #{c.operation_id}
                      </Link>
                    </td>
                    <td className="px-3 py-2.5 text-outline text-[11px]">
                      {fmtDate(c.started_at)}
                    </td>
                    <td className="px-3 py-2.5 text-on-surface font-sans">
                      {c.stone_names || "—"}
                    </td>
                    <td className="px-3 py-2.5 text-right text-on-surface">
                      {fmt(c.area_m2, 2)}
                    </td>
                    <td className="px-3 py-2.5 text-right text-secondary">
                      {money(c.wire_cost, 2)}
                    </td>
                    <td className="px-3 py-2.5 text-right text-primary">
                      {money(c.power_cost, 2)}
                    </td>
                    <td className="px-3 py-2.5 text-right text-outline">
                      {money(labourPlusDepr, 2)}
                    </td>
                    <td className="px-3 py-2.5 text-right text-on-surface font-bold">
                      {money(c.total_cost, 2)}
                    </td>
                    <td className="px-3 py-2.5 text-right text-on-surface font-semibold">
                      {money(c.cost_per_m2, 2)}
                    </td>
                    <td className="px-3 py-2.5 text-right font-bold text-tertiary">
                      {fmt(grossMarginPct, 1)}%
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
