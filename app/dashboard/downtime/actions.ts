"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireRole } from "@/lib/auth";
import { createUserServerClient } from "@/lib/supabase/server";
import type { ActionResult } from "@/lib/platform-config";

const saveDowntimeReasonSchema = z.object({
  operationId: z.coerce.number().int().positive(),
  category: z.string().trim().min(1).max(80),
  reason: z.string().trim().max(300).optional(),
});

export async function saveDowntimeReasonResultAction(
  formData: FormData
): Promise<ActionResult> {
  try {
    const actor = await requireRole(["admin", "supervisor", "operator"]);

    const parsed = saveDowntimeReasonSchema.safeParse({
      operationId: formData.get("operationId"),
      category: formData.get("category"),
      reason: formData.get("reason") || undefined,
    });

    if (!parsed.success) {
      return {
        ok: false,
        message:
          parsed.error.issues[0]?.message ?? "Invalid downtime reason input.",
      };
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
      return { ok: false, message: error.message };
    }

    revalidatePath("/dashboard/downtime");
    revalidatePath("/dashboard");
    return {
      ok: true,
      message: `Downtime reason saved for OP #${parsed.data.operationId}.`,
    };
  } catch (err) {
    return {
      ok: false,
      message:
        err instanceof Error ? err.message : "Failed to save downtime reason.",
    };
  }
}

export async function saveDowntimeReasonAction(formData: FormData) {
  const res = await saveDowntimeReasonResultAction(formData);
  if (!res.ok) {
    throw new Error(res.message);
  }
}
