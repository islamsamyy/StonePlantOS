"use client";

import { useState } from "react";

interface KPICardProps {
  label: string;
  value: string;
  unit?: string;
  badgeText: string;
  badgeVariant?: "success" | "secondary" | "neutral" | "warning";
  subLabelLeft: string;
  subValueRight: string;
  progressPercent?: number;
  progressColor?: string;
  splitProgress?: { percentA: number; percentB: number };
  sparklineBars?: number[];
  footerLeft: React.ReactNode;
  footerRight: React.ReactNode;
}

const PRIMARY_KPIS: KPICardProps[] = [
  {
    label: "ACTIVE RUNTIME EFFICIENCY",
    value: "5 / 6",
    unit: "Active",
    badgeText: "+4.2%",
    badgeVariant: "success",
    subLabelLeft: "Capacity Utilization",
    subValueRight: "83.3%",
    progressPercent: 83.3,
    progressColor: "bg-secondary",
    footerLeft: <span>SAW #01, #02, #03, #04, #05</span>,
    footerRight: <span className="text-tertiary">#06 IN SETUP</span>,
  },
  {
    label: "TODAY'S SAWN AREA",
    value: "3,225.40",
    unit: "m²",
    badgeText: "92.1% TGT",
    badgeVariant: "secondary",
    subLabelLeft: "Target: 3,500.00 m²",
    subValueRight: "Δ -274.60 m²",
    splitProgress: { percentA: 52.5, percentB: 39.6 },
    footerLeft: (
      <span>
        Shift A:{" "}
        <strong className="text-on-surface font-data-metric">1,840 m²</strong>
      </span>
    ),
    footerRight: (
      <span>
        Shift B:{" "}
        <strong className="text-on-surface font-data-metric">1,385.4 m²</strong>
      </span>
    ),
  },
  {
    label: "AVG WIRE CONSUMPTION",
    value: "3.92",
    unit: "m/m²",
    badgeText: "OPTIMAL",
    badgeVariant: "success",
    subLabelLeft: "Diamond Wire Wear Index",
    subValueRight: "STD < 4.10",
    sparklineBars: [3, 4, 3.5, 5, 4, 3.2, 2.8, 2.2],
    footerLeft: (
      <span>
        Variance:{" "}
        <strong className="text-tertiary font-data-metric">-0.18 m/m²</strong>
      </span>
    ),
    footerRight: <span>Fleet Avg: 4.02</span>,
  },
  {
    label: "PLANNED VS ACTUAL WIRE CUT",
    value: "12,647",
    unit: "m",
    badgeText: "41.8h REM",
    badgeVariant: "neutral",
    subLabelLeft: "Est. Batch Life Value",
    subValueRight: "$48,220.00",
    progressPercent: 71.4,
    progressColor: "bg-primary-fixed-dim",
    footerLeft: <span>Planned: 17,700 m</span>,
    footerRight: (
      <span>
        Used:{" "}
        <strong className="text-on-surface font-data-metric">71.4%</strong>
      </span>
    ),
  },
];

