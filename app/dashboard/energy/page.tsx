"use client";

import { useState } from "react";
import PowerIntensityMetrics from "./components/PowerIntensityMetrics";
import EnergyConsumptionChart from "./components/EnergyConsumptionChart";
import TariffCostBreakdown from "./components/TariffCostBreakdown";
import FleetPowerGrid from "./components/FleetPowerGrid";
import type { TelemetryRange, ToastNotification, StoneEnergyIntensity } from "./types";

export default function EnergyAnalyticsPage() {
  const [selectedRange, setSelectedRange] = useState<TelemetryRange>("24h");
  const [peakThresholdKw, setPeakThresholdKw] = useState<number>(600);
  const [isTouModalOpen, setIsTouModalOpen] = useState(false);
  const [isThresholdModalOpen, setIsThresholdModalOpen] = useState(false);
  const [isDiagnosticModalOpen, setIsDiagnosticModalOpen] = useState(false);
  const [diagnosticSaw, setDiagnosticSaw] = useState<string>("SAW #01 DF2000");
  const [isEcoCutActive, setIsEcoCutActive] = useState(false);

  // Toast notifications
  const [toast, setToast] = useState<ToastNotification>({
    show: false,
    message: "",
    icon: "check_circle",
    isError: false,
  });

  const showToast = (message: string, icon = "check_circle", isError = false) => {
    setToast({ show: true, message, icon, isError });
    setTimeout(() => {
      setToast((prev) => ({ ...prev, show: false }));
    }, 4500);
  };

  const handleRangeChange = (range: TelemetryRange, label: string) => {
    setSelectedRange(range);
    showToast(`Telemetry window switched to ${label}`, "schedule");
  };

  const handleEngageEcoCut = () => {
    setIsEcoCutActive((prev) => {
      const next = !prev;
      if (next) {
        showToast(
          "TOU Eco-Cut engaged: Saw #05 roughing throttled by 15% to shave peak demand.",
          "tips_and_updates"
        );
      } else {
        showToast("TOU Eco-Cut disengaged: Standard downfeed schedule restored.", "tune");
      }
      return next;
    });
  };

  const handleOpenDiagnostic = (sawId: string) => {
    setDiagnosticSaw(sawId);
    setIsDiagnosticModalOpen(true);
  };

  const handleThrottleSaw = (sawId: string) => {
    showToast(
      `Load-Shed Action: Downfeed for ${sawId} throttled by 20% (-14.2 A). Motor load stabilized.`,
      "speed"
    );
  };

  const handleExportCsv = () => {
    const csvContent =
      "data:text/csv;charset=utf-8," +
      "Timestamp,Saw_ID,Active_kW,Current_A,Power_Factor,SEC_kWh_m2,Shift_Cost_USD\n" +
      "2024-10-31 08:00,SAW #01,84.2,138.4,0.95,21.2,284.10\n" +
      "2024-10-31 08:00,SAW #02,0.8,3.2,0.62,0.0,2.60\n" +
      "2024-10-31 08:00,SAW #03,94.6,162.1,0.94,19.5,318.50\n" +
      "2024-10-31 08:00,SAW #04,78.4,135.0,0.93,17.1,264.30\n" +
      "2024-10-31 08:00,SAW #05,54.1,98.2,0.91,16.8,182.20\n" +
      "2024-10-31 08:00,SAW #06,86.8,152.4,0.96,25.1,292.80\n";
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement("a");
    link.setAttribute("href", encodedUri);
    link.setAttribute("download", `wirecut_energy_audit_${selectedRange}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    showToast("Audit CSV generated and downloaded successfully", "download_done");
  };

  const handleSelectStone = (stone: StoneEnergyIntensity) => {
    showToast(
      `Selected ${stone.name} (MOHS ${stone.mohs}) • SEC ${stone.secKwhM2} kWh/m²`,
      "info"
    );
  };

  return (
    <main className="relative bg-surface min-h-screen text-on-surface">
      <div className="flex flex-col w-full">
        {/* Sub-Header & Live Industrial Power Ribbon (exact HTML lines 7-51) */}
        <div className="px-margin-lg pt-space-md pb-space-sm bg-surface-container-low border-b border-outline-variant flex flex-wrap items-center justify-between gap-space-md">
          <div className="flex flex-col min-w-0">
            <div className="flex items-center gap-2">
              <span className="font-label-sm text-outline uppercase tracking-wider text-[10px]">
                ANALYTICS
              </span>
              <span className="text-outline text-[12px]">/</span>
              <span className="font-headline-sm text-headline-sm text-primary tracking-tight">
                Energy &amp; Power Analytics
              </span>
              <span className="ml-2 px-1.5 py-0.5 rounded text-[10px] font-label-sm uppercase bg-surface-container border border-outline-variant text-on-surface-variant font-data-metric">
                Shift B • 3-Phase 380V / 50Hz
              </span>
            </div>
            <div className="flex items-center gap-space-md mt-1 flex-wrap">
              <div className="flex items-center gap-1.5">
                <span className="w-1.5 h-1.5 rounded-full bg-tertiary animate-pulse" />
                <span className="font-label-sm text-[10px] uppercase text-tertiary tracking-wide font-data-metric">
                  MODBUS RTU / METERING LIVE (0.5s SYNC)
                </span>
              </div>
              <span className="text-outline-variant text-[10px]">|</span>
              <div className="flex items-center gap-1.5">
                <span className="material-symbols-outlined text-[14px] text-secondary">
                  electric_bolt
                </span>
                <span className="font-label-sm text-[10px] uppercase text-on-surface-variant">
                  Grid Power Quality:{" "}
                  <strong className="text-tertiary font-data-metric">
                    OPTIMAL (THD &lt; 2.8%)
                  </strong>
                </span>
              </div>
              <span className="text-outline-variant text-[10px]">|</span>
              <span className="font-label-sm text-[10px] uppercase text-outline">
                Utility Feed:{" "}
                <strong className="text-on-surface">
                  Helwan Heavy Industrial Substation #4
                </strong>
              </span>
            </div>
          </div>

          {/* Telemetry Range & Industrial Controls */}
          <div className="flex items-center flex-wrap gap-space-xs font-mono">
            <div className="flex items-center bg-surface-container-lowest border border-outline-variant rounded p-0.5">
              <button
                type="button"
                onClick={() => handleRangeChange("shift", "Shift Current")}
                className={`px-2.5 py-1 rounded text-[11px] font-label-sm uppercase transition-colors ${
                  selectedRange === "shift"
                    ? "bg-surface-container-high text-primary font-semibold"
                    : "text-on-surface hover:text-primary"
                }`}
              >
                Shift Current
              </button>
              <button
                type="button"
                onClick={() => handleRangeChange("24h", "Last 24h")}
                className={`px-2.5 py-1 rounded text-[11px] font-label-sm uppercase transition-colors ${
                  selectedRange === "24h"
                    ? "bg-surface-container-high text-primary font-semibold"
                    : "text-outline hover:text-on-surface"
                }`}
              >
                Last 24h
              </button>
              <button
                type="button"
                onClick={() => handleRangeChange("7d", "Last 7d")}
                className={`px-2.5 py-1 rounded text-[11px] font-label-sm uppercase transition-colors ${
                  selectedRange === "7d"
                    ? "bg-surface-container-high text-primary font-semibold"
                    : "text-outline hover:text-on-surface"
                }`}
              >
                Last 7d
              </button>
              <button
                type="button"
                onClick={() => handleRangeChange("cycle", "Oct 2024 Cycle")}
                className={`px-2.5 py-1 rounded text-[11px] font-label-sm uppercase transition-colors ${
                  selectedRange === "cycle"
                    ? "bg-surface-container-high text-primary font-semibold"
                    : "text-outline hover:text-on-surface"
                }`}
              >
                Oct 2024 Cycle
              </button>
            </div>

            <div className="h-6 w-px bg-outline-variant mx-1" />

            {/* TOU Tariff Model Button */}
            <button
              type="button"
              onClick={() => setIsTouModalOpen(true)}
              className="h-8 px-2.5 bg-surface-container border border-outline-variant rounded text-on-surface font-label-sm text-label-sm uppercase flex items-center gap-1.5 hover:border-secondary transition-colors"
              title="View Egyptian Electric TOU Windows"
            >
              <span className="material-symbols-outlined text-[15px] text-secondary">
                schedule
              </span>
              <span>TOU Tariff Model</span>
            </button>

            {/* Peak Threshold Button */}
            <button
              type="button"
              onClick={() => setIsThresholdModalOpen(true)}
              className="h-8 px-2.5 bg-surface-container border border-outline-variant rounded text-on-surface font-label-sm text-label-sm uppercase flex items-center gap-1.5 hover:border-secondary transition-colors"
            >
              <span className="material-symbols-outlined text-[15px] text-tertiary">
                tune
              </span>
              <span>
                Peak Threshold:{" "}
                <strong className="text-primary font-data-metric tabular-nums">
                  {peakThresholdKw} kW
                </strong>
              </span>
            </button>

            {/* Audit CSV Button */}
            <button
              type="button"
              onClick={handleExportCsv}
              className="h-8 px-3 bg-surface-container-high hover:bg-surface-bright border border-outline-variant rounded text-primary font-label-sm text-label-sm uppercase tracking-wider flex items-center gap-1.5 transition-colors"
            >
              <span className="material-symbols-outlined text-[15px]">
                file_download
              </span>
              <span>Audit CSV</span>
            </button>
          </div>
        </div>

        {/* Content Canvas */}
        <div className="p-margin-lg space-y-space-md">
          {/* 1. Executive KPI Header Grid (4-Cards) */}
          <PowerIntensityMetrics
            data={
              selectedRange === "shift"
                ? { fleetLoadKw: 486.2, demandCapKw: 720, shiftCostUsd: 614.2 }
                : selectedRange === "7d"
                ? { fleetLoadKw: 512.0, demandCapKw: 720, shiftCostUsd: 12890.0, shiftEnergyMwh: 220.4 }
                : selectedRange === "cycle"
                ? { fleetLoadKw: 504.6, demandCapKw: 720, shiftCostUsd: 55240.0, shiftEnergyMwh: 944.5 }
                : undefined
            }
          />

          {/* 2. Middle Telemetry Panels: 60% Fleet Load Curve vs TOU + 40% Specific Energy by Gang/Stone */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-gutter-lg">
            {/* Left Panel (7 cols / ~60%): Fleet Power Profile & Demand Ceiling */}
            <div className="lg:col-span-7">
              <EnergyConsumptionChart
                onEngageEcoCut={handleEngageEcoCut}
                isEcoCutActive={isEcoCutActive}
              />
            </div>

            {/* Right Panel (5 cols / ~40%): Specific Energy by Hardness & Gang Setup */}
            <div className="lg:col-span-5">
              <TariffCostBreakdown onSelectStone={handleSelectStone} />
            </div>
          </div>

          {/* 3 & 4. 6-Saw Electrical Telemetry Grid & High-Density Log Ledger Table */}
          <FleetPowerGrid
            onOpenDiagnostic={handleOpenDiagnostic}
            onThrottleSaw={handleThrottleSaw}
          />
        </div>
      </div>

      {/* TOU Tariff Model Modal */}
      {isTouModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-surface-container border border-outline-variant rounded-lg p-space-lg max-w-2xl w-full shadow-2xl space-y-space-md">
            <div className="flex items-center justify-between border-b border-surface-variant pb-space-sm">
              <div className="flex items-center gap-2">
                <span className="material-symbols-outlined text-secondary text-[22px]">
                  schedule
                </span>
                <span className="font-headline-sm text-headline-sm text-on-surface">
                  Egyptian Electric TOU Tariff Structure
                </span>
              </div>
              <button
                type="button"
                onClick={() => setIsTouModalOpen(false)}
                className="text-outline hover:text-on-surface transition-colors"
              >
                <span className="material-symbols-outlined text-[20px]">close</span>
              </button>
            </div>

            <div className="text-body-sm text-on-surface-variant space-y-3 font-mono text-[12px]">
              <p>
                Substation: <strong className="text-on-surface">Helwan Heavy Industrial Substation #4 (High Voltage Tier-2)</strong>.
                Billing cycle: Calendar month with peak demand sliding kVA measurement.
              </p>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="bg-surface-container-lowest p-3 rounded border border-tertiary/30">
                  <div className="text-tertiary font-bold text-[13px]">OFF-PEAK</div>
                  <div className="text-outline text-[11px] mt-1">00:00 - 08:00 (8h)</div>
                  <div className="text-[18px] font-bold text-on-surface mt-2">$0.048 <span className="text-[11px] text-outline font-normal">/kWh</span></div>
                  <div className="text-[10px] text-tertiary mt-1">Recommended for high-Mohs sawing</div>
                </div>

                <div className="bg-surface-container-lowest p-3 rounded border border-primary/30">
                  <div className="text-primary font-bold text-[13px]">MID-PEAK</div>
                  <div className="text-outline text-[11px] mt-1">08:00 - 17:00 (9h)</div>
                  <div className="text-[18px] font-bold text-on-surface mt-2">$0.082 <span className="text-[11px] text-outline font-normal">/kWh</span></div>
                  <div className="text-[10px] text-outline mt-1">Standard factory operating baseline</div>
                </div>

                <div className="bg-surface-container-lowest p-3 rounded border border-error/30">
                  <div className="text-error font-bold text-[13px]">ON-PEAK ALERT</div>
                  <div className="text-outline text-[11px] mt-1">17:00 - 22:00 (5h)</div>
                  <div className="text-[18px] font-bold text-error mt-2">$0.145 <span className="text-[11px] text-outline font-normal">/kWh</span></div>
                  <div className="text-[10px] text-error mt-1">Shed non-critical saws &amp; roughing</div>
                </div>
              </div>

              <div className="bg-surface-container-lowest p-3 rounded border border-outline-variant space-y-1.5 text-[11px]">
                <div className="flex justify-between">
                  <span className="text-outline">Contract Demand Ceiling:</span>
                  <span className="text-primary font-bold">{peakThresholdKw} kW</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-outline">Peak Excess Surcharge:</span>
                  <span className="text-error font-bold">$12.50 / kW exceeded per 15-min window</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-outline">Capacitor Power Factor Rebate:</span>
                  <span className="text-tertiary font-bold">+1.2% credit when cos φ &gt; 0.95</span>
                </div>
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2 border-t border-surface-variant">
              <button
                type="button"
                onClick={() => setIsTouModalOpen(false)}
                className="px-4 py-1.5 bg-primary text-on-primary rounded font-label-sm text-[11px] uppercase font-bold hover:bg-primary-fixed transition-colors"
              >
                Close Tariff Model
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Peak Threshold Adjustment Modal */}
      {isThresholdModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-surface-container border border-outline-variant rounded-lg p-space-lg max-w-md w-full shadow-2xl space-y-space-md">
            <div className="flex items-center justify-between border-b border-surface-variant pb-space-sm">
              <div className="flex items-center gap-2">
                <span className="material-symbols-outlined text-tertiary text-[22px]">tune</span>
                <span className="font-headline-sm text-headline-sm text-on-surface">
                  Configure Peak Threshold
                </span>
              </div>
              <button
                type="button"
                onClick={() => setIsThresholdModalOpen(false)}
                className="text-outline hover:text-on-surface transition-colors"
              >
                <span className="material-symbols-outlined text-[20px]">close</span>
              </button>
            </div>

            <div className="space-y-4 font-mono text-[12px]">
              <p className="text-on-surface-variant">
                Select or adjust the plant contracted utility demand threshold. Saws will receive automatic load-shed alerts when approaching this limit.
              </p>

              <div className="grid grid-cols-4 gap-2">
                {[550, 600, 650, 720].map((kw) => (
                  <button
                    key={kw}
                    type="button"
                    onClick={() => setPeakThresholdKw(kw)}
                    className={`py-2 px-1 rounded text-center border transition-colors ${
                      peakThresholdKw === kw
                        ? "bg-secondary/20 border-secondary text-secondary font-bold"
                        : "bg-surface-container-lowest border-outline-variant text-outline hover:text-on-surface"
                    }`}
                  >
                    {kw} kW
                  </button>
                ))}
              </div>

              <div className="bg-surface-container-lowest p-3 rounded border border-outline-variant space-y-1">
                <div className="flex justify-between text-outline text-[11px]">
                  <span>Current Setting:</span>
                  <span className="text-primary font-bold">{peakThresholdKw} kW</span>
                </div>
                <div className="flex justify-between text-outline text-[11px]">
                  <span>Safety Margin vs Substation Cap:</span>
                  <span className="text-tertiary font-bold">
                    {720 - peakThresholdKw} kW reserve
                  </span>
                </div>
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2 border-t border-surface-variant">
              <button
                type="button"
                onClick={() => {
                  setIsThresholdModalOpen(false);
                  showToast(`Peak demand threshold updated to ${peakThresholdKw} kW`, "tune");
                }}
                className="px-4 py-1.5 bg-primary text-on-primary rounded font-label-sm text-[11px] uppercase font-bold hover:bg-primary-fixed transition-colors"
              >
                Apply Threshold
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Saw Diagnostics Modal */}
      {isDiagnosticModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-surface-container border border-outline-variant rounded-lg p-space-lg max-w-lg w-full shadow-2xl space-y-space-md">
            <div className="flex items-center justify-between border-b border-surface-variant pb-space-sm">
              <div className="flex items-center gap-2">
                <span className="material-symbols-outlined text-primary text-[22px]">
                  analytics
                </span>
                <span className="font-headline-sm text-headline-sm text-on-surface">
                  {diagnosticSaw} Power Diagnostics
                </span>
              </div>
              <button
                type="button"
                onClick={() => setIsDiagnosticModalOpen(false)}
                className="text-outline hover:text-on-surface transition-colors"
              >
                <span className="material-symbols-outlined text-[20px]">close</span>
              </button>
            </div>

            <div className="space-y-3 font-mono text-[12px]">
              <div className="grid grid-cols-2 gap-2">
                <div className="bg-surface-container-lowest p-2 rounded border border-outline-variant">
                  <span className="text-[10px] text-outline block">VOLTAGE BALANCE L1-L2-L3</span>
                  <span className="text-on-surface font-bold">382.4 / 381.8 / 383.1 V</span>
                </div>
                <div className="bg-surface-container-lowest p-2 rounded border border-outline-variant">
                  <span className="text-[10px] text-outline block">CURRENT HARMONICS (THD)</span>
                  <span className="text-tertiary font-bold">2.4% (Below 5% IEEE-519)</span>
                </div>
                <div className="bg-surface-container-lowest p-2 rounded border border-outline-variant">
                  <span className="text-[10px] text-outline block">MAIN MOTOR TEMPERATURE</span>
                  <span className="text-primary font-bold">58.2°C (Normal)</span>
                </div>
                <div className="bg-surface-container-lowest p-2 rounded border border-outline-variant">
                  <span className="text-[10px] text-outline block">WIRE TENSION HYDRAULIC</span>
                  <span className="text-tertiary font-bold">305 bar Balanced</span>
                </div>
              </div>

              <div className="p-3 bg-surface-container-lowest rounded border border-outline-variant text-[11px] text-outline">
                <span className="text-primary font-bold block mb-1">DSP Edge Meter Calibration:</span>
                Modbus RTU Channel 04 verified. Class 0.2S revenue meter accuracy confirmed with zero drift over last 72 hours.
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2 border-t border-surface-variant">
              <button
                type="button"
                onClick={() => setIsDiagnosticModalOpen(false)}
                className="px-4 py-1.5 bg-primary text-on-primary rounded font-label-sm text-[11px] uppercase font-bold hover:bg-primary-fixed transition-colors"
              >
                Done
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Toast Notification */}
      {toast.show && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-6 right-6 z-50 bg-surface-container-high border border-outline-variant shadow-2xl px-4 py-3 rounded-lg flex items-center gap-3 animate-in fade-in slide-in-from-bottom-3 duration-200"
        >
          <span
            className={`material-symbols-outlined text-[20px] ${
              toast.isError ? "text-error" : "text-tertiary"
            }`}
          >
            {toast.icon}
          </span>
          <span className="font-body-md text-[13px] text-on-surface">
            {toast.message}
          </span>
          <button
            type="button"
            onClick={() => setToast((prev) => ({ ...prev, show: false }))}
            className="text-outline hover:text-on-surface ml-2"
          >
            <span className="material-symbols-outlined text-[16px]">close</span>
          </button>
        </div>
      )}
    </main>
  );
}
