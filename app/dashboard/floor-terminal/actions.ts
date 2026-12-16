"use server";

import { revalidatePath } from "next/cache";
import { requireRole } from "@/lib/auth";
import { createUserServerClient } from "@/lib/supabase/server";
import {
  stageRunCompleteSchema,
  splitBundleSchema,
  serializeBundleSchema,
  type StageRunCompleteInput,
  type SplitBundleInput,
  type SerializeBundleInput,
} from "../../../lib/stoneplant";

const ALLOWED_ROLES = ["admin", "supervisor", "operator"] as const;

interface UntypedInsertChain {
  select: (cols: string) => {
    single: () => Promise<{
      data: { id: number; run_code: string } | null;
      error: { message: string } | null;
    }>;
  };
  then: Promise<{ error: { message: string } | null }>["then"];
}

interface FloorTerminalDbClient {
  from: (table: string) => {
    insert: (rows: unknown) => UntypedInsertChain;
  };
  rpc: (
    fn: string,
    args: Record<string, unknown>
  ) => Promise<{ data: unknown; error: { message: string } | null }>;
}

function safeRevalidate(path: string) {
  try {
    revalidatePath(path);
  } catch {
    // Ignore outside Next.js request context (e.g. unit tests)
  }
}

/**
 * Records a completed multi-stage production run, its input/output lineage rows,
 * consumable usages, and optional inventory issue movements under RLS.
 */
export async function completeStageRunAction(
  rawInput: StageRunCompleteInput
): Promise<{ ok: true; runId: number; runCode: string } | { ok: false; error: string }> {
  try {
    const actor = await requireRole([...ALLOWED_ROLES]);
    const parsed = stageRunCompleteSchema.safeParse(rawInput);
    if (!parsed.success) {
      return {
        ok: false,
        error: parsed.error.issues[0]?.message ?? "Invalid stage run data.",
      };
    }

    const data = parsed.data;
    const supabase = await createUserServerClient();
    const db = supabase as unknown as FloorTerminalDbClient;

    const nowIso = new Date().toISOString();
    const runCode = data.run_code || `SR-${data.machine_code}-${Date.now()}`;

    const { data: insertedRun, error: runErr } = await db
      .from("stage_runs")
      .insert({
        run_code: runCode,
        machine_code: data.machine_code,
        stage_type: data.stage_type,
        operator_id: data.operator_id ?? null,
        shift_id: data.shift_id ?? null,
        started_at: data.started_at ?? nowIso,
        ended_at: data.ended_at ?? nowIso,
        duration_hours: data.duration_hours,
        meter_area_m2: data.meter_area_m2 ?? null,
        power_kwh: data.power_kwh ?? null,
        status: "completed",
        source: data.source,
        notes: data.notes ?? null,
      })
      .select("id, run_code")
      .single();

    if (runErr || !insertedRun) {
      return {
        ok: false,
        error: runErr?.message ?? "Failed to create stage run.",
      };
    }

    const inputRows = data.inputs.map((inp) => ({
      stage_run_id: insertedRun.id,
      raw_block_id: inp.raw_block_id ?? null,
      bundle_id: inp.bundle_id ?? null,
      slab_id: inp.slab_id ?? null,
      input_slabs_count: inp.input_slabs_count ?? null,
      output_slabs_count: inp.output_slabs_count ?? null,
      broken_count: inp.broken_count ?? 0,
      input_area_m2: inp.input_area_m2 ?? null,
      output_area_m2: inp.output_area_m2 ?? null,
      new_grade: inp.new_grade ?? null,
      output_order_line_id: inp.output_order_line_id ?? null,
      delivered_area_m2: inp.delivered_area_m2 ?? null,
    }));

    const { error: inputsErr } = await db
      .from("stage_run_inputs")
      .insert(inputRows);

    if (inputsErr) {
      return { ok: false, error: inputsErr.message };
    }

    if (data.consumptions.length > 0) {
      const consumptionRows = data.consumptions.map((c) => ({
        stage_run_id: insertedRun.id,
        inventory_item_id: c.inventory_item_id,
        qty_used: c.qty_used,
        unit_cost_snapshot: c.unit_cost_snapshot ?? 0,
        notes: c.notes ?? null,
      }));

      const { error: consErr } = await db
        .from("stage_consumptions")
        .insert(consumptionRows);

      if (consErr) {
        return { ok: false, error: consErr.message };
      }

      if (data.auto_deduct_inventory) {
        const movementRows = data.consumptions.map((c) => ({
          item_id: c.inventory_item_id,
          movement_type: "issue",
          qty: c.qty_used,
          notes: c.notes ?? `Stage run ${insertedRun.run_code}`,
          created_by: actor.id,
        }));

        const { error: movErr } = await supabase
          .from("inventory_movements")
          .insert(movementRows);

        if (movErr) {
          return { ok: false, error: movErr.message };
        }
      }
    }

    safeRevalidate("/dashboard/floor-terminal");
    safeRevalidate("/dashboard/inventory");
    safeRevalidate("/dashboard");

    return {
      ok: true,
      runId: insertedRun.id,
      runCode: insertedRun.run_code,
    };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "Failed to complete stage run.",
    };
  }
}

