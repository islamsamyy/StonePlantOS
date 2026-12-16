"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { safeAction } from "@/lib/safe-action";
import { createUserServerClient } from "@/lib/supabase/server";
import type { Database } from "@/lib/database.types";
import type { ActionResult } from "@/lib/platform-config";

const optionalDimMm = z.preprocess(
  (v) => (v === "" || v === null || v === undefined ? null : Number(v)),
  z.number().positive("Dimension must be > 0").max(10000).nullable()
);

const createBlockSchema = z.object({
  blockCode: z
    .string()
    .trim()
    .min(2, "Block code is required")
    .max(60)
    .transform((v) => v.toUpperCase()),
  stoneId: z.preprocess(
    (v) => (v === "" || v === null || v === undefined ? null : Number(v)),
    z.number().int().positive().nullable()
  ),
  stoneNameFallback: z.string().trim().max(120).optional(),
  quarry: z.string().trim().max(120).optional(),
  supplier: z.string().trim().max(120).optional(),
  lengthMm: z.coerce.number().positive("Length must be > 0").max(10000),
  widthMm: z.coerce.number().positive("Width must be > 0").max(10000),
  heightMm: z.coerce.number().positive("Height must be > 0").max(10000),
  grossLengthMm: optionalDimMm,
  grossWidthMm: optionalDimMm,
  grossHeightMm: optionalDimMm,
  weightTons: z.preprocess(
    (v) => (v === "" || v === null || v === undefined ? null : Number(v)),
    z.number().nonnegative().nullable()
  ),
  purchaseCost: z.coerce.number().min(0).default(0),
  transportCost: z.coerce.number().min(0).default(0),
  squaringCost: z.coerce.number().min(0).default(0),
  location: z.string().trim().max(80).optional(),
  notes: z.string().trim().max(300).optional(),
});

const createBundleSchema = z.object({
  bundleCode: z
    .string()
    .trim()
    .min(2, "Bundle code is required")
    .max(60)
    .transform((v) => v.toUpperCase()),
  operationId: z.preprocess(
    (v) => (v === "" || v === null || v === undefined ? null : Number(v)),
    z.number().int().positive().nullable()
  ),
  rawBlockId: z.preprocess(
    (v) => (v === "" || v === null || v === undefined ? null : Number(v)),
    z.number().int().positive().nullable()
  ),
  stoneId: z.preprocess(
    (v) => (v === "" || v === null || v === undefined ? null : Number(v)),
    z.number().int().positive().nullable()
  ),
  stoneNameFallback: z.string().trim().max(120).optional(),
  thicknessMm: z.coerce.number().int().min(5).max(200).default(20),
  grade: z.enum(["A", "B", "C", "reject"]).default("A"),
  slabCount: z.coerce.number().int().min(0),
  areaM2: z.coerce.number().min(0),
  location: z.string().trim().max(80).optional(),
});

