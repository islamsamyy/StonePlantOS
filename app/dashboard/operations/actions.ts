"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireRole } from "@/lib/auth";
import { createServiceRoleClient } from "@/lib/db";
import {
  analyzeTelemetryStops,
  buildExtendedDetailsPatch,
} from "@/lib/machine-log";
import { cleanTime } from "@/lib/clean";
import { computeStopDurationMinutes } from "@/lib/operation-stops";
import type { Json } from "@/lib/database.types";

const stoneInputSchema = z.object({
  stone_name: z.string().trim().min(1, "Stone name is required"),
  block_no: z.string().trim().optional().nullable(),
  length_mm: z.coerce.number().positive("Length must be > 0").nullable().optional(),
  width_mm: z.coerce.number().positive("Width must be > 0").nullable().optional(),
  height_mm: z.coerce.number().positive("Height must be > 0").nullable().optional(),
  slabs: z.coerce.number().int().nonnegative().nullable().optional(),
  block_owner: z.string().trim().optional().nullable(),
});

const stepInputSchema = z.object({
  step_no: z.coerce.number().int().positive("Step # must be >= 1"),
  feed_pos_mm: z.coerce.number().nonnegative().default(0),
  feed_vel_mm_min: z.coerce.number().nonnegative().default(0),
  line_vel_m_s: z.coerce.number().nonnegative().default(0),
  for_length_m: z.coerce.number().nonnegative().default(0),
  back_length_m: z.coerce.number().nonnegative().default(0),
  a1_tension_n: z.coerce.number().nonnegative().nullable().optional(),
  a2_tension_n: z.coerce.number().nonnegative().nullable().optional(),
  recorded_cost_time_min: z.coerce.number().nullable().optional(),
  recorded_cost_line_m: z.coerce.number().nullable().optional(),
  recorded_avg_line_m: z.coerce.number().nullable().optional(),
  b1_tension_n: z.coerce.number().nullable().optional(),
  b2_tension_n: z.coerce.number().nullable().optional(),
  swing_angle_d: z.coerce.number().nullable().optional(),
  swing_velo_d_min: z.coerce.number().nullable().optional(),
  machine_cost_time_min: z.coerce.number().nullable().optional(),
  machine_cost_line_m: z.coerce.number().nullable().optional(),
  machine_avg_line_m_min: z.coerce.number().nullable().optional(),
  cut_status: z.string().trim().optional().nullable(),
  recorder_name: z.string().trim().optional().nullable(),
});

const operationFormSchema = z.object({
  operation_id: z.coerce.number().int().positive().optional().nullable(),
  original_operation_id: z.coerce.number().int().positive().optional().nullable(),
  machine_code: z.string().trim().min(1).default("MWS-01"),
  started_at: z.string().trim().min(1, "Start timestamp is required"),
  ended_at: z.string().trim().optional().nullable(),
  status: z.enum(["completed", "running", "aborted"]).default("completed"),
  abort_reason: z.string().trim().max(300).optional().nullable(),
  wire_serial: z.string().trim().optional().nullable(),
  operator_start: z.string().trim().optional().nullable(),
  operator_end: z.string().trim().optional().nullable(),
  groove_set: z.coerce.number().int().min(1).max(24).nullable().optional(),
  groove_use_no: z.coerce.number().int().positive().nullable().optional(),
  wire_state: z.enum(["First use", "Second use"]).nullable().optional(),
  cutting_direction: z
    .enum(["From A1 to A2", "From A2 to A1"])
    .nullable()
    .optional(),
  a1_length_m: z.coerce.number().nonnegative().nullable().optional(),
  a2_length_m: z.coerce.number().nonnegative().nullable().optional(),
  wire_on_spools_m: z.coerce.number().nonnegative().nullable().optional(),
  power_before: z.coerce.number().nonnegative().nullable().optional(),
  total_loops: z.coerce.number().int().nonnegative().nullable().optional(),
  notes: z.string().trim().optional().nullable(),
  wire_diameter_mm: z.coerce.number().positive().nullable().optional(),
  roller_diameter_mm: z.coerce.number().positive().nullable().optional(),
  spool_a1_condition: z.string().trim().optional().nullable(),
  spool_a2_condition: z.string().trim().optional().nullable(),
  power_after: z.coerce.number().nonnegative().nullable().optional(),
  a1_length_end_m: z.coerce.number().nonnegative().nullable().optional(),
  a2_length_end_m: z.coerce.number().nonnegative().nullable().optional(),
  tables_condition: z.string().trim().optional().nullable(),
  cut_straightness: z.string().trim().optional().nullable(),
  cabin_pulleys_condition: z.string().trim().optional().nullable(),
  roller_condition: z.string().trim().optional().nullable(),
  stones: z.array(stoneInputSchema).optional(),
  steps: z.array(stepInputSchema).optional(),
  machine_job: z.record(z.string(), z.unknown()).nullable().optional(),
  telemetry: z
    .array(
      z.object({
        ts: z.string(),
        channels: z.record(z.string(), z.number()),
      })
    )
    .optional(),
  checks: z
    .array(
      z.object({
        severity: z.string(),
        field: z.string(),
        value: z.string().nullable().optional(),
        message: z.string(),
      })
    )
    .optional(),
  raw_csv_text: z.string().optional().nullable(),
  raw_storage_path: z.string().optional().nullable(),
  raw_filename: z.string().optional().nullable(),
});

