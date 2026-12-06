import Papa from "papaparse";
import {
  cleanNumber,
  cleanInteger,
  cleanText,
  cleanTime,
  addDays,
} from "./clean";
import type { ValidationCheck } from "./ingest";
import { analyzeCuttingDirection } from "./cutting-direction";

export interface MachineHeaderJob {
  cutting_number: string | null;
  cutting_start_time: string | null;
  marble_length_mm: number | null;
  marble_width_mm: number | null;
  marble_height_mm: number | null;
  marble_hardness: number | null;
  planned_minutes: number | null;
  acc_time_s: number | null;
  jerk_time_s: number | null;
  extra_cycle: number | null;
  max_slices: number | null;
  planned_line_cost_m: number | null;
  planned_line_cost_avg_m_m2: number | null;
  web_length_m: number | null;
  start_pos_mm: number | null;
  end_pos_mm: number | null;
  line_length_a1_m: number | null;
  line_length_a2_m: number | null;
  line_length_b1_m: number;
  line_length_b2_m: number;
  line_length_a1_end_m?: number | null;
  line_length_a2_end_m?: number | null;
  line_length_b1_end_m?: number | null;
  line_length_b2_end_m?: number | null;
  planned_area_m2: number | null;
}

export interface MachineStepRow {
  operation_id: number;
  step_no: number;
  feed_pos_mm: number;
  feed_vel_mm_min: number;
  line_vel_m_s: number;
  for_length_m: number;
  back_length_m: number;
  a1_tension_n: number;
  a2_tension_n: number;
  b1_tension_n: number;
  b2_tension_n: number;
  swing_angle_d: number;
  swing_velo_d_min: number;
  machine_cost_time_min: number;
  machine_cost_line_m: number;
  machine_avg_line_m_min: number;
}

export interface TelemetryBucketRow {
  operation_id: number;
  ts: string;
  channels: Record<string, number>;
}

export interface InOperationStopEvent {
  stop_no: number;
  stopped_at: string; // HH:MM:SS (وقف امتى أثناء العملية)
  resumed_at: string; // HH:MM:SS (بدأ امتى أثناء العملية)
  stopped_at_iso: string; // YYYY-MM-DDTHH:MM:SS
  resumed_at_iso: string; // YYYY-MM-DDTHH:MM:SS
  duration_min: number; // مدة التوقف بالدقائق
  feed_pos_mm: number | null; // عمق القطع عند التوقف (mm)
}

export interface TelemetryStopAnalysis {
  in_operation_stops: InOperationStopEvent[];
  active_cutting_minutes: number;
  in_operation_stop_minutes: number;
  retraction_minutes: number;
  elapsed_minutes: number;
  active_cutting_efficiency_pct: number | null;
}

export interface FinalSpoolSnapshot {
  a1_end_m: number | null;
  a2_end_m: number | null;
  b1_end_m: number | null;
  b2_end_m: number | null;
  captured_at: string | null; // HH:MM:SS
  line_vel_m_s: number | null;
  recipe_line_vel_m_s: number | null;
  source: "telemetry_recipe_speed" | "telemetry_last_active" | "none";
}

export type RecipeStepAdherenceStatus =
  | "baseline"
  | "matched"
  | "deviated"
  | "partial"
  | "not_reached";

export interface RecipeStepComparisonRow {
  step_no: number;
  planned_start_pos_mm: number;
  planned_end_pos_mm: number;
  planned_span_mm: number;
  actual_cut_start_mm: number | null;
  actual_cut_end_mm: number | null;
  actual_abs_start_mm: number | null;
  actual_abs_end_mm: number | null;
  actual_span_mm: number | null;
  completion_pct: number;
  entered_at: string | null;
  exited_at: string | null;
  planned_feed_vel_mm_min: number;
  planned_ramp_feed_vel_mm_min: number;
  actual_feed_vel_mm_min: number | null;
  feed_vel_diff_pct: number | null;
  planned_line_vel_m_s: number;
  actual_line_vel_m_s: number | null;
  planned_for_length_m: number;
  planned_back_length_m: number;
  actual_for_length_m: number | null;
  actual_back_length_m: number | null;
  planned_a1_tension_n: number | null;
  planned_a2_tension_n: number | null;
  actual_a1_tension_n: number | null;
  actual_a2_tension_n: number | null;
  planned_time_min: number;
  actual_active_time_min: number | null;
  actual_stop_time_min: number | null;
  actual_elapsed_time_min: number | null;
  time_diff_min: number | null;
  status: RecipeStepAdherenceStatus;
  deviation_notes: string[];
}

export interface RecipeComparisonSummary {
  steps: RecipeStepComparisonRow[];
  active_steps_planned: number;
  steps_reached: number;
  steps_completed: number;
  steps_matched: number;
  steps_deviated: number;
  adherence_pct: number | null;
  planned_end_pos_mm: number;
  actual_max_cut_pos_mm: number | null;
  actual_start_abs_pos_mm: number | null;
  actual_end_abs_pos_mm: number | null;
  planned_total_time_min: number;
  actual_active_time_min: number;
  actual_stop_time_min: number;
  actual_elapsed_time_min: number;
}

export interface MachineLogParseResult {
  kind: "machine_log";
  operation_id: number;
  started_at: string;
  ended_at: string | null;
  status: "running" | "completed" | "aborted";
  rows_read: number;
  rows_accepted: number;
  rows_rejected: number;
  raw_telemetry_rows: number;
  header: MachineHeaderJob;
  steps: MachineStepRow[];
  telemetry: TelemetryBucketRow[];
  in_operation_stops: InOperationStopEvent[];
  active_cutting_minutes: number;
  in_operation_stop_minutes: number;
  retraction_minutes: number;
  recipe_comparison: RecipeComparisonSummary;
  checks: ValidationCheck[];
  cleaned_csv: string;
}

const KEPT_HEADER_KEYS = new Set([
  "cutting start time",
  "time need",
  "line cost",
  "line cost avg",
  "start position",
  "end position",
  "line length a1",
  "line length a2",
  "line length b1",
  "line length b2",
]);

const ALLOWED_FOOTER_KEYS = new Set([
  "cutting end time",
  "line length a1",
  "line length a2",
  "line length b1",
  "line length b2",
  "active cutting time",
  "in-operation stop time",
  "in-operation stops count",
]);

const IGNORED_MACHINE_LOG_KEYS = new Set([
  "cutting number",
  "marble length",
  "marble width",
  "marble height",
  "marble hardness",
  "acc time",
  "jerk time",
  "extra cycle",
  "max slices",
  "web length",
  "primary recipe",
  "cutting start",
  "cutting end",
  "in-operation stop #",
  "stop #",
]);

function isIgnoredMachineLogKey(keyLower: string): boolean {
  return (
    IGNORED_MACHINE_LOG_KEYS.has(keyLower) ||
    /^column\d+$/i.test(keyLower) ||
    isAnnotationCell(keyLower)
  );
}

function isAnnotationCell(val: string | null | undefined): boolean {
  if (!val) return false;
  return /^(right info|false info)$/i.test(val.trim());
}

function trimTrailingEmpty(cells: string[]): string[] {
  const copy = cells.map((c) => (isAnnotationCell(c) ? "" : c.trim()));
  while (copy.length > 0 && copy[copy.length - 1] === "") {
    copy.pop();
  }
  return copy;
}

export function isMachineLog(csvText: string): boolean {
  const nonEmptyLines = csvText
    .replace(/^\uFEFF/, "")
    .split(/\r?\n/)
    .map((l) => l.replace(/,+$/, "").trim())
    .filter((l) => l.length > 0)
    .slice(0, 40);
  if (nonEmptyLines.length === 0) return false;

  const firstLower = nonEmptyLines[0].toLowerCase();
  if (firstLower.startsWith("cutting number")) {
    return true;
  }

  // Detect machine logs (including those starting with Column1,Column2... or Cutting Start Time)
  const hasMachineHeaderKey = nonEmptyLines.some((l) => {
    const lower = l.toLowerCase();
    return (
      lower.startsWith("cutting start time,") ||
      lower.startsWith("cutting number,")
    );
  });
  const hasStepRow = nonEmptyLines.some((l) => {
    const lower = l.toLowerCase();
    return lower.startsWith("step,") && lower.includes("feed position");
  });
  return hasMachineHeaderKey && hasStepRow;
}

function normalizeTelemetryHeaderChannelNames(rawHeaderCells: string[]): {
  headerCells: string[];
  channelNames: string[];
  renamedColumns: Array<{ from: string; to: string }>;
} {
  const hasExplicitMain2MotorTemp = rawHeaderCells
    .slice(1)
    .some((c) => (cleanText(c) ?? "").toLowerCase() === "main2 motor temp");

  const headerCells: string[] = [rawHeaderCells[0] ?? "Time"];
  const channelNames: string[] = [];
  const seenNames = new Map<string, number>();
  const renamedColumns: Array<{ from: string; to: string }> = [];

  for (let c = 1; c < rawHeaderCells.length; c++) {
    const baseName = cleanText(rawHeaderCells[c]);
    if (!baseName) {
      const fallback = `Channel_${c}`;
      headerCells.push(fallback);
      channelNames.push(fallback);
      continue;
    }
    const count = (seenNames.get(baseName) ?? 0) + 1;
    seenNames.set(baseName, count);
    if (count > 1) {
      const renamed =
        baseName.toLowerCase() === "main3 motor temp" &&
        count === 2 &&
        !hasExplicitMain2MotorTemp
          ? "Main2 Motor Temp"
          : `${baseName} (${count})`;
      headerCells.push(renamed);
      channelNames.push(renamed);
      renamedColumns.push({ from: baseName, to: renamed });
    } else {
      headerCells.push(baseName);
      channelNames.push(baseName);
    }
  }

  return { headerCells, channelNames, renamedColumns };
}

function getChannelByPattern(
  channels: Record<string, number>,
  pattern: RegExp
): { found: boolean; value: number } {
  for (const [k, v] of Object.entries(channels)) {
    if (pattern.test(k) && typeof v === "number" && Number.isFinite(v)) {
      return { found: true, value: v };
    }
  }
  return { found: false, value: 0 };
}

/**
 * Aggregates reciprocating wire line velocity samples within a 1-minute bucket:
 * - Returns 0 when the majority of the minute is stopped (|v| <= 0.05) so stop detection stays accurate.
 * - Otherwise averages the steady-state active speed magnitude (|v| >= 80% of bucket peak),
 *   preventing +22/-22 direction reversals and stop-edge zeros from dragging down the speed.
 */
function aggregateBucketLineVelocity(values: number[]): number {
  if (values.length === 0) return 0;
  const active = values
    .map((v) => Math.abs(v))
    .filter((v) => Number.isFinite(v) && v > 0.05);
  if (active.length === 0 || active.length * 2 < values.length) {
    return 0;
  }
  const peak = Math.max(...active);
  const steady = active.filter((v) => v >= peak * 0.8);
  const pool = steady.length > 0 ? steady : active;
  const mean = pool.reduce((a, b) => a + b, 0) / pool.length;
  return Math.round(mean * 10000) / 10000;
}

/**
 * Aggregates feed velocity samples within a 1-minute bucket without letting
 * partial stop-edge zeros pull down active cutting speed, while still returning 0
 * when the majority of the minute is stopped.
 */
function aggregateBucketFeedVelocity(values: number[]): number {
  if (values.length === 0) return 0;
  const retracting = values.filter((v) => Number.isFinite(v) && v < -0.005);
  if (retracting.length * 2 >= values.length && retracting.length > 0) {
    const mean = retracting.reduce((a, b) => a + b, 0) / retracting.length;
    return Math.round(mean * 10000) / 10000;
  }
  const cutting = values.filter((v) => Number.isFinite(v) && v > 0.005);
  if (cutting.length * 2 >= values.length && cutting.length > 0) {
    const mean = cutting.reduce((a, b) => a + b, 0) / cutting.length;
    return Math.round(mean * 10000) / 10000;
  }
  return 0;
}

function popStdDevLocal(values: number[]): number {
  if (values.length < 2) return 0;
  const mean = values.reduce((a, b) => a + b, 0) / values.length;
  const variance =
    values.reduce((acc, v) => acc + (v - mean) * (v - mean), 0) / values.length;
  return Math.sqrt(variance);
}

/**
 * Shared 1-minute bucket aggregator used by BOTH `parseMachineLogCsv` and `/api/telemetry/live`.
 * Preserves all existing raw channel keys identically while appending high-resolution 5s wire
 * stability channels (`Dancer A1/A2 Peak`, `Dancer A1/A2 Std`, `Tension A1/A2 Dev`,
 * `Tension Imbalance`, reversal-filtered `Steady Torque Avg`, and `Torque Imbalance`).
 */
