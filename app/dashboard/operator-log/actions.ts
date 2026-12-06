"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireRole } from "@/lib/auth";
import { createUserServerClient } from "@/lib/supabase/server";
import {
  DEFAULT_WORK_SHIFTS,
  detectShiftForTimestamp,
  parseNaiveWallClockMs,
  type WorkShiftConfig,
} from "@/lib/operator-shifts";

const optionalNumber = z.preprocess(
  (v) => (v === "" || v === null || v === undefined ? null : v),
  z.coerce.number().finite().nullable()
);

const operatorShiftInputSchema = z.object({
  id: z.coerce.number().int().positive().optional().nullable(),
  operation_id: z.coerce.number().int().positive("Operation is required"),
  operator_name: z.string().trim().min(1, "Operator name is required").max(80),
  shift_code: z.string().trim().optional().nullable(),
  started_at: z.string().trim().min(1, "Start time is required"),
  ended_at: z.string().trim().optional().nullable(),
  power_reading_start: optionalNumber.optional(),
  power_reading_end: optionalNumber.optional(),
  wire_a1_end_m: optionalNumber.optional(),
  wire_a2_end_m: optionalNumber.optional(),
  cut_depth_mm: optionalNumber.optional(),
  machine_condition: z.string().trim().max(160).optional().nullable(),
  stone_condition: z.string().trim().max(160).optional().nullable(),
  handover_notes: z.string().trim().max(1000).optional().nullable(),
});

export type OperatorShiftInput = z.infer<typeof operatorShiftInputSchema>;

function normalizeTimestamp(ts: string | null | undefined): string | null {
  if (!ts) return null;
  const cleaned = ts.trim().replace("T", " ");
  if (!cleaned) return null;
  if (/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}$/.test(cleaned)) {
    return `${cleaned}:00`;
  }
  return cleaned;
}

