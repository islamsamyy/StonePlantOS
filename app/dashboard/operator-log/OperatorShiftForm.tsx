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
import { useLocale } from "@/app/components/LocaleProvider";
import { translateStatus } from "@/lib/i18n";
import {
  enqueueOfflineMutation,
  isBrowserOffline,
  isLikelyNetworkError,
} from "@/lib/offline-queue";
import PreCutChecklist from "@/app/dashboard/components/PreCutChecklist";
import { evaluatePreCutWireRisk } from "@/lib/wire-break-guard";
import {
  PRE_CUT_STANDARD_CHECKS,
  appendStandardWorkTag,
  formatStandardWorkTag,
} from "@/lib/lean";

export interface OperationChoice {
  operation_id: number;
  machine_code: string;
  status: string;
  started_at: string | null;
  ended_at: string | null;
  stone_names: string | null;
  block_nos: string | null;
  wire_serial: string | null;
  wire_life_pct?: number | null;
  wire_prior_breaks?: number | null;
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
  const { locale, l } = useLocale();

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
  const [queuedOfflineMsg, setQueuedOfflineMsg] = useState<string | null>(null);
  const [checkedStandardIds, setCheckedStandardIds] = useState<string[]>([]);
  const [checklistOverride, setChecklistOverride] = useState(false);
  const [checklistOverrideNote, setChecklistOverrideNote] = useState("");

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
    setQueuedOfflineMsg(null);

    const opIdNum = Number(operationId);
    if (!Number.isFinite(opIdNum) || opIdNum <= 0) {
      setErrorMsg(l("Please select an operation first.", "اختر العملية أولاً."));
      return;
    }
    if (!operatorName.trim()) {
      setErrorMsg(l("Please select or enter the operator name.", "اختر أو أدخل اسم المشغل."));
      return;
    }
    if (!startedAt) {
      setErrorMsg(l("Start time is required.", "وقت البدء مطلوب."));
      return;
    }

    // Lean Poka-Yoke gate on new shift entries
    let finalNotes = handoverNotes.trim() || null;
    if (!editingShift) {
      const criticalIds = PRE_CUT_STANDARD_CHECKS.filter((c) => c.critical).map(
        (c) => c.id
      );
      const allCriticalChecked = criticalIds.every((id) =>
        checkedStandardIds.includes(id)
      );
      if (!allCriticalChecked) {
        if (!checklistOverride || !checklistOverrideNote.trim()) {
          setErrorMsg(
            l(
              "Poka-Yoke: Complete all critical Pre-Cut Standard Work checks (or provide a supervisor override reason) before saving.",
              "فحص الجودة الوقائي (Poka-Yoke): يرجى تأكيد جميع بنود قائمة الفحص القياسية الأساسية (أو كتابة سبب استثناء المشرف) قبل الحفظ."
            )
          );
          return;
        }
      }
      const swTag = formatStandardWorkTag(
        checkedStandardIds,
        checklistOverride ? checklistOverrideNote : undefined
      );
      finalNotes = appendStandardWorkTag(finalNotes, swTag);
    }

    const payload = {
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
      handover_notes: finalNotes,
    };