export function aggregateMinuteBucketChannels(
  rawSamples: Array<Record<string, number>>,
  plannedTensionN?: number | null
): Record<string, number> {
  if (!rawSamples || rawSamples.length === 0) return {};

  const targetTension =
    typeof plannedTensionN === "number" && plannedTensionN > 20
      ? plannedTensionN
      : 180;

  const sums: Record<string, number> = {};
  const counts: Record<string, number> = {};
  const peakTorques: Record<string, number> = {};
  const maxTemps: Record<string, number> = {};
  const lineVelSamples: Record<string, number[]> = {};
  const feedVelSamples: Record<string, number[]> = {};

  for (const sample of rawSamples) {
    for (const [k, v] of Object.entries(sample)) {
      if (typeof v !== "number" || !Number.isFinite(v)) continue;
      sums[k] = (sums[k] ?? 0) + v;
      counts[k] = (counts[k] ?? 0) + 1;
      if (/torque/i.test(k)) {
        const prevPeak = peakTorques[k];
        if (prevPeak === undefined || Math.abs(v) > Math.abs(prevPeak)) {
          peakTorques[k] = v;
        }
      } else if (/temp/i.test(k)) {
        const prevMax = maxTemps[k];
        if (prevMax === undefined || v > prevMax) {
          maxTemps[k] = v;
        }
      } else if (/^line (?:actual )?vel/i.test(k)) {
        (lineVelSamples[k] ??= []).push(v);
      } else if (/^feed (?:actual )?vel/i.test(k)) {
        (feedVelSamples[k] ??= []).push(v);
      }
    }
  }

  const aggChannels: Record<string, number> = {};
  for (const [k, sum] of Object.entries(sums)) {
    const cnt = counts[k] || 1;
    if (/torque/i.test(k) && peakTorques[k] !== undefined) {
      aggChannels[k] = Math.round(peakTorques[k] * 10000) / 10000;
    } else if (/temp/i.test(k) && maxTemps[k] !== undefined) {
      aggChannels[k] = Math.round(maxTemps[k] * 10000) / 10000;
    } else if (/^line (?:actual )?vel/i.test(k) && lineVelSamples[k] !== undefined) {
      aggChannels[k] = aggregateBucketLineVelocity(lineVelSamples[k]);
    } else if (/^feed (?:actual )?vel/i.test(k) && feedVelSamples[k] !== undefined) {
      aggChannels[k] = aggregateBucketFeedVelocity(feedVelSamples[k]);
    } else {
      aggChannels[k] = Math.round((sum / cnt) * 10000) / 10000;
    }
  }

  // Derive high-resolution 5s wire stability channels from active cutting samples
  const activeSamples = rawSamples.filter((s) => {
    const fv = getChannelByPattern(s, /^feed (?:actual )?vel/i);
    const lv = getChannelByPattern(s, /^line (?:actual )?vel/i);
    return (!fv.found || fv.value > 0.005) && (!lv.found || Math.abs(lv.value) > 0.05);
  });
  const pool = activeSamples.length > 0 ? activeSamples : rawSamples;

  const dancerA1: number[] = [];
  const dancerA2: number[] = [];
  const tensionA1Devs: number[] = [];
  const tensionA2Devs: number[] = [];
  const tensionImbs: number[] = [];
  const activeLineMags: number[] = [];

  for (const s of pool) {
    const d1 = getChannelByPattern(s, /^dancer a1$/i);
    const d2 = getChannelByPattern(s, /^dancer a2$/i);
    if (d1.found) dancerA1.push(d1.value);
    if (d2.found) dancerA2.push(d2.value);

    const t1 = getChannelByPattern(s, /^tension a1$/i);
    const t2 = getChannelByPattern(s, /^tension a2$/i);
    if (t1.found && t1.value > 0) tensionA1Devs.push(Math.abs(t1.value - targetTension));
    if (t2.found && t2.value > 0) tensionA2Devs.push(Math.abs(t2.value - targetTension));
    if (t1.found && t2.found && t1.value > 0 && t2.value > 0) {
      tensionImbs.push(Math.abs(t1.value - t2.value));
    }

    const lv = getChannelByPattern(s, /^line (?:actual )?vel/i);
    if (lv.found && Math.abs(lv.value) > 1.0) {
      activeLineMags.push(Math.abs(lv.value));
    }
  }

  const r4 = (v: number) => Math.round(v * 10000) / 10000;
  if (dancerA1.length > 0) {
    aggChannels["Dancer A1 Peak"] = r4(Math.max(...dancerA1.map((v) => Math.abs(v))));
    aggChannels["Dancer A1 Std"] = r4(popStdDevLocal(dancerA1));
  }
  if (dancerA2.length > 0) {
    aggChannels["Dancer A2 Peak"] = r4(Math.max(...dancerA2.map((v) => Math.abs(v))));
    aggChannels["Dancer A2 Std"] = r4(popStdDevLocal(dancerA2));
  }
  if (tensionA1Devs.length > 0) {
    aggChannels["Tension A1 Dev"] = r4(Math.max(...tensionA1Devs));
  }
  if (tensionA2Devs.length > 0) {
    aggChannels["Tension A2 Dev"] = r4(Math.max(...tensionA2Devs));
  }
  if (tensionImbs.length > 0) {
    aggChannels["Tension Imbalance"] = r4(Math.max(...tensionImbs));
  }

  // Reversal-filtered steady-state cutting torque & inter-motor spread:
  // Exclude both zero-crossing reversals AND immediate post-reversal acceleration surges
  // (|lv(t) - lv(t-1)| > 1.5 m/s or sign flip vs previous sample).
  if (activeLineMags.length > 0) {
    const sortedLv = [...activeLineMags].sort((a, b) => a - b);
    const p90Lv = sortedLv[Math.floor((sortedLv.length - 1) * 0.9)];
    const steadyLvFloor = p90Lv * 0.85;
    const steadyTorqueMeans: number[] = [];
    const steadyTorqueSpreads: number[] = [];

    for (let i = 0; i < rawSamples.length; i++) {
      const s = rawSamples[i];
      const fv = getChannelByPattern(s, /^feed (?:actual )?vel/i);
      const lv = getChannelByPattern(s, /^line (?:actual )?vel/i);
      if (fv.found && fv.value <= 0.005) continue;
      if (!lv.found || Math.abs(lv.value) < steadyLvFloor) continue;

      const prevLv =
        i > 0
          ? getChannelByPattern(rawSamples[i - 1], /^line (?:actual )?vel/i)
          : { found: false, value: 0 };

      const prevIsTransition =
        prevLv.found &&
        (Math.abs(prevLv.value) <= 1.0 ||
          Math.sign(prevLv.value) !== Math.sign(lv.value) ||
          Math.abs(lv.value - prevLv.value) > 1.5);

      if (prevIsTransition) continue;

      const mainMags: number[] = [];
      for (const [k, v] of Object.entries(s)) {
        if (/^main[1-4]\s*torque/i.test(k) && Number.isFinite(v) && Math.abs(v) > 0.01) {
          mainMags.push(Math.abs(v));
        }
      }
      if (mainMags.length > 0) {
        steadyTorqueMeans.push(mainMags.reduce((a, b) => a + b, 0) / mainMags.length);
        if (mainMags.length >= 2) {
          steadyTorqueSpreads.push(Math.max(...mainMags) - Math.min(...mainMags));
        }
      }
    }

    if (steadyTorqueMeans.length > 0) {
      aggChannels["Steady Torque Avg"] = r4(
        steadyTorqueMeans.reduce((a, b) => a + b, 0) / steadyTorqueMeans.length
      );
    }
    if (steadyTorqueSpreads.length > 0) {
      aggChannels["Torque Imbalance"] = r4(Math.max(...steadyTorqueSpreads));
    }
  }

  return aggChannels;
}

/**
 * Computes the steady-state active wire line speed (m/s) across a step's active cutting points,
 * excluding stopped (0) readings, brief reversal zero-crossings, and legacy signed-cancellation buckets.
 */
function computeSteadyActiveLineSpeed(values: Array<number | null>): number | null {
  const active = values.filter(
    (v): v is number => v !== null && Number.isFinite(v) && v > 0.05
  );
  if (active.length === 0) return null;
  if (active.length < 3) {
    const mean = active.reduce((a, b) => a + b, 0) / active.length;
    return Math.round(mean * 100) / 100;
  }
  const sorted = [...active].sort((a, b) => a - b);
  const p90 = sorted[Math.floor((sorted.length - 1) * 0.9)];
  const steady = active.filter((v) => v >= p90 * 0.8);
  const pool = steady.length > 0 ? steady : active;
  const mean = pool.reduce((a, b) => a + b, 0) / pool.length;
  return Math.round(mean * 100) / 100;
}

/**
 * Captures the final Winder A1 / A2 (and B1 / B2) spool lengths at the LAST telemetry row
 * where `|Line Velocity|` matched the planned recipe line speed (e.g., ~22 m/s) during active cutting.
 * This avoids post-cut wire rewind/retraction distortion in the footer and yields accurate
 * actual wire consumption (m) and m/m² per stone block.
 */
export function extractFinalSpoolsAtRecipeSpeed(
  points: Array<{
    ts: string;
    channels: Record<string, number>;
  }>,
  steps: Array<{ line_vel_m_s?: number | null }>
): FinalSpoolSnapshot {
  const empty: FinalSpoolSnapshot = {
    a1_end_m: null,
    a2_end_m: null,
    b1_end_m: null,
    b2_end_m: null,
    captured_at: null,
    line_vel_m_s: null,
    recipe_line_vel_m_s: null,
    source: "none",
  };
  if (points.length === 0) return empty;

  const recipeSpeeds = steps
    .map((s) => s.line_vel_m_s)
    .filter((v): v is number => typeof v === "number" && Number.isFinite(v) && v > 0);
  const minRecipeSpeed =
    recipeSpeeds.length > 0 ? Math.min(...recipeSpeeds) : null;
  const maxRecipeSpeed =
    recipeSpeeds.length > 0 ? Math.max(...recipeSpeeds) : null;
  const targetRecipeSpeed =
    recipeSpeeds.length > 0 ? recipeSpeeds[recipeSpeeds.length - 1] : null;

  const readSpools = (ch: Record<string, number>) => {
    const a1 = getChannelByPattern(ch, /^winder\s*a1\s*length/i);
    const a2 = getChannelByPattern(ch, /^winder\s*a2\s*length/i);
    const b1 = getChannelByPattern(ch, /^winder\s*b1\s*length/i);
    const b2 = getChannelByPattern(ch, /^winder\s*b2\s*length/i);
    const hasA =
      (a1.found && a1.value > 0) ||
      (a2.found && a2.value > 0) ||
      (a1.found && a2.found && a1.value + a2.value > 0);
    return { a1, a2, b1, b2, hasA };
  };

  // Pass 1: Last row where |Line Velocity| matches the planned recipe speed (±15%) and not retracting
  if (minRecipeSpeed !== null && maxRecipeSpeed !== null) {
    for (let i = points.length - 1; i >= 0; i--) {
      const pt = points[i];
      const lineVel = getChannelByPattern(pt.channels, /^line (?:actual )?vel/i);
      const feedVel = getChannelByPattern(pt.channels, /^feed (?:actual )?vel/i);
      if (!lineVel.found) continue;
      if (feedVel.found && feedVel.value < -0.005) continue;
      const absLv = Math.abs(lineVel.value);
      if (absLv >= minRecipeSpeed * 0.85 && absLv <= maxRecipeSpeed * 1.15) {
        const sp = readSpools(pt.channels);
        if (sp.hasA) {
          return {
            a1_end_m: sp.a1.found ? Math.round(sp.a1.value * 100) / 100 : null,
            a2_end_m: sp.a2.found ? Math.round(sp.a2.value * 100) / 100 : null,
            b1_end_m: sp.b1.found ? Math.round(sp.b1.value * 100) / 100 : null,
            b2_end_m: sp.b2.found ? Math.round(sp.b2.value * 100) / 100 : null,
            captured_at: extractTimePart(pt.ts),
            line_vel_m_s: Math.round(absLv * 100) / 100,
            recipe_line_vel_m_s: targetRecipeSpeed,
            source: "telemetry_recipe_speed",
          };
        }
      }
    }
  }

  // Pass 2 (fallback for legacy buckets or logs without recipe speeds):
  // Last active cutting row (Feed Velocity > 0.005 and |Line Velocity| > 0.05) with Winder A1/A2
  for (let i = points.length - 1; i >= 0; i--) {
    const pt = points[i];
    const lineVel = getChannelByPattern(pt.channels, /^line (?:actual )?vel/i);
    const feedVel = getChannelByPattern(pt.channels, /^feed (?:actual )?vel/i);
    const absLv = lineVel.found ? Math.abs(lineVel.value) : 0;
    const isCutting =
      (feedVel.found ? feedVel.value > 0.005 : true) && absLv > 0.05;
    if (!isCutting) continue;
    const sp = readSpools(pt.channels);
    if (sp.hasA) {
      return {
        a1_end_m: sp.a1.found ? Math.round(sp.a1.value * 100) / 100 : null,
        a2_end_m: sp.a2.found ? Math.round(sp.a2.value * 100) / 100 : null,
        b1_end_m: sp.b1.found ? Math.round(sp.b1.value * 100) / 100 : null,
        b2_end_m: sp.b2.found ? Math.round(sp.b2.value * 100) / 100 : null,
        captured_at: extractTimePart(pt.ts),
        line_vel_m_s: Math.round(absLv * 100) / 100,
        recipe_line_vel_m_s: targetRecipeSpeed,
        source: "telemetry_last_active",
      };
    }
  }

  return empty;
}

