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
import { useLocale } from "@/app/components/LocaleProvider";
import { translateStatus } from "@/lib/i18n";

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
  const { locale, l } = useLocale();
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
    { id: "yield", label: l("OR-1 Yield & Thickness Mix", "OR-1 عائد القص ومزيج السماكات"), icon: "grid_on" },
    { id: "schedule", label: l("OR-2/3 Scheduler & Allocation", "OR-2/3 الجدولة وتخصيص البلوكات"), icon: "view_timeline" },
    { id: "quote", label: l("OR-4/10 Quote & Monte Carlo", "OR-4/10 التسعير ومحاكاة التسليم"), icon: "calculate" },
    { id: "inventory", label: l("OR-8/9 EOQ/ABC & Forecast", "OR-8/9 المخزون EOQ والتنبؤ"), icon: "inventory" },
    { id: "whatif", label: l("OR-11 Capacity What-If", "OR-11 محاكاة الطاقة الإنتاجية"), icon: "tune" },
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
              {l("Block Geometry & Selling Prices", "أبعاد البلوك وأسعار البيع")}
            </h2>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-[10px] uppercase text-outline block mb-1">{l("Length (mm)", "الطول (mm)")}</label>
                <input type="number" value={blockL} onChange={(e) => setBlockL(Number(e.target.value) || 0)} className="w-full bg-surface-container-lowest border border-outline-variant rounded px-2.5 py-1.5" />
              </div>
              <div>
                <label className="text-[10px] uppercase text-outline block mb-1">{l("Width / Cut Axis (mm)", "العرض / محور القص (mm)")}</label>
                <input type="number" value={blockW} onChange={(e) => setBlockW(Number(e.target.value) || 0)} className="w-full bg-surface-container-lowest border border-outline-variant rounded px-2.5 py-1.5" />
              </div>
              <div>
                <label className="text-[10px] uppercase text-outline block mb-1">{l("Height (mm)", "الارتفاع (mm)")}</label>
                <input type="number" value={blockH} onChange={(e) => setBlockH(Number(e.target.value) || 0)} className="w-full bg-surface-container-lowest border border-outline-variant rounded px-2.5 py-1.5" />
              </div>
              <div>
                <label className="text-[10px] uppercase text-outline block mb-1">{l("Wire Kerf Ø (mm)", "سماكة قطع السلك Ø (mm)")}</label>
                <input type="number" step="0.1" value={kerfMm} onChange={(e) => setKerfMm(Number(e.target.value) || 7.3)} className="w-full bg-surface-container-lowest border border-outline-variant rounded px-2.5 py-1.5" />
              </div>
              <div>
                <label className="text-[10px] uppercase text-outline block mb-1">{l(`20mm Price (${loc.currency_symbol}/m²)`, `سعر 20mm (${loc.currency_symbol}/m²)`)}</label>
                <input type="number" value={price20} onChange={(e) => setPrice20(Number(e.target.value) || 0)} className="w-full bg-surface-container-lowest border border-outline-variant rounded px-2.5 py-1.5" />
              </div>
              <div>
                <label className="text-[10px] uppercase text-outline block mb-1">{l(`30mm Price (${loc.currency_symbol}/m²)`, `سعر 30mm (${loc.currency_symbol}/m²)`)}</label>
                <input type="number" value={price30} onChange={(e) => setPrice30(Number(e.target.value) || 0)} className="w-full bg-surface-container-lowest border border-outline-variant rounded px-2.5 py-1.5" />
              </div>
              <div className="col-span-2">
                <label className="text-[10px] uppercase text-outline block mb-1">{l(`40mm Price (${loc.currency_symbol}/m²)`, `سعر 40mm (${loc.currency_symbol}/m²)`)}</label>
                <input type="number" value={price40} onChange={(e) => setPrice40(Number(e.target.value) || 0)} className="w-full bg-surface-container-lowest border border-outline-variant rounded px-2.5 py-1.5" />
              </div>
            </div>
          </div>

          <div className="lg:col-span-7 bg-surface-container rounded-xl p-space-md border border-outline-variant/60 space-y-4 font-mono text-xs">
            <h2 className="font-headline-sm text-headline-sm font-sans font-semibold text-on-surface">
              {l("Optimal Thickness Mix (Bounded Knapsack DP)", "المزيج الأمثل للسماكات (البرمجة الديناميكية DP)")}
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="p-3 rounded-lg bg-surface-container-lowest border border-outline-variant/50">
                <span className="text-[10px] text-outline uppercase">{l("Pure 20mm", "20mm خالص")}</span>
                <div className="text-lg font-bold text-on-surface mt-0.5">{yield20.slabCount} {l("slabs", "لوح")} · {fmt(yield20.totalAreaM2, 1, "m²")}</div>
                <div className="text-secondary font-bold">{money(yield20.estimatedRevenue)}</div>
                <div className="text-[10px] text-outline">{l("Kerf loss:", "فاقد القطع:")} {fmt(yield20.kerfLossPct, 1)}% · {l("Leftover:", "المتبقي:")} {fmt(yield20.leftoverMm, 0)}mm</div>
              </div>
              <div className="p-3 rounded-lg bg-surface-container-lowest border border-outline-variant/50">
                <span className="text-[10px] text-outline uppercase">{l("Pure 30mm", "30mm خالص")}</span>
                <div className="text-lg font-bold text-on-surface mt-0.5">{yield30.slabCount} {l("slabs", "لوح")} · {fmt(yield30.totalAreaM2, 1, "m²")}</div>
                <div className="text-secondary font-bold">{money(yield30.estimatedRevenue)}</div>
                <div className="text-[10px] text-outline">{l("Kerf loss:", "فاقد القطع:")} {fmt(yield30.kerfLossPct, 1)}% · {l("Leftover:", "المتبقي:")} {fmt(yield30.leftoverMm, 0)}mm</div>
              </div>
              <div className="p-3 rounded-lg bg-tertiary/10 border border-tertiary/40">
                <span className="text-[10px] text-tertiary uppercase font-bold">{l("Optimal Mix ★", "المزيج الأمثل ★")}</span>
                <div className="text-lg font-bold text-on-surface mt-0.5">{optimalMix.totalSlabs} {l("slabs", "لوح")} · {fmt(optimalMix.totalAreaM2, 1, "m²")}</div>
                <div className="text-tertiary font-bold">{money(optimalMix.totalRevenue)}</div>
                <div className="text-[10px] text-outline">{l("Leftover:", "المتبقي:")} {fmt(optimalMix.leftoverMm, 0)}mm</div>
              </div>
            </div>

            <div className="p-3.5 rounded-lg bg-surface-container-lowest border border-outline-variant/50 space-y-2">
              <div className="text-[10px] uppercase text-outline">{l("Recommended Slicing Recipe", "وصفة التقطيع الموصى بها")}</div>
              <div className="flex flex-wrap gap-2">
                {optimalMix.items.map((it) => (
                  <div key={it.thicknessMm} className="px-3 py-2 rounded-lg bg-surface-container border border-secondary/40">
                    <span className="text-secondary font-bold">{it.slabCount} × {it.thicknessMm}mm</span>
                    <span className="text-outline ms-2">({fmt(it.areaM2, 1, "m²")} · {money(it.revenue)})</span>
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
                  {l("Parallel-Machine Saw Scheduler & Gantt Timeline (OR-3)", "مجدول المناشير المتوازية ومخطط جانت (OR-3)")}
                </h2>
                <p className="font-mono text-[11px] text-outline">
                  {l("Makespan:", "المدى الزمني الكلي:")} {fmt(schedule.makespanHours, 1, "h")} ·{" "}
                  {l("On-Time:", "في الموعد:")} {fmt(schedule.onTimePct, 0, "%")} ·{" "}
                  {l("Late Jobs:", "أوامر متأخرة:")} {schedule.lateJobsCount}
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
                {l(
                  "No open unallocated order lines to schedule. Create sales orders in Orders to generate a saw Gantt schedule.",
                  "لا توجد بنود طلبات مفتوحة وغير مخصصة للجدولة. أنشئ طلبات مبيعات من صفحة الطلبات لتوليد جدول جانت للمناشير."
                )}
              </div>
            ) : (
              <div className="space-y-3" dir="ltr">
                {props.machineCodes.map((mCode) => {
                  const mSlots = schedule.slots.filter((s) => s.machineCode === mCode);
                  const maxH = Math.max(1, schedule.makespanHours);
                  return (
                    <div key={mCode} className="space-y-1">
                      <div className="flex justify-between font-mono text-xs">
                        <span className="font-bold text-secondary">{mCode}</span>
                        <span className="text-outline">
                          {l("Load:", "الحمل:")} {fmt(schedule.machineHours[mCode] ?? 0, 1, "h")} ({mSlots.length} {l("jobs", "أمر")})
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
                              title={`${sl.job.orderNumber} (${sl.job.stoneName}) — ${fmt(sl.job.processingHours, 1)}h${sl.isLate ? ` · ${l("LATE", "متأخر")} ${fmt(sl.tardinessHours, 1)}h` : ""}`}
                              className={`h-full border-e border-surface-container-lowest px-2 flex flex-col justify-center text-[10px] font-mono truncate ${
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
                {l("Optimal Yard Block → Sales Order Allocation (OR-2)", "التخصيص الأمثل لبلوكات الساحة على طلبات المبيعات (OR-2)")}
              </h2>
              <span className="font-mono text-xs text-outline">
                {props.allocationMatches.length} {l("block match(es)", "تطابق بلوك")} · {l("Unfulfilled gap:", "الفجوة غير المغطاة:")} {fmt(props.unfulfilledAreaM2, 1, "m²")}
              </span>
            </div>
            <div className="overflow-x-auto rounded-lg bg-surface-container-lowest">
              <table className="w-full text-start border-collapse text-xs font-mono">
                <thead>
                  <tr className="bg-surface-container-low text-outline text-[10px] uppercase h-8">
                    <th className="px-3 py-1.5">{l("Block Code", "كود البلوك")}</th>
                    <th className="px-3 py-1.5">{l("Assigned Order", "الطلب المخصص")}</th>
                    <th className="px-3 py-1.5">{l("Stone", "الحجر")}</th>
                    <th className="px-3 py-1.5 text-end">{l("Block Yield", "عائد البلوك")}</th>
                    <th className="px-3 py-1.5 text-end">{l("Assigned", "المخصص")}</th>
                    <th className="px-3 py-1.5 text-end">{l("Surplus Stock", "الفائض للمخزون")}</th>
                    <th className="px-3 py-1.5 text-end">{l("Est. Margin", "الهامش التقديري")}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-surface-container-high/40">
                  {props.allocationMatches.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="px-4 py-5 text-center text-outline">
                        {l(
                          "Add raw blocks in Block Yard and open orders in Orders to compute optimal block assignments.",
                          "أضف بلوكات خام في ساحة البلوكات وطلبات مفتوحة في صفحة الطلبات لحساب التخصيص الأمثل."
                        )}
                      </td>
                    </tr>
                  ) : (
                    props.allocationMatches.map((m) => (
                      <tr key={`${m.blockId}-${m.orderLineId}`}>
                        <td className="px-3 py-2 text-secondary font-bold">{m.blockCode}</td>
                        <td className="px-3 py-2 font-bold">{m.orderNumber}</td>
                        <td className="px-3 py-2 font-sans">{m.stoneName}</td>
                        <td className="px-3 py-2 text-end">{fmt(m.yieldAreaM2, 1, "m²")}</td>
                        <td className="px-3 py-2 text-end text-tertiary font-bold">{fmt(m.assignedAreaM2, 1, "m²")}</td>
                        <td className="px-3 py-2 text-end text-outline">{fmt(m.surplusAreaM2, 1, "m²")}</td>
                        <td className="px-3 py-2 text-end font-bold">{money(m.estimatedMargin)}</td>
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
              {l("Commercial Quote & Delivery Inputs", "مدخلات التسعير التجاري وموعد التسليم")}
            </h2>
            <div className="grid grid-cols-2 gap-3">
              <div className="col-span-2">
                <label className="text-[10px] uppercase text-outline block mb-1">
                  {l("Stone Variety (live historical rate)", "نوع الحجر (المعدل التاريخي الفعلي)")}
                </label>
                <select value={selectedStone} onChange={(e) => setSelectedStone(e.target.value)} className="w-full bg-surface-container-lowest border border-outline-variant rounded px-2.5 py-1.5 font-sans">
                  {props.stoneBenchmarks.map((s) => (
                    <option key={s.name} value={s.name}>
                      {s.name} ({fmt(s.avgRateM2H, 1)} m²/h · {fmt(s.wirePerM2, 1)} m/m²)
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="text-[10px] uppercase text-outline block mb-1">{l("Order Area (m²)", "مساحة الطلب (m²)")}</label>
                <input type="number" value={quoteArea} onChange={(e) => setQuoteArea(Number(e.target.value) || 1)} className="w-full bg-surface-container-lowest border border-outline-variant rounded px-2.5 py-1.5" />
              </div>
              <div>
                <label className="text-[10px] uppercase text-outline block mb-1">{l("Thickness (mm)", "السماكة (mm)")}</label>
                <input type="number" value={quoteThick} onChange={(e) => setQuoteThick(Number(e.target.value) || 20)} className="w-full bg-surface-container-lowest border border-outline-variant rounded px-2.5 py-1.5" />
              </div>
              <div>
                <label className="text-[10px] uppercase text-outline block mb-1">{l("Target Margin (%)", "هامش الربح المستهدف (%)")}</label>
                <input type="number" value={targetMarginPct} onChange={(e) => setTargetMarginPct(Number(e.target.value) || 0)} className="w-full bg-surface-container-lowest border border-outline-variant rounded px-2.5 py-1.5" />
              </div>
              <div>
                <label className="text-[10px] uppercase text-outline block mb-1">{l(`Block Cost (${loc.currency_symbol}/m³)`, `تكلفة البلوك (${loc.currency_symbol}/m³)`)}</label>
                <input type="number" value={blockCostM3} onChange={(e) => setBlockCostM3(Number(e.target.value) || 0)} className="w-full bg-surface-container-lowest border border-outline-variant rounded px-2.5 py-1.5" />
              </div>
              <div className="col-span-2">
                <label className="text-[10px] uppercase text-outline block mb-1">{l("Customer Requested Lead Time (Days)", "مدة التسليم المطلوبة من العميل (أيام)")}</label>
                <input type="number" value={promiseTargetDays} onChange={(e) => setPromiseTargetDays(Number(e.target.value) || 1)} className="w-full bg-surface-container-lowest border border-outline-variant rounded px-2.5 py-1.5" />
              </div>
            </div>
          </div>

          <div className="lg:col-span-7 space-y-space-md">
            <div className="bg-surface-container rounded-xl p-space-md border border-outline-variant/60 space-y-3">
              <h2 className="font-headline-sm text-headline-sm font-sans font-semibold text-on-surface">
                {l("Recommended Quote Breakdown (OR-4)", "تفصيل عرض السعر الموصى به (OR-4)")}
              </h2>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div className="p-3 rounded-lg bg-tertiary/10 border border-tertiary/40">
                  <span className="text-[10px] text-tertiary uppercase block">{l("Recommended / m²", "السعر الموصى به / m²")}</span>
                  <span className="text-xl font-bold text-tertiary">{money(quoteResult.recommendedPricePerM2, 2)}</span>
                </div>
                <div className="p-3 rounded-lg bg-surface-container-lowest border border-outline-variant/50">
                  <span className="text-[10px] text-outline uppercase block">{l("Total Quote", "إجمالي العرض")}</span>
                  <span className="text-xl font-bold text-on-surface">{money(quoteResult.recommendedTotalQuote)}</span>
                </div>
                <div className="p-3 rounded-lg bg-surface-container-lowest border border-outline-variant/50">
                  <span className="text-[10px] text-outline uppercase block">{l("Break-Even / m²", "نقطة التعادل / m²")}</span>
                  <span className="text-lg font-bold text-secondary">{money(quoteResult.breakEvenPricePerM2, 2)}</span>
                </div>
                <div className="p-3 rounded-lg bg-surface-container-lowest border border-outline-variant/50">
                  <span className="text-[10px] text-outline uppercase block">{l("Est. Cut Hours", "ساعات القص التقديرية")}</span>
                  <span className="text-lg font-bold text-on-surface">{fmt(quoteResult.estimatedHours, 1, "h")}</span>
                </div>
              </div>
              <div className="grid grid-cols-5 gap-2 text-[11px] pt-2 border-t border-outline-variant/30">
                <div><span className="text-outline block">{l("Material", "الخامة")}</span><strong>{money(quoteResult.materialCost)}</strong></div>
                <div><span className="text-outline block">{l("Wire", "السلك")}</span><strong>{money(quoteResult.wireCost)}</strong></div>
                <div><span className="text-outline block">{l("Power", "الكهرباء")}</span><strong>{money(quoteResult.powerCost)}</strong></div>
                <div><span className="text-outline block">{l("Labour", "العمالة")}</span><strong>{money(quoteResult.labourCost)}</strong></div>
                <div><span className="text-outline block">{l("Depr.", "الإهلاك")}</span><strong>{money(quoteResult.depreciationCost)}</strong></div>
              </div>
            </div>

            <div className="bg-surface-container rounded-xl p-space-md border border-outline-variant/60 space-y-2">
              <h2 className="font-headline-sm text-headline-sm font-sans font-semibold text-on-surface">
                {l(
                  `Monte Carlo Delivery Promise (OR-10 · ${fmtInt(monteCarlo.runs)} Simulations)`,
                  `وعد التسليم بمحاكاة مونت كارلو (OR-10 · ${fmtInt(monteCarlo.runs)} محاكاة)`
                )}
              </h2>
              <div className="grid grid-cols-4 gap-3">
                <div className="p-2.5 rounded-lg bg-surface-container-lowest">
                  <span className="text-[10px] text-outline block">{l("P50 (Median)", "P50 (الوسيط)")}</span>
                  <strong className="text-base">{fmt(monteCarlo.p50Days, 1, l("days", "يوم"))}</strong>
                </div>
                <div className="p-2.5 rounded-lg bg-surface-container-lowest">
                  <span className="text-[10px] text-outline block">{l("P80 (Safe)", "P80 (آمن)")}</span>
                  <strong className="text-base text-secondary">{fmt(monteCarlo.p80Days, 1, l("days", "يوم"))}</strong>
                </div>
                <div className="p-2.5 rounded-lg bg-surface-container-lowest">
                  <span className="text-[10px] text-outline block">{l("P95 (Worst)", "P95 (أقصى حد)")}</span>
                  <strong className="text-base text-warning">{fmt(monteCarlo.p95Days, 1, l("days", "يوم"))}</strong>
                </div>
                <div className="p-2.5 rounded-lg bg-surface-container-lowest">
                  <span className="text-[10px] text-outline block">{l(`On-Time Prob (${promiseTargetDays}d)`, `احتمال التسليم بالموعد (${promiseTargetDays} يوم)`)}</span>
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
                {l(
                  "Production Demand Forecast (OR-9 · Holt Exponential Smoothing)",
                  "التنبؤ بطلب الإنتاج (OR-9 · التمهيد الأسي لهولت)"
                )}
              </h2>
              <span className="px-2 py-0.5 rounded bg-secondary/15 text-secondary uppercase font-bold text-[10px]">
                {l("Confidence:", "مستوى الثقة:")} {translateStatus(props.demandForecast.confidence, locale)} · MAPE: {fmt(props.demandForecast.mapePct, 1, "%")}
              </span>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div className="p-3 rounded-lg bg-surface-container-lowest border border-outline-variant/40">
                <span className="text-[10px] text-outline uppercase block">{l("Next Month Forecast", "توقع الشهر القادم")}</span>
                <span className="text-xl font-bold text-secondary">{fmt(props.demandForecast.nextPeriodForecast, 0, "m²")}</span>
              </div>
              {props.demandForecast.points.slice(-3).map((pt) => (
                <div key={pt.period} className="p-3 rounded-lg bg-surface-container-lowest border border-outline-variant/40">
                  <span className="text-[10px] text-outline uppercase block">{l("Horizon", "الفترة")} {pt.period}</span>
                  <span className="text-lg font-bold text-on-surface">{fmt(pt.forecast, 0, "m²")}</span>
                </div>
              ))}
            </div>
          </div>

          <div className="bg-surface-container rounded-xl p-space-md border border-outline-variant/60 space-y-3">
            <h2 className="font-headline-sm text-headline-sm font-sans font-semibold text-on-surface">
              {l(
                "Inventory Optimization Policy (OR-8 · ABC Pareto · EOQ · Reorder Point)",
                "سياسة تحسين المخزون (OR-8 · تصنيف ABC · كمية الطلب الاقتصادي EOQ · نقطة إعادة الطلب)"
              )}
            </h2>
            <div className="overflow-x-auto rounded-lg bg-surface-container-lowest">
              <table className="w-full text-start border-collapse">
                <thead>
                  <tr className="bg-surface-container-low text-outline text-[10px] uppercase h-9">
                    <th className="px-3 py-2">SKU</th>
                    <th className="px-3 py-2">{l("Item", "الصنف")}</th>
                    <th className="px-3 py-2 text-center">ABC</th>
                    <th className="px-3 py-2 text-end">EOQ</th>
                    <th className="px-3 py-2 text-end">{l("Safety Stock", "مخزون الأمان")}</th>
                    <th className="px-3 py-2 text-end">{l("ROP", "نقطة الطلب")}</th>
                    <th className="px-3 py-2 text-end">{l("Days Supply", "أيام التغطية")}</th>
                    <th className="px-3 py-2 text-center">{l("Action", "الإجراء")}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-surface-container-high/40">
                  {props.inventoryPolicies.length === 0 ? (
                    <tr>
                      <td colSpan={8} className="px-4 py-5 text-center text-outline">
                        {l("No inventory SKUs found.", "لا توجد أصناف مخزون مسجلة.")}
                      </td>
                    </tr>
                  ) : (
                    props.inventoryPolicies.map((p) => (
                      <tr key={p.id}>
                        <td className="px-3 py-2 text-secondary font-bold">{p.sku}</td>
                        <td className="px-3 py-2 font-sans">{p.name}</td>
                        <td className="px-3 py-2 text-center font-bold">{p.abcClass}</td>
                        <td className="px-3 py-2 text-end">{fmtInt(p.eoq)}</td>
                        <td className="px-3 py-2 text-end">{fmtInt(p.safetyStock)}</td>
                        <td className="px-3 py-2 text-end font-bold">{fmtInt(p.reorderPoint)}</td>
                        <td className="px-3 py-2 text-end">{fmt(p.daysOfSupply, 1, l("d", "ي"))}</td>
                        <td className="px-3 py-2 text-center">
                          {p.needsReorder ? (
                            <span className="px-2 py-0.5 rounded bg-error/15 text-error font-bold uppercase text-[10px]">
                              {l(`ORDER ${p.eoq}`, `اطلب ${p.eoq}`)}
                            </span>
                          ) : (
                            <span className="text-tertiary">{l("OK", "كافٍ")}</span>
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
              {l("Capacity Expansion Controls (OR-11)", "ضوابط توسعة الطاقة الإنتاجية (OR-11)")}
            </h2>
            <div>
              <label className="flex justify-between mb-1"><span>{l("Active Multi-Wire Saws", "المناشير النشطة")}</span><strong className="text-secondary">{simSaws}</strong></label>
              <input type="range" min={1} max={6} value={simSaws} onChange={(e) => setSimSaws(Number(e.target.value))} className="w-full accent-secondary" />
            </div>
            <div>
              <label className="flex justify-between mb-1"><span>{l("Operating Shift Hours / Day", "ساعات التشغيل / اليوم")}</span><strong className="text-secondary">{simShiftH}h</strong></label>
              <input type="range" min={8} max={24} step={2} value={simShiftH} onChange={(e) => setSimShiftH(Number(e.target.value))} className="w-full accent-secondary" />
            </div>
            <div>
              <label className="flex justify-between mb-1"><span>{l("Work Days / Week", "أيام العمل / الأسبوع")}</span><strong className="text-secondary">{simDaysWk} {l("days", "أيام")}</strong></label>
              <input type="range" min={5} max={7} value={simDaysWk} onChange={(e) => setSimDaysWk(Number(e.target.value))} className="w-full accent-secondary" />
            </div>
            <div>
              <label className="flex justify-between mb-1"><span>{l("Target Utilization", "نسبة التشغيل المستهدفة")}</span><strong className="text-secondary">{simUtil}%</strong></label>
              <input type="range" min={40} max={95} value={simUtil} onChange={(e) => setSimUtil(Number(e.target.value))} className="w-full accent-secondary" />
            </div>
          </div>

          <div className="lg:col-span-7 bg-surface-container rounded-xl p-space-md border border-outline-variant/60 space-y-4">
            <h2 className="font-headline-sm text-headline-sm font-sans font-semibold text-on-surface">
              {l("Baseline vs What-If Scenario Impact", "مقارنة الوضع الحالي بسيناريو التوسعة")}
            </h2>
            <div className="grid grid-cols-2 gap-3">
              {[
                {
                  label: l("Weekly Cutting Hours", "ساعات القص الأسبوعية"),
                  base: fmt(baselineSim.weeklyCuttingHours, 0, "h"),
                  next: fmt(scenarioSim.weeklyCuttingHours, 0, "h"),
                },
                {
                  label: l("Monthly Area Capacity", "طاقة المساحة الشهرية"),
                  base: fmt(baselineSim.monthlyAreaCapacityM2, 0, "m²"),
                  next: fmt(scenarioSim.monthlyAreaCapacityM2, 0, "m²"),
                },
                {
                  label: l("Open Backlog Clear Time", "زمن إنهاء الطلبات المتراكمة"),
                  base: fmt(baselineSim.backlogClearDays, 1, l("days", "يوم")),
                  next: fmt(scenarioSim.backlogClearDays, 1, l("days", "يوم")),
                },
                {
                  label: l("Monthly Contribution", "هامش المساهمة الشهري"),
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
