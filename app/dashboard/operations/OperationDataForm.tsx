"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { useLocale } from "@/app/components/LocaleProvider";

export interface StoneFormRow {
  stone_name: string;
  block_no: string;
  length_cm: string;
  width_cm: string;
  height_cm: string;
  slabs: string;
}

export interface StepFormRow {
  step_no: string;
  feed_pos_mm: string;
  feed_vel_mm_min: string;
  line_vel_m_s: string;
  for_length_m: string;
  back_length_m: string;
  a1_tension_n: string;
  a2_tension_n: string;
  recorded_cost_time_min: string;
  recorded_cost_line_m: string;
  recorded_avg_line_m: string;
  b1_tension_n?: number;
  b2_tension_n?: number;
  swing_angle_d?: number;
  swing_velo_d_min?: number;
  machine_cost_time_min?: number;
  machine_cost_line_m?: number;
  machine_avg_line_m_min?: number;
}

export interface OperationFormInitialData {
  operation_id: number;
  machine_code: string;
  started_at: string;
  ended_at: string;
  status: "completed" | "running" | "aborted";
  abort_reason?: string;
  wire_serial: string;
  operator_start: string;
  operator_end: string;
  groove_set: string;
  groove_use_no: string;
  wire_state: "" | "First use" | "Second use";
  cutting_direction: "" | "From A1 to A2" | "From A2 to A1";
  a1_length_m: string;
  a2_length_m: string;
  a1_length_end_m?: string;
  a2_length_end_m?: string;
  wire_on_spools_m: string;
  power_before: string;
  total_loops: string;
  stones: StoneFormRow[];
  steps: StepFormRow[];
  machine_job?: Record<string, unknown> | null;
  telemetry?: Array<{ ts: string; channels: Record<string, number> }>;
  checks?: Array<{
    severity: string;
    field: string;
    value?: string | null;
    message: string;
  }>;
  raw_csv_text?: string | null;
  raw_storage_path?: string | null;
  raw_filename?: string | null;
}

const emptyStone = (): StoneFormRow => ({
  stone_name: "",
  block_no: "",
  length_cm: "",
  width_cm: "",
  height_cm: "",
  slabs: "",
});

const emptyStep = (nextStepNo: number): StepFormRow => ({
  step_no: String(nextStepNo),
  feed_pos_mm: "",
  feed_vel_mm_min: "1.8",
  line_vel_m_s: "22",
  for_length_m: "1200",
  back_length_m: "1180",
  a1_tension_n: "180",
  a2_tension_n: "180",
  recorded_cost_time_min: "",
  recorded_cost_line_m: "",
  recorded_avg_line_m: "",
});

