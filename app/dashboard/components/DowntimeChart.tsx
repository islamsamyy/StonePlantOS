"use client";

import { useState } from "react";

interface HourlyDataPoint {
  time: string;
  volumeM2H: number;
  downfeedMmMin: number;
  activeSaws: number;
  shift: "Shift A" | "Shift B";
}

const TIMEFRAME_DATA: Record<
  "24h" | "7d" | "30d",
  {
    points: HourlyDataPoint[];
    avgVolume: number;
    avgDownfeed: number;
    peakVelocity: number;
    totalArea: number;
  }
> = {
  "24h": {
    points: [
      { time: "00:00", volumeM2H: 120, downfeedMmMin: 2.8, activeSaws: 5, shift: "Shift B" },
      { time: "02:00", volumeM2H: 135, downfeedMmMin: 3.0, activeSaws: 5, shift: "Shift B" },
      { time: "04:00", volumeM2H: 142, downfeedMmMin: 3.2, activeSaws: 5, shift: "Shift B" },
      { time: "06:00", volumeM2H: 128, downfeedMmMin: 2.9, activeSaws: 4, shift: "Shift B" },
      { time: "08:00", volumeM2H: 155, downfeedMmMin: 3.6, activeSaws: 5, shift: "Shift A" },
      { time: "10:00", volumeM2H: 168, downfeedMmMin: 3.9, activeSaws: 5, shift: "Shift A" },
      { time: "12:00", volumeM2H: 162, downfeedMmMin: 3.7, activeSaws: 5, shift: "Shift A" },
      { time: "14:00", volumeM2H: 175, downfeedMmMin: 4.15, activeSaws: 5, shift: "Shift A" },
      { time: "16:00", volumeM2H: 158, downfeedMmMin: 3.5, activeSaws: 5, shift: "Shift A" },
      { time: "18:00", volumeM2H: 145, downfeedMmMin: 3.3, activeSaws: 5, shift: "Shift B" },
      { time: "20:00", volumeM2H: 150, downfeedMmMin: 3.4, activeSaws: 5, shift: "Shift B" },
      { time: "22:00", volumeM2H: 140, downfeedMmMin: 3.1, activeSaws: 5, shift: "Shift B" },
    ],
    avgVolume: 148.5,
    avgDownfeed: 3.42,
    peakVelocity: 4.15,
    totalArea: 3225.4,
  },
  "7d": {
    points: [
      { time: "Mon", volumeM2H: 142, downfeedMmMin: 3.3, activeSaws: 5, shift: "Shift A" },
      { time: "Tue", volumeM2H: 151, downfeedMmMin: 3.5, activeSaws: 5, shift: "Shift A" },
      { time: "Wed", volumeM2H: 148, downfeedMmMin: 3.4, activeSaws: 5, shift: "Shift A" },
      { time: "Thu", volumeM2H: 160, downfeedMmMin: 3.8, activeSaws: 6, shift: "Shift A" },
      { time: "Fri", volumeM2H: 165, downfeedMmMin: 3.9, activeSaws: 6, shift: "Shift A" },
      { time: "Sat", volumeM2H: 138, downfeedMmMin: 3.1, activeSaws: 4, shift: "Shift B" },
      { time: "Sun", volumeM2H: 145, downfeedMmMin: 3.4, activeSaws: 5, shift: "Shift B" },
    ],
    avgVolume: 149.8,
    avgDownfeed: 3.48,
    peakVelocity: 4.2,
    totalArea: 22450.0,
  },
  "30d": {
    points: [
      { time: "Wk 1", volumeM2H: 140, downfeedMmMin: 3.2, activeSaws: 5, shift: "Shift A" },
      { time: "Wk 2", volumeM2H: 146, downfeedMmMin: 3.4, activeSaws: 5, shift: "Shift A" },
      { time: "Wk 3", volumeM2H: 152, downfeedMmMin: 3.5, activeSaws: 5, shift: "Shift A" },
      { time: "Wk 4", volumeM2H: 156, downfeedMmMin: 3.7, activeSaws: 6, shift: "Shift A" },
    ],
    avgVolume: 148.5,
    avgDownfeed: 3.45,
    peakVelocity: 4.25,
    totalArea: 94820.0,
  },
};

interface DowntimeCategory {
  id: string;
  name: string;
  hours: number;
  percentage: number;
  eventsCount: number;
  color: string;
  barColor: string;
  avgDuration: string;
}

