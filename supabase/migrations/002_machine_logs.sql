-- =============================================================================
-- WireCut OS — Migration 002: Native Machine Logs & Core KPI Views
-- Source of Truth: AGENTS22.md (§3.1, §5, §6)
-- =============================================================================

-- 1. Extend operation_steps for native machine log columns
ALTER TABLE public.operation_steps
  ADD COLUMN IF NOT EXISTS b1_tension_n numeric DEFAULT 0,
  ADD COLUMN IF NOT EXISTS b2_tension_n numeric DEFAULT 0,
  ADD COLUMN IF NOT EXISTS swing_angle_d numeric DEFAULT 0,
  ADD COLUMN IF NOT EXISTS swing_velo_d_min numeric DEFAULT 0,
  ADD COLUMN IF NOT EXISTS machine_cost_time_min numeric,
  ADD COLUMN IF NOT EXISTS machine_cost_line_m numeric,
  ADD COLUMN IF NOT EXISTS machine_avg_line_m_min numeric;

-- 2. Machine Jobs (Block A header of native log.CSV)
CREATE TABLE IF NOT EXISTS public.machine_jobs (
  operation_id bigint PRIMARY KEY REFERENCES public.operations(id) ON DELETE CASCADE,
  cutting_number text,
  cutting_start_time time without time zone,
  marble_length_mm numeric,
  marble_width_mm numeric,
  marble_height_mm numeric,
  marble_hardness numeric,
  planned_minutes numeric,
  acc_time_s numeric,
  jerk_time_s numeric,
  extra_cycle integer,
  max_slices integer,
  planned_line_cost_m numeric,
  planned_line_cost_avg_m_m2 numeric,
  web_length_m numeric,
  start_pos_mm numeric,
  end_pos_mm numeric,
  line_length_a1_m numeric,
  line_length_a2_m numeric,
  line_length_b1_m numeric DEFAULT 0,
  line_length_b2_m numeric DEFAULT 0,
  planned_area_m2 numeric GENERATED ALWAYS AS (
    CASE
      WHEN marble_length_mm IS NOT NULL AND marble_width_mm IS NOT NULL AND max_slices IS NOT NULL
      THEN (marble_length_mm / 1000.0) * (marble_width_mm / 1000.0) * max_slices
      ELSE NULL
    END
  ) STORED,
  created_at timestamp without time zone NOT NULL DEFAULT now()
);

-- 3. Telemetry (down-sampled to 1 row/min by default)
CREATE TABLE IF NOT EXISTS public.telemetry (
  id bigserial PRIMARY KEY,
  operation_id bigint NOT NULL REFERENCES public.operations(id) ON DELETE CASCADE,
  ts timestamp without time zone NOT NULL,
  channels jsonb NOT NULL DEFAULT '{}'::jsonb,
  UNIQUE (operation_id, ts)
);

ALTER TABLE public.machine_jobs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.telemetry ENABLE ROW LEVEL SECURITY;

GRANT SELECT, INSERT, UPDATE, DELETE ON public.machine_jobs TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.telemetry TO authenticated;
GRANT USAGE, SELECT ON SEQUENCE public.telemetry_id_seq TO authenticated;

-- 4. View: operation_steps_calc (Authoritative step formulas from AGENTS22.md §6)
-- Step CostTime = (FeedPos - prevFeedPos) / ((FeedVel + prevFeedVel)/2); 0 on step 1
-- Step AvgLine  = (For - Back) / ((For + Back)/(LineVel*60) + overhead); 0 on step 1; overhead = 0.2 min
-- Step CostLine = CostTime * AvgLine
CREATE OR REPLACE VIEW public.operation_steps_calc
WITH (security_invoker = true)
AS
WITH ordered_steps AS (
  SELECT
    s.*,
    LAG(s.feed_pos_mm) OVER (PARTITION BY s.operation_id ORDER BY s.step_no) AS prev_feed_pos_mm,
    LAG(s.feed_vel_mm_min) OVER (PARTITION BY s.operation_id ORDER BY s.step_no) AS prev_feed_vel_mm_min,
    COALESCE((SELECT reversal_overhead_min FROM public.settings WHERE id = 1), 0.2) AS overhead_min
  FROM public.operation_steps s
),
computed AS (
  SELECT
    os.*,
    CASE
      WHEN os.step_no = 1 OR os.prev_feed_pos_mm IS NULL THEN 0::numeric
      WHEN (os.feed_vel_mm_min + os.prev_feed_vel_mm_min) <= 0 THEN NULL
      ELSE (os.feed_pos_mm - os.prev_feed_pos_mm) / ((os.feed_vel_mm_min + os.prev_feed_vel_mm_min) / 2.0)
    END AS cost_time_min,
    CASE
      WHEN os.step_no = 1 OR os.prev_feed_pos_mm IS NULL THEN 0::numeric
      WHEN os.line_vel_m_s <= 0 THEN NULL
      ELSE (os.for_length_m - os.back_length_m) / (
        ((os.for_length_m + os.back_length_m) / (os.line_vel_m_s * 60.0)) + os.overhead_min
      )
    END AS avg_line_m
  FROM ordered_steps os
)
SELECT
  c.id,
  c.operation_id,
  c.step_no,
  c.feed_pos_mm,
  c.feed_vel_mm_min,
  c.line_vel_m_s,
  c.for_length_m,
  c.back_length_m,
  c.a1_tension_n,
  c.a2_tension_n,
  c.b1_tension_n,
  c.b2_tension_n,
  c.swing_angle_d,
  c.swing_velo_d_min,
  c.cost_time_min,
  c.avg_line_m,
  CASE
    WHEN c.cost_time_min IS NOT NULL AND c.avg_line_m IS NOT NULL
    THEN c.cost_time_min * c.avg_line_m
    ELSE NULL
  END AS cost_line_m,
  c.machine_cost_time_min,
  c.machine_cost_line_m,
  c.machine_avg_line_m_min,
  c.recorded_cost_time_min,
  c.recorded_cost_line_m,
  c.recorded_avg_line_m,
  (c.back_length_m > c.for_length_m) AS length_suspect
FROM computed c;

GRANT SELECT ON public.operation_steps_calc TO authenticated;

