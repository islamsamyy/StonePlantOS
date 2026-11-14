"use client";

import type { PowerKpiData } from "../types";

interface PowerIntensityMetricsProps {
  data?: Partial<PowerKpiData>;
}

export default function PowerIntensityMetrics({ data }: PowerIntensityMetricsProps) {
  const kpi: PowerKpiData = {
    fleetLoadKw: data?.fleetLoadKw ?? 486.2,
    demandCapKw: data?.demandCapKw ?? 720,
    loadPct: data?.loadPct ?? 67.5,
    deltaKw: data?.deltaKw ?? -18.4,
    sawsDrawing: data?.sawsDrawing ?? "5/6 Saws Drawing",
    secKwhM2: data?.secKwhM2 ?? 18.42,
    secTargetKwhM2: data?.secTargetKwhM2 ?? 17.5,
    secVariancePct: data?.secVariancePct ?? 5.2,
    secStoneNote: data?.secStoneNote ?? "Black Spanish H:10",
    secCutAreaM2: data?.secCutAreaM2 ?? 428,
    powerFactor: data?.powerFactor ?? 0.94,
    powerFactorStatus: data?.powerFactorStatus ?? "LAGGING",
    capBankStep: data?.capBankStep ?? "Step 4/6 (250 kVAR)",
    thdPct: data?.thdPct ?? 2.6,
    shiftCostUsd: data?.shiftCostUsd ?? 1842.6,
    shiftEnergyMwh: data?.shiftEnergyMwh ?? 31.48,
    touStatus: data?.touStatus ?? "TOU MID-PEAK",
    touBreakdown: {
      offPeakPct: data?.touBreakdown?.offPeakPct ?? 42,
      offPeakRate: data?.touBreakdown?.offPeakRate ?? 0.048,
      midPeakPct: data?.touBreakdown?.midPeakPct ?? 38,
      midPeakRate: data?.touBreakdown?.midPeakRate ?? 0.082,
      onPeakPct: data?.touBreakdown?.onPeakPct ?? 20,
      onPeakRate: data?.touBreakdown?.onPeakRate ?? 0.145,
    },
  };

  return (
    <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-gutter-lg font-mono">
      {/* KPI 1: Active Load */}
      <div className="bg-surface-container border border-outline-variant rounded p-space-md relative overflow-hidden flex flex-col justify-between group hover:border-secondary/40 transition-colors">
        <div className="flex items-start justify-between">
          <div>
            <div className="font-label-sm text-[10px] tracking-wider uppercase text-outline">
              TOTAL ACTIVE FLEET LOAD
            </div>
            <div className="flex items-baseline gap-2 mt-1">
              <span className="font-data-display text-data-display text-primary font-bold tabular-nums">
                {kpi.fleetLoadKw.toFixed(1)}
              </span>
              <span className="font-data-metric text-on-surface-variant text-[13px]">
                kW
              </span>
            </div>
          </div>
          <div className="flex flex-col items-end">
            <span className="px-1.5 py-0.5 rounded text-[10px] font-label-sm font-bold bg-tertiary/10 text-tertiary border border-tertiary/30">
              {kpi.loadPct.toFixed(1)}% LOAD
            </span>
            <span className="font-label-sm text-[9px] text-outline mt-1 font-data-metric tabular-nums">
              CAP {kpi.demandCapKw} kW
            </span>
          </div>
        </div>
        <div className="mt-3 flex items-center justify-between text-[11px] font-data-metric border-t border-surface-variant/70 pt-2">
          <div className="flex items-center gap-1">
            <span className="text-tertiary flex items-center tabular-nums">
              <span className="material-symbols-outlined text-[14px]">arrow_downward</span>
              {kpi.deltaKw > 0 ? `+${kpi.deltaKw.toFixed(1)}` : `${kpi.deltaKw.toFixed(1)}`} kW
            </span>
            <span className="text-outline">vs 1h avg</span>
          </div>
          <div className="text-outline truncate">{kpi.sawsDrawing}</div>
        </div>
        {/* Micro Sparkline Progress */}
        <div className="absolute bottom-0 left-0 right-0 h-1.5 bg-surface-container-highest overflow-hidden">
          <div
            className="h-full bg-secondary transition-all duration-500"
            style={{ width: `${Math.min(100, kpi.loadPct)}%` }}
          />
        </div>
      </div>

      {/* KPI 2: Specific Energy Consumption (SEC) */}
      <div className="bg-surface-container border border-outline-variant rounded p-space-md relative overflow-hidden flex flex-col justify-between group hover:border-error/40 transition-colors">
        <div className="flex items-start justify-between">
          <div>
            <div className="font-label-sm text-[10px] tracking-wider uppercase text-outline">
              SPECIFIC ENERGY (SEC)
            </div>
            <div className="flex items-baseline gap-2 mt-1">
              <span className="font-data-display text-data-display text-on-surface font-bold tabular-nums">
                {kpi.secKwhM2.toFixed(2)}
              </span>
              <span className="font-data-metric text-on-surface-variant text-[13px]">
                kWh / m²
              </span>
            </div>
          </div>
          <div className="flex flex-col items-end">
            <span className="px-1.5 py-0.5 rounded text-[10px] font-label-sm font-bold bg-error/15 text-error border border-error/30 tabular-nums">
              +{kpi.secVariancePct.toFixed(1)}% OVER
            </span>
            <span className="font-label-sm text-[9px] text-outline mt-1 font-data-metric tabular-nums">
              TGT ≤ {kpi.secTargetKwhM2.toFixed(2)}
            </span>
          </div>
        </div>
        <div className="mt-3 flex items-center justify-between text-[11px] font-data-metric border-t border-surface-variant/70 pt-2">
          <span className="text-outline truncate">
            Heavy density blocks: <strong className="text-on-surface">{kpi.secStoneNote}</strong>
          </span>
          <span className="text-secondary tabular-nums">{kpi.secCutAreaM2} m² cut</span>
        </div>
        <div className="absolute bottom-0 left-0 right-0 h-1.5 bg-surface-container-highest overflow-hidden">
          <div
            className="h-full bg-error transition-all duration-500"
            style={{ width: "78%" }}
          />
        </div>
      </div>

      {/* KPI 3: Power Factor cos φ */}
      <div className="bg-surface-container border border-outline-variant rounded p-space-md relative overflow-hidden flex flex-col justify-between group hover:border-tertiary/40 transition-colors">
        <div className="flex items-start justify-between">
          <div>
            <div className="font-label-sm text-[10px] tracking-wider uppercase text-outline">
              PLANT POWER FACTOR (cos φ)
            </div>
            <div className="flex items-baseline gap-2 mt-1">
              <span className="font-data-display text-data-display text-tertiary font-bold tabular-nums">
                {kpi.powerFactor.toFixed(2)}
              </span>
              <span className="font-data-metric text-on-surface-variant text-[13px]">
                {kpi.powerFactorStatus}
              </span>
            </div>
          </div>
          <div className="flex flex-col items-end">
            <span className="px-1.5 py-0.5 rounded text-[10px] font-label-sm font-bold bg-tertiary/10 text-tertiary border border-tertiary/30">
              NO PENALTY
            </span>
            <span className="font-label-sm text-[9px] text-outline mt-1 font-data-metric tabular-nums">
              REQ &gt; 0.92
            </span>
          </div>
        </div>
        <div className="mt-3 flex items-center justify-between text-[11px] font-data-metric border-t border-surface-variant/70 pt-2">
          <span className="text-outline">
            Active Cap Bank: <strong className="text-tertiary">{kpi.capBankStep}</strong>
          </span>
          <span className="text-outline tabular-nums">THD {kpi.thdPct.toFixed(1)}%</span>
        </div>
        <div className="absolute bottom-0 left-0 right-0 h-1.5 bg-surface-container-highest overflow-hidden">
          <div
            className="h-full bg-tertiary transition-all duration-500"
            style={{ width: `${Math.min(100, kpi.powerFactor * 100)}%` }}
          />
        </div>
      </div>

      {/* KPI 4: Shift Energy Cost & TOU */}
      <div className="bg-surface-container border border-outline-variant rounded p-space-md relative overflow-hidden flex flex-col justify-between group hover:border-primary/40 transition-colors">
        <div className="flex items-start justify-between">
          <div>
            <div className="font-label-sm text-[10px] tracking-wider uppercase text-outline">
              SHIFT ENERGY COST / DRAW
            </div>
            <div className="flex items-baseline gap-2 mt-1">
              <span className="font-data-display text-data-display text-on-surface font-bold tabular-nums">
                ${kpi.shiftCostUsd.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
              </span>
              <span className="font-data-metric text-on-surface-variant text-[11px] tabular-nums">
                {kpi.shiftEnergyMwh.toFixed(2)} MWh
              </span>
            </div>
          </div>
          <div className="flex flex-col items-end">
            <span className="px-1.5 py-0.5 rounded text-[10px] font-label-sm font-bold bg-surface-container-high text-secondary border border-outline-variant font-data-metric">
              {kpi.touStatus}
            </span>
            <span className="font-label-sm text-[9px] text-outline mt-1 font-data-metric">
              T-OCT-24
            </span>
          </div>
        </div>
        <div className="mt-3 grid grid-cols-3 gap-1 text-[10px] font-data-metric border-t border-surface-variant/70 pt-2 text-center">
          <div className="bg-surface-container-lowest py-0.5 rounded">
            <span className="text-outline block text-[9px]">OFF ({kpi.touBreakdown.offPeakPct}%)</span>
            <span className="text-tertiary tabular-nums">${kpi.touBreakdown.offPeakRate.toFixed(3)}</span>
          </div>
          <div className="bg-surface-container-lowest py-0.5 rounded">
            <span className="text-outline block text-[9px]">MID ({kpi.touBreakdown.midPeakPct}%)</span>
            <span className="text-primary tabular-nums">${kpi.touBreakdown.midPeakRate.toFixed(3)}</span>
          </div>
          <div className="bg-surface-container-lowest py-0.5 rounded">
            <span className="text-outline block text-[9px]">ON ({kpi.touBreakdown.onPeakPct}%)</span>
            <span className="text-error font-semibold tabular-nums">${kpi.touBreakdown.onPeakRate.toFixed(3)}</span>
          </div>
        </div>
      </div>
    </div>
  );
}
