"use client";

import { useState } from "react";

export interface ActiveCutOperation {
  id: string;
  opNumber: string;
  sawName: string;
  sawModel: string;
  wireCount: number;
  statusPercent: number;
  statusLabel: string;
  elapsedTime: string;
  totalTime: string;
  zCurrentMm: number;
  zTargetMm: number;
  eta: string;
  blockCode: string;
  stoneName: string;
  hardness: string;
  hardnessScore: number;
  slabsCount: number;
  slabThicknessMm: number;
  downfeedMmMin: number;
  downfeedUnit: string;
  tensionKg: number;
  motorKw: number;
  waterLMin: number;
  wearRateMM2: number;
  tensionStatus: string;
  tensionStability: string;
  sparklineD: string;
  sparklineColor: string;
  batchSerial: string;
}

const ACTIVE_CUTS_DATA: ActiveCutOperation[] = [
  {
    id: "op-108",
    opNumber: "OP #108",
    sawName: "Saw #01 DF2000",
    sawModel: "Pellegrini (60 Wires)",
    wireCount: 60,
    statusPercent: 78,
    statusLabel: "CUTTING 78%",
    elapsedTime: "16h 40m",
    totalTime: "21h 28m",
    zCurrentMm: 1560,
    zTargetMm: 2000,
    eta: "ETA 04:48 AM",
    blockCode: "BL-8841",
    stoneName: "Spanish Emperador",
    hardness: "H:10",
    hardnessScore: 10,
    slabsCount: 58,
    slabThicknessMm: 20,
    downfeedMmMin: 3.1,
    downfeedUnit: "mm/m",
    tensionKg: 280,
    motorKw: 84,
    waterLMin: 145,
    wearRateMM2: 3.9,
    tensionStatus: "Stable (±2.1 kg)",
    tensionStability: "Stable",
    sparklineD: "M0,15 L10,14 L20,16 L30,13 L40,14 L50,11 L60,14 L70,12 L80,13 L90,12 L100,12",
    sparklineColor: "text-secondary",
    batchSerial: "BL60LF25121507CEB",
  },
  {
    id: "op-109",
    opNumber: "OP #109",
    sawName: "Saw #02 GM72",
    sawModel: "Gaspari Menotti (72 Wires)",
    wireCount: 72,
    statusPercent: 42,
    statusLabel: "CUTTING 42%",
    elapsedTime: "06h 45m",
    totalTime: "16h 00m",
    zCurrentMm: 840,
    zTargetMm: 2000,
    eta: "ETA 01:15 PM",
    blockCode: "BL-9012",
    stoneName: "Volakas White",
    hardness: "H:8",
    hardnessScore: 8,
    slabsCount: 70,
    slabThicknessMm: 20,
    downfeedMmMin: 4.0,
    downfeedUnit: "mm/m",
    tensionKg: 295,
    motorKw: 92,
    waterLMin: 160,
    wearRateMM2: 3.7,
    tensionStatus: "Nominal (295 kg)",
    tensionStability: "Nominal",
    sparklineD: "M0,12 L12,11 L24,13 L36,12 L48,11 L60,12 L72,13 L84,12 L100,12",
    sparklineColor: "text-tertiary",
    batchSerial: "GM72TX8801912A",
  },
  {
    id: "op-110",
    opNumber: "OP #110",
    sawName: "Saw #03 Pedrini M900",
    sawModel: "Pedrini (48 Wires)",
    wireCount: 48,
    statusPercent: 15,
    statusLabel: "CUTTING 15%",
    elapsedTime: "02h 45m",
    totalTime: "18h 30m",
    zCurrentMm: 300,
    zTargetMm: 2000,
    eta: "ETA 09:30 AM",
    blockCode: "BL-7734",
    stoneName: "Botticino Classico",
    hardness: "H:9",
    hardnessScore: 9,
    slabsCount: 46,
    slabThicknessMm: 30,
    downfeedMmMin: 3.4,
    downfeedUnit: "mm/m",
    tensionKg: 275,
    motorKw: 78,
    waterLMin: 138,
    wearRateMM2: 3.6,
    tensionStatus: "Stable (275 kg)",
    tensionStability: "Stable",
    sparklineD: "M0,14 L15,13 L30,15 L45,14 L60,13 L75,14 L90,13 L100,14",
    sparklineColor: "text-secondary",
    batchSerial: "DF48PG20251109B",
  },
];

