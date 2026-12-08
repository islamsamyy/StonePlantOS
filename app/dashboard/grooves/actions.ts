"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getCurrentProfile, requireRole } from "@/lib/auth";
import { createUserServerClient } from "@/lib/supabase/server";
import type { ActionResult } from "@/lib/platform-config";
import { getPlatformConfig } from "@/lib/platform-config-server";
import {
  buildGrooveSetUpdatePayload,
  formatCairoTimestamp,
  validateRecoatDiameter,
} from "@/lib/analytics/groove-intelligence";
import {
  BETO_DX3623J_SPECS,
  evaluateFourRollerMatch,
  evaluateGrooveQcChecklist,
} from "@/lib/groove-sheet";
import type { Json } from "@/lib/database.types";

const nullablePositiveNumber = z.preprocess(
  (v) => (v === "" || v === null || v === undefined ? null : Number(v)),
  z.number().positive().finite().nullable()
);

const registerDrumSchema = z
  .object({
    serial: z
      .string()
      .trim()
      .min(2, "Drum serial is required")
      .max(64)
      .transform((v) => v.toUpperCase().replace(/\s+/g, "-")),
    name: z.string().trim().min(2, "Drum name is required").max(120),
    rollerPosition: z
      .enum(["main_set", "drive_drum", "guide_roller", "tension_roller"])
      .default("main_set"),
    manufacturer: z.string().trim().max(80).optional().or(z.literal("")),
    coatingMaterial: z
      .string()
      .trim()
      .min(2)
      .max(80)
      .default("Polyurethane 90A"),
    initialDiameterMm: z.coerce.number().positive().max(2000).default(BETO_DX3623J_SPECS.initialDiameterMm),
    currentDiameterMm: nullablePositiveNumber,
    minDiameterMm: z.coerce.number().positive().max(1999).default(BETO_DX3623J_SPECS.minDiameterMm),
    coreDiameterMm: z.coerce.number().positive().max(1999).default(BETO_DX3623J_SPECS.coreDiameterMm),
    regrooveDepthLossMm: z.coerce.number().positive().max(50).default(BETO_DX3623J_SPECS.defaultRegrooveLossMm),
    grooveSetsCount: z.coerce.number().int().min(1).max(24).default(BETO_DX3623J_SPECS.defaultGrooveSetsCount),
    drawingNo: z.string().trim().max(64).default(BETO_DX3623J_SPECS.drawingNo),
    slotPitchMm: z.coerce.number().positive().max(50).default(BETO_DX3623J_SPECS.slotPitchMm),
    totalGrooves: z.coerce.number().int().positive().max(5000).default(BETO_DX3623J_SPECS.totalGrooves),
    defaultPitchMm: z.coerce.number().positive().max(200).default(BETO_DX3623J_SPECS.defaultWireSpacingMm),
    defaultSlabThicknessMm: z.coerce.number().positive().max(200).default(BETO_DX3623J_SPECS.defaultSlabThicknessMm),
    defaultWireDiameterMm: z.coerce.number().positive().max(20).default(BETO_DX3623J_SPECS.defaultWireDiameterMm),
    defaultMaxUses: z.coerce.number().int().min(1).max(500).default(30),
    purchaseCost: z.coerce.number().min(0).max(10_000_000).default(0),
    mountedMachineCode: z.string().trim().max(40).optional().or(z.literal("")),
    notes: z.string().trim().max(500).optional().or(z.literal("")),
  })
  .refine((d) => d.initialDiameterMm > d.minDiameterMm, {
    message: "Initial diameter must be greater than minimum recoating diameter.",
    path: ["minDiameterMm"],
  });

const mountDrumSchema = z.object({
  drumId: z.coerce.number().int().positive(),
  targetMachineCode: z.string().trim().max(40).optional().or(z.literal("")),
  notes: z.string().trim().max(400).optional().or(z.literal("")),
});

