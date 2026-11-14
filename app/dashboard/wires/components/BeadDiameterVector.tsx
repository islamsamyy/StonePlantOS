"use client";

import { useState } from "react";

interface BeadDiameterVectorProps {
  onNotify?: (message: string, icon?: string, isError?: boolean) => void;
}

export default function BeadDiameterVector({ onNotify }: BeadDiameterVectorProps) {
  const [selectedGang, setSelectedGang] = useState<"A" | "B" | "C">("A");
  const [showCaliperModal, setShowCaliperModal] = useState(false);
  const [isCalibrating, setIsCalibrating] = useState(false);

  const gangData = {
    A: {
      name: "GANG A",
      saw: "Saw #01 (DF2000)",
      diameter: 6.52,
      delta: -0.78,
      status: "Optimal",
      statusColor: "text-tertiary",
      icon: "check_circle",
      samples: [6.53, 6.51, 6.52, 6.54, 6.52],
      hoursOnBlock: "182 hrs",
      retireEstimate: "148 hrs left",
    },
    B: {
      name: "GANG B",
      saw: "Saw #03 (GM72)",
      diameter: 6.38,
      delta: -0.92,
      status: "Nominal Wear",
      statusColor: "text-secondary",
      icon: "tune",
      samples: [6.39, 6.37, 6.38, 6.40, 6.36],
      hoursOnBlock: "244 hrs",
      retireEstimate: "96 hrs left",
    },
    C: {
      name: "GANG C",
      saw: "Saw #05 (Breton)",
      diameter: 6.15,
      delta: -1.15,
      status: "Retirement Warning",
      statusColor: "text-error",
      icon: "warning",
      samples: [6.17, 6.13, 6.15, 6.14, 6.16],
      hoursOnBlock: "386 hrs",
      retireEstimate: "18 hrs left",
    },
  };

  const currentGang = gangData[selectedGang];

  const handleRunCalibration = () => {
    setIsCalibrating(true);
    setTimeout(() => {
      setIsCalibrating(false);
      setShowCaliperModal(false);
      onNotify?.(
        `Laser caliper optical zero calibrated for ${currentGang.saw}. Offset: +0.002mm`,
        "tune",
        false
      );
    }, 1200);
  };

  return (
    <div className="bg-surface-container rounded p-space-lg flex flex-col justify-between space-y-space-md border border-outline-variant/30">
      {/* Title & Status */}
      <div className="flex items-center justify-between">
        <div className="space-y-0.5">
          <div className="flex items-center gap-2">
            <span className="w-2 h-2 rounded-full bg-secondary" />
            <h2 className="font-headline-sm text-headline-sm text-on-surface">
              Bead Diameter &amp; Wear Analysis
            </h2>
          </div>
          <p className="font-body-sm text-body-sm text-outline">
            Multi-point laser caliper profile and metallurgical matrix degradation
          </p>
        </div>
        <button
          type="button"
          onClick={() => setShowCaliperModal(true)}
          className="px-2 py-0.5 rounded font-label-sm text-label-sm text-secondary bg-secondary-container/20 hover:bg-secondary-container/30 transition-colors flex items-center gap-1 cursor-pointer font-mono"
        >
          <span className="material-symbols-outlined text-[13px]">tune</span>
          LIVE CALIBRATION
        </button>
      </div>

      {/* Degradation Vector Visualizer */}
      <div className="bg-surface-container-low p-space-md rounded space-y-space-sm border border-outline-variant/20">
        <div className="flex items-center justify-between font-label-sm text-label-sm text-outline font-mono">
          <span>WEAR DEGRADATION VECTOR</span>
          <span className="text-on-surface font-data-metric">
            CURRENT AVG: <strong className="text-secondary">6.40 mm</strong>
          </span>
        </div>

        {/* Vector Bar */}
        <div className="relative py-2">
          <div className="h-3 w-full bg-surface-container-highest rounded-full overflow-hidden flex relative">
            <div
              className="h-full bg-error/40 border-r border-error/50"
              style={{ width: "25%" }}
              title="Retirement Zone (<5.80mm)"
            />
            <div
              className="h-full bg-secondary/35 border-r border-secondary/50"
              style={{ width: "50%" }}
              title="Active Wear Zone (5.80mm - 7.00mm)"
            />
            <div
              className="h-full bg-tertiary/45"
              style={{ width: "25%" }}
              title="Nominal Initial (7.00mm - 7.30mm)"
            />
          </div>

          {/* Retire Threshold Line */}
          <div
            className="absolute top-0 bottom-0 w-0.5 bg-error shadow-sm"
            style={{ left: "25%" }}
            title="Retire Limit: 5.80mm"
          />

          {/* Current Needle Pointer */}
          <div
            className="absolute -top-1 w-3.5 h-5 bg-secondary rounded-sm shadow-md border border-on-secondary/50 flex items-center justify-center transition-all duration-300"
            style={{ left: "calc(60% - 7px)" }}
            title="Current Active Mean: 6.40mm (60% Consumed)"
          >
            <div className="w-0.5 h-3 bg-on-secondary rounded-full" />
          </div>
        </div>

        {/* Axis Labels */}
        <div className="flex justify-between font-label-sm text-[10px] text-outline pt-1 font-mono">
          <div className="text-left">
            <div className="text-error font-data-metric font-semibold tabular-nums">
              5.80 mm
            </div>
            <div className="uppercase">Retire Limit</div>
          </div>
          <div className="text-center">
            <div className="text-secondary font-data-metric font-semibold tabular-nums">
              6.40 mm
            </div>
            <div className="uppercase text-on-surface-variant">Active Mean (60%)</div>
          </div>
          <div className="text-right">
            <div className="text-tertiary font-data-metric font-semibold tabular-nums">
              7.30 mm
            </div>
            <div className="uppercase">Factory Nominal</div>
          </div>
        </div>
      </div>

      {/* Gang Metrics 3-Card Grid */}
      <div className="grid grid-cols-3 gap-space-sm">
        {/* Gang A */}
        <button
          type="button"
          onClick={() => {
            setSelectedGang("A");
            onNotify?.("Selected Gang A laser caliper telemetry profile.", "info", false);
          }}
          className={`bg-surface-container-lowest p-space-sm rounded text-left transition-all border cursor-pointer ${
            selectedGang === "A"
              ? "border-tertiary/60 ring-1 ring-tertiary/30"
              : "border-outline-variant/30 hover:border-outline-variant"
          }`}
        >
          <div className="flex items-center justify-between font-label-sm text-[10px] text-outline mb-1 font-mono">
            <span className="font-bold text-on-surface">GANG A</span>
            <span className="material-symbols-outlined text-[13px] text-tertiary">
              check_circle
            </span>
          </div>
          <div className="font-data-display text-[22px] leading-tight text-on-surface font-mono font-bold tabular-nums">
            6.52
            <span className="font-label-sm text-[10px] text-outline ml-1 font-sans font-normal">
              mm
            </span>
          </div>
          <span className="font-label-sm text-[10px] text-tertiary font-mono">
            DELTA: -0.78mm
          </span>
        </button>

        {/* Gang B */}
        <button
          type="button"
          onClick={() => {
            setSelectedGang("B");
            onNotify?.("Selected Gang B laser caliper telemetry profile.", "info", false);
          }}
          className={`bg-surface-container-lowest p-space-sm rounded text-left transition-all border cursor-pointer ${
            selectedGang === "B"
              ? "border-secondary/60 ring-1 ring-secondary/30"
              : "border-outline-variant/30 hover:border-outline-variant"
          }`}
        >
          <div className="flex items-center justify-between font-label-sm text-[10px] text-outline mb-1 font-mono">
            <span className="font-bold text-on-surface">GANG B</span>
            <span className="material-symbols-outlined text-[13px] text-secondary">
              tune
            </span>
          </div>
          <div className="font-data-display text-[22px] leading-tight text-on-surface font-mono font-bold tabular-nums">
            6.38
            <span className="font-label-sm text-[10px] text-outline ml-1 font-sans font-normal">
              mm
            </span>
          </div>
          <span className="font-label-sm text-[10px] text-on-surface-variant font-mono">
            DELTA: -0.92mm
          </span>
        </button>

        {/* Gang C */}
        <button
          type="button"
          onClick={() => {
            setSelectedGang("C");
            onNotify?.("Selected Gang C laser caliper telemetry profile. Approaching limit!", "warning", false);
          }}
          className={`bg-surface-container-lowest p-space-sm rounded text-left transition-all border cursor-pointer ${
            selectedGang === "C"
              ? "border-error/60 ring-1 ring-error/30"
              : "border-outline-variant/30 hover:border-outline-variant"
          }`}
        >
          <div className="flex items-center justify-between font-label-sm text-[10px] text-outline mb-1 font-mono">
            <span className="font-bold text-on-surface">GANG C</span>
            <span className="material-symbols-outlined text-[13px] text-error">
              warning
            </span>
          </div>
          <div className="font-data-display text-[22px] leading-tight text-on-surface font-mono font-bold tabular-nums">
            6.15
            <span className="font-label-sm text-[10px] text-outline ml-1 font-sans font-normal">
              mm
            </span>
          </div>
          <span className="font-label-sm text-[10px] text-error font-mono">
            DELTA: -1.15mm
          </span>
        </button>
      </div>

      {/* Diamond Grit Matrix Specification */}
      <div className="bg-surface-container-low p-space-md rounded flex items-center justify-between gap-space-md border border-outline-variant/20">
        <div className="space-y-0.5 min-w-0">
          <div className="font-label-sm text-label-sm uppercase text-outline font-mono">
            DIAMOND GRIT MATRIX SPECIFICATION
          </div>
          <div className="font-headline-sm text-body-lg text-on-surface font-semibold truncate">
            Electroplated &amp; Sintered Cobalt-Bronze Matrix
          </div>
          <div className="font-body-sm text-body-sm text-on-surface-variant">
            Grain: 40–50 US Mesh | Hot-Isostatic Pressed (HIP) Sintering
          </div>
        </div>
        <div className="shrink-0 flex gap-1 font-mono">
          <span className="px-2 py-1 bg-surface-container text-on-surface font-label-sm text-[10px] rounded uppercase border border-outline-variant/40">
            Cobalt-Bronze
          </span>
          <span className="px-2 py-1 bg-surface-container text-secondary font-label-sm text-[10px] rounded uppercase border border-secondary/30">
            HIP 35 Conc
          </span>
        </div>
      </div>

      {/* Laser Caliper Deep Calibration Modal */}
      {showCaliperModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-surface-container-lowest/80 backdrop-blur-sm p-4">
          <div className="bg-surface-container-low border border-outline-variant rounded-lg max-w-lg w-full p-space-lg space-y-space-md shadow-2xl animate-in fade-in zoom-in-95 duration-150">
            <div className="flex items-center justify-between border-b border-outline-variant/60 pb-3">
              <div className="flex items-center gap-2">
                <span className="material-symbols-outlined text-secondary text-[20px]">
                  tune
                </span>
                <h3 className="font-headline-sm text-headline-sm text-on-surface">
                  Optical Laser Caliper Calibration
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setShowCaliperModal(false)}
                className="text-outline hover:text-on-surface p-1 rounded"
              >
                <span className="material-symbols-outlined text-[18px]">close</span>
              </button>
            </div>

            <div className="space-y-space-sm text-body-sm text-on-surface-variant">
              <div className="flex items-center justify-between bg-surface-container-lowest p-2.5 rounded font-mono text-[11px]">
                <span className="text-outline">TARGET GANG SET:</span>
                <span className="text-secondary font-bold">
                  {currentGang.name} — {currentGang.saw}
                </span>
              </div>

              <div className="space-y-1.5 font-mono text-[11px]">
                <div className="text-outline uppercase text-[10px]">
                  Multi-Point Bead Diameter Profile (Laser Caliper Array):
                </div>
                <div className="grid grid-cols-5 gap-1.5">
                  {currentGang.samples.map((reading, idx) => (
                    <div
                      key={idx}
                      className="bg-surface-container p-2 rounded text-center border border-outline-variant/30"
                    >
                      <div className="text-outline text-[9px]">PT #{idx + 1}</div>
                      <div className="text-on-surface font-bold tabular-nums">
                        {reading.toFixed(2)}mm
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2 font-mono text-[11px] pt-1">
                <div className="bg-surface-container p-2 rounded">
                  <span className="text-outline text-[10px] block">CUMULATIVE CUT TIME</span>
                  <span className="text-on-surface font-bold">{currentGang.hoursOnBlock}</span>
                </div>
                <div className="bg-surface-container p-2 rounded">
                  <span className="text-outline text-[10px] block">SERVICE PROJECTION</span>
                  <span className="text-tertiary font-bold">{currentGang.retireEstimate}</span>
                </div>
              </div>

              <div className="text-[11px] text-outline leading-relaxed">
                Optical sensor operates at 2,400 Hz scanning beam across 60 wire positions. Zero-offset calibration balances atmospheric dust and slurry splash compensation.
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-outline-variant/60">
              <button
                type="button"
                onClick={() => setShowCaliperModal(false)}
                className="px-3 py-1.5 rounded font-label-sm text-label-sm uppercase bg-surface-container hover:bg-surface-container-high text-on-surface transition-colors"
              >
                Close
              </button>
              <button
                type="button"
                onClick={handleRunCalibration}
                disabled={isCalibrating}
                className="px-3 py-1.5 rounded font-label-sm text-label-sm uppercase bg-secondary text-on-secondary hover:bg-secondary-fixed transition-colors flex items-center gap-1.5 font-semibold"
              >
                <span
                  className={`material-symbols-outlined text-[15px] ${
                    isCalibrating ? "animate-spin" : ""
                  }`}
                >
                  {isCalibrating ? "refresh" : "tune"}
                </span>
                <span>{isCalibrating ? "CALIBRATING..." : "RUN OPTICAL ZERO"}</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