function extractTimePart(ts: string): string {
  const tIdx = ts.indexOf("T");
  if (tIdx !== -1) {
    return ts.slice(tIdx + 1, tIdx + 9);
  }
  return ts.slice(0, 8);
}

/**
 * Analyzes a chronological telemetry stream (either raw 5s samples or 60s buckets)
 * to extract In-Operation Stop Events (when velocity in the sheet drops to 0 during operation),
 * Active Cutting Minutes, In-Operation Stop Minutes, Retraction Minutes, and Active Cutting Efficiency.
 */
export function analyzeTelemetryStops(
  points: Array<{
    ts: string;
    epochSec?: number;
    channels: Record<string, number>;
  }>
): TelemetryStopAnalysis {
  if (points.length === 0) {
    return {
      in_operation_stops: [],
      active_cutting_minutes: 0,
      in_operation_stop_minutes: 0,
      retraction_minutes: 0,
      elapsed_minutes: 0,
      active_cutting_efficiency_pct: null,
    };
  }

  const hasVelocityChannel = points.some((pt) => {
    const f = getChannelByPattern(pt.channels, /^feed (?:actual )?vel/i);
    const l = getChannelByPattern(pt.channels, /^line (?:actual )?vel/i);
    return f.found || l.found;
  });

  const epochSecs: number[] = [];
  let dayOffset = 0;
  let prevTodSec: number | null = null;

  for (const pt of points) {
    if (typeof pt.epochSec === "number" && Number.isFinite(pt.epochSec)) {
      epochSecs.push(pt.epochSec);
      continue;
    }
    if (pt.ts.includes("T")) {
      const ms = Date.parse(pt.ts.endsWith("Z") ? pt.ts : `${pt.ts}Z`);
      epochSecs.push(Number.isFinite(ms) ? Math.floor(ms / 1000) : 0);
    } else {
      const [hh, mm, ss] = pt.ts.split(":").map((n) => Number(n) || 0);
      const tod = hh * 3600 + mm * 60 + ss;
      if (prevTodSec !== null && tod < prevTodSec - 3600) {
        dayOffset += 1;
      }
      prevTodSec = tod;
      epochSecs.push(dayOffset * 86400 + tod);
    }
  }

  const diffs: number[] = [];
  for (let i = 1; i < epochSecs.length; i++) {
    const d = epochSecs[i] - epochSecs[i - 1];
    if (d > 0) diffs.push(d);
  }
  const sortedDiffs = [...diffs].sort((a, b) => a - b);
  const medianSec =
    sortedDiffs.length > 0
      ? sortedDiffs[Math.floor(sortedDiffs.length / 2)]
      : 60;

  if (!hasVelocityChannel) {
    const totalSec =
      epochSecs.length > 1
        ? Math.max(0, epochSecs[epochSecs.length - 1] - epochSecs[0])
        : 0;
    const elapsedMin = Math.round((totalSec / 60) * 10) / 10;
    return {
      in_operation_stops: [],
      active_cutting_minutes: elapsedMin,
      in_operation_stop_minutes: 0,
      retraction_minutes: 0,
      elapsed_minutes: elapsedMin,
      active_cutting_efficiency_pct: elapsedMin > 0 ? 100 : null,
    };
  }

  type PointState = "cutting" | "stopped" | "retracting";
  const states: PointState[] = [];
  const feedPositions: Array<number | null> = [];

  for (const pt of points) {
    const feedVel = getChannelByPattern(pt.channels, /^feed (?:actual )?vel/i);
    const lineVel = getChannelByPattern(pt.channels, /^line (?:actual )?vel/i);
    const cutPos = getChannelByPattern(pt.channels, /^feed cutting pos/i);
    const absPos = getChannelByPattern(pt.channels, /^feed abs pos/i);
    const pos = cutPos.found ? cutPos.value : absPos.found ? absPos.value : null;
    feedPositions.push(pos);

    if (feedVel.found && feedVel.value < -0.005) {
      states.push("retracting");
    } else if (
      (feedVel.found && Math.abs(feedVel.value) <= 0.005) ||
      (lineVel.found && Math.abs(lineVel.value) <= 0.05)
    ) {
      states.push("stopped");
    } else {
      states.push("cutting");
    }
  }

  let activeSec = 0;
  let stopSec = 0;
  let retractSec = 0;

  for (let i = 0; i < points.length; i++) {
    let dtSec = 0;
    if (i < points.length - 1) {
      const rawDiff = epochSecs[i + 1] - epochSecs[i];
      dtSec =
        rawDiff > 0 && rawDiff <= Math.max(300, medianSec * 5)
          ? rawDiff
          : medianSec;
    } else {
      dtSec = points.length > 2 && medianSec >= 30 ? medianSec : 0;
    }

    if (states[i] === "cutting") activeSec += dtSec;
    else if (states[i] === "retracting") retractSec += dtSec;
    else stopSec += dtSec;
  }

  // Group contiguous "stopped" points into InOperationStopEvent intervals (>= 60s)
  const stops: InOperationStopEvent[] = [];
  let i = 0;
  while (i < points.length) {
    if (states[i] !== "stopped") {
      i++;
      continue;
    }
    const startIdx = i;
    while (i < points.length && states[i] === "stopped") {
      i++;
    }
    const endIdx = i; // first non-stopped point after run, or points.length
    const stopStartEpoch = epochSecs[startIdx];
    const stopStartTs = points[startIdx].ts;

    let resumeTs: string;
    let runDurationSec: number;

    if (endIdx < points.length) {
      resumeTs = points[endIdx].ts;
      runDurationSec = epochSecs[endIdx] - stopStartEpoch;
    } else {
      resumeTs = points[points.length - 1].ts;
      runDurationSec = epochSecs[points.length - 1] - stopStartEpoch;
      if (runDurationSec === 0 && points.length > 2 && medianSec >= 60) {
        runDurationSec = medianSec;
      }
    }

    // Avoid counting a single pre-start 1-minute bucket in a tiny 2-bucket snippet as an in-op stop
    const isTinyInitialTick =
      startIdx === 0 && endIdx === 1 && points.length <= 3;

    if (runDurationSec >= 60 && !isTinyInitialTick) {
      const posVal = feedPositions[startIdx];
      stops.push({
        stop_no: stops.length + 1,
        stopped_at: extractTimePart(stopStartTs),
        resumed_at: extractTimePart(resumeTs),
        stopped_at_iso: stopStartTs,
        resumed_at_iso: resumeTs,
        duration_min: Math.round((runDurationSec / 60) * 10) / 10,
        feed_pos_mm: posVal !== null ? Math.round(posVal * 100) / 100 : null,
      });
    }
  }

  // If no stops >= 60s were detected (e.g. only a 5s startup tick), move tiny startup tick out of stopSec
  if (stops.length === 0 && stopSec < 60) {
    activeSec += stopSec;
    stopSec = 0;
  }

  const activeCuttingMinutes = Math.round((activeSec / 60) * 10) / 10;
  const inOpStopMinutes = Math.round((stopSec / 60) * 10) / 10;
  const retractionMinutes = Math.round((retractSec / 60) * 10) / 10;
  const elapsedMinutes =
    Math.round(((activeSec + stopSec + retractSec) / 60) * 10) / 10;
  const efficiencyPct =
    elapsedMinutes > 0
      ? Math.round((activeCuttingMinutes / elapsedMinutes) * 1000) / 10
      : null;

  return {
    in_operation_stops: stops,
    active_cutting_minutes: activeCuttingMinutes,
    in_operation_stop_minutes: inOpStopMinutes,
    retraction_minutes: retractionMinutes,
    elapsed_minutes: elapsedMinutes,
    active_cutting_efficiency_pct: efficiencyPct,
  };
}

export interface RecipeStepInputRow {
  step_no?: number | null;
  feed_pos_mm?: number | null;
  feed_vel_mm_min?: number | null;
  line_vel_m_s?: number | null;
  for_length_m?: number | null;
  back_length_m?: number | null;
  a1_tension_n?: number | null;
  a2_tension_n?: number | null;
  machine_cost_time_min?: number | null;
  cost_time_min?: number | null;
  recorded_cost_time_min?: number | null;
  machine_cost_line_m?: number | null;
  cost_line_m?: number | null;
  recorded_cost_line_m?: number | null;
}

/**
 * Compares Planned Recipe Steps (`Step, Feed Position mm, Feed Velocity mm/min, Line m/s, For/Back Length, Tension`)
 * against Actual Telemetry Execution (`Feed Cutting Position, Feed abs Position, Feed Velocity, Line Velocity, For/Back, Tension`)
 * step by step to determine whether the machine followed the planned recipe.
 */