export type OperationFormInput = z.infer<typeof operationFormSchema>;

export async function saveOperationDataAction(rawInput: OperationFormInput) {
  try {
    const actor = await requireRole(["admin", "supervisor", "operator"]);

    const parsed = operationFormSchema.safeParse(rawInput);
    if (!parsed.success) {
      return {
        ok: false as const,
        error: parsed.error.issues[0]?.message ?? "Invalid operation data.",
      };
    }

  const data = parsed.data;
  const adminDb = createServiceRoleClient();

  let targetOpId = data.operation_id ?? null;
  if (!targetOpId) {
    const { data: nextIdData, error: nextIdErr } = await adminDb.rpc(
      "next_operation_id"
    );
    if (!nextIdErr && typeof nextIdData === "number" && nextIdData > 0) {
      targetOpId = nextIdData;
    } else {
      const { data: maxOpRow } = await adminDb
        .from("operations")
        .select("id")
        .order("id", { ascending: false })
        .limit(1)
        .maybeSingle();
      targetOpId = (maxOpRow?.id ?? 0) + 1;
    }
  }

  const originalOpId = data.original_operation_id ?? null;
  if (originalOpId && originalOpId !== targetOpId) {
    const { data: conflictRow } = await adminDb
      .from("operations")
      .select("id")
      .eq("id", targetOpId)
      .maybeSingle();
    if (conflictRow) {
      return {
        ok: false as const,
        error: `Operation #${targetOpId} already exists. Please choose an unused Operation ID.`,
      };
    }

    const { data: oldOpRow, error: oldOpErr } = await adminDb
      .from("operations")
      .select("*")
      .eq("id", originalOpId)
      .maybeSingle();
    if (oldOpErr || !oldOpRow) {
      return {
        ok: false as const,
        error: `Original Operation #${originalOpId} could not be found.`,
      };
    }

    const { error: insertNewErr } = await adminDb.from("operations").insert({
      ...oldOpRow,
      id: targetOpId,
    });
    if (insertNewErr) {
      return {
        ok: false as const,
        error: `Failed to create Operation #${targetOpId}: ${insertNewErr.message}`,
      };
    }

    const childTablesByOpId = [
      "operation_details",
      "operation_wire",
      "operation_stones",
      "operation_steps",
      "data_checks",
      "machine_jobs",
      "telemetry",
      "downtime_reasons",
      "work_orders",
      "order_allocations",
      "quality_records",
      "operation_stops",
    ] as const;

    for (const table of childTablesByOpId) {
      const { error: moveErr } = await adminDb
        .from(table)
        .update({ operation_id: targetOpId })
        .eq("operation_id", originalOpId);
      if (moveErr) {
        return {
          ok: false as const,
          error: `Failed to move ${table} from Operation #${originalOpId} to #${targetOpId}: ${moveErr.message}`,
        };
      }
    }

    const { error: moveInvErr } = await adminDb
      .from("inventory_movements")
      .update({ reference_op_id: targetOpId })
      .eq("reference_op_id", originalOpId);
    if (moveInvErr) {
      return {
        ok: false as const,
        error: `Failed to move inventory_movements from Operation #${originalOpId} to #${targetOpId}: ${moveInvErr.message}`,
      };
    }

    const { error: deleteOldErr } = await adminDb
      .from("operations")
      .delete()
      .eq("id", originalOpId);
    if (deleteOldErr) {
      return {
        ok: false as const,
        error: `Failed to remove old Operation #${originalOpId}: ${deleteOldErr.message}`,
      };
    }
  }

  const normalizeTs = (ts: string | null | undefined) => {
    if (!ts) return "";
    // HTML datetime-local produces "YYYY-MM-DDTHH:mm"; Postgres expects ISO/timestamp
    return ts.length === 16 ? `${ts}:00` : ts;
  };

  const stonesPayload = (data.stones ?? []).map((s) => ({
    stone_name: s.stone_name,
    block_no: s.block_no || null,
    length_mm: s.length_mm ?? null,
    width_mm: s.width_mm ?? null,
    height_mm: s.height_mm ?? null,
    slabs: s.slabs ?? null,
  }));

  const stepsPayload = (data.steps ?? []).map((st) => ({
    operation_id: targetOpId,
    step_no: st.step_no,
    feed_pos_mm: st.feed_pos_mm,
    feed_vel_mm_min: st.feed_vel_mm_min,
    line_vel_m_s: st.line_vel_m_s,
    for_length_m: st.for_length_m,
    back_length_m: st.back_length_m,
    a1_tension_n: st.a1_tension_n ?? null,
    a2_tension_n: st.a2_tension_n ?? null,
    b1_tension_n: st.b1_tension_n ?? 0,
    b2_tension_n: st.b2_tension_n ?? 0,
    swing_angle_d: st.swing_angle_d ?? 0,
    swing_velo_d_min: st.swing_velo_d_min ?? 0,
    machine_cost_time_min: st.machine_cost_time_min ?? null,
    machine_cost_line_m: st.machine_cost_line_m ?? null,
    machine_avg_line_m_min: st.machine_avg_line_m_min ?? null,
    recorded_cost_time_min: st.recorded_cost_time_min ?? null,
    recorded_cost_line_m: st.recorded_cost_line_m ?? null,
    recorded_avg_line_m: st.recorded_avg_line_m ?? null,
  }));

  // Archive raw CSV if this came from Machine Log Auto-Fill
  let storagePath: string | null = data.raw_storage_path ?? null;
  const isMachineLogOrigin = Boolean(
    data.machine_job || data.raw_csv_text || data.raw_storage_path
  );
  const filename =
    data.raw_filename?.trim() ||
    (isMachineLogOrigin
      ? `machine-log-op-${targetOpId}.csv`
      : `manual-entry-op-${targetOpId}.json`);

  if (!storagePath && data.raw_csv_text && data.raw_csv_text.trim()) {
    const safeName = filename.replace(/[^a-zA-Z0-9._-]/g, "_");
    storagePath = `${new Date().toISOString().slice(0, 10)}/${Date.now()}_${safeName}`;
    await adminDb.storage
      .from("raw-logs")
      .upload(storagePath, Buffer.from(data.raw_csv_text, "utf8"), {
        contentType: "text/csv",
        upsert: true,
      });
  }

  const telemetryRows = (data.telemetry ?? []).map((t) => ({
    operation_id: targetOpId,
    ts: t.ts,
    channels: t.channels,
  }));
  const firstBatchTelemetry = telemetryRows.slice(0, 500);
  const remainingTelemetry = telemetryRows.slice(500);

  const checksPayload = (data.checks ?? []).map((c) => ({
    operation_id: targetOpId,
    severity: c.severity,
    field: c.field,
    value: c.value ?? null,
    message: c.message,
  }));

  const payload = {
    kind: isMachineLogOrigin ? "machine_log" : "operations",
    filename,
    storage_path: storagePath,
    actor_id: actor.id,
    actor_role: actor.role,
    rows_read: 1 + stonesPayload.length + stepsPayload.length + telemetryRows.length,
    rows_accepted: 1 + stonesPayload.length + stepsPayload.length + telemetryRows.length,
    rows_rejected: 0,
    operations: [
      {
        id: targetOpId,
        machine_code: data.machine_code,
        started_at: normalizeTs(data.started_at),
        ended_at: normalizeTs(data.ended_at),
        status: data.status,
        wire_serial: data.wire_serial || null,
        details: {
          operator_start: data.operator_start || null,
          operator_end: data.operator_end || null,
          groove_set: data.groove_set ?? null,
          groove_use_no: data.groove_use_no ?? null,
          wire_state: data.wire_state ?? null,
          cutting_direction: data.cutting_direction ?? null,
          a1_length_m: data.a1_length_m ?? null,
          a2_length_m: data.a2_length_m ?? null,
          wire_on_spools_m: data.wire_on_spools_m ?? null,
          power_before: data.power_before ?? null,
          total_loops: data.total_loops ?? null,
        },
        ...(stonesPayload.length > 0 ? { stones: stonesPayload } : {}),
        ...(data.machine_job ? { machine_job: data.machine_job } : {}),
      },
    ],
    steps: stepsPayload,
    telemetry: firstBatchTelemetry,
    checks: checksPayload,
  };

  const { data: rpcRes, error: rpcErr } = await adminDb.rpc(
    "import_log_payload",
    { p_payload: payload as unknown as Json }
  );

  if (rpcErr) {
    return {
      ok: false as const,
      error: `Database RPC save failed: ${rpcErr.message}`,
    };
  }

  for (let i = 0; i < remainingTelemetry.length; i += 500) {
    const chunk = remainingTelemetry.slice(i, i + 500).map((t) => ({
      operation_id: t.operation_id,
      ts: t.ts,
      channels: t.channels as unknown as Json,
    }));
    const { error: chunkErr } = await adminDb
      .from("telemetry")
      .upsert(chunk, { onConflict: "operation_id,ts" });
    if (chunkErr) {
      return {
        ok: false as const,
        error: `Telemetry batch insert failed: ${chunkErr.message}`,
      };
    }
  }

  // Persist abort_reason if provided (or clear it when status is not aborted)
  if (data.status === "aborted" || data.abort_reason !== undefined) {
    await adminDb
      .from("operations")
      .update({
        abort_reason:
          data.status === "aborted" ? (data.abort_reason?.trim() || null) : null,
      })
      .eq("id", targetOpId);
  }

  // Persist Operator Paper Sheet extended fields without overwriting omitted fields to null
  const extendedPatch = buildExtendedDetailsPatch(
    (rawInput ?? {}) as Record<string, unknown>,
    data as unknown as Record<string, unknown>
  );
  if (Object.keys(extendedPatch).length > 0) {
    await adminDb
      .from("operation_details")
      .update(extendedPatch)
      .eq("operation_id", targetOpId);
  }

  for (const s of data.stones ?? []) {
    if (s.block_owner && s.block_no) {
      await adminDb
        .from("operation_stones")
        .update({ block_owner: s.block_owner })
        .eq("operation_id", targetOpId)
        .eq("block_no", s.block_no);
    }
  }

  for (const st of data.steps ?? []) {
    if (st.cut_status || st.recorder_name) {
      await adminDb
        .from("operation_steps")
        .update({
          cut_status: st.cut_status ?? null,
          recorder_name: st.recorder_name ?? null,
        })
        .eq("operation_id", targetOpId)
        .eq("step_no", st.step_no);
    }
  }

  // Auto-persist telemetry-detected in-operation stops into operation_stops
  if (telemetryRows.length > 0) {
    const stopAnalysis = analyzeTelemetryStops(
      telemetryRows.map((t) => ({ ts: t.ts, channels: t.channels }))
    );
    if (stopAnalysis.in_operation_stops.length > 0) {
      const stopRows = stopAnalysis.in_operation_stops.map((st) => ({
        operation_id: targetOpId,
        stop_no: st.stop_no,
        stopped_at: st.stopped_at,
        resumed_at: st.resumed_at,
        duration_min: st.duration_min,
        feed_pos_mm: st.feed_pos_mm,
        category: "Unclassified",
        source: "telemetry",
        created_by: actor.id,
      }));
      await adminDb
        .from("operation_stops")
        .upsert(stopRows, { onConflict: "operation_id,stop_no" });
    }
  }

  revalidatePath("/dashboard", "layout");
  revalidatePath(`/dashboard/operations/${targetOpId}`);
  if (originalOpId && originalOpId !== targetOpId) {
    revalidatePath(`/dashboard/operations/${originalOpId}`);
  }

  return {
    ok: true as const,
    operation_id: targetOpId,
    batch_id: String((rpcRes as Record<string, unknown> | null)?.batch_id ?? ""),
    stones_inserted: stonesPayload.length,
    steps_upserted: stepsPayload.length,
  };
  } catch (err) {
    return {
      ok: false as const,
      error: err instanceof Error ? err.message : "Failed to save operation.",
    };
  }
}

