-- =============================================================================
-- WireCut OS — Migration 021: Changsha Beto DX3623J.50.5-22 Roller Specs & QC
-- Aligns roller defaults with factory blueprint DX3623J.50.5-22:
--   - Initial OD: 330 mm (steel core 272 mm, min recoat 290 mm)
--   - Slot pitch: 3.10 mm, 736 grooves, depth 1.20 mm, angle 75 deg, R 0.35 mm
--   - 4-piece matched roller set (±0.02 mm tolerance)
--   - 7 staggered groove sets for 20 mm slabs (7 x 3.1 = 21.7 mm spacing, max 105 slabs)
--   - Thin wire diameter default: 0.60 mm, regroove loss default: 2.8 mm
-- Adds `qc_metadata jsonb` on `roller_groove_events` for 4-roller diameter
-- matching and regroove/recoat QC checklists.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 1. Extend `public.roller_drums` with Blueprint Engineering Spec Columns
-- -----------------------------------------------------------------------------
ALTER TABLE public.roller_drums
  ADD COLUMN IF NOT EXISTS drawing_no text DEFAULT 'DX3623J.50.5-22';

ALTER TABLE public.roller_drums
  ADD COLUMN IF NOT EXISTS core_diameter_mm numeric NOT NULL DEFAULT 272 CHECK (core_diameter_mm > 0);

ALTER TABLE public.roller_drums
  ADD COLUMN IF NOT EXISTS slot_pitch_mm numeric NOT NULL DEFAULT 3.1 CHECK (slot_pitch_mm > 0);

ALTER TABLE public.roller_drums
  ADD COLUMN IF NOT EXISTS total_grooves integer NOT NULL DEFAULT 736 CHECK (total_grooves > 0);

ALTER TABLE public.roller_drums
  ADD COLUMN IF NOT EXISTS groove_depth_mm numeric NOT NULL DEFAULT 1.2 CHECK (groove_depth_mm > 0);

ALTER TABLE public.roller_drums
  ADD COLUMN IF NOT EXISTS groove_angle_deg numeric NOT NULL DEFAULT 75 CHECK (groove_angle_deg > 0);

ALTER TABLE public.roller_drums
  ADD COLUMN IF NOT EXISTS groove_radius_mm numeric NOT NULL DEFAULT 0.35 CHECK (groove_radius_mm > 0);

ALTER TABLE public.roller_drums
  ADD COLUMN IF NOT EXISTS set_pieces_count smallint NOT NULL DEFAULT 4 CHECK (set_pieces_count >= 1 AND set_pieces_count <= 16);

-- Update defaults to match DX3623J.50.5-22
ALTER TABLE public.roller_drums
  ALTER COLUMN initial_diameter_mm SET DEFAULT 330,
  ALTER COLUMN current_diameter_mm SET DEFAULT 330,
  ALTER COLUMN regroove_depth_loss_mm SET DEFAULT 2.8,
  ALTER COLUMN groove_sets_count SET DEFAULT 7;

ALTER TABLE public.roller_groove_sets
  ALTER COLUMN pitch_mm SET DEFAULT 21.7,
  ALTER COLUMN wire_diameter_mm SET DEFAULT 0.6;

-- Upgrade auto-seeded default drum(s) from legacy 6-groove / 320mm defaults to 7-groove / 330mm
UPDATE public.roller_drums
SET
  initial_diameter_mm = 330,
  regroove_depth_loss_mm = 2.8,
  groove_sets_count = 7,
  manufacturer = COALESCE(manufacturer, 'Changsha Beto'),
  updated_at = now()
WHERE notes = 'Auto-seeded default guide roller drum assembly'
  AND initial_diameter_mm = 320
  AND groove_sets_count = 6;

-- Ensure Groove Set #7 exists on upgraded 7-set drums
INSERT INTO public.roller_groove_sets (
  drum_id,
  groove_set,
  pitch_mm,
  target_slab_thickness_mm,
  wire_diameter_mm,
  max_uses,
  manual_offset_uses,
  status
)
SELECT
  rd.id,
  gs.n::smallint,
  21.7,
  20,
  0.6,
  30,
  0,
  'active'
FROM public.roller_drums rd
CROSS JOIN LATERAL generate_series(1, rd.groove_sets_count) AS gs(n)
WHERE rd.notes = 'Auto-seeded default guide roller drum assembly'
ON CONFLICT (drum_id, groove_set) DO NOTHING;

-- Update unedited legacy 7.3mm / 22.5mm defaults on auto-seeded drum groove sets
UPDATE public.roller_groove_sets rgs
SET
  pitch_mm = 21.7,
  wire_diameter_mm = 0.6,
  updated_at = now()
FROM public.roller_drums rd
WHERE rgs.drum_id = rd.id
  AND rd.notes = 'Auto-seeded default guide roller drum assembly'
  AND rgs.pitch_mm = 22.5
  AND COALESCE(rgs.wire_diameter_mm, 7.3) = 7.3;

-- -----------------------------------------------------------------------------
-- 2. Add `qc_metadata jsonb` to `public.roller_groove_events`
-- -----------------------------------------------------------------------------
ALTER TABLE public.roller_groove_events
  ADD COLUMN IF NOT EXISTS qc_metadata jsonb;

-- -----------------------------------------------------------------------------
-- 3. Update `public.roller_drum_kpis` View (append new spec columns at end)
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
  rd.set_pieces_count
FROM public.roller_drums rd
LEFT JOIN set_stats ss ON ss.drum_id = rd.id
LEFT JOIN op_stats os ON os.drum_id = rd.id
LEFT JOIN event_stats es ON es.drum_id = rd.id
ORDER BY (rd.status = 'mounted') DESC, rd.mounted_machine_code ASC NULLS LAST, rd.serial ASC;

GRANT SELECT ON public.roller_drum_kpis TO authenticated;

-- -----------------------------------------------------------------------------
-- 4. Update `log_roller_groove_event` to Accept Optional `p_qc_metadata jsonb`
-- -----------------------------------------------------------------------------
DROP FUNCTION IF EXISTS public.log_roller_groove_event(bigint, bigint, text, numeric, numeric, text, numeric, text, bigint, text, timestamp without time zone, text);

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
        worn_at_operation_id = NULL,
        worn_at = NULL,
        worn_by = NULL,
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

GRANT EXECUTE ON FUNCTION public.log_roller_groove_event(bigint, bigint, text, numeric, numeric, text, numeric, text, bigint, text, timestamp without time zone, text, jsonb) TO authenticated;
