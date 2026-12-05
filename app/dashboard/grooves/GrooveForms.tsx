"use client";

import { useActionState, useState } from "react";
import { useLocale } from "@/app/components/LocaleProvider";
import { createL, translateStatus } from "@/lib/i18n";
import type { ActionResult } from "@/lib/platform-config";
import type { RollerDrumKpiRow, RollerGrooveSetKpiRow } from "@/lib/kpi";
import {
  BETO_DX3623J_SPECS,
  evaluateFourRollerMatch,
} from "@/lib/groove-sheet";
import {
  registerRollerDrumAction,
  mountRollerDrumAction,
  updateGrooveSetAction,
  logGrooveEventAction,
} from "./actions";

export interface MachineOption {
  code: string;
  name: string;
}

function StatusFeedback({ state }: { state: ActionResult | null }) {
  if (!state) return null;
  return (
    <div
      className={`text-xs font-mono px-3 py-2 rounded border ${
        state.ok
          ? "bg-emerald-500/10 border-emerald-500/40 text-emerald-400"
          : "bg-error/10 border-error/40 text-error"
      }`}
    >
      {state.message}
    </div>
  );
}

export function RegisterDrumForm({
  machines,
  currencySymbol = "$",
}: {
  machines: MachineOption[];
  currencySymbol?: string;
}) {
  const { locale } = useLocale();
  const l = createL(locale);
  const [open, setOpen] = useState(false);
  const [state, formAction, isPending] = useActionState<ActionResult | null, FormData>(
    registerRollerDrumAction,
    null
  );

  return (
    <div className="bg-surface-container rounded-xl border border-outline-variant/60">
      <div className="flex items-center justify-between px-space-md py-3">
        <div>
          <h3 className="font-headline-sm text-sm font-semibold text-on-surface">
            {l("Register New Roller Drum Asset", "تسجيل أسطوانة رولر جديدة")}
          </h3>
          <p className="text-xs text-outline">
            {l(
              "Add a serialized polyurethane guide roller drum and auto-create its groove sets",
              "إضافة أسطوانة رولر مرقمة وتوليد مجموعات الأخاديد الخاصة بها تلقائياً"
            )}
          </p>
        </div>
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-primary text-on-primary hover:opacity-90 transition cursor-pointer"
        >
          {open ? l("Close", "إغلاق") : l("+ Register Drum", "+ تسجيل أسطوانة")}
        </button>
      </div>

      {open && (
        <form
          action={formAction}
          className="border-t border-outline-variant/60 p-space-md space-y-3 font-mono text-xs"
        >
          <StatusFeedback state={state} />
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <label className="space-y-1">
              <span className="text-[10px] uppercase text-outline block">
                {l("Drum Serial *", "السيريال *")}
              </span>
              <input
                name="serial"
                required
                placeholder="DRUM-MWS01-02"
                className="w-full bg-surface-container-lowest border border-outline-variant rounded px-2.5 py-1.5 text-on-surface"
              />
            </label>
            <label className="space-y-1">
              <span className="text-[10px] uppercase text-outline block">
                {l("Display Name *", "الاسم *")}
              </span>
              <input
                name="name"
                required
                placeholder={l("Spare Polyurethane Set #2", "طقم رولر احتياطي #2")}
                className="w-full bg-surface-container-lowest border border-outline-variant rounded px-2.5 py-1.5 text-on-surface"
              />
            </label>
            <label className="space-y-1">
              <span className="text-[10px] uppercase text-outline block">
                {l("Roller Position", "موقع الرولر")}
              </span>
              <select
                name="rollerPosition"
                defaultValue="main_set"
                className="w-full bg-surface-container-lowest border border-outline-variant rounded px-2.5 py-1.5 text-on-surface"
              >
                <option value="main_set">{l("Main Synchronized Set", "طقم رئيسي متكامل")}</option>
                <option value="drive_drum">{l("Drive Drum", "أسطوانة الدفع")}</option>
                <option value="guide_roller">{l("Guide Roller", "بكرة توجيه")}</option>
                <option value="tension_roller">{l("Tension Roller", "بكرة شد")}</option>
              </select>
            </label>
            <label className="space-y-1">
              <span className="text-[10px] uppercase text-outline block">
                {l("Mount on Machine (Optional)", "التركيب على ماكينة (اختياري)")}
              </span>
              <select
                name="mountedMachineCode"
                defaultValue=""
                className="w-full bg-surface-container-lowest border border-outline-variant rounded px-2.5 py-1.5 text-on-surface"
              >
                <option value="">{l("Keep as Spare Stock", "إبقاء كاحتياطي بالمخزن")}</option>
                {machines.map((m) => (
                  <option key={m.code} value={m.code}>
                    {m.code} — {m.name}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-6 gap-3">
            <label className="space-y-1">
              <span className="text-[10px] uppercase text-outline block">
                {l("Initial Ø (mm)", "القطر الابتدائي (مم)")}
              </span>
              <input
                type="number"
                step="0.1"
                name="initialDiameterMm"
                defaultValue={String(BETO_DX3623J_SPECS.initialDiameterMm)}
                required
                className="w-full bg-surface-container-lowest border border-outline-variant rounded px-2.5 py-1.5 text-on-surface"
              />
            </label>
            <label className="space-y-1">
              <span className="text-[10px] uppercase text-outline block">
                {l("Current Ø (mm)", "القطر الحالي (مم)")}
              </span>
              <input
                type="number"
                step="0.1"
                name="currentDiameterMm"
                defaultValue={String(BETO_DX3623J_SPECS.initialDiameterMm)}
                className="w-full bg-surface-container-lowest border border-outline-variant rounded px-2.5 py-1.5 text-on-surface"
              />
            </label>
            <label className="space-y-1">
              <span className="text-[10px] uppercase text-outline block">
                {l("Min Recoat Ø (mm)", "أدنى قطر لإعادة التلبيس")}
              </span>
              <input
                type="number"
                step="0.1"
                name="minDiameterMm"
                defaultValue={String(BETO_DX3623J_SPECS.minDiameterMm)}
                required
                className="w-full bg-surface-container-lowest border border-outline-variant rounded px-2.5 py-1.5 text-on-surface"
              />
            </label>
            <label className="space-y-1">
              <span className="text-[10px] uppercase text-outline block">
                {l("Loss / Regroove (mm)", "الفقد لكل تخديد (مم)")}
              </span>
              <input
                type="number"
                step="0.1"
                name="regrooveDepthLossMm"
                defaultValue={String(BETO_DX3623J_SPECS.defaultRegrooveLossMm)}
                required
                className="w-full bg-surface-container-lowest border border-outline-variant rounded px-2.5 py-1.5 text-on-surface"
              />
            </label>
            <label className="space-y-1">
              <span className="text-[10px] uppercase text-outline block">
                {l("Groove Sets Count", "عدد مجموعات الأخاديد")}
              </span>
              <input
                type="number"
                min="1"
                max="24"
                name="grooveSetsCount"
                defaultValue={String(BETO_DX3623J_SPECS.defaultGrooveSetsCount)}
                required
                className="w-full bg-surface-container-lowest border border-outline-variant rounded px-2.5 py-1.5 text-on-surface"
              />
            </label>
            <label className="space-y-1">
              <span className="text-[10px] uppercase text-outline block">
                {l(`Purchase Cost (${currencySymbol})`, `تكلفة الشراء (${currencySymbol})`)}
              </span>
              <input
                type="number"
                step="0.01"
                min="0"
                name="purchaseCost"
                defaultValue="0"
                className="w-full bg-surface-container-lowest border border-outline-variant rounded px-2.5 py-1.5 text-on-surface"
              />
            </label>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <label className="space-y-1">
              <span className="text-[10px] uppercase text-outline block">
                {l("Coating Material", "مادة التلبيس")}
              </span>
              <input
                name="coatingMaterial"
                defaultValue="Polyurethane 90A"
                className="w-full bg-surface-container-lowest border border-outline-variant rounded px-2.5 py-1.5 text-on-surface"
              />
            </label>
            <label className="space-y-1">
              <span className="text-[10px] uppercase text-outline block">
                {l("Wire Spacing (mm)", "تباعد السلك (مم)")}
              </span>
              <input
                type="number"
                step="0.1"
                name="defaultPitchMm"
                defaultValue={String(BETO_DX3623J_SPECS.defaultWireSpacingMm)}
                className="w-full bg-surface-container-lowest border border-outline-variant rounded px-2.5 py-1.5 text-on-surface"
              />
            </label>
            <label className="space-y-1">
              <span className="text-[10px] uppercase text-outline block">
                {l("Slot Pitch (mm)", "خطوة الأخدود (مم)")}
              </span>
              <input
                type="number"
                step="0.01"
                name="slotPitchMm"
                defaultValue={String(BETO_DX3623J_SPECS.slotPitchMm)}
                className="w-full bg-surface-container-lowest border border-outline-variant rounded px-2.5 py-1.5 text-on-surface"
              />
            </label>
            <label className="space-y-1">
              <span className="text-[10px] uppercase text-outline block">
                {l("Total Grooves", "إجمالي الأخاديد")}
              </span>
              <input
                type="number"
                min="1"
                name="totalGrooves"
                defaultValue={String(BETO_DX3623J_SPECS.totalGrooves)}
                className="w-full bg-surface-container-lowest border border-outline-variant rounded px-2.5 py-1.5 text-on-surface"
              />
            </label>
            <label className="space-y-1">
              <span className="text-[10px] uppercase text-outline block">
                {l("Wire Ø (mm)", "قطر السلك (مم)")}
              </span>
              <input
                type="number"
                step="0.05"
                name="defaultWireDiameterMm"
                defaultValue={String(BETO_DX3623J_SPECS.defaultWireDiameterMm)}
                className="w-full bg-surface-container-lowest border border-outline-variant rounded px-2.5 py-1.5 text-on-surface"
              />
            </label>
            <label className="space-y-1">
              <span className="text-[10px] uppercase text-outline block">
                {l("Target Slab (mm)", "سماكة اللوح (مم)")}
              </span>
              <input
                type="number"
                step="1"
                name="defaultSlabThicknessMm"
                defaultValue="20"
                className="w-full bg-surface-container-lowest border border-outline-variant rounded px-2.5 py-1.5 text-on-surface"
              />
            </label>
            <label className="space-y-1">
              <span className="text-[10px] uppercase text-outline block">
                {l("Max Uses / Set", "الحد الأقصى للاستخدام")}
              </span>
              <input
                type="number"
                min="1"
                name="defaultMaxUses"
                defaultValue="30"
                className="w-full bg-surface-container-lowest border border-outline-variant rounded px-2.5 py-1.5 text-on-surface"
              />
            </label>
          </div>

          <div className="flex items-center justify-end gap-2 pt-1">
            <button
              type="submit"
              disabled={isPending}
              className="px-4 py-1.5 rounded-lg bg-secondary text-on-primary font-semibold hover:opacity-90 disabled:opacity-50 cursor-pointer"
            >
              {isPending ? l("Saving...", "جاري الحفظ...") : l("Save Roller Drum", "حفظ الأسطوانة")}
            </button>
          </div>
        </form>
      )}
    </div>
  );
}

export function MountSwapDrumForm({
  drum,
  machines,
}: {
  drum: RollerDrumKpiRow;
  machines: MachineOption[];
}) {
  const { locale } = useLocale();
  const l = createL(locale);
  const [state, formAction, isPending] = useActionState<ActionResult | null, FormData>(
    mountRollerDrumAction,
    null
  );

  if (drum.status === "retired") return null;

  return (
    <form action={formAction} className="flex flex-wrap items-center gap-1.5 font-mono text-[11px]">
      <input type="hidden" name="drumId" value={drum.drum_id ?? ""} />
      <select
        name="targetMachineCode"
        defaultValue={drum.mounted_machine_code ?? ""}
        className="bg-surface-container-lowest border border-outline-variant rounded px-2 py-1 text-on-surface"
      >
        <option value="">{l("Unmount → Spare", "فك → احتياطي")}</option>
        {machines.map((m) => (
          <option key={m.code} value={m.code}>
            {l(`Mount on ${m.code}`, `تركيب على ${m.code}`)}
          </option>
        ))}
      </select>
      <button
        type="submit"
        disabled={isPending}
        className="px-2.5 py-1 rounded bg-surface-container-high border border-outline-variant text-on-surface hover:border-secondary transition cursor-pointer disabled:opacity-50"
      >
        {isPending ? "..." : l("Apply", "تطبيق")}
      </button>
      {state && (
        <span className={state.ok ? "text-emerald-400" : "text-error"}>
          {state.message}
        </span>
      )}
    </form>
  );
}

export function LogGrooveEventForm({
  drums,
  grooveSets,
  defaultDrumId,
  canManageAll,
  conditionOptions,
  currencySymbol = "$",
}: {
  drums: RollerDrumKpiRow[];
  grooveSets: RollerGrooveSetKpiRow[];
  defaultDrumId?: number;
  canManageAll: boolean;
  conditionOptions: string[];
  currencySymbol?: string;
}) {
  const { locale } = useLocale();
  const l = createL(locale);
  const [selectedDrumId, setSelectedDrumId] = useState<string>(
    String(defaultDrumId ?? drums[0]?.drum_id ?? "")
  );
  const [eventType, setEventType] = useState<string>("inspection");
  const [state, formAction, isPending] = useActionState<ActionResult | null, FormData>(
    logGrooveEventAction,
    null
  );

  const filteredSets = grooveSets.filter(
    (s) => String(s.drum_id ?? "") === selectedDrumId
  );

  const [r1, setR1] = useState("");
  const [r2, setR2] = useState("");
  const [r3, setR3] = useState("");
  const [r4, setR4] = useState("");

  const toNum = (v: string) => {
    const n = Number(v);
    return v.trim() !== "" && Number.isFinite(n) && n > 0 ? n : null;
  };
  const fourMatch = evaluateFourRollerMatch([
    toNum(r1),
    toNum(r2),
    toNum(r3),
    toNum(r4),
  ]);

  return (
    <form
      action={formAction}
      className="bg-surface-container rounded-xl border border-outline-variant/60 p-space-md space-y-3 font-mono text-xs"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="font-headline-sm text-sm font-semibold text-on-surface font-sans">
            {canManageAll
              ? l("Log Inspection, Regroove, or Recoat Event", "تسجيل فحص أو إعادة تخديد أو تلبيس")
              : l("Log Roller Inspection", "تسجيل فحص الرولر")}
          </h3>
          <p className="text-[11px] text-outline font-sans">
            {l(
              "Updates diameter ledger, resets use counters on regroove/recoat, and records service cost",
              "يُحدّث سجل القطر ويعيد ضبط عداد الاستخدام عند التخديد/التلبيس ويسجل التكلفة"
            )}
          </p>
        </div>
        <span className="text-[10px] uppercase text-tertiary bg-tertiary/10 px-2 py-0.5 rounded">
          roller_groove_events
        </span>
      </div>

      <StatusFeedback state={state} />

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <label className="space-y-1">
          <span className="text-[10px] uppercase text-outline block">
            {l("Roller Drum *", "أسطوانة الرولر *")}
          </span>
          <select
            name="drumId"
            value={selectedDrumId}
            onChange={(e) => setSelectedDrumId(e.target.value)}
            required
            className="w-full bg-surface-container-lowest border border-outline-variant rounded px-2.5 py-1.5 text-on-surface"
          >
            {drums.map((d) => (
              <option key={d.drum_id} value={d.drum_id ?? ""}>
                {d.serial} {d.mounted_machine_code ? `(${d.mounted_machine_code})` : `(${d.status})`}
              </option>
            ))}
          </select>
        </label>

        <label className="space-y-1">
          <span className="text-[10px] uppercase text-outline block">
            {l("Event Type *", "نوع الإجراء *")}
          </span>
          <select
            name="eventType"
            value={eventType}
            onChange={(e) => setEventType(e.target.value)}
            className="w-full bg-surface-container-lowest border border-outline-variant rounded px-2.5 py-1.5 text-on-surface"
          >
            <option value="inspection">{l("Inspection (Caliper / Visual)", "فحص وقياس")}</option>
            {canManageAll && (
              <>
                <option value="regroove">{l("Regroove Pass (Resets Uses)", "إعادة تخديد (تصفير العداد)")}</option>
                <option value="recoat">{l("Polyurethane Recoat (Fresh Ø)", "إعادة تلبيس بولي يوريثان")}</option>
                <option value="repair">{l("Mechanical / Bearing Repair", "إصلاح ميكانيكي / رومان بلي")}</option>
                <option value="retire">{l("Retire Drum Asset", "إحالة الأسطوانة للتقاعد")}</option>
              </>
            )}
          </select>
        </label>

        <label className="space-y-1">
          <span className="text-[10px] uppercase text-outline block">
            {l("Groove Set (Optional)", "مجموعة الأخاديد (اختياري)")}
          </span>
          <select
            name="grooveSetId"
            defaultValue=""
            className="w-full bg-surface-container-lowest border border-outline-variant rounded px-2.5 py-1.5 text-on-surface"
          >
            <option value="">{l("All Sets / Entire Drum", "كامل الأسطوانة / كل المجموعات")}</option>
            {filteredSets.map((s) => (
              <option key={s.groove_set_id} value={s.groove_set_id ?? ""}>
                {l(`Set #${s.groove_set} (${s.target_slab_thickness_mm}mm)`, `مجموعة #${s.groove_set} (${s.target_slab_thickness_mm}مم)`)}
              </option>
            ))}
          </select>
        </label>

        <label className="space-y-1">
          <span className="text-[10px] uppercase text-outline block">
            {l("Condition", "الحالة")}
          </span>
          <select
            name="condition"
            defaultValue={conditionOptions[0] ?? "Good"}
            className="w-full bg-surface-container-lowest border border-outline-variant rounded px-2.5 py-1.5 text-on-surface"
          >
            {conditionOptions.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
        </label>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-5 gap-3">
        <label className="space-y-1">
          <span className="text-[10px] uppercase text-outline block">
            {l("Measured / New Ø (mm)", "القطر المقاس / الجديد (مم)")}
          </span>
          <input
            type="number"
            step="0.1"
            name="diameterAfterMm"
            required={eventType === "recoat"}
            placeholder={eventType === "recoat" ? "330.0" : l("Auto if blank", "تلقائي")}
            className="w-full bg-surface-container-lowest border border-outline-variant rounded px-2.5 py-1.5 text-on-surface"
          />
        </label>

        <label className="space-y-1">
          <span className="text-[10px] uppercase text-outline block">
            {l("Groove Depth (1.20 ±0.01 mm)", "عمق الأخدود (1.20 ±0.01 مم)")}
          </span>
          <input
            type="number"
            step="0.01"
            name="grooveDepthMm"
            placeholder="1.20"
            className="w-full bg-surface-container-lowest border border-outline-variant rounded px-2.5 py-1.5 text-on-surface"
          />
        </label>

        {canManageAll && (
          <>
            <label className="space-y-1">
              <span className="text-[10px] uppercase text-outline block">
                {l(`Service Cost (${currencySymbol})`, `تكلفة الخدمة (${currencySymbol})`)}
              </span>
              <input
                type="number"
                step="0.01"
                min="0"
                name="cost"
                defaultValue="0"
                className="w-full bg-surface-container-lowest border border-outline-variant rounded px-2.5 py-1.5 text-on-surface"
              />
            </label>

            <label className="space-y-1">
              <span className="text-[10px] uppercase text-outline block">
                {l("Vendor / Workshop", "المورد / الورشة")}
              </span>
              <input
                name="vendor"
                placeholder={l("In-house / Coating Co.", "الورشة الداخلية / مورد")}
                className="w-full bg-surface-container-lowest border border-outline-variant rounded px-2.5 py-1.5 text-on-surface"
              />
            </label>
          </>
        )}

        <label className="space-y-1">
          <span className="text-[10px] uppercase text-outline block">
            {l("Notes", "ملاحظات")}
          </span>
          <input
            name="notes"
            placeholder={l("Observations or invoice ref", "ملاحظات أو رقم الفاتورة")}
            className="w-full bg-surface-container-lowest border border-outline-variant rounded px-2.5 py-1.5 text-on-surface"
          />
        </label>
      </div>

      {/* DX3623J.50.5-22 Engineering QC Strip: 4-Roller Matched Set (±0.02 mm) & Regroove Checklist */}
      {(eventType === "inspection" || eventType === "regroove" || eventType === "recoat") && (
        <div className="rounded-lg border border-outline-variant/60 bg-surface-container-low p-3 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-[10px] uppercase font-bold text-secondary">
              {l(
                "DX3623J.50.5-22 QC — 4-Roller Matched Set (±0.02 mm) & Geometry",
                "فحص جودة المخرطة DX3623J — تطابق الـ 4 رولرات (±0.02 مم) والأبعاد"
              )}
            </span>
            {fourMatch.count >= 2 && (
              <span
                className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                  fourMatch.withinSpec
                    ? "bg-emerald-500/15 text-emerald-400 border border-emerald-500/40"
                    : "bg-error/15 text-error border border-error/40"
                }`}
              >
                {fourMatch.withinSpec
                  ? l(
                      `PASS · Spread ${fourMatch.spreadMm?.toFixed(3)} mm (≤ 0.04 mm)`,
                      `مطابق · الفرق ${fourMatch.spreadMm?.toFixed(3)} مم (≤ 0.04 مم)`
                    )
                  : l(
                      `OUT OF TOLERANCE · Spread ${fourMatch.spreadMm?.toFixed(3)} mm (> 0.04 mm)`,
                      `خارج السماحية · الفرق ${fourMatch.spreadMm?.toFixed(3)} مم (> 0.04 مم)`
                    )}
              </span>
            )}
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2">
            {[
              { name: "r1Mm", label: "R1 Ø", val: r1, set: setR1 },
              { name: "r2Mm", label: "R2 Ø", val: r2, set: setR2 },
              { name: "r3Mm", label: "R3 Ø", val: r3, set: setR3 },
              { name: "r4Mm", label: "R4 Ø", val: r4, set: setR4 },
            ].map((item) => (
              <label key={item.name} className="space-y-1">
                <span className="text-[10px] text-outline block">{item.label}</span>
                <input
                  type="number"
                  step="0.01"
                  name={item.name}
                  value={item.val}
                  onChange={(e) => item.set(e.target.value)}
                  placeholder="320.00"
                  className="w-full bg-surface-container-lowest border border-outline-variant rounded px-2 py-1 text-on-surface"
                />
              </label>
            ))}

            <label className="space-y-1">
              <span className="text-[10px] text-outline block">
                {l("Pitch (3.10±0.02)", "الخطوة (3.10)")}
              </span>
              <input
                type="number"
                step="0.01"
                name="qcSlotPitchMm"
                placeholder="3.10"
                className="w-full bg-surface-container-lowest border border-outline-variant rounded px-2 py-1 text-on-surface"
              />
            </label>

            <label className="space-y-1">
              <span className="text-[10px] text-outline block">
                {l("Runout (≤0.04)", "الرفّة (≤0.04)")}
              </span>
              <input
                type="number"
                step="0.005"
                name="qcRunoutMm"
                placeholder="0.02"
                className="w-full bg-surface-container-lowest border border-outline-variant rounded px-2 py-1 text-on-surface"
              />
            </label>

            <label className="space-y-1">
              <span className="text-[10px] text-outline block">
                {l("Taper % (≥80%)", "تلامس المسلوب %")}
              </span>
              <input
                type="number"
                step="1"
                min="0"
                max="100"
                name="qcTaperContactPct"
                placeholder="85"
                className="w-full bg-surface-container-lowest border border-outline-variant rounded px-2 py-1 text-on-surface"
              />
            </label>
          </div>

          <label className="inline-flex items-center gap-2 text-[11px] text-on-surface-variant cursor-pointer">
            <input type="checkbox" name="qcBalanceG25" value="true" className="rounded" />
            <span>
              {l(
                "Dynamic Balance verified ≥ G2.5 (ISO 1940-1) & permanent alignment marks applied",
                "تم التحقق من الاتزان الديناميكي G2.5 (ISO 1940-1) ووضع علامات المحاذاة"
              )}
            </span>
          </label>
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
        {canManageAll ? (
          <label className="flex items-center gap-2 text-xs text-on-surface-variant cursor-pointer">
            <input type="checkbox" name="createWorkOrder" value="true" className="rounded" />
            <span>
              {l(
                "Also create a linked Maintenance Work Order",
                "إنشاء أمر عمل صيانة مرتبط تلقائياً"
              )}
            </span>
          </label>
        ) : (
          <span />
        )}
        <button
          type="submit"
          disabled={isPending}
          className="px-4 py-1.5 rounded-lg bg-primary text-on-primary font-semibold hover:opacity-90 disabled:opacity-50 cursor-pointer"
        >
          {isPending ? l("Logging...", "جاري التسجيل...") : l("Record Event", "تسجيل الإجراء")}
        </button>
      </div>
    </form>
  );
}

export function GrooveSetInlineEditForm({
  grooveSet,
}: {
  grooveSet: RollerGrooveSetKpiRow;
}) {
  const { locale } = useLocale();
  const l = createL(locale);
  const [state, formAction, isPending] = useActionState<ActionResult | null, FormData>(
    updateGrooveSetAction,
    null
  );

  return (
    <form action={formAction} className="flex flex-wrap items-center gap-1.5 font-mono text-[11px]">
      <input type="hidden" name="id" value={grooveSet.groove_set_id ?? ""} />
      <input type="hidden" name="drumSerial" value={grooveSet.drum_serial ?? ""} />
      <input
        type="number"
        step="0.1"
        name="pitchMm"
        defaultValue={grooveSet.pitch_mm ?? 22.5}
        title={l("Pitch (mm)", "الخطوة (مم)")}
        className="w-16 bg-surface-container-lowest border border-outline-variant rounded px-1.5 py-1 text-on-surface"
      />
      <input
        type="number"
        step="1"
        name="targetSlabThicknessMm"
        defaultValue={grooveSet.target_slab_thickness_mm ?? 20}
        title={l("Slab thickness (mm)", "سماكة اللوح (مم)")}
        className="w-14 bg-surface-container-lowest border border-outline-variant rounded px-1.5 py-1 text-on-surface"
      />
      <input
        type="number"
        min="1"
        name="maxUses"
        defaultValue={grooveSet.max_uses ?? 30}
        title={l("Max uses", "أقصى استخدام")}
        className="w-14 bg-surface-container-lowest border border-outline-variant rounded px-1.5 py-1 text-on-surface"
      />
      <input
        type="number"
        min="0"
        name="manualOffsetUses"
        defaultValue={grooveSet.manual_offset_uses ?? 0}
        title={l("Manual offset", "إزاحة يدوية")}
        className="w-12 bg-surface-container-lowest border border-outline-variant rounded px-1.5 py-1 text-on-surface"
      />
      <select
        name="status"
        defaultValue={grooveSet.status ?? "active"}
        className="bg-surface-container-lowest border border-outline-variant rounded px-1.5 py-1 text-on-surface"
      >
        {(["active", "standby", "worn", "regrooving", "retired"] as const).map((st) => (
          <option key={st} value={st}>
            {translateStatus(st, locale)}
          </option>
        ))}
      </select>
      <button
        type="submit"
        disabled={isPending}
        className="px-2 py-1 rounded bg-secondary/15 text-secondary border border-secondary/30 hover:bg-secondary/25 cursor-pointer disabled:opacity-50"
      >
        {isPending ? "..." : l("Save", "حفظ")}
      </button>
      {state && (
        <span className={state.ok ? "text-emerald-400" : "text-error"}>
          {state.ok ? "✓" : state.message}
        </span>
      )}
    </form>
  );
}