export async function toggleOperationStatusAction(formData: FormData) {
  await requireRole(["admin", "supervisor", "operator"]);
  const opId = Number(formData.get("operation_id"));
  const rawNext = String(formData.get("next_status") ?? "completed").trim();
  const nextStatus: "running" | "completed" | "aborted" =
    rawNext === "running"
      ? "running"
      : rawNext === "aborted"
        ? "aborted"
        : "completed";
  const abortReasonRaw = String(formData.get("abort_reason") ?? "").trim();
  if (!Number.isFinite(opId) || opId <= 0) return;

  const adminDb = createServiceRoleClient();
  const updatePayload: {
    status: "running" | "completed" | "aborted";
    ended_at?: string;
    abort_reason?: string | null;
  } = {
    status: nextStatus,
    abort_reason: nextStatus === "aborted" ? (abortReasonRaw || "Stone exited / Cut aborted") : null,
  };
  if (nextStatus === "completed" || nextStatus === "aborted") {
    updatePayload.ended_at = new Intl.DateTimeFormat("sv-SE", {
      timeZone: "Africa/Cairo",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      hour12: false,
    })
      .format(new Date())
      .replace(" ", "T");
  }
  await adminDb.from("operations").update(updatePayload).eq("id", opId);
  revalidatePath("/dashboard", "layout");
  revalidatePath("/dashboard/operations");
  revalidatePath(`/dashboard/operations/${opId}`);
}

