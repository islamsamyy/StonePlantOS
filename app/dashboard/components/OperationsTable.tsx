"use client";

import { useState } from "react";
import Link from "next/link";

export interface OperationRow {
  id: string;
  opNumber: string;
  status: "COMPLETED" | "RUNNING" | "TENSION FLT";
  machineName: string;
  machineDetail: string;
  stoneName: string;
  hardness: number;
  blockId: string;
  dimensions: string;
  wireSerial: string;
  plannedTime: string;
  actualTime: string;
  isHalt?: boolean;
  sawnAreaM2: string;
  wearMM2: number;
  planWearM: string;
}

const OPERATIONS_DATA: OperationRow[] = [
  {
    id: "op-115",
    opNumber: "#115",
    status: "COMPLETED",
    machineName: "Saw #02 DF2000",
    machineDetail: "60 Wires • Gang A",
    stoneName: "Spanish Emperador",
    hardness: 10,
    blockId: "BL-9102",
    dimensions: "2500×2000×2000",
    wireSerial: "BL60LF25121507CEB",
    plannedTime: "21h 28m",
    actualTime: "21h 14m",
    sawnAreaM2: "3,225.00 m²",
    wearMM2: 3.92,
    planWearM: "12,647",
  },
  {
    id: "op-114",
    opNumber: "#114",
    status: "RUNNING",
    machineName: "Saw #04 DF1800",
    machineDetail: "48 Wires • Gang C",
    stoneName: "Botticino Classico",
    hardness: 9,
    blockId: "BL-9088",
    dimensions: "2650×1900×1850",
    wireSerial: "BL48LF22081190K",
    plannedTime: "18h 40m",
    actualTime: "11h 20m (act)",
    sawnAreaM2: "2,890.50 m²",
    wearMM2: 4.05,
    planWearM: "11,704",
  },
  {
    id: "op-113",
    opNumber: "#113",
    status: "TENSION FLT",
    machineName: "Saw #06 DF2200",
    machineDetail: "70 Wires • Gang B",
    stoneName: "Black Spanish",
    hardness: 10,
    blockId: "BL-9042",
    dimensions: "2400×1800×1750",
    wireSerial: "BL70LF19011923ERR",
    plannedTime: "19h 10m",
    actualTime: "02h 15m (halt)",
    isHalt: true,
    sawnAreaM2: "1,120.00 m²",
    wearMM2: 4.38,
    planWearM: "4,905",
  },
  {
    id: "op-112",
    opNumber: "#112",
    status: "RUNNING",
    machineName: "Saw #03 GM72",
    machineDetail: "72 Wires • Gang A",
    stoneName: "Volax White",
    hardness: 8,
    blockId: "BL-9014",
    dimensions: "2800×1800×1900",
    wireSerial: "GM72LF26010482B",
    plannedTime: "16h 00m",
    actualTime: "06h 45m (act)",
    sawnAreaM2: "2,140.00 m²",
    wearMM2: 3.78,
    planWearM: "8,089",
  },
  {
    id: "op-111",
    opNumber: "#111",
    status: "COMPLETED",
    machineName: "Saw #01 DF2000",
    machineDetail: "60 Wires • Gang A",
    stoneName: "Daino Reale",
    hardness: 8,
    blockId: "BL-8991",
    dimensions: "2700×1900×1800",
    wireSerial: "BL60LF24110398A",
    plannedTime: "17h 30m",
    actualTime: "16h 52m",
    sawnAreaM2: "2,750.20 m²",
    wearMM2: 3.81,
    planWearM: "10,478",
  },
  {
    id: "op-110",
    opNumber: "#110",
    status: "COMPLETED",
    machineName: "Saw #05 BM36",
    machineDetail: "36 Wires • Gang B",
    stoneName: "Spanish Emperador",
    hardness: 10,
    blockId: "BL-8910",
    dimensions: "2450×1850×1800",
    wireSerial: "BM36LF19077221C",
    plannedTime: "20h 15m",
    actualTime: "20h 02m",
    sawnAreaM2: "1,620.00 m²",
    wearMM2: 3.95,
    planWearM: "6,399",
  },
  {
    id: "op-109",
    opNumber: "#109",
    status: "COMPLETED",
    machineName: "Saw #02 DF2000",
    machineDetail: "60 Wires • Gang A",
    stoneName: "Botticino Classico",
    hardness: 9,
    blockId: "BL-8884",
    dimensions: "2600×1950×1850",
    wireSerial: "BL60LF25121507CEB",
    plannedTime: "19h 45m",
    actualTime: "19h 30m",
    sawnAreaM2: "2,990.00 m²",
    wearMM2: 3.88,
    planWearM: "11,601",
  },
  {
    id: "op-108",
    opNumber: "#108",
    status: "RUNNING",
    machineName: "Saw #01 DF2000",
    machineDetail: "60 Wires • Gang A",
    stoneName: "Spanish Emperador",
    hardness: 10,
    blockId: "BL-8841",
    dimensions: "2500×2000×2000",
    wireSerial: "BL60LF25121507CEB",
    plannedTime: "21h 28m",
    actualTime: "16h 40m (act)",
    sawnAreaM2: "3,120.00 m²",
    wearMM2: 3.9,
    planWearM: "12,168",
  },
];

