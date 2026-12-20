import Link from "next/link";
import { getCurrentProfile } from "@/lib/auth";
import { createUserServerClient } from "@/lib/supabase/server";
import { fmt, fmtInt, fmtDate, type RollerGrooveKpiRow } from "@/lib/kpi";
import { formatMoney } from "@/lib/platform-config";
import { getPlatformConfig } from "@/lib/platform-config-server";
import {
  createInventoryItemAction,
  recordInventoryMovementAction,
} from "./actions";
import WarehouseLocationsPanel, {
  InventoryItemRowActions,
} from "./WarehousePanels";
import { PageHeroBanner } from "../components/PageHeroBanner";
import { getDashboardLocale } from "@/lib/i18n/server";
import { createL, translateInventoryCategory } from "@/lib/i18n";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Factory Consumables & Diamond Wire Inventory | WireCut OS",
  description:
    "Diamond wire reels, guide rollers, diamond beads, coolant slurry, and spare parts warehouse tracking",
};

export default async function InventoryPage() {
  const [profile, supabase, locale] = await Promise.all([
    getCurrentProfile(),
    createUserServerClient(),
    getDashboardLocale(),
  ]);
  const l = createL(locale);

  const canCreate =
    profile?.role === "admin" || profile?.role === "supervisor";
  const canMove = canCreate || profile?.role === "operator";

  const [itemsRes, locationsRes, movementsRes, groovesRes, wiresRes, platformConfig] =
    await Promise.all([
      supabase
        .from("inventory_items")
        .select("*")
        .order("id", { ascending: false }),
      supabase
        .from("inventory_locations")
        .select("*")
        .order("id", { ascending: true }),
      supabase
        .from("inventory_movements")
        .select("*")
        .order("created_at", { ascending: false })
        .limit(20),
      supabase
        .from("roller_groove_kpis")
        .select("*")
        .order("groove_set", { ascending: true }),
      supabase
        .from("wires")
        .select("serial")
        .order("serial", { ascending: true }),
      getPlatformConfig(),
    ]);

  const loc = platformConfig.localization_config;
  const inventoryCategories = platformConfig.lookups_config.inventory_categories;
  const inventoryUnits = platformConfig.lookups_config.inventory_units;

  const items = itemsRes.data ?? [];
  const locations = locationsRes.data ?? [];
  const movements = movementsRes.data ?? [];
  const grooves = (groovesRes.data ?? []) as RollerGrooveKpiRow[];
  const wires = wiresRes.data ?? [];

  const locationMap = new Map<number, string>();
  for (const loc of locations) {
    locationMap.set(loc.id, loc.name);
  }
  const itemMap = new Map<number, string>();
  for (const it of items) {
    itemMap.set(it.id, `${it.sku} (${it.name})`);
  }

  const totalValueUsd = items.reduce(
    (acc, it) => acc + (it.qty_on_hand ?? 0) * (it.unit_cost ?? 0),
    0
  );
  const lowStockItems = items.filter((it) => it.qty_on_hand <= it.min_level);

  return (
    <div className="p-space-lg space-y-space-lg max-w-[1720px] mx-auto w-full">
      {/* Header Banner */}
      <PageHeroBanner
        icon="inventory_2"
        sectionTag={l("ERP INVENTORY", "مخازن ERP")}
        title={l("Factory Consumables & Diamond Wire Inventory", "مخزون مستهلكات المصنع والسلك الماسي")}
        badge={
          <div className="flex items-center gap-2 flex-wrap">
            <span className="px-2 py-0.5 rounded-full bg-secondary/15 text-secondary font-label-sm text-[10px] tracking-wider uppercase font-bold">
              {items.length} {l("ITEMS", "صنف")} • {locations.length} {l("WAREHOUSE LOCATIONS", "مواقع تخزين")}
            </span>
            {items.length === 0 && (
              <span className="px-2 py-0.5 rounded-full bg-amber-500/15 text-amber-400 border border-amber-500/30 font-label-sm text-[10px] tracking-wider uppercase font-bold">
                {l("IN IMPLEMENTATION", "قيد التطبيق")}
              </span>
            )}
          </div>
        }
        description={
          <>
            {l("Stock levels for diamond wire reels (linked to", "مستويات المخزون لبكرات السلك الماسي (المرتبطة بـ")}{" "}
            <code className="font-mono">wires.serial</code>
            {l(
              "), guide rollers (sets 1–6), diamond beads, lubricants, and spare parts.",
              ")، وبكرات التوجيه (المجموعات 1–6)، وخرز الماس، والزيوت، وقطع الغيار."
            )}
          </>
        }
        actions={
          <a
            href="/api/export?dataset=inventory"
            className="px-space-sm py-1.5 rounded-lg bg-surface-container hover:bg-surface-container-high text-on-surface font-label-sm text-label-sm uppercase flex items-center gap-1.5 border border-outline-variant/60 transition-colors"
          >
            <span className="material-symbols-outlined text-[15px]">
              file_download
            </span>
            {l("Export Inventory CSV", "تصدير المخزون CSV")}
          </a>
        }
      />

      {/* KPI Blocks */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-space-sm font-mono">
        <div className="bg-surface-container rounded-lg p-space-sm border border-outline-variant/60">
          <span className="font-label-sm text-[10px] uppercase text-outline">
            {l("Total Inventory Value", "إجمالي قيمة المخزون")}
          </span>
          <div className="font-data-display text-data-display text-secondary font-bold mt-1">
            {formatMoney(totalValueUsd, loc, { decimals: 2 })}{" "}
            <span className="text-[14px] font-normal text-on-surface-variant">
              {loc.currency_code}
            </span>
          </div>
          <span className="text-[11px] text-outline mt-1 block">
            {l(`Across ${items.length} catalog SKUs`, `عبر ${items.length} صنف مسجل`)}
          </span>
        </div>

        <div className="bg-surface-container rounded-lg p-space-sm border border-outline-variant/60">
          <span className="font-label-sm text-[10px] uppercase text-outline">
            {l("Registered Wire Serials", "أرقام الأسلاك المسجلة")}
          </span>
          <div className="font-data-display text-data-display text-on-surface font-bold mt-1">
            {fmtInt(wires.length)}
          </div>
          <span className="text-[11px] text-tertiary mt-1 block">
            {l("Linked in public.wires table", "مرتبطة بجدول public.wires")}
          </span>
        </div>

        <div className="bg-surface-container rounded-lg p-space-sm border border-outline-variant/60">
          <span className="font-label-sm text-[10px] uppercase text-outline">
            {l("Items At / Below Min Level", "أصناف عند/دون الحد الأدنى")}
          </span>
          <div className="font-data-display text-data-display text-warning font-bold mt-1">
            {fmtInt(lowStockItems.length)}{" "}
            <span className="text-[14px] font-normal text-on-surface-variant">
              {l("reorder alerts", "تنبيهات إعادة طلب")}
            </span>
          </div>
          <span className="text-[11px] text-warning/80 mt-1 block">
            qty_on_hand ≤ min_level
          </span>
        </div>

        <Link
          href="/dashboard/grooves"
          className="bg-surface-container rounded-lg p-space-sm border border-outline-variant/60 hover:border-secondary transition block"
        >
          <span className="font-label-sm text-[10px] uppercase text-outline">
            {l("Guide Roller Grooves", "مجموعات أخاديد الرولر")}
          </span>
          <div className="font-data-display text-data-display text-tertiary font-bold mt-1">
            {l(`${grooves.length} Active Sets`, `${grooves.length} مجموعات نشطة`)}
          </div>
          <span className="text-[11px] text-secondary mt-1 block hover:underline">
            {l("Open Roller & Groove Module →", "فتح وحدة الرولر والأخاديد ←")}
          </span>
        </Link>
      </div>

      {/* Forms: Create Inventory Item & Record Stock Movement */}
      {(canCreate || canMove) && (
        <div className="grid grid-cols-1 xl:grid-cols-2 gap-space-md">
          {canCreate && (
            <form
              action={createInventoryItemAction}
              className="bg-surface-container rounded-xl p-space-md border border-outline-variant/60 space-y-3 font-mono text-xs"
            >
              <div className="flex items-center justify-between">
                <h2 className="font-headline-sm text-headline-sm text-on-surface font-semibold font-sans">
                  {l("Register New Inventory SKU", "تسجيل صنف مخزني جديد")}
                </h2>
                <span className="text-[10px] uppercase text-secondary bg-secondary/10 px-2 py-0.5 rounded">
                  inventory_items
                </span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <input
                  type="text"
                  name="sku"
                  required
                  placeholder={l("SKU (e.g. DW-60W-01)", "كود SKU (DW-60W-01)")}
                  className="bg-surface-container-lowest border border-outline-variant rounded px-2.5 py-1.5 text-on-surface"
                />
                <input
                  type="text"
                  name="name"
                  required
                  placeholder={l("Item Description", "وصف الصنف")}
                  className="sm:col-span-2 bg-surface-container-lowest border border-outline-variant rounded px-2.5 py-1.5 text-on-surface"
                />
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                <select
                  name="category"
                  defaultValue={inventoryCategories[0] ?? "diamond_wire"}
                  className="bg-surface-container-lowest border border-outline-variant rounded px-2 py-1.5 text-on-surface"
                >
                  {inventoryCategories.map((cat) => (
                    <option key={cat} value={cat}>
                      {translateInventoryCategory(cat, locale)}
                    </option>
                  ))}
                </select>
                <select
                  name="locationId"
                  defaultValue={locations[0]?.id ?? ""}
                  className="bg-surface-container-lowest border border-outline-variant rounded px-2 py-1.5 text-on-surface"
                >
                  <option value="">{l("No Location", "بدون موقع")}</option>
                  {locations.map((locRow) => (
                    <option key={locRow.id} value={locRow.id}>
                      {locRow.name}
                    </option>
                  ))}
                </select>
                <select
                  name="wireSerial"
                  defaultValue=""
                  className="bg-surface-container-lowest border border-outline-variant rounded px-2 py-1.5 text-on-surface"
                >
                  <option value="">{l("Optional Wire Serial", "رقم سلك (اختياري)")}</option>
                  {wires.map((w) => (
                    <option key={w.serial} value={w.serial}>
                      {w.serial}
                    </option>
                  ))}
                </select>
                <select
                  name="unit"
                  defaultValue={inventoryUnits[0] ?? "m"}
                  className="bg-surface-container-lowest border border-outline-variant rounded px-2 py-1.5 text-on-surface"
                >
                  {inventoryUnits.map((u) => (
                    <option key={u} value={u}>
                      {u}
                    </option>
                  ))}
                </select>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                <input
                  type="number"
                  step="0.01"
                  name="qtyOnHand"
                  required
                  placeholder={l("Initial Qty", "الرصيد الافتتاحي")}
                  className="bg-surface-container-lowest border border-outline-variant rounded px-2 py-1.5 text-on-surface"
                />
                <input
                  type="number"
                  step="0.01"
                  name="minLevel"
                  required
                  placeholder={l("Min Level", "الحد الأدنى")}
                  className="bg-surface-container-lowest border border-outline-variant rounded px-2 py-1.5 text-on-surface"
                />
                <input
                  type="number"
                  step="0.01"
                  name="unitCost"
                  required
                  placeholder={l(`Unit Cost (${loc.currency_symbol})`, `تكلفة الوحدة (${loc.currency_symbol})`)}
                  className="bg-surface-container-lowest border border-outline-variant rounded px-2 py-1.5 text-on-surface"
                />
                <button
                  type="submit"
                  className="bg-secondary text-on-secondary rounded px-3 py-1.5 font-bold uppercase hover:bg-secondary-fixed transition-colors"
                >
                  {l("Add Item", "إضافة صنف")}
                </button>
              </div>
            </form>
          )}

          {canMove && (
            <form
              action={recordInventoryMovementAction}
              className="bg-surface-container rounded-xl p-space-md border border-outline-variant/60 space-y-3 font-mono text-xs"
            >
              <div className="flex items-center justify-between">
                <h2 className="font-headline-sm text-headline-sm text-on-surface font-semibold font-sans">
                  {l("Record Stock Movement (Receive / Issue / Adjust)", "تسجيل حركة مخزن (وارد / منصرف / تسوية)")}
                </h2>
                <span className="text-[10px] uppercase text-tertiary bg-tertiary/10 px-2 py-0.5 rounded">
                  inventory_movements
                </span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <select
                  name="itemId"
                  required
                  className="sm:col-span-2 bg-surface-container-lowest border border-outline-variant rounded px-2.5 py-1.5 text-on-surface"
                >
                  <option value="">{l("Select Inventory Item...", "اختر صنف المخزون...")}</option>
                  {items.map((it) => (
                    <option key={it.id} value={it.id}>
                      {it.sku} — {it.name} ({l("On Hand:", "المتاح:")} {it.qty_on_hand} {it.unit})
                    </option>
                  ))}
                </select>
                <select
                  name="movementType"
                  defaultValue="receive"
                  className="bg-surface-container-lowest border border-outline-variant rounded px-2 py-1.5 text-on-surface"
                >
                  <option value="receive">{l("Receive (+)", "وارد (+)")}</option>
                  <option value="issue">{l("Issue (−)", "منصرف (−)")}</option>
                  <option value="adjust">{l("Adjust (=)", "تسوية (=)")}</option>
                </select>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-4 gap-2">
                <input
                  type="number"
                  step="0.01"
                  name="qty"
                  required
                  placeholder={l("Quantity", "الكمية")}
                  className="bg-surface-container-lowest border border-outline-variant rounded px-2.5 py-1.5 text-on-surface"
                />
                <input
                  type="number"
                  name="referenceOpId"
                  placeholder={l("Op ID (optional)", "رقم العملية (اختياري)")}
                  className="bg-surface-container-lowest border border-outline-variant rounded px-2.5 py-1.5 text-on-surface"
                />
                <input
                  type="text"
                  name="notes"
                  placeholder={l("Movement reason...", "سبب الحركة...")}
                  className="bg-surface-container-lowest border border-outline-variant rounded px-2.5 py-1.5 text-on-surface"
                />
                <button
                  type="submit"
                  disabled={items.length === 0}
                  className="bg-primary text-on-primary rounded px-3 py-1.5 font-bold uppercase hover:bg-primary-fixed transition-colors disabled:opacity-50"
                >
                  {l("Post Movement", "تسجيل الحركة")}
                </button>
              </div>
            </form>
          )}
        </div>
      )}

      {/* Inventory Master Table */}
      <div className="bg-surface-container rounded-xl p-space-md border border-outline-variant/60 space-y-space-md">
        <div className="flex items-center justify-between pb-1 flex-wrap gap-2">
          <h2 className="font-headline-sm text-headline-sm text-on-surface font-semibold">
            {l("Warehouse Master Ledger", "دفتر المخزن الرئيسي")} (inventory_items)
          </h2>
          <span className="font-mono text-[11px] text-outline">
            {l(
              "Wire serials link directly between inventory and wire_kpis",
              "أرقام الأسلاك ترتبط مباشرة بين المخزون ومؤشرات الأسلاك wire_kpis"
            )}
          </span>
        </div>

        <div className="overflow-x-auto rounded-lg bg-surface-container-lowest">
          <table className="w-full text-start border-collapse text-body-sm">
            <thead>
              <tr className="bg-surface-container-low text-outline font-label-sm text-[11px] uppercase tracking-wider h-9">
                <th className="px-3 py-2">SKU</th>
                <th className="px-3 py-2">{l("Description", "الوصف")}</th>
                <th className="px-3 py-2">{l("Category", "الفئة")}</th>
                <th className="px-3 py-2">{l("Wire Serial", "رقم السلك")}</th>
                <th className="px-3 py-2">{l("Location", "الموقع")}</th>
                <th className="px-3 py-2 text-end">{l("On Hand", "الرصيد")}</th>
                <th className="px-3 py-2 text-end">{l("Min Level", "الحد الأدنى")}</th>
                <th className="px-3 py-2 text-end">{l("Unit Cost", "تكلفة الوحدة")}</th>
                <th className="px-3 py-2 text-end">{l("Status", "الحالة")}</th>
                {canCreate && (
                  <th className="px-3 py-2 text-end">{l("Actions", "إجراءات")}</th>
                )}
              </tr>
            </thead>
            <tbody className="divide-y divide-surface-container-high/40 font-mono text-[12px]">
              {items.length === 0 ? (
                <tr>
                  <td colSpan={canCreate ? 10 : 9} className="px-4 py-8 text-center text-outline">
                    {l(
                      "No inventory items registered yet. Use the form above to add diamond wire reels, rollers, or consumables.",
                      "لا توجد أصناف مخزنية مسجلة بعد. استخدم النموذج أعلاه لإضافة بكرات السلك الماسي أو الرولر أو المستهلكات."
                    )}
                  </td>
                </tr>
              ) : (
                items.map((item) => {
                  const isLow = item.qty_on_hand <= item.min_level;
                  return (
                    <tr
                      key={item.id}
                      className="hover:bg-surface-container-high/40 transition-colors"
                    >
                      <td className="px-3 py-2.5 text-secondary font-bold">
                        {item.sku}
                      </td>
                      <td className="px-3 py-2.5 text-on-surface font-sans font-semibold">
                        {item.name}
                      </td>
                      <td className="px-3 py-2.5 text-outline text-[11px]">
                        {translateInventoryCategory(item.category, locale)}
                      </td>
                      <td className="px-3 py-2.5 text-secondary">
                        {item.wire_serial ? (
                          <Link
                            href={`/dashboard/wires?q=${encodeURIComponent(
                              item.wire_serial
                            )}`}
                            className="hover:underline"
                          >
                            {item.wire_serial}
                          </Link>
                        ) : (
                          "—"
                        )}
                      </td>
                      <td className="px-3 py-2.5 text-on-surface-variant text-[11px]">
                        {item.location_id
                          ? locationMap.get(item.location_id) ?? "—"
                          : "—"}
                      </td>
                      <td className="px-3 py-2.5 text-end text-on-surface font-bold">
                        {fmt(item.qty_on_hand, 2, item.unit)}
                      </td>
                      <td className="px-3 py-2.5 text-end text-outline">
                        {fmt(item.min_level, 2, item.unit)}
                      </td>
                      <td className="px-3 py-2.5 text-end text-tertiary">
                        {formatMoney(item.unit_cost, loc, { decimals: 2 })}
                      </td>
                      <td className="px-3 py-2.5 text-end">
                        <span
                          className={`px-2 py-0.5 rounded text-[10px] font-bold border ${
                            isLow
                              ? "text-warning bg-warning/15 border-warning/30"
                              : "text-tertiary bg-tertiary/10 border-tertiary/30"
                          }`}
                        >
                          {isLow ? l("REORDER ALERT", "تنبيه إعادة طلب") : l("IN STOCK", "متوفر")}
                        </span>
                      </td>
                      {canCreate && (
                        <td className="px-3 py-2.5 text-end">
                          <InventoryItemRowActions
                            item={item}
                            locations={locations}
                            wires={wires}
                            categories={inventoryCategories}
                            units={inventoryUnits}
                            currencySymbol={loc.currency_symbol}
                          />
                        </td>
                      )}
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Warehouse Locations Manager */}
      <WarehouseLocationsPanel locations={locations} canManage={canCreate} />

      {/* Recent Inventory Movements */}
      {movements.length > 0 && (
        <div className="bg-surface-container rounded-xl p-space-md border border-outline-variant/60 space-y-2">
          <h2 className="font-headline-sm text-headline-sm text-on-surface font-semibold">
            {l("Recent Stock Movements", "أحدث حركات المخزون")} (inventory_movements)
          </h2>
          <div className="overflow-x-auto rounded-lg bg-surface-container-lowest">
            <table className="w-full text-start border-collapse text-body-sm">
              <thead>
                <tr className="bg-surface-container-low text-outline font-label-sm text-[11px] uppercase tracking-wider h-8">
                  <th className="px-3 py-1.5">{l("Timestamp", "الوقت")}</th>
                  <th className="px-3 py-1.5">{l("Item", "الصنف")}</th>
                  <th className="px-3 py-1.5">{l("Type", "النوع")}</th>
                  <th className="px-3 py-1.5 text-end">{l("Qty", "الكمية")}</th>
                  <th className="px-3 py-1.5">{l("Operation", "العملية")}</th>
                  <th className="px-3 py-1.5">{l("Notes", "ملاحظات")}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-surface-container-high/40 font-mono text-[11px]">
                {movements.map((m) => (
                  <tr key={m.id}>
                    <td className="px-3 py-2 text-outline">
                      {fmtDate(m.created_at)}
                    </td>
                    <td className="px-3 py-2 text-on-surface">
                      {itemMap.get(m.item_id) ?? `#${m.item_id}`}
                    </td>
                    <td className="px-3 py-2 uppercase font-bold text-secondary">
                      {m.movement_type === "receive"
                        ? l("Receive", "وارد")
                        : m.movement_type === "issue"
                          ? l("Issue", "منصرف")
                          : l("Adjust", "تسوية")}
                    </td>
                    <td className="px-3 py-2 text-end font-bold text-on-surface">
                      {fmt(m.qty, 2)}
                    </td>
                    <td className="px-3 py-2 text-outline">
                      {m.reference_op_id
                        ? l(`OP #${m.reference_op_id}`, `عملية #${m.reference_op_id}`)
                        : "—"}
                    </td>
                    <td className="px-3 py-2 text-outline font-sans">
                      {m.notes ?? "—"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