export async function deleteOperationAction(formData: FormData) {
  await requireRole(["admin"]);
  const opId = Number(formData.get("operation_id"));
  if (!Number.isFinite(opId) || opId <= 0) return;

  const adminDb = createServiceRoleClient();
  await adminDb.from("operations").delete().eq("id", opId);
  revalidatePath("/dashboard", "layout");
  revalidatePath("/dashboard/operations");
}

const addStopSchema = z.object({
  operation_id: z.coerce.number().int().positive(),
  stopped_at: z.string().trim().min(1, "Stopped At time is required"),
  resumed_at: z.string().trim().min(1, "Resumed At time is required"),
  duration_min: z.coerce.number().nonnegative().optional(),
  feed_pos_mm: z.coerce.number().nonnegative().nullable().optional(),
  category: z.string().trim().min(1).max(80).default("Unclassified"),
  reason: z.string().trim().max(300).optional(),
});

export async function addOperationStopAction(formData: FormData) {
  const actor = await requireRole(["admin", "supervisor", "operator"]);

  const rawDuration = String(formData.get("duration_min") ?? "").trim();
  const rawDepth = String(formData.get("feed_pos_mm") ?? "").trim();
  const parsed = addStopSchema.safeParse({
    operation_id: formData.get("operation_id"),
    stopped_at: formData.get("stopped_at"),
    resumed_at: formData.get("resumed_at"),
    duration_min: rawDuration ? Number(rawDuration) : undefined,
    feed_pos_mm: rawDepth ? Number(rawDepth) : null,
    category: formData.get("category") || "Unclassified",
    reason: formData.get("reason") || undefined,
  });

  if (!parsed.success) {
    throw new Error(parsed.error.issues[0]?.message ?? "Invalid stop record");
  }

  const stoppedNorm = cleanTime(parsed.data.stopped_at) ?? parsed.data.stopped_at;
  const resumedNorm = cleanTime(parsed.data.resumed_at) ?? parsed.data.resumed_at;
  const durationMin =
    parsed.data.duration_min !== undefined && parsed.data.duration_min > 0
      ? Math.round(parsed.data.duration_min * 10) / 10
      : (computeStopDurationMinutes(stoppedNorm, resumedNorm) ?? 0);

  const adminDb = createServiceRoleClient();
  const { data: existingMax } = await adminDb
    .from("operation_stops")
    .select("stop_no")
    .eq("operation_id", parsed.data.operation_id)
    .order("stop_no", { ascending: false })
    .limit(1)
    .maybeSingle();

  const nextStopNo = (existingMax?.stop_no ?? 0) + 1;

  const { error } = await adminDb.from("operation_stops").insert({
    operation_id: parsed.data.operation_id,
    stop_no: nextStopNo,
    stopped_at: stoppedNorm,
    resumed_at: resumedNorm,
    duration_min: durationMin,
    feed_pos_mm: parsed.data.feed_pos_mm ?? null,
    category: parsed.data.category,
    reason: parsed.data.reason ?? null,
    source: "manual",
    created_by: actor.id,
    updated_at: new Date().toISOString(),
  });

  if (error) {
    throw new Error(error.message);
  }

  revalidatePath("/dashboard", "layout");
  revalidatePath(`/dashboard/operations/${parsed.data.operation_id}`);
  revalidatePath("/dashboard/downtime");
}

