"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireRole } from "@/lib/auth";
import { createUserServerClient } from "@/lib/supabase/server";
import type { ActionResult } from "@/lib/platform-config";

export interface WireActionResult extends ActionResult {
  serial?: string;
}

const createWireSchema = z
  .object({
    serial: z
      .string()
      .trim()
      .min(2, "Wire serial is required")
      .max(64)
      .transform((v) => v.toUpperCase().replace(/\s+/g, "")),
    initialLengthM: z.preprocess(
      (v) => (v === "" || v === null || v === undefined ? null : Number(v)),
      z.number().positive("Initial length must be > 0").max(200000).nullable()
    ),
    beadInitialMm: z.coerce.number().min(3).max(20).default(7.3),
    beadMinMm: z.coerce.number().min(2).max(18).default(6.1),
    status: z.enum(["active", "warning", "retired"]).default("active"),
  })
  .refine((d) => d.beadInitialMm > d.beadMinMm, {
    message: "Initial bead diameter must be greater than min retirement diameter.",
    path: ["beadMinMm"],
  });

const updateWireSchema = z
  .object({
    id: z.coerce.number().int().positive(),
    serial: z
      .string()
      .trim()
      .min(2, "Wire serial must be at least 2 characters")
      .max(64)
      .transform((v) => v.toUpperCase().replace(/\s+/g, ""))
      .optional(),
    initialLengthM: z.preprocess(
      (v) => (v === "" || v === null || v === undefined ? null : Number(v)),
      z.number().positive("Initial length must be > 0").max(200000).nullable()
    ),
    beadInitialMm: z.coerce.number().min(3).max(20),
    beadMinMm: z.coerce.number().min(2).max(18),
    status: z.enum(["active", "warning", "retired"]),
  })
  .refine((d) => d.beadInitialMm > d.beadMinMm, {
    message: "Initial bead diameter must be greater than min diameter.",
    path: ["beadMinMm"],
  });

export async function createWireAction(
  _prev: WireActionResult | null,
  formData: FormData
): Promise<WireActionResult> {
  try {
    await requireRole(["admin", "supervisor"]);

    const parsed = createWireSchema.safeParse({
      serial: formData.get("serial"),
      initialLengthM: formData.get("initialLengthM"),
      beadInitialMm: formData.get("beadInitialMm") || 7.3,
      beadMinMm: formData.get("beadMinMm") || 6.1,
      status: formData.get("status") || "active",
    });

    if (!parsed.success) {
      return {
        ok: false,
        message: parsed.error.issues[0]?.message ?? "Invalid wire parameters.",
      };
    }

    const supabase = await createUserServerClient();
    const { error } = await supabase.from("wires").insert({
      serial: parsed.data.serial,
      initial_length_m: parsed.data.initialLengthM,
      bead_diameter_initial_mm: parsed.data.beadInitialMm,
      bead_diameter_min_mm: parsed.data.beadMinMm,
      status: parsed.data.status,
    });

    if (error) {
      return {
        ok: false,
        message: error.message.includes("duplicate")
          ? `Wire serial "${parsed.data.serial}" already exists.`
          : error.message,
      };
    }

    revalidatePath("/dashboard/wires");
    revalidatePath(`/dashboard/wires/${encodeURIComponent(parsed.data.serial)}`);
    revalidatePath("/dashboard/inventory");
    revalidatePath("/dashboard/operations");
    return {
      ok: true,
      message: `Diamond wire "${parsed.data.serial}" registered.`,
      serial: parsed.data.serial,
    };
  } catch (err) {
    return {
      ok: false,
      message: err instanceof Error ? err.message : "Failed to register wire.",
    };
  }
}

export async function updateWireAction(
  _prev: WireActionResult | null,
  formData: FormData
): Promise<WireActionResult> {
  try {
    await requireRole(["admin", "supervisor"]);

    const rawSerial = formData.get("serial");
    const parsed = updateWireSchema.safeParse({
      id: formData.get("id"),
      serial:
        typeof rawSerial === "string" && rawSerial.trim().length > 0
          ? rawSerial
          : undefined,
      initialLengthM: formData.get("initialLengthM"),
      beadInitialMm: formData.get("beadInitialMm"),
      beadMinMm: formData.get("beadMinMm"),
      status: formData.get("status"),
    });

    if (!parsed.success) {
      return {
        ok: false,
        message: parsed.error.issues[0]?.message ?? "Invalid wire update.",
      };
    }

    const d = parsed.data;
    const supabase = await createUserServerClient();

    const { data: existing, error: fetchErr } = await supabase
      .from("wires")
      .select("id, serial")
      .eq("id", d.id)
      .maybeSingle();

    if (fetchErr || !existing) {
      return {
        ok: false,
        message: fetchErr?.message ?? "Wire not found.",
      };
    }

    const nextSerial = d.serial ?? existing.serial;
    const isRename = nextSerial !== existing.serial;

    if (isRename) {
      const { data: conflict } = await supabase
        .from("wires")
        .select("id")
        .eq("serial", nextSerial)
        .neq("id", d.id)
        .maybeSingle();

      if (conflict) {
        return {
          ok: false,
          message: `Wire serial "${nextSerial}" already exists.`,
        };
      }
    }

    // If renaming, temporarily detach any inventory_items referencing the old serial
    // because inventory_items.wire_serial FK does not have ON UPDATE CASCADE.
    let linkedInventoryIds: number[] = [];
    if (isRename) {
      const { data: invRows } = await supabase
        .from("inventory_items")
        .select("id")
        .eq("wire_serial", existing.serial);

      linkedInventoryIds = (invRows ?? []).map((r) => r.id);
      if (linkedInventoryIds.length > 0) {
        await supabase
          .from("inventory_items")
          .update({ wire_serial: null })
          .in("id", linkedInventoryIds);
      }
    }

    const { error } = await supabase
      .from("wires")
      .update({
        serial: nextSerial,
        initial_length_m: d.initialLengthM,
        bead_diameter_initial_mm: d.beadInitialMm,
        bead_diameter_min_mm: d.beadMinMm,
        status: d.status,
      })
      .eq("id", d.id);

    if (error) {
      // Restore detached inventory links on failure
      if (linkedInventoryIds.length > 0) {
        await supabase
          .from("inventory_items")
          .update({ wire_serial: existing.serial })
          .in("id", linkedInventoryIds);
      }
      return {
        ok: false,
        message: error.message.includes("duplicate")
          ? `Wire serial "${nextSerial}" already exists.`
          : error.message,
      };
    }

    if (linkedInventoryIds.length > 0) {
      await supabase
        .from("inventory_items")
        .update({ wire_serial: nextSerial })
        .in("id", linkedInventoryIds);
    }

    revalidatePath("/dashboard/wires");
    revalidatePath(`/dashboard/wires/${encodeURIComponent(existing.serial)}`);
    if (isRename) {
      revalidatePath(`/dashboard/wires/${encodeURIComponent(nextSerial)}`);
    }
    revalidatePath("/dashboard/inventory");
    revalidatePath("/dashboard/operations");
    revalidatePath("/dashboard");

    return {
      ok: true,
      message: `Wire "${nextSerial}" updated.`,
      serial: nextSerial,
    };
  } catch (err) {
    return {
      ok: false,
      message: err instanceof Error ? err.message : "Failed to update wire.",
    };
  }
}

