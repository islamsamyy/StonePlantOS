-- =============================================================================
-- WireCut OS — Migration 014: Enterprise Platform Settings Control Center
-- =============================================================================
-- 1. Extends public.settings (singleton id = 1) with structured branding,
--    appearance, localization/currency, KPI targets, schedule, ERP rules,
--    controlled lookups, module feature flags, and webhook/integrations config.
-- 2. Adds public.machines multi-saw fleet registry with RLS & audit trigger.
-- 3. Adds public.plant_holidays calendar table with RLS & audit trigger.
-- 4. Adds config-driven calc_offshift_excluded_hours() & updates operation_kpis
--    to respect configurable weekend schedule + plant holidays + power_after.
-- 5. Provisions private/public brand-assets Storage bucket for company logos.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 1. Extend public.settings (backward-compatible singleton)
-- -----------------------------------------------------------------------------
ALTER TABLE public.settings
  ADD COLUMN IF NOT EXISTS company_name text NOT NULL DEFAULT 'Maadi Marble',
  ADD COLUMN IF NOT EXISTS plant_name text NOT NULL DEFAULT 'Marbelila Plant',
  ADD COLUMN IF NOT EXISTS platform_title text NOT NULL DEFAULT 'WireCut OS',
  ADD COLUMN IF NOT EXISTS platform_subtitle text NOT NULL DEFAULT 'Multi-Wire Saw ERP',
  ADD COLUMN IF NOT EXISTS logo_url text NOT NULL DEFAULT '/maadi-logo.png',
  ADD COLUMN IF NOT EXISTS favicon_url text,
  ADD COLUMN IF NOT EXISTS company_meta jsonb NOT NULL DEFAULT '{}'::jsonb,
  ADD COLUMN IF NOT EXISTS appearance_config jsonb NOT NULL DEFAULT '{}'::jsonb,
  ADD COLUMN IF NOT EXISTS localization_config jsonb NOT NULL DEFAULT '{}'::jsonb,
  ADD COLUMN IF NOT EXISTS kpi_config jsonb NOT NULL DEFAULT '{}'::jsonb,
  ADD COLUMN IF NOT EXISTS schedule_config jsonb NOT NULL DEFAULT '{}'::jsonb,
  ADD COLUMN IF NOT EXISTS erp_config jsonb NOT NULL DEFAULT '{}'::jsonb,
  ADD COLUMN IF NOT EXISTS lookups_config jsonb NOT NULL DEFAULT '{}'::jsonb,
  ADD COLUMN IF NOT EXISTS feature_flags jsonb NOT NULL DEFAULT '{}'::jsonb,
  ADD COLUMN IF NOT EXISTS integrations_config jsonb NOT NULL DEFAULT '{}'::jsonb,
  ADD COLUMN IF NOT EXISTS updated_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_settings_updated_by
  ON public.settings (updated_by);

-- -----------------------------------------------------------------------------
-- 2. Multi-Wire Saw Fleet Registry (`public.machines`)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.machines (
  code text PRIMARY KEY,
  name text NOT NULL,
  model text,
  manufacturer text,
  wire_count integer,
  max_block_l_mm numeric,
  max_block_w_mm numeric,
  max_block_h_mm numeric,
  power_rating_kw numeric,
  groove_sets_count smallint NOT NULL DEFAULT 6 CHECK (groove_sets_count >= 1 AND groove_sets_count <= 24),
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'maintenance', 'retired')),
  is_default boolean NOT NULL DEFAULT false,
  notes text,
  created_at timestamp without time zone NOT NULL DEFAULT now(),
  updated_at timestamp without time zone NOT NULL DEFAULT now()
);

INSERT INTO public.machines (code, name, model, groove_sets_count, status, is_default)
VALUES ('MWS-01', 'Multi-Wire Saw #01', 'Multi-Wire Diamond Saw', 6, 'active', true)
ON CONFLICT (code) DO NOTHING;

-- Auto-register any existing machine_code already present in operations
INSERT INTO public.machines (code, name, status, is_default)
SELECT DISTINCT
  TRIM(o.machine_code) AS code,
  'Multi-Wire Saw (' || TRIM(o.machine_code) || ')' AS name,
  'active' AS status,
  false AS is_default
