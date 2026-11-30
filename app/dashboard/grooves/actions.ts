"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getCurrentProfile, requireRole } from "@/lib/auth";
import { createUserServerClient } from "@/lib/supabase/server";
import type { ActionResult } from "@/lib/platform-config";
import { getPlatformConfig } from "@/lib/platform-config-server";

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
    initialDiameterMm: z.coerce.number().positive().max(2000).default(320),
    currentDiameterMm: nullablePositiveNumber,
    minDiameterMm: z.coerce.number().positive().max(1999).default(290),
    regrooveDepthLossMm: z.coerce.number().positive().max(50).default(3.5),
    grooveSetsCount: z.coerce.number().int().min(1).max(24).default(6),
    defaultPitchMm: z.coerce.number().positive().max(200).default(22.5),
    defaultSlabThicknessMm: z.coerce.number().positive().max(200).default(20),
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
});

function revalidateGroovePaths(serial?: string) {
  revalidatePath("/dashboard/grooves");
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
      initialDiameterMm: formData.get("initialDiameterMm") || 320,
      currentDiameterMm: formData.get("currentDiameterMm"),
      minDiameterMm: formData.get("minDiameterMm") || 290,
      regrooveDepthLossMm: formData.get("regrooveDepthLossMm") || 3.5,
      grooveSetsCount: formData.get("grooveSetsCount") || 6,
      defaultPitchMm: formData.get("defaultPitchMm") || 22.5,
      defaultSlabThicknessMm: formData.get("defaultSlabThicknessMm") || 20,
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
    const nowIso = new Date().toISOString().slice(0, 19);
    const supabase = await createUserServerClient();

    // If mounting immediately, unmount any existing drum in the same (machine, position) slot
    if (machineCode) {
      const { data: existingMounted } = await supabase
        .from("roller_drums")
        .select("id, serial, current_diameter_mm")
        .eq("mounted_machine_code", machineCode)
        .eq("roller_position", d.rollerPosition)
        .eq("status", "mounted");

      for (const prev of existingMounted ?? []) {
        await supabase
          .from("roller_drums")
          .update({
            status: "spare",
            mounted_machine_code: null,
            mounted_at: null,
            updated_at: nowIso,
          })
          .eq("id", prev.id);

        await supabase.from("roller_groove_events").insert({
          drum_id: prev.id,
          event_type: "unmount",
          machine_code: machineCode,
          diameter_before_mm: prev.current_diameter_mm,
          diameter_after_mm: prev.current_diameter_mm,
          performed_by: profile.full_name ?? profile.email ?? "Supervisor",
          performed_at: nowIso,
          notes: `Auto-unmounted to mount ${d.serial} on ${machineCode}`,
          created_by: profile.id,
        });
      }
    }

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
        regroove_depth_loss_mm: d.regrooveDepthLossMm,
        groove_sets_count: d.grooveSetsCount,
        purchase_cost: d.purchaseCost,
        status: machineCode ? "mounted" : "spare",
        mounted_machine_code: machineCode,
        mounted_at: machineCode ? nowIso : null,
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
      max_uses: d.defaultMaxUses,
      manual_offset_uses: 0,
      status: "active",
    }));

    const { error: setsErr } = await supabase
      .from("roller_groove_sets")
      .insert(setsPayload);

    if (setsErr) {
      return { ok: false, message: `Drum created, but groove sets failed: ${setsErr.message}` };
    }

    if (machineCode) {
      await supabase.from("roller_groove_events").insert({
        drum_id: inserted.id,
        event_type: "mount",
        machine_code: machineCode,
        diameter_before_mm: currentDiam,
        diameter_after_mm: currentDiam,
        performed_by: profile.full_name ?? profile.email ?? "Supervisor",
        performed_at: nowIso,
        notes: `Initial mount on ${machineCode}`,
        created_by: profile.id,
      });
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
    const nowIso = new Date().toISOString().slice(0, 19);
    const supabase = await createUserServerClient();

    const { data: drum, error: fetchErr } = await supabase
      .from("roller_drums")
      .select("*")
      .eq("id", drumId)
      .single();

    if (fetchErr || !drum) {
      return { ok: false, message: "Roller drum not found." };
    }
    if (drum.status === "retired") {
      return { ok: false, message: "Cannot mount a retired roller drum." };
    }

    const performer = profile.full_name ?? profile.email ?? "Supervisor";

    // Unmount action (targetMachine is empty -> return to spare)
    if (!targetMachine) {
      const prevMachine = drum.mounted_machine_code;
      const { error: updErr } = await supabase
        .from("roller_drums")
        .update({
          status: "spare",
          mounted_machine_code: null,
          mounted_at: null,
          updated_at: nowIso,
        })
        .eq("id", drumId);

      if (updErr) return { ok: false, message: updErr.message };

      await supabase.from("roller_groove_events").insert({
        drum_id: drumId,
        event_type: "unmount",
        machine_code: prevMachine,
        diameter_before_mm: drum.current_diameter_mm,
        diameter_after_mm: drum.current_diameter_mm,
        performed_by: performer,
        performed_at: nowIso,
        notes: notes || `Unmounted from ${prevMachine ?? "machine"} to spare stock`,
        created_by: profile.id,
      });

      revalidateGroovePaths(drum.serial);
      return { ok: true, message: `Drum ${drum.serial} unmounted to spare stock.` };
    }

    // Mounting onto targetMachine: first unmount any currently mounted drum in the same slot
    const { data: occupying } = await supabase
      .from("roller_drums")
      .select("id, serial, current_diameter_mm")
      .eq("mounted_machine_code", targetMachine)
      .eq("roller_position", drum.roller_position)
      .eq("status", "mounted")
      .neq("id", drumId);

    for (const prev of occupying ?? []) {
      await supabase
        .from("roller_drums")
        .update({
          status: "spare",
          mounted_machine_code: null,
          mounted_at: null,
          updated_at: nowIso,
        })
        .eq("id", prev.id);

      await supabase.from("roller_groove_events").insert({
        drum_id: prev.id,
        event_type: "unmount",
        machine_code: targetMachine,
        diameter_before_mm: prev.current_diameter_mm,
        diameter_after_mm: prev.current_diameter_mm,
        performed_by: performer,
        performed_at: nowIso,
        notes: `Swapped out on ${targetMachine} for ${drum.serial}`,
        created_by: profile.id,
      });
    }

    // If this drum was mounted on a different machine, log unmount from old machine
    if (drum.mounted_machine_code && drum.mounted_machine_code !== targetMachine) {
      await supabase.from("roller_groove_events").insert({
        drum_id: drumId,
        event_type: "unmount",
        machine_code: drum.mounted_machine_code,
        diameter_before_mm: drum.current_diameter_mm,
        diameter_after_mm: drum.current_diameter_mm,
        performed_by: performer,
        performed_at: nowIso,
        notes: `Moved from ${drum.mounted_machine_code} to ${targetMachine}`,
        created_by: profile.id,
      });
    }

    const { error: mountErr } = await supabase
      .from("roller_drums")
      .update({
        status: "mounted",
        mounted_machine_code: targetMachine,
        mounted_at: nowIso,
        updated_at: nowIso,
      })
      .eq("id", drumId);

    if (mountErr) return { ok: false, message: mountErr.message };

    await supabase.from("roller_groove_events").insert({
      drum_id: drumId,
      event_type: "mount",
      machine_code: targetMachine,
      diameter_before_mm: drum.current_diameter_mm,
      diameter_after_mm: drum.current_diameter_mm,
      performed_by: performer,
      performed_at: nowIso,
      notes: notes || `Mounted on ${targetMachine}`,
      created_by: profile.id,
    });

    revalidateGroovePaths(drum.serial);
    return { ok: true, message: `Drum ${drum.serial} mounted on ${targetMachine}.` };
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
    const parsed = updateGrooveSetSchema.safeParse({
      id: formData.get("id"),
      pitchMm: formData.get("pitchMm"),
      targetSlabThicknessMm: formData.get("targetSlabThicknessMm"),
      wireDiameterMm: formData.get("wireDiameterMm"),
      maxUses: formData.get("maxUses"),
      manualOffsetUses: formData.get("manualOffsetUses") || 0,
      status: formData.get("status"),
      notes: formData.get("notes") || "",
    });

    if (!parsed.success) {
      return {
        ok: false,
        message: parsed.error.issues[0]?.message ?? "Invalid groove set parameters.",
      };
    }

    const d = parsed.data;
    const supabase = await createUserServerClient();

    const { error } = await supabase
      .from("roller_groove_sets")
      .update({
        pitch_mm: d.pitchMm,
        target_slab_thickness_mm: d.targetSlabThicknessMm,
        wire_diameter_mm: d.wireDiameterMm,
        max_uses: d.maxUses,
        manual_offset_uses: d.manualOffsetUses,
        status: d.status,
        notes: d.notes || null,
        updated_at: new Date().toISOString().slice(0, 19),
      })
      .eq("id", d.id);

    if (error) return { ok: false, message: error.message };

    revalidateGroovePaths();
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
      .select("*")
      .eq("id", d.drumId)
      .single();

    if (drumErr || !drum) {
      return { ok: false, message: "Roller drum not found." };
    }

    const nowIso = new Date().toISOString().slice(0, 19);
    const diameterBefore = drum.current_diameter_mm;
    let diameterAfter = d.diameterAfterMm ?? diameterBefore;

    if (d.eventType === "regroove" && d.diameterAfterMm === null) {
      diameterAfter = Math.max(0.1, diameterBefore - drum.regroove_depth_loss_mm);
    }

    if (d.eventType === "recoat" && d.diameterAfterMm === null) {
      return {
        ok: false,
        message: "Please enter the fresh coating diameter (mm) after recoating.",
      };
    }

    let workOrderId: number | null = null;
    if (d.createWorkOrder && isManager) {
      const config = await getPlatformConfig();
      const prefix = config.erp_config.work_order_prefix || "WO-";
      const woNumber = `${prefix}GRV-${Date.now().toString().slice(-6)}`;
      const { data: wo } = await supabase
        .from("work_orders")
        .insert({
          wo_number: woNumber,
          title: `Roller ${d.eventType.toUpperCase()}: ${drum.serial}`,
          machine_code: drum.mounted_machine_code ?? config.erp_config.default_machine_code,
          priority: d.eventType === "recoat" ? "high" : "medium",
          status: "open",
          description: d.notes || `${d.eventType} logged for drum ${drum.serial}`,
          created_by: profile.id,
        })
        .select("id")
        .single();
      workOrderId = wo?.id ?? null;
    }

    const { error: evErr } = await supabase.from("roller_groove_events").insert({
      drum_id: d.drumId,
      groove_set_id: d.grooveSetId,
      event_type: d.eventType,
      machine_code: drum.mounted_machine_code,
      diameter_before_mm: diameterBefore,
      diameter_after_mm: diameterAfter,
      groove_depth_mm: d.grooveDepthMm,
      condition: d.condition || null,
      cost: d.cost,
      vendor: d.vendor || null,
      work_order_id: workOrderId,
      performed_by: d.performedBy || profile.full_name || profile.email || "Operator",
      performed_at: nowIso,
      notes: d.notes || null,
      created_by: profile.id,
    });

    if (evErr) return { ok: false, message: evErr.message };

    // Apply state transitions
    if (d.eventType === "inspection") {
      if (d.diameterAfterMm !== null) {
        await supabase
          .from("roller_drums")
          .update({ current_diameter_mm: diameterAfter, updated_at: nowIso })
          .eq("id", d.drumId);
      }
      if (d.grooveSetId) {
        await supabase
          .from("roller_groove_sets")
          .update({ last_inspected_at: nowIso, updated_at: nowIso })
          .eq("id", d.grooveSetId);
      }
    } else if (d.eventType === "regroove") {
      await supabase
        .from("roller_drums")
        .update({ current_diameter_mm: diameterAfter, updated_at: nowIso })
        .eq("id", d.drumId);

      if (d.grooveSetId) {
        const { data: setRow } = await supabase
          .from("roller_groove_sets")
          .select("regroove_count")
          .eq("id", d.grooveSetId)
          .single();

        await supabase
          .from("roller_groove_sets")
          .update({
            regroove_count: (setRow?.regroove_count ?? 0) + 1,
            manual_offset_uses: 0,
            last_regrooved_at: nowIso,
            last_inspected_at: nowIso,
            status: "active",
            updated_at: nowIso,
          })
          .eq("id", d.grooveSetId);
      } else {
        // Drum-wide regroove resets all sets on this drum
        const { data: allSets } = await supabase
          .from("roller_groove_sets")
          .select("id, regroove_count")
          .eq("drum_id", d.drumId);

        for (const s of allSets ?? []) {
          await supabase
            .from("roller_groove_sets")
            .update({
              regroove_count: (s.regroove_count ?? 0) + 1,
              manual_offset_uses: 0,
              last_regrooved_at: nowIso,
              last_inspected_at: nowIso,
              status: "active",
              updated_at: nowIso,
            })
            .eq("id", s.id);
        }
      }
    } else if (d.eventType === "recoat") {
      const nextInitial = Math.max(diameterAfter, drum.min_diameter_mm + 1);
      await supabase
        .from("roller_drums")
        .update({
          initial_diameter_mm: nextInitial,
          current_diameter_mm: diameterAfter,
          updated_at: nowIso,
        })
        .eq("id", d.drumId);

      await supabase
        .from("roller_groove_sets")
        .update({
          regroove_count: 0,
          manual_offset_uses: 0,
          last_regrooved_at: nowIso,
          last_inspected_at: nowIso,
          status: "active",
          updated_at: nowIso,
        })
        .eq("drum_id", d.drumId);
    } else if (d.eventType === "retire") {
      await supabase
        .from("roller_drums")
        .update({
          status: "retired",
          mounted_machine_code: null,
          mounted_at: null,
          updated_at: nowIso,
        })
        .eq("id", d.drumId);

      await supabase
        .from("roller_groove_sets")
        .update({ status: "retired", updated_at: nowIso })
        .eq("drum_id", d.drumId);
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