export async function deleteWireAction(id: number): Promise<WireActionResult> {
  try {
    await requireRole(["admin", "supervisor"]);

    if (!Number.isFinite(id) || id <= 0) {
      return { ok: false, message: "Invalid wire ID." };
    }

    const supabase = await createUserServerClient();

    const { data: existing, error: fetchErr } = await supabase
      .from("wires")
      .select("id, serial")
      .eq("id", id)
      .maybeSingle();

    if (fetchErr || !existing) {
      return { ok: false, message: fetchErr?.message ?? "Wire not found." };
    }

    const { count: linkedOpsCount, error: countErr } = await supabase
      .from("operation_wire")
      .select("operation_id", { count: "exact", head: true })
      .eq("wire_id", id);

    if (countErr) {
      return { ok: false, message: countErr.message };
    }

    if ((linkedOpsCount ?? 0) > 0) {
      return {
        ok: false,
        message: `Cannot delete wire "${existing.serial}" because it is linked to ${linkedOpsCount} operation(s). Mark it as Retired instead.`,
      };
    }

    const { error } = await supabase.from("wires").delete().eq("id", id);
    if (error) {
      return { ok: false, message: error.message };
    }

    revalidatePath("/dashboard/wires");
    revalidatePath(`/dashboard/wires/${encodeURIComponent(existing.serial)}`);
    revalidatePath("/dashboard/inventory");
    revalidatePath("/dashboard/operations");
    revalidatePath("/dashboard");

    return {
      ok: true,
      message: `Wire "${existing.serial}" deleted.`,
      serial: existing.serial,
    };
  } catch (err) {
    return {
      ok: false,
      message: err instanceof Error ? err.message : "Failed to delete wire.",
    };
  }
}


export async function mergeWiresAction(
  sourceId: number,
  targetId: number
): Promise<WireActionResult> {
  try {
    await requireRole(["admin", "supervisor"]);

    if (
      !Number.isFinite(sourceId) ||
      !Number.isFinite(targetId) ||
      sourceId <= 0 ||
      targetId <= 0
    ) {
      return { ok: false, message: "Select both a duplicate and target wire." };
    }
    if (sourceId === targetId) {
      return { ok: false, message: "Source and target wires must be different." };
    }

    const supabase = await createUserServerClient();
    const { data: rows, error: fetchErr } = await supabase
      .from("wires")
      .select("id, serial")
      .in("id", [sourceId, targetId]);

    if (fetchErr) return { ok: false, message: fetchErr.message };

    const source = (rows ?? []).find((r) => r.id === sourceId);
    const target = (rows ?? []).find((r) => r.id === targetId);
    if (!source || !target) {
      return { ok: false, message: "Source or target wire not found." };
    }

    const updates = await Promise.all([
      supabase
        .from("operation_wire")
        .update({ wire_id: target.id })
        .eq("wire_id", source.id),
      supabase
        .from("inventory_items")
        .update({ wire_serial: target.serial })
        .eq("wire_serial", source.serial),
    ]);

    const firstErr = updates.find((r) => r.error)?.error;
    if (firstErr) return { ok: false, message: firstErr.message };

    const { error: delErr } = await supabase
      .from("wires")
      .delete()
      .eq("id", source.id);

    if (delErr) return { ok: false, message: delErr.message };

    revalidatePath("/dashboard/wires");
    revalidatePath(`/dashboard/wires/${encodeURIComponent(source.serial)}`);
    revalidatePath(`/dashboard/wires/${encodeURIComponent(target.serial)}`);
    revalidatePath("/dashboard/inventory");
    revalidatePath("/dashboard/operations");
    revalidatePath("/dashboard");

    return {
      ok: true,
      message: `Merged wire "${source.serial}" into "${target.serial}". All operations reassigned.`,
      serial: target.serial,
    };
  } catch (err) {
    return {
      ok: false,
      message: err instanceof Error ? err.message : "Failed to merge wires.",
    };
  }
}