FROM public.operations o
WHERE o.machine_code IS NOT NULL AND TRIM(o.machine_code) <> ''
ON CONFLICT (code) DO NOTHING;

ALTER TABLE public.machines ENABLE ROW LEVEL SECURITY;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.machines TO authenticated;

DROP POLICY IF EXISTS "machines_select_auth" ON public.machines;
CREATE POLICY "machines_select_auth" ON public.machines
  FOR SELECT TO authenticated
  USING ((SELECT public.get_my_role()) IS NOT NULL);

DROP POLICY IF EXISTS "machines_insert_admin_sup" ON public.machines;
CREATE POLICY "machines_insert_admin_sup" ON public.machines
  FOR INSERT TO authenticated
  WITH CHECK ((SELECT public.get_my_role()) IN ('admin', 'supervisor'));

DROP POLICY IF EXISTS "machines_update_admin_sup" ON public.machines;
CREATE POLICY "machines_update_admin_sup" ON public.machines
  FOR UPDATE TO authenticated
  USING ((SELECT public.get_my_role()) IN ('admin', 'supervisor'))
  WITH CHECK ((SELECT public.get_my_role()) IN ('admin', 'supervisor'));

DROP POLICY IF EXISTS "machines_delete_admin_sup" ON public.machines;
CREATE POLICY "machines_delete_admin_sup" ON public.machines
  FOR DELETE TO authenticated
  USING ((SELECT public.get_my_role()) IN ('admin', 'supervisor'));

DROP TRIGGER IF EXISTS trg_audit_machines ON public.machines;
CREATE TRIGGER trg_audit_machines
  AFTER INSERT OR UPDATE OR DELETE ON public.machines
  FOR EACH ROW EXECUTE FUNCTION public.record_audit_log();

-- -----------------------------------------------------------------------------
-- 3. Plant Holidays & Planned Shutdown Calendar (`public.plant_holidays`)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.plant_holidays (
  id bigserial PRIMARY KEY,
  name text NOT NULL,
  start_date date NOT NULL,
  end_date date NOT NULL,
  machine_code text REFERENCES public.machines(code) ON UPDATE CASCADE ON DELETE SET NULL,
  is_active boolean NOT NULL DEFAULT true,
  notes text,
  created_at timestamp without time zone NOT NULL DEFAULT now(),
  CONSTRAINT chk_plant_holidays_dates CHECK (end_date >= start_date)
);

CREATE INDEX IF NOT EXISTS idx_plant_holidays_active_dates
  ON public.plant_holidays (is_active, start_date, end_date);

CREATE INDEX IF NOT EXISTS idx_plant_holidays_machine_code
  ON public.plant_holidays (machine_code);

ALTER TABLE public.plant_holidays ENABLE ROW LEVEL SECURITY;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.plant_holidays TO authenticated;
GRANT USAGE, SELECT ON SEQUENCE public.plant_holidays_id_seq TO authenticated;

DROP POLICY IF EXISTS "plant_holidays_select_auth" ON public.plant_holidays;
CREATE POLICY "plant_holidays_select_auth" ON public.plant_holidays
  FOR SELECT TO authenticated
  USING ((SELECT public.get_my_role()) IS NOT NULL);

DROP POLICY IF EXISTS "plant_holidays_insert_admin_sup" ON public.plant_holidays;
CREATE POLICY "plant_holidays_insert_admin_sup" ON public.plant_holidays
  FOR INSERT TO authenticated
  WITH CHECK ((SELECT public.get_my_role()) IN ('admin', 'supervisor'));

DROP POLICY IF EXISTS "plant_holidays_update_admin_sup" ON public.plant_holidays;
CREATE POLICY "plant_holidays_update_admin_sup" ON public.plant_holidays
  FOR UPDATE TO authenticated
  USING ((SELECT public.get_my_role()) IN ('admin', 'supervisor'))
  WITH CHECK ((SELECT public.get_my_role()) IN ('admin', 'supervisor'));

DROP POLICY IF EXISTS "plant_holidays_delete_admin_sup" ON public.plant_holidays;
CREATE POLICY "plant_holidays_delete_admin_sup" ON public.plant_holidays
  FOR DELETE TO authenticated
  USING ((SELECT public.get_my_role()) IN ('admin', 'supervisor'));

