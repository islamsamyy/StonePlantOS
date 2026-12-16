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

interface FloorTerminalDbClient {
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

function revalidateFloorTerminalPaths() {
  safeRevalidate("/dashboard/floor-terminal");
  safeRevalidate("/dashboard/block-yard");
  safeRevalidate("/dashboard/slabs");
  safeRevalidate("/dashboard/inventory");
  safeRevalidate("/dashboard");
}

/**
 * Records a completed multi-stage production run, its input/output lineage rows,
 * stage/breakage updates, optional inline split_bundle(), consumable usages,
 * and optional inventory issue movements atomically via `complete_stage_run` RPC.
 */
export async function completeStageRunAction(
  rawInput: StageRunCompleteInput
): Promise<
  | { ok: true; runId: number; runCode: string; childBundleId?: number }
  | { ok: false; error: string }
> {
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

    const { data: rpcData, error: rpcErr } = await db.rpc("complete_stage_run", {
      p_payload: {
        actor_id: actor.id,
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
        source: data.source,
        notes: data.notes ?? null,
        inputs: data.inputs,
        consumptions: data.consumptions,
        auto_deduct_inventory: Boolean(data.auto_deduct_inventory),
        auto_split: data.auto_split ?? null,
        client_id: data.client_id ?? null,
      },
    });

    if (rpcErr || !rpcData || typeof rpcData !== "object" || Array.isArray(rpcData)) {
      return {
        ok: false,
        error: rpcErr?.message ?? "Failed to complete stage run.",
      };
    }

    const resObj = rpcData as Record<string, unknown>;
    const runId = Number(resObj.run_id);
    const savedRunCode = String(resObj.run_code ?? runCode);
    const rawChildId = resObj.child_bundle_id;
    const childBundleId =
      rawChildId !== null && rawChildId !== undefined && Number.isFinite(Number(rawChildId))
        ? Number(rawChildId)
        : undefined;

    revalidateFloorTerminalPaths();

    return {
      ok: true,
      runId,
      runCode: savedRunCode,
      ...(childBundleId !== undefined ? { childBundleId } : {}),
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

    revalidateFloorTerminalPaths();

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

    revalidateFloorTerminalPaths();

    return { ok: true, slabCount: Number(data) };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "Failed to serialize bundle.",
    };
  }
}