export async function saveOperatorShiftAction(rawInput: OperatorShiftInput) {
  try {
    const actor = await requireRole(["admin", "supervisor", "operator"]);
    const parsed = operatorShiftInputSchema.safeParse(rawInput);
    if (!parsed.success) {
      return {
        ok: false as const,
        error: parsed.error.issues[0]?.message ?? "Invalid shift log data.",
      };
    }

    const data = parsed.data;
    const startedAtNorm = normalizeTimestamp(data.started_at);
    const endedAtNorm = normalizeTimestamp(data.ended_at);

    if (!startedAtNorm) {
      return { ok: false as const, error: "Valid start timestamp is required." };
    }

    const startMs = parseNaiveWallClockMs(startedAtNorm);
    const endMs = endedAtNorm ? parseNaiveWallClockMs(endedAtNorm) : null;
    if (startMs === null) {
      return { ok: false as const, error: "Invalid start timestamp format." };
    }
    if (endedAtNorm && (endMs === null || endMs < startMs)) {
      return {
        ok: false as const,
        error: "End time must be after or equal to start time (وقت الانتهاء يجب أن يكون بعد وقت البدء).",
      };
    }

    const supabase = await createUserServerClient();

    // Load configured work shifts to auto-detect shift_code if omitted
    const { data: shiftRows } = await supabase
      .from("work_shifts")
      .select("code, name, start_time, end_time, sort_order, is_active")
      .order("sort_order", { ascending: true });

    const shifts: WorkShiftConfig[] =
      shiftRows && shiftRows.length > 0 ? shiftRows : DEFAULT_WORK_SHIFTS;

    const validCodes = new Set(shifts.map((s) => s.code));
    const resolvedShiftCode =
      data.shift_code && validCodes.has(data.shift_code)
        ? data.shift_code
        : detectShiftForTimestamp(startedAtNorm, shifts).code;

    // Ensure operator exists in operators directory and get operator_id
    let operatorId: number | null = null;
    const { data: existingOp } = await supabase
      .from("operators")
      .select("id, name")
      .ilike("name", data.operator_name)
      .maybeSingle();

    if (existingOp) {
      operatorId = existingOp.id;
    } else {
      const { data: insertedOp } = await supabase
        .from("operators")
        .insert({ name: data.operator_name })
        .select("id")
        .maybeSingle();
      operatorId = insertedOp?.id ?? null;
    }

    const payload = {
      operation_id: data.operation_id,
      operator_id: operatorId,
      operator_name: existingOp?.name ?? data.operator_name,
      shift_code: resolvedShiftCode,
      started_at: startedAtNorm,
      ended_at: endedAtNorm,
      power_reading_start: data.power_reading_start ?? null,
      power_reading_end: data.power_reading_end ?? null,
      wire_a1_end_m: data.wire_a1_end_m ?? null,
      wire_a2_end_m: data.wire_a2_end_m ?? null,
      cut_depth_mm: data.cut_depth_mm ?? null,
      machine_condition: data.machine_condition || null,
      stone_condition: data.stone_condition || null,
      handover_notes: data.handover_notes || null,
      source: "manual",
      updated_at: new Date().toISOString(),
    };

    let savedId: number;
    if (data.id) {
      const { data: updated, error } = await supabase
        .from("operation_operator_shifts")
        .update(payload)
        .eq("id", data.id)
        .select("id")
        .single();

      if (error) {
        return { ok: false as const, error: error.message };
      }
      savedId = updated.id;
    } else {
      const { data: inserted, error } = await supabase
        .from("operation_operator_shifts")
        .insert({
          ...payload,
          created_by: actor.id,
        })
        .select("id")
        .single();

      if (error) {
        return { ok: false as const, error: error.message };
      }
      savedId = inserted.id;
    }

    // Keep operation_details.operator_start / operator_end synced with chronological shift logs
    const { data: allOpShifts } = await supabase
      .from("operation_operator_shifts")
      .select("operator_name, started_at")
      .eq("operation_id", data.operation_id)
      .order("started_at", { ascending: true });

    if (allOpShifts && allOpShifts.length > 0) {
      const firstOp = allOpShifts[0].operator_name;
      const lastOp = allOpShifts[allOpShifts.length - 1].operator_name;
      await supabase
        .from("operation_details")
        .upsert(
          {
            operation_id: data.operation_id,
            operator_start: firstOp,
            operator_end: lastOp,
          },
          { onConflict: "operation_id" }
        );
    }

    revalidatePath("/dashboard/operator-log");
    revalidatePath(`/dashboard/operations/${data.operation_id}`);
    revalidatePath("/dashboard/operations");
    revalidatePath("/dashboard/operators");
    revalidatePath("/dashboard");

    return { ok: true as const, id: savedId, operation_id: data.operation_id };
  } catch (err) {
    return {
      ok: false as const,
      error: err instanceof Error ? err.message : "Failed to save operator shift log.",
    };
  }
}

export async function deleteOperatorShiftAction(formData: FormData) {
  await requireRole(["admin", "supervisor", "operator"]);

  const shiftId = Number(formData.get("shift_id"));
  const operationId = Number(formData.get("operation_id"));
  if (!Number.isFinite(shiftId) || shiftId <= 0) {
    throw new Error("Invalid shift log ID.");
  }

  const supabase = await createUserServerClient();
  const { error } = await supabase
    .from("operation_operator_shifts")
    .delete()
    .eq("id", shiftId);

  if (error) {
    throw new Error(error.message);
  }

  revalidatePath("/dashboard/operator-log");
  if (Number.isFinite(operationId) && operationId > 0) {
    revalidatePath(`/dashboard/operations/${operationId}`);
  }
  revalidatePath("/dashboard/operations");
  revalidatePath("/dashboard/operators");
  revalidatePath("/dashboard");
}

