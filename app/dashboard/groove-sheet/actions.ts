"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireRole } from "@/lib/auth";
import { createServiceRoleClient } from "@/lib/db";
import { createUserServerClient } from "@/lib/supabase/server";
import type { ActionResult } from "@/lib/platform-config";
import { formatCairoTimestamp } from "@/lib/analytics/groove-intelligence";
import {
  buildDemoGrooveSheetRows,
  DEMO_DRUM_SERIAL,
  DEMO_GROOVE_SHEET_TAG,
  parseQuickBlocks,
} from "@/lib/groove-sheet";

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

export async function seedDummyGrooveSheetAction(
  machineCode: string
): Promise<ActionResult> {
  try {
    const profile = await requireRole(["admin", "supervisor", "operator"]);
    const supabase = createServiceRoleClient();
    const actor = profile.full_name || profile.email || "Demo Seeder";

    // Prevent duplicate demo seeding
    const { data: existingDemo } = await supabase
      .from("operation_details")
      .select("operation_id")
      .ilike("notes", `%${DEMO_GROOVE_SHEET_TAG}%`)
      .limit(1);

    if (existingDemo && existingDemo.length > 0) {
      return {
        ok: false,
        message: "Demo test data is already loaded. Delete it first before re-seeding.",
      };
    }

    // Ensure machine has a mounted drum; if not, create DRUM-DEMO-TEST
    let { data: mountedDrum } = await supabase
      .from("roller_drums")
      .select("id, groove_sets_count, current_diameter_mm")
      .eq("mounted_machine_code", machineCode)
      .eq("status", "mounted")
      .order("roller_position", { ascending: true })
      .limit(1)
      .maybeSingle();

    const nowIso = formatCairoTimestamp();

    if (!mountedDrum) {
      const { data: createdDrum, error: drumErr } = await supabase
        .from("roller_drums")
        .insert({
          serial: DEMO_DRUM_SERIAL,
          name: `${machineCode} — Demo Test Drum (DX3623J · 330→320 Ø)`,
          roller_position: "main_set",
          manufacturer: "Changsha Beto",
          coating_material: "Polyurethane 90A",
          initial_diameter_mm: 330,
          current_diameter_mm: 320,
          min_diameter_mm: 290,
          core_diameter_mm: 273,
          regroove_depth_loss_mm: 2.8,
          groove_sets_count: 6,
          drawing_no: "DX3623J.80.5-22",
          slot_pitch_mm: 3.1,
          total_grooves: 736,
          status: "mounted",
          mounted_machine_code: machineCode,
          mounted_at: nowIso,
          installed_at: nowIso,
          notes: DEMO_GROOVE_SHEET_TAG,
        })
        .select("id, groove_sets_count, current_diameter_mm")
        .single();

      if (drumErr || !createdDrum) {
        return {
          ok: false,
          message: drumErr?.message ?? "Failed to create demo roller drum.",
        };
      }

      const setsPayload = Array.from({ length: 6 }, (_, i) => ({
        drum_id: createdDrum.id,
        groove_set: i + 1,
        pitch_mm: 18.6,
        target_slab_thickness_mm: 18,
        wire_diameter_mm: 0.6,
        max_uses: 30,
        manual_offset_uses: 0,
        status: "active",
        notes: DEMO_GROOVE_SHEET_TAG,
      }));

      const { error: setsErr } = await supabase
        .from("roller_groove_sets")
        .insert(setsPayload);

      if (setsErr) {
        return { ok: false, message: setsErr.message };
      }

      mountedDrum = createdDrum;
    }

    const { data: grooveSets } = await supabase
      .from("roller_groove_sets")
      .select("id, groove_set, status")
      .eq("drum_id", mountedDrum.id)
      .order("groove_set", { ascending: true });

    const setsList = grooveSets ?? [];
    if (setsList.length === 0) {
      return { ok: false, message: "Mounted drum has no groove sets." };
    }

    const { data: maxOp } = await supabase
      .from("operations")
      .select("id")
      .order("id", { ascending: false })
      .limit(1)
      .maybeSingle();

    const startOpId = (maxOp?.id ?? 116) + 1;
    const demoRows = buildDemoGrooveSheetRows(startOpId, setsList.length);

    const baseMs = Date.now() - demoRows.length * 4 * 3600 * 1000;
    const opsPayload = demoRows.map((r, idx) => ({
      id: r.operation_id,
      machine_code: machineCode,
      started_at: new Date(baseMs + idx * 4 * 3600 * 1000)
        .toISOString()
        .slice(0, 19),
      ended_at: new Date(baseMs + idx * 4 * 3600 * 1000 + 3 * 3600 * 1000)
        .toISOString()
        .slice(0, 19),
      status: "completed",
    }));

    const { error: opsErr } = await supabase.from("operations").insert(opsPayload);
    if (opsErr) {
      return { ok: false, message: opsErr.message };
    }

    const detailsPayload = demoRows.map((r) => ({
      operation_id: r.operation_id,
      groove_set: r.groove_set,
      operator_start: actor,
      notes: DEMO_GROOVE_SHEET_TAG,
    }));

    const { error: detErr } = await supabase
      .from("operation_details")
      .insert(detailsPayload);
    if (detErr) {
      return { ok: false, message: detErr.message };
    }

    const stonesPayload = demoRows.flatMap((r) =>
      r.blocks.map((b) => ({
        operation_id: r.operation_id,
        stone_name: b.stone_name,
        slabs: b.slabs,
      }))
    );

    if (stonesPayload.length > 0) {
      const { error: stErr } = await supabase
        .from("operation_stones")
        .insert(stonesPayload);
      if (stErr) {
        return { ok: false, message: stErr.message };
      }
    }

    // Mark 2 sample grooves as worn so the blue vertical line is immediately visible
    for (const r of demoRows) {
      if (!r.markWornHere) continue;
      const targetSet = setsList.find((s) => s.groove_set === r.groove_set);
      if (!targetSet || (targetSet.status !== "active" && targetSet.status !== "standby")) {
        continue;
      }

      await supabase
        .from("roller_groove_sets")
        .update({
          status: "worn",
          worn_at_operation_id: r.operation_id,
          worn_at: nowIso,
          worn_by: actor,
          last_inspected_at: nowIso,
          updated_at: nowIso,
        })
        .eq("id", targetSet.id);

      await supabase.from("roller_groove_events").insert({
        drum_id: mountedDrum.id,
        groove_set_id: targetSet.id,
        event_type: "inspection",
        machine_code: machineCode,
        diameter_before_mm: mountedDrum.current_diameter_mm,
        diameter_after_mm: mountedDrum.current_diameter_mm,
        condition: "Worn",
        cost: 0,
        performed_by: actor,
        performed_at: nowIso,
        notes: DEMO_GROOVE_SHEET_TAG,
      });
    }

    revalidateSheetPaths();
    return {
      ok: true,
      message: `Loaded ${demoRows.length} demo cuts (#${startOpId}–#${startOpId + demoRows.length - 1}) onto ${machineCode}.`,
    };
  } catch (err) {
    return {
      ok: false,
      message: err instanceof Error ? err.message : "Failed to load demo data.",
    };
  }
}

