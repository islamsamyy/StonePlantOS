"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useLocale } from "@/app/components/LocaleProvider";
import { useToast } from "@/app/components/ToastProvider";
import {
  addStoneAliasResultAction,
  createStoneResultAction,
  deleteStoneAction,
  mergeStonesAction,
  updateStoneAction,
} from "./actions";

export interface RawStoneRecord {
  id: number;
  name: string;
  aliases: string[] | null;
  hardness: number | null;
}

export function StoneManagementForms({
  stones,
}: {
  stones: RawStoneRecord[];
}) {
  const { l } = useLocale();
  const { pushToast } = useToast();
  const router = useRouter();

  const aliasFormRef = useRef<HTMLFormElement>(null);
  const createFormRef = useRef<HTMLFormElement>(null);
  const [isAliasing, startAliasTransition] = useTransition();
  const [isCreating, startCreateTransition] = useTransition();
  const [isMerging, startMergeTransition] = useTransition();

  const [mergeOpen, setMergeOpen] = useState(false);
  const [sourceId, setSourceId] = useState<string>("");
  const [targetId, setTargetId] = useState<string>("");
  const [confirmMerge, setConfirmMerge] = useState(false);

  function handleAddAlias(formData: FormData) {
    startAliasTransition(async () => {
      const res = await addStoneAliasResultAction(null, formData);
      pushToast(res.message, res.ok ? "success" : "error");
      if (res.ok) {
        aliasFormRef.current?.reset();
        router.refresh();
      }
    });
  }

  function handleCreateStone(formData: FormData) {
    startCreateTransition(async () => {
      const res = await createStoneResultAction(null, formData);
      pushToast(res.message, res.ok ? "success" : "error");
      if (res.ok) {
        createFormRef.current?.reset();
        router.refresh();
      }
    });
  }

  function handleMerge() {
    const src = Number(sourceId);
    const tgt = Number(targetId);
    startMergeTransition(async () => {
      const res = await mergeStonesAction(src, tgt);
      pushToast(res.message, res.ok ? "success" : "error");
      if (res.ok) {
        setSourceId("");
        setTargetId("");
        setConfirmMerge(false);
        setMergeOpen(false);
        router.refresh();
      } else {
        setConfirmMerge(false);
      }
    });
  }

  const sourceStone = stones.find((s) => String(s.id) === sourceId);
  const targetStone = stones.find((s) => String(s.id) === targetId);

  return (
    <div className="space-y-space-md">
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-space-md">
        <form
          ref={aliasFormRef}
          action={handleAddAlias}
          className="bg-surface-container rounded-xl p-space-md border border-outline-variant/60 space-y-3"
        >
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-headline-sm text-headline-sm text-on-surface font-semibold">
              {l(
                "Add Alias / Update Hardness for Existing Stone",
                "إضافة مسمى بديل / تحديث صلابة حجر قائم"
              )}
            </h2>
            <span className="font-mono text-[10px] uppercase text-secondary bg-secondary/10 px-2 py-0.5 rounded">
              {l("Alias Normalizer", "موحد المسميات")}
            </span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-2 font-mono text-xs">
            <select
              name="stoneId"
              required
              className="sm:col-span-2 bg-surface-container-lowest border border-outline-variant rounded px-2.5 py-1.5 text-on-surface font-sans"
            >
              {stones.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name} (H:{s.hardness ?? "—"})
                </option>
              ))}
            </select>
            <input
              type="text"
              name="alias"
              required
              placeholder={l(
                "New spelling alias (e.g. volks)",
                "مسمى بديل جديد (مثل volks)"
              )}
              className="bg-surface-container-lowest border border-outline-variant rounded px-2.5 py-1.5 text-on-surface font-sans"
            />
            <div className="flex gap-1.5">
              <input
                type="number"
                name="hardness"
                min={1}
                max={10}
                placeholder="H (1-10)"
                className="w-20 bg-surface-container-lowest border border-outline-variant rounded px-2 py-1.5 text-on-surface"
              />
              <button
                type="submit"
                disabled={isAliasing}
                className="flex-1 bg-secondary text-on-secondary rounded px-3 py-1.5 font-semibold uppercase hover:bg-secondary-fixed transition-colors cursor-pointer disabled:opacity-50"
              >
                {isAliasing ? "..." : l("Save", "حفظ")}
              </button>
            </div>
          </div>
        </form>

        <form
          ref={createFormRef}
          action={handleCreateStone}
          className="bg-surface-container rounded-xl p-space-md border border-outline-variant/60 space-y-3"
        >
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-headline-sm text-headline-sm text-on-surface font-semibold">
              {l(
                "Register New Canonical Stone Variety",
                "تسجيل نوع حجر قياسي جديد"
              )}
            </h2>
            <span className="font-mono text-[10px] uppercase text-tertiary bg-tertiary/10 px-2 py-0.5 rounded">
              {l("Master Catalog", "الدليل الرئيسي")}
            </span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-2 font-mono text-xs">
            <input
              type="text"
              name="name"
              required
              placeholder={l("Canonical Stone Name", "الاسم القياسي للحجر")}
              className="bg-surface-container-lowest border border-outline-variant rounded px-2.5 py-1.5 text-on-surface font-sans"
            />
            <input
              type="text"
              name="aliases"
              placeholder={l(
                "Comma-separated aliases",
                "مسميات بديلة مفصولة بفاصلة"
              )}
              className="sm:col-span-2 bg-surface-container-lowest border border-outline-variant rounded px-2.5 py-1.5 text-on-surface font-sans"
            />
            <div className="flex gap-1.5">
              <input
                type="number"
                name="hardness"
                min={1}
                max={10}
                defaultValue={5}
                className="w-16 bg-surface-container-lowest border border-outline-variant rounded px-2 py-1.5 text-on-surface"
              />
              <button
                type="submit"
                disabled={isCreating}
                className="flex-1 bg-primary text-on-primary rounded px-3 py-1.5 font-semibold uppercase hover:bg-primary-fixed transition-colors cursor-pointer disabled:opacity-50"
              >
                {isCreating ? "..." : l("Create", "إنشاء")}
              </button>
            </div>
          </div>
        </form>
      </div>

      {/* Duplicate Stone Merge Bar */}
      {stones.length >= 2 && (
        <div className="bg-surface-container rounded-xl p-3.5 border border-outline-variant/60 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="material-symbols-outlined text-[18px] text-warning">
                merge_type
              </span>
              <div>
                <h3 className="text-xs font-semibold text-on-surface">
                  {l("Merge Duplicate Stones", "دمج أنواع الأحجار المكررة")}
                </h3>
                <p className="text-[11px] font-mono text-outline">
                  {l(
                    "Reassign all cut blocks, order lines, raw blocks, and aliases from a typo/duplicate stone into the canonical variety.",
                    "نقل جميع الكتل المنشورة وبنود الطلبات والبلوكات والمسميات البديلة من حجر مكرر إلى الحجر الرئيسي وحذف المكرر."
                  )}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => {
                setMergeOpen((v) => !v);
                setConfirmMerge(false);
              }}
              className="px-3 py-1 rounded-lg bg-warning/10 border border-warning/30 text-warning text-xs font-semibold hover:bg-warning/20 cursor-pointer inline-flex items-center gap-1"
            >
              <span className="material-symbols-outlined text-[15px]">
                {mergeOpen ? "expand_less" : "merge_type"}
              </span>
              {mergeOpen
                ? l("Close Merge Tool", "إغلاق أداة الدمج")
                : l("Open Merge Tool", "فتح أداة الدمج")}
            </button>
          </div>

          {mergeOpen && (
            <div className="bg-surface-container-low rounded-lg p-3 border border-outline-variant/50 grid grid-cols-1 sm:grid-cols-3 gap-2.5 items-end text-xs">
              <div>
                <label className="block text-[10px] uppercase text-outline mb-1">
                  {l("Duplicate Stone (will be deleted)", "الحجر المكرر (سيُحذف)")}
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
                  {stones.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[10px] uppercase text-outline mb-1">
                  {l("Target Canonical Stone (kept)", "الحجر الرئيسي (سيبقى)")}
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
                  {stones
                    .filter((s) => String(s.id) !== sourceId)
                    .map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name}
                      </option>
                    ))}
                </select>
              </div>
              <div className="flex items-center gap-2">
                {confirmMerge && sourceStone && targetStone ? (
                  <>
                    <button
                      type="button"
                      disabled={isMerging}
                      onClick={handleMerge}
                      className="flex-1 h-9 px-3 rounded bg-warning text-black font-bold text-[11px] hover:opacity-90 cursor-pointer disabled:opacity-50"
                    >
                      {isMerging
                        ? l("Merging...", "جارٍ الدمج...")
                        : l(
                            `Confirm: ${sourceStone.name} → ${targetStone.name}`,
                            `تأكيد: ${sourceStone.name} ← ${targetStone.name}`
                          )}
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmMerge(false)}
                      className="h-9 px-2.5 rounded bg-surface-container-high border border-outline-variant text-outline hover:text-on-surface cursor-pointer"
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
                    {l("Merge Stone", "دمج الحجر")}
                  </button>
                )}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