const operatorDirectorySchema = z.object({
  id: z.preprocess(
    (v) => (v === "" || v === null || v === undefined ? null : v),
    z.coerce.number().int().positive().nullable()
  ),
  name: z.string().trim().min(1, "Operator name is required").max(80),
  default_shift_code: z.string().trim().optional().nullable(),
  employee_code: z.string().trim().max(40).optional().nullable(),
  phone: z.string().trim().max(40).optional().nullable(),
  notes: z.string().trim().max(250).optional().nullable(),
});

export async function saveOperatorDirectoryAction(formData: FormData) {
  await requireRole(["admin", "supervisor"]);

  const parsed = operatorDirectorySchema.safeParse({
    id: formData.get("id"),
    name: formData.get("name"),
    default_shift_code: formData.get("default_shift_code") || null,
    employee_code: formData.get("employee_code") || null,
    phone: formData.get("phone") || null,
    notes: formData.get("notes") || null,
  });

  if (!parsed.success) {
    throw new Error(parsed.error.issues[0]?.message ?? "Invalid operator data.");
  }

  const d = parsed.data;
  const supabase = await createUserServerClient();

  if (d.id) {
    const { error } = await supabase
      .from("operators")
      .update({
        name: d.name,
        default_shift_code: d.default_shift_code || null,
        employee_code: d.employee_code || null,
        phone: d.phone || null,
        notes: d.notes || null,
        updated_at: new Date().toISOString(),
      })
      .eq("id", d.id);
    if (error) throw new Error(error.message);
  } else {
    const { error } = await supabase.from("operators").upsert(
      {
        name: d.name,
        default_shift_code: d.default_shift_code || null,
        employee_code: d.employee_code || null,
        phone: d.phone || null,
        notes: d.notes || null,
        is_active: true,
        updated_at: new Date().toISOString(),
      },
      { onConflict: "name" }
    );
    if (error) throw new Error(error.message);
  }

  revalidatePath("/dashboard/operators");
  revalidatePath("/dashboard/operator-log");
}

export interface OperatorActionResult {
  ok: boolean;
  message: string;
  operatorName?: string;
}

