"use client";

import { useState } from "react";
import type { StoneEnergyIntensity } from "../types";

const INITIAL_STONES: StoneEnergyIntensity[] = [
  {
    id: "stone-1",
    name: "Black Spanish Granite/Marble",
    mohs: 10,
    secKwhM2: 24.8,
    costPerM2Usd: 2.31,
    barWidthPct: 95,
    barColor: "error",
    mohsColor: "error",
    sawAssignment: "Saw #06 (70 Wires) • High torque drag",
    varianceNote: "+41.7% over baseline",
    varianceHighlight: "error",
  },
  {
    id: "stone-2",
    name: "Spanish Emperador Dark",
    mohs: 10,
    secKwhM2: 22.4,
    costPerM2Usd: 2.08,
    barWidthPct: 86,
    barColor: "secondary",
    mohsColor: "error",
    sawAssignment: "Saw #03 (72 Wires) • High diamond abrasion",
    varianceNote: "+28.0% variance",
    varianceHighlight: "neutral",
  },
  {
    id: "stone-3",
    name: "Botticino Classico (Standard)",
    mohs: 9,
    secKwhM2: 16.9,
    costPerM2Usd: 1.57,
    barWidthPct: 65,
    barColor: "tertiary",
    mohsColor: "secondary",
    sawAssignment: "Saw #01 (60 Wires) • Factory Baseline Ref",
    varianceNote: "-3.4% Efficient",
    varianceHighlight: "tertiary",
  },
  {
    id: "stone-4",
    name: "Volax White Crystalline",
    mohs: 8,
    secKwhM2: 14.1,
    costPerM2Usd: 1.31,
    barWidthPct: 54,
    barColor: "tertiary",
    mohsColor: "tertiary",
    sawAssignment: "Saw #04 (48 Wires) • Fast feed speed",
    varianceNote: "-19.4% Low Drag",
    varianceHighlight: "tertiary",
  },
  {
    id: "stone-5",
    name: "Daino Reale Beige",
    mohs: 8,
    secKwhM2: 13.8,
    costPerM2Usd: 1.28,
    barWidthPct: 52,
    barColor: "tertiary",
    mohsColor: "tertiary",
    sawAssignment: "Saw #04 & #05 benchmark setpoint",
    varianceNote: "Optimal Range",
    varianceHighlight: "tertiary",
  },
];

interface TariffCostBreakdownProps {
  weightedAvgSec?: number;
  benchmarkTarget?: number;
  onSelectStone?: (stone: StoneEnergyIntensity) => void;
}

