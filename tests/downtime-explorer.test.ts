import { describe, expect, it } from "vitest";
import {
  DEFAULT_DOWNTIME_FILTERS,
  filterAndSortDowntime,
  groupDowntimeItems,
  isCategoryUnclassified,
  type DowntimeExplorerItem,
} from "../lib/downtime-explorer";

const SAMPLE_ITEMS: DowntimeExplorerItem[] = [
  {
    key: "in_op-105-1",
    kind: "in_op",
    operationId: 105,
    prevOperationId: null,
    stopNo: 1,
    durationMin: 45,
    durationH: 0.75,
    category: "Unclassified",
    reason: null,
    isUnclassified: true,
    timestampIso: "2026-12-06T10:15:00",
    stoppedAt: "10:15:00",
    resumedAt: "11:00:00",
    feedPosMm: 420,
    source: "telemetry",
    machineCode: "MW-01",
    wireSerial: "W-01",
    isOverlap: false,
    gapClass: null,
    rawGapH: null,
    weekendExcludedH: 0,
  },
  {
    key: "inter_op-104",
    kind: "inter_op",
    operationId: 104,
    prevOperationId: 103,
    stopNo: null,
    durationMin: 180,
    durationH: 3.0,
    category: "Block Setup",
    reason: "Crane changeover",
    isUnclassified: false,
    timestampIso: "2026-11-28T09:00:00",
    stoppedAt: "2026-11-28 06:00",
    resumedAt: "2026-11-28 09:00",
    feedPosMm: null,
    source: null,
    machineCode: "MW-02",
    wireSerial: "W-02",
    isOverlap: false,
    gapClass: "downtime",
    rawGapH: 3.0,
    weekendExcludedH: 0,
  },
];

describe("downtime-explorer", () => {
  it("detects unclassified categories and filters/sorts correctly", () => {
    expect(isCategoryUnclassified("Unclassified")).toBe(true);
    expect(isCategoryUnclassified("")).toBe(true);
    expect(isCategoryUnclassified("Wire Break / Splice")).toBe(false);

    expect(
      filterAndSortDowntime(SAMPLE_ITEMS, {
        ...DEFAULT_DOWNTIME_FILTERS,
        unclassifiedOnly: true,
      }).map((i) => i.key)
    ).toEqual(["in_op-105-1"]);

    expect(
      filterAndSortDowntime(SAMPLE_ITEMS, {
        ...DEFAULT_DOWNTIME_FILTERS,
        sort: "longest_desc",
      }).map((i) => i.key)
    ).toEqual(["inter_op-104", "in_op-105-1"]);

    expect(
      filterAndSortDowntime(SAMPLE_ITEMS, {
        ...DEFAULT_DOWNTIME_FILTERS,
        sort: "unclassified_first",
      }).map((i) => i.key)
    ).toEqual(["in_op-105-1", "inter_op-104"]);
  });

  it("groups by triage, machine, and month", () => {
    const byTriage = groupDowntimeItems(SAMPLE_ITEMS, "triage", {
      unclassified: "Unclassified",
      classified: "Classified",
      unspecifiedMachine: "Unspecified",
      unspecifiedMonth: "Unknown",
      translateCategory: (c) => c,
    });
    expect(byTriage.map((g) => g.key)).toEqual(["unclassified", "classified"]);

    const byMonth = groupDowntimeItems(SAMPLE_ITEMS, "month", {
      unclassified: "Unclassified",
      classified: "Classified",
      unspecifiedMachine: "Unspecified",
      unspecifiedMonth: "Unknown",
      translateCategory: (c) => c,
    });
    expect(byMonth.map((g) => g.key)).toEqual(["2026-12", "2026-11"]);

    const byMachine = groupDowntimeItems(SAMPLE_ITEMS, "machine", {
      unclassified: "Unclassified",
      classified: "Classified",
      unspecifiedMachine: "Unspecified",
      unspecifiedMonth: "Unknown",
      translateCategory: (c) => c,
    });
    expect(byMachine.map((g) => g.label)).toEqual(["MW-02", "MW-01"]);
  });
});
