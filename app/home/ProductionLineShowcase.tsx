"use client";

import { useMemo, useRef, useState } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { useLocale } from "@/app/components/LocaleProvider";
import { PRODUCTION_STATIONS, pickText } from "./content";

const TOTAL_SLABS = 30;
const M2_PER_SLAB = 5.2;
const SELLING_PRICE_PER_M2 = 72;

export default function ProductionLineShowcase() {
  const { locale } = useLocale();
  const isAr = locale === "ar";

  const [activeIdx, setActiveIdx] = useState<number>(3);
  const [brokenSlabs, setBrokenSlabs] = useState<number>(2);
  const touchStartX = useRef<number | null>(null);

  const activeStation = PRODUCTION_STATIONS[activeIdx] ?? PRODUCTION_STATIONS[0];

  const goPrev = () =>
    setActiveIdx((prev) => (prev === 0 ? PRODUCTION_STATIONS.length - 1 : prev - 1));
  const goNext = () =>
    setActiveIdx((prev) => (prev === PRODUCTION_STATIONS.length - 1 ? 0 : prev + 1));

  const handleTouchStart = (e: React.TouchEvent) => {
    touchStartX.current = e.touches[0]?.clientX ?? null;
  };

  const handleTouchEnd = (e: React.TouchEvent) => {
    if (touchStartX.current === null) return;
    const endX = e.changedTouches[0]?.clientX ?? touchStartX.current;
    const delta = endX - touchStartX.current;
    touchStartX.current = null;
    if (Math.abs(delta) < 40) return;
    if (isAr) {
      if (delta > 0) goNext();
      else goPrev();
    } else {
      if (delta < 0) goNext();
      else goPrev();
    }
  };

  const costing = useMemo(() => {
    const baseCumulativePerM2 = PRODUCTION_STATIONS.slice(0, activeIdx + 1).reduce(
      (sum, st) => sum + st.addedCostPerM2,
      0
    );
    const initialM2 = TOTAL_SLABS * M2_PER_SLAB;
    const totalBundleCost = baseCumulativePerM2 * initialM2;
    const effectiveBroken = activeIdx >= 3 ? brokenSlabs : 0;
    const survivingSlabs = Math.max(1, TOTAL_SLABS - effectiveBroken);
    const survivingM2 = survivingSlabs * M2_PER_SLAB;
    const redistributedCostPerM2 = totalBundleCost / survivingM2;
    const breakageDeltaPerM2 = redistributedCostPerM2 - baseCumulativePerM2;
    const netMarginPct =
      ((SELLING_PRICE_PER_M2 - redistributedCostPerM2) / SELLING_PRICE_PER_M2) * 100;

    const activeStations = PRODUCTION_STATIONS.slice(0, activeIdx + 1);
    const chartData = activeStations.map((st, idx) => {
      const cumCost = activeStations
        .slice(0, idx + 1)
        .reduce((sum, item) => sum + item.addedCostPerM2, 0);
      return {
        label: st.number,
        cost: Number(cumCost.toFixed(2)),
        fill: st.id === activeStation.id ? "var(--tertiary)" : "var(--primary)",
      };
    });

    if (breakageDeltaPerM2 > 0) {
      chartData.push({
        label: "Break",
        cost: Number(redistributedCostPerM2.toFixed(2)),
        fill: "var(--warning)",
      });
    }

    return {
      baseCumulativePerM2,
      redistributedCostPerM2,
      breakageDeltaPerM2,
      effectiveBroken,
      survivingSlabs,
      survivingM2,
      netMarginPct,
      chartData,
    };
  }, [activeIdx, brokenSlabs, activeStation.id]);

  const progressPct = ((activeIdx + 1) / PRODUCTION_STATIONS.length) * 100;

  return (
    <div
      onTouchStart={handleTouchStart}
      onTouchEnd={handleTouchEnd}
      className="rounded-2xl border border-outline/40 bg-surface-container overflow-hidden shadow-xl"
    >
      {/* Top Interactive Station Stepper Bar */}
      <div className="p-4 sm:p-5 border-b border-outline/30 bg-surface-container-low space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <span className="inline-flex h-2.5 w-2.5 rounded-full bg-tertiary animate-pulse" />
            <span className="font-mono text-xs font-semibold uppercase tracking-wider text-primary">
              {isAr
                ? `المحطة ${activeStation.number} من 05 · اسحب أو انقر للتنقل`
                : `STATION ${activeStation.number} OF 05 · SWIPE OR CLICK`}
            </span>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={goPrev}
              aria-label={isAr ? "المحطة السابقة" : "Previous station"}
              className="inline-flex items-center justify-center h-8 w-8 rounded-lg border border-outline/40 bg-surface text-primary hover:bg-primary hover:text-on-primary transition-colors cursor-pointer"
            >
              <span className="material-symbols-outlined text-[18px]">
                {isAr ? "chevron_right" : "chevron_left"}
              </span>
            </button>
            <button
              type="button"
              onClick={goNext}
              aria-label={isAr ? "المحطة التالية" : "Next station"}
              className="inline-flex items-center justify-center h-8 w-8 rounded-lg border border-outline/40 bg-surface text-primary hover:bg-primary hover:text-on-primary transition-colors cursor-pointer"
            >
              <span className="material-symbols-outlined text-[18px]">
                {isAr ? "chevron_left" : "chevron_right"}
              </span>
            </button>
          </div>
        </div>

        {/* Animated Progress Track */}
        <div className="h-1.5 w-full rounded-full bg-surface-container-highest overflow-hidden">
          <div
            className="h-full bg-tertiary transition-all duration-300 ease-out"
            style={{ width: `${progressPct}%` }}
          />
        </div>

        {/* 5 Station Pills */}
        <div
          role="tablist"
          aria-label={isAr ? "محطات خط الإنتاج الخمس" : "5-station production line"}
          className="grid grid-cols-2 sm:grid-cols-5 gap-2"
        >
          {PRODUCTION_STATIONS.map((station, idx) => {
            const isActive = idx === activeIdx;
            const isCompleted = idx < activeIdx;
            return (
              <button
                key={station.id}
                type="button"
                role="tab"
                aria-selected={isActive}
                onClick={() => setActiveIdx(idx)}
                className={`flex items-center gap-2 px-3 py-2.5 rounded-xl border text-start transition-all duration-200 cursor-pointer ${
                  isActive
                    ? "bg-primary text-on-primary border-primary shadow-md scale-[1.01]"
                    : isCompleted
                    ? "bg-surface-container-high text-primary border-tertiary/50 hover:border-tertiary"
                    : "bg-surface text-on-surface border-outline/30 hover:border-primary/50"
                }`}
              >
                <span
                  className={`font-mono text-xs font-bold shrink-0 ${
                    isActive
                      ? "text-on-primary"
                      : isCompleted
                      ? "text-tertiary"
                      : "text-on-surface/70"
                  }`}
                >
                  {station.number}
                </span>
                <span className="text-xs font-semibold truncate">
                  {pickText(station.name, locale)}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Animated Slide Content */}
      <div
        key={activeStation.id}
        className="animate-panel-enter grid grid-cols-1 lg:grid-cols-12 divide-y lg:divide-y-0 lg:divide-x rtl:lg:divide-x-reverse divide-outline/30"
      >
        {/* Left: Station Engineering Details */}
        <div className="lg:col-span-7 p-6 sm:p-8 space-y-5 bg-surface-container">
          <div className="flex items-start justify-between gap-4">
            <div className="flex items-center gap-3.5">
              <span className="material-symbols-outlined text-[32px] text-tertiary shrink-0">
                {activeStation.icon}
              </span>
              <div>
                <p className="font-mono text-xs font-semibold text-tertiary uppercase">
                  {pickText(activeStation.machines, locale)}
                </p>
                <h3 className="font-display text-xl sm:text-2xl font-bold text-primary">
                  {pickText(activeStation.name, locale)}
                </h3>
              </div>
            </div>
            <code
              dir="ltr"
              className="hidden sm:inline-block font-mono text-xs px-2.5 py-1 rounded-md border border-outline/40 bg-surface text-primary font-medium shrink-0"
            >
              +${activeStation.addedCostPerM2.toFixed(2)}/m²
            </code>
          </div>

          <p className="text-sm sm:text-base text-on-surface leading-relaxed">
            {pickText(activeStation.description, locale)}
          </p>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
            {activeStation.outputs.map((out) => (
              <div
                key={out.en}
                className="flex items-start gap-2.5 rounded-xl border border-outline/30 bg-surface-container-low p-3.5"
              >
                <span className="material-symbols-outlined text-[18px] text-tertiary shrink-0 mt-0.5">
                  check_circle
                </span>
                <span className="text-xs sm:text-sm font-medium text-primary leading-snug">
                  {pickText(out, locale)}
                </span>
              </div>
            ))}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-outline/25 text-xs font-mono">
            <span className="text-on-surface">
              {isAr ? "عنصر التكلفة المضاف:" : "Cost Added:"}{" "}
              <strong className="text-primary">
                {pickText(activeStation.costComponent, locale)}
              </strong>
            </span>
            <code dir="ltr" className="text-tertiary font-semibold">
              SQL: {activeStation.sqlView}
            </code>
          </div>
        </div>

        {/* Right: Live Cumulative Cost + Recharts Chart + Breakage Simulator */}
        <div className="lg:col-span-5 p-6 sm:p-8 bg-surface-container-low/70 flex flex-col justify-between gap-4">
          <div className="space-y-3.5">
            <div className="flex items-center justify-between gap-2">
              <span className="font-mono text-xs font-bold uppercase tracking-wider text-primary">
                {isAr ? "التكلفة التراكمية الحية (SQL)" : "LIVE CUMULATIVE COST (SQL)"}
              </span>
              <span className="font-mono text-xs px-2 py-0.5 rounded bg-tertiary/15 text-tertiary font-semibold" dir="ltr">
                {costing.survivingSlabs}/{TOTAL_SLABS} {isAr ? "لوح سليم" : "intact"}
              </span>
            </div>

            <div className="rounded-xl border border-outline/40 bg-surface p-4 space-y-1">
              <p className="font-mono text-[11px] uppercase text-on-surface/80">
                {isAr
                  ? `التكلفة الحقيقية للمتر حتى المحطة ${activeStation.number}`
                  : `True Cumulative Cost / m² thru Station ${activeStation.number}`}
              </p>
              <div className="flex items-baseline justify-between gap-2" dir="ltr">
                <span className="font-mono text-3xl font-extrabold text-primary">
                  ${costing.redistributedCostPerM2.toFixed(2)}
                  <span className="text-sm font-normal text-on-surface/70"> /m²</span>
                </span>
                <span className="font-mono text-sm font-bold text-tertiary">
                  {costing.netMarginPct.toFixed(1)}% {isAr ? "هامش" : "margin"}
                </span>
              </div>
              {costing.breakageDeltaPerM2 > 0 && (
                <p className="font-mono text-xs text-warning font-semibold pt-1">
                  {isAr
                    ? `يشمل +$${costing.breakageDeltaPerM2.toFixed(2)}/م² إعادة توزيع ${costing.effectiveBroken} لوح مكسور`
                    : `Includes +$${costing.breakageDeltaPerM2.toFixed(2)}/m² from ${costing.effectiveBroken} broken slabs`}
                </p>
              )}
            </div>

            {/* Live Recharts Cumulative Progression */}
            <div className="rounded-xl border border-outline/35 bg-surface p-3">
              <p className="font-mono text-[10px] font-bold uppercase text-on-surface/80 mb-2">
                {isAr ? "تراكم التكلفة عبر المحطات ($/م²)" : "Cumulative $/m² Progression"}
              </p>
              <div className="h-32 w-full" dir="ltr">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={costing.chartData} margin={{ top: 4, right: 4, left: -22, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="var(--outline-variant)" />
                    <XAxis dataKey="label" tick={{ fill: "var(--on-surface-variant)", fontSize: 11 }} />
                    <YAxis tick={{ fill: "var(--on-surface-variant)", fontSize: 11 }} />
                    <Tooltip
                      formatter={(val) => [`$${Number(val ?? 0).toFixed(2)} /m²`, "Cumulative"]}
                      contentStyle={{
                        backgroundColor: "var(--surface-container)",
                        borderColor: "var(--outline)",
                        borderRadius: "8px",
                        color: "var(--primary)",
                        fontSize: "12px",
                      }}
                    />
                    <Bar dataKey="cost" radius={[5, 5, 0, 0]}>
                      {costing.chartData.map((entry) => (
                        <Cell key={entry.label} fill={entry.fill} />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            {/* Interactive Breakage Simulator Control */}
            <div className="rounded-xl border border-warning/45 bg-warning-container p-3.5 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold text-primary">
                  {isAr
                    ? "محاكاة كسر ألواح (الجلاية / الفريزة):"
                    : "Simulate Broken Slabs (Polisher / CNC):"}
                </span>
                <span className="font-mono text-xs font-bold text-warning" dir="ltr">
                  {brokenSlabs} {isAr ? "لوح" : "broken"}
                </span>
              </div>
              <div className="flex items-center gap-1.5">
                {[0, 1, 2, 3, 4].map((n) => (
                  <button
                    key={n}
                    type="button"
                    onClick={() => {
                      setBrokenSlabs(n);
                      if (activeIdx < 3 && n > 0) setActiveIdx(3);
                    }}
                    className={`flex-1 py-1.5 rounded-lg font-mono text-xs font-bold border transition-colors cursor-pointer ${
                      brokenSlabs === n
                        ? "bg-primary text-on-primary border-primary"
                        : "bg-surface text-primary border-outline/40 hover:border-primary"
                    }`}
                  >
                    {n}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <p className="font-mono text-[11px] text-on-surface/80" dir="ltr">
            Bundle: {costing.survivingM2.toFixed(1)} m² surviving · Ref price ${SELLING_PRICE_PER_M2}/m²
          </p>
        </div>
      </div>
    </div>
  );
}
