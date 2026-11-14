"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireRole } from "@/lib/auth";
import { createUserServerClient } from "@/lib/supabase/server";

const updateSettingsSchema = z.object({
  slabFactor: z.coerce.number().int().min(10).max(200),
  reversalOverheadMin: z.coerce.number().min(0).max(10),
  telemetrySamplingSec: z.coerce.number().int().min(10).max(600),
});

const updateGrooveSchema = z.object({
  grooveSet: z.coerce.number().int().min(1).max(12),
  status: z.enum(["active", "maintenance", "retired"]),
  maxUses: z.coerce.number().int().min(1).max(500),
  notes: z.string().trim().max(200).optional(),
});

export async function updateFactorySettingsAction(formData: FormData) {
  await requireRole(["admin", "supervisor"]);

  const parsed = updateSettingsSchema.safeParse({
    slabFactor: formData.get("slabFactor"),
    reversalOverheadMin: formData.get("reversalOverheadMin"),
    telemetrySamplingSec: formData.get("telemetrySamplingSec"),
  });

  if (!parsed.success) {
    throw new Error(
      parsed.error.issues[0]?.message ?? "Invalid settings values"
    );
  }

  const supabase = await createUserServerClient();
  const { error } = await supabase
    .from("settings")
    .update({
      slab_factor: parsed.data.slabFactor,
      reversal_overhead_min: parsed.data.reversalOverheadMin,
      telemetry_sampling_sec: parsed.data.telemetrySamplingSec,
      updated_at: new Date().toISOString(),
    })
    .eq("id", 1);

  if (error) {
    throw new Error(error.message);
  }

  revalidatePath("/dashboard/settings");
  revalidatePath("/dashboard/stones");
  revalidatePath("/dashboard/downtime");
}

export async function updateRollerGrooveAction(formData: FormData) {
  await requireRole(["admin", "supervisor"]);

  const parsed = updateGrooveSchema.safeParse({
    grooveSet: formData.get("grooveSet"),
    status: formData.get("status"),
    maxUses: formData.get("maxUses"),
    notes: formData.get("notes") || undefined,
  });

  if (!parsed.success) {
    throw new Error(
      parsed.error.issues[0]?.message ?? "Invalid groove parameters"
    );
  }

  const supabase = await createUserServerClient();
  const { error } = await supabase
    .from("roller_grooves")
    .update({
      status: parsed.data.status,
      max_uses: parsed.data.maxUses,
      notes: parsed.data.notes ?? null,
    })
    .eq("groove_set", parsed.data.grooveSet);

  if (error) {
    throw new Error(error.message);
  }

  revalidatePath("/dashboard/settings");
  revalidatePath("/dashboard/inventory");
}