const saveStopReasonSchema = z.object({
  operation_id: z.coerce.number().int().positive(),
  stop_no: z.coerce.number().int().positive(),
  stopped_at: z.string().trim().min(1),
  resumed_at: z.string().trim().min(1),
  duration_min: z.coerce.number().nonnegative().default(0),
  feed_pos_mm: z.coerce.number().nullable().optional(),
  source: z.enum(["telemetry", "manual"]).default("telemetry"),
  category: z.string().trim().min(1).max(80),
  reason: z.string().trim().max(300).optional(),
});

export async function saveOperationStopReasonAction(formData: FormData) {
  const actor = await requireRole(["admin", "supervisor", "operator"]);
  const rawDepth = String(formData.get("feed_pos_mm") ?? "").trim();

  const parsed = saveStopReasonSchema.safeParse({
    operation_id: formData.get("operation_id"),
    stop_no: formData.get("stop_no"),
    stopped_at: formData.get("stopped_at"),
    resumed_at: formData.get("resumed_at"),
    duration_min: formData.get("duration_min"),
    feed_pos_mm: rawDepth ? Number(rawDepth) : null,
    source: formData.get("source") === "manual" ? "manual" : "telemetry",
    category: formData.get("category") || "Unclassified",
    reason: formData.get("reason") || undefined,
  });

  if (!parsed.success) {
    throw new Error(parsed.error.issues[0]?.message ?? "Invalid stop update");
  }

  const adminDb = createServiceRoleClient();
  const { error } = await adminDb.from("operation_stops").upsert(
    {
      operation_id: parsed.data.operation_id,
      stop_no: parsed.data.stop_no,
      stopped_at: parsed.data.stopped_at,
      resumed_at: parsed.data.resumed_at,
      duration_min: parsed.data.duration_min,
      feed_pos_mm: parsed.data.feed_pos_mm ?? null,
      source: parsed.data.source,
      category: parsed.data.category,
      reason: parsed.data.reason ?? null,
      created_by: actor.id,
      updated_at: new Date().toISOString(),
    },
    { onConflict: "operation_id,stop_no" }
  );

  if (error) {
    throw new Error(error.message);
  }

  revalidatePath("/dashboard", "layout");
  revalidatePath(`/dashboard/operations/${parsed.data.operation_id}`);
  revalidatePath("/dashboard/downtime");
}

