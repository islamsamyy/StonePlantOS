import { describe, it, expect } from "vitest";
import {
  fmt,
  fmtInt,
  fmtDate,
  computeRangeStartIso,
  summarizeOperations,
  type OperationKpiRow,
  type WireKpiRow,
} from "../lib/kpi";

const makeOp = (overrides: Partial<OperationKpiRow> = {}): OperationKpiRow => ({
  operation_id: 1,
  machine_code: "MWS-01",
  started_at: "2026-10-01T08:00:00",
  ended_at: "2026-10-01T18:00:00",
  status: "completed",
  batch_id: null,
  hours: 10,
  prev_operation_id: null,
  prev_ended_at: null,
  downtime_before_h: null,
  area_m2: 250,
  slabs: 50,
  stone_names: "Volax",
  block_nos: "B-1",
  stone_rows_count: 1,
  rate_m2_h: 25,
  wire_id: 1,
  wire_serial: "BL60LF",
  operator_start: "Ahmed",
  operator_end: "Ahmed",
  groove_set: 1,
  groove_use_no: 1,
  wire_state: "First use",
  cutting_direction: "From A1 to A2",
  a1_length_m: 1200,
  a2_length_m: 200,
  wire_on_spools_m: 1400,
  power_before: 1000,
  next_power_before: 1350,
  power_used_kwh: 350,
  power_per_m2_kwh: 1.4,
  power_meter_reset: false,
  line_m: 2500,
  calc_time_min: 600,
  step_count: 5,
  line_per_m2: 10,
  total_loops: 50,
  loops_diff: 0,
  open_errors: 0,
  open_checks: 0,
  open_infos: 0,
  ...overrides,
});

const makeWire = (overrides: Partial<WireKpiRow> = {}): WireKpiRow => ({
  wire_id: 1,
  wire_serial: "BL60LF",
  bead_diameter_initial_mm: 7.3,
  bead_diameter_min_mm: 5.5,
  initial_length_m: 1400,
  wire_status: "active",
  operations_count: 2,
  total_area_m2: 500,
  total_hours: 20,
  first_use_at: "2026-10-01T08:00:00",
  last_use_at: "2026-10-02T18:00:00",
  total_line_used_m: 5000,
  line_per_m2: 10,
  estimated_bead_diameter_mm: 6.2,
  ...overrides,
});

describe("kpi.ts — Formatting & Aggregation Helpers", () => {
  it("renders '—' for null, undefined, NaN, and Infinity (Hard Rule 1)", () => {
    expect(fmt(null)).toBe("—");
    expect(fmt(undefined)).toBe("—");
    expect(fmt(Number.NaN)).toBe("—");
    expect(fmt(Number.POSITIVE_INFINITY)).toBe("—");
    expect(fmtInt(null)).toBe("—");
    expect(fmtDate(null)).toBe("—");
  });

  it("formats numbers, integers, and ISO dates cleanly", () => {
    expect(fmt(1234.567, 2, "m²")).toBe("1,234.57 m²");
    expect(fmtInt(645, "slabs")).toBe("645 slabs");
    expect(fmtDate("2026-10-15T13:21:37")).toBe("2026-10-15 13:21");
  });

  it("computes date range cutoffs relative to latest operation date", () => {
    expect(computeRangeStartIso("all", "2026-10-15T10:00:00")).toBeNull();
    expect(computeRangeStartIso("7d", "2026-10-15T10:00:00")).toBe("2026-10-08");
    expect(computeRangeStartIso("30d", "2026-10-15T10:00:00")).toBe("2026-09-15");
    expect(computeRangeStartIso("invalid", "2026-10-15T10:00:00")).toBeNull();
  });

  it("summarizes mixed completed + running operations accurately", () => {
    const ops: OperationKpiRow[] = [
      makeOp({
        operation_id: 1,
        status: "completed",
        area_m2: 200,
        slabs: 40,
        hours: 10,
        line_m: 2000,
        power_used_kwh: 300,
        downtime_before_h: 1.5,
        loops_diff: 0,
      }),
      makeOp({
        operation_id: 2,
        status: "running",
        started_at: "2026-10-02T08:00:00",
        ended_at: null,
        area_m2: 300,
        slabs: 60,
        hours: 15,
        line_m: 3000,
        power_used_kwh: null,
        downtime_before_h: 0.5,
        loops_diff: 2,
      }),
    ];
    const wires: WireKpiRow[] = [
      makeWire({ wire_id: 1, total_area_m2: 400, operations_count: 2 }),
      makeWire({ wire_id: 2, total_area_m2: 0, operations_count: 0 }),
    ];

    const summary = summarizeOperations(ops, wires);
    expect(summary.completedOperations).toBe(1);
    expect(summary.runningOperations).toBe(1);
    expect(summary.totalAreaM2).toBe(500);
    expect(summary.totalSlabs).toBe(100);
    expect(summary.totalHours).toBe(25);
    expect(summary.outputRateM2H).toBeCloseTo(20, 2);
    expect(summary.totalWireUsedM).toBe(5000);
    expect(summary.wirePerM2).toBeCloseTo(10, 2);
    expect(summary.energyPerM2Kwh).toBeCloseTo(1.5, 2); // 300 / 200
    expect(summary.avgAreaPerWireM2).toBe(400); // excludes wire with 0 ops
    expect(summary.loopMismatchCount).toBe(1);
  });

  it("returns null metrics when operation list is empty", () => {
    const summary = summarizeOperations([], []);
    expect(summary.completedOperations).toBe(0);
    expect(summary.totalAreaM2).toBeNull();
    expect(summary.outputRateM2H).toBeNull();
    expect(summary.avgAreaPerWireM2).toBeNull();
  });
});
