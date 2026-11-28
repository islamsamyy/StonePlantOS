"use client";

import { useActionState, useEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import { useToast } from "@/app/components/ToastProvider";
import { useLocale } from "@/app/components/LocaleProvider";
import type { ActionResult } from "@/lib/platform-config";
import {
  createRawBlockAction,
  createSlabBundleAction,
  updateRawBlockStatusAction,
  updateSlabBundleStatusAction,
} from "./actions";

function useYardToast(
  action: (prev: ActionResult | null, formData: FormData) => Promise<ActionResult>
) {
  const { pushToast } = useToast();
  const router = useRouter();
  const [state, formAction, isPending] = useActionState(action, null);
  const lastRef = useRef<ActionResult | null>(null);

  useEffect(() => {
    if (!state || state === lastRef.current) return;
    lastRef.current = state;
    pushToast(state.message, state.ok ? "success" : "error");
    if (state.ok) router.refresh();
  }, [state, pushToast, router]);

  return { state, formAction, isPending };
}

export function RegisterRawBlockForm({
  stones,
  currencySymbol,
}: {
  stones: Array<{ id: number; name: string }>;
  currencySymbol: string;
}) {
  const { state, formAction, isPending } = useYardToast(createRawBlockAction);
  const { l } = useLocale();

  return (
    <form
      action={formAction}
      className="bg-surface-container rounded-xl p-space-md border border-outline-variant/60 space-y-3 font-mono text-xs"
    >
      <div className="flex items-center justify-between flex-wrap gap-2">
        <div>
          <h2 className="font-headline-sm text-headline-sm text-on-surface font-semibold font-sans">
            {l("Receive Raw Marble Block", "استلام بلوك رخام خام")} (raw_blocks)
          </h2>
          <p className="text-[11px] text-outline">
            {l(
              "Log incoming quarry blocks with dimensions (mm) and purchase cost for true material costing & yield optimization",
              "سجّل بلوكات المحاجر الواردة بالأبعاد (mm) وتكلفة الشراء لحساب تكلفة الخامة وتحسين العائد"
            )}
          </p>
        </div>
        <button
          type="submit"
          disabled={isPending}
          className="px-4 py-1.5 rounded-lg bg-secondary text-on-secondary font-bold uppercase hover:bg-secondary-fixed disabled:opacity-50 cursor-pointer"
        >
          {isPending ? l("Saving...", "جارٍ الحفظ...") : l("Receive Block", "استلام بلوك")}
        </button>
      </div>

      {state && !state.ok && (
        <div className="px-3 py-2 rounded-lg bg-error-container/50 border border-error/50 text-error">
          {state.message}
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-2.5">
        <input
          type="text"
          name="blockCode"
          required
          placeholder={l("Block Code (e.g. BLK-2026-01)", "كود البلوك (BLK-2026-01)")}
          className="bg-surface-container-lowest border border-outline-variant rounded-lg px-2.5 py-1.5 text-on-surface uppercase"
        />
        <select
          name="stoneId"
          required
          className="bg-surface-container-lowest border border-outline-variant rounded-lg px-2.5 py-1.5 text-on-surface font-sans"
        >
          <option value="">{l("Stone Variety *", "نوع الحجر *")}</option>
          {stones.map((s) => (
            <option key={s.id} value={s.id}>
              {s.name}
            </option>
          ))}
        </select>
        <input
          type="number"
          name="lengthMm"
          required
          placeholder={l("Length mm (e.g. 2900)", "الطول mm (2900)")}
          className="bg-surface-container-lowest border border-outline-variant rounded-lg px-2.5 py-1.5 text-on-surface"
        />
        <input
          type="number"
          name="widthMm"
          required
          placeholder={l("Width mm (e.g. 1800)", "العرض mm (1800)")}
          className="bg-surface-container-lowest border border-outline-variant rounded-lg px-2.5 py-1.5 text-on-surface"
        />
        <input
          type="number"
          name="heightMm"
          required
          placeholder={l("Height mm (e.g. 1650)", "الارتفاع mm (1650)")}
          className="bg-surface-container-lowest border border-outline-variant rounded-lg px-2.5 py-1.5 text-on-surface"
        />
        <input
          type="number"
          step="0.01"
          name="purchaseCost"
          required
          placeholder={l(`Cost (${currencySymbol})`, `التكلفة (${currencySymbol})`)}
          className="bg-surface-container-lowest border border-outline-variant rounded-lg px-2.5 py-1.5 text-on-surface"
        />
        <input
          type="text"
          name="quarry"
          placeholder={l("Quarry (e.g. Galala / Sinai)", "المحجر (جلالة / سيناء)")}
          className="bg-surface-container-lowest border border-outline-variant rounded-lg px-2.5 py-1.5 text-on-surface font-sans"
        />
        <input
          type="text"
          name="supplier"
          placeholder={l("Supplier", "المورّد")}
          className="bg-surface-container-lowest border border-outline-variant rounded-lg px-2.5 py-1.5 text-on-surface font-sans"
        />
        <input
          type="number"
          step="0.1"
          name="weightTons"
          placeholder={l("Weight (tons)", "الوزن (طن)")}
          className="bg-surface-container-lowest border border-outline-variant rounded-lg px-2.5 py-1.5 text-on-surface"
        />
        <input
          type="text"
          name="location"
          placeholder={l("Yard Zone (e.g. Yard A-3)", "منطقة الساحة (Yard A-3)")}
          className="bg-surface-container-lowest border border-outline-variant rounded-lg px-2.5 py-1.5 text-on-surface font-sans"
        />
        <input
          type="text"
          name="notes"
          placeholder={l("Notes / Grade...", "ملاحظات / الدرجة...")}
          className="lg:col-span-2 bg-surface-container-lowest border border-outline-variant rounded-lg px-2.5 py-1.5 text-on-surface font-sans"
        />
      </div>
    </form>
  );
}

export function RegisterSlabBundleForm({
  stones,
  recentOps,
  defaultThicknessMm,
}: {
  stones: Array<{ id: number; name: string }>;
  recentOps: Array<{ operation_id: number | null; stone_names: string | null }>;
  defaultThicknessMm: number;
}) {
  const { state, formAction, isPending } = useYardToast(createSlabBundleAction);
  const { l } = useLocale();

  return (
    <form
      action={formAction}
      className="bg-surface-container rounded-xl p-space-md border border-outline-variant/60 space-y-3 font-mono text-xs"
    >
      <div className="flex items-center justify-between flex-wrap gap-2">
        <div>
          <h2 className="font-headline-sm text-headline-sm text-on-surface font-semibold font-sans">
            {l("Register Finished Slab Bundle", "تسجيل حزمة ألواح جاهزة")} (slab_bundles)
          </h2>
          <p className="text-[11px] text-outline">
            {l(
              "Track finished marble slab bundles by thickness, quality grade (A/B/C/reject), area, and warehouse rack",
              "تتبع حزم الألواح النهائية حسب السماكة ودرجة الجودة (A/B/C/مرفوض) والمساحة والمخزن"
            )}
          </p>
        </div>
        <button
          type="submit"
          disabled={isPending}
          className="px-4 py-1.5 rounded-lg bg-tertiary text-on-tertiary font-bold uppercase hover:bg-tertiary-fixed disabled:opacity-50 cursor-pointer"
        >
          {isPending ? l("Saving...", "جارٍ الحفظ...") : l("Add Bundle", "إضافة حزمة")}
        </button>
      </div>

      {state && !state.ok && (
        <div className="px-3 py-2 rounded-lg bg-error-container/50 border border-error/50 text-error">
          {state.message}
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-7 gap-2.5">
        <input
          type="text"
          name="bundleCode"
          required
          placeholder={l("Bundle # (e.g. BND-101)", "رقم الحزمة (BND-101)")}
          className="bg-surface-container-lowest border border-outline-variant rounded-lg px-2.5 py-1.5 text-on-surface uppercase"
        />
        <select
          name="stoneId"
          required
          className="bg-surface-container-lowest border border-outline-variant rounded-lg px-2.5 py-1.5 text-on-surface font-sans"
        >
          <option value="">{l("Stone *", "الحجر *")}</option>
          {stones.map((s) => (
            <option key={s.id} value={s.id}>
              {s.name}
            </option>
          ))}
        </select>
        <select
          name="operationId"
          defaultValue=""
          className="bg-surface-container-lowest border border-outline-variant rounded-lg px-2.5 py-1.5 text-on-surface"
        >
          <option value="">{l("Source OP (opt)", "العملية المصدر (اختياري)")}</option>
          {recentOps.map((o) => (
            <option key={o.operation_id ?? 0} value={o.operation_id ?? 0}>
              {l(`OP #${o.operation_id}`, `عملية #${o.operation_id}`)}
            </option>
          ))}
        </select>
        <input
          type="number"
          name="thicknessMm"
          defaultValue={defaultThicknessMm}
          placeholder={l("Thick mm", "السماكة mm")}
          className="bg-surface-container-lowest border border-outline-variant rounded-lg px-2.5 py-1.5 text-on-surface"
        />
        <select
          name="grade"
          defaultValue="A"
          className="bg-surface-container-lowest border border-outline-variant rounded-lg px-2.5 py-1.5 text-on-surface"
        >
          <option value="A">{l("Grade A (Prime)", "درجة A (ممتاز)")}</option>
          <option value="B">{l("Grade B (Commercial)", "درجة B (تجاري)")}</option>
          <option value="C">{l("Grade C", "درجة C")}</option>
          <option value="reject">{l("Reject", "مرفوض")}</option>
        </select>
        <input
          type="number"
          name="slabCount"
          required
          placeholder={l("Slabs", "الألواح")}
          className="bg-surface-container-lowest border border-outline-variant rounded-lg px-2.5 py-1.5 text-on-surface"
        />
        <input
          type="number"
          step="0.1"
          name="areaM2"
          required
          placeholder={l("Area m²", "المساحة m²")}
          className="bg-surface-container-lowest border border-outline-variant rounded-lg px-2.5 py-1.5 text-on-surface"
        />
      </div>
    </form>
  );
}

export function BlockStatusControl({
  id,
  status,
}: {
  id: number;
  status: string;
}) {
  const { formAction, isPending } = useYardToast(updateRawBlockStatusAction);
  const { l } = useLocale();
  return (
    <form action={formAction} className="inline-flex items-center gap-1">
      <input type="hidden" name="id" value={id} />
      <select
        name="status"
        defaultValue={status}
        className="bg-surface-container border border-outline-variant rounded px-1.5 py-0.5 text-[11px] text-on-surface"
      >
        <option value="in_yard">{l("In Yard", "في الساحة")}</option>
        <option value="on_saw">{l("On Saw", "على المنشار")}</option>
        <option value="consumed">{l("Consumed", "مستهلك")}</option>
        <option value="sold">{l("Sold", "مباع")}</option>
      </select>
      <button
        type="submit"
        disabled={isPending}
        className="px-2 py-0.5 rounded bg-secondary text-on-secondary text-[10px] font-bold uppercase cursor-pointer"
      >
        {isPending ? "..." : l("Set", "تحديث")}
      </button>
    </form>
  );
}

export function BundleStatusControl({
  id,
  status,
}: {
  id: number;
  status: string;
}) {
  const { formAction, isPending } = useYardToast(updateSlabBundleStatusAction);
  const { l } = useLocale();
  return (
    <form action={formAction} className="inline-flex items-center gap-1">
      <input type="hidden" name="id" value={id} />
      <select
        name="status"
        defaultValue={status}
        className="bg-surface-container border border-outline-variant rounded px-1.5 py-0.5 text-[11px] text-on-surface"
      >
        <option value="in_stock">{l("In Stock", "في المخزون")}</option>
        <option value="reserved">{l("Reserved", "محجوز")}</option>
        <option value="shipped">{l("Shipped", "تم الشحن")}</option>
      </select>
      <button
        type="submit"
        disabled={isPending}
        className="px-2 py-0.5 rounded bg-tertiary text-on-tertiary text-[10px] font-bold uppercase cursor-pointer"
      >
        {isPending ? "..." : l("Set", "تحديث")}
      </button>
    </form>
  );
}
