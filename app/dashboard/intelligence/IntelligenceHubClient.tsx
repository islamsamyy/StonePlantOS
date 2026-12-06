"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useLocale } from "@/app/components/LocaleProvider";
import { usePlatformConfig } from "@/app/components/PlatformConfigProvider";
import { formatMoney } from "@/lib/platform-config";
import { PageHeroBanner } from "@/app/dashboard/components/PageHeroBanner";
import {
  simulatePlantWhatIf,
  type CopqSummary,
  type EnergyEsgSummary,
  type GrooveQualityBand,
  type LiveCutEtaCard,
  type NormalizedOperatorRow,
  type QuarryProfitRow,
  type SixBigLossesSummary,
  type StoneFrontierRow,
  type WhatIfBaseline,
  type WhatIfControls,
  type WireBatchRoiRow,
  type YardAgingBucket,
} from "@/lib/analytics/plant-intelligence";

type IntelTab = "losses" | "profit" | "physics" | "live";

const TABS: Array<{ id: IntelTab; icon: string; en: string; ar: string }> = [
  {
    id: "losses",
    icon: "waterfall_chart",
    en: "OEE Loss Waterfall & Digital Twin",
    ar: "شلال خسائر OEE ومحاكي الربحية",
  },
  {
    id: "profit",
    icon: "account_balance_wallet",
    en: "Quarry P&L, COPQ & Yard Aging",
    ar: "ربحية المحاجر والجودة وعمر المخزون",
  },
  {
    id: "physics",
    icon: "science",
    en: "Cutting Physics, Wire ROI & Fair Operators",
    ar: "فيزياء النشر وعائد السلك وعدالة المشغلين",
  },
  {
    id: "live",
    icon: "radar",
    en: "Cut ETA, Wire-Break Risk & Energy ESG",
    ar: "توقع الانتهاء وخطر القطع والطاقة ESG",
  },
];

export interface IntelligenceHubProps {
  sixBigLosses: SixBigLossesSummary;
  whatIfBaseline: WhatIfBaseline;
  quarries: QuarryProfitRow[];
  copq: CopqSummary;
  aging: YardAgingBucket[];
  totalYardCapital: number;
  frontier: StoneFrontierRow[];
  wireBatchRoi: WireBatchRoiRow[];
  operators: NormalizedOperatorRow[];
  grooveQuality: GrooveQualityBand[];
  liveCuts: LiveCutEtaCard[];
  energyEsg: EnergyEsgSummary;
  opsAnalyzed: number;
}

