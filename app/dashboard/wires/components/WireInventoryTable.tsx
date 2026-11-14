"use client";

import { useState, useMemo } from "react";

export type WireStatus = "ALL" | "IN_SERVICE" | "INSPECTION" | "IN_STORAGE" | "RETIRED";
export type WireStateFilter = "ALL" | "FIRST_USE" | "SECOND_USE";

export interface WireBatchItem {
  id: string;
  serial: string;
  spoolNumber: string;
  setTag: string;
  manufacturer: string;
  beadSpec: string;
  specSubtext: string;
  assignedSaw: string;
  sawShort: string;
  wireState: "First Use" | "Second Use";
  cuttingDirection: "Bi-Dir (Osc)" | "CW Fwd" | "CCW Rev" | "Standby" | "Archived";
  a1LengthM: number;
  a2LengthM: number;
  totalLengthM: number;
  totalOps: number;
  weldsCount: number;
  lifetimeAreaM2: number;
  consumptionRateMM2: number | null;
  beadDiameterMm: number;
  status: "IN_SERVICE" | "INSPECTION" | "IN_STORAGE" | "RETIRED";
  statusBadge: string;
}

const INITIAL_BATCHES: WireBatchItem[] = [
  {
    id: "batch-1",
    serial: "BL60LF25121507CEB",
    spoolNumber: "Spool #109",
    setTag: "Set 01-A",
    manufacturer: "Diamant Boart",
    beadSpec: "7.3mm · 36 b/m",
    specSubtext: "Conc 35 · Sintered Co-Br",
    assignedSaw: "Saw #01 (DF2000)",
    sawShort: "Saw #01",
    wireState: "First Use",
    cuttingDirection: "Bi-Dir (Osc)",
    a1LengthM: 645,
    a2LengthM: 645,
    totalLengthM: 1290,
    totalOps: 18,
    weldsCount: 0,
    lifetimeAreaM2: 3367.3,
    consumptionRateMM2: 3.83,
    beadDiameterMm: 6.52,
    status: "IN_SERVICE",
    statusBadge: "IN SERVICE",
  },
  {
    id: "batch-2",
    serial: "GM72LF26010482B",
    spoolNumber: "Spool #088",
    setTag: "Set 03-B",
    manufacturer: "Tyrolit",
    beadSpec: "7.3mm · 38 b/m",
    specSubtext: "Conc 38 · Electroplated",
    assignedSaw: "Saw #03 (GM72)",
    sawShort: "Saw #03",
    wireState: "First Use",
    cuttingDirection: "Bi-Dir (Osc)",
    a1LengthM: 864,
    a2LengthM: 864,
    totalLengthM: 1728,
    totalOps: 12,
    weldsCount: 1,
    lifetimeAreaM2: 2412.8,
    consumptionRateMM2: 3.90,
    beadDiameterMm: 6.38,
    status: "IN_SERVICE",
    statusBadge: "IN SERVICE",
  },
  {
    id: "batch-3",
    serial: "BM36LF19077221C",
    spoolNumber: "Spool #073",
    setTag: "Set 05-A",
    manufacturer: "Breton Diamond",
    beadSpec: "7.3mm · 36 b/m",
    specSubtext: "Conc 32 · Sintered",
    assignedSaw: "Saw #05 (Breton)",
    sawShort: "Saw #05",
    wireState: "Second Use",
    cuttingDirection: "CW Fwd",
    a1LengthM: 356,
    a2LengthM: 356,
    totalLengthM: 712,
    totalOps: 34,
    weldsCount: 3,
    lifetimeAreaM2: 4570.7,
    consumptionRateMM2: 4.10,
    beadDiameterMm: 5.88,
    status: "INSPECTION",
    statusBadge: "INSPECT REPAIR",
  },
  {
    id: "batch-4",
    serial: "BL48LF22081190K",
    spoolNumber: "Spool #112",
    setTag: "Set 02-C",
    manufacturer: "Bidese",
    beadSpec: "6.3mm · 40 b/m",
    specSubtext: "Conc 40 · Thin Kerf",
    assignedSaw: "Saw #02 (DF1600)",
    sawShort: "Saw #02",
    wireState: "First Use",
    cuttingDirection: "Bi-Dir (Osc)",
    a1LengthM: 516,
    a2LengthM: 516,
    totalLengthM: 1032,
    totalOps: 9,
    weldsCount: 0,
    lifetimeAreaM2: 1890.2,
    consumptionRateMM2: 3.65,
    beadDiameterMm: 6.15,
    status: "IN_SERVICE",
    statusBadge: "IN SERVICE",
  },
  {
    id: "batch-5",
    serial: "BL70LF19011923ERR",
    spoolNumber: "Spool #140",
    setTag: "Standby Rack 4",
    manufacturer: "Dellas Diamond",
    beadSpec: "7.3mm · 36 b/m",
    specSubtext: "Conc 36 · Fast Cut Hybrid",
    assignedSaw: "Unassigned (Storage)",
    sawShort: "Unassigned",
    wireState: "First Use",
    cuttingDirection: "Standby",
    a1LengthM: 752.5,
    a2LengthM: 752.5,
    totalLengthM: 1505,
    totalOps: 0,
    weldsCount: 0,
    lifetimeAreaM2: 0.0,
    consumptionRateMM2: null,
    beadDiameterMm: 7.30,
    status: "IN_STORAGE",
    statusBadge: "IN STORAGE",
  },
  {
    id: "batch-6",
    serial: "BL60LF24090114OLD",
    spoolNumber: "Spool #052",
    setTag: "Decommissioned",
    manufacturer: "Diamant Boart",
    beadSpec: "7.3mm · 36 b/m",
    specSubtext: "Exhausted Matrix Core",
    assignedSaw: "Previously Saw #01",
    sawShort: "Archived",
    wireState: "Second Use",
    cuttingDirection: "Archived",
    a1LengthM: 645,
    a2LengthM: 645,
    totalLengthM: 1290,
    totalOps: 41,
    weldsCount: 4,
    lifetimeAreaM2: 5140.0,
    consumptionRateMM2: 4.02,
    beadDiameterMm: 5.74,
    status: "RETIRED",
    statusBadge: "RETIRED",
  },
  {
    id: "batch-7",
    serial: "GM72LF25110091X",
    spoolNumber: "Spool #095",
    setTag: "Set 04-A",
    manufacturer: "Tyrolit",
    beadSpec: "7.3mm · 36 b/m",
    specSubtext: "Conc 35 · Sintered Co-Br",
    assignedSaw: "Saw #04 (DF2000)",
    sawShort: "Saw #04",
    wireState: "First Use",
    cuttingDirection: "Bi-Dir (Osc)",
    a1LengthM: 720,
    a2LengthM: 720,
    totalLengthM: 1440,
    totalOps: 15,
    weldsCount: 1,
    lifetimeAreaM2: 2810.5,
    consumptionRateMM2: 3.88,
    beadDiameterMm: 6.45,
    status: "IN_SERVICE",
    statusBadge: "IN SERVICE",
  },
  {
    id: "batch-8",
    serial: "PD48LF26021980M",
    spoolNumber: "Spool #101",
    setTag: "Standby Rack 2",
    manufacturer: "Pedrini Diamond",
    beadSpec: "6.3mm · 40 b/m",
    specSubtext: "Conc 42 · Ultra Fast",
    assignedSaw: "Unassigned (Storage)",
    sawShort: "Unassigned",
    wireState: "First Use",
    cuttingDirection: "Standby",
    a1LengthM: 576,
    a2LengthM: 576,
    totalLengthM: 1152,
    totalOps: 0,
    weldsCount: 0,
    lifetimeAreaM2: 0.0,
    consumptionRateMM2: null,
    beadDiameterMm: 6.30,
    status: "IN_STORAGE",
    statusBadge: "IN STORAGE",
  },
];

