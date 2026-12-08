import { describe, expect, it } from "vitest";
import type { OperationKpiRow } from "../lib/kpi";
import {
  buildOperationsExportUrl,
  computeComparisonHighlights,
  computeOperationBenchmark,
  DEFAULT_EXPLORER_FILTERS,
  filterAndSortOperations,
  groupExplorerOperations,
  summarizeExplorerOperations,
} from "../lib/operations-explorer";

function makeOp(overrides: Partial<OperationKpiRow> = {}): OperationKpiRow {
  return {
    a1_length_m: null,
    a2_length_m: null,
    area_m2: 100,
    batch_id: null,
    block_nos: "B-101",
    calc_time_min: null,
    cutting_direction: "forward",
    downtime_before_h: 1.5,
    ended_at: "2026-12-02T14:00:00",
    groove_set: 4,
    groove_set_id: null,
    groove_use_no: 2,
    hours: 20,
    line_m: 150,
    line_per_m2: 1.5,
    loops_diff: null,
    machine_code: "MW-01",
    next_power_before: null,
    open_checks: 0,
    open_errors: 0,
    open_infos: 0,
    operation_id: 100,
    operator_end: "Ahmed",
    operator_start: "Ahmed",
    power_before: null,
    power_meter_reset: false,
    power_per_m2_kwh: 12.5,
    power_used_kwh: 1250,
    prev_ended_at: null,
    prev_operation_id: null,
    rate_m2_h: 5.0,
    raw_gap_before_h: null,
    roller_drum_id: null,
    slabs: 45,
    started_at: "2026-12-01T18:00:00",
    status: "completed",
    stone_names: "Volax",
    wire_serial: "W-01",
    ...overrides,
  } as OperationKpiRow;
}

const SAMPLE_OPS: OperationKpiRow[] = [
  makeOp({
    operation_id: 104,
    status: "running",
    stone_names: "Volax",
    block_nos: "B-104",
    wire_serial: "W-01",
    operator_start: "Hassan",
    groove_set: 5,
    area_m2: 120,
    hours: 20,
    rate_m2_h: 6.0,
    line_m: 144,
    line_per_m2: 1.2,
    downtime_before_h: 0.5,
    open_errors: 1,
    open_checks: 2,
    started_at: "2026-12-07T08:00:00",
  }),
  makeOp({
    operation_id: 103,
    status: "completed",
    stone_names: "Volax, Sunny",
    block_nos: "B-103",
    wire_serial: "W-01",
    operator_start: "Ahmed",
    groove_set: 4,
    area_m2: 80,
    hours: 20,
    rate_m2_h: 4.0,
    line_m: 160,
    line_per_m2: 2.0,
    downtime_before_h: 2.0,
    started_at: "2026-12-04T08:00:00",
  }),
  makeOp({
    operation_id: 102,
    status: "aborted",
    stone_names: "Sunny",
    block_nos: "B-102",
    wire_serial: "W-02",
    operator_start: "Omar",
    groove_set: 4,
    area_m2: 50,
    hours: 25,
    rate_m2_h: 2.0,
    line_m: 125,
    line_per_m2: 2.5,
    downtime_before_h: 4.0,
    started_at: "2026-11-15T08:00:00",
  }),
  makeOp({
    operation_id: 101,
    status: "completed",
    stone_names: null,
    block_nos: null,
    wire_serial: null,
    operator_start: null,
    groove_set: null,
    area_m2: null,
    hours: null,
    rate_m2_h: null,
    line_m: null,
    line_per_m2: null,
    downtime_before_h: null,
    started_at: null,
  }),
];

describe("filterAndSortOperations", () => {
  it("filters by free-text query across op id, wire, stone, block, and operator", () => {
    const byId = filterAndSortOperations(SAMPLE_OPS, {
      ...DEFAULT_EXPLORER_FILTERS,
      q: "#103",
    });
    expect(byId.map((o) => o.operation_id)).toEqual([103]);

    const byStone = filterAndSortOperations(SAMPLE_OPS, {
      ...DEFAULT_EXPLORER_FILTERS,
      q: "sunny",
    });
    expect(byStone.map((o) => o.operation_id)).toEqual([103, 102]);
  });

  it("filters by status, issuesOnly, stone (case-insensitive multi-stone), wire, groove, and operator shift map", () => {
    expect(
      filterAndSortOperations(SAMPLE_OPS, {
        ...DEFAULT_EXPLORER_FILTERS,
        status: "running",
      }).map((o) => o.operation_id)
    ).toEqual([104]);

    expect(
      filterAndSortOperations(SAMPLE_OPS, {
        ...DEFAULT_EXPLORER_FILTERS,
        issuesOnly: true,
      }).map((o) => o.operation_id)
    ).toEqual([104]);

    expect(
      filterAndSortOperations(SAMPLE_OPS, {
        ...DEFAULT_EXPLORER_FILTERS,
        stone: "volax",
      }).map((o) => o.operation_id)
    ).toEqual([104, 103]);

    expect(
      filterAndSortOperations(SAMPLE_OPS, {
        ...DEFAULT_EXPLORER_FILTERS,
        wire: "W-02",
        groove: "4",
      }).map((o) => o.operation_id)
    ).toEqual([102]);

    const shiftMap = { 102: ["Kareem"] };
    expect(
      filterAndSortOperations(
        SAMPLE_OPS,
        {
          ...DEFAULT_EXPLORER_FILTERS,
          operator: "kareem",
        },
        shiftMap
      ).map((o) => o.operation_id)
    ).toEqual([102]);
  });

  it("sorts cleanly even when numeric or date fields are null", () => {
    expect(
      filterAndSortOperations(SAMPLE_OPS, {
        ...DEFAULT_EXPLORER_FILTERS,
        sort: "rate_desc",
      }).map((o) => o.operation_id)
    ).toEqual([104, 103, 102, 101]);

    expect(
      filterAndSortOperations(SAMPLE_OPS, {
        ...DEFAULT_EXPLORER_FILTERS,
        sort: "wire_eff_asc",
      }).map((o) => o.operation_id)
    ).toEqual([104, 103, 102, 101]);

    expect(
      filterAndSortOperations(SAMPLE_OPS, {
        ...DEFAULT_EXPLORER_FILTERS,
        sort: "started_asc",
      }).map((o) => o.operation_id)
    ).toEqual([102, 103, 104, 101]);
  });
});

