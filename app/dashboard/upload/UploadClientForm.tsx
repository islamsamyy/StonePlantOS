"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";

interface FileIngestIssue {
  operation_id: number | null;
  severity: string;
  field: string;
  value: string | null;
  message: string;
}

interface FileIngestReport {
  filename: string;
  kind: string;
  batch_id: string;
  storage_path: string | null;
  operation_id: number | null;
  operation_ids: number[];
  rows_read: number;
  rows_accepted: number;
  rows_rejected: number;
  operations_upserted: number;
  stones_inserted: number;
  steps_upserted: number;
  telemetry_points: number;
  checks_raised: number;
  issues: FileIngestIssue[];
}

export default function UploadClientForm({
  nextSuggestedOpId,
}: {
  nextSuggestedOpId: number;
}) {
  const router = useRouter();
  const [files, setFiles] = useState<File[]>([]);
  const [cuttingDate, setCuttingDate] = useState(() =>
    new Date().toISOString().slice(0, 10)
  );
  // Leave empty by default so `/api/ingest` automatically allocates `MAX(id) + 1` on every upload
  const [operationId, setOperationId] = useState("");
  const [suggestedId, setSuggestedId] = useState(nextSuggestedOpId);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [reports, setReports] = useState<FileIngestReport[]>([]);

  const handleFileChange = (selected: FileList | null) => {
    if (!selected) return;
    setFiles(Array.from(selected));
    setErrorMsg(null);
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (files.length === 0) {
      setErrorMsg("Please select at least one CSV file to ingest.");
      return;
    }

    setSubmitting(true);
    setErrorMsg(null);
    setReports([]);

    try {
      const formData = new FormData();
      for (const f of files) {
        formData.append("files", f);
      }
      if (cuttingDate) {
        formData.append("cuttingDate", cuttingDate);
      }
      if (operationId.trim()) {
        formData.append("operationId", operationId.trim());
      }

      const res = await fetch("/api/ingest", {
        method: "POST",
        body: formData,
      });

      const json = await res.json();
      if (!res.ok) {
        setErrorMsg(json.error ?? "Failed to ingest CSV file(s).");
      } else {
        const returnedReports: FileIngestReport[] = json.reports ?? [];
        setReports(returnedReports);
        // Advance suggested ID if a new operation was created
        const maxCreatedId = returnedReports.reduce((max, r) => {
          const rid = r.operation_id ?? 0;
          return rid > max ? rid : max;
        }, 0);
        if (maxCreatedId >= suggestedId) {
          setSuggestedId(maxCreatedId + 1);
        }
        setOperationId("");
        router.refresh();
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Network error");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-space-md">
      <form
        onSubmit={handleSubmit}
        className="bg-surface-container rounded-xl p-space-lg border border-outline-variant/60 space-y-space-md"
      >
        <div className="flex items-center justify-between border-b border-outline-variant/30 pb-3 flex-wrap gap-2">
          <div>
            <h2 className="font-headline-sm text-headline-sm text-on-surface font-semibold">
              Multi-Format CSV Ingestion Dropzone
            </h2>
            <p className="text-[12px] text-outline mt-0.5">
              Auto-detects Native Machine Log (<code className="font-mono">log.CSV</code>), Flat Operations Log (<code className="font-mono">Operation ID,Stone Name,...</code>), or Flat Recipe Steps Log (<code className="font-mono">Operation ID,Step,From,...</code>).
            </p>
          </div>
          <span className="px-2 py-0.5 rounded bg-secondary/15 text-secondary font-mono text-[10px] font-bold uppercase">
            Max 25 MB / File • Atomic RPC
          </span>
        </div>

        {/* File Picker */}
        <label className="block border-2 border-dashed border-outline-variant hover:border-secondary rounded-xl p-6 text-center cursor-pointer bg-surface-container-lowest transition-colors">
          <input
            type="file"
            accept=".csv,text/csv,text/plain"
            multiple
            onChange={(e) => handleFileChange(e.target.files)}
            className="hidden"
          />
          <span className="material-symbols-outlined text-secondary text-[32px]">
            upload_file
          </span>
          <div className="font-headline-sm text-on-surface font-semibold mt-1">
            {files.length > 0
              ? `${files.length} file(s) staged: ${files
                  .map((f) => `${f.name} (${(f.size / 1024).toFixed(1)} KB)`)
                  .join(", ")}`
              : "Click to select one or more .CSV log files"}
          </div>
          <div className="font-mono text-[11px] text-outline mt-1">
            Original raw files are archived untouched in private Storage bucket &ldquo;raw-logs&rdquo;
          </div>
        </label>

        {/* Native Machine Log Parameters */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-space-md bg-surface-container-low p-space-md rounded-lg border border-outline-variant/40 font-mono text-xs">
          <div>
            <label className="block text-[10px] uppercase text-outline mb-1">
              Cutting Date (Required for Native Machine log.CSV — file has time-only rows)
            </label>
            <input
              type="date"
              value={cuttingDate}
              onChange={(e) => setCuttingDate(e.target.value)}
              required
              className="w-full bg-surface-container-lowest border border-outline-variant rounded px-3 py-1.5 text-on-surface"
            />
          </div>
          <div>
            <label className="block text-[10px] uppercase text-outline mb-1">
              Target Operation ID for Native Machine Log (Leave blank to auto-create #{suggestedId})
            </label>
            <input
              type="number"
              min={1}
              value={operationId}
              onChange={(e) => setOperationId(e.target.value)}
              placeholder={`Auto: #${suggestedId} (or enter existing ID to overwrite)`}
              className="w-full bg-surface-container-lowest border border-outline-variant rounded px-3 py-1.5 text-on-surface"
            />
          </div>
        </div>

        {errorMsg && (
          <div className="p-3 rounded bg-error/15 border border-error/40 text-error font-mono text-xs">
            {errorMsg}
          </div>
        )}

        <div className="flex items-center justify-end gap-2">
          <button
            type="submit"
            disabled={submitting || files.length === 0}
            className="px-5 py-2 rounded bg-secondary text-on-secondary font-label-sm text-label-sm uppercase font-bold flex items-center gap-2 hover:bg-secondary-fixed transition-colors disabled:opacity-50"
          >
            <span className="material-symbols-outlined text-[18px]">
              cloud_upload
            </span>
            {submitting
              ? "Archiving & Running Atomic Import RPC..."
              : "Ingest Selected CSV File(s)"}
          </button>
        </div>
      </form>

      {/* Structured Ingestion Report */}
      {reports.length > 0 && (
        <div className="bg-surface-container rounded-xl p-space-md border border-tertiary/40 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-tertiary font-semibold">
              <span className="material-symbols-outlined text-[20px]">
                check_circle
              </span>
              <span>Ingestion Complete — Structured Batch Report</span>
            </div>
            <div className="flex flex-wrap items-center gap-2 font-mono text-xs">
              {reports[0]?.operation_id && (
                <Link
                  href={`/dashboard/operations/${reports[0].operation_id}`}
                  className="px-3 py-1 rounded bg-secondary text-on-secondary font-bold hover:bg-secondary-fixed transition-colors"
                >
                  Inspect Operation #{reports[0].operation_id} →
                </Link>
              )}
              <Link
                href="/dashboard/live-jobs"
                className="px-3 py-1 rounded bg-surface-container-high border border-outline-variant text-on-surface hover:border-secondary transition-colors"
              >
                Live Jobs →
              </Link>
              <Link
                href="/dashboard/machine-health"
                className="px-3 py-1 rounded bg-surface-container-high border border-outline-variant text-on-surface hover:border-secondary transition-colors"
              >
                Machine Health →
              </Link>
              <Link
                href="/dashboard/data-quality"
                className="px-3 py-1 rounded bg-surface-container-high border border-outline-variant text-secondary hover:underline"
              >
                Data Checks →
              </Link>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 font-mono text-xs">
            {reports.map((rep) => (
              <div
                key={rep.batch_id || rep.filename}
                className="bg-surface-container-lowest p-3 rounded border border-outline-variant/50 space-y-3"
              >
                <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-9 gap-2">
                  <div>
                    <span className="text-[10px] text-outline block">FILE</span>
                    <span className="text-on-surface font-bold truncate block">
                      {rep.filename}
                    </span>
                  </div>
                  <div>
                    <span className="text-[10px] text-outline block">FORMAT</span>
                    <span className="text-secondary font-bold">{rep.kind}</span>
                  </div>
                  <div>
                    <span className="text-[10px] text-outline block">
                      TARGET OP #
                    </span>
                    {rep.operation_id ? (
                      <Link
                        href={`/dashboard/operations/${rep.operation_id}`}
                        className="text-secondary font-bold hover:underline"
                      >
                        #{rep.operation_id}
                        {rep.operation_ids.length > 1
                          ? ` (+${rep.operation_ids.length - 1})`
                          : ""}
                      </Link>
                    ) : (
                      <span className="text-on-surface">—</span>
                    )}
                  </div>
                  <div>
                    <span className="text-[10px] text-outline block">
                      ROWS ACCEPTED
                    </span>
                    <span className="text-tertiary font-bold">
                      {rep.rows_accepted} / {rep.rows_read}
                    </span>
                  </div>
                  <div>
                    <span className="text-[10px] text-outline block">
                      REJECTED
                    </span>
                    <span className="text-on-surface">{rep.rows_rejected}</span>
                  </div>
                  <div>
                    <span className="text-[10px] text-outline block">
                      OPS UPSERTED
                    </span>
                    <span className="text-on-surface font-bold">
                      {rep.operations_upserted}
                    </span>
                  </div>
                  <div>
                    <span className="text-[10px] text-outline block">
                      STEPS / STONES
                    </span>
                    <span className="text-on-surface">
                      {rep.steps_upserted} / {rep.stones_inserted}
                    </span>
                  </div>
                  <div>
                    <span className="text-[10px] text-outline block">
                      TELEMETRY (60s)
                    </span>
                    <span className="text-on-surface">
                      {rep.telemetry_points}
                    </span>
                  </div>
                  <div>
                    <span className="text-[10px] text-outline block">
                      CHECKS RAISED
                    </span>
                    <span className="text-warning font-bold">
                      {rep.checks_raised}
                    </span>
                  </div>
                </div>

                {rep.issues && rep.issues.length > 0 && (
                  <div className="border-t border-outline-variant/30 pt-2 space-y-1">
                    <div className="text-[10px] uppercase text-outline font-bold">
                      Validation Checks Raised ({rep.issues.length})
                    </div>
                    {rep.issues.slice(0, 6).map((iss, idx) => (
                      <div
                        key={idx}
                        className="flex items-start gap-2 text-[11px] bg-surface-container-low px-2.5 py-1 rounded"
                      >
                        <span
                          className={`px-1.5 py-0.5 rounded text-[9px] font-bold uppercase shrink-0 ${
                            iss.severity === "Error"
                              ? "bg-error/15 text-error"
                              : iss.severity === "Check"
                                ? "bg-amber-400/15 text-amber-300"
                                : "bg-secondary/15 text-secondary"
                          }`}
                        >
                          {iss.severity}
                        </span>
                        <span className="text-outline shrink-0">
                          [{iss.field}]
                        </span>
                        <span className="text-on-surface font-sans">
                          {iss.message}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
