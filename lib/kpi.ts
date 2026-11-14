import type { Database } from "./database.types";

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

export interface DashboardSummary {
  completedOperations: number;
  runningOperations: number;
  totalAreaM2: number | null;
  avgAreaPerOpM2: number | null;
  totalSlabs: number | null;
  totalHours: number | null;
  avgCycleTimeH: number | null;
  outputRateM2H: number | null;
  totalDowntimeH: number | null;
  avgDowntimeH: number | null;
  utilizationPct: number | null;
  totalWireUsedM: number | null;
  wirePerM2: number | null;
  avgAreaPerWireM2: number | null;
  energyPerM2Kwh: number | null;
  loopMismatchCount: number;
}

/**
 * Summarizes period-level KPIs from `operation_kpis` and `wire_kpis` SQL view rows
 * (AGENTS22.md §6).
 */
export function summarizeOperations(
  ops: OperationKpiRow[],
  wires: WireKpiRow[]
): DashboardSummary {
  const completed = ops.filter((o) => o.status === "completed");
  const running = ops.filter((o) => o.status === "running");

  const completedCount = completed.length;

  let sumArea = 0;
  let hasArea = false;
  let sumSlabs = 0;
  let hasSlabs = false;
  let sumHours = 0;
  let hasHours = false;
  let sumDowntime = 0;
  let downtimeCount = 0;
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
    if (op.downtime_before_h !== null && op.downtime_before_h >= 0) {
      sumDowntime += op.downtime_before_h;
      downtimeCount++;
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