export default function OperationDataForm({
  initialData,
  nextSuggestedOpId,
  stoneOptions = [],
  wireOptions = [],
  lockedOperationId = false,
  onSaved,
}: {
  initialData?: OperationFormInitialData;
  nextSuggestedOpId?: number;
  stoneOptions?: string[];
  wireOptions?: string[];
  lockedOperationId?: boolean;
  onSaved?: (opId: number) => void;
}) {
  const router = useRouter();
  const { l } = useLocale();
  const [operationId, setOperationId] = useState(
    initialData ? String(initialData.operation_id) : ""
  );
  const [machineCode, setMachineCode] = useState(
    initialData?.machine_code || "MWS-01"
  );
  const [startedAt, setStartedAt] = useState(() => {
    if (initialData?.started_at) {
      return initialData.started_at.replace(" ", "T").slice(0, 16);
    }
    return new Date().toISOString().slice(0, 16);
  });
  const [endedAt, setEndedAt] = useState(() =>
    initialData?.ended_at
      ? initialData.ended_at.replace(" ", "T").slice(0, 16)
      : ""
  );
  const [status, setStatus] = useState<"completed" | "running" | "aborted">(
    initialData?.status ?? "completed"
  );
  const [abortReason, setAbortReason] = useState(
    initialData?.abort_reason ?? ""
  );
  const [wireSerial, setWireSerial] = useState(initialData?.wire_serial ?? "");
  const [operatorStart, setOperatorStart] = useState(
    initialData?.operator_start ?? ""
  );
  const [operatorEnd, setOperatorEnd] = useState(
    initialData?.operator_end ?? ""
  );
  const [grooveSet, setGrooveSet] = useState(initialData?.groove_set ?? "");
  const [grooveUseNo, setGrooveUseNo] = useState(
    initialData?.groove_use_no ?? ""
  );
  const [wireState, setWireState] = useState<"" | "First use" | "Second use">(
    initialData?.wire_state ?? ""
  );
  const [cuttingDirection, setCuttingDirection] = useState<
    "" | "From A1 to A2" | "From A2 to A1"
  >(initialData?.cutting_direction ?? "");
  const [a1LengthM, setA1LengthM] = useState(initialData?.a1_length_m ?? "");
  const [a2LengthM, setA2LengthM] = useState(initialData?.a2_length_m ?? "");
  const [wireOnSpoolsM, setWireOnSpoolsM] = useState(
    initialData?.wire_on_spools_m ?? ""
  );
  const [powerBefore, setPowerBefore] = useState(
    initialData?.power_before ?? ""
  );
  const [totalLoops, setTotalLoops] = useState(initialData?.total_loops ?? "");

  const [stones, setStones] = useState<StoneFormRow[]>(
    initialData?.stones && initialData.stones.length > 0
      ? initialData.stones
      : [emptyStone()]
  );
  const [steps, setSteps] = useState<StepFormRow[]>(
    initialData?.steps ?? []
  );

  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [savedResult, setSavedResult] = useState<{
    operation_id: number;
    stones_inserted: number;
    steps_upserted: number;
  } | null>(null);

  const toNumOrNull = (v: string) => {
    const t = v.trim();
    if (!t) return null;
    const n = Number(t);
    return Number.isFinite(n) ? n : null;
  };

  const syncSpoolsAndDirection = (nextA1: string, nextA2: string) => {
    const n1 = toNumOrNull(nextA1);
    const n2 = toNumOrNull(nextA2);
    if (n1 !== null || n2 !== null) {
      setWireOnSpoolsM(String(Math.round(((n1 ?? 0) + (n2 ?? 0)) * 100) / 100));
    }
    if (n1 !== null && n2 !== null && n1 !== n2 && !cuttingDirection) {
      setCuttingDirection(n1 > n2 ? "From A1 to A2" : "From A2 to A1");
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setErrorMsg(null);
    setSavedResult(null);

    try {
      const validStones = stones
        .filter(
          (s) =>
            s.stone_name.trim().length > 0 ||
            s.length_cm.trim().length > 0 ||
            s.width_cm.trim().length > 0 ||
            s.height_cm.trim().length > 0 ||
            s.slabs.trim().length > 0
        )
        .map((s) => {
          const lCm = toNumOrNull(s.length_cm);
          const wCm = toNumOrNull(s.width_cm);
          const hCm = toNumOrNull(s.height_cm);
          return {
            stone_name: s.stone_name.trim() || "Unclassified",
            block_no: s.block_no.trim() || null,
            length_mm: lCm !== null ? Math.round(lCm * 10 * 100) / 100 : null,
            width_mm: wCm !== null ? Math.round(wCm * 10 * 100) / 100 : null,
            height_mm: hCm !== null ? Math.round(hCm * 10 * 100) / 100 : null,
            slabs: toNumOrNull(s.slabs),
          };
        });

      const autoSlabsSum = validStones.reduce(
        (acc, s) => acc + (s.slabs ?? 0),
        0
      );
      const effectiveTotalLoops =
        toNumOrNull(totalLoops) ?? (autoSlabsSum > 0 ? autoSlabsSum : null);

      const validSteps = steps
        .filter((st) => st.step_no.trim().length > 0)
        .map((st) => ({
          step_no: Number(st.step_no),
          feed_pos_mm: Number(st.feed_pos_mm || 0),
          feed_vel_mm_min: Number(st.feed_vel_mm_min || 0),
          line_vel_m_s: Number(st.line_vel_m_s || 0),
          for_length_m: Number(st.for_length_m || 0),
          back_length_m: Number(st.back_length_m || 0),
          a1_tension_n: toNumOrNull(st.a1_tension_n),
          a2_tension_n: toNumOrNull(st.a2_tension_n),
          recorded_cost_time_min: toNumOrNull(st.recorded_cost_time_min),
          recorded_cost_line_m: toNumOrNull(st.recorded_cost_line_m),
          recorded_avg_line_m: toNumOrNull(st.recorded_avg_line_m),
          b1_tension_n: st.b1_tension_n,
          b2_tension_n: st.b2_tension_n,
          swing_angle_d: st.swing_angle_d,
          swing_velo_d_min: st.swing_velo_d_min,
          machine_cost_time_min: st.machine_cost_time_min,
          machine_cost_line_m: st.machine_cost_line_m,
          machine_avg_line_m_min: st.machine_avg_line_m_min,
        }));

      const apiRes = await fetch("/api/operations/save", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          operation_id: toNumOrNull(operationId),
          original_operation_id: initialData?.operation_id ?? null,
          machine_code: machineCode.trim() || "MWS-01",
          started_at: startedAt,
          ended_at: endedAt || null,
          status,
          abort_reason: status === "aborted" ? (abortReason.trim() || null) : null,
          wire_serial: wireSerial.trim() || null,
          operator_start: operatorStart.trim() || null,
          operator_end: operatorEnd.trim() || null,
          groove_set: toNumOrNull(grooveSet),
          groove_use_no: toNumOrNull(grooveUseNo),
          wire_state: wireState || null,
          cutting_direction: cuttingDirection || null,
          a1_length_m: toNumOrNull(a1LengthM),
          a2_length_m: toNumOrNull(a2LengthM),
          ...(initialData?.a1_length_end_m !== undefined
            ? { a1_length_end_m: toNumOrNull(initialData.a1_length_end_m) }
            : {}),
          ...(initialData?.a2_length_end_m !== undefined
            ? { a2_length_end_m: toNumOrNull(initialData.a2_length_end_m) }
            : {}),
          wire_on_spools_m: toNumOrNull(wireOnSpoolsM),
          power_before: toNumOrNull(powerBefore),
          total_loops: effectiveTotalLoops,
          stones: validStones,
          steps: validSteps,
          machine_job: initialData?.machine_job ?? null,
          telemetry: initialData?.telemetry ?? undefined,
          checks: initialData?.checks ?? undefined,
          raw_csv_text: initialData?.raw_storage_path
            ? null
            : (initialData?.raw_csv_text ?? null),
          raw_storage_path: initialData?.raw_storage_path ?? null,
          raw_filename: initialData?.raw_filename ?? null,
        }),
      });

      const rawText = await apiRes.text();
      let res: {
        ok?: boolean;
        error?: string;
        operation_id?: number;
        stones_inserted?: number;
        steps_upserted?: number;
      } = {};
      try {
        res = JSON.parse(rawText);
      } catch {
        setErrorMsg(
          apiRes.status === 413
            ? l(
                "Request payload exceeded server limit (413). Please upload the file via the Signed Storage flow.",
                "تجاوز حجم البيانات حد الخادم (413). يرجى رفع الملف عبر مسار التخزين الموقع."
              )
            : rawText.slice(0, 200) ||
                l(`Server error (${apiRes.status})`, `خطأ في الخادم (${apiRes.status})`)
        );
        return;
      }

      if (!apiRes.ok || !res.ok || !res.operation_id) {
        setErrorMsg(res.error ?? l("Failed to save operation.", "فشل حفظ العملية."));
      } else {
        setSavedResult({
          operation_id: res.operation_id,
          stones_inserted: res.stones_inserted ?? 0,
          steps_upserted: res.steps_upserted ?? 0,
        });
        if (initialData?.operation_id && res.operation_id !== initialData.operation_id) {
          router.push(`/dashboard/operations/${res.operation_id}`);
        } else {
          router.refresh();
        }
        if (onSaved) onSaved(res.operation_id);
      }
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : l("Failed to save operation", "فشل حفظ العملية")
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <form
      onSubmit={handleSubmit}
      className="bg-surface-container rounded-xl p-space-md border border-outline-variant/60 space-y-space-md"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-outline-variant/30 pb-3">
        <div>
          <h3 className="font-headline-sm text-headline-sm text-on-surface font-semibold">
            {lockedOperationId
              ? l(
                  `Feed / Update Data for Operation #${initialData?.operation_id}`,
                  `تغذية / تحديث بيانات العملية #${initialData?.operation_id}`
                )
              : l(
                  "Manual Operation, Blocks & Recipe Steps Entry Form",
                  "نموذج إدخال العملية والبلوكات وخطوات الوصفة يدويًا"
                )}
          </h3>
          <p className="text-[12px] text-outline mt-0.5">
            {l("Writes atomically via", "يكتب بشكل ذري عبر")}{" "}
            <code className="font-mono">import_log_payload</code>{" "}
            {l(
              "RPC with full audit logging and SQL KPI recalculation.",
              "RPC مع تسجيل تدقيق كامل وإعادة حساب مؤشرات الأداء SQL."
            )}
          </p>
        </div>
        <span className="px-2 py-0.5 rounded bg-tertiary/15 text-tertiary font-mono text-[10px] font-bold uppercase">
          {l("Direct DB Form • Atomic RPC", "نموذج مباشر • RPC ذري")}
        </span>
      </div>

      {initialData?.machine_job && (
        <div className="p-3 rounded-lg bg-secondary/10 border border-secondary/40 font-mono text-xs flex flex-wrap items-center justify-between gap-2">
          <div>
            <div className="text-secondary font-semibold">
              {l("Auto-Filled from Cleaned Machine Log", "تم التعبئة تلقائيًا من سجل الماكينة المنقّح")} (
              {initialData.raw_filename ?? "log.CSV"}):{" "}
              <span className="text-on-surface">
                {initialData.steps.length} {l("active steps", "خطوة نشطة")} •{" "}
                {initialData.telemetry?.length ?? 0}{" "}
                {l("telemetry buckets (60s)", "نقطة قياس (60 ثانية)")}
              </span>
            </div>
            <div className="text-outline text-[11px]">
              {l(
                "False PLC block defaults stripped. Add Wire Serial, Operator, Groove Set & Actual Stone Blocks below before applying.",
                "تم حذف القيم الافتراضية الخاطئة للبلوك من PLC. أضف رقم السلك والمشغل ومجموعة الأخاديد وبلوكات الرخام الفعلية أدناه قبل الحفظ."
              )}
            </div>
          </div>
          {initialData.raw_csv_text && (
            <button
              type="button"
              onClick={() => {
                const base = (initialData.raw_filename ?? "machine-log")
                  .replace(/\.(csv|xlsx|txt|gz)$/i, "")
                  .replace(/[^a-zA-Z0-9._-]/g, "_");
                const blob = new Blob([initialData.raw_csv_text!], {
                  type: "text/csv;charset=utf-8",
                });
                const url = URL.createObjectURL(blob);
                const a = document.createElement("a");
                a.href = url;
                a.download = `${base}-cleaned.csv`;
                document.body.appendChild(a);
                a.click();
                document.body.removeChild(a);
                URL.revokeObjectURL(url);
              }}
              className="px-3 py-1.5 rounded bg-secondary text-on-secondary font-bold text-[11px] uppercase hover:opacity-90"
            >
              {l("Download Cleaned CSV", "تحميل ملف CSV المنقّح")}
            </button>
          )}
        </div>
      )}

      {/* Core Operation Metadata */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 font-mono text-xs">
        <div>
          <label className="block text-[10px] uppercase text-outline mb-1">
            {l("Operation ID", "رقم العملية")}{" "}
            {initialData?.operation_id
              ? l(`(Current: #${initialData.operation_id})`, `(الحالي: #${initialData.operation_id})`)
              : l(`(Auto: #${nextSuggestedOpId ?? "next"})`, `(تلقائي: #${nextSuggestedOpId ?? "التالي"})`)}
          </label>
          <input
            type="number"
            min={1}
            value={operationId}
            onChange={(e) => setOperationId(e.target.value)}
            placeholder={l(`Auto (#${nextSuggestedOpId ?? "max+1"})`, `تلقائي (#${nextSuggestedOpId ?? "max+1"})`)}
            className="w-full h-9 px-3 rounded bg-surface-container-lowest border border-outline-variant text-on-surface"
          />
          {initialData?.operation_id &&
            toNumOrNull(operationId) !== null &&
            toNumOrNull(operationId) !== initialData.operation_id && (
              <p className="mt-1 text-[10px] text-amber-500 font-semibold">
                {l(
                  `Will rename Operation #${initialData.operation_id} → #${toNumOrNull(operationId)}`,
                  `سيتم إعادة ترقيم العملية #${initialData.operation_id} ← #${toNumOrNull(operationId)}`
                )}
              </p>
            )}
        </div>
        <div>
          <label className="block text-[10px] uppercase text-outline mb-1">
            {l("Machine Code", "كود الماكينة")}
          </label>
          <input
            type="text"
            value={machineCode}
            onChange={(e) => setMachineCode(e.target.value)}
            required
            className="w-full h-9 px-3 rounded bg-surface-container-lowest border border-outline-variant text-on-surface"
          />
        </div>
        <div>
          <label className="block text-[10px] uppercase text-outline mb-1">
            {l("Started At *", "وقت البدء *")}
          </label>
          <input
            type="datetime-local"
            value={startedAt}
            onChange={(e) => setStartedAt(e.target.value)}
            required
            className="w-full h-9 px-3 rounded bg-surface-container-lowest border border-outline-variant text-on-surface"
          />
        </div>
        <div>
          <label className="block text-[10px] uppercase text-outline mb-1">
            {l("Ended At", "وقت الانتهاء")}
          </label>
          <input
            type="datetime-local"
            value={endedAt}
            onChange={(e) => setEndedAt(e.target.value)}
            className="w-full h-9 px-3 rounded bg-surface-container-lowest border border-outline-variant text-on-surface"
          />
        </div>
        <div>
          <label className="block text-[10px] uppercase text-outline mb-1">
            {l("Status", "الحالة")}
          </label>
          <select
            value={status}
            onChange={(e) =>
              setStatus(e.target.value as "completed" | "running" | "aborted")
            }
            className="w-full h-9 px-2 rounded bg-surface-container-lowest border border-outline-variant text-on-surface"
          >
            <option value="completed">{l("Completed", "مكتملة")}</option>
            <option value="running">{l("Running", "قيد التشغيل")}</option>
            <option value="aborted">{l("Aborted (Incomplete / Stone Exit)", "ملغاة (غير مكتملة / خروج حجر)")}</option>
          </select>
        </div>
      </div>

      {status === "aborted" && (
        <div className="p-3 rounded-lg bg-error/10 border border-error/40 flex flex-col sm:flex-row sm:items-center gap-3 font-mono text-xs">
          <div className="flex items-center gap-1.5 text-error font-semibold shrink-0">
            <span className="material-symbols-outlined text-[16px]">report_problem</span>
            <span>{l("Abort / Incomplete Reason:", "سبب الإلغاء / عدم الاكتمال:")}</span>
          </div>
          <input
            type="text"
            list="abort-reason-presets"
            value={abortReason}
            onChange={(e) => setAbortReason(e.target.value)}
            placeholder={l(
              "e.g. Stone exited block, Block cracked, Wire break...",
              "مثال: خروج الحجر، كسر البلوك، قطع السلك..."
            )}
            className="flex-1 h-8 px-2.5 rounded bg-surface-container-lowest border border-error/40 text-on-surface font-sans"
          />
          <datalist id="abort-reason-presets">
            <option value="خروج الحجر / Stone exited" />
            <option value="كسر البلوك / Block cracked" />
            <option value="قطع السلك / Wire break" />
            <option value="عطل ماكينة / Machine fault" />
            <option value="انقطاع كهرباء / Power outage" />
          </datalist>
        </div>
      )}

      {/* Operator, Wire & Spools */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3 font-mono text-xs bg-surface-container-low p-3 rounded-lg border border-outline-variant/40">
        <div>
          <label className="block text-[10px] uppercase text-outline mb-1">
            {l("Wire Serial", "رقم السلك")}
          </label>
          <input
            type="text"
            list="wire-serial-options"
            value={wireSerial}
            onChange={(e) => setWireSerial(e.target.value)}
            placeholder={l("e.g. BL60LF", "مثال: BL60LF")}
            className="w-full h-8 px-2.5 rounded bg-surface-container-lowest border border-outline-variant text-on-surface"
          />
          {wireOptions.length > 0 && (
            <datalist id="wire-serial-options">
              {wireOptions.map((w) => (
                <option key={w} value={w} />
              ))}
            </datalist>
          )}
        </div>
        <div>
          <label className="block text-[10px] uppercase text-outline mb-1">
            {l("Operator Start", "مشغل البدء")}
          </label>
          <input
            type="text"
            value={operatorStart}
            onChange={(e) => setOperatorStart(e.target.value)}
            placeholder={l("Name", "الاسم")}
            className="w-full h-8 px-2.5 rounded bg-surface-container-lowest border border-outline-variant text-on-surface"
          />
        </div>
        <div>
          <label className="block text-[10px] uppercase text-outline mb-1">
            {l("Operator End", "مشغل الانتهاء")}
          </label>
          <input
            type="text"
            value={operatorEnd}
            onChange={(e) => setOperatorEnd(e.target.value)}
            placeholder={l("Name", "الاسم")}
            className="w-full h-8 px-2.5 rounded bg-surface-container-lowest border border-outline-variant text-on-surface"
          />
        </div>
        <div>
          <label className="block text-[10px] uppercase text-outline mb-1">
            {l("Groove Set (1–24)", "مجموعة الأخاديد (1–24)")}
          </label>
          <select
            value={grooveSet}
            onChange={(e) => setGrooveSet(e.target.value)}
            className="w-full h-8 px-2 rounded bg-surface-container-lowest border border-outline-variant text-on-surface"
          >
            <option value="">—</option>
            {Array.from({ length: 24 }, (_, i) => i + 1).map((g) => (
              <option key={g} value={String(g)}>
                #{g}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="block text-[10px] uppercase text-outline mb-1">
            {l("Groove Use #", "استخدام الأخدود #")}
          </label>
          <input
            type="number"
            min={1}
            value={grooveUseNo}
            onChange={(e) => setGrooveUseNo(e.target.value)}
            className="w-full h-8 px-2.5 rounded bg-surface-container-lowest border border-outline-variant text-on-surface"
          />
        </div>
        <div>
          <label className="block text-[10px] uppercase text-outline mb-1">
            {l("Wire State", "حالة السلك")}
          </label>
          <select
            value={wireState}
            onChange={(e) =>
              setWireState(e.target.value as "" | "First use" | "Second use")
            }
            className="w-full h-8 px-2 rounded bg-surface-container-lowest border border-outline-variant text-on-surface"
          >
            <option value="">—</option>
            <option value="First use">{l("First use", "استخدام أول")}</option>
            <option value="Second use">{l("Second use", "استخدام ثانٍ")}</option>
          </select>
        </div>
        <div>
          <label className="block text-[10px] uppercase text-outline mb-1">
            {l("Cutting Direction", "اتجاه القص")}
          </label>
          <select
            value={cuttingDirection}
            onChange={(e) =>
              setCuttingDirection(
                e.target.value as "" | "From A1 to A2" | "From A2 to A1"
              )
            }
            className="w-full h-8 px-2 rounded bg-surface-container-lowest border border-outline-variant text-on-surface"
          >
            <option value="">—</option>
            <option value="From A1 to A2">{l("From A1 to A2", "من A1 إلى A2")}</option>
            <option value="From A2 to A1">{l("From A2 to A1", "من A2 إلى A1")}</option>
          </select>
        </div>
        <div>
          <label className="block text-[10px] uppercase text-outline mb-1">
            {l("A1 Length (m)", "طول A1 (m)")}
          </label>
          <input
            type="number"
            step="any"
            value={a1LengthM}
            onChange={(e) => {
              setA1LengthM(e.target.value);
              syncSpoolsAndDirection(e.target.value, a2LengthM);
            }}
            className="w-full h-8 px-2.5 rounded bg-surface-container-lowest border border-outline-variant text-on-surface"
          />
        </div>
        <div>
          <label className="block text-[10px] uppercase text-outline mb-1">
            {l("A2 Length (m)", "طول A2 (m)")}
          </label>
          <input
            type="number"
            step="any"
            value={a2LengthM}
            onChange={(e) => {
              setA2LengthM(e.target.value);
              syncSpoolsAndDirection(a1LengthM, e.target.value);
            }}
            className="w-full h-8 px-2.5 rounded bg-surface-container-lowest border border-outline-variant text-on-surface"
          />
        </div>
        <div>
          <label className="block text-[10px] uppercase text-outline mb-1">
            {l("Wire on Spools (m)", "السلك على البكرات (m)")}
          </label>
          <input
            type="number"
            step="any"
            value={wireOnSpoolsM}
            onChange={(e) => setWireOnSpoolsM(e.target.value)}
            className="w-full h-8 px-2.5 rounded bg-surface-container-lowest border border-outline-variant text-on-surface"
          />
        </div>
        <div>
          <label className="block text-[10px] uppercase text-outline mb-1">
            {l("Power Before (kWh)", "عداد الكهرباء قبل (kWh)")}
          </label>
          <input
            type="number"
            step="any"
            value={powerBefore}
            onChange={(e) => setPowerBefore(e.target.value)}
            className="w-full h-8 px-2.5 rounded bg-surface-container-lowest border border-outline-variant text-on-surface"
          />
        </div>
        <div>
          <label className="block text-[10px] uppercase text-outline mb-1">
            {l("Total Loops", "إجمالي اللفات")}
          </label>
          <input
            type="number"
            min={0}
            value={totalLoops}
            onChange={(e) => setTotalLoops(e.target.value)}
            className="w-full h-8 px-2.5 rounded bg-surface-container-lowest border border-outline-variant text-on-surface"
          />
        </div>
      </div>

      {/* Stone Blocks Section */}
      <div className="space-y-2">
        <div className="flex items-center justify-between">
          <div className="font-label-sm text-xs uppercase text-secondary font-bold">
            {l(
              "Marble Blocks Sawn (Dimensions in cm — auto-calculates Area with factor 52)",
              "بلوكات الرخام المقصوصة (الأبعاد بالسنتيمتر cm — تحسب المساحة تلقائيًا بمعامل 52)"
            )}
          </div>
          <button
            type="button"
            onClick={() => setStones((prev) => [...prev, emptyStone()])}
            className="px-2.5 py-1 rounded bg-surface-container-high border border-outline-variant text-on-surface font-mono text-[11px] hover:border-secondary"
          >
            {l("+ Add Block", "+ إضافة بلوك")}
          </button>
        </div>

        {stoneOptions.length > 0 && (
          <datalist id="stone-name-options">
            {stoneOptions.map((s) => (
              <option key={s} value={s} />
            ))}
          </datalist>
        )}

        <div className="space-y-2">
          {stones.map((st, idx) => {
            const lenM = Number(st.length_cm || 0) / 100;
            const w = Number(st.width_cm || 0) / 100;
            const h = Number(st.height_cm || 0) / 100;
            const previewArea = lenM > 0 && w > 0 && h > 0 ? lenM * w * h * 52 : null;

            return (
              <div
                key={idx}
                className="grid grid-cols-2 sm:grid-cols-7 gap-2 items-end bg-surface-container-lowest p-2.5 rounded border border-outline-variant/50 font-mono text-xs"
              >
                <div className="col-span-2 sm:col-span-1">
                  <label className="block text-[9px] text-outline uppercase mb-0.5">
                    {l("Stone Name", "نوع الحجر")}
                  </label>
                  <input
                    type="text"
                    list="stone-name-options"
                    value={st.stone_name}
                    onChange={(e) => {
                      const val = e.target.value;
                      setStones((prev) =>
                        prev.map((row, i) =>
                          i === idx ? { ...row, stone_name: val } : row
                        )
                      );
                    }}
                    placeholder={l("e.g. Volax", "مثال: Volax")}
                    className="w-full h-8 px-2 rounded bg-surface-container-low border border-outline-variant text-on-surface"
                  />
                </div>
                <div>
                  <label className="block text-[9px] text-outline uppercase mb-0.5">
                    {l("Block #", "رقم البلوك")}
                  </label>
                  <input
                    type="text"
                    value={st.block_no}
                    onChange={(e) => {
                      const val = e.target.value;
                      setStones((prev) =>
                        prev.map((row, i) =>
                          i === idx ? { ...row, block_no: val } : row
                        )
                      );
                    }}
                    placeholder="27603"
                    className="w-full h-8 px-2 rounded bg-surface-container-low border border-outline-variant text-on-surface"
                  />
                </div>
                <div>
                  <label className="block text-[9px] text-outline uppercase mb-0.5">
                    {l("L (cm)", "الطول (cm)")}
                  </label>
                  <input
                    type="number"
                    step="any"
                    value={st.length_cm}
                    onChange={(e) => {
                      const val = e.target.value;
                      setStones((prev) =>
                        prev.map((row, i) =>
                          i === idx ? { ...row, length_cm: val } : row
                        )
                      );
                    }}
                    placeholder="301"
                    className="w-full h-8 px-2 rounded bg-surface-container-low border border-outline-variant text-on-surface"
                  />
                </div>
                <div>
                  <label className="block text-[9px] text-outline uppercase mb-0.5">
                    {l("W (cm)", "العرض (cm)")}
                  </label>
                  <input
                    type="number"
                    step="any"
                    value={st.width_cm}
                    onChange={(e) => {
                      const val = e.target.value;
                      setStones((prev) =>
                        prev.map((row, i) =>
                          i === idx ? { ...row, width_cm: val } : row
                        )
                      );
                    }}
                    placeholder="188"
                    className="w-full h-8 px-2 rounded bg-surface-container-low border border-outline-variant text-on-surface"
                  />
                </div>
                <div>
                  <label className="block text-[9px] text-outline uppercase mb-0.5">
                    {l("H (cm)", "الارتفاع (cm)")}
                  </label>
                  <input
                    type="number"
                    step="any"
                    value={st.height_cm}
                    onChange={(e) => {
                      const val = e.target.value;
                      setStones((prev) =>
                        prev.map((row, i) =>
                          i === idx ? { ...row, height_cm: val } : row
                        )
                      );
                    }}
                    placeholder="188"
                    className="w-full h-8 px-2 rounded bg-surface-container-low border border-outline-variant text-on-surface"
                  />
                </div>
                <div>
                  <label className="block text-[9px] text-outline uppercase mb-0.5">
                    {l("Slabs", "الألواح")} {previewArea ? `(${previewArea.toFixed(1)} m²)` : ""}
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={st.slabs}
                    onChange={(e) => {
                      const val = e.target.value;
                      setStones((prev) =>
                        prev.map((row, i) =>
                          i === idx ? { ...row, slabs: val } : row
                        )
                      );
                    }}
                    placeholder="97"
                    className="w-full h-8 px-2 rounded bg-surface-container-low border border-outline-variant text-on-surface"
                  />
                </div>
                <div className="flex justify-end">
                  <button
                    type="button"
                    onClick={() =>
                      setStones((prev) =>
                        prev.length > 1
                          ? prev.filter((_, i) => i !== idx)
                          : [emptyStone()]
                      )
                    }
                    className="h-8 px-2.5 rounded bg-error/15 text-error hover:bg-error/25 text-[11px]"
                  >
                    {l("Remove", "حذف")}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Recipe Steps Section */}
      <div className="space-y-2">
        <div className="flex items-center justify-between">
          <div className="font-label-sm text-xs uppercase text-tertiary font-bold">
            {l(
              `Cutting Recipe Steps (${steps.length} step${steps.length === 1 ? "" : "s"})`,
              `خطوات وصفة القص (${steps.length} خطوة)`
            )}
          </div>
          <button
            type="button"
            onClick={() =>
              setSteps((prev) => [...prev, emptyStep(prev.length + 1)])
            }
            className="px-2.5 py-1 rounded bg-surface-container-high border border-outline-variant text-on-surface font-mono text-[11px] hover:border-tertiary"
          >
            {l("+ Add Step", "+ إضافة خطوة")}
          </button>
        </div>

        {steps.length > 0 && (
          <div className="overflow-x-auto rounded border border-outline-variant/50 bg-surface-container-lowest">
            <table className="w-full text-start font-mono text-[11px]">
              <thead>
                <tr className="bg-surface-container-low text-outline uppercase text-[10px]">
                  <th className="p-2">{l("Step", "الخطوة")}</th>
                  <th className="p-2">{l("FeedPos (mm)", "موضع النزول (mm)")}</th>
                  <th className="p-2">{l("FeedVel (mm/min)", "سرعة النزول (mm/min)")}</th>
                  <th className="p-2">{l("LineVel (m/s)", "سرعة السلك (m/s)")}</th>
                  <th className="p-2">{l("ForLen (m)", "طول أمامي (m)")}</th>
                  <th className="p-2">{l("BackLen (m)", "طول خلفي (m)")}</th>
                  <th className="p-2">{l("A1/A2 Ten (N)", "شد A1/A2 (N)")}</th>
                  <th className="p-2">{l("Rec Avg (m/m²)", "متوسط مسجل (m/m²)")}</th>
                  <th className="p-2 text-end">{l("Action", "إجراء")}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-surface-container-high/40">
                {steps.map((st, idx) => (
                  <tr key={idx}>
                    <td className="p-1.5 w-16">
                      <input
                        type="number"
                        min={1}
                        value={st.step_no}
                        onChange={(e) => {
                          const val = e.target.value;
                          setSteps((prev) =>
                            prev.map((r, i) =>
                              i === idx ? { ...r, step_no: val } : r
                            )
                          );
                        }}
                        className="w-14 h-7 px-1.5 rounded bg-surface-container-low border border-outline-variant"
                      />
                    </td>
                    <td className="p-1.5">
                      <input
                        type="number"
                        step="any"
                        value={st.feed_pos_mm}
                        onChange={(e) => {
                          const val = e.target.value;
                          setSteps((prev) =>
                            prev.map((r, i) =>
                              i === idx ? { ...r, feed_pos_mm: val } : r
                            )
                          );
                        }}
                        className="w-20 h-7 px-1.5 rounded bg-surface-container-low border border-outline-variant"
                      />
                    </td>
                    <td className="p-1.5">
                      <input
                        type="number"
                        step="any"
                        value={st.feed_vel_mm_min}
                        onChange={(e) => {
                          const val = e.target.value;
                          setSteps((prev) =>
                            prev.map((r, i) =>
                              i === idx ? { ...r, feed_vel_mm_min: val } : r
                            )
                          );
                        }}
                        className="w-20 h-7 px-1.5 rounded bg-surface-container-low border border-outline-variant"
                      />
                    </td>
                    <td className="p-1.5">
                      <input
                        type="number"
                        step="any"
                        value={st.line_vel_m_s}
                        onChange={(e) => {
                          const val = e.target.value;
                          setSteps((prev) =>
                            prev.map((r, i) =>
                              i === idx ? { ...r, line_vel_m_s: val } : r
                            )
                          );
                        }}
                        className="w-16 h-7 px-1.5 rounded bg-surface-container-low border border-outline-variant"
                      />
                    </td>
                    <td className="p-1.5">
                      <input
                        type="number"
                        step="any"
                        value={st.for_length_m}
                        onChange={(e) => {
                          const val = e.target.value;
                          setSteps((prev) =>
                            prev.map((r, i) =>
                              i === idx ? { ...r, for_length_m: val } : r
                            )
                          );
                        }}
                        className="w-20 h-7 px-1.5 rounded bg-surface-container-low border border-outline-variant"
                      />
                    </td>
                    <td className="p-1.5">
                      <input
                        type="number"
                        step="any"
                        value={st.back_length_m}
                        onChange={(e) => {
                          const val = e.target.value;
                          setSteps((prev) =>
                            prev.map((r, i) =>
                              i === idx ? { ...r, back_length_m: val } : r
                            )
                          );
                        }}
                        className="w-20 h-7 px-1.5 rounded bg-surface-container-low border border-outline-variant"
                      />
                    </td>
                    <td className="p-1.5">
                      <div className="flex gap-1">
                        <input
                          type="number"
                          step="any"
                          value={st.a1_tension_n}
                          onChange={(e) => {
                            const val = e.target.value;
                            setSteps((prev) =>
                              prev.map((r, i) =>
                                i === idx ? { ...r, a1_tension_n: val } : r
                              )
                            );
                          }}
                          placeholder="A1"
                          className="w-14 h-7 px-1 rounded bg-surface-container-low border border-outline-variant"
                        />
                        <input
                          type="number"
                          step="any"
                          value={st.a2_tension_n}
                          onChange={(e) => {
                            const val = e.target.value;
                            setSteps((prev) =>
                              prev.map((r, i) =>
                                i === idx ? { ...r, a2_tension_n: val } : r
                              )
                            );
                          }}
                          placeholder="A2"
                          className="w-14 h-7 px-1 rounded bg-surface-container-low border border-outline-variant"
                        />
                      </div>
                    </td>
                    <td className="p-1.5">
                      <input
                        type="number"
                        step="any"
                        value={st.recorded_avg_line_m}
                        onChange={(e) => {
                          const val = e.target.value;
                          setSteps((prev) =>
                            prev.map((r, i) =>
                              i === idx ? { ...r, recorded_avg_line_m: val } : r
                            )
                          );
                        }}
                        placeholder="—"
                        className="w-16 h-7 px-1.5 rounded bg-surface-container-low border border-outline-variant"
                      />
                    </td>
                    <td className="p-1.5 text-end">
                      <button
                        type="button"
                        onClick={() =>
                          setSteps((prev) => prev.filter((_, i) => i !== idx))
                        }
                        className="px-2 py-1 rounded bg-error/15 text-error hover:bg-error/25 text-[10px]"
                      >
                        ✕
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {errorMsg && (
        <div className="p-3 rounded bg-error/15 border border-error/40 text-error font-mono text-xs">
          {errorMsg}
        </div>
      )}

      {savedResult && (
        <div className="p-3 rounded bg-tertiary/15 border border-tertiary/40 text-tertiary font-mono text-xs flex flex-wrap items-center justify-between gap-2">
          <span>
            {l(
              `✅ Saved Operation #${savedResult.operation_id} (${savedResult.stones_inserted} stone block(s), ${savedResult.steps_upserted} recipe step(s))`,
              `✅ تم حفظ العملية #${savedResult.operation_id} (${savedResult.stones_inserted} بلوك، ${savedResult.steps_upserted} خطوة وصفة)`
            )}
          </span>
          <Link
            href={`/dashboard/operations/${savedResult.operation_id}`}
            className="px-3 py-1 rounded bg-secondary text-on-secondary font-bold"
          >
            {l(`Inspect Operation #${savedResult.operation_id} →`, `فحص العملية #${savedResult.operation_id} ←`)}
          </Link>
        </div>
      )}

      <div className="flex items-center justify-end gap-2">
        <button
          type="submit"
          disabled={submitting}
          className="px-5 py-2 rounded bg-tertiary text-on-tertiary font-label-sm text-label-sm uppercase font-bold flex items-center gap-2 hover:opacity-90 transition-opacity disabled:opacity-50"
        >
          <span className="material-symbols-outlined text-[18px]">save</span>
          {submitting
            ? l("Saving via Atomic RPC...", "جارٍ الحفظ عبر RPC الذري...")
            : initialData?.operation_id &&
                toNumOrNull(operationId) !== null &&
                toNumOrNull(operationId) !== initialData.operation_id
              ? l(
                  `Rename #${initialData.operation_id} → #${toNumOrNull(operationId)} & Save`,
                  `إعادة ترقيم #${initialData.operation_id} ← #${toNumOrNull(operationId)} وحفظ`
                )
              : lockedOperationId
                ? l(
                    `Save Data for Operation #${initialData?.operation_id}`,
                    `حفظ بيانات العملية #${initialData?.operation_id}`
                  )
                : l("Save Operation to Database", "حفظ العملية في قاعدة البيانات")}
        </button>
      </div>
    </form>
  );
}
