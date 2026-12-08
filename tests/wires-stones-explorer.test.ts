import { describe, expect, it } from "vitest";
import {
  computeWireComparisonHighlights,
  DEFAULT_WIRE_FILTERS,
  filterAndSortWires,
  groupWires,
  type WireExplorerItem,
} from "../lib/wires-explorer";
import {
  computeStoneComparisonHighlights,
  DEFAULT_STONE_FILTERS,
  filterAndSortStones,
  getHardnessTier,
  groupStones,
  type StoneExplorerItem,
} from "../lib/stones-explorer";

const SAMPLE_WIRES: WireExplorerItem[] = [
  {
    serial: "W-101",
    status: "ACTIVE",
    specLabel: "Ø 7.3mm · 2000m",
    breakCount: 0,
    recentOps: [],
    wearCurve: [],
    avgRateM2H: 5.5,
    costPerM2: 18,
    prediction: {
      lifeRemainingPct: 80,
      estimatedRemainingM2: 400,
      urgency: "healthy",
    } as WireExplorerItem["prediction"],
    kpi: {
      wire_id: 1,
      wire_serial: "W-101",
      wire_status: "ACTIVE",
      operations_count: 10,
      total_area_m2: 500,
      total_hours: 90,
      total_line_used_m: 600,
      line_per_m2: 1.2,
      estimated_bead_diameter_mm: 7.0,
      bead_diameter_initial_mm: 7.3,
      bead_diameter_min_mm: 5.8,
      initial_length_m: 2000,
      first_use_at: "2026-10-01T08:00:00",
      last_use_at: "2026-12-05T10:00:00",
    },
  },
  {
    serial: "W-102",
    status: "INSPECTION",
    specLabel: "Ø 7.3mm · 2000m",
    breakCount: 2,
    recentOps: [],
    wearCurve: [],
    avgRateM2H: 4.0,
    costPerM2: 27,
    prediction: {
      lifeRemainingPct: 22,
      estimatedRemainingM2: 80,
      urgency: "inspect",
    } as WireExplorerItem["prediction"],
    kpi: {
      wire_id: 2,
      wire_serial: "W-102",
      wire_status: "INSPECTION",
      operations_count: 14,
      total_area_m2: 720,
      total_hours: 180,
      total_line_used_m: 1296,
      line_per_m2: 1.8,
      estimated_bead_diameter_mm: 6.1,
      bead_diameter_initial_mm: 7.3,
      bead_diameter_min_mm: 5.8,
      initial_length_m: 2000,
      first_use_at: "2026-09-01T08:00:00",
      last_use_at: "2026-12-07T10:00:00",
    },
  },
];

const SAMPLE_STONES: StoneExplorerItem[] = [
  {
    id: 1,
    name: "Volax",
    hardness: 5,
    aliases: ["Volakas"],
    bestOp: { operationId: 108, rateM2H: 6.2, areaM2: 140, wireSerial: "W-101", startedAt: "2026-12-01" },
    worstOp: { operationId: 91, rateM2H: 3.1, areaM2: 85, wireSerial: "W-102", startedAt: "2026-11-10" },
    kpi: {
      stone_id: 1,
      stone_name: "Volax",
      operations_count: 12,
      total_slabs: 520,
      total_area_m2: 1200,
      allocated_hours: 240,
      speed_m2_h: 5.0,
      line_per_m2: 1.3,
      power_per_m2_kwh: 11.2,
    },
  },
  {
    id: 2,
    name: "Granite Black",
    hardness: 8,
    aliases: ["Nero Assoluto"],
    bestOp: null,
    worstOp: null,
    kpi: {
      stone_id: 2,
      stone_name: "Granite Black",
      operations_count: 4,
      total_slabs: 150,
      total_area_m2: 320,
      allocated_hours: 128,
      speed_m2_h: 2.5,
      line_per_m2: 2.4,
      power_per_m2_kwh: 18.5,
    },
  },
];

describe("wires-explorer", () => {
  it("filters, sorts, groups, and highlights best wires", () => {
    expect(
      filterAndSortWires(SAMPLE_WIRES, { ...DEFAULT_WIRE_FILTERS, sort: "wear_asc" }).map(
        (w) => w.serial
      )
    ).toEqual(["W-101", "W-102"]);

    expect(
      filterAndSortWires(SAMPLE_WIRES, { ...DEFAULT_WIRE_FILTERS, status: "INSPECTION" }).map(
        (w) => w.serial
      )
    ).toEqual(["W-102"]);

    const groups = groupWires(SAMPLE_WIRES, "life_stage", {
      active: "Active",
      inspection: "Inspection",
      retired: "Retired",
      healthy: "Healthy",
      mid: "Mid",
      critical: "Critical",
      other: "Other",
    });
    expect(groups.map((g) => g.key)).toEqual(["healthy", "critical"]);

    const highlights = computeWireComparisonHighlights(SAMPLE_WIRES);
    expect(highlights.lowestWearSerial).toBe("W-101");
    expect(highlights.lowestCostSerial).toBe("W-101");
    expect(highlights.highestAreaSerial).toBe("W-102");
    expect(highlights.highestLifeSerial).toBe("W-101");
  });
});

describe("stones-explorer", () => {
  it("filters by alias/hardness, groups, and highlights best stones", () => {
    expect(getHardnessTier(5)).toBe("soft");
    expect(getHardnessTier(7)).toBe("medium");
    expect(getHardnessTier(8)).toBe("hard");
    expect(getHardnessTier(null)).toBe("unrated");

    expect(
      filterAndSortStones(SAMPLE_STONES, { ...DEFAULT_STONE_FILTERS, q: "volakas" }).map(
        (s) => s.id
      )
    ).toEqual([1]);

    const groups = groupStones(SAMPLE_STONES, "hardness", {
      hard: "Hard",
      medium: "Medium",
      soft: "Soft",
      unrated: "Unrated",
      active: "Active",
      noOps: "No Ops",
    });
    expect(groups.map((g) => g.key)).toEqual(["hard", "soft"]);

    const highlights = computeStoneComparisonHighlights(SAMPLE_STONES);
    expect(highlights.fastestSpeedId).toBe(1);
    expect(highlights.lowestWearId).toBe(1);
    expect(highlights.highestAreaId).toBe(1);
    expect(highlights.lowestEnergyId).toBe(1);
  });
});
