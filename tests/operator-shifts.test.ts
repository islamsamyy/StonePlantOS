import { describe, it, expect } from "vitest";
import {
  DEFAULT_WORK_SHIFTS,
  buildDefaultShiftWindow,
  computeOperationOperatorBreakdown,
  detectShiftForTimestamp,
  sliceOperationByShifts,
  type OperationOperatorShiftRow,
} from "../lib/operator-shifts";

describe("detectShiftForTimestamp", () => {
  it("detects day shift from 08:00 to 19:59 and night shift from 20:00 to 07:59", () => {
    expect(detectShiftForTimestamp("2026-06-08T08:00:00").code).toBe("day");
    expect(detectShiftForTimestamp("2026-06-08T14:30:00").code).toBe("day");
    expect(detectShiftForTimestamp("2026-06-08T19:59:00").code).toBe("day");
    expect(detectShiftForTimestamp("2026-06-08T20:00:00").code).toBe("night");
    expect(detectShiftForTimestamp("2026-06-09T02:15:00").code).toBe("night");
    expect(detectShiftForTimestamp("2026-06-09T07:59:00").code).toBe("night");
  });
});

describe("sliceOperationByShifts", () => {
  it("keeps a single-shift operation as 1 slice", () => {
    const slices = sliceOperationByShifts(
      "2026-06-08T09:00:00",
      "2026-06-08T17:30:00",
      DEFAULT_WORK_SHIFTS
    );
    expect(slices).toHaveLength(1);
    expect(slices[0].shiftCode).toBe("day");
    expect(slices[0].hours).toBe(8.5);
  });

  it("splits an operation crossing 3 shifts (Day -> Night -> Day) accurately", () => {
    const slices = sliceOperationByShifts(
      "2026-06-08T11:30:00",
      "2026-06-09T14:00:00",
      DEFAULT_WORK_SHIFTS
    );
    expect(slices).toHaveLength(3);
    expect(slices[0]).toMatchObject({ shiftCode: "day", hours: 8.5 });
    expect(slices[1]).toMatchObject({ shiftCode: "night", hours: 12 });
    expect(slices[2]).toMatchObject({ shiftCode: "day", hours: 6 });
  });

  it("splits an operation starting at night and spanning midnight across 2 shifts", () => {
    const slices = sliceOperationByShifts(
      "2026-06-08T22:00:00",
      "2026-06-09T11:30:00",
      DEFAULT_WORK_SHIFTS
    );
    expect(slices).toHaveLength(2);
    expect(slices[0]).toMatchObject({ shiftCode: "night", hours: 10 });
    expect(slices[1]).toMatchObject({ shiftCode: "day", hours: 3.5 });
  });
});

