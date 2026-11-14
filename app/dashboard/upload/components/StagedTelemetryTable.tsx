"use client";

import { useState } from "react";

export interface TelemetryRow {
  rowId: string;
  timestamp: string;
  downfeedRate: string;
  wireTension: string;
  wireTensionDisplay?: React.ReactNode;
  mainMotor: string;
  coolantFlow: string;
  cutDepthZ: string;
  wireSpeed: string;
  action: "APPROVED" | "CLAMPED SPIKE" | "CUT COMPLETE";
  isOutlier: boolean;
}

const TELEMETRY_RECORDS: TelemetryRow[] = [
  {
    rowId: "000001",
    timestamp: "2024-10-31 06:00:20",
    downfeedRate: "3.12 mm/min",
    wireTension: "280.4 kg",
    mainMotor: "84.2 kW",
    coolantFlow: "420 L/min",
    cutDepthZ: "14.2 mm",
    wireSpeed: "32.4 m/s",
    action: "APPROVED",
    isOutlier: false,
  },
  {
    rowId: "000002",
    timestamp: "2024-10-31 06:00:40",
    downfeedRate: "3.15 mm/min",
    wireTension: "281.0 kg",
    mainMotor: "84.5 kW",
    coolantFlow: "422 L/min",
    cutDepthZ: "15.3 mm",
    wireSpeed: "32.4 m/s",
    action: "APPROVED",
    isOutlier: false,
  },
  {
    rowId: "000118",
    timestamp: "2024-10-31 06:39:20",
    downfeedRate: "3.18 mm/min",
    wireTension: "284.1 kg",
    mainMotor: "85.2 kW",
    coolantFlow: "421 L/min",
    cutDepthZ: "118.4 mm",
    wireSpeed: "32.4 m/s",
    action: "APPROVED",
    isOutlier: false,
  },
  {
    rowId: "000342",
    timestamp: "2024-10-31 07:54:20",
    downfeedRate: "3.20 mm/min",
    wireTension: "314.8 kg ➔ 300.0 kg",
    mainMotor: "89.1 kW",
    coolantFlow: "418 L/min",
    cutDepthZ: "340.8 mm",
    wireSpeed: "32.2 m/s",
    action: "CLAMPED SPIKE",
    isOutlier: true,
  },
  {
    rowId: "000343",
    timestamp: "2024-10-31 07:54:40",
    downfeedRate: "3.18 mm/min",
    wireTension: "282.1 kg",
    mainMotor: "85.0 kW",
    coolantFlow: "420 L/min",
    cutDepthZ: "341.9 mm",
    wireSpeed: "32.4 m/s",
    action: "APPROVED",
    isOutlier: false,
  },
  {
    rowId: "000512",
    timestamp: "2024-10-31 08:50:40",
    downfeedRate: "3.14 mm/min",
    wireTension: "280.9 kg",
    mainMotor: "84.8 kW",
    coolantFlow: "424 L/min",
    cutDepthZ: "512.6 mm",
    wireSpeed: "32.3 m/s",
    action: "APPROVED",
    isOutlier: false,
  },
  {
    rowId: "000889",
    timestamp: "2024-10-31 10:56:00",
    downfeedRate: "2.95 mm/min",
    wireTension: "312.4 kg ➔ 300.0 kg",
    mainMotor: "91.4 kW",
    coolantFlow: "425 L/min",
    cutDepthZ: "812.5 mm",
    wireSpeed: "32.1 m/s",
    action: "CLAMPED SPIKE",
    isOutlier: true,
  },
  {
    rowId: "001120",
    timestamp: "2024-10-31 12:13:20",
    downfeedRate: "3.05 mm/min",
    wireTension: "283.0 kg",
    mainMotor: "86.1 kW",
    coolantFlow: "422 L/min",
    cutDepthZ: "1,120.4 mm",
    wireSpeed: "32.4 m/s",
    action: "APPROVED",
    isOutlier: false,
  },
  {
    rowId: "001440",
    timestamp: "2024-10-31 14:00:00",
    downfeedRate: "0.00 mm/min",
    wireTension: "120.0 kg",
    mainMotor: "0.8 kW",
    coolantFlow: "0 L/min",
    cutDepthZ: "1,450.0 mm",
    wireSpeed: "0.0 m/s",
    action: "CUT COMPLETE",
    isOutlier: false,
  },
];

