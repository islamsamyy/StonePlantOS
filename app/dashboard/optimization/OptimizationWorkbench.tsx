"use client";

import { useMemo, useState } from "react";
import { fmt, fmtInt } from "@/lib/kpi";
import { formatMoney, type LocalizationConfig } from "@/lib/platform-config";
import { calculateBlockYield, optimizeThicknessMix } from "@/lib/or/yield";
import {
  scheduleProductionJobs,
  simulateCapacityWhatIf,
  type SchedulableJob,
} from "@/lib/or/scheduler";
import {
  computeCommercialQuote,
  type BlockAllocationMatch,
} from "@/lib/or/allocation-quote";
import {
  simulateDueDateMonteCarlo,
  type ForecastResult,
  type InventoryPolicyRow,
} from "@/lib/or/reliability-inventory";

export interface StoneRateBenchmark {
  name: string;
  avgRateM2H: number;
  wirePerM2: number;
  kwhPerM2: number;
}

export interface OrWorkbenchProps {
  localization: LocalizationConfig;
  defaultKerfMm: number;
  defaultThicknessMm: number;
  machineCodes: string[];
  schedulableJobs: SchedulableJob[];
  allocationMatches: BlockAllocationMatch[];
  unfulfilledAreaM2: number;
  stoneBenchmarks: StoneRateBenchmark[];
  costRates: {
    wirePricePerM: number;
    electricityPricePerKwh: number;
    labourRatePerH: number;
    depreciationPerH: number;
    sellingPricePerM2: number;
    avgBlockCostPerM3: number;
  };
  historicalRatesM2H: number[];
  historicalGapHours: number[];
  inventoryPolicies: InventoryPolicyRow[];
  demandForecast: ForecastResult;
  baselineCapacity: {
    sawCount: number;
    avgRateM2H: number;
    utilizationPct: number;
    openBacklogAreaM2: number;
    contributionPerM2: number;
  };
}

type OrTab = "yield" | "schedule" | "quote" | "inventory" | "whatif";