const updateGrooveSetSchema = z.object({
  id: z.coerce.number().int().positive(),
  drumSerial: z.string().trim().max(64).optional().or(z.literal("")),
  pitchMm: z.coerce.number().positive().max(200),
  targetSlabThicknessMm: z.coerce.number().positive().max(200),
  wireDiameterMm: nullablePositiveNumber,
  maxUses: z.coerce.number().int().min(1).max(500),
  manualOffsetUses: z.coerce.number().int().min(0).max(500),
  status: z.enum(["active", "standby", "worn", "regrooving", "retired"]),
  notes: z.string().trim().max(400).optional().or(z.literal("")),
});

const logGrooveEventSchema = z.object({
  drumId: z.coerce.number().int().positive(),
  grooveSetId: z.preprocess(
    (v) => (v === "" || v === null || v === undefined ? null : Number(v)),
    z.number().int().positive().nullable()
  ),
  eventType: z.enum(["inspection", "regroove", "recoat", "repair", "retire"]),
  diameterAfterMm: nullablePositiveNumber,
  grooveDepthMm: nullablePositiveNumber,
  condition: z.string().trim().max(80).optional().or(z.literal("")),
  cost: z.coerce.number().min(0).max(10_000_000).default(0),
  vendor: z.string().trim().max(120).optional().or(z.literal("")),
  performedBy: z.string().trim().max(100).optional().or(z.literal("")),
  notes: z.string().trim().max(600).optional().or(z.literal("")),
  createWorkOrder: z.preprocess((v) => v === "true" || v === "on" || v === true, z.boolean()),
  r1Mm: nullablePositiveNumber,
  r2Mm: nullablePositiveNumber,
  r3Mm: nullablePositiveNumber,
  r4Mm: nullablePositiveNumber,
  qcSlotPitchMm: nullablePositiveNumber,
  qcRunoutMm: nullablePositiveNumber,
  qcBalanceG25: z.preprocess((v) => v === "true" || v === "on" || v === true, z.boolean()),
  qcTaperContactPct: nullablePositiveNumber,
});

function revalidateGroovePaths(serial?: string | null) {
  revalidatePath("/dashboard/grooves");
  revalidatePath("/dashboard/groove-sheet");
  if (serial) {
    revalidatePath(`/dashboard/grooves/${encodeURIComponent(serial)}`);
  }
  revalidatePath("/dashboard");
  revalidatePath("/dashboard/inventory");
  revalidatePath("/dashboard/maintenance");
  revalidatePath("/dashboard/settings");
}

