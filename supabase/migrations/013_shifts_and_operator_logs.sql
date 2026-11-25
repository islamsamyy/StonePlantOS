-- =============================================================================
-- WireCut OS — Migration 013: Fixed Work Shifts, Operator Directory &
-- Per-Operation Operator Shift / Handover Logs
-- =============================================================================
-- Business Rules:
--   1. The factory runs fixed shifts (default 2 x 12h):
--        - Day Shift   ('day'):   08:00 -> 20:00
--        - Night Shift ('night'): 20:00 -> 08:00
--   2. Operators are NOT permanently fixed to a single shift; any operator can
--      work Day or Night shift, multiple operators can work on the same stone/
--      operation across shifts, or one operator can complete a cut in one shift.
--   3. Operators record shift start/end times and handover details (power meter
--      readings, wire A1/A2 spool lengths, cut depth, machine/stone condition,
--      and handover notes) via the dedicated Operator Shift Log page.
--   4. operator_kpis distributes hours, area, and slabs proportionally across
--      logged operator shifts when present, falling back to operator_start for
--      historical operations without shift logs.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 1. Fixed Work Shifts Table (`public.work_shifts`)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.work_shifts (
  id bigserial PRIMARY KEY,
  code text NOT NULL UNIQUE,
  name text NOT NULL,
  start_time time NOT NULL,
  end_time time NOT NULL,
  sort_order integer NOT NULL DEFAULT 1,
  is_active boolean NOT NULL DEFAULT true,
  updated_at timestamp without time zone NOT NULL DEFAULT now()
);

INSERT INTO public.work_shifts (code, name, start_time, end_time, sort_order, is_active)
VALUES
  ('day', 'Day Shift (صباحي)', '08:00:00', '20:00:00', 1, true),
  ('night', 'Night Shift (مسائي)', '20:00:00', '08:00:00', 2, true)
ON CONFLICT (code) DO NOTHING;

ALTER TABLE public.work_shifts ENABLE ROW LEVEL SECURITY;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.work_shifts TO authenticated;
GRANT USAGE, SELECT ON SEQUENCE public.work_shifts_id_seq TO authenticated;

DROP POLICY IF EXISTS "work_shifts_select_auth" ON public.work_shifts;
CREATE POLICY "work_shifts_select_auth" ON public.work_shifts
  FOR SELECT TO authenticated
  USING ((SELECT public.get_my_role()) IS NOT NULL);

DROP POLICY IF EXISTS "work_shifts_write_admin_sup" ON public.work_shifts;
CREATE POLICY "work_shifts_write_admin_sup" ON public.work_shifts
  FOR ALL TO authenticated
  USING ((SELECT public.get_my_role()) IN ('admin', 'supervisor'))
  WITH CHECK ((SELECT public.get_my_role()) IN ('admin', 'supervisor'));

DROP TRIGGER IF EXISTS trg_audit_work_shifts ON public.work_shifts;
CREATE TRIGGER trg_audit_work_shifts
  AFTER INSERT OR UPDATE OR DELETE ON public.work_shifts
  FOR EACH ROW EXECUTE FUNCTION public.record_audit_log();

