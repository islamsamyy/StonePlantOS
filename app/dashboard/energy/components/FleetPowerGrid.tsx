"use client";

import { useState } from "react";
import type { SawTelemetryCard, PowerQualityRecord } from "../types";

const INITIAL_SAW_CARDS: SawTelemetryCard[] = [
  {
    id: "SAW-01",
    unit: "SAW #01 DF2000",
    wireSpec: "60 Wires • Diamond 7.3mm",
    status: "RUNNING",
    statusColor: "tertiary",
    activePowerKw: 84.2,
    activePowerColor: "primary",
    currentA: 138.4,
    powerFactorCosPhi: 0.95,
    downfeedMmMin: 3.1,
    downfeedColor: "primary",
    secKwhM2: 21.2,
    statusNote: "Tension OK",
    noteColor: "tertiary",
  },
  {
    id: "SAW-02",
    unit: "SAW #02 DF2000",
    wireSpec: "60 Wires • Standby Trolley",
    status: "IDLE ECO",
    statusColor: "outline",
    activePowerKw: 0.8,
    activePowerColor: "outline",
    currentA: 3.2,
    powerFactorCosPhi: 0.62,
    downfeedMmMin: 0.0,
    downfeedColor: "outline",
    secText: "--",
    statusNote: "Auto Power Save",
    noteColor: "outline",
    isIdle: true,
  },
  {
    id: "SAW-03",
    unit: "SAW #03 GM72",
    wireSpec: "72 Wires • Heavy Gang",
    status: "HEAVY CUT",
    statusColor: "secondary",
    activePowerKw: 94.6,
    activePowerColor: "secondary",
    currentA: 162.1,
    powerFactorCosPhi: 0.94,
    downfeedMmMin: 4.0,
    downfeedColor: "primary",
    secKwhM2: 19.5,
    statusNote: "Tension 310kg",
    noteColor: "tertiary",
  },
  {
    id: "SAW-04",
    unit: "SAW #04 DF1800",
    wireSpec: "48 Wires • Precision Cut",
    status: "EFFICIENT",
    statusColor: "tertiary",
    activePowerKw: 78.4,
    activePowerColor: "primary",
    currentA: 135.0,
    powerFactorCosPhi: 0.93,
    downfeedMmMin: 3.4,
    downfeedColor: "tertiary",
    secKwhM2: 17.1,
    statusNote: "Tension 290kg",
    noteColor: "tertiary",
  },
  {
    id: "SAW-05",
    unit: "SAW #05 BM36",
    wireSpec: "36 Wires • Monoblock Gang",
    status: "MAINT DUE",
    statusColor: "outline",
    activePowerKw: 54.1,
    activePowerColor: "primary",
    currentA: 98.2,
    powerFactorCosPhi: 0.91,
    downfeedMmMin: 2.8,
    downfeedColor: "primary",
    secKwhM2: 16.8,
    statusNote: "Vibration surge",
    noteColor: "outline",
  },
  {
    id: "SAW-06",
    unit: "SAW #06 DF2200",
    wireSpec: "70 Wires • High Tension Gang",
    status: "TENSION ALERT",
    statusColor: "error",
    activePowerKw: 86.8,
    activePowerColor: "error",
    currentA: 152.4,
    powerFactorCosPhi: 0.96,
    downfeedMmMin: 2.4,
    downfeedColor: "error",
    secKwhM2: 25.1,
    statusNote: "Motor Spike +8A",
    noteColor: "error",
    isAlert: true,
  },
];