export async function registerRollerDrumAction(
  _prev: ActionResult | null,
  formData: FormData
): Promise<ActionResult> {
  try {
    const profile = await requireRole(["admin", "supervisor"]);
    const parsed = registerDrumSchema.safeParse({
      serial: formData.get("serial"),
      name: formData.get("name"),
      rollerPosition: formData.get("rollerPosition") || "main_set",
      manufacturer: formData.get("manufacturer") || "",
      coatingMaterial: formData.get("coatingMaterial") || "Polyurethane 90A",
      initialDiameterMm: formData.get("initialDiameterMm") || BETO_DX3623J_SPECS.initialDiameterMm,
      currentDiameterMm: formData.get("currentDiameterMm"),
      minDiameterMm: formData.get("minDiameterMm") || BETO_DX3623J_SPECS.minDiameterMm,
      coreDiameterMm: formData.get("coreDiameterMm") || BETO_DX3623J_SPECS.coreDiameterMm,
      regrooveDepthLossMm: formData.get("regrooveDepthLossMm") || BETO_DX3623J_SPECS.defaultRegrooveLossMm,
      grooveSetsCount: formData.get("grooveSetsCount") || BETO_DX3623J_SPECS.defaultGrooveSetsCount,
      drawingNo: formData.get("drawingNo") || BETO_DX3623J_SPECS.drawingNo,
      slotPitchMm: formData.get("slotPitchMm") || BETO_DX3623J_SPECS.slotPitchMm,
      totalGrooves: formData.get("totalGrooves") || BETO_DX3623J_SPECS.totalGrooves,
      defaultPitchMm: formData.get("defaultPitchMm") || BETO_DX3623J_SPECS.defaultWireSpacingMm,
      defaultSlabThicknessMm: formData.get("defaultSlabThicknessMm") || 20,
      defaultWireDiameterMm: formData.get("defaultWireDiameterMm") || BETO_DX3623J_SPECS.defaultWireDiameterMm,
      defaultMaxUses: formData.get("defaultMaxUses") || 30,
      purchaseCost: formData.get("purchaseCost") || 0,
      mountedMachineCode: formData.get("mountedMachineCode") || "",
      notes: formData.get("notes") || "",
    });

    if (!parsed.success) {
      return {
        ok: false,
        message: parsed.error.issues[0]?.message ?? "Invalid roller drum parameters.",
      };
    }

    const d = parsed.data;
    const currentDiam = d.currentDiameterMm ?? d.initialDiameterMm;
    const machineCode = d.mountedMachineCode?.trim() || null;
    const nowCairo = formatCairoTimestamp();
    const supabase = await createUserServerClient();

    // Insert as 'spare' first so any duplicate-serial failure never unmounts an active drum
    const { data: inserted, error: insertErr } = await supabase
      .from("roller_drums")
      .insert({
        serial: d.serial,
        name: d.name,
        roller_position: d.rollerPosition,
        manufacturer: d.manufacturer || null,
        coating_material: d.coatingMaterial,
        initial_diameter_mm: d.initialDiameterMm,
        current_diameter_mm: currentDiam,
        min_diameter_mm: d.minDiameterMm,
        core_diameter_mm: d.coreDiameterMm,
        regroove_depth_loss_mm: d.regrooveDepthLossMm,
        groove_sets_count: d.grooveSetsCount,
        drawing_no: d.drawingNo || null,
        slot_pitch_mm: d.slotPitchMm,
        total_grooves: d.totalGrooves,
        purchase_cost: d.purchaseCost,
        status: "spare",
        mounted_machine_code: null,
        mounted_at: null,
        installed_at: nowCairo,
        notes: d.notes || null,
      })
      .select("id, serial")
      .single();

    if (insertErr || !inserted) {
      return {
        ok: false,
        message: insertErr?.message.includes("duplicate")
          ? `Drum serial "${d.serial}" already exists.`
          : (insertErr?.message ?? "Failed to register roller drum."),
      };
    }

    // Auto-generate Groove Sets 1..grooveSetsCount
    const setsPayload = Array.from({ length: d.grooveSetsCount }, (_, i) => ({
      drum_id: inserted.id,
      groove_set: i + 1,
      pitch_mm: d.defaultPitchMm,
      target_slab_thickness_mm: d.defaultSlabThicknessMm,
      wire_diameter_mm: d.defaultWireDiameterMm,
      max_uses: d.defaultMaxUses,
      manual_offset_uses: 0,
      status: "active",
    }));

    const { error: setsErr } = await supabase
      .from("roller_groove_sets")
      .insert(setsPayload);

    if (setsErr) {
      return {
        ok: false,
        message: `Drum created, but groove sets failed: ${setsErr.message}`,
      };
    }

    // Atomically mount onto target machine via transactional RPC if requested
    if (machineCode) {
      const { error: mountErr } = await supabase.rpc("mount_roller_drum", {
        p_drum_id: inserted.id,
        p_target_machine_code: machineCode,
        p_performed_by: profile.full_name ?? profile.email ?? "Supervisor",
        p_performed_at: nowCairo,
        p_notes: `Initial mount on ${machineCode}`,
      });
      if (mountErr) {
        revalidateGroovePaths(inserted.serial);
        return {
          ok: false,
          message: `Drum ${inserted.serial} created as spare, but mount failed: ${mountErr.message}`,
        };
      }
    }

    revalidateGroovePaths(inserted.serial);
    return {
      ok: true,
      message: `Registered drum ${inserted.serial} with ${d.grooveSetsCount} groove sets.`,
    };
  } catch (err) {
    return {
      ok: false,
      message: err instanceof Error ? err.message : "Failed to register roller drum.",
    };
  }
}

