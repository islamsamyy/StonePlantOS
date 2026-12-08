import { describe, expect, it } from "vitest";
import {
  buildDefaultDrumUnits,
  computeCenteredBlockSlice,
  computeDrumWearHeatmap,
  DX3623J_80_SPEC,
  estimateSlabsFromBlockWidthCm,
  evaluateCutPlan,
  getGroovePhysicalPositionMm,
  getGroovesForSet,
  getSetForGroove,
  getSetStartGroove,
  parseGrooveRangeInput,
  type DrumUnitSpec,
  type GrooveStateRecord,
  type WearOperationInput,
} from "../lib/roller-groove-map";

describe("DX3623J.80.5-22 physical geometry", () => {
  it("computes exact groove coordinates from coating edge and roller end face", () => {
    const first = getGroovePhysicalPositionMm(1);
    expect(first.fromCoatingEdgeMm).toBeCloseTo(10, 2);
    expect(first.fromEndFaceMm).toBeCloseTo(65, 2);

    const last = getGroovePhysicalPositionMm(736);
    expect(last.fromCoatingEdgeMm).toBeCloseTo(2288.5, 2);
    expect(last.fromEndFaceMm).toBeCloseTo(2343.5, 2);
    expect(last.fromCoatingEdgeMm - first.fromCoatingEdgeMm).toBeCloseTo(2278.5, 2);
    expect(DX3623J_80_SPEC.drawingNo).toBe("DX3623J.80.5-22");
    expect(DX3623J_80_SPEC.coreDiameterMm).toBe(273);
  });
});

describe("4-drum offset & 6-set groove partitioning (736 grooves)", () => {
  it("partitions 736 grooves into 4 sets of 123 and 2 sets of 122 on every drum", () => {
    const units = buildDefaultDrumUnits(1, "DRUM-01", 330);
    expect(units.map((u) => [u.position, u.set1_start_groove])).toEqual([
      ["right_upper", 1],
      ["left_upper", 3],
      ["left_lower", 5],
      ["right_lower", 5],
    ]);

    for (const unit of units) {
      const seen = new Set<number>();
      const counts: number[] = [];

      for (let setNo = 1; setNo <= 6; setNo++) {
        const grooves = getGroovesForSet(unit.set1_start_groove, setNo, 736, 6);
        counts.push(grooves.length);
        for (const g of grooves) {
          expect(seen.has(g)).toBe(false);
          seen.add(g);
          expect(getSetForGroove(unit.set1_start_groove, g, 6)).toBe(setNo);
        }
      }

      expect(seen.size).toBe(736);
      expect(counts.filter((c) => c === 123)).toHaveLength(4);
      expect(counts.filter((c) => c === 122)).toHaveLength(2);
    }
  });

  it("maps Set 1 start grooves exactly as 1 / 3 / 5 / 5 and wraps Sets 2..6 modulo 6", () => {
    expect(getSetStartGroove(1, 1, 6)).toBe(1);
    expect(getSetStartGroove(3, 1, 6)).toBe(3);
    expect(getSetStartGroove(5, 1, 6)).toBe(5);
    expect(getSetStartGroove(5, 2, 6)).toBe(6);
    expect(getSetStartGroove(5, 3, 6)).toBe(1);
    expect(getSetStartGroove(3, 5, 6)).toBe(1);
  });
});

describe("computeCenteredBlockSlice", () => {
  it("centers a marble block symmetrically on the roller span", () => {
    const set1Grooves = getGroovesForSet(1, 1, 736, 6); // 123 grooves
    const slice = computeCenteredBlockSlice({
      setGrooves: set1Grooves,
      slabsCount: 81,
    });

    expect(slice.activeGrooves).toHaveLength(81);
    expect(slice.leftUnusedGrooves).toBe(21);
    expect(slice.rightUnusedGrooves).toBe(21);
    // Middle groove of 123 is index 61 => groove #367
    expect(slice.activeGrooves[40]).toBe(set1Grooves[61]);
  });

  it("clamps oversized slabs and extreme center shifts safely", () => {
    const set5Grooves = getGroovesForSet(5, 1, 736, 6); // 122 grooves
    const oversized = computeCenteredBlockSlice({
      setGrooves: set5Grooves,
      slabsCount: 200,
    });
    expect(oversized.activeGrooves).toHaveLength(122);
    expect(oversized.leftUnusedGrooves).toBe(0);
    expect(oversized.rightUnusedGrooves).toBe(0);

    const zeroSlabs = computeCenteredBlockSlice({
      setGrooves: set5Grooves,
      slabsCount: 0,
    });
    expect(zeroSlabs.activeGrooves).toHaveLength(1);

    const shiftedRight = computeCenteredBlockSlice({
      setGrooves: set5Grooves,
      slabsCount: 50,
      centerOffsetGrooves: 500,
    });
    expect(shiftedRight.activeGrooves).toHaveLength(50);
    expect(shiftedRight.rightUnusedGrooves).toBe(0);
    expect(shiftedRight.leftUnusedGrooves).toBe(72);

    const shiftedLeft = computeCenteredBlockSlice({
      setGrooves: set5Grooves,
      slabsCount: 50,
      centerOffsetGrooves: -500,
    });
    expect(shiftedLeft.leftUnusedGrooves).toBe(0);
    expect(shiftedLeft.rightUnusedGrooves).toBe(72);
  });

  it("converts block width in cm to slabs using 6 × 3.1 = 18.6 mm spacing", () => {
    expect(estimateSlabsFromBlockWidthCm(150, 3.1, 6)).toBe(81);
  });
});

