import { describe, expect, it } from "vitest";
import {
  buildDemoGrooveSheetRows,
  canReopenGrooveSet,
  computeGrooveCapacity,
  computeGrooveCellState,
  evaluateFourRollerMatch,
  evaluateGrooveQcChecklist,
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

describe("DX3623J.50.5-22 engineering calculators", () => {
  it("computes 7 groove sets and 105 max slabs for 20 mm slabs on 3.1 mm / 736 grooves", () => {
    expect(
      computeGrooveCapacity({
        slotPitchMm: 3.1,
        totalGrooves: 736,
        targetSlabThicknessMm: 20,
        wireDiameterMm: 0.6,
      })
    ).toEqual({
      grooveStep: 7,
      wireSpacingMm: 21.7,
      maxWires: 105,
      maxSlabs: 105,
    });
  });

  it("computes 10 groove sets and 73 max slabs for 30 mm slabs on 3.1 mm / 736 grooves", () => {
    expect(
      computeGrooveCapacity({
        slotPitchMm: 3.1,
        totalGrooves: 736,
        targetSlabThicknessMm: 30,
        wireDiameterMm: 0.6,
      })
    ).toEqual({
      grooveStep: 10,
      wireSpacingMm: 31,
      maxWires: 73,
      maxSlabs: 73,
    });
  });

  it("validates 4-roller matched diameter tolerance (±0.02 mm => 0.04 mm spread)", () => {
    const ok = evaluateFourRollerMatch([320.0, 320.01, 319.99, 320.02]);
    expect(ok.withinSpec).toBe(true);
    expect(ok.spreadMm).toBe(0.03);

    const fail = evaluateFourRollerMatch([320.0, 320.05, 319.98, 320.01]);
    expect(fail.withinSpec).toBe(false);
    expect(fail.spreadMm).toBe(0.07);
  });

  it("validates DX3623J regroove QC checklist specs", () => {
    const pass = evaluateGrooveQcChecklist({
      grooveDepthMm: 1.2,
      slotPitchMm: 3.11,
      runoutMm: 0.03,
      balanceG25: true,
      taperContactPct: 85,
    });
    expect(pass.allPassed).toBe(true);
    expect(pass.warnings).toHaveLength(0);

    const fail = evaluateGrooveQcChecklist({
      grooveDepthMm: 1.25,
      slotPitchMm: 3.15,
      runoutMm: 0.06,
      balanceG25: false,
      taperContactPct: 70,
    });
    expect(fail.allPassed).toBe(false);
    expect(fail.warnings).toHaveLength(5);
  });
});