export async function mountRollerDrumAction(
  _prev: ActionResult | null,
  formData: FormData
): Promise<ActionResult> {
  try {
    const profile = await requireRole(["admin", "supervisor"]);
    const parsed = mountDrumSchema.safeParse({
      drumId: formData.get("drumId"),
      targetMachineCode: formData.get("targetMachineCode") || "",
      notes: formData.get("notes") || "",
    });

    if (!parsed.success) {
      return {
        ok: false,
        message: parsed.error.issues[0]?.message ?? "Invalid mount request.",
      };
    }

    const { drumId, notes } = parsed.data;
    const targetMachine = parsed.data.targetMachineCode?.trim() || null;
    const nowCairo = formatCairoTimestamp();
    const supabase = await createUserServerClient();

    const { data, error } = await supabase.rpc("mount_roller_drum", {
      p_drum_id: drumId,
      p_target_machine_code: targetMachine,
      p_performed_by: profile.full_name ?? profile.email ?? "Supervisor",
      p_performed_at: nowCairo,
      p_notes: notes || null,
    });

    if (error) {
      return { ok: false, message: error.message };
    }

    const res = (data ?? {}) as { serial?: string; action?: string };
    revalidateGroovePaths(res.serial ?? null);

    if (res.action === "noop") {
      return { ok: true, message: `No change needed for ${res.serial ?? "drum"}.` };
    }
    return {
      ok: true,
      message: targetMachine
        ? `Drum ${res.serial ?? ""} mounted on ${targetMachine}.`
        : `Drum ${res.serial ?? ""} unmounted to spare stock.`,
    };
  } catch (err) {
    return {
      ok: false,
      message: err instanceof Error ? err.message : "Failed to mount/unmount drum.",
    };
  }
}

export async function updateGrooveSetAction(
  _prev: ActionResult | null,
  formData: FormData
): Promise<ActionResult> {
  try {
    await requireRole(["admin", "supervisor"]);
    const hasWireDiameter = formData.has("wireDiameterMm");
    const hasNotes = formData.has("notes");

    const parsed = updateGrooveSetSchema.safeParse({
      id: formData.get("id"),
      drumSerial: formData.get("drumSerial") || "",
      pitchMm: formData.get("pitchMm"),
      targetSlabThicknessMm: formData.get("targetSlabThicknessMm"),
      wireDiameterMm: hasWireDiameter ? formData.get("wireDiameterMm") : null,
      maxUses: formData.get("maxUses"),
      manualOffsetUses: formData.get("manualOffsetUses") || 0,
      status: formData.get("status"),
      notes: hasNotes ? formData.get("notes") : "",
    });

    if (!parsed.success) {
      return {
        ok: false,
        message: parsed.error.issues[0]?.message ?? "Invalid groove set parameters.",
      };
    }

    const d = parsed.data;
    const supabase = await createUserServerClient();
    const payload = buildGrooveSetUpdatePayload({
      pitchMm: d.pitchMm,
      targetSlabThicknessMm: d.targetSlabThicknessMm,
      maxUses: d.maxUses,
      manualOffsetUses: d.manualOffsetUses,
      status: d.status,
      hasWireDiameter,
      wireDiameterMm: d.wireDiameterMm,
      hasNotes,
      notes: d.notes ?? "",
      updatedAt: formatCairoTimestamp(),
    });

    const { error } = await supabase
      .from("roller_groove_sets")
      .update(payload)
      .eq("id", d.id);

    if (error) return { ok: false, message: error.message };

    revalidateGroovePaths(d.drumSerial || null);
    return { ok: true, message: "Groove set configuration updated." };
  } catch (err) {
    return {
      ok: false,
      message: err instanceof Error ? err.message : "Failed to update groove set.",
    };
  }
}