-- -----------------------------------------------------------------------------
-- 2. Operators Directory Table (`public.operators`)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.operators (
  id bigserial PRIMARY KEY,
  name text NOT NULL UNIQUE,
  default_shift_code text REFERENCES public.work_shifts(code) ON UPDATE CASCADE ON DELETE SET NULL,
  employee_code text,
  phone text,
  is_active boolean NOT NULL DEFAULT true,
  notes text,
  created_at timestamp without time zone NOT NULL DEFAULT now(),
  updated_at timestamp without time zone NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_operators_default_shift
  ON public.operators (default_shift_code);

CREATE INDEX IF NOT EXISTS idx_operators_active_name
  ON public.operators (is_active, name);

-- Seed existing operators automatically from historical operation_details
INSERT INTO public.operators (name)
SELECT DISTINCT op_name
FROM (
  SELECT NULLIF(TRIM(operator_start), '') AS op_name FROM public.operation_details
  UNION
  SELECT NULLIF(TRIM(operator_end), '') AS op_name FROM public.operation_details
) s
WHERE op_name IS NOT NULL
ON CONFLICT (name) DO NOTHING;

ALTER TABLE public.operators ENABLE ROW LEVEL SECURITY;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.operators TO authenticated;
GRANT USAGE, SELECT ON SEQUENCE public.operators_id_seq TO authenticated;

DROP POLICY IF EXISTS "operators_select_auth" ON public.operators;
CREATE POLICY "operators_select_auth" ON public.operators
  FOR SELECT TO authenticated
  USING ((SELECT public.get_my_role()) IS NOT NULL);

DROP POLICY IF EXISTS "operators_insert_opsup" ON public.operators;
CREATE POLICY "operators_insert_opsup" ON public.operators
  FOR INSERT TO authenticated
  WITH CHECK ((SELECT public.get_my_role()) IN ('admin', 'supervisor', 'operator'));

DROP POLICY IF EXISTS "operators_update_admin_sup" ON public.operators;
CREATE POLICY "operators_update_admin_sup" ON public.operators
  FOR UPDATE TO authenticated
  USING ((SELECT public.get_my_role()) IN ('admin', 'supervisor'))
  WITH CHECK ((SELECT public.get_my_role()) IN ('admin', 'supervisor'));

DROP POLICY IF EXISTS "operators_delete_admin_sup" ON public.operators;
CREATE POLICY "operators_delete_admin_sup" ON public.operators
  FOR DELETE TO authenticated
  USING ((SELECT public.get_my_role()) IN ('admin', 'supervisor'));

DROP TRIGGER IF EXISTS trg_audit_operators ON public.operators;
CREATE TRIGGER trg_audit_operators
  AFTER INSERT OR UPDATE OR DELETE ON public.operators
  FOR EACH ROW EXECUTE FUNCTION public.record_audit_log();

-- -----------------------------------------------------------------------------
-- 3. Per-Operation Operator Shift & Handover Logs (`public.operation_operator_shifts`)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.operation_operator_shifts (
  id bigserial PRIMARY KEY,
  operation_id bigint NOT NULL REFERENCES public.operations(id) ON DELETE CASCADE,
  operator_id bigint REFERENCES public.operators(id) ON DELETE SET NULL,
  operator_name text NOT NULL,
  shift_code text REFERENCES public.work_shifts(code) ON UPDATE CASCADE ON DELETE SET NULL,
  started_at timestamp without time zone NOT NULL,
  ended_at timestamp without time zone,
  hours_worked numeric GENERATED ALWAYS AS (
    CASE
      WHEN ended_at IS NOT NULL AND ended_at > started_at
      THEN ROUND((EXTRACT(EPOCH FROM (ended_at - started_at)) / 3600.0)::numeric, 2)
      ELSE NULL
    END
  ) STORED,
  power_reading_start numeric,
  power_reading_end numeric,
  wire_a1_end_m numeric,
  wire_a2_end_m numeric,
  cut_depth_mm numeric,
  machine_condition text,
  stone_condition text,
  handover_notes text,
  source text NOT NULL DEFAULT 'manual' CHECK (source IN ('manual', 'auto')),
  created_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at timestamp without time zone NOT NULL DEFAULT now(),
  updated_at timestamp without time zone NOT NULL DEFAULT now(),
  CONSTRAINT chk_op_shift_end_after_start CHECK (ended_at IS NULL OR ended_at >= started_at)
);

CREATE INDEX IF NOT EXISTS idx_op_operator_shifts_op_id
  ON public.operation_operator_shifts (operation_id, started_at);

CREATE INDEX IF NOT EXISTS idx_op_operator_shifts_operator_name
  ON public.operation_operator_shifts (operator_name, started_at DESC);

CREATE INDEX IF NOT EXISTS idx_op_operator_shifts_operator_id
  ON public.operation_operator_shifts (operator_id);

CREATE INDEX IF NOT EXISTS idx_op_operator_shifts_shift_code
  ON public.operation_operator_shifts (shift_code);

CREATE INDEX IF NOT EXISTS idx_op_operator_shifts_created_by
  ON public.operation_operator_shifts (created_by);

ALTER TABLE public.operation_operator_shifts ENABLE ROW LEVEL SECURITY;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.operation_operator_shifts TO authenticated;
GRANT USAGE, SELECT ON SEQUENCE public.operation_operator_shifts_id_seq TO authenticated;

DROP POLICY IF EXISTS "op_operator_shifts_select_auth" ON public.operation_operator_shifts;
CREATE POLICY "op_operator_shifts_select_auth" ON public.operation_operator_shifts
  FOR SELECT TO authenticated
  USING ((SELECT public.get_my_role()) IS NOT NULL);

DROP POLICY IF EXISTS "op_operator_shifts_insert_opsup" ON public.operation_operator_shifts;
CREATE POLICY "op_operator_shifts_insert_opsup" ON public.operation_operator_shifts
  FOR INSERT TO authenticated
  WITH CHECK ((SELECT public.get_my_role()) IN ('admin', 'supervisor', 'operator'));

DROP POLICY IF EXISTS "op_operator_shifts_update_opsup" ON public.operation_operator_shifts;
CREATE POLICY "op_operator_shifts_update_opsup" ON public.operation_operator_shifts
  FOR UPDATE TO authenticated
  USING ((SELECT public.get_my_role()) IN ('admin', 'supervisor', 'operator'))
  WITH CHECK ((SELECT public.get_my_role()) IN ('admin', 'supervisor', 'operator'));

DROP POLICY IF EXISTS "op_operator_shifts_delete_opsup" ON public.operation_operator_shifts;
CREATE POLICY "op_operator_shifts_delete_opsup" ON public.operation_operator_shifts
  FOR DELETE TO authenticated
  USING ((SELECT public.get_my_role()) IN ('admin', 'supervisor', 'operator'));

DROP TRIGGER IF EXISTS trg_audit_op_operator_shifts ON public.operation_operator_shifts;
CREATE TRIGGER trg_audit_op_operator_shifts
  AFTER INSERT OR UPDATE OR DELETE ON public.operation_operator_shifts
  FOR EACH ROW EXECUTE FUNCTION public.record_audit_log();

-- -----------------------------------------------------------------------------
-- 4. Update `public.operator_kpis` View (Shift-Aware Hours & Proportional Output)
-- -----------------------------------------------------------------------------
-- Keeps all original column names & positions intact so downstream callers and
-- CSV export remain 100% compatible, while attributing hours, sawn area, and
-- slabs proportionally across operators who logged shifts on each operation.
CREATE OR REPLACE VIEW public.operator_kpis
WITH (security_invoker = true)
AS
WITH shift_by_op_and_operator AS (
  SELECT
    s.operation_id,
    COALESCE(NULLIF(TRIM(s.operator_name), ''), 'Unassigned') AS operator_name,
    SUM(s.hours_worked) AS op_operator_hours,
    COUNT(*) AS shift_entries
  FROM public.operation_operator_shifts s
  WHERE s.hours_worked IS NOT NULL AND s.hours_worked > 0
  GROUP BY s.operation_id, COALESCE(NULLIF(TRIM(s.operator_name), ''), 'Unassigned')
),
shift_totals_by_op AS (
  SELECT
    operation_id,
    SUM(op_operator_hours) AS total_logged_hours
  FROM shift_by_op_and_operator
  GROUP BY operation_id
),
attributed_ops AS (
  -- Operations with explicit completed operator shift logs
  SELECT
    so.operator_name,
    ok.operation_id,
    ok.status,
    CASE
      WHEN st.total_logged_hours > 0 AND ok.area_m2 IS NOT NULL
      THEN ok.area_m2 * (so.op_operator_hours / st.total_logged_hours)
      ELSE NULL
    END AS attr_area_m2,
    CASE
      WHEN st.total_logged_hours > 0 AND ok.slabs IS NOT NULL
      THEN ok.slabs * (so.op_operator_hours / st.total_logged_hours)
      ELSE NULL
    END AS attr_slabs,
    so.op_operator_hours AS attr_hours,
    ok.downtime_before_h,
    ok.loops_diff,
    so.shift_entries AS logged_shifts_count
  FROM public.operation_kpis ok
  JOIN shift_by_op_and_operator so ON so.operation_id = ok.operation_id
  JOIN shift_totals_by_op st ON st.operation_id = ok.operation_id

  UNION ALL

  -- Legacy / unlogged operations fallback to operator_start
  SELECT
    COALESCE(NULLIF(TRIM(ok.operator_start), ''), 'Unassigned') AS operator_name,
    ok.operation_id,
    ok.status,
    ok.area_m2 AS attr_area_m2,
    ok.slabs::numeric AS attr_slabs,
    ok.hours AS attr_hours,
    ok.downtime_before_h,
    ok.loops_diff,
    0::bigint AS logged_shifts_count
  FROM public.operation_kpis ok
  WHERE NOT EXISTS (
    SELECT 1 FROM shift_totals_by_op st WHERE st.operation_id = ok.operation_id
  )
)
SELECT
  ao.operator_name,
  COUNT(DISTINCT ao.operation_id) FILTER (WHERE ao.status = 'completed') AS operations_count,
  ROUND(SUM(ao.attr_area_m2) FILTER (WHERE ao.status = 'completed'), 2) AS total_area_m2,
  ROUND(SUM(ao.attr_slabs) FILTER (WHERE ao.status = 'completed'), 0) AS total_slabs,
  ROUND(SUM(ao.attr_hours) FILTER (WHERE ao.status = 'completed'), 2) AS total_hours,
  CASE
    WHEN SUM(ao.attr_hours) FILTER (WHERE ao.status = 'completed') > 0
    THEN SUM(ao.attr_area_m2) FILTER (WHERE ao.status = 'completed')
         / SUM(ao.attr_hours) FILTER (WHERE ao.status = 'completed')
    ELSE NULL
  END AS avg_rate_m2_h,
  AVG(ao.downtime_before_h) FILTER (WHERE ao.downtime_before_h >= 0) AS avg_downtime_before_h,
  SUM(ao.downtime_before_h) FILTER (WHERE ao.downtime_before_h >= 0) AS total_downtime_before_h,
  COUNT(DISTINCT ao.operation_id) FILTER (WHERE ao.loops_diff IS NOT NULL AND ao.loops_diff <> 0) AS loop_mismatch_count,
  SUM(ao.logged_shifts_count) AS logged_shifts_count
FROM attributed_ops ao
GROUP BY ao.operator_name;

GRANT SELECT ON public.operator_kpis TO authenticated;