export default function IntelligenceHubClient(props: IntelligenceHubProps) {
  const { l } = useLocale();
  const { config } = usePlatformConfig();
  const loc = config.localization_config;
  const money = (v: number) => formatMoney(v, loc);

  const [activeTab, setActiveTab] = useState<IntelTab>("losses");
  const [controls, setControls] = useState<WhatIfControls>({
    smedReductionPct: 30,
    stopReductionPct: 25,
    speedGainPct: 5,
    wireCostDeltaPct: 0,
    extraSaws: 0,
  });

  const sim = useMemo(
    () => simulatePlantWhatIf(props.whatIfBaseline, controls),
    [props.whatIfBaseline, controls]
  );

  const biggestLeak = props.sixBigLosses.biggestMoneyLeak;

  return (
    <div className="space-y-5">
      <PageHeroBanner
        icon="insights"
        iconColorClass="text-secondary"
        sectionTag={l("EXECUTIVE INTELLIGENCE", "ذكاء المصنع والاقتصاديات")}
        title={l(
          "Plant Intelligence & Economics Hub",
          "مركز ذكاء المصنع واقتصاديات النشر"
        )}
        badge={
          <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-secondary/15 text-secondary border border-secondary/30 text-xs font-mono font-semibold">
            {props.opsAnalyzed} {l("ops analyzed", "عملية محللة")}
          </span>
        }
        description={l(
          "Six Big Losses OEE waterfall in currency, interactive What-If Digital Twin profit simulator, Block-to-Cash quarry margin, COPQ & yard capital aging, speed-vs-wire physics, fair stone-normalized operator scoring, live cut ETA, wire-break risk, and ESG energy analytics.",
          "شلال الخسائر الست للـ OEE بالساعات والمال، محاكي الربحية التفاعلي، ربحية المحاجر والكتل وتكلفة سوء الجودة، منحنى السرعة مقابل السلك، عدالة تقييم المشغلين، توقع وقت انتهاء النشر، خطر قطع السلك، وتحليلات الطاقة والبصمة الكربونية."
        )}
      />

      {/* Executive Headline KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="rounded-xl bg-surface-container-low border border-error/35 p-4">
          <div className="text-[11px] text-on-surface-variant">
            {l("Actionable OEE Loss (Currency)", "قيمة خسائر OEE القابلة للاسترداد")}
          </div>
          <div className="font-mono text-2xl font-extrabold text-error mt-1" dir="ltr">
            {money(props.sixBigLosses.totalFinancialLoss)}
          </div>
          <div className="text-[11px] text-on-surface-variant mt-0.5" dir="ltr">
            {props.sixBigLosses.totalLostHours.toLocaleString()} h
          </div>
        </div>

        <div className="rounded-xl bg-surface-container-low border border-warning/35 p-4">
          <div className="text-[11px] text-on-surface-variant">
            {l("Cost of Poor Quality (COPQ)", "تكلفة سوء الجودة (COPQ)")}
          </div>
          <div className="font-mono text-2xl font-extrabold text-warning mt-1" dir="ltr">
            {money(props.copq.totalCopq)}
          </div>
          <div className="text-[11px] text-on-surface-variant mt-0.5">
            {l("First-Pass Yield:", "النجاح من المرة الأولى:")}{" "}
            <strong className="font-mono text-on-surface" dir="ltr">
              {props.copq.firstPassYieldPct}%
            </strong>
          </div>
        </div>

        <div className="rounded-xl bg-surface-container-low border border-secondary/35 p-4">
          <div className="text-[11px] text-on-surface-variant">
            {l("Working Capital in Yard", "رأس المال المجمّد بالساحة والمخزون")}
          </div>
          <div className="font-mono text-2xl font-extrabold text-secondary mt-1" dir="ltr">
            {money(props.totalYardCapital)}
          </div>
          <div className="text-[11px] text-on-surface-variant mt-0.5">
            {l("Raw blocks + finished bundles", "كتل خام + ربطات جاهزة")}
          </div>
        </div>

        <div className="rounded-xl bg-surface-container-low border border-tertiary/35 p-4">
          <div className="text-[11px] text-on-surface-variant">
            {l("Carbon Intensity (ESG)", "البصمة الكربونية لكل متر مربع")}
          </div>
          <div className="font-mono text-2xl font-extrabold text-tertiary mt-1" dir="ltr">
            {props.energyEsg.co2KgPerM2} kg CO₂/m²
          </div>
          <div className="text-[11px] text-on-surface-variant mt-0.5" dir="ltr">
            {props.energyEsg.avgKwhPerM2} kWh/m² · {props.energyEsg.totalCo2Tons} t CO₂
          </div>
        </div>
      </div>

      {/* 4-Tab Navigation */}
      <nav className="flex items-center gap-1.5 overflow-x-auto pb-1 border-b border-outline-variant/60">
        {TABS.map((tab) => {
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`shrink-0 px-3.5 py-2.5 rounded-t-xl text-xs font-semibold inline-flex items-center gap-2 border-b-2 transition cursor-pointer ${
                active
                  ? "bg-surface-container-low border-secondary text-on-surface"
                  : "border-transparent text-on-surface-variant hover:text-on-surface hover:bg-surface-container-low/50"
              }`}
            >
              <span
                className={`material-symbols-outlined text-[18px] ${
                  active ? "text-secondary" : ""
                }`}
              >
                {tab.icon}
              </span>
              {l(tab.en, tab.ar)}
            </button>
          );
        })}
      </nav>

      {/* ================================================================= */}
      {/* TAB 1: SIX BIG LOSSES WATERFALL + WHAT-IF DIGITAL TWIN            */}
      {/* ================================================================= */}
      {activeTab === "losses" && (
        <div className="space-y-5">
          {/* Six Big Losses Waterfall */}
          <section className="rounded-xl bg-surface-container-low border border-outline-variant/70 p-4 sm:p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-semibold text-on-surface flex items-center gap-2">
                  <span className="material-symbols-outlined text-[18px] text-error">
                    waterfall_chart
                  </span>
                  {l(
                    "Six Big Losses OEE Waterfall (Hours & Financial Opportunity Cost)",
                    "شلال الخسائر الست الكبرى للـ OEE (بالساعات والقيمة المالية الضائعة)"
                  )}
                </h3>
                <p className="text-xs text-on-surface-variant">
                  {l(
                    `Valued at ${money(props.sixBigLosses.valueRatePerHour)} contribution per productive saw-hour.`,
                    `تم التقييم على أساس ${money(props.sixBigLosses.valueRatePerHour)} هامش مساهمة لكل ساعة نشر منتجة.`
                  )}
                </p>
              </div>
              {biggestLeak && (
                <span className="px-3 py-1 rounded-full bg-error/15 border border-error/40 text-error text-xs font-bold">
                  {l("Top Leak:", "أكبر نزيف:")}{" "}
                  {l(biggestLeak.labelEn, biggestLeak.labelAr)} (
                  {money(biggestLeak.financialImpact)})
                </span>
              )}
            </div>

            <div className="space-y-2.5">
              {props.sixBigLosses.bars.map((bar) => {
                const barColor =
                  bar.tone === "emerald"
                    ? "bg-tertiary"
                    : bar.tone === "rose"
                      ? "bg-error"
                      : bar.tone === "amber"
                        ? "bg-warning"
                        : bar.tone === "sky"
                          ? "bg-sky-500"
                          : "bg-secondary";
                return (
                  <div
                    key={bar.id}
                    className="rounded-lg bg-surface-container/60 border border-outline-variant/50 p-3 space-y-1.5"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                      <span
                        className={`font-semibold ${
                          bar.kind === "net"
                            ? "text-tertiary"
                            : bar.kind === "total"
                              ? "text-on-surface"
                              : "text-on-surface"
                        }`}
                      >
                        {l(bar.labelEn, bar.labelAr)}
                      </span>
                      <div className="flex items-center gap-3 font-mono text-xs" dir="ltr">
                        <span className="text-on-surface font-bold">
                          {bar.hours.toLocaleString()} h
                        </span>
                        <span className="text-on-surface-variant">
                          ({bar.pctOfCalendar}%)
                        </span>
                        {bar.kind === "loss" && bar.financialImpact > 0 && (
                          <span className="px-2 py-0.5 rounded bg-error/15 text-error font-bold">
                            -{money(bar.financialImpact)}
                          </span>
                        )}
                        {bar.kind === "net" && (
                          <span className="px-2 py-0.5 rounded bg-tertiary/15 text-tertiary font-bold">
                            {money(bar.financialImpact)}
                          </span>
                        )}
                      </div>
                    </div>
                    <div className="h-2.5 w-full rounded-full bg-surface-container-highest overflow-hidden">
                      <div
                        className={`h-full rounded-full transition-all ${barColor}`}
                        style={{
                          width: `${Math.min(100, Math.max(bar.hours > 0 ? 1.5 : 0, bar.pctOfCalendar))}%`,
                        }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          {/* Interactive Digital Twin What-If Profit Simulator */}
          <section className="rounded-xl bg-surface-container-low border border-outline-variant/70 p-4 sm:p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-semibold text-on-surface flex items-center gap-2">
                  <span className="material-symbols-outlined text-[18px] text-secondary">
                    tune
                  </span>
                  {l(
                    "Interactive 'What-If' Plant Profit Simulator (Digital Twin)",
                    "محاكي الربحية التفاعلي «ماذا لو؟» (التوأم الرقمي للمصنع)"
                  )}
                </h3>
                <p className="text-xs text-on-surface-variant">
                  {l(
                    "Drag sliders to simulate SMED improvements, downtime cuts, cutting speed tuning, wire savings, or adding saws.",
                    "حرّك المنزلقات لمحاكاة أثر تقليل وقت التبديل SMED أو خفض الأعطال أو تحسين السرعة أو إضافة منشار جديد على صافي الربح السنوي."
                  )}
                </p>
              </div>
              <button
                type="button"
                onClick={() =>
                  setControls({
                    smedReductionPct: 0,
                    stopReductionPct: 0,
                    speedGainPct: 0,
                    wireCostDeltaPct: 0,
                    extraSaws: 0,
                  })
                }
                className="px-2.5 py-1 rounded-lg bg-surface-container border border-outline-variant/60 text-xs text-on-surface-variant hover:text-on-surface cursor-pointer"
              >
                {l("Reset Baseline", "إعادة للوضع الحالي")}
              </button>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
              {/* Sliders (7 cols) */}
              <div className="lg:col-span-7 space-y-3.5">
                <label className="block space-y-1">
                  <div className="flex justify-between text-xs">
                    <span>{l("SMED Changeover Reduction", "تقليل زمن التبديل (SMED)")}</span>
                    <strong className="font-mono text-secondary" dir="ltr">
                      -{controls.smedReductionPct}%
                    </strong>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={70}
                    step={5}
                    value={controls.smedReductionPct}
                    onChange={(e) =>
                      setControls((c) => ({
                        ...c,
                        smedReductionPct: Number(e.target.value),
                      }))
                    }
                    className="w-full accent-secondary"
                  />
                </label>

                <label className="block space-y-1">
                  <div className="flex justify-between text-xs">
                    <span>{l("Unplanned Stop Reduction", "خفض التوقفات غير المخططة")}</span>
                    <strong className="font-mono text-secondary" dir="ltr">
                      -{controls.stopReductionPct}%
                    </strong>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={70}
                    step={5}
                    value={controls.stopReductionPct}
                    onChange={(e) =>
                      setControls((c) => ({
                        ...c,
                        stopReductionPct: Number(e.target.value),
                      }))
                    }
                    className="w-full accent-secondary"
                  />
                </label>

                <label className="block space-y-1">
                  <div className="flex justify-between text-xs">
                    <span>{l("Cutting Speed Tuning (includes wear tradeoff)", "تعديل سرعة النشر (شامل معامل تآكل السلك)")}</span>
                    <strong className="font-mono text-secondary" dir="ltr">
                      {controls.speedGainPct >= 0 ? "+" : ""}
                      {controls.speedGainPct}%
                    </strong>
                  </div>
                  <input
                    type="range"
                    min={-10}
                    max={25}
                    step={1}
                    value={controls.speedGainPct}
                    onChange={(e) =>
                      setControls((c) => ({
                        ...c,
                        speedGainPct: Number(e.target.value),
                      }))
                    }
                    className="w-full accent-secondary"
                  />
                </label>

                <label className="block space-y-1">
                  <div className="flex justify-between text-xs">
                    <span>{l("Diamond Wire Cost / Efficiency Delta", "تغير تكلفة / كفاءة السلك الماسي")}</span>
                    <strong className="font-mono text-secondary" dir="ltr">
                      {controls.wireCostDeltaPct >= 0 ? "+" : ""}
                      {controls.wireCostDeltaPct}%
                    </strong>
                  </div>
                  <input
                    type="range"
                    min={-25}
                    max={25}
                    step={1}
                    value={controls.wireCostDeltaPct}
                    onChange={(e) =>
                      setControls((c) => ({
                        ...c,
                        wireCostDeltaPct: Number(e.target.value),
                      }))
                    }
                    className="w-full accent-secondary"
                  />
                </label>

                <label className="block space-y-1">
                  <div className="flex justify-between text-xs">
                    <span>{l("Fleet Expansion (Add Extra Multi-Wire Saws)", "التوسع (إضافة مناشير سلك متعددة إضافية)")}</span>
                    <strong className="font-mono text-secondary" dir="ltr">
                      +{controls.extraSaws} ({props.whatIfBaseline.activeSaws + controls.extraSaws} total)
                    </strong>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={3}
                    step={1}
                    value={controls.extraSaws}
                    onChange={(e) =>
                      setControls((c) => ({
                        ...c,
                        extraSaws: Number(e.target.value),
                      }))
                    }
                    className="w-full accent-secondary"
                  />
                </label>
              </div>

              {/* Projected Outcomes Card (5 cols) */}
              <div className="lg:col-span-5 rounded-xl bg-surface-container border border-secondary/40 p-4 flex flex-col justify-between gap-3">
                <div>
                  <div className="text-[11px] uppercase font-bold tracking-wider text-secondary">
                    {l("Projected Annual Profit Impact", "الأثر المتوقع على صافي الربح السنوي")}
                  </div>
                  <div
                    className={`font-mono text-3xl sm:text-4xl font-extrabold mt-1 ${
                      sim.annualProfitDelta >= 0 ? "text-tertiary" : "text-error"
                    }`}
                    dir="ltr"
                  >
                    {sim.annualProfitDelta >= 0 ? "+" : ""}
                    {money(sim.annualProfitDelta)}
                  </div>
                  <div className="text-xs text-on-surface-variant font-mono mt-0.5" dir="ltr">
                    {sim.monthlyProfitDelta >= 0 ? "+" : ""}
                    {money(sim.monthlyProfitDelta)} / mo · +{sim.recoveredHoursPerMonth} saw-h/mo
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2 pt-3 border-t border-outline-variant/50 text-xs">
                  <div className="rounded-lg bg-surface-container-low p-2.5">
                    <div className="text-[10px] text-on-surface-variant">
                      {l("Projected Monthly m²", "الإنتاج الشهري المتوقع")}
                    </div>
                    <div className="font-mono text-sm font-bold text-on-surface mt-0.5" dir="ltr">
                      {sim.projectedMonthlyAreaM2.toLocaleString()} m²
                    </div>
                  </div>
                  <div className="rounded-lg bg-surface-container-low p-2.5">
                    <div className="text-[10px] text-on-surface-variant">
                      {l("Projected OEE", "الـ OEE المتوقع")}
                    </div>
                    <div className="font-mono text-sm font-bold text-tertiary mt-0.5" dir="ltr">
                      {sim.projectedOeePct}%
                    </div>
                  </div>
                  <div className="rounded-lg bg-surface-container-low p-2.5">
                    <div className="text-[10px] text-on-surface-variant">
                      {l("Projected Cost / m²", "التكلفة المتوقعة / m²")}
                    </div>
                    <div className="font-mono text-sm font-bold text-on-surface mt-0.5" dir="ltr">
                      {money(sim.projectedCostPerM2)}
                    </div>
                  </div>
                  <div className="rounded-lg bg-surface-container-low p-2.5">
                    <div className="text-[10px] text-on-surface-variant">
                      {l("Baseline Monthly Profit", "الربح الشهري الحالي")}
                    </div>
                    <div className="font-mono text-sm font-bold text-on-surface-variant mt-0.5" dir="ltr">
                      {money(sim.baselineMonthlyProfit)}
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </section>
        </div>
      )}

      {/* ================================================================= */}
      {/* TAB 2: QUARRY P&L, COPQ & YARD WORKING CAPITAL AGING              */}
      {/* ================================================================= */}
      {activeTab === "profit" && (
        <div className="space-y-5">
          {/* COPQ Breakdown */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <div className="rounded-xl bg-surface-container-low border border-outline-variant/70 p-4">
              <div className="text-xs text-on-surface-variant">
                {l("Rejected Slabs Scrap Cost", "خسارة الألواح المرفوضة (الهالك)")}
              </div>
              <div className="font-mono text-2xl font-bold text-error mt-1" dir="ltr">
                {money(props.copq.rejectCost)}
              </div>
              <div className="text-[11px] text-on-surface-variant mt-0.5" dir="ltr">
                {props.copq.rejectedSlabs} slabs · {props.copq.rejectedAreaM2} m²
              </div>
            </div>
            <div className="rounded-xl bg-surface-container-low border border-outline-variant/70 p-4">
              <div className="text-xs text-on-surface-variant">
                {l("Grade B/C Downgrade Loss", "خسارة تراجع الدرجة (B / C)")}
              </div>
              <div className="font-mono text-2xl font-bold text-warning mt-1" dir="ltr">
                {money(props.copq.downgradeLoss)}
              </div>
              <div className="text-[11px] text-on-surface-variant mt-0.5" dir="ltr">
                {props.copq.downgradeAreaM2} m² downgraded
              </div>
            </div>
            <div className="rounded-xl bg-surface-container-low border border-outline-variant/70 p-4">
              <div className="text-xs text-on-surface-variant">
                {l("First-Pass Yield (FPY)", "نسبة النجاح من المرة الأولى (FPY)")}
              </div>
              <div className="font-mono text-2xl font-bold text-tertiary mt-1" dir="ltr">
                {props.copq.firstPassYieldPct}%
              </div>
              <div className="text-[11px] text-on-surface-variant mt-0.5">
                {l("Target ≥ 97.5%", "الهدف ≥ 97.5%")}
              </div>
            </div>
          </div>

          {/* Quarry & Stone Block-to-Cash P&L */}
          <section className="rounded-xl bg-surface-container-low border border-outline-variant/70 overflow-hidden">
            <div className="px-4 py-3 border-b border-outline-variant/50 flex items-center justify-between">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-on-surface">
                {l(
                  "Block-to-Cash Quarry & Stone Profitability (Lot P&L)",
                  "ربحية المحاجر والكتل من الشراء حتى الألواح (Block-to-Cash P&L)"
                )}
              </h3>
              <Link href="/dashboard/block-yard" className="text-xs text-secondary hover:underline font-semibold">
                {l("Manage Block Yard →", "إدارة ساحة الكتل ←")}
              </Link>
            </div>
            {props.quarries.length === 0 ? (
              <div className="p-6 text-center text-xs text-on-surface-variant">
                {l(
                  "Register raw blocks & slab bundles in Block Yard to unlock Quarry P&L.",
                  "سجّل الكتل الخام وربطات الألواح في ساحة الكتل لتفعيل تحليل ربحية المحاجر."
                )}
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead className="bg-surface-container text-on-surface-variant">
                    <tr>
                      <th className="text-start px-3 py-2">{l("Quarry / Stone", "المحجر / الحجر")}</th>
                      <th className="text-end px-3 py-2">{l("Blocks", "الكتل")}</th>
                      <th className="text-end px-3 py-2">{l("Area m²", "المساحة")}</th>
                      <th className="text-end px-3 py-2">{l("Grade-A %", "درجة A %")}</th>
                      <th className="text-end px-3 py-2">{l("Block Cost", "شراء الكتل")}</th>
                      <th className="text-end px-3 py-2">{l("Est. Revenue", "الإيراد المقدر")}</th>
                      <th className="text-end px-3 py-2">{l("Net Margin", "صافي الهامش")}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-outline-variant/40">
                    {props.quarries.map((q) => (
                      <tr key={q.quarry} className="hover:bg-surface-container/40">
                        <td className="px-3 py-2 font-semibold">{q.quarry}</td>
                        <td className="px-3 py-2 text-end font-mono">{q.blockCount}</td>
                        <td className="px-3 py-2 text-end font-mono" dir="ltr">
                          {q.totalAreaM2} m²
                        </td>
                        <td className="px-3 py-2 text-end font-mono" dir="ltr">
                          <span className={q.gradeAPct >= 80 ? "text-tertiary" : "text-warning"}>
                            {q.gradeAPct}%
                          </span>
                        </td>
                        <td className="px-3 py-2 text-end font-mono" dir="ltr">
                          {money(q.purchaseCost)}
                        </td>
                        <td className="px-3 py-2 text-end font-mono" dir="ltr">
                          {money(q.estRevenue)}
                        </td>
                        <td className="px-3 py-2 text-end font-mono font-bold" dir="ltr">
                          <span className={q.netMargin >= 0 ? "text-tertiary" : "text-error"}>
                            {money(q.netMargin)} ({q.marginPct}%)
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          {/* Yard Working Capital Aging */}
          <section className="rounded-xl bg-surface-container-low border border-outline-variant/70 p-4 space-y-3">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-on-surface">
              {l(
                "Yard Working Capital Aging (Slow-Moving Cash Freeze)",
                "عُمر المخزون ورأس المال المجمّد بالساحة"
              )}
            </h3>
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
              {props.aging.map((bk) => {
                const isOld = bk.bucket === "90+d" && bk.totalCapital > 0;
                return (
                  <div
                    key={bk.bucket}
                    className={`rounded-xl border p-3.5 ${
                      isOld
                        ? "bg-error/10 border-error/40"
                        : "bg-surface-container border-outline-variant/60"
                    }`}
                  >
                    <div className="flex items-center justify-between text-xs font-mono font-bold">
                      <span>{bk.bucket}</span>
                      {isOld && (
                        <span className="text-[10px] px-1.5 py-0.5 rounded bg-error text-white">
                          {l("SLOW", "راكد")}
                        </span>
                      )}
                    </div>
                    <div className="font-mono text-xl font-extrabold text-on-surface mt-1.5" dir="ltr">
                      {money(bk.totalCapital)}
                    </div>
                    <div className="text-[11px] text-on-surface-variant mt-1 space-y-0.5">
                      <div>
                        {l("Raw blocks:", "كتل خام:")} {bk.rawBlockCount} ({money(bk.rawCapital)})
                      </div>
                      <div>
                        {l("Slab bundles:", "ربطات ألواح:")} {bk.bundleCount} ({money(bk.bundleCapital)})
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        </div>
      )}

      {/* ================================================================= */}
      {/* TAB 3: CUTTING PHYSICS, WIRE ROI, FAIR OPERATORS & GROOVE QUALITY */}
      {/* ================================================================= */}
      {activeTab === "physics" && (
        <div className="space-y-5">
          {/* Speed vs Wire-Wear Optimal Frontier */}
          <section className="rounded-xl bg-surface-container-low border border-outline-variant/70 overflow-hidden">
            <div className="px-4 py-3 border-b border-outline-variant/50">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-on-surface">
                {l(
                  "Optimal Speed vs. Wire-Wear Frontier (Cost-Minimizing Recipe per Stone)",
                  "منحنى السرعة المثلى مقابل تآكل السلك (أقل تكلفة لكل متر مربع حسب نوع الرخام)"
                )}
              </h3>
            </div>
            {props.frontier.length === 0 ? (
              <div className="p-6 text-center text-xs text-on-surface-variant">
                {l(
                  "Need ≥ 3 completed operations per stone type to compute speed-cost frontier.",
                  "يلزم 3 عمليات مكتملة على الأقل لكل نوع رخام لحساب منحنى السرعة الأمثل."
                )}
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead className="bg-surface-container text-on-surface-variant">
                    <tr>
                      <th className="text-start px-3 py-2">{l("Stone Type", "نوع الرخام")}</th>
                      <th className="text-center px-3 py-2">{l("Ops", "عمليات")}</th>
                      <th className="text-start px-3 py-2">{l("Slow Band", "النطاق البطيء")}</th>
                      <th className="text-start px-3 py-2">{l("Mid Band", "النطاق المتوسط")}</th>
                      <th className="text-start px-3 py-2">{l("Fast Band", "النطاق السريع")}</th>
                      <th className="text-end px-3 py-2">{l("Optimal Speed", "السرعة المثلى")}</th>
                      <th className="text-end px-3 py-2">{l("Potential Saving", "التوفير المحتمل")}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-outline-variant/40">
                    {props.frontier.map((row) => {
                      const fmtBand = (
                        b: StoneFrontierRow["slowBand"],
                        isBest: boolean
                      ) =>
                        b ? (
                          <span
                            className={`font-mono text-[11px] px-1.5 py-0.5 rounded ${
                              isBest
                                ? "bg-tertiary/15 text-tertiary font-bold"
                                : "text-on-surface-variant"
                            }`}
                            dir="ltr"
                          >
                            {b.avgSpeed} m²/h · {money(b.avgCostM2)}
                          </span>
                        ) : (
                          "—"
                        );
                      return (
                        <tr key={row.stoneName} className="hover:bg-surface-container/40">
                          <td className="px-3 py-2 font-semibold">{row.stoneName}</td>
                          <td className="px-3 py-2 text-center font-mono">{row.opsCount}</td>
                          <td className="px-3 py-2">{fmtBand(row.slowBand, row.optimalBand === "slow")}</td>
                          <td className="px-3 py-2">{fmtBand(row.midBand, row.optimalBand === "mid")}</td>
                          <td className="px-3 py-2">{fmtBand(row.fastBand, row.optimalBand === "fast")}</td>
                          <td className="px-3 py-2 text-end font-mono font-bold text-tertiary" dir="ltr">
                            {row.recommendedSpeedM2H} m²/h
                          </td>
                          <td className="px-3 py-2 text-end font-mono text-secondary" dir="ltr">
                            {money(row.potentialSavingsPerM2)} / m²
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          {/* Stone-Normalized Fair Operator Index + Groove Quality Correlation */}
          <div className="grid grid-cols-1 xl:grid-cols-12 gap-4">
            <section className="xl:col-span-7 rounded-xl bg-surface-container-low border border-outline-variant/70 overflow-hidden">
              <div className="px-4 py-3 border-b border-outline-variant/50">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-on-surface">
                  {l(
                    "Stone-Normalized Fair Operator Scorecard (100% = Stone Peer Avg)",
                    "بطاقة الأداء العادل للمشغلين الموزونة بنوع الحجر (100% = متوسط الحجر)"
                  )}
                </h3>
              </div>
              {props.operators.length === 0 ? (
                <div className="p-6 text-center text-xs text-on-surface-variant">
                  {l("Not enough multi-op operator records yet.", "لا توجد بيانات كافية بعد.")}
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-xs">
                    <thead className="bg-surface-container text-on-surface-variant">
                      <tr>
                        <th className="text-start px-3 py-2">{l("Operator", "المشغل")}</th>
                        <th className="text-end px-2 py-2">{l("Ops", "عمليات")}</th>
                        <th className="text-end px-2 py-2">{l("Speed Index", "مؤشر السرعة")}</th>
                        <th className="text-end px-2 py-2">{l("Wire Index", "كفاءة السلك")}</th>
                        <th className="text-end px-2 py-2">{l("Stops/10h", "توقف/10س")}</th>
                        <th className="text-end px-3 py-2">{l("Fair Score", "التقييم العادل")}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-outline-variant/40">
                      {props.operators.slice(0, 12).map((op) => (
                        <tr key={op.operator} className="hover:bg-surface-container/40">
                          <td className="px-3 py-2 font-semibold">{op.operator}</td>
                          <td className="px-2 py-2 text-end font-mono">{op.opsCount}</td>
                          <td className="px-2 py-2 text-end font-mono" dir="ltr">
                            <span className={op.speedIndexPct >= 100 ? "text-tertiary" : "text-warning"}>
                              {op.speedIndexPct}%
                            </span>
                          </td>
                          <td className="px-2 py-2 text-end font-mono" dir="ltr">
                            <span className={op.wireIndexPct >= 100 ? "text-tertiary" : "text-warning"}>
                              {op.wireIndexPct}%
                            </span>
                          </td>
                          <td className="px-2 py-2 text-end font-mono" dir="ltr">
                            {op.stopsPer10CutH}
                          </td>
                          <td className="px-3 py-2 text-end font-mono font-bold text-secondary" dir="ltr">
                            {op.fairCompositeScore} / 100
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>

            {/* Groove Age vs Slab Quality */}
            <section className="xl:col-span-5 rounded-xl bg-surface-container-low border border-outline-variant/70 overflow-hidden">
              <div className="px-4 py-3 border-b border-outline-variant/50">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-on-surface">
                  {l(
                    "Roller Groove-Age vs. Slab Bow & Thickness Spread",
                    "علاقة عمر جروف الرولر بانحراف وتفاوت سمك الألواح"
                  )}
                </h3>
              </div>
              <div className="p-3 space-y-2">
                {props.grooveQuality.map((g) => (
                  <div
                    key={g.band}
                    className={`rounded-lg border p-3 flex items-center justify-between gap-2 text-xs ${
                      g.status === "regroove"
                        ? "bg-error/10 border-error/40"
                        : g.status === "watch"
                          ? "bg-warning/10 border-warning/40"
                          : "bg-surface-container border-outline-variant/50"
                    }`}
                  >
                    <div>
                      <div className="font-mono font-bold text-on-surface">{g.band}</div>
                      <div className="text-[11px] text-on-surface-variant">
                        {g.samples} {l("QC checks", "فحص جودة")} · {g.totalRejectedSlabs}{" "}
                        {l("rejected", "مرفوض")}
                      </div>
                    </div>
                    <div className="text-end font-mono" dir="ltr">
                      <div className="font-bold text-on-surface">
                        Δ {g.avgSpreadMm} mm
                      </div>
                      <div className="text-[10px] text-on-surface-variant">
                        Bow: {g.avgBowMm !== null ? `${g.avgBowMm} mm` : "—"}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </section>
          </div>

          {/* Wire Batch ROI Leaderboard */}
          <section className="rounded-xl bg-surface-container-low border border-outline-variant/70 overflow-hidden">
            <div className="px-4 py-3 border-b border-outline-variant/50">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-on-surface">
                {l(
                  "Diamond Wire Batch ROI Ranking (Lowest True Wire Cost per m² First)",
                  "ترتيب عائد بكرات السلك الماسي (الأقل تكلفة حقيقية للمتر المربع أولاً)"
                )}
              </h3>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead className="bg-surface-container text-on-surface-variant">
                  <tr>
                    <th className="text-start px-3 py-2">{l("Wire Serial", "رقم البكرة")}</th>
                    <th className="text-end px-3 py-2">{l("Ops", "عمليات")}</th>
                    <th className="text-end px-3 py-2">{l("Total Area", "إجمالي المساحة")}</th>
                    <th className="text-end px-3 py-2">{l("Wear m/m²", "استهلاك السلك")}</th>
                    <th className="text-end px-3 py-2">{l("Wire Cost / m²", "تكلفة السلك / m²")}</th>
                    <th className="text-end px-3 py-2">{l("Avg Speed", "متوسط السرعة")}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-outline-variant/40">
                  {props.wireBatchRoi.map((w) => (
                    <tr key={w.wireSerial} className="hover:bg-surface-container/40">
                      <td className="px-3 py-2 font-mono font-bold">
                        <Link
                          href={`/dashboard/wires/${encodeURIComponent(w.wireSerial)}`}
                          className="text-secondary hover:underline"
                        >
                          {w.wireSerial}
                        </Link>
                      </td>
                      <td className="px-3 py-2 text-end font-mono">{w.opsCount}</td>
                      <td className="px-3 py-2 text-end font-mono" dir="ltr">
                        {w.totalAreaM2.toLocaleString()} m²
                      </td>
                      <td className="px-3 py-2 text-end font-mono" dir="ltr">
                        {w.wirePerM2} m/m²
                      </td>
                      <td className="px-3 py-2 text-end font-mono font-bold text-tertiary" dir="ltr">
                        {money(w.wireCostPerM2)}
                      </td>
                      <td className="px-3 py-2 text-end font-mono" dir="ltr">
                        {w.avgSpeedM2H} m²/h
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      )}

      {/* ================================================================= */}
      {/* TAB 4: LIVE CUT ETA, WIRE-BREAK RISK & ENERGY ESG                 */}
      {/* ================================================================= */}
      {activeTab === "live" && (
        <div className="space-y-5">
          {/* Live Cut ETA & Wire-Break Risk Cards */}
          <section className="space-y-3">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-on-surface flex items-center gap-2">
              <span className="material-symbols-outlined text-[18px] text-secondary">
                radar
              </span>
              {l(
                "Live Cut Finish ETA (SMED Crane Staging) & Early Wire-Break Risk Monitor",
                "توقع ساعة انتهاء النشر (لتجهيز الونش) ومراقبة خطر انقطاع السلك المبكر"
              )}
            </h3>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {props.liveCuts.map((c) => (
                <div
                  key={c.operationId}
                  className={`rounded-xl border p-4 space-y-3 ${
                    c.breakRiskLevel === "critical"
                      ? "bg-error/10 border-error/45"
                      : c.breakRiskLevel === "elevated"
                        ? "bg-warning/10 border-warning/40"
                        : "bg-surface-container-low border-outline-variant/70"
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="flex items-center gap-2">
                        <Link
                          href={`/dashboard/operations/${c.operationId}`}
                          className="font-mono text-sm font-bold text-secondary hover:underline"
                        >
                          OP #{c.operationId}
                        </Link>
                        <span className="font-mono text-xs px-2 py-0.5 rounded bg-surface-container-highest text-on-surface">
                          {c.machineCode}
                        </span>
                      </div>
                      <div className="text-xs text-on-surface-variant mt-0.5">
                        {c.stoneName}
                      </div>
                    </div>

                    <div className="text-end font-mono">
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${
                          c.breakRiskLevel === "critical"
                            ? "bg-error text-white"
                            : c.breakRiskLevel === "elevated"
                              ? "bg-warning text-black"
                              : "bg-tertiary/15 text-tertiary"
                        }`}
                      >
                        {l("Break Risk:", "خطر القطع:")} {c.breakRiskScore}/100
                      </span>
                    </div>
                  </div>

                  <div className="space-y-1">
                    <div className="flex justify-between text-[11px] font-mono text-on-surface-variant" dir="ltr">
                      <span>
                        {c.elapsedHours}h / {c.expectedTotalHours}h ({c.progressPct}%)
                      </span>
                      <span>
                        {c.etaIso
                          ? `ETA: ${c.etaIso.slice(11, 16)} UTC (${c.remainingHours}h left)`
                          : l("Completed", "مكتمل")}
                      </span>
                    </div>
                    <div className="h-2 rounded-full bg-surface-container-highest overflow-hidden">
                      <div
                        className="h-full rounded-full bg-secondary"
                        style={{ width: `${c.progressPct}%` }}
                      />
                    </div>
                  </div>

                  {c.riskFactors.length > 0 && (
                    <div className="flex flex-wrap gap-1.5">
                      {c.riskFactors.map((rf) => (
                        <span
                          key={rf}
                          className="px-2 py-0.5 rounded bg-surface-container text-[10px] font-mono text-on-surface-variant border border-outline-variant/50"
                        >
                          {rf}
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              ))}
            </div>
          </section>

          {/* Energy Peak/Off-Peak & Hardness-Normalized kWh/m²/Mohs + ESG */}
          <section className="rounded-xl bg-surface-container-low border border-outline-variant/70 p-4 sm:p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-semibold text-on-surface flex items-center gap-2">
                  <span className="material-symbols-outlined text-[18px] text-tertiary">
                    eco
                  </span>
                  {l(
                    "Hardness-Normalized Energy (kWh/m²/Mohs), Peak Tariff & Carbon ESG",
                    "الطاقة الموزونة بالصلابة (kWh/m²/Mohs) وتعريفة الذروة والبصمة الكربونية"
                  )}
                </h3>
                <p className="text-xs text-on-surface-variant">
                  {l(
                    "High kWh/m² per Mohs hardness signals dull diamond beads or mechanical drag. Peak window = 17:00–22:00.",
                    "ارتفاع استهلاك الكهرباء لكل درجة صلابة ينبه مبكراً لتآكل الخرز الماسي أو احتكاك ميكانيكي."
                  )}
                </p>
              </div>
              <div className="flex items-center gap-3 font-mono text-xs" dir="ltr">
                <span className="px-2.5 py-1 rounded-lg bg-warning/15 text-warning font-bold">
                  {l("Peak:", "الذروة:")} {props.energyEsg.peakSharePct}%
                </span>
                <span className="px-2.5 py-1 rounded-lg bg-tertiary/15 text-tertiary font-bold">
                  {l("Off-Peak:", "خارج الذروة:")} {props.energyEsg.offPeakSharePct}%
                </span>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead className="bg-surface-container text-on-surface-variant">
                  <tr>
                    <th className="text-start px-3 py-2">{l("Stone", "نوع الحجر")}</th>
                    <th className="text-end px-3 py-2">{l("Mohs", "الصلابة")}</th>
                    <th className="text-end px-3 py-2">{l("Avg kWh/m²", "متوسط kWh/m²")}</th>
                    <th className="text-end px-3 py-2">{l("kWh/m² / Mohs", "طاقة / صلابة")}</th>
                    <th className="text-end px-3 py-2">{l("CO₂e / m²", "كربون / m²")}</th>
                    <th className="text-end px-3 py-2">{l("Ops", "عمليات")}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-outline-variant/40">
                  {props.energyEsg.stoneEnergy.map((st) => (
                    <tr key={st.stoneName} className="hover:bg-surface-container/40">
                      <td className="px-3 py-2 font-semibold">{st.stoneName}</td>
                      <td className="px-3 py-2 text-end font-mono">{st.mohs}</td>
                      <td className="px-3 py-2 text-end font-mono" dir="ltr">
                        {st.avgKwhPerM2} kWh
                      </td>
                      <td className="px-3 py-2 text-end font-mono font-bold text-secondary" dir="ltr">
                        {st.kwhPerM2PerMohs}
                      </td>
                      <td className="px-3 py-2 text-end font-mono text-tertiary" dir="ltr">
                        {st.co2KgPerM2} kg
                      </td>
                      <td className="px-3 py-2 text-end font-mono">{st.opsCount}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      )}
    </div>
  );
}
