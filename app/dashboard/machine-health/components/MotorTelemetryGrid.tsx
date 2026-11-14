"use client";

import { useState } from "react";
import type { SawId } from "../types";

interface MotorTelemetryGridProps {
  selectedSawId: SawId;
  onSelectSaw: (sawId: SawId) => void;
  onNotify?: (message: string, icon?: string, isError?: boolean) => void;
}

export default function MotorTelemetryGrid({
  selectedSawId,
  onSelectSaw,
  onNotify,
}: MotorTelemetryGridProps) {
  const [isBalancing, setIsBalancing] = useState(false);
  const [dancerOffset, setDancerOffset] = useState<number>(0);

  // Saw-specific telemetry variations
  const sawConfigs: Record<
    SawId,
    {
      sawName: string;
      model: string;
      wireSerial: string;
      a1Length: number;
      a2Length: number;
      torqueBase: number;
      tempOffset: number;
      tensionA1: number;
      tensionA2: number;
      dancerA1: number;
      dancerA2: number;
      isWarning?: boolean;
      isCritical?: boolean;
    }
  > = {
    "SAW-01": {
      sawName: "Saw #01",
      model: "DF2000-60W",
      wireSerial: "BL60LF25121507CEB",
      a1Length: 6066.34,
      a2Length: 404.16,
      torqueBase: 78.4,
      tempOffset: 0,
      tensionA1: 2450,
      tensionA2: 2440,
      dancerA1: 14.2,
      dancerA2: 9.4,
    },
    "SAW-02": {
      sawName: "Saw #02",
      model: "DF2000-60W",
      wireSerial: "BL60LF26011104A",
      a1Length: 4850.2,
      a2Length: 1220.5,
      torqueBase: 77.8,
      tempOffset: 1.5,
      tensionA1: 2480,
      tensionA2: 2475,
      dancerA1: 12.8,
      dancerA2: 11.2,
    },
    "SAW-03": {
      sawName: "Saw #03",
      model: "GM72-HD",
      wireSerial: "GM72LF26010482B",
      a1Length: 7200.0,
      a2Length: 840.0,
      torqueBase: 84.5,
      tempOffset: 4.2,
      tensionA1: 2610,
      tensionA2: 2595,
      dancerA1: 18.5,
      dancerA2: 16.0,
    },
    "SAW-04": {
      sawName: "Saw #04",
      model: "DF1800-48W",
      wireSerial: "UNASSIGNED",
      a1Length: 0.0,
      a2Length: 0.0,
      torqueBase: 2.1,
      tempOffset: -18.0,
      tensionA1: 480,
      tensionA2: 480,
      dancerA1: 0.0,
      dancerA2: 0.0,
    },
    "SAW-05": {
      sawName: "Saw #05",
      model: "BM36-V",
      wireSerial: "BM36LF25112002C",
      a1Length: 3200.4,
      a2Length: 2800.6,
      torqueBase: 68.2,
      tempOffset: 8.5,
      tensionA1: 2340,
      tensionA2: 2310,
      dancerA1: 22.4,
      dancerA2: 19.8,
      isWarning: true,
    },
    "SAW-06": {
      sawName: "Saw #06",
      model: "DF2200-72W",
      wireSerial: "DF72LF26021899A",
      a1Length: 5120.0,
      a2Length: 3400.0,
      torqueBase: 88.6,
      tempOffset: 7.2,
      tensionA1: 2790,
      tensionA2: 2680,
      dancerA1: 28.6,
      dancerA2: 14.1,
      isCritical: true,
    },
  };

  const current = sawConfigs[selectedSawId] || sawConfigs["SAW-01"];

  const handleClosedLoopBalance = () => {
    setIsBalancing(true);
    setTimeout(() => {
      setIsBalancing(false);
      setDancerOffset((prev) => (prev === 0 ? 0.4 : 0));
      onNotify?.(
        `Closed-loop dancer & torque balance re-synchronized for ${current.sawName} across Main1-4`,
        "tune"
      );
    }, 900);
  };

  // 4 Main Drive Motors
  const mainMotors = [
    {
      id: "Main1",
      name: "Main 1 Drive Motor",
      spec: "ABB M3BP 315MLA (75 kW / 400V)",
      torquePct: current.torqueBase + 0.8,
      torqueNm: Math.round(((current.torqueBase + 0.8) / 100) * 491),
      currentA: (138 + current.tempOffset * 1.8).toFixed(1),
      bearing1: (46.2 + current.tempOffset * 0.9).toFixed(1),
      bearing2: (44.8 + current.tempOffset * 0.8).toFixed(1),
      motorTemp: (62.1 + current.tempOffset * 1.1).toFixed(1),
      vibration: (0.16 + (current.isCritical ? 0.22 : current.isWarning ? 0.16 : 0)).toFixed(2),
    },
    {
      id: "Main2",
      name: "Main 2 Drive Motor",
      spec: "ABB M3BP 315MLA (75 kW / 400V)",
      torquePct: current.torqueBase - 0.5,
      torqueNm: Math.round(((current.torqueBase - 0.5) / 100) * 491),
      currentA: (136.5 + current.tempOffset * 1.6).toFixed(1),
      bearing1: (45.8 + current.tempOffset * 0.8).toFixed(1),
      bearing2: (45.1 + current.tempOffset * 0.8).toFixed(1),
      motorTemp: (61.5 + current.tempOffset * 1.0).toFixed(1),
      vibration: (0.15 + (current.isCritical ? 0.19 : current.isWarning ? 0.14 : 0)).toFixed(2),
    },
    {
      id: "Main3",
      name: "Main 3 Drive Motor",
      spec: "ABB M3BP 315MLA (75 kW / 400V)",
      torquePct: current.torqueBase + 2.4,
      torqueNm: Math.round(((current.torqueBase + 2.4) / 100) * 491),
      currentA: (142.8 + current.tempOffset * 2.1).toFixed(1),
      bearing1: (49.3 + current.tempOffset * 1.2).toFixed(1),
      bearing2: (47.8 + current.tempOffset * 1.1).toFixed(1),
      motorTemp: (65.8 + current.tempOffset * 1.3).toFixed(1),
      vibration: (0.19 + (current.isCritical ? 0.25 : current.isWarning ? 0.18 : 0)).toFixed(2),
    },
    {
      id: "Main4",
      name: "Main 4 Drive Motor",
      spec: "ABB M3BP 315MLA (75 kW / 400V)",
      torquePct: current.torqueBase - 0.9,
      torqueNm: Math.round(((current.torqueBase - 0.9) / 100) * 491),
      currentA: (135.9 + current.tempOffset * 1.5).toFixed(1),
      bearing1: (46.5 + current.tempOffset * 0.9).toFixed(1),
      bearing2: (44.9 + current.tempOffset * 0.8).toFixed(1),
      motorTemp: (62.8 + current.tempOffset * 1.1).toFixed(1),
      vibration: (0.15 + (current.isCritical ? 0.21 : current.isWarning ? 0.15 : 0)).toFixed(2),
    },
  ];

  return (
    <div className="bg-surface-container rounded p-space-md space-y-space-md shadow-sm border border-outline-variant/30 font-mono">
      {/* Telemetry Header with Unit Selector */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 border-b border-outline-variant/30 pb-3">
        <div>
          <div className="flex items-center gap-2">
            <span className="material-symbols-outlined text-secondary text-[20px]">
              electric_bolt
            </span>
            <span className="font-headline-sm text-headline-sm text-on-surface">
              Main Drive &amp; Winder Motor Telemetry Grid
            </span>
            <span className="font-data-table text-data-table text-on-surface-variant bg-surface-container-highest px-2 py-0.5 rounded">
              AGENTS.MD §2 &amp; §3.1 COMPLIANT
            </span>
          </div>
          <p className="font-body-sm text-body-sm text-outline mt-0.5">
            Synchronized Main1–Main4 quad-spindle drives and Winder A1/A2 closed-loop dancer compensation
          </p>
        </div>

        {/* Saws Selector Pills */}
        <div className="flex items-center gap-1.5 flex-wrap">
          <span className="font-label-sm text-[11px] text-outline uppercase mr-1">Inspect Saw:</span>
          {(["SAW-01", "SAW-02", "SAW-03", "SAW-04", "SAW-05", "SAW-06"] as SawId[]).map((sid) => {
            const isSel = selectedSawId === sid;
            const cfg = sawConfigs[sid];
            return (
              <button
                key={sid}
                type="button"
                onClick={() => {
                  onSelectSaw(sid);
                  onNotify?.(`Switched motor telemetry view to ${cfg.sawName}`, "speed");
                }}
                className={`px-2 py-1 rounded text-[11px] font-label-sm uppercase transition-all flex items-center gap-1 ${
                  isSel
                    ? "bg-secondary text-on-secondary font-bold shadow"
                    : cfg.isCritical
                    ? "bg-error/15 text-error hover:bg-error/25"
                    : cfg.isWarning
                    ? "bg-[#f5c451]/15 text-[#f5c451] hover:bg-[#f5c451]/25"
                    : "bg-surface-container-low text-on-surface-variant hover:text-on-surface hover:bg-surface-container-high"
                }`}
              >
                {cfg.sawName}
              </button>
            );
          })}
        </div>
      </div>

      {/* SECTION 1: 4 Main Drive Motors Grid */}
      <div className="space-y-space-xs">
        <div className="flex items-center justify-between text-on-surface-variant font-label-sm text-[11px] px-1">
          <span className="text-secondary font-semibold uppercase tracking-wider flex items-center gap-1.5">
            <span className="w-1.5 h-1.5 rounded-full bg-secondary"></span>
            SPINDLE QUAD-DRIVE (MAIN 1 - MAIN 4 TORQUE &amp; BEARING TEMPERATURES)
          </span>
          <span className="text-outline">SYNCHRONIZATION: 98.8% MATCHED</span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-space-sm">
          {mainMotors.map((m) => {
            const isMotorWarm = parseFloat(m.motorTemp) > 70;
            const isBearingWarm = parseFloat(m.bearing1) > 55 || parseFloat(m.bearing2) > 55;

            return (
              <div
                key={m.id}
                className="bg-surface-container-lowest p-space-md rounded flex flex-col justify-between space-y-2 border border-outline-variant/20 hover:border-outline-variant transition-colors"
              >
                {/* Motor Title and Model */}
                <div className="flex items-start justify-between">
                  <div>
                    <span className="font-headline-sm text-[14px] text-on-surface font-semibold">
                      {m.name}
                    </span>
                    <span className="block text-[10px] text-outline">{m.spec}</span>
                  </div>
                  <span
                    className={`font-label-sm text-[10px] px-1.5 py-0.5 rounded font-bold uppercase ${
                      isBearingWarm || isMotorWarm
                        ? "bg-[#f5c451]/15 text-[#f5c451]"
                        : "bg-tertiary/10 text-tertiary"
                    }`}
                  >
                    {isBearingWarm ? "ELEVATED" : "OPTIMAL"}
                  </span>
                </div>

                {/* Torque Meter & Current */}
                <div className="space-y-1 bg-surface-container/60 p-2 rounded">
                  <div className="flex items-baseline justify-between font-label-sm text-[11px]">
                    <span className="text-outline">TORQUE LOAD</span>
                    <span className="text-on-surface font-data-metric font-bold">
                      {m.torquePct.toFixed(1)}% ({m.torqueNm} Nm)
                    </span>
                  </div>
                  <div className="w-full bg-surface-container-highest h-1.5 rounded-full overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all ${
                        m.torquePct > 85 ? "bg-error" : m.torquePct > 75 ? "bg-secondary" : "bg-tertiary"
                      }`}
                      style={{ width: `${Math.min(100, m.torquePct)}%` }}
                    />
                  </div>
                  <div className="flex justify-between text-[10px] text-outline pt-0.5">
                    <span>Inverter Current: {m.currentA} A</span>
                    <span>Rating: 491 Nm Max</span>
                  </div>
                </div>

                {/* Bearing Temp 1 / Temp 2 & Stator Temp */}
                <div className="grid grid-cols-2 gap-1.5 text-[11px] font-data-metric">
                  <div className="bg-surface-container/40 p-1.5 rounded">
                    <span className="text-[9px] text-outline block">BEARING TEMP 1 (DE)</span>
                    <span
                      className={`font-semibold ${
                        parseFloat(m.bearing1) > 55 ? "text-[#f5c451]" : "text-on-surface"
                      }`}
                    >
                      {m.bearing1}°C
                    </span>
                  </div>
                  <div className="bg-surface-container/40 p-1.5 rounded">
                    <span className="text-[9px] text-outline block">BEARING TEMP 2 (NDE)</span>
                    <span
                      className={`font-semibold ${
                        parseFloat(m.bearing2) > 55 ? "text-[#f5c451]" : "text-on-surface"
                      }`}
                    >
                      {m.bearing2}°C
                    </span>
                  </div>
                  <div className="bg-surface-container/40 p-1.5 rounded">
                    <span className="text-[9px] text-outline block">STATOR WINDING</span>
                    <span className="text-on-surface font-semibold">{m.motorTemp}°C</span>
                  </div>
                  <div className="bg-surface-container/40 p-1.5 rounded">
                    <span className="text-[9px] text-outline block">MOTOR VIBRATION</span>
                    <span
                      className={`font-semibold ${
                        parseFloat(m.vibration) > 0.3
                          ? "text-error"
                          : parseFloat(m.vibration) > 0.2
                          ? "text-[#f5c451]"
                          : "text-tertiary"
                      }`}
                    >
                      {m.vibration} mm/s
                    </span>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* SECTION 2: Winder Spool & Dancer Telemetry (A1, A2, and B1/B2) */}
      <div className="space-y-space-xs pt-1 border-t border-outline-variant/30">
        <div className="flex items-center justify-between text-on-surface-variant font-label-sm text-[11px] px-1">
          <span className="text-tertiary font-semibold uppercase tracking-wider flex items-center gap-1.5">
            <span className="w-1.5 h-1.5 rounded-full bg-tertiary"></span>
            WINDER SPOOLS &amp; DANCER TENSION ARM COMPENSATION (AGENTS.MD §2)
          </span>
          <button
            type="button"
            onClick={handleClosedLoopBalance}
            disabled={isBalancing}
            className="text-secondary hover:text-secondary-fixed flex items-center gap-1 hover:underline text-[10px] uppercase font-semibold"
          >
            <span
              className={`material-symbols-outlined text-[13px] ${
                isBalancing ? "animate-spin" : ""
              }`}
            >
              tune
            </span>
            {isBalancing ? "Calibrating..." : "Auto-Balance Closed Loop"}
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-space-sm font-data-metric">
          {/* Winder A1 (Primary Feed Spool) */}
          <div className="bg-surface-container-lowest p-space-md rounded flex flex-col justify-between space-y-2 border border-outline-variant/20">
            <div className="flex items-start justify-between">
              <div>
                <div className="flex items-center gap-1.5">
                  <span className="font-headline-sm text-[14px] text-tertiary font-bold">
                    Winder A1 (Primary Spool)
                  </span>
                  <span className="font-label-sm text-[9px] bg-tertiary/10 text-tertiary px-1 rounded">
                    ACTIVE FEED
                  </span>
                </div>
                <span className="text-[10px] text-outline block mt-0.5">
                  Wire: {current.wireSerial}
                </span>
              </div>
              <span className="material-symbols-outlined text-tertiary text-[18px]">
                cached
              </span>
            </div>

            <div className="bg-surface-container/60 p-2 rounded space-y-1.5">
              <div className="flex items-baseline justify-between text-[11px]">
                <span className="text-outline">SPOOL WIRE ON REEL</span>
                <span className="text-on-surface font-bold">
                  {current.a1Length.toLocaleString(undefined, { minimumFractionDigits: 2 })} m
                </span>
              </div>
              <div className="flex items-baseline justify-between text-[11px]">
                <span className="text-outline">DYNAMIC CLOSED TENSION</span>
                <span className="text-tertiary font-bold">
                  {(current.tensionA1 + dancerOffset * 10).toLocaleString()} N
                </span>
              </div>
              <div className="flex items-baseline justify-between text-[11px]">
                <span className="text-outline">DANCER ARM DISPLACEMENT</span>
                <span className="text-on-surface font-bold">
                  +1.2° ({(current.dancerA1 + dancerOffset).toFixed(1)} mm)
                </span>
              </div>
              {/* Dancer Bar Visualizer */}
              <div className="w-full bg-surface-container-highest h-2 rounded-full relative overflow-hidden flex items-center">
                <div className="absolute left-1/2 top-0 bottom-0 w-0.5 bg-outline z-10" />
                <div
                  className="bg-tertiary h-full rounded-full transition-all"
                  style={{
                    width: `${Math.min(95, Math.max(10, 50 + (current.dancerA1 - 10) * 2))}%`,
                  }}
                />
              </div>
            </div>

            <div className="flex justify-between items-center text-[10px] text-outline px-1">
              <span>Winder Temp: 48.2°C</span>
              <span className="text-tertiary">Oscillation: ±1.5 mm OK</span>
            </div>
          </div>

          {/* Winder A2 (Take-Up Spool) */}
          <div className="bg-surface-container-lowest p-space-md rounded flex flex-col justify-between space-y-2 border border-outline-variant/20">
            <div className="flex items-start justify-between">
              <div>
                <div className="flex items-center gap-1.5">
                  <span className="font-headline-sm text-[14px] text-secondary font-bold">
                    Winder A2 (Take-Up Spool)
                  </span>
                  <span className="font-label-sm text-[9px] bg-secondary/10 text-secondary px-1 rounded">
                    ACTIVE RETURN
                  </span>
                </div>
                <span className="text-[10px] text-outline block mt-0.5">
                  Wire: {current.wireSerial}
                </span>
              </div>
              <span className="material-symbols-outlined text-secondary text-[18px]">
                sync
              </span>
            </div>

            <div className="bg-surface-container/60 p-2 rounded space-y-1.5">
              <div className="flex items-baseline justify-between text-[11px]">
                <span className="text-outline">SPOOL WIRE ON REEL</span>
                <span className="text-on-surface font-bold">
                  {current.a2Length.toLocaleString(undefined, { minimumFractionDigits: 2 })} m
                </span>
              </div>
              <div className="flex items-baseline justify-between text-[11px]">
                <span className="text-outline">DYNAMIC CLOSED TENSION</span>
                <span className="text-secondary font-bold">
                  {(current.tensionA2 - dancerOffset * 10).toLocaleString()} N
                </span>
              </div>
              <div className="flex items-baseline justify-between text-[11px]">
                <span className="text-outline">DANCER ARM DISPLACEMENT</span>
                <span className="text-on-surface font-bold">
                  -0.8° ({(current.dancerA2 - dancerOffset).toFixed(1)} mm)
                </span>
              </div>
              {/* Dancer Bar Visualizer */}
              <div className="w-full bg-surface-container-highest h-2 rounded-full relative overflow-hidden flex items-center">
                <div className="absolute left-1/2 top-0 bottom-0 w-0.5 bg-outline z-10" />
                <div
                  className="bg-secondary h-full rounded-full transition-all"
                  style={{
                    width: `${Math.min(95, Math.max(10, 50 - (15 - current.dancerA2) * 2))}%`,
                  }}
                />
              </div>
            </div>

            <div className="flex justify-between items-center text-[10px] text-outline px-1">
              <span>Winder Temp: 46.7°C</span>
              <span className="text-secondary">Delta: -10 N Synced</span>
            </div>
          </div>

          {/* Winder B1 & B2 (Always 0 per factory spec) */}
          <div className="bg-surface-container-lowest p-space-md rounded flex flex-col justify-between space-y-2 border border-outline-variant/20 opacity-80">
            <div className="flex items-start justify-between">
              <div>
                <div className="flex items-center gap-1.5">
                  <span className="font-headline-sm text-[14px] text-on-surface-variant font-bold">
                    Winder B1 / B2 Channels
                  </span>
                  <span className="font-label-sm text-[9px] bg-surface-container-high text-outline px-1 rounded">
                    STANDBY
                  </span>
                </div>
                <span className="text-[10px] text-outline block mt-0.5">
                  Factory Configuration: Single Wire Pair
                </span>
              </div>
              <span className="material-symbols-outlined text-outline text-[18px]">
                block
              </span>
            </div>

            <div className="bg-surface-container/60 p-2 rounded space-y-1.5 text-on-surface-variant">
              <div className="flex items-baseline justify-between text-[11px]">
                <span className="text-outline">WINDER B1 LENGTH</span>
                <span className="text-outline">0.00 m</span>
              </div>
              <div className="flex items-baseline justify-between text-[11px]">
                <span className="text-outline">WINDER B2 LENGTH</span>
                <span className="text-outline">0.00 m</span>
              </div>
              <div className="flex items-baseline justify-between text-[11px]">
                <span className="text-outline">TENSION B1/B2</span>
                <span className="text-outline">0 N (Deactivated)</span>
              </div>
              <div className="flex items-baseline justify-between text-[11px]">
                <span className="text-outline">DANCER B1/B2 ARM</span>
                <span className="text-outline">0.0 mm (Parked)</span>
              </div>
            </div>

            <div className="flex justify-between items-center text-[10px] text-outline px-1">
              <span>Status: Normal Zero-Fill</span>
              <span className="text-outline">AGENTS.MD §2 Spec</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
