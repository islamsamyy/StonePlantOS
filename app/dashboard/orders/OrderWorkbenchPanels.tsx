"use client";

import { useActionState, useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useToast } from "@/app/components/ToastProvider";
import { useLocale } from "@/app/components/LocaleProvider";
import type { ActionResult } from "@/lib/platform-config";
import {
  addOrderLineAction,
  deleteCustomerAction,
  deleteOrderAction,
  deleteOrderLineAction,
  deleteQualityRecordAction,
  updateCustomerAction,
  updateOrderLineAction,
  updateOrderStatusAction,
  updateQualityRecordAction,
} from "./actions";

export interface CustomerRecord {
  id: number;
  code: string;
  name: string;
  contact_name: string | null;
  phone: string | null;
  email: string | null;
}

export interface OrderLineRecord {
  id: number;
  order_id: number;
  stone_id: number | null;
  stone_name: string;
  thickness_mm: number;
  required_area_m2: number;
  required_slabs: number | null;
  unit_price_per_m2: number;
}

export interface QualityRecordItem {
  id: number;
  operation_id: number;
  rejected_slabs: number;
  measured_min_mm: number | null;
  measured_max_mm: number | null;
  reject_cause: string | null;
  status: string;
}

function useOrderToast(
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

export function AddOrderLinePanel({
  orders,
  stones,
  defaultThicknessMm,
  defaultUnitPrice,
  currencySymbol,
}: {
  orders: Array<{ id: number; order_number: string; customerName: string }>;
  stones: Array<{ id: number; name: string }>;
  defaultThicknessMm: number;
  defaultUnitPrice: number;
  currencySymbol: string;
}) {
  const { state, formAction, isPending } = useOrderToast(addOrderLineAction);
  const { l } = useLocale();

  if (orders.length === 0) return null;

  return (
    <form
      action={formAction}
      className="bg-surface-container rounded-xl p-space-md border border-outline-variant/60 space-y-3 font-mono text-xs"
    >
      <div className="flex items-center justify-between flex-wrap gap-2">
        <div>
          <h2 className="font-headline-sm text-headline-sm text-on-surface font-semibold font-sans">
            {l("Add Additional Stone Line to Existing Order (Multi-Line ERP Order)", "إضافة بند حجر إضافي لطلب قائم")}
          </h2>
          <p className="text-[11px] text-outline">
            {l(
              "Attach multiple marble varieties, thicknesses, and unit prices under a single sales order",
              "أرفق عدة أنواع رخام وسماكات وأسعار وحدة ضمن طلب مبيعات واحد"
            )}
          </p>
        </div>
        <button
          type="submit"
          disabled={isPending}
          className="px-4 py-1.5 rounded-lg bg-secondary text-on-secondary font-bold uppercase hover:bg-secondary-fixed disabled:opacity-50 cursor-pointer"
        >
          {isPending ? l("Adding...", "جارٍ الإضافة...") : l("Add Line", "إضافة بند")}
        </button>
      </div>

      {state && !state.ok && (
        <div className="px-3 py-2 rounded-lg bg-error-container/50 border border-error/50 text-error">
          {state.message}
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-2.5">
        <div className="lg:col-span-2">
          <label className="block text-[10px] uppercase text-outline mb-1">
            {l("Target Order *", "الطلب المستهدف *")}
          </label>
          <select
            name="orderId"
            required
            className="w-full bg-surface-container-lowest border border-outline-variant rounded-lg px-2.5 py-1.5 text-on-surface font-sans"
          >
            <option value="">{l("Select Order...", "اختر الطلب...")}</option>
            {orders.map((o) => (
              <option key={o.id} value={o.id}>
                {o.order_number} — {o.customerName}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="block text-[10px] uppercase text-outline mb-1">
            {l("Stone Variety", "نوع الحجر")}
          </label>
          <select
            name="stoneId"
            defaultValue=""
            className="w-full bg-surface-container-lowest border border-outline-variant rounded-lg px-2.5 py-1.5 text-on-surface font-sans"
          >
            <option value="">{l("Any / Mixed Stone", "أي نوع / مختلط")}</option>
            {stones.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="block text-[10px] uppercase text-outline mb-1">
            {l("Thickness (mm)", "السماكة (mm)")}
          </label>
          <input
            type="number"
            name="thicknessMm"
            defaultValue={defaultThicknessMm}
            min={5}
            max={200}
            className="w-full bg-surface-container-lowest border border-outline-variant rounded-lg px-2.5 py-1.5 text-on-surface"
          />
        </div>

        <div>
          <label className="block text-[10px] uppercase text-outline mb-1">
            {l("Required Area (m²) *", "المساحة المطلوبة (m²) *")}
          </label>
          <input
            type="number"
            step="0.1"
            name="requiredAreaM2"
            required
            placeholder={l("e.g. 250", "مثال: 250")}
            className="w-full bg-surface-container-lowest border border-outline-variant rounded-lg px-2.5 py-1.5 text-on-surface"
          />
        </div>

        <div>
          <label className="block text-[10px] uppercase text-outline mb-1">
            {l(`Unit Price (${currencySymbol}/m²)`, `سعر الوحدة (${currencySymbol}/m²)`)}
          </label>
          <input
            type="number"
            step="0.1"
            name="unitPricePerM2"
            defaultValue={defaultUnitPrice}
            className="w-full bg-surface-container-lowest border border-outline-variant rounded-lg px-2.5 py-1.5 text-on-surface"
          />
        </div>
      </div>
    </form>
  );
}

export function OrderStatusControl({
  orderId,
  currentStatus,
}: {
  orderId: number;
  currentStatus: string;
}) {
  const { formAction, isPending } = useOrderToast(updateOrderStatusAction);
  const { l } = useLocale();

  return (
    <form action={formAction} className="inline-flex items-center gap-1">
      <input type="hidden" name="orderId" value={orderId} />
      <select
        name="status"
        defaultValue={currentStatus}
        className="bg-surface-container border border-outline-variant rounded px-1.5 py-0.5 text-[11px] text-on-surface uppercase"
      >
        <option value="draft">{l("Draft", "مسودة")}</option>
        <option value="confirmed">{l("Confirmed", "مؤكد")}</option>
        <option value="in_production">{l("In Production", "قيد الإنتاج")}</option>
        <option value="fulfilled">{l("Fulfilled", "مكتمل التسليم")}</option>
        <option value="cancelled">{l("Cancelled", "ملغى")}</option>
      </select>
      <button
        type="submit"
        disabled={isPending}
        className="px-2 py-0.5 rounded bg-secondary text-on-secondary text-[10px] font-bold uppercase disabled:opacity-50 cursor-pointer"
      >
        {isPending ? "..." : l("Set", "تحديث")}
      </button>
    </form>
  );
}

export function DeleteOrderLineButton({ lineId }: { lineId: number }) {
  const { formAction, isPending } = useOrderToast(deleteOrderLineAction);
  const { l } = useLocale();
  return (
    <form action={formAction} className="inline">
      <input type="hidden" name="lineId" value={lineId} />
      <button
        type="submit"
        disabled={isPending}
        title={l("Remove unallocated line", "حذف البند غير المخصص")}
        className="px-1.5 py-0.5 rounded border border-error/40 text-error hover:bg-error/10 text-[10px] font-bold uppercase disabled:opacity-50 cursor-pointer"
      >
        {isPending ? "..." : "×"}
      </button>
    </form>
  );
}


export function CustomersDirectoryPanel({
  customers,
  canManage,
}: {
  customers: CustomerRecord[];
  canManage: boolean;
}) {
  const { l } = useLocale();
  const { pushToast } = useToast();
  const router = useRouter();
  const [editingId, setEditingId] = useState<number | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<number | null>(null);
  const [isSaving, startSaveTransition] = useTransition();
  const [isDeleting, startDeleteTransition] = useTransition();

  if (customers.length === 0) return null;

  function handleSave(formData: FormData) {
    startSaveTransition(async () => {
      const res = await updateCustomerAction(null, formData);
      pushToast(res.message, res.ok ? "success" : "error");
      if (res.ok) {
        setEditingId(null);
        router.refresh();
      }
    });
  }

  function handleDelete(id: number) {
    startDeleteTransition(async () => {
      const res = await deleteCustomerAction(id);
      pushToast(res.message, res.ok ? "success" : "error");
      if (res.ok) {
        setConfirmDeleteId(null);
        router.refresh();
      } else {
        setConfirmDeleteId(null);
      }
    });
  }

  return (
    <div className="bg-surface-container rounded-xl p-space-md border border-outline-variant/60 space-y-3">
      <div className="flex items-center justify-between gap-2">
        <h2 className="font-headline-sm text-headline-sm text-on-surface font-semibold">
          {l("Registered Customers", "دليل العملاء المسجلين")} ({customers.length})
        </h2>
      </div>
      <div className="overflow-x-auto rounded-lg bg-surface-container-lowest">
        <table className="w-full text-start border-collapse text-xs font-mono">
          <thead>
            <tr className="bg-surface-container-low text-outline text-[10px] uppercase h-8">
              <th className="px-3 py-1.5">{l("Code", "الكود")}</th>
              <th className="px-3 py-1.5">{l("Customer Name", "اسم العميل")}</th>
              <th className="px-3 py-1.5">{l("Contact", "جهة الاتصال")}</th>
              <th className="px-3 py-1.5">{l("Phone", "الهاتف")}</th>
              <th className="px-3 py-1.5">{l("Email", "البريد")}</th>
              {canManage && <th className="px-3 py-1.5 text-end">{l("Actions", "إجراءات")}</th>}
            </tr>
          </thead>
          <tbody className="divide-y divide-surface-container-high/40">
            {customers.map((c) => {
              if (editingId === c.id) {
                const formId = `edit-cust-${c.id}`;
                return (
                  <tr key={c.id} className="bg-secondary/5">
                    <td className="px-3 py-2 text-secondary font-bold">
                      <form id={formId} action={handleSave}>
                        <input type="hidden" name="id" value={c.id} />
                      </form>
                      {c.code}
                    </td>
                    <td className="px-3 py-2">
                      <input
                        form={formId}
                        type="text"
                        name="name"
                        required
                        defaultValue={c.name}
                        className="w-full h-8 px-2 rounded bg-surface-container-lowest border border-secondary/60 text-on-surface font-sans"
                      />
                    </td>
                    <td className="px-3 py-2">
                      <input
                        form={formId}
                        type="text"
                        name="contactName"
                        defaultValue={c.contact_name ?? ""}
                        className="w-full h-8 px-2 rounded bg-surface-container-lowest border border-outline-variant text-on-surface font-sans"
                      />
                    </td>
                    <td className="px-3 py-2">
                      <input
                        form={formId}
                        type="text"
                        name="phone"
                        defaultValue={c.phone ?? ""}
                        className="w-full h-8 px-2 rounded bg-surface-container-lowest border border-outline-variant text-on-surface"
                      />
                    </td>
                    <td className="px-3 py-2">
                      <input
                        form={formId}
                        type="email"
                        name="email"
                        defaultValue={c.email ?? ""}
                        className="w-full h-8 px-2 rounded bg-surface-container-lowest border border-outline-variant text-on-surface"
                      />
                    </td>
                    <td className="px-3 py-2 text-end font-sans">
                      <div className="inline-flex items-center gap-1 justify-end">
                        <button
                          form={formId}
                          type="submit"
                          disabled={isSaving}
                          className="px-2 py-1 rounded bg-secondary text-on-secondary text-[10px] font-bold cursor-pointer"
                        >
                          {isSaving ? "..." : l("Save", "حفظ")}
                        </button>
                        <button
                          type="button"
                          onClick={() => setEditingId(null)}
                          className="px-2 py-1 rounded bg-surface-container-high border border-outline-variant text-[10px] text-outline cursor-pointer"
                        >
                          {l("Cancel", "إلغاء")}
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              }
              return (
                <tr key={c.id} className="hover:bg-surface-container-high/30">
                  <td className="px-3 py-2 text-secondary font-bold">{c.code}</td>
                  <td className="px-3 py-2 font-sans font-semibold text-on-surface">
                    {c.name}
                  </td>
                  <td className="px-3 py-2 font-sans text-outline">
                    {c.contact_name || "—"}
                  </td>
                  <td className="px-3 py-2 text-outline" dir="ltr">
                    {c.phone || "—"}
                  </td>
                  <td className="px-3 py-2 text-outline" dir="ltr">
                    {c.email || "—"}
                  </td>
                  {canManage && (
                    <td className="px-3 py-2 text-end font-sans">
                      <div className="inline-flex items-center gap-1 justify-end">
                        <button
                          type="button"
                          onClick={() => {
                            setConfirmDeleteId(null);
                            setEditingId(c.id);
                          }}
                          className="px-2 py-0.5 rounded bg-surface-container-high border border-outline-variant text-[10px] text-on-surface hover:border-secondary hover:text-secondary cursor-pointer inline-flex items-center gap-0.5"
                        >
                          <span className="material-symbols-outlined text-[12px]">edit</span>
                          {l("Edit", "تعديل")}
                        </button>
                        {confirmDeleteId === c.id ? (
                          <>
                            <button
                              type="button"
                              disabled={isDeleting}
                              onClick={() => handleDelete(c.id)}
                              className="px-2 py-0.5 rounded bg-error text-on-error text-[10px] font-bold cursor-pointer"
                            >
                              {isDeleting ? "..." : l("Confirm", "تأكيد")}
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(null)}
                              className="px-1.5 py-0.5 rounded border border-outline-variant text-[10px] text-outline cursor-pointer"
                            >
                              {l("Cancel", "إلغاء")}
                            </button>
                          </>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(c.id)}
                            className="px-2 py-0.5 rounded bg-error/10 border border-error/30 text-[10px] text-error hover:bg-error/20 cursor-pointer inline-flex items-center"
                            title={l("Delete customer", "حذف العميل")}
                          >
                            <span className="material-symbols-outlined text-[12px]">delete</span>
                          </button>
                        )}
                      </div>
                    </td>
                  )}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export function OrderLineEditAndDeleteControls({
  line,
  orderNumber,
  dueDate,
  stones,
  currencySymbol,
  canDeleteOrder,
}: {
  line: OrderLineRecord;
  orderNumber: string;
  dueDate: string | null;
  stones: Array<{ id: number; name: string }>;
  currencySymbol: string;
  canDeleteOrder: boolean;
}) {
  const { l } = useLocale();
  const { pushToast } = useToast();
  const router = useRouter();
  const [editOpen, setEditOpen] = useState(false);
  const [confirmDeleteOrder, setConfirmDeleteOrder] = useState(false);
  const [isSaving, startSaveTransition] = useTransition();
  const [isDeletingOrder, startDeleteOrderTransition] = useTransition();

  function handleSave(formData: FormData) {
    startSaveTransition(async () => {
      const res = await updateOrderLineAction(null, formData);
      pushToast(res.message, res.ok ? "success" : "error");
      if (res.ok) {
        setEditOpen(false);
        router.refresh();
      }
    });
  }

  function handleDeleteOrder() {
    startDeleteOrderTransition(async () => {
      const res = await deleteOrderAction(line.order_id);
      pushToast(res.message, res.ok ? "success" : "error");
      if (res.ok) {
        setConfirmDeleteOrder(false);
        router.refresh();
      } else {
        setConfirmDeleteOrder(false);
      }
    });
  }

  return (
    <>
      <button
        type="button"
        onClick={() => setEditOpen(true)}
        className="px-1.5 py-0.5 rounded bg-surface-container-high border border-outline-variant hover:border-secondary text-[10px] font-sans text-on-surface inline-flex items-center gap-0.5 cursor-pointer"
        title={l("Edit order line", "تعديل بند الطلب")}
      >
        <span className="material-symbols-outlined text-[12px]">edit</span>
        {l("Edit", "تعديل")}
      </button>

      {canDeleteOrder && (
        confirmDeleteOrder ? (
          <div className="inline-flex items-center gap-1 font-sans">
            <button
              type="button"
              disabled={isDeletingOrder}
              onClick={handleDeleteOrder}
              className="px-1.5 py-0.5 rounded bg-error text-on-error text-[10px] font-bold cursor-pointer"
            >
              {isDeletingOrder ? "..." : l("Del Order", "حذف الطلب")}
            </button>
            <button
              type="button"
              onClick={() => setConfirmDeleteOrder(false)}
              className="px-1 py-0.5 rounded border border-outline-variant text-[10px] text-outline cursor-pointer"
            >
              ×
            </button>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => setConfirmDeleteOrder(true)}
            title={l("Delete entire sales order", "حذف طلب المبيعات بالكامل")}
            className="px-1.5 py-0.5 rounded bg-error/10 border border-error/30 text-error hover:bg-error/20 text-[10px] inline-flex items-center cursor-pointer"
          >
            <span className="material-symbols-outlined text-[12px]">delete</span>
          </button>
        )
      )}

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
                {l("Edit Sales Order Line", "تعديل بند طلب المبيعات")} — {orderNumber}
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
              <input type="hidden" name="lineId" value={line.id} />
              <input type="hidden" name="orderId" value={line.order_id} />
              <input type="hidden" name="stoneNameFallback" value={line.stone_name} />
              <div className="grid grid-cols-2 gap-2.5">
                <div className="col-span-2">
                  <label className="block text-[10px] font-sans uppercase text-outline mb-1">
                    {l("Stone Variety", "نوع الحجر")}
                  </label>
                  <select
                    name="stoneId"
                    defaultValue={line.stone_id ?? ""}
                    className="w-full h-9 px-2 rounded bg-surface-container-lowest border border-outline-variant text-on-surface font-sans"
                  >
                    <option value="">{line.stone_name}</option>
                    {stones.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-[10px] font-sans uppercase text-outline mb-1">
                    {l("Thickness (mm)", "السماكة (mm)")}
                  </label>
                  <input
                    type="number"
                    name="thicknessMm"
                    defaultValue={line.thickness_mm}
                    className="w-full h-9 px-2.5 rounded bg-surface-container-lowest border border-outline-variant text-on-surface"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-sans uppercase text-outline mb-1">
                    {l("Target Area (m²) *", "المساحة المطلوبة (m²) *")}
                  </label>
                  <input
                    type="number"
                    step="0.1"
                    name="requiredAreaM2"
                    required
                    defaultValue={line.required_area_m2}
                    className="w-full h-9 px-2.5 rounded bg-surface-container-lowest border border-outline-variant text-on-surface"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-sans uppercase text-outline mb-1">
                    {l(`Unit Price (${currencySymbol}/m²)`, `سعر الوحدة (${currencySymbol}/m²)`)}
                  </label>
                  <input
                    type="number"
                    step="0.1"
                    name="unitPricePerM2"
                    defaultValue={line.unit_price_per_m2}
                    className="w-full h-9 px-2.5 rounded bg-surface-container-lowest border border-outline-variant text-on-surface"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-sans uppercase text-outline mb-1">
                    {l("Order Due Date", "موعد التسليم")}
                  </label>
                  <input
                    type="date"
                    name="dueDate"
                    defaultValue={dueDate ?? ""}
                    className="w-full h-9 px-2.5 rounded bg-surface-container-lowest border border-outline-variant text-on-surface"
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

export function QualityRecordRowActions({
  record,
  canDelete,
}: {
  record: QualityRecordItem;
  canDelete: boolean;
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
      const res = await updateQualityRecordAction(null, formData);
      pushToast(res.message, res.ok ? "success" : "error");
      if (res.ok) {
        setEditOpen(false);
        router.refresh();
      }
    });
  }

  function handleDelete() {
    startDeleteTransition(async () => {
      const res = await deleteQualityRecordAction(record.id);
      pushToast(res.message, res.ok ? "success" : "error");
      if (res.ok) {
        setConfirmDelete(false);
        router.refresh();
      }
    });
  }

  return (
    <>
      <div className="inline-flex items-center gap-1 justify-end font-sans">
        <button
          type="button"
          onClick={() => {
            setConfirmDelete(false);
            setEditOpen(true);
          }}
          className="px-2 py-0.5 rounded bg-surface-container-high border border-outline-variant text-[10px] text-on-surface hover:border-secondary hover:text-secondary cursor-pointer inline-flex items-center gap-0.5"
        >
          <span className="material-symbols-outlined text-[12px]">edit</span>
          {l("Edit", "تعديل")}
        </button>
        {canDelete && (
          confirmDelete ? (
            <>
              <button
                type="button"
                disabled={isDeleting}
                onClick={handleDelete}
                className="px-2 py-0.5 rounded bg-error text-on-error text-[10px] font-bold cursor-pointer"
              >
                {isDeleting ? "..." : l("Confirm", "تأكيد")}
              </button>
              <button
                type="button"
                onClick={() => setConfirmDelete(false)}
                className="px-1.5 py-0.5 rounded border border-outline-variant text-[10px] text-outline cursor-pointer"
              >
                {l("Cancel", "إلغاء")}
              </button>
            </>
          ) : (
            <button
              type="button"
              onClick={() => setConfirmDelete(true)}
              className="px-2 py-0.5 rounded bg-error/10 border border-error/30 text-[10px] text-error hover:bg-error/20 cursor-pointer inline-flex items-center"
              title={l("Delete quality record", "حذف سجل الجودة")}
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
          <div className="w-full max-w-md rounded-xl bg-surface-container border border-outline-variant shadow-2xl p-5 space-y-4">
            <div className="flex items-center justify-between pb-2 border-b border-outline-variant/50">
              <h3 className="font-headline-sm text-body-lg font-semibold text-on-surface font-sans">
                {l("Edit Quality Inspection", "تعديل فحص الجودة")} — QC-{record.id}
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
              <input type="hidden" name="id" value={record.id} />
              <input type="hidden" name="operationId" value={record.operation_id} />
              <div className="grid grid-cols-3 gap-2.5">
                <div>
                  <label className="block text-[10px] font-sans uppercase text-outline mb-1">
                    {l("Rejected Slabs", "المرفوض")}
                  </label>
                  <input
                    type="number"
                    name="rejectedSlabs"
                    defaultValue={record.rejected_slabs}
                    className="w-full h-9 px-2 rounded bg-surface-container-lowest border border-outline-variant text-on-surface"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-sans uppercase text-outline mb-1">
                    {l("Min (mm)", "أدنى (mm)")}
                  </label>
                  <input
                    type="number"
                    step="0.1"
                    name="thicknessMinMm"
                    defaultValue={record.measured_min_mm ?? 19.8}
                    className="w-full h-9 px-2 rounded bg-surface-container-lowest border border-outline-variant text-on-surface"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-sans uppercase text-outline mb-1">
                    {l("Max (mm)", "أقصى (mm)")}
                  </label>
                  <input
                    type="number"
                    step="0.1"
                    name="thicknessMaxMm"
                    defaultValue={record.measured_max_mm ?? 20.2}
                    className="w-full h-9 px-2 rounded bg-surface-container-lowest border border-outline-variant text-on-surface"
                  />
                </div>
                <div className="col-span-3">
                  <label className="block text-[10px] font-sans uppercase text-outline mb-1">
                    {l("Defect Notes", "ملاحظات العيوب")}
                  </label>
                  <input
                    type="text"
                    name="defectReason"
                    defaultValue={record.reject_cause ?? ""}
                    className="w-full h-9 px-2.5 rounded bg-surface-container-lowest border border-outline-variant text-on-surface font-sans"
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
