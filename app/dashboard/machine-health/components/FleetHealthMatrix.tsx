"use client";

import { useState } from "react";
import type { SawId, SawUnitHealth } from "../types";

export const INITIAL_FLEET_DATA: SawUnitHealth[] = [
  {
    id: "SAW-01",
    name: "Saw #01",
    model: "DF2000-60W",
    assignedBlock: "Bianco Carrara C12 (#BC-889)",
    status: "OPTIMAL",
    statusLabel: "CUTTING (84%)",
    cuttingPercentage: 84,
    flywheelVibMmS: 0.14,
    flywheelTempC: 44.1,
    hydrTensionBar: 164,
    hydrTensionKg: 2450,
    motorLoadKw: 72,
    motorCurrentA: 138,
    slurryFlowLMin: 152,
    slurryPressureBar: 3.8,
    linerWearMm: 1.1,
    linerMaxMm: 4.0,
    linerLifePct: 72,
    linerProgressBarPct: 28,
    rulHours: 610,
    diagnosticNote: "All harmonic harmonics within ISO tolerance",
    diagnosticIcon: "check_circle",
  },
  {
    id: "SAW-02",
    name: "Saw #02",
    model: "DF2000-60W",
    assignedBlock: "Nero Marquina (#NM-104)",
    status: "OPTIMAL",
    statusLabel: "CUTTING (39%)",
    cuttingPercentage: 39,
    flywheelVibMmS: 0.17,
    flywheelTempC: 47.8,
    hydrTensionBar: 168,
    hydrTensionKg: 2480,
    motorLoadKw: 78,
    motorCurrentA: 142,
    slurryFlowLMin: 148,
    slurryPressureBar: 3.9,
    linerWearMm: 1.8,
    linerMaxMm: 4.0,
    linerLifePct: 55,
    linerProgressBarPct: 45,
    rulHours: 420,
    diagnosticNote: "Hydraulic damping normal. Bearing peak < 0.2",
    diagnosticIcon: "check_circle",
  },
  {
    id: "SAW-03",
    name: "Saw #03",
    model: "GM72-HD",
    assignedBlock: "Calacatta Gold (#CG-312)",
    status: "OPTIMAL",
    statusLabel: "CUTTING (91%)",
    cuttingPercentage: 91,
    flywheelVibMmS: 0.22,
    flywheelTempC: 50.2,
    hydrTensionBar: 175,
    hydrTensionKg: 2610,
    motorLoadKw: 94,
    motorCurrentA: 162,
    slurryFlowLMin: 165,
    slurryPressureBar: 4.1,
    linerWearMm: 2.2,
    linerMaxMm: 4.0,
    linerLifePct: 45,
    linerProgressBarPct: 55,
    rulHours: 280,
    diagnosticNote: "High density 72-wire tension stabilized",
    diagnosticIcon: "check_circle",
  },
  {
    id: "SAW-04",
    name: "Saw #04",
    model: "DF1800-48W",
    assignedBlock: "Unassigned / Pre-heat Check",
    status: "STANDBY",
    statusLabel: "READY / STANDBY",
    cuttingPercentage: 0,
    flywheelVibMmS: 0.04,
    flywheelTempC: 26.4,
    hydrTensionBar: 32,
    hydrTensionKg: 480,
    hydrTensionNote: "(480 kg idle)",
    motorLoadKw: 0.8,
    motorCurrentA: 3.1,
    slurryFlowLMin: 0,
    slurryPressureBar: 0.0,
    linerWearMm: 0.8,
    linerMaxMm: 4.0,
    linerLifePct: 80,
    linerProgressBarPct: 20,
    rulHours: 760,
    diagnosticNote: "Pre-cut automated checks completed",
    diagnosticIcon: "info",
  },
  {
    id: "SAW-05",
    name: "Saw #05",
    model: "BM36-V",
    assignedBlock: "Crema Marfil (#CM-770)",
    status: "WARNING",
    statusLabel: "MAINT DUE (18h)",
    cuttingPercentage: 91,
    flywheelVibMmS: 0.34,
    flywheelTempC: 59.6,
    hydrTensionBar: 159,
    hydrTensionKg: 2340,
    motorLoadKw: 54,
    motorCurrentA: 104,
    slurryFlowLMin: 135,
    slurryPressureBar: 3.4,
    linerWearMm: 3.6,
    linerMaxMm: 4.0,
    linerLifePct: 10,
    linerProgressBarPct: 90,
    rulHours: 18,
    diagnosticNote: "Groove profile deformed. Reroute inspection.",
    diagnosticIcon: "warning",
    hasActiveWorkOrder: true,
    workOrderId: "WO #8841",
  },
  {
    id: "SAW-06",
    name: "Saw #06",
    model: "DF2200-72W",
    assignedBlock: "Verde Alpi (#VA-204)",
    status: "CRITICAL_DEV",
    statusLabel: "TENSION ANOMALY",
    cuttingPercentage: 74,
    flywheelVibMmS: 0.41,
    flywheelTempC: 53.1,
    hydrTensionBar: 188,
    hydrTensionKg: 2790,
    hydrTensionNote: "(+4.2kg Gang B)",
    motorLoadKw: 86,
    motorCurrentA: 158,
    slurryFlowLMin: 142,
    slurryPressureBar: 3.7,
    linerWearMm: 2.7,
    linerMaxMm: 4.0,
    linerLifePct: 32,
    linerProgressBarPct: 68,
    rulHours: 84,
    diagnosticNote: "Gang B diamond wire tension +4.2kg delta",
    diagnosticIcon: "error",
    hasTripLog: true,
  },
];