export async function upsertOperatorDirectoryAction(
  _prev: OperatorActionResult | null,
  formData: FormData
): Promise<OperatorActionResult> {
  try {
    await requireRole(["admin", "supervisor"]);

    const parsed = operatorDirectorySchema.safeParse({
      id: formData.get("id"),
      name: formData.get("name"),
      default_shift_code: formData.get("default_shift_code") || null,
      employee_code: formData.get("employee_code") || null,
      phone: formData.get("phone") || null,
      notes: formData.get("notes") || null,
    });

    if (!parsed.success) {
      return {
        ok: false,
        message: parsed.error.issues[0]?.message ?? "Invalid operator data.",
      };
    }

    const d = parsed.data;
    const supabase = await createUserServerClient();

    if (d.id) {
      const { data: existing, error: fetchErr } = await supabase
        .from("operators")
        .select("id, name")
        .eq("id", d.id)
        .maybeSingle();

      if (fetchErr || !existing) {
        return {
          ok: false,
          message: fetchErr?.message ?? "Operator not found.",
        };
      }

      const isRename = existing.name !== d.name;
      if (isRename) {
        const { data: conflict } = await supabase
          .from("operators")
          .select("id")
          .eq("name", d.name)
          .neq("id", d.id)
          .maybeSingle();

        if (conflict) {
          return {
            ok: false,
            message: `Operator "${d.name}" already exists in the directory.`,
          };
        }
      }

      const { error } = await supabase
        .from("operators")
        .update({
          name: d.name,
          default_shift_code: d.default_shift_code || null,
          employee_code: d.employee_code || null,
          phone: d.phone || null,
          notes: d.notes || null,
          updated_at: new Date().toISOString(),
        })
        .eq("id", d.id);

      if (error) {
        return { ok: false, message: error.message };
      }

      // Propagate rename to historical shift logs & operation_details so KPIs stay linked
      if (isRename) {
        await Promise.all([
          supabase
            .from("operation_operator_shifts")
            .update({ operator_name: d.name })
            .eq("operator_id", d.id),
          supabase
            .from("operation_operator_shifts")
            .update({ operator_name: d.name })
            .eq("operator_name", existing.name),
          supabase
            .from("operation_details")
            .update({ operator_start: d.name })
            .eq("operator_start", existing.name),
          supabase
            .from("operation_details")
            .update({ operator_end: d.name })
            .eq("operator_end", existing.name),
        ]);
        revalidatePath(`/dashboard/operators/${encodeURIComponent(existing.name)}`);
      }

      revalidatePath("/dashboard/operators");
      revalidatePath(`/dashboard/operators/${encodeURIComponent(d.name)}`);
      revalidatePath("/dashboard/operator-log");
      revalidatePath("/dashboard/operations");
      revalidatePath("/dashboard");

      return {
        ok: true,
        message: `Updated operator "${d.name}".`,
        operatorName: d.name,
      };
    }

    const { error } = await supabase.from("operators").upsert(
      {
        name: d.name,
        default_shift_code: d.default_shift_code || null,
        employee_code: d.employee_code || null,
        phone: d.phone || null,
        notes: d.notes || null,
        is_active: true,
        updated_at: new Date().toISOString(),
      },
      { onConflict: "name" }
    );

    if (error) {
      return { ok: false, message: error.message };
    }

    revalidatePath("/dashboard/operators");
    revalidatePath(`/dashboard/operators/${encodeURIComponent(d.name)}`);
    revalidatePath("/dashboard/operator-log");

    return {
      ok: true,
      message: `Added operator "${d.name}".`,
      operatorName: d.name,
    };
  } catch (err) {
    return {
      ok: false,
      message: err instanceof Error ? err.message : "Failed to save operator.",
    };
  }
}

export async function deleteOperatorDirectoryAction(
  id: number
): Promise<OperatorActionResult> {
  try {
    await requireRole(["admin", "supervisor"]);

    if (!Number.isFinite(id) || id <= 0) {
      return { ok: false, message: "Invalid operator ID." };
    }

    const supabase = await createUserServerClient();
    const { data: existing } = await supabase
      .from("operators")
      .select("id, name")
      .eq("id", id)
      .maybeSingle();

    const { error } = await supabase.from("operators").delete().eq("id", id);
    if (error) {
      return { ok: false, message: error.message };
    }

    revalidatePath("/dashboard/operators");
    if (existing?.name) {
      revalidatePath(`/dashboard/operators/${encodeURIComponent(existing.name)}`);
    }
    revalidatePath("/dashboard/operator-log");
    revalidatePath("/dashboard/operations");
    revalidatePath("/dashboard");

    return {
      ok: true,
      message: existing?.name
        ? `Deleted operator "${existing.name}" from directory.`
        : "Operator deleted from directory.",
      operatorName: existing?.name,
    };
  } catch (err) {
    return {
      ok: false,
      message: err instanceof Error ? err.message : "Failed to delete operator.",
    };
  }
}

export async function toggleOperatorActiveAction(formData: FormData) {
  await requireRole(["admin", "supervisor"]);
  const id = Number(formData.get("id"));
  const nextActive = formData.get("is_active") === "true";
  if (!Number.isFinite(id) || id <= 0) throw new Error("Invalid operator ID.");

  const supabase = await createUserServerClient();
  const { error } = await supabase
    .from("operators")
    .update({ is_active: nextActive, updated_at: new Date().toISOString() })
    .eq("id", id);

  if (error) throw new Error(error.message);

  revalidatePath("/dashboard/operators");
  revalidatePath("/dashboard/operator-log");
}

