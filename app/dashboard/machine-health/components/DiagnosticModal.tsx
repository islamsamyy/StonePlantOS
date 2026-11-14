"use client";

import { useState } from "react";
import type { SawId } from "../types";

interface DiagnosticModalProps {
  isOpen: boolean;
  onClose: () => void;
  sawId: SawId;
  assetTag?: string;
  onNotify?: (message: string, icon?: string, isError?: boolean) => void;
}

export default function DiagnosticModal({
  isOpen,
  onClose,
  sawId,
  assetTag = "TENS-CYL-06",
  onNotify,
}: DiagnosticModalProps) {
  const [acknowledged, setAcknowledged] = useState(false);
  const [isCalibrating, setIsCalibrating] = useState(false);

  if (!isOpen) return null;

  const sawNames: Record<SawId, { name: string; model: string; block: string }> = {
    "SAW-01": { name: "Saw #01", model: "DF2000-60W", block: "Bianco Carrara C12 (#BC-889)" },
    "SAW-02": { name: "Saw #02", model: "DF2000-60W", block: "Nero Marquina (#NM-104)" },
    "SAW-03": { name: "Saw #03", model: "GM72-HD", block: "Calacatta Gold (#CG-312)" },
    "SAW-04": { name: "Saw #04", model: "DF1800-48W", block: "Unassigned Standby" },
    "SAW-05": { name: "Saw #05", model: "BM36-V", block: "Crema Marfil (#CM-770)" },
    "SAW-06": { name: "Saw #06", model: "DF2200-72W", block: "Verde Alpi (#VA-204)" },
  };

  const sawInfo = sawNames[sawId] || sawNames["SAW-06"];

  const handleAcknowledge = () => {
    setAcknowledged(true);
    onNotify?.(`Diagnostic alarm for ${sawInfo.name} acknowledged by operator`, "done_all");
  };

  const handleRecalibrateBaseline = () => {
    setIsCalibrating(true);
    setTimeout(() => {
      setIsCalibrating(false);
      onNotify?.(
        `ISO 10816 baseline thresholds and DSP notch filters recalibrated for ${sawInfo.name}`,
        "tune"
      );
    }, 1000);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm animate-in fade-in duration-150 font-mono">
      <div className="bg-surface-container rounded-lg border border-outline-variant/60 shadow-2xl max-w-2xl w-full overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between px-space-lg py-space-md bg-surface-container-low border-b border-outline-variant/40">
          <div className="flex items-center gap-2">
            <span className="material-symbols-outlined text-error text-[22px] animate-pulse">
              troubleshoot
            </span>
            <div>
              <h2 className="font-headline-sm text-headline-sm text-on-surface">
                Deep Diagnostic Inspector &amp; Trip Event Log
              </h2>
              <p className="text-[10px] text-outline">
                HIGH RESOLUTION EDGE DSP · 100 HZ CONTINUOUS TELEMETRY
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-outline hover:text-on-surface transition-colors p-1"
          >
            <span className="material-symbols-outlined text-[18px]">close</span>
          </button>
        </div>

        {/* Content Body */}
        <div className="p-space-lg space-y-space-md text-body-sm max-h-[75vh] overflow-y-auto">
          {/* Target Asset Overview Card */}
          <div className="bg-surface-container-lowest p-3 rounded border border-outline-variant/30 flex items-center justify-between flex-wrap gap-2">
            <div>
              <div className="flex items-center gap-2">
                <span className="font-bold text-secondary text-[14px]">{sawInfo.name}</span>
                <span className="text-outline text-[11px] bg-surface-container px-1.5 py-0.5 rounded">
                  {sawInfo.model}
                </span>
                <span className="text-outline text-[11px]">BLOCK: {sawInfo.block}</span>
              </div>
              <p className="text-[11px] text-on-surface-variant mt-1">
                Monitored Subsystem: <strong className="text-on-surface">{assetTag}</strong> (Gang B Hydraulic Tension &amp; Drive Flywheel Bearing)
              </p>
            </div>
            <div className="text-right">
              <span className="font-label-sm text-[10px] bg-error/15 text-error px-2 py-0.5 rounded font-bold uppercase">
                CRITICAL DEVIATION DETECTED
              </span>
              <span className="block text-[10px] text-outline mt-0.5">ISO 10816 Zone C</span>
            </div>
          </div>

          {/* Trip Event Sequence Timeline */}
          <div className="space-y-1.5">
            <span className="font-label-sm text-[11px] text-outline uppercase tracking-wider block">
              Automated Event Sequence (Trip Log)
            </span>
            <div className="bg-surface-container-lowest p-2.5 rounded border border-outline-variant/20 space-y-2 text-[11px] font-data-metric">
              <div className="flex items-start gap-2 text-error">
                <span className="text-outline shrink-0">02:38:15.120</span>
                <span>
                  Hydraulic tension cylinder B pressure spike: <strong className="font-bold">188 bar (+4.2 kg delta)</strong> vs nominal 164 bar.
                </span>
              </div>
              <div className="flex items-start gap-2 text-[#f5c451]">
                <span className="text-outline shrink-0">02:39:02.440</span>
                <span>
                  Spindle Motor 3 current draw climbed to <strong className="font-bold">158 A (86 kW)</strong> due to wire tension imbalance.
                </span>
              </div>
              <div className="flex items-start gap-2 text-[#f5c451]">
                <span className="text-outline shrink-0">02:39:45.890</span>
                <span>
                  Flywheel vibration reached <strong className="font-bold">0.41 mm/s RMS</strong> (ISO Class II Zone C Warning threshold 0.45).
                </span>
              </div>
              <div className="flex items-start gap-2 text-tertiary">
                <span className="text-outline shrink-0">02:40:01.050</span>
                <span>
                  Edge DSP anti-derail interlock engaged: feed descent slowed from 4.8 mm/min to 3.2 mm/min.
                </span>
              </div>
            </div>
          </div>

          {/* Harmonic FFT Spectrum Breakdown */}
          <div className="space-y-1.5">
            <span className="font-label-sm text-[11px] text-outline uppercase tracking-wider block">
              Harmonic Frequency &amp; Demodulation Spectrum (FFT)
            </span>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 font-data-metric text-[11px]">
              <div className="bg-surface-container-lowest p-2 rounded border border-outline-variant/20">
                <span className="text-outline block text-[9px]">1X PULLEY SPEED</span>
                <span className="text-on-surface font-bold text-[13px]">142.8 Hz</span>
                <span className="text-tertiary block text-[10px] mt-0.5">0.14 mm/s RMS</span>
              </div>
              <div className="bg-surface-container-lowest p-2 rounded border border-outline-variant/20">
                <span className="text-outline block text-[9px]">BPFO (OUTER RACE)</span>
                <span className="text-[#f5c451] font-bold text-[13px]">285.6 Hz</span>
                <span className="text-[#f5c451] block text-[10px] mt-0.5">0.24 mm/s (Peak)</span>
              </div>
              <div className="bg-surface-container-lowest p-2 rounded border border-outline-variant/20">
                <span className="text-outline block text-[9px]">BPFI (INNER RACE)</span>
                <span className="text-on-surface font-bold text-[13px]">412.2 Hz</span>
                <span className="text-tertiary block text-[10px] mt-0.5">0.08 mm/s Normal</span>
              </div>
              <div className="bg-surface-container-lowest p-2 rounded border border-outline-variant/20">
                <span className="text-outline block text-[9px]">DEMODULATION (HFE)</span>
                <span className="text-error font-bold text-[13px]">1.32 gE</span>
                <span className="text-error block text-[10px] mt-0.5">Stage II Wear</span>
              </div>
            </div>
          </div>

          {/* Action Recommendations */}
          <div className="bg-surface-container-high/60 p-3 rounded border border-outline-variant/30 space-y-1">
            <span className="text-secondary font-bold text-[11px] flex items-center gap-1">
              <span className="material-symbols-outlined text-[14px]">lightbulb</span>
              PREDICTIVE MAINTENANCE RECOMMENDATION
            </span>
            <p className="text-[11px] text-on-surface leading-relaxed">
              Recommended action: Dispatch technician to purge hydraulic manifold valve Gang B on {sawInfo.name}, verify cylinder seal integrity, and apply grease replenishment to drive flywheel spherical bearing SKF-23244.
            </p>
          </div>
        </div>

        {/* Footer Actions */}
        <div className="flex items-center justify-between px-space-lg py-space-md bg-surface-container-low border-t border-outline-variant/40">
          <button
            type="button"
            onClick={handleRecalibrateBaseline}
            disabled={isCalibrating}
            className="px-3 py-1.5 rounded bg-surface-container-high hover:bg-surface-bright text-on-surface text-label-sm uppercase flex items-center gap-1.5 transition-colors border border-outline-variant/30"
          >
            <span className={`material-symbols-outlined text-[15px] ${isCalibrating ? "animate-spin" : ""}`}>
              tune
            </span>
            {isCalibrating ? "Recalibrating..." : "Recalibrate Baseline"}
          </button>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleAcknowledge}
              disabled={acknowledged}
              className={`px-3.5 py-1.5 rounded text-label-sm uppercase font-semibold transition-colors flex items-center gap-1.5 ${
                acknowledged
                  ? "bg-tertiary/20 text-tertiary cursor-default"
                  : "bg-surface-container-highest hover:bg-surface-bright text-on-surface"
              }`}
            >
              <span className="material-symbols-outlined text-[15px]">
                {acknowledged ? "check" : "done"}
              </span>
              {acknowledged ? "Alarm Acknowledged" : "Acknowledge"}
            </button>
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-1.5 rounded bg-secondary text-on-secondary hover:bg-secondary-fixed font-bold text-label-sm uppercase transition-colors"
            >
              Close
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