export async function logGrooveEventAction(
  _prev: ActionResult | null,
  formData: FormData
): Promise<ActionResult> {
  try {
    const profile = await getCurrentProfile();
    if (!profile) {
      return { ok: false, message: "Authentication required." };
    }

    const parsed = logGrooveEventSchema.safeParse({
      drumId: formData.get("drumId"),
      grooveSetId: formData.get("grooveSetId"),
      eventType: formData.get("eventType"),
      diameterAfterMm: formData.get("diameterAfterMm"),
      grooveDepthMm: formData.get("grooveDepthMm"),
      condition: formData.get("condition") || "",
      cost: formData.get("cost") || 0,
      vendor: formData.get("vendor") || "",
      performedBy: formData.get("performedBy") || "",
      notes: formData.get("notes") || "",
      createWorkOrder: formData.get("createWorkOrder") || false,
      r1Mm: formData.get("r1Mm"),
      r2Mm: formData.get("r2Mm"),
      r3Mm: formData.get("r3Mm"),
      r4Mm: formData.get("r4Mm"),
      qcSlotPitchMm: formData.get("qcSlotPitchMm"),
      qcRunoutMm: formData.get("qcRunoutMm"),
      qcBalanceG25: formData.get("qcBalanceG25") || false,
      qcTaperContactPct: formData.get("qcTaperContactPct"),
    });

    if (!parsed.success) {
      return {
        ok: false,
        message: parsed.error.issues[0]?.message ?? "Invalid service event payload.",
      };
    }

    const d = parsed.data;
    const isManager = profile.role === "admin" || profile.role === "supervisor";
    if (!isManager && !(profile.role === "operator" && d.eventType === "inspection")) {
      return {
        ok: false,
        message: "Only admins and supervisors can log regroove, recoat, repair, or retire events.",
      };
    }

    const supabase = await createUserServerClient();
    const { data: drum, error: drumErr } = await supabase
      .from("roller_drums")
      .select("id, serial, min_diameter_mm, mounted_machine_code")
      .eq("id", d.drumId)
      .single();

    if (drumErr || !drum) {
      return { ok: false, message: "Roller drum not found." };
    }

    if (d.eventType === "recoat") {
      const check = validateRecoatDiameter(d.diameterAfterMm, drum.min_diameter_mm);
      if (!check.ok) {
        return { ok: false, message: check.message };
      }
    }

    const nowCairo = formatCairoTimestamp();
    let workOrderId: number | null = null;

    if (d.createWorkOrder && isManager) {
      const config = await getPlatformConfig();
      const prefix = config.erp_config.work_order_prefix || "WO-";
      const woNumber = `${prefix}GRV-${Date.now().toString().slice(-6)}`;
      const { data: wo, error: woErr } = await supabase
        .from("work_orders")
        .insert({
          wo_number: woNumber,
          title: `Roller ${d.eventType.toUpperCase()}: ${drum.serial}`,
          machine_code: drum.mounted_machine_code ?? config.erp_config.default_machine_code,
          priority: d.eventType === "recoat" ? "high" : "normal",
          status: "open",
          description: d.notes || `${d.eventType} logged for drum ${drum.serial}`,
          created_by: profile.id,
        })
        .select("id")
        .single();

      if (woErr || !wo) {
        return {
          ok: false,
          message: `Failed to create linked Work Order: ${woErr?.message ?? "Unknown error"}`,
        };
      }
      workOrderId = wo.id;
    }

    const fourMatch = evaluateFourRollerMatch([d.r1Mm, d.r2Mm, d.r3Mm, d.r4Mm]);
    const qcCheck = evaluateGrooveQcChecklist({
      grooveDepthMm: d.grooveDepthMm,
      slotPitchMm: d.qcSlotPitchMm,
      runoutMm: d.qcRunoutMm,
      balanceG25:
        d.eventType === "regroove" || d.eventType === "recoat"
          ? d.qcBalanceG25
          : null,
      taperContactPct: d.qcTaperContactPct,
    });

    const effectiveDiameterAfter = d.diameterAfterMm ?? fourMatch.avgMm;
    const hasQcPayload =
      fourMatch.count > 0 ||
      d.qcSlotPitchMm !== null ||
      d.qcRunoutMm !== null ||
      d.qcTaperContactPct !== null ||
      d.qcBalanceG25;

    const qcMetadata: Json | null = hasQcPayload
      ? {
          roller_diameters_mm: [d.r1Mm, d.r2Mm, d.r3Mm, d.r4Mm],
          diameter_spread_mm: fourMatch.spreadMm,
          diameter_within_tolerance: fourMatch.withinSpec,
          slot_pitch_mm: d.qcSlotPitchMm,
          runout_mm: d.qcRunoutMm,
          balance_g25_verified: d.qcBalanceG25,
          taper_contact_pct: d.qcTaperContactPct,
          qc_all_passed: fourMatch.withinSpec && qcCheck.allPassed,
          qc_warnings: [
            ...(!fourMatch.withinSpec && fourMatch.spreadMm !== null
              ? [`4-roller spread ${fourMatch.spreadMm.toFixed(3)} mm exceeds ±0.02 mm`]
              : []),
            ...qcCheck.warnings,
          ],
        }
      : null;

    const { error: rpcErr } = await supabase.rpc("log_roller_groove_event", {
      p_drum_id: d.drumId,
      p_groove_set_id: d.grooveSetId,
      p_event_type: d.eventType,
      p_diameter_after_mm: effectiveDiameterAfter,
      p_groove_depth_mm: d.grooveDepthMm,
      p_condition: d.condition || null,
      p_cost: isManager ? d.cost : 0,
      p_vendor: isManager ? (d.vendor || null) : null,
      p_work_order_id: workOrderId,
      p_performed_by: d.performedBy || profile.full_name || profile.email || "Operator",
      p_performed_at: nowCairo,
      p_notes: d.notes || null,
      p_qc_metadata: qcMetadata,
    });

    if (rpcErr) {
      return { ok: false, message: rpcErr.message };
    }

    revalidateGroovePaths(drum.serial);
    return {
      ok: true,
      message: workOrderId
        ? `Logged ${d.eventType} for ${drum.serial} and created linked Work Order.`
        : `Logged ${d.eventType} for ${drum.serial}.`,
    };
  } catch (err) {
    return {
      ok: false,
      message: err instanceof Error ? err.message : "Failed to log groove service event.",
    };
  }
}