DROP TRIGGER IF EXISTS trg_audit_plant_holidays ON public.plant_holidays;
CREATE TRIGGER trg_audit_plant_holidays
  AFTER INSERT OR UPDATE OR DELETE ON public.plant_holidays
  FOR EACH ROW EXECUTE FUNCTION public.record_audit_log();

-- -----------------------------------------------------------------------------
-- 4. Configurable Off-Shift + Holiday Exclusion Helper & operation_kpis Update
-- -----------------------------------------------------------------------------
-- Computes exact union hours of [p_gap_start, p_gap_end] overlapping:
--   (a) configurable weekly off-shift window from settings.schedule_config
--       (defaults to Friday 00:00 -> +32h = Saturday 08:00 when unset)
--   (b) active plant_holidays covering all machines or p_machine_code
CREATE OR REPLACE FUNCTION public.calc_offshift_excluded_hours(
  p_gap_start timestamp without time zone,
  p_gap_end timestamp without time zone,
  p_machine_code text DEFAULT NULL
) RETURNS numeric
LANGUAGE plpgsql
STABLE
SET search_path = ''
AS $$
DECLARE
  v_cfg jsonb;
  v_enabled boolean := true;
  v_start_dow integer := 5;      -- Friday
  v_start_hour numeric := 0;     -- 00:00
  v_duration_h numeric := 32;    -- Saturday 08:00
  v_excluded_h numeric := 0;
BEGIN
  IF p_gap_start IS NULL OR p_gap_end IS NULL OR p_gap_end <= p_gap_start THEN
    RETURN 0;
  END IF;

  SELECT s.schedule_config INTO v_cfg
  FROM public.settings s
  WHERE s.id = 1;

  IF v_cfg IS NOT NULL THEN
    IF v_cfg ? 'weekend_enabled' THEN
      v_enabled := COALESCE((v_cfg->>'weekend_enabled')::boolean, true);
    END IF;
    IF v_cfg ? 'weekend_start_dow' THEN
      v_start_dow := GREATEST(0, LEAST(6, COALESCE((v_cfg->>'weekend_start_dow')::integer, 5)));
    END IF;
    IF v_cfg ? 'weekend_start_hour' THEN
      v_start_hour := GREATEST(0, LEAST(23.99, COALESCE((v_cfg->>'weekend_start_hour')::numeric, 0)));
    END IF;
    IF v_cfg ? 'weekend_duration_hours' THEN
      v_duration_h := GREATEST(0, LEAST(168, COALESCE((v_cfg->>'weekend_duration_hours')::numeric, 32)));
    END IF;
  END IF;

  -- Merge overlapping weekly off-shift windows and plant_holidays intervals without double counting
  WITH raw_intervals AS (
    -- Weekly recurring off-shift windows overlapping [p_gap_start, p_gap_end]
    SELECT
      GREATEST(p_gap_start, win_start) AS iv_start,
      LEAST(p_gap_end, win_start + make_interval(secs => (v_duration_h * 3600)::double precision)) AS iv_end
    FROM (
      SELECT
        (
          date_trunc('day', p_gap_start)
          - make_interval(days => ((EXTRACT(DOW FROM p_gap_start)::integer - v_start_dow + 7) % 7))
          + make_interval(secs => (v_start_hour * 3600)::double precision)
          + make_interval(days => (gs.wk * 7))
        ) AS win_start
      FROM generate_series(-1, GREATEST(0, CEIL(EXTRACT(EPOCH FROM (p_gap_end - p_gap_start)) / 604800.0)::integer + 1)) AS gs(wk)
      WHERE v_enabled AND v_duration_h > 0
    ) w
    WHERE win_start < p_gap_end
      AND (win_start + make_interval(secs => (v_duration_h * 3600)::double precision)) > p_gap_start

    UNION ALL

    -- Active plant holidays overlapping [p_gap_start, p_gap_end]
    SELECT
      GREATEST(p_gap_start, h.start_date::timestamp without time zone) AS iv_start,
      LEAST(p_gap_end, (h.end_date + 1)::timestamp without time zone) AS iv_end
    FROM public.plant_holidays h
    WHERE h.is_active = true
      AND (h.machine_code IS NULL OR p_machine_code IS NULL OR h.machine_code = p_machine_code)
      AND h.start_date::timestamp without time zone < p_gap_end
      AND (h.end_date + 1)::timestamp without time zone > p_gap_start
  ),
  filtered AS (
    SELECT iv_start, iv_end FROM raw_intervals WHERE iv_end > iv_start
  ),
  ordered AS (
    SELECT
      iv_start,
      iv_end,
      MAX(iv_end) OVER (ORDER BY iv_start, iv_end ROWS BETWEEN UNBOUNDED PRECEDING AND 1 PRECEDING) AS prev_max_end
    FROM filtered
  ),
  grouped AS (
    SELECT
      iv_start,
      iv_end,
      SUM(CASE WHEN prev_max_end IS NULL OR iv_start > prev_max_end THEN 1 ELSE 0 END)
        OVER (ORDER BY iv_start, iv_end) AS grp_id
    FROM ordered
  ),
  merged AS (
    SELECT MIN(iv_start) AS m_start, MAX(iv_end) AS m_end
    FROM grouped
    GROUP BY grp_id
  )
  SELECT COALESCE(SUM(EXTRACT(EPOCH FROM (m_end - m_start)) / 3600.0), 0)
  INTO v_excluded_h
  FROM merged;

  RETURN COALESCE(v_excluded_h, 0);
