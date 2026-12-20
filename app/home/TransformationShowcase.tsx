"use client";

import { useState } from "react";
import { useLocale } from "@/app/components/LocaleProvider";
import { TRANSFORMATION_SCENARIOS, pickText } from "./content";

export default function TransformationShowcase() {
  const { locale } = useLocale();
  const isAr = locale === "ar";
  const [activeId, setActiveId] = useState<string>(TRANSFORMATION_SCENARIOS[0].id);

  const active =
    TRANSFORMATION_SCENARIOS.find((s) => s.id === activeId) ??
    TRANSFORMATION_SCENARIOS[0];

  return (
    <div className="space-y-6">
      {/* Scenario Selector Pills */}
      <div
        role="tablist"
        aria-label={isAr ? "سيناريوهات المصنع" : "Factory workflow scenarios"}
        className="flex flex-wrap gap-2"
      >
        {TRANSFORMATION_SCENARIOS.map((scenario) => {
          const isActive = scenario.id === active.id;
          return (
            <button
              key={scenario.id}
              type="button"
              role="tab"
              aria-selected={isActive}
              onClick={() => setActiveId(scenario.id)}
              className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs sm:text-sm font-medium border transition-colors cursor-pointer ${
                isActive
                  ? "bg-primary text-on-primary border-primary"
                  : "bg-surface-container text-on-surface-variant border-outline-variant hover:text-primary hover:bg-surface-container-high"
              }`}
            >
              <span className="material-symbols-outlined text-[17px]">
                {scenario.icon}
              </span>
              <span>{pickText(scenario.label, locale)}</span>
            </button>
          );
        })}
      </div>

      {/* Before vs After Split Comparison */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* BEFORE: Traditional Factory */}
        <div className="rounded-xl border border-outline-variant bg-surface-container p-6 flex flex-col justify-between gap-5">
          <div className="space-y-4">
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 font-mono text-[11px] uppercase px-2.5 py-1 rounded-full border border-error/40 bg-error-container/30 text-error">
                <span className="h-1.5 w-1.5 rounded-full bg-error" />
                {isAr ? "قبل StonePlant OS" : "BEFORE STONEPLANT OS"}
              </span>
              <span className="font-mono text-[11px] text-outline">
                {isAr ? "رد فعل متأخر" : "Reactive & Manual"}
              </span>
            </div>

            <h3 className="font-display text-lg font-bold text-primary">
              {pickText(active.beforeTitle, locale)}
            </h3>

            <ol className="space-y-3">
              {active.beforeSteps.map((step, i) => (
                <li key={i} className="flex items-start gap-3 text-sm text-on-surface-variant">
                  <span className="font-mono text-xs text-error shrink-0 mt-0.5">
                    0{i + 1}
                  </span>
                  <span className="leading-relaxed">{pickText(step, locale)}</span>
                </li>
              ))}
            </ol>
          </div>

          <div className="rounded-lg border border-error/30 bg-error-container/15 p-3.5 flex items-start gap-2.5">
            <span className="material-symbols-outlined text-[18px] text-error shrink-0 mt-0.5">
              warning
            </span>
            <div>
              <p className="font-mono text-[10px] uppercase text-error">
                {isAr ? "النتيجة الخاسرة" : "RESULT"}
              </p>
              <p className="text-xs sm:text-sm font-medium text-primary mt-0.5">
                {pickText(active.beforeOutcome, locale)}
              </p>
            </div>
          </div>
        </div>

        {/* AFTER: WireCut OS */}
        <div className="rounded-xl border border-tertiary/40 bg-surface-container p-6 flex flex-col justify-between gap-5 relative overflow-hidden">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -top-20 end-0 h-44 w-64 bg-[radial-gradient(circle,color-mix(in_srgb,var(--tertiary)_12%,transparent),transparent_70%)]"
          />
          <div className="relative z-10 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 font-mono text-[11px] uppercase px-2.5 py-1 rounded-full border border-tertiary/40 bg-tertiary/10 text-tertiary">
                <span className="h-1.5 w-1.5 rounded-full bg-tertiary" />
                {isAr ? "مع StonePlant OS" : "WITH STONEPLANT OS"}
              </span>
              <span className="font-mono text-[11px] font-semibold text-tertiary">
                {pickText(active.impactBadge, locale)}
              </span>
            </div>

            <h3 className="font-display text-lg font-bold text-primary">
              {pickText(active.afterTitle, locale)}
            </h3>

            <ol className="space-y-3">
              {active.afterSteps.map((step, i) => (
                <li key={i} className="flex items-start gap-3 text-sm text-on-surface">
                  <span className="font-mono text-xs text-tertiary shrink-0 mt-0.5">
                    0{i + 1}
                  </span>
                  <span className="leading-relaxed">{pickText(step, locale)}</span>
                </li>
              ))}
            </ol>
          </div>

          <div className="relative z-10 rounded-lg border border-tertiary/35 bg-tertiary/10 p-3.5 flex items-start gap-2.5">
            <span className="material-symbols-outlined text-[18px] text-tertiary shrink-0 mt-0.5">
              verified
            </span>
            <div>
              <p className="font-mono text-[10px] uppercase text-tertiary">
                {isAr ? "الأثر المباشر على المصنع" : "DIRECT FACTORY IMPACT"}
              </p>
              <p className="text-xs sm:text-sm font-medium text-primary mt-0.5">
                {pickText(active.afterOutcome, locale)}
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
