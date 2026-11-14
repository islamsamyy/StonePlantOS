import Link from "next/link";
import { getCurrentProfile } from "@/lib/auth";
import { createUserServerClient } from "@/lib/supabase/server";
import { fmt, fmtInt, fmtDate, type RollerGrooveKpiRow } from "@/lib/kpi";
import {
  createInventoryItemAction,
  recordInventoryMovementAction,
} from "./actions";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Factory Consumables & Diamond Wire Inventory | WireCut OS",
  description:
    "Diamond wire reels, guide rollers, diamond beads, coolant slurry, and spare parts warehouse tracking",
};

export default async function InventoryPage() {
  const [profile, supabase] = await Promise.all([
    getCurrentProfile(),
    createUserServerClient(),
  ]);

  const canCreate =
    profile?.role === "admin" || profile?.role === "supervisor";
  const canMove = canCreate || profile?.role === "operator";

  const [itemsRes, locationsRes, movementsRes, groovesRes, wiresRes] =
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
    ]);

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
      <div className="bg-surface-container-low rounded-xl p-space-md flex flex-wrap items-center justify-between gap-space-md border border-outline-variant/60">
        <div className="flex items-center gap-space-md min-w-0">
          <div className="w-10 h-10 rounded-lg bg-surface-container-highest flex items-center justify-center shrink-0 text-secondary">
            <span className="material-symbols-outlined text-[24px]">
              inventory_2
            </span>
          </div>
          <div>
            <div className="flex items-center gap-space-sm flex-wrap">
              <h1 className="font-headline-md text-headline-md text-on-surface tracking-tight font-semibold">
                Factory Consumables &amp; Diamond Wire Inventory
              </h1>
              <span className="px-2 py-0.5 rounded-full bg-secondary/15 text-secondary font-label-sm text-[10px] tracking-wider uppercase font-bold">
                {items.length} ITEMS • {locations.length} WAREHOUSE LOCATIONS
              </span>
            </div>
            <p className="font-body-sm text-body-sm text-outline mt-0.5">
              Stock levels for diamond wire reels (linked to <code className="font-mono">wires.serial</code>), guide rollers (sets 1–6), diamond beads, lubricants, and spare parts.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-space-sm">
          <a
            href="/api/export?dataset=inventory"
            className="px-space-sm py-1.5 rounded bg-surface-container hover:bg-surface-container-high text-on-surface font-label-sm text-label-sm uppercase flex items-center gap-1.5 border border-outline-variant/40 transition-colors"
          >
            <span className="material-symbols-outlined text-[15px]">
              file_download
            </span>
            Export Inventory CSV
          </a>
        </div>
      </div>

      {/* KPI Blocks */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-space-sm font-mono">
        <div className="bg-surface-container rounded-lg p-space-sm border border-outline-variant/60">
          <span className="font-label-sm text-[10px] uppercase text-outline">
            Total Inventory Value
          </span>
          <div className="font-data-display text-data-display text-secondary font-bold mt-1">
            ${fmt(totalValueUsd, 2)}{" "}
            <span className="text-[14px] font-normal text-on-surface-variant">
              USD
            </span>
          </div>
          <span className="text-[11px] text-outline mt-1 block">
            Across {items.length} catalog SKUs
          </span>
        </div>

        <div className="bg-surface-container rounded-lg p-space-sm border border-outline-variant/60">
          <span className="font-label-sm text-[10px] uppercase text-outline">
            Registered Wire Serials
          </span>
          <div className="font-data-display text-data-display text-on-surface font-bold mt-1">
            {fmtInt(wires.length)}
          </div>
          <span className="text-[11px] text-tertiary mt-1 block">
            Linked in public.wires table
          </span>
        </div>

        <div className="bg-surface-container rounded-lg p-space-sm border border-outline-variant/60">
          <span className="font-label-sm text-[10px] uppercase text-outline">
            Items At / Below Min Level
          </span>
          <div className="font-data-display text-data-display text-warning font-bold mt-1">
            {fmtInt(lowStockItems.length)}{" "}
            <span className="text-[14px] font-normal text-on-surface-variant">
              reorder alerts
            </span>
          </div>
          <span className="text-[11px] text-warning/80 mt-1 block">
            qty_on_hand ≤ min_level
          </span>
        </div>

        <div className="bg-surface-container rounded-lg p-space-sm border border-outline-variant/60">
          <span className="font-label-sm text-[10px] uppercase text-outline">
            Guide Roller Grooves
          </span>
          <div className="font-data-display text-data-display text-tertiary font-bold mt-1">
            Sets 1–{grooves.length}
          </div>
          <span className="text-[11px] text-outline mt-1 block">
            Tracked via roller_groove_kpis
          </span>
        </div>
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
                  Register New Inventory SKU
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
                  placeholder="SKU (e.g. DW-60W-01)"
                  className="bg-surface-container-lowest border border-outline-variant rounded px-2.5 py-1.5 text-on-surface"
                />
                <input
                  type="text"
                  name="name"
                  required
                  placeholder="Item Description"
                  className="sm:col-span-2 bg-surface-container-lowest border border-outline-variant rounded px-2.5 py-1.5 text-on-surface"
                />
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                <select
                  name="category"
                  defaultValue="diamond_wire"
                  className="bg-surface-container-lowest border border-outline-variant rounded px-2 py-1.5 text-on-surface"
                >
                  <option value="diamond_wire">diamond_wire</option>
                  <option value="guide_roller">guide_roller</option>
                  <option value="diamond_beads">diamond_beads</option>
                  <option value="coolant">coolant</option>
                  <option value="mechanical_spare">mechanical_spare</option>
                  <option value="other">other</option>
                </select>
                <select
                  name="locationId"
                  defaultValue={locations[0]?.id ?? ""}
                  className="bg-surface-container-lowest border border-outline-variant rounded px-2 py-1.5 text-on-surface"
                >
                  <option value="">No Location</option>
                  {locations.map((l) => (
                    <option key={l.id} value={l.id}>
                      {l.name}
                    </option>
                  ))}
                </select>
                <select
                  name="wireSerial"
                  defaultValue=""
                  className="bg-surface-container-lowest border border-outline-variant rounded px-2 py-1.5 text-on-surface"
                >
                  <option value="">Optional Wire Serial</option>
                  {wires.map((w) => (
                    <option key={w.serial} value={w.serial}>
                      {w.serial}
                    </option>
                  ))}
                </select>
                <input
                  type="text"
                  name="unit"
                  defaultValue="m"
                  placeholder="Unit (m, pcs, L)"
                  className="bg-surface-container-lowest border border-outline-variant rounded px-2 py-1.5 text-on-surface"
                />
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                <input
                  type="number"
                  step="0.01"
                  name="qtyOnHand"
                  required
                  placeholder="Initial Qty"
                  className="bg-surface-container-lowest border border-outline-variant rounded px-2 py-1.5 text-on-surface"
                />
                <input
                  type="number"
                  step="0.01"
                  name="minLevel"
                  required
                  placeholder="Min Level"
                  className="bg-surface-container-lowest border border-outline-variant rounded px-2 py-1.5 text-on-surface"
                />
                <input
                  type="number"
                  step="0.01"
                  name="unitCost"
                  required
                  placeholder="Unit Cost ($)"
                  className="bg-surface-container-lowest border border-outline-variant rounded px-2 py-1.5 text-on-surface"
                />
                <button
                  type="submit"
                  className="bg-secondary text-on-secondary rounded px-3 py-1.5 font-bold uppercase hover:bg-secondary-fixed transition-colors"
                >
                  Add Item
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
                  Record Stock Movement (Receive / Issue / Adjust)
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
                  <option value="">Select Inventory Item...</option>
                  {items.map((it) => (
                    <option key={it.id} value={it.id}>
                      {it.sku} — {it.name} (On Hand: {it.qty_on_hand} {it.unit})
                    </option>
                  ))}
                </select>
                <select
                  name="movementType"
                  defaultValue="receive"
                  className="bg-surface-container-lowest border border-outline-variant rounded px-2 py-1.5 text-on-surface"
                >
                  <option value="receive">receive (+)</option>
                  <option value="issue">issue (−)</option>
                  <option value="adjust">adjust (=)</option>
                </select>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-4 gap-2">
                <input
                  type="number"
                  step="0.01"
                  name="qty"
                  required
                  placeholder="Quantity"
                  className="bg-surface-container-lowest border border-outline-variant rounded px-2.5 py-1.5 text-on-surface"
                />
                <input
                  type="number"
                  name="referenceOpId"
                  placeholder="Op ID (optional)"
                  className="bg-surface-container-lowest border border-outline-variant rounded px-2.5 py-1.5 text-on-surface"
                />
                <input
                  type="text"
                  name="notes"
                  placeholder="Movement reason..."
                  className="bg-surface-container-lowest border border-outline-variant rounded px-2.5 py-1.5 text-on-surface"
                />
                <button
                  type="submit"
                  disabled={items.length === 0}
                  className="bg-primary text-on-primary rounded px-3 py-1.5 font-bold uppercase hover:bg-primary-fixed transition-colors disabled:opacity-50"
                >
                  Post Movement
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
            Warehouse Master Ledger (inventory_items)
          </h2>
          <span className="font-mono text-[11px] text-outline">
            Wire serials link directly between inventory and wire_kpis
          </span>
        </div>

        <div className="overflow-x-auto rounded-lg bg-surface-container-lowest">
          <table className="w-full text-left border-collapse text-body-sm">
            <thead>
              <tr className="bg-surface-container-low text-outline font-label-sm text-[11px] uppercase tracking-wider h-9">
                <th className="px-3 py-2">SKU</th>
                <th className="px-3 py-2">Description</th>
                <th className="px-3 py-2">Category</th>
                <th className="px-3 py-2">Wire Serial</th>
                <th className="px-3 py-2">Location</th>
                <th className="px-3 py-2 text-right">On Hand</th>
                <th className="px-3 py-2 text-right">Min Level</th>
                <th className="px-3 py-2 text-right">Unit Cost</th>
                <th className="px-3 py-2 text-right">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-surface-container-high/40 font-mono text-[12px]">
              {items.length === 0 ? (
                <tr>
                  <td colSpan={9} className="px-4 py-8 text-center text-outline">
                    No inventory items registered yet. Use the form above to add diamond wire reels, rollers, or consumables.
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
                        {item.category}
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
                      <td className="px-3 py-2.5 text-right text-on-surface font-bold">
                        {fmt(item.qty_on_hand, 2, item.unit)}
                      </td>
                      <td className="px-3 py-2.5 text-right text-outline">
                        {fmt(item.min_level, 2, item.unit)}
                      </td>
                      <td className="px-3 py-2.5 text-right text-tertiary">
                        ${fmt(item.unit_cost, 2)}
                      </td>
                      <td className="px-3 py-2.5 text-right">
                        <span
                          className={`px-2 py-0.5 rounded text-[10px] font-bold border ${
                            isLow
                              ? "text-warning bg-warning/15 border-warning/30"
                              : "text-tertiary bg-tertiary/10 border-tertiary/30"
                          }`}
                        >
                          {isLow ? "REORDER ALERT" : "IN STOCK"}
                        </span>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Recent Inventory Movements */}
      {movements.length > 0 && (
        <div className="bg-surface-container rounded-xl p-space-md border border-outline-variant/60 space-y-2">
          <h2 className="font-headline-sm text-headline-sm text-on-surface font-semibold">
            Recent Stock Movements (inventory_movements)
          </h2>
          <div className="overflow-x-auto rounded-lg bg-surface-container-lowest">
            <table className="w-full text-left border-collapse text-body-sm">
              <thead>
                <tr className="bg-surface-container-low text-outline font-label-sm text-[11px] uppercase tracking-wider h-8">
                  <th className="px-3 py-1.5">Timestamp</th>
                  <th className="px-3 py-1.5">Item</th>
                  <th className="px-3 py-1.5">Type</th>
                  <th className="px-3 py-1.5 text-right">Qty</th>
                  <th className="px-3 py-1.5">Operation</th>
                  <th className="px-3 py-1.5">Notes</th>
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
                      {m.movement_type}
                    </td>
                    <td className="px-3 py-2 text-right font-bold text-on-surface">
                      {fmt(m.qty, 2)}
                    </td>
                    <td className="px-3 py-2 text-outline">
                      {m.reference_op_id ? `OP #${m.reference_op_id}` : "—"}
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
