"use client";

import { useState } from "react";
import BeadDiameterVector from "./components/BeadDiameterVector";
import DiamondWearChart from "./components/DiamondWearChart";
import WireInventoryTable from "./components/WireInventoryTable";

interface ToastState {
  show: boolean;
  message: string;
  icon: string;
  isError: boolean;
}

export default function WireManagementPage() {
  const [toast, setToast] = useState<ToastState>({
    show: false,
    message: "",
    icon: "check_circle",
    isError: false,
  });

  const showToast = (message: string, icon = "check_circle", isError = false) => {
    setToast({ show: true, message, icon, isError });
    setTimeout(() => {
      setToast((prev) => ({ ...prev, show: false }));
    }, 4000);
  };

  return (
    <main className="relative bg-surface min-h-[calc(100vh-3.5rem)]">
      <div className="flex flex-col w-full p-space-lg space-y-space-md max-w-[1720px] mx-auto text-on-surface">
        {/* TOP KPI CARDS (Requirement 2 & HTML lines 6-72) */}
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-space-sm font-mono">
          {/* Card 1: TOTAL DIAMOND WIRE ACTIVE */}
          <div className="bg-surface-container rounded p-space-md flex flex-col justify-between relative overflow-hidden group border border-outline-variant/30">
            <div className="absolute -right-6 -bottom-6 w-24 h-24 bg-secondary/5 rounded-full pointer-events-none group-hover:scale-110 transition-transform" />
            <div className="flex items-center justify-between">
              <span className="font-label-sm text-label-sm uppercase text-outline">
                Total Diamond Wire Active
              </span>
              <span className="material-symbols-outlined text-[18px] text-secondary">
                cable
              </span>
            </div>
            <div className="my-space-xs flex items-baseline gap-2">
              <span className="font-data-display text-data-display text-on-surface font-bold tabular-nums">
                34,120
              </span>
              <span className="font-label-md text-label-md text-outline">METERS</span>
            </div>
            <div className="flex items-center justify-between font-label-sm text-label-sm">
              <span className="text-on-surface-variant font-data-metric">
                348 Wires across 5 Gangs
              </span>
              <span className="text-tertiary font-data-metric font-semibold">
                100% DEPLOYED
              </span>
            </div>
          </div>

          {/* Card 2: FLEET AVERAGE WIRE WEAR */}
          <div className="bg-surface-container rounded p-space-md flex flex-col justify-between relative overflow-hidden group border border-outline-variant/30">
            <div className="absolute -right-6 -bottom-6 w-24 h-24 bg-tertiary/5 rounded-full pointer-events-none group-hover:scale-110 transition-transform" />
            <div className="flex items-center justify-between">
              <span className="font-label-sm text-label-sm uppercase text-outline">
                Fleet Average Wire Wear
              </span>
              <span className="material-symbols-outlined text-[18px] text-tertiary">
                speed
              </span>
            </div>
            <div className="my-space-xs flex items-baseline gap-2">
              <span className="font-data-display text-data-display text-on-surface font-bold tabular-nums">
                3.92
              </span>
              <span className="font-label-md text-label-md text-outline">m/m² sawn</span>
            </div>
            <div className="flex items-center justify-between font-label-sm text-label-sm">
              <span className="text-outline font-data-metric">
                Budget: 4.10 m/m² (-0.18)
              </span>
              <span className="text-tertiary font-data-metric bg-tertiary-container/10 px-1 rounded font-semibold">
                -4.4% OPTIMAL
              </span>
            </div>
          </div>

          {/* Card 3: ESTIMATED WIRE FLEET VALUE */}
          <div className="bg-surface-container rounded p-space-md flex flex-col justify-between relative overflow-hidden group border border-outline-variant/30">
            <div className="absolute -right-6 -bottom-6 w-24 h-24 bg-primary/5 rounded-full pointer-events-none group-hover:scale-110 transition-transform" />
            <div className="flex items-center justify-between">
              <span className="font-label-sm text-label-sm uppercase text-outline">
                Estimated Wire Fleet Value
              </span>
              <span className="material-symbols-outlined text-[18px] text-primary">
                payments
              </span>
            </div>
            <div className="my-space-xs flex items-baseline gap-2">
              <span className="font-data-display text-data-display text-on-surface font-bold tabular-nums">
                $142,800.00
              </span>
              <span className="font-label-md text-label-md text-outline">USD</span>
            </div>
            <div className="space-y-1">
              <div className="w-full h-1 bg-surface-container-highest rounded-full overflow-hidden">
                <div className="h-full bg-secondary rounded-full" style={{ width: "84.1%" }} />
              </div>
              <div className="flex items-center justify-between font-label-sm text-label-sm text-outline">
                <span>148,920 m sawn logged</span>
                <span className="font-data-metric text-on-surface font-semibold">
                  84.1% Life
                </span>
              </div>
            </div>
          </div>

          {/* Card 4: RETIREMENT FORECAST */}
          <div className="bg-surface-container rounded p-space-md flex flex-col justify-between relative overflow-hidden group border border-error/30">
            <div className="absolute -right-6 -bottom-6 w-24 h-24 bg-error/5 rounded-full pointer-events-none group-hover:scale-110 transition-transform" />
            <div className="flex items-center justify-between">
              <span className="font-label-sm text-label-sm uppercase text-error">
                Retirement Forecast
              </span>
              <span className="material-symbols-outlined text-[18px] text-error animate-pulse">
                warning
              </span>
            </div>
            <div className="my-space-xs flex items-baseline gap-2">
              <span className="font-data-display text-data-display text-error font-bold tabular-nums">
                &lt; 48 HOURS
              </span>
              <span className="font-label-md text-label-md text-outline">CRITICAL</span>
            </div>
            <div className="flex items-center justify-between font-label-sm text-label-sm">
              <span className="text-outline font-data-metric">
                2 Wire Sets Pending Inspection
              </span>
              <span className="text-error font-data-metric font-semibold bg-error-container/20 px-1 rounded">
                Saw #05 ALERT
              </span>
            </div>
          </div>
        </div>

        {/* MIDDLE SECTION: BEAD DIAMETER DEGRADATION & WIRE GANG SETS BENTO (Requirements 3 & 4) */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-space-md">
          {/* Left Column: Bead Diameter Vector Profile */}
          <div className="lg:col-span-6">
            <BeadDiameterVector onNotify={showToast} />
          </div>

          {/* Right Column: Wire Gang Set Status & Spools */}
          <div className="lg:col-span-6">
            <DiamondWearChart onNotify={showToast} />
          </div>
        </div>

        {/* MASTER REGISTRY: WIRE INVENTORY TABLE (Requirement 5) */}
        <WireInventoryTable onNotify={showToast} />

        {/* BOTTOM REAL-TIME TELEMETRY STRIP (HTML lines 509-529) */}
        <div className="bg-surface-container-lowest rounded px-space-md py-2.5 flex flex-col md:flex-row items-center justify-between gap-space-sm font-label-sm text-label-sm border border-outline-variant/30 font-mono">
          <div className="flex items-center gap-2">
            <span className="relative flex h-2 w-2">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-tertiary opacity-75" />
              <span className="relative inline-flex rounded-full h-2 w-2 bg-tertiary" />
            </span>
            <span className="text-tertiary font-bold tracking-wide">
              AUTOMATED WIRE INGESTION &amp; TENSILE CALIBRATOR ACTIVE
            </span>
            <span className="text-outline">|</span>
            <span className="text-on-surface-variant font-data-metric">
              RS-485 BUS 02: SYNCED (10 Hz)
            </span>
          </div>

          <div className="flex items-center gap-space-md text-outline">
            <div className="flex items-center gap-1">
              <span className="material-symbols-outlined text-[15px] text-secondary">
                compress
              </span>
              <span>
                Hydraulic Tension:{" "}
                <strong className="text-on-surface font-data-metric tabular-nums">
                  2,100 daN (Nominal)
                </strong>
              </span>
            </div>
            <div className="flex items-center gap-1">
              <span className="material-symbols-outlined text-[15px] text-secondary">
                water_drop
              </span>
              <span>
                Coolant Flow:{" "}
                <strong className="text-on-surface font-data-metric tabular-nums">
                  142 L/min
                </strong>
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* FLOATING NOTIFICATION TOAST */}
      {toast.show && (
        <div className="fixed bottom-6 right-6 z-50 animate-in fade-in slide-in-from-bottom-4 duration-200">
          <div
            className={`flex items-center gap-2.5 px-4 py-2.5 rounded-lg shadow-xl border text-body-sm font-mono ${
              toast.isError
                ? "bg-surface-container-high border-error/50 text-error"
                : "bg-surface-container-high border-tertiary/40 text-on-surface"
            }`}
          >
            <span
              className={`material-symbols-outlined text-[18px] ${
                toast.isError ? "text-error" : "text-tertiary"
              }`}
            >
              {toast.icon}
            </span>
            <span>{toast.message}</span>
            <button
              type="button"
              onClick={() => setToast((prev) => ({ ...prev, show: false }))}
              className="ml-2 text-outline hover:text-on-surface"
            >
              <span className="material-symbols-outlined text-[14px]">close</span>
            </button>
          </div>
        </div>
      )}
    </main>
  );
}

