"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireRole } from "@/lib/auth";
import { createUserServerClient } from "@/lib/supabase/server";
import { createServiceRoleClient } from "@/lib/db";
import type { ActionResult } from "@/lib/platform-config";
import type { Json } from "@/lib/database.types";
import { ANDON_PRESETS, shouldAutoLogAndonStop } from "@/lib/lean";

function friendlyLeanError(err: { message?: string; code?: string }): string {
  const msg = err.message ?? "Database error";
  if (
    err.code === "42P01" ||
    msg.includes("does not exist") ||
    msg.includes("Could not find the table")
  ) {
    return "Lean tables not migrated yet — run supabase/migrations/023_lean_manufacturing_suite.sql in Supabase SQL Editor.";
  }
  return msg;
}

function revalidateLeanPaths() {
  revalidatePath("/dashboard/lean");
  revalidatePath("/dashboard/wallboard");
  revalidatePath("/dashboard/wire-guard");
  revalidatePath("/dashboard/downtime");
  revalidatePath("/dashboard");
}

// =============================================================================
// 1. INTERACTIVE ANDON CALLS
// =============================================================================

const createAndonSchema = z.object({
  machineCode: z.string().trim().min(1).max(40).default("MWS-01"),
  operationId: z.preprocess(
    (v) => (v === "" || v === null || v === undefined ? null : Number(v)),
    z.number().int().positive().nullable()
  ),
  callType: z.enum([
    "maintenance",
    "wire_break",
    "wire_break_risk",
    "crane",
    "quality",
    "safety",
    "material",
  ]),
  severity: z.enum(["info", "warning", "critical"]).default("warning"),
  notes: z.string().trim().max(400).optional(),
});

export async function createAndonCallAction(input: {
  machineCode: string;
  operationId?: number | null;
  callType:
    | "maintenance"
    | "wire_break"
    | "wire_break_risk"
    | "crane"
    | "quality"
    | "safety"
    | "material";
  severity?: "info" | "warning" | "critical";
  notes?: string;
}): Promise<ActionResult> {
  try {
    const actor = await requireRole(["admin", "supervisor", "operator"]);
    const preset = ANDON_PRESETS.find((p) => p.type === input.callType);
    const parsed = createAndonSchema.safeParse({
      machineCode: input.machineCode || "MWS-01",
      operationId: input.operationId ?? null,
      callType: input.callType,
      severity: input.severity ?? preset?.defaultSeverity ?? "warning",
      notes: input.notes,
    });
    if (!parsed.success) {
      return {
        ok: false,
        message: parsed.error.issues[0]?.message ?? "Invalid Andon call.",
      };
    }

    const supabase = await createUserServerClient();
    const { error } = await supabase.from("andon_calls").insert({
      machine_code: parsed.data.machineCode,
      operation_id: parsed.data.operationId,
      call_type: parsed.data.callType,
      severity: parsed.data.severity,
      status: "open",
      notes: parsed.data.notes || null,
      raised_by: actor.full_name || actor.email,
      created_by: actor.id,
    });

    if (error) return { ok: false, message: friendlyLeanError(error) };
    revalidateLeanPaths();
    return {
      ok: true,
      message: `Andon raised on ${parsed.data.machineCode} (${preset?.labelEn ?? parsed.data.callType}).`,
    };
  } catch (err) {
    return {
      ok: false,
      message: err instanceof Error ? err.message : "Failed to raise Andon call.",
    };
  }
}

export async function acknowledgeAndonCallAction(id: number): Promise<ActionResult> {
  try {
    const actor = await requireRole(["admin", "supervisor", "operator"]);
    const supabase = await createUserServerClient();
    const { data: row, error: fetchErr } = await supabase
      .from("andon_calls")
      .select("id, created_at, status")
      .eq("id", id)
      .maybeSingle();

    if (fetchErr) return { ok: false, message: friendlyLeanError(fetchErr) };
    if (!row) return { ok: false, message: "Andon call not found." };

    const now = new Date();
    const createdMs = Date.parse(row.created_at.replace(" ", "T") + "Z");
    const responseMin = Number.isFinite(createdMs)
      ? Math.max(0, Math.round(((now.getTime() - createdMs) / 60000) * 10) / 10)
      : null;

    const { error } = await supabase
      .from("andon_calls")
      .update({
        status: "acknowledged",
        acknowledged_by: actor.full_name || actor.email,
        acknowledged_at: now.toISOString().slice(0, 19).replace("T", " "),
        response_min: responseMin,
      })
      .eq("id", id);

    if (error) return { ok: false, message: friendlyLeanError(error) };
    revalidateLeanPaths();
    return { ok: true, message: `Andon #${id} acknowledged.` };
  } catch (err) {
    return {
      ok: false,
      message: err instanceof Error ? err.message : "Failed to acknowledge Andon.",
    };
  }
}