export default function OptimizationWorkbench(props: OrWorkbenchProps) {
  const [tab, setTab] = useState<OrTab>("yield");
  const loc = props.localization;
  const money = (v: number | null | undefined, d = 0) =>
    formatMoney(v, loc, { decimals: d });

  // --- OR-1 Yield State ---
  const [blockL, setBlockL] = useState(2900);
  const [blockW, setBlockW] = useState(1800);
  const [blockH, setBlockH] = useState(1650);
  const [kerfMm, setKerfMm] = useState(props.defaultKerfMm || 7.3);
  const [price20, setPrice20] = useState(props.costRates.sellingPricePerM2);
  const [price30, setPrice30] = useState(
    Math.round(props.costRates.sellingPricePerM2 * 1.45)
  );
  const [price40, setPrice40] = useState(
    Math.round(props.costRates.sellingPricePerM2 * 1.85)
  );

  const yield20 = useMemo(
    () =>
      calculateBlockYield({
        lengthMm: blockL,
        widthMm: blockW,
        heightMm: blockH,
        thicknessMm: 20,
        kerfMm,
        sellingPricePerM2: price20,
      }),
    [blockL, blockW, blockH, kerfMm, price20]
  );
  const yield30 = useMemo(
    () =>
      calculateBlockYield({
        lengthMm: blockL,
        widthMm: blockW,
        heightMm: blockH,
        thicknessMm: 30,
        kerfMm,
        sellingPricePerM2: price30,
      }),
    [blockL, blockW, blockH, kerfMm, price30]
  );
  const optimalMix = useMemo(
    () =>
      optimizeThicknessMix({
        lengthMm: blockL,
        widthMm: blockW,
        heightMm: blockH,
        kerfMm,
        options: [
          { thicknessMm: 20, sellingPricePerM2: price20 },
          { thicknessMm: 30, sellingPricePerM2: price30 },
          { thicknessMm: 40, sellingPricePerM2: price40 },
        ],
      }),
    [blockL, blockW, blockH, kerfMm, price20, price30, price40]
  );

  // --- OR-3 Scheduler State ---
  const [strategy, setStrategy] = useState<"EDD" | "WSPT" | "ATC">("ATC");
  const schedule = useMemo(
    () =>
      scheduleProductionJobs({
        jobs: props.schedulableJobs,
        machineCodes: props.machineCodes,
        strategy,
      }),
    [props.schedulableJobs, props.machineCodes, strategy]
  );

  // --- OR-4 Quote & OR-10 Monte Carlo State ---
  const [selectedStone, setSelectedStone] = useState(
    props.stoneBenchmarks[0]?.name ?? "Standard Marble"
  );
  const [quoteArea, setQuoteArea] = useState(300);
  const [quoteThick, setQuoteThick] = useState(props.defaultThicknessMm || 20);
  const [targetMarginPct, setTargetMarginPct] = useState(28);
  const [blockCostM3, setBlockCostM3] = useState(
    props.costRates.avgBlockCostPerM3 || 350
  );
  const [promiseTargetDays, setPromiseTargetDays] = useState(5);

  const stoneBench = useMemo(
    () =>
      props.stoneBenchmarks.find((s) => s.name === selectedStone) ?? {
        name: selectedStone,
        avgRateM2H: 18,
        wirePerM2: 12,
        kwhPerM2: 8,
      },
    [props.stoneBenchmarks, selectedStone]
  );

  const quoteResult = useMemo(
    () =>
      computeCommercialQuote({
        stoneName: stoneBench.name,
        areaM2: quoteArea,
        thicknessMm: quoteThick,
        targetMarginPct,
        expectedRateM2H: stoneBench.avgRateM2H,
        expectedWirePerM2: stoneBench.wirePerM2,
        expectedKwhPerM2: stoneBench.kwhPerM2,
        wirePricePerM: props.costRates.wirePricePerM,
        electricityPricePerKwh: props.costRates.electricityPricePerKwh,
        labourRatePerH: props.costRates.labourRatePerH,
        depreciationPerH: props.costRates.depreciationPerH,
        blockCostPerM3: blockCostM3,
        kerfMm,
      }),
    [stoneBench, quoteArea, quoteThick, targetMarginPct, props.costRates, blockCostM3, kerfMm]
  );

  const monteCarlo = useMemo(
    () =>
      simulateDueDateMonteCarlo({
        requiredAreaM2: quoteArea,
        historicalRatesM2H: props.historicalRatesM2H,
        historicalGapHours: props.historicalGapHours,
        targetDays: promiseTargetDays,
      }),
    [quoteArea, props.historicalRatesM2H, props.historicalGapHours, promiseTargetDays]
  );

  // --- OR-11 What-If State ---
  const [simSaws, setSimSaws] = useState(
    Math.max(1, props.baselineCapacity.sawCount)
  );
  const [simShiftH, setSimShiftH] = useState(20);
  const [simDaysWk, setSimDaysWk] = useState(6);
  const [simUtil, setSimUtil] = useState(
    Math.round(props.baselineCapacity.utilizationPct || 72)
  );

  const baselineSim = useMemo(
    () =>
      simulateCapacityWhatIf({
        sawCount: props.baselineCapacity.sawCount,
        shiftHoursPerDay: 20,
        workDaysPerWeek: 6,
        avgRateM2H: props.baselineCapacity.avgRateM2H,
        utilizationPct: props.baselineCapacity.utilizationPct || 72,
        openBacklogAreaM2: props.baselineCapacity.openBacklogAreaM2,
        contributionPerM2: props.baselineCapacity.contributionPerM2,
      }),
    [props.baselineCapacity]
  );

  const scenarioSim = useMemo(
    () =>
      simulateCapacityWhatIf({
        sawCount: simSaws,
        shiftHoursPerDay: simShiftH,
        workDaysPerWeek: simDaysWk,
        avgRateM2H: props.baselineCapacity.avgRateM2H,
        utilizationPct: simUtil,
        openBacklogAreaM2: props.baselineCapacity.openBacklogAreaM2,
        contributionPerM2: props.baselineCapacity.contributionPerM2,
      }),
    [simSaws, simShiftH, simDaysWk, simUtil, props.baselineCapacity]
  );

  const tabs: Array<{ id: OrTab; label: string; icon: string }> = [
    { id: "yield", label: "OR-1 Yield & Thickness Mix", icon: "grid_on" },
    { id: "schedule", label: "OR-2/3 Scheduler & Allocation", icon: "view_timeline" },
    { id: "quote", label: "OR-4/10 Quote & Monte Carlo", icon: "calculate" },
    { id: "inventory", label: "OR-8/9 EOQ/ABC & Forecast", icon: "inventory" },
    { id: "whatif", label: "OR-11 Capacity What-If", icon: "tune" },
  ];

  return (
    <div className="space-y-space-md">
      {/* Tab Bar */}
      <div className="flex flex-wrap gap-1.5 p-1.5 rounded-xl bg-surface-container border border-outline-variant/60">
        {tabs.map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id)}
            className={`px-3 py-2 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
              tab === t.id
                ? "bg-primary-container text-on-primary-container shadow-xs"
                : "text-on-surface-variant hover:bg-surface-container-high hover:text-on-surface"
            }`}
          >
            <span className="material-symbols-outlined text-[16px]">{t.icon}</span>
            {t.label}
          </button>
        ))}
      </div>

      {/* TAB 1: OR-1 YIELD & THICKNESS MIX */}
      {tab === "yield" && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-space-md">
          <div className="lg:col-span-5 bg-surface-container rounded-xl p-space-md border border-outline-variant/60 space-y-3 font-mono text-xs">
            <h2 className="font-headline-sm text-headline-sm font-sans font-semibold text-on-surface">
              Block Geometry &amp; Selling Prices
            </h2>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-[10px] uppercase text-outline block mb-1">Length (mm)</label>
                <input type="number" value={blockL} onChange={(e) => setBlockL(Number(e.target.value) || 0)} className="w-full bg-surface-container-lowest border border-outline-variant rounded px-2.5 py-1.5" />
              </div>
              <div>
                <label className="text-[10px] uppercase text-outline block mb-1">Width / Cut Axis (mm)</label>
                <input type="number" value={blockW} onChange={(e) => setBlockW(Number(e.target.value) || 0)} className="w-full bg-surface-container-lowest border border-outline-variant rounded px-2.5 py-1.5" />
              </div>
              <div>
                <label className="text-[10px] uppercase text-outline block mb-1">Height (mm)</label>
                <input type="number" value={blockH} onChange={(e) => setBlockH(Number(e.target.value) || 0)} className="w-full bg-surface-container-lowest border border-outline-variant rounded px-2.5 py-1.5" />
              </div>
              <div>
                <label className="text-[10px] uppercase text-outline block mb-1">Wire Kerf Ø (mm)</label>
                <input type="number" step="0.1" value={kerfMm} onChange={(e) => setKerfMm(Number(e.target.value) || 7.3)} className="w-full bg-surface-container-lowest border border-outline-variant rounded px-2.5 py-1.5" />
              </div>
              <div>
                <label className="text-[10px] uppercase text-outline block mb-1">20mm Price ({loc.currency_symbol}/m²)</label>
                <input type="number" value={price20} onChange={(e) => setPrice20(Number(e.target.value) || 0)} className="w-full bg-surface-container-lowest border border-outline-variant rounded px-2.5 py-1.5" />
              </div>
              <div>
                <label className="text-[10px] uppercase text-outline block mb-1">30mm Price ({loc.currency_symbol}/m²)</label>
                <input type="number" value={price30} onChange={(e) => setPrice30(Number(e.target.value) || 0)} className="w-full bg-surface-container-lowest border border-outline-variant rounded px-2.5 py-1.5" />
              </div>
              <div className="col-span-2">
                <label className="text-[10px] uppercase text-outline block mb-1">40mm Price ({loc.currency_symbol}/m²)</label>
                <input type="number" value={price40} onChange={(e) => setPrice40(Number(e.target.value) || 0)} className="w-full bg-surface-container-lowest border border-outline-variant rounded px-2.5 py-1.5" />
              </div>
            </div>
          </div>

          <div className="lg:col-span-7 bg-surface-container rounded-xl p-space-md border border-outline-variant/60 space-y-4 font-mono text-xs">
            <h2 className="font-headline-sm text-headline-sm font-sans font-semibold text-on-surface">
              Optimal Thickness Mix (Bounded Knapsack DP)
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="p-3 rounded-lg bg-surface-container-lowest border border-outline-variant/50">
                <span className="text-[10px] text-outline uppercase">Pure 20mm</span>
                <div className="text-lg font-bold text-on-surface mt-0.5">{yield20.slabCount} slabs · {fmt(yield20.totalAreaM2, 1, "m²")}</div>
                <div className="text-secondary font-bold">{money(yield20.estimatedRevenue)}</div>
                <div className="text-[10px] text-outline">Kerf loss: {fmt(yield20.kerfLossPct, 1)}% · Leftover: {fmt(yield20.leftoverMm, 0)}mm</div>
              </div>
              <div className="p-3 rounded-lg bg-surface-container-lowest border border-outline-variant/50">
                <span className="text-[10px] text-outline uppercase">Pure 30mm</span>
                <div className="text-lg font-bold text-on-surface mt-0.5">{yield30.slabCount} slabs · {fmt(yield30.totalAreaM2, 1, "m²")}</div>
                <div className="text-secondary font-bold">{money(yield30.estimatedRevenue)}</div>
                <div className="text-[10px] text-outline">Kerf loss: {fmt(yield30.kerfLossPct, 1)}% · Leftover: {fmt(yield30.leftoverMm, 0)}mm</div>
              </div>
              <div className="p-3 rounded-lg bg-tertiary/10 border border-tertiary/40">
                <span className="text-[10px] text-tertiary uppercase font-bold">Optimal Mix ★</span>
                <div className="text-lg font-bold text-on-surface mt-0.5">{optimalMix.totalSlabs} slabs · {fmt(optimalMix.totalAreaM2, 1, "m²")}</div>
                <div className="text-tertiary font-bold">{money(optimalMix.totalRevenue)}</div>
                <div className="text-[10px] text-outline">Leftover: {fmt(optimalMix.leftoverMm, 0)}mm</div>
              </div>
            </div>

            <div className="p-3.5 rounded-lg bg-surface-container-lowest border border-outline-variant/50 space-y-2">
              <div className="text-[10px] uppercase text-outline">Recommended Slicing Recipe</div>
              <div className="flex flex-wrap gap-2">
                {optimalMix.items.map((it) => (
                  <div key={it.thicknessMm} className="px-3 py-2 rounded-lg bg-surface-container border border-secondary/40">
                    <span className="text-secondary font-bold">{it.slabCount} × {it.thicknessMm}mm</span>
                    <span className="text-outline ml-2">({fmt(it.areaM2, 1, "m²")} · {money(it.revenue)})</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: OR-2/3 PRODUCTION SCHEDULER, GANTT & BLOCK ALLOCATION */}
      {tab === "schedule" && (
        <div className="space-y-space-md">
          <div className="bg-surface-container rounded-xl p-space-md border border-outline-variant/60 space-y-4">
            <div className="flex items-center justify-between flex-wrap gap-3">
              <div>
                <h2 className="font-headline-sm text-headline-sm font-semibold text-on-surface">
                  Parallel-Machine Saw Scheduler &amp; Gantt Timeline (OR-3)
                </h2>
                <p className="font-mono text-[11px] text-outline">
                  Makespan: {fmt(schedule.makespanHours, 1, "h")} · On-Time: {fmt(schedule.onTimePct, 0, "%")} · Late Jobs: {schedule.lateJobsCount}
                </p>
              </div>
              <div className="flex items-center gap-1.5 font-mono text-xs">
                {(["EDD", "WSPT", "ATC"] as const).map((s) => (
                  <button
                    key={s}
                    type="button"
                    onClick={() => setStrategy(s)}
                    className={`px-3 py-1.5 rounded-lg border font-bold cursor-pointer ${
                      strategy === s
                        ? "bg-secondary text-on-secondary border-secondary"
                        : "bg-surface-container-lowest border-outline-variant text-on-surface"
                    }`}
                  >
                    {s}
                  </button>
                ))}
              </div>
            </div>

            {schedule.slots.length === 0 ? (
              <div className="p-6 text-center text-xs font-mono text-outline bg-surface-container-lowest rounded-lg">
                No open unallocated order lines to schedule. Create sales orders in /dashboard/orders to generate a saw Gantt schedule.
              </div>
            ) : (
              <div className="space-y-3">
                {props.machineCodes.map((mCode) => {
                  const mSlots = schedule.slots.filter((s) => s.machineCode === mCode);
                  const maxH = Math.max(1, schedule.makespanHours);
                  return (
                    <div key={mCode} className="space-y-1">
                      <div className="flex justify-between font-mono text-xs">
                        <span className="font-bold text-secondary">{mCode}</span>
                        <span className="text-outline">
                          Load: {fmt(schedule.machineHours[mCode] ?? 0, 1, "h")} ({mSlots.length} jobs)
                        </span>
                      </div>
                      <div className="relative h-10 rounded-lg bg-surface-container-lowest border border-outline-variant/50 overflow-hidden flex">
                        {mSlots.map((sl) => {
                          const wPct = Math.max(
                            4,
                            ((sl.endHour - sl.startHour) / maxH) * 100
                          );
                          return (
                            <div
                              key={sl.job.id}
                              style={{ width: `${wPct}%` }}
                              title={`${sl.job.orderNumber} (${sl.job.stoneName}) — ${fmt(sl.job.processingHours, 1)}h${sl.isLate ? ` · LATE ${fmt(sl.tardinessHours, 1)}h` : ""}`}
                              className={`h-full border-r border-surface-container-lowest px-2 flex flex-col justify-center text-[10px] font-mono truncate ${
                                sl.isLate
                                  ? "bg-error/25 text-error"
                                  : "bg-secondary/25 text-on-surface"
                              }`}
                            >
                              <span className="font-bold truncate">{sl.job.orderNumber}</span>
                              <span className="truncate opacity-80">{sl.job.stoneName}</span>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* OR-2 Yard-to-Order Block Allocation */}
          <div className="bg-surface-container rounded-xl p-space-md border border-outline-variant/60 space-y-3">
            <div className="flex items-center justify-between flex-wrap gap-2">
              <h2 className="font-headline-sm text-headline-sm font-semibold text-on-surface">
                Optimal Yard Block → Sales Order Allocation (OR-2)
              </h2>
              <span className="font-mono text-xs text-outline">
                {props.allocationMatches.length} block match(es) · Unfulfilled gap: {fmt(props.unfulfilledAreaM2, 1, "m²")}
              </span>
            </div>
            <div className="overflow-x-auto rounded-lg bg-surface-container-lowest">
              <table className="w-full text-left border-collapse text-xs font-mono">
                <thead>
                  <tr className="bg-surface-container-low text-outline text-[10px] uppercase h-8">
                    <th className="px-3 py-1.5">Block Code</th>
                    <th className="px-3 py-1.5">Assigned Order</th>
                    <th className="px-3 py-1.5">Stone</th>
                    <th className="px-3 py-1.5 text-right">Block Yield</th>
                    <th className="px-3 py-1.5 text-right">Assigned</th>
                    <th className="px-3 py-1.5 text-right">Surplus Stock</th>
                    <th className="px-3 py-1.5 text-right">Est. Margin</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-surface-container-high/40">
                  {props.allocationMatches.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="px-4 py-5 text-center text-outline">
                        Add raw blocks in /dashboard/block-yard and open orders in /dashboard/orders to compute optimal block assignments.
                      </td>
                    </tr>
                  ) : (
                    props.allocationMatches.map((m) => (
                      <tr key={`${m.blockId}-${m.orderLineId}`}>
                        <td className="px-3 py-2 text-secondary font-bold">{m.blockCode}</td>
                        <td className="px-3 py-2 font-bold">{m.orderNumber}</td>
                        <td className="px-3 py-2 font-sans">{m.stoneName}</td>
                        <td className="px-3 py-2 text-right">{fmt(m.yieldAreaM2, 1, "m²")}</td>
                        <td className="px-3 py-2 text-right text-tertiary font-bold">{fmt(m.assignedAreaM2, 1, "m²")}</td>
                        <td className="px-3 py-2 text-right text-outline">{fmt(m.surplusAreaM2, 1, "m²")}</td>
                        <td className="px-3 py-2 text-right font-bold">{money(m.estimatedMargin)}</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: OR-4 QUOTE & OR-10 MONTE CARLO DUE-DATE PROMISE */}
      {tab === "quote" && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-space-md font-mono text-xs">
          <div className="lg:col-span-5 bg-surface-container rounded-xl p-space-md border border-outline-variant/60 space-y-3">
            <h2 className="font-headline-sm text-headline-sm font-sans font-semibold text-on-surface">
              Commercial Quote &amp; Delivery Inputs
            </h2>
            <div className="grid grid-cols-2 gap-3">
              <div className="col-span-2">
                <label className="text-[10px] uppercase text-outline block mb-1">Stone Variety (live historical rate)</label>
                <select value={selectedStone} onChange={(e) => setSelectedStone(e.target.value)} className="w-full bg-surface-container-lowest border border-outline-variant rounded px-2.5 py-1.5 font-sans">
                  {props.stoneBenchmarks.map((s) => (
                    <option key={s.name} value={s.name}>
                      {s.name} ({fmt(s.avgRateM2H, 1)} m²/h · {fmt(s.wirePerM2, 1)} m/m²)
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="text-[10px] uppercase text-outline block mb-1">Order Area (m²)</label>
                <input type="number" value={quoteArea} onChange={(e) => setQuoteArea(Number(e.target.value) || 1)} className="w-full bg-surface-container-lowest border border-outline-variant rounded px-2.5 py-1.5" />
              </div>
              <div>
                <label className="text-[10px] uppercase text-outline block mb-1">Thickness (mm)</label>
                <input type="number" value={quoteThick} onChange={(e) => setQuoteThick(Number(e.target.value) || 20)} className="w-full bg-surface-container-lowest border border-outline-variant rounded px-2.5 py-1.5" />
              </div>
              <div>
                <label className="text-[10px] uppercase text-outline block mb-1">Target Margin (%)</label>
                <input type="number" value={targetMarginPct} onChange={(e) => setTargetMarginPct(Number(e.target.value) || 0)} className="w-full bg-surface-container-lowest border border-outline-variant rounded px-2.5 py-1.5" />
              </div>
              <div>
                <label className="text-[10px] uppercase text-outline block mb-1">Block Cost ({loc.currency_symbol}/m³)</label>
                <input type="number" value={blockCostM3} onChange={(e) => setBlockCostM3(Number(e.target.value) || 0)} className="w-full bg-surface-container-lowest border border-outline-variant rounded px-2.5 py-1.5" />
              </div>
              <div className="col-span-2">
                <label className="text-[10px] uppercase text-outline block mb-1">Customer Requested Lead Time (Days)</label>
                <input type="number" value={promiseTargetDays} onChange={(e) => setPromiseTargetDays(Number(e.target.value) || 1)} className="w-full bg-surface-container-lowest border border-outline-variant rounded px-2.5 py-1.5" />
              </div>
            </div>
          </div>

          <div className="lg:col-span-7 space-y-space-md">
            <div className="bg-surface-container rounded-xl p-space-md border border-outline-variant/60 space-y-3">
              <h2 className="font-headline-sm text-headline-sm font-sans font-semibold text-on-surface">
                Recommended Quote Breakdown (OR-4)
              </h2>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div className="p-3 rounded-lg bg-tertiary/10 border border-tertiary/40">
                  <span className="text-[10px] text-tertiary uppercase block">Recommended / m²</span>
                  <span className="text-xl font-bold text-tertiary">{money(quoteResult.recommendedPricePerM2, 2)}</span>
                </div>
                <div className="p-3 rounded-lg bg-surface-container-lowest border border-outline-variant/50">
                  <span className="text-[10px] text-outline uppercase block">Total Quote</span>
                  <span className="text-xl font-bold text-on-surface">{money(quoteResult.recommendedTotalQuote)}</span>
                </div>
                <div className="p-3 rounded-lg bg-surface-container-lowest border border-outline-variant/50">
                  <span className="text-[10px] text-outline uppercase block">Break-Even / m²</span>
                  <span className="text-lg font-bold text-secondary">{money(quoteResult.breakEvenPricePerM2, 2)}</span>
                </div>
                <div className="p-3 rounded-lg bg-surface-container-lowest border border-outline-variant/50">
                  <span className="text-[10px] text-outline uppercase block">Est. Cut Hours</span>
                  <span className="text-lg font-bold text-on-surface">{fmt(quoteResult.estimatedHours, 1, "h")}</span>
                </div>
              </div>
              <div className="grid grid-cols-5 gap-2 text-[11px] pt-2 border-t border-outline-variant/30">
                <div><span className="text-outline block">Material</span><strong>{money(quoteResult.materialCost)}</strong></div>
                <div><span className="text-outline block">Wire</span><strong>{money(quoteResult.wireCost)}</strong></div>
                <div><span className="text-outline block">Power</span><strong>{money(quoteResult.powerCost)}</strong></div>
                <div><span className="text-outline block">Labour</span><strong>{money(quoteResult.labourCost)}</strong></div>
                <div><span className="text-outline block">Depr.</span><strong>{money(quoteResult.depreciationCost)}</strong></div>
              </div>
            </div>

            <div className="bg-surface-container rounded-xl p-space-md border border-outline-variant/60 space-y-2">
              <h2 className="font-headline-sm text-headline-sm font-sans font-semibold text-on-surface">
                Monte Carlo Delivery Promise (OR-10 · {fmtInt(monteCarlo.runs)} Simulations)
              </h2>
              <div className="grid grid-cols-4 gap-3">
                <div className="p-2.5 rounded-lg bg-surface-container-lowest">
                  <span className="text-[10px] text-outline block">P50 (Median)</span>
                  <strong className="text-base">{fmt(monteCarlo.p50Days, 1, "days")}</strong>
                </div>
                <div className="p-2.5 rounded-lg bg-surface-container-lowest">
                  <span className="text-[10px] text-outline block">P80 (Safe)</span>
                  <strong className="text-base text-secondary">{fmt(monteCarlo.p80Days, 1, "days")}</strong>
                </div>
                <div className="p-2.5 rounded-lg bg-surface-container-lowest">
                  <span className="text-[10px] text-outline block">P95 (Worst)</span>
                  <strong className="text-base text-warning">{fmt(monteCarlo.p95Days, 1, "days")}</strong>
                </div>
                <div className="p-2.5 rounded-lg bg-surface-container-lowest">
                  <span className="text-[10px] text-outline block">On-Time Prob ({promiseTargetDays}d)</span>
                  <strong className={`text-base ${(monteCarlo.onTimeProbabilityPct ?? 0) >= 80 ? "text-tertiary" : "text-error"}`}>
                    {fmt(monteCarlo.onTimeProbabilityPct, 0, "%")}
                  </strong>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 4: OR-8 INVENTORY EOQ/ROP/ABC & OR-9 FORECAST */}
      {tab === "inventory" && (
        <div className="space-y-space-md font-mono text-xs">
          <div className="bg-surface-container rounded-xl p-space-md border border-outline-variant/60 space-y-3">
            <div className="flex items-center justify-between flex-wrap gap-2">
              <h2 className="font-headline-sm text-headline-sm font-sans font-semibold text-on-surface">
                Production Demand Forecast (OR-9 · Holt Exponential Smoothing)
              </h2>
              <span className="px-2 py-0.5 rounded bg-secondary/15 text-secondary uppercase font-bold text-[10px]">
                Confidence: {props.demandForecast.confidence} · MAPE: {fmt(props.demandForecast.mapePct, 1, "%")}
              </span>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div className="p-3 rounded-lg bg-surface-container-lowest border border-outline-variant/40">
                <span className="text-[10px] text-outline uppercase block">Next Month Forecast</span>
                <span className="text-xl font-bold text-secondary">{fmt(props.demandForecast.nextPeriodForecast, 0, "m²")}</span>
              </div>
              {props.demandForecast.points.slice(-3).map((pt) => (
                <div key={pt.period} className="p-3 rounded-lg bg-surface-container-lowest border border-outline-variant/40">
                  <span className="text-[10px] text-outline uppercase block">Horizon {pt.period}</span>
                  <span className="text-lg font-bold text-on-surface">{fmt(pt.forecast, 0, "m²")}</span>
                </div>
              ))}
            </div>
          </div>

          <div className="bg-surface-container rounded-xl p-space-md border border-outline-variant/60 space-y-3">
            <h2 className="font-headline-sm text-headline-sm font-sans font-semibold text-on-surface">
              Inventory Optimization Policy (OR-8 · ABC Pareto · EOQ · Reorder Point)
            </h2>
            <div className="overflow-x-auto rounded-lg bg-surface-container-lowest">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-surface-container-low text-outline text-[10px] uppercase h-9">
                    <th className="px-3 py-2">SKU</th>
                    <th className="px-3 py-2">Item</th>
                    <th className="px-3 py-2 text-center">ABC</th>
                    <th className="px-3 py-2 text-right">EOQ</th>
                    <th className="px-3 py-2 text-right">Safety Stock</th>
                    <th className="px-3 py-2 text-right">ROP</th>
                    <th className="px-3 py-2 text-right">Days Supply</th>
                    <th className="px-3 py-2 text-center">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-surface-container-high/40">
                  {props.inventoryPolicies.length === 0 ? (
                    <tr>
                      <td colSpan={8} className="px-4 py-5 text-center text-outline">
                        No inventory SKUs found.
                      </td>
                    </tr>
                  ) : (
                    props.inventoryPolicies.map((p) => (
                      <tr key={p.id}>
                        <td className="px-3 py-2 text-secondary font-bold">{p.sku}</td>
                        <td className="px-3 py-2 font-sans">{p.name}</td>
                        <td className="px-3 py-2 text-center font-bold">{p.abcClass}</td>
                        <td className="px-3 py-2 text-right">{fmtInt(p.eoq)}</td>
                        <td className="px-3 py-2 text-right">{fmtInt(p.safetyStock)}</td>
                        <td className="px-3 py-2 text-right font-bold">{fmtInt(p.reorderPoint)}</td>
                        <td className="px-3 py-2 text-right">{fmt(p.daysOfSupply, 1, "d")}</td>
                        <td className="px-3 py-2 text-center">
                          {p.needsReorder ? (
                            <span className="px-2 py-0.5 rounded bg-error/15 text-error font-bold uppercase text-[10px]">
                              ORDER {p.eoq}
                            </span>
                          ) : (
                            <span className="text-tertiary">OK</span>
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
      )}

      {/* TAB 5: OR-11 CAPACITY WHAT-IF PLANNER */}
      {tab === "whatif" && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-space-md font-mono text-xs">
          <div className="lg:col-span-5 bg-surface-container rounded-xl p-space-md border border-outline-variant/60 space-y-4">
            <h2 className="font-headline-sm text-headline-sm font-sans font-semibold text-on-surface">
              Capacity Expansion Controls (OR-11)
            </h2>
            <div>
              <label className="flex justify-between mb-1"><span>Active Multi-Wire Saws</span><strong className="text-secondary">{simSaws}</strong></label>
              <input type="range" min={1} max={6} value={simSaws} onChange={(e) => setSimSaws(Number(e.target.value))} className="w-full accent-secondary" />
            </div>
            <div>
              <label className="flex justify-between mb-1"><span>Operating Shift Hours / Day</span><strong className="text-secondary">{simShiftH}h</strong></label>
              <input type="range" min={8} max={24} step={2} value={simShiftH} onChange={(e) => setSimShiftH(Number(e.target.value))} className="w-full accent-secondary" />
            </div>
            <div>
              <label className="flex justify-between mb-1"><span>Work Days / Week</span><strong className="text-secondary">{simDaysWk} days</strong></label>
              <input type="range" min={5} max={7} value={simDaysWk} onChange={(e) => setSimDaysWk(Number(e.target.value))} className="w-full accent-secondary" />
            </div>
            <div>
              <label className="flex justify-between mb-1"><span>Target Utilization</span><strong className="text-secondary">{simUtil}%</strong></label>
              <input type="range" min={40} max={95} value={simUtil} onChange={(e) => setSimUtil(Number(e.target.value))} className="w-full accent-secondary" />
            </div>
          </div>

          <div className="lg:col-span-7 bg-surface-container rounded-xl p-space-md border border-outline-variant/60 space-y-4">
            <h2 className="font-headline-sm text-headline-sm font-sans font-semibold text-on-surface">
              Baseline vs What-If Scenario Impact
            </h2>
            <div className="grid grid-cols-2 gap-3">
              {[
                {
                  label: "Weekly Cutting Hours",
                  base: fmt(baselineSim.weeklyCuttingHours, 0, "h"),
                  next: fmt(scenarioSim.weeklyCuttingHours, 0, "h"),
                },
                {
                  label: "Monthly Area Capacity",
                  base: fmt(baselineSim.monthlyAreaCapacityM2, 0, "m²"),
                  next: fmt(scenarioSim.monthlyAreaCapacityM2, 0, "m²"),
                },
                {
                  label: "Open Backlog Clear Time",
                  base: fmt(baselineSim.backlogClearDays, 1, "days"),
                  next: fmt(scenarioSim.backlogClearDays, 1, "days"),
                },
                {
                  label: "Monthly Contribution",
                  base: money(baselineSim.monthlyContribution),
                  next: money(scenarioSim.monthlyContribution),
                },
              ].map((row) => (
                <div key={row.label} className="p-3.5 rounded-lg bg-surface-container-lowest border border-outline-variant/50">
                  <span className="text-[10px] uppercase text-outline block">{row.label}</span>
                  <div className="mt-1 flex items-baseline justify-between">
                    <span className="text-outline line-through">{row.base}</span>
                    <span className="text-lg font-bold text-tertiary">{row.next}</span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
