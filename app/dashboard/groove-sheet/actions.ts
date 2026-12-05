"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireRole } from "@/lib/auth";
import { createUserServerClient } from "@/lib/supabase/server";
import type { ActionResult } from "@/lib/platform-config";
import { formatCairoTimestamp } from "@/lib/analytics/groove-intelligence";
import { parseQuickBlocks } from "@/lib/groove-sheet";

const LOCKED_STATUSES = new Set(["worn", "regrooving", "retired"]);

const setGrooveSchema = z.object({
  operationId: z.coerce.number().int().positive(),
  machineCode: z.string().trim().min(1).max(40),
  grooveSet: z.number().int().min(1).max(24).nullable(),
});

const markWornSchema = z.object({
  grooveSetId: z.coerce.number().int().positive(),
  operationId: z.coerce.number().int().positive().nullable().optional(),
  notes: z.string().trim().max(400).optional(),
});

const reopenGrooveSchema = z.object({
  grooveSetId: z.coerce.number().int().positive(),
  notes: z.string().trim().max(400).optional(),
});

const quickAddCutSchema = z.object({
  operationId: z.coerce.number().int().positive("Cut number must be a positive integer"),
  machineCode: z.string().trim().min(1).max(40),
  grooveSet: z.preprocess(
    (v) => (v === "" || v === null || v === undefined ? null : Number(v)),
    z.number().int().min(1).max(24).nullable()
  ),
  slabsInput: z.string().trim().max(80).default(""),
  stonesInput: z.string().trim().max(160).default(""),
  notes: z.string().trim().max(400).optional().default(""),
});

function revalidateSheetPaths(operationId?: number | null) {
  revalidatePath("/dashboard/groove-sheet");
  revalidatePath("/dashboard/grooves");
  revalidatePath("/dashboard/operations");
  if (operationId) {
    revalidatePath(`/dashboard/operations/${operationId}`);
  }
  revalidatePath("/dashboard");
}

async function assertGrooveIsAvailable(
  supabase: Awaited<ReturnType<typeof createUserServerClient>>,
  machineCode: string,
  grooveSet: number
): Promise<string | null> {
  const { data: drum } = await supabase
    .from("roller_drums")
    .select("id")
    .eq("mounted_machine_code", machineCode)
    .eq("status", "mounted")
    .order("roller_position", { ascending: true })
    .limit(1)
    .maybeSingle();

  if (!drum) return null;

  const { data: setRow } = await supabase
    .from("roller_groove_sets")
    .select("status")
    .eq("drum_id", drum.id)
    .eq("groove_set", grooveSet)
    .maybeSingle();

  if (setRow && LOCKED_STATUSES.has(setRow.status)) {
    return `Groove #${grooveSet} is marked "${setRow.status}" and cannot be selected.`;
  }
  return null;
}

export async function setOperationGrooveAction(input: {
  operationId: number;
  machineCode: string;
  grooveSet: number | null;
}): Promise<ActionResult> {
  try {
    await requireRole(["admin", "supervisor", "operator"]);
    const parsed = setGrooveSchema.safeParse(input);
    if (!parsed.success) {
      return {
        ok: false,
        message: parsed.error.issues[0]?.message ?? "Invalid groove selection.",
      };
    }

    const { operationId, machineCode, grooveSet } = parsed.data;
    const supabase = await createUserServerClient();

    if (grooveSet !== null) {
      const blockedReason = await assertGrooveIsAvailable(supabase, machineCode, grooveSet);
      if (blockedReason) {
        return { ok: false, message: blockedReason };
      }
    }

    const { error } = await supabase
      .from("operation_details")
      .upsert(
        {
          operation_id: operationId,
          groove_set: grooveSet,
        },
        { onConflict: "operation_id" }
      );

    if (error) {
      return { ok: false, message: error.message };
    }

    revalidateSheetPaths(operationId);
    return {
      ok: true,
      message:
        grooveSet !== null
          ? `Cut #${operationId} → Groove #${grooveSet} saved.`
          : `Cut #${operationId} groove cleared.`,
    };
  } catch (err) {
    return {
      ok: false,
      message: err instanceof Error ? err.message : "Failed to save groove selection.",
    };
  }
}

