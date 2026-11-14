"use client";

import { useState } from "react";

export interface SawData {
  id: string;
  name: string;
  model: string;
  wires: number;
  manufacturer: string;
  status: "RUNNING" | "COMPLETED" | "CALIBRATION";
  jobId: string;
  blockId: string;
  stoneName: string;
  hardness: number;
  dimensions: string;
  slabsConfig: string;
  progressPercent: number;
  elapsedTime: string;
  estimatedLeft: string;
  plannedTime: string;
  cutSpeedCmH: number;
  tensionKg: number;
  downfeedMmMin: number;
  bladeTravelMs: number;
  operator: string;
  shift: string;
  wireBatchId: string;
  wearMetric?: string;
  waterFlowLMin?: number;
  completedSummary?: {
    sawnAreaM2: string;
    efficiency: string;
    finalWearM: string;
  };
}

const SAWS: SawData[] = [
  {
    id: "saw-01",
    name: "Saw #01",
    model: "DF2000",
    wires: 60,
    manufacturer: "Pellegrini Multi-Diamond Gang",
    status: "RUNNING",
    jobId: "OP #108",
    blockId: "BL-8841",
    stoneName: "Spanish Emperador",
    hardness: 10,
    dimensions: "2500 × 2000 × 2000 mm",
    slabsConfig: "58 slabs @ 20mm",
    progressPercent: 78,
    elapsedTime: "16h 40m",
    estimatedLeft: "04h 48m",
    plannedTime: "21h 28m",
    cutSpeedCmH: 18.4,
    tensionKg: 280,
    downfeedMmMin: 3.1,
    bladeTravelMs: 28.5,
    operator: "Tarek Mahmoud",
    shift: "Shift A",
    wireBatchId: "BL60LF25121507CEB",
  },
  {
    id: "saw-02",
    name: "Saw #02",
    model: "GM72",
    wires: 72,
    manufacturer: "Gaspari Menotti High-Speed",
    status: "RUNNING",
    jobId: "OP #112",
    blockId: "BL-9014",
    stoneName: "Volax White",
    hardness: 8,
    dimensions: "2800 × 1800 × 1900 mm",
    slabsConfig: "70 slabs @ 20mm",
    progressPercent: 42,
    elapsedTime: "06h 45m",
    estimatedLeft: "09h 15m",
    plannedTime: "16h 00m",
    cutSpeedCmH: 24.2,
    tensionKg: 295,
    downfeedMmMin: 4.0,
    bladeTravelMs: 32.0,
    operator: "Hassan Ali",
    shift: "Shift A",
    wireBatchId: "GM72LF26010482B",
  },
  {
    id: "saw-03",
    name: "Saw #03",
    model: "M900",
    wires: 64,
    manufacturer: "Pedrini Multi-Wire Precision",
    status: "RUNNING",
    jobId: "OP #114",
    blockId: "BL-9088",
    stoneName: "Botticino Classico",
    hardness: 9,
    dimensions: "2650 × 1900 × 1850 mm",
    slabsConfig: "62 slabs @ 20mm",
    progressPercent: 61,
    elapsedTime: "11h 20m",
    estimatedLeft: "07h 20m",
    plannedTime: "18h 40m",
    cutSpeedCmH: 21.6,
    tensionKg: 285,
    downfeedMmMin: 3.6,
    bladeTravelMs: 30.2,
    operator: "Mostafa Kamal",
    shift: "Shift A",
    wireBatchId: "BL64LF24091811PD",
  },
  {
    id: "saw-05",
    name: "Saw #05",
    model: "BM36",
    wires: 36,
    manufacturer: "Breton MultiWire Calibrated",
    status: "COMPLETED",
    jobId: "OP #104 (FINALIZED)",
    blockId: "BL-8720",
    stoneName: "Black Spanish",
    hardness: 10,
    dimensions: "2400 × 1950 × 1900 mm",
    slabsConfig: "35 Pass 100%",
    progressPercent: 100,
    elapsedTime: "19h 12m",
    estimatedLeft: "00h 00m",
    plannedTime: "19h 12m",
    cutSpeedCmH: 0.0,
    tensionKg: 260,
    downfeedMmMin: 0.0,
    bladeTravelMs: 0.0,
    operator: "Youssef Nabil",
    shift: "Shift B",
    wireBatchId: "BM36LF19077221C",
    wearMetric: "3.84 m/m² (TGT: 4.00)",
    waterFlowLMin: 142,
    completedSummary: {
      sawnAreaM2: "1,480.00 m²",
      efficiency: "+4.0%",
      finalWearM: "5,683 m total",
    },
  },
];