export async function resolveAndonCallAction(
  id: number,
  resolutionNote?: string
): Promise<ActionResult> {
  try {
    const actor = await requireRole(["admin", "supervisor", "operator"]);
    const supabase = await createUserServerClient();
    const { data: row, error: fetchErr } = await supabase
      .from("andon_calls")
      .select("*")
      .eq("id", id)
      .maybeSingle();

    if (fetchErr) return { ok: false, message: friendlyLeanError(fetchErr) };
    if (!row) return { ok: false, message: "Andon call not found." };

    const now = new Date();
    const nowStr = now.toISOString().slice(0, 19).replace("T", " ");
    const createdMs = Date.parse(row.created_at.replace(" ", "T") + "Z");
    const resolutionMin = Number.isFinite(createdMs)
      ? Math.max(1, Math.round(((now.getTime() - createdMs) / 60000) * 10) / 10)
      : 1;

    const mergedNotes = [row.notes, resolutionNote?.trim()]
      .filter(Boolean)
      .join(" | ");

    const { error } = await supabase
      .from("andon_calls")
      .update({
        status: "resolved",
        resolved_by: actor.full_name || actor.email,
        resolved_at: nowStr,
        resolution_min: resolutionMin,
        notes: mergedNotes || null,
      })
      .eq("id", id);

    if (error) return { ok: false, message: friendlyLeanError(error) };

    // Auto-log resolved Andon call into operation_stops when linked to an active operation
    // (exempting automated preventive `wire_break_risk` calls so saved cuts never pollute wire-break KPIs)
    const shouldLogStop = Boolean(row.operation_id) && shouldAutoLogAndonStop(row.call_type);
    if (shouldLogStop && row.operation_id) {
      const preset = ANDON_PRESETS.find((p) => p.type === row.call_type);
      const adminDb = createServiceRoleClient();
      const { data: maxStop } = await adminDb
        .from("operation_stops")
        .select("stop_no")
        .eq("operation_id", row.operation_id)
        .order("stop_no", { ascending: false })
        .limit(1)
        .maybeSingle();

      const nextStopNo = (maxStop?.stop_no ?? 0) + 1;
      await adminDb.from("operation_stops").insert({
        operation_id: row.operation_id,
        stop_no: nextStopNo,
        stopped_at: row.created_at.slice(0, 19).replace("T", " "),
        resumed_at: nowStr,
        duration_min: resolutionMin,
        category: preset?.stopCategory ?? "Maintenance",
        reason: mergedNotes || `Andon #${id} (${row.call_type})`,
        source: "manual",
        created_by: actor.id,
      });
    }

    revalidateLeanPaths();
    return {
      ok: true,
      message: shouldLogStop && row.operation_id
        ? `Andon #${id} resolved (${resolutionMin} min) & logged to OP #${row.operation_id} stops.`
        : `Andon #${id} resolved (${resolutionMin} min).`,
    };
  } catch (err) {
    return {
      ok: false,
      message: err instanceof Error ? err.message : "Failed to resolve Andon.",
    };
  }
}

export async function deleteAndonCallAction(id: number): Promise<ActionResult> {
  try {
    await requireRole(["admin", "supervisor"]);
    const supabase = await createUserServerClient();
    const { error } = await supabase.from("andon_calls").delete().eq("id", id);
    if (error) return { ok: false, message: friendlyLeanError(error) };
    revalidateLeanPaths();
    return { ok: true, message: `Andon #${id} deleted.` };
  } catch (err) {
    return {
      ok: false,
      message: err instanceof Error ? err.message : "Failed to delete Andon.",
    };
  }
}

// =============================================================================
// 2. SMED CHANGEOVER LOGS
// =============================================================================

export async function saveSmedChangeoverAction(input: {
  machineCode: string;
  operatorName?: string;
  targetMin: number;
  internalMin: number;
  externalMin: number;
  steps: Array<{
    id: string;
    labelEn: string;
    labelAr: string;
    type: "internal" | "external";
    durationMin: number;
  }>;
  notes?: string;
}): Promise<ActionResult> {
  try {
    const actor = await requireRole(["admin", "supervisor", "operator"]);
    if (input.internalMin < 0 || input.externalMin < 0) {
      return { ok: false, message: "Durations cannot be negative." };
    }
    const supabase = await createUserServerClient();
    const { error } = await supabase.from("smed_changeovers").insert({
      machine_code: input.machineCode || "MWS-01",
      operator_name: input.operatorName?.trim() || actor.full_name || actor.email,
      target_min: Math.max(5, input.targetMin || 45),
      internal_min: Math.round(input.internalMin * 10) / 10,
      external_min: Math.round(input.externalMin * 10) / 10,
      steps_json: input.steps as unknown as Json,
      notes: input.notes?.trim() || null,
      created_by: actor.id,
    });
    if (error) return { ok: false, message: friendlyLeanError(error) };
    revalidateLeanPaths();
    return {
      ok: true,
      message: `SMED changeover logged (Internal: ${input.internalMin.toFixed(1)}m · External: ${input.externalMin.toFixed(1)}m).`,
    };
  } catch (err) {
    return {
      ok: false,
      message: err instanceof Error ? err.message : "Failed to save SMED log.",
    };
  }
}

