"use client";

import { useActionState, useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useToast } from "@/app/components/ToastProvider";
import { useLocale } from "@/app/components/LocaleProvider";
import { fmt, fmtInt } from "@/lib/kpi";
import { formatMoney, type ActionResult, type LocalizationConfig } from "@/lib/platform-config";
import {
  BUNDLE_STAGES,
  SLAB_GRADES,
  calculateLandedCost,
  getStageLabel,
  type BundleStage,
  type SlabGrade,
} from "@/lib/stoneplant";
import {
  serializeBundleAction,
  splitBundleAction,
} from "@/app/dashboard/floor-terminal/actions";
import {
  createRawBlockAction,
  createSlabBundleAction,
  deleteRawBlockAction,
  deleteSlabBundleAction,
  updateRawBlockAction,
  updateRawBlockStatusAction,
  updateSlabBundleAction,
  updateSlabBundleStatusAction,
} from "./actions";

export interface RawBlockRecord {
  id: number;
  block_code: string;
  stone_id: number | null;
  stone_name: string;
  quarry: string | null;
  supplier: string | null;
  length_mm: number;
  width_mm: number;
  height_mm: number;
  gross_length_mm?: number | null;
  gross_width_mm?: number | null;
  gross_height_mm?: number | null;
  transport_cost?: number | null;
  squaring_cost?: number | null;
  weight_tons: number | null;
  purchase_cost: number;
  location: string | null;
  notes: string | null;
  status: string;
}

export interface SlabBundleRecord {
  id: number;
  bundle_code: string;
  operation_id: number | null;
  raw_block_id: number | null;
  stone_id: number | null;
  stone_name: string;
  thickness_mm: number;
  grade: string;
  slab_count: number;
  area_m2: number;
  current_stage?: string;
  is_serialized?: boolean;
  location: string | null;
  status: string;
}