const SECONDARY_KPIS: KPICardProps[] = [
  {
    label: "AVERAGE CYCLE TIME",
    value: "18h 42m",
    unit: "avg/cut",
    badgeText: "-45m vs TGT",
    badgeVariant: "success",
    subLabelLeft: "Schedule Adherence",
    subValueRight: "96.2%",
    progressPercent: 96.2,
    progressColor: "bg-tertiary",
    footerLeft: <span>Target: 19h 30m</span>,
    footerRight: <span>9 Process Steps</span>,
  },
  {
    label: "DOWNTIME BEFORE CUT",
    value: "42",
    unit: "min",
    badgeText: "STD < 60m",
    badgeVariant: "secondary",
    subLabelLeft: "Setup & Trolley Alignment",
    subValueRight: "Normal",
    progressPercent: 70,
    progressColor: "bg-secondary",
    footerLeft: <span>Prior Gap: 38 min</span>,
    footerRight: <span className="text-tertiary">Zero Splicing Halt</span>,
  },
  {
    label: "SLASHING FACTOR",
    value: "1.18",
    unit: "index",
    badgeText: "OPTIMIZED",
    badgeVariant: "success",
    subLabelLeft: "Downfeed vs Blade Ratio",
    subValueRight: "1.10 - 1.25 STD",
    sparklineBars: [2, 2.5, 3, 3.2, 3.5, 3.1, 2.8, 3.0],
    footerLeft: <span>Feed: 3.8 mm/min</span>,
    footerRight: <span>Blade: 28.5 m/s</span>,
  },
  {
    label: "DIAMOND WIRE COST / M²",
    value: "$14.28",
    unit: "/m²",
    badgeText: "-$1.12",
    badgeVariant: "success",
    subLabelLeft: "Baseline Standard",
    subValueRight: "$15.40 / m²",
    progressPercent: 88,
    progressColor: "bg-tertiary",
    footerLeft: <span>Month Save: $3,612</span>,
    footerRight: <span>31 Wires Tracked</span>,
  },
  {
    label: "ENERGY INTENSITY",
    value: "4.12",
    unit: "kWh/m²",
    badgeText: "-7.8% 30D",
    badgeVariant: "success",
    subLabelLeft: "Power Factor",
    subValueRight: "0.94 PF",
    sparklineBars: [4.5, 4.3, 4.2, 4.1, 4.0, 3.9, 4.1, 4.12],
    footerLeft: <span>Active Load: 248 kW</span>,
    footerRight: <span>Off-Peak 02:00</span>,
  },
  {
    label: "SLAB YIELD RATE",
    value: "96.4%",
    unit: "A-Grade",
    badgeText: "+1.8%",
    badgeVariant: "success",
    subLabelLeft: "Raw Block Recovery",
    subValueRight: "Target ≥ 95%",
    progressPercent: 96.4,
    progressColor: "bg-primary",
    footerLeft: <span>B-Grade: 5.2%</span>,
    footerRight: <span>Scrap: 3.6%</span>,
  },
  {
    label: "SLABS PER STONE",
    value: "64",
    unit: "slabs",
    badgeText: "TGT 60-70",
    badgeVariant: "secondary",
    subLabelLeft: "Kerf Slicing Thickness",
    subValueRight: "@ 20mm",
    progressPercent: 91.4,
    progressColor: "bg-secondary",
    footerLeft: <span>Emperador: 58</span>,
    footerRight: <span>Volax: 70</span>,
  },
  {
    label: "WATER FLOW RATE",
    value: "142",
    unit: "L/min",
    badgeText: "2.4 BAR",
    badgeVariant: "secondary",
    subLabelLeft: "Closed-Loop Slurry Cooling",
    subValueRight: "Optimal",
    sparklineBars: [3, 3.5, 4, 3.8, 4.2, 4.0, 4.1, 4.2],
    footerLeft: <span>Slurry Sed: 98.4%</span>,
    footerRight: <span>Coolant Temp: 22°C</span>,
  },
];

