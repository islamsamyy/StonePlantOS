"use client";

import { useState } from "react";

interface EnergyConsumptionChartProps {
  onEngageEcoCut?: () => void;
  isEcoCutActive?: boolean;
}

export default function EnergyConsumptionChart({
  onEngageEcoCut,
  isEcoCutActive = false,
}: EnergyConsumptionChartProps) {
  const [hoveredPoint, setHoveredPoint] = useState<{
    time: string;
    kw: number;
    x: number;
    y: number;
  } | null>(null);

  // Key curve sample points for interactive hovering
  const dataPoints = [
    { time: "00:00", kw: 360, x: 0, y: 120 },
    { time: "02:00", kw: 375, x: 60, y: 125 },
    { time: "04:00", kw: 410, x: 120, y: 105 },
    { time: "06:00", kw: 435, x: 180, y: 95 },
    { time: "08:00", kw: 475, x: 240, y: 78 },
    { time: "10:00", kw: 505, x: 300, y: 82 },
    { time: "12:00", kw: 520, x: 360, y: 68 },
    { time: "14:22", kw: 542, x: 420, y: 54, isPeak: true },
    { time: "16:00", kw: 530, x: 480, y: 60 },
    { time: "18:00", kw: 480, x: 540, y: 88 },
    { time: "20:00", kw: 440, x: 600, y: 92 },
    { time: "22:00", kw: 415, x: 660, y: 102 },
    { time: "24:00", kw: 425, x: 700, y: 98 },
  ];

  return (
    <div className="bg-surface-container border border-outline-variant rounded p-space-md flex flex-col justify-between">
      {/* Header & Legend */}
      <div className="flex flex-wrap items-center justify-between gap-space-sm border-b border-surface-variant pb-space-sm">
        <div>
          <div className="flex items-center gap-2">
            <span className="font-headline-sm text-headline-sm text-on-surface">
              Multi-Wire Saw Fleet Power Profiles &amp; Demand
            </span>
            <span className="px-1.5 py-0.5 rounded text-[10px] font-label-sm bg-surface-container-high text-secondary font-data-metric uppercase">
              LIVE kW
            </span>
          </div>
          <p className="font-body-sm text-[11px] text-outline mt-0.5">
            Aggregate continuous load synchronized with Cairo Helwan 3-tier Time-Of-Use (TOU) tariff windows
          </p>
        </div>
        <div className="flex items-center gap-3 font-data-metric text-[11px]">
          <span className="flex items-center gap-1.5 text-on-surface">
            <span className="w-2 h-2 rounded-full bg-secondary" />
            Active Demand
          </span>
          <span className="flex items-center gap-1.5 text-error">
            <span className="w-3.5 h-0.5 border-t border-dashed border-error inline-block" />
            Contract Limit (600 kW)
          </span>
        </div>
      </div>

      {/* Real-Time Telemetry Trend SVG */}
      <div className="relative my-space-md bg-surface-container-lowest/80 rounded border border-outline-variant/60 p-space-sm">
        {/* TOU Window Header Banners inside Chart */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-1 mb-2 text-[10px] font-label-sm uppercase font-data-metric">
          <div className="bg-tertiary/10 border border-tertiary/20 text-tertiary px-2 py-1 rounded text-center">
            Off-Peak (00:00 - 08:00) • $0.048/kWh
          </div>
          <div className="bg-primary/10 border border-primary/20 text-primary px-2 py-1 rounded text-center">
            Mid-Peak Current (08:00 - 17:00) • $0.082/kWh
          </div>
          <div className="bg-error/15 border border-error/30 text-error px-2 py-1 rounded text-center animate-pulse">
            On-Peak Alert (17:00 - 22:00) • $0.145/kWh
          </div>
        </div>

        {/* Synthetic Industrial Power Vector Curve */}
        <div className="relative h-56 w-full">
          <svg
            className="w-full h-full overflow-visible"
            preserveAspectRatio="none"
            viewBox="0 0 700 200"
          >
            {/* Grid Lines */}
            <line
              opacity="0.4"
              stroke="#3d494c"
              strokeDasharray="3 3"
              strokeWidth="1"
              x1="0"
              x2="700"
              y1="20"
              y2="20"
            />
            <line
              opacity="0.4"
              stroke="#3d494c"
              strokeDasharray="3 3"
              strokeWidth="1"
              x1="0"
              x2="700"
              y1="65"
              y2="65"
            />
            <line
              opacity="0.4"
              stroke="#3d494c"
              strokeDasharray="3 3"
              strokeWidth="1"
              x1="0"
              x2="700"
              y1="110"
              y2="110"
            />
            <line
              opacity="0.4"
              stroke="#3d494c"
              strokeDasharray="3 3"
              strokeWidth="1"
              x1="0"
              x2="700"
              y1="155"
              y2="155"
            />

            {/* TOU Background Shading */}
            <rect
              fill="#4edea3"
              fillOpacity="0.03"
              height="190"
              width="233"
              x="0"
              y="0"
            />
            <rect
              fill="#4cd7f6"
              fillOpacity="0.04"
              height="190"
              width="262"
              x="233"
              y="0"
            />
            <rect
              fill="#ffb4ab"
              fillOpacity="0.06"
              height="190"
              width="205"
              x="495"
              y="0"
            />

            {/* 600 kW Contract Threshold Line */}
            <line
              stroke="#ffb4ab"
              strokeDasharray="6 4"
              strokeWidth="1.5"
              x1="0"
              x2="700"
              y1="40"
              y2="40"
            />
            <text
              fill="#ffb4ab"
              fontFamily="JetBrains Mono"
              fontSize="10"
              fontWeight="600"
              textAnchor="end"
              x="690"
              y="36"
            >
              600 kW CONTRACT LIMIT
            </text>

            {/* Saw #01 Profile (Cyan baseline) */}
            <path
              d="M0,135 Q30,130 60,138 T120,132 T180,128 T240,125 T300,118 T360,120 T420,115 T480,112 T540,118 T600,125 T660,130 T700,128"
              fill="none"
              stroke="#4cd7f6"
              strokeOpacity="0.4"
              strokeWidth="1"
            />

            {/* Total Fleet Power Aggregated Load Area & Line */}
            <defs>
              <linearGradient id="loadGrad" x1="0" x2="0" y1="0" y2="1">
                <stop offset="0%" stopColor="#4cd7f6" stopOpacity="0.28" />
                <stop offset="100%" stopColor="#4cd7f6" stopOpacity="0.0" />
              </linearGradient>
            </defs>
            <path
              d="M0,120 L30,115 L60,125 L90,110 L120,105 L150,112 L180,95 L210,98 L240,78 L270,72 L300,82 L330,65 L360,68 L390,62 L420,54 L450,68 L480,60 L510,75 L540,88 L570,80 L600,92 L630,95 L660,102 L700,98 L700,190 L0,190 Z"
              fill="url(#loadGrad)"
            />
            <path
              d="M0,120 L30,115 L60,125 L90,110 L120,105 L150,112 L180,95 L210,98 L240,78 L270,72 L300,82 L330,65 L360,68 L390,62 L420,54 L450,68 L480,60 L510,75 L540,88 L570,80 L600,92 L630,95 L660,102 L700,98"
              fill="none"
              stroke="#4cd7f6"
              strokeWidth="2.5"
            />

            {/* Interactive invisible hover triggers */}
            {dataPoints.map((pt) => (
              <circle
                key={pt.time}
                cx={pt.x}
                cy={pt.y}
                r="10"
                fill="transparent"
                className="cursor-pointer"
                onMouseEnter={() => setHoveredPoint(pt)}
                onMouseLeave={() => setHoveredPoint(null)}
              />
            ))}

            {/* Peak Event Node at 14:22 (420px, 54px) */}
            <circle
              cx="420"
              cy="54"
              fill="#f5c451"
              r="5"
              stroke="#10131d"
              strokeWidth="2"
            />
            <circle
              cx="420"
              cy="54"
              fill="none"
              opacity="0.6"
              r="9"
              stroke="#f5c451"
              strokeWidth="1"
            />
          </svg>

          {/* Floating Peak Tooltip Marker (HTML lines 221-226) */}
          <div className="absolute left-[57%] top-[12%] -translate-x-1/2 bg-surface-container-high border border-outline-variant px-2 py-1 rounded shadow-lg flex items-center gap-1.5 pointer-events-none">
            <span className="w-1.5 h-1.5 rounded-full bg-secondary" />
            <span className="font-data-metric text-[10px] text-on-surface font-semibold tabular-nums">
              PEAK: 542 kW @ 14:22
            </span>
            <span className="font-label-sm text-[9px] text-tertiary tabular-nums">
              (-58 kW SAFE)
            </span>
          </div>

          {/* Dynamic hover tooltip */}
          {hoveredPoint && hoveredPoint.time !== "14:22" && (
            <div
              className="absolute bg-surface-container-highest border border-secondary px-2 py-1 rounded text-[10px] font-mono pointer-events-none shadow-md"
              style={{
                left: `${(hoveredPoint.x / 700) * 100}%`,
                top: `${(hoveredPoint.y / 200) * 100 - 18}%`,
                transform: "translate(-50%, -100%)",
              }}
            >
              <div className="text-secondary font-bold">{hoveredPoint.time}</div>
              <div className="text-on-surface">{hoveredPoint.kw} kW</div>
            </div>
          )}
        </div>

        {/* Timeline X-Axis Labels */}
        <div className="flex justify-between items-center text-[10px] font-data-metric text-outline pt-1 border-t border-surface-variant/40 overflow-x-auto">
          <span>00:00</span>
          <span>03:00</span>
          <span>06:00</span>
          <span className="text-primary font-semibold">09:00</span>
          <span className="text-primary font-semibold">12:00</span>
          <span className="text-secondary font-bold">14:22 (Peak)</span>
          <span className="text-primary font-semibold">15:00</span>
          <span className="text-error font-semibold">18:00 (On-Peak)</span>
          <span>21:00</span>
          <span>24:00</span>
        </div>
      </div>

      {/* Bottom Warning & Load-Shed Recommendation strip */}
      <div className="bg-surface-container-lowest border border-outline-variant rounded p-space-sm flex flex-wrap items-center justify-between gap-space-sm text-[11px]">
        <div className="flex items-center gap-2">
          <span className="material-symbols-outlined text-[16px] text-primary shrink-0">
            tips_and_updates
          </span>
          <span className="text-on-surface font-body-sm">
            <strong className="text-primary">Load-Shed Protocol Advised:</strong> Saw #05 roughing schedule can be throttled by 15% at 17:00 to reduce demand charges by ~$340.
          </span>
        </div>
        <button
          type="button"
          onClick={onEngageEcoCut}
          className={`px-2.5 py-1 rounded font-label-sm text-[10px] uppercase font-bold transition-colors ${
            isEcoCutActive
              ? "bg-tertiary text-on-tertiary hover:bg-tertiary-fixed"
              : "bg-secondary text-on-secondary hover:bg-secondary-fixed"
          }`}
        >
          {isEcoCutActive ? "ECO-CUT ACTIVE (15% SHED)" : "ENGAGE TOU ECO-CUT"}
        </button>
      </div>
    </div>
  );
}
