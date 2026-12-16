import { describe, expect, it } from "vitest";
import {
  DEFAULT_INVENTORY_CATEGORIES,
  DEFAULT_PLATFORM_CONFIG,
  MODULE_KEYS,
  ROUTE_TO_MODULE_KEY,
  featureFlagsSchema,
  isModuleEnabled,
  mergePlatformConfig,
} from "../lib/platform-config";
import {
  INPUT_MODES,
  MACHINE_TYPES,
  SLAB_GRADES,
  STAGE_TYPES,
  calculateBundleSplit,
  calculateLandedCost,
  calculateWasteMetrics,
  getStageLabel,
  serializeBundleSchema,
  splitBundleSchema,
  stageRunCompleteSchema,
} from "../lib/stoneplant";

describe("stoneplant domain constants & module flags", () => {
  it("exposes all expected stage types, machine types, input modes, and slab grades", () => {
    expect(STAGE_TYPES).toEqual([
      "quarry_prep",
      "sawing",
      "resin",
      "polishing",
      "cut_to_size",
    ]);
    expect(MACHINE_TYPES).toEqual([
      "multi_wire",
      "gang_saw",
      "mono_wire",
      "block_cutter",
      "resin_line",
      "polisher",
      "bush_hammer",
      "bridge_saw",
      "cnc_waterjet",
    ]);
    expect(INPUT_MODES).toEqual(["plc_csv", "tablet_manual", "hybrid"]);
    expect(SLAB_GRADES).toEqual(["A", "B", "C", "reject", "broken"]);
  });

  it("includes StonePlant vertical module keys and defaults them to true", () => {
    expect(MODULE_KEYS).toContain("stage_resin");
    expect(MODULE_KEYS).toContain("stage_polishing");
    expect(MODULE_KEYS).toContain("stage_cut_to_size");
    expect(MODULE_KEYS).toContain("slab_qr_registry");

    const parsed = featureFlagsSchema.parse({});
    expect(parsed.modules.stage_resin).toBe(true);
    expect(parsed.modules.stage_polishing).toBe(true);
    expect(parsed.modules.stage_cut_to_size).toBe(true);
    expect(parsed.modules.slab_qr_registry).toBe(true);

    expect(
      isModuleEnabled("stage_resin", DEFAULT_PLATFORM_CONFIG.feature_flags)
    ).toBe(true);

    const merged = mergePlatformConfig({
      feature_flags: { modules: { stage_polishing: false } },
    });
    expect(isModuleEnabled("stage_polishing", merged.feature_flags)).toBe(false);
    expect(isModuleEnabled("stage_resin", merged.feature_flags)).toBe(true);
    expect(isModuleEnabled("/dashboard/floor-terminal", merged.feature_flags)).toBe(true);

    const allStagesOff = mergePlatformConfig({
      feature_flags: {
        modules: {
          stage_resin: false,
          stage_polishing: false,
          stage_cut_to_size: false,
          slab_qr_registry: false,
        },
      },
    });
    expect(isModuleEnabled("/dashboard/floor-terminal", allStagesOff.feature_flags)).toBe(false);
    expect(isModuleEnabled("/dashboard/slabs", allStagesOff.feature_flags)).toBe(false);
    expect(ROUTE_TO_MODULE_KEY["/dashboard/floor-terminal"]).toBe("stage_resin");
    expect(ROUTE_TO_MODULE_KEY["/dashboard/slabs"]).toBe("slab_qr_registry");
  });

  it("includes StonePlant consumable categories in DEFAULT_INVENTORY_CATEGORIES", () => {
    expect(DEFAULT_INVENTORY_CATEGORIES).toContain("resin_epoxy");
    expect(DEFAULT_INVENTORY_CATEGORIES).toContain("fiber_mesh");
    expect(DEFAULT_INVENTORY_CATEGORIES).toContain("polishing_abrasives");
    expect(DEFAULT_INVENTORY_CATEGORIES).toContain("cutting_blades");
  });

  it("returns localized EN/AR stage labels and em-dash for nullish values", () => {
    expect(getStageLabel("raw_sawn", "en")).toBe("Raw Sawn");
    expect(getStageLabel("raw_sawn", "ar")).toBe("منشور خام");
    expect(getStageLabel("cut_to_size", "en")).toBe("Cut-to-Size");
    expect(getStageLabel("cut_to_size", "ar")).toBe("تفصيل وقص");
    expect(getStageLabel("quarry_prep", "en")).toBe("Quarry Prep / Squaring");
    expect(getStageLabel(null, "en")).toBe("—");
    expect(getStageLabel(undefined, "ar")).toBe("—");
    expect(getStageLabel("custom_stage", "en")).toBe("custom_stage");
  });
});

