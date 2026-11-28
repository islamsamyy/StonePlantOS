import { describe, expect, it } from "vitest";
import { computeWireDetailMetrics } from "../lib/wire-metrics";
import type { OperationKpiRow } from "../lib/kpi";

function makeOp(overrides: Partial<OperationKpiRow>): OperationKpiRow {
  return {
    operation_id: 1,
    machine_code: "SAW-01",
    status: "completed",
    started_at: "2026-11-20T08:00:00",
    ended_at: "2026-11-20T18:00:00",
    hours: 10,
    area_m2: 120,
    slabs: 30,
    rate_m2_h: 12,
    wire_serial: "BL60LF26061407AEB",
    wire_state: "First use",
    groove_set: 5,
    groove_use_no: 1,
    line_m: 1500,
    line_per_m2: 12.5,
    power_used_kwh: 300,
    power_before: 1000,
    next_power_before: 1300,
    calc_time_min: 480,
    downtime_before_h: null,
    raw_gap_before_h: null,
    weekend_excluded_h: null,
    prev_ended_at: null,
    stone_names: "Daino",
    block_nos: "27679",
    operator_start: "Ahmed",
    operator_end: "Ahmed",
    cutting_direction: "From A1 to A2",
    loops_diff: 0,
    a1_length_m: 28000,
    a2_length_m: 400,
    ...overrides,
  } as OperationKpiRow;
}

describe("computeWireDetailMetrics", () => {
  it("computes total production, total hours with stops, stop hours, and net hours without stops", () => {
    const ops = [
      makeOp({ operation_id: 101, area_m2: 200, slabs: 50, hours: 20 }),
      makeOp({
        operation_id: 102,
        area_m2: 300,
        slabs: 60,
        hours: 30,
        started_at: "2026-11-21T08:00:00",
        ended_at: "2026-11-22T14:00:00",
      }),
    ];

    const stops = {
      101: { in_operation_stop_minutes: 120, active_cutting_minutes: 1080, stop_count: 2 },
      102: { in_operation_stop_minutes: 180, active_cutting_minutes: 1620, stop_count: 3 },
    };

    const result = computeWireDetailMetrics(ops, stops);

    expect(result.operationsCount).toBe(2);
    expect(result.totalProductionM2).toBe(500);
    expect(result.totalSlabs).toBe(110);
    expect(result.totalHoursWithStops).toBe(50);
    expect(result.totalStopHours).toBe(5);
    expect(result.totalStopCount).toBe(5);
    expect(result.netHoursWithoutStops).toBe(45);
    expect(result.cuttingEfficiencyPct).toBeCloseTo(90, 5);
    expect(result.grossRateM2H).toBeCloseTo(10, 5);
    expect(result.netRateM2H).toBeCloseTo(500 / 45, 5);
    expect(result.rows[0].netHoursWithoutStops).toBe(18);
    expect(result.rows[1].netHoursWithoutStops).toBe(27);
  });

  it("clamps stop hours to operation total hours so net hours never goes negative", () => {
    const ops = [makeOp({ operation_id: 201, area_m2: 50, hours: 2 })];
    const stops = {
      201: { in_operation_stop_minutes: 300, active_cutting_minutes: 0, stop_count: 1 },
    };

    const result = computeWireDetailMetrics(ops, stops);

    expect(result.totalHoursWithStops).toBe(2);
    expect(result.totalStopHours).toBe(2);
    expect(result.netHoursWithoutStops).toBe(0);
    expect(result.rows[0].netHoursWithoutStops).toBe(0);
  });

  it("falls back to calc_time_min overrun when no telemetry or DB stops are present", () => {
    const ops = [
      makeOp({ operation_id: 301, area_m2: 100, hours: 10, calc_time_min: 480 }),
    ];

    const result = computeWireDetailMetrics(ops, {});

    expect(result.totalHoursWithStops).toBe(10);
    expect(result.totalStopHours).toBeCloseTo(2, 5);
    expect(result.netHoursWithoutStops).toBeCloseTo(8, 5);
    expect(result.totalStopCount).toBe(1);
  });
});
