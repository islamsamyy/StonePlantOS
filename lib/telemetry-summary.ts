import {
  analyzeTelemetryStops,
  comparePlannedVsActualRecipe,
  extractFinalSpoolsAtRecipeSpeed,
  type InOperationStopEvent,
  type RecipeStepInputRow,
} from "./machine-log";
import {
  analyzeCuttingDirection,
  computeWireUsedAcrossDirections,
} from "./cutting-direction";
import {
  computeMotorPeaks,
  type AdvancedKpiSummary,
  type AdvancedOpInput,
  type AdvancedStopInput,
  type MotorPeakStat,
  type OperationAdvancedRow,
  type StopCategoryBreakdown,
  type TelemetryPoint,
} from "./advanced-kpis";
import {
  kpiConfigSchema,
  type WireGuardThresholds,
} from "./platform-config";
import {
  evaluateOperationStabilitySeries,
  type WireStabilitySummary,
} from "./wire-break-guard";
import type { Json } from "./database.types";

export interface OperationTelemetrySummaryRow {
  operation_id: number;
  telemetry_points_count: number;
  elapsed_minutes: number;
  active_cutting_minutes: number;
  in_operation_stop_minutes: number;
  retraction_minutes: number;
  stop_count: number;
  avg_line_speed_m_s: number | null;
  recipe_line_speed_m_s: number | null;
  adherence_pct: number | null;
  spool_a1_end_m: number | null;
  spool_a2_end_m: number | null;
  spool_wire_used_m: number | null;
  direction_changed: boolean;
  motor_peaks: MotorPeakStat[];
  in_op_stops: InOperationStopEvent[];
  wire_stability?: WireStabilitySummary | Json | null;
  computed_at?: string;
}

const mean = (xs: number[]): number | null =>
  xs.length > 0 ? xs.reduce((a, b) => a + b, 0) / xs.length : null;

function computeActiveLineSpeed(points: TelemetryPoint[]): number | null {
  const vals: number[] = [];
  for (const p of points) {
    const lv = Object.entries(p.channels).find(([k]) =>
      /^line (?:actual )?vel/i.test(k)
    );
    const fv = Object.entries(p.channels).find(([k]) =>
      /^feed (?:actual )?vel/i.test(k)
    );
    if (!lv) continue;
    const a = Math.abs(lv[1]);
    if (a > 0.05 && (!fv || fv[1] > 0.005)) vals.push(a);
  }
  if (vals.length === 0) return null;
  const sorted = [...vals].sort((a, b) => a - b);
  const p90 = sorted[Math.floor((sorted.length - 1) * 0.9)];
  const steady = vals.filter((v) => v >= p90 * 0.8);
  return mean(steady.length > 0 ? steady : vals);
}

/**
 * Computes a single pre-aggregated `operation_telemetry_summary` record for one operation
 * (run at CSV ingest time or during backfill) so dashboard & downtime queries avoid
 * scanning tens of thousands of raw 60-second telemetry buckets.
 */
