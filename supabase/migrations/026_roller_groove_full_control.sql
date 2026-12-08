-- =============================================================================
-- WireCut OS — Migration 026: Roller & Groove Full Control (4-Drum × 736-Groove)
-- Aligns roller blueprint defaults with Changsha Beto DX3623J.80.5-22:
--   - OD 330 mm (±0.02 mm 4-piece match), steel core 273 mm
--   - Total length 2410 mm, coating length 2300 mm, end-face margin 55 mm
--   - First groove offset 10 mm, grooved span 735 × 3.10 = 2278.50 mm (736 grooves)
--   - 6 interleaved sets (step = 6 => 18.6 mm spacing, 18 mm slab)
-- Adds:
--   - `public.roller_drum_units` (4 synchronized drums per assembly with Set-1 offsets 1/3/5/5)
--   - `public.roller_groove_states` (sparse per-groove defect/inspection overrides)
--   - `operation_details.block_center_offset_grooves` (optional off-center shift)
--   - RLS-safe RPCs `upsert_roller_groove_states` & `update_roller_drum_units_diameters`
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 1. Align `public.roller_drums` & `public.roller_groove_sets` to DX3623J.80.5-22
-- -----------------------------------------------------------------------------
ALTER TABLE public.roller_drums
  ADD COLUMN IF NOT EXISTS total_length_mm numeric NOT NULL DEFAULT 2410 CHECK (total_length_mm > 0);

ALTER TABLE public.roller_drums
  ADD COLUMN IF NOT EXISTS coating_length_mm numeric NOT NULL DEFAULT 2300 CHECK (coating_length_mm > 0);

ALTER TABLE public.roller_drums
  ADD COLUMN IF NOT EXISTS first_groove_offset_mm numeric NOT NULL DEFAULT 10 CHECK (first_groove_offset_mm >= 0);

ALTER TABLE public.roller_drums
  ADD COLUMN IF NOT EXISTS end_face_margin_mm numeric NOT NULL DEFAULT 55 CHECK (end_face_margin_mm >= 0);

ALTER TABLE public.roller_drums
  ALTER COLUMN drawing_no SET DEFAULT 'DX3623J.80.5-22',
  ALTER COLUMN core_diameter_mm SET DEFAULT 273,
  ALTER COLUMN groove_sets_count SET DEFAULT 6;

ALTER TABLE public.roller_groove_sets
  ALTER COLUMN pitch_mm SET DEFAULT 18.6,
  ALTER COLUMN target_slab_thickness_mm SET DEFAULT 18;