interface StagedTelemetryTableProps {
  onToast?: (message: string, icon?: string, isError?: boolean) => void;
}

export default function StagedTelemetryTable({ onToast }: StagedTelemetryTableProps) {
  const [activeTab, setActiveTab] = useState<"valid" | "flagged">("valid");
  const [isCommitting, setIsCommitting] = useState(false);
  const [isCommitted, setIsCommitted] = useState(false);
  const [isDiscarded, setIsDiscarded] = useState(false);

  // Filter rows based on tab
  const displayedRows = TELEMETRY_RECORDS.filter((record) => {
    if (activeTab === "flagged") {
      return record.isOutlier;
    }
    // "valid" tab shows valid approved rows
    return !record.isOutlier;
  });

  const handleCommit = () => {
    if (isCommitting || isCommitted) return;
    setIsCommitting(true);

    setTimeout(() => {
      setIsCommitting(false);
      setIsCommitted(true);
      if (onToast) {
        onToast(
          "1,440 Log records successfully merged into live saw operations.",
          "database",
          false
        );
      }
    }, 1200);
  };

  const handleDiscard = () => {
    setIsDiscarded(true);
    if (onToast) {
      onToast("Staged file buffer discarded. Pipeline cleared.", "delete", true);
    }
  };

  const handleExportAudit = () => {
    if (onToast) {
      onToast("Staging audit trail exported to CSV (ETL-8841-audit.csv).", "download", false);
    }
  };

  return (
    <div className="bg-surface-container rounded-xl p-space-lg space-y-space-md border border-outline-variant/40">
      {/* Staging Controls & Filters */}
      <div className="flex flex-wrap items-center justify-between gap-space-md pb-space-xs border-b border-outline-variant/30">
        <div>
          <span className="font-label-sm text-label-sm uppercase tracking-wider text-outline flex items-center gap-1.5 font-mono">
            <span className="material-symbols-outlined text-[15px] text-secondary">
              table_view
            </span>
            STEP 3: STAGED TELEMETRY INSPECTOR
          </span>
          <h2 className="font-headline-sm text-headline-sm text-on-surface mt-0.5">
            Parsed Telemetry Chunks Ready for Database Commit
          </h2>
        </div>

        {/* Filter tabs: Valid vs Flagged Outliers */}
        <div className="flex items-center gap-2 bg-surface-container-lowest p-1 rounded-lg border border-outline-variant/40">
          <button
            type="button"
            id="btnShowAll"
            onClick={() => setActiveTab("valid")}
            className={`px-space-sm py-1 rounded font-label-sm text-label-sm uppercase font-mono transition-colors flex items-center gap-1.5 ${
              activeTab === "valid"
                ? "bg-secondary text-on-secondary font-semibold shadow-sm"
                : "text-on-surface-variant hover:text-on-surface hover:bg-surface-container"
            }`}
          >
            <span>Valid Records (1,438)</span>
          </button>
          <button
            type="button"
            id="btnShowFlagged"
            onClick={() => setActiveTab("flagged")}
            className={`px-space-sm py-1 rounded font-label-sm text-label-sm uppercase font-mono transition-colors flex items-center gap-1.5 ${
              activeTab === "flagged"
                ? "bg-error/20 text-error font-semibold border border-error/40 shadow-sm"
                : "text-on-surface-variant hover:text-on-surface hover:bg-surface-container"
            }`}
          >
            <span className="w-2 h-2 rounded-full bg-error animate-pulse" />
            <span>Flagged Outliers (2)</span>
          </button>
        </div>
      </div>

      {/* Telemetry Data Grid */}
      <div className="overflow-x-auto rounded-lg bg-surface-container-lowest border border-outline-variant/40">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="bg-surface-container-low text-outline font-label-sm text-label-sm uppercase tracking-wider h-9 font-mono border-b border-outline-variant/40">
              <th className="px-space-md py-1.5">#Row ID</th>
              <th className="px-space-md py-1.5">Timestamp (UTC)</th>
              <th className="px-space-md py-1.5">Linear Downfeed</th>
              <th className="px-space-md py-1.5">Wire Tension</th>
              <th className="px-space-md py-1.5">Main Motor</th>
              <th className="px-space-md py-1.5">Coolant Flow</th>
              <th className="px-space-md py-1.5">Cut Depth (Z)</th>
              <th className="px-space-md py-1.5">Diamond Wire Spd</th>
              <th className="px-space-md py-1.5 text-right">ETL Action</th>
            </tr>
          </thead>
          <tbody
            id="stagingTableBody"
            className="font-data-table text-data-table divide-y divide-surface-container-high/40 font-mono"
          >
            {isDiscarded ? (
              <tr>
                <td
                  colSpan={9}
                  className="px-space-md py-12 text-center text-outline font-mono"
                >
                  <div className="flex flex-col items-center justify-center gap-2">
                    <span className="material-symbols-outlined text-outline text-[32px]">
                      delete_sweep
                    </span>
                    <span>Staged buffer cleared. Ingest a new machine log above.</span>
                  </div>
                </td>
              </tr>
            ) : (
              displayedRows.map((row) => {
                if (row.isOutlier) {
                  return (
                    <tr
                      key={row.rowId}
                      className="bg-error/5 hover:bg-error/10 border-l-2 border-l-error transition-colors"
                    >
                      <td className="px-space-md py-2 font-data-metric text-error font-medium tabular-nums">
                        {row.rowId}
                      </td>
                      <td className="px-space-md py-2 text-error font-mono">
                        {row.timestamp}
                      </td>
                      <td className="px-space-md py-2 text-on-surface font-data-metric tabular-nums">
                        {row.downfeedRate}
                      </td>
                      <td className="px-space-md py-2 text-error font-data-metric font-bold tabular-nums">
                        {row.wireTension}
                      </td>
                      <td className="px-space-md py-2 text-on-surface font-data-metric tabular-nums">
                        {row.mainMotor}
                      </td>
                      <td className="px-space-md py-2 text-on-surface font-data-metric tabular-nums">
                        {row.coolantFlow}
                      </td>
                      <td className="px-space-md py-2 text-secondary font-data-metric tabular-nums font-semibold">
                        {row.cutDepthZ}
                      </td>
                      <td className="px-space-md py-2 text-on-surface font-data-metric tabular-nums">
                        {row.wireSpeed}
                      </td>
                      <td className="px-space-md py-2 text-right">
                        <span className="px-2 py-0.5 rounded bg-error/15 text-error font-label-sm text-[10px] uppercase font-semibold font-mono border border-error/30">
                          {row.action}
                        </span>
                      </td>
                    </tr>
                  );
                }

                return (
                  <tr
                    key={row.rowId}
                    className="hover:bg-surface-container-high/40 transition-colors"
                  >
                    <td className="px-space-md py-2 font-data-metric text-outline tabular-nums">
                      {row.rowId}
                    </td>
                    <td className="px-space-md py-2 text-on-surface font-mono">
                      {row.timestamp}
                    </td>
                    <td className="px-space-md py-2 text-on-surface font-data-metric tabular-nums">
                      {row.downfeedRate}
                    </td>
                    <td className="px-space-md py-2 text-on-surface font-data-metric tabular-nums">
                      {row.wireTension}
                    </td>
                    <td className="px-space-md py-2 text-on-surface font-data-metric tabular-nums">
                      {row.mainMotor}
                    </td>
                    <td className="px-space-md py-2 text-on-surface font-data-metric tabular-nums">
                      {row.coolantFlow}
                    </td>
                    <td className="px-space-md py-2 text-secondary font-data-metric tabular-nums font-semibold">
                      {row.cutDepthZ}
                    </td>
                    <td className="px-space-md py-2 text-on-surface font-data-metric tabular-nums">
                      {row.wireSpeed}
                    </td>
                    <td className="px-space-md py-2 text-right">
                      <span
                        className={`px-2 py-0.5 rounded font-label-sm text-[10px] uppercase font-mono ${
                          row.action === "CUT COMPLETE"
                            ? "bg-secondary/15 text-secondary border border-secondary/30"
                            : "bg-tertiary/10 text-tertiary border border-tertiary/20"
                        }`}
                      >
                        {row.action}
                      </span>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {/* Action Confirmation & Database Commit Bar */}
      <div className="bg-surface-container-low rounded-xl p-space-md flex flex-wrap items-center justify-between gap-space-md border border-outline-variant/40">
        <div className="flex items-center gap-space-md">
          <div className="w-8 h-8 rounded bg-tertiary/10 text-tertiary flex items-center justify-center shrink-0 border border-tertiary/30">
            <span className="material-symbols-outlined text-[18px]">verified</span>
          </div>
          <div>
            <div className="font-headline-sm text-body-lg font-semibold text-on-surface">
              Target Destination:{" "}
              <code className="text-secondary font-data-metric font-mono">
                production.saw_telemetry_timeseries
              </code>
            </div>
            <div className="font-body-sm text-body-sm text-outline">
              Total 1,440 operational records will be committed with partition key:{" "}
              <span className="font-data-metric text-on-surface font-mono font-medium">
                2024_W44
              </span>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-space-sm flex-wrap">
          <button
            type="button"
            onClick={handleExportAudit}
            className="px-space-md py-2 rounded bg-surface-container-high hover:bg-surface-container-highest text-on-surface font-label-sm text-label-sm uppercase tracking-wider flex items-center gap-1.5 transition-colors font-mono font-medium border border-outline-variant/40"
          >
            <span className="material-symbols-outlined text-[16px] text-secondary">
              download
            </span>
            <span>Export Staging Audit Log</span>
          </button>

          <button
            type="button"
            id="discardBtn"
            onClick={handleDiscard}
            disabled={isDiscarded}
            className="px-space-md py-2 rounded bg-surface-container-high hover:bg-surface-container-highest text-error font-label-sm text-label-sm uppercase tracking-wider flex items-center gap-1.5 transition-colors font-mono font-medium disabled:opacity-50 disabled:cursor-not-allowed border border-outline-variant/40"
          >
            <span className="material-symbols-outlined text-[16px]">
              delete_sweep
            </span>
            <span>Discard Staging</span>
          </button>

          <button
            type="button"
            id="commitBtn"
            onClick={handleCommit}
            disabled={isCommitting || isCommitted || isDiscarded}
            className={`px-space-lg py-2 rounded font-headline-sm text-headline-sm tracking-wide flex items-center gap-2 shadow-md transition-all active:scale-[0.98] font-mono font-semibold ${
              isCommitted
                ? "bg-tertiary text-on-tertiary shadow-tertiary/20"
                : isCommitting
                ? "bg-primary-fixed-dim text-on-primary cursor-wait"
                : "bg-primary text-on-primary hover:bg-primary-fixed-dim shadow-primary/20"
            } disabled:opacity-80 disabled:cursor-not-allowed`}
          >
            {isCommitting ? (
              <>
                <span className="material-symbols-outlined text-[20px] animate-spin">
                  refresh
                </span>
                <span>Committing to TimescaleDB...</span>
              </>
            ) : isCommitted ? (
              <>
                <span className="material-symbols-outlined text-[20px]">
                  done_all
                </span>
                <span>Committed 1,440 Rows Successfully</span>
              </>
            ) : (
              <>
                <span className="material-symbols-outlined text-[20px]">
                  database
                </span>
                <span>COMMIT TELEMETRY CHUNK TO ERP DATABASE</span>
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
}
