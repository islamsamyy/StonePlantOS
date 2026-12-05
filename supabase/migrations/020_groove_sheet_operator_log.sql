-- =============================================================================
-- WireCut OS — Migration 020: Operator Roller Groove Sheet Support
-- Adds worn_at_operation_id / worn_at / worn_by on `roller_groove_sets`,
-- exposes them on `roller_groove_set_kpis` & `roller_groove_kpis`, clears them
-- on regroove/recoat, and provides RLS-safe RPCs (`mark_groove_set_worn` and
-- `reopen_groove_set`) for shop-floor operators and supervisors.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 1. Extend `public.roller_groove_sets` with Worn Tracking Columns
-- -----------------------------------------------------------------------------
ALTER TABLE public.roller_groove_sets
  ADD COLUMN IF NOT EXISTS worn_at_operation_id bigint REFERENCES public.operations(id) ON DELETE SET NULL;

ALTER TABLE public.roller_groove_sets
  ADD COLUMN IF NOT EXISTS worn_at timestamp without time zone;

ALTER TABLE public.roller_groove_sets
  ADD COLUMN IF NOT EXISTS worn_by text;

CREATE INDEX IF NOT EXISTS idx_roller_groove_sets_worn_op
  ON public.roller_groove_sets (worn_at_operation_id)
  WHERE worn_at_operation_id IS NOT NULL;

-- -----------------------------------------------------------------------------
-- 2. Update `roller_groove_set_kpis` & `roller_groove_kpis` Views
-- (New columns appended at the end to preserve full backward compatibility)
-- -----------------------------------------------------------------------------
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
  MAX(ok.started_at) AS last_used_at,
  rgs.worn_at_operation_id,
  rgs.worn_at,
  rgs.worn_by
FROM public.roller_groove_sets rgs
JOIN public.roller_drums rd ON rd.id = rgs.drum_id
LEFT JOIN public.operation_kpis ok
  ON ok.groove_set_id = rgs.id
GROUP BY
  rgs.id, rd.id, rd.serial, rd.name, rd.status, rd.mounted_machine_code,
  rgs.groove_set, rgs.pitch_mm, rgs.target_slab_thickness_mm, rgs.wire_diameter_mm,
  rgs.max_uses, rgs.manual_offset_uses, rgs.regroove_count, rgs.status,
  rgs.last_regrooved_at, rgs.last_inspected_at, rgs.notes,
  rd.current_diameter_mm, rd.min_diameter_mm,
  rgs.worn_at_operation_id, rgs.worn_at, rgs.worn_by
ORDER BY rd.mounted_machine_code ASC NULLS LAST, rd.serial ASC, rgs.groove_set ASC;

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
  min_diameter_mm,
  worn_at_operation_id,
  worn_at,
  worn_by
FROM public.roller_groove_set_kpis
WHERE drum_status = 'mounted'
ORDER BY machine_code ASC NULLS LAST, groove_set ASC;

GRANT SELECT ON public.roller_groove_set_kpis TO authenticated;
GRANT SELECT ON public.roller_groove_kpis TO authenticated;

-- -----------------------------------------------------------------------------
-- 3. Update `log_roller_groove_event` to Clear Worn Columns on Regroove/Recoat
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