    const resetFields = () => {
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
        setCheckedStandardIds([]);
        setChecklistOverride(false);
        setChecklistOverrideNote("");
      }
    };

    const saveOffline = async () => {
      await enqueueOfflineMutation({
        type: "operator_shift",
        summary: `Shift: ${payload.operator_name} · OP #${payload.operation_id}`,
        payload,
      });
      resetFields();
      setQueuedOfflineMsg(
        l(
          `Saved offline on this device for Operation #${payload.operation_id}. It will sync automatically when Wi-Fi returns.`,
          `تم حفظ الوردية أوفلاين على هذا الجهاز للعملية #${payload.operation_id}. سيتم رفعها تلقائياً فور عودة الواي فاي.`
        )
      );
    };

    setSubmitting(true);
    try {
      if (isBrowserOffline()) {
        await saveOffline();
        return;
      }

      const res = await saveOperatorShiftAction(payload);

      if (!res.ok) {
        setErrorMsg(res.error);
        return;
      }

      setSavedOpId(res.operation_id);
      resetFields();
      router.refresh();
    } catch (err) {
      if (isLikelyNetworkError(err)) {
        await saveOffline();
      } else {
        setErrorMsg(
          err instanceof Error
            ? err.message
            : l("Failed to save shift.", "فشل حفظ الوردية.")
        );
      }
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
                ? l(`Edit / Complete Shift #${editingShift.id}`, `تعديل / إنهاء الوردية #${editingShift.id}`)
                : l("Operator Shift & Handover Form", "نموذج تسجيل وردية العامل والاستلام والتسليم")}
            </h2>
            <p className="text-[11px] text-outline">
              {l(
                "Record operator start/end times, power & wire readings at handover, machine/stone status, and notes.",
                "سجّل أوقات بداية ونهاية الوردية، قراءات عداد الكهرباء وبكرات السلك عند التسليم، حالة الماكينة والحجر، والملاحظات."
              )}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {liveHours !== null ? (
            <span className="px-2.5 py-1 rounded-full bg-tertiary/15 text-tertiary font-mono text-xs font-bold">
              {l(`${liveHours.toFixed(2)} h worked`, `${liveHours.toFixed(2)} h عمل`)}
            </span>
          ) : (
            <span className="px-2.5 py-1 rounded-full bg-amber-500/15 text-amber-400 font-mono text-xs font-bold">
              {l("Active / In-Progress", "وردية جارية")}
            </span>
          )}
          {editingShift && onClearEdit && (
            <button
              type="button"
              onClick={onClearEdit}
              className="px-2.5 py-1 rounded bg-surface-container-high border border-outline-variant text-xs font-mono text-on-surface hover:border-secondary cursor-pointer"
            >
              {l("Cancel Edit", "إلغاء التعديل")}
            </button>
          )}
        </div>
      </div>

      {/* Section 1: Operation & Operator */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="space-y-1.5">
          <label className="block font-label-sm text-[11px] uppercase text-outline font-mono">
            {l("Operation / Stone Block *", "العملية / الكتلة *")}
          </label>
          <select
            value={operationId}
            onChange={(e) => setOperationId(e.target.value)}
            required
            className="w-full h-10 px-3 rounded-lg bg-surface-container-lowest border border-outline-variant text-on-surface font-mono text-xs focus:border-secondary focus:outline-none"
          >
            <option value="">{l("-- Select Operation --", "-- اختر العملية --")}</option>
            {operations.map((op) => (
              <option key={op.operation_id} value={String(op.operation_id)}>
                #{op.operation_id} [{translateStatus(op.status, locale)}] ·{" "}
                {op.stone_names || l("Unknown Stone", "حجر غير محدد")}
                {op.block_nos ? ` (${l("Block", "كتلة")} ${op.block_nos})` : ""} ·{" "}
                {op.started_at ? op.started_at.replace("T", " ").slice(0, 16) : "—"}
              </option>
            ))}
          </select>
          {selectedOp && (
            <div className="text-[11px] font-mono text-outline flex flex-wrap gap-3 pt-0.5">
              <span>{l("Saw:", "المنشار:")} {selectedOp.machine_code}</span>
              {selectedOp.wire_serial && <span>{l("Wire:", "السلك:")} {selectedOp.wire_serial}</span>}
              <span>
                {l("Op Window:", "نطاق العملية:")}{" "}
                <span dir="ltr">
                  {selectedOp.started_at
                    ? selectedOp.started_at.replace("T", " ").slice(0, 16)
                    : "—"}{" "}
                  →{" "}
                  {selectedOp.ended_at
                    ? selectedOp.ended_at.replace("T", " ").slice(0, 16)
                    : l("Running", "جارية")}
                </span>
              </span>
            </div>
          )}
        </div>

        <div className="space-y-1.5">
          <label className="block font-label-sm text-[11px] uppercase text-outline font-mono">
            {l("Operator Name *", "اسم المشغل *")}
          </label>
          <input
            type="text"
            list="operator-directory-options"
            value={operatorName}
            onChange={(e) => setOperatorName(e.target.value)}
            placeholder={l("Select or type operator name...", "اختر أو اكتب اسم المشغل...")}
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
                    className={`px-2 py-0.5 rounded-full text-[11px] font-mono border transition-colors cursor-pointer ${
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
            {l("Shift & Time Window", "الوردية ووقت البدء والانتهاء")}
          </span>
          <div className="flex flex-wrap items-center gap-1.5">
            {workShifts.map((sh) => (
              <button
                key={sh.code}
                type="button"
                onClick={() => applyFixedShiftPreset(sh.code)}
                className="px-2.5 py-1 rounded bg-surface-container-highest hover:bg-secondary hover:text-on-secondary text-[10px] font-mono border border-outline-variant/60 transition-colors cursor-pointer"
              >
                {l("Fill", "تعبئة")}{" "}
                {sh.code === "day"
                  ? l("Day", "صباحية")
                  : sh.code === "night"
                    ? l("Night", "مسائية")
                    : sh.code}{" "}
                ({formatShiftTimeShort(sh.start_time)}–{formatShiftTimeShort(sh.end_time)})
              </button>
            ))}
            <button
              type="button"
              onClick={() => setEndedAt(nowDatetimeLocal())}
              className="px-2.5 py-1 rounded bg-tertiary/15 text-tertiary hover:bg-tertiary hover:text-on-tertiary text-[10px] font-mono font-bold transition-colors cursor-pointer"
            >
              {l("End Now", "إنهاء الآن")}
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div>
            <label className="block font-label-sm text-[10px] uppercase text-outline mb-1 font-mono">
              {l("Shift", "الوردية")}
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
              {l("Shift Start Time *", "وقت بدء الوردية *")}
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
              {l("Shift End Time (optional if still active)", "وقت الانتهاء (اختياري إذا كانت الوردية جارية)")}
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

      {/* Section 3: Handover Readings */}
      <div className="bg-surface-container-low rounded-lg p-3.5 border border-outline-variant/50 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="font-label-sm text-[11px] uppercase text-tertiary font-bold font-mono">
            {l("Handover Readings — Power & Wire", "قراءات التسليم — عداد الكهرباء وبكرات السلك")}
          </span>
          {livePowerDelta !== null && (
            <span className="px-2 py-0.5 rounded bg-secondary/15 text-secondary font-mono text-[11px] font-bold" dir="ltr">
              Δ Power: {livePowerDelta.toFixed(1)} kWh
            </span>
          )}
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3 font-mono text-xs">
          <div>
            <label className="block text-[10px] font-sans uppercase text-outline mb-1">
              {l("Power Start (kWh)", "عداد الاستلام (kWh)")}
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
            <label className="block text-[10px] font-sans uppercase text-outline mb-1">
              {l("Power End (kWh)", "عداد التسليم (kWh)")}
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
            <label className="block text-[10px] font-sans uppercase text-outline mb-1">
              {l("Wire A1 End (m)", "بكرة A1 عند التسليم (m)")}
            </label>
            <input
              type="number"
              step="any"
              min="0"
              value={wireA1End}
              onChange={(e) => setWireA1End(e.target.value)}
              placeholder="m"
              className="w-full h-9 px-2.5 rounded bg-surface-container-lowest border border-outline-variant text-on-surface"
            />
          </div>
          <div>
            <label className="block text-[10px] font-sans uppercase text-outline mb-1">
              {l("Wire A2 End (m)", "بكرة A2 عند التسليم (m)")}
            </label>
            <input
              type="number"
              step="any"
              min="0"
              value={wireA2End}
              onChange={(e) => setWireA2End(e.target.value)}
              placeholder="m"
              className="w-full h-9 px-2.5 rounded bg-surface-container-lowest border border-outline-variant text-on-surface"
            />
          </div>
          <div className="col-span-2 sm:col-span-1">
            <label className="block text-[10px] font-sans uppercase text-outline mb-1">
              {l("Cut Depth (mm)", "عمق النشر (mm)")}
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
            {l("Machine Condition", "حالة الماكينة")}
          </label>
          <select
            value={machineCondition}
            onChange={(e) => setMachineCondition(e.target.value)}
            className="w-full h-9 px-2.5 rounded bg-surface-container-lowest border border-outline-variant text-on-surface text-xs"
          >
            {MACHINE_CONDITION_OPTIONS.map((opt) => {
              const m = opt.match(/^(.+?)\s*\(([^)]+)\)$/);
              const label = m ? l(m[1].trim(), m[2].trim()) : opt;
              return (
                <option key={opt} value={opt}>
                  {label}
                </option>
              );
            })}
          </select>
        </div>

        <div>
          <label className="block font-label-sm text-[11px] uppercase text-outline mb-1 font-mono">
            {l("Stone / Block Condition", "حالة الحجر / الكتلة")}
          </label>
          <select
            value={stoneCondition}
            onChange={(e) => setStoneCondition(e.target.value)}
            className="w-full h-9 px-2.5 rounded bg-surface-container-lowest border border-outline-variant text-on-surface text-xs"
          >
            {STONE_CONDITION_OPTIONS.map((opt) => {
              const m = opt.match(/^(.+?)\s*\(([^)]+)\)$/);
              const label = m ? l(m[1].trim(), m[2].trim()) : opt;
              return (
                <option key={opt} value={opt}>
                  {label}
                </option>
              );
            })}
          </select>
        </div>

        <div className="md:col-span-2">
          <label className="block font-label-sm text-[11px] uppercase text-outline mb-1 font-mono">
            {l("Shift Handover Notes", "ملاحظات استلام / تسليم الوردية")}
          </label>
          <textarea
            rows={2}
            value={handoverNotes}
            onChange={(e) => setHandoverNotes(e.target.value)}
            placeholder={l(
              "Notes for the next operator (wire tension, coolant, feed speed, stoppages...)",
              "أي ملاحظات للمشغل التالي (شد السلك، التبريد، سرعة النزول، التوقفات...)"
            )}
            className="w-full p-2.5 rounded-lg bg-surface-container-lowest border border-outline-variant text-on-surface text-sm focus:border-secondary focus:outline-none"
          />
        </div>
      </div>

      {!editingShift && (() => {
        const selectedOp = operations.find(
          (o) => String(o.operation_id) === operationId
        );
        const preCutRisk =
          selectedOp && selectedOp.wire_serial
            ? evaluatePreCutWireRisk({
                wireLifeRemainingPct: selectedOp.wire_life_pct ?? null,
                wirePriorBreaks: selectedOp.wire_prior_breaks ?? 0,
                stoneName: selectedOp.stone_names,
              })
            : null;
        return (
          <div className="space-y-3">
            {preCutRisk && (
              <div
                className={`rounded-xl border px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs ${
                  preCutRisk.riskLevel === "critical"
                    ? "bg-error/10 border-error/40 text-error"
                    : preCutRisk.riskLevel === "warning"
                      ? "bg-warning/10 border-warning/40 text-warning"
                      : preCutRisk.riskLevel === "watch"
                        ? "bg-secondary/10 border-secondary/35 text-secondary"
                        : "bg-tertiary/10 border-tertiary/35 text-tertiary"
                }`}
              >
                <div className="flex items-center gap-2 min-w-0">
                  <span className="material-symbols-outlined text-[18px] shrink-0">
                    gpp_maybe
                  </span>
                  <div className="min-w-0">
                    <div className="font-bold">
                      {l(
                        `Pre-Cut Wire Break Risk: ${preCutRisk.riskScore}/100 (${preCutRisk.riskLevel.toUpperCase()})`,
                        `خطورة انقطاع السلك قبل القصة: ${preCutRisk.riskScore}/100`
                      )}
                    </div>
                    <div className="text-[11px] opacity-90">
                      {locale === "ar" ? preCutRisk.advisoryAr : preCutRisk.advisoryEn}
                    </div>
                  </div>
                </div>
                <Link
                  href="/dashboard/wire-guard?tab=precut"
                  className="px-2.5 py-1 rounded-lg bg-surface-container-lowest/80 border border-current/30 text-[11px] font-bold hover:opacity-80 shrink-0"
                >
                  {l("Full Pre-Cut Check", "فحص كامل للوصفة")}
                </Link>
              </div>
            )}
            <PreCutChecklist
              checkedIds={checkedStandardIds}
              onChange={setCheckedStandardIds}
              overrideActive={checklistOverride}
              onToggleOverride={setChecklistOverride}
              overrideNote={checklistOverrideNote}
              onChangeOverrideNote={setChecklistOverrideNote}
            />
          </div>
        );
      })()}

      {errorMsg && (
        <div className="p-3 rounded-lg bg-error/15 border border-error/40 text-error font-mono text-xs">
          {errorMsg}
        </div>
      )}

      {queuedOfflineMsg && (
        <div className="p-3 rounded-lg bg-warning/15 border border-warning/40 text-warning font-mono text-xs flex items-center gap-2">
          <span className="material-symbols-outlined text-[18px]">
            cloud_off
          </span>
          <span>{queuedOfflineMsg}</span>
        </div>
      )}

      {savedOpId && (
        <div className="p-3 rounded-lg bg-tertiary/15 border border-tertiary/40 text-tertiary font-mono text-xs flex flex-wrap items-center justify-between gap-2">
          <span>
            {l(
              `Shift log saved for Operation #${savedOpId}`,
              `تم حفظ بيانات الوردية للعملية #${savedOpId} بنجاح`
            )}
          </span>
          <Link
            href={`/dashboard/operations/${savedOpId}`}
            className="px-3 py-1 rounded bg-secondary text-on-secondary font-bold"
          >
            {l(`View Operation #${savedOpId} →`, `عرض العملية #${savedOpId} ←`)}
          </Link>
        </div>
      )}

      <div className="flex items-center justify-end gap-2">
        <button
          type="submit"
          disabled={submitting}
          className="px-5 py-2.5 rounded-lg bg-secondary text-on-secondary font-label-sm text-label-sm uppercase font-bold flex items-center gap-2 hover:bg-secondary-fixed transition-colors disabled:opacity-50 cursor-pointer"
        >
          <span className="material-symbols-outlined text-[18px]">save</span>
          {submitting
            ? l("Saving...", "جارٍ الحفظ...")
            : editingShift
              ? l("Update Shift Log", "حفظ تعديل الوردية")
              : l("Save Operator Shift", "تسجيل الوردية")}
        </button>
      </div>
    </form>
  );
}
