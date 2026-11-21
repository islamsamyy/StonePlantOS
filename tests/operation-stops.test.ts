import { describe, it, expect } from "vitest";
import {
  computeStopDurationMinutes,
  mergeOperationStops,
  type PersistedOperationStop,
} from "../lib/operation-stops";
import type { InOperationStopEvent } from "../lib/machine-log";

describe("computeStopDurationMinutes", () => {
  it("computes same-day duration in minutes rounded to 1 decimal", () => {
    expect(computeStopDurationMinutes("04:28:00", "04:40:00")).toBe(12);
    expect(computeStopDurationMinutes("10:15", "10:22")).toBe(7);
    expect(computeStopDurationMinutes("09:00:00", "09:01:30")).toBe(1.5);
  });

  it("handles overnight wrap past midnight", () => {
    expect(computeStopDurationMinutes("23:50:00", "00:15:00")).toBe(25);
  });

  it("returns null for invalid timestamps", () => {
    expect(computeStopDurationMinutes("", "04:40:00")).toBeNull();
    expect(computeStopDurationMinutes("04:28:00", "invalid")).toBeNull();
  });
});

describe("mergeOperationStops", () => {
  const telemetryStops: InOperationStopEvent[] = [
    {
      stop_no: 1,
      stopped_at: "04:28:00",
      resumed_at: "04:40:00",
      stopped_at_iso: "2026-04-01T04:28:00.000Z",
      resumed_at_iso: "2026-04-01T04:40:00.000Z",
      duration_min: 12,
      feed_pos_mm: 120,
    },
    {
      stop_no: 2,
      stopped_at: "05:40:00",
      resumed_at: "05:50:00",
      stopped_at_iso: "2026-04-01T05:40:00.000Z",
      resumed_at_iso: "2026-04-01T05:50:00.000Z",
      duration_min: 10,
      feed_pos_mm: 245,
    },
  ];

  it("lets persisted DB stops override telemetry stops while preserving manual stops and unsaved telemetry stops", () => {
    const dbStops: PersistedOperationStop[] = [
      {
        id: 10,
        operation_id: 123,
        stop_no: 1,
        stopped_at: "04:28:00",
        resumed_at: "04:40:00",
        duration_min: 12,
        feed_pos_mm: 120,
        category: "Wire Break / Splice",
        reason: "Replaced wire #14",
        source: "telemetry",
      },
      {
        id: 11,
        operation_id: 123,
        stop_no: 3,
        stopped_at: "08:00:00",
        resumed_at: "08:15:00",
        duration_min: 15,
        feed_pos_mm: 400,
        category: "Coolant / Water",
        reason: "Low water pressure",
        source: "manual",
      },
    ];

    const merged = mergeOperationStops(123, dbStops, telemetryStops);
    expect(merged).toHaveLength(3);
    expect(merged.map((s) => s.stop_no)).toEqual([1, 2, 3]);

    // Stop #1 keeps DB category & reason
    expect(merged[0].category).toBe("Wire Break / Splice");
    expect(merged[0].reason).toBe("Replaced wire #14");
    expect(merged[0].source).toBe("telemetry");

    // Stop #2 comes from telemetry fallback
    expect(merged[1].operation_id).toBe(123);
    expect(merged[1].category).toBe("Unclassified");
    expect(merged[1].reason).toBeNull();
    expect(merged[1].source).toBe("telemetry");

    // Stop #3 preserves manual entry
    expect(merged[2].source).toBe("manual");
    expect(merged[2].category).toBe("Coolant / Water");
    expect(merged[2].duration_min).toBe(15);
  });

  it("works for operations without any telemetry stops (manual stops only)", () => {
    const dbStops: PersistedOperationStop[] = [
      {
        id: 20,
        operation_id: 99,
        stop_no: 1,
        stopped_at: "11:00:00",
        resumed_at: "11:20:00",
        duration_min: 20,
        feed_pos_mm: null,
        category: "Operator Inspection",
        reason: "Checked slab alignment",
        source: "manual",
      },
    ];

    const merged = mergeOperationStops(99, dbStops, []);
    expect(merged).toHaveLength(1);
    expect(merged[0].duration_min).toBe(20);
    expect(merged[0].category).toBe("Operator Inspection");
  });
});
