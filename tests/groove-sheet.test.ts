import { describe, expect, it } from "vitest";
import {
  buildDemoGrooveSheetRows,
  canReopenGrooveSet,
  computeGrooveCellState,
  formatOperationSlabsAndStones,
  isGrooveColumnLockedAtRow,
  parseQuickBlocks,
  type GrooveSheetSetInfo,
} from "../lib/groove-sheet";

function makeSet(overrides: Partial<GrooveSheetSetInfo> = {}): GrooveSheetSetInfo {
  return {
    id: 1,
    groove_set: 3,
    status: "active",
    current_uses: 5,
    max_uses: 30,
    worn_at_operation_id: null,
    worn_at: null,
    worn_by: null,
    notes: null,
    ...overrides,
  };
}

describe("parseQuickBlocks", () => {
  it("splits paired multi-block slabs and stones with slash separator", () => {
    expect(parseQuickBlocks("88/24", "Daino / S.E")).toEqual([
      { stone_name: "Daino", slabs: 88 },
      { stone_name: "S.E", slabs: 24 },
    ]);
  });

  it("reuses a single stone name when multiple slab counts are entered", () => {
    expect(parseQuickBlocks("88/24", "S.E")).toEqual([
      { stone_name: "S.E", slabs: 88 },
      { stone_name: "S.E", slabs: 24 },
    ]);
  });

  it("parses a single block cleanly", () => {
    expect(parseQuickBlocks("90", "Italian Carrara")).toEqual([
      { stone_name: "Italian Carrara", slabs: 90 },
    ]);
  });

  it("keeps null slabs when slabs input is empty but stones are provided", () => {
    expect(parseQuickBlocks("", "Daino / S.E")).toEqual([
      { stone_name: "Daino", slabs: null },
      { stone_name: "S.E", slabs: null },
    ]);
  });

  it("returns empty array when both inputs are blank", () => {
    expect(parseQuickBlocks("  ", "  ")).toEqual([]);
  });
});

describe("formatOperationSlabsAndStones", () => {
  it("formats multi-block rows with slash separators", () => {
    expect(
      formatOperationSlabsAndStones([
        { stone_name: "Daino", slabs: 88 },
        { stone_name: "S.E", slabs: 24 },
      ])
    ).toEqual({
      slabsLabel: "88 / 24",
      stonesLabel: "Daino / S.E",
    });
  });

  it("deduplicates identical consecutive stone names while preserving each block slab count", () => {
    expect(
      formatOperationSlabsAndStones([
        { stone_name: "S.E", slabs: 77 },
        { stone_name: "S.E", slabs: 26 },
      ])
    ).toEqual({
      slabsLabel: "77 / 26",
      stonesLabel: "S.E",
    });
  });

  it("returns em-dash when no stones or slabs exist", () => {
    expect(formatOperationSlabsAndStones([])).toEqual({
      slabsLabel: "—",
      stonesLabel: "—",
    });
  });
});