export function comparePlannedVsActualRecipe(
  rawSteps: RecipeStepInputRow[],
  points: Array<{
    ts: string;
    epochSec?: number;
    channels: Record<string, number>;
  }>
): RecipeComparisonSummary {
  const validSteps = [...rawSteps]
    .filter(
      (s) =>
        s.step_no !== null &&
        s.step_no !== undefined &&
        s.step_no > 0 &&
        !(
          s.step_no > 1 &&
          (s.feed_pos_mm ?? 0) === 0 &&
          (s.feed_vel_mm_min ?? 0) === 0
        )
    )
    .sort((a, b) => (a.step_no ?? 0) - (b.step_no ?? 0));

  if (validSteps.length === 0) {
    return {
      steps: [],
      active_steps_planned: 0,
      steps_reached: 0,
      steps_completed: 0,
      steps_matched: 0,
      steps_deviated: 0,
      adherence_pct: null,
      planned_end_pos_mm: 0,
      actual_max_cut_pos_mm: null,
      actual_start_abs_pos_mm: null,
      actual_end_abs_pos_mm: null,
      planned_total_time_min: 0,
      actual_active_time_min: 0,
      actual_stop_time_min: 0,
      actual_elapsed_time_min: 0,
    };
  }

  // Extract timestamps, cutting positions, and abs positions from telemetry points
  const epochSecs: number[] = [];
  let dayOffset = 0;
  let prevTodSec: number | null = null;

  for (const pt of points) {
    if (typeof pt.epochSec === "number" && Number.isFinite(pt.epochSec)) {
      epochSecs.push(pt.epochSec);
      continue;
    }
    if (pt.ts.includes("T")) {
      const ms = Date.parse(pt.ts.endsWith("Z") ? pt.ts : `${pt.ts}Z`);
      epochSecs.push(Number.isFinite(ms) ? Math.floor(ms / 1000) : 0);
    } else {
      const [hh, mm, ss] = pt.ts.split(":").map((n) => Number(n) || 0);
      const tod = hh * 3600 + mm * 60 + ss;
      if (prevTodSec !== null && tod < prevTodSec - 3600) {
        dayOffset += 1;
      }
      prevTodSec = tod;
      epochSecs.push(dayOffset * 86400 + tod);
    }
  }

  const diffs: number[] = [];
  for (let i = 1; i < epochSecs.length; i++) {
    const d = epochSecs[i] - epochSecs[i - 1];
    if (d > 0) diffs.push(d);
  }
  const sortedDiffs = [...diffs].sort((a, b) => a - b);
  const medianSec =
    sortedDiffs.length > 0
      ? sortedDiffs[Math.floor(sortedDiffs.length / 2)]
      : 60;

  const firstStepPos = validSteps[0].feed_pos_mm ?? 0;
  let initialAbsPos: number | null = null;
  for (const pt of points) {
    const absRes = getChannelByPattern(pt.channels, /^feed abs pos/i);
    if (absRes.found) {
      initialAbsPos = absRes.value;
      break;
    }
  }

  interface EnrichedTelemPoint {
    idx: number;
    ts: string;
    dtMin: number;
    cutPosMm: number | null;
    absPosMm: number | null;
    feedVel: number | null;
    lineVel: number | null;
    forLen: number | null;
    backLen: number | null;
    tenA1: number | null;
    tenA2: number | null;
    state: "cutting" | "stopped" | "retracting";
  }

  const enriched: EnrichedTelemPoint[] = [];
  let globalMinCutPos: number | null = null;
  let globalMaxCutPos: number | null = null;
  let globalMaxCutIdx = points.length - 1;
  let startAbsPos: number | null = null;
  let endAbsPos: number | null = null;

  for (let i = 0; i < points.length; i++) {
    const pt = points[i];
    let dtSec = 0;
    if (i < points.length - 1) {
      const rawDiff = epochSecs[i + 1] - epochSecs[i];
      dtSec =
        rawDiff > 0 && rawDiff <= Math.max(300, medianSec * 5)
          ? rawDiff
          : medianSec;
    } else {
      dtSec = points.length > 2 && medianSec >= 30 ? medianSec : 0;
    }

    const cutRes = getChannelByPattern(pt.channels, /^feed cutting pos/i);
    const absRes = getChannelByPattern(pt.channels, /^feed abs pos/i);
    const feedVelRes = getChannelByPattern(
      pt.channels,
      /^feed (?:actual )?vel/i
    );
    const lineVelRes = getChannelByPattern(
      pt.channels,
      /^line (?:actual )?vel/i
    );
    const forRes = getChannelByPattern(pt.channels, /^forw[oa]rd length/i);
    const backRes = getChannelByPattern(pt.channels, /^backw[oa]rd length/i);
    const tenA1Res = getChannelByPattern(pt.channels, /^tension a1/i);
    const tenA2Res = getChannelByPattern(pt.channels, /^tension a2/i);

    const absPosMm = absRes.found ? absRes.value : null;
    const cutPosMm = cutRes.found
      ? cutRes.value
      : absPosMm !== null && initialAbsPos !== null
        ? absPosMm - initialAbsPos + firstStepPos
        : null;

    if (absPosMm !== null) {
      if (startAbsPos === null) startAbsPos = absPosMm;
      endAbsPos = absPosMm;
    }

    let state: "cutting" | "stopped" | "retracting" = "cutting";
    if (feedVelRes.found && feedVelRes.value < -0.005) {
      state = "retracting";
    } else if (
      (feedVelRes.found && Math.abs(feedVelRes.value) <= 0.005) ||
      (lineVelRes.found && Math.abs(lineVelRes.value) <= 0.05)
    ) {
      state = "stopped";
    }

    if (cutPosMm !== null && state !== "retracting") {
      if (globalMinCutPos === null || cutPosMm < globalMinCutPos) {
        globalMinCutPos = cutPosMm;
      }
      if (globalMaxCutPos === null || cutPosMm >= globalMaxCutPos - 0.5) {
        if (globalMaxCutPos === null || cutPosMm > globalMaxCutPos) {
          globalMaxCutPos = cutPosMm;
        }
        globalMaxCutIdx = i;
      }
    }

    enriched.push({
      idx: i,
      ts: pt.ts,
      dtMin: dtSec / 60,
      cutPosMm,
      absPosMm,
      feedVel: feedVelRes.found ? feedVelRes.value : null,
      lineVel: lineVelRes.found ? Math.abs(lineVelRes.value) : null,
      forLen: forRes.found ? forRes.value : null,
      backLen: backRes.found ? backRes.value : null,
      tenA1: tenA1Res.found ? tenA1Res.value : null,
      tenA2: tenA2Res.found ? tenA2Res.value : null,
      state,
    });
  }

  // Forward-cutting points (excluding end-of-job retraction phase after max depth)
  const forwardPoints = enriched.filter(
    (p) => p.idx <= globalMaxCutIdx && p.state !== "retracting"
  );

  const comparisonRows: RecipeStepComparisonRow[] = [];
  let activeStepsPlanned = 0;
  let stepsReached = 0;
  let stepsCompleted = 0;
  let stepsMatched = 0;
  let stepsDeviated = 0;
  let plannedTotalTimeMin = 0;

  for (let sIdx = 0; sIdx < validSteps.length; sIdx++) {
    const st = validSteps[sIdx];
    const stepNo = st.step_no ?? sIdx + 1;
    const targetPos = st.feed_pos_mm ?? 0;
    const prevStep = sIdx > 0 ? validSteps[sIdx - 1] : null;
    const prevPos = prevStep ? (prevStep.feed_pos_mm ?? 0) : targetPos;
    const plannedSpan = Math.max(0, targetPos - prevPos);

    const plannedFeedVel = st.feed_vel_mm_min ?? 0;
    const prevFeedVel = prevStep ? (prevStep.feed_vel_mm_min ?? plannedFeedVel) : plannedFeedVel;
    const plannedRampVel =
      Math.round(((prevFeedVel + plannedFeedVel) / 2) * 10000) / 10000;
    const plannedLineVel = st.line_vel_m_s ?? 0;
    const plannedForLen = st.for_length_m ?? 0;
    const plannedBackLen = st.back_length_m ?? 0;
    const plannedTenA1 = st.a1_tension_n ?? null;
    const plannedTenA2 = st.a2_tension_n ?? null;

    const rawPlannedTime =
      st.machine_cost_time_min ??
      st.cost_time_min ??
      st.recorded_cost_time_min ??
      (plannedSpan > 0 && plannedRampVel > 0
        ? plannedSpan / plannedRampVel
        : 0);
    const plannedTimeMin = Math.round(rawPlannedTime * 100) / 100;

    // Step 1 (baseline starting position at 0 mm)
    if (sIdx === 0 && plannedSpan === 0) {
      const firstPt = forwardPoints[0] ?? null;
      comparisonRows.push({
        step_no: stepNo,
        planned_start_pos_mm: targetPos,
        planned_end_pos_mm: targetPos,
        planned_span_mm: 0,
        actual_cut_start_mm:
          firstPt?.cutPosMm != null
            ? Math.round(firstPt.cutPosMm * 100) / 100
            : null,
        actual_cut_end_mm:
          firstPt?.cutPosMm != null
            ? Math.round(firstPt.cutPosMm * 100) / 100
            : null,
        actual_abs_start_mm:
          firstPt?.absPosMm != null
            ? Math.round(firstPt.absPosMm * 100) / 100
            : null,
        actual_abs_end_mm:
          firstPt?.absPosMm != null
            ? Math.round(firstPt.absPosMm * 100) / 100
            : null,
        actual_span_mm: 0,
        completion_pct: firstPt ? 100 : 0,
        entered_at: firstPt ? extractTimePart(firstPt.ts) : null,
        exited_at: firstPt ? extractTimePart(firstPt.ts) : null,
        planned_feed_vel_mm_min: plannedFeedVel,
        planned_ramp_feed_vel_mm_min: plannedRampVel,
        actual_feed_vel_mm_min:
          firstPt?.feedVel != null && firstPt.feedVel > 0
            ? Math.round(firstPt.feedVel * 1000) / 1000
            : null,
        feed_vel_diff_pct: null,
        planned_line_vel_m_s: plannedLineVel,
        actual_line_vel_m_s:
          firstPt?.lineVel != null && firstPt.lineVel > 0
            ? Math.round(firstPt.lineVel * 100) / 100
            : null,
        planned_for_length_m: plannedForLen,
        planned_back_length_m: plannedBackLen,
        actual_for_length_m: firstPt?.forLen ?? null,
        actual_back_length_m: firstPt?.backLen ?? null,
        planned_a1_tension_n: plannedTenA1,
        planned_a2_tension_n: plannedTenA2,
        actual_a1_tension_n:
          firstPt?.tenA1 != null ? Math.round(firstPt.tenA1 * 10) / 10 : null,
        actual_a2_tension_n:
          firstPt?.tenA2 != null ? Math.round(firstPt.tenA2 * 10) / 10 : null,
        planned_time_min: 0,
        actual_active_time_min: 0,
        actual_stop_time_min: 0,
        actual_elapsed_time_min: 0,
        time_diff_min: 0,
        status: "baseline",
        deviation_notes: [],
      });
      continue;
    }

    activeStepsPlanned++;
    plannedTotalTimeMin += plannedTimeMin;

    const isFirstActiveStep = sIdx === 1 || prevPos === 0;
    const isLastActiveStep = sIdx === validSteps.length - 1;

    const stepPts = forwardPoints.filter((p) => {
      if (p.cutPosMm === null) return false;
      const lowerOk = isFirstActiveStep
        ? p.cutPosMm >= prevPos - 1
        : p.cutPosMm > prevPos;
      const upperOk = isLastActiveStep
        ? p.cutPosMm <= targetPos + 10
        : p.cutPosMm <= targetPos;
      return lowerOk && upperOk;
    });

    if (stepPts.length === 0) {
      // Check if telemetry passed completely across this step window without landing inside it
      const passedThrough =
        globalMinCutPos !== null &&
        globalMaxCutPos !== null &&
        globalMinCutPos <= prevPos &&
        globalMaxCutPos >= targetPos;

      if (!passedThrough) {
        comparisonRows.push({
          step_no: stepNo,
          planned_start_pos_mm: prevPos,
          planned_end_pos_mm: targetPos,
          planned_span_mm: plannedSpan,
          actual_cut_start_mm: null,
          actual_cut_end_mm: null,
          actual_abs_start_mm: null,
          actual_abs_end_mm: null,
          actual_span_mm: null,
          completion_pct: 0,
          entered_at: null,
          exited_at: null,
          planned_feed_vel_mm_min: plannedFeedVel,
          planned_ramp_feed_vel_mm_min: plannedRampVel,
          actual_feed_vel_mm_min: null,
          feed_vel_diff_pct: null,
          planned_line_vel_m_s: plannedLineVel,
          actual_line_vel_m_s: null,
          planned_for_length_m: plannedForLen,
          planned_back_length_m: plannedBackLen,
          actual_for_length_m: null,
          actual_back_length_m: null,
          planned_a1_tension_n: plannedTenA1,
          planned_a2_tension_n: plannedTenA2,
          actual_a1_tension_n: null,
          actual_a2_tension_n: null,
          planned_time_min: plannedTimeMin,
          actual_active_time_min: null,
          actual_stop_time_min: null,
          actual_elapsed_time_min: null,
          time_diff_min: null,
          status: "not_reached",
          deviation_notes: ["Cut did not reach this step depth window."],
        });
        continue;
      }
    }

    stepsReached++;

    const cutValues = stepPts
      .map((p) => p.cutPosMm)
      .filter((v): v is number => v !== null);
    const absValues = stepPts
      .map((p) => p.absPosMm)
      .filter((v): v is number => v !== null);

    const minCutInStep =
      cutValues.length > 0 ? Math.min(...cutValues) : prevPos;
    const maxCutInStep =
      cutValues.length > 0 ? Math.max(...cutValues) : targetPos;

    const effectiveStartMm =
      globalMinCutPos !== null && globalMinCutPos <= prevPos + 3
        ? prevPos
        : minCutInStep;
    const effectiveEndMm =
      globalMaxCutPos !== null && globalMaxCutPos >= targetPos - 2
        ? targetPos
        : Math.min(targetPos, maxCutInStep);

    const actualSpanMm = Math.max(
      0,
      Math.round((effectiveEndMm - effectiveStartMm) * 100) / 100
    );
    const completionPct =
      plannedSpan > 0
        ? Math.min(
            100,
            Math.round((actualSpanMm / plannedSpan) * 1000) / 10
          )
        : 100;

    if (completionPct >= 90) {
      stepsCompleted++;
    }

    const activePts = stepPts.filter((p) => p.state === "cutting");
    const stopPts = stepPts.filter((p) => p.state === "stopped");

    const activeTimeMin =
      Math.round(activePts.reduce((a, p) => a + p.dtMin, 0) * 10) / 10;
    const stopTimeMin =
      Math.round(stopPts.reduce((a, p) => a + p.dtMin, 0) * 10) / 10;
    const elapsedTimeMin = Math.round((activeTimeMin + stopTimeMin) * 10) / 10;

    const avgOf = (vals: Array<number | null>): number | null => {
      const nums = vals.filter((v): v is number => v !== null && Number.isFinite(v));
      if (nums.length === 0) return null;
      return nums.reduce((a, b) => a + b, 0) / nums.length;
    };

    const rawActualFeedVel = avgOf(
      activePts.map((p) => (p.feedVel !== null && p.feedVel > 0.005 ? p.feedVel : null))
    );
    const actualFeedVel =
      rawActualFeedVel !== null
        ? Math.round(rawActualFeedVel * 1000) / 1000
        : null;

    const actualLineVel = computeSteadyActiveLineSpeed(
      activePts.map((p) => p.lineVel)
    );

    const rawActualFor = avgOf(stepPts.map((p) => p.forLen));
    const actualFor =
      rawActualFor !== null ? Math.round(rawActualFor * 10) / 10 : null;

    const rawActualBack = avgOf(stepPts.map((p) => p.backLen));
    const actualBack =
      rawActualBack !== null ? Math.round(rawActualBack * 10) / 10 : null;

    const rawActualTenA1 = avgOf(activePts.map((p) => p.tenA1));
    const actualTenA1 =
      rawActualTenA1 !== null ? Math.round(rawActualTenA1 * 10) / 10 : null;

    const rawActualTenA2 = avgOf(activePts.map((p) => p.tenA2));
    const actualTenA2 =
      rawActualTenA2 !== null ? Math.round(rawActualTenA2 * 10) / 10 : null;

    // Compare actual feed velocity against the planned velocity curve ([min(prevVel, targetVel), max(prevVel, targetVel)])
    const minPlannedVel = Math.min(prevFeedVel, plannedFeedVel);
    const maxPlannedVel = Math.max(prevFeedVel, plannedFeedVel);
    let feedVelDiffPct: number | null = null;
    if (actualFeedVel !== null && plannedFeedVel > 0) {
      if (
        actualFeedVel >= minPlannedVel &&
        actualFeedVel <= maxPlannedVel
      ) {
        // Inside the planned PLC ramp window -> 0% deviation from planned curve
        feedVelDiffPct = 0;
      } else {
        const refVel =
          actualFeedVel < minPlannedVel ? minPlannedVel : maxPlannedVel;
        feedVelDiffPct =
          Math.round(((actualFeedVel - refVel) / refVel) * 1000) / 10;
      }
    }

    const deviationNotes: string[] = [];
    let hasRecipeDeviation = false;

    if (
      feedVelDiffPct !== null &&
      Math.abs(feedVelDiffPct) > 10 &&
      activePts.length >= 2
    ) {
      hasRecipeDeviation = true;
      deviationNotes.push(
        `Feed velocity ${actualFeedVel} mm/min vs planned ${plannedFeedVel} mm/min (${feedVelDiffPct > 0 ? "+" : ""}${feedVelDiffPct}%)`
      );
    }

    if (
      actualLineVel !== null &&
      plannedLineVel > 0 &&
      Math.abs(actualLineVel - plannedLineVel) / plannedLineVel > 0.1 &&
      activePts.length >= 2
    ) {
      hasRecipeDeviation = true;
      deviationNotes.push(
        `Line speed ${actualLineVel} m/s vs planned ${plannedLineVel} m/s`
      );
    }

    if (
      actualFor !== null &&
      plannedForLen > 0 &&
      Math.abs(actualFor - plannedForLen) / plannedForLen > 0.05
    ) {
      hasRecipeDeviation = true;
      deviationNotes.push(
        `Forward length ${actualFor} m vs planned ${plannedForLen} m`
      );
    }

    if (
      actualBack !== null &&
      plannedBackLen > 0 &&
      Math.abs(actualBack - plannedBackLen) / plannedBackLen > 0.05
    ) {
      hasRecipeDeviation = true;
      deviationNotes.push(
        `Backward length ${actualBack} m vs planned ${plannedBackLen} m`
      );
    }

    if (stopTimeMin >= 5) {
      deviationNotes.push(
        `${stopTimeMin} min of in-step 0-velocity stops inside this depth window`
      );
    }

    let stepStatus: RecipeStepAdherenceStatus;
    if (hasRecipeDeviation) {
      stepStatus = "deviated";
      stepsDeviated++;
    } else if (completionPct < 90) {
      stepStatus = "partial";
      deviationNotes.push(
        `Partial step execution (${completionPct}% of ${plannedSpan} mm span covered)`
      );
    } else {
      stepStatus = "matched";
      stepsMatched++;
    }

    const timeDiffMin =
      completionPct >= 90
        ? Math.round((elapsedTimeMin - plannedTimeMin) * 10) / 10
        : null;

    comparisonRows.push({
      step_no: stepNo,
      planned_start_pos_mm: prevPos,
      planned_end_pos_mm: targetPos,
      planned_span_mm: plannedSpan,
      actual_cut_start_mm: Math.round(minCutInStep * 100) / 100,
      actual_cut_end_mm: Math.round(maxCutInStep * 100) / 100,
      actual_abs_start_mm:
        absValues.length > 0
          ? Math.round(absValues[0] * 100) / 100
          : null,
      actual_abs_end_mm:
        absValues.length > 0
          ? Math.round(absValues[absValues.length - 1] * 100) / 100
          : null,
      actual_span_mm: actualSpanMm,
      completion_pct: completionPct,
      entered_at: stepPts[0] ? extractTimePart(stepPts[0].ts) : null,
      exited_at: stepPts[stepPts.length - 1]
        ? extractTimePart(stepPts[stepPts.length - 1].ts)
        : null,
      planned_feed_vel_mm_min: plannedFeedVel,
      planned_ramp_feed_vel_mm_min: plannedRampVel,
      actual_feed_vel_mm_min: actualFeedVel,
      feed_vel_diff_pct: feedVelDiffPct,
      planned_line_vel_m_s: plannedLineVel,
      actual_line_vel_m_s: actualLineVel,
      planned_for_length_m: plannedForLen,
      planned_back_length_m: plannedBackLen,
      actual_for_length_m: actualFor,
      actual_back_length_m: actualBack,
      planned_a1_tension_n: plannedTenA1,
      planned_a2_tension_n: plannedTenA2,
      actual_a1_tension_n: actualTenA1,
      actual_a2_tension_n: actualTenA2,
      planned_time_min: plannedTimeMin,
      actual_active_time_min: activeTimeMin,
      actual_stop_time_min: stopTimeMin,
      actual_elapsed_time_min: elapsedTimeMin,
      time_diff_min: timeDiffMin,
      status: stepStatus,
      deviation_notes: deviationNotes,
    });
  }

  const evaluatedCount = stepsMatched + stepsDeviated;
  const adherencePct =
    evaluatedCount > 0
      ? Math.round((stepsMatched / evaluatedCount) * 1000) / 10
      : stepsReached > 0 && stepsDeviated === 0
        ? 100
        : null;

  const totalActualActive =
    Math.round(
      comparisonRows.reduce((a, r) => a + (r.actual_active_time_min ?? 0), 0) *
        10
    ) / 10;
  const totalActualStop =
    Math.round(
      comparisonRows.reduce((a, r) => a + (r.actual_stop_time_min ?? 0), 0) * 10
    ) / 10;
  const totalActualElapsed =
    Math.round((totalActualActive + totalActualStop) * 10) / 10;

  return {
    steps: comparisonRows,
    active_steps_planned: activeStepsPlanned,
    steps_reached: stepsReached,
    steps_completed: stepsCompleted,
    steps_matched: stepsMatched,
    steps_deviated: stepsDeviated,
    adherence_pct: adherencePct,
    planned_end_pos_mm: validSteps[validSteps.length - 1]?.feed_pos_mm ?? 0,
    actual_max_cut_pos_mm:
      globalMaxCutPos !== null
        ? Math.round(globalMaxCutPos * 100) / 100
        : null,
    actual_start_abs_pos_mm:
      startAbsPos !== null ? Math.round(startAbsPos * 100) / 100 : null,
    actual_end_abs_pos_mm:
      endAbsPos !== null ? Math.round(endAbsPos * 100) / 100 : null,
    planned_total_time_min: Math.round(plannedTotalTimeMin * 10) / 10,
    actual_active_time_min: totalActualActive,
    actual_stop_time_min: totalActualStop,
    actual_elapsed_time_min: totalActualElapsed,
  };
}

