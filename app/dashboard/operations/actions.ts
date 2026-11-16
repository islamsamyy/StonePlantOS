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
  stones: z.array(stoneInputSchema).optional(),
  steps: z.array(stepInputSchema).optional(),
});

export type OperationFormInput = z.infer<typeof operationFormSchema>;

export async function saveOperationDataAction(rawInput: OperationFormInput) {
  await requireRole(["admin", "supervisor", "operator"]);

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
    const { data: maxOpRow } = await adminDb
      .from("operations")
      .select("id")
      .order("id", { ascending: false })
      .limit(1)
      .maybeSingle();
    targetOpId = (maxOpRow?.id ?? 0) + 1;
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
    recorded_cost_time_min: st.recorded_cost_time_min ?? null,
    recorded_cost_line_m: st.recorded_cost_line_m ?? null,
    recorded_avg_line_m: st.recorded_avg_line_m ?? null,
  }));

  const payload = {
    kind: "operations",
    filename: `manual-entry-op-${targetOpId}.json`,
    storage_path: null,
    rows_read: 1 + stonesPayload.length + stepsPayload.length,
    rows_accepted: 1 + stonesPayload.length + stepsPayload.length,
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
      },
    ],
    steps: stepsPayload,
    telemetry: [],
    checks: [],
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

  revalidatePath("/dashboard", "layout");
  revalidatePath(`/dashboard/operations/${targetOpId}`);

  return {
    ok: true as const,
    operation_id: targetOpId,
    batch_id: String((rpcRes as Record<string, unknown> | null)?.batch_id ?? ""),
    stones_inserted: stonesPayload.length,
    steps_upserted: stepsPayload.length,
  };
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
    updatePayload.ended_at = new Date().toISOString().slice(0, 19);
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
