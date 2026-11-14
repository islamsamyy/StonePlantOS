import Link from "next/link";

export const metadata = {
  title: "Import History & CSV Batch Repository | WireCut OS",
  description: "Uploaded CNC machine logs, flat CSV batches, parse statistics, and audit vault",
};

export default function ImportHistoryPage() {
  const batches = [
    {
      id: "BATCH-108",
      filename: "df2000_shift2_oct31.csv",
      format: "DF2000 Saw CSV (Native)",
      date: "2024-10-31 14:22",
      size: "4.12 MB",
      rowsRead: 1440,
      rowsAccepted: 1438,
      rowsRejected: 2,
      checksRaised: 1,
      status: "PARSED CLEAN",
      statusColor: "text-tertiary bg-tertiary/10 border-tertiary/30",
    },
    {
      id: "BATCH-107",
      filename: "sample-operations-log.csv",
      format: "Operations Log (Flat)",
      date: "2024-10-31 09:15",
      size: "1.24 MB",
      rowsRead: 172,
      rowsAccepted: 172,
      rowsRejected: 0,
      checksRaised: 0,
      status: "COMMITTED",
      statusColor: "text-secondary bg-secondary/10 border-secondary/30",
    },
    {
      id: "BATCH-106",
      filename: "sample-steps-log.csv",
      format: "Steps Log (Flat)",
      date: "2024-10-31 09:12",
      size: "540 KB",
      rowsRead: 469,
      rowsAccepted: 469,
      rowsRejected: 0,
      checksRaised: 0,
      status: "COMMITTED",
      statusColor: "text-secondary bg-secondary/10 border-secondary/30",
    },
    {
      id: "BATCH-105",
      filename: "gm72_night_oct30.csv",
      format: "Gaspari Menotti GM72",
      date: "2024-10-30 06:05",
      size: "3.85 MB",
      rowsRead: 1420,
      rowsAccepted: 1418,
      rowsRejected: 2,
      checksRaised: 2,
      status: "PARSED WITH CHECKS",
      statusColor: "text-warning bg-warning/10 border-warning/30",
    },
  ];

  return (
    <div className="p-space-lg space-y-space-lg max-w-[1720px] mx-auto w-full">
      {/* Header Banner */}
      <div className="bg-surface-container-low rounded-xl p-space-md flex flex-wrap items-center justify-between gap-space-md border border-outline-variant/60">
        <div className="flex items-center gap-space-md min-w-0">
          <div className="w-10 h-10 rounded-lg bg-surface-container-highest flex items-center justify-center shrink-0 text-secondary">
            <span className="material-symbols-outlined text-[24px]">history</span>
          </div>
          <div>
            <div className="flex items-center gap-space-sm flex-wrap">
              <h1 className="font-headline-md text-headline-md text-on-surface tracking-tight font-semibold">
                Import History &amp; CSV Audit Repository
              </h1>
              <span className="px-2 py-0.5 rounded-full bg-surface-container-high text-tertiary font-label-sm text-[10px] tracking-wider uppercase font-bold">
                100% IDEMPOTENT INGESTION
              </span>
            </div>
            <p className="font-body-sm text-body-sm text-outline mt-0.5">
              History of all machine exports ingested, row-level validation statistics, and original raw files in storage.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-space-sm">
          <Link
            href="/dashboard/upload"
            className="px-space-sm py-1.5 rounded bg-secondary text-on-secondary font-label-sm text-label-sm uppercase font-semibold flex items-center gap-1.5 hover:bg-secondary-fixed transition-colors"
          >
            <span className="material-symbols-outlined text-[16px]">cloud_upload</span>
            Upload New Log
          </Link>
        </div>
      </div>

      {/* Batches Table */}
      <div className="bg-surface-container rounded-xl p-space-md border border-outline-variant/60 space-y-space-md">
        <div className="flex items-center justify-between pb-1">
          <h2 className="font-headline-sm text-headline-sm text-on-surface font-semibold">
            Uploaded Batches Ledger (upload_batches)
          </h2>
          <span className="font-mono text-[11px] text-outline">
            Re-uploading an existing operation is idempotent (replaces open checks &amp; updates telemetry)
          </span>
        </div>

        <div className="overflow-x-auto rounded-lg bg-surface-container-lowest">
          <table className="w-full text-left border-collapse text-body-sm">
            <thead>
              <tr className="bg-surface-container-low text-outline font-label-sm text-[11px] uppercase tracking-wider h-9">
                <th className="px-4 py-2">Batch ID</th>
                <th className="px-4 py-2">Source Filename</th>
                <th className="px-4 py-2">Detected Format</th>
                <th className="px-4 py-2">Ingestion Time</th>
                <th className="px-4 py-2 text-center">Size</th>
                <th className="px-4 py-2 text-center">Accepted / Total</th>
                <th className="px-4 py-2 text-center">Checks</th>
                <th className="px-4 py-2 text-right">Status</th>
                <th className="px-4 py-2 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-surface-container-high/40 font-mono text-[12px]">
              {batches.map((batch) => (
                <tr key={batch.id} className="hover:bg-surface-container-high/40 transition-colors">
                  <td className="px-4 py-2.5 text-secondary font-bold font-mono">
                    {batch.id}
                  </td>
                  <td className="px-4 py-2.5 text-on-surface font-sans font-semibold">
                    {batch.filename}
                  </td>
                  <td className="px-4 py-2.5 text-outline font-sans text-[11px]">
                    {batch.format}
                  </td>
                  <td className="px-4 py-2.5 text-on-surface-variant text-[11px]">
                    {batch.date}
                  </td>
                  <td className="px-4 py-2.5 text-center text-outline">
                    {batch.size}
                  </td>
                  <td className="px-4 py-2.5 text-center text-tertiary font-bold">
                    {batch.rowsAccepted} / {batch.rowsRead}
                  </td>
                  <td className="px-4 py-2.5 text-center">
                    <span className={`px-1.5 py-0.5 rounded ${batch.checksRaised > 0 ? "text-warning bg-warning/10" : "text-outline"}`}>
                      {batch.checksRaised}
                    </span>
                  </td>
                  <td className="px-4 py-2.5 text-right">
                    <span className={`px-2 py-0.5 rounded text-[10px] font-bold border ${batch.statusColor}`}>
                      {batch.status}
                    </span>
                  </td>
                  <td className="px-4 py-2.5 text-right">
                    <button className="text-secondary hover:underline text-[11px] font-bold">
                      Download
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