interface ActiveCutsGridProps {
  onNotify?: (message: string, icon?: string, isError?: boolean) => void;
}

export default function ActiveCutsGrid({ onNotify }: ActiveCutsGridProps) {
  const [selectedOp, setSelectedOp] = useState<ActiveCutOperation | null>(null);
  const [showNewOpModal, setShowNewOpModal] = useState(false);
  const [isRefreshing, setIsRefreshing] = useState(false);

  // New Cut Operation Form State
  const [newOpData, setNewOpData] = useState({
    opNumber: "#116",
    sawUnit: "Saw #05 GM72",
    stoneType: "Spanish Emperador",
    blockCode: "BL-9104",
    hardness: "H:10 EXTREME",
    wireBatch: "GM72TX8802919A",
    dimensions: "2800×1900×1900 mm",
    slabCount: "68",
    slabThickness: "20mm",
  });

  const handleRefresh = () => {
    setIsRefreshing(true);
    setTimeout(() => {
      setIsRefreshing(false);
      if (onNotify) {
        onNotify("Real-time saw sensors updated (cycle sync 1.2s)", "refresh");
      }
    }, 600);
  };

  const handleCreateNewOp = (e: React.FormEvent) => {
    e.preventDefault();
    setShowNewOpModal(false);
    if (onNotify) {
      onNotify(
        `Operation ${newOpData.opNumber} scheduled on ${newOpData.sawUnit} (${newOpData.stoneType})`,
        "add_circle"
      );
    }
  };

  return (
    <section className="space-y-space-sm">
      {/* SECTION HEADER */}
      <div className="flex flex-wrap items-center justify-between gap-space-sm">
        <div className="flex items-center gap-space-sm">
          <div className="w-2.5 h-2.5 bg-secondary rounded-full animate-ping" />
          <h2 className="font-headline-md text-headline-md tracking-tight uppercase text-on-surface">
            Live Active Cuts Telemetry
          </h2>
          <span className="px-space-xs py-0.5 rounded bg-surface-container-high text-outline font-data-metric font-mono text-[11px] border border-outline-variant/30">
            3 HIGH-PRIORITY GANGS
          </span>
        </div>

        <div className="flex items-center gap-space-xs">
          <button
            type="button"
            onClick={handleRefresh}
            disabled={isRefreshing}
            className="px-space-sm py-1.5 rounded bg-surface-container hover:bg-surface-container-high text-on-surface font-label-sm text-label-sm uppercase flex items-center gap-1 transition-colors border border-outline-variant/30 font-mono"
          >
            <span
              className={`material-symbols-outlined text-[15px] ${
                isRefreshing ? "animate-spin text-secondary" : ""
              }`}
            >
              refresh
            </span>
            <span>SYNC (1.2s)</span>
          </button>

          <button
            type="button"
            onClick={() => setShowNewOpModal(true)}
            className="px-space-sm py-1.5 rounded bg-primary hover:bg-primary-fixed text-on-primary font-label-sm text-label-sm uppercase font-bold flex items-center gap-1 shadow-sm transition-colors font-mono"
          >
            <span className="material-symbols-outlined text-[15px]">add_circle</span>
            <span>NEW CUT OP</span>
          </button>
        </div>
      </div>

      {/* 3-COLUMN BENTO OF ACTIVE SAWS */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-space-md">
        {ACTIVE_CUTS_DATA.map((op) => (
          <div
            key={op.id}
            className="bg-surface-container rounded p-space-md flex flex-col justify-between space-y-space-md hover:bg-surface-container-high/90 transition-colors border border-outline-variant/30 group"
          >
            {/* Top machine header */}
            <div className="flex items-start justify-between">
              <div>
                <div className="flex items-center gap-2">
                  <span className="font-headline-sm text-headline-sm text-secondary font-mono font-bold">
                    {op.opNumber}
                  </span>
                  <span className="px-2 py-0.5 rounded bg-tertiary-container/20 text-tertiary font-label-sm text-[10px] uppercase font-bold flex items-center gap-1 font-mono border border-tertiary/20">
                    <span className="w-1.5 h-1.5 rounded-full bg-tertiary animate-pulse" />
                    {op.statusLabel}
                  </span>
                </div>
                <div className="font-body-sm text-body-sm text-on-surface-variant mt-0.5">
                  {op.sawName}{" "}
                  <span className="text-outline font-mono">• {op.sawModel}</span>
                </div>
              </div>
              <div className="text-right font-data-metric text-data-metric text-primary font-mono tabular-nums">
                {op.elapsedTime}{" "}
                <span className="text-outline text-[11px] font-normal font-sans">
                  / {op.totalTime}
                </span>
              </div>
            </div>

            {/* Progress Track */}
            <div className="space-y-1">
              <div className="flex justify-between font-label-sm text-[11px] text-outline font-data-metric font-mono">
                <span>
                  Z-DEPTH: {op.zCurrentMm.toLocaleString()} /{" "}
                  {op.zTargetMm.toLocaleString()} mm
                </span>
                <span className="text-secondary font-bold">{op.eta}</span>
              </div>
              <div className="w-full bg-surface-container-lowest h-2 rounded-full overflow-hidden">
                <div
                  className="bg-secondary h-full rounded-full relative transition-all duration-700"
                  style={{ width: `${op.statusPercent}%` }}
                >
                  <div className="absolute right-0 top-0 bottom-0 w-2 bg-white/40 animate-pulse" />
                </div>
              </div>
            </div>

            {/* Block Specifics Banner */}
            <div className="bg-surface-container-lowest rounded p-space-xs px-space-sm flex items-center justify-between text-body-sm border border-outline-variant/30">
              <div className="flex items-center gap-2 min-w-0">
                <span className="material-symbols-outlined text-outline text-[16px]">
                  view_in_ar
                </span>
                <span className="font-bold text-on-surface truncate font-mono">
                  {op.blockCode}
                </span>
                <span className="text-outline truncate">{op.stoneName}</span>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <span className="px-1.5 py-0.2 rounded bg-surface-container font-data-metric font-mono text-[10px] text-outline">
                  {op.hardness}
                </span>
                <span className="font-data-metric font-mono text-[11px] text-on-surface-variant">
                  {op.slabsCount} slabs @ {op.slabThicknessMm}mm
                </span>
              </div>
            </div>

            {/* Live Telemetry Matrix */}
            <div className="grid grid-cols-4 gap-1.5 text-center bg-surface-container-low p-2 rounded border border-outline-variant/20 font-mono">
              <div className="flex flex-col">
                <span className="font-label-sm text-[10px] text-outline uppercase">
                  Downfeed
                </span>
                <span className="font-data-metric text-data-metric text-secondary font-bold tabular-nums">
                  {op.downfeedMmMin.toFixed(1)}{" "}
                  <span className="text-[9px] text-outline font-normal font-sans">
                    {op.downfeedUnit}
                  </span>
                </span>
              </div>
              <div className="flex flex-col">
                <span className="font-label-sm text-[10px] text-outline uppercase">
                  Tension
                </span>
                <span className="font-data-metric text-data-metric text-tertiary font-bold tabular-nums">
                  {op.tensionKg}{" "}
                  <span className="text-[9px] text-outline font-normal font-sans">
                    kg
                  </span>
                </span>
              </div>
              <div className="flex flex-col">
                <span className="font-label-sm text-[10px] text-outline uppercase">
                  Motor
                </span>
                <span className="font-data-metric text-data-metric text-on-surface font-bold tabular-nums">
                  {op.motorKw}{" "}
                  <span className="text-[9px] text-outline font-normal font-sans">
                    kW
                  </span>
                </span>
              </div>
              <div className="flex flex-col">
                <span className="font-label-sm text-[10px] text-outline uppercase">
                  Water
                </span>
                <span className="font-data-metric text-data-metric text-on-surface font-bold tabular-nums">
                  {op.waterLMin}{" "}
                  <span className="text-[9px] text-outline font-normal font-sans">
                    L/m
                  </span>
                </span>
              </div>
            </div>

            {/* Sparkline Live Tension */}
            <div className="space-y-1">
              <div className="flex items-center justify-between font-label-sm text-[10px] text-outline font-mono">
                <span className="uppercase">
                  Hydraulic Wire Tension (20m Real-time)
                </span>
                <span className="text-tertiary font-data-metric">
                  {op.tensionStatus}
                </span>
              </div>
              <div className="h-10 w-full bg-surface-container-lowest rounded flex items-end p-1 relative overflow-hidden border border-outline-variant/30">
                <svg
                  className={`w-full h-full ${op.sparklineColor}`}
                  preserveAspectRatio="none"
                  viewBox="0 0 100 24"
                >
                  <path
                    d={op.sparklineD}
                    fill="none"
                    stroke="currentColor"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth="1.8"
                  />
                </svg>
              </div>
            </div>

            {/* Card Footprint & Control Link */}
            <div className="pt-space-xs flex items-center justify-between font-mono">
              <span className="font-label-sm text-[10px] text-outline font-data-metric truncate max-w-[190px]">
                BATCH: {op.batchSerial}
              </span>
              <button
                type="button"
                onClick={() => setSelectedOp(op)}
                className="text-secondary hover:text-secondary-fixed text-label-sm font-label-sm uppercase flex items-center gap-1 font-semibold transition-colors"
              >
                <span>GANG TELEMETRY</span>
                <span className="material-symbols-outlined text-[13px]">
                  arrow_forward
                </span>
              </button>
            </div>
          </div>
        ))}
      </div>

      {/* MODAL 1: GANG TELEMETRY DEEP INSPECTOR */}
      {selectedOp && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-xs p-4">
          <div className="bg-surface-container border border-outline-variant rounded-lg max-w-2xl w-full p-space-lg space-y-space-md shadow-2xl animate-in fade-in zoom-in-95">
            <div className="flex items-start justify-between border-b border-outline-variant/60 pb-3">
              <div className="flex items-center gap-2">
                <div className="w-9 h-9 rounded bg-secondary/10 text-secondary border border-secondary/30 flex items-center justify-center">
                  <span className="material-symbols-outlined text-[20px]">
                    precision_manufacturing
                  </span>
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <h3 className="font-headline-sm text-headline-sm text-on-surface font-mono font-bold">
                      {selectedOp.opNumber} · {selectedOp.sawName}
                    </h3>
                    <span className="px-2 py-0.5 rounded bg-tertiary/10 text-tertiary font-label-sm text-[10px] uppercase font-mono font-bold">
                      {selectedOp.statusLabel}
                    </span>
                  </div>
                  <span className="font-label-sm text-[11px] text-outline font-mono">
                    {selectedOp.sawModel} · Wire Batch {selectedOp.batchSerial}
                  </span>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSelectedOp(null)}
                className="text-outline hover:text-on-surface transition-colors p-1"
              >
                <span className="material-symbols-outlined text-[20px]">close</span>
              </button>
            </div>

            {/* Real-time Subsystem Metrics */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 font-mono text-[11px]">
              <div className="bg-surface-container-lowest p-2 rounded border border-outline-variant/40">
                <span className="text-outline text-[10px] uppercase">Linear Feed</span>
                <div className="text-secondary font-bold text-base tabular-nums">
                  {selectedOp.downfeedMmMin} mm/min
                </div>
                <span className="text-outline text-[10px]">Target: 3.8 mm/min</span>
              </div>
              <div className="bg-surface-container-lowest p-2 rounded border border-outline-variant/40">
                <span className="text-outline text-[10px] uppercase">Mean Wire Tension</span>
                <div className="text-tertiary font-bold text-base tabular-nums">
                  {selectedOp.tensionKg} kg
                </div>
                <span className="text-outline text-[10px]">Variance ±2.1 kg</span>
              </div>
              <div className="bg-surface-container-lowest p-2 rounded border border-outline-variant/40">
                <span className="text-outline text-[10px] uppercase">Spindle Motor</span>
                <div className="text-on-surface font-bold text-base tabular-nums">
                  {selectedOp.motorKw} kW
                </div>
                <span className="text-outline text-[10px]">Freq: 49.8 Hz</span>
              </div>
              <div className="bg-surface-container-lowest p-2 rounded border border-outline-variant/40">
                <span className="text-outline text-[10px] uppercase">Diamond Wear Rate</span>
                <div className="text-primary font-bold text-base tabular-nums">
                  {selectedOp.wearRateMM2} m/m²
                </div>
                <span className="text-outline text-[10px]">Catalog: 4.1 m/m²</span>
              </div>
            </div>

            {/* Simulated 60/72 Wire Tension Matrix Visualizer */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between font-label-sm text-[11px] text-outline font-mono">
                <span className="uppercase">
                  Wire Gang Tension Distribution ({selectedOp.wireCount} Wires)
                </span>
                <span className="text-tertiary font-bold">ALL WIRES NOMINAL (98.4%)</span>
              </div>
              <div className="p-3 bg-surface-container-lowest rounded border border-outline-variant/40 max-h-40 overflow-y-auto">
                <div className="grid grid-cols-10 sm:grid-cols-12 gap-1 text-center font-mono text-[9px]">
                  {Array.from({ length: selectedOp.wireCount }).map((_, idx) => {
                    const wireNum = idx + 1;
                    const tension = selectedOp.tensionKg + (Math.sin(idx * 0.7) * 3);
                    const isSpike = idx === 33 && selectedOp.id === "op-108";
                    return (
                      <div
                        key={wireNum}
                        className={`p-1 rounded flex flex-col items-center justify-center border ${
                          isSpike
                            ? "bg-amber-500/10 border-amber-500/40 text-amber-300"
                            : "bg-surface-container-high/60 border-outline-variant/30 text-on-surface-variant hover:border-secondary"
                        }`}
                        title={`Wire #${wireNum}: ${tension.toFixed(1)} kg`}
                      >
                        <span className="text-[8px] text-outline">#{wireNum}</span>
                        <span className="font-bold tabular-nums">{tension.toFixed(0)}</span>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* Block & Slice Specifications */}
            <div className="bg-surface-container-low p-2.5 rounded border border-outline-variant/40 text-body-sm flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="material-symbols-outlined text-secondary text-[18px]">
                  layers
                </span>
                <span>
                  Block <strong className="font-mono text-on-surface">{selectedOp.blockCode}</strong> ·{" "}
                  {selectedOp.stoneName} ({selectedOp.hardness})
                </span>
              </div>
              <div className="font-mono text-outline text-[11px]">
                Z-Axis: <strong className="text-secondary">{selectedOp.zCurrentMm} mm</strong> of {selectedOp.zTargetMm} mm
              </div>
            </div>

            <div className="flex items-center justify-between pt-space-xs border-t border-outline-variant/60">
              <span className="text-[11px] text-outline font-mono">
                Telemetry source: MQTT <code>plant01/saw01/sensors</code>
              </span>
              <button
                type="button"
                onClick={() => setSelectedOp(null)}
                className="px-space-md py-1.5 rounded bg-surface-container-high hover:bg-surface-container-highest text-on-surface font-label-sm text-[11px] uppercase transition-colors font-mono"
              >
                Close Inspector
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL 2: NEW CUT OPERATION CREATOR */}
      {showNewOpModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-xs p-4">
          <form
            onSubmit={handleCreateNewOp}
            className="bg-surface-container border border-outline-variant rounded-lg max-w-lg w-full p-space-lg space-y-space-md shadow-2xl animate-in fade-in zoom-in-95"
          >
            <div className="flex items-start justify-between border-b border-outline-variant/60 pb-3">
              <div className="flex items-center gap-2">
                <div className="w-9 h-9 rounded bg-primary/10 text-primary border border-primary/30 flex items-center justify-center">
                  <span className="material-symbols-outlined text-[20px]">add_circle</span>
                </div>
                <div>
                  <h3 className="font-headline-sm text-headline-sm text-on-surface">
                    Schedule New Cut Operation
                  </h3>
                  <span className="font-label-sm text-[10px] text-outline font-mono uppercase">
                    Gang Wire Setup &amp; Block Assignment
                  </span>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowNewOpModal(false)}
                className="text-outline hover:text-on-surface transition-colors p-1"
              >
                <span className="material-symbols-outlined text-[20px]">close</span>
              </button>
            </div>

            <div className="space-y-3 font-mono text-[12px]">
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-outline text-[11px] uppercase mb-1">
                    Operation ID
                  </label>
                  <input
                    type="text"
                    required
                    value={newOpData.opNumber}
                    onChange={(e) =>
                      setNewOpData({ ...newOpData, opNumber: e.target.value })
                    }
                    className="w-full h-8 px-2.5 rounded bg-surface-container-lowest border border-outline-variant text-on-surface focus:outline-none focus:border-secondary"
                  />
                </div>
                <div>
                  <label className="block text-outline text-[11px] uppercase mb-1">
                    Assign Saw Unit
                  </label>
                  <select
                    value={newOpData.sawUnit}
                    onChange={(e) =>
                      setNewOpData({ ...newOpData, sawUnit: e.target.value })
                    }
                    className="w-full h-8 px-2 rounded bg-surface-container-lowest border border-outline-variant text-on-surface focus:outline-none focus:border-secondary cursor-pointer"
                  >
                    <option value="Saw #01 DF2000">Saw #01 DF2000 (Pellegrini 60 Wires)</option>
                    <option value="Saw #02 GM72">Saw #02 GM72 (Gaspari 72 Wires)</option>
                    <option value="Saw #03 Pedrini M900">Saw #03 Pedrini M900 (48 Wires)</option>
                    <option value="Saw #04 DF1800">Saw #04 DF1800 (Pellegrini 48 Wires)</option>
                    <option value="Saw #05 GM72">Saw #05 GM72 (Gaspari 72 Wires)</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-outline text-[11px] uppercase mb-1">
                    Block Code
                  </label>
                  <input
                    type="text"
                    required
                    value={newOpData.blockCode}
                    onChange={(e) =>
                      setNewOpData({ ...newOpData, blockCode: e.target.value })
                    }
                    className="w-full h-8 px-2.5 rounded bg-surface-container-lowest border border-outline-variant text-on-surface focus:outline-none focus:border-secondary"
                  />
                </div>
                <div>
                  <label className="block text-outline text-[11px] uppercase mb-1">
                    Stone Material
                  </label>
                  <select
                    value={newOpData.stoneType}
                    onChange={(e) =>
                      setNewOpData({ ...newOpData, stoneType: e.target.value })
                    }
                    className="w-full h-8 px-2 rounded bg-surface-container-lowest border border-outline-variant text-on-surface focus:outline-none focus:border-secondary cursor-pointer"
                  >
                    <option value="Spanish Emperador">Spanish Emperador (H:10)</option>
                    <option value="Volakas White">Volakas White (H:8)</option>
                    <option value="Botticino Classico">Botticino Classico (H:9)</option>
                    <option value="Black Spanish">Black Spanish (H:10)</option>
                    <option value="Daino Reale">Daino Reale (H:8)</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-outline text-[11px] uppercase mb-1">
                    Block Dims (L×W×H)
                  </label>
                  <input
                    type="text"
                    value={newOpData.dimensions}
                    onChange={(e) =>
                      setNewOpData({ ...newOpData, dimensions: e.target.value })
                    }
                    className="w-full h-8 px-2.5 rounded bg-surface-container-lowest border border-outline-variant text-on-surface focus:outline-none focus:border-secondary"
                  />
                </div>
                <div>
                  <label className="block text-outline text-[11px] uppercase mb-1">
                    Wire Batch Serial
                  </label>
                  <input
                    type="text"
                    value={newOpData.wireBatch}
                    onChange={(e) =>
                      setNewOpData({ ...newOpData, wireBatch: e.target.value })
                    }
                    className="w-full h-8 px-2.5 rounded bg-surface-container-lowest border border-outline-variant text-on-surface focus:outline-none focus:border-secondary"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-outline text-[11px] uppercase mb-1">
                    Slabs Planned
                  </label>
                  <input
                    type="number"
                    value={newOpData.slabCount}
                    onChange={(e) =>
                      setNewOpData({ ...newOpData, slabCount: e.target.value })
                    }
                    className="w-full h-8 px-2.5 rounded bg-surface-container-lowest border border-outline-variant text-on-surface focus:outline-none focus:border-secondary"
                  />
                </div>
                <div>
                  <label className="block text-outline text-[11px] uppercase mb-1">
                    Slab Thickness
                  </label>
                  <select
                    value={newOpData.slabThickness}
                    onChange={(e) =>
                      setNewOpData({ ...newOpData, slabThickness: e.target.value })
                    }
                    className="w-full h-8 px-2 rounded bg-surface-container-lowest border border-outline-variant text-on-surface focus:outline-none focus:border-secondary cursor-pointer"
                  >
                    <option value="20mm">20 mm (Standard Architectural)</option>
                    <option value="30mm">30 mm (Structural / Heavy)</option>
                    <option value="40mm">40 mm (Countertop / Monumental)</option>
                  </select>
                </div>
              </div>
            </div>

            <div className="flex items-center justify-end gap-space-sm pt-space-xs border-t border-outline-variant/60">
              <button
                type="button"
                onClick={() => setShowNewOpModal(false)}
                className="px-space-sm py-1.5 rounded bg-surface-container-high hover:bg-surface-container-highest text-on-surface font-label-sm text-[11px] uppercase transition-colors font-mono"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-space-md py-1.5 rounded bg-primary hover:bg-primary-fixed text-on-primary font-label-sm text-[11px] uppercase font-bold transition-colors shadow-sm font-mono"
              >
                Initialize Operation
              </button>
            </div>
          </form>
        </div>
      )}
    </section>
  );
}
