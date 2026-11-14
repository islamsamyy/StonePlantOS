"use client";

import { useState, useMemo } from "react";

export interface OperationRecord {
  id: string;
  opNumber: string;
  status: "cutting" | "completed" | "warning" | "paused" | "aborted";
  statusBadge: string;
  statusPercent?: number;
  sawUnit: string;
  sawDetail: string;
  sawId: string;
  stoneMaterial: string;
  stoneKey: "emperador" | "volax" | "botticino" | "black" | "daino";
  hardness: string;
  hardnessValue: number;
  blockCode: string;
  dimensionsMm: string;
  slabsCount: number;
  slabThicknessMm: number;
  thicknessFactor: string;
  sawnAreaM2: number;
  wireSerial: string;
  downfeedMmMin: number;
  cutSpeedM2H: number;
  wearRateMM2: string;
  operator: string;
  elapsedTime: string;
  plannedTime: string;
  scheduleNote: string;
  isDelay?: boolean;
  isError?: boolean;
}

const INITIAL_OPERATIONS_DATA: OperationRecord[] = [
  {
    id: "op-115",
    opNumber: "#115",
    status: "warning",
    statusBadge: "DEV CHECK",
    sawUnit: "Saw #06 GM60",
    sawDetail: "60 Wires • Gaspari",
    sawId: "saw-06",
    stoneMaterial: "Black Spanish",
    stoneKey: "black",
    hardness: "H:10 EXTREME",
    hardnessValue: 10,
    blockCode: "BL-9102",
    dimensionsMm: "2600×1900×1850 mm",
    slabsCount: 58,
    slabThicknessMm: 20,
    thicknessFactor: "1.00x",
    wireSerial: "GM60DX20260104A",
    sawnAreaM2: 420.5,
    downfeedMmMin: 2.4,
    cutSpeedM2H: 26.8,
    wearRateMM2: "0.038",
    operator: "Tarek Zaki",
    elapsedTime: "19h 40m",
    plannedTime: "17h 00m",
    scheduleNote: "+2h 40m Delay",
    isDelay: true,
  },
  {
    id: "op-114",
    opNumber: "#114",
    status: "cutting",
    statusBadge: "CUTTING 61%",
    statusPercent: 61,
    sawUnit: "Saw #04 DF1800",
    sawDetail: "48 Wires • Pellegrini",
    sawId: "saw-04",
    stoneMaterial: "Botticino Classico",
    stoneKey: "botticino",
    hardness: "H:9 STANDARD",
    hardnessValue: 9,
    blockCode: "BL-9088",
    dimensionsMm: "2700×1950×1930 mm",
    slabsCount: 46,
    slabThicknessMm: 30,
    thicknessFactor: "1.50x",
    wireSerial: "DF48PG20251109B",
    sawnAreaM2: 542.8,
    downfeedMmMin: 3.4,
    cutSpeedM2H: 34.2,
    wearRateMM2: "0.024",
    operator: "Karim Farouk",
    elapsedTime: "11h 20m",
    plannedTime: "18h 30m",
    scheduleNote: "On Schedule",
  },
  {
    id: "op-113",
    opNumber: "#113",
    status: "completed",
    statusBadge: "COMPLETED",
    sawUnit: "Saw #05 GM72",
    sawDetail: "72 Wires • Gaspari",
    sawId: "saw-05",
    stoneMaterial: "Daino Reale",
    stoneKey: "daino",
    hardness: "H:8 STANDARD",
    hardnessValue: 8,
    blockCode: "BL-8992",
    dimensionsMm: "3100×1750×1800 mm",
    slabsCount: 70,
    slabThicknessMm: 20,
    thicknessFactor: "1.00x",
    wireSerial: "GM72TX8791012C",
    sawnAreaM2: 884.2,
    downfeedMmMin: 4.2,
    cutSpeedM2H: 42.5,
    wearRateMM2: "0.019",
    operator: "Ahmed Mostafa",
    elapsedTime: "15h 12m",
    plannedTime: "15h 30m",
    scheduleNote: "-18m Ahead",
  },
  {
    id: "op-112",
    opNumber: "#112",
    status: "cutting",
    statusBadge: "CUTTING 42%",
    statusPercent: 42,
    sawUnit: "Saw #03 GM72",
    sawDetail: "72 Wires • Gaspari",
    sawId: "saw-03",
    stoneMaterial: "Volax White",
    stoneKey: "volax",
    hardness: "H:8 STANDARD",
    hardnessValue: 8,
    blockCode: "BL-9014",
    dimensionsMm: "2800×1800×1900 mm",
    slabsCount: 70,
    slabThicknessMm: 20,
    thicknessFactor: "1.00x",
    wireSerial: "GM72TX8801912A",
    sawnAreaM2: 628.0,
    downfeedMmMin: 4.0,
    cutSpeedM2H: 38.6,
    wearRateMM2: "0.021",
    operator: "Omar Hassan",
    elapsedTime: "06h 45m",
    plannedTime: "16h 00m",
    scheduleNote: "On Schedule",
  },
  {
    id: "op-111",
    opNumber: "#111",
    status: "completed",
    statusBadge: "COMPLETED",
    sawUnit: "Saw #02 DF2000",
    sawDetail: "60 Wires • Pellegrini",
    sawId: "saw-02",
    stoneMaterial: "Spanish Emperador",
    stoneKey: "emperador",
    hardness: "H:10 EXTREME",
    hardnessValue: 10,
    blockCode: "BL-8802",
    dimensionsMm: "2550×2000×2000 mm",
    slabsCount: 58,
    slabThicknessMm: 20,
    thicknessFactor: "1.00x",
    wireSerial: "BL60LF25112809A",
    sawnAreaM2: 714.0,
    downfeedMmMin: 3.2,
    cutSpeedM2H: 32.1,
    wearRateMM2: "0.032",
    operator: "Tarek Zaki",
    elapsedTime: "20h 50m",
    plannedTime: "21h 00m",
    scheduleNote: "Precision Pass",
  },
  {
    id: "op-110",
    opNumber: "#110",
    status: "aborted",
    statusBadge: "ABORTED ESTOP",
    sawUnit: "Saw #01 DF2000",
    sawDetail: "60 Wires • Pellegrini",
    sawId: "saw-01",
    stoneMaterial: "Spanish Emperador",
    stoneKey: "emperador",
    hardness: "H:10 EXTREME",
    hardnessValue: 10,
    blockCode: "BL-8790",
    dimensionsMm: "2400×1900×1900 mm",
    slabsCount: 58,
    slabThicknessMm: 20,
    thicknessFactor: "1.00x",
    wireSerial: "BL60LF25101004A",
    sawnAreaM2: 180.2,
    downfeedMmMin: 0.0,
    cutSpeedM2H: 0.0,
    wearRateMM2: "--",
    operator: "Karim Farouk",
    elapsedTime: "04h 12m",
    plannedTime: "20h 30m",
    scheduleNote: "Wire #12 Snapped",
    isError: true,
  },
  {
    id: "op-109",
    opNumber: "#109",
    status: "completed",
    statusBadge: "COMPLETED",
    sawUnit: "Saw #04 DF1800",
    sawDetail: "48 Wires • Pellegrini",
    sawId: "saw-04",
    stoneMaterial: "Volax White",
    stoneKey: "volax",
    hardness: "H:8 STANDARD",
    hardnessValue: 8,
    blockCode: "BL-8940",
    dimensionsMm: "2900×1850×1850 mm",
    slabsCount: 46,
    slabThicknessMm: 30,
    thicknessFactor: "1.50x",
    wireSerial: "DF48PG20251101A",
    sawnAreaM2: 512.4,
    downfeedMmMin: 4.1,
    cutSpeedM2H: 41.0,
    wearRateMM2: "0.020",
    operator: "Ahmed Mostafa",
    elapsedTime: "14h 45m",
    plannedTime: "15h 00m",
    scheduleNote: "Optimal Run",
  },
  {
    id: "op-108",
    opNumber: "#108",
    status: "cutting",
    statusBadge: "CUTTING 78%",
    statusPercent: 78,
    sawUnit: "Saw #01 DF2000",
    sawDetail: "60 Wires • Pellegrini",
    sawId: "saw-01",
    stoneMaterial: "Spanish Emperador",
    stoneKey: "emperador",
    hardness: "H:10 EXTREME",
    hardnessValue: 10,
    blockCode: "BL-8841",
    dimensionsMm: "2500×2000×2000 mm",
    slabsCount: 58,
    slabThicknessMm: 20,
    thicknessFactor: "1.00x",
    wireSerial: "BL60LF25121507CEB",
    sawnAreaM2: 580.0,
    downfeedMmMin: 3.1,
    cutSpeedM2H: 31.4,
    wearRateMM2: "0.029",
    operator: "Tarek Zaki",
    elapsedTime: "16h 40m",
    plannedTime: "21h 28m",
    scheduleNote: "Est. Remaining: 4h 48m",
  },
];

