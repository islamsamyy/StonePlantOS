"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireRole } from "@/lib/auth";
import { createUserServerClient } from "@/lib/supabase/server";

const updateRuleSchema = z.object({
  ruleId: z.coerce.number().int().positive(),
  warnThreshold: z.coerce.number().nonnegative(),
  critThreshold: z.coerce.number().nonnegative(),
  enabled: z.preprocess((v) => v === "true" || v === "on", z.boolean()),
});

const createAlertWorkOrderSchema = z.object({
  machineCode: z.string().trim().min(1).max(60),
  title: z.string().trim().min(2).max(160),
  description: z.string().trim().optional(),
  priority: z.enum(["low", "normal", "high", "critical"]),
  operationId: z.preprocess(
    (v) => (v === "" || v === null || v === undefined ? null : Number(v)),
    z.number().int().positive().nullable()
  ),
});

export async function updateAlertRuleAction(formData: FormData) {
  await requireRole(["admin", "supervisor"]);

  const parsed = updateRuleSchema.safeParse({
    ruleId: formData.get("ruleId"),
    warnThreshold: formData.get("warnThreshold"),
    critThreshold: formData.get("critThreshold"),
    enabled: formData.get("enabled"),
  });

  if (!parsed.success) {
    throw new Error(
      parsed.error.issues[0]?.message ?? "Invalid alert rule values"
    );
  }

  const supabase = await createUserServerClient();
  const { error } = await supabase
    .from("machine_alert_rules")
    .update({
      warn_threshold: parsed.data.warnThreshold,
      crit_threshold: parsed.data.critThreshold,
      enabled: parsed.data.enabled,
      updated_at: new Date().toISOString(),
    })
    .eq("id", parsed.data.ruleId);

  if (error) {
    throw new Error(error.message);
  }

  revalidatePath("/dashboard/machine-health");
}

export async function createAlertWorkOrderAction(formData: FormData) {
  const actor = await requireRole(["admin", "supervisor"]);

  const parsed = createAlertWorkOrderSchema.safeParse({
    machineCode: formData.get("machineCode") || "SAW-01",
    title: formData.get("title"),
    description: formData.get("description") || undefined,
    priority: formData.get("priority"),
    operationId: formData.get("operationId"),
  });

  if (!parsed.success) {
    throw new Error(
      parsed.error.issues[0]?.message ?? "Invalid work order data"
    );
  }

  const woNumber = `WO-${Date.now().toString().slice(-6)}`;

  const supabase = await createUserServerClient();
  const { error } = await supabase.from("work_orders").insert({
    wo_number: woNumber,
    machine_code: parsed.data.machineCode,
    title: parsed.data.title,
    description: parsed.data.description ?? null,
    priority: parsed.data.priority,
    status: "open",
    operation_id: parsed.data.operationId,
    created_by: actor.id,
  });

  if (error) {
    throw new Error(error.message);
  }

  revalidatePath("/dashboard/machine-health");
  revalidatePath("/dashboard/maintenance");
}