/**
 * Strips all uncalibrated/false PLC header rows, section divider markers, and manual
 * `right info` / `false info` annotations, aggregates telemetry to 1 row per minute
 * (preserving peak torque and max temperature per minute), fixes duplicate Main3->Main2 motor temp,
 * and appends the In-Operation Stops schedule (`Stopped At -> Resumed At`) when stops occur.
 */
export function cleanMachineLogCsv(csvText: string): string {
  const parsed = Papa.parse<string[]>(csvText.replace(/^\uFEFF/, ""), {
    header: false,
    skipEmptyLines: false,
  });
  const grid = parsed.data;

  let stepHeaderIdx = -1;
  let telemHeaderIdx = -1;
  for (let i = 0; i < grid.length; i++) {
    const firstCell = cleanText(grid[i]?.[0])?.toLowerCase();
    if (firstCell === "step" && stepHeaderIdx === -1) {
      stepHeaderIdx = i;
    } else if (
      firstCell === "time" &&
      stepHeaderIdx !== -1 &&
      i > stepHeaderIdx &&
      telemHeaderIdx === -1
    ) {
      telemHeaderIdx = i;
      break;
    }
  }

  if (stepHeaderIdx === -1) {
    return csvText;
  }

  const headerRowsByKey = new Map<string, string[]>();
  const canonicalLabels: Record<string, string> = {
    "cutting start time": "Cutting Start Time",
    "time need": "Time Need",
    "line cost": "Line Cost",
    "line cost avg": "Line Cost Avg",
    "start position": "Start Position",
    "end position": "End Position",
    "line length a1": "Line Length A1",
    "line length a2": "Line Length A2",
    "line length b1": "Line Length B1",
    "line length b2": "Line Length B2",
    "cutting end time": "Cutting End Time",
  };

  for (let i = 0; i < stepHeaderIdx; i++) {
    const row = grid[i] ?? [];
    const key = cleanText(row[0]);
    if (!key) continue;
    const keyLower = key.toLowerCase();
    if (!KEPT_HEADER_KEYS.has(keyLower)) continue;

    const vals = row
      .slice(1)
      .map((c) => cleanText(c))
      .filter((c): c is string => c !== null && !isAnnotationCell(c));

    if (keyLower === "cutting start time" && vals[0]) {
      vals[0] = cleanTime(vals[0]) ?? vals[0];
    }
    headerRowsByKey.set(keyLower, [
      canonicalLabels[keyLower] ?? key,
      ...vals,
    ]);
  }

  const outLines: string[] = [];
  const pushRow = (cells: string[]) => {
    outLines.push(Papa.unparse([cells], { newline: "\n" }).trim());
  };

  const group1Keys = [
    "cutting start time",
    "time need",
    "line cost",
    "line cost avg",
    "start position",
    "end position",
  ];
  for (const k of group1Keys) {
    const r = headerRowsByKey.get(k);
    if (r) pushRow(r);
  }

  const group2Keys = [
    "line length a1",
    "line length a2",
    "line length b1",
    "line length b2",
  ];
  const hasGroup2 = group2Keys.some((k) => headerRowsByKey.has(k));
  if (hasGroup2) {
    outLines.push("");
    for (const k of group2Keys) {
      const r = headerRowsByKey.get(k);
      if (r) pushRow(r);
    }
  }

  // Step Recipe table
  outLines.push("");
  pushRow(trimTrailingEmpty(grid[stepHeaderIdx] ?? []));
  const stepEndIdx = telemHeaderIdx !== -1 ? telemHeaderIdx : grid.length;
  for (let i = stepHeaderIdx + 1; i < stepEndIdx; i++) {
    const row = grid[i] ?? [];
    const stepNo = cleanInteger(row[0]);
    if (stepNo === null || stepNo <= 0) continue;
    pushRow(trimTrailingEmpty(row));
  }

  // Telemetry table (1 row per minute) & Footer + In-Operation Stops
  if (telemHeaderIdx !== -1) {
    outLines.push("");
    const rawHeaderCells = trimTrailingEmpty(grid[telemHeaderIdx] ?? []);
    const { headerCells, channelNames } =
      normalizeTelemetryHeaderChannelNames(rawHeaderCells);
    pushRow(headerCells);

    const footerRowsByKey = new Map<string, string[]>();

    interface CleanerRawRow {
      timeStr: string;
      epochSec: number;
      cells: string[];
      channels: Record<string, number>;
    }
    const cleanerRawRows: CleanerRawRow[] = [];
    let dayOffset = 0;
    let prevTodSec: number | null = null;

    for (let r = telemHeaderIdx + 1; r < grid.length; r++) {
      const row = grid[r];
      if (!row || row.length === 0) continue;
      const rawFirst = cleanText(row[0]);
      if (!rawFirst) continue;

      const keyLower = rawFirst.toLowerCase();
      if (keyLower === "in-operation stop #" || keyLower === "stop #") {
        // Stop table at bottom of an already-cleaned CSV -> break and regenerate fresh
        break;
      }

      const timeStr = cleanTime(rawFirst);
      if (timeStr) {
        const cleanedTelemRow = trimTrailingEmpty(row);
        cleanedTelemRow[0] = timeStr;

        const [hh, mm, ss] = timeStr.split(":").map(Number);
        const todSec = hh * 3600 + mm * 60 + ss;
        if (prevTodSec !== null && todSec < prevTodSec - 3600) {
          dayOffset += 1;
        }
        prevTodSec = todSec;
        const epochSec = dayOffset * 86400 + todSec;

        const channels: Record<string, number> = {};
        for (let c = 0; c < channelNames.length; c++) {
          const num = cleanNumber(cleanedTelemRow[c + 1]);
          if (num !== null) {
            channels[channelNames[c]] = num;
          }
        }

        cleanerRawRows.push({
          timeStr,
          epochSec,
          cells: cleanedTelemRow,
          channels,
        });
      } else {
        if (
          ALLOWED_FOOTER_KEYS.has(keyLower) &&
          keyLower !== "active cutting time" &&
          keyLower !== "in-operation stop time" &&
          keyLower !== "in-operation stops count"
        ) {
          const vals = row
            .slice(1)
            .map((c) => cleanText(c))
            .filter((c): c is string => c !== null && !isAnnotationCell(c));
          if (keyLower === "cutting end time" && vals[0]) {
            vals[0] = cleanTime(vals[0]) ?? vals[0];
          }
          footerRowsByKey.set(keyLower, [
            canonicalLabels[keyLower] ?? rawFirst,
            ...vals,
          ]);
        }
      }
    }

    // Group telemetry rows into 1-minute (60s) buckets
    const minuteBuckets = new Map<number, CleanerRawRow[]>();
    for (const item of cleanerRawRows) {
      const bucketKey = Math.floor(item.epochSec / 60) * 60;
      const list = minuteBuckets.get(bucketKey);
      if (list) {
        list.push(item);
      } else {
        minuteBuckets.set(bucketKey, [item]);
      }
    }

    const sortedBucketKeys = Array.from(minuteBuckets.keys()).sort(
      (a, b) => a - b
    );
    for (const bKey of sortedBucketKeys) {
      const bucketItems = minuteBuckets.get(bKey)!;
      if (bucketItems.length === 1) {
        pushRow(bucketItems[0].cells);
        continue;
      }

      const firstTimeStr = bucketItems[0].timeStr;
      const aggregatedRow: string[] = [firstTimeStr];
      const maxCols = Math.max(
        headerCells.length,
        ...bucketItems.map((b) => b.cells.length)
      );

      for (let colIdx = 1; colIdx < maxCols; colIdx++) {
        const colName = headerCells[colIdx] ?? "";
        const nums: number[] = [];
        for (const bItem of bucketItems) {
          const n = cleanNumber(bItem.cells[colIdx]);
          if (n !== null) nums.push(n);
        }
        if (nums.length === 0) {
          aggregatedRow.push("");
          continue;
        }
        if (/torque/i.test(colName)) {
          // Keep max magnitude torque in the minute so reversal spikes aren't flattened
          let peak = nums[0];
          for (const v of nums) {
            if (Math.abs(v) > Math.abs(peak)) peak = v;
          }
          aggregatedRow.push(String(Math.round(peak * 10000) / 10000));
        } else if (/temp/i.test(colName)) {
          // Keep max temperature in the minute
          const maxTemp = Math.max(...nums);
          aggregatedRow.push(String(Math.round(maxTemp * 10000) / 10000));
        } else if (/^line (?:actual )?vel/i.test(colName)) {
          // Use steady-state active wire speed magnitude so +22/-22 reversals & stop zeros don't cancel out
          aggregatedRow.push(String(aggregateBucketLineVelocity(nums)));
        } else if (/^feed (?:actual )?vel/i.test(colName)) {
          // Keep active cutting feed velocity without partial stop-edge zeros dragging it down
          aggregatedRow.push(String(aggregateBucketFeedVelocity(nums)));
        } else {
          const sum = nums.reduce((a, b) => a + b, 0);
          const mean = sum / nums.length;
          aggregatedRow.push(String(Math.round(mean * 10000) / 10000));
        }
      }

      pushRow(trimTrailingEmpty(aggregatedRow));
    }

    // Analyze in-operation stops from telemetry points
    const stopAnalysis = analyzeTelemetryStops(
      cleanerRawRows.map((r) => ({
        ts: r.timeStr,
        epochSec: r.epochSec,
        channels: r.channels,
      }))
    );

    const footerOrder = [
      "cutting end time",
      "line length a1",
      "line length a2",
      "line length b1",
      "line length b2",
    ];
    const hasFooter = footerOrder.some((k) => footerRowsByKey.has(k));
    const hasStops = stopAnalysis.in_operation_stops.length > 0;

    if (hasFooter || hasStops) {
      outLines.push("");
      for (const k of footerOrder) {
        const r = footerRowsByKey.get(k);
        if (r) pushRow(r);
      }
      if (hasStops) {
        pushRow([
          "Active Cutting Time",
          `${stopAnalysis.active_cutting_minutes}m`,
        ]);
        pushRow([
          "In-Operation Stop Time",
          `${stopAnalysis.in_operation_stop_minutes}m`,
        ]);
        pushRow([
          "In-Operation Stops Count",
          String(stopAnalysis.in_operation_stops.length),
        ]);
        outLines.push("");
        pushRow([
          "In-Operation Stop #",
          "Stopped At",
          "Resumed At",
          "Duration (min)",
          "Feed Position (mm)",
        ]);
        for (const st of stopAnalysis.in_operation_stops) {
          pushRow([
            String(st.stop_no),
            st.stopped_at,
            st.resumed_at,
            String(st.duration_min),
            st.feed_pos_mm !== null ? String(st.feed_pos_mm) : "",
          ]);
        }
      }
    }
  }

  return outLines.join("\n");
}

