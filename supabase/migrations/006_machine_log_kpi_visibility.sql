-- =============================================================================
-- Migration 006: Native Machine Log (`log.CSV`) KPI Fallback in `operation_kpis`
-- Ensures that native machine logs (which populate `machine_jobs` and
-- `operation_steps` without `operation_stones` per AGENTS22.md §8) immediately
-- expose their machine-planned area (`planned_area_m2`), slices (`max_slices`),
-- cutting number, and duration in `operation_kpis`, `daily_kpis`, and
-- `operation_cost_kpis`.
-- =============================================================================

CREATE OR REPLACE VIEW public.operation_kpis
WITH (security_invoker = true)
AS
WITH ordered_ops AS (
  SELECT
    o.id AS operation_id,
    o.machine_code,
    o.started_at,
    o.ended_at,
    o.status,
    o.batch_id,
    CASE
      WHEN o.ended_at IS NOT NULL AND o.ended_at > o.started_at
      THEN EXTRACT(EPOCH FROM (o.ended_at - o.started_at)) / 3600.0
      ELSE NULL
    END AS duration_hours,
    LAG(o.ended_at) OVER (ORDER BY o.started_at, o.id) AS prev_ended_at,
    LAG(o.id) OVER (ORDER BY o.started_at, o.id) AS prev_operation_id,
    LEAD(d.power_before) OVER (ORDER BY o.started_at, o.id) AS next_power_before,
    d.operator_start,
    d.operator_end,
    d.groove_set,
    d.groove_use_no,
    d.wire_state,
    d.cutting_direction,
    d.a1_length_m,
    d.a2_length_m,
    d.wire_on_spools_m,
    d.power_before,
    d.total_loops
  FROM public.operations o
  LEFT JOIN public.operation_details d ON d.operation_id = o.id
),
stone_agg AS (
  SELECT
    os.operation_id,
    SUM(os.area_m2) AS area_m2,
    SUM(os.slabs) AS total_slabs,
    STRING_AGG(DISTINCT os.stone_name, ', ' ORDER BY os.stone_name) AS stone_names,
    STRING_AGG(DISTINCT os.block_no, ', ' ORDER BY os.block_no) AS block_nos,
    COUNT(*) AS stone_rows_count
  FROM public.operation_stones os
  GROUP BY os.operation_id
),
step_agg AS (
  SELECT
    sc.operation_id,
    COUNT(*) AS step_count,
    SUM(sc.cost_time_min) AS calc_time_min,
    SUM(sc.cost_line_m) AS line_m,
    SUM(sc.machine_cost_time_min) AS machine_time_min,
    SUM(sc.machine_cost_line_m) AS machine_line_m
  FROM public.operation_steps_calc sc
  GROUP BY sc.operation_id
),
wire_info AS (
  SELECT
    ow.operation_id,
    w.id AS wire_id,
    w.serial AS wire_serial
  FROM public.operation_wire ow
  JOIN public.wires w ON w.id = ow.wire_id
),
check_agg AS (
  SELECT
    dc.operation_id,
    COUNT(*) FILTER (WHERE dc.status = 'Open' AND dc.severity = 'Error') AS open_errors,
    COUNT(*) FILTER (WHERE dc.status = 'Open' AND dc.severity = 'Check') AS open_checks,
    COUNT(*) FILTER (WHERE dc.status = 'Open' AND dc.severity = 'Info') AS open_infos
  FROM public.data_checks dc
  GROUP BY dc.operation_id
)
SELECT
  oo.operation_id,
  oo.machine_code,
  oo.started_at,
  oo.ended_at,
  oo.status,
  oo.batch_id,
  COALESCE(
    NULLIF(oo.duration_hours, 0),
    CASE WHEN mj.planned_minutes > 0 THEN mj.planned_minutes / 60.0 ELSE NULL END
  ) AS hours,
  oo.prev_operation_id,
  oo.prev_ended_at,
  CASE
    WHEN oo.prev_ended_at IS NOT NULL
    THEN EXTRACT(EPOCH FROM (oo.started_at - oo.prev_ended_at)) / 3600.0
    ELSE NULL
  END AS downtime_before_h,
  COALESCE(sa.area_m2, mj.planned_area_m2) AS area_m2,
  COALESCE(sa.total_slabs, mj.max_slices) AS slabs,
  COALESCE(
    sa.stone_names,
    CASE
      WHEN mj.operation_id IS NOT NULL
      THEN 'Native Machine Job (Hardness ' || COALESCE(mj.marble_hardness::text, '—') || ')'
      ELSE NULL
    END
  ) AS stone_names,
  COALESCE(sa.block_nos, mj.cutting_number) AS block_nos,
  COALESCE(sa.stone_rows_count, 0) AS stone_rows_count,
  CASE
    WHEN oo.status = 'completed' AND oo.duration_hours IS NOT NULL AND oo.duration_hours > 0 AND sa.area_m2 IS NOT NULL
    THEN sa.area_m2 / oo.duration_hours
    WHEN mj.planned_minutes > 0 AND COALESCE(sa.area_m2, mj.planned_area_m2) IS NOT NULL
    THEN COALESCE(sa.area_m2, mj.planned_area_m2) / (mj.planned_minutes / 60.0)
    ELSE NULL
  END AS rate_m2_h,
  wi.wire_id,
  wi.wire_serial,
  oo.operator_start,
  oo.operator_end,
  oo.groove_set,
  oo.groove_use_no,
  oo.wire_state,
  oo.cutting_direction,
  COALESCE(oo.a1_length_m, mj.line_length_a1_m) AS a1_length_m,
  COALESCE(oo.a2_length_m, mj.line_length_a2_m) AS a2_length_m,
  oo.wire_on_spools_m,
  oo.power_before,
  oo.next_power_before,
  CASE
    WHEN oo.power_before IS NOT NULL AND oo.next_power_before IS NOT NULL AND (oo.next_power_before - oo.power_before) > 0
    THEN oo.next_power_before - oo.power_before
    ELSE NULL
  END AS power_used_kwh,
  CASE
    WHEN oo.power_before IS NOT NULL AND oo.next_power_before IS NOT NULL AND (oo.next_power_before - oo.power_before) > 0
         AND COALESCE(sa.area_m2, mj.planned_area_m2) IS NOT NULL AND COALESCE(sa.area_m2, mj.planned_area_m2) > 0
    THEN (oo.next_power_before - oo.power_before) / COALESCE(sa.area_m2, mj.planned_area_m2)
    ELSE NULL
  END AS power_per_m2_kwh,
  (oo.power_before IS NOT NULL AND oo.next_power_before IS NOT NULL AND oo.next_power_before < oo.power_before) AS power_meter_reset,
  COALESCE(st.line_m, st.machine_line_m, mj.planned_line_cost_m) AS line_m,
  st.calc_time_min,
  st.step_count,
  CASE
    WHEN COALESCE(st.line_m, st.machine_line_m, mj.planned_line_cost_m) IS NOT NULL
         AND COALESCE(sa.area_m2, mj.planned_area_m2) IS NOT NULL
         AND COALESCE(sa.area_m2, mj.planned_area_m2) > 0
    THEN COALESCE(st.line_m, st.machine_line_m, mj.planned_line_cost_m) / COALESCE(sa.area_m2, mj.planned_area_m2)
    ELSE NULL
  END AS line_per_m2,
  oo.total_loops,
  CASE
    WHEN oo.total_loops IS NOT NULL AND sa.total_slabs IS NOT NULL
    THEN oo.total_loops - sa.total_slabs
    ELSE NULL
  END AS loops_diff,
  COALESCE(ca.open_errors, 0) AS open_errors,
  COALESCE(ca.open_checks, 0) AS open_checks,
  COALESCE(ca.open_infos, 0) AS open_infos
FROM ordered_ops oo
LEFT JOIN stone_agg sa ON sa.operation_id = oo.operation_id
LEFT JOIN step_agg st ON st.operation_id = oo.operation_id
LEFT JOIN wire_info wi ON wi.operation_id = oo.operation_id
LEFT JOIN check_agg ca ON ca.operation_id = oo.operation_id
LEFT JOIN public.machine_jobs mj ON mj.operation_id = oo.operation_id;