export async function deleteSmedChangeoverAction(id: number): Promise<ActionResult> {
  try {
    await requireRole(["admin", "supervisor"]);
    const supabase = await createUserServerClient();
    const { error } = await supabase
      .from("smed_changeovers")
      .delete()
      .eq("id", id);
    if (error) return { ok: false, message: friendlyLeanError(error) };
    revalidateLeanPaths();
    return { ok: true, message: "SMED changeover deleted." };
  } catch (err) {
    return {
      ok: false,
      message: err instanceof Error ? err.message : "Failed to delete SMED log.",
    };
  }
}

// =============================================================================
// 3. KAIZEN / 5-WHYS / PDCA TRACKER
// =============================================================================

const kaizenSchema = z.object({
  title: z.string().trim().min(3, "Problem title is required").max(180),
  category: z.enum([
    "downtime",
    "wire_wear",
    "changeover",
    "quality",
    "energy",
    "safety",
    "5s",
  ]),
  fishboneCause: z.enum([
    "man",
    "machine",
    "material",
    "method",
    "measurement",
    "environment",
  ]),
  why1: z.string().trim().max(300).optional(),
  why2: z.string().trim().max(300).optional(),
  why3: z.string().trim().max(300).optional(),
  why4: z.string().trim().max(300).optional(),
  why5: z.string().trim().max(300).optional(),
  rootCause: z.string().trim().max(400).optional(),
  countermeasure: z.string().trim().max(500).optional(),
  ownerName: z.string().trim().max(100).optional(),
  dueDate: z.string().trim().optional(),
  beforeKpi: z.string().trim().max(120).optional(),
  afterKpi: z.string().trim().max(120).optional(),
});

export async function createKaizenAction(
  _prev: ActionResult | null,
  formData: FormData
): Promise<ActionResult> {
  try {
    const actor = await requireRole(["admin", "supervisor", "operator"]);
    const parsed = kaizenSchema.safeParse({
      title: formData.get("title"),
      category: formData.get("category") || "downtime",
      fishboneCause: formData.get("fishboneCause") || "machine",
      why1: String(formData.get("why1") ?? "").trim() || undefined,
      why2: String(formData.get("why2") ?? "").trim() || undefined,
      why3: String(formData.get("why3") ?? "").trim() || undefined,
      why4: String(formData.get("why4") ?? "").trim() || undefined,
      why5: String(formData.get("why5") ?? "").trim() || undefined,
      rootCause: String(formData.get("rootCause") ?? "").trim() || undefined,
      countermeasure: String(formData.get("countermeasure") ?? "").trim() || undefined,
      ownerName: String(formData.get("ownerName") ?? "").trim() || undefined,
      dueDate: String(formData.get("dueDate") ?? "").trim() || undefined,
      beforeKpi: String(formData.get("beforeKpi") ?? "").trim() || undefined,
      afterKpi: String(formData.get("afterKpi") ?? "").trim() || undefined,
    });

    if (!parsed.success) {
      return {
        ok: false,
        message: parsed.error.issues[0]?.message ?? "Invalid Kaizen input.",
      };
    }

    const d = parsed.data;
    const supabase = await createUserServerClient();
    const { error } = await supabase.from("kaizen_actions").insert({
      title: d.title,
      category: d.category,
      fishbone_cause: d.fishboneCause,
      why_1: d.why1 ?? null,
      why_2: d.why2 ?? null,
      why_3: d.why3 ?? null,
      why_4: d.why4 ?? null,
      why_5: d.why5 ?? null,
      root_cause: d.rootCause ?? null,
      countermeasure: d.countermeasure ?? null,
      owner_name: d.ownerName ?? actor.full_name ?? actor.email,
      due_date: d.dueDate || null,
      before_kpi: d.beforeKpi ?? null,
      after_kpi: d.afterKpi ?? null,
      status: "plan",
      created_by: actor.id,
    });

    if (error) return { ok: false, message: friendlyLeanError(error) };
    revalidateLeanPaths();
    return { ok: true, message: `Kaizen "${d.title}" created.` };
  } catch (err) {
    return {
      ok: false,
      message: err instanceof Error ? err.message : "Failed to create Kaizen.",
    };
  }
}