export async function deleteOperationStopAction(formData: FormData) {
  await requireRole(["admin", "supervisor", "operator"]);
  const opId = Number(formData.get("operation_id"));
  const stopNo = Number(formData.get("stop_no"));
  if (!Number.isFinite(opId) || opId <= 0 || !Number.isFinite(stopNo) || stopNo <= 0) {
    return;
  }

  const adminDb = createServiceRoleClient();
  await adminDb
    .from("operation_stops")
    .delete()
    .eq("operation_id", opId)
    .eq("stop_no", stopNo);

  revalidatePath("/dashboard", "layout");
  revalidatePath(`/dashboard/operations/${opId}`);
  revalidatePath("/dashboard/downtime");
}


export async function quickClassifyStopAction(input: {
  operation_id: number;
  stop_no: number;
  stopped_at: string;
  resumed_at: string;
  duration_min: number;
  feed_pos_mm: number | null;
  source: "telemetry" | "manual";
  category: string;
  reason?: string;
}): Promise<{ ok: boolean; message: string }> {
  try {
    const actor = await requireRole(["admin", "supervisor", "operator"]);
    const parsed = saveStopReasonSchema.safeParse(input);
    if (!parsed.success) {
      return {
        ok: false,
        message: parsed.error.issues[0]?.message ?? "Invalid stop classification.",
      };
    }

    const adminDb = createServiceRoleClient();
    const { error } = await adminDb.from("operation_stops").upsert(
      {
        operation_id: parsed.data.operation_id,
        stop_no: parsed.data.stop_no,
        stopped_at: parsed.data.stopped_at,
        resumed_at: parsed.data.resumed_at,
        duration_min: parsed.data.duration_min,
        feed_pos_mm: parsed.data.feed_pos_mm ?? null,
        source: parsed.data.source,
        category: parsed.data.category,
        reason: parsed.data.reason ?? null,
        created_by: actor.id,
        updated_at: new Date().toISOString(),
      },
      { onConflict: "operation_id,stop_no" }
    );

    if (error) {
      return { ok: false, message: error.message };
    }

    revalidatePath("/dashboard", "layout");
    revalidatePath(`/dashboard/operations/${parsed.data.operation_id}`);
    revalidatePath("/dashboard/downtime");
    revalidatePath("/dashboard/kpi-scorecard");

    return {
      ok: true,
      message: `OP #${parsed.data.operation_id} Stop #${parsed.data.stop_no} → ${parsed.data.category}`,
    };
  } catch (err) {
    return {
      ok: false,
      message: err instanceof Error ? err.message : "Failed to classify stop.",
    };
  }
}