export async function createRawBlockAction(
  _prev: ActionResult | null,
  formData: FormData
): Promise<ActionResult> {
  return safeAction(
    ["admin", "supervisor", "accountant"],
    async () => {
    const parsed = createBlockSchema.safeParse({
      blockCode: formData.get("blockCode"),
      stoneId: formData.get("stoneId"),
      stoneNameFallback: formData.get("stoneNameFallback") || undefined,
      quarry: String(formData.get("quarry") ?? "").trim() || undefined,
      supplier: String(formData.get("supplier") ?? "").trim() || undefined,
      lengthMm: formData.get("lengthMm"),
      widthMm: formData.get("widthMm"),
      heightMm: formData.get("heightMm"),
      grossLengthMm: formData.get("grossLengthMm"),
      grossWidthMm: formData.get("grossWidthMm"),
      grossHeightMm: formData.get("grossHeightMm"),
      weightTons: formData.get("weightTons"),
      purchaseCost: formData.get("purchaseCost") || 0,
      transportCost: formData.get("transportCost") || 0,
      squaringCost: formData.get("squaringCost") || 0,
      location: String(formData.get("location") ?? "").trim() || undefined,
      notes: String(formData.get("notes") ?? "").trim() || undefined,
    });
    if (!parsed.success) {
      return {
        ok: false,
        message: parsed.error.issues[0]?.message ?? "Invalid raw block input.",
      };
    }

    const supabase = await createUserServerClient();
    let stoneName = parsed.data.stoneNameFallback || "Marble Block";
    if (parsed.data.stoneId) {
      const { data: st } = await supabase
        .from("stones")
        .select("name")
        .eq("id", parsed.data.stoneId)
        .maybeSingle();
      if (st?.name) stoneName = st.name;
    }

    const { error } = await supabase.from("raw_blocks").insert({
      block_code: parsed.data.blockCode,
      stone_id: parsed.data.stoneId,
      stone_name: stoneName,
      quarry: parsed.data.quarry ?? null,
      supplier: parsed.data.supplier ?? null,
      length_mm: parsed.data.lengthMm,
      width_mm: parsed.data.widthMm,
      height_mm: parsed.data.heightMm,
      gross_length_mm: parsed.data.grossLengthMm,
      gross_width_mm: parsed.data.grossWidthMm,
      gross_height_mm: parsed.data.grossHeightMm,
      weight_tons: parsed.data.weightTons,
      purchase_cost: parsed.data.purchaseCost,
      transport_cost: parsed.data.transportCost,
      squaring_cost: parsed.data.squaringCost,
      location: parsed.data.location ?? null,
      notes: parsed.data.notes ?? null,
      status: "in_yard",
    } as unknown as Database["public"]["Tables"]["raw_blocks"]["Insert"]);

      if (error) return { ok: false, message: error.message };
      revalidatePath("/dashboard/block-yard");
      revalidatePath("/dashboard/optimization");
      return { ok: true, message: `Block ${parsed.data.blockCode} registered in yard.` };
    },
    "Failed to register block."
  );
}

export async function updateRawBlockStatusAction(
  _prev: ActionResult | null,
  formData: FormData
): Promise<ActionResult> {
  return safeAction(
    ["admin", "supervisor", "accountant"],
    async () => {
    const id = Number(formData.get("id"));
    const status = String(formData.get("status") ?? "");
    if (!Number.isFinite(id) || !["in_yard", "on_saw", "consumed", "sold"].includes(status)) {
      return { ok: false, message: "Invalid block status." };
    }

    const supabase = await createUserServerClient();
    const { error } = await supabase
      .from("raw_blocks")
      .update({ status, updated_at: new Date().toISOString() })
      .eq("id", id);

      if (error) return { ok: false, message: error.message };
      revalidatePath("/dashboard/block-yard");
      revalidatePath("/dashboard/optimization");
      revalidatePath("/dashboard/lean");
      return { ok: true, message: `Block status set to "${status}".` };
    },
    "Failed to update block."
  );
}

export async function createSlabBundleAction(
  _prev: ActionResult | null,
  formData: FormData
): Promise<ActionResult> {
  return safeAction(
    ["admin", "supervisor", "operator", "accountant"],
    async () => {
    const parsed = createBundleSchema.safeParse({
      bundleCode: formData.get("bundleCode"),
      operationId: formData.get("operationId"),
      rawBlockId: formData.get("rawBlockId"),
      stoneId: formData.get("stoneId"),
      stoneNameFallback: formData.get("stoneNameFallback") || undefined,
      thicknessMm: formData.get("thicknessMm") || 20,
      grade: formData.get("grade") || "A",
      slabCount: formData.get("slabCount") || 0,
      areaM2: formData.get("areaM2") || 0,
      location: String(formData.get("location") ?? "").trim() || undefined,
    });
    if (!parsed.success) {
      return {
        ok: false,
        message: parsed.error.issues[0]?.message ?? "Invalid slab bundle input.",
      };
    }

    const supabase = await createUserServerClient();
    let stoneName = parsed.data.stoneNameFallback || "Marble Slabs";
    if (parsed.data.stoneId) {
      const { data: st } = await supabase
        .from("stones")
        .select("name")
        .eq("id", parsed.data.stoneId)
        .maybeSingle();
      if (st?.name) stoneName = st.name;
    }

    const { error } = await supabase.from("slab_bundles").insert({
      bundle_code: parsed.data.bundleCode,
      operation_id: parsed.data.operationId,
      raw_block_id: parsed.data.rawBlockId,
      stone_id: parsed.data.stoneId,
      stone_name: stoneName,
      thickness_mm: parsed.data.thicknessMm,
      grade: parsed.data.grade,
      slab_count: parsed.data.slabCount,
      area_m2: parsed.data.areaM2,
      location: parsed.data.location ?? null,
      status: "in_stock",
    });

      if (error) return { ok: false, message: error.message };
      revalidatePath("/dashboard/block-yard");
      return { ok: true, message: `Slab bundle ${parsed.data.bundleCode} added to stock.` };
    },
    "Failed to register bundle."
  );
}