export default function TariffCostBreakdown({
  weightedAvgSec = 18.42,
  benchmarkTarget = 17.5,
  onSelectStone,
}: TariffCostBreakdownProps) {
  const [selectedMohsFilter, setSelectedMohsFilter] = useState<number | null>(null);

  const filteredStones = selectedMohsFilter
    ? INITIAL_STONES.filter((s) => s.mohs === selectedMohsFilter)
    : INITIAL_STONES;

  return (
    <div className="bg-surface-container border border-outline-variant rounded p-space-md flex flex-col justify-between">
      {/* Header */}
      <div className="border-b border-surface-variant pb-space-sm flex items-center justify-between">
        <div>
          <div className="font-headline-sm text-headline-sm text-on-surface">
            Specific Energy by Stone Hardness
          </div>
          <p className="font-body-sm text-[11px] text-outline mt-0.5">
            Electrical intensity (kWh / m² sawn area) per block lithology
          </p>
        </div>
        <div className="flex items-center gap-1.5">
          {/* Quick Mohs Filter Toggle */}
          <div className="flex items-center bg-surface-container-lowest rounded p-0.5 border border-outline-variant text-[10px] font-mono">
            <button
              type="button"
              onClick={() => setSelectedMohsFilter(null)}
              className={`px-1.5 py-0.5 rounded transition-colors ${
                selectedMohsFilter === null
                  ? "bg-surface-container-high text-primary font-bold"
                  : "text-outline hover:text-on-surface"
              }`}
            >
              ALL
            </button>
            <button
              type="button"
              onClick={() => setSelectedMohsFilter(10)}
              className={`px-1.5 py-0.5 rounded transition-colors ${
                selectedMohsFilter === 10
                  ? "bg-error/20 text-error font-bold"
                  : "text-outline hover:text-on-surface"
              }`}
            >
              M10
            </button>
            <button
              type="button"
              onClick={() => setSelectedMohsFilter(9)}
              className={`px-1.5 py-0.5 rounded transition-colors ${
                selectedMohsFilter === 9
                  ? "bg-secondary/20 text-secondary font-bold"
                  : "text-outline hover:text-on-surface"
              }`}
            >
              M9
            </button>
            <button
              type="button"
              onClick={() => setSelectedMohsFilter(8)}
              className={`px-1.5 py-0.5 rounded transition-colors ${
                selectedMohsFilter === 8
                  ? "bg-tertiary/20 text-tertiary font-bold"
                  : "text-outline hover:text-on-surface"
              }`}
            >
              M8
            </button>
          </div>
          <span className="material-symbols-outlined text-outline text-[18px]">
            pie_chart
          </span>
        </div>
      </div>

      {/* Material Consumption Breakdown Cards */}
      <div className="space-y-space-sm my-space-sm">
        {filteredStones.map((stone) => {
          const mohsBadgeClass =
            stone.mohsColor === "error"
              ? "bg-error/20 text-error border-error/40"
              : stone.mohsColor === "secondary"
              ? "bg-secondary/15 text-secondary border-secondary/40"
              : "bg-tertiary/15 text-tertiary border-tertiary/40";

          const barClass =
            stone.barColor === "error"
              ? "bg-error"
              : stone.barColor === "secondary"
              ? "bg-secondary"
              : "bg-tertiary";

          const varianceClass =
            stone.varianceHighlight === "error"
              ? "text-error font-semibold"
              : stone.varianceHighlight === "tertiary"
              ? "text-tertiary font-semibold"
              : "text-on-surface-variant";

          return (
            <div
              key={stone.id}
              onClick={() => onSelectStone?.(stone)}
              className="bg-surface-container-lowest/80 p-2.5 rounded border border-outline-variant/60 hover:border-secondary/50 transition-colors cursor-pointer group"
            >
              <div className="flex items-center justify-between mb-1.5">
                <div className="flex items-center gap-2">
                  <span
                    className={`px-1.5 py-0.5 rounded text-[9px] font-label-sm uppercase border font-bold ${mohsBadgeClass}`}
                  >
                    MOHS {stone.mohs}
                  </span>
                  <span className="font-body-md text-on-surface font-medium text-[12px] group-hover:text-primary transition-colors">
                    {stone.name}
                  </span>
                </div>
                <div className="text-right font-mono">
                  <span className="font-data-metric text-[12px] font-bold text-on-surface tabular-nums">
                    {stone.secKwhM2.toFixed(1)} kWh/m²
                  </span>
                  <span className="font-data-metric text-[10px] text-outline ml-1 tabular-nums">
                    (${stone.costPerM2Usd.toFixed(2)}/m²)
                  </span>
                </div>
              </div>

              {/* Intensity Bar */}
              <div className="w-full bg-surface-container-high h-2 rounded overflow-hidden">
                <div
                  className={`h-full rounded transition-all duration-500 ${barClass}`}
                  style={{ width: `${stone.barWidthPct}%` }}
                />
              </div>

              {/* Sub-row Notes */}
              <div className="flex justify-between items-center text-[10px] text-outline mt-1 font-data-metric">
                <span className="truncate">{stone.sawAssignment}</span>
                <span className={`shrink-0 ml-2 ${varianceClass}`}>
                  {stone.varianceNote}
                </span>
              </div>
            </div>
          );
        })}
      </div>

      {/* Footer Benchmarks */}
      <div className="pt-2 border-t border-surface-variant text-[11px] font-data-metric flex justify-between text-outline">
        <span>
          Plant Weighted Avg SEC:{" "}
          <strong className="text-primary font-bold tabular-nums">
            {weightedAvgSec.toFixed(2)} kWh/m²
          </strong>
        </span>
        <span className="text-on-surface-variant font-semibold tabular-nums">
          Benchmark: {benchmarkTarget.toFixed(2)} Target
        </span>
      </div>
    </div>
  );
}
