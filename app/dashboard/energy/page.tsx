import Link from "next/link";
import { createUserServerClient } from "@/lib/supabase/server";
import { fmt, fmtInt, fmtDate, type OperationKpiRow } from "@/lib/kpi";
import { formatMoney } from "@/lib/platform-config";
import { getPlatformConfig } from "@/lib/platform-config-server";
import {
  filterRowsByGlobalParams,
  parseGlobalFilters,
  type GlobalFilterParams,
} from "@/lib/filters";
import { PageHeroBanner } from "../components/PageHeroBanner";
import { getDashboardLocale } from "@/lib/i18n/server";
import { createL } from "@/lib/i18n";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Energy & Power Analytics | WireCut OS",
  description:
    "Cumulative electricity meter readings, kWh per operation, kWh/m² intensity, and meter-reset audit checks",
};

export default async function EnergyAnalyticsPage({
  searchParams,
}: {
  searchParams: Promise<GlobalFilterParams>;
}) {
  const [rawParams, supabase, locale] = await Promise.all([
    searchParams,
    createUserServerClient(),
    getDashboardLocale(),
  ]);
  const l = createL(locale);
  const filters = parseGlobalFilters(rawParams);

  const [opsRes, tariffRes, platformConfig] = await Promise.all([
    supabase
      .from("operation_kpis")
      .select("*")
      .order("operation_id", { ascending: false }),
    supabase
      .from("cost_inputs")
      .select("electricity_price_per_kwh")
      .is("stone_id", null)
      .maybeSingle(),
    getPlatformConfig(),
  ]);

  const { filtered: ops } = filterRowsByGlobalParams(
    (opsRes.data ?? []) as OperationKpiRow[],
    filters,
    {
      getDate: (o) => o.started_at,
      getMachine: (o) => o.machine_code,
      getSearchText: (o) =>
        `${o.operation_id ?? ""} ${o.stone_names ?? ""} ${o.wire_serial ?? ""}`,
    }
  );
  const loc = platformConfig.localization_config;
  const tariffPerKwh =
    tariffRes.data?.electricity_price_per_kwh ??
    platformConfig.erp_config.default_electricity_price_per_kwh;

  const opsWithMeter = ops.filter((o) => o.power_before !== null);
  const validEnergyOps = ops.filter(
    (o) =>
      o.power_used_kwh !== null &&
      o.power_used_kwh > 0 &&
      !o.power_meter_reset
  );
  const meterResetOps = ops.filter((o) => o.power_meter_reset === true);

  const totalKwh = validEnergyOps.reduce(
    (acc, o) => acc + (o.power_used_kwh ?? 0),
    0
  );
  const totalAreaWithPower = validEnergyOps.reduce(
    (acc, o) => acc + (o.area_m2 ?? 0),
    0
  );
  const meanKwhPerM2 =
    totalKwh > 0 && totalAreaWithPower > 0
      ? totalKwh / totalAreaWithPower
      : null;

  const estimatedTotalCostUsd =
    totalKwh > 0 ? totalKwh * tariffPerKwh : null;

  return (
    <main className="relative bg-surface min-h-[calc(100vh-3.5rem)] text-on-surface">
      <div className="p-space-lg space-y-space-lg max-w-[1720px] mx-auto w-full">
        {/* Header Banner */}
        <PageHeroBanner
          icon="bolt"
          sectionTag={l("ANALYTICS", "التحليلات")}
          title={l("Energy & Power Meter Analytics", "تحليلات الطاقة وعداد الكهرباء")}
          badge={
            <span className="px-2 py-0.5 rounded-full bg-secondary/15 text-secondary font-label-sm text-[10px] tracking-wider uppercase font-bold">
              {opsWithMeter.length} {l("METERED OPERATIONS", "عملية بقراءة عداد")}
            </span>
          }
          description={
            <>
              {l("Cumulative", "قراءات تراكمية لـ")}{" "}
              <code className="font-mono">power_before</code>{" "}
              {l(
                "diffs (LEAD(power_before) - power_before), kWh per m², and Rule 5 meter-reset detection from",
                "(فروق العداد)، وكثافة الاستهلاك kWh/m²، ورصد إعادة ضبط العداد من"
              )}{" "}
              <code className="font-mono">operation_kpis</code>.
            </>
          }
          actions={
            <>
              <a
                href="/api/export?dataset=operations"
                className="px-space-sm py-1.5 rounded-lg bg-surface-container hover:bg-surface-container-high text-on-surface font-label-sm text-label-sm uppercase flex items-center gap-1.5 border border-outline-variant/60 transition-colors"
              >
                <span className="material-symbols-outlined text-[15px]">
                  file_download
                </span>
                {l("Export Operations Energy CSV", "تصدير طاقة العمليات CSV")}
              </a>
              <Link
                href="/dashboard/costing"
                className="px-space-sm py-1.5 rounded-lg bg-secondary text-on-secondary font-label-sm text-label-sm uppercase font-semibold flex items-center gap-1.5 hover:bg-secondary-fixed transition-colors"
              >
                <span className="material-symbols-outlined text-[15px]">
                  payments
                </span>
                {l("Tariff Rate", "تعرفة الكهرباء")} ({formatMoney(tariffPerKwh, loc, { decimals: 3 })}/kWh)
              </Link>
            </>
          }
        />

        {/* KPI Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-space-sm font-mono">
          <div className="bg-surface-container rounded-lg p-space-md border border-outline-variant/60">
            <span className="font-label-sm text-[10px] uppercase text-outline">
              {l("Total Verified Energy Used", "إجمالي الطاقة المستهلكة الموثّقة")}
            </span>
            <div className="font-data-display text-data-display text-secondary font-bold mt-1">
              {fmt(totalKwh > 0 ? totalKwh : null, 1, "kWh")}
            </div>
            <span className="text-[11px] text-outline mt-1 block">
              {l(
                `Across ${validEnergyOps.length} monotonic meter intervals`,
                `عبر ${validEnergyOps.length} فترة عداد منتظمة`
              )}
            </span>
          </div>

          <div className="bg-surface-container rounded-lg p-space-md border border-outline-variant/60">
            <span className="font-label-sm text-[10px] uppercase text-outline">
              {l("Specific Energy Intensity", "كثافة الطاقة النوعية")}
            </span>
            <div className="font-data-display text-data-display text-tertiary font-bold mt-1">
              {fmt(meanKwhPerM2, 2, "kWh/m²")}
            </div>
            <span className="text-[11px] text-outline mt-1 block">
              {l("Over", "على مساحة")} {fmt(totalAreaWithPower > 0 ? totalAreaWithPower : null, 1, "m²")}{" "}
              {l("sawn", "مقصوصة")}
            </span>
          </div>

          <div className="bg-surface-container rounded-lg p-space-md border border-outline-variant/60">
            <span className="font-label-sm text-[10px] uppercase text-outline">
              {l("Estimated Energy Cost", "التكلفة التقديرية للكهرباء")}
            </span>
            <div className="font-data-display text-data-display text-on-surface font-bold mt-1">
              {formatMoney(estimatedTotalCostUsd, loc, { decimals: 2 })}
            </div>
            <span className="text-[11px] text-outline mt-1 block">
              {l("At configured", "بتعرفة")} {formatMoney(tariffPerKwh, loc, { decimals: 3 })}/kWh{" "}
              {l("tariff", "المضبوطة")}
            </span>
          </div>

          <div className="bg-surface-container rounded-lg p-space-md border border-warning/40">
            <span className="font-label-sm text-[10px] uppercase text-warning">
              {l("Meter Reset / Decrement Flags", "تنبيهات إعادة ضبط / تراجع العداد")}
            </span>
            <div className="font-data-display text-data-display text-warning font-bold mt-1">
              {fmtInt(meterResetOps.length)}
            </div>
            <span className="text-[11px] text-outline mt-1 block">
              {l(
                "Excluded from kWh averages per meter monotonicity rule",
                "مستبعدة من متوسطات kWh وفق قاعدة تزايد قراءة العداد"
              )}
            </span>
          </div>
        </div>

        {/* Meter Reset Warnings */}
        {meterResetOps.length > 0 && (
          <div className="bg-warning/10 border border-warning/30 rounded-xl p-space-md space-y-2">
            <div className="flex items-center justify-between flex-wrap gap-2">
              <div className="flex items-center gap-2 text-warning font-semibold text-body-sm">
                <span className="material-symbols-outlined text-[18px]">
                  warning
                </span>
                <span>
                  {l(
                    `Meter Monotonicity Anomalies Detected (${meterResetOps.length} operations)`,
                    `تم رصد شذوذ في تزايد عداد الكهرباء (${meterResetOps.length} عملية)`
                  )}
                </span>
              </div>
              <Link
                href="/dashboard/data-quality"
                className="font-mono text-xs text-warning underline"
              >
                {l("Inspect in Data Quality Hub →", "فحص في مركز جودة البيانات ←")}
              </Link>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-2 font-mono text-xs">
              {meterResetOps.map((op) => (
                <div
                  key={op.operation_id}
                  className="bg-surface-container rounded p-2.5 border border-warning/30 flex items-center justify-between"
                >
                  <div>
                    <Link
                      href={`/dashboard/operations/${op.operation_id}`}
                      className="text-secondary font-bold hover:underline"
                    >
                      {l(`OP #${op.operation_id}`, `عملية #${op.operation_id}`)}
                    </Link>{" "}
                    <span className="text-outline">({fmtDate(op.started_at)})</span>
                  </div>
                  <div className="text-warning font-semibold">
                    {fmt(op.power_before, 1)} → {fmt(op.next_power_before, 1)}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Energy Ledger Table */}
        <div className="bg-surface-container rounded-xl p-space-md border border-outline-variant/60 space-y-space-md">
          <div className="flex items-center justify-between flex-wrap gap-2">
            <h2 className="font-headline-sm text-headline-sm text-on-surface font-semibold">
              {l("Operation Power Meter & Specific Energy Ledger", "دفتر عداد الكهرباء وكثافة الطاقة للعمليات")} (operation_kpis)
            </h2>
            <span className="font-mono text-[11px] text-outline">
              {l(
                `Showing ${opsWithMeter.length} operations with recorded power_before readings`,
                `عرض ${opsWithMeter.length} عملية بقراءات عداد مسجلة`
              )}
            </span>
          </div>

          <div className="overflow-x-auto rounded-lg bg-surface-container-lowest">
            <table className="w-full text-start border-collapse text-body-sm">
              <thead>
                <tr className="bg-surface-container-low text-outline font-label-sm text-[11px] uppercase tracking-wider h-9">
                  <th className="px-4 py-2">{l("Operation", "العملية")}</th>
                  <th className="px-4 py-2">{l("Start Time", "وقت البدء")}</th>
                  <th className="px-4 py-2">{l("Stone Variety", "نوع الحجر")}</th>
                  <th className="px-4 py-2 text-end">{l("Power Before", "القراءة قبل")}</th>
                  <th className="px-4 py-2 text-end">{l("Next Power Before", "القراءة التالية")}</th>
                  <th className="px-4 py-2 text-end">{l("Power Used (kWh)", "المستهلك (kWh)")}</th>
                  <th className="px-4 py-2 text-end">{l("Area Cut (m²)", "المساحة (m²)")}</th>
                  <th className="px-4 py-2 text-end">{l("Intensity (kWh/m²)", "الكثافة (kWh/m²)")}</th>
                  <th className="px-4 py-2 text-end">{l("Meter Status", "حالة العداد")}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-surface-container-high/40 font-mono text-[12px]">
                {opsWithMeter.length === 0 ? (
                  <tr>
                    <td colSpan={9} className="px-4 py-8 text-center text-outline">
                      {l(
                        "No operations have cumulative power meter readings recorded.",
                        "لا توجد عمليات مسجل لها قراءات عداد كهرباء تراكمي."
                      )}
                    </td>
                  </tr>
                ) : (
                  opsWithMeter.map((op) => (
                    <tr
                      key={op.operation_id}
                      className="hover:bg-surface-container-high/40 transition-colors"
                    >
                      <td className="px-4 py-2.5 text-secondary font-bold">
                        <Link
                          href={`/dashboard/operations/${op.operation_id}`}
                          className="hover:underline"
                        >
                          {l(`OP #${op.operation_id}`, `عملية #${op.operation_id}`)}
                        </Link>
                      </td>
                      <td className="px-4 py-2.5 text-outline text-[11px]">
                        {fmtDate(op.started_at)}
                      </td>
                      <td className="px-4 py-2.5 text-on-surface font-sans">
                        {op.stone_names || "—"}
                      </td>
                      <td className="px-4 py-2.5 text-end text-on-surface">
                        {fmt(op.power_before, 1)}
                      </td>
                      <td className="px-4 py-2.5 text-end text-outline">
                        {fmt(op.next_power_before, 1)}
                      </td>
                      <td className="px-4 py-2.5 text-end text-secondary font-bold">
                        {fmt(op.power_used_kwh, 2)}
                      </td>
                      <td className="px-4 py-2.5 text-end text-on-surface">
                        {fmt(op.area_m2, 2)}
                      </td>
                      <td className="px-4 py-2.5 text-end text-tertiary font-bold">
                        {fmt(op.power_per_m2_kwh, 2)}
                      </td>
                      <td className="px-4 py-2.5 text-end">
                        {op.power_meter_reset ? (
                          <span className="px-2 py-0.5 rounded text-[10px] font-bold text-warning bg-warning/15 border border-warning/30">
                            {l("METER RESET", "إعادة ضبط العداد")}
                          </span>
                        ) : op.power_used_kwh !== null ? (
                          <span className="px-2 py-0.5 rounded text-[10px] font-bold text-tertiary bg-tertiary/10 border border-tertiary/30">
                            {l("MONOTONIC OK", "قراءة سليمة")}
                          </span>
                        ) : (
                          <span className="px-2 py-0.5 rounded text-[10px] font-bold text-outline bg-surface-container-high">
                            {l("FINAL READING", "قراءة أخيرة")}
                          </span>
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
    </main>
  );
}
