export type GrooveCellState =
  | "empty"
  | "checked"
  | "worn_start"
  | "worn_line"
  | "checked_then_worn";

export interface GrooveSheetSetInfo {
  id: number;
  groove_set: number;
  status: string;
  current_uses: number;
  max_uses: number;
  worn_at_operation_id: number | null;
  worn_at: string | null;
  worn_by: string | null;
  notes: string | null;
}

export interface ParsedBlockEntry {
  stone_name: string;
  slabs: number | null;
}

const LOCKED_GROOVE_STATUSES = new Set(["worn", "regrooving", "retired"]);
export const OPERATOR_REOPEN_WINDOW_MS = 15 * 60 * 1000;
export const DEMO_GROOVE_SHEET_TAG = "[DEMO_GROOVE_SHEET]";
export const DEMO_DRUM_SERIAL = "DRUM-DEMO-TEST";

export interface DemoCutTemplate {
  offset: number;
  groove_set: number;
  blocks: ParsedBlockEntry[];
  markWornHere?: boolean;
}

const RAW_DEMO_CUTS: Array<{
  groove: number;
  blocks: ParsedBlockEntry[];
  markWornHere?: boolean;
}> = [
  { groove: 4, blocks: [{ stone_name: "S.E", slabs: 88 }] },
  { groove: 4, blocks: [{ stone_name: "Italian Carrara", slabs: 86 }] },
  { groove: 1, blocks: [{ stone_name: "S.E", slabs: 35 }, { stone_name: "S.E", slabs: 76 }] },
  { groove: 2, blocks: [{ stone_name: "Rubica Silver", slabs: 80 }] },
  { groove: 3, blocks: [{ stone_name: "Italian Carrara", slabs: 52 }, { stone_name: "Italian Carrara", slabs: 73 }] },
  { groove: 3, blocks: [{ stone_name: "Tundra Grey", slabs: 73 }, { stone_name: "Tundra Grey", slabs: 41 }], markWornHere: true },
  { groove: 6, blocks: [{ stone_name: "Spanish E", slabs: 55 }, { stone_name: "Spanish E", slabs: 27 }] },
  { groove: 1, blocks: [{ stone_name: "S.E", slabs: 88 }, { stone_name: "S.E", slabs: 24 }], markWornHere: true },
  { groove: 4, blocks: [{ stone_name: "Daino", slabs: 88 }, { stone_name: "S.E", slabs: 25 }] },
  { groove: 5, blocks: [{ stone_name: "S.E", slabs: 56 }, { stone_name: "Daino", slabs: 55 }] },
];

/**
 * Generates deterministic demo cut rows modeled on the factory paper sheet,
 * clamping groove numbers to the drum's actual `grooveCount`.
 */
export function buildDemoGrooveSheetRows(
  startOpId: number,
  grooveCount: number
): Array<{
  operation_id: number;
  groove_set: number;
  blocks: ParsedBlockEntry[];
  markWornHere: boolean;
}> {
  const safeCount = Math.max(1, Math.min(24, grooveCount));
  return RAW_DEMO_CUTS.map((item, idx) => ({
    operation_id: startOpId + idx,
    groove_set: ((item.groove - 1) % safeCount) + 1,
    blocks: item.blocks,
    markWornHere: Boolean(item.markWornHere),
  }));
}

/**
 * Parses operator shorthand inputs such as slabs `"88/24"` and stones `"Daino / S.E"`
 * into structured `operation_stones` payloads.
 */
export function parseQuickBlocks(
  slabsInput: string,
  stonesInput: string
): ParsedBlockEntry[] {
  const slabParts = slabsInput
    .split(/[/,+]+/)
    .map((s) => s.trim())
    .filter(Boolean)
    .map((s) => {
      const n = Number.parseInt(s, 10);
      return Number.isFinite(n) && n > 0 ? n : null;
    });

  const stoneParts = stonesInput
    .split(/[/,+]+/)
    .map((s) => s.trim())
    .filter(Boolean);

  const count = Math.max(slabParts.length, stoneParts.length);
  if (count === 0) return [];

  const entries: ParsedBlockEntry[] = [];
  for (let i = 0; i < count; i += 1) {
    const stoneName =
      stoneParts[i] ??
      (stoneParts.length === 1 ? stoneParts[0] : stoneParts[stoneParts.length - 1]) ??
      "Unspecified";
    const slabs = slabParts[i] ?? null;
    entries.push({ stone_name: stoneName, slabs });
  }
  return entries;
}

