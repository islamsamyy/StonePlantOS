"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireRole } from "@/lib/auth";
import { createUserServerClient } from "@/lib/supabase/server";
import type { ActionResult } from "@/lib/platform-config";

const createItemSchema = z.object({
  sku: z.string().trim().min(2).max(60),
  name: z.string().trim().min(2).max(160),
  // Flexible string so custom categories added in Settings -> Dropdowns work cleanly
  category: z.string().trim().min(1).max(60),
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

const updateItemSchema = z.object({
  id: z.coerce.number().int().positive(),
  sku: z.string().trim().min(2).max(60).optional(),
  name: z.string().trim().min(2).max(160).optional(),
  category: z.string().trim().min(1).max(60).optional(),
  unit: z.string().trim().min(1).max(20).optional(),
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
  ).optional(),
});

const createLocationSchema = z.object({
  code: z
    .string()
    .trim()
    .min(2, "Location code required (e.g. WH-A1)")
    .max(32)
    .transform((v) => v.toUpperCase()),
  name: z.string().trim().min(2, "Location name required").max(120),
  zoneType: z.string().trim().min(2).max(60).default("warehouse"),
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

export async function updateInventoryItemAction(
  _prev: ActionResult | null,
  formData: FormData
): Promise<ActionResult> {
  try {
    await requireRole(["admin", "supervisor"]);
    const rawSku = formData.get("sku");
    const rawName = formData.get("name");
    const rawCategory = formData.get("category");
    const rawUnit = formData.get("unit");
    const hasWireSerial = formData.has("wireSerial");

    const parsed = updateItemSchema.safeParse({
      id: formData.get("id"),
      sku: typeof rawSku === "string" && rawSku.trim() ? rawSku : undefined,
      name: typeof rawName === "string" && rawName.trim() ? rawName : undefined,
      category:
        typeof rawCategory === "string" && rawCategory.trim()
          ? rawCategory
          : undefined,
      unit: typeof rawUnit === "string" && rawUnit.trim() ? rawUnit : undefined,
      minLevel: formData.get("minLevel"),
      unitCost: formData.get("unitCost"),
      locationId: formData.get("locationId"),
      wireSerial: hasWireSerial ? formData.get("wireSerial") : undefined,
    });
    if (!parsed.success) {
      return {
        ok: false,
        message: parsed.error.issues[0]?.message ?? "Invalid item update.",
      };
    }

    const d = parsed.data;
    const patch = {
      min_level: d.minLevel,
      unit_cost: d.unitCost,
      location_id: d.locationId,
      updated_at: new Date().toISOString(),
      ...(d.sku !== undefined ? { sku: d.sku } : {}),
      ...(d.name !== undefined ? { name: d.name } : {}),
      ...(d.category !== undefined ? { category: d.category } : {}),
      ...(d.unit !== undefined ? { unit: d.unit } : {}),
      ...(hasWireSerial ? { wire_serial: d.wireSerial ?? null } : {}),
    };

    const supabase = await createUserServerClient();
    const { error } = await supabase
      .from("inventory_items")
      .update(patch)
      .eq("id", d.id);

    if (error) return { ok: false, message: error.message };
    revalidatePath("/dashboard/inventory");
    return { ok: true, message: "Inventory item updated." };
  } catch (err) {
    return {
      ok: false,
      message: err instanceof Error ? err.message : "Failed to update SKU.",
    };
  }
}

export async function deleteInventoryItemAction(
  id: number
): Promise<ActionResult> {
  try {
    await requireRole(["admin", "supervisor"]);
    if (!Number.isFinite(id) || id <= 0) {
      return { ok: false, message: "Invalid inventory item ID." };
    }

    const supabase = await createUserServerClient();
    const { error } = await supabase
      .from("inventory_items")
      .delete()
      .eq("id", id);

    if (error) return { ok: false, message: error.message };
    revalidatePath("/dashboard/inventory");
    return { ok: true, message: "Inventory item deleted." };
  } catch (err) {
    return {
      ok: false,
      message: err instanceof Error ? err.message : "Failed to delete item.",
    };
  }
}

export async function updateWarehouseLocationAction(
  _prev: ActionResult | null,
  formData: FormData
): Promise<ActionResult> {
  try {
    await requireRole(["admin", "supervisor"]);
    const id = Number(formData.get("id"));
    if (!Number.isFinite(id) || id <= 0) {
      return { ok: false, message: "Invalid location ID." };
    }
    const parsed = createLocationSchema.safeParse({
      code: formData.get("code"),
      name: formData.get("name"),
      zoneType: formData.get("zoneType") || "warehouse",
    });
    if (!parsed.success) {
      return {
        ok: false,
        message: parsed.error.issues[0]?.message ?? "Invalid warehouse location.",
      };
    }

    const supabase = await createUserServerClient();
    const { error } = await supabase
      .from("inventory_locations")
      .update({
        code: parsed.data.code,
        name: parsed.data.name,
        zone_type: parsed.data.zoneType,
      })
      .eq("id", id);

    if (error) return { ok: false, message: error.message };
    revalidatePath("/dashboard/inventory");
    return { ok: true, message: `Warehouse "${parsed.data.name}" updated.` };
  } catch (err) {
    return {
      ok: false,
      message: err instanceof Error ? err.message : "Failed to update location.",
    };
  }
}

export async function createWarehouseLocationAction(
  _prev: ActionResult | null,
  formData: FormData
): Promise<ActionResult> {
  try {
    await requireRole(["admin", "supervisor"]);
    const parsed = createLocationSchema.safeParse({
      code: formData.get("code"),
      name: formData.get("name"),
      zoneType: formData.get("zoneType") || "warehouse",
    });
    if (!parsed.success) {
      return {
        ok: false,
        message: parsed.error.issues[0]?.message ?? "Invalid warehouse location.",
      };
    }

    const supabase = await createUserServerClient();
    const { error } = await supabase.from("inventory_locations").insert({
      code: parsed.data.code,
      name: parsed.data.name,
      zone_type: parsed.data.zoneType,
    });

    if (error) return { ok: false, message: error.message };
    revalidatePath("/dashboard/inventory");
    return { ok: true, message: `Warehouse "${parsed.data.name}" added.` };
  } catch (err) {
    return {
      ok: false,
      message: err instanceof Error ? err.message : "Failed to add location.",
    };
  }
}

export async function deleteWarehouseLocationAction(
  _prev: ActionResult | null,
  formData: FormData
): Promise<ActionResult> {
  try {
    await requireRole(["admin", "supervisor"]);
    const id = Number(formData.get("id"));
    if (!Number.isFinite(id) || id <= 0) {
      return { ok: false, message: "Invalid location ID." };
    }

    const supabase = await createUserServerClient();
    const { error } = await supabase
      .from("inventory_locations")
      .delete()
      .eq("id", id);

    if (error) return { ok: false, message: error.message };
    revalidatePath("/dashboard/inventory");
    return { ok: true, message: "Warehouse location removed." };
  } catch (err) {
    return {
      ok: false,
      message: err instanceof Error ? err.message : "Failed to remove location.",
    };
  }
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

  revalidatePath("/dashboard/inventory");
}
