"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { useLocale } from "@/app/components/LocaleProvider";

type ScenarioKey = "conservative" | "expected" | "high";

const SCENARIOS: Record<
  ScenarioKey,
  {
    en: string;
    ar: string;
    wireReduction: number;
    capacityGain: number;
    marginProtection: number;
  }
> = {
  conservative: {
    en: "Conservative",
    ar: "متحفظ",
    wireReduction: 0.08,
    capacityGain: 0.1,
    marginProtection: 0.03,
  },
  expected: {
    en: "Expected",
    ar: "متوقع",
    wireReduction: 0.14,
    capacityGain: 0.16,
    marginProtection: 0.05,
  },
  high: {
    en: "High-Growth",
    ar: "نمو متسارع",
    wireReduction: 0.18,
    capacityGain: 0.22,
    marginProtection: 0.08,
  },
};

function fmtUsd(value: number): string {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: 0,
  }).format(value);
}

function fmtNum(value: number): string {
  return new Intl.NumberFormat("en-US", {
    maximumFractionDigits: 0,
  }).format(value);
}

export default function RoiCalculator({ primaryHref }: { primaryHref: string }) {
  const { locale } = useLocale();
  const isAr = locale === "ar";

  const [saws, setSaws] = useState(2);
  const [monthlyM2PerSaw, setMonthlyM2PerSaw] = useState(5500);
  const [wirePricePerM, setWirePricePerM] = useState(18.5);
  const [sellingPricePerM2, setSellingPricePerM2] = useState(68);
  const [scenario, setScenario] = useState<ScenarioKey>("expected");

  const metrics = useMemo(() => {
    const s = SCENARIOS[scenario];
    const annualAreaM2 = saws * monthlyM2PerSaw * 12;
    const annualRevenue = annualAreaM2 * sellingPricePerM2;

    const annualWireSpend = annualAreaM2 * 0.85 * wirePricePerM;
    const wireSavings = annualWireSpend * s.wireReduction;

    const extraAnnualM2 = annualAreaM2 * s.capacityGain;
    const revenueAccelerated = extraAnnualM2 * sellingPricePerM2;
    const marginProtected = annualRevenue * s.marginProtection;

    const totalAnnualImpact = wireSavings + revenueAccelerated * 0.45 + marginProtected;
    const monthlyImpact = totalAnnualImpact / 12;

    const trajectory = Array.from({ length: 12 }, (_, idx) => {
      const m = idx + 1;
      return {
        month: `M${m}`,
        profitLift: Math.round(monthlyImpact * m),
        revenueLift: Math.round((revenueAccelerated / 12) * m),
      };
    });

    return {
      annualAreaM2,
      wireSavings,
      extraAnnualM2,
      revenueAccelerated,
      marginProtected,
      totalAnnualImpact,
      monthlyImpact,
      trajectory,
      s,
    };
  }, [saws, monthlyM2PerSaw, wirePricePerM, sellingPricePerM2, scenario]);

  return (
    <div className="rounded-2xl border border-outline/40 bg-surface-container overflow-hidden shadow-xl">
      {/* Header Bar */}
      <div className="p-6 sm:p-7 border-b border-outline/30 bg-surface-container-low flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1">
          <p className="font-mono text-xs font-bold uppercase tracking-wider text-tertiary">
            {isAr
              ? "نموذج تقديري وتوضيحي · محاكي نمو الإيرادات والأرباح"
              : "MODELED & ILLUSTRATIVE · REVENUE & PROFIT SIMULATOR"}
          </p>
          <h3 className="font-display text-xl sm:text-2xl font-extrabold text-primary">
            {isAr
              ? "تقدير العائد السنوي المحتمل لمصنعك (نموذج توضيحي)"
              : "Model Your Factory's Illustrative Annual Revenue & Profit Lift"}
          </h3>
        </div>

        <div
          role="tablist"
          aria-label={isAr ? "مستوى التقدير" : "Projection scenario"}
          className="inline-flex items-center self-start lg:self-auto rounded-xl border border-outline/40 bg-surface p-1"
        >
          {(Object.keys(SCENARIOS) as ScenarioKey[]).map((key) => (
            <button
              key={key}
              type="button"
              role="tab"
              aria-selected={scenario === key}
              onClick={() => setScenario(key)}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                scenario === key
                  ? "bg-primary text-on-primary"
                  : "text-on-surface hover:text-primary"
              }`}
            >
              {isAr ? SCENARIOS[key].ar : SCENARIOS[key].en}
            </button>
          ))}
        </div>
      </div>

      {/* Main Split Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 divide-y lg:divide-y-0 lg:divide-x rtl:lg:divide-x-reverse divide-outline/30">
        {/* Left: Sliders */}
        <div className="lg:col-span-5 p-6 sm:p-7 space-y-6 bg-surface-container">
          <div className="space-y-2">
            <div className="flex items-center justify-between text-sm">
              <label htmlFor="roi-saws" className="font-bold text-primary">
                {isAr ? "عدد ماكينات النشر في المصنع" : "Sawing Machines in Plant"}
              </label>
              <span className="font-mono text-sm font-extrabold text-tertiary" dir="ltr">
                {saws} {isAr ? "ماكينة" : saws === 1 ? "saw" : "saws"}
              </span>
            </div>
            <input
              id="roi-saws"
              type="range"
              min={1}
              max={10}
              step={1}
              value={saws}
              onChange={(e) => setSaws(Number(e.target.value))}
              className="w-full accent-[var(--tertiary)] cursor-pointer"
            />
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between text-sm">
              <label htmlFor="roi-area" className="font-bold text-primary">
                {isAr ? "الإنتاج الشهري لكل ماكينة (م²)" : "Monthly Output per Saw (m²)"}
              </label>
              <span className="font-mono text-sm font-extrabold text-tertiary" dir="ltr">
                {fmtNum(monthlyM2PerSaw)} m²
              </span>
            </div>
            <input
              id="roi-area"
              type="range"
              min={2000}
              max={12000}
              step={500}
              value={monthlyM2PerSaw}
              onChange={(e) => setMonthlyM2PerSaw(Number(e.target.value))}
              className="w-full accent-[var(--tertiary)] cursor-pointer"
            />
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between text-sm">
              <label htmlFor="roi-wire" className="font-bold text-primary">
                {isAr ? "سعر متر السلك الماسي ($)" : "Diamond Wire Price ($/m)"}
              </label>
              <span className="font-mono text-sm font-extrabold text-tertiary" dir="ltr">
                ${wirePricePerM.toFixed(2)} /m
              </span>
            </div>
            <input
              id="roi-wire"
              type="range"
              min={12}
              max={30}
              step={0.5}
              value={wirePricePerM}
              onChange={(e) => setWirePricePerM(Number(e.target.value))}
              className="w-full accent-[var(--tertiary)] cursor-pointer"
            />
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between text-sm">
              <label htmlFor="roi-price" className="font-bold text-primary">
                {isAr ? "متوسط سعر بيع المتر المربع ($)" : "Average Selling Price ($/m²)"}
              </label>
              <span className="font-mono text-sm font-extrabold text-tertiary" dir="ltr">
                ${sellingPricePerM2} /m²
              </span>
            </div>
            <input
              id="roi-price"
              type="range"
              min={40}
              max={120}
              step={2}
              value={sellingPricePerM2}
              onChange={(e) => setSellingPricePerM2(Number(e.target.value))}
              className="w-full accent-[var(--tertiary)] cursor-pointer"
            />
          </div>

          <p className="text-xs text-on-surface leading-relaxed pt-3 border-t border-outline/25">
            {isAr
              ? "تنبيه: هذه الأرقام تقديرات نموذجية وتوضيحية وليست نتائج عملاء مقاسة. مبنية على متوسط استهلاك سلك 0.85 م/م² وهامش مساهمة 45% من الطاقة المستعادة، وتُعاير ببيانات مصنعك الفعلية عند التشغيل."
              : "Note: Figures shown are modeled & illustrative projections—not measured customer outcomes. Based on 0.85 m/m² baseline wire wear and 45% contribution margin on recovered capacity; calibrated to your real SQL data upon deployment."}
          </p>
        </div>

        {/* Right: Live Outputs + Recharts 12-Month Growth Curve */}
        <div className="lg:col-span-7 p-6 sm:p-7 flex flex-col justify-between gap-5 bg-surface-container-low/40">
          <div className="rounded-xl border border-tertiary/45 bg-surface p-5 flex flex-col sm:flex-row sm:items-end justify-between gap-4">
            <div className="space-y-1">
              <p className="font-mono text-xs font-bold uppercase tracking-wider text-on-surface/80">
                {isAr
                  ? "الأثر السنوي التقديري على صافي الربح (نموذج توضيحي)"
                  : "MODELED ANNUAL NET PROFIT IMPACT (ILLUSTRATIVE)"}
              </p>
              <p className="font-mono text-3xl sm:text-4xl font-extrabold text-tertiary" dir="ltr">
                {fmtUsd(metrics.totalAnnualImpact)}
                <span className="text-sm font-normal text-on-surface/70"> /yr</span>
              </p>
              <p className="font-mono text-xs font-semibold text-primary" dir="ltr">
                ≈ {fmtUsd(metrics.monthlyImpact)} /mo · +{fmtNum(metrics.extraAnnualM2)} m²/yr
              </p>
            </div>
            <Link
              href={primaryHref}
              className="inline-flex items-center justify-center gap-1.5 h-10 px-5 rounded-xl bg-primary text-on-primary text-xs sm:text-sm font-bold hover:opacity-90 transition-opacity shrink-0"
            >
              <span>{isAr ? "استكشف المنصة" : "Explore the Platform"}</span>
              <span className="material-symbols-outlined text-[16px]">
                {isAr ? "arrow_back" : "arrow_forward"}
              </span>
            </Link>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="rounded-xl border border-outline/35 bg-surface p-4 space-y-1">
              <div className="flex items-center justify-between">
                <span className="font-mono text-[11px] font-bold uppercase text-on-surface/80">
                  {isAr ? "وفر السلك" : "Wire Savings"}
                </span>
                <span className="font-mono text-xs font-bold text-tertiary" dir="ltr">
                  −{Math.round(metrics.s.wireReduction * 100)}%
                </span>
              </div>
              <p className="font-mono text-xl font-extrabold text-primary" dir="ltr">
                {fmtUsd(metrics.wireSavings)}
              </p>
            </div>

            <div className="rounded-xl border border-outline/35 bg-surface p-4 space-y-1">
              <div className="flex items-center justify-between">
                <span className="font-mono text-[11px] font-bold uppercase text-on-surface/80">
                  {isAr ? "إيرادات مستعادة" : "Recovered Rev."}
                </span>
                <span className="font-mono text-xs font-bold text-tertiary" dir="ltr">
                  +{Math.round(metrics.s.capacityGain * 100)}%
                </span>
              </div>
              <p className="font-mono text-xl font-extrabold text-primary" dir="ltr">
                {fmtUsd(metrics.revenueAccelerated)}
              </p>
            </div>

            <div className="rounded-xl border border-outline/35 bg-surface p-4 space-y-1">
              <div className="flex items-center justify-between">
                <span className="font-mono text-[11px] font-bold uppercase text-on-surface/80">
                  {isAr ? "هامش محمي" : "Margin Guard"}
                </span>
                <span className="font-mono text-xs font-bold text-tertiary" dir="ltr">
                  +{Math.round(metrics.s.marginProtection * 100)}%
                </span>
              </div>
              <p className="font-mono text-xl font-extrabold text-primary" dir="ltr">
                {fmtUsd(metrics.marginProtected)}
              </p>
            </div>
          </div>

          {/* Real Interactive Recharts 12-Month Cumulative Growth Chart */}
          <div className="rounded-xl border border-outline/35 bg-surface p-4">
            <div className="flex items-center justify-between mb-2">
              <span className="font-mono text-xs font-bold text-primary">
                {isAr
                  ? "منحنى النمو التراكمي خلال 12 شهراً (Recharts)"
                  : "12-Month Cumulative Revenue & Profit Trajectory"}
              </span>
              <span className="font-mono text-[11px] text-tertiary font-semibold" dir="ltr">
                {fmtNum(metrics.annualAreaM2)} m²/yr
              </span>
            </div>
            <div className="h-44 w-full" dir="ltr">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={metrics.trajectory} margin={{ top: 6, right: 6, left: 0, bottom: 0 }}>
                  <defs>
                    <linearGradient id="profitGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="var(--tertiary)" stopOpacity={0.4} />
                      <stop offset="95%" stopColor="var(--tertiary)" stopOpacity={0.02} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--outline-variant)" />
                  <XAxis dataKey="month" tick={{ fill: "var(--on-surface-variant)", fontSize: 11 }} />
                  <YAxis
                    tickFormatter={(v) => `$${Math.round(Number(v) / 1000)}k`}
                    tick={{ fill: "var(--on-surface-variant)", fontSize: 11 }}
                  />
                  <Tooltip
                    formatter={(val, name) => [
                      fmtUsd(Number(val ?? 0)),
                      name === "profitLift" ? "Net Profit Lift" : "Revenue Lift",
                    ]}
                    contentStyle={{
                      backgroundColor: "var(--surface-container)",
                      borderColor: "var(--outline)",
                      borderRadius: "10px",
                      color: "var(--primary)",
                      fontSize: "12px",
                    }}
                  />
                  <Area
                    type="monotone"
                    dataKey="revenueLift"
                    stroke="var(--primary)"
                    strokeWidth={1.75}
                    fill="transparent"
                  />
                  <Area
                    type="monotone"
                    dataKey="profitLift"
                    stroke="var(--tertiary)"
                    strokeWidth={2.5}
                    fill="url(#profitGrad)"
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