interface FleetHealthMatrixProps {
  selectedSawId: SawId;
  onSelectSaw: (sawId: SawId) => void;
  onOpenWorkOrder?: (sawUnit: string, component: string, workOrderId?: string) => void;
  onOpenTripLog?: (sawId: SawId) => void;
  onNotify?: (message: string, icon?: string, isError?: boolean) => void;
}

export default function FleetHealthMatrix({
  selectedSawId,
  onSelectSaw,
  onOpenWorkOrder,
  onOpenTripLog,
  onNotify,
}: FleetHealthMatrixProps) {
  const [saws] = useState<SawUnitHealth[]>(INITIAL_FLEET_DATA);

  return (
    <div className="space-y-space-sm">
      {/* Matrix Header Strip */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between px-1 gap-2">
        <div className="flex items-center gap-2 flex-wrap">
          <span className="font-headline-sm text-headline-sm text-on-surface">
            6-Saw Primary Fleet Health Status Matrix
          </span>
          <span className="font-label-sm text-[10px] uppercase text-outline font-data-metric tracking-wider">
            (MULTI-WIRE DIAMOND 16-72 GANG)
          </span>
        </div>
        <div className="flex items-center gap-3 font-label-sm text-[11px] text-on-surface-variant font-mono">
          <span className="flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-full bg-tertiary"></span> OPTIMAL (4)
          </span>
          <span className="flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-full bg-[#f5c451]"></span> WARNING (1)
          </span>
          <span className="flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-full bg-error"></span> CRITICAL DEV (1)
          </span>
        </div>
      </div>

      {/* 6-Saw Grid (Exact design from 456fff_machine_health.html) */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-gutter font-mono">
        {saws.map((saw) => {
          const isSelected = selectedSawId === saw.id;
          const isWarning = saw.status === "WARNING";
          const isCritical = saw.status === "CRITICAL_DEV";
          const isStandby = saw.status === "STANDBY";

          return (
            <div
              key={saw.id}
              onClick={() => {
                onSelectSaw(saw.id);
                onNotify?.(`Selected ${saw.name} for active motor & vibration inspection`, "sensors");
              }}
              className={`bg-surface-container p-space-md rounded flex flex-col justify-between space-y-space-md hover:bg-surface-container-high transition-all shadow-sm cursor-pointer relative overflow-hidden group border ${
                isSelected
                  ? "border-secondary ring-1 ring-secondary/50 bg-surface-container-high/70"
                  : isCritical
                  ? "border-error/40 hover:border-error"
                  : isWarning
                  ? "border-[#f5c451]/40 hover:border-[#f5c451]"
                  : "border-outline-variant/30 hover:border-outline-variant"
              }`}
            >
              {/* Top Accent Lines for Warning / Critical */}
              {isCritical && <div className="absolute top-0 left-0 right-0 h-1 bg-error" />}
              {isWarning && <div className="absolute top-0 left-0 right-0 h-1 bg-[#f5c451]" />}
              {isSelected && !isCritical && !isWarning && (
                <div className="absolute top-0 left-0 right-0 h-1 bg-secondary" />
              )}

              {/* Header: Title, Model, Block, and Status Badge */}
              <div className="flex items-start justify-between">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-headline-sm text-headline-sm text-on-surface">
                      {saw.name}
                    </span>
                    <span className="font-data-table text-data-table text-outline bg-surface-container-lowest px-1.5 py-0.5 rounded">
                      {saw.model}
                    </span>
                    {isSelected && (
                      <span className="font-label-sm text-[9px] bg-secondary/20 text-secondary px-1 rounded uppercase tracking-wider">
                        ACTIVE VIEW
                      </span>
                    )}
                  </div>
                  <p className="font-label-sm text-[10px] text-outline mt-0.5">
                    BLOCK: {saw.assignedBlock}
                  </p>
                </div>

                {/* Status Badge */}
                {isCritical ? (
                  <span className="font-label-sm text-label-sm font-semibold px-2 py-0.5 rounded uppercase tracking-wider bg-error/15 text-error flex items-center gap-1">
                    <span className="w-1.5 h-1.5 rounded-full bg-error animate-ping"></span>{" "}
                    {saw.statusLabel}
                  </span>
                ) : isWarning ? (
                  <span className="font-label-sm text-label-sm font-semibold px-2 py-0.5 rounded uppercase tracking-wider bg-[#f5c451]/15 text-[#f5c451] flex items-center gap-1">
                    <span className="w-1.5 h-1.5 rounded-full bg-[#f5c451] animate-ping"></span>{" "}
                    {saw.statusLabel}
                  </span>
                ) : isStandby ? (
                  <span className="font-label-sm text-label-sm font-semibold px-2 py-0.5 rounded uppercase tracking-wider bg-outline-variant text-on-surface-variant flex items-center gap-1">
                    <span className="w-1.5 h-1.5 rounded-full bg-outline"></span>{" "}
                    {saw.statusLabel}
                  </span>
                ) : (
                  <span className="font-label-sm text-label-sm font-semibold px-2 py-0.5 rounded uppercase tracking-wider bg-tertiary/15 text-tertiary flex items-center gap-1">
                    <span className="w-1.5 h-1.5 rounded-full bg-tertiary animate-pulse"></span>{" "}
                    {saw.statusLabel}
                  </span>
                )}
              </div>

              {/* 4-Item Sub-Telemetry Grid */}
              <div className="grid grid-cols-2 gap-2 bg-surface-container-lowest p-2 rounded font-data-metric text-data-metric">
                {/* 1. Flywheel Vib & Temp */}
                <div className="space-y-0.5">
                  <span className="font-label-sm text-[10px] text-outline block">
                    FLYWHEEL VIB &amp; TEMP
                  </span>
                  <div className="flex items-baseline gap-1.5 text-on-surface">
                    <span
                      className={
                        isCritical
                          ? "text-error font-bold"
                          : isWarning
                          ? "text-[#f5c451] font-bold"
                          : "text-on-surface font-semibold"
                      }
                    >
                      {saw.flywheelVibMmS.toFixed(2)} mm/s
                    </span>
                    <span
                      className={`text-[11px] ${
                        isCritical
                          ? "text-on-surface-variant"
                          : isWarning
                          ? "text-[#f5c451]"
                          : isStandby
                          ? "text-on-surface-variant"
                          : "text-tertiary"
                      }`}
                    >
                      {saw.flywheelTempC.toFixed(1)}°C
                    </span>
                  </div>
                </div>

                {/* 2. Hydraulic Tension Cyl */}
                <div className="space-y-0.5">
                  <span className="font-label-sm text-[10px] text-outline block">
                    HYDR TENSION CYL
                  </span>
                  <div
                    className={`flex items-baseline gap-1.5 ${
                      isCritical ? "text-error" : "text-on-surface"
                    }`}
                  >
                    <span className={isCritical ? "font-bold" : ""}>
                      {saw.hydrTensionBar} bar
                    </span>
                    <span
                      className={`text-[11px] ${
                        isCritical
                          ? "font-bold"
                          : isStandby
                          ? "text-outline"
                          : "text-on-surface-variant"
                      }`}
                    >
                      {saw.hydrTensionNote || `(${saw.hydrTensionKg.toLocaleString()} kg)`}
                    </span>
                  </div>
                </div>

                {/* 3. Motor Load & Current */}
                <div className="space-y-0.5">
                  <span className="font-label-sm text-[10px] text-outline block">
                    MOTOR LOAD &amp; CURRENT
                  </span>
                  <div className="flex items-baseline gap-1.5 text-on-surface">
                    <span>{saw.motorLoadKw} kW</span>
                    <span
                      className={`text-[11px] ${
                        isStandby ? "text-outline" : "text-on-surface-variant"
                      }`}
                    >
                      {saw.motorCurrentA} A
                    </span>
                  </div>
                </div>

                {/* 4. Slurry Circulation */}
                <div className="space-y-0.5">
                  <span className="font-label-sm text-[10px] text-outline block">
                    SLURRY CIRCULATION
                  </span>
                  <div className="flex items-baseline gap-1.5 text-on-surface">
                    <span>{saw.slurryFlowLMin} L/m</span>
                    <span
                      className={`text-[11px] ${
                        isStandby
                          ? "text-outline"
                          : isWarning
                          ? "text-on-surface-variant"
                          : "text-tertiary"
                      }`}
                    >
                      {saw.slurryPressureBar.toFixed(1)} bar
                    </span>
                  </div>
                </div>
              </div>

              {/* Pulley Rubber Liner Wear Progress Bar */}
              <div className="space-y-1.5 pt-1">
                <div className="flex justify-between font-label-sm text-[11px]">
                  <span
                    className={
                      isWarning
                        ? "text-[#f5c451] font-medium"
                        : "text-outline"
                    }
                  >
                    {isWarning ? "Pulley Liner Critical Wear" : "Pulley Rubber Liner Wear"}
                  </span>
                  <span
                    className={`font-data-metric ${
                      isWarning ? "text-[#f5c451] font-bold" : "text-on-surface"
                    }`}
                  >
                    {saw.linerWearMm.toFixed(1)} mm / {saw.linerMaxMm.toFixed(1)} mm max ({saw.linerLifePct}% life left)
                  </span>
                </div>
                <div className="w-full bg-surface-container-lowest h-1.5 rounded-full overflow-hidden">
                  <div
                    className={`h-full rounded-full transition-all ${
                      isWarning
                        ? "bg-[#f5c451]"
                        : isCritical
                        ? "bg-tertiary"
                        : "bg-tertiary"
                    }`}
                    style={{ width: `${saw.linerProgressBarPct}%` }}
                  />
                </div>
              </div>

              {/* Status Footer Banner with Quick Action */}
              {isCritical ? (
                <div className="bg-error/10 px-2 py-1.5 rounded flex items-center justify-between text-error font-label-sm text-[11px]">
                  <span className="flex items-center gap-1.5 truncate font-medium">
                    <span className="material-symbols-outlined text-[14px]">error</span>
                    {saw.diagnosticNote}
                  </span>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onOpenTripLog?.(saw.id);
                    }}
                    className="bg-error text-on-error px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider shrink-0 hover:opacity-90 transition-opacity ml-2"
                  >
                    TRIP LOG
                  </button>
                </div>
              ) : isWarning ? (
                <div className="bg-[#f5c451]/10 px-2 py-1.5 rounded flex items-center justify-between text-[#f5c451] font-label-sm text-[11px]">
                  <span className="flex items-center gap-1.5 truncate">
                    <span className="material-symbols-outlined text-[14px]">warning</span>
                    {saw.diagnosticNote}
                  </span>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onOpenWorkOrder?.(saw.name, "Pulley Rubber Liner", saw.workOrderId);
                    }}
                    className="font-data-metric font-bold shrink-0 bg-[#f5c451]/20 hover:bg-[#f5c451]/30 text-[#f5c451] px-1.5 py-0.5 rounded transition-colors ml-2"
                  >
                    {saw.workOrderId || "WO #8841"}
                  </button>
                </div>
              ) : (
                <div className="bg-surface-container-low px-2 py-1.5 rounded flex items-center justify-between text-on-surface-variant font-label-sm text-[11px]">
                  <span className="flex items-center gap-1.5 truncate">
                    <span
                      className={`material-symbols-outlined text-[14px] ${
                        isStandby ? "text-outline" : "text-tertiary"
                      }`}
                    >
                      {saw.diagnosticIcon}
                    </span>
                    <span className="truncate">{saw.diagnosticNote}</span>
                  </span>
                  <span className="text-outline font-data-metric shrink-0 ml-2">
                    RUL: {saw.rulHours}h
                  </span>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