export function buildOperationTelemetrySummary(args: {
  operationId: number;
  points: TelemetryPoint[];
  steps: RecipeStepInputRow[];
  startA1M?: number | null;
  startA2M?: number | null;
  fallbackEndA1M?: number | null;
  fallbackEndA2M?: number | null;
  wireGuardThresholds?: WireGuardThresholds;
}): Omit<OperationTelemetrySummaryRow, "wire_stability"> & {
  wire_stability: WireStabilitySummary | null;
} {
  const { operationId, points, steps } = args;
  const analysis = points.length > 0 ? analyzeTelemetryStops(points) : null;

  const recipeSpeeds = steps
    .map((s) => s.line_vel_m_s)
    .filter((v): v is number => typeof v === "number" && v > 0);
  const recipeSpeed = recipeSpeeds.length > 0 ? Math.max(...recipeSpeeds) : null;
  const avgSpeed = points.length > 0 ? computeActiveLineSpeed(points) : null;

  let adherencePct: number | null = null;
  if (points.length > 0 && steps.length > 1) {
    adherencePct = comparePlannedVsActualRecipe(steps, points).adherence_pct;
  }

  const snap =
    points.length > 0 ? extractFinalSpoolsAtRecipeSpeed(points, steps) : null;
  const endA1 = snap?.a1_end_m ?? args.fallbackEndA1M ?? null;
  const endA2 = snap?.a2_end_m ?? args.fallbackEndA2M ?? null;
  const startA1 = args.startA1M ?? null;
  const startA2 = args.startA2M ?? null;

  let spoolWireUsedM: number | null = null;
  if (startA1 !== null && endA1 !== null) {
    spoolWireUsedM = Math.abs(startA1 - endA1);
  } else if (startA2 !== null && endA2 !== null) {
    spoolWireUsedM = Math.abs(endA2 - startA2);
  }

  let directionChanged = false;
  if (points.length > 0) {
    const dir = analyzeCuttingDirection(points, {
      strokeLengthM:
        steps.find((s) => (s.for_length_m ?? 0) > 0)?.for_length_m ?? null,
    });
    directionChanged = dir.direction_changed;
    if (dir.direction_changed) {
      const w = computeWireUsedAcrossDirections(
        dir,
        { a1: startA1, a2: startA2 },
        { a1: endA1, a2: endA2 }
      );
      if (w.total_m !== null) spoolWireUsedM = w.total_m;
    }
  }

  const telemMap = new Map<number, TelemetryPoint[]>([[operationId, points]]);
  const motorPeaks = computeMotorPeaks([{ operation_id: operationId }], telemMap);

  const wireStability =
    points.length > 0
      ? evaluateOperationStabilitySeries(
          points,
          steps,
          args.wireGuardThresholds ?? kpiConfigSchema.parse({})
        )
      : null;

  return {
    operation_id: operationId,
    telemetry_points_count: points.length,
    elapsed_minutes: analysis?.elapsed_minutes ?? 0,
    active_cutting_minutes: analysis?.active_cutting_minutes ?? 0,
    in_operation_stop_minutes: analysis?.in_operation_stop_minutes ?? 0,
    retraction_minutes: analysis?.retraction_minutes ?? 0,
    stop_count: analysis?.in_operation_stops.length ?? 0,
    avg_line_speed_m_s:
      avgSpeed !== null ? Math.round(avgSpeed * 100) / 100 : null,
    recipe_line_speed_m_s: recipeSpeed,
    adherence_pct: adherencePct,
    spool_a1_end_m: endA1,
    spool_a2_end_m: endA2,
    spool_wire_used_m:
      spoolWireUsedM !== null ? Math.round(spoolWireUsedM * 100) / 100 : null,
    direction_changed: directionChanged,
    motor_peaks: motorPeaks,
    in_op_stops: analysis?.in_operation_stops ?? [],
    wire_stability: wireStability,
    computed_at: new Date().toISOString(),
  };
}

/**
 * Aggregates `AdvancedKpiSummary` directly from precomputed `operation_telemetry_summary`
 * rows in O(N_ops) without loading any raw `telemetry` rows.
 */
