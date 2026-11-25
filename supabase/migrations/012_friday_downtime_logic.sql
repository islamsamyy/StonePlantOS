-- =============================================================================
-- WireCut OS — Migration 012: Friday-to-Saturday 08:00 AM Downtime Logic
-- =============================================================================
-- Business Rule (Plant Operations):
--   - Weekly off-shift / weekend window is [Friday 00:00:00, Saturday 08:00:00]
--     (32 hours per week).
--   - Any operation that ends on Friday (even at 23:59) has 0 countable downtime
--     until Saturday 08:00 AM. If the next operation starts after Saturday 08:00,
--     downtime begins counting from Saturday 08:00 AM until started_at.
--   - Any gap that starts earlier (e.g., Thursday night) and spans across Friday
--     also excludes the overlapping [Friday 00:00, Saturday 08:00] window(s).
--   - Arbitrary 24-hour auto-holiday heuristics are removed; non-Friday holidays
--     are tagged explicitly in downtime_reasons (e.g., 'Holiday / Off-Shift').
-- =============================================================================

-- 1. Pure immutable helper: hours of [p_gap_start, p_gap_end] overlapping
--    [Friday 00:00:00, Saturday 08:00:00] weekly off-shift windows.
CREATE OR REPLACE FUNCTION public.calc_friday_weekend_excluded_hours(
  p_gap_start timestamp without time zone,
  p_gap_end timestamp without time zone
) RETURNS numeric
LANGUAGE plpgsql
IMMUTABLE
SET search_path = ''
AS $$
DECLARE
  v_dow integer;
  v_days_since_fri integer;
  v_fri timestamp without time zone;
  v_win_end timestamp without time zone;
  v_ov_start timestamp without time zone;
  v_ov_end timestamp without time zone;
  v_excluded_h numeric := 0;
BEGIN
  IF p_gap_start IS NULL OR p_gap_end IS NULL OR p_gap_end <= p_gap_start THEN
    RETURN 0;
  END IF;

  -- PostgreSQL EXTRACT(DOW ...): 0 = Sun, 1 = Mon, ..., 5 = Fri, 6 = Sat
  v_dow := EXTRACT(DOW FROM p_gap_start)::integer;
  v_days_since_fri := (v_dow - 5 + 7) % 7;
  v_fri := date_trunc('day', p_gap_start) - make_interval(days => v_days_since_fri);

  WHILE v_fri < p_gap_end LOOP
    v_win_end := v_fri + interval '32 hours'; -- Saturday 08:00:00
    v_ov_start := GREATEST(p_gap_start, v_fri);
    v_ov_end := LEAST(p_gap_end, v_win_end);
    IF v_ov_end > v_ov_start THEN
      v_excluded_h := v_excluded_h + (EXTRACT(EPOCH FROM (v_ov_end - v_ov_start)) / 3600.0);
    END IF;
    v_fri := v_fri + interval '7 days';
  END LOOP;

  RETURN v_excluded_h;
END;
$$;

GRANT EXECUTE ON FUNCTION public.calc_friday_weekend_excluded_hours(
  timestamp without time zone,
  timestamp without time zone
) TO authenticated, service_role;

-- 2. Update operation_kpis:
--    - downtime_before_h = net countable downtime (raw gap minus Friday weekend window;
--      negative overlaps preserved unchanged)
--    - Append raw_gap_before_h and weekend_excluded_h at the end of the view so
--      dependent views (operator_kpis, daily_kpis, downtime_gaps, etc.) keep
--      compatible column positions and automatically inherit net downtime_before_h.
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
    LAG(o.ended_at) OVER (PARTITION BY o.machine_code ORDER BY o.started_at, o.id) AS prev_ended_at,
    LAG(o.id) OVER (PARTITION BY o.machine_code ORDER BY o.started_at, o.id) AS prev_operation_id,
    LEAD(d.power_before) OVER (PARTITION BY o.machine_code ORDER BY o.started_at, o.id) AS next_power_before,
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
    WHEN oo.prev_ended_at IS NULL THEN NULL
    WHEN oo.started_at < oo.prev_ended_at
    THEN EXTRACT(EPOCH FROM (oo.started_at - oo.prev_ended_at)) / 3600.0
    ELSE GREATEST(
      0,
      (EXTRACT(EPOCH FROM (oo.started_at - oo.prev_ended_at)) / 3600.0)
      - public.calc_friday_weekend_excluded_hours(oo.prev_ended_at, oo.started_at)
    )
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
  COALESCE(ca.open_infos, 0) AS open_infos,
  CASE
    WHEN oo.prev_ended_at IS NOT NULL
    THEN EXTRACT(EPOCH FROM (oo.started_at - oo.prev_ended_at)) / 3600.0
    ELSE NULL
  END AS raw_gap_before_h,
  CASE
    WHEN oo.prev_ended_at IS NOT NULL
    THEN public.calc_friday_weekend_excluded_hours(oo.prev_ended_at, oo.started_at)
    ELSE NULL
  END AS weekend_excluded_h
FROM ordered_ops oo
LEFT JOIN stone_agg sa ON sa.operation_id = oo.operation_id
LEFT JOIN step_agg st ON st.operation_id = oo.operation_id
LEFT JOIN wire_info wi ON wi.operation_id = oo.operation_id
LEFT JOIN check_agg ca ON ca.operation_id = oo.operation_id
LEFT JOIN public.machine_jobs mj ON mj.operation_id = oo.operation_id;

-- 3. Update downtime_gaps to expose raw_gap_hours and weekend_excluded_h alongside
--    net countable gap_hours (downtime_before_h).
CREATE OR REPLACE VIEW public.downtime_gaps
WITH (security_invoker = true)
AS
SELECT
  ok.operation_id,
  ok.prev_operation_id,
  ok.prev_ended_at AS gap_start,
  ok.started_at AS gap_end,
  ok.downtime_before_h AS gap_hours,
  (ok.downtime_before_h < 0) AS is_overlap,
  ok.operator_start,
  ok.wire_serial,
  ok.groove_set,
  COALESCE(dr.category, 'Unclassified') AS category,
  dr.reason,
  dr.updated_at AS reason_updated_at,
  ok.raw_gap_before_h AS raw_gap_hours,
  ok.weekend_excluded_h
FROM public.operation_kpis ok
LEFT JOIN public.downtime_reasons dr ON dr.operation_id = ok.operation_id
WHERE ok.prev_ended_at IS NOT NULL;

GRANT SELECT ON public.operation_kpis TO authenticated;
GRANT SELECT ON public.downtime_gaps TO authenticated;
