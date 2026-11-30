import type { Database } from "./database.types";
import type { PlantHolidayRecord, ScheduleConfig } from "./platform-config";

export type OperationKpiRow = Database["public"]["Views"]["operation_kpis"]["Row"];
export type WireKpiRow = Database["public"]["Views"]["wire_kpis"]["Row"];
export type StoneKpiRow = Database["public"]["Views"]["stone_kpis"]["Row"];
export type OperatorKpiRow = Database["public"]["Views"]["operator_kpis"]["Row"];
export type DailyKpiRow = Database["public"]["Views"]["daily_kpis"]["Row"];
export type DowntimeGapRow = Database["public"]["Views"]["downtime_gaps"]["Row"];
export type MachineHealthKpiRow = Database["public"]["Views"]["machine_health_kpis"]["Row"];
export type PlanVsActualRow = Database["public"]["Views"]["plan_vs_actual"]["Row"];
export type DataQualityScoreRow = Database["public"]["Views"]["data_quality_score"]["Row"];
export type OperationStepCalcRow = Database["public"]["Views"]["operation_steps_calc"]["Row"];
export type OperationCostKpiRow = Database["public"]["Views"]["operation_cost_kpis"]["Row"];
export type RollerGrooveKpiRow = Database["public"]["Views"]["roller_groove_kpis"]["Row"];
export type RollerDrumKpiRow = Database["public"]["Views"]["roller_drum_kpis"]["Row"];
export type RollerGrooveSetKpiRow = Database["public"]["Views"]["roller_groove_set_kpis"]["Row"];

/**
 * Formats a numeric value with tabular precision.
 * HARD RULE 1: Unknown/null/NaN values ALWAYS render "—", never 0 or NaN.
 */
export function fmt(
  value: number | null | undefined,
  decimals = 2,
  suffix = ""
): string {
  if (value === null || value === undefined || !Number.isFinite(value)) {
    return "—";
  }
  const formatted = value.toLocaleString("en-US", {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });
  return suffix ? `${formatted} ${suffix}` : formatted;
}

export function fmtInt(
  value: number | null | undefined,
  suffix = ""
): string {
  return fmt(value, 0, suffix);
}

export function fmtDate(isoStr: string | null | undefined): string {
  if (!isoStr) return "—";
  return isoStr.replace("T", " ").slice(0, 16);
}

/**
 * Computes date filter cutoff string (YYYY-MM-DD) relative to the latest operation date
 * in the dataset (or current date if dataset is empty) so range filters work accurately
 * on historical factory logs as well as live logs.
 */
export function computeRangeStartIso(
  rangeParam: string | undefined,
  referenceLatestIso?: string | null
): string | null {
  if (!rangeParam || rangeParam === "all") return null;
  const daysMap: Record<string, number> = {
    "7d": 7,
    "30d": 30,
    "90d": 90,
    "365d": 365,
  };
  const days = daysMap[rangeParam];
  if (!days) return null;

  const baseMs = referenceLatestIso
    ? Date.parse(`${referenceLatestIso.slice(0, 10)}T00:00:00Z`)
    : Date.now();
  const cutoff = new Date(baseMs - days * 86400 * 1000);
  return cutoff.toISOString().slice(0, 10);
}

const FRIDAY_WINDOW_HOURS = 32; // Friday 00:00:00 -> Saturday 08:00:00
const HOUR_MS = 3600 * 1000;
const DAY_MS = 24 * HOUR_MS;
const WEEK_MS = 7 * DAY_MS;

function parseNaiveWallClockMs(isoStr: string | null | undefined): number | null {
  if (!isoStr) return null;
  const normalized = isoStr.trim().replace(" ", "T");
  // Strip trailing Z or timezone offset so wall-clock timestamps are evaluated consistently in UTC
  const bare = normalized.replace(/(Z|[+-]\d{2}:?\d{2})$/i, "");
  const ms = Date.parse(`${bare}Z`);
  return Number.isNaN(ms) ? null : ms;
}