export function computeAdvancedKpisFromSummaries(args: {
  ops: AdvancedOpInput[];
  summaries: Map<number, OperationTelemetrySummaryRow>;
  stops: AdvancedStopInput[];
  plannedLineCostByOp?: Map<number, number>;
  adherenceTargetPct?: number;
}): AdvancedKpiSummary {
  const adherenceTarget = args.adherenceTargetPct ?? 90;
  const stopsByOp = new Map<number, AdvancedStopInput[]>();
  for (const s of args.stops) {
    const arr = stopsByOp.get(s.operation_id) ?? [];
    arr.push(s);
    stopsByOp.set(s.operation_id, arr);
  }

  const rows: OperationAdvancedRow[] = [];
  let totalActiveMin = 0;

  // Merge motor peaks across operations
  const motorMerged = new Map<
    string,
    {
      motor: string;
      maxTempC: number | null;
      maxTempOpId: number | null;
      maxTorquePct: number | null;
      maxTorqueSigned: number | null;
      maxTorqueOpId: number | null;
      avgTorqueSum: number;
      avgTorqueCount: number;
    }
  >();

  for (const op of args.ops) {
    if (op.operation_id === null) continue;
    const id = op.operation_id;
    const sum = args.summaries.get(id);
    const dbStops = stopsByOp.get(id) ?? [];

    const dbDur = dbStops.map((s) => Number(s.duration_min ?? 0));
    const sumStopDur = (sum?.in_op_stops ?? []).map((s) => Number(s.duration_min ?? 0));
    const durations = dbDur.length > 0 ? dbDur : sumStopDur;

    const avgSpeed = sum?.avg_line_speed_m_s ?? null;
    const recipeSpeed = sum?.recipe_line_speed_m_s ?? null;
    const spoolUsed = sum?.spool_wire_used_m ?? null;
    const spoolPerM2 =
      spoolUsed !== null && op.area_m2 !== null && op.area_m2 > 0
        ? spoolUsed / op.area_m2
        : null;

    if (sum) {
      totalActiveMin += sum.active_cutting_minutes;
      for (const mp of sum.motor_peaks ?? []) {
        const cur = motorMerged.get(mp.motor) ?? {
          motor: mp.motor,
          maxTempC: null,
          maxTempOpId: null,
          maxTorquePct: null,
          maxTorqueSigned: null,
          maxTorqueOpId: null,
          avgTorqueSum: 0,
          avgTorqueCount: 0,
        };
        if (
          mp.maxTempC !== null &&
          (cur.maxTempC === null || mp.maxTempC > cur.maxTempC)
        ) {
          cur.maxTempC = mp.maxTempC;
          cur.maxTempOpId = mp.maxTempOpId ?? id;
        }
        if (
          mp.maxTorquePct !== null &&
          (cur.maxTorquePct === null || mp.maxTorquePct > cur.maxTorquePct)
        ) {
          cur.maxTorquePct = mp.maxTorquePct;
          cur.maxTorqueSigned = mp.maxTorqueSigned;
          cur.maxTorqueOpId = mp.maxTorqueOpId ?? id;
        }
        if (mp.avgTorquePct !== null) {
          cur.avgTorqueSum += mp.avgTorquePct;
          cur.avgTorqueCount += 1;
        }
        motorMerged.set(mp.motor, cur);
      }
    }

    rows.push({
      operation_id: id,
      avg_line_speed_m_s: avgSpeed,
      recipe_line_speed_m_s: recipeSpeed,
      line_speed_ratio_pct:
        avgSpeed !== null && recipeSpeed ? (avgSpeed / recipeSpeed) * 100 : null,
      spool_wire_used_m: spoolUsed,
      spool_wire_per_m2: spoolPerM2,
      adherence_pct: sum?.adherence_pct ?? null,
      stop_count: durations.length,
      stop_minutes: durations.reduce((a, b) => a + b, 0),
      longest_stop_min: durations.length > 0 ? Math.max(...durations) : 0,
      retraction_min: sum?.retraction_minutes ?? 0,
    });
  }

  const speedRows = rows.filter((r) => r.avg_line_speed_m_s !== null);
  const recipeRows = rows.filter(
    (r) => r.recipe_line_speed_m_s !== null && r.avg_line_speed_m_s !== null
  );
  const avgSpeed = mean(speedRows.map((r) => r.avg_line_speed_m_s as number));
  const avgRecipe = mean(recipeRows.map((r) => r.recipe_line_speed_m_s as number));

  const spoolRows = rows.filter((r) => r.spool_wire_used_m !== null);
  const spoolUsedTotal =
    spoolRows.length > 0
      ? spoolRows.reduce((a, r) => a + (r.spool_wire_used_m as number), 0)
      : null;
  const opById = new Map(args.ops.map((o) => [o.operation_id, o]));
  const spoolArea = spoolRows.reduce(
    (a, r) => a + (opById.get(r.operation_id)?.area_m2 ?? 0),
    0
  );
  const spoolPerM2 =
    spoolUsedTotal !== null && spoolArea > 0 ? spoolUsedTotal / spoolArea : null;

  let planned = 0;
  let plannedCount = 0;
  if (args.plannedLineCostByOp) {
    for (const r of spoolRows) {
      const p = args.plannedLineCostByOp.get(r.operation_id);
      if (p && p > 0) {
        planned += p;
        plannedCount++;
      }
    }
  }
  const plannedSpool =
    plannedCount > 0
      ? spoolRows
          .filter((r) => (args.plannedLineCostByOp?.get(r.operation_id) ?? 0) > 0)
          .reduce((a, r) => a + (r.spool_wire_used_m as number), 0)
      : null;
  const plannedArea =
    plannedCount > 0
      ? spoolRows
          .filter((r) => (args.plannedLineCostByOp?.get(r.operation_id) ?? 0) > 0)
          .reduce((a, r) => a + (opById.get(r.operation_id)?.area_m2 ?? 0), 0)
      : 0;
  const plannedWirePerM2 =
    planned > 0 && plannedArea > 0 ? planned / plannedArea : null;
  const spoolVsPlanDeltaPct =
    plannedSpool !== null && planned > 0
      ? ((plannedSpool - planned) / planned) * 100
      : null;

  const adhRows = rows.filter((r) => r.adherence_pct !== null);
  const avgAdherence = mean(adhRows.map((r) => r.adherence_pct as number));

  const allDurations: Array<{ op: number; d: number }> = [];
  const catMap = new Map<string, { count: number; minutes: number }>();
  for (const r of rows) {
    const dbs = stopsByOp.get(r.operation_id) ?? [];
    if (dbs.length > 0) {
      for (const s of dbs) {
        const d = Number(s.duration_min ?? 0);
        allDurations.push({ op: r.operation_id, d });
        const c = s.category || "Unclassified";
        const cur = catMap.get(c) ?? { count: 0, minutes: 0 };
        cur.count += 1;
        cur.minutes += d;
        catMap.set(c, cur);
      }
    } else {
      const sumStops = args.summaries.get(r.operation_id)?.in_op_stops ?? [];
      for (const s of sumStops) {
        allDurations.push({ op: r.operation_id, d: s.duration_min });
        const cur = catMap.get("Unclassified") ?? { count: 0, minutes: 0 };
        cur.count += 1;
        cur.minutes += s.duration_min;
        catMap.set("Unclassified", cur);
      }
    }
  }

  const totalStops = allDurations.length;
  const totalStopMin = allDurations.reduce((a, b) => a + b.d, 0);
  const longest = allDurations.reduce<{ op: number; d: number } | null>(
    (a, b) => (a === null || b.d > a.d ? b : a),
    null
  );
  const categories: StopCategoryBreakdown[] = Array.from(catMap.entries())
    .map(([category, v]) => ({
      category,
      count: v.count,
      minutes: Math.round(v.minutes * 10) / 10,
      pct: totalStopMin > 0 ? (v.minutes / totalStopMin) * 100 : 0,
    }))
    .sort((a, b) => b.minutes - a.minutes);

  const retractionMin = rows.reduce((a, r) => a + r.retraction_min, 0);
  const motorPeaks: MotorPeakStat[] = Array.from(motorMerged.values()).map((m) => ({
    motor: m.motor,
    maxTempC: m.maxTempC,
    maxTempOpId: m.maxTempOpId,
    maxTorquePct: m.maxTorquePct,
    maxTorqueSigned: m.maxTorqueSigned,
    maxTorqueOpId: m.maxTorqueOpId,
    avgTorquePct:
      m.avgTorqueCount > 0
        ? Math.round((m.avgTorqueSum / m.avgTorqueCount) * 10) / 10
        : null,
  }));

  return {
    opsAnalyzed: rows.length,
    avgLineSpeedM_S: avgSpeed,
    avgRecipeLineSpeedM_S: avgRecipe,
    lineSpeedRatioPct:
      avgSpeed !== null && avgRecipe ? (avgSpeed / avgRecipe) * 100 : null,
    spoolWireUsedM: spoolUsedTotal,
    spoolWirePerM2: spoolPerM2,
    plannedWirePerM2,
    spoolVsPlanDeltaPct,
    avgAdherencePct: avgAdherence,
    opsFullyAdherent: adhRows.filter(
      (r) => (r.adherence_pct as number) >= adherenceTarget
    ).length,
    opsDeviated: adhRows.filter(
      (r) => (r.adherence_pct as number) < adherenceTarget
    ).length,
    totalStops,
    avgStopsPerOp: rows.length > 0 ? totalStops / rows.length : null,
    avgStopDurationMin: totalStops > 0 ? totalStopMin / totalStops : null,
    longestStopMin: longest ? longest.d : null,
    longestStopOpId: longest ? longest.op : null,
    totalStopHours: totalStopMin / 60,
    retractionHours: retractionMin / 60,
    mtbsHours:
      totalStops > 0 && totalActiveMin > 0
        ? totalActiveMin / 60 / totalStops
        : null,
    topStopCategory: categories[0]?.category ?? null,
    categories,
    motorPeaks,
    worstOps: [...rows]
      .filter((r) => r.stop_minutes > 0)
      .sort((a, b) => b.stop_minutes - a.stop_minutes)
      .slice(0, 6),
    rows,
  };
}
