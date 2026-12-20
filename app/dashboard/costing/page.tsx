import Link from "next/link";
import { getCurrentProfile } from "@/lib/auth";
import { createUserServerClient } from "@/lib/supabase/server";
import { fmt, fmtDate, type OperationCostKpiRow, type WireKpiRow } from "@/lib/kpi";
import { applyAmortizedWireCost } from "@/lib/costing";
import { formatMoney } from "@/lib/platform-config";
import { getPlatformConfig } from "@/lib/platform-config-server";
import {
  filterRowsByGlobalParams,
  parseGlobalFilters,
  type GlobalFilterParams,
} from "@/lib/filters";
import { updateGlobalCostInputsAction } from "./actions";
import { PageHeroBanner } from "../components/PageHeroBanner";
import { getDashboardLocale } from "@/lib/i18n/server";
import { createL } from "@/lib/i18n";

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
  const [rawParams, profile, supabase, locale] = await Promise.all([
    searchParams,
    getCurrentProfile(),
    createUserServerClient(),
    getDashboardLocale(),
  ]);
  const l = createL(locale);
  const filters = parseGlobalFilters(rawParams);

  const canManage =
    profile?.role === "admin" ||
    profile?.role === "supervisor" ||
    profile?.role === "accountant";

  const [costInputsRes, opCostRes, wiresRes, platformConfig] = await Promise.all([
    supabase
      .from("cost_inputs")
      .select("*")
      .is("stone_id", null)
      .maybeSingle(),
    supabase
      .from("operation_cost_kpis")
      .select("*")
      .order("started_at", { ascending: false }),
    supabase
      .from("wire_kpis")
      .select("wire_serial, initial_length_m, total_area_m2"),
    getPlatformConfig(),
  ]);

  const loc = platformConfig.localization_config;
  const erp = platformConfig.erp_config;
  const money = (v: number | null | undefined, decimals?: number) =>
    formatMoney(v, loc, decimals !== undefined ? { decimals } : undefined);

  const globalInputs = costInputsRes.data;
  const amortizedOpCosts = applyAmortizedWireCost(
    (opCostRes.data ?? []) as OperationCostKpiRow[],
    (wiresRes.data ?? []) as Array<Pick<WireKpiRow, "wire_serial" | "initial_length_m" | "total_area_m2">>,
    globalInputs?.wire_price_per_m ?? erp.default_wire_price_per_m
  );
  const { filtered: opCosts } = filterRowsByGlobalParams(
    amortizedOpCosts,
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
        sectionTag={l("ERP COSTING", "تكاليف ERP")}
        title={l("Costing & Gross Margin Engine", "محرك التكاليف وهوامش الربح")}
        badge={
          <span className="px-2 py-0.5 rounded-full bg-secondary/15 text-secondary font-label-sm text-[10px] tracking-wider uppercase font-bold">
            {completedCostOps.length} {l("COSTED OPERATIONS", "عملية محسوبة التكلفة")}
          </span>
        }
        description={
          <>
            {l("Live cost allocation per cut operation and per m² from", "توزيع مباشر للتكاليف لكل عملية قص ولكل m² من")}{" "}
            <code className="font-mono">operation_cost_kpis</code> {l("and", "و")}{" "}
            <code className="font-mono">cost_inputs</code>.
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
            {l("Export Costing CSV", "تصدير التكاليف CSV")}
          </a>
        }
      />

      {/* KPI Blocks */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-space-sm font-mono">
        <div className="bg-surface-container rounded-lg p-space-sm border border-outline-variant/60">
          <span className="font-label-sm text-[10px] uppercase text-outline">
            {l("Mean Production Cost", "متوسط تكلفة الإنتاج")}
          </span>
          <div className="font-data-display text-data-display text-on-surface font-bold mt-1">
            {money(meanCostPerM2, 2)}{" "}
            <span className="text-[14px] font-normal text-on-surface-variant">
              / m²
            </span>
          </div>
          <span className="text-[11px] text-tertiary mt-1 block">
            {l("Total Cost:", "إجمالي التكلفة:")} {money(sumTotalCost, 0)}
          </span>
        </div>

        <div className="bg-surface-container rounded-lg p-space-sm border border-outline-variant/60">
          <span className="font-label-sm text-[10px] uppercase text-outline">
            {l("Blended Plant Gross Margin", "متوسط هامش الربح الإجمالي")}
          </span>
          <div className="font-data-display text-data-display text-tertiary font-bold mt-1">
            {fmt(blendedMarginPct, 1)}%
          </div>
          <span className="text-[11px] text-tertiary mt-1 block">
            {l("Est. Revenue:", "الإيراد التقديري:")} {money(sumRevenue, 0)}
          </span>
        </div>

        <div className="bg-surface-container rounded-lg p-space-sm border border-outline-variant/60">
          <span className="font-label-sm text-[10px] uppercase text-outline">
            {l("Diamond Wire Unit Rate (Spool Amortized)", "سعر السلك الماسي (إهلاك البكرة التقديري)")}
          </span>
          <div className="font-data-display text-data-display text-secondary font-bold mt-1">
            {money(globalInputs?.wire_price_per_m ?? erp.default_wire_price_per_m, 2)}{" "}
            <span className="text-[14px] font-normal text-on-surface-variant">
              / m
            </span>
          </div>
          <span className="text-[11px] text-outline mt-1 block">
            {l("Amortized over spool productivity (m²)", "موزع على إنتاجية البكرة (m²)")} ({loc.currency_code})
          </span>
        </div>

        <div className="bg-surface-container rounded-lg p-space-sm border border-outline-variant/60">
          <span className="font-label-sm text-[10px] uppercase text-outline">
            {l("Electricity & Labour Rates", "أسعار الكهرباء والعمالة")}
          </span>
          <div className="font-data-display text-data-display text-primary font-bold mt-1">
            {money(globalInputs?.electricity_price_per_kwh ?? erp.default_electricity_price_per_kwh, 3)} /{" "}
            {money(globalInputs?.labour_rate_per_h ?? erp.default_labour_rate_per_h, 2)}
          </div>
          <span className="text-[11px] text-outline mt-1 block">
            {l("per kWh / per Operating Hour", "لكل kWh / لكل ساعة تشغيل")}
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
              {l("Global Cost Inputs", "مدخلات التكلفة العامة")} (cost_inputs)
            </h2>
            <p className="text-[11px] font-mono text-outline">
              {l("Updating these parameters recalculates", "تحديث هذه المعاملات يعيد حساب")}{" "}
              <code className="text-secondary">operation_cost_kpis</code> {l("in real time", "فوريًا")}
            </p>
          </div>
          {canManage && (
            <button
              type="submit"
              className="px-4 py-1.5 rounded bg-secondary text-on-secondary font-label-sm text-label-sm uppercase font-bold hover:bg-secondary-fixed transition-colors"
            >
              {l("Save Cost Inputs", "حفظ مدخلات التكلفة")}
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 font-mono text-xs">
          <div>
            <label className="text-[10px] uppercase text-outline block mb-1">
              {l(`Wire Price (${loc.currency_symbol} / m)`, `سعر السلك (${loc.currency_symbol} / m)`)}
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
              {l(`Electricity (${loc.currency_symbol} / kWh)`, `الكهرباء (${loc.currency_symbol} / kWh)`)}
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
              {l(`Labour Rate (${loc.currency_symbol} / h)`, `أجر العمالة (${loc.currency_symbol} / h)`)}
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
              {l(`Depreciation (${loc.currency_symbol} / h)`, `الإهلاك (${loc.currency_symbol} / h)`)}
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
              {l(`Selling Price (${loc.currency_symbol} / m²)`, `سعر البيع (${loc.currency_symbol} / m²)`)}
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
            {l("Operation Cost & Gross Margin Ledger", "دفتر تكلفة العمليات وهامش الربح")} (operation_cost_kpis)
          </h2>
          <span className="font-mono text-[11px] text-outline">
            {l(`Showing ${opCosts.length} operations`, `عرض ${opCosts.length} عملية`)}
          </span>
        </div>

        <div className="overflow-x-auto rounded-lg bg-surface-container-lowest">
          <table className="w-full text-start border-collapse text-body-sm">
            <thead>
              <tr className="bg-surface-container-low text-outline font-label-sm text-[11px] uppercase tracking-wider h-9">
                <th className="px-3 py-2">{l("Op #", "عملية #")}</th>
                <th className="px-3 py-2">{l("Date", "التاريخ")}</th>
                <th className="px-3 py-2">{l("Stone Variety", "نوع الحجر")}</th>
                <th className="px-3 py-2 text-end">{l("Area (m²)", "المساحة (m²)")}</th>
                <th className="px-3 py-2 text-end">{l("Wire Cost (Est.)", "تكلفة السلك (تقدير)")}</th>
                <th className="px-3 py-2 text-end">{l("Power Cost", "تكلفة الكهرباء")}</th>
                <th className="px-3 py-2 text-end">{l("Labour + Depr.", "عمالة + إهلاك")}</th>
                <th className="px-3 py-2 text-end">{l("Total Cost", "إجمالي التكلفة")}</th>
                <th className="px-3 py-2 text-end">{l("Cost / m²", "التكلفة / m²")}</th>
                <th className="px-3 py-2 text-end">{l("Margin %", "الهامش %")}</th>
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
                        {l(`OP #${c.operation_id}`, `عملية #${c.operation_id}`)}
                      </Link>
                    </td>
                    <td className="px-3 py-2.5 text-outline text-[11px]">
                      {fmtDate(c.started_at)}
                    </td>
                    <td className="px-3 py-2.5 text-on-surface font-sans">
                      {c.stone_names || "—"}
                    </td>
                    <td className="px-3 py-2.5 text-end text-on-surface">
                      {fmt(c.area_m2, 2)}
                    </td>
                    <td className="px-3 py-2.5 text-end text-secondary">
                      {money(c.wire_cost, 2)}
                    </td>
                    <td className="px-3 py-2.5 text-end text-primary">
                      {money(c.power_cost, 2)}
                    </td>
                    <td className="px-3 py-2.5 text-end text-outline">
                      {money(labourPlusDepr, 2)}
                    </td>
                    <td className="px-3 py-2.5 text-end text-on-surface font-bold">
                      {money(c.total_cost, 2)}
                    </td>
                    <td className="px-3 py-2.5 text-end text-on-surface font-semibold">
                      {money(c.cost_per_m2, 2)}
                    </td>
                    <td className="px-3 py-2.5 text-end font-bold text-tertiary">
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
