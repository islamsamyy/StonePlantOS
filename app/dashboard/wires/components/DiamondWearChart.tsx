"use client";

import { useState } from "react";

interface DiamondWearChartProps {
  onNotify?: (message: string, icon?: string, isError?: boolean) => void;
}

type ViewMode = "gangs" | "spoolBalance" | "lifeCurve";

export default function DiamondWearChart({ onNotify }: DiamondWearChartProps) {
  const [viewMode, setViewMode] = useState<ViewMode>("gangs");
  const [showWarehouseModal, setShowWarehouseModal] = useState(false);
  const [showStageModal, setShowStageModal] = useState(false);
  const [isStaging, setIsStaging] = useState(false);

  // Spool A1/A2 live telemetry
  const spoolTelemetry = {
    saw: "Saw #01 (DF2000) - Gang A",
    spoolA1Length: 645,
    spoolA2Length: 645,
    spoolA1Tension: "2,120 daN",
    spoolA2Tension: "2,095 daN",
    oscillationCycleSec: 14.2,
    forwardTravelM: 18.5,
    backwardTravelM: 18.5,
    netCycleConsumptionM: 0.042,
    linearSpeedMps: 28.5,
    slipRatio: "0.02% (Optimal)",
  };

  const handleStageSpool = () => {
    setIsStaging(true);
    setTimeout(() => {
      setIsStaging(false);
      setShowStageModal(false);
      onNotify?.(
        "Replacement wire loop staged for Saw #05 (Batch: BL36LF26030018C, Rack 02)",
        "swap_calls",
        false
      );
    }, 1000);
  };

  return (
    <div className="bg-surface-container rounded p-space-lg flex flex-col justify-between space-y-space-md border border-outline-variant/30">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div className="space-y-0.5">
          <div className="flex items-center gap-2">
            <span className="w-2 h-2 rounded-full bg-tertiary" />
            <h2 className="font-headline-sm text-headline-sm text-on-surface">
              Wire Gang Set Status &amp; Spools
            </h2>
          </div>
          <p className="font-body-sm text-body-sm text-outline">
            Active production wire loops and real-time wear progression
          </p>
        </div>

        <div className="flex items-center gap-2">
          {/* Sub-view toggle */}
          <div className="flex items-center bg-surface-container-low rounded p-0.5 border border-outline-variant/30 text-[11px] font-mono">
            <button
              type="button"
              onClick={() => setViewMode("gangs")}
              className={`px-2 py-0.5 rounded transition-colors ${
                viewMode === "gangs"
                  ? "bg-surface-container-high text-on-surface font-semibold"
                  : "text-outline hover:text-on-surface"
              }`}
            >
              GANGS
            </button>
            <button
              type="button"
              onClick={() => setViewMode("spoolBalance")}
              className={`px-2 py-0.5 rounded transition-colors ${
                viewMode === "spoolBalance"
                  ? "bg-surface-container-high text-on-surface font-semibold"
                  : "text-outline hover:text-on-surface"
              }`}
            >
              A1/A2 SPOOLS
            </button>
            <button
              type="button"
              onClick={() => setViewMode("lifeCurve")}
              className={`px-2 py-0.5 rounded transition-colors ${
                viewMode === "lifeCurve"
                  ? "bg-surface-container-high text-on-surface font-semibold"
                  : "text-outline hover:text-on-surface"
              }`}
            >
              WEAR CURVE
            </button>
          </div>

          <button
            type="button"
            onClick={() => setShowWarehouseModal(true)}
            className="px-space-sm py-1 bg-surface-container-high hover:bg-surface-container-highest text-on-surface font-label-sm text-label-sm uppercase rounded transition-colors flex items-center gap-1 font-mono cursor-pointer border border-outline-variant/20"
          >
            <span className="material-symbols-outlined text-[14px]">inventory_2</span>
            <span>Spool Warehouse</span>
          </button>
        </div>
      </div>

      {/* Main Content Area based on View Mode */}
      {viewMode === "gangs" && (
        <div className="space-y-space-sm flex-1 flex flex-col justify-center">
          {/* Card 1: Gang A */}
          <div className="bg-surface-container-low rounded p-space-sm space-y-1.5 hover:bg-surface-container-high transition-colors border border-outline-variant/20">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <span className="font-data-table text-on-surface font-bold font-mono">
                  BL60LF25121507CEB
                </span>
                <span className="px-1.5 py-0.2 bg-secondary-container/20 text-secondary rounded font-label-sm text-[10px] font-mono">
                  SAW #01 DF2000
                </span>
              </div>
              <span className="font-data-metric text-on-surface text-body-sm font-semibold font-mono">
                74% Consumed
              </span>
            </div>
            <div className="w-full h-1.5 bg-surface-container-highest rounded-full overflow-hidden">
              <div
                className="h-full bg-secondary rounded-full transition-all duration-500"
                style={{ width: "74%" }}
              />
            </div>
            <div className="flex items-center justify-between font-label-sm text-[11px] text-outline font-mono">
              <span>60 wires × 21.5 m (Gang A)</span>
              <span className="font-data-metric text-on-surface-variant tabular-nums">
                13,200 m sawn · Est. 4,600 m left
              </span>
            </div>
          </div>

          {/* Card 2: Gang B */}
          <div className="bg-surface-container-low rounded p-space-sm space-y-1.5 hover:bg-surface-container-high transition-colors border border-outline-variant/20">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <span className="font-data-table text-on-surface font-bold font-mono">
                  GM72LF26010482B
                </span>
                <span className="px-1.5 py-0.2 bg-tertiary-container/20 text-tertiary rounded font-label-sm text-[10px] font-mono">
                  SAW #03 GM72
                </span>
              </div>
              <span className="font-data-metric text-tertiary text-body-sm font-semibold font-mono">
                48% Consumed
              </span>
            </div>
            <div className="w-full h-1.5 bg-surface-container-highest rounded-full overflow-hidden">
              <div
                className="h-full bg-tertiary rounded-full transition-all duration-500"
                style={{ width: "48%" }}
              />
            </div>
            <div className="flex items-center justify-between font-label-sm text-[11px] text-outline font-mono">
              <span>72 wires × 24.0 m (Gang B)</span>
              <span className="font-data-metric text-on-surface-variant tabular-nums">
                9,410 m sawn · Est. 10,200 m left
              </span>
            </div>
          </div>

          {/* Card 3: Gang C */}
          <div className="bg-surface-container-low rounded p-space-sm space-y-1.5 hover:bg-surface-container-high transition-colors border border-error/30">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <span className="font-data-table text-on-surface font-bold font-mono">
                  BM36LF19077221C
                </span>
                <span className="px-1.5 py-0.2 bg-error-container/20 text-error rounded font-label-sm text-[10px] font-mono">
                  SAW #05 BRETON
                </span>
              </div>
              <span className="font-data-metric text-error text-body-sm font-semibold font-mono animate-pulse">
                96% Retiring Soon
              </span>
            </div>
            <div className="w-full h-1.5 bg-surface-container-highest rounded-full overflow-hidden">
              <div
                className="h-full bg-error rounded-full animate-pulse"
                style={{ width: "96%" }}
              />
            </div>
            <div className="flex items-center justify-between font-label-sm text-[11px] text-outline font-mono">
              <span>36 wires × 19.8 m (Gang C)</span>
              <span className="font-data-metric text-error tabular-nums">
                18,740 m sawn · &lt; 500 m left
              </span>
            </div>
          </div>
        </div>
      )}

      {/* VIEW 2: SPOOL A1 / A2 BALANCE TELEMETRY */}
      {viewMode === "spoolBalance" && (
        <div className="space-y-space-sm bg-surface-container-low p-space-sm rounded border border-outline-variant/30 font-mono text-[11px]">
          <div className="flex items-center justify-between border-b border-outline-variant/30 pb-1.5">
            <div className="flex items-center gap-1.5 text-secondary">
              <span className="material-symbols-outlined text-[15px]">sync_alt</span>
              <span className="font-bold">SPOOL A1 / A2 REEL BALANCE MONITOR</span>
            </div>
            <span className="text-on-surface-variant text-[10px]">
              {spoolTelemetry.saw}
            </span>
          </div>

          <div className="grid grid-cols-2 gap-2">
            {/* Spool A1 */}
            <div className="bg-surface-container-lowest p-2 rounded border border-outline-variant/20">
              <div className="flex items-center justify-between text-outline text-[10px] mb-1">
                <span>REEL A1 (DRIVE REVERSE)</span>
                <span className="text-secondary font-bold">ACTIVE</span>
              </div>
              <div className="text-lg font-bold text-on-surface">
                {spoolTelemetry.spoolA1Length} <span className="text-xs text-outline font-normal">m</span>
              </div>
              <div className="text-[10px] text-outline flex justify-between pt-1">
                <span>Tension:</span>
                <span className="text-on-surface font-semibold">{spoolTelemetry.spoolA1Tension}</span>
              </div>
            </div>

            {/* Spool A2 */}
            <div className="bg-surface-container-lowest p-2 rounded border border-outline-variant/20">
              <div className="flex items-center justify-between text-outline text-[10px] mb-1">
                <span>REEL A2 (TAKEUP FORWARD)</span>
                <span className="text-tertiary font-bold">COUPLED</span>
              </div>
              <div className="text-lg font-bold text-on-surface">
                {spoolTelemetry.spoolA2Length} <span className="text-xs text-outline font-normal">m</span>
              </div>
              <div className="text-[10px] text-outline flex justify-between pt-1">
                <span>Tension:</span>
                <span className="text-on-surface font-semibold">{spoolTelemetry.spoolA2Tension}</span>
              </div>
            </div>
          </div>

          {/* Bi-directional Oscillation Metrics */}
          <div className="grid grid-cols-3 gap-1.5 text-[10px] bg-surface-container-lowest p-2 rounded">
            <div>
              <span className="text-outline block">CYCLE PERIOD</span>
              <span className="text-on-surface font-bold">{spoolTelemetry.oscillationCycleSec}s</span>
            </div>
            <div>
              <span className="text-outline block">FWD / REV TRAVEL</span>
              <span className="text-on-surface font-bold">±{spoolTelemetry.forwardTravelM} m</span>
            </div>
            <div>
              <span className="text-outline block">CYCLE CONSUMPTION</span>
              <span className="text-secondary font-bold">{spoolTelemetry.netCycleConsumptionM} m/cyc</span>
            </div>
          </div>

          <div className="flex items-center justify-between text-[10px] text-outline px-1">
            <span>Wire Linear Speed: <strong className="text-on-surface">{spoolTelemetry.linearSpeedMps} m/s</strong></span>
            <span>Slip Ratio: <strong className="text-tertiary">{spoolTelemetry.slipRatio}</strong></span>
          </div>
        </div>
      )}

      {/* VIEW 3: DIAMOND WEAR CURVE SVG */}
      {viewMode === "lifeCurve" && (
        <div className="space-y-space-xs bg-surface-container-low p-space-sm rounded border border-outline-variant/30 font-mono text-[11px]">
          <div className="flex items-center justify-between text-[10px] text-outline">
            <span>BEAD DIAMETER DEGRADATION VS. SAWN AREA (m²)</span>
            <span className="text-secondary">WEAR FORECAST ALGORITHM</span>
          </div>

          {/* SVG Wear Curve Graph */}
          <div className="h-28 w-full relative">
            <svg
              viewBox="0 0 400 120"
              className="w-full h-full overflow-visible text-outline"
            >
              {/* Grid Lines */}
              <line x1="40" y1="10" x2="390" y2="10" stroke="currentColor" strokeOpacity="0.15" strokeDasharray="2 2" />
              <line x1="40" y1="50" x2="390" y2="50" stroke="currentColor" strokeOpacity="0.15" strokeDasharray="2 2" />
              <line x1="40" y1="90" x2="390" y2="90" stroke="#ffb4ab" strokeOpacity="0.4" strokeDasharray="4 2" />

              {/* Y Axis Labels */}
              <text x="5" y="14" fill="#6ffbbe" fontSize="9" fontFamily="monospace">7.3mm</text>
              <text x="5" y="54" fill="#4cd7f6" fontSize="9" fontFamily="monospace">6.4mm</text>
              <text x="5" y="94" fill="#ffb4ab" fontSize="9" fontFamily="monospace">5.8mm</text>

              {/* Retire Threshold Zone */}
              <rect x="40" y="90" width="350" height="25" fill="#93000a" fillOpacity="0.15" />

              {/* Degradation Curve Path */}
              {/* From 0m² (7.3mm=10y) to 5000m² (5.8mm=90y) */}
              <path
                d="M 40 10 C 120 15, 200 45, 290 70 S 360 88, 385 96"
                fill="none"
                stroke="#4cd7f6"
                strokeWidth="2.5"
                strokeLinecap="round"
              />

              {/* Operating Points */}
              {/* Gang B (6.38mm) */}
              <circle cx="160" cy="38" r="4.5" fill="#6ffbbe" stroke="#003824" strokeWidth="1.5" />
              <text x="168" y="36" fill="#6ffbbe" fontSize="9" fontFamily="monospace">Gang B (6.38)</text>

              {/* Gang A (6.52mm) */}
              <circle cx="210" cy="48" r="4.5" fill="#acedff" stroke="#003640" strokeWidth="1.5" />
              <text x="218" y="46" fill="#acedff" fontSize="9" fontFamily="monospace">Gang A (6.52)</text>

              {/* Gang C (6.15mm approaching retire limit) */}
              <circle cx="310" cy="76" r="4.5" fill="#ffb4ab" stroke="#690005" strokeWidth="1.5" className="animate-pulse" />
              <text x="318" y="74" fill="#ffb4ab" fontSize="9" fontFamily="monospace">Gang C (6.15)</text>
            </svg>
          </div>

          <div className="flex items-center justify-between text-[10px] text-outline pt-1">
            <span>0 m² initial</span>
            <span>2,500 m² half-life</span>
            <span className="text-error font-semibold">5,200 m² critical limit</span>
          </div>
        </div>
      )}

      {/* Footer Strip */}
      <div className="pt-space-xs flex items-center justify-between text-body-sm border-t border-outline-variant/30">
        <div className="flex items-center gap-1.5 text-on-surface-variant font-mono text-[11px]">
          <span className="material-symbols-outlined text-[16px] text-secondary">
            swap_calls
          </span>
          <span className="font-label-sm text-label-sm">Next scheduled Gang Replacement:</span>
          <span className="font-data-metric text-on-surface font-semibold">
            Saw #05 (est. 18h)
          </span>
        </div>
        <button
          type="button"
          onClick={() => setShowStageModal(true)}
          className="text-secondary font-label-sm text-label-sm uppercase hover:underline flex items-center gap-0.5 font-mono cursor-pointer"
        >
          Stage Spools <span className="material-symbols-outlined text-[14px]">chevron_right</span>
        </button>
      </div>

      {/* Spool Warehouse Modal */}
      {showWarehouseModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-surface-container-lowest/80 backdrop-blur-sm p-4">
          <div className="bg-surface-container-low border border-outline-variant rounded-lg max-w-lg w-full p-space-lg space-y-space-md shadow-2xl animate-in fade-in zoom-in-95 duration-150">
            <div className="flex items-center justify-between border-b border-outline-variant/60 pb-3">
              <div className="flex items-center gap-2">
                <span className="material-symbols-outlined text-secondary text-[20px]">
                  inventory_2
                </span>
                <h3 className="font-headline-sm text-headline-sm text-on-surface">
                  Spool Warehouse Storage
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setShowWarehouseModal(false)}
                className="text-outline hover:text-on-surface p-1 rounded"
              >
                <span className="material-symbols-outlined text-[18px]">close</span>
              </button>
            </div>

            <div className="space-y-2 font-mono text-[11px]">
              <div className="text-outline uppercase text-[10px]">
                Ready Spools In Plant Storage (Cairo Helwan Warehouse):
              </div>
              <div className="bg-surface-container p-2.5 rounded border border-outline-variant/30 flex items-center justify-between">
                <div>
                  <div className="font-bold text-on-surface">BL70LF19011923ERR</div>
                  <div className="text-[10px] text-outline">Dellas Diamond · 7.3mm · Standby Rack 4</div>
                </div>
                <span className="px-2 py-0.5 rounded text-[10px] bg-secondary-container/20 text-secondary">
                  1,505 m
                </span>
              </div>
              <div className="bg-surface-container p-2.5 rounded border border-outline-variant/30 flex items-center justify-between">
                <div>
                  <div className="font-bold text-on-surface">PD48LF26021980M</div>
                  <div className="text-[10px] text-outline">Pedrini Diamond · 6.3mm · Standby Rack 2</div>
                </div>
                <span className="px-2 py-0.5 rounded text-[10px] bg-secondary-container/20 text-secondary">
                  1,152 m
                </span>
              </div>
              <div className="bg-surface-container p-2.5 rounded border border-outline-variant/30 flex items-center justify-between">
                <div>
                  <div className="font-bold text-on-surface">BM36LF26030018C</div>
                  <div className="text-[10px] text-outline">Breton Diamond · 7.3mm · Standby Rack 02</div>
                </div>
                <span className="px-2 py-0.5 rounded text-[10px] bg-tertiary-container/20 text-tertiary">
                  1,420 m (Ready for #05)
                </span>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-outline-variant/60">
              <button
                type="button"
                onClick={() => setShowWarehouseModal(false)}
                className="px-3 py-1.5 rounded font-label-sm text-label-sm uppercase bg-surface-container hover:bg-surface-container-high text-on-surface"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Stage Spool Modal */}
      {showStageModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-surface-container-lowest/80 backdrop-blur-sm p-4">
          <div className="bg-surface-container-low border border-outline-variant rounded-lg max-w-md w-full p-space-lg space-y-space-md shadow-2xl animate-in fade-in zoom-in-95 duration-150">
            <div className="flex items-center justify-between border-b border-outline-variant/60 pb-3">
              <div className="flex items-center gap-2">
                <span className="material-symbols-outlined text-secondary text-[20px]">
                  swap_calls
                </span>
                <h3 className="font-headline-sm text-headline-sm text-on-surface">
                  Stage Spool for Saw #05
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setShowStageModal(false)}
                className="text-outline hover:text-on-surface p-1 rounded"
              >
                <span className="material-symbols-outlined text-[18px]">close</span>
              </button>
            </div>

            <div className="space-y-space-sm text-body-sm text-on-surface-variant font-mono text-[11px]">
              <p>
                Saw #05 (Breton Diamond Wire Gang C) has only ~480m cutting life left before reaching the 5.80mm critical retirement caliber.
              </p>
              <div className="bg-surface-container p-2.5 rounded border border-outline-variant/30 space-y-1">
                <div className="text-outline text-[10px]">SELECTED REPLACEMENT SPOOL:</div>
                <div className="text-secondary font-bold">BM36LF26030018C (Rack 02)</div>
                <div className="text-outline text-[10px]">36 wires × 20.0 m | 7.3mm Initial Bead Caliber</div>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-outline-variant/60 font-mono">
              <button
                type="button"
                onClick={() => setShowStageModal(false)}
                className="px-3 py-1.5 rounded font-label-sm text-label-sm uppercase bg-surface-container hover:bg-surface-container-high text-on-surface"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleStageSpool}
                disabled={isStaging}
                className="px-3 py-1.5 rounded font-label-sm text-label-sm uppercase bg-secondary text-on-secondary hover:bg-secondary-fixed transition-colors font-semibold flex items-center gap-1.5"
              >
                <span className={`material-symbols-outlined text-[15px] ${isStaging ? "animate-spin" : ""}`}>
                  {isStaging ? "refresh" : "check"}
                </span>
                <span>{isStaging ? "STAGING SPOOL..." : "CONFIRM STAGE"}</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