-- Update untouched auto-seeded default drums from DX3623J.50.5-22 / 272mm to DX3623J.80.5-22 / 273mm
-- (Never deletes existing Set #7 rows if operations already reference them)
UPDATE public.roller_drums
SET
  drawing_no = 'DX3623J.80.5-22',
  core_diameter_mm = 273,
  updated_at = now()
WHERE drawing_no = 'DX3623J.50.5-22'
  AND core_diameter_mm = 272;

-- Optional off-center shift in grooves (0 = centered block on drum midpoint)
ALTER TABLE public.operation_details
  ADD COLUMN IF NOT EXISTS block_center_offset_grooves smallint NOT NULL DEFAULT 0;

-- -----------------------------------------------------------------------------
-- 2. Individual Synchronized Roller Units (`public.roller_drum_units`)
--    4 physical drums per assembly:
--      - right_upper (Set 1 starts at groove 1)
--      - left_upper  (Set 1 starts at groove 3)
--      - left_lower  (Set 1 starts at groove 5)
--      - right_lower (Set 1 starts at groove 5)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.roller_drum_units (
  id bigserial PRIMARY KEY,
  assembly_drum_id bigint NOT NULL REFERENCES public.roller_drums(id) ON DELETE CASCADE,
  position text NOT NULL
    CHECK (position IN ('right_upper', 'left_upper', 'left_lower', 'right_lower')),
  label text NOT NULL,
  unit_serial text,
  set1_start_groove smallint NOT NULL CHECK (set1_start_groove >= 1 AND set1_start_groove <= 24),
  current_diameter_mm numeric CHECK (current_diameter_mm IS NULL OR current_diameter_mm > 0),
  status text NOT NULL DEFAULT 'active'
    CHECK (status IN ('active', 'worn', 'regrooving', 'recoating', 'retired')),
  notes text,
  created_at timestamp without time zone NOT NULL DEFAULT now(),
  updated_at timestamp without time zone NOT NULL DEFAULT now(),
  UNIQUE (assembly_drum_id, position)
);

CREATE INDEX IF NOT EXISTS idx_roller_drum_units_assembly
  ON public.roller_drum_units (assembly_drum_id);

-- -----------------------------------------------------------------------------
-- 3. Sparse Per-Groove Control & Defect Ledger (`public.roller_groove_states`)
--    Stores only grooves with explicit status overrides, inspections, or notes.
--    Missing rows are implicitly 'healthy'.
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.roller_groove_states (
  id bigserial PRIMARY KEY,
  drum_unit_id bigint NOT NULL REFERENCES public.roller_drum_units(id) ON DELETE CASCADE,
  groove_no integer NOT NULL CHECK (groove_no >= 1 AND groove_no <= 2000),
  status text NOT NULL DEFAULT 'healthy'
    CHECK (status IN ('healthy', 'worn', 'chipped', 'blocked', 'repaired')),
  measured_depth_mm numeric CHECK (measured_depth_mm IS NULL OR measured_depth_mm > 0),
  last_operation_id bigint REFERENCES public.operations(id) ON DELETE SET NULL,
  notes text,
  updated_by text,
  updated_at timestamp without time zone NOT NULL DEFAULT now(),
  UNIQUE (drum_unit_id, groove_no)
);

CREATE INDEX IF NOT EXISTS idx_roller_groove_states_unit_status
  ON public.roller_groove_states (drum_unit_id, status);

CREATE INDEX IF NOT EXISTS idx_roller_groove_states_last_op
  ON public.roller_groove_states (last_operation_id)
  WHERE last_operation_id IS NOT NULL;

-- -----------------------------------------------------------------------------
-- 4. Row Level Security, Grants & Audit Triggers
-- -----------------------------------------------------------------------------
ALTER TABLE public.roller_drum_units ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.roller_groove_states ENABLE ROW LEVEL SECURITY;

GRANT SELECT, INSERT, UPDATE, DELETE ON public.roller_drum_units TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.roller_groove_states TO authenticated;
GRANT USAGE, SELECT ON SEQUENCE public.roller_drum_units_id_seq TO authenticated;
GRANT USAGE, SELECT ON SEQUENCE public.roller_groove_states_id_seq TO authenticated;

-- roller_drum_units policies
DROP POLICY IF EXISTS "roller_drum_units_select_auth" ON public.roller_drum_units;
CREATE POLICY "roller_drum_units_select_auth" ON public.roller_drum_units
  FOR SELECT TO authenticated
  USING ((SELECT public.get_my_role()) IS NOT NULL);

DROP POLICY IF EXISTS "roller_drum_units_insert_mgr" ON public.roller_drum_units;
CREATE POLICY "roller_drum_units_insert_mgr" ON public.roller_drum_units
  FOR INSERT TO authenticated
  WITH CHECK ((SELECT public.get_my_role()) IN ('admin', 'supervisor'));

DROP POLICY IF EXISTS "roller_drum_units_update_mgr" ON public.roller_drum_units;
CREATE POLICY "roller_drum_units_update_mgr" ON public.roller_drum_units
  FOR UPDATE TO authenticated
  USING ((SELECT public.get_my_role()) IN ('admin', 'supervisor'))
  WITH CHECK ((SELECT public.get_my_role()) IN ('admin', 'supervisor'));

DROP POLICY IF EXISTS "roller_drum_units_delete_admin" ON public.roller_drum_units;
CREATE POLICY "roller_drum_units_delete_admin" ON public.roller_drum_units
  FOR DELETE TO authenticated
  USING ((SELECT public.get_my_role()) = 'admin');

-- roller_groove_states policies (operators may flag/update individual grooves)
DROP POLICY IF EXISTS "roller_groove_states_select_auth" ON public.roller_groove_states;
CREATE POLICY "roller_groove_states_select_auth" ON public.roller_groove_states
  FOR SELECT TO authenticated
  USING ((SELECT public.get_my_role()) IS NOT NULL);

DROP POLICY IF EXISTS "roller_groove_states_insert_role" ON public.roller_groove_states;
CREATE POLICY "roller_groove_states_insert_role" ON public.roller_groove_states
  FOR INSERT TO authenticated
  WITH CHECK ((SELECT public.get_my_role()) IN ('admin', 'supervisor', 'operator'));

DROP POLICY IF EXISTS "roller_groove_states_update_role" ON public.roller_groove_states;
CREATE POLICY "roller_groove_states_update_role" ON public.roller_groove_states
  FOR UPDATE TO authenticated
  USING ((SELECT public.get_my_role()) IN ('admin', 'supervisor', 'operator'))
  WITH CHECK ((SELECT public.get_my_role()) IN ('admin', 'supervisor', 'operator'));

DROP POLICY IF EXISTS "roller_groove_states_delete_mgr" ON public.roller_groove_states;
CREATE POLICY "roller_groove_states_delete_mgr" ON public.roller_groove_states
  FOR DELETE TO authenticated
  USING ((SELECT public.get_my_role()) IN ('admin', 'supervisor'));

-- Audit triggers
DROP TRIGGER IF EXISTS trg_audit_roller_drum_units ON public.roller_drum_units;
CREATE TRIGGER trg_audit_roller_drum_units
  AFTER INSERT OR UPDATE OR DELETE ON public.roller_drum_units
  FOR EACH ROW EXECUTE FUNCTION public.record_audit_log();

DROP TRIGGER IF EXISTS trg_audit_roller_groove_states ON public.roller_groove_states;
CREATE TRIGGER trg_audit_roller_groove_states
  AFTER INSERT OR UPDATE OR DELETE ON public.roller_groove_states
  FOR EACH ROW EXECUTE FUNCTION public.record_audit_log();

-- -----------------------------------------------------------------------------
-- 5. Auto-Seed 4 Physical Drum Units for Existing & Newly Registered Assemblies
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.seed_roller_drum_units_for_assembly()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  INSERT INTO public.roller_drum_units (
    assembly_drum_id, position, label, unit_serial, set1_start_groove, current_diameter_mm, status
  )
  VALUES
    (NEW.id, 'right_upper', 'Right Upper Drum', NEW.serial || '-RU', 1, NEW.current_diameter_mm, 'active'),
    (NEW.id, 'left_upper',  'Left Upper Drum',  NEW.serial || '-LU', 3, NEW.current_diameter_mm, 'active'),
    (NEW.id, 'left_lower',  'Left Lower Drum',  NEW.serial || '-LL', 5, NEW.current_diameter_mm, 'active'),
    (NEW.id, 'right_lower', 'Right Lower Drum', NEW.serial || '-RL', 5, NEW.current_diameter_mm, 'active')
  ON CONFLICT (assembly_drum_id, position) DO NOTHING;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_seed_roller_drum_units ON public.roller_drums;
CREATE TRIGGER trg_seed_roller_drum_units
  AFTER INSERT ON public.roller_drums
  FOR EACH ROW
  EXECUTE FUNCTION public.seed_roller_drum_units_for_assembly();

-- Backfill 4 units for all existing roller_drums rows
INSERT INTO public.roller_drum_units (
  assembly_drum_id, position, label, unit_serial, set1_start_groove, current_diameter_mm, status
)
SELECT
  rd.id,
  u.position,
  u.label,
  rd.serial || u.suffix,
  u.start_groove,
  rd.current_diameter_mm,
  CASE WHEN rd.status = 'retired' THEN 'retired' ELSE 'active' END
FROM public.roller_drums rd
CROSS JOIN (
  VALUES
    ('right_upper', 'Right Upper Drum', '-RU', 1::smallint),
    ('left_upper',  'Left Upper Drum',  '-LU', 3::smallint),
    ('left_lower',  'Left Lower Drum',  '-LL', 5::smallint),
    ('right_lower', 'Right Lower Drum', '-RL', 5::smallint)
) AS u(position, label, suffix, start_groove)
ON CONFLICT (assembly_drum_id, position) DO NOTHING;

-- -----------------------------------------------------------------------------
-- 6. Update `public.roller_drum_kpis` View (append new geometry columns at end)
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
  GREATEST(ss.latest_set_inspected_at, es.latest_event_inspected_at) AS last_inspected_at,
  rd.drawing_no,
  rd.core_diameter_mm,
  rd.slot_pitch_mm,
  rd.total_grooves,
  rd.groove_depth_mm,
  rd.set_pieces_count,
  rd.total_length_mm,
  rd.coating_length_mm,
  rd.first_groove_offset_mm,
  rd.end_face_margin_mm
FROM public.roller_drums rd
LEFT JOIN set_stats ss ON ss.drum_id = rd.id
LEFT JOIN op_stats os ON os.drum_id = rd.id
LEFT JOIN event_stats es ON es.drum_id = rd.id
ORDER BY (rd.status = 'mounted') DESC, rd.mounted_machine_code ASC NULLS LAST, rd.serial ASC;

GRANT SELECT ON public.roller_drum_kpis TO authenticated;

-- -----------------------------------------------------------------------------
-- 7. Transactional RPCs for Individual Groove Control & 4-Drum Unit Updates
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.upsert_roller_groove_states(
  p_drum_unit_id bigint,
  p_groove_nos integer[],
  p_status text,
  p_measured_depth_mm numeric DEFAULT NULL,
  p_notes text DEFAULT NULL,
  p_performed_by text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_role text;
  v_unit public.roller_drum_units%ROWTYPE;
  v_drum public.roller_drums%ROWTYPE;
  v_actor text;
  v_now timestamp without time zone;
  v_groove_no integer;
  v_updated integer := 0;
BEGIN
  v_role := public.get_my_role();
  IF v_role NOT IN ('admin', 'supervisor', 'operator') THEN
    RAISE EXCEPTION 'Only operators, supervisors, and admins can update individual groove states.';
  END IF;

  IF p_status NOT IN ('healthy', 'worn', 'chipped', 'blocked', 'repaired') THEN
    RAISE EXCEPTION 'Invalid groove status: %', p_status;
  END IF;

  IF p_groove_nos IS NULL OR array_length(p_groove_nos, 1) IS NULL THEN
    RAISE EXCEPTION 'At least one groove number is required.';
  END IF;

  SELECT * INTO v_unit
  FROM public.roller_drum_units
  WHERE id = p_drum_unit_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Roller drum unit not found.';
  END IF;

  SELECT * INTO v_drum
  FROM public.roller_drums
  WHERE id = v_unit.assembly_drum_id;

  v_actor := COALESCE(NULLIF(TRIM(COALESCE(p_performed_by, '')), ''), 'Operator');
  v_now := (now() AT TIME ZONE 'UTC');

  FOREACH v_groove_no IN ARRAY p_groove_nos LOOP
    IF v_groove_no < 1 OR v_groove_no > COALESCE(v_drum.total_grooves, 736) THEN
      RAISE EXCEPTION 'Groove #% is outside valid range 1..%.', v_groove_no, COALESCE(v_drum.total_grooves, 736);
    END IF;

    IF p_status = 'healthy' AND p_measured_depth_mm IS NULL AND NULLIF(TRIM(COALESCE(p_notes, '')), '') IS NULL THEN
      DELETE FROM public.roller_groove_states
      WHERE drum_unit_id = p_drum_unit_id AND groove_no = v_groove_no;
    ELSE
      INSERT INTO public.roller_groove_states (
        drum_unit_id, groove_no, status, measured_depth_mm, notes, updated_by, updated_at
      )
      VALUES (
        p_drum_unit_id,
        v_groove_no,
        p_status,
        p_measured_depth_mm,
        NULLIF(TRIM(COALESCE(p_notes, '')), ''),
        v_actor,
        v_now
      )
      ON CONFLICT (drum_unit_id, groove_no) DO UPDATE
      SET
        status = EXCLUDED.status,
        measured_depth_mm = COALESCE(EXCLUDED.measured_depth_mm, public.roller_groove_states.measured_depth_mm),
        notes = COALESCE(EXCLUDED.notes, public.roller_groove_states.notes),
        updated_by = EXCLUDED.updated_by,
        updated_at = EXCLUDED.updated_at;
    END IF;

    v_updated := v_updated + 1;
  END LOOP;

  RETURN jsonb_build_object(
    'drum_unit_id', p_drum_unit_id,
    'assembly_serial', v_drum.serial,
    'updated_count', v_updated,
    'status', p_status
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.update_roller_drum_units_diameters(
  p_assembly_drum_id bigint,
  p_units jsonb
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_role text;
  v_drum public.roller_drums%ROWTYPE;
  v_item jsonb;
  v_pos text;
  v_diam numeric;
  v_offset smallint;
  v_serial text;
  v_notes text;
  v_now timestamp without time zone;
  v_updated integer := 0;
BEGIN
  v_role := public.get_my_role();
  IF v_role NOT IN ('admin', 'supervisor') THEN
    RAISE EXCEPTION 'Only admins and supervisors can update roller drum unit specifications.';
  END IF;

  SELECT * INTO v_drum
  FROM public.roller_drums
  WHERE id = p_assembly_drum_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Roller drum assembly not found.';
  END IF;

  v_now := (now() AT TIME ZONE 'UTC');

  FOR v_item IN SELECT * FROM jsonb_array_elements(COALESCE(p_units, '[]'::jsonb)) LOOP
    v_pos := v_item->>'position';
    IF v_pos NOT IN ('right_upper', 'left_upper', 'left_lower', 'right_lower') THEN
      RAISE EXCEPTION 'Invalid drum unit position: %', v_pos;
    END IF;

    v_diam := CASE
      WHEN v_item ? 'current_diameter_mm' AND NULLIF(TRIM(COALESCE(v_item->>'current_diameter_mm', '')), '') IS NOT NULL
      THEN (v_item->>'current_diameter_mm')::numeric
      ELSE NULL
    END;

    v_offset := CASE
      WHEN v_item ? 'set1_start_groove' AND NULLIF(TRIM(COALESCE(v_item->>'set1_start_groove', '')), '') IS NOT NULL
      THEN (v_item->>'set1_start_groove')::smallint
      ELSE NULL
    END;

    v_serial := NULLIF(TRIM(COALESCE(v_item->>'unit_serial', '')), '');
    v_notes := NULLIF(TRIM(COALESCE(v_item->>'notes', '')), '');

    UPDATE public.roller_drum_units
    SET
      current_diameter_mm = COALESCE(v_diam, current_diameter_mm),
      set1_start_groove = COALESCE(v_offset, set1_start_groove),
      unit_serial = COALESCE(v_serial, unit_serial),
      notes = COALESCE(v_notes, notes),
      updated_at = v_now
    WHERE assembly_drum_id = p_assembly_drum_id
      AND position = v_pos;

    v_updated := v_updated + 1;
  END LOOP;

  RETURN jsonb_build_object(
    'assembly_drum_id', p_assembly_drum_id,
    'serial', v_drum.serial,
    'updated_units', v_updated
  );
END;
$$;

GRANT EXECUTE ON FUNCTION public.upsert_roller_groove_states(bigint, integer[], text, numeric, text, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.update_roller_drum_units_diameters(bigint, jsonb) TO authenticated;

-- -----------------------------------------------------------------------------
-- 8. Update `log_roller_groove_event` to Reset Sparse Groove States on Full Regroove/Recoat
-- -----------------------------------------------------------------------------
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
  p_notes text DEFAULT NULL,
  p_qc_metadata jsonb DEFAULT NULL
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
    performed_by, performed_at, notes, qc_metadata, created_by
  ) VALUES (
    p_drum_id, p_groove_set_id, p_event_type, v_drum.mounted_machine_code,
    v_diam_before, v_diam_after, p_groove_depth_mm,
    NULLIF(TRIM(COALESCE(p_condition, '')), ''),
    v_cost, v_vendor, v_wo_id,
    COALESCE(NULLIF(TRIM(COALESCE(p_performed_by, '')), ''), 'Operator'),
    p_performed_at,
    NULLIF(TRIM(COALESCE(p_notes, '')), ''),
    p_qc_metadata,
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

    UPDATE public.roller_drum_units
    SET current_diameter_mm = v_diam_after,
        updated_at = p_performed_at
    WHERE assembly_drum_id = p_drum_id;

    IF p_groove_set_id IS NOT NULL THEN
      UPDATE public.roller_groove_sets
      SET regroove_count = regroove_count + 1,
          manual_offset_uses = 0,
          last_regrooved_at = p_performed_at,
          last_inspected_at = p_performed_at,
          status = 'active',
          worn_at_operation_id = NULL,
          worn_at = NULL,
          worn_by = NULL,
          updated_at = p_performed_at
      WHERE id = p_groove_set_id AND drum_id = p_drum_id;
    ELSE
      UPDATE public.roller_groove_sets
      SET regroove_count = regroove_count + 1,
          manual_offset_uses = 0,
          last_regrooved_at = p_performed_at,
          last_inspected_at = p_performed_at,
          status = 'active',
          worn_at_operation_id = NULL,
          worn_at = NULL,
          worn_by = NULL,
          updated_at = p_performed_at
      WHERE drum_id = p_drum_id;

      -- Full-drum regroove clears all prior individual groove defects across the 4 units
      DELETE FROM public.roller_groove_states rgs
      USING public.roller_drum_units rdu
      WHERE rgs.drum_unit_id = rdu.id
        AND rdu.assembly_drum_id = p_drum_id;
    END IF;
  ELSIF p_event_type = 'recoat' THEN
    UPDATE public.roller_drums
    SET initial_diameter_mm = v_diam_after,
        current_diameter_mm = v_diam_after,
        updated_at = p_performed_at
    WHERE id = p_drum_id;

    UPDATE public.roller_drum_units
    SET current_diameter_mm = v_diam_after,
        status = 'active',
        updated_at = p_performed_at
    WHERE assembly_drum_id = p_drum_id;

    UPDATE public.roller_groove_sets
    SET regroove_count = 0,
        manual_offset_uses = 0,
        last_regrooved_at = p_performed_at,
        last_inspected_at = p_performed_at,
        status = 'active',
        worn_at_operation_id = NULL,
        worn_at = NULL,
        worn_by = NULL,
        updated_at = p_performed_at
    WHERE drum_id = p_drum_id;

    DELETE FROM public.roller_groove_states rgs
    USING public.roller_drum_units rdu
    WHERE rgs.drum_unit_id = rdu.id
      AND rdu.assembly_drum_id = p_drum_id;
  ELSIF p_event_type = 'retire' THEN
    UPDATE public.roller_drums
    SET status = 'retired',
        mounted_machine_code = NULL,
        mounted_at = NULL,
        updated_at = p_performed_at
    WHERE id = p_drum_id;

    UPDATE public.roller_drum_units
    SET status = 'retired',
        updated_at = p_performed_at
    WHERE assembly_drum_id = p_drum_id;

    UPDATE public.roller_groove_sets
    SET status = 'retired',
        updated_at = p_performed_at
    WHERE drum_id = p_drum_id;
  END IF;

  RETURN jsonb_build_object('event_id', v_event_id, 'serial', v_drum.serial);
END;
$$;

GRANT EXECUTE ON FUNCTION public.log_roller_groove_event(bigint, bigint, text, numeric, numeric, text, numeric, text, bigint, text, timestamp without time zone, text, jsonb) TO authenticated;
