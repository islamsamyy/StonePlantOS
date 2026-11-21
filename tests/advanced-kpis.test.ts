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

  it("computes per-motor peak temperature and peak torque magnitude across operations", () => {
    const telemByOp = new Map([
      [
        10,
        [
          {
            ts: "2026-11-20T05:00:00",
            channels: {
              "Main1 Motor Temp": 52.3,
              "Main3 Motor Temp (2)": 54.8,
              "Main3 Motor Temp": 51.0,
              "Main4 Motor Temp": 49.5,
              "WinderA1 Motor Temp": 44.0,
              "Main1 Torque": -118.5,
              "Main2 Torque": 95.0,
              "Main3 Torque": 102.0,
              "Main4 Torque": 90.0,
            },
          },
        ],
      ],
      [
        11,
        [
          {
            ts: "2026-11-20T06:00:00",
            channels: {
              "Main1 Motor Temp": 61.2,
              "Main2 Motor Temp": 58.1,
              "Main1 Torque": 85.0,
              "Main2 Torque": -124.0,
            },
          },
        ],
      ],
    ]);

    const res = computeAdvancedKpis({
      ops: [
        { operation_id: 10, area_m2: 100, a1_length_m: 1000, a2_length_m: 0, line_m: 0, hours: 5 },
        { operation_id: 11, area_m2: 100, a1_length_m: 1000, a2_length_m: 0, line_m: 0, hours: 5 },
      ],
      telemByOp,
      stepsByOp: new Map(),
      details: [],
      stops: [],
    });

    const m1 = res.motorPeaks.find((m) => m.motor === "Main 1")!;
    const m2 = res.motorPeaks.find((m) => m.motor === "Main 2")!;
    const wa1 = res.motorPeaks.find((m) => m.motor === "Winder A1")!;

    expect(m1.maxTempC).toBe(61.2);
    expect(m1.maxTempOpId).toBe(11);
    expect(m1.maxTorquePct).toBe(118.5);
    expect(m1.maxTorqueOpId).toBe(10);

    expect(m2.maxTempC).toBe(58.1);
    expect(m2.maxTorquePct).toBe(124.0);
    expect(m2.maxTorqueOpId).toBe(11);

    expect(wa1.maxTempC).toBe(44.0);
  });
});