/**
 * Computes how many hours of the interval `[gapStartIso, gapEndIso]` overlap
 * the plant's weekly Friday weekend window `[Friday 00:00:00, Saturday 08:00:00]` (32h).
 *
 * Mirrors `public.calc_friday_weekend_excluded_hours()` in Postgres migration 012:
 * - An operation ending on Friday (even at 23:59) has 0 countable downtime until Saturday 08:00 AM.
 * - If the next operation starts after Saturday 08:00 AM, downtime counts from Saturday 08:00 AM.
 * - Multi-day gaps starting earlier (e.g., Thursday night) also exclude overlapping Friday window(s).
 */
export function calculateFridayWeekendExcludedHours(
  gapStartIso: string | null | undefined,
  gapEndIso: string | null | undefined,
  scheduleConfig?: Partial<ScheduleConfig>,
  holidays?: PlantHolidayRecord[]
): number {
  const startMs = parseNaiveWallClockMs(gapStartIso);
  const endMs = parseNaiveWallClockMs(gapEndIso);
  if (startMs === null || endMs === null || endMs <= startMs) {
    return 0;
  }

  const weekendEnabled = scheduleConfig?.weekend_enabled ?? true;
  const startDow = scheduleConfig?.weekend_start_dow ?? 5; // Friday
  const startHour = scheduleConfig?.weekend_start_hour ?? 0;
  const durationHours = scheduleConfig?.weekend_duration_hours ?? FRIDAY_WINDOW_HOURS;

  const intervals: Array<[number, number]> = [];

  if (weekendEnabled && durationHours > 0) {
    const startDate = new Date(startMs);
    const dow = startDate.getUTCDay();
    const daysSinceStart = (dow - startDow + 7) % 7;
    let winStartMs =
      Date.UTC(
        startDate.getUTCFullYear(),
        startDate.getUTCMonth(),
        startDate.getUTCDate() - daysSinceStart,
        0,
        0,
        0,
        0
      ) +
      startHour * HOUR_MS -
      WEEK_MS;

    while (winStartMs < endMs) {
      const winEndMs = winStartMs + durationHours * HOUR_MS;
      const ovStart = Math.max(startMs, winStartMs);
      const ovEnd = Math.min(endMs, winEndMs);
      if (ovEnd > ovStart) {
        intervals.push([ovStart, ovEnd]);
      }
      winStartMs += WEEK_MS;
    }
  }

  if (holidays && holidays.length > 0) {
    for (const h of holidays) {
      if (!h.is_active) continue;
      const hStart = Date.parse(`${h.start_date.slice(0, 10)}T00:00:00Z`);
      const hEnd = Date.parse(`${h.end_date.slice(0, 10)}T00:00:00Z`) + DAY_MS;
      if (!Number.isFinite(hStart) || !Number.isFinite(hEnd) || hEnd <= hStart) continue;
      const ovStart = Math.max(startMs, hStart);
      const ovEnd = Math.min(endMs, hEnd);
      if (ovEnd > ovStart) {
        intervals.push([ovStart, ovEnd]);
      }
    }
  }

  if (intervals.length === 0) return 0;

  // Merge overlapping intervals so weekly off-shift & holidays never double-count
  intervals.sort((a, b) => a[0] - b[0]);
  let mergedMs = 0;
  let [curStart, curEnd] = intervals[0];
  for (let i = 1; i < intervals.length; i++) {
    const [ns, ne] = intervals[i];
    if (ns <= curEnd) {
      curEnd = Math.max(curEnd, ne);
    } else {
      mergedMs += curEnd - curStart;
      curStart = ns;
      curEnd = ne;
    }
  }
  mergedMs += curEnd - curStart;

  return mergedMs / HOUR_MS;
}

export interface ResolvedInterOpGap {
  netDowntimeH: number | null;
  rawGapH: number | null;
  weekendExcludedH: number;
  isOverlap: boolean;
}

/**
 * Resolves net countable downtime and Friday weekend excluded hours for an inter-operation gap.
 * Uses SQL-computed `weekend_excluded_h` when present (migration 012+), and falls back to
 * `calculateFridayWeekendExcludedHours()` when querying pre-migration views or unit test fixtures.
 */
