import Link from "next/link";
import { getCurrentProfile } from "@/lib/auth";
import { createUserServerClient } from "@/lib/supabase/server";
import { fmtInt, fmtDate } from "@/lib/kpi";
import ReimportButton from "./ReimportButton";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Import History & CSV Batch Repository | WireCut OS",
  description:
    "Uploaded CNC machine logs, flat CSV batches, parse statistics, and audit vault",
};

export default async function ImportHistoryPage() {
  const [profile, supabase] = await Promise.all([
    getCurrentProfile(),
    createUserServerClient(),
  ]);

  const canReimport =
    profile?.role === "admin" ||
    profile?.role === "supervisor" ||
    profile?.role === "operator";

  const { data: batches } = await supabase
    .from("upload_batches")
    .select("*")
    .order("created_at", { ascending: false });

  const list = batches ?? [];

  const formatKindLabel = (kind: string | null) => {
    if (kind === "machine_log") return "Native Machine Log (log.CSV)";
    if (kind === "operations") return "Operations Log (Flat CSV)";
    if (kind === "steps") return "Recipe Steps Log (Flat CSV)";
    return kind ?? "Unknown Format";
  };

  return (
    <div className="p-space-lg space-y-space-lg max-w-[1720px] mx-auto w-full">
      {/* Header Banner */}
      <div className="bg-surface-container-low rounded-xl p-space-md flex flex-wrap items-center justify-between gap-space-md border border-outline-variant/60">
        <div className="flex items-center gap-space-md min-w-0">
          <div className="w-10 h-10 rounded-lg bg-surface-container-highest flex items-center justify-center shrink-0 text-secondary">
            <span className="material-symbols-outlined text-[24px]">
              history
            </span>
          </div>
          <div>
            <div className="flex items-center gap-space-sm flex-wrap">
              <h1 className="font-headline-md text-headline-md text-on-surface tracking-tight font-semibold">
                Import History &amp; CSV Audit Repository
              </h1>
              <span className="px-2 py-0.5 rounded-full bg-surface-container-high text-tertiary font-label-sm text-[10px] tracking-wider uppercase font-bold">
                {list.length} ARCHIVED BATCH{list.length === 1 ? "" : "ES"}
              </span>
            </div>
            <p className="font-body-sm text-body-sm text-outline mt-0.5">
              History of all machine exports ingested into <code className="font-mono">upload_batches</code>, row-level validation statistics, and original raw files in <code className="font-mono">raw-logs</code> private storage.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-space-sm">
          <Link
            href="/dashboard/upload"
            className="px-space-sm py-1.5 rounded bg-secondary text-on-secondary font-label-sm text-label-sm uppercase font-semibold flex items-center gap-1.5 hover:bg-secondary-fixed transition-colors"
          >
            <span className="material-symbols-outlined text-[16px]">
              cloud_upload
            </span>
            Upload New Log
          </Link>
        </div>
      </div>

      {/* Batches Table */}
      <div className="bg-surface-container rounded-xl p-space-md border border-outline-variant/60 space-y-space-md">
        <div className="flex items-center justify-between pb-1 flex-wrap gap-2">
          <h2 className="font-headline-sm text-headline-sm text-on-surface font-semibold">
            Uploaded Batches Ledger (upload_batches Table)
          </h2>
          <span className="font-mono text-[11px] text-outline">
            Re-importing an archived batch is 100% idempotent via <code className="text-secondary">import_log_payload</code> RPC
          </span>
        </div>

        <div className="overflow-x-auto rounded-lg bg-surface-container-lowest">
          <table className="w-full text-left border-collapse text-body-sm">
            <thead>
              <tr className="bg-surface-container-low text-outline font-label-sm text-[11px] uppercase tracking-wider h-9">
                <th className="px-3 py-2">Batch ID</th>
                <th className="px-3 py-2">Source Filename</th>
                <th className="px-3 py-2">Detected Format</th>
                <th className="px-3 py-2">Ingestion Time</th>
                <th className="px-3 py-2 text-center">Accepted / Read</th>
                <th className="px-3 py-2 text-center">Rejected</th>
                <th className="px-3 py-2 text-center">Checks Raised</th>
                <th className="px-3 py-2 text-right">Storage &amp; Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-surface-container-high/40 font-mono text-[12px]">
              {list.length === 0 ? (
                <tr>
                  <td colSpan={8} className="px-4 py-8 text-center text-outline">
                    No upload batches recorded yet.
                  </td>
                </tr>
              ) : (
                list.map((batch) => (
                  <tr
                    key={batch.id}
                    className="hover:bg-surface-container-high/40 transition-colors"
                  >
                    <td className="px-3 py-2.5 text-secondary font-bold">
                      {batch.id.slice(0, 8)}
                    </td>
                    <td className="px-3 py-2.5 text-on-surface font-sans font-semibold">
                      {batch.filename}
                    </td>
                    <td className="px-3 py-2.5 text-outline font-sans text-[11px]">
                      {formatKindLabel(batch.kind)}
                    </td>
                    <td className="px-3 py-2.5 text-on-surface-variant text-[11px]">
                      {fmtDate(batch.created_at)}
                    </td>
                    <td className="px-3 py-2.5 text-center text-tertiary font-bold">
                      {fmtInt(batch.rows_accepted)} / {fmtInt(batch.rows_read)}
                    </td>
                    <td className="px-3 py-2.5 text-center text-outline">
                      {fmtInt(batch.rows_rejected)}
                    </td>
                    <td className="px-3 py-2.5 text-center">
                      <span
                        className={`px-2 py-0.5 rounded text-[11px] font-bold ${
                          (batch.checks_raised ?? 0) > 0
                            ? "text-warning bg-warning/10"
                            : "text-tertiary bg-tertiary/10"
                        }`}
                      >
                        {fmtInt(batch.checks_raised)}
                      </span>
                    </td>
                    <td className="px-3 py-2.5 text-right">
                      <div className="inline-flex items-center justify-end gap-2">
                        {batch.storage_path ? (
                          <a
                            href={`/api/ingest/download?batchId=${batch.id}`}
                            className="px-2 py-0.5 rounded bg-secondary/15 text-secondary hover:bg-secondary hover:text-on-secondary text-[10px] font-bold uppercase transition-colors"
                          >
                            Download Raw
                          </a>
                        ) : (
                          <span className="text-[10px] text-outline">No File</span>
                        )}
                        {canReimport && batch.storage_path && (
                          <ReimportButton
                            batchId={batch.id}
                            kind={batch.kind}
                          />
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
