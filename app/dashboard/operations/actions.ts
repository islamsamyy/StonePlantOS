"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireRole } from "@/lib/auth";
import { createServiceRoleClient } from "@/lib/db";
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
  machine_code: z.string().trim().min(1).default("MWS-01"),
  started_at: z.string().trim().min(1, "Start timestamp is required"),
  ended_at: z.string().trim().optional().nullable(),
  status: z.enum(["completed", "running"]).default("completed"),
  wire_serial: z.string().trim().optional().nullable(),
  operator_start: z.string().trim().optional().nullable(),
  operator_end: z.string().trim().optional().nullable(),
  groove_set: z.coerce.number().int().min(1).max(6).nullable().optional(),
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

  // Persist Operator Paper Sheet extended fields (migration 010)
  await adminDb
    .from("operation_details")
    .update({
      notes: data.notes ?? null,
      wire_diameter_mm: data.wire_diameter_mm ?? null,
      roller_diameter_mm: data.roller_diameter_mm ?? null,
      spool_a1_condition: data.spool_a1_condition ?? null,
      spool_a2_condition: data.spool_a2_condition ?? null,
      power_after: data.power_after ?? null,
      a1_length_end_m: data.a1_length_end_m ?? null,
      a2_length_end_m: data.a2_length_end_m ?? null,
      tables_condition: data.tables_condition ?? null,
      cut_straightness: data.cut_straightness ?? null,
      cabin_pulleys_condition: data.cabin_pulleys_condition ?? null,
      roller_condition: data.roller_condition ?? null,
    })
    .eq("operation_id", targetOpId);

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

  revalidatePath("/dashboard", "layout");
  revalidatePath(`/dashboard/operations/${targetOpId}`);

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
  const nextStatus = formData.get("next_status") === "running" ? "running" : "completed";
  if (!Number.isFinite(opId) || opId <= 0) return;

  const adminDb = createServiceRoleClient();
  const updatePayload: { status: "running" | "completed"; ended_at?: string } = {
    status: nextStatus,
  };
  if (nextStatus === "completed") {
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