export interface BundleCostKpiRow {
  bundle_id: number;
  bundle_code: string;
  stone_name: string;
  thickness_mm: number | null;
  grade: string;
  current_stage: string;
  status: string;
  is_serialized: boolean;
  good_slab_count: number | null;
  broken_slab_count: number | null;
  good_area_m2: number | null;
  block_landed_cost: number | null;
  sawing_cost: number | null;
  downstream_cost: number | null;
  total_accumulated_cost: number | null;
  effective_cost_per_m2: number | null;
}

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
          name="grossLengthMm"
          placeholder={l("Gross L mm (opt)", "الطول الإجمالي mm")}
          className="bg-surface-container-lowest border border-outline-variant rounded-lg px-2.5 py-1.5 text-on-surface"
        />
        <input
          type="number"
          name="grossWidthMm"
          placeholder={l("Gross W mm (opt)", "العرض الإجمالي mm")}
          className="bg-surface-container-lowest border border-outline-variant rounded-lg px-2.5 py-1.5 text-on-surface"
        />
        <input
          type="number"
          name="grossHeightMm"
          placeholder={l("Gross H mm (opt)", "الارتفاع الإجمالي mm")}
          className="bg-surface-container-lowest border border-outline-variant rounded-lg px-2.5 py-1.5 text-on-surface"
        />
        <input
          type="number"
          step="0.01"
          min="0"
          name="purchaseCost"
          required
          placeholder={l(`Purchase (${currencySymbol})`, `الشراء (${currencySymbol})`)}
          className="bg-surface-container-lowest border border-outline-variant rounded-lg px-2.5 py-1.5 text-on-surface"
        />
        <input
          type="number"
          step="0.01"
          min="0"
          name="transportCost"
          placeholder={l(`Transport (${currencySymbol})`, `النقل (${currencySymbol})`)}
          className="bg-surface-container-lowest border border-outline-variant rounded-lg px-2.5 py-1.5 text-on-surface"
        />
        <input
          type="number"
          step="0.01"
          min="0"
          name="squaringCost"
          placeholder={l(`Squaring (${currencySymbol})`, `التربيع (${currencySymbol})`)}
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
  rawBlocks = [],
  defaultThicknessMm,
}: {
  stones: Array<{ id: number; name: string }>;
  recentOps: Array<{ operation_id: number | null; stone_names: string | null }>;
  rawBlocks?: Array<{ id: number; block_code: string; stone_name: string }>;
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

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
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
        <select
          name="rawBlockId"
          defaultValue=""
          className="bg-surface-container-lowest border border-outline-variant rounded-lg px-2.5 py-1.5 text-on-surface"
        >
          <option value="">{l("Raw Block (opt)", "البلوك الخام (اختياري)")}</option>
          {rawBlocks.map((b) => (
            <option key={b.id} value={b.id}>
              {b.block_code} — {b.stone_name}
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
        <option value="in_process">{l("In Process", "قيد التشغيل")}</option>
        <option value="reserved">{l("Reserved", "محجوز")}</option>
        <option value="consumed">{l("Consumed", "مستهلك")}</option>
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

export function RawBlockRowActions({
  block,
  stones,
  currencySymbol,
}: {
  block: RawBlockRecord;
  stones: Array<{ id: number; name: string }>;
  currencySymbol: string;
}) {
  const { l } = useLocale();
  const { pushToast } = useToast();
  const router = useRouter();
  const [editOpen, setEditOpen] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [isSaving, startSaveTransition] = useTransition();
  const [isDeleting, startDeleteTransition] = useTransition();

  function handleSave(formData: FormData) {
    startSaveTransition(async () => {
      const res = await updateRawBlockAction(null, formData);
      pushToast(res.message, res.ok ? "success" : "error");
      if (res.ok) {
        setEditOpen(false);
        router.refresh();
      }
    });
  }

  function handleDelete() {
    startDeleteTransition(async () => {
      const res = await deleteRawBlockAction(block.id);
      pushToast(res.message, res.ok ? "success" : "error");
      if (res.ok) {
        setConfirmDelete(false);
        router.refresh();
      }
    });
  }

  return (
    <>
      <div className="inline-flex flex-wrap items-center gap-1 justify-end font-sans">
        <BlockStatusControl id={block.id} status={block.status} />
        <button
          type="button"
          onClick={() => {
            setConfirmDelete(false);
            setEditOpen(true);
          }}
          className="px-1.5 py-0.5 rounded bg-surface-container-high border border-outline-variant text-[10px] text-on-surface hover:border-secondary hover:text-secondary cursor-pointer inline-flex items-center gap-0.5"
        >
          <span className="material-symbols-outlined text-[12px]">edit</span>
          {l("Edit", "تعديل")}
        </button>
        {confirmDelete ? (
          <>
            <button
              type="button"
              disabled={isDeleting}
              onClick={handleDelete}
              className="px-1.5 py-0.5 rounded bg-error text-on-error text-[10px] font-bold cursor-pointer disabled:opacity-50"
            >
              {isDeleting ? "..." : l("Confirm", "تأكيد")}
            </button>
            <button
              type="button"
              onClick={() => setConfirmDelete(false)}
              className="px-1.5 py-0.5 rounded bg-surface-container-high border border-outline-variant text-[10px] text-outline cursor-pointer"
            >
              {l("Cancel", "إلغاء")}
            </button>
          </>
        ) : (
          <button
            type="button"
            onClick={() => setConfirmDelete(true)}
            className="px-1.5 py-0.5 rounded bg-error/10 border border-error/30 text-[10px] text-error hover:bg-error/20 cursor-pointer inline-flex items-center"
            title={l("Delete block", "حذف البلوك")}
          >
            <span className="material-symbols-outlined text-[12px]">delete</span>
          </button>
        )}
      </div>

      {editOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4 text-start"
          onClick={(e) => {
            if (e.target === e.currentTarget) setEditOpen(false);
          }}
        >
          <div className="w-full max-w-xl rounded-xl bg-surface-container border border-outline-variant shadow-2xl p-5 space-y-4">
            <div className="flex items-center justify-between pb-2 border-b border-outline-variant/50">
              <h3 className="font-headline-sm text-body-lg font-semibold text-on-surface font-sans">
                {l("Edit Raw Block", "تعديل بيانات البلوك الخام")} — {block.block_code}
              </h3>
              <button
                type="button"
                onClick={() => setEditOpen(false)}
                className="p-1 rounded hover:bg-surface-container-high text-outline cursor-pointer"
              >
                <span className="material-symbols-outlined text-[18px]">close</span>
              </button>
            </div>
            <form action={handleSave} className="space-y-3 font-mono text-xs">
              <input type="hidden" name="id" value={block.id} />
              <input type="hidden" name="stoneNameFallback" value={block.stone_name} />
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                <div>
                  <label className="block text-[10px] font-sans uppercase text-outline mb-1">
                    {l("Block Code *", "كود البلوك *")}
                  </label>
                  <input
                    type="text"
                    name="blockCode"
                    required
                    defaultValue={block.block_code}
                    className="w-full h-9 px-2 rounded bg-surface-container-lowest border border-outline-variant text-on-surface uppercase"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-sans uppercase text-outline mb-1">
                    {l("Stone Variety", "نوع الحجر")}
                  </label>
                  <select
                    name="stoneId"
                    defaultValue={block.stone_id ?? ""}
                    className="w-full h-9 px-2 rounded bg-surface-container-lowest border border-outline-variant text-on-surface font-sans"
                  >
                    <option value="">{block.stone_name}</option>
                    {stones.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-[10px] font-sans uppercase text-outline mb-1">
                    {l("Status", "الحالة")}
                  </label>
                  <select
                    name="status"
                    defaultValue={block.status}
                    className="w-full h-9 px-2 rounded bg-surface-container-lowest border border-outline-variant text-on-surface font-sans"
                  >
                    <option value="in_yard">{l("In Yard", "في الساحة")}</option>
                    <option value="on_saw">{l("On Saw", "على المنشار")}</option>
                    <option value="consumed">{l("Consumed", "مستهلك")}</option>
                    <option value="sold">{l("Sold", "مباع")}</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[10px] font-sans uppercase text-outline mb-1">
                    {l("Length (mm)", "الطول (mm)")}
                  </label>
                  <input
                    type="number"
                    name="lengthMm"
                    required
                    defaultValue={block.length_mm}
                    className="w-full h-9 px-2 rounded bg-surface-container-lowest border border-outline-variant text-on-surface"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-sans uppercase text-outline mb-1">
                    {l("Width (mm)", "العرض (mm)")}
                  </label>
                  <input
                    type="number"
                    name="widthMm"
                    required
                    defaultValue={block.width_mm}
                    className="w-full h-9 px-2 rounded bg-surface-container-lowest border border-outline-variant text-on-surface"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-sans uppercase text-outline mb-1">
                    {l("Height (mm)", "الارتفاع (mm)")}
                  </label>
                  <input
                    type="number"
                    name="heightMm"
                    required
                    defaultValue={block.height_mm}
                    className="w-full h-9 px-2 rounded bg-surface-container-lowest border border-outline-variant text-on-surface"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-sans uppercase text-outline mb-1">
                    {l("Gross L (mm)", "الطول الإجمالي (mm)")}
                  </label>
                  <input
                    type="number"
                    name="grossLengthMm"
                    defaultValue={block.gross_length_mm ?? ""}
                    className="w-full h-9 px-2 rounded bg-surface-container-lowest border border-outline-variant text-on-surface"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-sans uppercase text-outline mb-1">
                    {l("Gross W (mm)", "العرض الإجمالي (mm)")}
                  </label>
                  <input
                    type="number"
                    name="grossWidthMm"
                    defaultValue={block.gross_width_mm ?? ""}
                    className="w-full h-9 px-2 rounded bg-surface-container-lowest border border-outline-variant text-on-surface"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-sans uppercase text-outline mb-1">
                    {l("Gross H (mm)", "الارتفاع الإجمالي (mm)")}
                  </label>
                  <input
                    type="number"
                    name="grossHeightMm"
                    defaultValue={block.gross_height_mm ?? ""}
                    className="w-full h-9 px-2 rounded bg-surface-container-lowest border border-outline-variant text-on-surface"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-sans uppercase text-outline mb-1">
                    {l(`Cost (${currencySymbol})`, `التكلفة (${currencySymbol})`)}
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    name="purchaseCost"
                    defaultValue={block.purchase_cost}
                    className="w-full h-9 px-2 rounded bg-surface-container-lowest border border-outline-variant text-on-surface"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-sans uppercase text-outline mb-1">
                    {l(`Transport (${currencySymbol})`, `النقل (${currencySymbol})`)}
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    name="transportCost"
                    defaultValue={block.transport_cost ?? 0}
                    className="w-full h-9 px-2 rounded bg-surface-container-lowest border border-outline-variant text-on-surface"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-sans uppercase text-outline mb-1">
                    {l(`Squaring (${currencySymbol})`, `التربيع (${currencySymbol})`)}
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    name="squaringCost"
                    defaultValue={block.squaring_cost ?? 0}
                    className="w-full h-9 px-2 rounded bg-surface-container-lowest border border-outline-variant text-on-surface"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-sans uppercase text-outline mb-1">
                    {l("Weight (tons)", "الوزن (طن)")}
                  </label>
                  <input
                    type="number"
                    step="0.1"
                    name="weightTons"
                    defaultValue={block.weight_tons ?? ""}
                    className="w-full h-9 px-2 rounded bg-surface-container-lowest border border-outline-variant text-on-surface"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-sans uppercase text-outline mb-1">
                    {l("Yard Location", "الموقع بالساحة")}
                  </label>
                  <input
                    type="text"
                    name="location"
                    defaultValue={block.location ?? ""}
                    className="w-full h-9 px-2 rounded bg-surface-container-lowest border border-outline-variant text-on-surface font-sans"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-sans uppercase text-outline mb-1">
                    {l("Quarry", "المحجر")}
                  </label>
                  <input
                    type="text"
                    name="quarry"
                    defaultValue={block.quarry ?? ""}
                    className="w-full h-9 px-2 rounded bg-surface-container-lowest border border-outline-variant text-on-surface font-sans"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-sans uppercase text-outline mb-1">
                    {l("Supplier", "المورّد")}
                  </label>
                  <input
                    type="text"
                    name="supplier"
                    defaultValue={block.supplier ?? ""}
                    className="w-full h-9 px-2 rounded bg-surface-container-lowest border border-outline-variant text-on-surface font-sans"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-sans uppercase text-outline mb-1">
                    {l("Notes", "ملاحظات")}
                  </label>
                  <input
                    type="text"
                    name="notes"
                    defaultValue={block.notes ?? ""}
                    className="w-full h-9 px-2 rounded bg-surface-container-lowest border border-outline-variant text-on-surface font-sans"
                  />
                </div>
              </div>
              <div className="flex justify-end gap-2 pt-2 border-t border-outline-variant/40 font-sans">
                <button
                  type="button"
                  onClick={() => setEditOpen(false)}
                  className="px-3 py-1.5 rounded bg-surface-container-high border border-outline-variant text-xs text-on-surface cursor-pointer"
                >
                  {l("Cancel", "إلغاء")}
                </button>
                <button
                  type="submit"
                  disabled={isSaving}
                  className="px-4 py-1.5 rounded bg-secondary text-on-secondary text-xs font-bold cursor-pointer disabled:opacity-50"
                >
                  {isSaving ? l("Saving...", "حفظ...") : l("Save Changes", "حفظ التعديلات")}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </>
  );
}

export function SlabBundleRowActions({
  bundle,
  stones,
  recentOps,
  rawBlocks = [],
  canDelete = false,
}: {
  bundle: SlabBundleRecord;
  stones: Array<{ id: number; name: string }>;
  recentOps: Array<{ operation_id: number | null; stone_names: string | null }>;
  rawBlocks?: Array<{ id: number; block_code: string; stone_name: string }>;
  canDelete?: boolean;
}) {
  const { locale, l } = useLocale();
  const { pushToast } = useToast();
  const router = useRouter();
  const [editOpen, setEditOpen] = useState(false);
  const [splitOpen, setSplitOpen] = useState(false);
  const [serializeOpen, setSerializeOpen] = useState(false);
  const [splitCount, setSplitCount] = useState("1");
  const [splitGrade, setSplitGrade] = useState<SlabGrade>("B");
  const [splitStage, setSplitStage] = useState<BundleStage>(
    (bundle.current_stage as BundleStage) || "raw_sawn"
  );
  const [slabLengthMm, setSlabLengthMm] = useState("2800");
  const [slabWidthMm, setSlabWidthMm] = useState("1600");
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [isSaving, startSaveTransition] = useTransition();
  const [isSplitting, startSplitTransition] = useTransition();
  const [isSerializing, startSerializeTransition] = useTransition();
  const [isDeleting, startDeleteTransition] = useTransition();

  function handleSave(formData: FormData) {
    startSaveTransition(async () => {
      const res = await updateSlabBundleAction(null, formData);
      pushToast(res.message, res.ok ? "success" : "error");
      if (res.ok) {
        setEditOpen(false);
        router.refresh();
      }
    });
  }

  function handleSplit(e: React.FormEvent) {
    e.preventDefault();
    startSplitTransition(async () => {
      const res = await splitBundleAction({
        bundle_id: bundle.id,
        slabs_to_split: Math.trunc(Number(splitCount)),
        new_grade: splitGrade,
        new_stage: splitStage,
      });
      if (!res.ok) {
        pushToast(res.error, "error");
        return;
      }
      pushToast(
        l(
          `Split into child bundle #${res.childBundleId}`,
          `تم التقسيم إلى حزمة فرعية #${res.childBundleId}`
        ),
        "success"
      );
      setSplitOpen(false);
      router.refresh();
    });
  }

  function handleSerialize(e: React.FormEvent) {
    e.preventDefault();
    startSerializeTransition(async () => {
      const res = await serializeBundleAction({
        bundle_id: bundle.id,
        default_length_mm: Number(slabLengthMm),
        default_width_mm: Number(slabWidthMm),
      });
      if (!res.ok) {
        pushToast(res.error, "error");
        return;
      }
      pushToast(
        l(
          `Generated ${res.slabCount} QR slabs`,
          `تم توليد ${res.slabCount} لوح QR`
        ),
        "success"
      );
      setSerializeOpen(false);
      router.refresh();
    });
  }

  function handleDelete() {
    startDeleteTransition(async () => {
      const res = await deleteSlabBundleAction(bundle.id);
      pushToast(res.message, res.ok ? "success" : "error");
      if (res.ok) {
        setConfirmDelete(false);
        router.refresh();
      }
    });
  }

  return (
    <>
      <div className="inline-flex flex-wrap items-center gap-1 justify-end font-sans">
        <BundleStatusControl id={bundle.id} status={bundle.status} />
        <button
          type="button"
          onClick={() => {
            setConfirmDelete(false);
            setEditOpen(true);
          }}
          className="px-1.5 py-0.5 rounded bg-surface-container-high border border-outline-variant text-[10px] text-on-surface hover:border-secondary hover:text-secondary cursor-pointer inline-flex items-center gap-0.5"
        >
          <span className="material-symbols-outlined text-[12px]">edit</span>
          {l("Edit", "تعديل")}
        </button>
        {!bundle.is_serialized && bundle.slab_count > 1 && (
          <button
            type="button"
            onClick={() => setSplitOpen(true)}
            className="px-1.5 py-0.5 rounded bg-surface-container-high border border-outline-variant text-[10px] text-secondary hover:border-secondary cursor-pointer inline-flex items-center gap-0.5"
          >
            <span className="material-symbols-outlined text-[12px]">call_split</span>
            {l("Split Bundle", "تقسيم الحزمة")}
          </button>
        )}
        {!bundle.is_serialized && bundle.slab_count > 0 && (
          <button
            type="button"
            onClick={() => setSerializeOpen(true)}
            className="px-1.5 py-0.5 rounded bg-tertiary/15 border border-tertiary/40 text-[10px] text-tertiary hover:bg-tertiary/25 cursor-pointer inline-flex items-center gap-0.5"
          >
            <span className="material-symbols-outlined text-[12px]">qr_code_2</span>
            {l("Generate QR Slabs", "توليد ألواح QR")}
          </button>
        )}
        {canDelete && (
          confirmDelete ? (
            <>
              <button
                type="button"
                disabled={isDeleting}
                onClick={handleDelete}
                className="px-1.5 py-0.5 rounded bg-error text-on-error text-[10px] font-bold cursor-pointer disabled:opacity-50"
              >
                {isDeleting ? "..." : l("Confirm", "تأكيد")}
              </button>
              <button
                type="button"
                onClick={() => setConfirmDelete(false)}
                className="px-1.5 py-0.5 rounded bg-surface-container-high border border-outline-variant text-[10px] text-outline cursor-pointer"
              >
                {l("Cancel", "إلغاء")}
              </button>
            </>
          ) : (
            <button
              type="button"
              onClick={() => setConfirmDelete(true)}
              className="px-1.5 py-0.5 rounded bg-error/10 border border-error/30 text-[10px] text-error hover:bg-error/20 cursor-pointer inline-flex items-center"
              title={l("Delete bundle", "حذف الحزمة")}
            >
              <span className="material-symbols-outlined text-[12px]">delete</span>
            </button>
          )
        )}
      </div>

      {editOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4 text-start"
          onClick={(e) => {
            if (e.target === e.currentTarget) setEditOpen(false);
          }}
        >
          <div className="w-full max-w-lg rounded-xl bg-surface-container border border-outline-variant shadow-2xl p-5 space-y-4">
            <div className="flex items-center justify-between pb-2 border-b border-outline-variant/50">
              <h3 className="font-headline-sm text-body-lg font-semibold text-on-surface font-sans">
                {l("Edit Slab Bundle", "تعديل بيانات حزمة الألواح")} — {bundle.bundle_code}
              </h3>
              <button
                type="button"
                onClick={() => setEditOpen(false)}
                className="p-1 rounded hover:bg-surface-container-high text-outline cursor-pointer"
              >
                <span className="material-symbols-outlined text-[18px]">close</span>
              </button>
            </div>
            <form action={handleSave} className="space-y-3 font-mono text-xs">
              <input type="hidden" name="id" value={bundle.id} />
              <input type="hidden" name="stoneNameFallback" value={bundle.stone_name} />
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-[10px] font-sans uppercase text-outline mb-1">
                    {l("Bundle Code *", "رقم الحزمة *")}
                  </label>
                  <input
                    type="text"
                    name="bundleCode"
                    required
                    defaultValue={bundle.bundle_code}
                    className="w-full h-9 px-2 rounded bg-surface-container-lowest border border-outline-variant text-on-surface uppercase"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-sans uppercase text-outline mb-1">
                    {l("Stone Variety", "نوع الحجر")}
                  </label>
                  <select
                    name="stoneId"
                    defaultValue={bundle.stone_id ?? ""}
                    className="w-full h-9 px-2 rounded bg-surface-container-lowest border border-outline-variant text-on-surface font-sans"
                  >
                    <option value="">{bundle.stone_name}</option>
                    {stones.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-[10px] font-sans uppercase text-outline mb-1">
                    {l("Source Operation", "العملية المصدر")}
                  </label>
                  <select
                    name="operationId"
                    defaultValue={bundle.operation_id ?? ""}
                    className="w-full h-9 px-2 rounded bg-surface-container-lowest border border-outline-variant text-on-surface"
                  >
                    <option value="">{l("None", "بدون")}</option>
                    {recentOps.map((o) => (
                      <option key={o.operation_id ?? 0} value={o.operation_id ?? 0}>
                        OP #{o.operation_id}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-[10px] font-sans uppercase text-outline mb-1">
                    {l("Raw Block", "البلوك الخام")}
                  </label>
                  <select
                    name="rawBlockId"
                    defaultValue={bundle.raw_block_id ?? ""}
                    className="w-full h-9 px-2 rounded bg-surface-container-lowest border border-outline-variant text-on-surface"
                  >
                    <option value="">{l("None", "بدون")}</option>
                    {rawBlocks.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.block_code} — {b.stone_name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-[10px] font-sans uppercase text-outline mb-1">
                    {l("Status", "الحالة")}
                  </label>
                  <select
                    name="status"
                    defaultValue={bundle.status}
                    className="w-full h-9 px-2 rounded bg-surface-container-lowest border border-outline-variant text-on-surface font-sans"
                  >
                    <option value="in_stock">{l("In Stock", "في المخزون")}</option>
                    <option value="in_process">{l("In Process", "قيد التشغيل")}</option>
                    <option value="reserved">{l("Reserved", "محجوز")}</option>
                    <option value="consumed">{l("Consumed", "مستهلك")}</option>
                    <option value="shipped">{l("Shipped", "تم الشحن")}</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[10px] font-sans uppercase text-outline mb-1">
                    {l("Thickness (mm)", "السماكة (mm)")}
                  </label>
                  <input
                    type="number"
                    name="thicknessMm"
                    defaultValue={bundle.thickness_mm}
                    className="w-full h-9 px-2 rounded bg-surface-container-lowest border border-outline-variant text-on-surface"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-sans uppercase text-outline mb-1">
                    {l("Grade", "الدرجة")}
                  </label>
                  <select
                    name="grade"
                    defaultValue={bundle.grade}
                    className="w-full h-9 px-2 rounded bg-surface-container-lowest border border-outline-variant text-on-surface font-sans"
                  >
                    <option value="A">{l("Grade A (Prime)", "درجة A")}</option>
                    <option value="B">{l("Grade B", "درجة B")}</option>
                    <option value="C">{l("Grade C", "درجة C")}</option>
                    <option value="reject">{l("Reject", "مرفوض")}</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[10px] font-sans uppercase text-outline mb-1">
                    {l("Slabs", "الألواح")}
                  </label>
                  <input
                    type="number"
                    name="slabCount"
                    required
                    defaultValue={bundle.slab_count}
                    className="w-full h-9 px-2 rounded bg-surface-container-lowest border border-outline-variant text-on-surface"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-sans uppercase text-outline mb-1">
                    {l("Area (m²)", "المساحة (m²)")}
                  </label>
                  <input
                    type="number"
                    step="0.1"
                    name="areaM2"
                    required
                    defaultValue={bundle.area_m2}
                    className="w-full h-9 px-2 rounded bg-surface-container-lowest border border-outline-variant text-on-surface"
                  />
                </div>
                <div className="col-span-2">
                  <label className="block text-[10px] font-sans uppercase text-outline mb-1">
                    {l("Location / Rack", "الموقع / الرف")}
                  </label>
                  <input
                    type="text"
                    name="location"
                    defaultValue={bundle.location ?? ""}
                    className="w-full h-9 px-2 rounded bg-surface-container-lowest border border-outline-variant text-on-surface font-sans"
                  />
                </div>
              </div>
              <div className="flex justify-end gap-2 pt-2 border-t border-outline-variant/40 font-sans">
                <button
                  type="button"
                  onClick={() => setEditOpen(false)}
                  className="px-3 py-1.5 rounded bg-surface-container-high border border-outline-variant text-xs text-on-surface cursor-pointer"
                >
                  {l("Cancel", "إلغاء")}
                </button>
                <button
                  type="submit"
                  disabled={isSaving}
                  className="px-4 py-1.5 rounded bg-tertiary text-on-tertiary text-xs font-bold cursor-pointer disabled:opacity-50"
                >
                  {isSaving ? l("Saving...", "حفظ...") : l("Save Changes", "حفظ التعديلات")}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {splitOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4 text-start"
          onClick={(e) => {
            if (e.target === e.currentTarget) setSplitOpen(false);
          }}
        >
          <div className="w-full max-w-sm rounded-xl bg-surface-container border border-outline-variant shadow-2xl p-5 space-y-4">
            <h3 className="font-headline-sm text-body-lg font-semibold text-on-surface font-sans">
              {l("Split Bundle", "تقسيم الحزمة")} — {bundle.bundle_code}
            </h3>
            <form onSubmit={handleSplit} className="space-y-3 font-mono text-xs">
              <div>
                <label className="block text-[10px] font-sans uppercase text-outline mb-1">
                  {l("Slabs to Split", "عدد الألواح للتقسيم")}
                </label>
                <input
                  type="number"
                  min={1}
                  max={Math.max(1, bundle.slab_count - 1)}
                  required
                  value={splitCount}
                  onChange={(e) => setSplitCount(e.target.value)}
                  className="w-full h-9 px-2 rounded bg-surface-container-lowest border border-outline-variant text-on-surface"
                />
              </div>
              <div>
                <label className="block text-[10px] font-sans uppercase text-outline mb-1">
                  {l("New Grade", "الدرجة الجديدة")}
                </label>
                <select
                  value={splitGrade}
                  onChange={(e) => setSplitGrade(e.target.value as SlabGrade)}
                  className="w-full h-9 px-2 rounded bg-surface-container-lowest border border-outline-variant text-on-surface font-sans"
                >
                  {SLAB_GRADES.map((g) => (
                    <option key={g} value={g}>
                      {l(`Grade ${g}`, `درجة ${g}`)}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[10px] font-sans uppercase text-outline mb-1">
                  {l("New Stage", "المرحلة الجديدة")}
                </label>
                <select
                  value={splitStage}
                  onChange={(e) => setSplitStage(e.target.value as BundleStage)}
                  className="w-full h-9 px-2 rounded bg-surface-container-lowest border border-outline-variant text-on-surface font-sans"
                >
                  {BUNDLE_STAGES.map((st) => (
                    <option key={st} value={st}>
                      {getStageLabel(st, locale)}
                    </option>
                  ))}
                </select>
              </div>
              <div className="flex justify-end gap-2 pt-2 border-t border-outline-variant/40 font-sans">
                <button
                  type="button"
                  onClick={() => setSplitOpen(false)}
                  className="px-3 py-1.5 rounded bg-surface-container-high border border-outline-variant text-xs text-on-surface cursor-pointer"
                >
                  {l("Cancel", "إلغاء")}
                </button>
                <button
                  type="submit"
                  disabled={isSplitting}
                  className="px-4 py-1.5 rounded bg-secondary text-on-secondary text-xs font-bold cursor-pointer disabled:opacity-50"
                >
                  {isSplitting ? l("Splitting...", "جارٍ التقسيم...") : l("Split Bundle", "تقسيم الحزمة")}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {serializeOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4 text-start"
          onClick={(e) => {
            if (e.target === e.currentTarget) setSerializeOpen(false);
          }}
        >
          <div className="w-full max-w-sm rounded-xl bg-surface-container border border-outline-variant shadow-2xl p-5 space-y-4">
            <h3 className="font-headline-sm text-body-lg font-semibold text-on-surface font-sans">
              {l("Generate QR Slabs", "توليد ألواح QR")} — {bundle.bundle_code}
            </h3>
            <form onSubmit={handleSerialize} className="space-y-3 font-mono text-xs">
              <div>
                <label className="block text-[10px] font-sans uppercase text-outline mb-1">
                  {l("Default Length (mm)", "الطول الافتراضي (mm)")}
                </label>
                <input
                  type="number"
                  min={100}
                  required
                  value={slabLengthMm}
                  onChange={(e) => setSlabLengthMm(e.target.value)}
                  className="w-full h-9 px-2 rounded bg-surface-container-lowest border border-outline-variant text-on-surface"
                />
              </div>
              <div>
                <label className="block text-[10px] font-sans uppercase text-outline mb-1">
                  {l("Default Width (mm)", "العرض الافتراضي (mm)")}
                </label>
                <input
                  type="number"
                  min={100}
                  required
                  value={slabWidthMm}
                  onChange={(e) => setSlabWidthMm(e.target.value)}
                  className="w-full h-9 px-2 rounded bg-surface-container-lowest border border-outline-variant text-on-surface"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2 border-t border-outline-variant/40 font-sans">
                <button
                  type="button"
                  onClick={() => setSerializeOpen(false)}
                  className="px-3 py-1.5 rounded bg-surface-container-high border border-outline-variant text-xs text-on-surface cursor-pointer"
                >
                  {l("Cancel", "إلغاء")}
                </button>
                <button
                  type="submit"
                  disabled={isSerializing}
                  className="px-4 py-1.5 rounded bg-tertiary text-on-tertiary text-xs font-bold cursor-pointer disabled:opacity-50"
                >
                  {isSerializing ? l("Generating...", "جارٍ التوليد...") : l("Generate QR Slabs", "توليد ألواح QR")}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </>
  );
}

export function BundleCostAndActionsPanel({
  blocks,
  bundleCosts,
  rawBundleMap,
  stones,
  recentOps,
  rawBlocks = [],
  canManageBundles,
  loc,
}: {
  blocks: RawBlockRecord[];
  bundleCosts: BundleCostKpiRow[];
  rawBundleMap: Record<number, SlabBundleRecord>;
  stones: Array<{ id: number; name: string }>;
  recentOps: Array<{ operation_id: number | null; stone_names: string | null }>;
  rawBlocks?: Array<{ id: number; block_code: string; stone_name: string }>;
  canManageBundles: boolean;
  loc: LocalizationConfig;
}) {
  const { locale, l } = useLocale();

  return (
    <div className="space-y-space-md">
      {/* Cumulative Bundle Costing & Actions */}
      <section className="rounded-xl border border-outline-variant/60 bg-surface-container p-space-md space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="font-headline-sm text-headline-sm font-semibold text-on-surface">
              {l("Cumulative Bundle Costing & QR Serialization", "التكلفة التراكمية للحزم وتوليد ألواح QR")}
            </h2>
            <p className="text-xs text-outline">
              {l(
                "Tracks landed block cost, sawing, and downstream stage costs per m² with bundle split and QR slab generation.",
                "يتتبع تكلفة البلوك الواصلة والنشر والمراحل اللاحقة لكل متر مربع مع تقسيم الحزم وتوليد ألواح QR."
              )}
            </p>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-xs text-start">
            <thead className="border-b border-outline-variant text-[10px] uppercase text-outline">
              <tr>
                <th className="py-2 px-2 text-start">{l("Bundle", "الحزمة")}</th>
                <th className="py-2 px-2 text-start">{l("Stone / Stage", "الحجر / المرحلة")}</th>
                <th className="py-2 px-2 text-end">{l("Good / Broken", "السليم / المكسور")}</th>
                <th className="py-2 px-2 text-end">{l("Good Area", "المساحة الصافية")}</th>
                <th className="py-2 px-2 text-end">{l("Block Cost", "تكلفة البلوك")}</th>
                <th className="py-2 px-2 text-end">{l("Sawing + Stage", "النشر + المراحل")}</th>
                <th className="py-2 px-2 text-end">{l("Total Cost", "إجمالي التكلفة")}</th>
                <th className="py-2 px-2 text-end">{l("Cost / m²", "التكلفة / m²")}</th>
                {canManageBundles && (
                  <th className="py-2 px-2 text-end">{l("Actions", "الإجراءات")}</th>
                )}
              </tr>
            </thead>
            <tbody className="divide-y divide-outline-variant/40">
              {bundleCosts.length === 0 ? (
                <tr>
                  <td colSpan={canManageBundles ? 9 : 8} className="py-6 text-center text-outline">
                    {l("No bundle costing records yet.", "لا توجد سجلات تكلفة للحزم بعد.")}
                  </td>
                </tr>
              ) : (
                bundleCosts.map((bc) => {
                  const rawBundle = rawBundleMap[bc.bundle_id];
                  const stagePlusSawing =
                    bc.sawing_cost != null || bc.downstream_cost != null
                      ? (bc.sawing_cost ?? 0) + (bc.downstream_cost ?? 0)
                      : null;
                  return (
                    <tr key={bc.bundle_id} className="hover:bg-surface-container-lowest/60">
                      <td className="py-2 px-2 font-mono font-bold text-secondary" dir="ltr">
                        {bc.bundle_code}
                      </td>
                      <td className="py-2 px-2">
                        <div className="font-medium text-on-surface">{bc.stone_name}</div>
                        <div className="font-mono text-[10px] text-outline">
                          {getStageLabel(bc.current_stage, locale)} · {l(`Grade ${bc.grade}`, `درجة ${bc.grade}`)}
                        </div>
                      </td>
                      <td className="py-2 px-2 text-end font-mono" dir="ltr">
                        {fmtInt(bc.good_slab_count)} / {fmtInt(bc.broken_slab_count)}
                      </td>
                      <td className="py-2 px-2 text-end font-mono" dir="ltr">
                        {fmt(bc.good_area_m2, 2, "m²")}
                      </td>
                      <td className="py-2 px-2 text-end font-mono" dir="ltr">
                        {formatMoney(bc.block_landed_cost, loc)}
                      </td>
                      <td className="py-2 px-2 text-end font-mono" dir="ltr">
                        {formatMoney(stagePlusSawing, loc)}
                      </td>
                      <td className="py-2 px-2 text-end font-mono font-semibold text-on-surface" dir="ltr">
                        {formatMoney(bc.total_accumulated_cost, loc)}
                      </td>
                      <td className="py-2 px-2 text-end font-mono font-bold text-tertiary" dir="ltr">
                        {bc.effective_cost_per_m2 != null
                          ? formatMoney(bc.effective_cost_per_m2, loc, { suffix: "/m²" })
                          : "—"}
                      </td>
                      {canManageBundles && (
                        <td className="py-2 px-2 text-end">
                          {rawBundle ? (
                            <SlabBundleRowActions
                              bundle={rawBundle}
                              stones={stones}
                              recentOps={recentOps}
                              rawBlocks={rawBlocks}
                            />
                          ) : (
                            "—"
                          )}
                        </td>
                      )}
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* Raw Block Gross vs Net & Pre-Sawing Landed Costs */}
      {blocks.length > 0 && (
        <section className="rounded-xl border border-outline-variant/60 bg-surface-container p-space-md space-y-3">
          <h2 className="font-headline-sm text-headline-sm font-semibold text-on-surface">
            {l("Raw Block Gross vs. Net & Landed Cost", "أبعاد البلوك الإجمالية مقابل الصافية والتكلفة الواصلة")}
          </h2>
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-start">
              <thead className="border-b border-outline-variant text-[10px] uppercase text-outline">
                <tr>
                  <th className="py-2 px-2 text-start">{l("Block", "البلوك")}</th>
                  <th className="py-2 px-2 text-end">{l("Gross (mm)", "الإجمالي (mm)")}</th>
                  <th className="py-2 px-2 text-end">{l("Net (mm)", "الصافي (mm)")}</th>
                  <th className="py-2 px-2 text-end">{l("Purchase", "الشراء")}</th>
                  <th className="py-2 px-2 text-end">{l("Transport", "النقل")}</th>
                  <th className="py-2 px-2 text-end">{l("Squaring", "التربيع")}</th>
                  <th className="py-2 px-2 text-end">{l("Landed Total", "التكلفة الواصلة")}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-outline-variant/40">
                {blocks.slice(0, 20).map((b) => {
                  const landed = calculateLandedCost(
                    b.purchase_cost,
                    b.transport_cost ?? 0,
                    b.squaring_cost ?? 0
                  );
                  return (
                    <tr key={b.id} className="hover:bg-surface-container-lowest/60">
                      <td className="py-2 px-2 font-mono font-bold text-secondary" dir="ltr">
                        {b.block_code}
                      </td>
                      <td className="py-2 px-2 text-end font-mono text-outline" dir="ltr">
                        {fmtInt(b.gross_length_mm)} × {fmtInt(b.gross_width_mm)} × {fmtInt(b.gross_height_mm)}
                      </td>
                      <td className="py-2 px-2 text-end font-mono text-on-surface" dir="ltr">
                        {fmtInt(b.length_mm)} × {fmtInt(b.width_mm)} × {fmtInt(b.height_mm)}
                      </td>
                      <td className="py-2 px-2 text-end font-mono" dir="ltr">
                        {formatMoney(b.purchase_cost, loc)}
                      </td>
                      <td className="py-2 px-2 text-end font-mono" dir="ltr">
                        {formatMoney(b.transport_cost, loc)}
                      </td>
                      <td className="py-2 px-2 text-end font-mono" dir="ltr">
                        {formatMoney(b.squaring_cost, loc)}
                      </td>
                      <td className="py-2 px-2 text-end font-mono font-bold text-tertiary" dir="ltr">
                        {formatMoney(landed, loc)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  );
}
