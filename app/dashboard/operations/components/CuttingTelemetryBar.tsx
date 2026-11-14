"use client";

import { useState } from "react";

interface CuttingTelemetryBarProps {
  onNotify?: (message: string, icon?: string, isError?: boolean) => void;
}

export default function CuttingTelemetryBar({ onNotify }: CuttingTelemetryBarProps) {
  const [isOverridden, setIsOverridden] = useState(false);
  const [showOverrideModal, setShowOverrideModal] = useState(false);
  const [isSyncing, setIsSyncing] = useState(false);
  const [syncTimestamp, setSyncTimestamp] = useState("0.8s ago");

  const handleSync = () => {
    setIsSyncing(true);
    setTimeout(() => {
      setIsSyncing(false);
      setSyncTimestamp("Just now");
      if (onNotify) {
        onNotify("Machine telemetry synchronized with MQTT broker", "sync");
      }
    }, 600);
  };

  const handleOverrideConfirm = () => {
    setIsOverridden(true);
    setShowOverrideModal(false);
    if (onNotify) {
      onNotify("Saw #06 hydraulic clamp tension limit overridden by supervisor", "warning", true);
    }
  };

  return (
    <div className="space-y-space-md">
      {/* GLOBAL MACHINE TELEMETRY TICKER (Requirement 5) */}
      <div className="w-full bg-surface-container-low rounded p-space-sm flex flex-wrap items-center justify-between gap-space-sm border border-outline-variant/60">
        <div className="flex flex-wrap items-center gap-space-md min-w-0">
          {/* Live indicator */}
          <div className="flex items-center gap-2">
            <span className="relative flex h-2.5 w-2.5">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-secondary opacity-75" />
              <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-secondary" />
            </span>
            <span className="font-label-sm text-label-sm uppercase text-secondary tracking-wider font-semibold font-mono">
              LIVE GANG TELEMETRY STREAM
            </span>
          </div>

          <div className="h-3 w-px bg-outline-variant hidden sm:block" />

          {/* Core Stream Rates (Requirement 2 & 5) */}
          <div className="flex flex-wrap items-center gap-space-md font-mono text-[11px] text-outline">
            <div className="flex items-center gap-1.5">
              <span className="text-outline uppercase text-[10px]">Cut Rate:</span>
              <span className="font-data-metric text-on-surface font-bold text-[12px] tabular-nums">
                32.4 <span className="text-outline text-[10px] font-normal">m²/h</span>
              </span>
              <span className="text-tertiary text-[10px]">(+2.1 vs avg)</span>
            </div>

            <div className="flex items-center gap-1.5">
              <span className="text-outline uppercase text-[10px]">Fleet Health:</span>
              <span className="font-data-metric text-tertiary font-bold text-[12px] tabular-nums">
                98.4%
              </span>
              <span className="text-outline text-[10px]">(240 wires)</span>
            </div>

            <div className="flex items-center gap-1.5">
              <span className="text-outline uppercase text-[10px]">Power Demand:</span>
              <span className="font-data-metric text-primary font-bold text-[12px] tabular-nums">
                248.6 <span className="text-outline text-[10px] font-normal">kW</span>
              </span>
            </div>

            <div className="flex items-center gap-1.5">
              <span className="text-outline uppercase text-[10px]">Tension Mean:</span>
              <span className="font-data-metric text-on-surface font-bold text-[12px] tabular-nums">
                283.4 <span className="text-outline text-[10px] font-normal">kg</span>
              </span>
              <span className="text-tertiary text-[10px]">±3.2 kg</span>
            </div>
          </div>
        </div>

        {/* Right side telemetry status & sync button */}
        <div className="flex items-center gap-space-sm font-label-sm text-[11px] text-outline font-mono">
          <div className="hidden lg:flex items-center gap-2">
            <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-tertiary/10 text-tertiary text-[10px]">
              <span className="w-1.5 h-1.5 rounded-full bg-tertiary" />
              MQTT STREAM OK
            </span>
            <span>CYCLE SYNC: <strong className="text-on-surface font-data-metric">{syncTimestamp}</strong></span>
            <span>•</span>
            <span>PACKETS: <strong className="text-secondary font-data-metric">42,910 OK</strong></span>
          </div>

          <button
            type="button"
            onClick={handleSync}
            disabled={isSyncing}
            className="px-2 py-1 rounded bg-surface-container hover:bg-surface-container-high text-on-surface font-label-sm text-[11px] uppercase flex items-center gap-1 transition-colors border border-outline-variant/40"
            title="Force immediate MQTT poll"
          >
            <span className={`material-symbols-outlined text-[14px] ${isSyncing ? "animate-spin text-secondary" : "text-outline"}`}>
              sync
            </span>
            <span className="hidden sm:inline">{isSyncing ? "SYNCING..." : "SYNC"}</span>
          </button>
        </div>
      </div>

      {/* TOP SUMMARY & TELEMETRY STRIP (HTML Section lines 6-90) */}
      <section className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-space-md">
        {/* Stat 1: Gang Utilization */}
        <div className="bg-surface-container-low rounded p-space-md flex flex-col justify-between relative overflow-hidden group border border-outline-variant/30">
          <div className="flex items-center justify-between">
            <span className="font-label-sm text-label-sm text-outline uppercase tracking-wider">
              Active Saws Cutting
            </span>
            <span className="flex h-2 w-2 relative">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-secondary opacity-75" />
              <span className="relative inline-flex rounded-full h-2 w-2 bg-secondary" />
            </span>
          </div>
          <div className="mt-space-sm flex items-baseline justify-between">
            <div className="font-data-display text-data-display text-primary tracking-tight font-mono">
              4 <span className="text-outline text-data-metric font-data-metric font-normal">/ 6</span>
            </div>
            <div className="px-1.5 py-0.5 rounded bg-secondary/10 text-secondary font-label-sm text-[11px] font-data-metric font-mono uppercase">
              66.7% Gang Util
            </div>
          </div>
          {/* Mini Gang Matrix Visualizer */}
          <div className="mt-space-sm pt-space-xs grid grid-cols-6 gap-1">
            <div className="h-1.5 rounded-xs bg-secondary" title="Saw #01: CUTTING" />
            <div className="h-1.5 rounded-xs bg-surface-container-highest" title="Saw #02: IDLE SETUP" />
            <div className="h-1.5 rounded-xs bg-secondary" title="Saw #03: CUTTING" />
            <div className="h-1.5 rounded-xs bg-secondary" title="Saw #04: CUTTING" />
            <div className="h-1.5 rounded-xs bg-surface-container-highest" title="Saw #05: COMPLETED" />
            <div
              className={`h-1.5 rounded-xs ${isOverridden ? "bg-amber-400" : "bg-error animate-pulse"}`}
              title={isOverridden ? "Saw #06: OVERRIDDEN" : "Saw #06: FAULT / DEV"}
            />
          </div>
        </div>

        {/* Stat 2: Sawn Volume */}
        <div className="bg-surface-container-low rounded p-space-md flex flex-col justify-between relative overflow-hidden border border-outline-variant/30">
          <div className="flex items-center justify-between">
            <span className="font-label-sm text-label-sm text-outline uppercase tracking-wider">
              Total Sawn Volume Today
            </span>
            <span className="material-symbols-outlined text-[16px] text-outline">
              view_in_ar
            </span>
          </div>
          <div className="mt-space-sm flex items-baseline justify-between">
            <div className="font-data-display text-data-display text-on-surface tracking-tight font-mono">
              48.6 <span className="font-label-md text-label-md text-outline font-normal">m³</span>
            </div>
            <div className="font-data-metric text-data-metric text-tertiary font-mono">
              3,225.4 <span className="text-outline text-[11px]">m² slab</span>
            </div>
          </div>
          <div className="w-full bg-surface-container-highest h-1 rounded-full mt-space-sm overflow-hidden">
            <div className="bg-tertiary h-full rounded-full transition-all duration-700" style={{ width: "76%" }} />
          </div>
        </div>

        {/* Stat 3: Avg Downfeed Speed */}
        <div className="bg-surface-container-low rounded p-space-md flex flex-col justify-between relative overflow-hidden border border-outline-variant/30">
          <div className="flex items-center justify-between">
            <span className="font-label-sm text-label-sm text-outline uppercase tracking-wider">
              Avg Downfeed Speed
            </span>
            <span className="material-symbols-outlined text-[16px] text-outline">
              speed
            </span>
          </div>
          <div className="mt-space-sm flex items-baseline justify-between">
            <div className="font-data-display text-data-display text-on-surface tracking-tight font-mono">
              3.8 <span className="font-label-md text-label-md text-outline font-normal">mm/min</span>
            </div>
            <div className="font-data-metric text-data-metric text-outline flex items-center gap-1 font-mono">
              <span className="text-on-surface-variant font-medium">4.0</span> target
              <span className="material-symbols-outlined text-[14px] text-error">
                trending_down
              </span>
            </div>
          </div>
          <div className="mt-space-sm flex items-center justify-between font-label-sm text-[10px] text-outline font-data-metric font-mono">
            <span>MIN: 3.1</span>
            <span>OPTIMAL: 3.9 - 4.2</span>
            <span>MAX: 4.8</span>
          </div>
        </div>

        {/* Stat 4: Active Alarms / Interventions */}
        <div className="bg-surface-container-low rounded p-space-md flex flex-col justify-between relative overflow-hidden border border-outline-variant/30">
          <div className="flex items-center justify-between">
            <span className="font-label-sm text-label-sm text-error uppercase tracking-wider flex items-center gap-1 font-mono font-semibold">
              <span className={`material-symbols-outlined text-[15px] ${isOverridden ? "text-amber-400" : "animate-pulse"}`}>
                warning
              </span>{" "}
              Alarms &amp; Devs
            </span>
            <span className={`px-1.5 py-0.5 rounded font-label-sm text-[10px] font-bold font-mono ${
              isOverridden
                ? "bg-amber-500/10 text-amber-300"
                : "bg-error-container text-on-error-container"
            }`}>
              {isOverridden ? "OVERRIDDEN" : "1 CRITICAL"}
            </span>
          </div>
          <div className="mt-space-sm flex items-baseline justify-between">
            <div className={`font-headline-sm text-headline-sm truncate font-mono ${
              isOverridden ? "text-amber-300" : "text-error"
            }`}>
              Saw #06 Deviation
            </div>
            <span className="font-label-sm text-[10px] text-outline uppercase font-data-metric font-mono">
              +1.8mm Wire #34
            </span>
          </div>
          <div className="mt-space-sm px-space-xs py-1 rounded bg-surface-container text-on-surface-variant font-label-sm text-[11px] flex items-center justify-between font-mono">
            <span className="truncate">
              {isOverridden ? "Intervention bypassed · Clamp nominal" : "Hydraulic clamp tension low"}
            </span>
            <button
              type="button"
              onClick={() => setShowOverrideModal(true)}
              className="text-secondary hover:underline shrink-0 uppercase font-bold text-[10px] ml-1"
            >
              {isOverridden ? "Review" : "Override"}
            </button>
          </div>
        </div>
      </section>

      {/* OVERRIDE MODAL */}
      {showOverrideModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-xs p-4">
          <div className="bg-surface-container border border-outline-variant rounded-lg max-w-md w-full p-space-lg space-y-space-md shadow-2xl animate-in fade-in zoom-in-95">
            <div className="flex items-start justify-between">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded bg-error-container/40 flex items-center justify-center text-error">
                  <span className="material-symbols-outlined text-[18px]">warning</span>
                </div>
                <div>
                  <h3 className="font-headline-sm text-headline-sm text-on-surface">
                    Supervisory Clamp Override
                  </h3>
                  <span className="font-label-sm text-[10px] text-outline font-mono uppercase">
                    Saw #06 GM60 · Hydraulic Clamp #34
                  </span>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowOverrideModal(false)}
                className="text-outline hover:text-on-surface"
              >
                <span className="material-symbols-outlined text-[18px]">close</span>
              </button>
            </div>

            <div className="space-y-2 text-body-sm text-on-surface-variant">
              <p>
                Saw #06 registered a lateral diamond wire displacement of{" "}
                <strong className="text-error font-mono">+1.8 mm</strong> on Wire #34 due to hydraulic clamp pressure decay below threshold (270 kg target vs 252 kg measured).
              </p>
              <div className="p-2 rounded bg-surface-container-lowest border border-outline-variant/60 font-mono text-[11px] space-y-1">
                <div className="flex justify-between">
                  <span className="text-outline">Active Block:</span>
                  <span className="text-on-surface font-semibold">BL-9102 (Black Spanish)</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-outline">Material Hardness:</span>
                  <span className="text-amber-300 font-semibold">H:10 EXTREME</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-outline">Authorized Role:</span>
                  <span className="text-secondary font-semibold">Ahmed Mostafa (Shift Supervisor)</span>
                </div>
              </div>
              <p className="text-[11px] text-outline">
                Authorizing override will log an intervention audit stamp and resume automatic downfeed at capped velocity (2.0 mm/min).
              </p>
            </div>

            <div className="flex items-center justify-end gap-space-sm pt-space-xs border-t border-outline-variant/60">
              <button
                type="button"
                onClick={() => setShowOverrideModal(false)}
                className="px-space-sm py-1.5 rounded bg-surface-container-highest hover:bg-surface-bright text-on-surface font-label-sm text-[11px] uppercase transition-colors"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleOverrideConfirm}
                className="px-space-md py-1.5 rounded bg-error hover:bg-error/90 text-on-error font-label-sm text-[11px] uppercase font-bold transition-colors shadow-sm"
              >
                Confirm Supervisory Override
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

