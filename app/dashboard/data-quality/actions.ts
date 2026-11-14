"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireRole } from "@/lib/auth";
import { createUserServerClient } from "@/lib/supabase/server";

const resolveCheckSchema = z.object({
  checkId: z.coerce.number().int().positive(),
  status: z.enum(["Open", "Confirmed", "Fixed", "Ignored"]),
  operationId: z.coerce.number().int().optional(),
});

const bulkResolveSchema = z.object({
  status: z.enum(["Confirmed", "Fixed", "Ignored"]),
  severity: z.enum(["ALL", "Error", "Check", "Info"]).optional(),
});

export async function updateCheckStatusAction(formData: FormData) {
  const actor = await requireRole(["admin", "supervisor"]);

  const parsed = resolveCheckSchema.safeParse({
    checkId: formData.get("checkId"),
    status: formData.get("status"),
    operationId: formData.get("operationId") || undefined,
  });

  if (!parsed.success) {
    throw new Error(parsed.error.issues[0]?.message ?? "Invalid check status update");
  }

  const supabase = await createUserServerClient();
  const { error } = await supabase
    .from("data_checks")
    .update({
      status: parsed.data.status,
      resolved_by: actor.id,
      resolved_at: new Date().toISOString(),
    })
    .eq("id", parsed.data.checkId);

  if (error) {
    throw new Error(error.message);
  }

  revalidatePath("/dashboard/data-quality");
  revalidatePath("/dashboard");
  if (parsed.data.operationId) {
    revalidatePath(`/dashboard/operations/${parsed.data.operationId}`);
  }
}

export async function bulkResolveChecksAction(formData: FormData) {
  const actor = await requireRole(["admin", "supervisor"]);

  const parsed = bulkResolveSchema.safeParse({
    status: formData.get("status"),
    severity: formData.get("severity") || "ALL",
  });

  if (!parsed.success) {
    throw new Error("Invalid bulk check resolution input");
  }

  const supabase = await createUserServerClient();
  let query = supabase
    .from("data_checks")
    .update({
      status: parsed.data.status,
      resolved_by: actor.id,
      resolved_at: new Date().toISOString(),
    })
    .eq("status", "Open");

  if (parsed.data.severity && parsed.data.severity !== "ALL") {
    query = query.eq("severity", parsed.data.severity);
  }

  const { error } = await query;
  if (error) {
    throw new Error(error.message);
  }

  revalidatePath("/dashboard/data-quality");
  revalidatePath("/dashboard");
}

