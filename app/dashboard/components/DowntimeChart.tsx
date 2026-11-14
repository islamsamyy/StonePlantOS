"use client";

import type { DailyKpiRow, DowntimeGapRow } from "@/lib/kpi";
import { fmt } from "@/lib/kpi";

export default function DowntimeChart({
  dailyKpis,
  downtimeGaps,
}: {
  dailyKpis: DailyKpiRow[];
  downtimeGaps: DowntimeGapRow[];
}) {
  // Take up to 14 chronological days for the trend chart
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

  // Group downtime gaps by category
  const validGaps = downtimeGaps.filter(
    (g) => g.gap_hours !== null && g.gap_hours >= 0
  );
  const totalDowntimeH = validGaps.reduce(
    (acc, g) => acc + (g.gap_hours ?? 0),
    0
  );

  const catMap = new Map<string, { hours: number; count: number }>();
  for (const g of validGaps) {
    const cat = g.category || "Unclassified";
    const cur = catMap.get(cat) ?? { hours: 0, count: 0 };
    cur.hours += g.gap_hours ?? 0;
    cur.count += 1;
    catMap.set(cat, cur);
  }

  const categories = Array.from(catMap.entries())
    .map(([name, stats]) => ({
      name,
      hours: stats.hours,
      count: stats.count,
      pct: totalDowntimeH > 0 ? (stats.hours / totalDowntimeH) * 100 : 0,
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
    <section className="grid grid-cols-1 lg:grid-cols-12 gap-space-md">
      {/* Left: Daily Production Area & Rate Trend */}
      <div className="lg:col-span-8 bg-surface-container rounded-lg p-space-md flex flex-col justify-between border border-outline-variant/60">
        <div>
          <div className="flex items-center justify-between border-b border-outline-variant/60 pb-space-sm mb-space-sm">
            <div>
              <div className="flex items-center gap-2">
                <span className="material-symbols-outlined text-[18px] text-secondary">
                  analytics
                </span>
                <h3 className="font-headline-sm text-headline-sm text-on-surface uppercase tracking-tight">
                  Daily Production Area &amp; Cutting Rate (`daily_kpis`)
                </h3>
              </div>
              <p className="font-body-sm text-body-sm text-on-surface-variant mt-0.5">
                Daily sawn area (m²) and output rate (m²/h) from completed operations
              </p>
            </div>
            <span className="font-mono text-xs text-outline">
              {chronological.length} Active Production Days
            </span>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 mb-3">
            <div className="bg-surface-container-lowest/80 rounded p-2 border border-outline-variant/40">
              <span className="font-label-sm text-[10px] text-outline uppercase block">
                Mean Output Rate
              </span>
              <span className="font-data-metric text-headline-sm text-secondary font-mono">
                {fmt(avgRate, 2)}
              </span>
              <span className="font-label-sm text-[10px] text-outline ml-1">
                m²/h
              </span>
            </div>
            <div className="bg-surface-container-lowest/80 rounded p-2 border border-outline-variant/40">
              <span className="font-label-sm text-[10px] text-outline uppercase block">
                Peak Daily Rate
              </span>
              <span className="font-data-metric text-headline-sm text-tertiary font-mono">
                {fmt(peakRate, 2)}
              </span>
              <span className="font-label-sm text-[10px] text-outline ml-1">
                m²/h
              </span>
            </div>
            <div className="bg-surface-container-lowest/80 rounded p-2 border border-outline-variant/40">
              <span className="font-label-sm text-[10px] text-outline uppercase block">
                Window Area
              </span>
              <span className="font-data-metric text-headline-sm text-primary font-mono">
                {fmt(totalArea, 1)}
              </span>
              <span className="font-label-sm text-[10px] text-outline ml-1">
                m²
              </span>
            </div>
            <div className="bg-surface-container-lowest/80 rounded p-2 border border-outline-variant/40">
              <span className="font-label-sm text-[10px] text-outline uppercase block">
                Window Hours
              </span>
              <span className="font-data-metric text-headline-sm text-on-surface font-mono">
                {fmt(totalHours, 1)}
              </span>
              <span className="font-label-sm text-[10px] text-outline ml-1">
                h
              </span>
            </div>
          </div>

          <div className="relative w-full bg-surface-container-lowest rounded p-2 border border-outline-variant/40 overflow-hidden">
            {chronological.length === 0 ? (
              <div className="h-44 flex items-center justify-center text-outline text-body-sm">
                No completed daily production records in selected window.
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
                        stroke="#3d494c"
                        strokeDasharray="2 3"
                        strokeOpacity="0.6"
                      />
                      <text
                        x={padL - 6}
                        y={y + 3}
                        fill="#869397"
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
                    stroke="#4cd7f6"
                    strokeWidth="2"
                  />
                )}
                {rateLinePath && (
                  <path
                    d={rateLinePath}
                    fill="none"
                    stroke="#6ffbbe"
                    strokeWidth="2"
                  />
                )}

                {areaPoints.map((pt, i) => (
                  <g key={i}>
                    <circle
                      cx={pt.x}
                      cy={pt.y}
                      r="3"
                      fill="#4cd7f6"
                      stroke="#10131d"
                      strokeWidth="1.5"
                    />
                    <text
                      x={pt.x}
                      y={chartHeight - 6}
                      fill="#869397"
                      fontSize="8"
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

        <div className="pt-2 mt-2 border-t border-outline-variant/40 flex items-center justify-between text-xs font-label-sm text-outline">
          <div className="flex items-center gap-4">
            <span className="flex items-center gap-1.5">
              <span className="w-3 h-1 bg-secondary rounded-full" />
              Daily Area (m²)
            </span>
            <span className="flex items-center gap-1.5">
              <span className="w-3 h-1 bg-tertiary rounded-full" />
              Cutting Rate (m²/h)
            </span>
          </div>
          <span className="text-tertiary font-mono">VIEW: public.daily_kpis</span>
        </div>
      </div>

      {/* Right: Downtime Breakdown from downtime_gaps */}
      <div className="lg:col-span-4 bg-surface-container rounded-lg p-space-md flex flex-col justify-between border border-outline-variant/60 space-y-space-sm">
        <div>
          <div className="flex items-center justify-between border-b border-outline-variant/60 pb-space-sm mb-space-sm">
            <div className="flex items-center gap-2">
              <span className="material-symbols-outlined text-[18px] text-amber-400">
                warning
              </span>
              <h3 className="font-headline-sm text-headline-sm text-on-surface uppercase tracking-tight">
                Downtime Gaps (`downtime_gaps`)
              </h3>
            </div>
            <span className="px-2 py-0.5 rounded bg-amber-400/10 text-amber-300 font-label-sm text-label-sm font-data-metric border border-amber-400/30">
              {fmt(totalDowntimeH, 1, "h")}
            </span>
          </div>

          <div className="space-y-2.5">
            {categories.length === 0 ? (
              <div className="py-8 text-center text-outline text-body-sm">
                No downtime gaps recorded.
              </div>
            ) : (
              categories.map((cat) => (
                <div key={cat.name} className="space-y-1">
                  <div className="flex items-center justify-between font-label-sm text-label-sm">
                    <span className="text-on-surface font-medium truncate">
                      {cat.name}
                    </span>
                    <div className="flex items-center gap-1.5 font-mono text-xs shrink-0">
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
                    <span>{cat.count} gaps</span>
                    <span>
                      Avg: {fmt(cat.count > 0 ? cat.hours / cat.count : null, 1, "h")}
                    </span>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>

        <div className="pt-2 border-t border-outline-variant/40 flex items-center justify-between font-label-sm text-[11px] text-outline">
          <span>Non-negative gaps ({validGaps.length})</span>
          <span className="font-mono text-secondary">
            Overlaps: {downtimeGaps.filter((g) => g.is_overlap).length}
          </span>
        </div>
      </div>
    </section>
  );
}
