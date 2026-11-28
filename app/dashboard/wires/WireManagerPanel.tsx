"use client";

import { useActionState, useEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import { useToast } from "@/app/components/ToastProvider";
import { useLocale } from "@/app/components/LocaleProvider";
import type { ActionResult } from "@/lib/platform-config";
import { createWireAction, updateWireAction } from "./actions";

export interface RawWireRecord {
  id: number;
  serial: string;
  bead_diameter_initial_mm: number;
  bead_diameter_min_mm: number;
  initial_length_m: number | null;
  status: string;
}

function useActionToast(
  action: (prev: ActionResult | null, formData: FormData) => Promise<ActionResult>
) {
  const { pushToast } = useToast();
  const router = useRouter();
  const [state, formAction, isPending] = useActionState(action, null);
  const prevRef = useRef<ActionResult | null>(null);

  useEffect(() => {
    if (!state || state === prevRef.current) return;
    prevRef.current = state;
    pushToast(state.message, state.ok ? "success" : "error");
    if (state.ok) router.refresh();
  }, [state, pushToast, router]);

  return { state, formAction, isPending };
}

export function RegisterWireForm({
  defaultBeadInitialMm,
  defaultBeadMinMm,
}: {
  defaultBeadInitialMm: number;
  defaultBeadMinMm: number;
}) {
  const { l } = useLocale();
  const { state, formAction, isPending } = useActionToast(createWireAction);

  return (
    <form
      action={formAction}
      className="bg-surface-container rounded-xl p-space-md border border-outline-variant/60 space-y-3"
    >
      <div className="flex items-center justify-between flex-wrap gap-2">
        <div>
          <h2 className="font-headline-sm text-headline-sm text-on-surface font-semibold">
            {l("Register New Diamond Wire Spool", "تسجيل بكرة سلك ماسي جديدة")}
          </h2>
          <p className="font-mono text-[11px] text-outline">
            {l(
              "Add a new wire serial with nominal bead diameter and spool length for lifecycle tracking",
              "أضف رقماً تسلسلياً جديداً للسلك مع القطر القياسي للخرز وطول البكرة لتتبع دورة الحياة"
            )}
          </p>
        </div>
        <button
          type="submit"
          disabled={isPending}
          className="px-4 py-1.5 rounded-lg bg-secondary text-on-secondary text-xs font-bold uppercase inline-flex items-center gap-1.5 hover:bg-secondary-fixed disabled:opacity-50 cursor-pointer"
        >
          <span className="material-symbols-outlined text-[15px]">add_circle</span>
          {isPending ? l("Registering...", "جارٍ التسجيل...") : l("Register Wire", "تسجيل السلك")}
        </button>
      </div>

      {state && !state.ok && (
        <div className="px-3 py-2 rounded-lg bg-error-container/50 border border-error/50 text-error text-xs">
          {state.message}
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 font-mono text-xs">
        <div>
          <label className="block text-[10px] font-sans uppercase text-outline mb-1">
            {l("Wire Serial *", "رقم السلك التسلسلي *")}
          </label>
          <input
            type="text"
            name="serial"
            required
            placeholder="e.g. DW-2026-09"
            className="w-full bg-surface-container-lowest border border-outline-variant rounded-lg px-2.5 py-1.5 text-on-surface uppercase"
          />
        </div>
        <div>
          <label className="block text-[10px] font-sans uppercase text-outline mb-1">
            {l("Initial Length (m)", "الطول الابتدائي (m)")}
          </label>
          <input
            type="number"
            step="1"
            name="initialLengthM"
            placeholder="12500"
            className="w-full bg-surface-container-lowest border border-outline-variant rounded-lg px-2.5 py-1.5 text-on-surface"
          />
        </div>
        <div>
          <label className="block text-[10px] font-sans uppercase text-outline mb-1">
            {l("New Bead Ø (mm)", "قطر الخرز الجديد Ø (mm)")}
          </label>
          <input
            type="number"
            step="0.05"
            name="beadInitialMm"
            defaultValue={defaultBeadInitialMm}
            required
            className="w-full bg-surface-container-lowest border border-outline-variant rounded-lg px-2.5 py-1.5 text-on-surface"
          />
        </div>
        <div>
          <label className="block text-[10px] font-sans uppercase text-outline mb-1">
            {l("Min Retire Ø (mm)", "حد الإحالة للتقاعد Ø (mm)")}
          </label>
          <input
            type="number"
            step="0.05"
            name="beadMinMm"
            defaultValue={defaultBeadMinMm}
            required
            className="w-full bg-surface-container-lowest border border-outline-variant rounded-lg px-2.5 py-1.5 text-on-surface"
          />
        </div>
        <div>
          <label className="block text-[10px] font-sans uppercase text-outline mb-1">
            {l("Lifecycle Status", "حالة دورة الحياة")}
          </label>
          <select
            name="status"
            defaultValue="active"
            className="w-full bg-surface-container-lowest border border-outline-variant rounded-lg px-2.5 py-1.5 text-on-surface font-sans"
          >
            <option value="active">{l("active", "نشط")}</option>
            <option value="warning">{l("warning (inspect)", "تحذير (يحتاج فحص)")}</option>
            <option value="retired">{l("retired", "متقاعد")}</option>
          </select>
        </div>
      </div>
    </form>
  );
}

export function WireInlineEditForm({ wire }: { wire: RawWireRecord }) {
  const { l } = useLocale();
  const { formAction, isPending } = useActionToast(updateWireAction);

  return (
    <form action={formAction} className="inline-flex flex-wrap items-center gap-1 justify-end">
      <input type="hidden" name="id" value={wire.id} />
      <input
        type="number"
        step="0.05"
        name="beadInitialMm"
        defaultValue={wire.bead_diameter_initial_mm}
        title={l("Initial Bead Ø (mm)", "قطر الخرز الابتدائي (mm)")}
        className="w-14 bg-surface-container border border-outline-variant rounded px-1 py-0.5 text-[11px] text-end"
      />
      <input
        type="number"
        step="0.05"
        name="beadMinMm"
        defaultValue={wire.bead_diameter_min_mm}
        title={l("Min Retire Ø (mm)", "حد الإحالة للتقاعد (mm)")}
        className="w-14 bg-surface-container border border-outline-variant rounded px-1 py-0.5 text-[11px] text-end"
      />
      <input
        type="hidden"
        name="initialLengthM"
        value={wire.initial_length_m ?? ""}
      />
      <select
        name="status"
        defaultValue={wire.status}
        title={l("Wire Lifecycle Status", "حالة السلك")}
        className="bg-surface-container border border-outline-variant rounded px-1.5 py-0.5 text-[11px] text-on-surface font-sans"
      >
        <option value="active">{l("active", "نشط")}</option>
        <option value="warning">{l("warning", "تحذير")}</option>
        <option value="retired">{l("retired", "متقاعد")}</option>
      </select>
      <button
        type="submit"
        disabled={isPending}
        className="px-2 py-0.5 rounded bg-secondary text-on-secondary text-[10px] font-bold uppercase disabled:opacity-50 cursor-pointer"
      >
        {isPending ? "..." : l("Save", "حفظ")}
      </button>
    </form>
  );
}