export async function markGrooveWornAction(input: {
  grooveSetId: number;
  operationId?: number | null;
  notes?: string;
}): Promise<ActionResult> {
  try {
    const profile = await requireRole(["admin", "supervisor", "operator"]);
    const parsed = markWornSchema.safeParse(input);
    if (!parsed.success) {
      return {
        ok: false,
        message: parsed.error.issues[0]?.message ?? "Invalid groove parameters.",
      };
    }

    const supabase = await createUserServerClient();
    const actor = profile.full_name || profile.email || "Operator";
    const { error } = await supabase.rpc("mark_groove_set_worn", {
      p_groove_set_id: parsed.data.grooveSetId,
      p_operation_id: parsed.data.operationId ?? null,
      p_performed_by: actor,
      p_notes: parsed.data.notes || null,
    });

    if (error) {
      return { ok: false, message: error.message };
    }

    revalidateSheetPaths(parsed.data.operationId ?? null);
    return {
      ok: true,
      message: parsed.data.operationId
        ? `Groove marked worn from Cut #${parsed.data.operationId}.`
        : "Groove marked worn.",
    };
  } catch (err) {
    return {
      ok: false,
      message: err instanceof Error ? err.message : "Failed to mark groove worn.",
    };
  }
}

export async function reopenGrooveAction(input: {
  grooveSetId: number;
  notes?: string;
}): Promise<ActionResult> {
  try {
    const profile = await requireRole(["admin", "supervisor", "operator"]);
    const parsed = reopenGrooveSchema.safeParse(input);
    if (!parsed.success) {
      return {
        ok: false,
        message: parsed.error.issues[0]?.message ?? "Invalid groove parameters.",
      };
    }

    const supabase = await createUserServerClient();
    const actor = profile.full_name || profile.email || "Supervisor";
    const { error } = await supabase.rpc("reopen_groove_set", {
      p_groove_set_id: parsed.data.grooveSetId,
      p_performed_by: actor,
      p_notes: parsed.data.notes || null,
    });

    if (error) {
      return { ok: false, message: error.message };
    }

    revalidateSheetPaths();
    return { ok: true, message: "Groove reopened and set back to active." };
  } catch (err) {
    return {
      ok: false,
      message: err instanceof Error ? err.message : "Failed to reopen groove.",
    };
  }
}

export async function quickAddCutRowAction(
  _prev: ActionResult | null,
  formData: FormData
): Promise<ActionResult> {
  try {
    const profile = await requireRole(["admin", "supervisor", "operator"]);
    const parsed = quickAddCutSchema.safeParse({
      operationId: formData.get("operationId"),
      machineCode: formData.get("machineCode"),
      grooveSet: formData.get("grooveSet"),
      slabsInput: formData.get("slabsInput") ?? "",
      stonesInput: formData.get("stonesInput") ?? "",
      notes: formData.get("notes") ?? "",
    });

    if (!parsed.success) {
      return {
        ok: false,
        message: parsed.error.issues[0]?.message ?? "Invalid cut row input.",
      };
    }

    const d = parsed.data;
    const supabase = await createUserServerClient();

    if (d.grooveSet !== null) {
      const blockedReason = await assertGrooveIsAvailable(
        supabase,
        d.machineCode,
        d.grooveSet
      );
      if (blockedReason) {
        return { ok: false, message: blockedReason };
      }
    }

    // Ensure cut ID is not already taken
    const { data: existingOp } = await supabase
      .from("operations")
      .select("id")
      .eq("id", d.operationId)
      .maybeSingle();

    if (existingOp) {
      return {
        ok: false,
        message: `Cut #${d.operationId} already exists in the system.`,
      };
    }

    const nowCairo = formatCairoTimestamp();
    const actor = profile.full_name || profile.email || "Operator";

    const { error: opErr } = await supabase.from("operations").insert({
      id: d.operationId,
      machine_code: d.machineCode,
      started_at: nowCairo,
      status: "running",
    });

    if (opErr) {
      return { ok: false, message: opErr.message };
    }

    const { error: detErr } = await supabase.from("operation_details").insert({
      operation_id: d.operationId,
      groove_set: d.grooveSet,
      operator_start: actor,
      notes: d.notes || null,
    });

    if (detErr) {
      return { ok: false, message: detErr.message };
    }

    const blocks = parseQuickBlocks(d.slabsInput, d.stonesInput);
    if (blocks.length > 0) {
      const { data: masterStones } = await supabase
        .from("stones")
        .select("id, name");

      const stoneIdByLower = new Map<string, number>();
      for (const s of masterStones ?? []) {
        stoneIdByLower.set(s.name.trim().toLowerCase(), s.id);
      }

      const stoneRows = blocks.map((b) => ({
        operation_id: d.operationId,
        stone_id: stoneIdByLower.get(b.stone_name.trim().toLowerCase()) ?? null,
        stone_name: b.stone_name,
        slabs: b.slabs,
      }));

      const { error: stoneErr } = await supabase
        .from("operation_stones")
        .insert(stoneRows);

      if (stoneErr) {
        return { ok: false, message: stoneErr.message };
      }
    }

    revalidateSheetPaths(d.operationId);
    return {
      ok: true,
      message: `Cut #${d.operationId} added to sheet.`,
    };
  } catch (err) {
    return {
      ok: false,
      message: err instanceof Error ? err.message : "Failed to add cut row.",
    };
  }
}
