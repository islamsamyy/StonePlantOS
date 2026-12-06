"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useToast } from "@/app/components/ToastProvider";
import { useLocale } from "@/app/components/LocaleProvider";
import {
  createWireAction,
  deleteWireAction,
  mergeWiresAction,
  updateWireAction,
} from "./actions";

export interface RawWireRecord {
  id: number;
  serial: string;
  bead_diameter_initial_mm: number;
  bead_diameter_min_mm: number;
  initial_length_m: number | null;
  status: string;
}

export function RegisterWireForm({
  defaultBeadInitialMm,
  defaultBeadMinMm,
}: {
  defaultBeadInitialMm: number;
  defaultBeadMinMm: number;
}) {
  const { l } = useLocale();
  const { pushToast } = useToast();
  const router = useRouter();
  const formRef = useRef<HTMLFormElement>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  function handleSubmit(formData: FormData) {
    setErrorMsg(null);
    startTransition(async () => {
      const res = await createWireAction(null, formData);
      pushToast(res.message, res.ok ? "success" : "error");
      if (res.ok) {
        formRef.current?.reset();
        router.refresh();
      } else {
        setErrorMsg(res.message);
      }
    });
  }

  return (
    <form
      ref={formRef}
      action={handleSubmit}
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

      {errorMsg && (
        <div className="px-3 py-2 rounded-lg bg-error-container/50 border border-error/50 text-error text-xs">
          {errorMsg}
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
            <option value="active">{l("Active", "نشط")}</option>
            <option value="warning">{l("Inspection / Warning", "فحص / تحذير")}</option>
            <option value="retired">{l("Retired", "متقاعد")}</option>
          </select>
        </div>
      </div>
    </form>
  );
}

export function WireInlineEditForm({
  wire,
  operationsCount = 0,
  redirectOnChange = false,
}: {
  wire: RawWireRecord;
  operationsCount?: number;
  redirectOnChange?: boolean;
}) {
  const { l } = useLocale();
  const { pushToast } = useToast();
  const router = useRouter();

  const [editOpen, setEditOpen] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [isSaving, startSaveTransition] = useTransition();
  const [isDeleting, startDeleteTransition] = useTransition();

  useEffect(() => {
    if (!editOpen) return;
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") setEditOpen(false);
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [editOpen]);

  function handleSave(formData: FormData) {
    setErrorMsg(null);
    startSaveTransition(async () => {
      const res = await updateWireAction(null, formData);
      pushToast(res.message, res.ok ? "success" : "error");
      if (res.ok) {
        setEditOpen(false);
        if (redirectOnChange && res.serial && res.serial !== wire.serial) {
          router.replace(`/dashboard/wires/${encodeURIComponent(res.serial)}`);
        } else {
          router.refresh();
        }
      } else {
        setErrorMsg(res.message);
      }
    });
  }

  function handleDelete() {
    startDeleteTransition(async () => {
      const res = await deleteWireAction(wire.id);
      pushToast(res.message, res.ok ? "success" : "error");
      if (res.ok) {
        setConfirmDelete(false);
        if (redirectOnChange) {
          router.push("/dashboard/wires");
        }
        router.refresh();
      } else {
        setConfirmDelete(false);
      }
    });
  }

  return (
    <>
      <div className="inline-flex flex-wrap items-center gap-1.5 justify-end font-sans">
        <button
          type="button"
          onClick={() => {
            setConfirmDelete(false);
            setErrorMsg(null);
            setEditOpen(true);
          }}
          className="px-2 py-1 rounded bg-surface-container-high border border-outline-variant text-[11px] text-on-surface hover:border-secondary hover:text-secondary cursor-pointer inline-flex items-center gap-1"
        >
          <span className="material-symbols-outlined text-[13px]">edit</span>
          {l("Edit", "تعديل")}
        </button>

        {confirmDelete ? (
          <div className="inline-flex items-center gap-1">
            <button
              type="button"
              disabled={isDeleting}
              onClick={handleDelete}
              className="px-2 py-1 rounded bg-error text-on-error text-[11px] font-bold hover:opacity-90 cursor-pointer disabled:opacity-50"
            >
              {isDeleting
                ? l("Deleting...", "جارٍ الحذف...")
                : l("Confirm", "تأكيد الحذف")}
            </button>
            <button
              type="button"
              onClick={() => setConfirmDelete(false)}
              className="px-2 py-1 rounded bg-surface-container-high border border-outline-variant text-[11px] text-outline hover:text-on-surface cursor-pointer"
            >
              {l("Cancel", "إلغاء")}
            </button>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => setConfirmDelete(true)}
            title={
              operationsCount > 0
                ? l(
                    `Linked to ${operationsCount} operation(s) — retire instead of deleting`,
                    `مرتبط بعدد ${operationsCount} عملية — يُفضل إحالته للتقاعد بدلاً من الحذف`
                  )
                : l("Delete wire", "حذف السلك")
            }
            className="px-2 py-1 rounded bg-error/10 border border-error/30 text-[11px] text-error hover:bg-error/20 cursor-pointer inline-flex items-center gap-1"
          >
            <span className="material-symbols-outlined text-[13px]">delete</span>
            {l("Delete", "حذف")}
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
          <div className="w-full max-w-lg rounded-xl bg-surface-container border border-outline-variant shadow-2xl p-5 space-y-4">
            <div className="flex items-center justify-between gap-2 pb-2 border-b border-outline-variant/50">
              <div className="flex items-center gap-2">
                <span className="material-symbols-outlined text-secondary text-[20px]">
                  cable
                </span>
                <div>
                  <h3 className="font-headline-sm text-body-lg font-semibold text-on-surface">
                    {l("Edit Diamond Wire", "تعديل بيانات السلك الماسي")}
                  </h3>
                  <p className="font-mono text-[11px] text-outline" dir="ltr">
                    {wire.serial}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setEditOpen(false)}
                className="p-1 rounded-lg hover:bg-surface-container-high text-outline hover:text-on-surface cursor-pointer"
              >
                <span className="material-symbols-outlined text-[18px]">
                  close
                </span>
              </button>
            </div>

            {errorMsg && (
              <div className="px-3 py-2 rounded-lg bg-error-container/50 border border-error/50 text-error text-xs font-sans">
                {errorMsg}
              </div>
            )}

            <form action={handleSave} className="space-y-3 font-mono text-xs">
              <input type="hidden" name="id" value={wire.id} />

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="sm:col-span-2">
                  <label className="block text-[10px] font-sans uppercase text-outline mb-1">
                    {l("Wire Serial *", "رقم السلك التسلسلي *")}
                  </label>
                  <input
                    type="text"
                    name="serial"
                    required
                    defaultValue={wire.serial}
                    dir="ltr"
                    className="w-full h-9 px-2.5 rounded-lg bg-surface-container-lowest border border-outline-variant text-on-surface uppercase"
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
                    defaultValue={wire.initial_length_m ?? ""}
                    placeholder="12500"
                    className="w-full h-9 px-2.5 rounded-lg bg-surface-container-lowest border border-outline-variant text-on-surface"
                  />
                </div>

                <div>
                  <label className="block text-[10px] font-sans uppercase text-outline mb-1">
                    {l("Lifecycle Status", "حالة دورة الحياة")}
                  </label>
                  <select
                    name="status"
                    defaultValue={wire.status}
                    className="w-full h-9 px-2.5 rounded-lg bg-surface-container-lowest border border-outline-variant text-on-surface font-sans"
                  >
                    <option value="active">{l("Active", "نشط")}</option>
                    <option value="warning">
                      {l("Inspection / Warning", "فحص / تحذير")}
                    </option>
                    <option value="retired">{l("Retired", "متقاعد")}</option>
                  </select>
                </div>

                <div>
                  <label className="block text-[10px] font-sans uppercase text-outline mb-1">
                    {l("Initial Bead Ø (mm) *", "قطر الخرز الجديد Ø (mm) *")}
                  </label>
                  <input
                    type="number"
                    step="0.05"
                    name="beadInitialMm"
                    required
                    defaultValue={wire.bead_diameter_initial_mm}
                    className="w-full h-9 px-2.5 rounded-lg bg-surface-container-lowest border border-outline-variant text-on-surface"
                  />
                </div>

                <div>
                  <label className="block text-[10px] font-sans uppercase text-outline mb-1">
                    {l("Min Retire Ø (mm) *", "حد الإحالة للتقاعد Ø (mm) *")}
                  </label>
                  <input
                    type="number"
                    step="0.05"
                    name="beadMinMm"
                    required
                    defaultValue={wire.bead_diameter_min_mm}
                    className="w-full h-9 px-2.5 rounded-lg bg-surface-container-lowest border border-outline-variant text-on-surface"
                  />
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-outline-variant/40 font-sans">
                <button
                  type="button"
                  onClick={() => setEditOpen(false)}
                  className="px-3.5 py-1.5 rounded-lg bg-surface-container-high border border-outline-variant text-xs text-on-surface hover:border-outline cursor-pointer"
                >
                  {l("Cancel", "إلغاء")}
                </button>
                <button
                  type="submit"
                  disabled={isSaving}
                  className="px-4 py-1.5 rounded-lg bg-secondary text-on-secondary text-xs font-bold hover:bg-secondary-fixed disabled:opacity-50 cursor-pointer inline-flex items-center gap-1.5"
                >
                  <span className="material-symbols-outlined text-[15px]">
                    check
                  </span>
                  {isSaving
                    ? l("Saving...", "جارٍ الحفظ...")
                    : l("Save Changes", "حفظ التعديلات")}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </>
  );
}


export function MergeWiresPanel({ wires }: { wires: RawWireRecord[] }) {
  const { l } = useLocale();
  const { pushToast } = useToast();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [sourceId, setSourceId] = useState("");
  const [targetId, setTargetId] = useState("");
  const [confirmMerge, setConfirmMerge] = useState(false);
  const [isMerging, startMergeTransition] = useTransition();

  if (wires.length < 2) return null;

  function handleMerge() {
    startMergeTransition(async () => {
      const res = await mergeWiresAction(Number(sourceId), Number(targetId));
      pushToast(res.message, res.ok ? "success" : "error");
      if (res.ok) {
        setSourceId("");
        setTargetId("");
        setConfirmMerge(false);
        setOpen(false);
        router.refresh();
      } else {
        setConfirmMerge(false);
      }
    });
  }

  return (
    <div className="bg-surface-container rounded-xl p-3.5 border border-outline-variant/60 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="material-symbols-outlined text-[18px] text-warning">
            merge_type
          </span>
          <div>
            <h3 className="text-xs font-semibold text-on-surface">
              {l("Merge Duplicate Wire Serials", "دمج أرقام الأسلاك المكررة")}
            </h3>
            <p className="text-[11px] font-mono text-outline">
              {l(
                "Reassign all cutting operations and inventory links from a duplicate/typo wire serial into the canonical spool.",
                "نقل جميع عمليات النشر وروابط المخزون من رقم سلك مكرر إلى السلك الرئيسي وحذف المكرر."
              )}
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => {
            setOpen((v) => !v);
            setConfirmMerge(false);
          }}
          className="px-3 py-1 rounded-lg bg-warning/10 border border-warning/30 text-warning text-xs font-semibold hover:bg-warning/20 cursor-pointer inline-flex items-center gap-1"
        >
          <span className="material-symbols-outlined text-[15px]">
            {open ? "expand_less" : "merge_type"}
          </span>
          {open
            ? l("Close Merge Tool", "إغلاق أداة الدمج")
            : l("Merge Duplicates", "دمج المكرر")}
        </button>
      </div>

      {open && (
        <div className="bg-surface-container-low rounded-lg p-3 border border-outline-variant/50 grid grid-cols-1 sm:grid-cols-3 gap-2.5 items-end font-mono text-xs">
          <div>
            <label className="block text-[10px] font-sans uppercase text-outline mb-1">
              {l("Duplicate Wire (will be deleted)", "السلك المكرر (سيُحذف)")}
            </label>
            <select
              value={sourceId}
              onChange={(e) => {
                setSourceId(e.target.value);
                setConfirmMerge(false);
              }}
              className="w-full h-9 px-2.5 rounded bg-surface-container-lowest border border-outline-variant text-on-surface"
            >
              <option value="">{l("Select duplicate...", "اختر المكرر...")}</option>
              {wires.map((w) => (
                <option key={w.id} value={w.id}>
                  {w.serial}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-[10px] font-sans uppercase text-outline mb-1">
              {l("Target Wire (kept)", "السلك الرئيسي (سيبقى)")}
            </label>
            <select
              value={targetId}
              onChange={(e) => {
                setTargetId(e.target.value);
                setConfirmMerge(false);
              }}
              className="w-full h-9 px-2.5 rounded bg-surface-container-lowest border border-outline-variant text-on-surface"
            >
              <option value="">{l("Select target...", "اختر الرئيسي...")}</option>
              {wires
                .filter((w) => String(w.id) !== sourceId)
                .map((w) => (
                  <option key={w.id} value={w.id}>
                    {w.serial}
                  </option>
                ))}
            </select>
          </div>
          <div className="flex items-center gap-2 font-sans">
            {confirmMerge ? (
              <>
                <button
                  type="button"
                  disabled={isMerging}
                  onClick={handleMerge}
                  className="flex-1 h-9 px-3 rounded bg-warning text-black font-bold text-[11px] hover:opacity-90 cursor-pointer disabled:opacity-50"
                >
                  {isMerging
                    ? l("Merging...", "جارٍ الدمج...")
                    : l("Confirm Merge", "تأكيد الدمج")}
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmMerge(false)}
                  className="h-9 px-2.5 rounded bg-surface-container-high border border-outline-variant text-outline cursor-pointer"
                >
                  {l("Cancel", "إلغاء")}
                </button>
              </>
            ) : (
              <button
                type="button"
                disabled={!sourceId || !targetId || sourceId === targetId}
                onClick={() => setConfirmMerge(true)}
                className="w-full h-9 px-4 rounded bg-warning/15 border border-warning/40 text-warning font-bold uppercase text-[11px] hover:bg-warning/25 cursor-pointer disabled:opacity-40"
              >
                {l("Merge Wire", "دمج السلك")}
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
