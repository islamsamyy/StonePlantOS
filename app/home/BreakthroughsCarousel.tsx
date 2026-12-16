"use client";

import { useRef, useState } from "react";
import { useLocale } from "@/app/components/LocaleProvider";
import { BREAKTHROUGHS, pickText } from "./content";

export default function BreakthroughsCarousel() {
  const { locale } = useLocale();
  const isAr = locale === "ar";
  const [activeIdx, setActiveIdx] = useState(0);
  const touchStartX = useRef<number | null>(null);

  const active = BREAKTHROUGHS[activeIdx] ?? BREAKTHROUGHS[0];

  const prev = () =>
    setActiveIdx((i) => (i === 0 ? BREAKTHROUGHS.length - 1 : i - 1));
  const next = () =>
    setActiveIdx((i) => (i === BREAKTHROUGHS.length - 1 ? 0 : i + 1));

  const onTouchStart = (e: React.TouchEvent) => {
    touchStartX.current = e.touches[0]?.clientX ?? null;
  };

  const onTouchEnd = (e: React.TouchEvent) => {
    if (touchStartX.current === null) return;
    const endX = e.changedTouches[0]?.clientX ?? touchStartX.current;
    const delta = endX - touchStartX.current;
    touchStartX.current = null;
    if (Math.abs(delta) < 40) return;
    if (isAr) {
      if (delta > 0) next();
      else prev();
    } else {
      if (delta < 0) next();
      else prev();
    }
  };

  return (
    <div
      onTouchStart={onTouchStart}
      onTouchEnd={onTouchEnd}
      className="space-y-4"
    >
      {/* Top 4 Quick Selector Tabs */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
        {BREAKTHROUGHS.map((item, idx) => {
          const isSelected = idx === activeIdx;
          return (
            <button
              key={item.number}
              type="button"
              onClick={() => setActiveIdx(idx)}
              className={`flex items-center gap-2 px-3 py-2.5 rounded-xl border text-start transition-all duration-200 cursor-pointer ${
                isSelected
                  ? "bg-primary text-on-primary border-primary shadow-md"
                  : "bg-surface-container text-primary border-outline/35 hover:border-primary/60"
              }`}
            >
              <span
                className={`font-mono text-xs font-bold shrink-0 ${
                  isSelected ? "text-on-primary" : "text-tertiary"
                }`}
              >
                {item.number}
              </span>
              <span className="text-xs font-semibold truncate">
                {pickText(item.tag, locale)}
              </span>
            </button>
          );
        })}
      </div>

      {/* Main Animated Slide Card */}
      <div
        key={active.number}
        className="animate-panel-enter rounded-2xl border border-outline/40 bg-surface-container overflow-hidden shadow-xl"
      >
        <div className="p-6 sm:p-8 border-b border-outline/30 bg-surface-container-low flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3.5">
            <span className="material-symbols-outlined text-[32px] text-tertiary shrink-0">
              {active.icon}
            </span>
            <div>
              <div className="flex items-center gap-2">
                <span className="font-mono text-xs font-bold text-tertiary">
                  {isAr ? `التطور #${active.number}` : `BREAKTHROUGH #${active.number}`}
                </span>
                <span className="font-mono text-[11px] font-semibold px-2 py-0.5 rounded-full bg-tertiary/15 text-tertiary">
                  {pickText(active.highlight, locale)}
                </span>
              </div>
              <h3 className="font-display text-lg sm:text-2xl font-bold text-primary mt-1">
                {pickText(active.title, locale)}
              </h3>
            </div>
          </div>

          <div className="flex items-center gap-2 self-end sm:self-center shrink-0">
            <button
              type="button"
              onClick={prev}
              aria-label={isAr ? "السابق" : "Previous breakthrough"}
              className="inline-flex items-center justify-center h-9 w-9 rounded-lg border border-outline/40 bg-surface text-primary hover:bg-primary hover:text-on-primary transition-colors cursor-pointer"
            >
              <span className="material-symbols-outlined text-[18px]">
                {isAr ? "chevron_right" : "chevron_left"}
              </span>
            </button>
            <span className="font-mono text-xs font-bold text-primary px-1.5" dir="ltr">
              {activeIdx + 1} / {BREAKTHROUGHS.length}
            </span>
            <button
              type="button"
              onClick={next}
              aria-label={isAr ? "التالي" : "Next breakthrough"}
              className="inline-flex items-center justify-center h-9 w-9 rounded-lg border border-outline/40 bg-surface text-primary hover:bg-primary hover:text-on-primary transition-colors cursor-pointer"
            >
              <span className="material-symbols-outlined text-[18px]">
                {isAr ? "chevron_left" : "chevron_right"}
              </span>
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 divide-y md:divide-y-0 md:divide-x rtl:md:divide-x-reverse divide-outline/30">
          <div className="p-6 sm:p-7 space-y-2.5 bg-surface-container">
            <span className="inline-flex items-center gap-1.5 font-mono text-xs font-bold uppercase text-error">
              <span className="h-2 w-2 rounded-full bg-error" />
              {isAr ? "الوضع السابق" : "BEFORE"}
            </span>
            <p className="text-sm sm:text-base text-on-surface leading-relaxed">
              {pickText(active.before, locale)}
            </p>
          </div>

          <div className="p-6 sm:p-7 space-y-2.5 bg-surface-container-low/50">
            <span className="inline-flex items-center gap-1.5 font-mono text-xs font-bold uppercase text-tertiary">
              <span className="h-2 w-2 rounded-full bg-tertiary" />
              {isAr ? "مع StonePlant OS" : "AFTER — STONEPLANT OS"}
            </span>
            <p className="text-sm sm:text-base font-medium text-primary leading-relaxed">
              {pickText(active.after, locale)}
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
