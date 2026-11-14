"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireRole } from "@/lib/auth";
import { createUserServerClient } from "@/lib/supabase/server";

const createItemSchema = z.object({
  sku: z.string().trim().min(2).max(60),
  name: z.string().trim().min(2).max(160),
  category: z.enum([
    "diamond_wire",
    "guide_roller",
    "diamond_beads",
    "coolant",
    "mechanical_spare",
    "other",
  ]),
  unit: z.string().trim().min(1).max(20),
  qtyOnHand: z.coerce.number().min(0),
  minLevel: z.coerce.number().min(0),
  unitCost: z.coerce.number().min(0),
  locationId: z.preprocess(
    (v) => (v === "" || v === null || v === undefined ? null : Number(v)),
    z.number().int().positive().nullable()
  ),
  wireSerial: z.preprocess(
    (v) =>
      typeof v === "string" && v.trim().length > 0 ? v.trim() : null,
    z.string().nullable()
  ),
});

const recordMovementSchema = z.object({
  itemId: z.coerce.number().int().positive(),
  movementType: z.enum(["receive", "issue", "adjust"]),
  qty: z.coerce.number().positive(),
  referenceOpId: z.preprocess(
    (v) => (v === "" || v === null || v === undefined ? null : Number(v)),
    z.number().int().positive().nullable()
  ),
  notes: z.string().trim().max(240).optional(),
});

export async function createInventoryItemAction(formData: FormData) {
  await requireRole(["admin", "supervisor"]);

  const parsed = createItemSchema.safeParse({
    sku: formData.get("sku"),
    name: formData.get("name"),
    category: formData.get("category"),
    unit: formData.get("unit") || "m",
    qtyOnHand: formData.get("qtyOnHand"),
    minLevel: formData.get("minLevel"),
    unitCost: formData.get("unitCost"),
    locationId: formData.get("locationId"),
    wireSerial: formData.get("wireSerial"),
  });

  if (!parsed.success) {
    throw new Error(parsed.error.issues[0]?.message ?? "Invalid inventory item");
  }

  const supabase = await createUserServerClient();
  const { error } = await supabase.from("inventory_items").insert({
    sku: parsed.data.sku,
    name: parsed.data.name,
    category: parsed.data.category,
    unit: parsed.data.unit,
    qty_on_hand: parsed.data.qtyOnHand,
    min_level: parsed.data.minLevel,
    unit_cost: parsed.data.unitCost,
    location_id: parsed.data.locationId,
    wire_serial: parsed.data.wireSerial,
  });

  if (error) {
    throw new Error(error.message);
  }

  revalidatePath("/dashboard/inventory");
}

export async function recordInventoryMovementAction(formData: FormData) {
  const actor = await requireRole(["admin", "supervisor", "operator"]);

  const parsed = recordMovementSchema.safeParse({
    itemId: formData.get("itemId"),
    movementType: formData.get("movementType"),
    qty: formData.get("qty"),
    referenceOpId: formData.get("referenceOpId"),
    notes: formData.get("notes") || undefined,
  });

  if (!parsed.success) {
    throw new Error(
      parsed.error.issues[0]?.message ?? "Invalid inventory movement"
    );
  }

  const supabase = await createUserServerClient();

  const { data: item, error: itemErr } = await supabase
    .from("inventory_items")
    .select("qty_on_hand")
    .eq("id", parsed.data.itemId)
    .single();

  if (itemErr || !item) {
    throw new Error(itemErr?.message ?? "Inventory item not found");
  }

  const currentQty = item.qty_on_hand ?? 0;
  const nextQty =
    parsed.data.movementType === "receive"
      ? currentQty + parsed.data.qty
      : parsed.data.movementType === "issue"
      ? Math.max(0, currentQty - parsed.data.qty)
      : parsed.data.qty;

  const { error: movErr } = await supabase.from("inventory_movements").insert({
    item_id: parsed.data.itemId,
    movement_type: parsed.data.movementType,
    qty: parsed.data.qty,
    reference_op_id: parsed.data.referenceOpId,
    notes: parsed.data.notes ?? null,
    created_by: actor.id,
  });

  if (movErr) {
    throw new Error(movErr.message);
  }

  const { error: updErr } = await supabase
    .from("inventory_items")
    .update({
      qty_on_hand: nextQty,
      updated_at: new Date().toISOString(),
    })
    .eq("id", parsed.data.itemId);

  if (updErr) {
    throw new Error(updErr.message);
  }

  revalidatePath("/dashboard/inventory");
}
