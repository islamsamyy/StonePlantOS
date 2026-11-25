import {
  analyzeTelemetryStops,
  comparePlannedVsActualRecipe,
  extractFinalSpoolsAtRecipeSpeed,
  type RecipeStepInputRow,
} from "./machine-log";
import {
  analyzeCuttingDirection,
  computeWireUsedAcrossDirections,
} from "./cutting-direction";

export interface AdvancedOpInput {
  operation_id: number | null;
  area_m2: number | null;
  a1_length_m: number | null;
  a2_length_m: number | null;
  line_m: number | null;
  hours: number | null;
}

export interface AdvancedStopInput {
  operation_id: number;
  stop_no: number;
  duration_min: number | null;
  category: string | null;
}

export interface AdvancedDetailsInput {
  operation_id: number;
  a1_length_end_m: number | null;
  a2_length_end_m: number | null;
}

export type TelemetryPoint = { ts: string; channels: Record<string, number> };

export interface OperationAdvancedRow {
  operation_id: number;
  avg_line_speed_m_s: number | null;
  recipe_line_speed_m_s: number | null;
  line_speed_ratio_pct: number | null;
  spool_wire_used_m: number | null;
  spool_wire_per_m2: number | null;
  adherence_pct: number | null;
  stop_count: number;
  stop_minutes: number;
  longest_stop_min: number;
  retraction_min: number;
}

export interface StopCategoryBreakdown {
  category: string;
  count: number;
  minutes: number;
  pct: number;
}

export interface MotorPeakStat {
  motor: string;
  maxTempC: number | null;
  maxTempOpId: number | null;
  maxTorquePct: number | null;
  maxTorqueSigned: number | null;
  maxTorqueOpId: number | null;
  avgTorquePct: number | null;
}

export interface AdvancedKpiSummary {
  opsAnalyzed: number;
  avgLineSpeedM_S: number | null;
  avgRecipeLineSpeedM_S: number | null;
  lineSpeedRatioPct: number | null;
  spoolWireUsedM: number | null;
  spoolWirePerM2: number | null;
  plannedWirePerM2: number | null;
  spoolVsPlanDeltaPct: number | null;
  avgAdherencePct: number | null;
  opsFullyAdherent: number;
  opsDeviated: number;
  totalStops: number;
  avgStopsPerOp: number | null;
  avgStopDurationMin: number | null;
  longestStopMin: number | null;
  longestStopOpId: number | null;
  totalStopHours: number | null;
  retractionHours: number | null;
  mtbsHours: number | null; // mean active time between stops
  topStopCategory: string | null;
  categories: StopCategoryBreakdown[];
  motorPeaks: MotorPeakStat[];
  worstOps: OperationAdvancedRow[];
  rows: OperationAdvancedRow[];
}

const mean = (xs: number[]): number | null =>
  xs.length > 0 ? xs.reduce((a, b) => a + b, 0) / xs.length : null;