const upsertGrooveStatesSchema = z.object({
  drumUnitId: z.coerce.number().int().positive(),
  assemblySerial: z.string().trim().max(64).optional().or(z.literal("")),
  grooveNos: z.array(z.coerce.number().int().min(1).max(2000)).min(1).max(736),
  status: z.enum(["healthy", "worn", "chipped", "blocked", "repaired"]),
  measuredDepthMm: nullablePositiveNumber,
  notes: z.string().trim().max(400).optional().or(z.literal("")),
});

export async function upsertGrooveStatesAction(input: {
  drumUnitId: number;
  assemblySerial?: string;
  grooveNos: number[];
  status: "healthy" | "worn" | "chipped" | "blocked" | "repaired";
  measuredDepthMm?: number | null;
  notes?: string;
}): Promise<ActionResult> {
  try {
    const profile = await getCurrentProfile();
    if (!profile || !["admin", "supervisor", "operator"].includes(profile.role)) {
      return {
        ok: false,
        message: "Only operators, supervisors, and admins can update individual groove states.",
      };
    }

    const parsed = upsertGrooveStatesSchema.safeParse({
      drumUnitId: input.drumUnitId,
      assemblySerial: input.assemblySerial ?? "",
      grooveNos: input.grooveNos,
      status: input.status,
      measuredDepthMm: input.measuredDepthMm ?? null,
      notes: input.notes ?? "",
    });

    if (!parsed.success) {
      return {
        ok: false,
        message: parsed.error.issues[0]?.message ?? "Invalid groove state input.",
      };
    }

    const d = parsed.data;
    const supabase = await createUserServerClient();
    const actor = profile.full_name || profile.email || "Operator";

    const { error } = await supabase.rpc("upsert_roller_groove_states", {
      p_drum_unit_id: d.drumUnitId,
      p_groove_nos: d.grooveNos,
      p_status: d.status,
      p_measured_depth_mm: d.measuredDepthMm,
      p_notes: d.notes || null,
      p_performed_by: actor,
    });

    if (error) {
      return { ok: false, message: error.message };
    }

    revalidateGroovePaths(d.assemblySerial || null);
    return {
      ok: true,
      message: `Updated ${d.grooveNos.length} groove(s) to "${d.status}".`,
    };
  } catch (err) {
    return {
      ok: false,
      message:
        err instanceof Error ? err.message : "Failed to update groove states.",
    };
  }
}