describe("computeOperationOperatorBreakdown", () => {
  it("aggregates logged shifts per operator when the same operator works Shift 1 and Shift 3", () => {
    const logs: OperationOperatorShiftRow[] = [
      {
        id: 1,
        operation_id: 100,
        operator_name: "Song",
        shift_code: "day",
        started_at: "2026-06-08T11:30:00",
        ended_at: "2026-06-08T20:00:00",
        hours_worked: 8.5,
      },
      {
        id: 2,
        operation_id: 100,
        operator_name: "Tao",
        shift_code: "night",
        started_at: "2026-06-08T20:00:00",
        ended_at: "2026-06-09T08:00:00",
        hours_worked: 12,
      },
      {
        id: 3,
        operation_id: 100,
        operator_name: "Song",
        shift_code: "day",
        started_at: "2026-06-09T08:00:00",
        ended_at: "2026-06-09T14:00:00",
        hours_worked: 6,
      },
    ];

    const res = computeOperationOperatorBreakdown({
      startedAt: "2026-06-08T11:30:00",
      endedAt: "2026-06-09T14:00:00",
      operatorStart: "Song",
      operatorEnd: "Song",
      shiftLogs: logs,
    });

    expect(res.mode).toBe("logged");
    expect(res.totalHours).toBe(26.5);
    expect(res.shiftCount).toBe(3);
    expect(res.operators).toHaveLength(2);
    expect(res.operators[0]).toMatchObject({
      operatorName: "Song",
      totalHours: 14.5,
      shiftCount: 2,
    });
    expect(res.operators[1]).toMatchObject({
      operatorName: "Tao",
      totalHours: 12,
      shiftCount: 1,
    });
  });

  it("supports 3 different operators working on the same stone", () => {
    const logs: OperationOperatorShiftRow[] = [
      {
        id: 1,
        operation_id: 101,
        operator_name: "Ahmed",
        shift_code: "day",
        started_at: "2026-06-08T10:00:00",
        ended_at: "2026-06-08T20:00:00",
        hours_worked: 10,
      },
      {
        id: 2,
        operation_id: 101,
        operator_name: "Hassan",
        shift_code: "night",
        started_at: "2026-06-08T20:00:00",
        ended_at: "2026-06-09T08:00:00",
        hours_worked: 12,
      },
      {
        id: 3,
        operation_id: 101,
        operator_name: "Mostafa",
        shift_code: "day",
        started_at: "2026-06-09T08:00:00",
        ended_at: "2026-06-09T12:00:00",
        hours_worked: 4,
      },
    ];

    const res = computeOperationOperatorBreakdown({
      startedAt: "2026-06-08T10:00:00",
      endedAt: "2026-06-09T12:00:00",
      operatorStart: "Ahmed",
      operatorEnd: "Mostafa",
      shiftLogs: logs,
    });

    expect(res.mode).toBe("logged");
    expect(res.operators.map((o) => [o.operatorName, o.totalHours])).toEqual([
      ["Hassan", 12],
      ["Ahmed", 10],
      ["Mostafa", 4],
    ]);
  });

  it("estimates 4-shift alternating hours for legacy Song -> Tao operation", () => {
    const res = computeOperationOperatorBreakdown({
      startedAt: "2026-06-08T11:30:00",
      endedAt: "2026-06-09T21:15:00",
      operatorStart: "Song",
      operatorEnd: "Tao",
      shiftLogs: [],
    });

    expect(res.mode).toBe("estimated");
    expect(res.shiftCount).toBe(4);
    expect(res.totalHours).toBe(33.75);
    // Day 1 (8.5h) + Day 2 (12h) = 20.5h for Song
    // Night 1 (12h) + Night 2 (1.25h) = 13.25h for Tao
    expect(res.operators[0]).toMatchObject({
      operatorName: "Song",
      totalHours: 20.5,
      shiftCount: 2,
    });
    expect(res.operators[1]).toMatchObject({
      operatorName: "Tao",
      totalHours: 13.25,
      shiftCount: 2,
    });
  });

  it("estimates 3-shift operation where starter also finishes (Day -> Night -> Day)", () => {
    const res = computeOperationOperatorBreakdown({
      startedAt: "2026-06-08T12:00:00",
      endedAt: "2026-06-09T14:00:00",
      operatorStart: "Song",
      operatorEnd: "Song",
      shiftLogs: [],
      operators: [
        { name: "Song", default_shift_code: "day", is_active: true },
        { name: "Tao", default_shift_code: "night", is_active: true },
      ],
    });

    expect(res.mode).toBe("estimated");
    expect(res.shiftCount).toBe(3);
    expect(res.operators[0]).toMatchObject({
      operatorName: "Song",
      totalHours: 14, // 8h + 6h
      shiftCount: 2,
    });
    expect(res.operators[1]).toMatchObject({
      operatorName: "Tao",
      totalHours: 12,
      shiftCount: 1,
    });
  });

  it("builds default shift window accurately for day and overnight night shift", () => {
    expect(buildDefaultShiftWindow("2026-06-08", "day")).toEqual({
      startedAt: "2026-06-08T08:00",
      endedAt: "2026-06-08T20:00",
    });
    expect(buildDefaultShiftWindow("2026-06-08", "night")).toEqual({
      startedAt: "2026-06-08T20:00",
      endedAt: "2026-06-09T08:00",
    });
  });
});