describe("stoneplant pure calculations", () => {
  it("splits bundle area and slab counts proportionally", () => {
    expect(calculateBundleSplit(30, 240, 5)).toEqual({
      parentSlabs: 25,
      parentAreaM2: 200,
      childSlabs: 5,
      childAreaM2: 40,
    });
  });

  it("throws when splitCount <= 0 or splitCount >= totalSlabs", () => {
    expect(() => calculateBundleSplit(30, 240, 0)).toThrow();
    expect(() => calculateBundleSplit(30, 240, -2)).toThrow();
    expect(() => calculateBundleSplit(30, 240, 30)).toThrow();
    expect(() => calculateBundleSplit(30, 240, 35)).toThrow();
    expect(() => calculateBundleSplit(30, 240, 2.5)).toThrow();
  });

  it("calculates landed cost with quarryPrepRunCost overriding manualSquaringCost", () => {
    expect(calculateLandedCost(1000, 150, 80, 120)).toBe(1270);
    expect(calculateLandedCost(1000, 150, 80, null)).toBe(1230);
    expect(calculateLandedCost(1000, 150, 80, undefined)).toBe(1230);
    expect(calculateLandedCost(1000, 150, 80, 0)).toBe(1150);
  });

  it("calculates waste metrics and returns null wastePct on zero denominator", () => {
    expect(calculateWasteMetrics(100, 82)).toEqual({
      wasteM2: 18,
      wastePct: 18,
    });
    const zeroResult = calculateWasteMetrics(0, 0);
    expect(zeroResult).toEqual({ wasteM2: 0, wastePct: null });
    expect(Number.isNaN(zeroResult.wasteM2)).toBe(false);
  });
});

describe("stoneplant Zod schemas", () => {
  it("validates valid stageRunCompleteSchema input and rejects invalid input", () => {
    const valid = stageRunCompleteSchema.safeParse({
      machine_code: "POL-01",
      stage_type: "polishing",
      duration_hours: 3.5,
      meter_area_m2: 120,
      power_kwh: 95,
      inputs: [
        {
          bundle_id: 42,
          input_slabs_count: 20,
          output_slabs_count: 19,
          broken_count: 1,
          input_area_m2: 125,
          output_area_m2: 118.75,
          new_grade: "A",
        },
      ],
      consumptions: [
        {
          inventory_item_id: 7,
          qty_used: 4,
          unit_cost_snapshot: 15,
        },
      ],
      auto_split: {
        bundle_id: 42,
        slabs_to_split: 3,
        new_grade: "B",
      },
    });
    expect(valid.success).toBe(true);

    expect(
      stageRunCompleteSchema.safeParse({
        machine_code: "",
        stage_type: "polishing",
        duration_hours: 2,
        inputs: [{ bundle_id: 42 }],
      }).success
    ).toBe(false);

    expect(
      stageRunCompleteSchema.safeParse({
        machine_code: "POL-01",
        stage_type: "unknown_stage",
        duration_hours: 2,
        inputs: [{ bundle_id: 42 }],
      }).success
    ).toBe(false);

    expect(
      stageRunCompleteSchema.safeParse({
        machine_code: "POL-01",
        stage_type: "polishing",
        duration_hours: -1,
        inputs: [{ bundle_id: 42 }],
      }).success
    ).toBe(false);

    expect(
      stageRunCompleteSchema.safeParse({
        machine_code: "POL-01",
        stage_type: "polishing",
        duration_hours: 2,
        inputs: [],
      }).success
    ).toBe(false);

    expect(
      stageRunCompleteSchema.safeParse({
        machine_code: "POL-01",
        stage_type: "polishing",
        duration_hours: 2,
        inputs: [{ broken_count: 0 }],
      }).success
    ).toBe(false);
  });

  it("validates splitBundleSchema and rejects invalid inputs", () => {
    expect(
      splitBundleSchema.safeParse({
        bundle_id: 10,
        slabs_to_split: 5,
        new_grade: "B",
        new_stage: "polishing",
      }).success
    ).toBe(true);

    expect(
      splitBundleSchema.safeParse({
        bundle_id: 0,
        slabs_to_split: 5,
      }).success
    ).toBe(false);

    expect(
      splitBundleSchema.safeParse({
        bundle_id: 10,
        slabs_to_split: 0,
      }).success
    ).toBe(false);
  });

  it("validates serializeBundleSchema and rejects invalid inputs", () => {
    expect(
      serializeBundleSchema.safeParse({
        bundle_id: 10,
        default_length_mm: 2800,
        default_width_mm: 1650,
      }).success
    ).toBe(true);

    expect(
      serializeBundleSchema.safeParse({
        bundle_id: 10,
        default_length_mm: -100,
        default_width_mm: 1650,
      }).success
    ).toBe(false);

    expect(
      serializeBundleSchema.safeParse({
        bundle_id: 10,
        default_length_mm: 2800,
        default_width_mm: 0,
      }).success
    ).toBe(false);
  });
});