interface OperationsTableProps {
  onNotify?: (message: string, icon?: string, isError?: boolean) => void;
}

export default function OperationsTable({ onNotify }: OperationsTableProps) {
  // Search and Filter States (Requirement 4)
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedStone, setSelectedStone] = useState("");
  const [selectedSaw, setSelectedSaw] = useState("");
  const [selectedHardness, setSelectedHardness] = useState("");
  const [selectedStatus, setSelectedStatus] = useState("");
  const [sortField, setSortField] = useState<keyof OperationRecord>("opNumber");
  const [sortAsc, setSortAsc] = useState(false);
  const [currentPage, setCurrentPage] = useState(1);
  const itemsPerPage = 8;

  // Selected row for inspecting telemetry or layout
  const [inspectingOp, setInspectingOp] = useState<OperationRecord | null>(null);
  const [layoutOp, setLayoutOp] = useState<OperationRecord | null>(null);
  const [showColumnConfig, setShowColumnConfig] = useState(false);

  // Column visibility flags
  const [visibleCols, setVisibleCols] = useState({
    opId: true,
    status: true,
    sawUnit: true,
    stone: true,
    blockDims: true,
    slabs: true,
    wireSerial: true,
    sawnArea: true,
    downfeed: true,
    wearRate: true,
    operator: true,
    planActual: true,
    actions: true,
  });

  // Client-side filtering logic
  const filteredData = useMemo(() => {
    return INITIAL_OPERATIONS_DATA.filter((row) => {
      // Search term
      if (searchQuery.trim()) {
        const query = searchQuery.toLowerCase();
        const matchesOp = row.opNumber.toLowerCase().includes(query);
        const matchesBlock = row.blockCode.toLowerCase().includes(query);
        const matchesBatch = row.wireSerial.toLowerCase().includes(query);
        const matchesStone = row.stoneMaterial.toLowerCase().includes(query);
        const matchesOperator = row.operator.toLowerCase().includes(query);
        const matchesSaw = row.sawUnit.toLowerCase().includes(query);
        if (!matchesOp && !matchesBlock && !matchesBatch && !matchesStone && !matchesOperator && !matchesSaw) {
          return false;
        }
      }

      // Stone filter
      if (selectedStone && row.stoneKey !== selectedStone) {
        return false;
      }

      // Saw filter
      if (selectedSaw && row.sawId !== selectedSaw) {
        return false;
      }

      // Hardness filter
      if (selectedHardness && String(row.hardnessValue) !== selectedHardness) {
        return false;
      }

      // Status filter
      if (selectedStatus && row.status !== selectedStatus) {
        return false;
      }

      return true;
    }).sort((a, b) => {
      const valA = a[sortField];
      const valB = b[sortField];
      if (valA === undefined || valB === undefined) return 0;
      if (typeof valA === "number" && typeof valB === "number") {
        return sortAsc ? valA - valB : valB - valA;
      }
      return sortAsc
        ? String(valA).localeCompare(String(valB))
        : String(valB).localeCompare(String(valA));
    });
  }, [
    searchQuery,
    selectedStone,
    selectedSaw,
    selectedHardness,
    selectedStatus,
    sortField,
    sortAsc,
  ]);

  // Handle Export CSV
  const handleExportCSV = () => {
    const headers = [
      "Operation ID",
      "Status",
      "Saw Unit",
      "Stone Material",
      "Hardness",
      "Block Code",
      "Dimensions",
      "Slabs Count",
      "Slab Thickness",
      "Total Area (m2)",
      "Wire Serial",
      "Downfeed (mm/min)",
      "Cutting Speed (m2/h)",
      "Wear Rate (m/m2)",
      "Operator",
      "Elapsed Time",
      "Planned Time",
    ];

    const rows = filteredData.map((op) => [
      op.opNumber,
      op.statusBadge,
      op.sawUnit,
      op.stoneMaterial,
      op.hardness,
      op.blockCode,
      op.dimensionsMm,
      op.slabsCount,
      `${op.slabThicknessMm}mm`,
      op.sawnAreaM2,
      op.wireSerial,
      op.downfeedMmMin,
      op.cutSpeedM2H,
      op.wearRateMM2,
      op.operator,
      op.elapsedTime,
      op.plannedTime,
    ]);

    const csvContent =
      "data:text/csv;charset=utf-8," +
      [headers.join(","), ...rows.map((e) => e.join(","))].join("\n");
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement("a");
    link.setAttribute("href", encodedUri);
    link.setAttribute("download", `wirecut_operations_${new Date().toISOString().slice(0, 10)}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);

    if (onNotify) {
      onNotify(`Exported ${filteredData.length} operation records to CSV`, "download");
    }
  };

  const handleSort = (field: keyof OperationRecord) => {
    if (sortField === field) {
      setSortAsc(!sortAsc);
    } else {
      setSortField(field);
      setSortAsc(false);
    }
  };

  return (
    <section className="space-y-space-sm">
      {/* FILTER AND SEARCH TOOLBAR (Requirement 4) */}
      <div className="bg-surface-container-low p-space-sm rounded space-y-space-xs border border-outline-variant/30">
        <div className="flex flex-wrap items-center justify-between gap-space-sm">
          <div className="flex flex-wrap items-center gap-space-xs flex-1 min-w-[320px]">
            {/* Search */}
            <div className="relative w-64">
              <span className="material-symbols-outlined absolute left-2.5 top-1/2 -translate-y-1/2 text-outline text-[16px]">
                search
              </span>
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Filter OP ID, Batch, Block..."
                className="w-full h-8 pl-8 pr-3 rounded bg-surface-container-lowest text-on-surface font-body-sm text-body-sm placeholder:text-outline focus:outline-none focus:bg-surface-container border border-outline-variant/40"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery("")}
                  className="absolute right-2 top-1/2 -translate-y-1/2 text-outline hover:text-on-surface"
                >
                  <span className="material-symbols-outlined text-[14px]">close</span>
                </button>
              )}
            </div>

            {/* Stone Filter Dropdown */}
            <div className="relative">
              <select
                value={selectedStone}
                onChange={(e) => setSelectedStone(e.target.value)}
                className="h-8 pl-2.5 pr-7 rounded bg-surface-container-lowest text-on-surface font-label-md text-label-md appearance-none focus:outline-none focus:bg-surface-container cursor-pointer border border-outline-variant/40"
              >
                <option value="">All Stone Materials</option>
                <option value="emperador">Spanish Emperador</option>
                <option value="volax">Volax White</option>
                <option value="botticino">Botticino Classico</option>
                <option value="black">Black Spanish</option>
                <option value="daino">Daino Reale</option>
              </select>
              <span className="material-symbols-outlined absolute right-1.5 top-1/2 -translate-y-1/2 text-outline text-[14px] pointer-events-none">
                expand_more
              </span>
            </div>

            {/* Saw Filter Dropdown */}
            <div className="relative">
              <select
                value={selectedSaw}
                onChange={(e) => setSelectedSaw(e.target.value)}
                className="h-8 pl-2.5 pr-7 rounded bg-surface-container-lowest text-on-surface font-label-md text-label-md appearance-none focus:outline-none focus:bg-surface-container cursor-pointer border border-outline-variant/40"
              >
                <option value="">All Multi-Wire Saws</option>
                <option value="saw-01">Saw #01 DF2000 (Pellegrini 60)</option>
                <option value="saw-02">Saw #02 DF2000 (Pellegrini 60)</option>
                <option value="saw-03">Saw #03 GM72 (Gaspari 72)</option>
                <option value="saw-04">Saw #04 DF1800 (Pellegrini 48)</option>
                <option value="saw-05">Saw #05 GM72 (Gaspari 72)</option>
                <option value="saw-06">Saw #06 GM60 (Gaspari 60)</option>
              </select>
              <span className="material-symbols-outlined absolute right-1.5 top-1/2 -translate-y-1/2 text-outline text-[14px] pointer-events-none">
                expand_more
              </span>
            </div>

            {/* Hardness Filter */}
            <div className="relative">
              <select
                value={selectedHardness}
                onChange={(e) => setSelectedHardness(e.target.value)}
                className="h-8 pl-2.5 pr-7 rounded bg-surface-container-lowest text-on-surface font-label-md text-label-md appearance-none focus:outline-none focus:bg-surface-container cursor-pointer border border-outline-variant/40"
              >
                <option value="">All Hardness (Mohs)</option>
                <option value="10">H: 10 (High Quartzite)</option>
                <option value="9">H: 9 (Dense Marble)</option>
                <option value="8">H: 8 (Standard)</option>
                <option value="7">H: 7 (Soft Limestone)</option>
              </select>
              <span className="material-symbols-outlined absolute right-1.5 top-1/2 -translate-y-1/2 text-outline text-[14px] pointer-events-none">
                expand_more
              </span>
            </div>

            {/* Status Dropdown */}
            <div className="relative">
              <select
                value={selectedStatus}
                onChange={(e) => setSelectedStatus(e.target.value)}
                className="h-8 pl-2.5 pr-7 rounded bg-surface-container-lowest text-on-surface font-label-md text-label-md appearance-none focus:outline-none focus:bg-surface-container cursor-pointer border border-outline-variant/40"
              >
                <option value="">All Statuses</option>
                <option value="cutting">Cutting (Active)</option>
                <option value="completed">Completed</option>
                <option value="warning">Warning / Deviation</option>
                <option value="paused">Paused</option>
                <option value="aborted">Aborted / E-Stop</option>
              </select>
              <span className="material-symbols-outlined absolute right-1.5 top-1/2 -translate-y-1/2 text-outline text-[14px] pointer-events-none">
                expand_more
              </span>
            </div>
          </div>

          {/* Table Utility Actions */}
          <div className="flex items-center gap-space-xs shrink-0">
            <button
              type="button"
              onClick={() => setShowColumnConfig(!showColumnConfig)}
              className="h-8 px-space-sm rounded bg-surface-container-lowest hover:bg-surface-container text-on-surface font-label-sm text-label-sm uppercase flex items-center gap-1.5 border border-outline-variant/40 transition-colors font-mono"
            >
              <span className="material-symbols-outlined text-[15px]">view_column</span>
              <span>Columns</span>
            </button>
            <button
              type="button"
              onClick={handleExportCSV}
              className="h-8 px-space-sm rounded bg-surface-container-lowest hover:bg-surface-container text-on-surface font-label-sm text-label-sm uppercase flex items-center gap-1.5 border border-outline-variant/40 transition-colors font-mono"
            >
              <span className="material-symbols-outlined text-[15px]">download</span>
              <span>Export CSV</span>
            </button>
          </div>
        </div>

        {/* COLUMN VISIBILITY TOGGLE DRAWER */}
        {showColumnConfig && (
          <div className="p-2.5 rounded bg-surface-container-lowest border border-outline-variant/40 font-mono text-[11px] flex flex-wrap items-center gap-3 animate-in fade-in">
            <span className="text-outline uppercase text-[10px]">Toggle Columns:</span>
            {Object.entries({
              opId: "OP ID",
              status: "Status",
              sawUnit: "Saw Unit",
              stone: "Stone & Hardness",
              blockDims: "Block & Dims",
              slabs: "Slabs & Factor",
              wireSerial: "Wire Serial",
              sawnArea: "Sawn Area",
              downfeed: "Downfeed",
              wearRate: "Wear Rate",
              operator: "Operator",
              planActual: "Plan vs Actual",
            }).map(([key, label]) => (
              <label key={key} className="flex items-center gap-1.5 cursor-pointer text-on-surface">
                <input
                  type="checkbox"
                  checked={visibleCols[key as keyof typeof visibleCols]}
                  onChange={(e) =>
                    setVisibleCols({
                      ...visibleCols,
                      [key]: e.target.checked,
                    })
                  }
                  className="rounded bg-surface-container border-outline text-secondary focus:ring-0"
                />
                <span>{label}</span>
              </label>
            ))}
          </div>
        )}
      </div>

      {/* THE DENSE TELEMETRY TABLE CONTAINER */}
      <div className="w-full bg-surface-container rounded overflow-x-auto shadow-sm border border-outline-variant/30">
        <table className="w-full text-left border-collapse min-w-[1240px]">
          <thead>
            <tr className="bg-surface-container-low text-outline font-label-sm text-[11px] uppercase tracking-wider h-9 font-mono">
              {visibleCols.opId && (
                <th
                  onClick={() => handleSort("opNumber")}
                  className="px-space-md py-1 font-semibold cursor-pointer hover:text-on-surface select-none"
                >
                  <div className="flex items-center gap-1">
                    <span>OP ID</span>
                    <span className="material-symbols-outlined text-[12px]">
                      {sortField === "opNumber" && sortAsc ? "arrow_upward" : "arrow_downward"}
                    </span>
                  </div>
                </th>
              )}
              {visibleCols.status && <th className="px-space-sm py-1 font-semibold">Status</th>}
              {visibleCols.sawUnit && <th className="px-space-sm py-1 font-semibold">Saw Unit &amp; Gang</th>}
              {visibleCols.stone && <th className="px-space-sm py-1 font-semibold">Stone &amp; Hardness</th>}
              {visibleCols.blockDims && <th className="px-space-sm py-1 font-semibold">Block Code &amp; Dims</th>}
              {visibleCols.slabs && <th className="px-space-sm py-1 font-semibold">Slabs &amp; Factor</th>}
              {visibleCols.wireSerial && <th className="px-space-sm py-1 font-semibold">Wire Batch Serial</th>}
              {visibleCols.sawnArea && (
                <th
                  onClick={() => handleSort("sawnAreaM2")}
                  className="px-space-sm py-1 font-semibold text-right cursor-pointer hover:text-on-surface select-none"
                >
                  Sawn Area
                </th>
              )}
              {visibleCols.downfeed && (
                <th
                  onClick={() => handleSort("downfeedMmMin")}
                  className="px-space-sm py-1 font-semibold text-right cursor-pointer hover:text-on-surface select-none"
                >
                  Downfeed / Speed
                </th>
              )}
              {visibleCols.wearRate && <th className="px-space-sm py-1 font-semibold text-right">Wear Rate</th>}
              {visibleCols.operator && <th className="px-space-sm py-1 font-semibold">Operator</th>}
              {visibleCols.planActual && <th className="px-space-sm py-1 font-semibold">Plan vs Actual</th>}
              {visibleCols.actions && <th className="px-space-md py-1 font-semibold text-right">Actions</th>}
            </tr>
          </thead>
          <tbody className="divide-y divide-surface-container-high/60 font-body-sm text-body-sm">
            {filteredData.length === 0 ? (
              <tr>
                <td colSpan={13} className="px-space-md py-8 text-center text-outline font-mono">
                  No operations matching current filters.
                </td>
              </tr>
            ) : (
              filteredData.map((row) => (
                <tr
                  key={row.id}
                  className={`hover:bg-surface-container-high/80 transition-colors ${
                    row.status === "cutting" ? "bg-surface-container-low/40" : ""
                  }`}
                >
                  {/* OP ID */}
                  {visibleCols.opId && (
                    <td
                      className={`px-space-md py-2 font-data-metric text-data-metric font-mono font-bold ${
                        row.isError
                          ? "text-error"
                          : row.status === "cutting"
                          ? "text-secondary"
                          : "text-on-surface-variant"
                      }`}
                    >
                      {row.opNumber}
                    </td>
                  )}

                  {/* Status Badge */}
                  {visibleCols.status && (
                    <td className="px-space-sm py-2">
                      <span
                        className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded font-label-sm text-[10px] uppercase font-bold font-mono ${
                          row.status === "warning"
                            ? "bg-amber-500/10 text-amber-300"
                            : row.status === "cutting"
                            ? "bg-tertiary-container/15 text-tertiary border border-tertiary/20"
                            : row.status === "completed"
                            ? "bg-tertiary/10 text-tertiary"
                            : "bg-error-container/20 text-error"
                        }`}
                      >
                        <span
                          className={`w-1.5 h-1.5 rounded-full ${
                            row.status === "warning"
                              ? "bg-amber-400"
                              : row.status === "cutting"
                              ? "bg-tertiary animate-pulse"
                              : row.status === "completed"
                              ? "bg-tertiary"
                              : "bg-error"
                          }`}
                        />
                        {row.statusBadge}
                      </span>
                    </td>
                  )}

                  {/* Saw Unit & Gang */}
                  {visibleCols.sawUnit && (
                    <td className="px-space-sm py-2">
                      <div className="font-medium text-on-surface">{row.sawUnit}</div>
                      <div className="font-data-table font-mono text-[11px] text-outline">
                        {row.sawDetail}
                      </div>
                    </td>
                  )}

                  {/* Stone & Hardness */}
                  {visibleCols.stone && (
                    <td className="px-space-sm py-2">
                      <div className="text-on-surface">{row.stoneMaterial}</div>
                      <span className="inline-block px-1 rounded bg-surface-container-highest text-on-surface-variant font-data-metric font-mono text-[10px]">
                        {row.hardness}
                      </span>
                    </td>
                  )}

                  {/* Block Code & Dims */}
                  {visibleCols.blockDims && (
                    <td className="px-space-sm py-2 font-data-metric font-mono text-[12px]">
                      <div className="text-on-surface font-semibold">{row.blockCode}</div>
                      <div className="text-outline text-[11px]">{row.dimensionsMm}</div>
                    </td>
                  )}

                  {/* Slabs & Factor */}
                  {visibleCols.slabs && (
                    <td className="px-space-sm py-2 font-data-metric font-mono text-[11px]">
                      <div className="text-on-surface">
                        {row.slabsCount} @ {row.slabThicknessMm}mm
                      </div>
                      <div className="text-outline text-[10px]">{row.thicknessFactor} yield</div>
                    </td>
                  )}

                  {/* Wire Batch Serial */}
                  {visibleCols.wireSerial && (
                    <td className="px-space-sm py-2 font-data-table font-mono text-[11px] text-outline">
                      <span className="text-on-surface-variant">{row.wireSerial}</span>
                    </td>
                  )}

                  {/* Sawn Area */}
                  {visibleCols.sawnArea && (
                    <td className="px-space-sm py-2 text-right font-data-metric font-mono text-on-surface tabular-nums">
                      {row.sawnAreaM2.toFixed(1)}{" "}
                      <span className="text-outline text-[10px] font-sans">m²</span>
                    </td>
                  )}

                  {/* Downfeed / Speed */}
                  {visibleCols.downfeed && (
                    <td className="px-space-sm py-2 text-right font-data-metric font-mono tabular-nums">
                      <div
                        className={`font-bold ${
                          row.isError
                            ? "text-error"
                            : row.status === "warning"
                            ? "text-error"
                            : row.status === "cutting"
                            ? "text-secondary"
                            : "text-tertiary"
                        }`}
                      >
                        {row.downfeedMmMin.toFixed(1)}{" "}
                        <span className="text-outline text-[10px] font-normal font-sans">
                          mm/m
                        </span>
                      </div>
                      <div className="text-[10px] text-outline">
                        {row.cutSpeedM2H.toFixed(1)} m²/h
                      </div>
                    </td>
                  )}

                  {/* Wear Rate */}
                  {visibleCols.wearRate && (
                    <td className="px-space-sm py-2 text-right font-data-metric font-mono tabular-nums">
                      <span
                        className={
                          row.status === "warning"
                            ? "text-amber-300"
                            : row.isError
                            ? "text-outline"
                            : row.status === "completed"
                            ? "text-tertiary"
                            : "text-on-surface-variant"
                        }
                      >
                        {row.wearRateMM2}
                      </span>{" "}
                      {row.wearRateMM2 !== "--" && (
                        <span className="text-outline text-[10px] font-sans">m/m²</span>
                      )}
                    </td>
                  )}

                  {/* Operator */}
                  {visibleCols.operator && (
                    <td className="px-space-sm py-2 font-mono text-[11px]">
                      <div className="text-on-surface font-medium">{row.operator}</div>
                      <div className="text-outline text-[10px]">Plant 01</div>
                    </td>
                  )}

                  {/* Plan vs Actual */}
                  {visibleCols.planActual && (
                    <td className="px-space-sm py-2 font-data-metric font-mono text-[11px]">
                      <div
                        className={
                          row.isError || row.isDelay ? "text-error font-medium" : "text-on-surface"
                        }
                      >
                        {row.elapsedTime}{" "}
                        <span className="text-outline">/ {row.plannedTime}</span>
                      </div>
                      <div
                        className={`text-[10px] ${
                          row.isError
                            ? "text-error"
                            : row.isDelay
                            ? "text-outline"
                            : row.status === "cutting"
                            ? "text-secondary"
                            : "text-tertiary"
                        }`}
                      >
                        {row.scheduleNote}
                      </div>
                    </td>
                  )}

                  {/* Actions */}
                  {visibleCols.actions && (
                    <td className="px-space-md py-2 text-right">
                      <div className="flex items-center justify-end gap-1">
                        <button
                          type="button"
                          onClick={() => setInspectingOp(row)}
                          className="p-1 rounded bg-surface-container-highest hover:text-secondary text-outline transition-colors"
                          title="Inspect Telemetry"
                        >
                          <span className="material-symbols-outlined text-[16px]">
                            monitoring
                          </span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setLayoutOp(row)}
                          className="p-1 rounded bg-surface-container-highest hover:text-secondary text-outline transition-colors"
                          title="Slab Layout"
                        >
                          <span className="material-symbols-outlined text-[16px]">
                            grid_view
                          </span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            if (onNotify) {
                              onNotify(`Exporting telemetry stream for ${row.opNumber}`, "file_download");
                            }
                          }}
                          className="p-1 rounded bg-surface-container-highest hover:text-secondary text-outline transition-colors"
                          title="Export Row Data"
                        >
                          <span className="material-symbols-outlined text-[16px]">
                            file_download
                          </span>
                        </button>
                      </div>
                    </td>
                  )}
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {/* TABLE PAGINATION & GRANULAR RECORD SUMMARY (HTML lines 786-802) */}
      <div className="flex flex-wrap items-center justify-between gap-space-sm px-space-xs font-label-sm text-[11px] text-outline font-mono">
        <div className="flex items-center gap-space-sm">
          <span>
            Showing <strong className="text-on-surface font-data-metric">1 - {filteredData.length}</strong> of{" "}
            <strong className="text-on-surface font-data-metric">115</strong> operations
          </span>
          <span className="h-3 w-px bg-outline-variant" />
          <span>
            Filtered: <strong className="text-secondary font-data-metric">4 Active</strong>,{" "}
            <strong className="text-tertiary font-data-metric">3 Completed</strong>,{" "}
            <strong className="text-error font-data-metric">1 Alarm</strong>
          </span>
        </div>

        <div className="flex items-center gap-1 font-data-metric">
          <button
            type="button"
            disabled={currentPage === 1}
            onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
            className="px-2 py-1 rounded bg-surface-container text-outline hover:text-on-surface disabled:opacity-40 transition-colors"
          >
            PREV
          </button>
          <button
            type="button"
            onClick={() => setCurrentPage(1)}
            className={`px-2.5 py-1 rounded ${
              currentPage === 1
                ? "bg-primary text-on-primary font-bold"
                : "bg-surface-container text-outline hover:text-on-surface"
            }`}
          >
            1
          </button>
          <button
            type="button"
            onClick={() => setCurrentPage(2)}
            className={`px-2.5 py-1 rounded ${
              currentPage === 2
                ? "bg-primary text-on-primary font-bold"
                : "bg-surface-container text-outline hover:text-on-surface"
            }`}
          >
            2
          </button>
          <button
            type="button"
            onClick={() => setCurrentPage(3)}
            className={`px-2.5 py-1 rounded ${
              currentPage === 3
                ? "bg-primary text-on-primary font-bold"
                : "bg-surface-container text-outline hover:text-on-surface"
            }`}
          >
            3
          </button>
          <span className="px-1 text-outline">...</span>
          <button
            type="button"
            onClick={() => setCurrentPage(15)}
            className="px-2.5 py-1 rounded bg-surface-container text-outline hover:text-on-surface"
          >
            15
          </button>
          <button
            type="button"
            onClick={() => setCurrentPage((p) => Math.min(15, p + 1))}
            className="px-2 py-1 rounded bg-surface-container text-outline hover:text-on-surface transition-colors"
          >
            NEXT
          </button>
        </div>
      </div>

      {/* INSPECT TELEMETRY MODAL */}
      {inspectingOp && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-xs p-4">
          <div className="bg-surface-container border border-outline-variant rounded-lg max-w-xl w-full p-space-lg space-y-space-md shadow-2xl animate-in fade-in zoom-in-95">
            <div className="flex items-start justify-between border-b border-outline-variant/60 pb-3">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded bg-secondary/10 text-secondary flex items-center justify-center">
                  <span className="material-symbols-outlined text-[18px]">monitoring</span>
                </div>
                <div>
                  <h3 className="font-headline-sm text-headline-sm text-on-surface font-mono font-bold">
                    {inspectingOp.opNumber} · Operational Telemetry Snapshot
                  </h3>
                  <span className="font-label-sm text-[10px] text-outline font-mono uppercase">
                    {inspectingOp.sawUnit} · Block {inspectingOp.blockCode}
                  </span>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setInspectingOp(null)}
                className="text-outline hover:text-on-surface"
              >
                <span className="material-symbols-outlined text-[18px]">close</span>
              </button>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 font-mono text-[11px]">
              <div className="p-2 rounded bg-surface-container-lowest border border-outline-variant/40">
                <span className="text-outline text-[10px] uppercase">Wire Batch</span>
                <div className="text-on-surface font-semibold truncate">{inspectingOp.wireSerial}</div>
              </div>
              <div className="p-2 rounded bg-surface-container-lowest border border-outline-variant/40">
                <span className="text-outline text-[10px] uppercase">Linear Feed</span>
                <div className="text-secondary font-semibold">{inspectingOp.downfeedMmMin} mm/min</div>
              </div>
              <div className="p-2 rounded bg-surface-container-lowest border border-outline-variant/40">
                <span className="text-outline text-[10px] uppercase">Cutting Speed</span>
                <div className="text-primary font-semibold">{inspectingOp.cutSpeedM2H} m²/h</div>
              </div>
              <div className="p-2 rounded bg-surface-container-lowest border border-outline-variant/40">
                <span className="text-outline text-[10px] uppercase">Total Sawn Area</span>
                <div className="text-on-surface font-semibold">{inspectingOp.sawnAreaM2} m²</div>
              </div>
              <div className="p-2 rounded bg-surface-container-lowest border border-outline-variant/40">
                <span className="text-outline text-[10px] uppercase">Diamond Wear</span>
                <div className="text-amber-300 font-semibold">{inspectingOp.wearRateMM2} m/m²</div>
              </div>
              <div className="p-2 rounded bg-surface-container-lowest border border-outline-variant/40">
                <span className="text-outline text-[10px] uppercase">Shift Operator</span>
                <div className="text-on-surface font-semibold">{inspectingOp.operator}</div>
              </div>
            </div>

            <div className="p-3 bg-surface-container-low rounded border border-outline-variant/40 space-y-1 font-mono text-[11px]">
              <div className="flex justify-between">
                <span className="text-outline">Execution Status:</span>
                <span className="font-bold uppercase text-on-surface">{inspectingOp.statusBadge}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-outline">Plan vs Actual Runtime:</span>
                <span className="text-on-surface">{inspectingOp.elapsedTime} / {inspectingOp.plannedTime}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-outline">Schedule Health:</span>
                <span className={inspectingOp.isError || inspectingOp.isDelay ? "text-error font-semibold" : "text-tertiary font-semibold"}>
                  {inspectingOp.scheduleNote}
                </span>
              </div>
            </div>

            <div className="flex justify-end pt-space-xs border-t border-outline-variant/60">
              <button
                type="button"
                onClick={() => setInspectingOp(null)}
                className="px-space-md py-1.5 rounded bg-surface-container-high hover:bg-surface-container-highest text-on-surface font-label-sm text-[11px] uppercase font-mono"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* SLAB LAYOUT PREVIEW MODAL */}
      {layoutOp && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-xs p-4">
          <div className="bg-surface-container border border-outline-variant rounded-lg max-w-xl w-full p-space-lg space-y-space-md shadow-2xl animate-in fade-in zoom-in-95">
            <div className="flex items-start justify-between border-b border-outline-variant/60 pb-3">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded bg-secondary/10 text-secondary flex items-center justify-center">
                  <span className="material-symbols-outlined text-[18px]">grid_view</span>
                </div>
                <div>
                  <h3 className="font-headline-sm text-headline-sm text-on-surface font-mono font-bold">
                    Slab Layout &amp; Kerf Matrix: {layoutOp.blockCode}
                  </h3>
                  <span className="font-label-sm text-[10px] text-outline font-mono uppercase">
                    {layoutOp.stoneMaterial} ({layoutOp.hardness}) · {layoutOp.dimensionsMm}
                  </span>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setLayoutOp(null)}
                className="text-outline hover:text-on-surface"
              >
                <span className="material-symbols-outlined text-[18px]">close</span>
              </button>
            </div>

            <div className="space-y-3 font-mono text-[11px]">
              <div className="flex justify-between items-center text-outline">
                <span>Total Yield: <strong className="text-on-surface">{layoutOp.slabsCount} Slabs</strong></span>
                <span>Nominal Thickness: <strong className="text-secondary">{layoutOp.slabThicknessMm} mm</strong></span>
                <span>Wire Kerf Loss: <strong className="text-tertiary">2.3 mm/cut</strong></span>
              </div>

              {/* Graphic Block Cross-Section Representation */}
              <div className="p-3 bg-surface-container-lowest rounded border border-outline-variant/40 space-y-2">
                <div className="flex items-center justify-between text-[10px] text-outline">
                  <span>← Gang Infeed Datum (Wire #1)</span>
                  <span>Gang Outfeed Datum (Wire #{layoutOp.slabsCount}) →</span>
                </div>
                <div className="h-12 w-full bg-surface-container flex items-center gap-[2px] p-1 rounded overflow-hidden">
                  {Array.from({ length: Math.min(48, layoutOp.slabsCount) }).map((_, idx) => (
                    <div
                      key={idx}
                      className="h-full flex-1 bg-secondary/30 hover:bg-secondary rounded-2xs transition-colors"
                      title={`Slab #${idx + 1}: ${layoutOp.slabThicknessMm}mm`}
                    />
                  ))}
                </div>
                <div className="text-[10px] text-outline text-center">
                  Showing cross-section slice distribution for {layoutOp.blockCode} across multi-wire gang
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2 text-[10px]">
                <div className="p-2 rounded bg-surface-container-low border border-outline-variant/30">
                  <span className="text-outline uppercase">Calculated Yield Area:</span>
                  <div className="text-on-surface font-bold text-sm">{layoutOp.sawnAreaM2} m²</div>
                </div>
                <div className="p-2 rounded bg-surface-container-low border border-outline-variant/30">
                  <span className="text-outline uppercase">Assigned Saw:</span>
                  <div className="text-secondary font-bold text-sm">{layoutOp.sawUnit}</div>
                </div>
              </div>
            </div>

            <div className="flex justify-end pt-space-xs border-t border-outline-variant/60">
              <button
                type="button"
                onClick={() => setLayoutOp(null)}
                className="px-space-md py-1.5 rounded bg-surface-container-high hover:bg-surface-bright text-on-surface font-label-sm text-[11px] uppercase font-mono"
              >
                Close Preview
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}

