"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireRole } from "@/lib/auth";
import { createUserServerClient } from "@/lib/supabase/server";

const saveDowntimeReasonSchema = z.object({
  operationId: z.coerce.number().int().positive(),
  category: z.string().trim().min(1).max(80),
  reason: z.string().trim().max(300).optional(),
});

export async function saveDowntimeReasonAction(formData: FormData) {
  const actor = await requireRole(["admin", "supervisor", "operator"]);

  const parsed = saveDowntimeReasonSchema.safeParse({
    operationId: formData.get("operationId"),
    category: formData.get("category"),
    reason: formData.get("reason") || undefined,
  });

  if (!parsed.success) {
    throw new Error(parsed.error.issues[0]?.message ?? "Invalid downtime reason");
  }

  const supabase = await createUserServerClient();
  const { error } = await supabase.from("downtime_reasons").upsert(
    {
      operation_id: parsed.data.operationId,
      category: parsed.data.category,
      reason: parsed.data.reason ?? null,
      updated_by: actor.id,
      updated_at: new Date().toISOString(),
    },
    { onConflict: "operation_id" }
  );

  if (error) {
    throw new Error(error.message);
  }

  revalidatePath("/dashboard/downtime");
  revalidatePath("/dashboard");
}

