"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireRole } from "@/lib/auth";
import { createUserServerClient } from "@/lib/supabase/server";
import type { ActionResult } from "@/lib/platform-config";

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
    initialLengthM: z.preprocess(
      (v) => (v === "" || v === null || v === undefined ? null : Number(v)),
      z.number().positive().max(200000).nullable()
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
  _prev: ActionResult | null,
  formData: FormData
): Promise<ActionResult> {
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
    revalidatePath("/dashboard/inventory");
    revalidatePath("/dashboard/operations");
    return {
      ok: true,
      message: `Diamond wire "${parsed.data.serial}" registered.`,
    };
  } catch (err) {
    return {
      ok: false,
      message: err instanceof Error ? err.message : "Failed to register wire.",
    };
  }
}

export async function updateWireAction(
  _prev: ActionResult | null,
  formData: FormData
): Promise<ActionResult> {
  try {
    await requireRole(["admin", "supervisor"]);

    const parsed = updateWireSchema.safeParse({
      id: formData.get("id"),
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

    const supabase = await createUserServerClient();
    const { error } = await supabase
      .from("wires")
      .update({
        initial_length_m: parsed.data.initialLengthM,
        bead_diameter_initial_mm: parsed.data.beadInitialMm,
        bead_diameter_min_mm: parsed.data.beadMinMm,
        status: parsed.data.status,
      })
      .eq("id", parsed.data.id);

    if (error) {
      return { ok: false, message: error.message };
    }

    revalidatePath("/dashboard/wires");
    revalidatePath("/dashboard/inventory");
    return { ok: true, message: "Wire lifecycle specs updated." };
  } catch (err) {
    return {
      ok: false,
      message: err instanceof Error ? err.message : "Failed to update wire.",
    };
  }
}
