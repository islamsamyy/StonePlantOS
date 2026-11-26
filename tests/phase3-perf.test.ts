import { describe, expect, it } from "vitest";
import {
  buildOperationTelemetrySummary,
  computeAdvancedKpisFromSummaries,
  type OperationTelemetrySummaryRow,
} from "../lib/telemetry-summary";
import { filterRowsByGlobalParams, parseGlobalFilters } from "../lib/filters";
import { computeJsonDiff } from "../lib/audit-diff";

describe("Phase 3: telemetry-summary engine", () => {
  it("builds a summary row and aggregates AdvancedKpiSummary without raw telemetry", () => {
    const summary = buildOperationTelemetrySummary({
      operationId: 501,
      points: [
        {
          ts: "2026-11-20T08:00:00",
          channels: {
            "Line Actual Vel": 12.0,
            "Feed Actual Vel": 1.2,
            "Main 1 Motor Temp": 54.5,
            "Main 1 Actual Torque": 42.0,
            "Line Length A1": 6000,
            "Line Length A2": 6000,
          },
        },
        {
          ts: "2026-11-20T08:01:00",
          channels: {
            "Line Actual Vel": 12.2,
            "Feed Actual Vel": 1.2,
            "Main 1 Motor Temp": 58.0,
            "Main 1 Actual Torque": 48.0,
            "Line Length A1": 5940,
            "Line Length A2": 6060,
          },
        },
      ],
      steps: [
        {
          step_no: 1,
          feed_pos_mm: 500,
          feed_vel_mm_min: 1.2,
          line_vel_m_s: 12.0,
          for_length_m: 100,
          back_length_m: 80,
          a1_tension_n: 200,
          a2_tension_n: 200,
        },
      ],
      startA1M: 6000,
      startA2M: 6000,
    });

    expect(summary.operation_id).toBe(501);
    expect(summary.telemetry_points_count).toBe(2);
    expect(summary.avg_line_speed_m_s).toBeCloseTo(12.1, 1);
    expect(summary.motor_peaks.find((m) => m.motor === "Main 1")?.maxTempC).toBe(58);

    const map = new Map<number, OperationTelemetrySummaryRow>([[501, summary]]);
    const agg = computeAdvancedKpisFromSummaries({
      ops: [
        {
          operation_id: 501,
          area_m2: 120,
          a1_length_m: 6000,
          a2_length_m: 6000,
          line_m: 60,
          hours: 4,
        },
      ],
      summaries: map,
      stops: [{ operation_id: 501, stop_no: 1, duration_min: 12, category: "Coolant / Water" }],
      adherenceTargetPct: 90,
    });

    expect(agg.opsAnalyzed).toBe(1);
    expect(agg.totalStops).toBe(1);
    expect(agg.topStopCategory).toBe("Coolant / Water");
    expect(agg.motorPeaks.find((m) => m.motor === "Main 1")?.maxTempC).toBe(58);
  });
});

describe("Phase 3: global URL filters", () => {
  it("filters rows by range, machine, and search query consistently", () => {
    const rows = [
      { id: 1, machine: "MWS-01", date: "2026-11-20T08:00:00", stone: "Galala" },
      { id: 2, machine: "MWS-02", date: "2026-11-19T08:00:00", stone: "Sunny" },
      { id: 3, machine: "MWS-01", date: "2026-10-01T08:00:00", stone: "Galala" },
    ];
    const filters = parseGlobalFilters({ range: "7d", machine: "MWS-01", q: "galala" });
    const { filtered } = filterRowsByGlobalParams(rows, filters, {
      getDate: (r) => r.date,
      getMachine: (r) => r.machine,
      getSearchText: (r) => r.stone,
    });
    expect(filtered.map((r) => r.id)).toEqual([1]);
  });
});

describe("Phase 3: audit JSON diff", () => {
  it("returns only added, removed, and changed keys while skipping unchanged fields", () => {
    const diffs = computeJsonDiff(
      { slab_factor: 52, company_name: "Maadi", legacy_key: "old" },
      { slab_factor: 53, company_name: "Maadi", currency: "EGP" }
    );
    expect(diffs).toEqual([
      { key: "currency", kind: "added", before: "—", after: "EGP" },
      { key: "legacy_key", kind: "removed", before: "old", after: "—" },
      { key: "slab_factor", kind: "changed", before: "52", after: "53" },
    ]);
  });
});