function activeLineSpeed(points: TelemetryPoint[]): number | null {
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
 * Computes per-motor peak temperature (°C) and peak torque magnitude (%) across a set of operations.
 */
export function computeMotorPeaks(
  ops: Array<{ operation_id: number | null }>,
  telemByOp: Map<number, TelemetryPoint[]>
): MotorPeakStat[] {
  const motorSpecs: Array<{
    motor: string;
    tempRe: RegExp;
    torqueRe: RegExp | null;
    required?: boolean;
  }> = [
    { motor: "Main 1", tempRe: /^main\s*1[\s_]+motor[\s_]+temp$/i, torqueRe: /^main\s*1(?:[\s_]+actual)?[\s_]+torque$/i, required: true },
    { motor: "Main 2", tempRe: /^(?:main\s*2[\s_]+motor[\s_]+temp|main\s*3[\s_]+motor[\s_]+temp\s*\(2\))$/i, torqueRe: /^main\s*2(?:[\s_]+actual)?[\s_]+torque$/i, required: true },
    { motor: "Main 3", tempRe: /^main\s*3[\s_]+motor[\s_]+temp$/i, torqueRe: /^main\s*3(?:[\s_]+actual)?[\s_]+torque$/i, required: true },
    { motor: "Main 4", tempRe: /^main\s*4[\s_]+motor[\s_]+temp$/i, torqueRe: /^main\s*4(?:[\s_]+actual)?[\s_]+torque$/i, required: true },
    { motor: "Winder A1", tempRe: /^winder\s*a1[\s_]+motor[\s_]+temp$/i, torqueRe: null },
    { motor: "Winder A2", tempRe: /^winder\s*a2[\s_]+motor[\s_]+temp$/i, torqueRe: null },
    { motor: "Winder B1", tempRe: /^winder\s*b1[\s_]+motor[\s_]+temp$/i, torqueRe: null },
    { motor: "Winder B2", tempRe: /^winder\s*b2[\s_]+motor[\s_]+temp$/i, torqueRe: null },
  ];

  const motorPeaks: MotorPeakStat[] = [];
  for (const spec of motorSpecs) {
    let maxTempC: number | null = null;
    let maxTempOpId: number | null = null;
    let maxTorquePct: number | null = null;
    let maxTorqueSigned: number | null = null;
    let maxTorqueOpId: number | null = null;
    let torqueAbsSum = 0;
    let torqueCount = 0;

    for (const op of ops) {
      if (op.operation_id === null) continue;
      const pts = telemByOp.get(op.operation_id) ?? [];
      for (const pt of pts) {
        for (const [k, v] of Object.entries(pt.channels)) {
          if (typeof v !== "number" || !Number.isFinite(v)) continue;
          if (spec.tempRe.test(k) && v > 0) {
            if (maxTempC === null || v > maxTempC) {
              maxTempC = v;
              maxTempOpId = op.operation_id;
            }
          } else if (spec.torqueRe && spec.torqueRe.test(k)) {
            const absV = Math.abs(v);
            if (maxTorquePct === null || absV > maxTorquePct) {
              maxTorquePct = absV;
              maxTorqueSigned = v;
              maxTorqueOpId = op.operation_id;
            }
            if (absV > 5) {
              torqueAbsSum += absV;
              torqueCount += 1;
            }
          }
        }
      }
    }

    if (spec.required || maxTempC !== null || maxTorquePct !== null) {
      motorPeaks.push({
        motor: spec.motor,
        maxTempC: maxTempC !== null ? Math.round(maxTempC * 10) / 10 : null,
        maxTempOpId,
        maxTorquePct: maxTorquePct !== null ? Math.round(maxTorquePct * 10) / 10 : null,
        maxTorqueSigned: maxTorqueSigned !== null ? Math.round(maxTorqueSigned * 10) / 10 : null,
        maxTorqueOpId,
        avgTorquePct: torqueCount > 0 ? Math.round((torqueAbsSum / torqueCount) * 10) / 10 : null,
      });
    }
  }
  return motorPeaks;
}

/**
 * Builds the "advanced" dashboard KPIs: true active wire speed, spool-based wire m/m²,
 * recipe adherence, and in-operation stop analytics (category, MTBS, longest stop).
 */
export function computeAdvancedKpis(args: {
  ops: AdvancedOpInput[];
  telemByOp: Map<number, TelemetryPoint[]>;
  stepsByOp: Map<number, RecipeStepInputRow[]>;
  details: AdvancedDetailsInput[];
  stops: AdvancedStopInput[];
  plannedLineCostByOp?: Map<number, number>;
  adherenceTargetPct?: number;
}): AdvancedKpiSummary {
  const adherenceTarget = args.adherenceTargetPct ?? 90;
  const detailsByOp = new Map(args.details.map((d) => [d.operation_id, d]));
  const stopsByOp = new Map<number, AdvancedStopInput[]>();
  for (const s of args.stops) {
    const l = stopsByOp.get(s.operation_id) ?? [];
    l.push(s);
    stopsByOp.set(s.operation_id, l);
  }

  const rows: OperationAdvancedRow[] = [];
  let totalActiveMin = 0;

  for (const op of args.ops) {
    if (op.operation_id === null) continue;
    const id = op.operation_id;
    const pts = args.telemByOp.get(id) ?? [];
    const steps = args.stepsByOp.get(id) ?? [];
    const dbStops = stopsByOp.get(id) ?? [];

    const analysis = pts.length > 0 ? analyzeTelemetryStops(pts) : null;
    const telemStopDur = analysis?.in_operation_stops.map((s) => s.duration_min) ?? [];
    const dbDur = dbStops.map((s) => Number(s.duration_min ?? 0));
    // Persisted stops (manual + saved telemetry) win when present
    const durations = dbDur.length > 0 ? dbDur : telemStopDur;

    const recipeSpeeds = steps
      .map((s) => s.line_vel_m_s)
      .filter((v): v is number => typeof v === "number" && v > 0);
    const recipeSpeed = recipeSpeeds.length > 0 ? Math.max(...recipeSpeeds) : null;
    const avgSpeed = pts.length > 0 ? activeLineSpeed(pts) : null;

    let adherence: number | null = null;
    if (pts.length > 0 && steps.length > 1) {
      const rc = comparePlannedVsActualRecipe(steps, pts);
      adherence = rc.adherence_pct;
    }

    let spoolUsed: number | null = null;
    const det = detailsByOp.get(id);
    const snap = pts.length > 0 ? extractFinalSpoolsAtRecipeSpeed(pts, steps) : null;
    const endA1 = snap?.a1_end_m ?? det?.a1_length_end_m ?? null;
    const endA2 = snap?.a2_end_m ?? det?.a2_length_end_m ?? null;
    if (op.a1_length_m !== null && endA1 !== null) {
      spoolUsed = Math.abs(op.a1_length_m - endA1);
    } else if (op.a2_length_m !== null && endA2 !== null) {
      spoolUsed = Math.abs(endA2 - op.a2_length_m);
    }
    // After a cutting-direction reversal wire used keeps accumulating (never "un-used")
    if (pts.length > 0) {
      const dir = analyzeCuttingDirection(pts, {
        strokeLengthM: steps.find((s) => (s.for_length_m ?? 0) > 0)?.for_length_m ?? null,
      });
      if (dir.direction_changed) {
        const w = computeWireUsedAcrossDirections(
          dir,
          { a1: op.a1_length_m, a2: op.a2_length_m },
          { a1: endA1, a2: endA2 }
        );
        if (w.total_m !== null) spoolUsed = w.total_m;
      }
    }
    const spoolPerM2 =
      spoolUsed !== null && op.area_m2 !== null && op.area_m2 > 0
        ? spoolUsed / op.area_m2
        : null;

    if (analysis) totalActiveMin += analysis.active_cutting_minutes;

    rows.push({
      operation_id: id,
      avg_line_speed_m_s: avgSpeed !== null ? Math.round(avgSpeed * 100) / 100 : null,
      recipe_line_speed_m_s: recipeSpeed,
      line_speed_ratio_pct:
        avgSpeed !== null && recipeSpeed ? (avgSpeed / recipeSpeed) * 100 : null,
      spool_wire_used_m: spoolUsed,
      spool_wire_per_m2: spoolPerM2,
      adherence_pct: adherence,
      stop_count: durations.length,
      stop_minutes: durations.reduce((a, b) => a + b, 0),
      longest_stop_min: durations.length > 0 ? Math.max(...durations) : 0,
      retraction_min: analysis?.retraction_minutes ?? 0,
    });
  }

  // Aggregates
  const speedRows = rows.filter((r) => r.avg_line_speed_m_s !== null);
  const recipeRows = rows.filter((r) => r.recipe_line_speed_m_s !== null && r.avg_line_speed_m_s !== null);
  const avgSpeed = mean(speedRows.map((r) => r.avg_line_speed_m_s as number));
  const avgRecipe = mean(recipeRows.map((r) => r.recipe_line_speed_m_s as number));

  const spoolRows = rows.filter((r) => r.spool_wire_used_m !== null);
  const spoolUsedTotal = spoolRows.length > 0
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
  const plannedSpool = plannedCount > 0
    ? spoolRows
        .filter((r) => (args.plannedLineCostByOp?.get(r.operation_id) ?? 0) > 0)
        .reduce((a, r) => a + (r.spool_wire_used_m as number), 0)
    : null;
  const plannedArea = plannedCount > 0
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
    } else if (r.stop_count > 0) {
      const pts = args.telemByOp.get(r.operation_id) ?? [];
      for (const s of analyzeTelemetryStops(pts).in_operation_stops) {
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
  const motorPeaks = computeMotorPeaks(args.ops, args.telemByOp);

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
    opsFullyAdherent: adhRows.filter((r) => (r.adherence_pct as number) >= adherenceTarget).length,
    opsDeviated: adhRows.filter((r) => (r.adherence_pct as number) < adherenceTarget).length,
    totalStops,
    avgStopsPerOp: rows.length > 0 ? totalStops / rows.length : null,
    avgStopDurationMin: totalStops > 0 ? totalStopMin / totalStops : null,
    longestStopMin: longest ? longest.d : null,
    longestStopOpId: longest ? longest.op : null,
    totalStopHours: totalStopMin / 60,
    retractionHours: retractionMin / 60,
    mtbsHours: totalStops > 0 && totalActiveMin > 0 ? totalActiveMin / 60 / totalStops : null,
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