const DOWNTIME_CATEGORIES: DowntimeCategory[] = [
  {
    id: "blade_reload",
    name: "Blade Reload & Wire Splicing",
    hours: 2.1,
    percentage: 38.9,
    eventsCount: 4,
    color: "#4cd7f6",
    barColor: "bg-secondary",
    avgDuration: "31.5 min",
  },
  {
    id: "block_setup",
    name: "Block Setup & Trolley Alignment",
    hours: 1.4,
    percentage: 25.9,
    eventsCount: 6,
    color: "#acedff",
    barColor: "bg-primary",
    avgDuration: "14.0 min",
  },
  {
    id: "hydraulic_check",
    name: "Hydraulic & Tension Calibration",
    hours: 1.1,
    percentage: 20.4,
    eventsCount: 2,
    color: "#6ffbbe",
    barColor: "bg-tertiary",
    avgDuration: "33.0 min",
  },
  {
    id: "maintenance",
    name: "Unscheduled Maintenance / Cleanout",
    hours: 0.8,
    percentage: 14.8,
    eventsCount: 1,
    color: "#ffb4ab",
    barColor: "bg-error",
    avgDuration: "48.0 min",
  },
];

export default function DowntimeChart() {
  const [timeframe, setTimeframe] = useState<"24h" | "7d" | "30d">("24h");
  const [hoveredPointIndex, setHoveredPointIndex] = useState<number | null>(null);

  const currentDataset = TIMEFRAME_DATA[timeframe];
  const points = currentDataset.points;

  // Chart coordinate math
  const chartWidth = 560;
  const chartHeight = 180;
  const paddingLeft = 36;
  const paddingRight = 16;
  const paddingTop = 20;
  const paddingBottom = 26;

  const innerWidth = chartWidth - paddingLeft - paddingRight;
  const innerHeight = chartHeight - paddingTop - paddingBottom;

  const maxVolume = 200;
  const maxDownfeed = 5.0;

  // Generate SVG path for volume area
  const volumePathPoints = points.map((p, i) => {
    const x = paddingLeft + (i / (points.length - 1)) * innerWidth;
    const y = paddingTop + innerHeight - (p.volumeM2H / maxVolume) * innerHeight;
    return { x, y, data: p };
  });

  const volumeLinePath = volumePathPoints.reduce(
    (acc, curr, i) =>
      i === 0 ? `M ${curr.x} ${curr.y}` : `${acc} L ${curr.x} ${curr.y}`,
    ""
  );

  const volumeAreaPath = `${volumeLinePath} L ${
    volumePathPoints[volumePathPoints.length - 1].x
  } ${paddingTop + innerHeight} L ${volumePathPoints[0].x} ${
    paddingTop + innerHeight
  } Z`;

  // Generate SVG path for downfeed line
  const downfeedPathPoints = points.map((p, i) => {
    const x = paddingLeft + (i / (points.length - 1)) * innerWidth;
    const y =
      paddingTop + innerHeight - (p.downfeedMmMin / maxDownfeed) * innerHeight;
    return { x, y, data: p };
  });

  const downfeedLinePath = downfeedPathPoints.reduce(
    (acc, curr, i) =>
      i === 0 ? `M ${curr.x} ${curr.y}` : `${acc} L ${curr.x} ${curr.y}`,
    ""
  );

  return (
    <section className="grid grid-cols-1 lg:grid-cols-12 gap-space-md">
      {/* LEFT (8 cols): Production Volume & Downfeed Velocity Analytics */}
      <div className="lg:col-span-8 bg-surface-container rounded-lg p-space-md flex flex-col justify-between border border-outline-variant/60">
        <div>
          {/* Header Controls */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-space-xs border-b border-outline-variant/60 pb-space-sm mb-space-sm">
            <div>
              <div className="flex items-center gap-2">
                <span className="material-symbols-outlined text-[18px] text-secondary">
                  analytics
                </span>
                <h3 className="font-headline-sm text-headline-sm text-on-surface uppercase tracking-tight">
                  Production Rate & Downfeed Velocity
                </h3>
              </div>
              <p className="font-body-sm text-body-sm text-on-surface-variant mt-0.5">
                Correlation between cutting volume ($m^2/h$) and multi-wire penetration speed ($mm/min$)
              </p>
            </div>

            {/* Timeframe Selector */}
            <div className="flex items-center gap-1 bg-surface-container-low p-1 rounded border border-outline-variant/60 font-label-sm text-label-sm shrink-0">
              <button
                type="button"
                onClick={() => setTimeframe("24h")}
                className={`px-2 py-0.5 rounded transition-colors font-data-metric ${
                  timeframe === "24h"
                    ? "bg-secondary text-on-secondary font-semibold"
                    : "text-on-surface-variant hover:text-on-surface"
                }`}
              >
                24H
              </button>
              <button
                type="button"
                onClick={() => setTimeframe("7d")}
                className={`px-2 py-0.5 rounded transition-colors font-data-metric ${
                  timeframe === "7d"
                    ? "bg-secondary text-on-secondary font-semibold"
                    : "text-on-surface-variant hover:text-on-surface"
                }`}
              >
                7D
              </button>
              <button
                type="button"
                onClick={() => setTimeframe("30d")}
                className={`px-2 py-0.5 rounded transition-colors font-data-metric ${
                  timeframe === "30d"
                    ? "bg-secondary text-on-secondary font-semibold"
                    : "text-on-surface-variant hover:text-on-surface"
                }`}
              >
                30D
              </button>
            </div>
          </div>

          {/* Quick Metric Badges */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 mb-3">
            <div className="bg-surface-container-lowest/80 rounded p-2 border border-outline-variant/40">
              <span className="font-label-sm text-[10px] text-outline uppercase block">
                Avg Rate
              </span>
              <span className="font-data-metric text-headline-sm text-secondary font-mono">
                {currentDataset.avgVolume}
              </span>
              <span className="font-label-sm text-[10px] text-outline ml-1">
                m²/h
              </span>
            </div>

            <div className="bg-surface-container-lowest/80 rounded p-2 border border-outline-variant/40">
              <span className="font-label-sm text-[10px] text-outline uppercase block">
                Mean Downfeed
              </span>
              <span className="font-data-metric text-headline-sm text-tertiary font-mono">
                {currentDataset.avgDownfeed}
              </span>
              <span className="font-label-sm text-[10px] text-outline ml-1">
                mm/min
              </span>
            </div>

            <div className="bg-surface-container-lowest/80 rounded p-2 border border-outline-variant/40">
              <span className="font-label-sm text-[10px] text-outline uppercase block">
                Peak Velocity
              </span>
              <span className="font-data-metric text-headline-sm text-primary font-mono">
                {currentDataset.peakVelocity}
              </span>
              <span className="font-label-sm text-[10px] text-outline ml-1">
                mm/min
              </span>
            </div>

            <div className="bg-surface-container-lowest/80 rounded p-2 border border-outline-variant/40">
              <span className="font-label-sm text-[10px] text-outline uppercase block">
                Total Output
              </span>
              <span className="font-data-metric text-headline-sm text-on-surface font-mono">
                {currentDataset.totalArea.toLocaleString()}
              </span>
              <span className="font-label-sm text-[10px] text-outline ml-1">
                m²
              </span>
            </div>
          </div>

          {/* SVG Chart Area */}
          <div className="relative w-full bg-surface-container-lowest rounded p-2 border border-outline-variant/40 overflow-hidden">
            <svg
              viewBox={`0 0 ${chartWidth} ${chartHeight}`}
              className="w-full h-auto overflow-visible select-none"
            >
              <defs>
                <linearGradient id="volumeGradient" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#4cd7f6" stopOpacity="0.35" />
                  <stop offset="100%" stopColor="#4cd7f6" stopOpacity="0.0" />
                </linearGradient>
                <linearGradient id="downfeedLineGrad" x1="0" y1="0" x2="1" y2="0">
                  <stop offset="0%" stopColor="#6ffbbe" />
                  <stop offset="100%" stopColor="#4edea3" />
                </linearGradient>
              </defs>

              {/* Grid Lines */}
              {[0, 0.25, 0.5, 0.75, 1].map((pct, i) => {
                const y = paddingTop + innerHeight * (1 - pct);
                return (
                  <g key={i}>
                    <line
                      x1={paddingLeft}
                      y1={y}
                      x2={chartWidth - paddingRight}
                      y2={y}
                      stroke="#3d494c"
                      strokeDasharray="2 3"
                      strokeOpacity="0.6"
                    />
                    <text
                      x={paddingLeft - 6}
                      y={y + 3}
                      fill="#869397"
                      fontSize="9"
                      fontFamily="JetBrains Mono"
                      textAnchor="end"
                    >
                      {Math.round(maxVolume * pct)}
                    </text>
                  </g>
                );
              })}

              {/* Optimal downfeed line at 3.5 mm/min */}
              <line
                x1={paddingLeft}
                y1={paddingTop + innerHeight - (3.5 / maxDownfeed) * innerHeight}
                x2={chartWidth - paddingRight}
                y2={paddingTop + innerHeight - (3.5 / maxDownfeed) * innerHeight}
                stroke="#6ffbbe"
                strokeDasharray="4 4"
                strokeWidth="1"
                strokeOpacity="0.4"
              />

              {/* Volume Area & Line */}
              <path d={volumeAreaPath} fill="url(#volumeGradient)" />
              <path
                d={volumeLinePath}
                fill="none"
                stroke="#4cd7f6"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              />

              {/* Downfeed Velocity Line */}
              <path
                d={downfeedLinePath}
                fill="none"
                stroke="url(#downfeedLineGrad)"
                strokeWidth="2.5"
                strokeLinecap="round"
                strokeLinejoin="round"
              />

              {/* Data Dots & Tooltip Hit Area */}
              {volumePathPoints.map((pt, i) => {
                const isHovered = hoveredPointIndex === i;
                const downPt = downfeedPathPoints[i];
                return (
                  <g
                    key={i}
                    onMouseEnter={() => setHoveredPointIndex(i)}
                    onMouseLeave={() => setHoveredPointIndex(null)}
                    className="cursor-pointer"
                  >
                    {/* Hover vertical guide line */}
                    {isHovered && (
                      <line
                        x1={pt.x}
                        y1={paddingTop}
                        x2={pt.x}
                        y2={paddingTop + innerHeight}
                        stroke="#acedff"
                        strokeDasharray="2 2"
                        strokeWidth="1"
                      />
                    )}

                    {/* Downfeed Dot */}
                    <circle
                      cx={downPt.x}
                      cy={downPt.y}
                      r={isHovered ? 5 : 3}
                      fill="#10131d"
                      stroke="#6ffbbe"
                      strokeWidth="2"
                      className="transition-all duration-150"
                    />

                    {/* Volume Dot */}
                    <circle
                      cx={pt.x}
                      cy={pt.y}
                      r={isHovered ? 4.5 : 2.5}
                      fill="#4cd7f6"
                      stroke="#10131d"
                      strokeWidth="1.5"
                      className="transition-all duration-150"
                    />

                    {/* X-axis labels */}
                    <text
                      x={pt.x}
                      y={chartHeight - 6}
                      fill={isHovered ? "#acedff" : "#869397"}
                      fontSize="9"
                      fontFamily="JetBrains Mono"
                      textAnchor="middle"
                    >
                      {pt.data.time}
                    </text>
                  </g>
                );
              })}
            </svg>

            {/* Hover Tooltip Overlay */}
            {hoveredPointIndex !== null && (
              <div className="absolute top-3 right-3 bg-surface-container-high/95 backdrop-blur-sm border border-secondary/40 p-2 rounded text-xs font-mono shadow-lg pointer-events-none z-10 space-y-0.5">
                <div className="text-secondary font-semibold">
                  {points[hoveredPointIndex].time} ({points[hoveredPointIndex].shift})
                </div>
                <div className="text-on-surface">
                  Rate:{" "}
                  <strong className="text-secondary">
                    {points[hoveredPointIndex].volumeM2H} m²/h
                  </strong>
                </div>
                <div className="text-on-surface">
                  Downfeed:{" "}
                  <strong className="text-tertiary">
                    {points[hoveredPointIndex].downfeedMmMin} mm/min
                  </strong>
                </div>
                <div className="text-outline text-[10px]">
                  Active Gang: {points[hoveredPointIndex].activeSaws} Saws
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Legend */}
        <div className="pt-2 mt-2 border-t border-outline-variant/40 flex flex-wrap items-center justify-between text-xs font-label-sm text-outline">
          <div className="flex items-center gap-4">
            <div className="flex items-center gap-1.5">
              <span className="w-3 h-1 bg-secondary rounded-full" />
              <span className="text-on-surface-variant">
                Cutting Rate ($m^2/h$)
              </span>
            </div>
            <div className="flex items-center gap-1.5">
              <span className="w-3 h-1 bg-tertiary rounded-full" />
              <span className="text-on-surface-variant">
                Downfeed Velocity ($mm/min$)
              </span>
            </div>
            <div className="flex items-center gap-1.5 hidden sm:flex">
              <span className="w-3 h-0.5 border-t border-dashed border-tertiary/70" />
              <span className="text-outline">Target (3.5 mm/min)</span>
            </div>
          </div>
          <span className="text-tertiary font-mono">
            SYNCED: MQTT TELEMETRY 5s
          </span>
        </div>
      </div>

      {/* RIGHT (4 cols): Downtime Category Breakdown & Stoppage Analysis */}
      <div className="lg:col-span-4 bg-surface-container rounded-lg p-space-md flex flex-col justify-between border border-outline-variant/60 space-y-space-sm">
        <div>
          {/* Header */}
          <div className="flex items-center justify-between border-b border-outline-variant/60 pb-space-sm mb-space-sm">
            <div className="flex items-center gap-2">
              <span className="material-symbols-outlined text-[18px] text-amber-400">
                warning
              </span>
              <h3 className="font-headline-sm text-headline-sm text-on-surface uppercase tracking-tight">
                Downtime Breakdown
              </h3>
            </div>
            <span className="px-2 py-0.5 rounded bg-amber-400/10 text-amber-300 font-label-sm text-label-sm font-data-metric border border-amber-400/30">
              5.4h TOTAL
            </span>
          </div>

          {/* Stoppage Rate Summary Box */}
          <div className="bg-surface-container-lowest/80 rounded p-space-sm border border-outline-variant/40 mb-3 space-y-1">
            <div className="flex items-center justify-between font-label-sm text-label-sm">
              <span className="text-outline">Fleet Runtime Impact:</span>
              <span className="font-data-metric text-on-surface font-mono">
                3.8% of Scheduled Time
              </span>
            </div>
            <div className="w-full h-1.5 bg-surface-container-high rounded-full overflow-hidden flex">
              <div
                className="h-full bg-secondary"
                style={{ width: "38.9%" }}
                title="Blade Reload"
              />
              <div
                className="h-full bg-primary"
                style={{ width: "25.9%" }}
                title="Block Setup"
              />
              <div
                className="h-full bg-tertiary"
                style={{ width: "20.4%" }}
                title="Hydraulic"
              />
              <div
                className="h-full bg-error"
                style={{ width: "14.8%" }}
                title="Maintenance"
              />
            </div>
            <div className="flex items-center justify-between text-[10px] text-outline font-mono pt-0.5">
              <span>MTBF: 48.6 hrs</span>
              <span>MTTR: 24 mins</span>
            </div>
          </div>

          {/* Category Progress Bars */}
          <div className="space-y-2.5">
            {DOWNTIME_CATEGORIES.map((cat) => (
              <div key={cat.id} className="space-y-1">
                <div className="flex items-center justify-between font-label-sm text-label-sm">
                  <span className="text-on-surface font-medium truncate">
                    {cat.name}
                  </span>
                  <div className="flex items-center gap-1.5 font-mono text-xs shrink-0">
                    <span className="text-on-surface font-bold">
                      {cat.hours}h
                    </span>
                    <span className="text-outline">({cat.percentage}%)</span>
                  </div>
                </div>

                <div className="w-full h-2 bg-surface-container-lowest rounded-full overflow-hidden flex">
                  <div
                    className={`h-full ${cat.barColor} transition-all duration-300`}
                    style={{ width: `${cat.percentage}%` }}
                  />
                </div>

                <div className="flex items-center justify-between text-[10px] text-outline font-mono">
                  <span>{cat.eventsCount} events logged</span>
                  <span>Avg: {cat.avgDuration} / event</span>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Footer Audit Status */}
        <div className="pt-2 border-t border-outline-variant/40 flex items-center justify-between font-label-sm text-[11px] text-outline">
          <span className="flex items-center gap-1">
            <span className="material-symbols-outlined text-[13px] text-tertiary">
              check_circle
            </span>
            Within ISO-9001 limits
          </span>
          <span className="font-mono text-secondary">Target &lt; 5.0%</span>
        </div>
      </div>
    </section>
  );
}
