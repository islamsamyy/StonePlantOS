"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { safeAction } from "@/lib/safe-action";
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
  return safeAction(
    ["admin", "supervisor", "operator"],
    async (userId) => {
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
          updated_by: userId,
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
    },
    "Failed to save downtime reason."
  );
}