export async function bulkClassifyStopsAction(input: {
  stops: Array<{
    operation_id: number;
    stop_no: number;
    stopped_at: string;
    resumed_at: string;
    duration_min: number;
    feed_pos_mm: number | null;
    source: "telemetry" | "manual";
  }>;
  category: string;
  reason?: string;
}): Promise<{ ok: boolean; message: string; count?: number }> {
  try {
    const actor = await requireRole(["admin", "supervisor", "operator"]);
    const category = String(input.category ?? "").trim();
    if (!category || input.stops.length === 0) {
      return { ok: false, message: "Select at least one stop and a category." };
    }

    const nowIso = new Date().toISOString();
    const rows = input.stops.slice(0, 100).map((s) => ({
      operation_id: s.operation_id,
      stop_no: s.stop_no,
      stopped_at: s.stopped_at,
      resumed_at: s.resumed_at,
      duration_min: s.duration_min,
      feed_pos_mm: s.feed_pos_mm ?? null,
      source: s.source,
      category,
      reason: input.reason?.trim() || null,
      created_by: actor.id,
      updated_at: nowIso,
    }));

    const adminDb = createServiceRoleClient();
    const { error } = await adminDb
      .from("operation_stops")
      .upsert(rows, { onConflict: "operation_id,stop_no" });

    if (error) {
      return { ok: false, message: error.message };
    }

    revalidatePath("/dashboard", "layout");
    revalidatePath("/dashboard/downtime");
    revalidatePath("/dashboard/kpi-scorecard");

    return {
      ok: true,
      count: rows.length,
      message: `Classified ${rows.length} stop(s) as "${category}".`,
    };
  } catch (err) {
    return {
      ok: false,
      message: err instanceof Error ? err.message : "Failed to bulk classify stops.",
    };
  }
}