const INITIAL_LOG_ROWS: PowerQualityRecord[] = [
  {
    id: "log-1",
    sawId: "SAW #01 DF2000",
    sawName: "SAW #01 DF2000",
    dotColor: "tertiary",
    activeCutOp: "OP-2024-8841",
    stoneBlock: "Botticino Cl. • B-402",
    voltL1L2L3: "382.4 / 381.8 / 383.1",
    currentA: 138.4,
    activeKw: 84.2,
    activeKwColor: "primary",
    reactiveKvar: 26.8,
    pfCosPhi: 0.95,
    thdPct: "1.8% / 3.4%",
    consumedKwh: 6840.2,
    secKwhM2: 21.2,
    touSlab: "MID-PEAK",
    actionType: "DIAG",
  },
  {
    id: "log-2",
    sawId: "SAW #03 GM72",
    sawName: "SAW #03 GM72",
    dotColor: "secondary",
    activeCutOp: "OP-2024-8843",
    stoneBlock: "Span. Emperador • B-911",
    voltL1L2L3: "381.9 / 382.0 / 381.4",
    currentA: 162.1,
    activeKw: 94.6,
    activeKwColor: "secondary",
    reactiveKvar: 32.4,
    pfCosPhi: 0.94,
    thdPct: "2.1% / 3.8%",
    consumedKwh: 7420.5,
    secKwhM2: 19.5,
    touSlab: "MID-PEAK",
    actionType: "DIAG",
  },
  {
    id: "log-3",
    sawId: "SAW #04 DF1800",
    sawName: "SAW #04 DF1800",
    dotColor: "tertiary",
    activeCutOp: "OP-2024-8845",
    stoneBlock: "Volax White • B-118",
    voltL1L2L3: "383.0 / 382.5 / 382.9",
    currentA: 135.0,
    activeKw: 78.4,
    activeKwColor: "on-surface",
    reactiveKvar: 28.1,
    pfCosPhi: 0.93,
    thdPct: "1.7% / 3.0%",
    consumedKwh: 5910.8,
    consumedKwhColor: "tertiary",
    secKwhM2: 17.1,
    isSecOptimal: true,
    touSlab: "MID-PEAK",
    actionType: "DIAG",
  },
  {
    id: "log-4",
    sawId: "SAW #05 BM36",
    sawName: "SAW #05 BM36",
    dotColor: "outline",
    activeCutOp: "OP-2024-8848",
    stoneBlock: "Daino Reale • B-720",
    voltL1L2L3: "380.5 / 381.1 / 380.9",
    currentA: 98.2,
    activeKw: 54.1,
    activeKwColor: "on-surface",
    reactiveKvar: 22.5,
    pfCosPhi: 0.91,
    thdPct: "2.8% / 4.6%",
    consumedKwh: 4120.4,
    secKwhM2: 16.8,
    touSlab: "MID-PEAK",
    actionType: "DIAG",
  },
  {
    id: "log-5",
    sawId: "SAW #06 DF2200",
    sawName: "SAW #06 DF2200",
    dotColor: "error",
    pulseDot: true,
    activeCutOp: "OP-2024-8850 (Spike)",
    stoneBlock: "Black Spanish • B-554",
    voltL1L2L3: "380.2 / 379.8 / 381.0",
    currentA: 152.4,
    isCurrentAlert: true,
    activeKw: 86.8,
    activeKwColor: "error",
    reactiveKvar: 24.1,
    pfCosPhi: 0.96,
    thdPct: "3.2% / 5.1%",
    consumedKwh: 7188.1,
    consumedKwhColor: "error",
    secKwhM2: 25.1,
    isSecAlert: true,
    touSlab: "MID-PEAK",
    actionType: "THROTTLE",
    isRowAlert: true,
  },
];

interface FleetPowerGridProps {
  onOpenDiagnostic?: (sawId: string) => void;
  onThrottleSaw?: (sawId: string) => void;
}