describe("summarizeExplorerOperations", () => {
  it("computes totals, weighted averages, and status counts safely", () => {
    const summary = summarizeExplorerOperations(SAMPLE_OPS);
    expect(summary.count).toBe(4);
    expect(summary.totalAreaM2).toBeCloseTo(250, 2);
    expect(summary.totalHours).toBeCloseTo(65, 2);
    expect(summary.weightedRateM2H).toBeCloseTo(250 / 65, 3);
    expect(summary.weightedWirePerM2).toBeCloseTo((144 + 160 + 125) / 250, 3);
    expect(summary.runningCount).toBe(1);
    expect(summary.completedCount).toBe(2);
    expect(summary.abortedCount).toBe(1);
    expect(summary.openIssuesCount).toBe(1);
  });

  it("returns null weighted averages when empty", () => {
    const summary = summarizeExplorerOperations([]);
    expect(summary.count).toBe(0);
    expect(summary.weightedRateM2H).toBeNull();
    expect(summary.weightedWirePerM2).toBeNull();
  });
});

describe("groupExplorerOperations", () => {
  it("groups by stone, wire, and month and puts nulls under unspecifiedLabel", () => {
    const byStone = groupExplorerOperations(SAMPLE_OPS, "stone", "Unspecified");
    expect(byStone.map((g) => g.label)).toContain("Volax");
    expect(byStone.map((g) => g.label)).toContain("Unspecified");
    const volaxGroup = byStone.find((g) => g.label === "Volax");
    expect(volaxGroup?.operations.map((o) => o.operation_id)).toEqual([104, 103]);

    const byWire = groupExplorerOperations(SAMPLE_OPS, "wire", "Unspecified");
    expect(byWire.find((g) => g.label === "W-01")?.operations).toHaveLength(2);
    expect(byWire.find((g) => g.label === "Unspecified")?.operations).toHaveLength(1);

    const byMonth = groupExplorerOperations(SAMPLE_OPS, "month", "Unspecified");
    expect(byMonth.map((g) => g.key)).toEqual(["2026-12", "2026-11", "__unspecified__"]);
  });
});

describe("computeOperationBenchmark", () => {
  it("computes rate and wire efficiency deltas against same stone and same wire peers", () => {
    const bench = computeOperationBenchmark(SAMPLE_OPS[0], SAMPLE_OPS);
    // Op 104: primary stone Volax -> peers 104 (rate 6, m/m2 1.2) and 103 (rate 4, m/m2 2.0) => avg rate 5.0, avg wire 1.6
    expect(bench.stoneLabel).toBe("Volax");
    expect(bench.stoneSampleCount).toBe(2);
    expect(bench.stoneAvgRate).toBeCloseTo(5.0, 2);
    expect(bench.rateDeltaVsStonePct).toBeCloseTo(20, 1);
    expect(bench.wireDeltaVsStonePct).toBeCloseTo(-25, 1);
    expect(bench.wireLabel).toBe("W-01");
    expect(bench.wireSampleCount).toBe(2);
    expect(bench.wireAvgRate).toBeCloseTo(5.0, 2);
  });

  it("handles null fields without NaN or division by zero", () => {
    const bench = computeOperationBenchmark(SAMPLE_OPS[3], SAMPLE_OPS);
    expect(bench.stoneAvgRate).toBeNull();
    expect(bench.rateDeltaVsStonePct).toBeNull();
    expect(bench.wireAvgRate).toBeNull();
  });
});

describe("computeComparisonHighlights", () => {
  it("identifies best rate, lowest wire/m2, highest area, and lowest downtime", () => {
    const highlights = computeComparisonHighlights([SAMPLE_OPS[0], SAMPLE_OPS[1], SAMPLE_OPS[2]]);
    expect(highlights.bestRateOpId).toBe(104);
    expect(highlights.bestWireEffOpId).toBe(104);
    expect(highlights.highestAreaOpId).toBe(104);
    expect(highlights.lowestDowntimeOpId).toBe(104);
  });
});

describe("buildOperationsExportUrl", () => {
  it("encodes active filters into /api/export?dataset=operations", () => {
    const url = buildOperationsExportUrl({
      ...DEFAULT_EXPLORER_FILTERS,
      stone: "Volax",
      wire: "W-01",
      status: "completed",
    });
    expect(url).toContain("/api/export?");
    expect(url).toContain("dataset=operations");
    expect(url).toContain("stone=Volax");
    expect(url).toContain("wire=W-01");
    expect(url).toContain("status=completed");
  });
});
