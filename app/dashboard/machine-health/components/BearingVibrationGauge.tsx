"use client";

import { useState } from "react";
import type { SawId } from "../types";

interface BearingVibrationGaugeProps {
  selectedSawId: SawId;
  onOpenTripLog?: (sawId: SawId) => void;
  onNotify?: (message: string, icon?: string, isError?: boolean) => void;
}

export default function BearingVibrationGauge({
  selectedSawId,
  onOpenTripLog,
  onNotify,
}: BearingVibrationGaugeProps) {
  const [activeFftBand, setActiveFftBand] = useState<"1X" | "2X" | "HFE">("1X");
  const [slurryCentrifugeActive, setSlurryCentrifugeActive] = useState(true);

  const handleCentrifugeToggle = () => {
    setSlurryCentrifugeActive((prev) => !prev);
    onNotify?.(
      slurryCentrifugeActive
        ? "Slurry decanter centrifuge paused for backflush cycle"
        : "Slurry decanter centrifuge resumed at 2,400 RPM",
      "autorenew"
    );
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-gutter font-mono">
      {/* ISO 10816 Vibration Spectrum / Trend (8 Cols) - lines 485-563 */}
      <div className="lg:col-span-8 bg-surface-container p-space-md rounded flex flex-col justify-between shadow-sm border border-outline-variant/30">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
          <div>
            <div className="flex items-center gap-2">
              <span className="font-headline-sm text-headline-sm text-on-surface">
                Main Drive Flywheel Vibration Trend (RMS mm/s)
              </span>
              <span className="font-label-sm text-[10px] bg-secondary/15 text-secondary px-2 py-0.5 rounded font-bold">
                REALTIME FFT LOG
              </span>
            </div>
            <p className="font-body-sm text-body-sm text-on-surface-variant mt-0.5">
              Continuous ISO 10816-3 Class II Rigid Foundation Thresholds vs 24h Telemetry
            </p>
          </div>
          <div className="flex items-center gap-3 font-data-metric text-data-metric text-[11px] flex-wrap">
            <span className="flex items-center gap-1.5 text-secondary font-bold">
              <span className="w-2.5 h-1 bg-secondary rounded"></span> Saw #06
            </span>
            <span className="flex items-center gap-1.5 text-tertiary">
              <span className="w-2.5 h-1 bg-tertiary rounded"></span> Saw #01
            </span>
            <span className="flex items-center gap-1.5 text-error">
              <span className="w-2.5 h-0.5 border-t border-dashed border-error"></span> Alarm: 0.70
            </span>
            <span className="flex items-center gap-1.5 text-[#f5c451]">
              <span className="w-2.5 h-0.5 border-t border-dashed border-[#f5c451]"></span> Warn: 0.45
            </span>
          </div>
        </div>

        {/* Inline SVG Vibration Waveform Chart (Lines 501-548) */}
        <div className="relative w-full h-56 bg-surface-container-lowest rounded p-2 overflow-hidden flex flex-col justify-between border border-outline-variant/20">
          {/* Severity Zones Background Indicators */}
          <div className="absolute inset-0 flex flex-col pointer-events-none opacity-20">
            <div className="h-[25%] bg-error/40 border-b border-error"></div>
            <div className="h-[25%] bg-[#f5c451]/30 border-b border-[#f5c451]"></div>
            <div className="h-[30%] bg-secondary/20 border-b border-secondary"></div>
            <div className="h-[20%] bg-tertiary/20"></div>
          </div>

          <div className="relative z-10 flex justify-between font-label-sm text-[10px] text-outline">
            <span>0.80 mm/s [ZONE D - UNACCEPTABLE DAMAGE]</span>
            <span className="text-error font-data-metric font-bold">TRIP SETPOINT: 0.70</span>
          </div>
          <div className="relative z-10 flex justify-between font-label-sm text-[10px] text-outline">
            <span>0.45 mm/s [ZONE C - RESTRICTED RUNNING]</span>
            <span className="text-[#f5c451] font-data-metric font-bold">WARN: 0.45</span>
          </div>
          <div className="relative z-10 flex justify-between font-label-sm text-[10px] text-outline">
            <span>0.28 mm/s [ZONE B - ACCEPTABLE LONG-TERM]</span>
            <span className="text-secondary font-data-metric">ISO BASELINE</span>
          </div>
          <div className="relative z-10 flex justify-between font-label-sm text-[10px] text-outline">
            <span>0.00 mm/s [ZONE A - NEW/REFURBISHED]</span>
            <span className="text-tertiary font-data-metric">NORMAL CAL</span>
          </div>

          {/* Dynamic SVG Vector Curve (Lines 526-538) */}
          <svg
            className="absolute inset-0 w-full h-full p-2 pointer-events-none"
            preserveAspectRatio="none"
            viewBox="0 0 700 200"
          >
            {/* ISO Trip Guideline */}
            <line
              stroke="#ffb4ab"
              strokeDasharray="4 4"
              strokeWidth="1.2"
              x1="0"
              x2="700"
              y1="45"
              y2="45"
            />
            {/* ISO Warn Guideline */}
            <line
              opacity="0.6"
              stroke="#f5c451"
              strokeDasharray="4 4"
              strokeWidth="1.2"
              x1="0"
              x2="700"
              y1="95"
              y2="95"
            />
            {/* Saw #01 Trend (Stable in Zone A/B) */}
            <path
              d="M0,172 Q50,170 100,168 T200,169 T300,165 T400,167 T500,164 T600,166 T700,163"
              fill="none"
              stroke="#6ffbbe"
              strokeWidth="2"
            />
            {/* Saw #06 Trend (Rising toward Zone C alert) */}
            <path
              d="M0,160 Q60,155 120,150 T240,140 T360,132 T480,118 T560,105 T640,94 T700,88"
              fill="none"
              stroke="#4cd7f6"
              strokeWidth="2.5"
            />
            {/* Alert Sparkpoint at Saw #06 peak */}
            <circle cx="700" cy="88" fill="#4cd7f6" r="4" />
            <circle
              className="animate-ping"
              cx="700"
              cy="88"
              fill="#ffb4ab"
              opacity="0.75"
              r="7"
            />
          </svg>

          {/* Timeline Axis (Lines 540-547) */}
          <div className="relative z-10 flex justify-between pt-1 border-t border-surface-container font-data-metric text-[10px] text-outline">
            <span>24h AGO (02:00)</span>
            <span className="hidden sm:inline">18h AGO (08:00)</span>
            <span>12h AGO (14:00)</span>
            <span className="hidden sm:inline">6h AGO (20:00)</span>
            <span>2h AGO (00:00)</span>
            <span className="text-secondary font-bold">LIVE TELEMETRY (02:40)</span>
          </div>
        </div>

        {/* 3 FFT Diagnostics Metrics (Lines 549-562) */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 mt-3 pt-2 border-t border-surface-container-high text-on-surface-variant font-label-sm text-label-sm">
          <div
            onClick={() => setActiveFftBand("1X")}
            className={`p-1.5 rounded cursor-pointer transition-colors ${
              activeFftBand === "1X" ? "bg-surface-container-high" : "hover:bg-surface-container-lowest"
            }`}
          >
            <span className="text-outline block text-[10px]">HIGHEST PEAK FREQUENCY</span>
            <span className="text-on-surface font-data-metric text-data-metric font-semibold">
              142.8 Hz (1X RPM Pulley)
            </span>
          </div>
          <div
            onClick={() => setActiveFftBand("2X")}
            className={`p-1.5 rounded cursor-pointer transition-colors ${
              activeFftBand === "2X" ? "bg-surface-container-high" : "hover:bg-surface-container-lowest"
            }`}
          >
            <span className="text-outline block text-[10px]">CREST FACTOR (ACCEL)</span>
            <span className="text-secondary font-data-metric text-data-metric font-semibold">
              2.84 pk/rms (Normal)
            </span>
          </div>
          <div
            onClick={() => {
              setActiveFftBand("HFE");
              onOpenTripLog?.(selectedSawId);
            }}
            className={`p-1.5 rounded cursor-pointer transition-colors ${
              activeFftBand === "HFE" ? "bg-surface-container-high" : "hover:bg-surface-container-lowest"
            }`}
          >
            <span className="text-outline block text-[10px]">BEARING DEMODULATION (HFE)</span>
            <span className="text-[#f5c451] font-data-metric text-data-metric font-semibold flex items-center justify-between">
              <span>1.32 gE (Early Stage II)</span>
              <span className="material-symbols-outlined text-[13px] text-[#f5c451]">arrow_forward</span>
            </span>
          </div>
        </div>
      </div>

      {/* Slurry Cooling, Flow, pH & Specific Gravity Monitor (4 Cols) - lines 565-628 */}
      <div className="lg:col-span-4 bg-surface-container p-space-md rounded flex flex-col justify-between shadow-sm space-y-3 border border-outline-variant/30">
        <div className="flex items-center justify-between">
          <div>
            <span className="font-headline-sm text-headline-sm text-on-surface">
              Slurry Cooling &amp; Specific Gravity
            </span>
            <p className="font-body-sm text-body-sm text-outline">
              Diamond Wire Fluid Recirculation
            </p>
          </div>
          <span className="material-symbols-outlined text-secondary text-[22px]">
            water_drop
          </span>
        </div>

        {/* Total System Slurry Flow (Lines 573-585) */}
        <div className="bg-surface-container-lowest p-3 rounded space-y-3 border border-outline-variant/20">
          <div className="flex items-center justify-between">
            <span className="font-label-sm text-[11px] text-outline">
              TOTAL SYSTEM SLURRY FLOW
            </span>
            <span className="font-data-display text-[22px] text-tertiary font-bold">
              142 <span className="text-xs font-normal text-on-surface-variant">L/min</span>
            </span>
          </div>
          <div className="w-full bg-surface-container-high h-2 rounded-full overflow-hidden">
            <div className="bg-tertiary h-full rounded-full" style={{ width: "79%" }}></div>
          </div>
          <div className="flex justify-between font-label-sm text-[10px] text-outline">
            <span>Nominal: 130-160 L/min</span>
            <span className="text-tertiary font-semibold">Pressure: 3.82 bar</span>
          </div>
        </div>

        {/* 4 Bento Spec Cards (Lines 586-619) */}
        <div className="grid grid-cols-2 gap-2 font-data-metric text-data-metric">
          {/* Specific Gravity */}
          <div className="bg-surface-container-lowest p-2 rounded border border-outline-variant/20">
            <span className="font-label-sm text-[10px] text-outline block">SPECIFIC GRAVITY</span>
            <div className="flex items-baseline gap-1 mt-1">
              <span className="text-headline-sm text-on-surface font-bold">1.08</span>
              <span className="text-on-surface-variant text-[11px]">g/cm³</span>
            </div>
            <span className="font-label-sm text-[10px] text-tertiary mt-1 block">
              TARGET: 1.05 - 1.10
            </span>
          </div>

          {/* Slurry pH Level */}
          <div className="bg-surface-container-lowest p-2 rounded border border-outline-variant/20">
            <span className="font-label-sm text-[10px] text-outline block">SLURRY pH LEVEL</span>
            <div className="flex items-baseline gap-1 mt-1">
              <span className="text-headline-sm text-on-surface font-bold">8.4</span>
              <span className="text-on-surface-variant text-[11px]">pH</span>
            </div>
            <span className="font-label-sm text-[10px] text-secondary mt-1 block">
              ALKALINE (STABLE)
            </span>
          </div>

          {/* Chiller Delta-T */}
          <div className="bg-surface-container-lowest p-2 rounded border border-outline-variant/20">
            <span className="font-label-sm text-[10px] text-outline block">CHILLER DELTA-T</span>
            <div className="flex items-baseline gap-1 mt-1">
              <span className="text-headline-sm text-on-surface font-bold">4.8</span>
              <span className="text-on-surface-variant text-[11px]">°C</span>
            </div>
            <span className="font-label-sm text-[10px] text-tertiary mt-1 block">
              IN: 22.1° / OUT: 17.3°
            </span>
          </div>

          {/* Filter Clog Sensor */}
          <div className="bg-surface-container-lowest p-2 rounded border border-outline-variant/20">
            <span className="font-label-sm text-[10px] text-outline block">FILTER CLOG SENSOR</span>
            <div className="flex items-baseline gap-1 mt-1">
              <span className="text-headline-sm text-on-surface font-bold">0.14</span>
              <span className="text-on-surface-variant text-[11px]">Δ bar</span>
            </div>
            <span className="font-label-sm text-[10px] text-tertiary mt-1 block">
              CYCLONE FILTER OK
            </span>
          </div>
        </div>

        {/* Footer Status with Interactive Centrifuge Toggle (Lines 620-627) */}
        <div
          onClick={handleCentrifugeToggle}
          className="bg-surface-container-low p-2 rounded text-on-surface-variant font-label-sm text-[11px] flex items-center justify-between cursor-pointer hover:bg-surface-container-high transition-colors"
          title="Click to toggle centrifuge backflush status"
        >
          <span className="flex items-center gap-1.5">
            <span
              className={`material-symbols-outlined text-[15px] text-secondary ${
                slurryCentrifugeActive ? "animate-spin" : ""
              }`}
            >
              autorenew
            </span>
            <span>
              {slurryCentrifugeActive
                ? "Slurry decanter centrifuge active"
                : "Centrifuge in automated backflush"}
            </span>
          </span>
          <span className="font-data-metric text-on-surface font-semibold">
            {slurryCentrifugeActive ? "Speed: 2,400 RPM" : "Standby"}
          </span>
        </div>
      </div>
    </div>
  );
}
