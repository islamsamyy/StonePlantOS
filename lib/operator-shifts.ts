export interface WorkShiftConfig {
  code: string;
  name: string;
  start_time: string; // HH:MM or HH:MM:SS
  end_time: string; // HH:MM or HH:MM:SS
  sort_order: number;
  is_active: boolean;
}

export interface OperatorDirectoryRow {
  id?: number;
  name: string;
  default_shift_code?: string | null;
  employee_code?: string | null;
  phone?: string | null;
  is_active?: boolean;
  notes?: string | null;
}

export interface OperationOperatorShiftRow {
  id: number;
  operation_id: number;
  operator_id?: number | null;
  operator_name: string;
  shift_code: string | null;
  started_at: string;
  ended_at: string | null;
  hours_worked: number | null;
  power_reading_start?: number | null;
  power_reading_end?: number | null;
  wire_a1_end_m?: number | null;
  wire_a2_end_m?: number | null;
  cut_depth_mm?: number | null;
  machine_condition?: string | null;
  stone_condition?: string | null;
  handover_notes?: string | null;
  source?: string;
}

export const DEFAULT_WORK_SHIFTS: WorkShiftConfig[] = [
  {
    code: "day",
    name: "Day Shift (صباحي)",
    start_time: "08:00:00",
    end_time: "20:00:00",
    sort_order: 1,
    is_active: true,
  },
  {
    code: "night",
    name: "Night Shift (مسائي)",
    start_time: "20:00:00",
    end_time: "08:00:00",
    sort_order: 2,
    is_active: true,
  },
];

export const MACHINE_CONDITION_OPTIONS = [
  "Normal (طبيعية)",
  "Minor Vibration / Check (اهتزاز بسيط)",
  "Wire / Tension Adjusted (تعديل سلك / شد)",
  "Coolant / Water Issue (مشكلة مياه / تبريد)",
  "Needs Maintenance (تحتاج صيانة)",
  "Stopped / Fault (متوقفة / عطل)",
] as const;

export const STONE_CONDITION_OPTIONS = [
  "Good / Stable (ممتاز / مستقر)",
  "Hairline Crack / Vein (شرخ بسيط / عرق)",
  "Hard Block / Slow Feed (حجر صلب / تغذية بطيئة)",
  "Re-clamped / Adjusted (إعادة تثبيت)",
  "Cut Completed (تم القطع بالكامل)",
] as const;

const MINUTE_MS = 60 * 1000;
const HOUR_MS = 60 * MINUTE_MS;
const DAY_MS = 24 * HOUR_MS;

export function parseNaiveWallClockMs(isoStr: string | null | undefined): number | null {
  if (!isoStr) return null;
  const normalized = isoStr.trim().replace(" ", "T");
  if (!normalized) return null;
  const bare = normalized.replace(/(Z|[+-]\d{2}:?\d{2})$/i, "");
  const ms = Date.parse(`${bare}Z`);
  return Number.isNaN(ms) ? null : ms;
}

export function formatNaiveIso(ms: number): string {
  return new Date(ms).toISOString().slice(0, 19);
}

export function parseTimeToMinutes(timeStr: string | null | undefined): number | null {
  if (!timeStr) return null;
  const match = timeStr.trim().match(/^(\d{1,2}):(\d{2})(?::(\d{2}))?$/);
  if (!match) return null;
  const h = Number(match[1]);
  const m = Number(match[2]);
  if (h < 0 || h > 23 || m < 0 || m > 59) return null;
  return h * 60 + m;
}

export function formatShiftTimeShort(timeStr: string | null | undefined): string {
  if (!timeStr) return "—";
  const match = timeStr.trim().match(/^(\d{1,2}):(\d{2})/);
  if (!match) return timeStr;
  return `${match[1].padStart(2, "0")}:${match[2]}`;
}

export function getActiveShifts(shifts?: WorkShiftConfig[] | null): WorkShiftConfig[] {
  const active = (shifts ?? []).filter((s) => s.is_active !== false);
  if (active.length === 0) return DEFAULT_WORK_SHIFTS;
  return [...active].sort((a, b) => a.sort_order - b.sort_order);
}

/**
 * Determines which fixed shift a timestamp falls into based on wall-clock time-of-day.
 */
