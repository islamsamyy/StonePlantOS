"use client";

import { useMemo, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import {
  MACHINE_CONDITION_OPTIONS,
  STONE_CONDITION_OPTIONS,
  buildDefaultShiftWindow,
  detectShiftForTimestamp,
  formatShiftTimeShort,
  parseNaiveWallClockMs,
  type OperationOperatorShiftRow,
  type OperatorDirectoryRow,
  type WorkShiftConfig,
} from "@/lib/operator-shifts";
import { saveOperatorShiftAction } from "./actions";

export interface OperationChoice {
  operation_id: number;
  machine_code: string;
  status: string;
  started_at: string | null;
  ended_at: string | null;
  stone_names: string | null;
  block_nos: string | null;
  wire_serial: string | null;
}

function toDatetimeLocal(iso: string | null | undefined): string {
  if (!iso) return "";
  return iso.trim().replace(" ", "T").slice(0, 16);
}

function nowDatetimeLocal(): string {
  const d = new Date();
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(
    d.getHours()
  )}:${pad(d.getMinutes())}`;
}

function todayYmd(): string {
  const d = new Date();
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export default function OperatorShiftForm({
  operations,
  operators,
  workShifts,
  initialOperationId,
  editingShift,
  onClearEdit,
}: {
  operations: OperationChoice[];
  operators: OperatorDirectoryRow[];
  workShifts: WorkShiftConfig[];
  initialOperationId?: number;
  editingShift?: OperationOperatorShiftRow | null;
  onClearEdit?: () => void;
}) {
  const router = useRouter();

  const defaultOpId =
    editingShift?.operation_id ??
    initialOperationId ??
    operations.find((o) => o.status === "running")?.operation_id ??
    operations[0]?.operation_id ??
    0;

  const initialNow = nowDatetimeLocal();
  const initialDetectedShift = detectShiftForTimestamp(initialNow, workShifts);

  const [operationId, setOperationId] = useState<string>(
    defaultOpId ? String(defaultOpId) : ""
  );
  const [operatorName, setOperatorName] = useState<string>(
    editingShift?.operator_name ?? ""
  );
  const [shiftCode, setShiftCode] = useState<string>(
    editingShift?.shift_code ?? initialDetectedShift.code
  );
  const [startedAt, setStartedAt] = useState<string>(
    editingShift ? toDatetimeLocal(editingShift.started_at) : initialNow
  );
  const [endedAt, setEndedAt] = useState<string>(
    editingShift ? toDatetimeLocal(editingShift.ended_at) : ""
  );
  const [powerStart, setPowerStart] = useState<string>(
    editingShift?.power_reading_start != null
      ? String(editingShift.power_reading_start)
      : ""
  );
  const [powerEnd, setPowerEnd] = useState<string>(
    editingShift?.power_reading_end != null
      ? String(editingShift.power_reading_end)
      : ""
  );
  const [wireA1End, setWireA1End] = useState<string>(
    editingShift?.wire_a1_end_m != null ? String(editingShift.wire_a1_end_m) : ""
  );
  const [wireA2End, setWireA2End] = useState<string>(
    editingShift?.wire_a2_end_m != null ? String(editingShift.wire_a2_end_m) : ""
  );
  const [cutDepthMm, setCutDepthMm] = useState<string>(
    editingShift?.cut_depth_mm != null ? String(editingShift.cut_depth_mm) : ""
  );
  const [machineCondition, setMachineCondition] = useState<string>(
    editingShift?.machine_condition ?? MACHINE_CONDITION_OPTIONS[0]
  );
  const [stoneCondition, setStoneCondition] = useState<string>(
    editingShift?.stone_condition ?? STONE_CONDITION_OPTIONS[0]
  );
  const [handoverNotes, setHandoverNotes] = useState<string>(
    editingShift?.handover_notes ?? ""
  );

  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [savedOpId, setSavedOpId] = useState<number | null>(null);

  const selectedOp = useMemo(
    () => operations.find((o) => String(o.operation_id) === operationId) ?? null,
    [operations, operationId]
  );

  const liveHours = useMemo(() => {
    if (!startedAt || !endedAt) return null;
    const s = parseNaiveWallClockMs(startedAt);
    const e = parseNaiveWallClockMs(endedAt);
    if (s === null || e === null || e < s) return null;
    return Math.round(((e - s) / 3600000) * 100) / 100;
  }, [startedAt, endedAt]);

  const livePowerDelta = useMemo(() => {
    const p1 = Number(powerStart);
    const p2 = Number(powerEnd);
    if (
      powerStart.trim() === "" ||
      powerEnd.trim() === "" ||
      !Number.isFinite(p1) ||
      !Number.isFinite(p2)
    ) {
      return null;
    }
    return Math.round((p2 - p1) * 100) / 100;
  }, [powerStart, powerEnd]);

  function applyFixedShiftPreset(code: string) {
    const baseDate = startedAt ? startedAt.slice(0, 10) : todayYmd();
    const win = buildDefaultShiftWindow(baseDate, code, workShifts);
    setShiftCode(code);
    setStartedAt(win.startedAt);
    setEndedAt(win.endedAt);
  }

  function handleStartChange(val: string) {
    setStartedAt(val);
    if (val) {
      const detected = detectShiftForTimestamp(val, workShifts);
      setShiftCode(detected.code);
    }
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setErrorMsg(null);
    setSavedOpId(null);

    const opIdNum = Number(operationId);
    if (!Number.isFinite(opIdNum) || opIdNum <= 0) {
      setErrorMsg("Please select an operation / اختر العملية أولاً.");
      return;
    }
    if (!operatorName.trim()) {
      setErrorMsg("Please select or enter the operator name / أدخل اسم العامل.");
      return;
    }
    if (!startedAt) {
      setErrorMsg("Start time is required / وقت البدء مطلوب.");
      return;
    }

    setSubmitting(true);
    try {
      const res = await saveOperatorShiftAction({
        id: editingShift?.id ?? null,
        operation_id: opIdNum,
        operator_name: operatorName.trim(),
        shift_code: shiftCode,
        started_at: startedAt,
        ended_at: endedAt || null,
        power_reading_start: powerStart.trim() === "" ? null : Number(powerStart),
        power_reading_end: powerEnd.trim() === "" ? null : Number(powerEnd),
        wire_a1_end_m: wireA1End.trim() === "" ? null : Number(wireA1End),
        wire_a2_end_m: wireA2End.trim() === "" ? null : Number(wireA2End),
        cut_depth_mm: cutDepthMm.trim() === "" ? null : Number(cutDepthMm),
        machine_condition: machineCondition || null,
        stone_condition: stoneCondition || null,
        handover_notes: handoverNotes.trim() || null,
      });

      if (!res.ok) {
        setErrorMsg(res.error);
        return;
      }

      setSavedOpId(res.operation_id);
      if (editingShift && onClearEdit) {
        onClearEdit();
      } else {
        setEndedAt("");
        setPowerStart("");
        setPowerEnd("");
        setWireA1End("");
        setWireA2End("");
        setCutDepthMm("");
        setHandoverNotes("");
      }
      router.refresh();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Failed to save shift.");
    } finally {
      setSubmitting(false);
    }
  }

  const activeOperators = operators.filter((o) => o.is_active !== false);

  return (
    <form
      onSubmit={handleSubmit}
      className="bg-surface-container rounded-xl p-space-md border border-outline-variant/60 space-y-5"
    >
      {/* Form Header */}
      <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-outline-variant/40">
        <div className="flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-lg bg-secondary/15 text-secondary flex items-center justify-center">
            <span className="material-symbols-outlined text-[20px]">
              assignment_ind
            </span>
          </div>
          <div>
            <h2 className="font-headline-sm text-headline-sm text-on-surface font-semibold">
              {editingShift
                ? `Edit / Complete Shift #${editingShift.id} (تعديل / إنهاء الوردية)`
                : "Operator Shift & Handover Form (نموذج تسجيل وردية العامل)"}
            </h2>
            <p className="text-[11px] text-outline">
              Record operator start/end times, power &amp; wire readings at handover, machine/stone status, and notes.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {liveHours !== null ? (
            <span className="px-2.5 py-1 rounded-full bg-tertiary/15 text-tertiary font-mono text-xs font-bold">
              {liveHours.toFixed(2)} h worked
            </span>
          ) : (
            <span className="px-2.5 py-1 rounded-full bg-amber-500/15 text-amber-400 font-mono text-xs font-bold">
              Active / In-Progress (وردية جارية)
            </span>
          )}
          {editingShift && onClearEdit && (
            <button
              type="button"
              onClick={onClearEdit}
              className="px-2.5 py-1 rounded bg-surface-container-high border border-outline-variant text-xs font-mono text-on-surface hover:border-secondary"
            >
              Cancel Edit
            </button>
          )}
        </div>
      </div>

      {/* Section 1: Operation & Operator */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="space-y-1.5">
          <label className="block font-label-sm text-[11px] uppercase text-outline font-mono">
            Operation / Stone Block (العملية / الحجر) *
          </label>
          <select
            value={operationId}
            onChange={(e) => setOperationId(e.target.value)}
            required
            className="w-full h-10 px-3 rounded-lg bg-surface-container-lowest border border-outline-variant text-on-surface font-mono text-xs focus:border-secondary focus:outline-none"
          >
            <option value="">-- Select Operation / اختر العملية --</option>
            {operations.map((op) => (
              <option key={op.operation_id} value={String(op.operation_id)}>
                #{op.operation_id} [{op.status.toUpperCase()}] ·{" "}
                {op.stone_names || "Unknown Stone"}
                {op.block_nos ? ` (Block ${op.block_nos})` : ""} ·{" "}
                {op.started_at ? op.started_at.replace("T", " ").slice(0, 16) : "—"}
              </option>
            ))}
          </select>
          {selectedOp && (
            <div className="text-[11px] font-mono text-outline flex flex-wrap gap-3 pt-0.5">
              <span>Saw: {selectedOp.machine_code}</span>
              {selectedOp.wire_serial && <span>Wire: {selectedOp.wire_serial}</span>}
              <span>
                Op Window:{" "}
                {selectedOp.started_at
                  ? selectedOp.started_at.replace("T", " ").slice(0, 16)
                  : "—"}{" "}
                →{" "}
                {selectedOp.ended_at
                  ? selectedOp.ended_at.replace("T", " ").slice(0, 16)
                  : "Running"}
              </span>
            </div>
          )}
        </div>

        <div className="space-y-1.5">
          <label className="block font-label-sm text-[11px] uppercase text-outline font-mono">
            Operator Name (اسم العامل) *
          </label>
          <input
            type="text"
            list="operator-directory-options"
            value={operatorName}
            onChange={(e) => setOperatorName(e.target.value)}
            placeholder="Select or type operator name (مثال: Song / Tao / أحمد)..."
            required
            className="w-full h-10 px-3 rounded-lg bg-surface-container-lowest border border-outline-variant text-on-surface text-sm focus:border-secondary focus:outline-none"
          />
          <datalist id="operator-directory-options">
            {activeOperators.map((op) => (
              <option key={op.name} value={op.name} />
            ))}
          </datalist>
          {activeOperators.length > 0 && (
            <div className="flex flex-wrap gap-1.5 pt-0.5">
              {activeOperators.slice(0, 10).map((op) => {
                const isSelected =
                  operatorName.trim().toLowerCase() === op.name.toLowerCase();
                return (
                  <button
                    key={op.name}
                    type="button"
                    onClick={() => setOperatorName(op.name)}
                    className={`px-2 py-0.5 rounded-full text-[11px] font-mono border transition-colors ${
                      isSelected
                        ? "bg-secondary text-on-secondary border-secondary font-bold"
                        : "bg-surface-container-low text-on-surface-variant border-outline-variant/60 hover:border-secondary"
                    }`}
                  >
                    {op.name}
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Section 2: Fixed Shift & Start/End Times */}
      <div className="bg-surface-container-low rounded-lg p-3.5 border border-outline-variant/50 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="font-label-sm text-[11px] uppercase text-secondary font-bold font-mono">
            Shift &amp; Time Window (الوردية ووقت البدء والانتهاء)
          </span>
          <div className="flex flex-wrap items-center gap-1.5">
            {workShifts.map((sh) => (
              <button
                key={sh.code}
                type="button"
                onClick={() => applyFixedShiftPreset(sh.code)}
                className="px-2.5 py-1 rounded bg-surface-container-highest hover:bg-secondary hover:text-on-secondary text-[10px] font-mono border border-outline-variant/60 transition-colors"
              >
                Fill {sh.code === "day" ? "Day" : sh.code === "night" ? "Night" : sh.code}{" "}
                ({formatShiftTimeShort(sh.start_time)}–{formatShiftTimeShort(sh.end_time)})
              </button>
            ))}
            <button
              type="button"
              onClick={() => setEndedAt(nowDatetimeLocal())}
              className="px-2.5 py-1 rounded bg-tertiary/15 text-tertiary hover:bg-tertiary hover:text-on-tertiary text-[10px] font-mono font-bold transition-colors"
            >
              End Now (إنهاء الآن)
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div>
            <label className="block font-label-sm text-[10px] uppercase text-outline mb-1 font-mono">
              Shift (الوردية)
            </label>
            <select
              value={shiftCode}
              onChange={(e) => setShiftCode(e.target.value)}
              className="w-full h-9 px-2.5 rounded bg-surface-container-lowest border border-outline-variant text-on-surface font-mono text-xs"
            >
              {workShifts.map((sh) => (
                <option key={sh.code} value={sh.code}>
                  {sh.name} ({formatShiftTimeShort(sh.start_time)} →{" "}
                  {formatShiftTimeShort(sh.end_time)})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block font-label-sm text-[10px] uppercase text-outline mb-1 font-mono">
              Shift Start Time (وقت البدء) *
            </label>
            <input
              type="datetime-local"
              value={startedAt}
              onChange={(e) => handleStartChange(e.target.value)}
              required
              className="w-full h-9 px-2.5 rounded bg-surface-container-lowest border border-outline-variant text-on-surface font-mono text-xs"
            />
          </div>

          <div>
            <label className="block font-label-sm text-[10px] uppercase text-outline mb-1 font-mono">
              Shift End Time (وقت الانتهاء — اختياري لو لسه شغال)
            </label>
            <input
              type="datetime-local"
              value={endedAt}
              onChange={(e) => setEndedAt(e.target.value)}
              className="w-full h-9 px-2.5 rounded bg-surface-container-lowest border border-outline-variant text-on-surface font-mono text-xs"
            />
          </div>
        </div>
      </div>

      {/* Section 3: Handover Readings (Power, Wire Spools, Cut Depth) */}
      <div className="bg-surface-container-low rounded-lg p-3.5 border border-outline-variant/50 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="font-label-sm text-[11px] uppercase text-tertiary font-bold font-mono">
            Handover Readings — Power &amp; Wire (قراءة عداد الكهرباء والسلك وقت التسليم)
          </span>
          {livePowerDelta !== null && (
            <span className="px-2 py-0.5 rounded bg-secondary/15 text-secondary font-mono text-[11px] font-bold">
              Δ Power: {livePowerDelta.toFixed(1)} kWh
            </span>
          )}
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3 font-mono text-xs">
          <div>
            <label className="block text-[10px] uppercase text-outline mb-1">
              Power Start (عداد استلام)
            </label>
            <input
              type="number"
              step="any"
              min="0"
              value={powerStart}
              onChange={(e) => setPowerStart(e.target.value)}
              placeholder="kWh"
              className="w-full h-9 px-2.5 rounded bg-surface-container-lowest border border-outline-variant text-on-surface"
            />
          </div>
          <div>
            <label className="block text-[10px] uppercase text-outline mb-1">
              Power End (عداد تسليم)
            </label>
            <input
              type="number"
              step="any"
              min="0"
              value={powerEnd}
              onChange={(e) => setPowerEnd(e.target.value)}
              placeholder="kWh"
              className="w-full h-9 px-2.5 rounded bg-surface-container-lowest border border-outline-variant text-on-surface"
            />
          </div>
          <div>
            <label className="block text-[10px] uppercase text-outline mb-1">
              Wire A1 End (بكر A1 م)
            </label>
            <input
              type="number"
              step="any"
              min="0"
              value={wireA1End}
              onChange={(e) => setWireA1End(e.target.value)}
              placeholder="meters"
              className="w-full h-9 px-2.5 rounded bg-surface-container-lowest border border-outline-variant text-on-surface"
            />
          </div>
          <div>
            <label className="block text-[10px] uppercase text-outline mb-1">
              Wire A2 End (بكر A2 م)
            </label>
            <input
              type="number"
              step="any"
              min="0"
              value={wireA2End}
              onChange={(e) => setWireA2End(e.target.value)}
              placeholder="meters"
              className="w-full h-9 px-2.5 rounded bg-surface-container-lowest border border-outline-variant text-on-surface"
            />
          </div>
          <div className="col-span-2 sm:col-span-1">
            <label className="block text-[10px] uppercase text-outline mb-1">
              Cut Depth (عمق القطع mm)
            </label>
            <input
              type="number"
              step="any"
              min="0"
              value={cutDepthMm}
              onChange={(e) => setCutDepthMm(e.target.value)}
              placeholder="mm"
              className="w-full h-9 px-2.5 rounded bg-surface-container-lowest border border-outline-variant text-on-surface"
            />
          </div>
        </div>
      </div>

      {/* Section 4: Machine & Stone Condition + Handover Notes */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div>
          <label className="block font-label-sm text-[11px] uppercase text-outline mb-1 font-mono">
            Machine Condition (حالة الماكينة)
          </label>
          <select
            value={machineCondition}
            onChange={(e) => setMachineCondition(e.target.value)}
            className="w-full h-9 px-2.5 rounded bg-surface-container-lowest border border-outline-variant text-on-surface text-xs"
          >
            {MACHINE_CONDITION_OPTIONS.map((opt) => (
              <option key={opt} value={opt}>
                {opt}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="block font-label-sm text-[11px] uppercase text-outline mb-1 font-mono">
            Stone / Block Condition (حالة الحجر / البلوك)
          </label>
          <select
            value={stoneCondition}
            onChange={(e) => setStoneCondition(e.target.value)}
            className="w-full h-9 px-2.5 rounded bg-surface-container-lowest border border-outline-variant text-on-surface text-xs"
          >
            {STONE_CONDITION_OPTIONS.map((opt) => (
              <option key={opt} value={opt}>
                {opt}
              </option>
            ))}
          </select>
        </div>

        <div className="md:col-span-2">
          <label className="block font-label-sm text-[11px] uppercase text-outline mb-1 font-mono">
            Shift Handover Notes (ملاحظات استلام / تسليم الوردية)
          </label>
          <textarea
            rows={2}
            value={handoverNotes}
            onChange={(e) => setHandoverNotes(e.target.value)}
            placeholder="أي ملاحظات للعامل اللي بعدك (شد السلك، التبريد، سرعة النزول، توقفات...)"
            className="w-full p-2.5 rounded-lg bg-surface-container-lowest border border-outline-variant text-on-surface text-sm focus:border-secondary focus:outline-none"
          />
        </div>
      </div>

      {errorMsg && (
        <div className="p-3 rounded-lg bg-error/15 border border-error/40 text-error font-mono text-xs">
          {errorMsg}
        </div>
      )}

      {savedOpId && (
        <div className="p-3 rounded-lg bg-tertiary/15 border border-tertiary/40 text-tertiary font-mono text-xs flex flex-wrap items-center justify-between gap-2">
          <span>
            ✅ Shift log saved for Operation #{savedOpId} (تم حفظ بيانات الوردية بنجاح)
          </span>
          <Link
            href={`/dashboard/operations/${savedOpId}`}
            className="px-3 py-1 rounded bg-secondary text-on-secondary font-bold"
          >
            View Operation #{savedOpId} →
          </Link>
        </div>
      )}

      <div className="flex items-center justify-end gap-2">
        <button
          type="submit"
          disabled={submitting}
          className="px-5 py-2.5 rounded-lg bg-secondary text-on-secondary font-label-sm text-label-sm uppercase font-bold flex items-center gap-2 hover:bg-secondary-fixed transition-colors disabled:opacity-50"
        >
          <span className="material-symbols-outlined text-[18px]">save</span>
          {submitting
            ? "Saving..."
            : editingShift
              ? "Update Shift Log (حفظ التعديل)"
              : "Save Operator Shift (تسجيل الوردية)"}
        </button>
      </div>
    </form>
  );
}
