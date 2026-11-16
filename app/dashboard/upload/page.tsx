import Link from "next/link";
import { createUserServerClient } from "@/lib/supabase/server";
import { fmtInt, fmtDate } from "@/lib/kpi";
import UploadClientForm from "./UploadClientForm";
import { RemoveBatchButton } from "./RemoveBatchButton";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Upload Log & CSV ETL Ingestor | WireCut OS",
  description:
    "Auto-detecting CSV ingestor for native machine logs (log.CSV), flat operations logs, and recipe steps logs",
};

export default async function UploadPage() {
  const supabase = await createUserServerClient();

  const [maxOpRes, batchesRes, stonesRes, wiresRes] = await Promise.all([
    supabase
      .from("operations")
      .select("id")
      .order("id", { ascending: false })
      .limit(1)
      .maybeSingle(),
    supabase
      .from("upload_batches")
      .select("*")
      .order("created_at", { ascending: false })
      .limit(10),
    supabase.from("stones").select("name").order("name", { ascending: true }),
    supabase.from("wires").select("serial").order("serial", { ascending: true }),
  ]);

  const nextSuggestedOpId = (maxOpRes.data?.id ?? 110) + 1;
  const recentBatches = batchesRes.data ?? [];
  const stoneOptions = (stonesRes.data ?? []).map((s) => s.name);
  const wireOptions = (wiresRes.data ?? []).map((w) => w.serial);

  return (
    <main className="relative bg-surface min-h-[calc(100vh-3.5rem)] text-on-surface">
      <div className="p-space-lg space-y-space-lg max-w-[1720px] mx-auto w-full">
        {/* Top Action Breadcrumb & Pipeline Bar */}
        <div className="bg-surface-container-low rounded-xl p-space-md flex flex-wrap items-center justify-between gap-space-md border border-outline-variant/60">
          <div className="flex items-center gap-space-md min-w-0">
            <div className="w-10 h-10 rounded-lg bg-surface-container-highest flex items-center justify-center shrink-0 text-secondary">
              <span className="material-symbols-outlined text-[24px]">
                upload_file
              </span>
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-space-sm flex-wrap">
                <h1 className="font-headline-md text-headline-md text-on-surface tracking-tight font-semibold">
                  ETL Pipeline &amp; CSV Log Ingestor
                </h1>
                <span className="px-2 py-0.5 rounded-full bg-tertiary/15 text-tertiary font-label-sm text-[10px] tracking-wider uppercase flex items-center gap-1.5 font-mono font-bold">
                  <span className="w-1.5 h-1.5 rounded-full bg-tertiary animate-pulse" />
                  ATOMIC IMPORT_LOG_PAYLOAD RPC
                </span>
              </div>
              <p className="font-body-sm text-body-sm text-outline mt-0.5">
                Upload Native Machine Log (<code className="font-mono">log.CSV</code>), Operations Log, or Recipe Steps Log. Enforces all cleaning and validation rules from AGENTS22.md §3 &amp; §4.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-space-sm">
            <Link
              href="/dashboard/import-history"
              className="px-space-sm py-1.5 rounded bg-surface-container hover:bg-surface-container-high text-on-surface font-label-sm text-label-sm uppercase flex items-center gap-1.5 border border-outline-variant/40 transition-colors"
            >
              <span className="material-symbols-outlined text-[16px]">
                history
              </span>
              Full Import History
            </Link>
          </div>
        </div>

        {/* Interactive Client Upload Form */}
        <UploadClientForm
          nextSuggestedOpId={nextSuggestedOpId}
          stoneOptions={stoneOptions}
          wireOptions={wireOptions}
        />

        {/* Cleaning & Validation Rules Reference */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-space-md font-mono text-xs">
          <div className="bg-surface-container rounded-xl p-space-md border border-outline-variant/60 space-y-1.5">
            <div className="text-secondary font-bold uppercase">
              1. Native Machine Log (log.CSV)
            </div>
            <p className="text-outline text-[11px] font-sans">
              Parses header metadata (<code className="font-mono">Cutting Number</code>, block L×W×H, hardness, planned time, max slices, A1/A2 wire spools, 10 recipe steps) and downsamples 20-second telemetry rows into 60-second mean buckets. Never creates <code className="font-mono">operation_stones</code> rows.
            </p>
          </div>
          <div className="bg-surface-container rounded-xl p-space-md border border-outline-variant/60 space-y-1.5">
            <div className="text-tertiary font-bold uppercase">
              2. Operations Log (Flat CSV)
            </div>
            <p className="text-outline text-[11px] font-sans">
              Groups multi-block rows by <code className="font-mono">Operation ID</code>, converts Arabic-Indic digits (<code className="font-mono">٠-٩</code>), strips unit suffixes, resolves stone spelling aliases, and checks timestamp order, overlaps, power meter monotonicity, and slab-vs-loop totals.
            </p>
          </div>
          <div className="bg-surface-container rounded-xl p-space-md border border-outline-variant/60 space-y-1.5">
            <div className="text-primary font-bold uppercase">
              3. Recipe Steps Log (Flat CSV)
            </div>
            <p className="text-outline text-[11px] font-sans">
              Imports up to 10 recipe steps per operation and compares machine-reported <code className="font-mono">Cost Time</code>, <code className="font-mono">Avg Line</code>, and <code className="font-mono">Cost Line</code> against calculated formulas in <code className="font-mono">operation_steps_calc</code>.
            </p>
          </div>
        </div>

        {/* Recent Upload Batches */}
        <div className="bg-surface-container rounded-xl p-space-md border border-outline-variant/60 space-y-space-md">
          <div className="flex items-center justify-between">
            <h2 className="font-headline-sm text-headline-sm text-on-surface font-semibold">
              Recent Ingestion Batches (upload_batches)
            </h2>
            <Link
              href="/dashboard/import-history"
              className="font-mono text-xs text-secondary hover:underline"
            >
              View All Batches →
            </Link>
          </div>

          <div className="overflow-x-auto rounded-lg bg-surface-container-lowest">
            <table className="w-full text-left border-collapse text-body-sm">
              <thead>
                <tr className="bg-surface-container-low text-outline font-label-sm text-[11px] uppercase tracking-wider h-9">
                  <th className="px-3 py-2">Batch ID</th>
                  <th className="px-3 py-2">Filename</th>
                  <th className="px-3 py-2">Detected Format</th>
                  <th className="px-3 py-2">Uploaded At</th>
                  <th className="px-3 py-2 text-center">Accepted / Read</th>
                  <th className="px-3 py-2 text-center">Checks Raised</th>
                  <th className="px-3 py-2 text-right">Raw File</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-surface-container-high/40 font-mono text-[12px]">
                {recentBatches.map((b) => (
                  <tr
                    key={b.id}
                    className="hover:bg-surface-container-high/40 transition-colors"
                  >
                    <td className="px-3 py-2 text-secondary font-bold">
                      {b.id.slice(0, 8)}
                    </td>
                    <td className="px-3 py-2 text-on-surface font-sans font-semibold">
                      {b.filename}
                    </td>
                    <td className="px-3 py-2 text-outline">{b.kind}</td>
                    <td className="px-3 py-2 text-outline text-[11px]">
                      {fmtDate(b.created_at)}
                    </td>
                    <td className="px-3 py-2 text-center text-tertiary font-bold">
                      {fmtInt(b.rows_accepted)} / {fmtInt(b.rows_read)}
                    </td>
                    <td className="px-3 py-2 text-center text-warning font-bold">
                      {fmtInt(b.checks_raised)}
                    </td>
                    <td className="px-3 py-2 text-right">
                      <div className="inline-flex items-center gap-3">
                        {b.storage_path ? (
                          <a
                            href={`/api/ingest/download?batchId=${b.id}`}
                            className="text-secondary hover:underline text-[11px] font-bold"
                          >
                            Download CSV
                          </a>
                        ) : (
                          "—"
                        )}
                        <RemoveBatchButton batchId={b.id} filename={b.filename} />
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </main>
  );
}