const updateDrumUnitsSchema = z.object({
  assemblyDrumId: z.coerce.number().int().positive(),
  assemblySerial: z.string().trim().max(64).optional().or(z.literal("")),
  units: z
    .array(
      z.object({
        position: z.enum(["right_upper", "left_upper", "left_lower", "right_lower"]),
        current_diameter_mm: nullablePositiveNumber,
        set1_start_groove: z.coerce.number().int().min(1).max(24),
        unit_serial: z.string().trim().max(64).optional().or(z.literal("")),
        notes: z.string().trim().max(300).optional().or(z.literal("")),
      })
    )
    .min(1)
    .max(4),
});

export async function updateDrumUnitsAction(input: {
  assemblyDrumId: number;
  assemblySerial?: string;
  units: Array<{
    position: "right_upper" | "left_upper" | "left_lower" | "right_lower";
    current_diameter_mm: number | null;
    set1_start_groove: number;
    unit_serial?: string | null;
    notes?: string | null;
  }>;
}): Promise<ActionResult> {
  try {
    await requireRole(["admin", "supervisor"]);

    const parsed = updateDrumUnitsSchema.safeParse({
      assemblyDrumId: input.assemblyDrumId,
      assemblySerial: input.assemblySerial ?? "",
      units: input.units.map((u) => ({
        position: u.position,
        current_diameter_mm: u.current_diameter_mm,
        set1_start_groove: u.set1_start_groove,
        unit_serial: u.unit_serial ?? "",
        notes: u.notes ?? "",
      })),
    });

    if (!parsed.success) {
      return {
        ok: false,
        message: parsed.error.issues[0]?.message ?? "Invalid 4-drum unit input.",
      };
    }

    const d = parsed.data;
    const supabase = await createUserServerClient();

    const { error } = await supabase.rpc("update_roller_drum_units_diameters", {
      p_assembly_drum_id: d.assemblyDrumId,
      p_units: d.units as unknown as Json,
    });

    if (error) {
      return { ok: false, message: error.message };
    }

    const match = evaluateFourRollerMatch(
      d.units.map((u) => u.current_diameter_mm)
    );
    revalidateGroovePaths(d.assemblySerial || null);

    if (!match.withinSpec && match.spreadMm !== null) {
      return {
        ok: true,
        message: `Saved 4-drum units. Warning: OD spread ${match.spreadMm.toFixed(3)} mm exceeds ±0.02 mm spec.`,
      };
    }

    return {
      ok: true,
      message:
        match.spreadMm !== null
          ? `Saved 4-drum units (OD spread ${match.spreadMm.toFixed(3)} mm — within ±0.02 mm spec).`
          : "Saved 4-drum unit specs.",
    };
  } catch (err) {
    return {
      ok: false,
      message:
        err instanceof Error ? err.message : "Failed to update 4-drum units.",
    };
  }
}
