import { describe, it, expect } from "vitest";
import { computeAdvancedKpis } from "../lib/advanced-kpis";

describe("computeAdvancedKpis", () => {
  it("computes spool-based wire m/m², stop analytics and cause breakdown", () => {
    const res = computeAdvancedKpis({
      ops: [
        { operation_id: 1, area_m2: 10, a1_length_m: 1000, a2_length_m: 0, line_m: 0, hours: 5 },
        { operation_id: 2, area_m2: 20, a1_length_m: 2000, a2_length_m: 0, line_m: 0, hours: 5 },
      ],
      telemByOp: new Map(),
      stepsByOp: new Map(),
      details: [
        { operation_id: 1, a1_length_end_m: 900, a2_length_end_m: null },
        { operation_id: 2, a1_length_end_m: 1700, a2_length_end_m: null },
      ],
      stops: [
        { operation_id: 1, stop_no: 1, duration_min: 30, category: "Wire Break / Splice" },
        { operation_id: 1, stop_no: 2, duration_min: 10, category: "Wire Break / Splice" },
        { operation_id: 2, stop_no: 1, duration_min: 20, category: null },
      ],
      plannedLineCostByOp: new Map([[1, 100], [2, 300]]),
    });

    // (100 + 300) m / (10 + 20) m²
    expect(res.spoolWireUsedM).toBe(400);
    expect(res.spoolWirePerM2).toBeCloseTo(13.333, 2);
    expect(res.plannedWirePerM2).toBeCloseTo(13.333, 2);
    expect(res.spoolVsPlanDeltaPct).toBeCloseTo(0, 5);
    expect(res.totalStops).toBe(3);
    expect(res.avgStopsPerOp).toBe(1.5);
    expect(res.avgStopDurationMin).toBe(20);
    expect(res.longestStopMin).toBe(30);
    expect(res.longestStopOpId).toBe(1);
    expect(res.topStopCategory).toBe("Wire Break / Splice");
    expect(res.categories.map((c) => c.category)).toEqual([
      "Wire Break / Splice",
      "Unclassified",
    ]);
    expect(res.worstOps[0].operation_id).toBe(1);
  });
});