/**
 * Pure parser for native multi-wire saw machine log (`log.CSV`)
 * Source of Truth: AGENTS22.md §3.1, §4 (rule 8), §8
 */
export function parseMachineLogCsv(
  csvText: string,
  options: {
    operationId: number;
    cuttingDate: string; // YYYY-MM-DD
    bucketSeconds?: number; // default 60
    strict?: boolean; // when true, deny any unknown keys or malformed machine log blocks
  }
): MachineLogParseResult {
  const opId = options.operationId;
  const cuttingDate = options.cuttingDate;
  const bucketSeconds = options.bucketSeconds ?? 60;
  const strict = options.strict ?? false;

  if (!/^\d{4}-\d{2}-\d{2}$/.test(cuttingDate)) {
    throw new Error(`Invalid cuttingDate "${cuttingDate}" (expected YYYY-MM-DD).`);
  }

  if (strict && !isMachineLog(csvText)) {
    throw new Error(
      "Denied: File is not a valid Native Machine Log (must contain Cutting Start Time / Cutting Number and Step table)."
    );
  }

  const parsed = Papa.parse<string[]>(csvText.replace(/^\uFEFF/, ""), {
    header: false,
    skipEmptyLines: false,
  });

  const grid = parsed.data;
  const checks: ValidationCheck[] = [];

  // Locate Block B ("Step,...") and Block C ("Time,...") header indices
  let stepHeaderIdx = -1;
  let telemHeaderIdx = -1;

  for (let i = 0; i < grid.length; i++) {
    const firstCell = cleanText(grid[i]?.[0])?.toLowerCase();
    if (firstCell === "step" && stepHeaderIdx === -1) {
      stepHeaderIdx = i;
    } else if (
      firstCell === "time" &&
      stepHeaderIdx !== -1 &&
      i > stepHeaderIdx &&
      telemHeaderIdx === -1
    ) {
      telemHeaderIdx = i;
      break;
    }
  }

  if (stepHeaderIdx === -1) {
    throw new Error("Invalid machine log: missing Block B 'Step' header row.");
  }

  if (strict) {
    const stepHeaderJoined = (grid[stepHeaderIdx] ?? [])
      .map((c) => (cleanText(c) ?? "").toLowerCase())
      .join(",");
    if (
      !stepHeaderJoined.includes("feed position") ||
      !stepHeaderJoined.includes("feed velocity")
    ) {
      throw new Error(
        "Denied: Machine log Step table does not match allowed columns (Step, Feed Position mm, Feed Velocity mm/min, ...)."
      );
    }
    if (telemHeaderIdx !== -1) {
      const telemHeaderJoined = (grid[telemHeaderIdx] ?? [])
        .map((c) => (cleanText(c) ?? "").toLowerCase())
        .join(",");
      if (!telemHeaderJoined.includes("feed abs position")) {
        throw new Error(
          "Denied: Machine log Telemetry table does not match allowed columns (Time, Feed abs Position, ...)."
        );
      }
    }
  }

  // ---------------------------------------------------------------------------
  // 1. Parse Block A — Header key-values (rows 0 .. stepHeaderIdx - 1)
  // ---------------------------------------------------------------------------
  const kvMap = new Map<string, string[]>();
  let rowsRead = 0;
  let rowsAccepted = 0;
  let rowsRejected = 0;

  for (let i = 0; i < stepHeaderIdx; i++) {
    const row = grid[i] ?? [];
    const key = cleanText(row[0]);
    if (!key) continue;
    const keyLower = key.toLowerCase();
    if (isIgnoredMachineLogKey(keyLower)) {
      rowsRead++;
      rowsRejected++;
      continue;
    }
    if (strict && !KEPT_HEADER_KEYS.has(keyLower) && !ALLOWED_FOOTER_KEYS.has(keyLower)) {
      throw new Error(
        `Denied: Unexpected header key "${key}" is not allowed in strict machine log mode.`
      );
    }
    rowsRead++;
    rowsAccepted++;
    const vals = row
      .slice(1)
      .map((c) => cleanText(c))
      .filter((c): c is string => c !== null && !isAnnotationCell(c));
    kvMap.set(keyLower, vals);
  }

  const getSingleNum = (key: string): number | null => {
    const vals = kvMap.get(key.toLowerCase());
    if (!vals || vals.length === 0) return null;
    return cleanNumber(vals[0]);
  };

  const getSingleText = (key: string): string | null => {
    const vals = kvMap.get(key.toLowerCase());
    if (!vals || vals.length === 0) return null;
    return vals[0];
  };

  const cuttingStartTime = cleanTime(getSingleText("cutting start time")) ?? "00:00:00";

  // Time Need has 3 cells: e.g. ["21h", "28m", "0s"] -> 1288 minutes
  const timeNeedCells = kvMap.get("time need") ?? [];
  let plannedMinutes: number | null = null;
  if (timeNeedCells.length > 0) {
    let totalMin = 0;
    for (const cell of timeNeedCells) {
      const lower = cell.toLowerCase();
      const val = cleanNumber(cell) ?? 0;
      if (lower.endsWith("h")) totalMin += val * 60;
      else if (lower.endsWith("m")) totalMin += val;
      else if (lower.endsWith("s")) totalMin += val / 60;
    }
    plannedMinutes = Math.round(totalMin * 1000) / 1000;
  }

  const plannedLineCostM = getSingleNum("line cost");
  const plannedLineCostAvg = getSingleNum("line cost avg");
  const startPosMm = getSingleNum("start position");
  const endPosMm = getSingleNum("end position");
  const lineLengthA1 = getSingleNum("line length a1");
  const lineLengthA2 = getSingleNum("line length a2");
  const lineLengthB1 = getSingleNum("line length b1") ?? 0;
  const lineLengthB2 = getSingleNum("line length b2") ?? 0;

  const header: MachineHeaderJob = {
    cutting_number: null,
    cutting_start_time: cuttingStartTime,
    marble_length_mm: null,
    marble_width_mm: null,
    marble_height_mm: null,
    marble_hardness: null,
    planned_minutes: plannedMinutes,
    acc_time_s: null,
    jerk_time_s: null,
    extra_cycle: null,
    max_slices: null,
    planned_line_cost_m: plannedLineCostM,
    planned_line_cost_avg_m_m2: plannedLineCostAvg,
    web_length_m: null,
    start_pos_mm: startPosMm,
    end_pos_mm: endPosMm,
    line_length_a1_m: lineLengthA1,
    line_length_a2_m: lineLengthA2,
    line_length_b1_m: lineLengthB1,
    line_length_b2_m: lineLengthB2,
    line_length_a1_end_m: null,
    line_length_a2_end_m: null,
    line_length_b1_end_m: null,
    line_length_b2_end_m: null,
    planned_area_m2: null,
  };

  // Check planned wire > larger spool (Reversal needed -> Check)
  const largerSpoolM = Math.max(lineLengthA1 ?? 0, lineLengthA2 ?? 0);
  if (plannedLineCostM !== null && largerSpoolM > 0 && plannedLineCostM > largerSpoolM) {
    checks.push({
      operation_id: opId,
      severity: "Check",
      field: "planned_line_cost_m",
      value: `${plannedLineCostM} m > spool ${largerSpoolM.toFixed(2)} m`,
      message: `Planned wire cost (${plannedLineCostM} m) exceeds wire on larger spool (${largerSpoolM.toFixed(2)} m) — direction reversal / second pass required.`,
    });
  }

  // ---------------------------------------------------------------------------
  // 2. Parse Block B — Planned Step Table
  // ---------------------------------------------------------------------------
  const steps: MachineStepRow[] = [];
  const stepEndIdx = telemHeaderIdx !== -1 ? telemHeaderIdx : grid.length;

  for (let i = stepHeaderIdx + 1; i < stepEndIdx; i++) {
    const row = grid[i] ?? [];
    const stepNo = cleanInteger(row[0]);
    if (stepNo === null || stepNo <= 0) continue;

    rowsRead++;

    const feedPos = cleanNumber(row[1]) ?? 0;
    const feedVel = cleanNumber(row[2]) ?? 0;
    const lineVel = cleanNumber(row[3]) ?? 0;
    const forLen = cleanNumber(row[4]) ?? 0;
    const backLen = cleanNumber(row[5]) ?? 0;
    const tenA1 = cleanNumber(row[6]) ?? 0;
    const tenA2 = cleanNumber(row[7]) ?? 0;
    const tenB1 = cleanNumber(row[8]) ?? 0;
    const tenB2 = cleanNumber(row[9]) ?? 0;
    const swingAngle = cleanNumber(row[10]) ?? 0;
    const swingVelo = cleanNumber(row[11]) ?? 0;
    const timeCostMin = cleanNumber(row[12]) ?? 0;
    const lineCostM = cleanNumber(row[13]) ?? 0;
    const lineCostAvg = cleanNumber(row[14]) ?? 0;

    // AGENTS22.md §3.1: "Unused slots are all-zero rows (e.g. steps 11-12) -> ignore."
    if (
      stepNo > 1 &&
      feedPos === 0 &&
      feedVel === 0 &&
      lineVel === 0 &&
      forLen === 0 &&
      backLen === 0
    ) {
      rowsRejected++;
      continue;
    }

    rowsAccepted++;
    steps.push({
      operation_id: opId,
      step_no: stepNo,
      feed_pos_mm: feedPos,
      feed_vel_mm_min: feedVel,
      line_vel_m_s: lineVel,
      for_length_m: forLen,
      back_length_m: backLen,
      a1_tension_n: tenA1,
      a2_tension_n: tenA2,
      b1_tension_n: tenB1,
      b2_tension_n: tenB2,
      swing_angle_d: swingAngle,
      swing_velo_d_min: swingVelo,
      machine_cost_time_min: timeCostMin,
      machine_cost_line_m: lineCostM,
      machine_avg_line_m_min: lineCostAvg,
    });
  }

  // Reconcile header planned time & line cost vs Σ steps (>0.5% -> Check)
  const sumStepTime = steps.reduce((acc, s) => acc + s.machine_cost_time_min, 0);
  const sumStepLine = steps.reduce((acc, s) => acc + s.machine_cost_line_m, 0);

  if (plannedMinutes !== null && plannedMinutes > 0) {
    const diffPct = Math.abs(sumStepTime - plannedMinutes) / plannedMinutes;
    if (diffPct > 0.005) {
      checks.push({
        operation_id: opId,
        severity: "Check",
        field: "planned_minutes",
        value: `Header ${plannedMinutes} min vs Σ Steps ${sumStepTime.toFixed(2)} min`,
        message: "Header Time Need differs from sum of step times by > 0.5%.",
      });
    }
  }

  if (plannedLineCostM !== null && plannedLineCostM > 0) {
    const diffPct = Math.abs(sumStepLine - plannedLineCostM) / plannedLineCostM;
    if (diffPct > 0.005) {
      checks.push({
        operation_id: opId,
        severity: "Check",
        field: "planned_line_cost_m",
        value: `Header ${plannedLineCostM} m vs Σ Steps ${sumStepLine.toFixed(2)} m`,
        message: "Header Line Cost differs from sum of step line costs by > 0.5%.",
      });
    }
  }

  // ---------------------------------------------------------------------------
  // 3. Parse Block C — Telemetry (every 5 s, down-sampled to 60 s buckets)
  // ---------------------------------------------------------------------------
  let rawTelemetryRows = 0;
  const telemetry: TelemetryBucketRow[] = [];
  let firstTsStr = `${cuttingDate}T${cuttingStartTime}`;
  let lastTsStr: string | null = null;
  const footerMap = new Map<string, string>();
  let inOperationStops: InOperationStopEvent[] = [];
  let activeCuttingMinutes = 0;
  let inOpStopMinutes = 0;
  let retractionMinutes = 0;
  interface RawSample {
    epochSec: number;
    isoTs: string;
    values: Record<string, number>;
  }
  const rawSamples: RawSample[] = [];

  if (telemHeaderIdx !== -1) {
    const rawHeaderCells = trimTrailingEmpty(grid[telemHeaderIdx] ?? []);
    const { channelNames, renamedColumns } =
      normalizeTelemetryHeaderChannelNames(rawHeaderCells);

    for (const ren of renamedColumns) {
      checks.push({
        operation_id: opId,
        severity: "Check",
        field: "telemetry_columns",
        value: `${ren.from} -> ${ren.to}`,
        message: `Duplicate telemetry column name "${ren.from}" mapped to "${ren.to}".`,
      });
    }

    // Track raw samples for gap detection, clock wrap, and always-zero channels
    const channelNonZero = new Set<string>();

    let currentDayDate = cuttingDate;
    let prevTimeOfDaySec: number | null = null;

    for (let r = telemHeaderIdx + 1; r < grid.length; r++) {
      const row = grid[r];
      if (!row || row.length === 0) continue;

      const rawFirst = cleanText(row[0]);
      if (!rawFirst) {
        // Blank trailing rows (~12,635 rows in sample log.CSV) -> ignore
        continue;
      }

      const keyLowerCheck = rawFirst.toLowerCase();
      if (
        keyLowerCheck === "in-operation stop #" ||
        keyLowerCheck === "stop #"
      ) {
        // Reached the generated In-Operation Stops table at the bottom of a cleaned CSV -> stop reading telemetry/footer
        break;
      }

      const timeStr = cleanTime(rawFirst);
      if (!timeStr) {
        // Check if this is a footer metadata key (e.g. Cutting End Time, Line Length A1)
        const keyLower = keyLowerCheck;
        if (isIgnoredMachineLogKey(keyLower)) {
          continue;
        }
        if (ALLOWED_FOOTER_KEYS.has(keyLower) || KEPT_HEADER_KEYS.has(keyLower)) {
          const valCells = row
            .slice(1)
            .map((c) => cleanText(c))
            .filter((c): c is string => c !== null && !isAnnotationCell(c));
          const valText = valCells[0] ?? null;
          if (valText !== null) {
            footerMap.set(keyLower, valText);
          }
          rowsRead++;
          rowsAccepted++;
        } else if (strict) {
          throw new Error(
            `Denied: Unexpected footer/telemetry key "${rawFirst}" is not allowed in strict machine log mode.`
          );
        }
        continue;
      }

      rowsRead++;
      rowsAccepted++;
      rawTelemetryRows++;

      const [hh, mm, ss] = timeStr.split(":").map(Number);
      const timeOfDaySec = hh * 3600 + mm * 60 + ss;

      // Overnight clock wrap past midnight -> +1 day
      if (prevTimeOfDaySec !== null && timeOfDaySec < prevTimeOfDaySec - 3600) {
        currentDayDate = addDays(currentDayDate, 1);
      }
      prevTimeOfDaySec = timeOfDaySec;

      const isoTs = `${currentDayDate}T${timeStr}`;
      const epochSec = Math.floor(Date.parse(`${isoTs}Z`) / 1000);

      const values: Record<string, number> = {};
      for (let c = 0; c < channelNames.length; c++) {
        const chName = channelNames[c];
        const v = cleanNumber(row[c + 1]);
        if (v !== null) {
          values[chName] = v;
          if (v !== 0) {
            channelNonZero.add(chName);
          }
        }
      }

      rawSamples.push({ epochSec, isoTs, values });
    }

    if (rawSamples.length > 0) {
      firstTsStr = rawSamples[0].isoTs;
      lastTsStr = rawSamples[rawSamples.length - 1].isoTs;

      // Detect telemetry gaps > 3x median interval
      if (rawSamples.length >= 3) {
        const diffs: number[] = [];
        for (let i = 1; i < rawSamples.length; i++) {
          diffs.push(rawSamples[i].epochSec - rawSamples[i - 1].epochSec);
        }
        const sortedDiffs = [...diffs].sort((a, b) => a - b);
        const medianInterval = sortedDiffs[Math.floor(sortedDiffs.length / 2)] || 5;
        const maxGap = Math.max(...diffs);
        if (maxGap > medianInterval * 3) {
          checks.push({
            operation_id: opId,
            severity: "Check",
            field: "telemetry_gaps",
            value: `Max gap ${maxGap}s (median ${medianInterval}s)`,
            message: `Telemetry gap (${maxGap}s) exceeds 3× median interval (${medianInterval}s).`,
          });
        }
      }

      // Report always-zero channels -> Info
      const alwaysZero = channelNames.filter((ch) => !channelNonZero.has(ch));
      if (alwaysZero.length > 0) {
        checks.push({
          operation_id: opId,
          severity: "Info",
          field: "telemetry_zero_channels",
          value: alwaysZero.join(", "),
          message: `${alwaysZero.length} telemetry channels are always 0 (${alwaysZero.slice(0, 6).join(", ")}${alwaysZero.length > 6 ? "…" : ""}).`,
        });
      }

      // Analyze In-Operation Stops (when velocity in the sheet is 0 during operation)
      const stopAnalysis = analyzeTelemetryStops(
        rawSamples.map((s) => ({
          ts: s.isoTs,
          epochSec: s.epochSec,
          channels: s.values,
        }))
      );
      inOperationStops = stopAnalysis.in_operation_stops;
      activeCuttingMinutes = stopAnalysis.active_cutting_minutes;
      inOpStopMinutes = stopAnalysis.in_operation_stop_minutes;
      retractionMinutes = stopAnalysis.retraction_minutes;

      const longStops = inOperationStops.filter((s) => s.duration_min >= 5);
      if (longStops.length > 0) {
        const longStopSum = longStops.reduce((a, s) => a + s.duration_min, 0);
        const longest = [...longStops].sort(
          (a, b) => b.duration_min - a.duration_min
        )[0];
        checks.push({
          operation_id: opId,
          severity: "Check",
          field: "in_operation_stops",
          value: `${longStops.length} stops >= 5 min (${longStopSum.toFixed(1)} min; total idle ${inOpStopMinutes.toFixed(1)} min)`,
          message: `${longStops.length} in-operation stop(s) >= 5 min detected (longest: ${longest.duration_min} min from ${longest.stopped_at} to ${longest.resumed_at}).`,
        });
      } else if (inOperationStops.length > 0) {
        checks.push({
          operation_id: opId,
          severity: "Info",
          field: "in_operation_stops",
          value: `${inOperationStops.length} stops (${inOpStopMinutes.toFixed(1)} min total)`,
          message: `${inOperationStops.length} short in-operation stop(s) detected (${inOperationStops.map((s) => `${s.stopped_at}->${s.resumed_at} (${s.duration_min}m)`).join(", ")}).`,
        });
      }

      // Cutting direction check: A1 falling/A2 rising = A1→A2; a swap mid-cut = operator reversed direction
      const dirAnalysis = analyzeCuttingDirection(
        rawSamples.map((s) => ({ ts: s.isoTs, channels: s.values })),
        {
          strokeLengthM:
            steps.find((s) => s.for_length_m > 0)?.for_length_m ?? null,
        }
      );
      if (dirAnalysis.direction_changed) {
        const ch = dirAnalysis.changes[0];
        checks.push({
          operation_id: opId,
          severity: "Info",
          field: "cutting_direction",
          value: `${dirAnalysis.changes.length} change(s): ${ch.from} → ${ch.to} @ ${ch.at_cut_mm ?? "?"} mm`,
          message: `Cutting direction changed ${ch.from} → ${ch.to} at cut position ${ch.at_cut_mm ?? "?"} mm (cycle ${ch.at_cycle}).`,
        });
      }

      // Baseline Check 2: Winder A1 + A2 spool sum jump > 5 m during operation
      let minSpoolSum = Number.POSITIVE_INFINITY;
      let maxSpoolSum = Number.NEGATIVE_INFINITY;
      for (const s of rawSamples) {
        const a1 = s.values["Winder A1 Length"];
        const a2 = s.values["Winder A2 Length"];
        if (
          typeof a1 === "number" &&
          typeof a2 === "number" &&
          a1 + a2 > 0
        ) {
          const sum = a1 + a2;
          if (sum < minSpoolSum) minSpoolSum = sum;
          if (sum > maxSpoolSum) maxSpoolSum = sum;
        }
      }
      if (
        Number.isFinite(minSpoolSum) &&
        Number.isFinite(maxSpoolSum) &&
        maxSpoolSum - minSpoolSum > 5
      ) {
        const jumpM = maxSpoolSum - minSpoolSum;
        checks.push({
          operation_id: opId,
          severity: "Check",
          field: "winder_spool_sum",
          value: `Δ ${jumpM.toFixed(1)} m (${minSpoolSum.toFixed(1)} m → ${maxSpoolSum.toFixed(1)} m)`,
          message: `Winder A1 + A2 total length shifted by ${jumpM.toFixed(1)} m during operation — possible wire splice, break, or winder counter reset.`,
        });
      }

      // Baseline Check 3: Main1–4 drum motor torque balance spread > 5%
      const motorKeys = [
        "Main1 Torque",
        "Main2 Torque",
        "Main3 Torque",
        "Main4 Torque",
      ];
      if (motorKeys.every((mk) => channelNames.includes(mk))) {
        const motorAbsSums = [0, 0, 0, 0];
        const motorCounts = [0, 0, 0, 0];
        for (const s of rawSamples) {
          for (let m = 0; m < 4; m++) {
            const tv = s.values[motorKeys[m]];
            if (typeof tv === "number" && Math.abs(tv) > 5) {
              motorAbsSums[m] += Math.abs(tv);
              motorCounts[m] += 1;
            }
          }
        }
        if (motorCounts.every((c) => c > 0)) {
          const motorMeans = motorAbsSums.map((sum, idx) => sum / motorCounts[idx]);
          const avgTorque =
            motorMeans.reduce((a, b) => a + b, 0) / motorMeans.length;
          if (avgTorque > 10) {
            const spreadPct =
              ((Math.max(...motorMeans) - Math.min(...motorMeans)) / avgTorque) *
              100;
            if (spreadPct > 5) {
              checks.push({
                operation_id: opId,
                severity: "Check",
                field: "motor_torque_balance",
                value: `Spread ${spreadPct.toFixed(1)}% (${motorMeans.map((v) => v.toFixed(1)).join(" / ")})`,
                message: `Main1–4 drum motor torque spread (${spreadPct.toFixed(1)}%) exceeds 5% threshold — inspect belt slip or bearing drag.`,
              });
            }
          }
        }
      }

      // Down-sample into `bucketSeconds` (60s) buckets while preserving peak torque, max temp,
      // active wire/feed speeds, AND derived 5s wire stability metrics via shared aggregator
      const buckets = new Map<number, Array<Record<string, number>>>();
      for (const sample of rawSamples) {
        const bucketEpoch =
          Math.floor(sample.epochSec / bucketSeconds) * bucketSeconds;
        let arr = buckets.get(bucketEpoch);
        if (!arr) {
          arr = [];
          buckets.set(bucketEpoch, arr);
        }
        arr.push(sample.values);
      }

      const sortedStepsForTension = [...steps].sort(
        (a, b) => a.feed_pos_mm - b.feed_pos_mm
      );
      const resolveStepTension = (samplesInBucket: Array<Record<string, number>>): number => {
        if (sortedStepsForTension.length === 0) return 180;
        let depth: number | null = null;
        for (const s of samplesInBucket) {
          const cp = getChannelByPattern(s, /^feed cutting pos/i);
          if (cp.found) {
            depth = cp.value;
            break;
          }
        }
        let chosen = sortedStepsForTension[0];
        if (depth !== null) {
          for (const st of sortedStepsForTension) {
            if (st.feed_pos_mm <= depth) chosen = st;
          }
        }
        if (chosen.a1_tension_n > 20 && chosen.a2_tension_n > 20) {
          return (chosen.a1_tension_n + chosen.a2_tension_n) / 2;
        }
        return chosen.a1_tension_n > 20
          ? chosen.a1_tension_n
          : chosen.a2_tension_n > 20
            ? chosen.a2_tension_n
            : 180;
      };

      const sortedBucketEpochs = Array.from(buckets.keys()).sort((a, b) => a - b);
      for (const be of sortedBucketEpochs) {
        const bucketSamples = buckets.get(be)!;
        const aggChannels = aggregateMinuteBucketChannels(
          bucketSamples,
          resolveStepTension(bucketSamples)
        );
        const bucketIso = new Date(be * 1000).toISOString().slice(0, 19);
        telemetry.push({
          operation_id: opId,
          ts: bucketIso,
          channels: aggChannels,
        });
      }
    }
  }

  const footerA1End = footerMap.has("line length a1")
    ? cleanNumber(footerMap.get("line length a1"))
    : null;
  const footerA2End = footerMap.has("line length a2")
    ? cleanNumber(footerMap.get("line length a2"))
    : null;
  const footerB1End = footerMap.has("line length b1")
    ? cleanNumber(footerMap.get("line length b1"))
    : null;
  const footerB2End = footerMap.has("line length b2")
    ? cleanNumber(footerMap.get("line length b2"))
    : null;

  const finalSpoolSnap = extractFinalSpoolsAtRecipeSpeed(
    rawSamples.map((s) => ({ ts: s.isoTs, channels: s.values })),
    steps
  );

  // Prefer A1/A2 captured at the last telemetry row running at recipe Line Velocity
  // (falls back to footer Line Length A1/A2 if telemetry lacks Winder A1/A2 Length channels)
  header.line_length_a1_end_m = finalSpoolSnap.a1_end_m ?? footerA1End;
  header.line_length_a2_end_m = finalSpoolSnap.a2_end_m ?? footerA2End;
  header.line_length_b1_end_m = finalSpoolSnap.b1_end_m ?? footerB1End;
  header.line_length_b2_end_m = finalSpoolSnap.b2_end_m ?? footerB2End;

  // Determine operation status & ended_at:
  // If footer "Cutting End Time" is present, the cut completed (handle midnight rollover if end < start).
  let status: "running" | "completed" = "completed";
  let endedAtStr: string | null = lastTsStr;

  const footerEndRaw =
    footerMap.get("cutting end time") ??
    kvMap.get("cutting end time")?.[0] ??
    null;
  const footerEndTime = footerEndRaw ? cleanTime(footerEndRaw) : null;

  if (footerEndTime) {
    const endDate =
      footerEndTime < cuttingStartTime
        ? addDays(cuttingDate, 1)
        : cuttingDate;
    endedAtStr = `${endDate}T${footerEndTime}`;
    status = "completed";
  } else {
    // AGENTS22.md §4 Rule 8: "Log shorter than 95 % of planned time -> Info, operation status = running."
    let elapsedMinutes = 0;
    if (lastTsStr) {
      elapsedMinutes =
        (Date.parse(`${lastTsStr}Z`) - Date.parse(`${firstTsStr}Z`)) / 60000;
    }

    if (plannedMinutes !== null && plannedMinutes > 0) {
      if (elapsedMinutes < plannedMinutes * 0.95) {
        status = "running";
        checks.push({
          operation_id: opId,
          severity: "Info",
          field: "status",
          value: `Elapsed ${elapsedMinutes.toFixed(2)} min / Planned ${plannedMinutes} min`,
          message: `Telemetry log duration (${elapsedMinutes.toFixed(1)} min) is shorter than 95% of planned time (${plannedMinutes} min); operation marked as running.`,
        });
      }
    }
  }

  // Compare Planned Recipe Steps vs Actual Telemetry Execution
  const recipeComparison = comparePlannedVsActualRecipe(
    steps,
    rawSamples.map((s) => ({
      ts: s.isoTs,
      epochSec: s.epochSec,
      channels: s.values,
    }))
  );
  if (recipeComparison.steps_deviated > 0) {
    const devSteps = recipeComparison.steps.filter(
      (s) => s.status === "deviated"
    );
    checks.push({
      operation_id: opId,
      severity: "Check",
      field: "recipe_adherence",
      value: `${devSteps.length} step(s) deviated (${devSteps.map((s) => `S${s.step_no}`).join(", ")})`,
      message: `Actual telemetry execution deviated from planned recipe on ${devSteps.length} step(s): ${devSteps.map((s) => `Step ${s.step_no} (${s.deviation_notes.join("; ")})`).join(" | ")}.`,
    });
  }

  return {
    kind: "machine_log",
    operation_id: opId,
    started_at: firstTsStr,
    ended_at: endedAtStr,
    status,
    rows_read: rowsRead,
    rows_accepted: rowsAccepted,
    rows_rejected: rowsRejected,
    raw_telemetry_rows: rawTelemetryRows,
    header,
    steps,
    telemetry,
    in_operation_stops: inOperationStops,
    active_cutting_minutes: activeCuttingMinutes,
    in_operation_stop_minutes: inOpStopMinutes,
    retraction_minutes: retractionMinutes,
    recipe_comparison: recipeComparison,
    checks,
    cleaned_csv: cleanMachineLogCsv(csvText),
  };
}