-- -----------------------------------------------------------------------------
-- 4. Operator-Safe RPCs: `mark_groove_set_worn` & `reopen_groove_set`
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.mark_groove_set_worn(
  p_groove_set_id bigint,
  p_operation_id bigint DEFAULT NULL,
  p_performed_by text DEFAULT NULL,
  p_notes text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_role text;
  v_set public.roller_groove_sets%ROWTYPE;
  v_drum public.roller_drums%ROWTYPE;
  v_actor text;
  v_now timestamp without time zone;
BEGIN
  v_role := public.get_my_role();
  IF v_role NOT IN ('admin', 'supervisor', 'operator') THEN
    RAISE EXCEPTION 'Only operators, supervisors, and admins can mark a groove set as worn.';
  END IF;

  SELECT * INTO v_set
  FROM public.roller_groove_sets
  WHERE id = p_groove_set_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Groove set not found.';
  END IF;

  SELECT * INTO v_drum
  FROM public.roller_drums
  WHERE id = v_set.drum_id;

  IF p_operation_id IS NOT NULL THEN
    IF NOT EXISTS (SELECT 1 FROM public.operations WHERE id = p_operation_id) THEN
      RAISE EXCEPTION 'Referenced operation #% does not exist.', p_operation_id;
    END IF;
  END IF;

  v_actor := COALESCE(NULLIF(TRIM(COALESCE(p_performed_by, '')), ''), 'Operator');
  v_now := (now() AT TIME ZONE 'UTC');

  UPDATE public.roller_groove_sets
  SET status = 'worn',
      worn_at_operation_id = COALESCE(p_operation_id, worn_at_operation_id),
      worn_at = v_now,
      worn_by = v_actor,
      last_inspected_at = v_now,
      notes = COALESCE(NULLIF(TRIM(COALESCE(p_notes, '')), ''), notes),
      updated_at = v_now
  WHERE id = p_groove_set_id;

  INSERT INTO public.roller_groove_events (
    drum_id, groove_set_id, event_type, machine_code,
    diameter_before_mm, diameter_after_mm,
    condition, cost, performed_by, performed_at, notes, created_by
  ) VALUES (
    v_set.drum_id,
    v_set.id,
    'inspection',
    v_drum.mounted_machine_code,
    v_drum.current_diameter_mm,
    v_drum.current_diameter_mm,
    'Worn',
    0,
    v_actor,
    v_now,
    COALESCE(
      NULLIF(TRIM(COALESCE(p_notes, '')), ''),
      CASE
        WHEN p_operation_id IS NOT NULL THEN 'Marked worn from Operator Groove Sheet at Cut #' || p_operation_id
        ELSE 'Marked worn from Operator Groove Sheet'
      END
    ),
    auth.uid()
  );

  RETURN jsonb_build_object(
    'groove_set_id', v_set.id,
    'groove_set', v_set.groove_set,
    'status', 'worn',
    'worn_at_operation_id', p_operation_id
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.reopen_groove_set(
  p_groove_set_id bigint,
  p_performed_by text DEFAULT NULL,
  p_notes text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_role text;
  v_set public.roller_groove_sets%ROWTYPE;
  v_drum public.roller_drums%ROWTYPE;
  v_actor text;
  v_now timestamp without time zone;
BEGIN
  v_role := public.get_my_role();
  IF v_role NOT IN ('admin', 'supervisor', 'operator') THEN
    RAISE EXCEPTION 'Unauthorized role.';
  END IF;

  SELECT * INTO v_set
  FROM public.roller_groove_sets
  WHERE id = p_groove_set_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Groove set not found.';
  END IF;

  v_now := (now() AT TIME ZONE 'UTC');

  IF v_role = 'operator' THEN
    IF v_set.worn_at IS NULL OR (v_now - v_set.worn_at) > interval '15 minutes' THEN
      RAISE EXCEPTION 'Operators can only undo a worn mark within 15 minutes. Ask a supervisor to reopen this groove.';
    END IF;
  END IF;

  SELECT * INTO v_drum
  FROM public.roller_drums
  WHERE id = v_set.drum_id;

  v_actor := COALESCE(NULLIF(TRIM(COALESCE(p_performed_by, '')), ''), 'Supervisor');

  UPDATE public.roller_groove_sets
  SET status = 'active',
      worn_at_operation_id = NULL,
      worn_at = NULL,
      worn_by = NULL,
      last_inspected_at = v_now,
      updated_at = v_now
  WHERE id = p_groove_set_id;

  INSERT INTO public.roller_groove_events (
    drum_id, groove_set_id, event_type, machine_code,
    diameter_before_mm, diameter_after_mm,
    condition, cost, performed_by, performed_at, notes, created_by
  ) VALUES (
    v_set.drum_id,
    v_set.id,
    'inspection',
    v_drum.mounted_machine_code,
    v_drum.current_diameter_mm,
    v_drum.current_diameter_mm,
    'Reopened',
    0,
    v_actor,
    v_now,
    COALESCE(NULLIF(TRIM(COALESCE(p_notes, '')), ''), 'Reopened groove set from Operator Groove Sheet'),
    auth.uid()
  );

  RETURN jsonb_build_object(
    'groove_set_id', v_set.id,
    'groove_set', v_set.groove_set,
    'status', 'active'
  );
END;
$$;

GRANT EXECUTE ON FUNCTION public.mark_groove_set_worn(bigint, bigint, text, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.reopen_groove_set(bigint, text, text) TO authenticated;