export function resolveInterOpGapMetrics(
  gapHours: number | null | undefined,
  gapStartIso?: string | null,
  gapEndIso?: string | null,
  rawGapHours?: number | null,
  weekendExcludedH?: number | null
): ResolvedInterOpGap {
  if (gapHours === null || gapHours === undefined || !Number.isFinite(gapHours)) {
    return {
      netDowntimeH: null,
      rawGapH: null,
      weekendExcludedH: 0,
      isOverlap: false,
    };
  }
  if (gapHours < 0) {
    return {
      netDowntimeH: gapHours,
      rawGapH: rawGapHours ?? gapHours,
      weekendExcludedH: 0,
      isOverlap: true,
    };
  }
  if (
    weekendExcludedH !== null &&
    weekendExcludedH !== undefined &&
    Number.isFinite(weekendExcludedH)
  ) {
    const excluded = Math.max(0, weekendExcludedH);
    const net = Math.max(0, gapHours);
    return {
      netDowntimeH: net,
      rawGapH:
        rawGapHours !== null && rawGapHours !== undefined && Number.isFinite(rawGapHours)
          ? rawGapHours
          : net + excluded,
      weekendExcludedH: excluded,
      isOverlap: false,
    };
  }

  const excluded = calculateFridayWeekendExcludedHours(gapStartIso, gapEndIso);
  const raw =
    rawGapHours !== null && rawGapHours !== undefined && Number.isFinite(rawGapHours)
      ? rawGapHours
      : gapHours;
  return {
    netDowntimeH: Math.max(0, raw - excluded),
    rawGapH: raw,
    weekendExcludedH: excluded,
    isOverlap: false,
  };
}

export function isManualHolidayCategory(category?: string | null): boolean {
  const catLower = (category ?? "").toLowerCase();
  return (
    catLower.includes("holiday") ||
    catLower.includes("off-shift") ||
    catLower.includes("اجاز") ||
    catLower.includes("إجاز") ||
    catLower.includes("جمعة") ||
    catLower.includes("friday")
  );
}

/**
 * Differentiates inter-operation gaps (`downtime_before_h`) into:
 * - `"overlap"`: negative gap (`< 0`, timestamp data check)
 * - `"holiday"`: explicitly tagged Holiday / Off-Shift, or a gap fully covered by the Friday → Saturday 08:00 AM window
 * - `"machine_rest"`: countable machine rest, block loading, setup turnaround, or unplanned stoppage
 * - `"unknown"`: null / first operation
 */
export function classifyInterOpGap(
  gapHours: number | null | undefined,
  category?: string | null,
  weekendExcludedH?: number | null
): "overlap" | "machine_rest" | "holiday" | "unknown" {
  if (gapHours === null || gapHours === undefined || !Number.isFinite(gapHours)) {
    return "unknown";
  }
  if (gapHours < 0) return "overlap";
  if (isManualHolidayCategory(category)) {
    return "holiday";
  }
  if (gapHours === 0 && (weekendExcludedH ?? 0) > 0) {
    return "holiday";
  }
  return "machine_rest";
}

export interface OperationInOpStopSummary {
  in_operation_stop_minutes: number;
  active_cutting_minutes: number;
  stop_count: number;
}

export interface DashboardSummary {
  completedOperations: number;
  runningOperations: number;
  abortedOperations: number;
  totalAreaM2: number | null;
  avgAreaPerOpM2: number | null;
  totalSlabs: number | null;
  totalHours: number | null;
  avgCycleTimeH: number | null;
  outputRateM2H: number | null;
  totalDowntimeH: number | null;
  avgDowntimeH: number | null;
  utilizationPct: number | null;
  // Differentiated Stop & Downtime KPIs:
  // 1) In-Operation Stops (توقف أثناء العملية لما السرعة بتكون صفر في الشيت)
  inOpStopHours: number | null;
  inOpStopCount: number;
  activeCuttingHours: number | null;
  inOpCuttingEfficiencyPct: number | null;
  netActiveOutputRateM2H: number | null;
  // 2) Inter-Operation Machine Rest / Setup vs Holiday / Off-Shift (وقت راحة المكنة أو إجازة بين العمليات)
  machineRestDowntimeH: number | null;
  avgMachineRestH: number | null;
  machineRestGapCount: number;
  holidayDowntimeH: number | null;
  avgHolidayH: number | null;
  holidayGapCount: number;
  workingUtilizationPct: number | null;
  totalWireUsedM: number | null;
  wirePerM2: number | null;
  avgAreaPerWireM2: number | null;
  energyPerM2Kwh: number | null;
  loopMismatchCount: number;
}

