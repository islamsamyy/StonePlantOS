import Link from "next/link";
import { createUserServerClient } from "@/lib/supabase/server";
import { fmt, fmtInt, fmtDate, type OperationKpiRow } from "@/lib/kpi";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Energy & Power Analytics | WireCut OS",
  description:
    "Cumulative electricity meter readings, kWh per operation, kWh/m² intensity, and meter-reset audit checks",
};

export default async function EnergyAnalyticsPage() {
  const supabase = await createUserServerClient();

  const [opsRes, tariffRes] = await Promise.all([
    supabase
      .from("operation_kpis")
      .select("*")
      .order("operation_id", { ascending: false }),
    supabase
      .from("cost_inputs")
      .select("electricity_price_per_kwh")
      .is("stone_id", null)
      .maybeSingle(),
  ]);

  const ops = (opsRes.data ?? []) as OperationKpiRow[];
  const tariffPerKwh = tariffRes.data?.electricity_price_per_kwh ?? 0.082;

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
        <div className="bg-surface-container-low rounded-xl p-space-md flex flex-wrap items-center justify-between gap-space-md border border-outline-variant/60">
          <div className="flex items-center gap-space-md min-w-0">
            <div className="w-10 h-10 rounded-lg bg-surface-container-highest flex items-center justify-center shrink-0 text-secondary">
              <span className="material-symbols-outlined text-[24px]">
                bolt
              </span>
            </div>
            <div>
              <div className="flex items-center gap-space-sm flex-wrap">
                <h1 className="font-headline-md text-headline-md text-on-surface tracking-tight font-semibold">
                  Energy &amp; Power Meter Analytics
                </h1>
                <span className="px-2 py-0.5 rounded-full bg-secondary/15 text-secondary font-label-sm text-[10px] tracking-wider uppercase font-bold">
                  {opsWithMeter.length} METERED OPERATIONS
                </span>
              </div>
              <p className="font-body-sm text-body-sm text-outline mt-0.5">
                Cumulative <code className="font-mono">power_before</code> diffs (<code className="font-mono">LEAD(power_before) - power_before</code>), kWh per m², and Rule 5 meter-reset detection from <code className="font-mono">operation_kpis</code>.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-space-sm">
            <a
              href="/api/export?dataset=operations"
              className="px-space-sm py-1.5 rounded bg-surface-container hover:bg-surface-container-high text-on-surface font-label-sm text-label-sm uppercase flex items-center gap-1.5 border border-outline-variant/40 transition-colors"
            >
              <span className="material-symbols-outlined text-[15px]">
                file_download
              </span>
              Export Operations Energy CSV
            </a>
            <Link
              href="/dashboard/costing"
              className="px-space-sm py-1.5 rounded bg-secondary text-on-secondary font-label-sm text-label-sm uppercase font-semibold flex items-center gap-1.5 hover:bg-secondary-fixed transition-colors"
            >
              <span className="material-symbols-outlined text-[15px]">
                payments
              </span>
              Tariff Rate (${fmt(tariffPerKwh, 3)}/kWh)
            </Link>
          </div>
        </div>

        {/* KPI Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-space-sm font-mono">
          <div className="bg-surface-container rounded-lg p-space-md border border-outline-variant/60">
            <span className="font-label-sm text-[10px] uppercase text-outline">
              Total Verified Energy Used
            </span>
            <div className="font-data-display text-data-display text-secondary font-bold mt-1">
              {fmt(totalKwh > 0 ? totalKwh : null, 1, "kWh")}
            </div>
            <span className="text-[11px] text-outline mt-1 block">
              Across {validEnergyOps.length} monotonic meter intervals
            </span>
          </div>

          <div className="bg-surface-container rounded-lg p-space-md border border-outline-variant/60">
            <span className="font-label-sm text-[10px] uppercase text-outline">
              Specific Energy Intensity
            </span>
            <div className="font-data-display text-data-display text-tertiary font-bold mt-1">
              {fmt(meanKwhPerM2, 2, "kWh/m²")}
            </div>
            <span className="text-[11px] text-outline mt-1 block">
              Over {fmt(totalAreaWithPower > 0 ? totalAreaWithPower : null, 1, "m²")} sawn
            </span>
          </div>

          <div className="bg-surface-container rounded-lg p-space-md border border-outline-variant/60">
            <span className="font-label-sm text-[10px] uppercase text-outline">
              Estimated Energy Cost
            </span>
            <div className="font-data-display text-data-display text-on-surface font-bold mt-1">
              {estimatedTotalCostUsd !== null
                ? `$${fmt(estimatedTotalCostUsd, 2)}`
                : "—"}
            </div>
            <span className="text-[11px] text-outline mt-1 block">
              At configured ${fmt(tariffPerKwh, 3)}/kWh tariff
            </span>
          </div>

          <div className="bg-surface-container rounded-lg p-space-md border border-warning/40">
            <span className="font-label-sm text-[10px] uppercase text-warning">
              Meter Reset / Decrement Flags
            </span>
            <div className="font-data-display text-data-display text-warning font-bold mt-1">
              {fmtInt(meterResetOps.length)}
            </div>
            <span className="text-[11px] text-outline mt-1 block">
              Excluded from kWh averages per AGENTS22.md §4 Rule 5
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
                  Meter Monotonicity Anomalies Detected ({meterResetOps.length} operations)
                </span>
              </div>
              <Link
                href="/dashboard/data-quality"
                className="font-mono text-xs text-warning underline"
              >
                Inspect in Data Quality Hub →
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
                      OP #{op.operation_id}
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
              Operation Power Meter &amp; Specific Energy Ledger (operation_kpis)
            </h2>
            <span className="font-mono text-[11px] text-outline">
              Showing {opsWithMeter.length} operations with recorded power_before readings
            </span>
          </div>

          <div className="overflow-x-auto rounded-lg bg-surface-container-lowest">
            <table className="w-full text-left border-collapse text-body-sm">
              <thead>
                <tr className="bg-surface-container-low text-outline font-label-sm text-[11px] uppercase tracking-wider h-9">
                  <th className="px-4 py-2">Operation</th>
                  <th className="px-4 py-2">Start Time</th>
                  <th className="px-4 py-2">Stone Variety</th>
                  <th className="px-4 py-2 text-right">Power Before</th>
                  <th className="px-4 py-2 text-right">Next Power Before</th>
                  <th className="px-4 py-2 text-right">Power Used (kWh)</th>
                  <th className="px-4 py-2 text-right">Area Cut (m²)</th>
                  <th className="px-4 py-2 text-right">Intensity (kWh/m²)</th>
                  <th className="px-4 py-2 text-right">Meter Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-surface-container-high/40 font-mono text-[12px]">
                {opsWithMeter.length === 0 ? (
                  <tr>
                    <td colSpan={9} className="px-4 py-8 text-center text-outline">
                      No operations have cumulative power meter readings recorded.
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
                          OP #{op.operation_id}
                        </Link>
                      </td>
                      <td className="px-4 py-2.5 text-outline text-[11px]">
                        {fmtDate(op.started_at)}
                      </td>
                      <td className="px-4 py-2.5 text-on-surface font-sans">
                        {op.stone_names || "—"}
                      </td>
                      <td className="px-4 py-2.5 text-right text-on-surface">
                        {fmt(op.power_before, 1)}
                      </td>
                      <td className="px-4 py-2.5 text-right text-outline">
                        {fmt(op.next_power_before, 1)}
                      </td>
                      <td className="px-4 py-2.5 text-right text-secondary font-bold">
                        {fmt(op.power_used_kwh, 2)}
                      </td>
                      <td className="px-4 py-2.5 text-right text-on-surface">
                        {fmt(op.area_m2, 2)}
                      </td>
                      <td className="px-4 py-2.5 text-right text-tertiary font-bold">
                        {fmt(op.power_per_m2_kwh, 2)}
                      </td>
                      <td className="px-4 py-2.5 text-right">
                        {op.power_meter_reset ? (
                          <span className="px-2 py-0.5 rounded text-[10px] font-bold text-warning bg-warning/15 border border-warning/30">
                            METER RESET
                          </span>
                        ) : op.power_used_kwh !== null ? (
                          <span className="px-2 py-0.5 rounded text-[10px] font-bold text-tertiary bg-tertiary/10 border border-tertiary/30">
                            MONOTONIC OK
                          </span>
                        ) : (
                          <span className="px-2 py-0.5 rounded text-[10px] font-bold text-outline bg-surface-container-high">
                            FINAL READING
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