export default function OperationsTable() {
  const [searchQuery, setSearchQuery] = useState("");
  const [stoneFilter, setStoneFilter] = useState("ALL");
  const [hardnessFilter, setHardnessFilter] = useState("ALL");
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [currentPage, setCurrentPage] = useState(1);

  const filteredRows = OPERATIONS_DATA.filter((row) => {
    // Search filter
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      const matchSearch =
        row.opNumber.toLowerCase().includes(q) ||
        row.blockId.toLowerCase().includes(q) ||
        row.wireSerial.toLowerCase().includes(q) ||
        row.stoneName.toLowerCase().includes(q) ||
        row.machineName.toLowerCase().includes(q);
      if (!matchSearch) return false;
    }

    // Stone filter
    if (stoneFilter !== "ALL" && row.stoneName !== stoneFilter) {
      return false;
    }

    // Hardness filter
    if (hardnessFilter === "10" && row.hardness !== 10) return false;
    if (hardnessFilter === "8_PLUS" && row.hardness < 8) return false;

    // Status filter
    if (statusFilter === "RUNNING" && row.status !== "RUNNING") return false;
    if (statusFilter === "COMPLETED" && row.status !== "COMPLETED") return false;
    if (statusFilter === "WARNING" && row.status !== "TENSION FLT") return false;

    return true;
  });

  return (
    <section className="bg-surface-container rounded-lg p-space-md space-y-space-md border border-outline-variant/60">
      {/* Table Controls Toolbar */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-space-sm">
        <div className="flex flex-wrap items-center gap-space-sm flex-1 min-w-0">
          {/* Search Input */}
          <div className="relative w-full sm:w-80">
            <span className="material-symbols-outlined absolute left-2.5 top-1/2 -translate-y-1/2 text-outline text-[16px]">
              filter_alt
            </span>
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Filter Op #, Serial, Stone, Block ID..."
              className="w-full h-8 pl-8 pr-3 rounded bg-surface-container-lowest border border-outline-variant text-on-surface font-body-sm text-body-sm placeholder:text-outline focus:outline-none focus:border-secondary transition-colors"
            />
          </div>

          {/* Filter: Stone Type */}
          <div className="relative">
            <select
              value={stoneFilter}
              onChange={(e) => setStoneFilter(e.target.value)}
              className="h-8 pl-2 pr-7 rounded bg-surface-container-lowest border border-outline-variant text-on-surface font-label-md text-label-md appearance-none focus:outline-none focus:border-secondary cursor-pointer"
            >
              <option value="ALL">Stone: All Types (6)</option>
              <option value="Spanish Emperador">Spanish Emperador</option>
              <option value="Volax White">Volax White</option>
              <option value="Botticino Classico">Botticino Classico</option>
              <option value="Daino Reale">Daino Reale</option>
              <option value="Black Spanish">Black Spanish</option>
            </select>
            <span className="material-symbols-outlined absolute right-1.5 top-1/2 -translate-y-1/2 text-outline text-[16px] pointer-events-none">
              expand_more
            </span>
          </div>

          {/* Filter: Hardness */}
          <div className="relative">
            <select
              value={hardnessFilter}
              onChange={(e) => setHardnessFilter(e.target.value)}
              className="h-8 pl-2 pr-7 rounded bg-surface-container-lowest border border-outline-variant text-on-surface font-label-md text-label-md appearance-none focus:outline-none focus:border-secondary cursor-pointer"
            >
              <option value="ALL">Hardness: All</option>
              <option value="8_PLUS">Hardness ≥ 8.0</option>
              <option value="10">Hardness = 10 (Dense/Granite)</option>
            </select>
            <span className="material-symbols-outlined absolute right-1.5 top-1/2 -translate-y-1/2 text-outline text-[16px] pointer-events-none">
              expand_more
            </span>
          </div>

          {/* Filter: Status */}
          <div className="relative">
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="h-8 pl-2 pr-7 rounded bg-surface-container-lowest border border-outline-variant text-on-surface font-label-md text-label-md appearance-none focus:outline-none focus:border-secondary cursor-pointer"
            >
              <option value="ALL">Status: All Operations</option>
              <option value="RUNNING">Running</option>
              <option value="COMPLETED">Completed</option>
              <option value="WARNING">Maintenance / Warning</option>
            </select>
            <span className="material-symbols-outlined absolute right-1.5 top-1/2 -translate-y-1/2 text-outline text-[16px] pointer-events-none">
              expand_more
            </span>
          </div>
        </div>

        {/* Action Buttons */}
        <div className="flex items-center gap-space-xs shrink-0">
          <button
            type="button"
            className="h-8 px-2.5 rounded bg-surface-container-lowest border border-outline-variant text-on-surface-variant hover:text-on-surface hover:border-secondary font-label-sm text-label-sm flex items-center gap-1 transition-colors"
          >
            <span className="material-symbols-outlined text-[15px]">
              view_column
            </span>
            <span>COLUMNS</span>
          </button>
          <button
            type="button"
            className="h-8 px-2.5 rounded bg-surface-container-lowest border border-outline-variant text-on-surface-variant hover:text-on-surface hover:border-secondary font-label-sm text-label-sm flex items-center gap-1 transition-colors"
          >
            <span className="material-symbols-outlined text-[15px]">
              download
            </span>
            <span>EXPORT CSV</span>
          </button>
          <Link
            href="/dashboard/upload"
            className="h-8 px-3 rounded bg-secondary-container text-on-secondary font-label-sm text-label-sm uppercase font-semibold flex items-center gap-1 hover:bg-secondary transition-colors"
          >
            <span className="material-symbols-outlined text-[15px]">
              upload_file
            </span>
            <span>IMPORT LOG</span>
          </Link>
        </div>
      </div>

      {/* Telemetry Table */}
      <div className="overflow-x-auto rounded border border-outline-variant">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="bg-surface-container-low border-b border-outline-variant h-8">
              <th className="px-3 py-1 font-label-sm text-label-sm uppercase text-outline tracking-wider w-16">
                OP ID
              </th>
              <th className="px-3 py-1 font-label-sm text-label-sm uppercase text-outline tracking-wider w-28">
                STATUS
              </th>
              <th className="px-3 py-1 font-label-sm text-label-sm uppercase text-outline tracking-wider">
                SAW MACHINE
              </th>
              <th className="px-3 py-1 font-label-sm text-label-sm uppercase text-outline tracking-wider">
                STONE / HARDNESS
              </th>
              <th className="px-3 py-1 font-label-sm text-label-sm uppercase text-outline tracking-wider">
                BLOCK &amp; SIZE (MM)
              </th>
              <th className="px-3 py-1 font-label-sm text-label-sm uppercase text-outline tracking-wider">
                WIRE SERIAL NO.
              </th>
              <th className="px-3 py-1 font-label-sm text-label-sm uppercase text-outline tracking-wider text-right">
                PLAN / ACT TIME
              </th>
              <th className="px-3 py-1 font-label-sm text-label-sm uppercase text-outline tracking-wider text-right">
                SAWN AREA
              </th>
              <th className="px-3 py-1 font-label-sm text-label-sm uppercase text-outline tracking-wider text-right">
                WEAR (M/M²)
              </th>
              <th className="px-3 py-1 font-label-sm text-label-sm uppercase text-outline tracking-wider text-right">
                PLAN WEAR (M)
              </th>
              <th className="px-3 py-1 font-label-sm text-label-sm uppercase text-outline tracking-wider text-center w-24">
                ACTIONS
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-surface-container-high/60 font-body-sm text-body-sm text-on-surface">
            {filteredRows.map((row) => {
              const isCompleted = row.status === "COMPLETED";
              const isRunning = row.status === "RUNNING";
              const isFlt = row.status === "TENSION FLT";

              return (
                <tr
                  key={row.id}
                  className={`hover:bg-surface-container-high/70 transition-colors ${
                    isFlt ? "bg-error-container/5" : ""
                  }`}
                >
                  <td className="px-3 py-2 font-data-metric text-secondary font-semibold font-mono">
                    {row.opNumber}
                  </td>
                  <td className="px-3 py-2">
                    {isCompleted && (
                      <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded bg-tertiary/10 text-tertiary font-label-sm text-[10px] font-semibold border border-tertiary/30">
                        <span className="w-1.5 h-1.5 rounded-full bg-tertiary" />{" "}
                        COMPLETED
                      </span>
                    )}
                    {isRunning && (
                      <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded bg-amber-400/10 text-amber-300 font-label-sm text-[10px] font-semibold border border-amber-400/30">
                        <span className="w-1.5 h-1.5 rounded-full bg-amber-400 animate-pulse" />{" "}
                        RUNNING
                      </span>
                    )}
                    {isFlt && (
                      <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded bg-error/15 text-error font-label-sm text-[10px] font-semibold border border-error/40">
                        <span className="w-1.5 h-1.5 rounded-full bg-error animate-ping" />{" "}
                        TENSION FLT
                      </span>
                    )}
                  </td>
                  <td className="px-3 py-2">
                    <span className="font-headline-sm text-[13px] text-on-surface block leading-tight">
                      {row.machineName}
                    </span>
                    <span className="font-label-sm text-[10px] text-outline font-mono">
                      {row.machineDetail}
                    </span>
                  </td>
                  <td className="px-3 py-2">
                    <div className="flex items-center gap-1.5">
                      <span className="font-body-md text-on-surface">
                        {row.stoneName}
                      </span>
                      <span className="px-1 rounded bg-surface-container-highest text-[10px] font-data-metric text-on-surface-variant font-mono">
                        H:{row.hardness}
                      </span>
                    </div>
                  </td>
                  <td className="px-3 py-2 font-data-metric text-on-surface-variant text-[12px] font-mono">
                    <span className="text-on-surface font-semibold block">
                      {row.blockId}
                    </span>
                    <span className="text-outline text-[11px] block">
                      {row.dimensions}
                    </span>
                  </td>
                  <td
                    className={`px-3 py-2 font-data-metric text-label-sm font-mono ${
                      isFlt ? "text-error" : "text-on-surface"
                    }`}
                  >
                    {row.wireSerial}
                  </td>
                  <td className="px-3 py-2 text-right font-data-metric text-[12px] font-mono">
                    <span className="text-on-surface">{row.plannedTime}</span>
                    <span
                      className={`text-[11px] block ${
                        isFlt
                          ? "text-error"
                          : isRunning
                          ? "text-secondary"
                          : "text-tertiary"
                      }`}
                    >
                      {row.actualTime}
                    </span>
                  </td>
                  <td className="px-3 py-2 text-right font-data-metric text-secondary font-semibold font-mono">
                    {row.sawnAreaM2}
                  </td>
                  <td
                    className={`px-3 py-2 text-right font-data-metric font-mono ${
                      isFlt
                        ? "text-error font-medium"
                        : row.wearMM2 <= 3.92
                        ? "text-tertiary font-medium"
                        : "text-on-surface font-medium"
                    }`}
                  >
                    {row.wearMM2.toFixed(2)}
                  </td>
                  <td className="px-3 py-2 text-right font-data-metric text-on-surface font-mono">
                    {row.planWearM}
                  </td>
                  <td className="px-3 py-2 text-center">
                    <div className="flex items-center justify-center gap-1">
                      <button
                        type="button"
                        className={`w-6 h-6 rounded bg-surface-container-highest flex items-center justify-center text-outline transition-colors ${
                          isFlt
                            ? "hover:bg-error hover:text-on-error"
                            : "hover:bg-secondary hover:text-on-secondary"
                        }`}
                        title="View Telemetry"
                      >
                        <span className="material-symbols-outlined text-[14px]">
                          {isFlt ? "warning" : "monitoring"}
                        </span>
                      </button>
                      <button
                        type="button"
                        className="w-6 h-6 rounded bg-surface-container-highest hover:bg-secondary hover:text-on-secondary flex items-center justify-center text-outline transition-colors"
                        title="Raw CSV"
                      >
                        <span className="material-symbols-outlined text-[14px]">
                          table_chart
                        </span>
                      </button>
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* Table Pagination & Row Summary */}
      <div className="flex flex-col sm:flex-row items-center justify-between gap-space-sm pt-1">
        <div className="font-label-sm text-label-sm text-outline font-mono">
          SHOWING{" "}
          <span className="font-data-metric text-on-surface font-semibold">
            1 - {filteredRows.length}
          </span>{" "}
          OF{" "}
          <span className="font-data-metric text-on-surface font-semibold">
            115
          </span>{" "}
          OPERATIONS (15 PAGES)
        </div>

        <div className="flex items-center gap-1">
          <button
            type="button"
            disabled={currentPage === 1}
            onClick={() => setCurrentPage(1)}
            className="h-7 w-7 rounded bg-surface-container-lowest border border-outline-variant flex items-center justify-center text-outline hover:text-on-surface hover:border-secondary transition-colors disabled:opacity-30 disabled:pointer-events-none"
          >
            <span className="material-symbols-outlined text-[14px]">
              first_page
            </span>
          </button>
          <button
            type="button"
            disabled={currentPage === 1}
            onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
            className="h-7 w-7 rounded bg-surface-container-lowest border border-outline-variant flex items-center justify-center text-outline hover:text-on-surface hover:border-secondary transition-colors disabled:opacity-30 disabled:pointer-events-none"
          >
            <span className="material-symbols-outlined text-[14px]">
              chevron_left
            </span>
          </button>
          <button
            type="button"
            onClick={() => setCurrentPage(1)}
            className={`h-7 px-2.5 rounded font-data-metric text-label-sm font-semibold font-mono ${
              currentPage === 1
                ? "bg-secondary text-on-secondary"
                : "bg-surface-container-lowest border border-outline-variant text-on-surface-variant hover:text-on-surface"
            }`}
          >
            1
          </button>
          <button
            type="button"
            onClick={() => setCurrentPage(2)}
            className={`h-7 px-2.5 rounded font-data-metric text-label-sm transition-colors font-mono ${
              currentPage === 2
                ? "bg-secondary text-on-secondary font-semibold"
                : "bg-surface-container-lowest border border-outline-variant text-on-surface-variant hover:text-on-surface"
            }`}
          >
            2
          </button>
          <button
            type="button"
            onClick={() => setCurrentPage(3)}
            className={`h-7 px-2.5 rounded font-data-metric text-label-sm transition-colors font-mono ${
              currentPage === 3
                ? "bg-secondary text-on-secondary font-semibold"
                : "bg-surface-container-lowest border border-outline-variant text-on-surface-variant hover:text-on-surface"
            }`}
          >
            3
          </button>
          <span className="font-data-metric text-outline text-label-sm px-1 font-mono">
            ...
          </span>
          <button
            type="button"
            onClick={() => setCurrentPage(15)}
            className={`h-7 px-2.5 rounded font-data-metric text-label-sm transition-colors font-mono ${
              currentPage === 15
                ? "bg-secondary text-on-secondary font-semibold"
                : "bg-surface-container-lowest border border-outline-variant text-on-surface-variant hover:text-on-surface"
            }`}
          >
            15
          </button>
          <button
            type="button"
            disabled={currentPage === 15}
            onClick={() => setCurrentPage((p) => Math.min(15, p + 1))}
            className="h-7 w-7 rounded bg-surface-container-lowest border border-outline-variant flex items-center justify-center text-outline hover:text-on-surface hover:border-secondary transition-colors disabled:opacity-30 disabled:pointer-events-none"
          >
            <span className="material-symbols-outlined text-[14px]">
              chevron_right
            </span>
          </button>
          <button
            type="button"
            disabled={currentPage === 15}
            onClick={() => setCurrentPage(15)}
            className="h-7 w-7 rounded bg-surface-container-lowest border border-outline-variant flex items-center justify-center text-outline hover:text-on-surface hover:border-secondary transition-colors disabled:opacity-30 disabled:pointer-events-none"
          >
            <span className="material-symbols-outlined text-[14px]">
              last_page
            </span>
          </button>
        </div>
      </div>
    </section>
  );
}
