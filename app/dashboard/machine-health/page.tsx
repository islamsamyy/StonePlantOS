"use client";

import { useState } from "react";
import FleetHealthMatrix from "./components/FleetHealthMatrix";
import MotorTelemetryGrid from "./components/MotorTelemetryGrid";
import BearingVibrationGauge from "./components/BearingVibrationGauge";
import PredictiveMaintenanceAlerts from "./components/PredictiveMaintenanceAlerts";
import WorkOrderModal from "./components/WorkOrderModal";
import DiagnosticModal from "./components/DiagnosticModal";
import type { SawId, ToastState, WorkOrderData } from "./types";

export default function MachineHealthPage() {
  const [selectedSawId, setSelectedSawId] = useState<SawId>("SAW-06");

  // Modals state
  const [isWorkOrderOpen, setIsWorkOrderOpen] = useState(false);
  const [workOrderSaw, setWorkOrderSaw] = useState("Saw #05 (BM36)");
  const [workOrderComponent, setWorkOrderComponent] = useState("Guide Pulley Rubber Liner");
  const [workOrderAssetTag, setWorkOrderAssetTag] = useState("PULLEY-LINER-05");

  const [isDiagnosticOpen, setIsDiagnosticOpen] = useState(false);
  const [diagnosticSawId, setDiagnosticSawId] = useState<SawId>("SAW-06");
  const [diagnosticAssetTag, setDiagnosticAssetTag] = useState("TENS-CYL-06");

  // Toast Notification state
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
    }, 4500);
  };

  const handleOpenWorkOrder = (
    sawUnit = "Saw #05 (BM36)",
    component = "Guide Pulley Rubber Liner",
    assetTag = "PULLEY-LINER-05"
  ) => {
    setWorkOrderSaw(sawUnit);
    setWorkOrderComponent(component);
    setWorkOrderAssetTag(assetTag);
    setIsWorkOrderOpen(true);
  };

  const handleWorkOrderSubmitted = (wo: WorkOrderData) => {
    setIsWorkOrderOpen(false);
    showToast(
      `Work order ${wo.id} dispatched to ${wo.assignedTech} for ${wo.sawUnit}`,
      "assignment_turned_in"
    );
  };

  const handleOpenDiagnostic = (sawId: SawId = "SAW-06", assetTag = "TENS-CYL-06") => {
    setDiagnosticSawId(sawId);
    setDiagnosticAssetTag(assetTag);
    setIsDiagnosticOpen(true);
  };

  const handleCalibrateBaselines = () => {
    showToast(
      "Recalibrating edge DSP accelerometer baselines across all 6 saws...",
      "tune"
    );
    setTimeout(() => {
      showToast(
        "All 6-saw vibration and hydraulic baselines aligned with ISO 10816-3 Class II",
        "check_circle"
      );
    }, 1200);
  };

  return (
    <main className="relative bg-surface min-h-[calc(100vh-3.5rem)]">
      <div className="flex flex-col w-full text-on-surface">
        {/* Operational Diagnostics Sub-Header Bar (Lines 6-28 of raw HTML) */}
        <div className="w-full bg-surface-container-low px-space-lg py-space-md flex flex-wrap items-center justify-between gap-y-3 border-b border-outline-variant/30">
          <div className="flex items-center gap-space-md min-w-0 flex-wrap">
            <div className="flex items-center gap-2">
              <span className="w-2.5 h-2.5 rounded-full bg-tertiary animate-pulse"></span>
              <span className="font-headline-md text-headline-md tracking-tight text-on-surface">
                Machine Health &amp; Predictive Maintenance
              </span>
            </div>
            <span className="font-data-table text-data-table text-on-surface-variant bg-surface-container px-2 py-0.5 rounded font-mono">
              FLEET TELEMETRY REAL-TIME : ISO 10816-3 CL.II
            </span>
          </div>
          <div className="flex items-center gap-space-sm font-mono flex-wrap">
            <div className="flex items-center bg-surface-container-lowest rounded px-2.5 py-1 text-on-surface-variant font-label-sm text-label-sm gap-2 border border-outline-variant/30">
              <span className="material-symbols-outlined text-[14px] text-secondary">sensors</span>
              <span>ACQUISITION: 100 Hz / EDGE DSP</span>
            </div>
            <button
              type="button"
              onClick={handleCalibrateBaselines}
              className="bg-surface-container-high hover:bg-surface-bright text-on-surface px-3 py-1 rounded font-label-sm text-label-sm uppercase tracking-wider flex items-center gap-1.5 transition-colors border border-outline-variant/30"
            >
              <span className="material-symbols-outlined text-[15px] text-secondary">tune</span>
              <span>Calibrate Baselines</span>
            </button>
            <button
              type="button"
              onClick={() => handleOpenWorkOrder()}
              className="bg-primary-container text-on-primary-container hover:bg-primary font-label-sm text-label-sm font-semibold uppercase tracking-wider px-3.5 py-1 rounded flex items-center gap-1.5 transition-colors shadow-sm"
            >
              <span className="material-symbols-outlined text-[16px]">add_alert</span>
              <span>Issue Work Order</span>
            </button>
          </div>
        </div>

        {/* Page Content Container */}
        <div className="p-space-lg space-y-space-lg max-w-[1720px] mx-auto w-full">
          {/* Top-Level Fleet KPIs (Lines 30-95 of raw HTML + Task Brief Requirement 2) */}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-gutter font-mono">
            {/* KPI 1: OVERALL FLEET HEALTH INDEX */}
            <div className="bg-surface-container p-space-md rounded flex flex-col justify-between relative overflow-hidden shadow-sm border border-outline-variant/30 group">
              <div className="absolute -right-6 -bottom-6 w-24 h-24 bg-tertiary/5 rounded-full pointer-events-none group-hover:scale-110 transition-transform"></div>
              <div className="flex items-center justify-between mb-2">
                <span className="font-label-sm text-label-sm uppercase tracking-wider text-outline">
                  Overall Fleet Health Index
                </span>
                <span className="font-label-sm text-[10px] text-tertiary bg-tertiary/10 px-1.5 py-0.5 rounded font-bold">
                  ISO 10816 OK
                </span>
              </div>
              <div className="flex items-baseline gap-2 mb-2">
                <span className="font-data-display text-data-display text-tertiary font-bold tabular-nums">
                  94.2
                </span>
                <span className="font-label-md text-label-md text-on-surface-variant">%</span>
                <span className="font-label-sm text-[10px] text-tertiary flex items-center ml-auto font-data-metric font-semibold">
                  <span className="material-symbols-outlined text-[12px]">trending_up</span> +0.4% 7d
                </span>
              </div>
              <div className="w-full bg-surface-container-lowest h-1.5 rounded-full overflow-hidden mb-2">
                <div className="bg-tertiary h-full rounded-full" style={{ width: "94.2%" }}></div>
              </div>
              <div className="flex items-center justify-between font-label-sm text-[11px] text-on-surface-variant pt-1 border-t border-outline-variant/20">
                <span className="truncate">Primary Bearing Temp</span>
                <span className="font-data-metric text-on-surface font-semibold shrink-0">
                  46.2°C <span className="text-outline text-[10px]">(Peak 58.4°C #06)</span>
                </span>
              </div>
            </div>

            {/* KPI 2: NEXT SCHEDULED OVERHAUL */}
            <div className="bg-surface-container p-space-md rounded flex flex-col justify-between relative overflow-hidden shadow-sm border border-outline-variant/30 group">
              <div className="absolute -right-6 -bottom-6 w-24 h-24 bg-secondary/5 rounded-full pointer-events-none group-hover:scale-110 transition-transform"></div>
              <div className="flex items-center justify-between mb-2">
                <span className="font-label-sm text-label-sm uppercase tracking-wider text-outline">
                  Next Scheduled Overhaul
                </span>
                <span className="font-label-sm text-[10px] text-secondary bg-secondary/10 px-1.5 py-0.5 rounded font-bold">
                  CRITICAL TIMING
                </span>
              </div>
              <div className="flex items-baseline gap-2 mb-2">
                <span className="font-data-display text-data-display text-secondary font-bold tabular-nums">
                  18h 40m
                </span>
              </div>
              <div className="flex items-center justify-between text-on-surface-variant font-label-sm text-label-sm mb-2">
                <span className="truncate">Saw #05 Pulley Rubber Liner</span>
                <span className="font-data-metric text-secondary shrink-0 font-semibold">BM36 Gang</span>
              </div>
              <div className="flex items-center justify-between font-label-sm text-[11px] text-on-surface-variant pt-1 border-t border-outline-variant/20">
                <span className="truncate">Hydraulic Circuit</span>
                <span className="font-data-metric text-on-surface font-semibold shrink-0">
                  162.4 bar <span className="text-outline text-[10px]">(Nom 160-170)</span>
                </span>
              </div>
            </div>

            {/* KPI 3: UNPLANNED DOWNTIME MTD */}
            <div className="bg-surface-container p-space-md rounded flex flex-col justify-between relative overflow-hidden shadow-sm border border-outline-variant/30 group">
              <div className="flex items-center justify-between mb-2">
                <span className="font-label-sm text-label-sm uppercase tracking-wider text-outline">
                  Unplanned Downtime MTD
                </span>
                <span className="font-label-sm text-[10px] text-on-surface-variant bg-surface-container-high px-1.5 py-0.5 rounded font-bold">
                  TOLERANCE &lt; 1%
                </span>
              </div>
              <div className="flex items-baseline gap-2 mb-2">
                <span className="font-data-display text-data-display text-on-surface font-bold tabular-nums">
                  3h 12m
                </span>
                <span className="font-label-sm text-[11px] text-outline font-data-metric font-semibold">
                  0.68% TOTAL RUN
                </span>
              </div>
              <div className="flex items-center justify-between font-label-sm text-label-sm text-on-surface-variant mb-2">
                <span>
                  MTBF: <strong className="text-on-surface font-data-metric">342 hrs</strong>
                </span>
                <span>
                  MTTR: <strong className="text-on-surface font-data-metric">48 mins</strong>
                </span>
              </div>
              <div className="flex items-center justify-between font-label-sm text-[11px] text-on-surface-variant pt-1 border-t border-outline-variant/20">
                <span className="truncate">Fleet Spindle Power</span>
                <span className="font-data-metric text-on-surface font-semibold shrink-0">
                  418 kW <span className="text-outline text-[10px]">(91.2% PF)</span>
                </span>
              </div>
            </div>

            {/* KPI 4: FLEET VIB ANOMALY INDEX */}
            <div className="bg-surface-container p-space-md rounded flex flex-col justify-between relative overflow-hidden shadow-sm border border-outline-variant/30 group">
              <div className="flex items-center justify-between mb-2">
                <span className="font-label-sm text-label-sm uppercase tracking-wider text-outline">
                  Fleet Vib Anomaly Index
                </span>
                <span className="font-label-sm text-[10px] text-tertiary bg-tertiary/10 px-1.5 py-0.5 rounded font-bold">
                  CLASS A (GOOD)
                </span>
              </div>
              <div className="flex items-baseline gap-2 mb-2">
                <span className="font-data-display text-data-display text-tertiary font-bold tabular-nums">
                  0.18
                </span>
                <span className="font-label-md text-label-md text-on-surface-variant">mm/s RMS</span>
              </div>
              <div className="flex items-center justify-between font-label-sm text-label-sm text-on-surface-variant mb-2">
                <span>Flywheel Bearings</span>
                <span className="font-data-metric text-tertiary font-semibold">
                  Max: Saw #06 (0.41 mm/s)
                </span>
              </div>
              <div className="flex items-center justify-between font-label-sm text-[11px] text-on-surface-variant pt-1 border-t border-outline-variant/20">
                <span className="truncate">ISO 10816 Curve</span>
                <span className="font-data-metric text-tertiary font-semibold shrink-0">
                  Rigid Foundation
                </span>
              </div>
            </div>
          </div>

          {/* Section 1: 6-Saw Primary Fleet Health Status Matrix (Requirement 3) */}
          <FleetHealthMatrix
            selectedSawId={selectedSawId}
            onSelectSaw={setSelectedSawId}
            onOpenWorkOrder={handleOpenWorkOrder}
            onOpenTripLog={handleOpenDiagnostic}
            onNotify={showToast}
          />

          {/* Section 2: Motor Telemetry Grid (Requirement 4) */}
          <MotorTelemetryGrid
            selectedSawId={selectedSawId}
            onSelectSaw={setSelectedSawId}
            onNotify={showToast}
          />

          {/* Section 3: Bearing Vibration Gauge & Slurry Diagnostics (Requirement 5) */}
          <BearingVibrationGauge
            selectedSawId={selectedSawId}
            onOpenTripLog={handleOpenDiagnostic}
            onNotify={showToast}
          />

          {/* Section 4: Predictive Maintenance Alerts & Component Replacement Ledger (Requirement 6) */}
          <PredictiveMaintenanceAlerts
            onOpenWorkOrder={handleOpenWorkOrder}
            onInspectSensor={(sawId, assetTag) => handleOpenDiagnostic(sawId, assetTag)}
            onNotify={showToast}
          />
        </div>
      </div>

      {/* MODAL 1: Work Order Dispatcher */}
      <WorkOrderModal
        isOpen={isWorkOrderOpen}
        onClose={() => setIsWorkOrderOpen(false)}
        initialSawUnit={workOrderSaw}
        initialComponent={workOrderComponent}
        initialAssetTag={workOrderAssetTag}
        onSubmit={handleWorkOrderSubmitted}
      />

      {/* MODAL 2: Deep Diagnostic Inspector & Trip Log */}
      <DiagnosticModal
        isOpen={isDiagnosticOpen}
        onClose={() => setIsDiagnosticOpen(false)}
        sawId={diagnosticSawId}
        assetTag={diagnosticAssetTag}
        onNotify={showToast}
      />

      {/* FLOATING SYSTEM TOAST */}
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
              className="ml-2 text-outline hover:text-on-surface transition-colors"
            >
              <span className="material-symbols-outlined text-[14px]">close</span>
            </button>
          </div>
        </div>
      )}
    </main>
  );
}
