"use client";

import { useState } from "react";
import Link from "next/link";
import type {
  DailyKpiRow,
  OperationCostKpiRow,
  OperatorKpiRow,
  RollerGrooveKpiRow,
  StoneKpiRow,
  WireKpiRow,
} from "@/lib/kpi";
import { fmt, fmtInt } from "@/lib/kpi";
import {
  EnergyTrendChart,
  StoneSpeedChart,
  WireEfficiencyChart,
} from "./AnalyticsCharts";
import MaadiLogo from "@/app/components/MaadiLogo";

export default function DashboardAnalyticsSuite({
  stones,
  wires,
  dailyKpis,
  operators,
  costs,
  grooves,
}: {
  stones: StoneKpiRow[];
  wires: WireKpiRow[];
  dailyKpis: DailyKpiRow[];
  operators: OperatorKpiRow[];
  costs: OperationCostKpiRow[];
  grooves: RollerGrooveKpiRow[];
}) {
  const [activeTab, setActiveTab] = useState<
    "stones" | "wires" | "energy" | "operators"
  >("stones");

  // Costing & Margin summary across filtered operations
  const totalRevenue = costs.reduce(
    (acc, c) => acc + (c.estimated_revenue ?? 0),
    0
  );
  const totalWireCost = costs.reduce((acc, c) => acc + (c.wire_cost ?? 0), 0);
  const totalPowerCost = costs.reduce((acc, c) => acc + (c.power_cost ?? 0), 0);
  const totalLabourCost = costs.reduce(
    (acc, c) => acc + (c.labour_cost ?? 0),
    0
  );
  const totalDepCost = costs.reduce(
    (acc, c) => acc + (c.depreciation_cost ?? 0),
    0
  );
  const totalCost =
    totalWireCost + totalPowerCost + totalLabourCost + totalDepCost;
  const totalCostArea = costs.reduce((acc, c) => acc + (c.area_m2 ?? 0), 0);
  const avgCostPerM2 = totalCostArea > 0 ? totalCost / totalCostArea : null;
  const grossMarginPct =
    totalRevenue > 0 ? ((totalRevenue - totalCost) / totalRevenue) * 100 : null;

  const totalStoneArea = stones.reduce(
    (acc, s) => acc + (s.total_area_m2 ?? 0),
    0
  );

  const wireChartData = wires
    .filter((w) => (w.total_area_m2 ?? 0) > 0)
    .slice(0, 10)
    .map((w) => ({
      serial: w.wire_serial ?? "—",
      area_m2: Number((w.total_area_m2 ?? 0).toFixed(1)),
      line_per_m2: Number((w.line_per_m2 ?? 0).toFixed(2)),
    }));

  const stoneChartData = stones
    .filter((s) => (s.total_area_m2 ?? 0) > 0)
    .slice(0, 10)
    .map((s) => ({
      stone: s.stone_name ?? "—",
      speed_m2_h: Number((s.speed_m2_h ?? 0).toFixed(2)),
      line_per_m2: Number((s.line_per_m2 ?? 0).toFixed(2)),
    }));

  const energyChartData = [...dailyKpis]
    .filter((d) => d.cut_date !== null)
    .slice(0, 14)
    .reverse()
    .map((d) => ({
      date: d.cut_date ?? "",
      power_kwh: Number((d.power_used_kwh ?? 0).toFixed(1)),
      area_m2: Number((d.total_area_m2 ?? 0).toFixed(1)),
    }));

  return (
    <section className="space-y-space-md">
      {/* 1. Financial & Costing Summary Strip */}
      <div className="bg-surface-container rounded-xl p-space-md border border-outline-variant/60 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="material-symbols-outlined text-secondary text-[18px]">
              request_quote
            </span>
            <h2 className="font-headline-sm text-sm uppercase tracking-wider font-semibold text-on-surface">
              Financial &amp; Costing Snapshot (`operation_cost_kpis`)
            </h2>
            <MaadiLogo variant="section" sectionLabel="COSTING" className="hidden sm:inline-flex" />
          </div>
          <Link
            href="/dashboard/costing"
            className="font-mono text-xs text-secondary hover:underline"
          >
            Full Costing Ledger →
          </Link>
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-5 gap-3 font-mono text-xs">
          <div className="bg-surface-container-lowest p-3 rounded-lg border border-outline-variant/40">
            <span className="text-[10px] uppercase text-outline block">
              Est. Revenue
            </span>
            <span className="text-lg font-bold text-tertiary mt-0.5 block">
              {costs.length > 0 ? `$${fmt(totalRevenue, 0)}` : "—"}
            </span>
          </div>
          <div className="bg-surface-container-lowest p-3 rounded-lg border border-outline-variant/40">
            <span className="text-[10px] uppercase text-outline block">
              Total Production Cost
            </span>
            <span className="text-lg font-bold text-on-surface mt-0.5 block">
              {costs.length > 0 ? `$${fmt(totalCost, 0)}` : "—"}
            </span>
            <span className="text-[10px] text-outline">
              Wire ${fmt(totalWireCost, 0)} • Power ${fmt(totalPowerCost, 0)}
            </span>
          </div>
          <div className="bg-surface-container-lowest p-3 rounded-lg border border-outline-variant/40">
            <span className="text-[10px] uppercase text-outline block">
              Avg Cost / m²
            </span>
            <span className="text-lg font-bold text-secondary mt-0.5 block">
              {avgCostPerM2 !== null ? `$${fmt(avgCostPerM2, 2)}/m²` : "—"}
            </span>
          </div>
          <div className="bg-surface-container-lowest p-3 rounded-lg border border-outline-variant/40">
            <span className="text-[10px] uppercase text-outline block">
              Gross Margin
            </span>
            <span
              className={`text-lg font-bold mt-0.5 block ${
                grossMarginPct !== null && grossMarginPct >= 0
                  ? "text-tertiary"
                  : "text-error"
              }`}
            >
              {grossMarginPct !== null ? `${fmt(grossMarginPct, 1)}%` : "—"}
            </span>
          </div>
          <div className="bg-surface-container-lowest p-3 rounded-lg border border-outline-variant/40 col-span-2 lg:col-span-1">
            <span className="text-[10px] uppercase text-outline block">
              Labour + Depreciation
            </span>
            <span className="text-lg font-bold text-on-surface mt-0.5 block">
              {costs.length > 0
                ? `$${fmt(totalLabourCost + totalDepCost, 0)}`
                : "—"}
            </span>
          </div>
        </div>
      </div>

      {/* 2. Tabbed Factory Intelligence Suite */}
      <div className="bg-surface-container rounded-xl p-space-md border border-outline-variant/60 space-y-space-md">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-outline-variant/40 pb-3">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="material-symbols-outlined text-secondary text-[18px]">
              analytics
            </span>
            <h2 className="font-headline-sm text-sm uppercase tracking-wider font-semibold text-on-surface">
              Factory Performance &amp; Yield Analytics
            </h2>
            <MaadiLogo variant="section" sectionLabel="INTELLIGENCE" className="hidden sm:inline-flex" />
          </div>

          <div className="flex flex-wrap items-center gap-1.5 bg-surface-container-low p-1 rounded-lg border border-outline-variant/50 font-label-sm text-xs">
            {[
              { id: "stones" as const, label: "Stones & Mix" },
              { id: "wires" as const, label: "Wires & Wear" },
              { id: "energy" as const, label: "Energy & Power" },
              { id: "operators" as const, label: "Operators & Grooves" },
            ].map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setActiveTab(t.id)}
                className={`px-3 py-1 rounded font-semibold uppercase transition-colors ${
                  activeTab === t.id
                    ? "bg-secondary text-on-secondary"
                    : "text-outline hover:text-on-surface"
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>
        </div>

        {/* Tab 1: Stones & Mix */}
        {activeTab === "stones" && (
          <div className="grid grid-cols-1 xl:grid-cols-12 gap-space-md">
            <div className="xl:col-span-7">
              <StoneSpeedChart data={stoneChartData} />
            </div>
            <div className="xl:col-span-5 bg-surface-container-lowest rounded-xl p-space-md border border-outline-variant/50 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="font-headline-sm text-sm font-semibold text-on-surface">
                  Marble Production Mix (`stone_kpis`)
                </h3>
                <Link
                  href="/dashboard/stones"
                  className="font-mono text-[11px] text-secondary hover:underline"
                >
                  All Stones →
                </Link>
              </div>
              <div className="space-y-2.5 max-h-60 overflow-y-auto pr-1">
                {stones.slice(0, 8).map((s) => {
                  const sharePct =
                    totalStoneArea > 0 && s.total_area_m2
                      ? (s.total_area_m2 / totalStoneArea) * 100
                      : 0;
                  return (
                    <div key={s.stone_name} className="space-y-1 text-xs">
                      <div className="flex items-center justify-between font-mono">
                        <span className="font-sans font-semibold text-on-surface">
                          {s.stone_name}
                        </span>
                        <span className="text-secondary">
                          {fmt(s.total_area_m2, 1, "m²")} ({sharePct.toFixed(1)}%)
                        </span>
                      </div>
                      <div className="h-1.5 w-full bg-surface-container rounded-full overflow-hidden">
                        <div
                          className="h-full bg-secondary rounded-full"
                          style={{ width: `${Math.min(100, sharePct)}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
                {stones.length === 0 && (
                  <p className="text-outline text-xs py-4 text-center">
                    No stone production data yet.
                  </p>
                )}
              </div>
            </div>
          </div>
        )}

        {/* Tab 2: Wires & Wear */}
        {activeTab === "wires" && (
          <div className="grid grid-cols-1 xl:grid-cols-12 gap-space-md">
            <div className="xl:col-span-7">
              <WireEfficiencyChart data={wireChartData} />
            </div>
            <div className="xl:col-span-5 bg-surface-container-lowest rounded-xl p-space-md border border-outline-variant/50 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="font-headline-sm text-sm font-semibold text-on-surface">
                  Diamond Bead Wear Watchlist (`wire_kpis`)
                </h3>
                <Link
                  href="/dashboard/wires"
                  className="font-mono text-[11px] text-secondary hover:underline"
                >
                  All Wires →
                </Link>
              </div>
              <div className="space-y-2 max-h-60 overflow-y-auto pr-1 font-mono text-xs">
                {wires.slice(0, 8).map((w) => {
                  const est = w.estimated_bead_diameter_mm ?? 7.3;
                  const min = w.bead_diameter_min_mm ?? 5.5;
                  const nearEnd = est <= min + 0.4;
                  return (
                    <div
                      key={w.wire_id}
                      className="flex items-center justify-between p-2 rounded bg-surface-container-low border border-outline-variant/30"
                    >
                      <div>
                        <span className="font-bold text-on-surface">
                          {w.wire_serial}
                        </span>
                        <span className="text-[10px] text-outline block">
                          {fmtInt(w.operations_count)} ops •{" "}
                          {fmt(w.total_area_m2, 1, "m²")}
                        </span>
                      </div>
                      <div className="text-right">
                        <span
                          className={`font-bold ${
                            nearEnd ? "text-warning" : "text-tertiary"
                          }`}
                        >
                          Ø {fmt(est, 2, "mm")}
                        </span>
                        <span className="text-[10px] text-outline block">
                          {fmt(w.line_per_m2, 2, "m/m²")}
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        )}

        {/* Tab 3: Energy & Power */}
        {activeTab === "energy" && (
          <div className="space-y-3">
            <EnergyTrendChart data={energyChartData} />
            <div className="flex justify-end">
              <Link
                href="/dashboard/energy"
                className="font-mono text-xs text-secondary hover:underline"
              >
                Open Detailed Energy &amp; Meter Audit →
              </Link>
            </div>
          </div>
        )}

        {/* Tab 4: Operators & Roller Grooves */}
        {activeTab === "operators" && (
          <div className="grid grid-cols-1 xl:grid-cols-12 gap-space-md">
            <div className="xl:col-span-7 bg-surface-container-lowest rounded-xl p-space-md border border-outline-variant/50 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="font-headline-sm text-sm font-semibold text-on-surface">
                  Operator Output Leaderboard (`operator_kpis`)
                </h3>
                <Link
                  href="/dashboard/operators"
                  className="font-mono text-[11px] text-secondary hover:underline"
                >
                  All Operators →
                </Link>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left font-mono text-xs">
                  <thead>
                    <tr className="text-outline uppercase text-[10px] border-b border-outline-variant/40">
                      <th className="py-1.5">Operator</th>
                      <th className="py-1.5 text-right">Ops</th>
                      <th className="py-1.5 text-right">Area (m²)</th>
                      <th className="py-1.5 text-right">Rate (m²/h)</th>
                      <th className="py-1.5 text-right">Avg Gap (h)</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-outline-variant/20">
                    {operators.slice(0, 8).map((op) => (
                      <tr key={op.operator_name}>
                        <td className="py-2 font-sans font-semibold text-on-surface">
                          {op.operator_name}
                        </td>
                        <td className="py-2 text-right">
                          {fmtInt(op.operations_count)}
                        </td>
                        <td className="py-2 text-right text-secondary font-bold">
                          {fmt(op.total_area_m2, 1)}
                        </td>
                        <td className="py-2 text-right text-tertiary">
                          {fmt(op.avg_rate_m2_h, 2)}
                        </td>
                        <td className="py-2 text-right text-outline">
                          {fmt(op.avg_downtime_before_h, 1)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="xl:col-span-5 bg-surface-container-lowest rounded-xl p-space-md border border-outline-variant/50 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="font-headline-sm text-sm font-semibold text-on-surface">
                  Roller Groove Sets Wear (`roller_groove_kpis`)
                </h3>
                <Link
                  href="/dashboard/settings"
                  className="font-mono text-[11px] text-secondary hover:underline"
                >
                  Manage Grooves →
                </Link>
              </div>
              <div className="space-y-3 font-mono text-xs">
                {grooves.map((g) => {
                  const uses = g.current_uses ?? 0;
                  const max = g.max_uses ?? 100;
                  const pct = max > 0 ? Math.min(100, (uses / max) * 100) : 0;
                  return (
                    <div key={g.groove_set} className="space-y-1">
                      <div className="flex items-center justify-between">
                        <span className="text-on-surface font-semibold">
                          Groove Set #{g.groove_set} ({g.status})
                        </span>
                        <span
                          className={
                            pct >= 85 ? "text-warning font-bold" : "text-outline"
                          }
                        >
                          {uses} / {max} uses ({pct.toFixed(0)}%)
                        </span>
                      </div>
                      <div className="h-2 w-full bg-surface-container rounded-full overflow-hidden">
                        <div
                          className={`h-full rounded-full ${
                            pct >= 85 ? "bg-amber-400" : "bg-tertiary"
                          }`}
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
