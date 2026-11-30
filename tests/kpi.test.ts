import { describe, it, expect } from "vitest";
import {
  fmt,
  fmtInt,
  fmtDate,
  calculateFridayWeekendExcludedHours,
  classifyInterOpGap,
  computeRangeStartIso,
  resolveInterOpGapMetrics,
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
  raw_gap_before_h: null,
  weekend_excluded_h: null,
  roller_drum_id: null,
  groove_set_id: null,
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

  it("applies Friday 00:00 -> Saturday 08:00 AM off-shift exclusion and removes the 24h auto-holiday heuristic", () => {
    // 2026-10-02 is Friday, 2026-10-03 is Saturday, 2026-10-05 is Monday
    // 1) Operation ends Friday 23:59, next starts Saturday 06:00 -> 0h countable downtime
    const friLateToSatEarly = resolveInterOpGapMetrics(
      6 + 1 / 60,
      "2026-10-02T23:59:00",
      "2026-10-03T06:00:00"
    );
    expect(friLateToSatEarly.weekendExcludedH).toBeCloseTo(6 + 1 / 60, 4);
    expect(friLateToSatEarly.netDowntimeH).toBeCloseTo(0, 4);
    expect(
      classifyInterOpGap(
        friLateToSatEarly.netDowntimeH,
        null,
        friLateToSatEarly.weekendExcludedH
      )
    ).toBe("holiday");

    // 2) Operation ends Friday 23:59, next starts Saturday 08:00 -> 0h countable downtime
    const friLateToSat8 = resolveInterOpGapMetrics(
      8 + 1 / 60,
      "2026-10-02T23:59:00",
      "2026-10-03T08:00:00"
    );
    expect(friLateToSat8.weekendExcludedH).toBeCloseTo(8 + 1 / 60, 4);
    expect(friLateToSat8.netDowntimeH).toBeCloseTo(0, 4);

    // 3) Operation ends Friday 23:59, next starts Saturday 10:00 -> 2.0h downtime (counted from Sat 08:00)
    const friLateToSat10 = resolveInterOpGapMetrics(
      10 + 1 / 60,
      "2026-10-02T23:59:00",
      "2026-10-03T10:00:00"
    );
    expect(friLateToSat10.weekendExcludedH).toBeCloseTo(8 + 1 / 60, 4);
    expect(friLateToSat10.netDowntimeH).toBeCloseTo(2.0, 4);
    expect(
      classifyInterOpGap(
        friLateToSat10.netDowntimeH,
        null,
        friLateToSat10.weekendExcludedH
      )
    ).toBe("machine_rest");

    // 4) Operation ends Friday 01:00, next starts Saturday 11:30 -> 31h excluded, 3.5h downtime
    const friEarlyToSatLate = resolveInterOpGapMetrics(
      34.5,
      "2026-10-02T01:00:00",
      "2026-10-03T11:30:00"
    );
    expect(friEarlyToSatLate.weekendExcludedH).toBeCloseTo(31.0, 4);
    expect(friEarlyToSatLate.netDowntimeH).toBeCloseTo(3.5, 4);

    // 5) Option B: Thursday 23:00 -> Saturday 08:00 (33h raw) excludes 32h [Fri 00:00..Sat 08:00], leaving 1.0h
    const thuToSat8 = calculateFridayWeekendExcludedHours(
      "2026-10-01T23:00:00",
      "2026-10-03T08:00:00"
    );
    expect(thuToSat8).toBeCloseTo(32.0, 4);

    // 6) Multi-week shutdown crossing two Fridays (Oct 2 & Oct 9) excludes 64h
    const twoWeeks = calculateFridayWeekendExcludedHours(
      "2026-10-01T12:00:00",
      "2026-10-12T08:00:00"
    );
    expect(twoWeeks).toBeCloseTo(64.0, 4);

    // 7) Weekday >=24h gap (Mon 10:00 -> Tue 16:00 = 30h) is NOT auto-classified as holiday
    expect(
      calculateFridayWeekendExcludedHours(
        "2026-10-05T10:00:00",
        "2026-10-06T16:00:00"
      )
    ).toBe(0);
    expect(classifyInterOpGap(30.0)).toBe("machine_rest");
    expect(classifyInterOpGap(30.0, "Holiday / Off-Shift")).toBe("holiday");
    expect(classifyInterOpGap(-1.5)).toBe("overlap");

    // 8) Summary aggregation with In-Operation Stops, countable downtime, and Friday weekend exclusion
    const ops: OperationKpiRow[] = [
      makeOp({
        operation_id: 10,
        prev_ended_at: "2026-10-01T04:00:00", // Thursday
        started_at: "2026-10-01T08:00:00",
        ended_at: "2026-10-02T14:00:00", // ends Friday 14:00
        hours: 15,
        area_m2: 300,
        downtime_before_h: 4.0,
        raw_gap_before_h: 4.0,
        weekend_excluded_h: 0,
      }),
      makeOp({
        operation_id: 11,
        prev_ended_at: "2026-10-02T14:00:00", // Friday 14:00
        started_at: "2026-10-03T10:00:00", // Saturday 10:00 (18h Fri off + 2h Sat post-08:00 downtime)
        ended_at: "2026-10-03T20:00:00",
        hours: 10,
        area_m2: 200,
        downtime_before_h: 2.0,
        raw_gap_before_h: 20.0,
        weekend_excluded_h: 18.0,
      }),
    ];

    const summary = summarizeOperations(ops, [makeWire()], {
      10: {
        in_operation_stop_minutes: 240, // 4h of 0-velocity stops inside OP #10
        active_cutting_minutes: 660, // 11h active cutting
        stop_count: 9,
      },
      11: {
        in_operation_stop_minutes: 60, // 1h of 0-velocity stops inside OP #11
        active_cutting_minutes: 540, // 9h active cutting
        stop_count: 2,
      },
    });

    // In-Operation Stops (5h total across 11 stops; 20h active cutting out of 25h elapsed = 80% efficiency)
    expect(summary.inOpStopHours).toBeCloseTo(5.0, 2);
    expect(summary.inOpStopCount).toBe(11);
    expect(summary.activeCuttingHours).toBeCloseTo(20.0, 2);
    expect(summary.inOpCuttingEfficiencyPct).toBeCloseTo(80.0, 1);
    expect(summary.netActiveOutputRateM2H).toBeCloseTo(25.0, 2); // 500 m2 / 20 active hours

    // Countable downtime: 4.0h (Thu) + 2.0h (Sat 08:00->10:00) = 6.0h across 2 gaps
    expect(summary.machineRestDowntimeH).toBeCloseTo(6.0, 2);
    expect(summary.avgMachineRestH).toBeCloseTo(3.0, 2);
    expect(summary.machineRestGapCount).toBe(2);
    expect(summary.totalDowntimeH).toBeCloseTo(6.0, 2);

    // Friday off-shift excluded: 18.0h (Fri 14:00 -> Sat 08:00)
    expect(summary.holidayDowntimeH).toBeCloseTo(18.0, 2);
    expect(summary.avgHolidayH).toBeCloseTo(18.0, 2);
    expect(summary.holidayGapCount).toBe(1);
  });
});