export function detectShiftForTimestamp(
  isoStr: string | null | undefined,
  shifts?: WorkShiftConfig[] | null
): WorkShiftConfig {
  const active = getActiveShifts(shifts);
  const ms = parseNaiveWallClockMs(isoStr);
  if (ms === null) return active[0];

  const dt = new Date(ms);
  const minuteOfDay = dt.getUTCHours() * 60 + dt.getUTCMinutes();

  for (const shift of active) {
    const startMin = parseTimeToMinutes(shift.start_time);
    const endMin = parseTimeToMinutes(shift.end_time);
    if (startMin === null || endMin === null) continue;

    if (startMin < endMin) {
      if (minuteOfDay >= startMin && minuteOfDay < endMin) {
        return shift;
      }
    } else if (startMin > endMin) {
      // Overnight shift (e.g. 20:00 -> 08:00)
      if (minuteOfDay >= startMin || minuteOfDay < endMin) {
        return shift;
      }
    } else {
      return shift;
    }
  }

  return active[0];
}

export interface ShiftSlice {
  index: number;
  shiftCode: string;
  shiftName: string;
  startedAt: string;
  endedAt: string;
  hours: number;
}

/**
 * Splits an operation time window [startedAtIso, endedAtIso] along fixed shift
 * boundaries (e.g. 08:00 and 20:00), returning each shift slice with exact hours.
 */
export function sliceOperationByShifts(
  startedAtIso: string | null | undefined,
  endedAtIso: string | null | undefined,
  shifts?: WorkShiftConfig[] | null
): ShiftSlice[] {
  const startMs = parseNaiveWallClockMs(startedAtIso);
  const endMs = parseNaiveWallClockMs(endedAtIso);
  if (startMs === null || endMs === null || endMs <= startMs) {
    return [];
  }

  const active = getActiveShifts(shifts);
  const boundaryMinutes = Array.from(
    new Set(
      active
        .flatMap((s) => [parseTimeToMinutes(s.start_time), parseTimeToMinutes(s.end_time)])
        .filter((m): m is number => m !== null)
    )
  ).sort((a, b) => a - b);

  if (boundaryMinutes.length === 0) {
    const hours = Math.round(((endMs - startMs) / HOUR_MS) * 100) / 100;
    return [
      {
        index: 0,
        shiftCode: active[0].code,
        shiftName: active[0].name,
        startedAt: formatNaiveIso(startMs),
        endedAt: formatNaiveIso(endMs),
        hours,
      },
    ];
  }

  const slices: ShiftSlice[] = [];
  let cursorMs = startMs;
  let guard = 0;

  while (cursorMs < endMs && guard < 200) {
    guard += 1;
    const cursorDate = new Date(cursorMs);
    const dayStartUtc = Date.UTC(
      cursorDate.getUTCFullYear(),
      cursorDate.getUTCMonth(),
      cursorDate.getUTCDate(),
      0,
      0,
      0,
      0
    );

    // Find earliest shift boundary strictly greater than cursorMs
    let nextBoundaryMs = endMs;
    let found = false;
    for (const bm of boundaryMinutes) {
      const candidate = dayStartUtc + bm * MINUTE_MS;
      if (candidate > cursorMs) {
        nextBoundaryMs = Math.min(candidate, endMs);
        found = true;
        break;
      }
    }
    if (!found) {
      // Wrap to first boundary of next day
      const tomorrowCandidate = dayStartUtc + DAY_MS + boundaryMinutes[0] * MINUTE_MS;
      nextBoundaryMs = Math.min(tomorrowCandidate, endMs);
    }

    if (nextBoundaryMs <= cursorMs) {
      break;
    }

    const shift = detectShiftForTimestamp(formatNaiveIso(cursorMs), active);
    const hours = Math.round(((nextBoundaryMs - cursorMs) / HOUR_MS) * 100) / 100;
    if (hours > 0) {
      slices.push({
        index: slices.length,
        shiftCode: shift.code,
        shiftName: shift.name,
        startedAt: formatNaiveIso(cursorMs),
        endedAt: formatNaiveIso(nextBoundaryMs),
        hours,
      });
    }

    cursorMs = nextBoundaryMs;
  }

  return slices;
}

export interface OperatorShiftSegment {
  id?: number;
  operatorName: string;
  shiftCode: string;
  shiftName: string;
  startedAt: string;
  endedAt: string | null;
  hours: number;
  isActive?: boolean;
  isPlaceholder?: boolean;
  powerReadingStart?: number | null;
  powerReadingEnd?: number | null;
  wireA1EndM?: number | null;
  wireA2EndM?: number | null;
  cutDepthMm?: number | null;
  machineCondition?: string | null;
  stoneCondition?: string | null;
  handoverNotes?: string | null;
}

export interface OperatorHoursSummary {
  operatorName: string;
  totalHours: number;
  shiftCount: number;
  pctOfTotal: number;
  hasActiveShift: boolean;
  isPlaceholder: boolean;
  shiftCodes: string[];
}