export default function FleetPowerGrid({
  onOpenDiagnostic,
  onThrottleSaw,
}: FleetPowerGridProps) {
  const [searchQuery, setSearchQuery] = useState("");
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [saws] = useState<SawTelemetryCard[]>(INITIAL_SAW_CARDS);
  const [logRows, setLogRows] = useState<PowerQualityRecord[]>(INITIAL_LOG_ROWS);

  const handleRefresh = () => {
    setIsRefreshing(true);
    setTimeout(() => {
      setIsRefreshing(false);
    }, 600);
  };

  const filteredLogRows = logRows.filter((row) => {
    const q = searchQuery.toLowerCase().trim();
    if (!q) return true;
    return (
      row.sawId.toLowerCase().includes(q) ||
      row.activeCutOp.toLowerCase().includes(q) ||
      row.stoneBlock.toLowerCase().includes(q)
    );
  });

  return (
    <div className="space-y-space-md">
      {/* 3. 6-Saw Electrical Telemetry Grid (Multi-Wire Gang Cutters) */}
      <div className="space-y-space-xs">
        <div className="flex flex-wrap items-center justify-between px-1 gap-2">
          <div className="flex items-center gap-2">
            <span className="material-symbols-outlined text-[18px] text-secondary">
              grid_view
            </span>
            <span className="font-headline-sm text-headline-sm text-on-surface">
              Multi-Wire Saw Units Telemetry Matrix
            </span>
            <span className="font-label-sm text-[10px] text-outline font-data-metric uppercase">
              (6 ONLINE STATIONS)
            </span>
          </div>
          <div className="flex items-center gap-3 text-[11px] font-data-metric text-outline">
            <span>
              Capacitor Compensation: <strong className="text-tertiary">ACTIVE</strong>
            </span>
            <span>
              Motor Voltage: <strong className="text-on-surface">382.4 V Balanced</strong>
            </span>
          </div>
        </div>

        {/* 6-Card Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-6 gap-gutter">
          {saws.map((saw) => {
            const isOpacityReduced = saw.isIdle;
            const borderClass = saw.isAlert
              ? "border-error/50 hover:border-error"
              : "border-outline-variant hover:border-secondary";

            const statusBadgeClass =
              saw.statusColor === "tertiary"
                ? "bg-tertiary/10 text-tertiary border-tertiary/30"
                : saw.statusColor === "secondary"
                ? "bg-secondary/15 text-secondary border-secondary/40"
                : saw.statusColor === "error"
                ? "bg-error/15 text-error border-error/30 animate-pulse"
                : "bg-surface-variant text-outline border-outline-variant";

            const unitTitleClass = saw.isAlert
              ? "text-error"
              : saw.isIdle
              ? "text-on-surface"
              : "text-primary";

            const powerValClass =
              saw.activePowerColor === "secondary"
                ? "text-secondary"
                : saw.activePowerColor === "error"
                ? "text-error"
                : saw.activePowerColor === "outline"
                ? "text-outline"
                : "text-on-surface";

            const downfeedValClass =
              saw.downfeedColor === "error"
                ? "text-error"
                : saw.downfeedColor === "outline"
                ? "text-outline"
                : saw.downfeedColor === "tertiary"
                ? "text-tertiary"
                : "text-primary";

            const secValClass = saw.isAlert
              ? "text-error font-bold"
              : saw.id === "SAW-04"
              ? "text-tertiary"
              : saw.isIdle
              ? "text-outline"
              : "text-on-surface";

            const noteValClass =
              saw.noteColor === "error"
                ? "text-error font-semibold"
                : saw.noteColor === "tertiary"
                ? "text-tertiary font-semibold"
                : "text-outline";

            return (
              <div
                key={saw.id}
                className={`bg-surface-container border transition-all rounded p-space-sm flex flex-col justify-between ${borderClass} ${
                  isOpacityReduced ? "opacity-80" : ""
                }`}
              >
                <div className="flex items-start justify-between border-b border-surface-variant pb-2">
                  <div>
                    <div className={`font-headline-sm text-[14px] font-semibold ${unitTitleClass}`}>
                      {saw.unit}
                    </div>
                    <div className="font-label-sm text-[10px] text-outline font-data-metric truncate">
                      {saw.wireSpec}
                    </div>
                  </div>
                  <span
                    className={`px-1.5 py-0.5 rounded text-[9px] font-label-sm font-bold border shrink-0 ${statusBadgeClass}`}
                  >
                    {saw.status}
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-2 my-2.5 font-data-metric">
                  <div className="bg-surface-container-lowest p-1.5 rounded">
                    <span className="font-label-sm text-[9px] text-outline block">
                      ACTIVE POWER
                    </span>
                    <span className={`text-[15px] font-bold tabular-nums ${powerValClass}`}>
                      {saw.activePowerKw.toFixed(1)}{" "}
                      <span className="text-[10px] text-outline font-normal">kW</span>
                    </span>
                  </div>

                  <div className="bg-surface-container-lowest p-1.5 rounded">
                    <span className="font-label-sm text-[9px] text-outline block">
                      CURRENT (I)
                    </span>
                    <span className="text-[15px] font-bold text-on-surface tabular-nums">
                      {saw.currentA.toFixed(1)}{" "}
                      <span className="text-[10px] text-outline font-normal">A</span>
                    </span>
                  </div>

                  <div className="bg-surface-container-lowest p-1.5 rounded">
                    <span className="font-label-sm text-[9px] text-outline block">
                      POWER FACTOR
                    </span>
                    <span className="text-[14px] font-semibold text-tertiary tabular-nums">
                      {saw.powerFactorCosPhi.toFixed(2)} cosφ
                    </span>
                  </div>

                  <div className="bg-surface-container-lowest p-1.5 rounded">
                    <span className="font-label-sm text-[9px] text-outline block">
                      DOWNFEED
                    </span>
                    <span className={`text-[14px] font-semibold tabular-nums ${downfeedValClass}`}>
                      {saw.downfeedMmMin.toFixed(1)} mm/min
                    </span>
                  </div>
                </div>

                <div className="border-t border-surface-variant pt-2 flex items-center justify-between text-[11px] font-data-metric">
                  <span className="text-outline">
                    SEC:{" "}
                    <strong className={secValClass}>
                      {saw.secText ? saw.secText : `${saw.secKwhM2?.toFixed(1)} kWh/m²`}
                    </strong>
                  </span>
                  <span className={noteValClass}>{saw.statusNote}</span>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* 4. High-Density Power Quality, Harmonics & Shift Log Ledger Table */}
      <div className="bg-surface-container border border-outline-variant rounded overflow-hidden">
        {/* Table Controls Bar */}
        <div className="p-space-sm bg-surface-container-low border-b border-outline-variant flex flex-wrap items-center justify-between gap-space-sm">
          <div className="flex items-center gap-space-sm">
            <span className="font-headline-sm text-[14px] text-on-surface font-semibold">
              Power Quality, Harmonics &amp; Shift Energy Log
            </span>
            <span className="px-2 py-0.5 rounded text-[10px] font-label-sm font-data-metric bg-surface-container-high text-outline">
              CLASS 0.2S ACCURACY
            </span>
          </div>

          <div className="flex items-center gap-2">
            <div className="relative w-48">
              <span className="material-symbols-outlined absolute left-2 top-1/2 -translate-y-1/2 text-outline text-[14px]">
                search
              </span>
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Filter Saw or Op ID..."
                className="w-full h-7 pl-7 pr-2 rounded bg-surface-container-lowest border border-outline-variant text-on-surface font-body-sm text-[11px] placeholder:text-outline focus:outline-none focus:border-secondary"
              />
            </div>
            <button
              type="button"
              className="h-7 px-2 bg-surface-container border border-outline-variant rounded font-label-sm text-[10px] uppercase text-on-surface flex items-center gap-1 hover:border-secondary transition-colors"
            >
              <span className="material-symbols-outlined text-[13px]">view_column</span>
              <span>Columns</span>
            </button>
            <button
              type="button"
              onClick={handleRefresh}
              className={`h-7 px-2.5 bg-surface-container border border-outline-variant rounded font-label-sm text-[10px] uppercase text-primary flex items-center gap-1 hover:border-primary transition-colors ${
                isRefreshing ? "opacity-60" : ""
              }`}
            >
              <span
                className={`material-symbols-outlined text-[13px] ${
                  isRefreshing ? "animate-spin" : ""
                }`}
              >
                refresh
              </span>
              <span>0.5s Poll</span>
            </button>
          </div>
        </div>

        {/* Data Table */}
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-surface-container-lowest/90 border-b border-outline-variant text-[11px] font-label-sm uppercase tracking-wider text-outline select-none">
                <th className="py-2.5 px-3">SAW ID</th>
                <th className="py-2.5 px-3">ACTIVE CUT OP</th>
                <th className="py-2.5 px-3 text-right">VOLT L1-L2-L3 (V)</th>
                <th className="py-2.5 px-3 text-right">CURRENT (A)</th>
                <th className="py-2.5 px-3 text-right">ACTIVE (kW)</th>
                <th className="py-2.5 px-3 text-right">REACTIVE (kVAR)</th>
                <th className="py-2.5 px-3 text-right">PF (cos φ)</th>
                <th className="py-2.5 px-3 text-right">THD (V/I %)</th>
                <th className="py-2.5 px-3 text-right">CONSUMED (kWh)</th>
                <th className="py-2.5 px-3 text-right">SEC (kWh/m²)</th>
                <th className="py-2.5 px-3">TOU SLAB</th>
                <th className="py-2.5 px-3 text-center">ACTION</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-surface-variant font-data-table text-[12px] text-on-surface">
              {filteredLogRows.map((row) => {
                const isAlertRow = row.isRowAlert;
                const trClass = isAlertRow
                  ? "hover:bg-surface-container-high/60 transition-colors bg-error/5"
                  : "hover:bg-surface-container-high/60 transition-colors";

                const dotColorClass =
                  row.dotColor === "tertiary"
                    ? "bg-tertiary"
                    : row.dotColor === "secondary"
                    ? "bg-secondary"
                    : row.dotColor === "error"
                    ? "bg-error"
                    : "bg-outline";

                const sawTextClass = isAlertRow
                  ? "text-error"
                  : row.dotColor === "outline"
                  ? "text-on-surface"
                  : "text-primary";

                const activeKwClass =
                  row.activeKwColor === "secondary"
                    ? "text-secondary"
                    : row.activeKwColor === "error"
                    ? "text-error"
                    : row.activeKwColor === "primary"
                    ? "text-primary"
                    : "text-on-surface";

                const consumedKwhClass =
                  row.consumedKwhColor === "error"
                    ? "text-error"
                    : row.consumedKwhColor === "tertiary"
                    ? "text-tertiary"
                    : "text-on-surface";

                const secClass = isAlertRow
                  ? "text-error font-bold"
                  : row.isSecOptimal
                  ? "text-tertiary font-bold"
                  : "text-on-surface";

                return (
                  <tr key={row.id} className={trClass}>
                    <td className={`py-2.5 px-3 font-semibold flex items-center gap-1.5 ${sawTextClass}`}>
                      <span
                        className={`w-1.5 h-1.5 rounded-full ${dotColorClass} ${
                          row.pulseDot ? "animate-pulse" : ""
                        }`}
                      />
                      <span>{row.sawName}</span>
                    </td>

                    <td className="py-2.5 px-3">
                      <div
                        className={`font-body-sm text-[12px] ${
                          isAlertRow ? "text-error font-semibold" : "text-on-surface"
                        }`}
                      >
                        {row.activeCutOp}
                      </div>
                      <div
                        className={`text-[10px] font-data-metric truncate ${
                          isAlertRow ? "text-error/80" : "text-outline"
                        }`}
                      >
                        {row.stoneBlock}
                      </div>
                    </td>

                    <td className="py-2.5 px-3 text-right font-data-metric text-on-surface-variant tabular-nums">
                      {row.voltL1L2L3}
                    </td>

                    <td
                      className={`py-2.5 px-3 text-right font-data-metric tabular-nums ${
                        row.isCurrentAlert ? "font-bold text-error" : "font-semibold text-on-surface"
                      }`}
                    >
                      {row.currentA.toFixed(1)} A
                    </td>

                    <td
                      className={`py-2.5 px-3 text-right font-data-metric font-bold tabular-nums ${activeKwClass}`}
                    >
                      {row.activeKw.toFixed(1)} kW
                    </td>

                    <td className="py-2.5 px-3 text-right font-data-metric text-outline tabular-nums">
                      {row.reactiveKvar.toFixed(1)} kVAR
                    </td>

                    <td
                      className={`py-2.5 px-3 text-right font-data-metric font-semibold tabular-nums ${
                        row.pfCosPhi < 0.92 ? "text-on-surface-variant" : "text-tertiary"
                      }`}
                    >
                      {row.pfCosPhi.toFixed(2)}
                    </td>

                    <td className="py-2.5 px-3 text-right font-data-metric text-outline tabular-nums">
                      {row.thdPct}
                    </td>

                    <td
                      className={`py-2.5 px-3 text-right font-data-metric font-semibold tabular-nums ${consumedKwhClass}`}
                    >
                      {row.consumedKwh.toLocaleString("en-US", { minimumFractionDigits: 1, maximumFractionDigits: 1 })}
                    </td>

                    <td
                      className={`py-2.5 px-3 text-right font-data-metric tabular-nums ${secClass}`}
                    >
                      {row.secKwhM2.toFixed(1)}
                    </td>

                    <td className="py-2.5 px-3">
                      <span className="px-1.5 py-0.5 rounded text-[10px] font-label-sm font-semibold bg-primary/10 text-primary border border-primary/20">
                        {row.touSlab}
                      </span>
                    </td>

                    <td className="py-2.5 px-3 text-center">
                      {row.actionType === "THROTTLE" ? (
                        <button
                          type="button"
                          onClick={() => onThrottleSaw?.(row.sawName)}
                          className="px-2 py-1 bg-error/20 hover:bg-error/30 text-error border border-error/30 rounded transition-colors text-[11px] font-label-sm uppercase font-bold"
                        >
                          THROTTLE
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => onOpenDiagnostic?.(row.sawName)}
                          className="px-2 py-1 bg-surface-container-highest hover:bg-surface-bright rounded text-outline hover:text-primary transition-colors text-[11px] font-label-sm uppercase"
                        >
                          DIAG
                        </button>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        {/* Ledger Pagination Footer */}
        <div className="p-space-sm bg-surface-container-low border-t border-outline-variant flex flex-wrap items-center justify-between text-[11px] font-data-metric text-outline gap-2">
          <div className="flex items-center gap-4 flex-wrap">
            <span>
              Active Submetering Channels: <strong className="text-on-surface">12 CT Nodes</strong>
            </span>
            <span>
              Sampling Interval: <strong className="text-secondary">500 ms</strong>
            </span>
            <span>
              Capacitor Compensation Total: <strong className="text-tertiary">250 kVAR</strong>
            </span>
          </div>

          <div className="flex items-center gap-2">
            <span>Showing {filteredLogRows.length} of 6 active saws</span>
            <div className="flex items-center gap-1">
              <button
                type="button"
                className="w-6 h-6 rounded bg-surface-container border border-outline-variant flex items-center justify-center hover:text-on-surface disabled:opacity-40 transition-colors"
                disabled
              >
                <span className="material-symbols-outlined text-[14px]">chevron_left</span>
              </button>
              <span className="px-2 text-on-surface font-semibold">1</span>
              <button
                type="button"
                className="w-6 h-6 rounded bg-surface-container border border-outline-variant flex items-center justify-center hover:text-on-surface disabled:opacity-40 transition-colors"
                disabled
              >
                <span className="material-symbols-outlined text-[14px]">chevron_right</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
