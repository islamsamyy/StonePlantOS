"use client";

import Link from "next/link";

export interface AuditRecord {
  ingestedAt: string;
  sourceFileName: string;
  machineAsset: string;
  operator: string;
  payloadSize: string;
  records: string;
  etlDuration: string;
  status: "COMMITTED" | "REJECTED (HEADER)";
}

const AUDIT_RECORDS: AuditRecord[] = [
  {
    ingestedAt: "2024-10-31 12:14:02",
    sourceFileName: "gm72_shift1_oct31.dat",
    machineAsset: "Saw #02 (Gaspari GM72)",
    operator: "Tarek Zaki (Shift A)",
    payloadSize: "6.8 MB",
    records: "2,880",
    etlDuration: "1.42s",
    status: "COMMITTED",
  },
  {
    ingestedAt: "2024-10-31 08:30:19",
    sourceFileName: "df2000_nightshift_oct30.csv",
    machineAsset: "Saw #01 (DF2000)",
    operator: "Karim Farouk (Shift C)",
    payloadSize: "4.0 MB",
    records: "1,440",
    etlDuration: "0.94s",
    status: "COMMITTED",
  },
  {
    ingestedAt: "2024-10-30 22:05:44",
    sourceFileName: "breton_sc5_slab892.xml",
    machineAsset: "Saw #04 (Breton Multi)",
    operator: "Ahmed Mostafa (Plant Mgr)",
    payloadSize: "18.2 MB",
    records: "5,760",
    etlDuration: "3.11s",
    status: "COMMITTED",
  },
  {
    ingestedAt: "2024-10-30 16:45:11",
    sourceFileName: "mqtt_dump_corrupt_hdr.json",
    machineAsset: "Saw #03 (Pedrini M5)",
    operator: "Tarek Zaki (Shift A)",
    payloadSize: "1.1 MB",
    records: "0",
    etlDuration: "0.22s",
    status: "REJECTED (HEADER)",
  },
  {
    ingestedAt: "2024-10-30 14:10:55",
    sourceFileName: "df2000_shift2_oct30.csv",
    machineAsset: "Saw #01 (DF2000)",
    operator: "Karim Farouk (Shift B)",
    payloadSize: "4.1 MB",
    records: "1,440",
    etlDuration: "0.88s",
    status: "COMMITTED",
  },
];

export default function AuditHistoryTable() {
  return (
    <div className="bg-surface-container rounded-xl p-space-lg space-y-space-md border border-outline-variant/40">
      <div className="flex items-center justify-between flex-wrap gap-2">
        <div>
          <span className="font-label-sm text-label-sm uppercase tracking-wider text-outline flex items-center gap-1.5 font-mono">
            <span className="material-symbols-outlined text-[15px] text-secondary">
              history
            </span>
            AUDIT TRAIL
          </span>
          <h2 className="font-headline-sm text-headline-sm text-on-surface mt-0.5">
            Recent Machine Log Ingestions
          </h2>
        </div>
        <Link
          href="/dashboard/import-history"
          className="font-label-sm text-label-sm text-secondary hover:underline flex items-center gap-1 font-mono"
        >
          <span>View Full Ingest Archive</span>
          <span className="material-symbols-outlined text-[14px]">
            arrow_forward
          </span>
        </Link>
      </div>

      <div className="overflow-x-auto rounded-lg bg-surface-container-lowest border border-outline-variant/40">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="bg-surface-container-low text-outline font-label-sm text-label-sm uppercase tracking-wider h-9 font-mono border-b border-outline-variant/40">
              <th className="px-space-md py-1.5">Ingested At</th>
              <th className="px-space-md py-1.5">Source File Name</th>
              <th className="px-space-md py-1.5">Machine Asset</th>
              <th className="px-space-md py-1.5">Operator / Submitter</th>
              <th className="px-space-md py-1.5">Payload Size</th>
              <th className="px-space-md py-1.5">Records</th>
              <th className="px-space-md py-1.5">ETL Duration</th>
              <th className="px-space-md py-1.5 text-right">Commit Status</th>
            </tr>
          </thead>
          <tbody className="font-data-table text-data-table divide-y divide-surface-container-high/40 font-mono">
            {AUDIT_RECORDS.map((record) => {
              const isError = record.status.startsWith("REJECTED");
              return (
                <tr
                  key={record.ingestedAt + record.sourceFileName}
                  className="hover:bg-surface-container-high/40 transition-colors"
                >
                  <td className="px-space-md py-2.5 text-on-surface font-mono">
                    {record.ingestedAt}
                  </td>
                  <td
                    className={`px-space-md py-2.5 font-medium font-mono ${
                      isError ? "text-error" : "text-primary"
                    }`}
                  >
                    {record.sourceFileName}
                  </td>
                  <td className="px-space-md py-2.5 text-on-surface">
                    {record.machineAsset}
                  </td>
                  <td className="px-space-md py-2.5 text-on-surface-variant">
                    {record.operator}
                  </td>
                  <td className="px-space-md py-2.5 font-data-metric tabular-nums">
                    {record.payloadSize}
                  </td>
                  <td
                    className={`px-space-md py-2.5 font-data-metric tabular-nums ${
                      isError ? "text-error font-bold" : "text-on-surface"
                    }`}
                  >
                    {record.records}
                  </td>
                  <td className="px-space-md py-2.5 font-data-metric text-outline tabular-nums">
                    {record.etlDuration}
                  </td>
                  <td className="px-space-md py-2.5 text-right">
                    <span
                      className={`px-2 py-0.5 rounded font-label-sm text-[11px] uppercase font-semibold font-mono ${
                        isError
                          ? "bg-error/15 text-error border border-error/30"
                          : "bg-tertiary/10 text-tertiary border border-tertiary/20"
                      }`}
                    >
                      {record.status}
                    </span>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
