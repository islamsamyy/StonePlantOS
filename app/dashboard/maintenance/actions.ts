"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireRole } from "@/lib/auth";
import { createUserServerClient } from "@/lib/supabase/server";

const createTaskSchema = z.object({
  machineName: z.string().trim().min(1).max(60),
  title: z.string().trim().min(2).max(160),
  triggerType: z.enum(["hours", "area_m2", "calendar_days", "telemetry_alert"]),
  triggerInterval: z.coerce.number().positive(),
});

const createWorkOrderSchema = z.object({
  machineName: z.string().trim().min(1).max(60),
  title: z.string().trim().min(2).max(160),
  description: z.string().trim().max(300).optional(),
  priority: z.enum(["low", "medium", "high", "critical"]),
  assignedTo: z.string().trim().max(80).optional(),
});

const updateWorkOrderStatusSchema = z.object({
  workOrderId: z.coerce.number().int().positive(),
  status: z.enum(["open", "in_progress", "completed", "cancelled"]),
});

export async function createMaintenanceTaskAction(formData: FormData) {
  await requireRole(["admin", "supervisor"]);

  const parsed = createTaskSchema.safeParse({
    machineName: formData.get("machineName"),
    title: formData.get("title"),
    triggerType: formData.get("triggerType"),
    triggerInterval: formData.get("triggerInterval"),
  });

  if (!parsed.success) {
    throw new Error(parsed.error.issues[0]?.message ?? "Invalid maintenance task");
  }

  const supabase = await createUserServerClient();
  const { error } = await supabase.from("maintenance_tasks").insert({
    code: `PM-${Date.now().toString().slice(-5)}`,
    machine_code: parsed.data.machineName,
    title: parsed.data.title,
    trigger_type: parsed.data.triggerType,
    interval_value: parsed.data.triggerInterval,
    status: "scheduled",
  });

  if (error) {
    throw new Error(error.message);
  }

  revalidatePath("/dashboard/maintenance");
}

export async function createWorkOrderAction(formData: FormData) {
  const actor = await requireRole(["admin", "supervisor"]);

  const parsed = createWorkOrderSchema.safeParse({
    machineName: formData.get("machineName"),
    title: formData.get("title"),
    description: formData.get("description") || undefined,
    priority: formData.get("priority"),
    assignedTo: formData.get("assignedTo") || undefined,
  });

  if (!parsed.success) {
    throw new Error(parsed.error.issues[0]?.message ?? "Invalid work order");
  }

  const supabase = await createUserServerClient();
  const { error } = await supabase.from("work_orders").insert({
    wo_number: `WO-${Date.now().toString().slice(-6)}`,
    machine_code: parsed.data.machineName,
    title: parsed.data.title,
    description: parsed.data.description ?? null,
    priority: parsed.data.priority,
    assigned_to: parsed.data.assignedTo ?? null,
    status: "open",
    created_by: actor.id,
  });

  if (error) {
    throw new Error(error.message);
  }

  revalidatePath("/dashboard/maintenance");
}

export async function updateWorkOrderStatusAction(formData: FormData) {
  await requireRole(["admin", "supervisor", "operator"]);

  const parsed = updateWorkOrderStatusSchema.safeParse({
    workOrderId: formData.get("workOrderId"),
    status: formData.get("status"),
  });

  if (!parsed.success) {
    throw new Error(parsed.error.issues[0]?.message ?? "Invalid status update");
  }

  const supabase = await createUserServerClient();
  const { error } = await supabase
    .from("work_orders")
    .update({
      status: parsed.data.status,
      completed_at:
        parsed.data.status === "completed" ? new Date().toISOString() : null,
    })
    .eq("id", parsed.data.workOrderId);

  if (error) {
    throw new Error(error.message);
  }

  revalidatePath("/dashboard/maintenance");
}
