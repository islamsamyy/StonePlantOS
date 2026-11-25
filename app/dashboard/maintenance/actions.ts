"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireRole } from "@/lib/auth";
import { createUserServerClient } from "@/lib/supabase/server";
import type { ActionResult } from "@/lib/platform-config";
import { getPlatformConfig } from "@/lib/platform-config-server";

const createTaskSchema = z.object({
  machineName: z.string().trim().min(1).max(60),
  title: z.string().trim().min(2).max(160),
  triggerType: z.enum(["hours", "area_m2", "calendar_days"]),
  triggerInterval: z.coerce.number().positive(),
});

const createWorkOrderSchema = z.object({
  machineName: z.string().trim().min(1).max(60),
  title: z.string().trim().min(2).max(160),
  description: z.string().trim().max(300).optional(),
  priority: z.enum(["low", "normal", "high", "critical"]),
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
  const config = await getPlatformConfig();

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

  const prefix = config.erp_config.work_order_prefix || "WO-";
  const supabase = await createUserServerClient();
  const { error } = await supabase.from("work_orders").insert({
    wo_number: `${prefix}${Date.now().toString().slice(-6)}`,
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

export async function dispatchWorkOrderFromPmAction(
  _prev: ActionResult | null,
  formData: FormData
): Promise<ActionResult> {
  try {
    const actor = await requireRole(["admin", "supervisor"]);
    const taskId = Number(formData.get("taskId"));
    if (!Number.isFinite(taskId) || taskId <= 0) {
      return { ok: false, message: "Invalid PM task ID." };
    }

    const [supabase, config] = await Promise.all([
      createUserServerClient(),
      getPlatformConfig(),
    ]);

    const { data: task, error: taskErr } = await supabase
      .from("maintenance_tasks")
      .select("*")
      .eq("id", taskId)
      .maybeSingle();

    if (taskErr || !task) {
      return { ok: false, message: "PM schedule not found." };
    }

    const prefix = config.erp_config.work_order_prefix || "WO-";
    const woNumber = `${prefix}${Date.now().toString().slice(-6)}`;

    const { error: woErr } = await supabase.from("work_orders").insert({
      wo_number: woNumber,
      machine_code: task.machine_code,
      task_id: task.id,
      title: `[PM ${task.code}] ${task.title}`,
      description: `Preventive maintenance triggered (${task.trigger_type} every ${task.interval_value}).`,
      priority: "high",
      status: "open",
      created_by: actor.id,
    });

    if (woErr) return { ok: false, message: woErr.message };

    revalidatePath("/dashboard/maintenance");
    return {
      ok: true,
      message: `Dispatched ${woNumber} from PM schedule ${task.code}.`,
    };
  } catch (err) {
    return {
      ok: false,
      message: err instanceof Error ? err.message : "Failed to dispatch work order.",
    };
  }
}

export async function deleteMaintenanceTaskAction(
  _prev: ActionResult | null,
  formData: FormData
): Promise<ActionResult> {
  try {
    await requireRole(["admin", "supervisor"]);
    const taskId = Number(formData.get("taskId"));
    if (!Number.isFinite(taskId) || taskId <= 0) {
      return { ok: false, message: "Invalid PM task ID." };
    }

    const supabase = await createUserServerClient();
    const { error } = await supabase
      .from("maintenance_tasks")
      .delete()
      .eq("id", taskId);

    if (error) return { ok: false, message: error.message };

    revalidatePath("/dashboard/maintenance");
    return { ok: true, message: "PM schedule deleted." };
  } catch (err) {
    return {
      ok: false,
      message: err instanceof Error ? err.message : "Failed to delete schedule.",
    };
  }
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
  const nowIso = new Date().toISOString();

  const { data: woRow, error } = await supabase
    .from("work_orders")
    .update({
      status: parsed.data.status,
      completed_at: parsed.data.status === "completed" ? nowIso : null,
    })
    .eq("id", parsed.data.workOrderId)
    .select("task_id, machine_code")
    .maybeSingle();

  if (error) {
    throw new Error(error.message);
  }

  // If completed WO was spawned from a PM schedule, reset the PM counter to current machine usage
  if (parsed.data.status === "completed" && woRow?.task_id) {
    const { data: ops } = await supabase
      .from("operation_kpis")
      .select("hours, area_m2")
      .eq("status", "completed")
      .eq("machine_code", woRow.machine_code);

    const cumHours = (ops ?? []).reduce((a, o) => a + (o.hours ?? 0), 0);
    const cumArea = (ops ?? []).reduce((a, o) => a + (o.area_m2 ?? 0), 0);

    await supabase
      .from("maintenance_tasks")
      .update({
        last_completed_at: nowIso,
        last_completed_hours: cumHours,
        last_completed_area_m2: cumArea,
        status: "scheduled",
      })
      .eq("id", woRow.task_id);
  }

  revalidatePath("/dashboard/maintenance");
}
