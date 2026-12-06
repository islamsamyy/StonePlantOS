"use client";

import { useActionState, useEffect, useRef, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useLocale } from "@/app/components/LocaleProvider";
import { useToast } from "@/app/components/ToastProvider";
import type {
  OperatorDirectoryRow,
  WorkShiftConfig,
} from "@/lib/operator-shifts";
import {
  deleteOperatorDirectoryAction,
  mergeOperatorsAction,
  toggleOperatorActiveAction,
  upsertOperatorDirectoryAction,
  type OperatorActionResult,
} from "../operator-log/actions";

interface OperatorsDirectoryPanelProps {
  directory: OperatorDirectoryRow[];
  workShifts: WorkShiftConfig[];
  canManage: boolean;
}

export function OperatorsDirectoryPanel({
  directory,
  workShifts,
  canManage,
}: OperatorsDirectoryPanelProps) {
  const { l } = useLocale();
  const { pushToast } = useToast();
  const router = useRouter();

  const shiftByCode = new Map(workShifts.map((s) => [s.code, s]));

  // Add operator form state
  const addFormRef = useRef<HTMLFormElement>(null);
  const [addState, addFormAction, isAdding] = useActionState(
    upsertOperatorDirectoryAction,
    null
  );
  const prevAddRef = useRef<OperatorActionResult | null>(null);

  useEffect(() => {
    if (!addState || addState === prevAddRef.current) return;
    prevAddRef.current = addState;
    pushToast(addState.message, addState.ok ? "success" : "error");
    if (addState.ok) {
      addFormRef.current?.reset();
      router.refresh();
    }
  }, [addState, pushToast, router]);

  // Inline edit state
  const [editingId, setEditingId] = useState<number | null>(null);
  const [isEditing, startEditTransition] = useTransition();

  function handleEditSubmit(formData: FormData) {
    startEditTransition(async () => {
      const res = await upsertOperatorDirectoryAction(null, formData);
      pushToast(res.message, res.ok ? "success" : "error");
      if (res.ok) {
        setEditingId(null);
        router.refresh();
      }
    });
  }

  // Inline delete confirmation state
  const [confirmDeleteId, setConfirmDeleteId] = useState<number | null>(null);
  const [isDeleting, startDeleteTransition] = useTransition();

  // Merge duplicate operators state
  const [mergeOpen, setMergeOpen] = useState(false);
  const [mergeSourceId, setMergeSourceId] = useState("");
  const [mergeTargetId, setMergeTargetId] = useState("");
  const [confirmMerge, setConfirmMerge] = useState(false);
  const [isMerging, startMergeTransition] = useTransition();

  function handleConfirmMerge() {
    startMergeTransition(async () => {
      const res = await mergeOperatorsAction(
        Number(mergeSourceId),
        Number(mergeTargetId)
      );
      pushToast(res.message, res.ok ? "success" : "error");
      if (res.ok) {
        setMergeSourceId("");
        setMergeTargetId("");
        setConfirmMerge(false);
        setMergeOpen(false);
        router.refresh();
      } else {
        setConfirmMerge(false);
      }
    });
  }

  function handleConfirmDelete(id: number) {
    startDeleteTransition(async () => {
      const res = await deleteOperatorDirectoryAction(id);
      pushToast(res.message, res.ok ? "success" : "error");
      if (res.ok) {
        setConfirmDeleteId(null);
        router.refresh();
      }
    });
  }

  return (
    <div className="bg-surface-container rounded-xl p-space-md border border-outline-variant/60 space-y-space-md">
      <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-outline-variant/40">
        <div>
          <h2 className="font-headline-sm text-headline-sm text-on-surface font-semibold">
            {l("Operators Directory", "دليل العمال والمشغلين")}
          </h2>
          <p className="font-mono text-[11px] text-outline">
            {l(
              "Registered machine operators available in the Operator Shift Log form. Click any operator to view their operations.",
              "مشغلو الماكينات المسجلون والمتاحون في نموذج سجل الورديات. اضغط على أي مشغل لعرض جميع عملياته."
            )}
          </p>
        </div>
        {canManage && directory.filter((d) => d.id !== undefined).length >= 2 && (
          <button
            type="button"
            onClick={() => {
              setMergeOpen((v) => !v);
              setConfirmMerge(false);
            }}
            className="px-3 py-1 rounded-lg bg-warning/10 border border-warning/30 text-warning text-xs font-semibold hover:bg-warning/20 cursor-pointer inline-flex items-center gap-1"
          >
            <span className="material-symbols-outlined text-[15px]">
              merge_type
            </span>
            {mergeOpen
              ? l("Close Merge Tool", "إغلاق الدمج")
              : l("Merge Duplicates", "دمج المكرر")}
          </button>
        )}
      </div>

      {canManage && mergeOpen && (
        <div className="bg-warning/5 rounded-lg p-3 border border-warning/30 space-y-2.5 text-xs">
          <div className="font-sans text-outline text-[11px]">
            {l(
              "Combine duplicate or misspelled operator names (e.g. Wand 2nd → Wang 2nd). All operations and shift logs move to the target operator.",
              "دمج أسماء المشغلين المكررة أو ذات الأخطاء الإملائية (مثال: Wand 2nd ← Wang 2nd). سيتم نقل جميع العمليات والورديات للمشغل الرئيسي."
            )}
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 items-end">
            <div>
              <label className="block text-[10px] uppercase text-outline mb-1">
                {l("Duplicate Operator (will be deleted)", "المشغل المكرر (سيُحذف)")}
              </label>
              <select
                value={mergeSourceId}
                onChange={(e) => {
                  setMergeSourceId(e.target.value);
                  setConfirmMerge(false);
                }}
                className="w-full h-9 px-2.5 rounded bg-surface-container-lowest border border-outline-variant text-on-surface"
              >
                <option value="">{l("Select duplicate...", "اختر المكرر...")}</option>
                {directory
                  .filter((d) => d.id !== undefined)
                  .map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.name}
                    </option>
                  ))}
              </select>
            </div>
            <div>
              <label className="block text-[10px] uppercase text-outline mb-1">
                {l("Target Operator (kept)", "المشغل الرئيسي (سيبقى)")}
              </label>
              <select
                value={mergeTargetId}
                onChange={(e) => {
                  setMergeTargetId(e.target.value);
                  setConfirmMerge(false);
                }}
                className="w-full h-9 px-2.5 rounded bg-surface-container-lowest border border-outline-variant text-on-surface"
              >
                <option value="">{l("Select target...", "اختر الرئيسي...")}</option>
                {directory
                  .filter(
                    (d) =>
                      d.id !== undefined && String(d.id) !== mergeSourceId
                  )
                  .map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.name}
                    </option>
                  ))}
              </select>
            </div>
            <div className="flex items-center gap-2">
              {confirmMerge ? (
                <>
                  <button
                    type="button"
                    disabled={isMerging}
                    onClick={handleConfirmMerge}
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
                  disabled={
                    !mergeSourceId ||
                    !mergeTargetId ||
                    mergeSourceId === mergeTargetId
                  }
                  onClick={() => setConfirmMerge(true)}
                  className="w-full h-9 px-4 rounded bg-warning/15 border border-warning/40 text-warning font-bold uppercase text-[11px] hover:bg-warning/25 cursor-pointer disabled:opacity-40"
                >
                  {l("Merge Operator", "دمج المشغل")}
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {canManage && (
        <form
          ref={addFormRef}
          action={addFormAction}
          className="bg-surface-container-low rounded-lg p-3 border border-outline-variant/50 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-2.5 items-end font-mono text-xs"
        >
          <div>
            <label className="block text-[10px] font-sans uppercase text-outline mb-1">
              {l("Operator Name *", "اسم المشغل *")}
            </label>
            <input
              type="text"
              name="name"
              required
              placeholder={l("e.g. Song / Ahmed", "مثال: أحمد / سونج")}
              className="w-full h-9 px-2.5 rounded bg-surface-container-lowest border border-outline-variant text-on-surface font-sans"
            />
          </div>
          <div>
            <label className="block text-[10px] font-sans uppercase text-outline mb-1">
              {l("Usual Shift (Optional)", "الوردية المعتادة (اختياري)")}
            </label>
            <select
              name="default_shift_code"
              defaultValue=""
              className="w-full h-9 px-2 rounded bg-surface-container-lowest border border-outline-variant text-on-surface font-sans"
            >
              <option value="">{l("Flexible / Rotating", "مرن / متغير")}</option>
              {workShifts.map((sh) => (
                <option key={sh.code} value={sh.code}>
                  {sh.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-[10px] font-sans uppercase text-outline mb-1">
              {l("Employee Code", "كود الموظف")}
            </label>
            <input
              type="text"
              name="employee_code"
              placeholder="OP-01"
              className="w-full h-9 px-2.5 rounded bg-surface-container-lowest border border-outline-variant text-on-surface"
            />
          </div>
          <div>
            <label className="block text-[10px] font-sans uppercase text-outline mb-1">
              {l("Phone", "الهاتف")}
            </label>
            <input
              type="text"
              name="phone"
              placeholder="010..."
              className="w-full h-9 px-2.5 rounded bg-surface-container-lowest border border-outline-variant text-on-surface"
            />
          </div>
          <div>
            <label className="block text-[10px] font-sans uppercase text-outline mb-1">
              {l("Notes", "ملاحظات")}
            </label>
            <input
              type="text"
              name="notes"
              placeholder={l("Optional note", "ملاحظة اختيارية")}
              className="w-full h-9 px-2.5 rounded bg-surface-container-lowest border border-outline-variant text-on-surface font-sans"
            />
          </div>
          <button
            type="submit"
            disabled={isAdding}
            className="h-9 px-4 rounded bg-secondary text-on-secondary font-bold uppercase text-[11px] hover:bg-secondary-fixed transition-colors cursor-pointer disabled:opacity-50"
          >
            {isAdding
              ? l("Adding...", "جارٍ الإضافة...")
              : l("+ Add Operator", "+ إضافة مشغل")}
          </button>
        </form>
      )}

      {directory.length > 0 && (
        <div className="overflow-x-auto rounded-lg bg-surface-container-lowest">
          <table className="w-full text-start border-collapse text-body-sm">
            <thead>
              <tr className="bg-surface-container-low text-outline font-label-sm text-[10px] uppercase tracking-wider h-9">
                <th className="px-3 py-2 text-start">{l("Operator", "المشغل")}</th>
                <th className="px-3 py-2 text-start">
                  {l("Usual Shift", "الوردية المعتادة")}
                </th>
                <th className="px-3 py-2 text-start">{l("Code", "الكود")}</th>
                <th className="px-3 py-2 text-start">{l("Phone", "الهاتف")}</th>
                <th className="px-3 py-2 text-start">{l("Notes", "ملاحظات")}</th>
                <th className="px-3 py-2 text-start">{l("Status", "الحالة")}</th>
                <th className="px-3 py-2 text-end">{l("Actions", "إجراءات")}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-surface-container-high/40 font-mono text-[12px]">
              {directory.map((op) => {
                const sh = op.default_shift_code
                  ? shiftByCode.get(op.default_shift_code)
                  : null;
                const isRowEditing = op.id !== undefined && editingId === op.id;
                const isRowConfirmingDelete =
                  op.id !== undefined && confirmDeleteId === op.id;
                const operatorHref = `/dashboard/operators/${encodeURIComponent(op.name)}`;

                if (isRowEditing && op.id !== undefined) {
                  const formId = `edit-op-form-${op.id}`;
                  return (
                    <tr
                      key={op.id}
                      className="bg-secondary/5 border-y border-secondary/30"
                    >
                      <td className="px-3 py-2">
                        <form id={formId} action={handleEditSubmit}>
                          <input type="hidden" name="id" value={op.id} />
                        </form>
                        <input
                          form={formId}
                          type="text"
                          name="name"
                          required
                          defaultValue={op.name}
                          className="w-full min-w-[120px] h-8 px-2 rounded bg-surface-container-lowest border border-secondary/60 text-on-surface font-sans text-xs"
                        />
                      </td>
                      <td className="px-3 py-2">
                        <select
                          form={formId}
                          name="default_shift_code"
                          defaultValue={op.default_shift_code ?? ""}
                          className="w-full min-w-[120px] h-8 px-2 rounded bg-surface-container-lowest border border-outline-variant text-on-surface font-sans text-xs"
                        >
                          <option value="">
                            {l("Flexible / Rotating", "مرن / متغير")}
                          </option>
                          {workShifts.map((s) => (
                            <option key={s.code} value={s.code}>
                              {s.name}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td className="px-3 py-2">
                        <input
                          form={formId}
                          type="text"
                          name="employee_code"
                          defaultValue={op.employee_code ?? ""}
                          placeholder="OP-01"
                          className="w-full min-w-[80px] h-8 px-2 rounded bg-surface-container-lowest border border-outline-variant text-on-surface text-xs"
                        />
                      </td>
                      <td className="px-3 py-2">
                        <input
                          form={formId}
                          type="text"
                          name="phone"
                          defaultValue={op.phone ?? ""}
                          placeholder="010..."
                          className="w-full min-w-[100px] h-8 px-2 rounded bg-surface-container-lowest border border-outline-variant text-on-surface text-xs"
                        />
                      </td>
                      <td className="px-3 py-2">
                        <input
                          form={formId}
                          type="text"
                          name="notes"
                          defaultValue={op.notes ?? ""}
                          placeholder={l("Optional note", "ملاحظة")}
                          className="w-full min-w-[120px] h-8 px-2 rounded bg-surface-container-lowest border border-outline-variant text-on-surface font-sans text-xs"
                        />
                      </td>
                      <td className="px-3 py-2 text-start font-sans">
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${
                            op.is_active !== false
                              ? "bg-tertiary/15 text-tertiary"
                              : "bg-outline/20 text-outline"
                          }`}
                        >
                          {op.is_active !== false
                            ? l("Active", "نشط")
                            : l("Inactive", "غير نشط")}
                        </span>
                      </td>
                      <td className="px-3 py-2 text-end">
                        <div className="inline-flex items-center gap-1.5 justify-end font-sans">
                          <button
                            form={formId}
                            type="submit"
                            disabled={isEditing}
                            className="px-2.5 py-1 rounded bg-secondary text-on-secondary text-[11px] font-semibold hover:bg-secondary-fixed cursor-pointer disabled:opacity-50 inline-flex items-center gap-1"
                          >
                            <span className="material-symbols-outlined text-[13px]">
                              check
                            </span>
                            {isEditing
                              ? l("Saving...", "حفظ...")
                              : l("Save", "حفظ")}
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditingId(null)}
                            className="px-2 py-1 rounded bg-surface-container-high border border-outline-variant text-[11px] text-on-surface hover:border-outline cursor-pointer"
                          >
                            {l("Cancel", "إلغاء")}
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                }

                return (
                  <tr
                    key={op.id ?? op.name}
                    className="hover:bg-surface-container-high/40 transition-colors"
                  >
                    <td className="px-3 py-2 font-sans font-semibold text-on-surface text-start">
                      <Link
                        href={operatorHref}
                        className="inline-flex items-center gap-1.5 text-on-surface hover:text-secondary transition-colors group"
                      >
                        <span>{op.name}</span>
                        <span className="material-symbols-outlined text-[14px] text-outline group-hover:text-secondary transition-colors">
                          open_in_new
                        </span>
                      </Link>
                    </td>
                    <td className="px-3 py-2 text-[11px] text-start font-sans">
                      {sh ? (
                        <span className="px-2 py-0.5 rounded-full bg-secondary/15 text-secondary font-semibold">
                          {sh.name}
                        </span>
                      ) : (
                        <span className="text-outline">
                          {l("Flexible", "مرن / متغير")}
                        </span>
                      )}
                    </td>
                    <td className="px-3 py-2 text-outline text-start">
                      {op.employee_code || "—"}
                    </td>
                    <td className="px-3 py-2 text-outline text-start">
                      <span dir="ltr">{op.phone || "—"}</span>
                    </td>
                    <td className="px-3 py-2 text-outline text-start font-sans max-w-[180px] truncate">
                      {op.notes || "—"}
                    </td>
                    <td className="px-3 py-2 text-start font-sans">
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${
                          op.is_active !== false
                            ? "bg-tertiary/15 text-tertiary"
                            : "bg-outline/20 text-outline"
                        }`}
                      >
                        {op.is_active !== false
                          ? l("Active", "نشط")
                          : l("Inactive", "غير نشط")}
                      </span>
                    </td>
                    <td className="px-3 py-2 text-end">
                      <div className="inline-flex flex-wrap items-center gap-1.5 justify-end font-sans">
                        <Link
                          href={operatorHref}
                          className="px-2 py-0.5 rounded bg-secondary/10 border border-secondary/30 text-[10px] text-secondary hover:bg-secondary/20 font-semibold inline-flex items-center gap-1"
                        >
                          <span className="material-symbols-outlined text-[13px]">
                            precision_manufacturing
                          </span>
                          {l("Operations", "العمليات")}
                        </Link>

                        {canManage && op.id !== undefined && (
                          <>
                            <button
                              type="button"
                              onClick={() => {
                                setConfirmDeleteId(null);
                                setEditingId(op.id!);
                              }}
                              className="px-2 py-0.5 rounded bg-surface-container-high border border-outline-variant text-[10px] text-on-surface hover:border-secondary hover:text-secondary cursor-pointer inline-flex items-center gap-1"
                            >
                              <span className="material-symbols-outlined text-[13px]">
                                edit
                              </span>
                              {l("Edit", "تعديل")}
                            </button>

                            <form
                              action={toggleOperatorActiveAction}
                              className="inline"
                            >
                              <input type="hidden" name="id" value={op.id} />
                              <input
                                type="hidden"
                                name="is_active"
                                value={op.is_active !== false ? "false" : "true"}
                              />
                              <button
                                type="submit"
                                className="px-2 py-0.5 rounded bg-surface-container-high border border-outline-variant text-[10px] text-on-surface hover:border-secondary cursor-pointer"
                              >
                                {op.is_active !== false
                                  ? l("Deactivate", "تعطيل")
                                  : l("Activate", "تفعيل")}
                              </button>
                            </form>

                            {isRowConfirmingDelete ? (
                              <div className="inline-flex items-center gap-1">
                                <button
                                  type="button"
                                  disabled={isDeleting}
                                  onClick={() => handleConfirmDelete(op.id!)}
                                  className="px-2 py-0.5 rounded bg-error text-on-error text-[10px] font-bold hover:opacity-90 cursor-pointer disabled:opacity-50"
                                >
                                  {isDeleting
                                    ? l("Deleting...", "جارٍ الحذف...")
                                    : l("Confirm", "تأكيد الحذف")}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteId(null)}
                                  className="px-1.5 py-0.5 rounded bg-surface-container-high border border-outline-variant text-[10px] text-outline hover:text-on-surface cursor-pointer"
                                >
                                  {l("Cancel", "إلغاء")}
                                </button>
                              </div>
                            ) : (
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingId(null);
                                  setConfirmDeleteId(op.id!);
                                }}
                                className="px-2 py-0.5 rounded bg-error/10 border border-error/30 text-[10px] text-error hover:bg-error/20 cursor-pointer inline-flex items-center gap-1"
                              >
                                <span className="material-symbols-outlined text-[13px]">
                                  delete
                                </span>
                                {l("Delete", "حذف")}
                              </button>
                            )}
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

interface OperatorProfileEditorProps {
  operator: OperatorDirectoryRow & { id: number };
  workShifts: WorkShiftConfig[];
}

export function OperatorProfileEditor({
  operator,
  workShifts,
}: OperatorProfileEditorProps) {
  const { l } = useLocale();
  const { pushToast } = useToast();
  const router = useRouter();

  const [isOpen, setIsOpen] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [isSaving, startSaveTransition] = useTransition();
  const [isDeleting, startDeleteTransition] = useTransition();

  function handleProfileEditSubmit(formData: FormData) {
    startSaveTransition(async () => {
      const res = await upsertOperatorDirectoryAction(null, formData);
      pushToast(res.message, res.ok ? "success" : "error");
      if (res.ok) {
        setIsOpen(false);
        if (res.operatorName && res.operatorName !== operator.name) {
          router.replace(
            `/dashboard/operators/${encodeURIComponent(res.operatorName)}`
          );
        } else {
          router.refresh();
        }
      }
    });
  }

  function handleDelete() {
    startDeleteTransition(async () => {
      const res = await deleteOperatorDirectoryAction(operator.id);
      pushToast(res.message, res.ok ? "success" : "error");
      if (res.ok) {
        router.push("/dashboard/operators");
        router.refresh();
      }
    });
  }

  return (
    <div className="bg-surface-container rounded-xl p-space-md border border-outline-variant/60 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="material-symbols-outlined text-[18px] text-secondary">
            manage_accounts
          </span>
          <h2 className="font-headline-sm text-body-md text-on-surface font-semibold">
            {l("Manage Operator Profile", "إدارة بيانات المشغل")}
          </h2>
        </div>

        <div className="flex flex-wrap items-center gap-2 font-sans">
          <button
            type="button"
            onClick={() => {
              setConfirmDelete(false);
              setIsOpen((prev) => !prev);
            }}
            className="px-3 py-1.5 rounded-lg bg-surface-container-high border border-outline-variant text-xs text-on-surface hover:border-secondary hover:text-secondary cursor-pointer inline-flex items-center gap-1.5"
          >
            <span className="material-symbols-outlined text-[15px]">
              {isOpen ? "close" : "edit"}
            </span>
            {isOpen ? l("Close Editor", "إغلاق التعديل") : l("Edit Operator", "تعديل المشغل")}
          </button>

          <form action={toggleOperatorActiveAction} className="inline">
            <input type="hidden" name="id" value={operator.id} />
            <input
              type="hidden"
              name="is_active"
              value={operator.is_active !== false ? "false" : "true"}
            />
            <button
              type="submit"
              className="px-3 py-1.5 rounded-lg bg-surface-container-high border border-outline-variant text-xs text-on-surface hover:border-secondary cursor-pointer"
            >
              {operator.is_active !== false
                ? l("Deactivate", "تعطيل")
                : l("Activate", "تفعيل")}
            </button>
          </form>

          {confirmDelete ? (
            <div className="inline-flex items-center gap-1.5">
              <button
                type="button"
                disabled={isDeleting}
                onClick={handleDelete}
                className="px-3 py-1.5 rounded-lg bg-error text-on-error text-xs font-bold hover:opacity-90 cursor-pointer disabled:opacity-50"
              >
                {isDeleting
                  ? l("Deleting...", "جارٍ الحذف...")
                  : l("Confirm Delete", "تأكيد الحذف")}
              </button>
              <button
                type="button"
                onClick={() => setConfirmDelete(false)}
                className="px-2.5 py-1.5 rounded-lg bg-surface-container-high border border-outline-variant text-xs text-outline hover:text-on-surface cursor-pointer"
              >
                {l("Cancel", "إلغاء")}
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => {
                setIsOpen(false);
                setConfirmDelete(true);
              }}
              className="px-3 py-1.5 rounded-lg bg-error/10 border border-error/30 text-xs text-error hover:bg-error/20 cursor-pointer inline-flex items-center gap-1.5"
            >
              <span className="material-symbols-outlined text-[15px]">delete</span>
              {l("Delete Operator", "حذف المشغل")}
            </button>
          )}
        </div>
      </div>

      {isOpen && (
        <form
          action={handleProfileEditSubmit}
          className="bg-surface-container-low rounded-lg p-3 border border-outline-variant/50 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-2.5 items-end font-mono text-xs"
        >
          <input type="hidden" name="id" value={operator.id} />
          <div>
            <label className="block text-[10px] font-sans uppercase text-outline mb-1">
              {l("Operator Name *", "اسم المشغل *")}
            </label>
            <input
              type="text"
              name="name"
              required
              defaultValue={operator.name}
              className="w-full h-9 px-2.5 rounded bg-surface-container-lowest border border-outline-variant text-on-surface font-sans"
            />
          </div>
          <div>
            <label className="block text-[10px] font-sans uppercase text-outline mb-1">
              {l("Usual Shift", "الوردية المعتادة")}
            </label>
            <select
              name="default_shift_code"
              defaultValue={operator.default_shift_code ?? ""}
              className="w-full h-9 px-2 rounded bg-surface-container-lowest border border-outline-variant text-on-surface font-sans"
            >
              <option value="">{l("Flexible / Rotating", "مرن / متغير")}</option>
              {workShifts.map((sh) => (
                <option key={sh.code} value={sh.code}>
                  {sh.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-[10px] font-sans uppercase text-outline mb-1">
              {l("Employee Code", "كود الموظف")}
            </label>
            <input
              type="text"
              name="employee_code"
              defaultValue={operator.employee_code ?? ""}
              className="w-full h-9 px-2.5 rounded bg-surface-container-lowest border border-outline-variant text-on-surface"
            />
          </div>
          <div>
            <label className="block text-[10px] font-sans uppercase text-outline mb-1">
              {l("Phone", "الهاتف")}
            </label>
            <input
              type="text"
              name="phone"
              defaultValue={operator.phone ?? ""}
              className="w-full h-9 px-2.5 rounded bg-surface-container-lowest border border-outline-variant text-on-surface"
            />
          </div>
          <div>
            <label className="block text-[10px] font-sans uppercase text-outline mb-1">
              {l("Notes", "ملاحظات")}
            </label>
            <input
              type="text"
              name="notes"
              defaultValue={operator.notes ?? ""}
              className="w-full h-9 px-2.5 rounded bg-surface-container-lowest border border-outline-variant text-on-surface font-sans"
            />
          </div>
          <button
            type="submit"
            disabled={isSaving}
            className="h-9 px-4 rounded bg-secondary text-on-secondary font-bold uppercase text-[11px] hover:bg-secondary-fixed transition-colors cursor-pointer disabled:opacity-50"
          >
            {isSaving ? l("Saving...", "جارٍ الحفظ...") : l("Save Changes", "حفظ التعديلات")}
          </button>
        </form>
      )}
    </div>
  );
}
