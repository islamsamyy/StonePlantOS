import { z } from "zod";

// =============================================================================
// StonePlant OS — Multi-Stage Production, Hybrid Bundles & Pure Domain Logic
// =============================================================================

export const STAGE_TYPES = [
  "quarry_prep",
  "sawing",
  "resin",
  "polishing",
  "cut_to_size",
] as const;

export const MACHINE_TYPES = [
  "multi_wire",
  "gang_saw",
  "mono_wire",
  "block_cutter",
  "resin_line",
  "polisher",
  "bush_hammer",
  "bridge_saw",
  "cnc_waterjet",
] as const;

export const INPUT_MODES = ["plc_csv", "tablet_manual", "hybrid"] as const;

export const SLAB_GRADES = ["A", "B", "C", "reject", "broken"] as const;

export const BUNDLE_STAGES = [
  "raw_sawn",
  "resining",
  "resined",
  "polishing",
  "polished",
  "cut_to_size",
  "ready",
  "shipped",
] as const;

export type StageType = (typeof STAGE_TYPES)[number];
export type MachineType = (typeof MACHINE_TYPES)[number];
export type InputMode = (typeof INPUT_MODES)[number];
export type SlabGrade = (typeof SLAB_GRADES)[number];
export type BundleStage = (typeof BUNDLE_STAGES)[number];

export const stageRunInputSchema = z
  .object({
    raw_block_id: z.number().int().positive().nullable().optional(),
    bundle_id: z.number().int().positive().nullable().optional(),
    slab_id: z.number().int().positive().nullable().optional(),
    input_slabs_count: z.number().int().nonnegative().nullable().optional(),
    output_slabs_count: z.number().int().nonnegative().nullable().optional(),
    broken_count: z.number().int().nonnegative().default(0),
    input_area_m2: z.number().finite().nonnegative().nullable().optional(),
    output_area_m2: z.number().finite().nonnegative().nullable().optional(),
    new_grade: z.enum(SLAB_GRADES).nullable().optional(),
    output_order_line_id: z.number().int().positive().nullable().optional(),
    delivered_area_m2: z.number().finite().nonnegative().nullable().optional(),
  })
  .refine(
    (v) => v.raw_block_id != null || v.bundle_id != null || v.slab_id != null,
    {
      message: "Each stage run input must reference a raw_block_id, bundle_id, or slab_id",
    }
  );

export const stageConsumptionInputSchema = z.object({
  inventory_item_id: z.number().int().positive(),
  qty_used: z.number().finite().positive(),
  unit_cost_snapshot: z.number().finite().nonnegative().nullable().optional(),
  notes: z.string().trim().max(500).nullable().optional(),
});

export const stageAutoSplitSchema = z.object({
  bundle_id: z.number().int().positive().optional(),
  slabs_to_split: z.number().int().positive(),
  new_grade: z.enum(SLAB_GRADES).nullable().optional(),
  new_stage: z.enum(BUNDLE_STAGES).nullable().optional(),
});

export const stageRunCompleteSchema = z.object({
  machine_code: z.string().trim().min(1).max(60),
  stage_type: z.enum(STAGE_TYPES),
  run_code: z.string().trim().min(1).max(80).optional(),
  operator_id: z.number().int().positive().nullable().optional(),
  shift_id: z.number().int().positive().nullable().optional(),
  started_at: z.string().trim().min(1).optional(),
  ended_at: z.string().trim().min(1).optional(),
  duration_hours: z.number().finite().nonnegative().max(720),
  meter_area_m2: z.number().finite().nonnegative().nullable().optional(),
  power_kwh: z.number().finite().nonnegative().nullable().optional(),
  source: z.enum(["tablet", "plc_import"]).default("tablet"),
  notes: z.string().trim().max(1000).nullable().optional(),
  inputs: z.array(stageRunInputSchema).min(1),
  consumptions: z.array(stageConsumptionInputSchema).default([]),
  auto_deduct_inventory: z.boolean().optional(),
  auto_split: stageAutoSplitSchema.nullable().optional(),
  client_id: z.string().trim().max(120).optional(),
});

export const splitBundleSchema = z.object({
  bundle_id: z.number().int().positive(),
  slabs_to_split: z.number().int().positive(),
  new_grade: z.enum(SLAB_GRADES).nullable().optional(),
  new_stage: z.enum(BUNDLE_STAGES).nullable().optional(),
});

export const serializeBundleSchema = z.object({
  bundle_id: z.number().int().positive(),
  default_length_mm: z.number().finite().positive(),
  default_width_mm: z.number().finite().positive(),
});

