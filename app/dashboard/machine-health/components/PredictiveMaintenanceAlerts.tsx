"use client";

import { useState, useMemo } from "react";
import type { AssetLedgerItem, SawId } from "../types";

export const INITIAL_LEDGER_ITEMS: AssetLedgerItem[] = [
  {
    id: "item-1",
    assetTag: "PULLEY-LINER-05",
    sawUnit: "Saw #05 (BM36)",
    sawId: "SAW-05",
    componentName: "Guide Pulley Rubber Liner (72-groove)",
    partNumber: "P/N: PL-72G-NBR-90A",
    loggedHours: 1240,
    rulHours: 18,
    rulPercentage: 7,
    wearMeasurement: "Wear: 3.6mm",
    subMetric: "18 hrs (7%)",
    nextServiceDue: "Tomorrow, 08:30 (18h)",
    priority: "CRITICAL DUE",
    assignedTech: "Kareem Zaki",
    status: "WARNING",
  },
  {
    id: "item-2",
    assetTag: "TENS-CYL-06",
    sawUnit: "Saw #06 (DF2200)",
    sawId: "SAW-06",
    componentName: "Hydraulic Tension Cylinder Gang B",
    partNumber: "P/N: HYD-CYL-2200-250B",
    loggedHours: 2890,
    rulHours: 12,
    rulPercentage: 15,
    wearMeasurement: "Seal Wear High",
    subMetric: "Anomaly Check",
    nextServiceDue: "Immediate (Shift End)",
    priority: "DIAGNOSTIC FAULT",
    assignedTech: "Tarek El-Sayed",
    status: "ALERT",
  },
  {
    id: "item-3",
    assetTag: "BEARING-FW-03",
    sawUnit: "Saw #03 (GM72)",
    sawId: "SAW-03",
    componentName: "Drive Flywheel Spherical Roller Bearing",
    partNumber: "P/N: SKF-23244-CC/W33",
    loggedHours: 4720,
    rulHours: 280,
    rulPercentage: 35,
    wearMeasurement: "0.22 mm/s",
    subMetric: "280 hrs (35%)",
    nextServiceDue: "Nov 14, 2024",
    priority: "ROUTINE OVERHAUL",
    assignedTech: "Mahmoud Fathy",
    status: "OK",
  },
  {
    id: "item-4",
    assetTag: "MOTOR-DRV-02",
    sawUnit: "Saw #02 (DF2000)",
    sawId: "SAW-02",
    componentName: "VFD 90kW AC Synchronous Drive Unit",
    partNumber: "P/N: ABB-ACS880-01-169A",
    loggedHours: 6120,
    rulHours: 1880,
    rulPercentage: 76,
    wearMeasurement: "IGBT Temp 58°C",
    subMetric: "1,880 hrs (76%)",
    nextServiceDue: "Dec 20, 2024",
    priority: "NORMAL",
    assignedTech: "Kareem Zaki",
    status: "OK",
  },
  {
    id: "item-5",
    assetTag: "PULLEY-LINER-01",
    sawUnit: "Saw #01 (DF2000)",
    sawId: "SAW-01",
    componentName: "Guide Pulley Grooved Rubber Liner (60-wire)",
    partNumber: "P/N: PL-60G-NBR-90A",
    loggedHours: 480,
    rulHours: 610,
    rulPercentage: 72,
    wearMeasurement: "Wear: 1.1mm",
    subMetric: "610 hrs (72%)",
    nextServiceDue: "Dec 02, 2024",
    priority: "NORMAL",
    assignedTech: "Mahmoud Fathy",
    status: "OK",
  },
  {
    id: "item-6",
    assetTag: "HYD-PUMP-04",
    sawUnit: "Saw #04 (DF1800)",
    sawId: "SAW-04",
    componentName: "High Pressure Hydraulic Gear Pump",
    partNumber: "P/N: HP-PUMP-250B",
    loggedHours: 3110,
    rulHours: 940,
    rulPercentage: 82,
    wearMeasurement: "Pressure 160 bar",
    subMetric: "940 hrs (82%)",
    nextServiceDue: "Jan 15, 2025",
    priority: "NORMAL",
    assignedTech: "Tarek El-Sayed",
    status: "OK",
  },
];

