-- =============================================================================
-- WireCut OS — Migration 018: Specialized Roller & Groove Management Module
-- Introduces serialized physical roller drum assets (`roller_drums`),
-- per-drum groove sets (`roller_groove_sets`), an immutable service/inspection/
-- cost ledger (`roller_groove_events`), automatic operation-to-drum linkage,
-- and full-fleet + backward-compatible KPI views.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 1. Serialized Guide Roller Drum Assets (`public.roller_drums`)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.roller_drums (
  id bigserial PRIMARY KEY,
  serial text NOT NULL UNIQUE,
  name text NOT NULL,
  roller_position text NOT NULL DEFAULT 'main_set'
    CHECK (roller_position IN ('main_set', 'drive_drum', 'guide_roller', 'tension_roller')),
  manufacturer text,
  coating_material text NOT NULL DEFAULT 'Polyurethane 90A',
  initial_diameter_mm numeric NOT NULL DEFAULT 320 CHECK (initial_diameter_mm > 0),
  current_diameter_mm numeric NOT NULL DEFAULT 320 CHECK (current_diameter_mm > 0),
  min_diameter_mm numeric NOT NULL DEFAULT 290 CHECK (min_diameter_mm > 0),
  regroove_depth_loss_mm numeric NOT NULL DEFAULT 3.5 CHECK (regroove_depth_loss_mm > 0),
  groove_sets_count smallint NOT NULL DEFAULT 6 CHECK (groove_sets_count >= 1 AND groove_sets_count <= 24),
  purchase_cost numeric NOT NULL DEFAULT 0 CHECK (purchase_cost >= 0),
  status text NOT NULL DEFAULT 'spare'
    CHECK (status IN ('mounted', 'spare', 'regrooving', 'recoating', 'retired')),
  mounted_machine_code text REFERENCES public.machines(code) ON UPDATE CASCADE ON DELETE SET NULL,
  mounted_at timestamp without time zone,
  installed_at timestamp without time zone NOT NULL DEFAULT now(),
  notes text,
  created_at timestamp without time zone NOT NULL DEFAULT now(),
  updated_at timestamp without time zone NOT NULL DEFAULT now(),
  CONSTRAINT roller_drums_min_lt_initial CHECK (min_diameter_mm < initial_diameter_mm)
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_roller_drums_active_machine_pos
  ON public.roller_drums (mounted_machine_code, roller_position)
  WHERE status = 'mounted' AND mounted_machine_code IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_roller_drums_mounted_machine
  ON public.roller_drums (mounted_machine_code);

CREATE INDEX IF NOT EXISTS idx_roller_drums_status
  ON public.roller_drums (status);

-- -----------------------------------------------------------------------------
-- 2. Per-Drum Groove Sets (`public.roller_groove_sets`)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.roller_groove_sets (
  id bigserial PRIMARY KEY,
  drum_id bigint NOT NULL REFERENCES public.roller_drums(id) ON DELETE CASCADE,
  groove_set smallint NOT NULL CHECK (groove_set >= 1 AND groove_set <= 24),
  pitch_mm numeric NOT NULL DEFAULT 22.5 CHECK (pitch_mm > 0),
  target_slab_thickness_mm numeric NOT NULL DEFAULT 20 CHECK (target_slab_thickness_mm > 0),
  wire_diameter_mm numeric DEFAULT 7.3 CHECK (wire_diameter_mm IS NULL OR wire_diameter_mm > 0),
  max_uses integer NOT NULL DEFAULT 30 CHECK (max_uses > 0),
  manual_offset_uses integer NOT NULL DEFAULT 0 CHECK (manual_offset_uses >= 0),
  regroove_count integer NOT NULL DEFAULT 0 CHECK (regroove_count >= 0),
  status text NOT NULL DEFAULT 'active'
    CHECK (status IN ('active', 'standby', 'worn', 'regrooving', 'retired')),
  last_regrooved_at timestamp without time zone,
  last_inspected_at timestamp without time zone,
  notes text,
  updated_at timestamp without time zone NOT NULL DEFAULT now(),
  UNIQUE (drum_id, groove_set)
);

CREATE INDEX IF NOT EXISTS idx_roller_groove_sets_drum_id
  ON public.roller_groove_sets (drum_id);

CREATE INDEX IF NOT EXISTS idx_roller_groove_sets_status
  ON public.roller_groove_sets (status);

-- -----------------------------------------------------------------------------
-- 3. Immutable Service, Inspection & Cost Ledger (`public.roller_groove_events`)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.roller_groove_events (
  id bigserial PRIMARY KEY,
  drum_id bigint NOT NULL REFERENCES public.roller_drums(id) ON DELETE CASCADE,
  groove_set_id bigint REFERENCES public.roller_groove_sets(id) ON DELETE SET NULL,
  event_type text NOT NULL
    CHECK (event_type IN ('inspection', 'regroove', 'recoat', 'mount', 'unmount', 'repair', 'retire')),
  machine_code text REFERENCES public.machines(code) ON UPDATE CASCADE ON DELETE SET NULL,
  diameter_before_mm numeric,
  diameter_after_mm numeric,
  groove_depth_mm numeric,
  condition text,
  cost numeric NOT NULL DEFAULT 0 CHECK (cost >= 0),
  vendor text,
  work_order_id bigint REFERENCES public.work_orders(id) ON DELETE SET NULL,
  performed_by text,
  performed_at timestamp without time zone NOT NULL DEFAULT now(),
  notes text,
  created_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at timestamp without time zone NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_roller_groove_events_drum_performed
  ON public.roller_groove_events (drum_id, performed_at DESC);

CREATE INDEX IF NOT EXISTS idx_roller_groove_events_groove_set_id
  ON public.roller_groove_events (groove_set_id);

CREATE INDEX IF NOT EXISTS idx_roller_groove_events_work_order_id
  ON public.roller_groove_events (work_order_id);

-- -----------------------------------------------------------------------------
-- 4. Row Level Security, Grants & Audit Triggers
-- -----------------------------------------------------------------------------
ALTER TABLE public.roller_drums ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.roller_groove_sets ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.roller_groove_events ENABLE ROW LEVEL SECURITY;

GRANT SELECT, INSERT, UPDATE, DELETE ON public.roller_drums TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.roller_groove_sets TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.roller_groove_events TO authenticated;
GRANT USAGE, SELECT ON SEQUENCE public.roller_drums_id_seq TO authenticated;
GRANT USAGE, SELECT ON SEQUENCE public.roller_groove_sets_id_seq TO authenticated;
GRANT USAGE, SELECT ON SEQUENCE public.roller_groove_events_id_seq TO authenticated;

-- roller_drums policies
DROP POLICY IF EXISTS "roller_drums_select_auth" ON public.roller_drums;
CREATE POLICY "roller_drums_select_auth" ON public.roller_drums
  FOR SELECT TO authenticated
  USING ((SELECT public.get_my_role()) IS NOT NULL);

DROP POLICY IF EXISTS "roller_drums_insert_mgr" ON public.roller_drums;
CREATE POLICY "roller_drums_insert_mgr" ON public.roller_drums
  FOR INSERT TO authenticated
  WITH CHECK ((SELECT public.get_my_role()) IN ('admin', 'supervisor'));

DROP POLICY IF EXISTS "roller_drums_update_mgr" ON public.roller_drums;
CREATE POLICY "roller_drums_update_mgr" ON public.roller_drums
  FOR UPDATE TO authenticated
  USING ((SELECT public.get_my_role()) IN ('admin', 'supervisor'))
  WITH CHECK ((SELECT public.get_my_role()) IN ('admin', 'supervisor'));

DROP POLICY IF EXISTS "roller_drums_delete_admin" ON public.roller_drums;
CREATE POLICY "roller_drums_delete_admin" ON public.roller_drums
  FOR DELETE TO authenticated
  USING ((SELECT public.get_my_role()) = 'admin');

-- roller_groove_sets policies
DROP POLICY IF EXISTS "roller_groove_sets_select_auth" ON public.roller_groove_sets;
CREATE POLICY "roller_groove_sets_select_auth" ON public.roller_groove_sets
  FOR SELECT TO authenticated
  USING ((SELECT public.get_my_role()) IS NOT NULL);

DROP POLICY IF EXISTS "roller_groove_sets_insert_mgr" ON public.roller_groove_sets;
CREATE POLICY "roller_groove_sets_insert_mgr" ON public.roller_groove_sets
  FOR INSERT TO authenticated
  WITH CHECK ((SELECT public.get_my_role()) IN ('admin', 'supervisor'));

DROP POLICY IF EXISTS "roller_groove_sets_update_mgr" ON public.roller_groove_sets;
CREATE POLICY "roller_groove_sets_update_mgr" ON public.roller_groove_sets
  FOR UPDATE TO authenticated
  USING ((SELECT public.get_my_role()) IN ('admin', 'supervisor'))
  WITH CHECK ((SELECT public.get_my_role()) IN ('admin', 'supervisor'));

DROP POLICY IF EXISTS "roller_groove_sets_delete_admin" ON public.roller_groove_sets;
CREATE POLICY "roller_groove_sets_delete_admin" ON public.roller_groove_sets
  FOR DELETE TO authenticated
  USING ((SELECT public.get_my_role()) = 'admin');

-- roller_groove_events policies (operators may log inspections; admin/supervisor all)
DROP POLICY IF EXISTS "roller_groove_events_select_auth" ON public.roller_groove_events;
CREATE POLICY "roller_groove_events_select_auth" ON public.roller_groove_events
  FOR SELECT TO authenticated
  USING ((SELECT public.get_my_role()) IS NOT NULL);

DROP POLICY IF EXISTS "roller_groove_events_insert_role" ON public.roller_groove_events;
CREATE POLICY "roller_groove_events_insert_role" ON public.roller_groove_events
  FOR INSERT TO authenticated
  WITH CHECK (
    (SELECT public.get_my_role()) IN ('admin', 'supervisor')
    OR ((SELECT public.get_my_role()) = 'operator' AND event_type = 'inspection' AND cost = 0)
  );

DROP POLICY IF EXISTS "roller_groove_events_update_admin" ON public.roller_groove_events;
CREATE POLICY "roller_groove_events_update_admin" ON public.roller_groove_events
  FOR UPDATE TO authenticated
  USING ((SELECT public.get_my_role()) = 'admin')
  WITH CHECK ((SELECT public.get_my_role()) = 'admin');

DROP POLICY IF EXISTS "roller_groove_events_delete_admin" ON public.roller_groove_events;
CREATE POLICY "roller_groove_events_delete_admin" ON public.roller_groove_events
  FOR DELETE TO authenticated
  USING ((SELECT public.get_my_role()) = 'admin');

-- Audit triggers
DROP TRIGGER IF EXISTS trg_audit_roller_drums ON public.roller_drums;
CREATE TRIGGER trg_audit_roller_drums
  AFTER INSERT OR UPDATE OR DELETE ON public.roller_drums
  FOR EACH ROW EXECUTE FUNCTION public.record_audit_log();

DROP TRIGGER IF EXISTS trg_audit_roller_groove_sets ON public.roller_groove_sets;
CREATE TRIGGER trg_audit_roller_groove_sets
  AFTER INSERT OR UPDATE OR DELETE ON public.roller_groove_sets
  FOR EACH ROW EXECUTE FUNCTION public.record_audit_log();

DROP TRIGGER IF EXISTS trg_audit_roller_groove_events ON public.roller_groove_events;
CREATE TRIGGER trg_audit_roller_groove_events
  AFTER INSERT OR UPDATE OR DELETE ON public.roller_groove_events
  FOR EACH ROW EXECUTE FUNCTION public.record_audit_log();

-- -----------------------------------------------------------------------------
-- 5. Extend `operation_details` (1..24 groove sets + auto-linked drum/set FKs)
-- -----------------------------------------------------------------------------
DO $$
DECLARE
  constraint_name text;
BEGIN
  SELECT con.conname INTO constraint_name
  FROM pg_constraint con
  JOIN pg_class rel ON rel.oid = con.conrelid
  JOIN pg_namespace nsp ON nsp.oid = rel.relnamespace
  WHERE nsp.nspname = 'public'
    AND rel.relname = 'operation_details'
    AND con.contype = 'c'
    AND pg_get_constraintdef(con.oid) ILIKE '%groove_set%';

  IF constraint_name IS NOT NULL THEN
    EXECUTE format('ALTER TABLE public.operation_details DROP CONSTRAINT %I', constraint_name);
  END IF;
END $$;

ALTER TABLE public.operation_details
  ADD CONSTRAINT operation_details_groove_set_check
  CHECK (groove_set IS NULL OR (groove_set >= 1 AND groove_set <= 24));

ALTER TABLE public.operation_details
  ADD COLUMN IF NOT EXISTS roller_drum_id bigint REFERENCES public.roller_drums(id) ON DELETE SET NULL;

ALTER TABLE public.operation_details
  ADD COLUMN IF NOT EXISTS groove_set_id bigint REFERENCES public.roller_groove_sets(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_operation_details_roller_drum_id
  ON public.operation_details (roller_drum_id);

CREATE INDEX IF NOT EXISTS idx_operation_details_groove_set_id
  ON public.operation_details (groove_set_id);

-- Auto-link trigger: resolves roller_drum_id & groove_set_id from the machine's
-- mounted drum (preferring 'main_set') whenever groove_set is provided.
CREATE OR REPLACE FUNCTION public.resolve_operation_groove_links()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_machine_code text;
  v_drum_id bigint;
  v_set_id bigint;
BEGIN
  IF NEW.groove_set IS NULL THEN
    NEW.roller_drum_id := NULL;
    NEW.groove_set_id := NULL;
    RETURN NEW;
  END IF;

  -- If groove_set changed on UPDATE without an explicit new groove_set_id, re-resolve it
  IF TG_OP = 'UPDATE'
     AND OLD.groove_set IS DISTINCT FROM NEW.groove_set
     AND NEW.groove_set_id IS NOT DISTINCT FROM OLD.groove_set_id THEN
    NEW.groove_set_id := NULL;
  END IF;

  IF NEW.roller_drum_id IS NULL THEN
    SELECT o.machine_code INTO v_machine_code
    FROM public.operations o
    WHERE o.id = NEW.operation_id;

    IF v_machine_code IS NOT NULL THEN
      SELECT rd.id INTO v_drum_id
      FROM public.roller_drums rd
      WHERE rd.mounted_machine_code = v_machine_code
        AND rd.status = 'mounted'
      ORDER BY (rd.roller_position = 'main_set') DESC, rd.mounted_at DESC NULLS LAST, rd.id ASC
      LIMIT 1;

      NEW.roller_drum_id := v_drum_id;
    END IF;
  END IF;

  IF NEW.roller_drum_id IS NOT NULL AND NEW.groove_set_id IS NULL THEN
    SELECT rgs.id INTO v_set_id
    FROM public.roller_groove_sets rgs
    WHERE rgs.drum_id = NEW.roller_drum_id
      AND rgs.groove_set = NEW.groove_set
    LIMIT 1;

    NEW.groove_set_id := v_set_id;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_resolve_operation_groove_links ON public.operation_details;
CREATE TRIGGER trg_resolve_operation_groove_links
  BEFORE INSERT OR UPDATE OF groove_set, roller_drum_id, groove_set_id
  ON public.operation_details
  FOR EACH ROW
  EXECUTE FUNCTION public.resolve_operation_groove_links();

-- -----------------------------------------------------------------------------
-- 6. Idempotent Seed for Existing Machines & Backfill of Historical Operations
-- -----------------------------------------------------------------------------
INSERT INTO public.roller_drums (
  serial,
  name,
  roller_position,
  coating_material,
  initial_diameter_mm,
  current_diameter_mm,
  min_diameter_mm,
  regroove_depth_loss_mm,
  groove_sets_count,
  status,
  mounted_machine_code,
  mounted_at,
  notes
)
SELECT
  'DRUM-' || UPPER(REGEXP_REPLACE(m.code, '[^A-Za-z0-9]+', '', 'g')) || '-01',
  m.name || ' — Primary Guide Drum Set',
  'main_set',
  'Polyurethane 90A',
  320,
  320,
  290,
  3.5,
  COALESCE(m.groove_sets_count, 6),
  'mounted',
  m.code,
  COALESCE(m.created_at, now()),
  'Auto-seeded default guide roller drum assembly'
FROM public.machines m
WHERE NOT EXISTS (
  SELECT 1
  FROM public.roller_drums rd
  WHERE rd.mounted_machine_code = m.code
    AND rd.status = 'mounted'
    AND rd.roller_position = 'main_set'
)
ON CONFLICT (serial) DO NOTHING;

-- Seed groove sets 1..groove_sets_count for every drum, preserving legacy
-- public.roller_grooves metadata on the default machine's primary drum.
INSERT INTO public.roller_groove_sets (
  drum_id,
  groove_set,
  pitch_mm,
  target_slab_thickness_mm,
  max_uses,
  manual_offset_uses,
  status,
  last_inspected_at,
  notes
)
SELECT
  rd.id,
  gs.n::smallint,
  22.5,
  20,
  COALESCE(legacy.max_uses, 30),
  COALESCE(legacy.manual_offset_uses, 0),
  CASE
    WHEN legacy.status = 're-grooving' THEN 'regrooving'
    WHEN legacy.status IN ('active', 'standby', 'worn', 'regrooving', 'retired') THEN legacy.status
    ELSE 'active'
  END,
  legacy.last_inspected_at,
  legacy.notes
FROM public.roller_drums rd
CROSS JOIN LATERAL generate_series(1, rd.groove_sets_count) AS gs(n)
LEFT JOIN public.machines m ON m.code = rd.mounted_machine_code
LEFT JOIN public.roller_grooves legacy
  ON legacy.groove_set = gs.n
  AND COALESCE(m.is_default, false) = true
ON CONFLICT (drum_id, groove_set) DO NOTHING;

-- Backfill historical operation_details.roller_drum_id & groove_set_id
UPDATE public.operation_details d
SET
  roller_drum_id = matched.drum_id,
  groove_set_id = matched.set_id
FROM (
  SELECT
    od.operation_id,
    rd.id AS drum_id,
    rgs.id AS set_id
  FROM public.operation_details od
  JOIN public.operations o ON o.id = od.operation_id
  JOIN LATERAL (
    SELECT r.id
    FROM public.roller_drums r
    WHERE r.mounted_machine_code = o.machine_code
      AND r.status = 'mounted'
    ORDER BY (r.roller_position = 'main_set') DESC, r.mounted_at DESC NULLS LAST, r.id ASC
    LIMIT 1
  ) rd ON true
  LEFT JOIN public.roller_groove_sets rgs
    ON rgs.drum_id = rd.id
    AND rgs.groove_set = od.groove_set
  WHERE od.groove_set IS NOT NULL
    AND od.roller_drum_id IS NULL
) matched
WHERE d.operation_id = matched.operation_id;

-- -----------------------------------------------------------------------------
-- 7. Update `operation_kpis` View (appends roller_drum_id & groove_set_id)
-- -----------------------------------------------------------------------------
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
    d.total_loops,
    d.roller_drum_id,
    d.groove_set_id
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
  END AS weekend_excluded_h,
  oo.roller_drum_id,
  oo.groove_set_id
FROM ordered_ops oo
LEFT JOIN stone_agg sa ON sa.operation_id = oo.operation_id
LEFT JOIN step_agg st ON st.operation_id = oo.operation_id
LEFT JOIN wire_info wi ON wi.operation_id = oo.operation_id
LEFT JOIN check_agg ca ON ca.operation_id = oo.operation_id
LEFT JOIN public.machine_jobs mj ON mj.operation_id = oo.operation_id;

GRANT SELECT ON public.operation_kpis TO authenticated;

-- -----------------------------------------------------------------------------
-- 8. KPI Views: `roller_drum_kpis`, `roller_groove_set_kpis`, `roller_groove_kpis`
-- -----------------------------------------------------------------------------
CREATE OR REPLACE VIEW public.roller_drum_kpis
WITH (security_invoker = true)
AS
WITH set_stats AS (
  SELECT
    rgs.drum_id,
    COUNT(*) AS total_sets_count,
    COUNT(*) FILTER (WHERE rgs.status IN ('active', 'standby')) AS active_sets_count,
    COUNT(*) FILTER (WHERE rgs.status IN ('worn', 'regrooving')) AS worn_sets_count,
    MAX(rgs.last_inspected_at) AS latest_set_inspected_at
  FROM public.roller_groove_sets rgs
  GROUP BY rgs.drum_id
),
op_stats AS (
  SELECT
    ok.roller_drum_id AS drum_id,
    COUNT(ok.operation_id) AS total_operations,
    SUM(ok.area_m2) AS total_area_m2,
    SUM(ok.hours) AS total_hours,
    MAX(ok.started_at) AS last_used_at
  FROM public.operation_kpis ok
  WHERE ok.roller_drum_id IS NOT NULL
  GROUP BY ok.roller_drum_id
),
event_stats AS (
  SELECT
    ev.drum_id,
    COUNT(*) FILTER (WHERE ev.event_type = 'regroove') AS regroove_events_count,
    COUNT(*) FILTER (WHERE ev.event_type = 'recoat') AS recoat_events_count,
    COALESCE(SUM(ev.cost), 0) AS total_service_cost,
    MAX(ev.performed_at) FILTER (WHERE ev.event_type = 'inspection') AS latest_event_inspected_at
  FROM public.roller_groove_events ev
  GROUP BY ev.drum_id
)
SELECT
  rd.id AS drum_id,
  rd.serial,
  rd.name,
  rd.roller_position,
  rd.manufacturer,
  rd.coating_material,
  rd.initial_diameter_mm,
  rd.current_diameter_mm,
  rd.min_diameter_mm,
  rd.regroove_depth_loss_mm,
  rd.groove_sets_count,
  rd.purchase_cost,
  rd.status,
  rd.mounted_machine_code,
  rd.mounted_at,
  rd.installed_at,
  rd.notes,
  GREATEST(0, rd.current_diameter_mm - rd.min_diameter_mm) AS coating_remaining_mm,
  CASE
    WHEN rd.initial_diameter_mm > rd.min_diameter_mm
    THEN LEAST(100, GREATEST(0, ((rd.current_diameter_mm - rd.min_diameter_mm) / (rd.initial_diameter_mm - rd.min_diameter_mm)) * 100.0))
    ELSE 0
  END AS coating_life_pct,
  CASE
    WHEN rd.regroove_depth_loss_mm > 0
    THEN FLOOR(GREATEST(0, rd.current_diameter_mm - rd.min_diameter_mm) / rd.regroove_depth_loss_mm)::integer
    ELSE 0
  END AS estimated_regrooves_left,
  COALESCE(ss.active_sets_count, 0) AS active_sets_count,
  COALESCE(ss.worn_sets_count, 0) AS worn_sets_count,
  COALESCE(os.total_operations, 0) AS total_operations,
  COALESCE(os.total_area_m2, 0) AS total_area_m2,
  COALESCE(os.total_hours, 0) AS total_hours,
  COALESCE(es.regroove_events_count, 0) AS regroove_events_count,
  COALESCE(es.recoat_events_count, 0) AS recoat_events_count,
  COALESCE(es.total_service_cost, 0) AS total_service_cost,
  (rd.purchase_cost + COALESCE(es.total_service_cost, 0)) AS total_lifecycle_cost,
  CASE
    WHEN COALESCE(os.total_area_m2, 0) > 0
    THEN (rd.purchase_cost + COALESCE(es.total_service_cost, 0)) / os.total_area_m2
    ELSE NULL
  END AS cost_per_m2,
  os.last_used_at,
  GREATEST(ss.latest_set_inspected_at, es.latest_event_inspected_at) AS last_inspected_at
FROM public.roller_drums rd
LEFT JOIN set_stats ss ON ss.drum_id = rd.id
LEFT JOIN op_stats os ON os.drum_id = rd.id
LEFT JOIN event_stats es ON es.drum_id = rd.id
ORDER BY (rd.status = 'mounted') DESC, rd.mounted_machine_code ASC NULLS LAST, rd.serial ASC;

CREATE OR REPLACE VIEW public.roller_groove_set_kpis
WITH (security_invoker = true)
AS
SELECT
  rgs.id AS groove_set_id,
  rd.id AS drum_id,
  rd.serial AS drum_serial,
  rd.name AS drum_name,
  rd.status AS drum_status,
  rd.mounted_machine_code AS machine_code,
  rgs.groove_set,
  rgs.pitch_mm,
  rgs.target_slab_thickness_mm,
  rgs.wire_diameter_mm,
  rgs.max_uses,
  rgs.manual_offset_uses,
  rgs.regroove_count,
  rgs.status,
  rgs.last_regrooved_at,
  rgs.last_inspected_at,
  rgs.notes,
  rd.current_diameter_mm,
  rd.min_diameter_mm,
  COUNT(ok.operation_id) AS logged_operations,
  CASE
    WHEN rgs.last_regrooved_at IS NULL THEN
      GREATEST(
        COALESCE(MAX(ok.groove_use_no) FILTER (WHERE COALESCE(ok.status, 'completed') <> 'aborted'), 0),
        COUNT(ok.operation_id) FILTER (WHERE COALESCE(ok.status, 'completed') <> 'aborted')::integer
      ) + rgs.manual_offset_uses
    ELSE
      COUNT(ok.operation_id) FILTER (
        WHERE COALESCE(ok.status, 'completed') <> 'aborted'
          AND ok.started_at > rgs.last_regrooved_at
      )::integer + rgs.manual_offset_uses
  END AS current_uses,
  SUM(ok.area_m2) AS total_area_m2,
  SUM(ok.hours) AS total_hours,
  MAX(ok.started_at) AS last_used_at
FROM public.roller_groove_sets rgs
JOIN public.roller_drums rd ON rd.id = rgs.drum_id
LEFT JOIN public.operation_kpis ok
  ON ok.groove_set_id = rgs.id
GROUP BY
  rgs.id, rd.id, rd.serial, rd.name, rd.status, rd.mounted_machine_code,
  rgs.groove_set, rgs.pitch_mm, rgs.target_slab_thickness_mm, rgs.wire_diameter_mm,
  rgs.max_uses, rgs.manual_offset_uses, rgs.regroove_count, rgs.status,
  rgs.last_regrooved_at, rgs.last_inspected_at, rgs.notes,
  rd.current_diameter_mm, rd.min_diameter_mm
ORDER BY rd.mounted_machine_code ASC NULLS LAST, rd.serial ASC, rgs.groove_set ASC;

-- Backward-compatible mounted-only view preserving all legacy column names
CREATE OR REPLACE VIEW public.roller_groove_kpis
WITH (security_invoker = true)
AS
SELECT
  groove_set,
  max_uses,
  manual_offset_uses,
  status,
  last_inspected_at,
  notes,
  logged_operations,
  current_uses,
  total_area_m2,
  total_hours,
  last_used_at,
  groove_set_id,
  drum_id,
  drum_serial,
  drum_name,
  machine_code,
  pitch_mm,
  target_slab_thickness_mm,
  regroove_count,
  last_regrooved_at,
  current_diameter_mm,
  min_diameter_mm
FROM public.roller_groove_set_kpis
WHERE drum_status = 'mounted'
ORDER BY machine_code ASC NULLS LAST, groove_set ASC;

GRANT SELECT ON public.roller_drum_kpis TO authenticated;
GRANT SELECT ON public.roller_groove_set_kpis TO authenticated;
GRANT SELECT ON public.roller_groove_kpis TO authenticated;

-- -----------------------------------------------------------------------------
-- 9. Transactional RPCs: `mount_roller_drum` & `log_roller_groove_event`
-- Ensures atomic drum swaps and RLS-safe operator inspections.
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.mount_roller_drum(
  p_drum_id bigint,
  p_target_machine_code text DEFAULT NULL,
  p_performed_by text DEFAULT NULL,
  p_performed_at timestamp without time zone DEFAULT now(),
  p_notes text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_role text;
  v_drum public.roller_drums%ROWTYPE;
  v_prev RECORD;
  v_target text;
  v_actor text;
BEGIN
  v_role := public.get_my_role();
  IF v_role NOT IN ('admin', 'supervisor') THEN
    RAISE EXCEPTION 'Only admins and supervisors can mount or unmount roller drums.';
  END IF;

  SELECT * INTO v_drum
  FROM public.roller_drums
  WHERE id = p_drum_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Roller drum not found.';
  END IF;
  IF v_drum.status = 'retired' THEN
    RAISE EXCEPTION 'Cannot mount a retired roller drum.';
  END IF;

  v_target := NULLIF(TRIM(COALESCE(p_target_machine_code, '')), '');
  v_actor := COALESCE(NULLIF(TRIM(COALESCE(p_performed_by, '')), ''), 'Supervisor');

  -- Short-circuit no-ops
  IF v_target IS NULL AND v_drum.status = 'spare' AND v_drum.mounted_machine_code IS NULL THEN
    RETURN jsonb_build_object('serial', v_drum.serial, 'action', 'noop');
  END IF;
  IF v_target IS NOT NULL AND v_drum.status = 'mounted' AND v_drum.mounted_machine_code = v_target THEN
    RETURN jsonb_build_object('serial', v_drum.serial, 'action', 'noop');
  END IF;

  IF v_target IS NULL THEN
    UPDATE public.roller_drums
    SET status = 'spare',
        mounted_machine_code = NULL,
        mounted_at = NULL,
        updated_at = p_performed_at
    WHERE id = p_drum_id;

    INSERT INTO public.roller_groove_events (
      drum_id, event_type, machine_code, diameter_before_mm, diameter_after_mm,
      performed_by, performed_at, notes, created_by
    ) VALUES (
      p_drum_id, 'unmount', v_drum.mounted_machine_code,
      v_drum.current_diameter_mm, v_drum.current_diameter_mm,
      v_actor, p_performed_at,
      COALESCE(NULLIF(p_notes, ''), 'Unmounted from ' || COALESCE(v_drum.mounted_machine_code, 'machine') || ' to spare stock'),
      auth.uid()
    );

    RETURN jsonb_build_object('serial', v_drum.serial, 'action', 'unmounted');
  END IF;

  -- Unmount any drum occupying (v_target, v_drum.roller_position)
  FOR v_prev IN
    SELECT id, serial, current_diameter_mm
    FROM public.roller_drums
    WHERE mounted_machine_code = v_target
      AND roller_position = v_drum.roller_position
      AND status = 'mounted'
      AND id <> p_drum_id
    FOR UPDATE
  LOOP
    UPDATE public.roller_drums
    SET status = 'spare',
        mounted_machine_code = NULL,
        mounted_at = NULL,
        updated_at = p_performed_at
    WHERE id = v_prev.id;

    INSERT INTO public.roller_groove_events (
      drum_id, event_type, machine_code, diameter_before_mm, diameter_after_mm,
      performed_by, performed_at, notes, created_by
    ) VALUES (
      v_prev.id, 'unmount', v_target,
      v_prev.current_diameter_mm, v_prev.current_diameter_mm,
      v_actor, p_performed_at,
      'Swapped out on ' || v_target || ' for ' || v_drum.serial,
      auth.uid()
    );
  END LOOP;

  -- If moving from another machine, log unmount from old machine
  IF v_drum.mounted_machine_code IS NOT NULL AND v_drum.mounted_machine_code <> v_target THEN
    INSERT INTO public.roller_groove_events (
      drum_id, event_type, machine_code, diameter_before_mm, diameter_after_mm,
      performed_by, performed_at, notes, created_by
    ) VALUES (
      p_drum_id, 'unmount', v_drum.mounted_machine_code,
      v_drum.current_diameter_mm, v_drum.current_diameter_mm,
      v_actor, p_performed_at,
      'Moved from ' || v_drum.mounted_machine_code || ' to ' || v_target,
      auth.uid()
    );
  END IF;

  UPDATE public.roller_drums
  SET status = 'mounted',
      mounted_machine_code = v_target,
      mounted_at = p_performed_at,
      updated_at = p_performed_at
  WHERE id = p_drum_id;

  INSERT INTO public.roller_groove_events (
    drum_id, event_type, machine_code, diameter_before_mm, diameter_after_mm,
    performed_by, performed_at, notes, created_by
  ) VALUES (
    p_drum_id, 'mount', v_target,
    v_drum.current_diameter_mm, v_drum.current_diameter_mm,
    v_actor, p_performed_at,
    COALESCE(NULLIF(p_notes, ''), 'Mounted on ' || v_target),
    auth.uid()
  );

  RETURN jsonb_build_object('serial', v_drum.serial, 'action', 'mounted', 'machine_code', v_target);
END;
$$;

CREATE OR REPLACE FUNCTION public.log_roller_groove_event(
  p_drum_id bigint,
  p_groove_set_id bigint DEFAULT NULL,
  p_event_type text DEFAULT 'inspection',
  p_diameter_after_mm numeric DEFAULT NULL,
  p_groove_depth_mm numeric DEFAULT NULL,
  p_condition text DEFAULT NULL,
  p_cost numeric DEFAULT 0,
  p_vendor text DEFAULT NULL,
  p_work_order_id bigint DEFAULT NULL,
  p_performed_by text DEFAULT NULL,
  p_performed_at timestamp without time zone DEFAULT now(),
  p_notes text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_role text;
  v_is_manager boolean;
  v_drum public.roller_drums%ROWTYPE;
  v_diam_before numeric;
  v_diam_after numeric;
  v_cost numeric;
  v_vendor text;
  v_wo_id bigint;
  v_event_id bigint;
BEGIN
  v_role := public.get_my_role();
  v_is_manager := v_role IN ('admin', 'supervisor');

  IF NOT v_is_manager AND NOT (v_role = 'operator' AND p_event_type = 'inspection') THEN
    RAISE EXCEPTION 'Only admins and supervisors can log non-inspection groove events.';
  END IF;

  IF p_event_type NOT IN ('inspection', 'regroove', 'recoat', 'repair', 'retire') THEN
    RAISE EXCEPTION 'Invalid event type: %', p_event_type;
  END IF;

  SELECT * INTO v_drum
  FROM public.roller_drums
  WHERE id = p_drum_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Roller drum not found.';
  END IF;

  -- Verify groove_set_id belongs to p_drum_id
  IF p_groove_set_id IS NOT NULL THEN
    IF NOT EXISTS (
      SELECT 1 FROM public.roller_groove_sets
      WHERE id = p_groove_set_id AND drum_id = p_drum_id
    ) THEN
      RAISE EXCEPTION 'Selected groove set does not belong to this roller drum.';
    END IF;
  END IF;

  v_diam_before := v_drum.current_diameter_mm;
  v_diam_after := COALESCE(p_diameter_after_mm, v_diam_before);

  IF p_event_type = 'regroove' AND p_diameter_after_mm IS NULL THEN
    v_diam_after := GREATEST(0.1, v_diam_before - v_drum.regroove_depth_loss_mm);
  END IF;

  IF p_event_type = 'recoat' THEN
    IF p_diameter_after_mm IS NULL OR p_diameter_after_mm <= v_drum.min_diameter_mm THEN
      RAISE EXCEPTION 'Recoat diameter must be greater than minimum diameter (% mm).', v_drum.min_diameter_mm;
    END IF;
  END IF;

  -- Enforce operator restrictions
  IF v_is_manager THEN
    v_cost := GREATEST(0, COALESCE(p_cost, 0));
    v_vendor := NULLIF(TRIM(COALESCE(p_vendor, '')), '');
    v_wo_id := p_work_order_id;
  ELSE
    v_cost := 0;
    v_vendor := NULL;
    v_wo_id := NULL;
  END IF;

  INSERT INTO public.roller_groove_events (
    drum_id, groove_set_id, event_type, machine_code,
    diameter_before_mm, diameter_after_mm, groove_depth_mm,
    condition, cost, vendor, work_order_id,
    performed_by, performed_at, notes, created_by
  ) VALUES (
    p_drum_id, p_groove_set_id, p_event_type, v_drum.mounted_machine_code,
    v_diam_before, v_diam_after, p_groove_depth_mm,
    NULLIF(TRIM(COALESCE(p_condition, '')), ''),
    v_cost, v_vendor, v_wo_id,
    COALESCE(NULLIF(TRIM(COALESCE(p_performed_by, '')), ''), 'Operator'),
    p_performed_at,
    NULLIF(TRIM(COALESCE(p_notes, '')), ''),
    auth.uid()
  )
  RETURNING id INTO v_event_id;

  IF p_event_type = 'inspection' THEN
    IF p_diameter_after_mm IS NOT NULL THEN
      UPDATE public.roller_drums
      SET current_diameter_mm = v_diam_after,
          updated_at = p_performed_at
      WHERE id = p_drum_id;
    END IF;
    IF p_groove_set_id IS NOT NULL THEN
      UPDATE public.roller_groove_sets
      SET last_inspected_at = p_performed_at,
          updated_at = p_performed_at
      WHERE id = p_groove_set_id AND drum_id = p_drum_id;
    END IF;
  ELSIF p_event_type = 'regroove' THEN
    UPDATE public.roller_drums
    SET current_diameter_mm = v_diam_after,
        updated_at = p_performed_at
    WHERE id = p_drum_id;

    IF p_groove_set_id IS NOT NULL THEN
      UPDATE public.roller_groove_sets
      SET regroove_count = regroove_count + 1,
          manual_offset_uses = 0,
          last_regrooved_at = p_performed_at,
          last_inspected_at = p_performed_at,
          status = 'active',
          updated_at = p_performed_at
      WHERE id = p_groove_set_id AND drum_id = p_drum_id;
    ELSE
      UPDATE public.roller_groove_sets
      SET regroove_count = regroove_count + 1,
          manual_offset_uses = 0,
          last_regrooved_at = p_performed_at,
          last_inspected_at = p_performed_at,
          status = 'active',
          updated_at = p_performed_at
      WHERE drum_id = p_drum_id;
    END IF;
  ELSIF p_event_type = 'recoat' THEN
    UPDATE public.roller_drums
    SET initial_diameter_mm = v_diam_after,
        current_diameter_mm = v_diam_after,
        updated_at = p_performed_at
    WHERE id = p_drum_id;

    UPDATE public.roller_groove_sets
    SET regroove_count = 0,
        manual_offset_uses = 0,
        last_regrooved_at = p_performed_at,
        last_inspected_at = p_performed_at,
        status = 'active',
        updated_at = p_performed_at
    WHERE drum_id = p_drum_id;
  ELSIF p_event_type = 'retire' THEN
    UPDATE public.roller_drums
    SET status = 'retired',
        mounted_machine_code = NULL,
        mounted_at = NULL,
        updated_at = p_performed_at
    WHERE id = p_drum_id;

    UPDATE public.roller_groove_sets
    SET status = 'retired',
        updated_at = p_performed_at
    WHERE drum_id = p_drum_id;
  END IF;

  RETURN jsonb_build_object('event_id', v_event_id, 'serial', v_drum.serial);
END;
$$;

GRANT EXECUTE ON FUNCTION public.mount_roller_drum(bigint, text, text, timestamp without time zone, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.log_roller_groove_event(bigint, bigint, text, numeric, numeric, text, numeric, text, bigint, text, timestamp without time zone, text) TO authenticated;