export default function ActiveSawCards() {
  const [filter, setFilter] = useState<"ALL" | "RUNNING" | "COMPLETED">("ALL");

  const filteredSaws = SAWS.filter((saw) => {
    if (filter === "RUNNING") return saw.status === "RUNNING";
    if (filter === "COMPLETED") return saw.status === "COMPLETED";
    return true;
  });

  return (
    <section className="space-y-space-sm">
      {/* Section Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-space-xs">
        <div className="flex items-center gap-2">
          <span className="material-symbols-outlined text-[18px] text-secondary">
            precision_manufacturing
          </span>
          <h2 className="font-headline-sm text-headline-sm text-on-surface tracking-tight uppercase">
            Real-Time Machine Execution Gang
          </h2>
          <span className="font-label-sm text-label-sm bg-surface-container-high px-2 py-0.5 rounded text-outline font-data-metric">
            {filteredSaws.length} UNITS DISPLAYED
          </span>
        </div>

        {/* Status Indicators & Filter Chips */}
        <div className="flex items-center gap-1.5 bg-surface-container-low p-1 rounded border border-outline-variant/60 font-label-sm text-label-sm">
          <button
            type="button"
            onClick={() => setFilter("ALL")}
            className={`px-2 py-0.5 rounded transition-colors ${
              filter === "ALL"
                ? "bg-secondary text-on-secondary font-semibold"
                : "text-on-surface-variant hover:text-on-surface"
            }`}
          >
            All ({SAWS.length})
          </button>
          <button
            type="button"
            onClick={() => setFilter("RUNNING")}
            className={`flex items-center gap-1 px-2 py-0.5 rounded transition-colors ${
              filter === "RUNNING"
                ? "bg-amber-400 text-black font-semibold"
                : "text-on-surface-variant hover:text-on-surface"
            }`}
          >
            <span className="w-1.5 h-1.5 rounded-full bg-amber-400" />
            Cutting (3)
          </button>
          <button
            type="button"
            onClick={() => setFilter("COMPLETED")}
            className={`flex items-center gap-1 px-2 py-0.5 rounded transition-colors ${
              filter === "COMPLETED"
                ? "bg-tertiary text-black font-semibold"
                : "text-on-surface-variant hover:text-on-surface"
            }`}
          >
            <span className="w-1.5 h-1.5 rounded-full bg-tertiary" />
            Ready (1)
          </button>
        </div>
      </div>

      {/* Grid of Saw Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-space-md">
        {filteredSaws.map((saw) => (
          <SawCard key={saw.id} saw={saw} />
        ))}
      </div>
    </section>
  );
}

function SawCard({ saw }: { saw: SawData }) {
  const isRunning = saw.status === "RUNNING";
  const isCompleted = saw.status === "COMPLETED";

  return (
    <div
      className={`bg-surface-container rounded-lg p-space-md flex flex-col justify-between space-y-space-sm relative transition-all duration-200 hover:border-secondary/50 ${
        isCompleted
          ? "border border-tertiary/30 shadow-[0_0_12px_rgba(111,251,190,0.04)]"
          : "border border-outline-variant/60"
      }`}
    >
      {/* Header: Saw Name & Running Status Badge */}
      <div className="flex items-start justify-between border-b border-outline-variant/60 pb-space-sm">
        <div>
          <div className="flex items-center gap-2">
            <span className="font-headline-md text-headline-md text-on-surface">
              {saw.name}
            </span>
            <span className="font-label-sm text-label-sm text-outline font-data-metric">
              {saw.model} • {saw.wires} WIRES
            </span>
          </div>
          <p className="font-body-sm text-body-sm text-on-surface-variant mt-0.5 truncate">
            {saw.manufacturer}
          </p>
        </div>

        {isRunning && (
          <span className="px-2 py-0.5 rounded bg-amber-400/10 text-amber-300 font-label-sm text-label-sm flex items-center gap-1.5 border border-amber-400/30">
            <span className="w-1.5 h-1.5 rounded-full bg-amber-400 animate-pulse" />
            RUNNING
          </span>
        )}

        {isCompleted && (
          <span className="px-2 py-0.5 rounded bg-tertiary/15 text-tertiary font-label-sm text-label-sm flex items-center gap-1.5 font-semibold border border-tertiary/30">
            <span className="w-1.5 h-1.5 rounded-full bg-tertiary" />
            READY
          </span>
        )}
      </div>

      {/* Job & Stone Details Box */}
      <div className="bg-surface-container-lowest/80 rounded p-space-sm space-y-1.5 border border-outline-variant/40">
        <div className="flex items-center justify-between font-label-sm text-label-sm">
          <span
            className={
              isCompleted
                ? "text-tertiary font-semibold"
                : "text-secondary font-semibold"
            }
          >
            JOB: {saw.jobId}
          </span>
          <span className="font-data-metric text-on-surface font-mono">
            BLOCK: {saw.blockId}
          </span>
        </div>

        <div className="flex items-center justify-between">
          <span className="font-body-md text-body-md text-on-surface font-medium truncate">
            {saw.stoneName}
          </span>
          <span className="px-1.5 py-0.5 rounded bg-surface-container-high text-on-surface-variant font-label-sm text-[10px] font-mono shrink-0">
            HARDNESS: {saw.hardness}
          </span>
        </div>

        <div className="font-data-metric text-body-sm text-on-surface-variant flex items-center justify-between font-mono">
          <span className="truncate">{saw.dimensions}</span>
          <span
            className={
              isCompleted
                ? "text-tertiary font-semibold shrink-0"
                : "text-secondary shrink-0"
            }
          >
            {saw.completedSummary
              ? saw.completedSummary.sawnAreaM2
              : saw.slabsConfig}
          </span>
        </div>
      </div>

      {/* Progress & Cut Time Summary */}
      <div className="space-y-1.5">
        <div className="flex items-center justify-between">
          <span className="font-label-sm text-label-sm text-outline uppercase">
            {isCompleted ? "TOTAL CUT TIME" : "CUT COMPLETION"}
          </span>
          <span
            className={`font-data-metric text-headline-sm font-mono ${
              isCompleted ? "text-tertiary" : "text-secondary"
            }`}
          >
            {isCompleted ? saw.elapsedTime : `${saw.progressPercent}%`}
          </span>
        </div>

        <div className="w-full h-2 bg-surface-container-lowest rounded-full overflow-hidden">
          <div
            className={`h-full transition-all duration-300 ${
              isCompleted ? "bg-tertiary" : "bg-secondary"
            }`}
            style={{ width: `${saw.progressPercent}%` }}
          />
        </div>

        <div className="flex items-center justify-between font-label-sm text-[11px] text-outline font-mono">
          {isCompleted ? (
            <>
              <span>
                Wear:{" "}
                <strong className="text-on-surface font-data-metric">
                  {saw.wearMetric}
                </strong>
              </span>
              <span className="text-tertiary">
                Eff: {saw.completedSummary?.efficiency}
              </span>
            </>
          ) : (
            <>
              <span>
                Elapsed:{" "}
                <strong className="text-on-surface font-data-metric">
                  {saw.elapsedTime}
                </strong>
              </span>
              <span>
                Est:{" "}
                <strong className="text-secondary font-data-metric">
                  {saw.estimatedLeft}
                </strong>
              </span>
              <span>Plan: {saw.plannedTime}</span>
            </>
          )}
        </div>
      </div>

      {/* Telemetry Quadrant (Downfeed, Tension, Blade Speed / Cut Speed) */}
      <div className="grid grid-cols-3 gap-1 bg-surface-container-low rounded p-2 text-center border border-outline-variant/40">
        <div>
          <span className="font-label-sm text-[10px] text-outline uppercase block truncate">
            {isCompleted ? "FINAL WEAR" : "DOWNFEED"}
          </span>
          <span className="font-data-metric text-data-metric text-on-surface font-mono">
            {isCompleted ? "5,683" : saw.downfeedMmMin}
          </span>
          <span className="text-[10px] text-outline font-data-metric block">
            {isCompleted ? "m total" : "mm/min"}
          </span>
        </div>

        <div className="border-x border-outline-variant/40 px-1">
          <span className="font-label-sm text-[10px] text-outline uppercase block truncate">
            {isCompleted ? "WATER FLOW" : "TENSION"}
          </span>
          <span className="font-data-metric text-data-metric text-tertiary font-mono">
            {isCompleted ? saw.waterFlowLMin : saw.tensionKg}
          </span>
          <span className="text-[10px] text-outline font-data-metric block">
            {isCompleted ? "L/min" : "kg"}
          </span>
        </div>

        <div>
          <span className="font-label-sm text-[10px] text-outline uppercase block truncate">
            {isCompleted ? "BLADE SPEED" : "BLADE TRAVEL"}
          </span>
          <span className="font-data-metric text-data-metric text-on-surface font-mono">
            {isCompleted ? "30.0" : saw.bladeTravelMs}
          </span>
          <span className="text-[10px] text-outline font-data-metric block">
            m/s
          </span>
        </div>
      </div>

      {/* Operator & Wire Batch Footer */}
      <div className="pt-2 border-t border-outline-variant/40 space-y-2">
        <div className="flex items-center justify-between font-label-sm text-[11px]">
          <div className="flex items-center gap-1.5 min-w-0">
            <span className="material-symbols-outlined text-[14px] text-outline shrink-0">
              person
            </span>
            <span className="text-on-surface truncate font-medium">
              {saw.operator}
            </span>
            <span className="text-outline text-[10px]">({saw.shift})</span>
          </div>
          <span className="font-data-metric text-outline text-[10px] truncate max-w-[110px] font-mono">
            {saw.wireBatchId}
          </span>
        </div>

        {/* Operational Actions */}
        {isCompleted ? (
          <div className="flex items-center gap-2">
            <button
              type="button"
              className="flex-1 h-8 rounded bg-secondary hover:bg-secondary-fixed text-on-secondary font-label-sm text-label-sm font-semibold flex items-center justify-center gap-1 transition-colors"
            >
              <span className="material-symbols-outlined text-[15px]">
                checklist
              </span>
              <span>LOG SLAB YIELD</span>
            </button>
            <button
              type="button"
              className="px-2.5 h-8 rounded bg-surface-container-high hover:bg-surface-variant text-on-surface font-label-sm text-label-sm flex items-center justify-center gap-1 transition-colors"
            >
              <span className="material-symbols-outlined text-[15px]">
                straighten
              </span>
              <span>INSPECT</span>
            </button>
          </div>
        ) : (
          <div className="flex items-center justify-between gap-2">
            <div className="min-w-0">
              <span className="font-label-sm text-[10px] text-outline uppercase block">
                SPEED:{" "}
                <strong className="text-on-surface font-mono font-data-metric">
                  {saw.cutSpeedCmH} cm/h
                </strong>
              </span>
            </div>
            <button
              type="button"
              className="px-2.5 py-1 rounded bg-surface-container-high hover:bg-surface-variant text-on-surface font-label-sm text-label-sm flex items-center gap-1 transition-colors"
            >
              <span className="material-symbols-outlined text-[14px]">tune</span>
              <span>TRIM</span>
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