export interface OperationOperatorBreakdown {
  mode: "logged" | "estimated" | "empty";
  totalHours: number;
  shiftCount: number;
  operators: OperatorHoursSummary[];
  segments: OperatorShiftSegment[];
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

/**
 * Computes the complete per-operator hours breakdown for a single operation.
 *
 * 1. If explicit rows exist in `operation_operator_shifts`, those logged shifts
 *    are the authoritative source of truth (summing hours across multiple shifts
 *    worked by the same operator, e.g. Shift 1 + Shift 3).
 * 2. Otherwise, falls back to slicing `[startedAt, endedAt]` along fixed shift
 *    boundaries (default 08:00 / 20:00) and attributing slices using
 *    `operatorStart` and `operatorEnd` so legacy/unlogged operations still show
 *    realistic per-operator hours immediately.
 */
export function computeOperationOperatorBreakdown(input: {
  startedAt: string | null | undefined;
  endedAt: string | null | undefined;
  operatorStart: string | null | undefined;
  operatorEnd: string | null | undefined;
  shiftLogs?: OperationOperatorShiftRow[] | null;
  workShifts?: WorkShiftConfig[] | null;
  operators?: OperatorDirectoryRow[] | null;
}): OperationOperatorBreakdown {
  const activeShifts = getActiveShifts(input.workShifts);
  const shiftNameByCode = new Map(activeShifts.map((s) => [s.code, s.name]));
  const logs = (input.shiftLogs ?? []).slice().sort((a, b) => {
    const aMs = parseNaiveWallClockMs(a.started_at) ?? 0;
    const bMs = parseNaiveWallClockMs(b.started_at) ?? 0;
    return aMs - bMs;
  });

  // 1. Authoritative mode: explicit logged shifts exist
  if (logs.length > 0) {
    const segments: OperatorShiftSegment[] = logs.map((row) => {
      const detectedShift = row.shift_code
        ? activeShifts.find((s) => s.code === row.shift_code) ??
          detectShiftForTimestamp(row.started_at, activeShifts)
        : detectShiftForTimestamp(row.started_at, activeShifts);

      let hours = 0;
      if (row.hours_worked !== null && row.hours_worked !== undefined && Number.isFinite(row.hours_worked)) {
        hours = Math.max(0, Number(row.hours_worked));
      } else if (row.ended_at) {
        const sMs = parseNaiveWallClockMs(row.started_at);
        const eMs = parseNaiveWallClockMs(row.ended_at);
        if (sMs !== null && eMs !== null && eMs > sMs) {
          hours = round2((eMs - sMs) / HOUR_MS);
        }
      }

      return {
        id: row.id,
        operatorName: row.operator_name.trim() || "Unassigned",
        shiftCode: row.shift_code ?? detectedShift.code,
        shiftName:
          (row.shift_code ? shiftNameByCode.get(row.shift_code) : null) ??
          detectedShift.name,
        startedAt: row.started_at,
        endedAt: row.ended_at,
        hours: round2(hours),
        isActive: !row.ended_at,
        isPlaceholder: false,
        powerReadingStart: row.power_reading_start ?? null,
        powerReadingEnd: row.power_reading_end ?? null,
        wireA1EndM: row.wire_a1_end_m ?? null,
        wireA2EndM: row.wire_a2_end_m ?? null,
        cutDepthMm: row.cut_depth_mm ?? null,
        machineCondition: row.machine_condition ?? null,
        stoneCondition: row.stone_condition ?? null,
        handoverNotes: row.handover_notes ?? null,
      };
    });

    return summarizeBreakdown("logged", segments);
  }

  // 2. Fallback estimated mode: slice [startedAt, endedAt] across fixed shifts
  const slices = sliceOperationByShifts(input.startedAt, input.endedAt, activeShifts);
  if (slices.length === 0) {
    return {
      mode: "empty",
      totalHours: 0,
      shiftCount: 0,
      operators: [],
      segments: [],
    };
  }

  const opStart = input.operatorStart?.trim() || null;
  const opEnd = input.operatorEnd?.trim() || null;
  const startShiftCode = slices[0].shiftCode;

  // Optional lookup: if exactly one active operator is configured with default_shift_code
  const soleDefaultByShift = new Map<string, string>();
  if (input.operators && input.operators.length > 0) {
    const grouped = new Map<string, string[]>();
    for (const op of input.operators) {
      if (op.is_active === false || !op.default_shift_code) continue;
      const list = grouped.get(op.default_shift_code) ?? [];
      list.push(op.name.trim());
      grouped.set(op.default_shift_code, list);
    }
    for (const [code, names] of grouped.entries()) {
      if (names.length === 1) {
        soleDefaultByShift.set(code, names[0]);
      }
    }
  }

  const segments: OperatorShiftSegment[] = slices.map((slice, idx) => {
    let operatorName: string | null = null;
    let isPlaceholder = false;

    if (slices.length === 1) {
      operatorName = opStart || opEnd || soleDefaultByShift.get(slice.shiftCode) || null;
    } else if (idx === 0 && opStart) {
      operatorName = opStart;
    } else if (idx === slices.length - 1 && opEnd) {
      operatorName = opEnd;
    } else if (slice.shiftCode === startShiftCode && opStart) {
      // Same shift slot as the starting shift (e.g. Shift 1 & Shift 3 both Day)
      operatorName = opStart;
    } else if (opEnd && (!opStart || opEnd.toLowerCase() !== opStart.toLowerCase())) {
      // Alternate shift slot attributed to the second recorded operator
      operatorName = opEnd;
    } else {
      const defaultOp = soleDefaultByShift.get(slice.shiftCode);
      if (defaultOp && defaultOp.toLowerCase() !== opStart?.toLowerCase()) {
        operatorName = defaultOp;
      }
    }

    if (!operatorName) {
      operatorName = `${slice.shiftName} (Unlogged)`;
      isPlaceholder = true;
    }

    return {
      operatorName,
      shiftCode: slice.shiftCode,
      shiftName: slice.shiftName,
      startedAt: slice.startedAt,
      endedAt: slice.endedAt,
      hours: slice.hours,
      isActive: false,
      isPlaceholder,
    };
  });

  return summarizeBreakdown("estimated", segments);
}

function summarizeBreakdown(
  mode: "logged" | "estimated",
  segments: OperatorShiftSegment[]
): OperationOperatorBreakdown {
  const totalHours = round2(segments.reduce((acc, s) => acc + s.hours, 0));

  const byOperator = new Map<
    string,
    {
      operatorName: string;
      totalHours: number;
      shiftCount: number;
      hasActiveShift: boolean;
      isPlaceholder: boolean;
      shiftCodes: Set<string>;
    }
  >();

  for (const seg of segments) {
    const key = seg.operatorName.toLowerCase();
    const existing = byOperator.get(key);
    if (existing) {
      existing.totalHours = round2(existing.totalHours + seg.hours);
      existing.shiftCount += 1;
      if (seg.isActive) existing.hasActiveShift = true;
      if (!seg.isPlaceholder) existing.isPlaceholder = false;
      existing.shiftCodes.add(seg.shiftCode);
    } else {
      byOperator.set(key, {
        operatorName: seg.operatorName,
        totalHours: seg.hours,
        shiftCount: 1,
        hasActiveShift: Boolean(seg.isActive),
        isPlaceholder: Boolean(seg.isPlaceholder),
        shiftCodes: new Set([seg.shiftCode]),
      });
    }
  }

  const operators: OperatorHoursSummary[] = Array.from(byOperator.values())
    .map((entry) => ({
      operatorName: entry.operatorName,
      totalHours: entry.totalHours,
      shiftCount: entry.shiftCount,
      pctOfTotal: totalHours > 0 ? round2((entry.totalHours / totalHours) * 100) : 0,
      hasActiveShift: entry.hasActiveShift,
      isPlaceholder: entry.isPlaceholder,
      shiftCodes: Array.from(entry.shiftCodes),
    }))
    .sort((a, b) => {
      if (a.isPlaceholder !== b.isPlaceholder) return a.isPlaceholder ? 1 : -1;
      return b.totalHours - a.totalHours;
    });

  return {
    mode,
    totalHours,
    shiftCount: segments.length,
    operators,
    segments,
  };
}

/**
 * Computes default shift start/end datetime-local strings (`YYYY-MM-DDTHH:MM`)
 * for a given date and shift code.
 */
export function buildDefaultShiftWindow(
  dateYmd: string,
  shiftCode: string,
  shifts?: WorkShiftConfig[] | null
): { startedAt: string; endedAt: string } {
  const active = getActiveShifts(shifts);
  const shift = active.find((s) => s.code === shiftCode) ?? active[0];
  const startMin = parseTimeToMinutes(shift.start_time) ?? 8 * 60;
  const endMin = parseTimeToMinutes(shift.end_time) ?? 20 * 60;

  const baseMs = parseNaiveWallClockMs(`${dateYmd}T00:00:00`);
  if (baseMs === null) {
    return {
      startedAt: `${dateYmd}T${formatShiftTimeShort(shift.start_time)}`,
      endedAt: `${dateYmd}T${formatShiftTimeShort(shift.end_time)}`,
    };
  }

  const startMs = baseMs + startMin * MINUTE_MS;
  const endMs =
    endMin <= startMin
      ? baseMs + DAY_MS + endMin * MINUTE_MS
      : baseMs + endMin * MINUTE_MS;

  return {
    startedAt: formatNaiveIso(startMs).slice(0, 16),
    endedAt: formatNaiveIso(endMs).slice(0, 16),
  };
}