interface PredictiveMaintenanceAlertsProps {
  onOpenWorkOrder?: (sawUnit: string, component: string, assetTag: string) => void;
  onInspectSensor?: (sawId: SawId, assetTag: string) => void;
  onNotify?: (message: string, icon?: string, isError?: boolean) => void;
}

export default function PredictiveMaintenanceAlerts({
  onOpenWorkOrder,
  onInspectSensor,
  onNotify,
}: PredictiveMaintenanceAlertsProps) {
  const [items, setItems] = useState<AssetLedgerItem[]>(INITIAL_LEDGER_ITEMS);
  const [searchQuery, setSearchQuery] = useState("");
  const [priorityFilter, setPriorityFilter] = useState<string>("ALL");
  const [currentPage, setCurrentPage] = useState(1);

  // Filter items
  const filteredItems = useMemo(() => {
    return items.filter((item) => {
      const q = searchQuery.toLowerCase();
      const matchesSearch =
        !q ||
        item.assetTag.toLowerCase().includes(q) ||
        item.sawUnit.toLowerCase().includes(q) ||
        item.componentName.toLowerCase().includes(q) ||
        item.partNumber.toLowerCase().includes(q) ||
        item.assignedTech.toLowerCase().includes(q);

      const matchesPriority =
        priorityFilter === "ALL" || item.priority === priorityFilter;

      return matchesSearch && matchesPriority;
    });
  }, [items, searchQuery, priorityFilter]);

  const handleMarkReplaced = (assetTag: string) => {
    setItems((prev) =>
      prev.map((item) => {
        if (item.assetTag === assetTag) {
          return {
            ...item,
            loggedHours: 0,
            rulHours: 2400,
            rulPercentage: 100,
            wearMeasurement: "New (0.0mm)",
            subMetric: "2,400 hrs (100%)",
            nextServiceDue: "After 2,400h run",
            priority: "NORMAL",
            status: "OK",
          };
        }
        return item;
      })
    );
    onNotify?.(
      `Component ${assetTag} marked as refurbished/replaced. RUL reset to 100%.`,
      "check_circle"
    );
  };

  const handleExportCSV = () => {
    const headers = [
      "Asset Tag",
      "Saw Unit",
      "Component",
      "Part Number",
      "Logged Hours",
      "RUL Hours",
      "RUL %",
      "Next Service",
      "Priority",
      "Assigned Tech",
    ];
    const rows = filteredItems.map((item) => [
      item.assetTag,
      item.sawUnit,
      `"${item.componentName}"`,
      item.partNumber,
      item.loggedHours,
      item.rulHours,
      `${item.rulPercentage}%`,
      `"${item.nextServiceDue}"`,
      item.priority,
      item.assignedTech,
    ]);

    const csvContent =
      "data:text/csv;charset=utf-8," +
      [headers.join(","), ...rows.map((e) => e.join(","))].join("\n");

    const encodedUri = encodeURI(csvContent);
    const link = document.createElement("a");
    link.setAttribute("href", encodedUri);
    link.setAttribute("download", `predictive-maintenance-ledger-${Date.now()}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);

    onNotify?.("Predictive maintenance ledger exported to CSV", "file_download");
  };

  return (
    <div className="bg-surface-container rounded p-space-md space-y-space-md shadow-sm border border-outline-variant/30 font-mono">
      {/* Table Header Strip & Search / Filter Controls (Lines 631-650) */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2 flex-wrap">
            <span className="font-headline-sm text-headline-sm text-on-surface">
              Predictive Component Life &amp; Replacement Ledger
            </span>
            <span className="font-data-table text-data-table text-on-surface-variant bg-surface-container-highest px-2 py-0.5 rounded font-bold">
              {filteredItems.length} ACTIVE TRACKED ASSETS
            </span>
          </div>
          <p className="font-body-sm text-body-sm text-outline mt-0.5">
            Critical multi-wire assemblies with auto-calculated RUL (Remaining Useful Life) using wear sensor telemetry
          </p>
        </div>

        {/* Filter / Search Controls */}
        <div className="flex items-center gap-2 flex-wrap">
          <div className="relative w-48 sm:w-64">
            <span className="material-symbols-outlined absolute left-2.5 top-1/2 -translate-y-1/2 text-outline text-[16px]">
              filter_list
            </span>
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Filter component or saw..."
              className="w-full h-8 pl-8 pr-3 rounded bg-surface-container-lowest text-on-surface font-body-sm text-body-sm placeholder:text-outline border border-outline-variant/40 focus:outline-none focus:border-secondary transition-colors"
            />
          </div>

          {/* Priority Filter */}
          <select
            value={priorityFilter}
            onChange={(e) => setPriorityFilter(e.target.value)}
            className="h-8 px-2 bg-surface-container-lowest border border-outline-variant/40 rounded text-on-surface font-label-sm text-[11px] focus:outline-none focus:border-secondary"
          >
            <option value="ALL">All Priorities</option>
            <option value="CRITICAL DUE">Critical Due</option>
            <option value="DIAGNOSTIC FAULT">Diagnostic Fault</option>
            <option value="ROUTINE OVERHAUL">Routine Overhaul</option>
            <option value="NORMAL">Normal</option>
          </select>

          <button
            type="button"
            onClick={handleExportCSV}
            className="h-8 px-2.5 bg-surface-container-high hover:bg-surface-bright text-on-surface rounded font-label-sm text-label-sm uppercase flex items-center gap-1 transition-colors border border-outline-variant/30"
          >
            <span className="material-symbols-outlined text-[15px]">file_download</span>
            <span>CSV</span>
          </button>
        </div>
      </div>

      {/* High Density Table (Lines 652-855) */}
      <div className="overflow-x-auto rounded border border-outline-variant/30">
        <table className="w-full text-left font-data-table text-data-table">
          <thead className="bg-surface-container-low text-outline uppercase tracking-wider font-label-sm text-label-sm">
            <tr>
              <th className="py-2.5 px-3">Asset Tag</th>
              <th className="py-2.5 px-3">Saw Unit</th>
              <th className="py-2.5 px-3">Component / Part No</th>
              <th className="py-2.5 px-3 text-right">Logged Hrs</th>
              <th className="py-2.5 px-3 w-48">Remaining Useful Life (RUL)</th>
              <th className="py-2.5 px-3">Next Service Due</th>
              <th className="py-2.5 px-3">Priority</th>
              <th className="py-2.5 px-3">Assigned Tech</th>
              <th className="py-2.5 px-3 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-surface-container-high text-on-surface">
            {filteredItems.map((item, idx) => {
              const isEven = idx % 2 === 0;
              const isCritical = item.priority === "DIAGNOSTIC FAULT";
              const isWarning = item.priority === "CRITICAL DUE";
              const isOverhaul = item.priority === "ROUTINE OVERHAUL";

              return (
                <tr
                  key={item.id}
                  className={`hover:bg-surface-container-high/60 transition-colors ${
                    isEven ? "bg-surface-container-lowest/30" : ""
                  }`}
                >
                  {/* Asset Tag */}
                  <td className="py-2.5 px-3 font-semibold text-secondary">
                    {item.assetTag}
                  </td>

                  {/* Saw Unit */}
                  <td className="py-2.5 px-3 font-medium text-on-surface">
                    {item.sawUnit}
                  </td>

                  {/* Component / Part No */}
                  <td className="py-2.5 px-3">
                    <div className="text-on-surface">{item.componentName}</div>
                    <div className="text-outline text-[10px]">{item.partNumber}</div>
                  </td>

                  {/* Logged Hrs */}
                  <td className="py-2.5 px-3 text-right font-data-metric tabular-nums">
                    {item.loggedHours.toLocaleString()} hrs
                  </td>

                  {/* RUL with Progress Bar */}
                  <td className="py-2.5 px-3">
                    <div className="flex items-center justify-between text-[11px] mb-1">
                      <span
                        className={`font-semibold ${
                          isCritical
                            ? "text-error"
                            : isWarning
                            ? "text-[#f5c451]"
                            : "text-tertiary"
                        }`}
                      >
                        {item.subMetric}
                      </span>
                      <span className="text-outline text-[10px]">{item.wearMeasurement}</span>
                    </div>
                    <div className="w-full bg-surface-container-highest h-1.5 rounded-full overflow-hidden">
                      <div
                        className={`h-full rounded-full transition-all ${
                          isCritical
                            ? "bg-error"
                            : isWarning
                            ? "bg-[#f5c451]"
                            : "bg-tertiary"
                        }`}
                        style={{ width: `${item.rulPercentage}%` }}
                      />
                    </div>
                  </td>

                  {/* Next Service Due */}
                  <td
                    className={`py-2.5 px-3 font-medium font-data-metric ${
                      isCritical
                        ? "text-error"
                        : isWarning
                        ? "text-[#f5c451]"
                        : "text-on-surface-variant"
                    }`}
                  >
                    {item.nextServiceDue}
                  </td>

                  {/* Priority Badge */}
                  <td className="py-2.5 px-3">
                    {isCritical ? (
                      <span className="px-2 py-0.5 rounded font-label-sm text-[10px] uppercase font-bold bg-error/15 text-error">
                        DIAGNOSTIC FAULT
                      </span>
                    ) : isWarning ? (
                      <span className="px-2 py-0.5 rounded font-label-sm text-[10px] uppercase font-bold bg-[#f5c451]/15 text-[#f5c451]">
                        CRITICAL DUE
                      </span>
                    ) : isOverhaul ? (
                      <span className="px-2 py-0.5 rounded font-label-sm text-[10px] uppercase font-bold bg-secondary/15 text-secondary">
                        ROUTINE OVERHAUL
                      </span>
                    ) : (
                      <span className="px-2 py-0.5 rounded font-label-sm text-[10px] uppercase font-bold bg-surface-container-highest text-on-surface-variant">
                        NORMAL
                      </span>
                    )}
                  </td>

                  {/* Assigned Tech */}
                  <td className="py-2.5 px-3 font-body-sm text-body-sm">
                    {item.assignedTech}
                  </td>

                  {/* Actions */}
                  <td className="py-2.5 px-3 text-right">
                    <div className="flex items-center justify-end gap-1.5">
                      <button
                        type="button"
                        onClick={() =>
                          onOpenWorkOrder?.(item.sawUnit, item.componentName, item.assetTag)
                        }
                        className="p-1 text-on-surface-variant hover:text-secondary rounded hover:bg-surface-container transition-colors"
                        title="Log Work Order"
                      >
                        <span className="material-symbols-outlined text-[16px]">
                          assignment
                        </span>
                      </button>
                      <button
                        type="button"
                        onClick={() => onInspectSensor?.(item.sawId, item.assetTag)}
                        className="p-1 text-on-surface-variant hover:text-secondary rounded hover:bg-surface-container transition-colors"
                        title="Inspect Sensor"
                      >
                        <span className="material-symbols-outlined text-[16px]">
                          troubleshoot
                        </span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleMarkReplaced(item.assetTag)}
                        className="p-1 text-on-surface-variant hover:text-tertiary rounded hover:bg-surface-container transition-colors"
                        title="Mark Replaced"
                      >
                        <span className="material-symbols-outlined text-[16px]">
                          check_circle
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

      {/* Table Footer / Telemetry Sync Status (Lines 857-872) */}
      <div className="flex flex-wrap items-center justify-between gap-2 pt-2 text-on-surface-variant font-label-sm text-label-sm">
        <div className="flex items-center gap-2">
          <span className="w-2 h-2 rounded-full bg-tertiary animate-pulse"></span>
          <span>
            Automatic RUL degradation regression updated via plant edge gateway (Every 15 min)
          </span>
        </div>
        <div className="flex items-center gap-4">
          <span>
            Displaying {filteredItems.length} of {items.length} tracked assets
          </span>
          <div className="flex items-center gap-1 font-mono">
            <button
              type="button"
              onClick={() => setCurrentPage(1)}
              className="px-2 py-1 bg-surface-container-high rounded hover:bg-surface-bright text-on-surface transition-colors"
            >
              Prev
            </button>
            <button
              type="button"
              onClick={() => setCurrentPage(1)}
              className={`px-2 py-1 rounded font-bold transition-colors ${
                currentPage === 1
                  ? "bg-primary text-on-primary"
                  : "bg-surface-container-high text-on-surface hover:bg-surface-bright"
              }`}
            >
              1
            </button>
            <button
              type="button"
              onClick={() => setCurrentPage(2)}
              className={`px-2 py-1 rounded font-bold transition-colors ${
                currentPage === 2
                  ? "bg-primary text-on-primary"
                  : "bg-surface-container-high text-on-surface hover:bg-surface-bright"
              }`}
            >
              2
            </button>
            <button
              type="button"
              onClick={() => setCurrentPage(2)}
              className="px-2 py-1 bg-surface-container-high rounded hover:bg-surface-bright text-on-surface transition-colors"
            >
              Next
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