export async function deleteDummyGrooveSheetAction(): Promise<ActionResult> {
  try {
    await requireRole(["admin", "supervisor", "operator"]);
    const supabase = createServiceRoleClient();
    const nowIso = formatCairoTimestamp();

    const { data: demoDetails } = await supabase
      .from("operation_details")
      .select("operation_id")
      .ilike("notes", `%${DEMO_GROOVE_SHEET_TAG}%`);

    const demoOpIds = (demoDetails ?? []).map((d) => d.operation_id);

    if (demoOpIds.length > 0) {
      await supabase
        .from("roller_groove_sets")
        .update({
          status: "active",
          worn_at_operation_id: null,
          worn_at: null,
          worn_by: null,
          updated_at: nowIso,
        })
        .in("worn_at_operation_id", demoOpIds);

      await supabase
        .from("operations")
        .delete()
        .in("id", demoOpIds);
    }

    await supabase
      .from("roller_groove_events")
      .delete()
      .ilike("notes", `%${DEMO_GROOVE_SHEET_TAG}%`);

    await supabase
      .from("roller_drums")
      .delete()
      .eq("serial", DEMO_DRUM_SERIAL);

    revalidateSheetPaths();
    return {
      ok: true,
      message:
        demoOpIds.length > 0
          ? `Deleted ${demoOpIds.length} demo cuts and restored affected grooves.`
          : "Demo test data cleaned up.",
    };
  } catch (err) {
    return {
      ok: false,
      message: err instanceof Error ? err.message : "Failed to delete demo data.",
    };
  }
}
