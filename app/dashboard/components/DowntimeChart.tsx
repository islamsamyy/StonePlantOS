"use client";

import type {
  DailyKpiRow,
  DashboardSummary,
  DowntimeGapRow,
} from "@/lib/kpi";
import {
  classifyInterOpGap,
  fmt,
  isManualHolidayCategory,
  resolveInterOpGapMetrics,
} from "@/lib/kpi";
import MaadiLogo from "@/app/components/MaadiLogo";
import { useLocale } from "@/app/components/LocaleProvider";
import { translateDowntimeCategory } from "@/lib/i18n";

export default function DowntimeChart({
  dailyKpis,
  downtimeGaps,
  summary,
}: {
  dailyKpis: DailyKpiRow[];
  downtimeGaps: DowntimeGapRow[];
  summary?: DashboardSummary;
}) {
  const { locale, t } = useLocale();

  const chronological = [...dailyKpis]
    .filter((d) => d.cut_date !== null)
    .slice(0, 14)
    .reverse();

  const totalArea = chronological.reduce(
    (acc, d) => acc + (d.total_area_m2 ?? 0),
    0
  );
  const totalHours = chronological.reduce(
    (acc, d) => acc + (d.total_hours ?? 0),
    0
  );
  const avgRate = totalHours > 0 ? totalArea / totalHours : null;
  const peakRate =
    chronological.length > 0
      ? Math.max(...chronological.map((d) => d.rate_m2_h ?? 0))
      : null;

  const validGaps = downtimeGaps
    .map((g) => ({
      row: g,
      metrics: resolveInterOpGapMetrics(
        g.gap_hours,
        g.gap_start,
        g.gap_end,
        g.raw_gap_hours,
        g.weekend_excluded_h
      ),
    }))
    .filter((g) => !g.metrics.isOverlap && g.metrics.netDowntimeH !== null);

  let totalDowntimeH = 0;
  const catMap = new Map<string, { hours: number; count: number }>();
  for (const { row: g, metrics } of validGaps) {
    const netH = metrics.netDowntimeH ?? 0;
    const excludedH = metrics.weekendExcludedH;
    const rawCat = g.category || "Unclassified";
    const manualHoliday = isManualHolidayCategory(g.category);

    if (manualHoliday) {
      const holidayH = netH + excludedH;
      if (holidayH > 0) {
        const label = translateDowntimeCategory(rawCat, locale);
        const cur = catMap.get(label) ?? { hours: 0, count: 0 };
        cur.hours += holidayH;
        cur.count += 1;
        catMap.set(label, cur);
      }
      continue;
    }

    if (excludedH > 0) {
      const friLabel = t("dash.down.friOffShift");
      const cur = catMap.get(friLabel) ?? { hours: 0, count: 0 };
      cur.hours += excludedH;
      cur.count += 1;
      catMap.set(friLabel, cur);
    }

    if (netH > 0 || excludedH === 0) {
      totalDowntimeH += netH;
      const gapKind = classifyInterOpGap(netH, g.category, excludedH);
      const cat =
        rawCat === "Unclassified"
          ? gapKind === "holiday"
            ? translateDowntimeCategory("Holiday / Off-Shift", locale)
            : t("dash.down.restDowntime")
          : translateDowntimeCategory(rawCat, locale);
      const cur = catMap.get(cat) ?? { hours: 0, count: 0 };
      cur.hours += netH;
      cur.count += 1;
      catMap.set(cat, cur);
    }
  }

  const totalCategorizedH = Array.from(catMap.values()).reduce(
    (acc, s) => acc + s.hours,
    0
  );

  const categories = Array.from(catMap.entries())
    .map(([name, stats]) => ({
      name,
      hours: stats.hours,
      count: stats.count,
      pct: totalCategorizedH > 0 ? (stats.hours / totalCategorizedH) * 100 : 0,
    }))
    .sort((a, b) => b.hours - a.hours);

  const chartWidth = 560;
  const chartHeight = 180;
  const padL = 42;
  const padR = 16;
  const padT = 20;
  const padB = 28;
  const innerW = chartWidth - padL - padR;
  const innerH = chartHeight - padT - padB;

  const maxArea = Math.max(
    100,
    ...chronological.map((d) => d.total_area_m2 ?? 0)
  );
  const maxRate = Math.max(25, ...chronological.map((d) => d.rate_m2_h ?? 0));

  const areaPoints = chronological.map((d, i) => {
    const x =
      chronological.length > 1
        ? padL + (i / (chronological.length - 1)) * innerW
        : padL + innerW / 2;
    const y = padT + innerH - ((d.total_area_m2 ?? 0) / maxArea) * innerH;
    return { x, y, d };
  });

  const ratePoints = chronological.map((d, i) => {
    const x =
      chronological.length > 1
        ? padL + (i / (chronological.length - 1)) * innerW
        : padL + innerW / 2;
    const y = padT + innerH - ((d.rate_m2_h ?? 0) / maxRate) * innerH;
    return { x, y, d };
  });

  const areaLinePath = areaPoints.reduce(
    (acc, pt, i) => (i === 0 ? `M ${pt.x} ${pt.y}` : `${acc} L ${pt.x} ${pt.y}`),
    ""
  );
  const rateLinePath = ratePoints.reduce(
    (acc, pt, i) => (i === 0 ? `M ${pt.x} ${pt.y}` : `${acc} L ${pt.x} ${pt.y}`),
    ""
  );

  return (
    <section className="grid grid-cols-1 lg:grid-cols-12 gap-5">
      {/* Daily Production Area & Rate Trend */}
      <div className="lg:col-span-8 bg-surface-container rounded-xl p-6 flex flex-col justify-between border border-outline-variant/60">
        <div>
          <div className="flex items-center justify-between border-b border-outline-variant/60 pb-3 mb-4">
            <div>
              <div className="flex items-center gap-2">
                <span className="material-symbols-outlined text-[20px] text-secondary" aria-hidden="true">
                  analytics
                </span>
                <h3 className="font-headline-sm text-headline-sm font-semibold text-on-surface tracking-tight">
                  {t("dash.trend.title")}
                </h3>
              </div>
              <p className="font-body-sm text-body-sm text-on-surface-variant mt-0.5">
                {t("dash.trend.desc")}
              </p>
            </div>
            <span className="flex items-center gap-2">
              <MaadiLogo variant="section" sectionLabel={t("dash.trend.tag")} className="hidden sm:inline-flex" />
              <span className="text-xs font-medium text-outline">
                {t("dash.trend.activeDays", { count: chronological.length })}
              </span>
            </span>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-4">
            <div className="bg-surface-container-lowest/80 rounded-lg p-3 border border-outline-variant/40">
              <span className="text-[11px] font-medium text-outline block">
                {t("dash.trend.meanRate")}
              </span>
              <div dir="ltr" className="inline-flex items-baseline">
                <span className="text-xl font-bold text-secondary font-mono tabular-nums">
                  {fmt(avgRate, 2)}
                </span>
                <span className="text-xs text-outline ms-1">m²/h</span>
              </div>
            </div>
            <div className="bg-surface-container-lowest/80 rounded-lg p-3 border border-outline-variant/40">
              <span className="text-[11px] font-medium text-outline block">
                {t("dash.trend.peakRate")}
              </span>
              <div dir="ltr" className="inline-flex items-baseline">
                <span className="text-xl font-bold text-tertiary font-mono tabular-nums">
                  {fmt(peakRate, 2)}
                </span>
                <span className="text-xs text-outline ms-1">m²/h</span>
              </div>
            </div>
            <div className="bg-surface-container-lowest/80 rounded-lg p-3 border border-outline-variant/40">
              <span className="text-[11px] font-medium text-outline block">
                {t("dash.trend.windowArea")}
              </span>
              <div dir="ltr" className="inline-flex items-baseline">
                <span className="text-xl font-bold text-primary font-mono tabular-nums">
                  {fmt(totalArea, 1)}
                </span>
                <span className="text-xs text-outline ms-1">m²</span>
              </div>
            </div>
            <div className="bg-surface-container-lowest/80 rounded-lg p-3 border border-outline-variant/40">
              <span className="text-[11px] font-medium text-outline block">
                {t("dash.trend.windowHours")}
              </span>
              <div dir="ltr" className="inline-flex items-baseline">
                <span className="text-xl font-bold text-on-surface font-mono tabular-nums">
                  {fmt(totalHours, 1)}
                </span>
                <span className="text-xs text-outline ms-1">h</span>
              </div>
            </div>
          </div>

          <div dir="ltr" className="relative w-full bg-surface-container-lowest rounded p-2 border border-outline-variant/40 overflow-hidden">
            {chronological.length === 0 ? (
              <div className="h-44 flex items-center justify-center text-outline text-body-sm" dir={locale === "ar" ? "rtl" : "ltr"}>
                {t("dash.trend.empty")}
              </div>
            ) : (
              <svg
                viewBox={`0 0 ${chartWidth} ${chartHeight}`}
                className="w-full h-auto overflow-visible select-none"
              >
                {[0, 0.5, 1].map((pct, idx) => {
                  const y = padT + innerH * (1 - pct);
                  return (
                    <g key={idx}>
                      <line
                        x1={padL}
                        y1={y}
                        x2={chartWidth - padR}
                        y2={y}
                        stroke="var(--outline-variant)"
                        strokeDasharray="2 3"
                        strokeOpacity="0.65"
                      />
                      <text
                        x={padL - 6}
                        y={y + 3}
                        fill="var(--outline)"
                        fontSize="9"
                        fontFamily="JetBrains Mono"
                        textAnchor="end"
                      >
                        {Math.round(maxArea * pct)}
                      </text>
                    </g>
                  );
                })}

                {areaLinePath && (
                  <path
                    d={areaLinePath}
                    fill="none"
                    stroke="var(--secondary)"
                    strokeWidth="2"
                  />
                )}
                {rateLinePath && (
                  <path
                    d={rateLinePath}
                    fill="none"
                    stroke="var(--tertiary)"
                    strokeWidth="2"
                  />
                )}

                {areaPoints.map((pt, i) => (
                  <g key={i}>
                    <circle
                      cx={pt.x}
                      cy={pt.y}
                      r="3.5"
                      fill="var(--secondary)"
                      stroke="var(--surface-container-lowest)"
                      strokeWidth="1.5"
                    >
                      <title>
                        {`${pt.d.cut_date ?? "—"}: ${fmt(pt.d.total_area_m2, 1)} m² · ${fmt(pt.d.rate_m2_h, 2)} m²/h`}
                      </title>
                    </circle>
                    <text
                      x={pt.x}
                      y={chartHeight - 6}
                      fill="var(--outline)"
                      fontSize="8.5"
                      fontFamily="JetBrains Mono"
                      textAnchor="middle"
                    >
                      {pt.d.cut_date?.slice(5) ?? "—"}
                    </text>
                  </g>
                ))}
              </svg>
            )}
          </div>
        </div>

        <div className="pt-3 mt-3 border-t border-outline-variant/40 flex items-center justify-between text-xs text-outline">
          <div className="flex items-center gap-4">
            <span className="flex items-center gap-1.5">
              <span className="w-3 h-1 bg-secondary rounded-full" />
              {t("dash.trend.legendArea")}
            </span>
            <span className="flex items-center gap-1.5">
              <span className="w-3 h-1 bg-tertiary rounded-full" />
              {t("dash.trend.legendRate")}
            </span>
          </div>
          <span className="text-tertiary font-medium">{t("dash.trend.last14")}</span>
        </div>
      </div>

      {/* Downtime Breakdown */}
      <div className="lg:col-span-4 bg-surface-container rounded-xl p-6 flex flex-col justify-between border border-outline-variant/60 space-y-4">
        <div>
          <div className="flex items-center justify-between border-b border-outline-variant/60 pb-3 mb-4">
            <div className="flex items-center gap-2">
              <span className="material-symbols-outlined text-[20px] text-warning" aria-hidden="true">
                pause_circle
              </span>
              <h3 className="font-headline-sm text-headline-sm font-semibold text-on-surface tracking-tight">
                {t("dash.down.title")}
              </h3>
            </div>
            <span className="px-2.5 py-0.5 rounded-md bg-warning-container text-warning text-xs font-semibold font-mono tabular-nums border border-warning/35" dir="ltr">
              {fmt(totalDowntimeH, 1, "h")}
            </span>
          </div>

          {summary && (
            <div className="grid grid-cols-3 gap-2 mb-4 font-mono text-xs">
              <div className="bg-surface-container-lowest/80 rounded-lg p-2.5 border border-outline-variant/40">
                <span className="text-[10px] font-sans text-outline block">
                  {t("dash.down.inOpStops")}
                </span>
                <span className="text-sm font-bold text-warning block mt-0.5" dir="ltr">
                  {fmt(summary.inOpStopHours, 1, "h")}
                </span>
                <span className="text-[10px] text-outline font-sans">
                  {t("dash.down.stopsInCuts", { count: summary.inOpStopCount })}
                </span>
              </div>
              <div className="bg-surface-container-lowest/80 rounded-lg p-2.5 border border-outline-variant/40">
                <span className="text-[10px] font-sans text-outline block">
                  {t("dash.down.machineRest")}
                </span>
                <span className="text-sm font-bold text-secondary block mt-0.5" dir="ltr">
                  {fmt(summary.machineRestDowntimeH, 1, "h")}
                </span>
                <span className="text-[10px] text-outline font-sans">
                  {t("dash.down.countable", { count: summary.machineRestGapCount })}
                </span>
              </div>
              <div className="bg-surface-container-lowest/80 rounded-lg p-2.5 border border-outline-variant/40">
                <span className="text-[10px] font-sans text-outline block">
                  {t("dash.down.friHolidays")}
                </span>
                <span className="text-sm font-bold text-primary block mt-0.5" dir="ltr">
                  {fmt(summary.holidayDowntimeH, 1, "h")}
                </span>
                <span className="text-[10px] text-outline font-sans">
                  {t("dash.down.offShift", { count: summary.holidayGapCount })}
                </span>
              </div>
            </div>
          )}

          <div className="space-y-2.5">
            {categories.length === 0 ? (
              <div className="py-8 text-center text-outline text-body-sm">
                {t("dash.down.noGaps")}
              </div>
            ) : (
              categories.map((cat) => (
                <div key={cat.name} className="space-y-1">
                  <div className="flex items-center justify-between font-label-sm text-label-sm">
                    <span className="text-on-surface font-medium truncate">
                      {cat.name}
                    </span>
                    <div className="flex items-center gap-1.5 font-mono text-xs shrink-0" dir="ltr">
                      <span className="text-on-surface font-bold">
                        {fmt(cat.hours, 1, "h")}
                      </span>
                      <span className="text-outline">
                        ({fmt(cat.pct, 1, "%")})
                      </span>
                    </div>
                  </div>
                  <div className="w-full h-2 bg-surface-container-lowest rounded-full overflow-hidden flex">
                    <div
                      className="h-full bg-secondary"
                      style={{ width: `${Math.min(100, cat.pct)}%` }}
                    />
                  </div>
                  <div className="flex items-center justify-between text-[10px] text-outline font-mono">
                    <span>{t("dash.down.gapsCount", { count: cat.count })}</span>
                    <span>
                      {t("dash.down.avgGap", {
                        val: fmt(cat.count > 0 ? cat.hours / cat.count : null, 1, "h"),
                      })}
                    </span>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>

        <div className="pt-2 border-t border-outline-variant/40 flex items-center justify-between font-label-sm text-[11px] text-outline">
          <span>{t("dash.down.nonNegative", { count: validGaps.length })}</span>
          <span className="font-mono text-secondary">
            {t("dash.down.overlaps", {
              count: downtimeGaps.filter((g) => g.is_overlap).length,
            })}
          </span>
        </div>
      </div>
    </section>
  );
}