export async function updateSlabBundleStatusAction(
  _prev: ActionResult | null,
  formData: FormData
): Promise<ActionResult> {
  return safeAction(
    ["admin", "supervisor", "operator", "accountant"],
    async () => {
    const id = Number(formData.get("id"));
    const status = String(formData.get("status") ?? "");
    if (
      !Number.isFinite(id) ||
      !["in_stock", "in_process", "reserved", "consumed", "shipped"].includes(status)
    ) {
      return { ok: false, message: "Invalid bundle status." };
    }

    const supabase = await createUserServerClient();
    const { error } = await supabase
      .from("slab_bundles")
      .update({ status, updated_at: new Date().toISOString() })
      .eq("id", id);

      if (error) return { ok: false, message: error.message };
      revalidatePath("/dashboard/block-yard");
      revalidatePath("/dashboard/lean");
      return { ok: true, message: `Bundle status set to "${status}".` };
    },
    "Failed to update bundle."
  );
}

const updateBlockSchema = createBlockSchema.extend({
  id: z.coerce.number().int().positive(),
  status: z.enum(["in_yard", "on_saw", "consumed", "sold"]),
});

export async function updateRawBlockAction(
  _prev: ActionResult | null,
  formData: FormData
): Promise<ActionResult> {
  return safeAction(
    ["admin", "supervisor", "accountant"],
    async () => {
    const parsed = updateBlockSchema.safeParse({
      id: formData.get("id"),
      blockCode: formData.get("blockCode"),
      stoneId: formData.get("stoneId"),
      stoneNameFallback: formData.get("stoneNameFallback") || undefined,
      quarry: String(formData.get("quarry") ?? "").trim() || undefined,
      supplier: String(formData.get("supplier") ?? "").trim() || undefined,
      lengthMm: formData.get("lengthMm"),
      widthMm: formData.get("widthMm"),
      heightMm: formData.get("heightMm"),
      grossLengthMm: formData.get("grossLengthMm"),
      grossWidthMm: formData.get("grossWidthMm"),
      grossHeightMm: formData.get("grossHeightMm"),
      weightTons: formData.get("weightTons"),
      purchaseCost: formData.get("purchaseCost") || 0,
      transportCost: formData.get("transportCost") || 0,
      squaringCost: formData.get("squaringCost") || 0,
      location: String(formData.get("location") ?? "").trim() || undefined,
      notes: String(formData.get("notes") ?? "").trim() || undefined,
      status: formData.get("status") || "in_yard",
    });
    if (!parsed.success) {
      return {
        ok: false,
        message: parsed.error.issues[0]?.message ?? "Invalid raw block update.",
      };
    }

    const d = parsed.data;
    const supabase = await createUserServerClient();
    let stoneName = d.stoneNameFallback || "Marble Block";
    if (d.stoneId) {
      const { data: st } = await supabase
        .from("stones")
        .select("name")
        .eq("id", d.stoneId)
        .maybeSingle();
      if (st?.name) stoneName = st.name;
    }

    const { error } = await supabase
      .from("raw_blocks")
      .update({
        block_code: d.blockCode,
        stone_id: d.stoneId,
        stone_name: stoneName,
        quarry: d.quarry ?? null,
        supplier: d.supplier ?? null,
        length_mm: d.lengthMm,
        width_mm: d.widthMm,
        height_mm: d.heightMm,
        gross_length_mm: d.grossLengthMm,
        gross_width_mm: d.grossWidthMm,
        gross_height_mm: d.grossHeightMm,
        weight_tons: d.weightTons,
        purchase_cost: d.purchaseCost,
        transport_cost: d.transportCost,
        squaring_cost: d.squaringCost,
        location: d.location ?? null,
        notes: d.notes ?? null,
        status: d.status,
        updated_at: new Date().toISOString(),
      } as unknown as Database["public"]["Tables"]["raw_blocks"]["Update"])
      .eq("id", d.id);

      if (error) return { ok: false, message: error.message };
      revalidatePath("/dashboard/block-yard");
      revalidatePath("/dashboard/optimization");
      return { ok: true, message: `Block ${d.blockCode} updated.` };
    },
    "Failed to update block."
  );
}