interface WireInventoryTableProps {
  onNotify?: (message: string, icon?: string, isError?: boolean) => void;
}

export default function WireInventoryTable({ onNotify }: WireInventoryTableProps) {
  const [batches, setBatches] = useState<WireBatchItem[]>(INITIAL_BATCHES);
  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<WireStatus>("ALL");
  const [sawFilter, setSawFilter] = useState("ALL");
  const [wireStateFilter, setWireStateFilter] = useState<WireStateFilter>("ALL");
  const [currentPage, setCurrentPage] = useState(1);
  const itemsPerPage = 6;

  // Modals state
  const [showRegisterModal, setShowRegisterModal] = useState(false);
  const [showWearModal, setShowWearModal] = useState<WireBatchItem | null>(null);
  const [newReadingDia, setNewReadingDia] = useState<string>("");
  const [showMountModal, setShowMountModal] = useState<WireBatchItem | null>(null);
  const [targetSawForMount, setTargetSawForMount] = useState("Saw #01 (DF2000)");

  // Form state for Register Modal
  const [formSerial, setFormSerial] = useState("");
  const [formManufacturer, setFormManufacturer] = useState("Diamant Boart");
  const [formSpec, setFormSpec] = useState("7.3mm · 36 b/m");
  const [formSaw, setFormSaw] = useState("Saw #01 (DF2000)");
  const [formTotalLength, setFormTotalLength] = useState("1290");

  // Filtering
  const filteredBatches = useMemo(() => {
    return batches.filter((b) => {
      // 1. Text Search
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase().trim();
        const matchesSerial = b.serial.toLowerCase().includes(q);
        const matchesSpec = b.beadSpec.toLowerCase().includes(q) || b.specSubtext.toLowerCase().includes(q);
        const matchesMfr = b.manufacturer.toLowerCase().includes(q);
        const matchesSaw = b.assignedSaw.toLowerCase().includes(q);
        const matchesSpool = b.spoolNumber.toLowerCase().includes(q);
        if (!matchesSerial && !matchesSpec && !matchesMfr && !matchesSaw && !matchesSpool) {
          return false;
        }
      }

      // 2. Status Filter
      if (statusFilter !== "ALL" && b.status !== statusFilter) {
        return false;
      }

      // 3. Saw Machine Filter
      if (sawFilter !== "ALL") {
        if (!b.assignedSaw.toLowerCase().includes(sawFilter.toLowerCase())) {
          return false;
        }
      }

      // 4. Wire State Filter
      if (wireStateFilter !== "ALL") {
        const expected = wireStateFilter === "FIRST_USE" ? "First Use" : "Second Use";
        if (b.wireState !== expected) {
          return false;
        }
      }

      return true;
    });
  }, [batches, searchQuery, statusFilter, sawFilter, wireStateFilter]);

  // Pagination
  const totalPages = Math.ceil(filteredBatches.length / itemsPerPage) || 1;
  const paginatedBatches = useMemo(() => {
    const start = (currentPage - 1) * itemsPerPage;
    return filteredBatches.slice(start, start + itemsPerPage);
  }, [filteredBatches, currentPage]);

  const handleRegisterBatch = (e: React.FormEvent) => {
    e.preventDefault();
    if (!formSerial.trim()) {
      onNotify?.("Batch serial number is required", "error", true);
      return;
    }

    const totalLen = parseFloat(formTotalLength) || 1200;
    const halfLen = totalLen / 2;

    const newBatch: WireBatchItem = {
      id: `batch-${Date.now()}`,
      serial: formSerial.trim().toUpperCase(),
      spoolNumber: `Spool #${Math.floor(100 + Math.random() * 900)}`,
      setTag: "New Intake",
      manufacturer: formManufacturer,
      beadSpec: formSpec,
      specSubtext: "Factory Calibration Validated",
      assignedSaw: formSaw,
      sawShort: formSaw.split(" ")[0] || "Saw",
      wireState: "First Use",
      cuttingDirection: "Bi-Dir (Osc)",
      a1LengthM: halfLen,
      a2LengthM: halfLen,
      totalLengthM: totalLen,
      totalOps: 0,
      weldsCount: 0,
      lifetimeAreaM2: 0,
      consumptionRateMM2: null,
      beadDiameterMm: 7.30,
      status: "IN_STORAGE",
      statusBadge: "IN STORAGE",
    };

    setBatches((prev) => [newBatch, ...prev]);
    setShowRegisterModal(false);
    setFormSerial("");
    onNotify?.(`New diamond wire batch registered: ${newBatch.serial}`, "add_task", false);
  };

  const handleLogWearReading = () => {
    if (!showWearModal) return;
    const dia = parseFloat(newReadingDia);
    if (isNaN(dia) || dia < 4.0 || dia > 8.0) {
      onNotify?.("Please enter a valid bead diameter between 4.00mm and 8.00mm", "error", true);
      return;
    }

    setBatches((prev) =>
      prev.map((b) => {
        if (b.id === showWearModal.id) {
          const isRetire = dia < 5.80;
          return {
            ...b,
            beadDiameterMm: dia,
            status: isRetire ? "RETIRED" : dia < 6.0 ? "INSPECTION" : b.status,
            statusBadge: isRetire ? "RETIRED" : dia < 6.0 ? "INSPECT REPAIR" : b.statusBadge,
          };
        }
        return b;
      })
    );

    setShowWearModal(null);
    setNewReadingDia("");
    onNotify?.(
      `Caliber wear logged for ${showWearModal.serial}: ${dia.toFixed(2)} mm`,
      "edit_note",
      false
    );
  };

  const handleMountLoop = () => {
    if (!showMountModal) return;
    setBatches((prev) =>
      prev.map((b) => {
        if (b.id === showMountModal.id) {
          return {
            ...b,
            assignedSaw: targetSawForMount,
            sawShort: targetSawForMount.split(" ")[0] || "Saw",
            status: "IN_SERVICE",
            statusBadge: "IN SERVICE",
            cuttingDirection: "Bi-Dir (Osc)",
          };
        }
        return b;
      })
    );
    setShowMountModal(null);
    onNotify?.(
      `Wire batch ${showMountModal.serial} successfully mounted to ${targetSawForMount}`,
      "precision_manufacturing",
      false
    );
  };

  return (
    <div className="bg-surface-container rounded overflow-hidden border border-outline-variant/30">
      {/* Header and Filter Controls */}
      <div className="p-space-md bg-surface-container-low flex flex-col md:flex-row md:items-center justify-between gap-space-sm border-b border-outline-variant/30">
        <div className="flex items-center gap-space-sm">
          <span className="font-headline-sm text-headline-sm text-on-surface">
            Diamond Wire Batches &amp; Loop Sets Master Registry
          </span>
          <span className="px-2 py-0.5 rounded font-label-sm text-[10px] bg-surface-container-highest text-on-surface-variant font-data-metric font-mono">
            {filteredBatches.length} BATCHES LOGGED
          </span>
        </div>

        {/* Filter Bar: Status, Saw, Wire State, Search, and Action */}
        <div className="flex items-center gap-space-sm flex-wrap font-mono text-[11px]">
          {/* Status Filter */}
          <div className="relative">
            <span className="material-symbols-outlined absolute left-2 top-1/2 -translate-y-1/2 text-[15px] text-outline pointer-events-none">
              filter_list
            </span>
            <select
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value as WireStatus);
                setCurrentPage(1);
              }}
              className="bg-surface-container-lowest text-on-surface pl-7 pr-8 py-1 rounded appearance-none focus:outline-none focus:bg-surface-container-high transition-colors cursor-pointer border border-outline-variant/30"
            >
              <option value="ALL">All Statuses</option>
              <option value="IN_SERVICE">In Service</option>
              <option value="INSPECTION">Inspection Needed</option>
              <option value="IN_STORAGE">In Storage</option>
              <option value="RETIRED">Retired</option>
            </select>
            <span className="material-symbols-outlined absolute right-1.5 top-1/2 -translate-y-1/2 text-[14px] text-outline pointer-events-none">
              expand_more
            </span>
          </div>

          {/* Saw Machine Filter */}
          <div className="relative">
            <span className="material-symbols-outlined absolute left-2 top-1/2 -translate-y-1/2 text-[15px] text-outline pointer-events-none">
              precision_manufacturing
            </span>
            <select
              value={sawFilter}
              onChange={(e) => {
                setSawFilter(e.target.value);
                setCurrentPage(1);
              }}
              className="bg-surface-container-lowest text-on-surface pl-7 pr-8 py-1 rounded appearance-none focus:outline-none focus:bg-surface-container-high transition-colors cursor-pointer border border-outline-variant/30"
            >
              <option value="ALL">All Saws</option>
              <option value="Saw #01">Saw #01 (DF2000)</option>
              <option value="Saw #02">Saw #02 (DF1600)</option>
              <option value="Saw #03">Saw #03 (GM72)</option>
              <option value="Saw #04">Saw #04 (DF2000)</option>
              <option value="Saw #05">Saw #05 (Breton)</option>
              <option value="Unassigned">In Storage / Unassigned</option>
            </select>
            <span className="material-symbols-outlined absolute right-1.5 top-1/2 -translate-y-1/2 text-[14px] text-outline pointer-events-none">
              expand_more
            </span>
          </div>

          {/* Wire State Filter */}
          <div className="relative">
            <select
              value={wireStateFilter}
              onChange={(e) => {
                setWireStateFilter(e.target.value as WireStateFilter);
                setCurrentPage(1);
              }}
              className="bg-surface-container-lowest text-on-surface px-3 py-1 rounded appearance-none focus:outline-none focus:bg-surface-container-high transition-colors cursor-pointer border border-outline-variant/30"
            >
              <option value="ALL">All Wire States</option>
              <option value="FIRST_USE">First Use (Nominal)</option>
              <option value="SECOND_USE">Second Use (Turned)</option>
            </select>
          </div>

          {/* Search Input */}
          <div className="relative">
            <span className="material-symbols-outlined absolute left-2 top-1/2 -translate-y-1/2 text-[15px] text-outline pointer-events-none">
              search
            </span>
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                setCurrentPage(1);
              }}
              placeholder="Filter batch serial or spec..."
              className="bg-surface-container-lowest text-on-surface pl-7 pr-3 py-1 rounded placeholder:text-outline focus:outline-none focus:bg-surface-container-high transition-colors w-52 border border-outline-variant/30"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery("")}
                className="absolute right-2 top-1/2 -translate-y-1/2 text-outline hover:text-on-surface"
              >
                <span className="material-symbols-outlined text-[12px]">close</span>
              </button>
            )}
          </div>

          {/* Register Batch Button */}
          <button
            type="button"
            onClick={() => setShowRegisterModal(true)}
            className="bg-secondary text-on-secondary px-space-sm py-1 rounded font-label-sm text-label-sm uppercase font-semibold flex items-center gap-1 hover:bg-secondary-fixed transition-colors cursor-pointer"
          >
            <span className="material-symbols-outlined text-[15px]">add</span>
            <span>Register Batch</span>
          </button>
        </div>
      </div>

      {/* Main Table */}
      <div className="overflow-x-auto">
        <table className="w-full text-left font-data-table text-data-table border-collapse font-mono">
          <thead>
            <tr className="bg-surface-container-low text-outline uppercase font-label-sm text-[11px] tracking-wider select-none border-b border-outline-variant/40">
              <th className="py-2.5 px-3">Batch Serial</th>
              <th className="py-2.5 px-3">Saw Machine</th>
              <th className="py-2.5 px-3">Wire State</th>
              <th className="py-2.5 px-3">Cutting Direction</th>
              <th className="py-2.5 px-3 text-right">Spools (A1 / A2)</th>
              <th className="py-2.5 px-3 text-right">Total Ops</th>
              <th className="py-2.5 px-3 text-right">Lifetime Area (m²)</th>
              <th className="py-2.5 px-3 text-right">Consumption Rate</th>
              <th className="py-2.5 px-3 text-right">Bead Ø</th>
              <th className="py-2.5 px-3 text-center">Status</th>
              <th className="py-2.5 px-3 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-surface-container-high/40 text-[12px]">
            {paginatedBatches.length === 0 ? (
              <tr>
                <td colSpan={11} className="py-8 text-center text-outline">
                  No wire batch sets found matching your filter criteria.
                </td>
              </tr>
            ) : (
              paginatedBatches.map((row) => {
                const isRetired = row.status === "RETIRED";
                const isInspection = row.status === "INSPECTION";
                const isStorage = row.status === "IN_STORAGE";

                return (
                  <tr
                    key={row.id}
                    className={`hover:bg-surface-container-high/60 transition-colors ${
                      isRetired ? "opacity-60" : ""
                    } ${isInspection ? "bg-error/5" : ""}`}
                  >
                    {/* Batch Serial */}
                    <td className="py-2.5 px-3">
                      <div
                        className={`font-bold font-data-table ${
                          isRetired
                            ? "text-on-surface"
                            : isStorage
                            ? "text-on-surface-variant"
                            : "text-secondary"
                        }`}
                      >
                        {row.serial}
                      </div>
                      <div className="text-[10px] text-outline font-label-sm">
                        {row.spoolNumber} · {row.setTag} · {row.manufacturer}
                      </div>
                    </td>

                    {/* Saw Machine */}
                    <td className="py-2.5 px-3">
                      <span
                        className={`px-1.5 py-0.5 rounded font-label-sm text-[10px] border ${
                          isStorage
                            ? "bg-surface-container text-outline border-outline/30"
                            : isInspection
                            ? "bg-error/10 text-error border-error/30"
                            : "bg-surface-container-highest text-on-surface-variant border-outline-variant/30"
                        }`}
                      >
                        {row.assignedSaw}
                      </span>
                    </td>

                    {/* Wire State */}
                    <td className="py-2.5 px-3">
                      <span
                        className={`text-[11px] font-semibold ${
                          row.wireState === "First Use"
                            ? "text-tertiary"
                            : "text-secondary"
                        }`}
                      >
                        {row.wireState}
                      </span>
                    </td>

                    {/* Cutting Direction */}
                    <td className="py-2.5 px-3">
                      <span className="text-on-surface-variant text-[11px]">
                        {row.cuttingDirection}
                      </span>
                    </td>

                    {/* Spool Lengths (A1 / A2) */}
                    <td className="py-2.5 px-3 text-right tabular-nums text-on-surface">
                      <div>
                        {row.totalLengthM.toLocaleString()}{" "}
                        <span className="text-[10px] text-outline">m</span>
                      </div>
                      <div className="text-[10px] text-outline">
                        A1:{row.a1LengthM}m · A2:{row.a2LengthM}m
                      </div>
                    </td>

                    {/* Total Ops */}
                    <td className="py-2.5 px-3 text-right tabular-nums">
                      <span className="text-on-surface">{row.totalOps} ops</span>
                      <span className="text-[10px] text-outline block">
                        {row.weldsCount} {row.weldsCount === 1 ? "weld" : "welds"}
                      </span>
                    </td>

                    {/* Lifetime Area Cut */}
                    <td className="py-2.5 px-3 text-right tabular-nums text-on-surface">
                      {row.lifetimeAreaM2 > 0 ? (
                        row.lifetimeAreaM2.toLocaleString(undefined, {
                          minimumFractionDigits: 1,
                          maximumFractionDigits: 1,
                        })
                      ) : (
                        <span className="text-outline">0.0</span>
                      )}
                    </td>

                    {/* Consumption Rate */}
                    <td className="py-2.5 px-3 text-right tabular-nums font-semibold">
                      {row.consumptionRateMM2 ? (
                        <span
                          className={
                            row.consumptionRateMM2 > 4.0
                              ? "text-error"
                              : row.consumptionRateMM2 < 3.85
                              ? "text-tertiary"
                              : "text-secondary"
                          }
                        >
                          {row.consumptionRateMM2.toFixed(2)} m/m²
                        </span>
                      ) : (
                        <span className="text-outline">—</span>
                      )}
                    </td>

                    {/* Caliber Bead Ø */}
                    <td className="py-2.5 px-3 text-right tabular-nums font-bold">
                      <span
                        className={
                          row.beadDiameterMm < 5.8
                            ? "text-outline"
                            : row.beadDiameterMm < 6.0
                            ? "text-error"
                            : row.beadDiameterMm >= 7.0
                            ? "text-tertiary"
                            : "text-on-surface"
                        }
                      >
                        {row.beadDiameterMm.toFixed(2)} mm
                      </span>
                    </td>

                    {/* Status */}
                    <td className="py-2.5 px-3 text-center">
                      {row.status === "IN_SERVICE" && (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full font-label-sm text-[10px] bg-tertiary/10 text-tertiary border border-tertiary/20">
                          <span className="w-1.5 h-1.5 rounded-full bg-tertiary" />
                          IN SERVICE
                        </span>
                      )}
                      {row.status === "INSPECTION" && (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full font-label-sm text-[10px] bg-error/15 text-error border border-error/30 animate-pulse">
                          <span className="w-1.5 h-1.5 rounded-full bg-error" />
                          INSPECT REPAIR
                        </span>
                      )}
                      {row.status === "IN_STORAGE" && (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full font-label-sm text-[10px] bg-outline/10 text-outline border border-outline/20">
                          <span className="w-1.5 h-1.5 rounded-full bg-outline" />
                          IN STORAGE
                        </span>
                      )}
                      {row.status === "RETIRED" && (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full font-label-sm text-[10px] bg-surface-variant text-outline border border-outline-variant/30">
                          RETIRED
                        </span>
                      )}
                    </td>

                    {/* Actions */}
                    <td className="py-2.5 px-3 text-right">
                      <div className="flex items-center justify-end gap-1">
                        {isStorage ? (
                          <button
                            type="button"
                            onClick={() => setShowMountModal(row)}
                            className="px-2 py-0.5 bg-secondary text-on-secondary rounded font-label-sm text-[10px] uppercase font-semibold hover:bg-secondary-fixed transition-colors cursor-pointer"
                            title="Mount to Machine"
                          >
                            Mount Loop
                          </button>
                        ) : (
                          <>
                            <button
                              type="button"
                              onClick={() => {
                                onNotify?.(
                                  `Initiated multi-point caliper check for ${row.serial}`,
                                  "tune",
                                  false
                                );
                              }}
                              className="p-1 hover:bg-surface-container-highest text-outline hover:text-secondary rounded transition-colors"
                              title="Calibrate Laser Caliper"
                            >
                              <span className="material-symbols-outlined text-[16px]">
                                tune
                              </span>
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setShowWearModal(row);
                                setNewReadingDia(row.beadDiameterMm.toFixed(2));
                              }}
                              className="p-1 hover:bg-surface-container-highest text-outline hover:text-on-surface rounded transition-colors"
                              title="Log Wear Reading"
                            >
                              <span className="material-symbols-outlined text-[16px]">
                                edit_note
                              </span>
                            </button>
                          </>
                        )}

                        {isInspection && (
                          <button
                            type="button"
                            onClick={() => {
                              setBatches((prev) =>
                                prev.map((b) =>
                                  b.id === row.id
                                    ? {
                                        ...b,
                                        status: "RETIRED",
                                        statusBadge: "RETIRED",
                                      }
                                    : b
                                )
                              );
                              onNotify?.(
                                `Batch ${row.serial} retired and archived.`,
                                "cancel",
                                false
                              );
                            }}
                            className="p-1 hover:bg-error-container text-error rounded transition-colors"
                            title="Retire Batch Immediately"
                          >
                            <span className="material-symbols-outlined text-[16px]">
                              cancel
                            </span>
                          </button>
                        )}

                        <button
                          type="button"
                          onClick={() => {
                            onNotify?.(
                              `Viewing full audit trail for ${row.serial} (${row.manufacturer})`,
                              "info",
                              false
                            );
                          }}
                          className="p-1 hover:bg-surface-container-highest text-outline hover:text-on-surface rounded transition-colors"
                          title="Options"
                        >
                          <span className="material-symbols-outlined text-[16px]">
                            more_vert
                          </span>
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {/* Pagination Strip */}
      <div className="p-space-sm bg-surface-container-low flex items-center justify-between text-body-sm font-label-sm text-[11px] text-outline font-mono border-t border-outline-variant/30">
        <div>
          Showing {paginatedBatches.length} of {filteredBatches.length} registered sets in active plant inventory
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={currentPage <= 1}
            onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
            className="px-2 py-1 bg-surface-container rounded hover:bg-surface-container-high transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
          >
            Previous
          </button>
          <span className="font-data-metric text-on-surface tabular-nums">
            Page {currentPage} / {totalPages}
          </span>
          <button
            type="button"
            disabled={currentPage >= totalPages}
            onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
            className="px-2 py-1 bg-surface-container rounded hover:bg-surface-container-high transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
          >
            Next
          </button>
        </div>
      </div>

      {/* MODAL 1: REGISTER BATCH */}
      {showRegisterModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-surface-container-lowest/80 backdrop-blur-sm p-4">
          <div className="bg-surface-container-low border border-outline-variant rounded-lg max-w-md w-full p-space-lg space-y-space-md shadow-2xl animate-in fade-in zoom-in-95 duration-150">
            <div className="flex items-center justify-between border-b border-outline-variant/60 pb-3">
              <div className="flex items-center gap-2">
                <span className="material-symbols-outlined text-secondary text-[20px]">
                  add_circle
                </span>
                <h3 className="font-headline-sm text-headline-sm text-on-surface">
                  Register Diamond Wire Batch
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setShowRegisterModal(false)}
                className="text-outline hover:text-on-surface p-1 rounded"
              >
                <span className="material-symbols-outlined text-[18px]">close</span>
              </button>
            </div>

            <form onSubmit={handleRegisterBatch} className="space-y-3 font-mono text-[11px]">
              <div>
                <label className="text-outline block mb-1">BATCH SERIAL NUMBER *</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. BL60LF25121901CEB"
                  value={formSerial}
                  onChange={(e) => setFormSerial(e.target.value)}
                  className="w-full bg-surface-container-lowest border border-outline-variant px-3 py-1.5 rounded text-on-surface focus:outline-none focus:border-secondary"
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="text-outline block mb-1">MANUFACTURER</label>
                  <select
                    value={formManufacturer}
                    onChange={(e) => setFormManufacturer(e.target.value)}
                    className="w-full bg-surface-container-lowest border border-outline-variant px-2 py-1.5 rounded text-on-surface focus:outline-none focus:border-secondary"
                  >
                    <option value="Diamant Boart">Diamant Boart</option>
                    <option value="Tyrolit">Tyrolit</option>
                    <option value="Breton Diamond">Breton Diamond</option>
                    <option value="Bidese">Bidese</option>
                    <option value="Dellas Diamond">Dellas Diamond</option>
                  </select>
                </div>

                <div>
                  <label className="text-outline block mb-1">BEAD SPECIFICATION</label>
                  <select
                    value={formSpec}
                    onChange={(e) => setFormSpec(e.target.value)}
                    className="w-full bg-surface-container-lowest border border-outline-variant px-2 py-1.5 rounded text-on-surface focus:outline-none focus:border-secondary"
                  >
                    <option value="7.3mm · 36 b/m">7.3mm · 36 b/m</option>
                    <option value="7.3mm · 38 b/m">7.3mm · 38 b/m</option>
                    <option value="6.3mm · 40 b/m">6.3mm · 40 b/m</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="text-outline block mb-1">INITIAL ASSIGNMENT</label>
                  <select
                    value={formSaw}
                    onChange={(e) => setFormSaw(e.target.value)}
                    className="w-full bg-surface-container-lowest border border-outline-variant px-2 py-1.5 rounded text-on-surface focus:outline-none focus:border-secondary"
                  >
                    <option value="Unassigned (Storage)">Unassigned (Storage)</option>
                    <option value="Saw #01 (DF2000)">Saw #01 (DF2000)</option>
                    <option value="Saw #02 (DF1600)">Saw #02 (DF1600)</option>
                    <option value="Saw #03 (GM72)">Saw #03 (GM72)</option>
                    <option value="Saw #04 (DF2000)">Saw #04 (DF2000)</option>
                    <option value="Saw #05 (Breton)">Saw #05 (Breton)</option>
                  </select>
                </div>

                <div>
                  <label className="text-outline block mb-1">TOTAL LENGTH (m)</label>
                  <input
                    type="number"
                    value={formTotalLength}
                    onChange={(e) => setFormTotalLength(e.target.value)}
                    className="w-full bg-surface-container-lowest border border-outline-variant px-3 py-1.5 rounded text-on-surface focus:outline-none focus:border-secondary"
                  />
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-outline-variant/60">
                <button
                  type="button"
                  onClick={() => setShowRegisterModal(false)}
                  className="px-3 py-1.5 rounded uppercase bg-surface-container hover:bg-surface-container-high text-on-surface"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-3 py-1.5 rounded uppercase bg-secondary text-on-secondary hover:bg-secondary-fixed font-semibold"
                >
                  Register Batch
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL 2: LOG WEAR READING */}
      {showWearModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-surface-container-lowest/80 backdrop-blur-sm p-4">
          <div className="bg-surface-container-low border border-outline-variant rounded-lg max-w-sm w-full p-space-lg space-y-space-md shadow-2xl animate-in fade-in zoom-in-95 duration-150">
            <div className="flex items-center justify-between border-b border-outline-variant/60 pb-3">
              <div className="flex items-center gap-2">
                <span className="material-symbols-outlined text-secondary text-[20px]">
                  edit_note
                </span>
                <h3 className="font-headline-sm text-headline-sm text-on-surface">
                  Log Caliber Reading
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setShowWearModal(null)}
                className="text-outline hover:text-on-surface p-1 rounded"
              >
                <span className="material-symbols-outlined text-[18px]">close</span>
              </button>
            </div>

            <div className="space-y-3 font-mono text-[11px]">
              <div>
                <span className="text-outline block text-[10px]">WIRE BATCH</span>
                <span className="text-on-surface font-bold">{showWearModal.serial}</span>
              </div>

              <div>
                <label className="text-outline block mb-1">
                  NEW BEAD DIAMETER (mm) *
                </label>
                <input
                  type="number"
                  step="0.01"
                  min="4.0"
                  max="8.0"
                  value={newReadingDia}
                  onChange={(e) => setNewReadingDia(e.target.value)}
                  placeholder="e.g. 6.35"
                  className="w-full bg-surface-container-lowest border border-outline-variant px-3 py-1.5 rounded text-on-surface text-base font-bold text-secondary focus:outline-none focus:border-secondary"
                />
                <span className="text-[10px] text-outline mt-1 block">
                  Critical limit is &lt; 5.80 mm. Current value: {showWearModal.beadDiameterMm.toFixed(2)} mm
                </span>
              </div>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-outline-variant/60">
                <button
                  type="button"
                  onClick={() => setShowWearModal(null)}
                  className="px-3 py-1.5 rounded uppercase bg-surface-container hover:bg-surface-container-high text-on-surface"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleLogWearReading}
                  className="px-3 py-1.5 rounded uppercase bg-secondary text-on-secondary hover:bg-secondary-fixed font-semibold"
                >
                  Save Caliber
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* MODAL 3: MOUNT LOOP */}
      {showMountModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-surface-container-lowest/80 backdrop-blur-sm p-4">
          <div className="bg-surface-container-low border border-outline-variant rounded-lg max-w-sm w-full p-space-lg space-y-space-md shadow-2xl animate-in fade-in zoom-in-95 duration-150">
            <div className="flex items-center justify-between border-b border-outline-variant/60 pb-3">
              <div className="flex items-center gap-2">
                <span className="material-symbols-outlined text-secondary text-[20px]">
                  precision_manufacturing
                </span>
                <h3 className="font-headline-sm text-headline-sm text-on-surface">
                  Mount Spool Loop
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setShowMountModal(null)}
                className="text-outline hover:text-on-surface p-1 rounded"
              >
                <span className="material-symbols-outlined text-[18px]">close</span>
              </button>
            </div>

            <div className="space-y-3 font-mono text-[11px]">
              <div>
                <span className="text-outline block text-[10px]">SELECTED BATCH</span>
                <span className="text-secondary font-bold">{showMountModal.serial}</span>
                <span className="text-outline text-[10px] block">{showMountModal.manufacturer} · {showMountModal.totalLengthM} m</span>
              </div>

              <div>
                <label className="text-outline block mb-1">
                  TARGET MULTI-WIRE SAW *
                </label>
                <select
                  value={targetSawForMount}
                  onChange={(e) => setTargetSawForMount(e.target.value)}
                  className="w-full bg-surface-container-lowest border border-outline-variant px-2 py-1.5 rounded text-on-surface focus:outline-none focus:border-secondary"
                >
                  <option value="Saw #01 (DF2000)">Saw #01 (DF2000)</option>
                  <option value="Saw #02 (DF1600)">Saw #02 (DF1600)</option>
                  <option value="Saw #03 (GM72)">Saw #03 (GM72)</option>
                  <option value="Saw #04 (DF2000)">Saw #04 (DF2000)</option>
                  <option value="Saw #05 (Breton)">Saw #05 (Breton)</option>
                </select>
              </div>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-outline-variant/60">
                <button
                  type="button"
                  onClick={() => setShowMountModal(null)}
                  className="px-3 py-1.5 rounded uppercase bg-surface-container hover:bg-surface-container-high text-on-surface"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleMountLoop}
                  className="px-3 py-1.5 rounded uppercase bg-secondary text-on-secondary hover:bg-secondary-fixed font-semibold"
                >
                  Confirm Mount
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