/**
 * Summarizes period-level KPIs from `operation_kpis` and `wire_kpis` SQL view rows
 * (AGENTS22.md §6), differentiating In-Operation Stops (velocity = 0 during operation)
 * from countable Inter-Operation Machine Rest / Downtime and Friday Weekend / Holiday Off-Shift
 * (excluding [Friday 00:00 → Saturday 08:00] and manually tagged Holiday / Off-Shift gaps).
 */
export function summarizeOperations(
  ops: OperationKpiRow[],
  wires: WireKpiRow[],
  inOpStopsByOp?: Record<number, OperationInOpStopSummary>,
  downtimeCategoriesByOp?: Record<number, string | null>
): DashboardSummary {
  const completed = ops.filter((o) => o.status === "completed");
  const running = ops.filter((o) => o.status === "running");
  const aborted = ops.filter((o) => o.status === "aborted");

  const completedCount = completed.length;

  let sumArea = 0;
  let hasArea = false;
  let sumSlabs = 0;
  let hasSlabs = false;
  let sumHours = 0;
  let hasHours = false;
  let sumDowntime = 0;
  let downtimeCount = 0;

  let sumMachineRestH = 0;
  let machineRestGapCount = 0;
  let sumHolidayH = 0;
  let holidayGapCount = 0;

  let sumInOpStopH = 0;
  let hasInOpStop = false;
  let inOpStopCount = 0;

  let sumWireM = 0;
  let sumAreaWithWire = 0;
  let sumPowerKwh = 0;
  let sumAreaWithPower = 0;
  let loopMismatchCount = 0;

  let minStartMs: number | null = null;
  let maxEndMs: number | null = null;

  // Aggregate across all operations (completed + active native machine logs) so
  // uploading a native machine log (`log.CSV`) or flat CSV immediately updates KPIs
  for (const op of ops) {
    if (op.area_m2 !== null && op.area_m2 > 0) {
      sumArea += op.area_m2;
      hasArea = true;
    }
    if (op.slabs !== null) {
      sumSlabs += op.slabs;
      hasSlabs = true;
    }
    if (op.hours !== null && op.hours > 0) {
      sumHours += op.hours;
      hasHours = true;
    }

    // In-Operation Stop Time (from telemetry 0-velocity analysis, or step calc vs actual duration overrun)
    const opId = op.operation_id;
    const telemStop = opId != null ? inOpStopsByOp?.[opId] : undefined;
    if (telemStop) {
      sumInOpStopH += telemStop.in_operation_stop_minutes / 60;
      inOpStopCount += telemStop.stop_count;
      hasInOpStop = true;
    } else if (
      op.hours !== null &&
      op.hours > 0 &&
      op.calc_time_min !== null &&
      op.calc_time_min > 0
    ) {
      const calcH = op.calc_time_min / 60;
      if (op.hours > calcH + 0.08) {
        sumInOpStopH += op.hours - calcH;
        inOpStopCount += 1;
        hasInOpStop = true;
      } else {
        hasInOpStop = true;
      }
    }

    const resolvedGap = resolveInterOpGapMetrics(
      op.downtime_before_h,
      op.prev_ended_at,
      op.started_at,
      op.raw_gap_before_h,
      op.weekend_excluded_h
    );
    if (!resolvedGap.isOverlap && resolvedGap.netDowntimeH !== null) {
      const manualCategory = opId != null ? downtimeCategoriesByOp?.[opId] : undefined;
      const isManualHoliday = isManualHolidayCategory(manualCategory);
      const excludedH = resolvedGap.weekendExcludedH;
      const netH = resolvedGap.netDowntimeH;

      if (isManualHoliday) {
        const totalExcluded = excludedH + netH;
        sumHolidayH += totalExcluded;
        holidayGapCount++;
      } else {
        if (excludedH > 0) {
          sumHolidayH += excludedH;
          holidayGapCount++;
        }
        if (netH > 0 || excludedH === 0) {
          sumDowntime += netH;
          downtimeCount++;
          sumMachineRestH += netH;
          machineRestGapCount++;
        }
      }
    }
    if (op.line_m !== null && op.line_m > 0) {
      sumWireM += op.line_m;
      if (op.area_m2 !== null && op.area_m2 > 0) {
        sumAreaWithWire += op.area_m2;
      }
    }
    if (op.power_used_kwh !== null && op.power_used_kwh > 0) {
      sumPowerKwh += op.power_used_kwh;
      if (op.area_m2 !== null && op.area_m2 > 0) {
        sumAreaWithPower += op.area_m2;
      }
    }
    if (op.loops_diff !== null && op.loops_diff !== 0) {
      loopMismatchCount++;
    }
    if (op.started_at) {
      const ms = Date.parse(`${op.started_at}Z`);
      if (!Number.isNaN(ms) && (minStartMs === null || ms < minStartMs)) {
        minStartMs = ms;
      }
    }
    if (op.ended_at) {
      const ms = Date.parse(`${op.ended_at}Z`);
      if (!Number.isNaN(ms) && (maxEndMs === null || ms > maxEndMs)) {
        maxEndMs = ms;
      }
    }
  }

  const calendarSpanH =
    minStartMs !== null && maxEndMs !== null && maxEndMs > minStartMs
      ? (maxEndMs - minStartMs) / 3600000
      : null;

  const workingSpanH =
    calendarSpanH !== null
      ? Math.max(sumHours, calendarSpanH - sumHolidayH)
      : null;

  const activeCuttingHours = hasHours
    ? Math.max(0, sumHours - sumInOpStopH)
    : null;

  const inOpCuttingEfficiencyPct =
    hasHours && sumHours > 0 && activeCuttingHours !== null
      ? Math.min(100, (activeCuttingHours / sumHours) * 100)
      : null;

  const netActiveOutputRateM2H =
    hasArea && activeCuttingHours !== null && activeCuttingHours > 0
      ? sumArea / activeCuttingHours
      : null;

  const activeWires = wires.filter(
    (w) => (w.operations_count ?? 0) > 0 && (w.total_area_m2 ?? 0) > 0
  );
  const avgAreaPerWireM2 =
    activeWires.length > 0
      ? activeWires.reduce((acc, w) => acc + (w.total_area_m2 ?? 0), 0) /
        activeWires.length
      : null;

  const totalCount = ops.length;

  return {
    completedOperations: completedCount,
    runningOperations: running.length,
    abortedOperations: aborted.length,
    totalAreaM2: hasArea ? sumArea : null,
    avgAreaPerOpM2:
      hasArea && totalCount > 0 ? sumArea / totalCount : null,
    totalSlabs: hasSlabs ? sumSlabs : null,
    totalHours: hasHours ? sumHours : null,
    avgCycleTimeH:
      hasHours && totalCount > 0 ? sumHours / totalCount : null,
    outputRateM2H:
      hasArea && hasHours && sumHours > 0 ? sumArea / sumHours : null,
    totalDowntimeH: downtimeCount > 0 ? sumDowntime : null,
    avgDowntimeH: downtimeCount > 0 ? sumDowntime / downtimeCount : null,
    utilizationPct:
      hasHours && calendarSpanH && calendarSpanH > 0
        ? Math.min(100, (sumHours / calendarSpanH) * 100)
        : null,
    inOpStopHours: hasInOpStop ? sumInOpStopH : null,
    inOpStopCount,
    activeCuttingHours,
    inOpCuttingEfficiencyPct,
    netActiveOutputRateM2H,
    machineRestDowntimeH: machineRestGapCount > 0 ? sumMachineRestH : null,
    avgMachineRestH:
      machineRestGapCount > 0 ? sumMachineRestH / machineRestGapCount : null,
    machineRestGapCount,
    holidayDowntimeH: holidayGapCount > 0 ? sumHolidayH : null,
    avgHolidayH: holidayGapCount > 0 ? sumHolidayH / holidayGapCount : null,
    holidayGapCount,
    workingUtilizationPct:
      hasHours && workingSpanH && workingSpanH > 0
        ? Math.min(100, (sumHours / workingSpanH) * 100)
        : null,
    totalWireUsedM: sumWireM > 0 ? sumWireM : null,
    wirePerM2:
      sumWireM > 0 && sumAreaWithWire > 0 ? sumWireM / sumAreaWithWire : null,
    avgAreaPerWireM2,
    energyPerM2Kwh:
      sumPowerKwh > 0 && sumAreaWithPower > 0
        ? sumPowerKwh / sumAreaWithPower
        : null,
    loopMismatchCount,
  };
}