/**
 * Formats an operation's `operation_stones` rows into concise paper-sheet display labels
 * (e.g., slabs `"88 / 24"`, stones `"Daino / S.E"`).
 */
export function formatOperationSlabsAndStones(
  stoneRows: Array<{ stone_name: string; slabs: number | null }>
): { slabsLabel: string; stonesLabel: string } {
  if (!stoneRows || stoneRows.length === 0) {
    return { slabsLabel: "—", stonesLabel: "—" };
  }

  const slabValues = stoneRows
    .map((r) => r.slabs)
    .filter((v): v is number => v !== null && v !== undefined && Number.isFinite(v));

  const distinctStones: string[] = [];
  for (const row of stoneRows) {
    const name = row.stone_name?.trim();
    if (!name) continue;
    if (!distinctStones.includes(name)) {
      distinctStones.push(name);
    }
  }

  return {
    slabsLabel: slabValues.length > 0 ? slabValues.join(" / ") : "—",
    stonesLabel: distinctStones.length > 0 ? distinctStones.join(" / ") : "—",
  };
}

/**
 * Returns true if the groove set is locked (worn / regrooving / retired) at or before
 * the given operation ID.
 */
export function isGrooveColumnLockedAtRow(
  operationId: number,
  grooveSetInfo: GrooveSheetSetInfo
): boolean {
  if (!LOCKED_GROOVE_STATUSES.has(grooveSetInfo.status)) {
    return false;
  }
  if (grooveSetInfo.worn_at_operation_id === null) {
    return true;
  }
  return operationId >= grooveSetInfo.worn_at_operation_id;
}

/**
 * Computes the visual state of a single `(operationId, grooveSet)` cell on the operator sheet:
 * - `"checked"`: groove used on this cut (active, or before the worn cutoff)
 * - `"worn_start"`: first row where the blue vertical marker begins
 * - `"checked_then_worn"`: groove was used on this cut AND failed/marked worn at this cut
 * - `"worn_line"`: continuous vertical blue bar extending downward from a prior worn cut
 * - `"empty"`: available empty cell
 */
export function computeGrooveCellState(params: {
  operationId: number;
  opGrooveSet: number | null;
  grooveSetInfo: GrooveSheetSetInfo;
}): GrooveCellState {
  const { operationId, opGrooveSet, grooveSetInfo } = params;
  const isChecked = opGrooveSet === grooveSetInfo.groove_set;
  const isLocked = LOCKED_GROOVE_STATUSES.has(grooveSetInfo.status);

  if (!isLocked) {
    return isChecked ? "checked" : "empty";
  }

  const wornOpId = grooveSetInfo.worn_at_operation_id;
  if (wornOpId === null) {
    return isChecked ? "checked_then_worn" : "worn_line";
  }

  if (operationId < wornOpId) {
    return isChecked ? "checked" : "empty";
  }

  if (operationId === wornOpId) {
    return isChecked ? "checked_then_worn" : "worn_start";
  }

  return "worn_line";
}

function parseTimestampMs(isoStr: string | null | undefined): number | null {
  if (!isoStr) return null;
  const trimmed = isoStr.trim();
  if (!trimmed) return null;
  // Support both ISO with timezone and naive Postgres timestamps (treat naive as UTC or local consistently)
  const normalized = trimmed.includes("T") ? trimmed : trimmed.replace(" ", "T");
  const hasTz = /(Z|[+-]\d{2}:?\d{2})$/i.test(normalized);
  const ms = Date.parse(hasTz ? normalized : `${normalized}Z`);
  return Number.isNaN(ms) ? null : ms;
}

/**
 * Determines whether the current user role is allowed to reopen a worn groove set:
 * - `admin` and `supervisor`: always allowed
 * - `operator`: allowed only within 15 minutes of `worn_at` (accidental-tap undo)
 * - all other roles: never allowed
 */
export function canReopenGrooveSet(
  role: string | null | undefined,
  wornAtIso: string | null | undefined,
  nowMs: number = Date.now()
): boolean {
  if (role === "admin" || role === "supervisor") {
    return true;
  }
  if (role !== "operator") {
    return false;
  }
  const wornMs = parseTimestampMs(wornAtIso);
  if (wornMs === null) {
    return false;
  }
  const elapsed = nowMs - wornMs;
  return elapsed >= -60_000 && elapsed <= OPERATOR_REOPEN_WINDOW_MS;
}