/**
 * Ensures files converted to CSV text (such as `.xlsx` uploads) always carry a `.csv` extension.
 */
export function normalizeCleanedCsvFilename(filename: string): string {
  const trimmed = (filename || "download.csv").trim();
  const converted = trimmed.replace(/\.xlsx$/i, ".csv");
  return converted.replace(/[^a-zA-Z0-9._-]/g, "_");
}

/**
 * Builds the `operation_details` upsert row for a native machine log so both initial
 * and footer spool lengths are persisted even when no `operation_details` row exists yet.
 */
export function buildMachineLogDetailsUpsert(
  operationId: number,
  header: MachineHeaderJob
): {
  operation_id: number;
  a1_length_m: number | null;
  a2_length_m: number | null;
  wire_on_spools_m: number | null;
  a1_length_end_m: number | null;
  a2_length_end_m: number | null;
} {
  const a1 = header.line_length_a1_m ?? null;
  const a2 = header.line_length_a2_m ?? null;
  const spoolsSum =
    a1 !== null || a2 !== null
      ? Math.round(((a1 ?? 0) + (a2 ?? 0)) * 10000) / 10000
      : null;
  return {
    operation_id: operationId,
    a1_length_m: a1,
    a2_length_m: a2,
    wire_on_spools_m: spoolsSum,
    a1_length_end_m: header.line_length_a1_end_m ?? null,
    a2_length_end_m: header.line_length_a2_end_m ?? null,
  };
}