describe("computeGrooveCellState & isGrooveColumnLockedAtRow", () => {
  it("marks active groove cells as checked or empty", () => {
    const active = makeSet({ groove_set: 2, status: "active" });
    expect(
      computeGrooveCellState({ operationId: 120, opGrooveSet: 2, grooveSetInfo: active })
    ).toBe("checked");
    expect(
      computeGrooveCellState({ operationId: 120, opGrooveSet: 4, grooveSetInfo: active })
    ).toBe("empty");
    expect(isGrooveColumnLockedAtRow(120, active)).toBe(false);
  });

  it("draws worn_start at worn_at_operation_id and worn_line on all subsequent rows", () => {
    const worn = makeSet({
      groove_set: 3,
      status: "worn",
      worn_at_operation_id: 126,
    });

    expect(
      computeGrooveCellState({ operationId: 125, opGrooveSet: 3, grooveSetInfo: worn })
    ).toBe("checked");
    expect(
      computeGrooveCellState({ operationId: 125, opGrooveSet: 1, grooveSetInfo: worn })
    ).toBe("empty");
    expect(isGrooveColumnLockedAtRow(125, worn)).toBe(false);

    expect(
      computeGrooveCellState({ operationId: 126, opGrooveSet: 6, grooveSetInfo: worn })
    ).toBe("worn_start");
    expect(
      computeGrooveCellState({ operationId: 126, opGrooveSet: 3, grooveSetInfo: worn })
    ).toBe("checked_then_worn");
    expect(isGrooveColumnLockedAtRow(126, worn)).toBe(true);

    expect(
      computeGrooveCellState({ operationId: 127, opGrooveSet: 1, grooveSetInfo: worn })
    ).toBe("worn_line");
    expect(isGrooveColumnLockedAtRow(127, worn)).toBe(true);
  });

  it("renders worn_line across all visible rows when worn_at_operation_id is earlier than visible window", () => {
    const wornEarlier = makeSet({
      groove_set: 1,
      status: "worn",
      worn_at_operation_id: 95,
    });
    expect(
      computeGrooveCellState({ operationId: 117, opGrooveSet: 4, grooveSetInfo: wornEarlier })
    ).toBe("worn_line");
    expect(isGrooveColumnLockedAtRow(117, wornEarlier)).toBe(true);
  });

  it("renders worn_line across all rows when worn_at_operation_id is null", () => {
    const wornNoOp = makeSet({
      groove_set: 6,
      status: "worn",
      worn_at_operation_id: null,
    });
    expect(
      computeGrooveCellState({ operationId: 117, opGrooveSet: 4, grooveSetInfo: wornNoOp })
    ).toBe("worn_line");
    expect(isGrooveColumnLockedAtRow(117, wornNoOp)).toBe(true);
  });

  it("treats regrooving and retired grooves as locked", () => {
    const retired = makeSet({ groove_set: 4, status: "retired", worn_at_operation_id: null });
    expect(isGrooveColumnLockedAtRow(130, retired)).toBe(true);
    expect(
      computeGrooveCellState({ operationId: 130, opGrooveSet: 1, grooveSetInfo: retired })
    ).toBe("worn_line");
  });
});

describe("canReopenGrooveSet", () => {
  const nowMs = Date.parse("2026-12-05T12:20:00Z");

  it("always allows admin and supervisor regardless of age", () => {
    expect(canReopenGrooveSet("admin", "2026-12-01T08:00:00Z", nowMs)).toBe(true);
    expect(canReopenGrooveSet("supervisor", "2026-12-01T08:00:00Z", nowMs)).toBe(true);
    expect(canReopenGrooveSet("supervisor", null, nowMs)).toBe(true);
  });

  it("allows operator within 15 minutes of worn_at and denies after 15 minutes", () => {
    expect(canReopenGrooveSet("operator", "2026-12-05T12:15:00Z", nowMs)).toBe(true);
    expect(canReopenGrooveSet("operator", "2026-12-05T12:04:00Z", nowMs)).toBe(false);
    expect(canReopenGrooveSet("operator", null, nowMs)).toBe(false);
  });

  it("denies viewer and accountant", () => {
    expect(canReopenGrooveSet("viewer", "2026-12-05T12:19:00Z", nowMs)).toBe(false);
    expect(canReopenGrooveSet("accountant", "2026-12-05T12:19:00Z", nowMs)).toBe(false);
  });
});

describe("buildDemoGrooveSheetRows", () => {
  it("builds 10 sequential demo cuts with clamped groove numbers and worn markers", () => {
    const rows = buildDemoGrooveSheetRows(117, 7);
    expect(rows).toHaveLength(10);
    expect(rows[0].operation_id).toBe(117);
    expect(rows[9].operation_id).toBe(126);
    expect(rows.every((r) => r.groove_set >= 1 && r.groove_set <= 7)).toBe(true);
    expect(rows.filter((r) => r.markWornHere)).toHaveLength(2);
  });

  it("clamps groove_set when drum has fewer grooves", () => {
    const rows = buildDemoGrooveSheetRows(200, 3);
    expect(rows.every((r) => r.groove_set >= 1 && r.groove_set <= 3)).toBe(true);
  });
});