const updateWorkShiftSchema = z.object({
  code: z.string().trim().min(1),
  name: z.string().trim().min(1).max(80),
  start_time: z.string().trim().regex(/^\d{2}:\d{2}(:\d{2})?$/, "Invalid start time"),
  end_time: z.string().trim().regex(/^\d{2}:\d{2}(:\d{2})?$/, "Invalid end time"),
});

export async function updateWorkShiftAction(formData: FormData) {
  await requireRole(["admin", "supervisor"]);

  const parsed = updateWorkShiftSchema.safeParse({
    code: formData.get("code"),
    name: formData.get("name"),
    start_time: formData.get("start_time"),
    end_time: formData.get("end_time"),
  });

  if (!parsed.success) {
    throw new Error(parsed.error.issues[0]?.message ?? "Invalid shift schedule.");
  }

  const normalizeTime = (t: string) => (t.length === 5 ? `${t}:00` : t);
  const supabase = await createUserServerClient();
  const { error } = await supabase
    .from("work_shifts")
    .update({
      name: parsed.data.name,
      start_time: normalizeTime(parsed.data.start_time),
      end_time: normalizeTime(parsed.data.end_time),
      updated_at: new Date().toISOString(),
    })
    .eq("code", parsed.data.code);

  if (error) throw new Error(error.message);

  revalidatePath("/dashboard/settings");
  revalidatePath("/dashboard/operators");
  revalidatePath("/dashboard/operator-log");
  revalidatePath("/dashboard/operations");
}


export async function mergeOperatorsAction(
  sourceId: number,
  targetId: number
): Promise<OperatorActionResult> {
  try {
    await requireRole(["admin", "supervisor"]);

    if (
      !Number.isFinite(sourceId) ||
      !Number.isFinite(targetId) ||
      sourceId <= 0 ||
      targetId <= 0
    ) {
      return { ok: false, message: "Select both a duplicate and target operator." };
    }
    if (sourceId === targetId) {
      return { ok: false, message: "Source and target operators must be different." };
    }

    const supabase = await createUserServerClient();
    const { data: rows, error: fetchErr } = await supabase
      .from("operators")
      .select("id, name")
      .in("id", [sourceId, targetId]);

    if (fetchErr) return { ok: false, message: fetchErr.message };

    const source = (rows ?? []).find((r) => r.id === sourceId);
    const target = (rows ?? []).find((r) => r.id === targetId);
    if (!source || !target) {
      return { ok: false, message: "Source or target operator not found." };
    }

    const updates = await Promise.all([
      supabase
        .from("operation_operator_shifts")
        .update({ operator_id: target.id, operator_name: target.name })
        .eq("operator_id", source.id),
      supabase
        .from("operation_operator_shifts")
        .update({ operator_id: target.id, operator_name: target.name })
        .eq("operator_name", source.name),
      supabase
        .from("operation_details")
        .update({ operator_start: target.name })
        .eq("operator_start", source.name),
      supabase
        .from("operation_details")
        .update({ operator_end: target.name })
        .eq("operator_end", source.name),
    ]);

    const firstErr = updates.find((r) => r.error)?.error;
    if (firstErr) return { ok: false, message: firstErr.message };

    const { error: delErr } = await supabase
      .from("operators")
      .delete()
      .eq("id", source.id);

    if (delErr) return { ok: false, message: delErr.message };

    revalidatePath("/dashboard/operators");
    revalidatePath(`/dashboard/operators/${encodeURIComponent(source.name)}`);
    revalidatePath(`/dashboard/operators/${encodeURIComponent(target.name)}`);
    revalidatePath("/dashboard/operator-log");
    revalidatePath("/dashboard/operations");
    revalidatePath("/dashboard");

    return {
      ok: true,
      message: `Merged "${source.name}" into "${target.name}". All operations & shifts reassigned.`,
      operatorName: target.name,
    };
  } catch (err) {
    return {
      ok: false,
      message: err instanceof Error ? err.message : "Failed to merge operators.",
    };
  }
}