describe("computeDrumWearHeatmap & evaluateCutPlan", () => {
  const units: DrumUnitSpec[] = buildDefaultDrumUnits(10, "DRUM-M1", 330);

  it("accumulates higher wear in the center zone than edges and excludes aborted/pre-regroove cuts", () => {
    const ops: WearOperationInput[] = [
      {
        operation_id: 1,
        groove_set: 1,
        slabs: 60,
        status: "completed",
        started_at: "2026-12-05T08:00:00Z",
      },
      {
        operation_id: 2,
        groove_set: 1,
        slabs: 100,
        status: "completed",
        started_at: "2026-12-06T08:00:00Z",
      },
      {
        operation_id: 3,
        groove_set: 1,
        slabs: 80,
        status: "aborted",
        started_at: "2026-12-07T08:00:00Z",
      },
      {
        operation_id: 4,
        groove_set: 1,
        slabs: 80,
        status: "completed",
        started_at: "2026-12-01T08:00:00Z", // before last_regrooved_at
      },
    ];

    const heatmap = computeDrumWearHeatmap({
      units,
      operations: ops,
      grooveStates: [],
      setMetaByNumber: {
        1: { maxUses: 30, lastRegroovedAt: "2026-12-02T00:00:00Z" },
      },
      totalGrooves: 736,
      setsCount: 6,
    });

    const ru = heatmap.byUnit.right_upper;
    // Groove #367 is dead center in Set 1 on right_upper -> touched by op 1 and op 2 => 2 cuts
    expect(ru.grooves[367 - 1].cutCount).toBe(2);
    // Groove #1 is at the very edge in Set 1 -> untouched by 60-slab and 100-slab centered blocks => 0 cuts
    expect(ru.grooves[1 - 1].cutCount).toBe(0);
    expect(ru.centerZoneAvgCuts).toBeGreaterThan(ru.edgeZoneAvgCuts);
  });

  it("detects conflicts when a chipped groove sits inside the centered block window, ignores far-edge defects, and recommends cleanest set", () => {
    const leftLower = units.find((u) => u.position === "left_lower")!;
    // Set 1 on left_lower starts at groove 5: 5, 11, ..., 365 (center!), ..., 731
    // Groove 5 is far edge (outside 60-slab centered block), Groove 365 is center (inside!)
    const states: GrooveStateRecord[] = [
      {
        drum_unit_id: leftLower.id,
        groove_no: 365,
        status: "chipped",
        measured_depth_mm: 1.45,
        notes: "Chipped urethane wall",
        updated_by: "Operator",
        updated_at: "2026-12-08T10:00:00Z",
      },
      {
        drum_unit_id: leftLower.id,
        groove_no: 5,
        status: "chipped",
        measured_depth_mm: 1.5,
        notes: "Edge chip",
        updated_by: "Operator",
        updated_at: "2026-12-08T10:00:00Z",
      },
    ];

    const planSet1 = evaluateCutPlan({
      units,
      setNumber: 1,
      slabsCount: 60,
      centerOffsetGrooves: 0,
      grooveStates: states,
      operations: [],
      totalGrooves: 736,
      setsCount: 6,
    });

    expect(planSet1.conflicts).toHaveLength(1);
    expect(planSet1.conflicts[0].position).toBe("left_lower");
    expect(planSet1.conflicts[0].grooveNo).toBe(365);
    expect(planSet1.recommendedSet).not.toBe(1);
  });
});

describe("parseGrooveRangeInput", () => {
  it("parses single numbers, comma lists, and inclusive ranges within 1..736", () => {
    expect(parseGrooveRangeInput("368", 736)).toEqual([368]);
    expect(parseGrooveRangeInput("365-368", 736)).toEqual([365, 366, 367, 368]);
    expect(parseGrooveRangeInput("1, 7, 13, 7, 999, 0", 736)).toEqual([1, 7, 13]);
    expect(parseGrooveRangeInput("370-368", 736)).toEqual([368, 369, 370]);
  });
});
