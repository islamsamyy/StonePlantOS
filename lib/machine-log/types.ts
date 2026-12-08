import type { ValidationCheck } from "../ingest";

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