/**
 * Splits a non-serialized slab bundle into a child bundle via `split_bundle` RPC.
 */
export async function splitBundleAction(
  rawInput: SplitBundleInput
): Promise<{ ok: true; childBundleId: number } | { ok: false; error: string }> {
  try {
    await requireRole([...ALLOWED_ROLES]);
    const parsed = splitBundleSchema.safeParse(rawInput);
    if (!parsed.success) {
      return {
        ok: false,
        error: parsed.error.issues[0]?.message ?? "Invalid split bundle data.",
      };
    }

    const supabase = await createUserServerClient();
    const db = supabase as unknown as FloorTerminalDbClient;

    const { data, error } = await db.rpc("split_bundle", {
      p_bundle_id: parsed.data.bundle_id,
      p_slabs_to_split: parsed.data.slabs_to_split,
      p_new_grade: parsed.data.new_grade ?? null,
      p_new_stage: parsed.data.new_stage ?? null,
    });

    if (error || data === null || data === undefined) {
      return {
        ok: false,
        error: error?.message ?? "Failed to split bundle.",
      };
    }

    safeRevalidate("/dashboard/floor-terminal");
    safeRevalidate("/dashboard");

    return { ok: true, childBundleId: Number(data) };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "Failed to split bundle.",
    };
  }
}

/**
 * Materializes individual QR-tracked slabs from a bundle via `serialize_bundle_to_slabs` RPC.
 */
export async function serializeBundleAction(
  rawInput: SerializeBundleInput
): Promise<{ ok: true; slabCount: number } | { ok: false; error: string }> {
  try {
    await requireRole([...ALLOWED_ROLES]);
    const parsed = serializeBundleSchema.safeParse(rawInput);
    if (!parsed.success) {
      return {
        ok: false,
        error: parsed.error.issues[0]?.message ?? "Invalid serialize bundle data.",
      };
    }

    const supabase = await createUserServerClient();
    const db = supabase as unknown as FloorTerminalDbClient;

    const { data, error } = await db.rpc("serialize_bundle_to_slabs", {
      p_bundle_id: parsed.data.bundle_id,
      p_default_length_mm: parsed.data.default_length_mm,
      p_default_width_mm: parsed.data.default_width_mm,
    });

    if (error || data === null || data === undefined) {
      return {
        ok: false,
        error: error?.message ?? "Failed to serialize bundle.",
      };
    }

    safeRevalidate("/dashboard/floor-terminal");
    safeRevalidate("/dashboard");

    return { ok: true, slabCount: Number(data) };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "Failed to serialize bundle.",
    };
  }
}