const EXTENDED_DETAIL_KEYS = [
  "notes",
  "wire_diameter_mm",
  "roller_diameter_mm",
  "spool_a1_condition",
  "spool_a2_condition",
  "power_after",
  "a1_length_end_m",
  "a2_length_end_m",
  "tables_condition",
  "cut_straightness",
  "cabin_pulleys_condition",
  "roller_condition",
] as const;

export interface ExtendedOperationDetailsPatch {
  notes?: string | null;
  wire_diameter_mm?: number | null;
  roller_diameter_mm?: number | null;
  spool_a1_condition?: string | null;
  spool_a2_condition?: string | null;
  power_after?: number | null;
  a1_length_end_m?: number | null;
  a2_length_end_m?: number | null;
  tables_condition?: string | null;
  cut_straightness?: string | null;
  cabin_pulleys_condition?: string | null;
  roller_condition?: string | null;
}

/**
 * Builds a partial `operation_details` update object containing only fields explicitly provided
 * in `rawInput` (plus `machine_job.line_length_a1_end_m` / `line_length_a2_end_m` fallback),
 * preventing partial form edits from wiping existing extended columns to `null`.
 */
export function buildExtendedDetailsPatch(
  rawInput: Record<string, unknown>,
  parsedData: Record<string, unknown>
): ExtendedOperationDetailsPatch {
  const patch: Record<string, unknown> = {};
  for (const key of EXTENDED_DETAIL_KEYS) {
    if (Object.prototype.hasOwnProperty.call(rawInput, key) && rawInput[key] !== undefined) {
      patch[key] = parsedData[key] ?? null;
    }
  }
  const mj =
    rawInput.machine_job && typeof rawInput.machine_job === "object"
      ? (rawInput.machine_job as Record<string, unknown>)
      : null;
  if (mj) {
    if (
      patch.a1_length_end_m === undefined &&
      typeof mj.line_length_a1_end_m === "number"
    ) {
      patch.a1_length_end_m = mj.line_length_a1_end_m;
    }
    if (
      patch.a2_length_end_m === undefined &&
      typeof mj.line_length_a2_end_m === "number"
    ) {
      patch.a2_length_end_m = mj.line_length_a2_end_m;
    }
  }
  return patch as ExtendedOperationDetailsPatch;
}