export type StageAutoSplitInput = z.infer<typeof stageAutoSplitSchema>;
export type StageRunCompleteInput = z.infer<typeof stageRunCompleteSchema>;
export type SplitBundleInput = z.infer<typeof splitBundleSchema>;
export type SerializeBundleInput = z.infer<typeof serializeBundleSchema>;

const STAGE_LABEL_MAP: Record<string, { en: string; ar: string }> = {
  // Bundle / Slab lifecycle stages
  raw_sawn: { en: "Raw Sawn", ar: "منشور خام" },
  resining: { en: "Resining", ar: "قيد الريزن" },
  resined: { en: "Resined", ar: "معالج بالريزن" },
  polishing: { en: "Polishing", ar: "التلميع" },
  polished: { en: "Polished", ar: "ملمّع" },
  cut_to_size: { en: "Cut-to-Size", ar: "تفصيل وقص" },
  ready: { en: "Ready", ar: "جاهز" },
  shipped: { en: "Shipped", ar: "تم الشحن" },
  // Machine / Stage run types
  quarry_prep: { en: "Quarry Prep / Squaring", ar: "تجهيز وتربيع البلوك" },
  sawing: { en: "Multi-Wire / Gang Sawing", ar: "النشر بالسلك / الجاتير" },
  resin: { en: "Resin & Netting", ar: "الريزن والشبك" },
};

/**
 * Returns a human-readable bilingual EN/AR label for any StonePlant lifecycle
 * stage or stage-run type, preserving unrecognized codes and rendering "—" for null.
 */
export function getStageLabel(
  stage: string | null | undefined,
  locale: "en" | "ar" = "en"
): string {
  if (!stage) return "—";
  const key = stage.trim().toLowerCase();
  const hit = STAGE_LABEL_MAP[key];
  if (!hit) return stage;
  return locale === "ar" ? hit.ar : hit.en;
}

/**
 * Computes proportional slab count and area splits for splitting a non-serialized
 * bundle into a parent remainder and a newly created child bundle.
 */
export function calculateBundleSplit(
  totalSlabs: number,
  totalAreaM2: number,
  splitCount: number
): {
  parentSlabs: number;
  parentAreaM2: number;
  childSlabs: number;
  childAreaM2: number;
} {
  if (!Number.isInteger(totalSlabs) || totalSlabs <= 0) {
    throw new Error("totalSlabs must be a positive integer");
  }
  if (!Number.isFinite(totalAreaM2) || totalAreaM2 < 0) {
    throw new Error("totalAreaM2 must be a non-negative finite number");
  }
  if (!Number.isInteger(splitCount) || splitCount <= 0 || splitCount >= totalSlabs) {
    throw new Error("splitCount must be a positive integer less than totalSlabs");
  }

  const childAreaM2 = Number(((totalAreaM2 * splitCount) / totalSlabs).toFixed(4));
  const parentAreaM2 = Number(Math.max(0, totalAreaM2 - childAreaM2).toFixed(4));

  return {
    parentSlabs: totalSlabs - splitCount,
    parentAreaM2,
    childSlabs: splitCount,
    childAreaM2,
  };
}

/**
 * Computes raw block landed cost, giving tracked `quarry_prep` stage run costs
 * precedence over manual `squaring_cost` when available.
 */
export function calculateLandedCost(
  purchaseCost: number,
  transportCost: number,
  manualSquaringCost: number,
  quarryPrepRunCost?: number | null
): number {
  const safePurchase = Number.isFinite(purchaseCost) ? purchaseCost : 0;
  const safeTransport = Number.isFinite(transportCost) ? transportCost : 0;
  const safeManualSquaring = Number.isFinite(manualSquaringCost) ? manualSquaringCost : 0;
  const effectiveSquaring =
    quarryPrepRunCost !== null &&
    quarryPrepRunCost !== undefined &&
    Number.isFinite(quarryPrepRunCost)
      ? quarryPrepRunCost
      : safeManualSquaring;

  return safePurchase + safeTransport + effectiveSquaring;
}

/**
 * Computes cut-to-size waste area and percentage, returning `null` for `wastePct`
 * when consumed area is zero or invalid to avoid NaN/Infinity.
 */
export function calculateWasteMetrics(
  consumedAreaM2: number,
  deliveredAreaM2: number
): { wasteM2: number; wastePct: number | null } {
  const safeConsumed = Number.isFinite(consumedAreaM2) ? consumedAreaM2 : 0;
  const safeDelivered = Number.isFinite(deliveredAreaM2) ? deliveredAreaM2 : 0;
  const wasteM2 = Number((safeConsumed - safeDelivered).toFixed(4));

  if (safeConsumed <= 0) {
    return { wasteM2, wastePct: null };
  }

  const wastePct = Number(((wasteM2 / safeConsumed) * 100).toFixed(4));
  return { wasteM2, wastePct };
}