export async function updateKaizenStatusAction(
  id: number,
  status: "plan" | "do" | "check" | "act" | "closed",
  afterKpi?: string
): Promise<ActionResult> {
  try {
    await requireRole(["admin", "supervisor", "operator"]);
    const supabase = await createUserServerClient();
    const patch: { status: string; updated_at: string; after_kpi?: string | null } = {
      status,
      updated_at: new Date().toISOString(),
    };
    if (afterKpi !== undefined) {
      patch.after_kpi = afterKpi.trim() || null;
    }
    const { error } = await supabase
      .from("kaizen_actions")
      .update(patch)
      .eq("id", id);

    if (error) return { ok: false, message: friendlyLeanError(error) };
    revalidateLeanPaths();
    return { ok: true, message: `Kaizen #${id} moved to "${status.toUpperCase()}".` };
  } catch (err) {
    return {
      ok: false,
      message: err instanceof Error ? err.message : "Failed to update Kaizen.",
    };
  }
}

export async function deleteKaizenAction(id: number): Promise<ActionResult> {
  try {
    await requireRole(["admin", "supervisor"]);
    const supabase = await createUserServerClient();
    const { error } = await supabase.from("kaizen_actions").delete().eq("id", id);
    if (error) return { ok: false, message: friendlyLeanError(error) };
    revalidateLeanPaths();
    return { ok: true, message: `Kaizen #${id} deleted.` };
  } catch (err) {
    return {
      ok: false,
      message: err instanceof Error ? err.message : "Failed to delete Kaizen.",
    };
  }
}

// =============================================================================
// 4. 5S SHOP-FLOOR AUDITS
// =============================================================================

const fiveSSchema = z.object({
  zone: z.string().trim().min(2, "Zone is required").max(80),
  sortScore: z.coerce.number().int().min(1).max(5),
  setInOrderScore: z.coerce.number().int().min(1).max(5),
  shineScore: z.coerce.number().int().min(1).max(5),
  standardizeScore: z.coerce.number().int().min(1).max(5),
  sustainScore: z.coerce.number().int().min(1).max(5),
  notes: z.string().trim().max(400).optional(),
});

export async function createFiveSAuditAction(
  _prev: ActionResult | null,
  formData: FormData
): Promise<ActionResult> {
  try {
    const actor = await requireRole(["admin", "supervisor", "operator"]);
    const parsed = fiveSSchema.safeParse({
      zone: formData.get("zone"),
      sortScore: formData.get("sortScore"),
      setInOrderScore: formData.get("setInOrderScore"),
      shineScore: formData.get("shineScore"),
      standardizeScore: formData.get("standardizeScore"),
      sustainScore: formData.get("sustainScore"),
      notes: String(formData.get("notes") ?? "").trim() || undefined,
    });

    if (!parsed.success) {
      return {
        ok: false,
        message: parsed.error.issues[0]?.message ?? "Invalid 5S audit scores.",
      };
    }

    const d = parsed.data;
    const supabase = await createUserServerClient();
    const { error } = await supabase.from("five_s_audits").insert({
      zone: d.zone,
      auditor_name: actor.full_name || actor.email,
      sort_score: d.sortScore,
      set_in_order_score: d.setInOrderScore,
      shine_score: d.shineScore,
      standardize_score: d.standardizeScore,
      sustain_score: d.sustainScore,
      notes: d.notes ?? null,
      created_by: actor.id,
    });

    if (error) return { ok: false, message: friendlyLeanError(error) };
    revalidateLeanPaths();
    const total =
      d.sortScore +
      d.setInOrderScore +
      d.shineScore +
      d.standardizeScore +
      d.sustainScore;
    return {
      ok: true,
      message: `5S Audit recorded for ${d.zone} (${total}/25).`,
    };
  } catch (err) {
    return {
      ok: false,
      message: err instanceof Error ? err.message : "Failed to save 5S audit.",
    };
  }
}

export async function deleteFiveSAuditAction(id: number): Promise<ActionResult> {
  try {
    await requireRole(["admin", "supervisor"]);
    const supabase = await createUserServerClient();
    const { error } = await supabase.from("five_s_audits").delete().eq("id", id);
    if (error) return { ok: false, message: friendlyLeanError(error) };
    revalidateLeanPaths();
    return { ok: true, message: "5S audit deleted." };
  } catch (err) {
    return {
      ok: false,
      message: err instanceof Error ? err.message : "Failed to delete 5S audit.",
    };
  }
}