export async function deleteRawBlockAction(id: number): Promise<ActionResult> {
  return safeAction(
    ["admin", "supervisor", "accountant"],
    async () => {
      if (!Number.isFinite(id) || id <= 0) {
        return { ok: false, message: "Invalid block ID." };
      }
      const supabase = await createUserServerClient();
      const { error } = await supabase.from("raw_blocks").delete().eq("id", id);
      if (error) return { ok: false, message: error.message };
      revalidatePath("/dashboard/block-yard");
      revalidatePath("/dashboard/optimization");
      return { ok: true, message: "Raw block deleted from yard." };
    },
    "Failed to delete block."
  );
}

const updateBundleSchema = createBundleSchema.extend({
  id: z.coerce.number().int().positive(),
  status: z.enum(["in_stock", "in_process", "reserved", "consumed", "shipped"]),
});

export async function updateSlabBundleAction(
  _prev: ActionResult | null,
  formData: FormData
): Promise<ActionResult> {
  return safeAction(
    ["admin", "supervisor", "operator", "accountant"],
    async () => {
    const parsed = updateBundleSchema.safeParse({
      id: formData.get("id"),
      bundleCode: formData.get("bundleCode"),
      operationId: formData.get("operationId"),
      rawBlockId: formData.get("rawBlockId"),
      stoneId: formData.get("stoneId"),
      stoneNameFallback: formData.get("stoneNameFallback") || undefined,
      thicknessMm: formData.get("thicknessMm") || 20,
      grade: formData.get("grade") || "A",
      slabCount: formData.get("slabCount") || 0,
      areaM2: formData.get("areaM2") || 0,
      location: String(formData.get("location") ?? "").trim() || undefined,
      status: formData.get("status") || "in_stock",
    });
    if (!parsed.success) {
      return {
        ok: false,
        message: parsed.error.issues[0]?.message ?? "Invalid slab bundle update.",
      };
    }

    const d = parsed.data;
    const supabase = await createUserServerClient();
    let stoneName = d.stoneNameFallback || "Marble Slabs";
    if (d.stoneId) {
      const { data: st } = await supabase
        .from("stones")
        .select("name")
        .eq("id", d.stoneId)
        .maybeSingle();
      if (st?.name) stoneName = st.name;
    }

    const { error } = await supabase
      .from("slab_bundles")
      .update({
        bundle_code: d.bundleCode,
        operation_id: d.operationId,
        raw_block_id: d.rawBlockId,
        stone_id: d.stoneId,
        stone_name: stoneName,
        thickness_mm: d.thicknessMm,
        grade: d.grade,
        slab_count: d.slabCount,
        area_m2: d.areaM2,
        location: d.location ?? null,
        status: d.status,
        updated_at: new Date().toISOString(),
      })
      .eq("id", d.id);

      if (error) return { ok: false, message: error.message };
      revalidatePath("/dashboard/block-yard");
      return { ok: true, message: `Slab bundle ${d.bundleCode} updated.` };
    },
    "Failed to update bundle."
  );
}

export async function deleteSlabBundleAction(id: number): Promise<ActionResult> {
  return safeAction(
    ["admin", "supervisor", "accountant"],
    async () => {
      if (!Number.isFinite(id) || id <= 0) {
        return { ok: false, message: "Invalid bundle ID." };
      }
      const supabase = await createUserServerClient();
      const { error } = await supabase.from("slab_bundles").delete().eq("id", id);
      if (error) return { ok: false, message: error.message };
      revalidatePath("/dashboard/block-yard");
      return { ok: true, message: "Slab bundle deleted." };
    },
    "Failed to delete bundle."
  );
}