export function StoneRowActions({
  stone,
  operationsCount = 0,
  redirectOnDelete = false,
}: {
  stone: RawStoneRecord;
  operationsCount?: number;
  redirectOnDelete?: boolean;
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
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setEditOpen(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [editOpen]);

  function handleSave(formData: FormData) {
    setErrorMsg(null);
    startSaveTransition(async () => {
      const res = await updateStoneAction(null, formData);
      pushToast(res.message, res.ok ? "success" : "error");
      if (res.ok) {
        setEditOpen(false);
        router.refresh();
      } else {
        setErrorMsg(res.message);
      }
    });
  }

  function handleDelete() {
    startDeleteTransition(async () => {
      const res = await deleteStoneAction(stone.id);
      pushToast(res.message, res.ok ? "success" : "error");
      if (res.ok) {
        setConfirmDelete(false);
        if (redirectOnDelete) {
          router.push("/dashboard/stones");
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
          className="px-2 py-0.5 rounded bg-surface-container-high border border-outline-variant text-[10px] text-on-surface hover:border-secondary hover:text-secondary cursor-pointer inline-flex items-center gap-1"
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
              className="px-2 py-0.5 rounded bg-error text-on-error text-[10px] font-bold hover:opacity-90 cursor-pointer disabled:opacity-50"
            >
              {isDeleting ? l("Deleting...", "حذف...") : l("Confirm", "تأكيد")}
            </button>
            <button
              type="button"
              onClick={() => setConfirmDelete(false)}
              className="px-1.5 py-0.5 rounded bg-surface-container-high border border-outline-variant text-[10px] text-outline hover:text-on-surface cursor-pointer"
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
                    `Used in ${operationsCount} operation(s) — merge instead of deleting`,
                    `مرتبط بعدد ${operationsCount} عملية — استخدم الدمج بدلاً من الحذف`
                  )
                : l("Delete stone", "حذف الحجر")
            }
            className="px-2 py-0.5 rounded bg-error/10 border border-error/30 text-[10px] text-error hover:bg-error/20 cursor-pointer inline-flex items-center gap-1"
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
                  view_in_ar
                </span>
                <div>
                  <h3 className="font-headline-sm text-body-lg font-semibold text-on-surface">
                    {l("Edit Stone Variety", "تعديل بيانات نوع الحجر")}
                  </h3>
                  <p className="font-mono text-[11px] text-outline">
                    {stone.name}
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
              <input type="hidden" name="id" value={stone.id} />
              <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                <div className="sm:col-span-3">
                  <label className="block text-[10px] font-sans uppercase text-outline mb-1">
                    {l("Canonical Stone Name *", "الاسم القياسي للحجر *")}
                  </label>
                  <input
                    type="text"
                    name="name"
                    required
                    defaultValue={stone.name}
                    className="w-full h-9 px-2.5 rounded-lg bg-surface-container-lowest border border-outline-variant text-on-surface font-sans"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-sans uppercase text-outline mb-1">
                    {l("Hardness (1-10)", "الصلابة (1-10)")}
                  </label>
                  <input
                    type="number"
                    name="hardness"
                    min={1}
                    max={10}
                    defaultValue={stone.hardness ?? ""}
                    className="w-full h-9 px-2.5 rounded-lg bg-surface-container-lowest border border-outline-variant text-on-surface"
                  />
                </div>
                <div className="sm:col-span-4">
                  <label className="block text-[10px] font-sans uppercase text-outline mb-1">
                    {l(
                      "Aliases (comma-separated)",
                      "المسميات البديلة (مفصولة بفاصلة)"
                    )}
                  </label>
                  <input
                    type="text"
                    name="aliases"
                    defaultValue={(stone.aliases ?? []).join(", ")}
                    placeholder="galala, galala extra, جلالة"
                    className="w-full h-9 px-2.5 rounded-lg bg-surface-container-lowest border border-outline-variant text-on-surface font-sans"
                  />
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-outline-variant/40 font-sans">
                <button
                  type="button"
                  onClick={() => setEditOpen(false)}
                  className="px-3.5 py-1.5 rounded-lg bg-surface-container-high border border-outline-variant text-xs text-on-surface cursor-pointer"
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
