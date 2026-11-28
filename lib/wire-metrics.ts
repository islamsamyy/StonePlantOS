import type { OperationInOpStopSummary, OperationKpiRow } from "./kpi";

export interface WireOperationRow {
  op: OperationKpiRow;
  totalHoursWithStops: number | null;
  stopHours: number;
  stopMinutes: number;
  stopCount: number;
  netHoursWithoutStops: number | null;
  netRateM2H: number | null;
}

export interface WireDetailMetrics {
  operationsCount: number;
  completedCount: number;
  runningCount: number;
  abortedCount: number;
  totalProductionM2: number;
  totalSlabs: number;
  avgProductionPerOpM2: number | null;
  /** Total wall-clock operating hours including in-operation stops */
  totalHoursWithStops: number;
  /** Total in-operation stop hours */
  totalStopHours: number;
  totalStopMinutes: number;
  totalStopCount: number;
  /** Net active operating hours excluding in-operation stops */
  netHoursWithoutStops: number;
  cuttingEfficiencyPct: number | null;
  grossRateM2H: number | null;
  netRateM2H: number | null;
  totalLineUsedM: number | null;
  linePerM2: number | null;
  totalPowerKwh: number | null;
  powerPerM2Kwh: number | null;
  firstUseAt: string | null;
  lastUseAt: string | null;
  rows: WireOperationRow[];
}

/**
 * Computes per-operation and cumulative metrics for a single diamond wire:
 * - Total production (m² & slabs)
 * - Total operating hours including stops (wall-clock `hours`)
 * - Total in-operation stops (hours, minutes, count)
 * - Net operating hours without stops (`max(0, hours - stopHours)`)
 */
export function computeWireDetailMetrics(
  ops: OperationKpiRow[],
  inOpStopsByOp: Record<number, OperationInOpStopSummary> = {}
): WireDetailMetrics {
  let completedCount = 0;
  let runningCount = 0;
  let abortedCount = 0;

  let totalProductionM2 = 0;
  let totalSlabs = 0;
  let totalHoursWithStops = 0;
  let totalStopHours = 0;
  let totalStopCount = 0;
  let netHoursWithoutStops = 0;

  let sumLineM = 0;
  let sumAreaWithLine = 0;
  let sumPowerKwh = 0;
  let sumAreaWithPower = 0;

  let firstUseAt: string | null = null;
  let lastUseAt: string | null = null;

  const rows: WireOperationRow[] = [];

  for (const op of ops) {
    if (op.status === "completed") completedCount++;
    else if (op.status === "running") runningCount++;
    else if (op.status === "aborted") abortedCount++;

    const area = op.area_m2 !== null && op.area_m2 > 0 ? op.area_m2 : 0;
    const slabs = op.slabs !== null && op.slabs > 0 ? op.slabs : 0;
    const totalHours =
      op.hours !== null && Number.isFinite(op.hours) && op.hours > 0
        ? op.hours
        : null;

    totalProductionM2 += area;
    totalSlabs += slabs;

    const opId = op.operation_id;
    const stopSummary = opId != null ? inOpStopsByOp[opId] : undefined;

    let rawStopMin = 0;
    let stopCount = 0;
    if (stopSummary) {
      rawStopMin = Math.max(0, stopSummary.in_operation_stop_minutes);
      stopCount = Math.max(0, stopSummary.stop_count);
    } else if (
      totalHours !== null &&
      op.calc_time_min !== null &&
      op.calc_time_min > 0
    ) {
      const calcH = op.calc_time_min / 60;
      if (totalHours > calcH + 0.08) {
        rawStopMin = (totalHours - calcH) * 60;
        stopCount = 1;
      }
    }

    const clampedStopHours =
      totalHours !== null
        ? Math.min(totalHours, rawStopMin / 60)
        : rawStopMin / 60;
    const clampedStopMin = clampedStopHours * 60;
    const netHours =
      totalHours !== null ? Math.max(0, totalHours - clampedStopHours) : null;

    if (totalHours !== null) {
      totalHoursWithStops += totalHours;
    }
    totalStopHours += clampedStopHours;
    totalStopCount += stopCount;
    if (netHours !== null) {
      netHoursWithoutStops += netHours;
    }

    if (op.line_m !== null && op.line_m > 0) {
      sumLineM += op.line_m;
      if (area > 0) sumAreaWithLine += area;
    }
    if (op.power_used_kwh !== null && op.power_used_kwh > 0) {
      sumPowerKwh += op.power_used_kwh;
      if (area > 0) sumAreaWithPower += area;
    }

    if (op.started_at) {
      if (!firstUseAt || op.started_at < firstUseAt) firstUseAt = op.started_at;
    }
    const endCandidate = op.ended_at ?? op.started_at;
    if (endCandidate) {
      if (!lastUseAt || endCandidate > lastUseAt) lastUseAt = endCandidate;
    }

    rows.push({
      op,
      totalHoursWithStops: totalHours,
      stopHours: clampedStopHours,
      stopMinutes: clampedStopMin,
      stopCount,
      netHoursWithoutStops: netHours,
      netRateM2H:
        area > 0 && netHours !== null && netHours > 0 ? area / netHours : null,
    });
  }

  return {
    operationsCount: ops.length,
    completedCount,
    runningCount,
    abortedCount,
    totalProductionM2,
    totalSlabs,
    avgProductionPerOpM2:
      ops.length > 0 && totalProductionM2 > 0
        ? totalProductionM2 / ops.length
        : null,
    totalHoursWithStops,
    totalStopHours,
    totalStopMinutes: totalStopHours * 60,
    totalStopCount,
    netHoursWithoutStops,
    cuttingEfficiencyPct:
      totalHoursWithStops > 0
        ? Math.min(100, (netHoursWithoutStops / totalHoursWithStops) * 100)
        : null,
    grossRateM2H:
      totalProductionM2 > 0 && totalHoursWithStops > 0
        ? totalProductionM2 / totalHoursWithStops
        : null,
    netRateM2H:
      totalProductionM2 > 0 && netHoursWithoutStops > 0
        ? totalProductionM2 / netHoursWithoutStops
        : null,
    totalLineUsedM: sumLineM > 0 ? sumLineM : null,
    linePerM2:
      sumLineM > 0 && sumAreaWithLine > 0 ? sumLineM / sumAreaWithLine : null,
    totalPowerKwh: sumPowerKwh > 0 ? sumPowerKwh : null,
    powerPerM2Kwh:
      sumPowerKwh > 0 && sumAreaWithPower > 0
        ? sumPowerKwh / sumAreaWithPower
        : null,
    firstUseAt,
    lastUseAt,
    rows,
  };
}