END;
$$;

GRANT EXECUTE ON FUNCTION public.calc_offshift_excluded_hours(
  timestamp without time zone,
  timestamp without time zone,
  text
) TO authenticated, service_role;

-- Update operation_kpis to use calc_offshift_excluded_hours() and honor power_after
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
    COALESCE(
      d.power_after,
      LEAD(d.power_before) OVER (PARTITION BY o.machine_code ORDER BY o.started_at, o.id)
    ) AS next_power_before,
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
      - public.calc_offshift_excluded_hours(oo.prev_ended_at, oo.started_at, oo.machine_code)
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
    THEN public.calc_offshift_excluded_hours(oo.prev_ended_at, oo.started_at, oo.machine_code)
    ELSE NULL
  END AS weekend_excluded_h
FROM ordered_ops oo
LEFT JOIN stone_agg sa ON sa.operation_id = oo.operation_id
LEFT JOIN step_agg st ON st.operation_id = oo.operation_id
LEFT JOIN wire_info wi ON wi.operation_id = oo.operation_id
LEFT JOIN check_agg ca ON ca.operation_id = oo.operation_id
LEFT JOIN public.machine_jobs mj ON mj.operation_id = oo.operation_id;

GRANT SELECT ON public.operation_kpis TO authenticated;

-- -----------------------------------------------------------------------------
-- 5. Storage Bucket for Brand Assets (`brand-assets`)
-- -----------------------------------------------------------------------------
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'brand-assets',
  'brand-assets',
  true,
  2097152,
  ARRAY['image/png', 'image/jpeg', 'image/webp', 'image/svg+xml']
)
ON CONFLICT (id) DO UPDATE SET
  public = EXCLUDED.public,
  file_size_limit = EXCLUDED.file_size_limit,
  allowed_mime_types = EXCLUDED.allowed_mime_types;

DROP POLICY IF EXISTS "brand_assets_public_read" ON storage.objects;
CREATE POLICY "brand_assets_public_read" ON storage.objects
  FOR SELECT TO public
  USING (bucket_id = 'brand-assets');

DROP POLICY IF EXISTS "brand_assets_admin_insert" ON storage.objects;
CREATE POLICY "brand_assets_admin_insert" ON storage.objects
  FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'brand-assets' AND (SELECT public.get_my_role()) = 'admin');

DROP POLICY IF EXISTS "brand_assets_admin_update" ON storage.objects;
CREATE POLICY "brand_assets_admin_update" ON storage.objects
  FOR UPDATE TO authenticated
  USING (bucket_id = 'brand-assets' AND (SELECT public.get_my_role()) = 'admin')
  WITH CHECK (bucket_id = 'brand-assets' AND (SELECT public.get_my_role()) = 'admin');

DROP POLICY IF EXISTS "brand_assets_admin_delete" ON storage.objects;
CREATE POLICY "brand_assets_admin_delete" ON storage.objects
  FOR DELETE TO authenticated
  USING (bucket_id = 'brand-assets' AND (SELECT public.get_my_role()) = 'admin');