export default function ProductionKPIGrid() {
  const [showAllKPIs, setShowAllKPIs] = useState(false);

  return (
    <div className="space-y-space-md">
      {/* Grid Controls / Header */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <span className="material-symbols-outlined text-[18px] text-secondary">
            speed
          </span>
          <h2 className="font-headline-sm text-headline-sm text-on-surface tracking-tight uppercase">
            Fleet Production Overview
          </h2>
          <span className="font-label-sm text-label-sm bg-surface-container-high px-2 py-0.5 rounded text-outline">
            {showAllKPIs ? "12 METRICS ACTIVE" : "4 PRIMARY TARGETS"}
          </span>
        </div>

        <button
          type="button"
          onClick={() => setShowAllKPIs((prev) => !prev)}
          className="px-2.5 py-1 rounded bg-surface-container-high hover:bg-surface-variant text-on-surface font-label-sm text-label-sm flex items-center gap-1.5 transition-colors"
        >
          <span className="material-symbols-outlined text-[14px] text-secondary">
            {showAllKPIs ? "compress" : "expand"}
          </span>
          <span>{showAllKPIs ? "SHOW 4 PRIMARY" : "EXPAND ALL 12 KPIS"}</span>
        </button>
      </div>

      {/* Primary KPI Stats Row (4 cards) */}
      <section className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-space-md">
        {PRIMARY_KPIS.map((kpi, idx) => (
          <KPICard key={kpi.label + idx} card={kpi} isPrimary />
        ))}
      </section>

      {/* Secondary KPI Grid (8 cards) - Visible when expanded */}
      {showAllKPIs && (
        <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-space-md pt-1 animate-in fade-in duration-200">
          {SECONDARY_KPIS.map((kpi, idx) => (
            <KPICard key={kpi.label + idx} card={kpi} isPrimary={false} />
          ))}
        </section>
      )}
    </div>
  );
}

function KPICard({
  card,
  isPrimary,
}: {
  card: KPICardProps;
  isPrimary: boolean;
}) {
  const badgeClasses =
    card.badgeVariant === "success"
      ? "bg-tertiary/10 text-tertiary border border-tertiary/20"
      : card.badgeVariant === "secondary"
      ? "bg-secondary/10 text-secondary border border-secondary/20"
      : card.badgeVariant === "warning"
      ? "bg-amber-400/10 text-amber-300 border border-amber-400/20"
      : "bg-surface-container-highest text-on-surface-variant border border-outline-variant/60";

  return (
    <div
      className={`bg-surface-container rounded-lg p-space-md flex flex-col justify-between relative overflow-hidden group hover:bg-surface-container-high transition-colors ${
        isPrimary ? "border-t-2 border-t-secondary/40" : "border border-outline-variant/40"
      }`}
    >
      {/* Top Header */}
      <div className="flex items-start justify-between gap-space-sm mb-2">
        <div className="min-w-0">
          <span className="font-label-sm text-label-sm uppercase text-outline tracking-wider block truncate">
            {card.label}
          </span>
          <div className="font-data-display text-data-display text-on-surface mt-1 tracking-tight truncate">
            <span
              className={
                card.unit === "m²"
                  ? "text-secondary font-mono"
                  : card.unit === "m/m²"
                  ? "text-tertiary font-mono"
                  : "font-mono"
              }
            >
              {card.value}
            </span>
            {card.unit && (
              <span className="font-headline-sm text-headline-sm text-outline font-normal ml-1.5">
                {card.unit}
              </span>
            )}
          </div>
        </div>

        <div
          className={`px-2 py-0.5 rounded font-label-sm text-label-sm font-data-metric flex items-center gap-1 shrink-0 ${badgeClasses}`}
        >
          {card.badgeVariant === "success" && (
            <span className="material-symbols-outlined text-[13px]">
              arrow_upward
            </span>
          )}
          {card.badgeText}
        </div>
      </div>

      {/* Middle Progress / Sparklines */}
      <div className="space-y-1.5 mt-2">
        <div className="flex items-center justify-between font-label-sm text-label-sm text-on-surface-variant">
          <span className="truncate">{card.subLabelLeft}</span>
          <span className="font-data-metric text-on-surface shrink-0 ml-1">
            {card.subValueRight}
          </span>
        </div>

        {/* Progress Bar / Split Progress / Mini Sparkline */}
        {card.splitProgress ? (
          <div className="w-full h-1.5 bg-surface-container-lowest rounded-full overflow-hidden flex">
            <div
              className="h-full bg-primary transition-all duration-300"
              style={{ width: `${card.splitProgress.percentA}%` }}
              title="Shift A"
            />
            <div
              className="h-full bg-secondary-container transition-all duration-300"
              style={{ width: `${card.splitProgress.percentB}%` }}
              title="Shift B"
            />
          </div>
        ) : card.progressPercent !== undefined ? (
          <div className="w-full h-1.5 bg-surface-container-lowest rounded-full overflow-hidden flex">
            <div
              className={`h-full ${card.progressColor || "bg-secondary"} transition-all duration-300`}
              style={{ width: `${Math.min(100, card.progressPercent)}%` }}
            />
          </div>
        ) : card.sparklineBars ? (
          <div className="w-full h-5 flex items-end gap-1 pt-1">
            {card.sparklineBars.map((bar, barIdx) => {
              const heightPct = Math.round((bar / 5) * 100);
              const colorClass =
                barIdx >= 5
                  ? "bg-tertiary"
                  : barIdx >= 3
                  ? "bg-secondary"
                  : "bg-surface-variant";
              return (
                <span
                  key={barIdx}
                  className={`flex-1 rounded-xs block ${colorClass}`}
                  style={{ height: `${Math.max(20, heightPct)}%` }}
                />
              );
            })}
          </div>
        ) : null}
      </div>

      {/* Footer Info */}
      <div className="mt-2 pt-2 border-t border-outline-variant/40 flex items-center justify-between font-label-sm text-[10px] text-outline">
        <span className="truncate">{card.footerLeft}</span>
        <span className="shrink-0 ml-1">{card.footerRight}</span>
      </div>
    </div>
  );
}
