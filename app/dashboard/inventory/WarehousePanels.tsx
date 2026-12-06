"use client";

import { useActionState, useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useToast } from "@/app/components/ToastProvider";
import { useLocale } from "@/app/components/LocaleProvider";
import type { ActionResult } from "@/lib/platform-config";
import { translateInventoryCategory } from "@/lib/i18n";
import {
  createWarehouseLocationAction,
  deleteInventoryItemAction,
  deleteWarehouseLocationAction,
  updateInventoryItemAction,
  updateWarehouseLocationAction,
} from "./actions";

export interface WarehouseLocationItem {
  id: number;
  code: string;
  name: string;
  zone_type: string;
}

export interface InventoryItemRecord {
  id: number;
  sku: string;
  name: string;
  category: string;
  unit: string;
  qty_on_hand: number;
  min_level: number;
  unit_cost: number;
  location_id: number | null;
  wire_serial: string | null;
}

function useWhToast(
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

function DeleteLocBtn({ id }: { id: number }) {
  const { formAction, isPending } = useWhToast(deleteWarehouseLocationAction);
  const { l } = useLocale();
  return (
    <form action={formAction}>
      <input type="hidden" name="id" value={id} />
      <button
        type="submit"
        disabled={isPending}
        title={l("Delete warehouse location", "حذف موقع التخزين")}
        className="px-1.5 py-0.5 rounded border border-error/40 text-error hover:bg-error/10 text-[10px] font-bold uppercase cursor-pointer disabled:opacity-50"
      >
        {isPending ? "..." : l("Remove", "حذف")}
      </button>
    </form>
  );
}

export function InventoryItemRowActions({
  item,
  locations,
  wires,
  categories,
  units,
  currencySymbol,
}: {
  item: InventoryItemRecord;
  locations: WarehouseLocationItem[];
  wires: Array<{ serial: string }>;
  categories: string[];
  units: string[];
  currencySymbol: string;
}) {
  const { l, locale } = useLocale();
  const { pushToast } = useToast();
  const router = useRouter();

  const [editOpen, setEditOpen] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [isSaving, startSaveTransition] = useTransition();
  const [isDeleting, startDeleteTransition] = useTransition();

  function handleSave(formData: FormData) {
    startSaveTransition(async () => {
      const res = await updateInventoryItemAction(null, formData);
      pushToast(res.message, res.ok ? "success" : "error");
      if (res.ok) {
        setEditOpen(false);
        router.refresh();
      }
    });
  }

  function handleDelete() {
    startDeleteTransition(async () => {
      const res = await deleteInventoryItemAction(item.id);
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

        {confirmDelete ? (
          <>
            <button
              type="button"
              disabled={isDeleting}
              onClick={handleDelete}
              className="px-2 py-0.5 rounded bg-error text-on-error text-[10px] font-bold cursor-pointer disabled:opacity-50"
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
            className="px-2 py-0.5 rounded bg-error/10 border border-error/30 text-[10px] text-error hover:bg-error/20 cursor-pointer inline-flex items-center gap-0.5"
            title={l("Delete inventory item", "حذف الصنف")}
          >
            <span className="material-symbols-outlined text-[12px]">delete</span>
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
            <div className="flex items-center justify-between pb-2 border-b border-outline-variant/50">
              <h3 className="font-headline-sm text-body-lg font-semibold text-on-surface font-sans">
                {l("Edit Inventory SKU", "تعديل بيانات الصنف المخزني")} — {item.sku}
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
              <input type="hidden" name="id" value={item.id} />
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-[10px] font-sans uppercase text-outline mb-1">
                    SKU *
                  </label>
                  <input
                    type="text"
                    name="sku"
                    required
                    defaultValue={item.sku}
                    className="w-full h-9 px-2.5 rounded bg-surface-container-lowest border border-outline-variant text-on-surface"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-sans uppercase text-outline mb-1">
                    {l("Description *", "الوصف *")}
                  </label>
                  <input
                    type="text"
                    name="name"
                    required
                    defaultValue={item.name}
                    className="w-full h-9 px-2.5 rounded bg-surface-container-lowest border border-outline-variant text-on-surface font-sans"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-sans uppercase text-outline mb-1">
                    {l("Category", "الفئة")}
                  </label>
                  <select
                    name="category"
                    defaultValue={item.category}
                    className="w-full h-9 px-2 rounded bg-surface-container-lowest border border-outline-variant text-on-surface font-sans"
                  >
                    {Array.from(new Set([item.category, ...categories])).map((cat) => (
                      <option key={cat} value={cat}>
                        {translateInventoryCategory(cat, locale)}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-[10px] font-sans uppercase text-outline mb-1">
                    {l("Unit", "الوحدة")}
                  </label>
                  <select
                    name="unit"
                    defaultValue={item.unit}
                    className="w-full h-9 px-2 rounded bg-surface-container-lowest border border-outline-variant text-on-surface"
                  >
                    {Array.from(new Set([item.unit, ...units])).map((u) => (
                      <option key={u} value={u}>
                        {u}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-[10px] font-sans uppercase text-outline mb-1">
                    {l("Location", "الموقع")}
                  </label>
                  <select
                    name="locationId"
                    defaultValue={item.location_id ?? ""}
                    className="w-full h-9 px-2 rounded bg-surface-container-lowest border border-outline-variant text-on-surface font-sans"
                  >
                    <option value="">{l("No Location", "بدون موقع")}</option>
                    {locations.map((locRow) => (
                      <option key={locRow.id} value={locRow.id}>
                        {locRow.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-[10px] font-sans uppercase text-outline mb-1">
                    {l("Wire Serial (Optional)", "رقم السلك (اختياري)")}
                  </label>
                  <select
                    name="wireSerial"
                    defaultValue={item.wire_serial ?? ""}
                    className="w-full h-9 px-2 rounded bg-surface-container-lowest border border-outline-variant text-on-surface"
                  >
                    <option value="">{l("None", "بدون")}</option>
                    {wires.map((w) => (
                      <option key={w.serial} value={w.serial}>
                        {w.serial}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-[10px] font-sans uppercase text-outline mb-1">
                    {l("Min Reorder Level", "الحد الأدنى")}
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    name="minLevel"
                    required
                    defaultValue={item.min_level}
                    className="w-full h-9 px-2.5 rounded bg-surface-container-lowest border border-outline-variant text-on-surface"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-sans uppercase text-outline mb-1">
                    {l(`Unit Cost (${currencySymbol})`, `تكلفة الوحدة (${currencySymbol})`)}
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    name="unitCost"
                    required
                    defaultValue={item.unit_cost}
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

export default function WarehouseLocationsPanel({
  locations,
  canManage,
}: {
  locations: WarehouseLocationItem[];
  canManage: boolean;
}) {
  const { state, formAction, isPending } = useWhToast(
    createWarehouseLocationAction
  );
  const { l } = useLocale();
  const { pushToast } = useToast();
  const router = useRouter();
  const [editingLocId, setEditingLocId] = useState<number | null>(null);
  const [isUpdatingLoc, startLocTransition] = useTransition();

  function handleUpdateLoc(formData: FormData) {
    startLocTransition(async () => {
      const res = await updateWarehouseLocationAction(null, formData);
      pushToast(res.message, res.ok ? "success" : "error");
      if (res.ok) {
        setEditingLocId(null);
        router.refresh();
      }
    });
  }

  const zoneLabel = (z: string) => {
    if (z === "warehouse") return l("Warehouse", "مخزن");
    if (z === "shop_floor") return l("Shop Floor", "صالة الإنتاج");
    if (z === "chemical_storage") return l("Chemical Storage", "مخزن كيماويات");
    if (z === "maintenance_bay") return l("Maintenance Bay", "ورشة الصيانة");
    return z;
  };

  return (
    <div className="bg-surface-container rounded-xl p-space-md border border-outline-variant/60 space-y-3 font-mono text-xs">
      <div className="flex items-center justify-between flex-wrap gap-2">
        <div>
          <h2 className="font-headline-sm text-headline-sm text-on-surface font-semibold font-sans">
            {l("Warehouse & Storage Locations", "المخازن ومواقع التخزين")} (inventory_locations)
          </h2>
          <p className="text-[11px] text-outline">
            {l(
              "Organize diamond wire racks, guide roller rooms, coolant tanks, and spare-parts bins",
              "تنظيم رفوف السلك الماسي وغرف الرولر وخزانات سائل التبريد وقطع الغيار"
            )}
          </p>
        </div>
        <span className="px-2 py-0.5 rounded bg-secondary/10 text-secondary text-[10px] uppercase font-bold">
          {locations.length} {l("ZONES", "مناطق")}
        </span>
      </div>

      {canManage && (
        <form
          action={formAction}
          className="grid grid-cols-1 sm:grid-cols-4 gap-2 p-3 rounded-lg bg-surface-container-lowest border border-outline-variant/60"
        >
          <input
            type="text"
            name="code"
            required
            placeholder={l("Code (e.g. WH-WIRE)", "الكود (WH-WIRE)")}
            className="bg-surface-container border border-outline-variant rounded px-2.5 py-1.5 text-on-surface uppercase"
          />
          <input
            type="text"
            name="name"
            required
            placeholder={l("Location Name (e.g. Wire Rack A)", "اسم الموقع (رف السلك A)")}
            className="bg-surface-container border border-outline-variant rounded px-2.5 py-1.5 text-on-surface font-sans"
          />
          <select
            name="zoneType"
            defaultValue="warehouse"
            className="bg-surface-container border border-outline-variant rounded px-2.5 py-1.5 text-on-surface"
          >
            <option value="warehouse">{l("Warehouse", "مخزن")}</option>
            <option value="shop_floor">{l("Shop Floor", "صالة الإنتاج")}</option>
            <option value="chemical_storage">{l("Chemical Storage", "مخزن كيماويات")}</option>
            <option value="maintenance_bay">{l("Maintenance Bay", "ورشة الصيانة")}</option>
          </select>
          <button
            type="submit"
            disabled={isPending}
            className="bg-secondary text-on-secondary rounded px-3 py-1.5 font-bold uppercase hover:bg-secondary-fixed disabled:opacity-50 cursor-pointer"
          >
            {isPending ? l("Adding...", "جارٍ الإضافة...") : l("Add Location", "إضافة موقع")}
          </button>
          {state && !state.ok && (
            <div className="sm:col-span-4 text-error">{state.message}</div>
          )}
        </form>
      )}

      <div className="flex flex-wrap gap-2">
        {locations.map((loc) =>
          editingLocId === loc.id ? (
            <form
              key={loc.id}
              action={handleUpdateLoc}
              className="inline-flex flex-wrap items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-secondary/10 border border-secondary/40"
            >
              <input type="hidden" name="id" value={loc.id} />
              <input
                type="text"
                name="code"
                required
                defaultValue={loc.code}
                className="w-24 bg-surface-container-lowest border border-outline-variant rounded px-1.5 py-0.5 text-[11px] uppercase"
              />
              <input
                type="text"
                name="name"
                required
                defaultValue={loc.name}
                className="w-32 bg-surface-container-lowest border border-outline-variant rounded px-1.5 py-0.5 text-[11px] font-sans"
              />
              <select
                name="zoneType"
                defaultValue={loc.zone_type}
                className="bg-surface-container-lowest border border-outline-variant rounded px-1.5 py-0.5 text-[11px]"
              >
                <option value="warehouse">{l("Warehouse", "مخزن")}</option>
                <option value="shop_floor">{l("Shop Floor", "صالة الإنتاج")}</option>
                <option value="chemical_storage">{l("Chemical Storage", "مخزن كيماويات")}</option>
                <option value="maintenance_bay">{l("Maintenance Bay", "ورشة الصيانة")}</option>
              </select>
              <button
                type="submit"
                disabled={isUpdatingLoc}
                className="px-2 py-0.5 rounded bg-secondary text-on-secondary text-[10px] font-bold cursor-pointer"
              >
                {isUpdatingLoc ? "..." : l("Save", "حفظ")}
              </button>
              <button
                type="button"
                onClick={() => setEditingLocId(null)}
                className="px-1.5 py-0.5 rounded border border-outline-variant text-[10px] text-outline cursor-pointer"
              >
                {l("Cancel", "إلغاء")}
              </button>
            </form>
          ) : (
            <div
              key={loc.id}
              className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg bg-surface-container-lowest border border-outline-variant/60"
            >
              <span className="text-secondary font-bold">{loc.code}</span>
              <span className="font-sans text-on-surface">{loc.name}</span>
              <span className="text-[10px] text-outline">({zoneLabel(loc.zone_type)})</span>
              {canManage && (
                <>
                  <button
                    type="button"
                    onClick={() => setEditingLocId(loc.id)}
                    className="px-1.5 py-0.5 rounded border border-outline-variant text-on-surface hover:border-secondary hover:text-secondary text-[10px] font-sans cursor-pointer"
                  >
                    {l("Edit", "تعديل")}
                  </button>
                  <DeleteLocBtn id={loc.id} />
                </>
              )}
            </div>
          )
        )}
      </div>
    </div>
  );
}
