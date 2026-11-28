"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import OperationDataForm, {
  type OperationFormInitialData,
} from "../operations/OperationDataForm";
import OperatorSheetForm from "./OperatorSheetForm";
import { useLocale } from "@/app/components/LocaleProvider";
import { translateStatus } from "@/lib/i18n";

import type { RecipeComparisonSummary } from "@/lib/machine-log";

interface FileIngestIssue {
  operation_id: number | null;
  severity: string;
  field: string;
  value: string | null;
  message: string;
}

interface FileIngestStopEvent {
  stop_no: number;
  stopped_at: string;
  resumed_at: string;
  duration_min: number;
  feed_pos_mm: number | null;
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
  cleaned_csv?: string | null;
  active_cutting_minutes?: number;
  in_operation_stop_minutes?: number;
  retraction_minutes?: number;
  in_operation_stops?: FileIngestStopEvent[];
  recipe_comparison?: RecipeComparisonSummary;
  issues: FileIngestIssue[];
}

function downloadCleanedCsvFile(csvText: string, originalFilename: string) {
  const baseName = originalFilename
    .replace(/\.(csv|xlsx|txt|gz)$/i, "")
    .replace(/[^a-zA-Z0-9._-]/g, "_");
  const blob = new Blob([csvText], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `${baseName}-cleaned.csv`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

async function compressFileIfLarge(file: File): Promise<File> {
  if (file.size <= 3 * 1024 * 1024 || typeof CompressionStream === "undefined") {
    return file;
  }
  const stream = file.stream().pipeThrough(new CompressionStream("gzip"));
  const compressedBlob = await new Response(stream).blob();
  return new File([compressedBlob], `${file.name}.gz`, {
    type: "application/gzip",
    lastModified: file.lastModified,
  });
}

async function parseJsonResponse(res: Response): Promise<Record<string, unknown>> {
  const text = await res.text();
  try {
    return JSON.parse(text) as Record<string, unknown>;
  } catch {
    if (res.status === 413) {
      return {
        error:
          "File exceeds the 4.5 MB server upload limit. Please try again or split the CSV.",
      };
    }
    return {
      error: text.slice(0, 200) || `Server returned HTTP ${res.status}`,
    };
  }
}

export default function UploadClientForm({
  nextSuggestedOpId,
  stoneOptions = [],
  wireOptions = [],
}: {
  nextSuggestedOpId: number;
  stoneOptions?: string[];
  wireOptions?: string[];
}) {
  const router = useRouter();
  const { locale, l } = useLocale();
  const [activeTab, setActiveTab] = useState<
    "file" | "paste" | "manual" | "sheet"
  >("file");
  const [files, setFiles] = useState<File[]>([]);
  const [pastedCsv, setPastedCsv] = useState("");
  const [pastedFilename, setPastedFilename] = useState(
    `pasted-log-${new Date().toISOString().slice(0, 10)}.csv`
  );
  const [cuttingDate, setCuttingDate] = useState(() =>
    new Date().toISOString().slice(0, 10)
  );
  // Leave empty by default so `/api/ingest` automatically allocates `MAX(id) + 1` on every upload
  const [operationId, setOperationId] = useState("");
  const [suggestedId, setSuggestedId] = useState(nextSuggestedOpId);
  const [submitting, setSubmitting] = useState(false);
  const [previewing, setPreviewing] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [reports, setReports] = useState<FileIngestReport[]>([]);
  const [prefilledData, setPrefilledData] =
    useState<OperationFormInitialData | null>(null);
  const [prefillNonce, setPrefillNonce] = useState(0);

  const handleFileChange = (selected: FileList | null) => {
    if (!selected) return;
    setFiles(Array.from(selected));
    setErrorMsg(null);
  };

  const handlePreviewMachineLog = async () => {
    if (activeTab === "file" && files.length === 0) {
      setErrorMsg(l("Please select a Machine Log CSV file first.", "يرجى اختيار ملف سجل الماكينة CSV أولاً."));
      return;
    }
    if (activeTab === "paste" && !pastedCsv.trim()) {
      setErrorMsg(l("Please paste a Machine Log CSV first.", "يرجى لصق محتوى سجل الماكينة CSV أولاً."));
      return;
    }

    setPreviewing(true);
    setErrorMsg(null);

    try {
      let rawCsvText: string | null = null;
      let uploadedStoragePath: string | null = null;
      let filename = pastedFilename.trim() || "machine-log.CSV";
      let res: Response;

      if (activeTab === "paste") {
        rawCsvText = pastedCsv;
        res = await fetch("/api/ingest/preview", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            pastedCsv,
            filename,
            cuttingDate,
            operationId: operationId.trim() ? Number(operationId.trim()) : undefined,
          }),
        });
      } else {
        const targetFile = files[0];
        filename = targetFile.name;

        const urlRes = await fetch("/api/ingest/upload-url", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ filename }),
        });
        const urlJson = await parseJsonResponse(urlRes);
        if (!urlRes.ok || !urlJson.signedUrl || !urlJson.storagePath) {
          setErrorMsg(
            (urlJson.error as string) ?? "Failed to initialize direct Storage upload."
          );
          return;
        }

        const putRes = await fetch(String(urlJson.signedUrl), {
          method: "PUT",
          headers: { "Content-Type": "text/csv" },
          body: targetFile,
        });
        if (!putRes.ok) {
          setErrorMsg(`Direct Storage upload failed (${putRes.status}).`);
          return;
        }

        uploadedStoragePath = String(urlJson.storagePath);

        res = await fetch("/api/ingest/preview", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            storagePath: uploadedStoragePath,
            filename,
            cuttingDate,
            operationId: operationId.trim() ? Number(operationId.trim()) : undefined,
          }),
        });
      }

      const json = await parseJsonResponse(res);
      if (!res.ok) {
        setErrorMsg((json.error as string) ?? "Machine Log strict validation failed.");
        return;
      }

      const pv = json.preview as {
        operation_id: number;
        started_at: string;
        ended_at: string | null;
        status: "running" | "completed" | "aborted";
        header: Record<string, unknown>;
        steps: Array<Record<string, unknown>>;
        telemetry: Array<{ ts: string; channels: Record<string, number> }>;
        cleaned_csv?: string;
        checks: Array<{
          severity: string;
          field: string;
          value?: string | null;
          message: string;
        }>;
      };

      const a1Len = pv.header.line_length_a1_m;
      const a2Len = pv.header.line_length_a2_m;
      const a1EndLen = pv.header.line_length_a1_end_m;
      const a2EndLen = pv.header.line_length_a2_end_m;
      const spoolsSum =
        a1Len != null || a2Len != null
          ? Number(a1Len ?? 0) + Number(a2Len ?? 0)
          : null;

      setPrefilledData({
        operation_id: pv.operation_id,
        machine_code: "MWS-01",
        started_at: pv.started_at,
        ended_at: pv.ended_at ?? "",
        status: pv.status,
        wire_serial: "",
        operator_start: "",
        operator_end: "",
        groove_set: "",
        groove_use_no: "",
        wire_state: "",
        cutting_direction: "",
        a1_length_m: a1Len != null ? String(a1Len) : "",
        a2_length_m: a2Len != null ? String(a2Len) : "",
        a1_length_end_m: a1EndLen != null ? String(a1EndLen) : undefined,
        a2_length_end_m: a2EndLen != null ? String(a2EndLen) : undefined,
        wire_on_spools_m: spoolsSum != null ? String(spoolsSum) : "",
        power_before: "",
        total_loops: "",
        stones: [],
        steps: pv.steps.map((st) => ({
          step_no: String(st.step_no ?? ""),
          feed_pos_mm: String(st.feed_pos_mm ?? 0),
          feed_vel_mm_min: String(st.feed_vel_mm_min ?? 0),
          line_vel_m_s: String(st.line_vel_m_s ?? 0),
          for_length_m: String(st.for_length_m ?? 0),
          back_length_m: String(st.back_length_m ?? 0),
          a1_tension_n: st.a1_tension_n != null ? String(st.a1_tension_n) : "",
          a2_tension_n: st.a2_tension_n != null ? String(st.a2_tension_n) : "",
          recorded_cost_time_min: "",
          recorded_cost_line_m: "",
          recorded_avg_line_m: "",
          b1_tension_n: Number(st.b1_tension_n ?? 0),
          b2_tension_n: Number(st.b2_tension_n ?? 0),
          swing_angle_d: Number(st.swing_angle_d ?? 0),
          swing_velo_d_min: Number(st.swing_velo_d_min ?? 0),
          machine_cost_time_min: Number(st.machine_cost_time_min ?? 0),
          machine_cost_line_m: Number(st.machine_cost_line_m ?? 0),
          machine_avg_line_m_min: Number(st.machine_avg_line_m_min ?? 0),
        })),
        machine_job: pv.header,
        telemetry: pv.telemetry,
        checks: pv.checks,
        raw_csv_text: pv.cleaned_csv ?? (uploadedStoragePath ? null : rawCsvText),
        raw_storage_path: uploadedStoragePath,
        raw_filename: (json.filename as string | undefined) ?? filename,
      });
      setPrefillNonce((n) => n + 1);
      setActiveTab("manual");
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : l("Network error", "خطأ في الشبكة"));
    } finally {
      setPreviewing(false);
    }
  };

  const handleFileOrPasteSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (activeTab === "file" && files.length === 0) {
      setErrorMsg(l("Please select at least one CSV file to ingest.", "يرجى اختيار ملف CSV واحد على الأقل للاستيعاب."));
      return;
    }
    if (activeTab === "paste" && !pastedCsv.trim()) {
      setErrorMsg(l("Please paste CSV or spreadsheet rows to ingest.", "يرجى لصق صفوف CSV أو جدول البيانات للاستيعاب."));
      return;
    }

    setSubmitting(true);
    setErrorMsg(null);
    setReports([]);

    try {
      let res: Response;
      if (activeTab === "paste") {
        res = await fetch("/api/ingest", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            pastedCsv,
            filename: pastedFilename.trim() || undefined,
            cuttingDate: cuttingDate || undefined,
            operationId: operationId.trim() ? Number(operationId.trim()) : undefined,
          }),
        });
      } else {
        const formData = new FormData();
        for (const f of files) {
          formData.append("files", await compressFileIfLarge(f));
        }
        if (cuttingDate) {
          formData.append("cuttingDate", cuttingDate);
        }
        if (operationId.trim()) {
          formData.append("operationId", operationId.trim());
        }
        res = await fetch("/api/ingest", {
          method: "POST",
          body: formData,
        });
      }

      const json = await parseJsonResponse(res);
      if (!res.ok) {
        setErrorMsg((json.error as string) ?? l("Failed to ingest CSV data.", "فشل استيعاب بيانات CSV."));
      } else {
        const returnedReports: FileIngestReport[] = (json.reports as FileIngestReport[]) ?? [];
        setReports(returnedReports);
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
      setErrorMsg(err instanceof Error ? err.message : l("Network error", "خطأ في الشبكة"));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-space-md">
      {/* Mode Switcher */}
      <div className="flex flex-wrap items-center gap-2 bg-surface-container-low p-1.5 rounded-xl border border-outline-variant/60 w-fit">
        <button
          type="button"
          onClick={() => {
            setActiveTab("file");
            setErrorMsg(null);
          }}
          className={`px-3.5 py-1.5 rounded-lg font-label-sm text-xs uppercase font-bold flex items-center gap-1.5 transition-colors ${
            activeTab === "file"
              ? "bg-secondary text-on-secondary"
              : "text-outline hover:text-on-surface"
          }`}
        >
          <span className="material-symbols-outlined text-[16px]">
            upload_file
          </span>
          {l("Upload .CSV File(s)", "رفع ملفات .CSV")}
        </button>
        <button
          type="button"
          onClick={() => {
            setActiveTab("paste");
            setErrorMsg(null);
          }}
          className={`px-3.5 py-1.5 rounded-lg font-label-sm text-xs uppercase font-bold flex items-center gap-1.5 transition-colors ${
            activeTab === "paste"
              ? "bg-secondary text-on-secondary"
              : "text-outline hover:text-on-surface"
          }`}
        >
          <span className="material-symbols-outlined text-[16px]">
            content_paste
          </span>
          {l("Paste CSV / Table Data", "لصق بيانات CSV / جدول")}
        </button>
        <button
          type="button"
          onClick={() => {
            setActiveTab("manual");
            setErrorMsg(null);
          }}
          className={`px-3.5 py-1.5 rounded-lg font-label-sm text-xs uppercase font-bold flex items-center gap-1.5 transition-colors ${
            activeTab === "manual"
              ? "bg-tertiary text-on-tertiary"
              : "text-outline hover:text-on-surface"
          }`}
        >
          <span className="material-symbols-outlined text-[16px]">
            edit_note
          </span>
          {l("Manual Operation & Steps Form", "إدخال العملية والخطوات يدويًا")}
        </button>
        <button
          type="button"
          onClick={() => {
            setActiveTab("sheet");
            setErrorMsg(null);
          }}
          className={`px-3.5 py-1.5 rounded-lg font-label-sm text-xs uppercase font-bold flex items-center gap-1.5 transition-colors ${
            activeTab === "sheet"
              ? "bg-secondary text-on-secondary"
              : "text-outline hover:text-on-surface"
          }`}
        >
          <span className="material-symbols-outlined text-[16px]">
            assignment
          </span>
          {l("Operator Sheet", "نموذج التشغيل الورقي")}
        </button>
      </div>

      {activeTab === "sheet" ? (
        <OperatorSheetForm
          nextSuggestedOpId={suggestedId}
          stoneOptions={stoneOptions}
          wireOptions={wireOptions}
          onSaved={(opId) => {
            if (opId >= suggestedId) setSuggestedId(opId + 1);
          }}
        />
      ) : activeTab === "manual" ? (
        <OperationDataForm
          key={prefillNonce}
          initialData={prefilledData ?? undefined}
          nextSuggestedOpId={suggestedId}
          stoneOptions={stoneOptions}
          wireOptions={wireOptions}
          onSaved={(opId) => {
            if (opId >= suggestedId) setSuggestedId(opId + 1);
            setPrefilledData(null);
          }}
        />
      ) : (
        <form
          onSubmit={handleFileOrPasteSubmit}
          className="bg-surface-container rounded-xl p-space-lg border border-outline-variant/60 space-y-space-md"
        >
          <div className="flex items-center justify-between border-b border-outline-variant/30 pb-3 flex-wrap gap-2">
            <div>
              <h2 className="font-headline-sm text-headline-sm text-on-surface font-semibold">
                {activeTab === "file"
                  ? l("Multi-Format CSV Ingestion Dropzone", "منطقة رفع ملفات CSV متعددة التنسيقات")
                  : l("Direct CSV / Spreadsheet Text Ingestor", "مستورد نصوص CSV وجداول البيانات المباشر")}
              </h2>
              <p className="text-[12px] text-outline mt-0.5">
                {l("Auto-detects Native Machine Log", "يكتشف تلقائيًا سجل الماكينة الأصلي")} (
                <code className="font-mono">log.CSV</code>)
                {l(
                  ", Flat Operations Log, or Flat Recipe Steps Log.",
                  "، أو سجل العمليات، أو سجل خطوات الوصفة."
                )}
              </p>
            </div>
            <span className="px-2 py-0.5 rounded bg-secondary/15 text-secondary font-mono text-[10px] font-bold uppercase">
              {l("Max 25 MB / Batch • Atomic RPC", "الحد 25 MB / دفعة • RPC ذري")}
            </span>
          </div>

          {activeTab === "file" ? (
            <label className="block border-2 border-dashed border-outline-variant hover:border-secondary rounded-xl p-6 text-center cursor-pointer bg-surface-container-lowest transition-colors">
              <input
                type="file"
                accept=".csv,.xlsx,.txt,text/csv,text/plain,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
                multiple
                onChange={(e) => handleFileChange(e.target.files)}
                className="hidden"
              />
              <span className="material-symbols-outlined text-secondary text-[32px]">
                upload_file
              </span>
              <div className="font-headline-sm text-on-surface font-semibold mt-1">
                {files.length > 0
                  ? `${files.length} ${l("file(s) staged:", "ملف جاهز:")} ${files
                      .map((f) => `${f.name} (${(f.size / 1024).toFixed(1)} KB)`)
                      .join(", ")}`
                  : l("Click to select one or more .CSV log files", "انقر لاختيار ملف .CSV أو أكثر")}
              </div>
              <div className="font-mono text-[11px] text-outline mt-1">
                {l(
                  'Original raw files are archived untouched in private Storage bucket "raw-logs"',
                  'تُحفظ الملفات الخام الأصلية دون تعديل في مخزن "raw-logs" الخاص'
                )}
              </div>
            </label>
          ) : (
            <div className="space-y-3">
              <div>
                <label className="block font-mono text-[10px] uppercase text-outline mb-1">
                  {l("Batch Archive Filename", "اسم ملف أرشيف الدفعة")}
                </label>
                <input
                  type="text"
                  value={pastedFilename}
                  onChange={(e) => setPastedFilename(e.target.value)}
                  className="w-full sm:w-96 h-9 px-3 rounded bg-surface-container-lowest border border-outline-variant text-on-surface font-mono text-xs"
                />
              </div>
              <div>
                <label className="block font-mono text-[10px] uppercase text-outline mb-1">
                  {l("Paste Raw CSV or Spreadsheet Rows (Include Header Row)", "الصق صفوف CSV أو الجدول الخام (مع صف العناوين)")}
                </label>
                <textarea
                  rows={10}
                  value={pastedCsv}
                  onChange={(e) => setPastedCsv(e.target.value)}
                  placeholder={`Operation ID,Steps,FeedPos(mm),FeedVelocity(mm/min),LineVelociy(m/s),ForLength(m),BackLength(m),A1 tension,A2 tension,CostTime(min),CostLine(m),AverageLineConsumption(m),AvgLine recorded (original)\n1,1,0,1.4,21,1200,1196,180,180,0,0,0.0,0.0`}
                  className="w-full p-3 rounded-lg bg-surface-container-lowest border border-outline-variant text-on-surface font-mono text-xs focus:outline-none focus:border-secondary"
                />
              </div>
            </div>
          )}

          {/* Native Machine Log Parameters */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-space-md bg-surface-container-low p-space-md rounded-lg border border-outline-variant/40 font-mono text-xs">
            <div>
              <label className="block text-[10px] uppercase text-outline mb-1">
                {l(
                  "Cutting Date (Required for Native Machine log.CSV — file has time-only rows)",
                  "تاريخ القص (مطلوب لسجل الماكينة log.CSV لأن الملف يحتوي على الوقت فقط)"
                )}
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
                {l(
                  `Target Operation ID for Native Machine Log (Leave blank to auto-create #${suggestedId})`,
                  `رقم العملية المستهدف لسجل الماكينة (اتركه فارغًا للإنشاء التلقائي #${suggestedId})`
                )}
              </label>
              <input
                type="number"
                min={1}
                value={operationId}
                onChange={(e) => setOperationId(e.target.value)}
                placeholder={l(
                  `Auto: #${suggestedId} (or enter existing ID to overwrite)`,
                  `تلقائي: #${suggestedId} (أو أدخل رقم عملية قائمة للكتابة فوقها)`
                )}
                className="w-full bg-surface-container-lowest border border-outline-variant rounded px-3 py-1.5 text-on-surface"
              />
            </div>
          </div>

          {errorMsg && (
            <div className="p-3 rounded bg-error/15 border border-error/40 text-error font-mono text-xs">
              {errorMsg}
            </div>
          )}

          <div className="flex flex-wrap items-center justify-end gap-2">
            <button
              type="button"
              onClick={handlePreviewMachineLog}
              disabled={
                previewing ||
                submitting ||
                (activeTab === "file" ? files.length === 0 : !pastedCsv.trim())
              }
              className="px-4 py-2 rounded bg-tertiary text-on-tertiary font-label-sm text-label-sm uppercase font-bold flex items-center gap-2 hover:opacity-90 transition-opacity disabled:opacity-50"
            >
              <span className="material-symbols-outlined text-[18px]">
                fact_check
              </span>
              {previewing
                ? l("Validating Strict Machine Schema...", "جارٍ التحقق من مخطط الماكينة...")
                : l("Parse Machine Log & Auto-Fill Form (Strict)", "تحليل سجل الماكينة وتعبئة النموذج تلقائيًا")}
            </button>
            <button
              type="submit"
              disabled={
                submitting ||
                previewing ||
                (activeTab === "file" ? files.length === 0 : !pastedCsv.trim())
              }
              className="px-5 py-2 rounded bg-secondary text-on-secondary font-label-sm text-label-sm uppercase font-bold flex items-center gap-2 hover:bg-secondary-fixed transition-colors disabled:opacity-50"
            >
              <span className="material-symbols-outlined text-[18px]">
                cloud_upload
              </span>
              {submitting
                ? l("Archiving & Running Atomic Import RPC...", "جارٍ الأرشفة وتشغيل الاستيراد الذري...")
                : activeTab === "paste"
                  ? l("Ingest Pasted CSV Directly", "استيراد النص الملصوق مباشرة")
                  : l("Ingest Selected CSV Directly", "استيراد ملف CSV المحدد مباشرة")}
            </button>
          </div>
        </form>
      )}

      {/* Structured Ingestion Report */}
      {reports.length > 0 && (
        <div className="bg-surface-container rounded-xl p-space-md border border-tertiary/40 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-tertiary font-semibold">
              <span className="material-symbols-outlined text-[20px]">
                check_circle
              </span>
              <span>{l("Ingestion Complete — Structured Batch Report", "اكتمل الاستيراد — تقرير الدفعة التفصيلي")}</span>
            </div>
            <div className="flex flex-wrap items-center gap-2 font-mono text-xs">
              {reports[0]?.operation_id && (
                <Link
                  href={`/dashboard/operations/${reports[0].operation_id}`}
                  className="px-3 py-1 rounded bg-secondary text-on-secondary font-bold hover:bg-secondary-fixed transition-colors"
                >
                  {l(`Inspect Operation #${reports[0].operation_id} →`, `فحص العملية #${reports[0].operation_id} ←`)}
                </Link>
              )}
              <Link
                href="/dashboard/live-jobs"
                className="px-3 py-1 rounded bg-surface-container-high border border-outline-variant text-on-surface hover:border-secondary transition-colors"
              >
                {l("Live Jobs →", "العمليات الحية ←")}
              </Link>
              <Link
                href="/dashboard/machine-health"
                className="px-3 py-1 rounded bg-surface-container-high border border-outline-variant text-on-surface hover:border-secondary transition-colors"
              >
                {l("Machine Health →", "صحة الماكينة ←")}
              </Link>
              <Link
                href="/dashboard/data-quality"
                className="px-3 py-1 rounded bg-surface-container-high border border-outline-variant text-secondary hover:underline"
              >
                {l("Data Checks →", "فحوصات البيانات ←")}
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
                    <span className="text-[10px] text-outline block">{l("FILE", "الملف")}</span>
                    <span className="text-on-surface font-bold truncate block">
                      {rep.filename}
                    </span>
                  </div>
                  <div>
                    <span className="text-[10px] text-outline block">{l("FORMAT", "التنسيق")}</span>
                    <span className="text-secondary font-bold">{rep.kind}</span>
                  </div>
                  <div>
                    <span className="text-[10px] text-outline block">
                      {l("TARGET OP #", "العملية #")}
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
                      {l("ROWS ACCEPTED", "صفوف مقبولة")}
                    </span>
                    <span className="text-tertiary font-bold">
                      {rep.rows_accepted} / {rep.rows_read}
                    </span>
                  </div>
                  <div>
                    <span className="text-[10px] text-outline block">
                      {l("REJECTED", "مرفوض")}
                    </span>
                    <span className="text-on-surface">{rep.rows_rejected}</span>
                  </div>
                  <div>
                    <span className="text-[10px] text-outline block">
                      {l("OPS UPSERTED", "عمليات محدثة")}
                    </span>
                    <span className="text-on-surface font-bold">
                      {rep.operations_upserted}
                    </span>
                  </div>
                  <div>
                    <span className="text-[10px] text-outline block">
                      {l("STEPS / STONES", "خطوات / بلوكات")}
                    </span>
                    <span className="text-on-surface">
                      {rep.steps_upserted} / {rep.stones_inserted}
                    </span>
                  </div>
                  <div>
                    <span className="text-[10px] text-outline block">
                      {l("TELEMETRY (60s)", "قياسات (60ث)")}
                    </span>
                    <span className="text-on-surface">
                      {rep.telemetry_points}
                    </span>
                  </div>
                  <div>
                    <span className="text-[10px] text-outline block">
                      {l("CHECKS RAISED", "فحوصات")}
                    </span>
                    <span className="text-warning font-bold">
                      {rep.checks_raised}
                    </span>
                  </div>
                </div>

                {rep.cleaned_csv && (
                  <div className="bg-secondary/10 border border-secondary/30 px-3 py-2.5 rounded space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-secondary text-[11px] font-semibold">
                        {l(
                          "Cleaned Machine Log Ready (1 Row/Min Telemetry • False PLC Headers Stripped • In-Operation Stops Included)",
                          "سجل الماكينة المنقّح جاهز (صف كل دقيقة • حذف ترويسات PLC الخاطئة • شمول التوقفات أثناء القص)"
                        )}
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          downloadCleanedCsvFile(rep.cleaned_csv!, rep.filename)
                        }
                        className="px-3 py-1 rounded bg-secondary text-on-secondary font-bold text-[11px] uppercase hover:opacity-90"
                      >
                        {l("Download Cleaned CSV (1-Min)", "تحميل CSV المنقّح (دقيقة)")}
                      </button>
                    </div>
                    {(typeof rep.active_cutting_minutes === "number" ||
                      typeof rep.in_operation_stop_minutes === "number") && (
                      <div className="flex flex-wrap items-center gap-4 text-[11px] text-on-surface-variant pt-1 border-t border-secondary/20">
                        <span>
                          {l("Active Cutting:", "القص النشط:")}{" "}
                          <strong className="text-tertiary">
                            {rep.active_cutting_minutes ?? 0} min
                          </strong>
                        </span>
                        <span>
                          {l("In-Operation Stops (Speed = 0):", "توقفات أثناء العملية (سرعة = 0):")}{" "}
                          <strong className="text-warning">
                            {rep.in_operation_stop_minutes ?? 0} min (
                            {rep.in_operation_stops?.length ?? 0} {l("stops", "توقف")})
                          </strong>
                        </span>
                        {(rep.retraction_minutes ?? 0) > 0 && (
                          <span>
                            {l("Retraction:", "الرجوع:")}{" "}
                            <strong className="text-on-surface">
                              {rep.retraction_minutes} min
                            </strong>
                          </span>
                        )}
                      </div>
                    )}
                    {rep.in_operation_stops && rep.in_operation_stops.length > 0 && (
                      <div className="overflow-x-auto rounded bg-surface-container-lowest border border-outline-variant/40 mt-1">
                        <table className="w-full text-start border-collapse text-[11px]">
                          <thead>
                            <tr className="bg-surface-container-low text-outline uppercase">
                              <th className="px-2.5 py-1">{l("Stop #", "توقف #")}</th>
                              <th className="px-2.5 py-1">{l("Stopped At", "وقت التوقف")}</th>
                              <th className="px-2.5 py-1">{l("Resumed At", "وقت الاستئناف")}</th>
                              <th className="px-2.5 py-1 text-end">{l("Duration", "المدة")}</th>
                              <th className="px-2.5 py-1 text-end">{l("Cut Depth", "عمق القص")}</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-surface-container-high/40">
                            {rep.in_operation_stops.map((st) => (
                              <tr key={st.stop_no}>
                                <td className="px-2.5 py-1 text-secondary font-bold">
                                  #{st.stop_no}
                                </td>
                                <td className="px-2.5 py-1 text-warning font-semibold">
                                  {st.stopped_at}
                                </td>
                                <td className="px-2.5 py-1 text-tertiary font-semibold">
                                  {st.resumed_at}
                                </td>
                                <td className="px-2.5 py-1 text-end text-on-surface font-bold">
                                  {st.duration_min} min
                                </td>
                                <td className="px-2.5 py-1 text-end text-outline">
                                  {st.feed_pos_mm !== null
                                    ? `${st.feed_pos_mm} mm`
                                    : "—"}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                    {rep.recipe_comparison &&
                      rep.recipe_comparison.steps.length > 0 && (
                        <div className="space-y-1.5 pt-2 border-t border-secondary/20">
                          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                            <span className="font-bold text-on-surface">
                              {l("Planned vs. Actual Recipe Verification", "التحقق من وصفة القص المخططة مقابل الفعلية")}
                            </span>
                            <span className="text-tertiary font-bold">
                              {l("Adherence:", "الالتزام:")}{" "}
                              {rep.recipe_comparison.adherence_pct ?? 100}% (
                              {rep.recipe_comparison.steps_matched}/
                              {rep.recipe_comparison.active_steps_planned}{" "}
                              {l("matched", "مطابق")} •{" "}
                              {rep.recipe_comparison.steps_deviated} {l("deviated", "منحرف")})
                            </span>
                          </div>
                          <div className="overflow-x-auto rounded bg-surface-container-lowest border border-outline-variant/40">
                            <table className="w-full text-start border-collapse text-[11px]">
                              <thead>
                                <tr className="bg-surface-container-low text-outline uppercase">
                                  <th className="px-2 py-1">{l("Step", "الخطوة")}</th>
                                  <th className="px-2 py-1">{l("Planned Depth", "العمق المخطط")}</th>
                                  <th className="px-2 py-1">{l("Actual Cut Pos", "موضع القص الفعلي")}</th>
                                  <th className="px-2 py-1">{l("Actual Abs Pos", "الموضع المطلق")}</th>
                                  <th className="px-2 py-1">{l("Plan → Actual Feed Vel", "سرعة النزول (مخطط ← فعلي)")}</th>
                                  <th className="px-2 py-1">{l("Plan → Actual Time", "الوقت (مخطط ← فعلي)")}</th>
                                  <th className="px-2 py-1">{l("Status", "الحالة")}</th>
                                </tr>
                              </thead>
                              <tbody className="divide-y divide-surface-container-high/40">
                                {rep.recipe_comparison.steps.map((rs) => (
                                  <tr key={rs.step_no}>
                                    <td className="px-2 py-1 text-secondary font-bold">
                                      #{rs.step_no}
                                    </td>
                                    <td className="px-2 py-1 text-on-surface">
                                      {rs.status === "baseline"
                                        ? `${rs.planned_end_pos_mm} mm`
                                        : `${rs.planned_start_pos_mm} → ${rs.planned_end_pos_mm} mm`}
                                    </td>
                                    <td className="px-2 py-1 text-on-surface-variant">
                                      {rs.actual_cut_start_mm !== null &&
                                      rs.actual_cut_end_mm !== null
                                        ? rs.status === "baseline"
                                          ? `${rs.actual_cut_start_mm} mm`
                                          : `${rs.actual_cut_start_mm} → ${rs.actual_cut_end_mm} mm`
                                        : "—"}
                                    </td>
                                    <td className="px-2 py-1 text-outline">
                                      {rs.actual_abs_start_mm !== null &&
                                      rs.actual_abs_end_mm !== null
                                        ? rs.status === "baseline"
                                          ? `${rs.actual_abs_start_mm} mm`
                                          : `${rs.actual_abs_start_mm} → ${rs.actual_abs_end_mm} mm`
                                        : "—"}
                                    </td>
                                    <td className="px-2 py-1">
                                      {rs.planned_feed_vel_mm_min} →{" "}
                                      <strong
                                        className={
                                          rs.status === "deviated"
                                            ? "text-warning"
                                            : "text-tertiary"
                                        }
                                      >
                                        {rs.actual_feed_vel_mm_min ?? "—"}
                                      </strong>{" "}
                                      mm/min
                                    </td>
                                    <td className="px-2 py-1">
                                      {rs.planned_time_min}m →{" "}
                                      <strong className="text-on-surface">
                                        {rs.actual_active_time_min ?? "—"}m
                                      </strong>
                                      {(rs.actual_stop_time_min ?? 0) > 0
                                        ? ` (+${rs.actual_stop_time_min}m ${l("stop", "توقف")})`
                                        : ""}
                                    </td>
                                    <td className="px-2 py-1 uppercase font-bold">
                                      <span
                                        className={
                                          rs.status === "matched"
                                            ? "text-tertiary"
                                            : rs.status === "deviated"
                                              ? "text-warning"
                                              : "text-outline"
                                        }
                                      >
                                        {translateStatus(rs.status, locale)}
                                      </span>
                                    </td>
                                  </tr>
                                ))}
                              </tbody>
                            </table>
                          </div>
                        </div>
                      )}
                  </div>
                )}

                {rep.issues && rep.issues.length > 0 && (
                  <div className="border-t border-outline-variant/30 pt-2 space-y-1">
                    <div className="text-[10px] uppercase text-outline font-bold">
                      {l("Validation Checks Raised", "فحوصات التحقق المسجلة")} ({rep.issues.length})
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
                                ? "bg-warning-container text-warning"
                                : "bg-secondary/15 text-secondary"
                          }`}
                        >
                          {translateStatus(iss.severity, locale)}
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
