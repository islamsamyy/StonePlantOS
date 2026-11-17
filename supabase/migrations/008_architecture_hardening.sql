-- =============================================================================
-- WireCut OS — Migration 008: Security, Concurrency, Multi-Saw & Domain Hardening
-- 1. Enforce active profile check & financial role scoping in RLS
-- 2. Atomic operations_id_seq + next_operation_id() RPC
-- 3. Atomic inventory movement trigger + operator INSERT RLS
-- 4. Audit log actor attribution via session/GUC + skip no-op UPDATEs
-- 5. Multi-saw PARTITION BY machine_code in operation_kpis
-- 6. Per-stone costing in operation_cost_kpis
-- 7. Sync settings.slab_factor updates to operation_stones
-- 8. Order allocation over-allocation guard trigger
-- 9. Distributed rate-limit index on upload_batches
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 1. RLS Hardening: Active Users Only + Financial Role Scoping
-- -----------------------------------------------------------------------------
DROP POLICY IF EXISTS "profiles_select_authenticated" ON public.profiles;
CREATE POLICY "profiles_select_authenticated" ON public.profiles
  FOR SELECT TO authenticated
  USING ( public.get_my_role() IS NOT NULL OR id = (SELECT auth.uid()) );

DO $$
DECLARE
  t text;
  op_tables text[] := ARRAY[
    'settings', 'upload_batches', 'stones', 'wires', 'operations',
    'operation_details', 'operation_wire', 'operation_stones', 'operation_steps',
    'machine_jobs', 'telemetry', 'data_checks', 'downtime_reasons',
    'machine_alert_rules', 'inventory_locations', 'inventory_items',
    'inventory_movements', 'roller_grooves', 'maintenance_tasks', 'work_orders',
    'quality_records'
  ];
  fin_tables text[] := ARRAY[
    'cost_inputs', 'customers', 'orders', 'order_lines', 'order_allocations'
  ];
BEGIN
  -- Operational tables: any active authenticated user
  FOREACH t IN ARRAY op_tables LOOP
    EXECUTE format('DROP POLICY IF EXISTS %I ON public.%I;', t || '_select_auth', t);
    EXECUTE format(
      'CREATE POLICY %I ON public.%I FOR SELECT TO authenticated USING (public.get_my_role() IS NOT NULL);',
      t || '_select_auth', t
    );
  END LOOP;

  -- Financial & customer tables: admin, supervisor, accountant only
  FOREACH t IN ARRAY fin_tables LOOP
    EXECUTE format('DROP POLICY IF EXISTS %I ON public.%I;', t || '_select_auth', t);
    EXECUTE format(
      'CREATE POLICY %I ON public.%I FOR SELECT TO authenticated USING (public.get_my_role() IN (''admin'', ''supervisor'', ''accountant''));',
      t || '_select_auth', t
    );
  END LOOP;
END $$;

DROP POLICY IF EXISTS "raw_logs_select_auth" ON storage.objects;
CREATE POLICY "raw_logs_select_auth" ON storage.objects
  FOR SELECT TO authenticated
  USING ( bucket_id = 'raw-logs' AND public.get_my_role() IS NOT NULL );

-- -----------------------------------------------------------------------------
-- 2. Atomic Operation ID Sequence & RPC
-- -----------------------------------------------------------------------------
CREATE SEQUENCE IF NOT EXISTS public.operations_id_seq;

DO $$
DECLARE
  v_max_id bigint;
BEGIN
  SELECT COALESCE(MAX(id), 0) INTO v_max_id FROM public.operations;
  IF v_max_id > 0 THEN
    PERFORM setval('public.operations_id_seq', v_max_id, true);
  ELSE
    PERFORM setval('public.operations_id_seq', 1, false);
  END IF;
END $$;

CREATE OR REPLACE FUNCTION public.next_operation_id()
RETURNS bigint
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT nextval('public.operations_id_seq');
$$;

REVOKE ALL ON FUNCTION public.next_operation_id() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.next_operation_id() TO authenticated, service_role;

-- -----------------------------------------------------------------------------
-- 3. Inventory: Allow Operators to Record Movements + Atomic Stock Trigger
-- -----------------------------------------------------------------------------
DROP POLICY IF EXISTS "inventory_movements_insert_sup" ON public.inventory_movements;
DROP POLICY IF EXISTS "inventory_movements_insert_opsup" ON public.inventory_movements;
CREATE POLICY "inventory_movements_insert_opsup" ON public.inventory_movements
  FOR INSERT TO authenticated
  WITH CHECK ( (SELECT public.get_my_role()) IN ('admin', 'supervisor', 'operator') );

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'chk_inventory_qty_nonneg'
      AND conrelid = 'public.inventory_items'::regclass
  ) THEN
    ALTER TABLE public.inventory_items
      ADD CONSTRAINT chk_inventory_qty_nonneg CHECK (qty_on_hand >= 0);
  END IF;
END $$;

CREATE OR REPLACE FUNCTION public.apply_inventory_movement()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_current_qty numeric;
  v_next_qty numeric;
BEGIN
  SELECT qty_on_hand INTO v_current_qty
  FROM public.inventory_items
  WHERE id = NEW.item_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Inventory item % not found', NEW.item_id;
  END IF;

  IF NEW.movement_type = 'receive' THEN
    v_next_qty := v_current_qty + NEW.qty;
  ELSIF NEW.movement_type = 'issue' THEN
    IF v_current_qty < NEW.qty THEN
      RAISE EXCEPTION 'Insufficient stock for item % (on hand: %, requested: %)', NEW.item_id, v_current_qty, NEW.qty;
    END IF;
    v_next_qty := v_current_qty - NEW.qty;
  ELSE
    v_next_qty := NEW.qty;
  END IF;

  UPDATE public.inventory_items
  SET qty_on_hand = v_next_qty,
      updated_at = now()
  WHERE id = NEW.item_id;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_apply_inventory_movement ON public.inventory_movements;
CREATE TRIGGER trg_apply_inventory_movement
  AFTER INSERT ON public.inventory_movements
  FOR EACH ROW EXECUTE FUNCTION public.apply_inventory_movement();

REVOKE ALL ON FUNCTION public.apply_inventory_movement() FROM PUBLIC, anon, authenticated;

-- -----------------------------------------------------------------------------
-- 4. Audit Log Attribution & No-Op UPDATE Suppression
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.record_audit_log()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_row_id text;
  v_old jsonb;
  v_new jsonb;
  v_actor_id uuid;
  v_actor_role text;
BEGIN
  IF TG_OP = 'UPDATE' AND OLD IS NOT DISTINCT FROM NEW THEN
    RETURN NEW;
  END IF;

  IF TG_OP = 'DELETE' THEN
    v_old := to_jsonb(OLD);
    v_new := NULL;
    v_row_id := COALESCE(v_old->>'id', v_old->>'operation_id', v_old->>'groove_set', 'unknown');
  ELSIF TG_OP = 'UPDATE' THEN
    v_old := to_jsonb(OLD);
    v_new := to_jsonb(NEW);
    v_row_id := COALESCE(v_new->>'id', v_new->>'operation_id', v_new->>'groove_set', 'unknown');
  ELSE
    v_old := NULL;
    v_new := to_jsonb(NEW);
    v_row_id := COALESCE(v_new->>'id', v_new->>'operation_id', v_new->>'groove_set', 'unknown');
  END IF;

  v_actor_id := COALESCE(
    (SELECT auth.uid()),
    NULLIF(current_setting('app.actor_id', true), '')::uuid
  );
  v_actor_role := COALESCE(
    public.get_my_role(),
    NULLIF(current_setting('app.actor_role', true), '')
  );

  INSERT INTO public.audit_log (actor_id, actor_role, action, table_name, row_id, old_data, new_data)
  VALUES (
    v_actor_id,
    v_actor_role,
    TG_OP,
    TG_TABLE_NAME,
    v_row_id,
    v_old,
    v_new
  );

  IF TG_OP = 'DELETE' THEN
    RETURN OLD;
  END IF;
  RETURN NEW;
END;
$$;

-- Update import_log_payload to attribute actor_id/actor_role and advance operations_id_seq
CREATE OR REPLACE FUNCTION public.import_log_payload(p_payload jsonb)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_role text;
  v_actor_id uuid;
  v_actor_role text;
  v_batch_id uuid;
  v_kind text;
  v_filename text;
  v_storage_path text;
  v_rows_read integer;
  v_rows_accepted integer;
  v_rows_rejected integer;
  v_slab_factor numeric;
  v_op jsonb;
  v_stone jsonb;
  v_step jsonb;
  v_check jsonb;
  v_telem jsonb;
  v_op_id bigint;
  v_wire_serial text;
  v_wire_id bigint;
  v_stone_name text;
  v_stone_id bigint;
  v_ops_count integer := 0;
  v_stones_count integer := 0;
  v_steps_count integer := 0;
  v_telem_count integer := 0;
  v_checks_count integer := 0;
BEGIN
  IF (SELECT auth.role()) NOT IN ('service_role', 'postgres', 'supabase_admin')
     AND current_setting('role', true) NOT IN ('service_role', 'postgres', 'supabase_admin') THEN
    v_role := public.get_my_role();
    IF v_role IS NULL OR v_role NOT IN ('admin', 'supervisor', 'operator') THEN
      RAISE EXCEPTION 'Insufficient permissions to import machine logs (role: %)', COALESCE(v_role, 'none');
    END IF;
  END IF;

  v_actor_id := COALESCE(
    (SELECT auth.uid()),
    NULLIF(p_payload->>'actor_id', '')::uuid
  );
  v_actor_role := COALESCE(
    public.get_my_role(),
    NULLIF(p_payload->>'actor_role', '')
  );

  IF v_actor_id IS NOT NULL THEN
    PERFORM set_config('app.actor_id', v_actor_id::text, true);
  END IF;
  IF v_actor_role IS NOT NULL THEN
    PERFORM set_config('app.actor_role', v_actor_role, true);
  END IF;

  SELECT COALESCE(slab_factor, 52) INTO v_slab_factor FROM public.settings WHERE id = 1;

  v_kind := COALESCE(p_payload->>'kind', 'operations');
  v_filename := COALESCE(p_payload->>'filename', 'upload.csv');
  v_storage_path := p_payload->>'storage_path';
  v_rows_read := COALESCE((p_payload->>'rows_read')::integer, 0);
  v_rows_accepted := COALESCE((p_payload->>'rows_accepted')::integer, 0);
  v_rows_rejected := COALESCE((p_payload->>'rows_rejected')::integer, 0);

  INSERT INTO public.upload_batches (
    filename, kind, storage_path, rows_read, rows_accepted, rows_rejected, uploaded_by
  )
  VALUES (
    v_filename, v_kind, v_storage_path, v_rows_read, v_rows_accepted, v_rows_rejected, v_actor_id
  )
  RETURNING id INTO v_batch_id;

  IF jsonb_typeof(p_payload->'operations') = 'array' THEN
    FOR v_op IN SELECT * FROM jsonb_array_elements(p_payload->'operations') LOOP
      v_op_id := NULLIF(v_op->>'id', '')::bigint;
      IF v_op_id IS NULL OR v_op_id <= 0 THEN
        v_op_id := nextval('public.operations_id_seq');
      ELSE
        PERFORM setval(
          'public.operations_id_seq',
          GREATEST(v_op_id, (SELECT last_value FROM public.operations_id_seq)),
          true
        );
      END IF;

      INSERT INTO public.operations (id, machine_code, started_at, ended_at, status, batch_id, updated_at)
      VALUES (
        v_op_id,
        COALESCE(v_op->>'machine_code', 'MWS-01'),
        (v_op->>'started_at')::timestamp without time zone,
        NULLIF(v_op->>'ended_at', '')::timestamp without time zone,
        COALESCE(v_op->>'status', 'completed'),
        v_batch_id,
        now()
      )
      ON CONFLICT (id) DO UPDATE SET
        machine_code = EXCLUDED.machine_code,
        started_at = EXCLUDED.started_at,
        ended_at = COALESCE(EXCLUDED.ended_at, public.operations.ended_at),
        status = EXCLUDED.status,
        batch_id = EXCLUDED.batch_id,
        updated_at = now();

      v_ops_count := v_ops_count + 1;

      IF v_op ? 'details' AND jsonb_typeof(v_op->'details') = 'object' THEN
        INSERT INTO public.operation_details (
          operation_id, operator_start, operator_end, groove_set, groove_use_no,
          wire_state, cutting_direction, a1_length_m, a2_length_m,
          wire_on_spools_m, power_before, total_loops
        )
        VALUES (
          v_op_id,
          NULLIF(v_op->'details'->>'operator_start', ''),
          NULLIF(v_op->'details'->>'operator_end', ''),
          NULLIF(v_op->'details'->>'groove_set', '')::smallint,
          NULLIF(v_op->'details'->>'groove_use_no', '')::integer,
          NULLIF(v_op->'details'->>'wire_state', ''),
          NULLIF(v_op->'details'->>'cutting_direction', ''),
          NULLIF(v_op->'details'->>'a1_length_m', '')::numeric,
          NULLIF(v_op->'details'->>'a2_length_m', '')::numeric,
          NULLIF(v_op->'details'->>'wire_on_spools_m', '')::numeric,
          NULLIF(v_op->'details'->>'power_before', '')::numeric,
          NULLIF(v_op->'details'->>'total_loops', '')::integer
        )
        ON CONFLICT (operation_id) DO UPDATE SET
          operator_start = EXCLUDED.operator_start,
          operator_end = EXCLUDED.operator_end,
          groove_set = EXCLUDED.groove_set,
          groove_use_no = EXCLUDED.groove_use_no,
          wire_state = EXCLUDED.wire_state,
          cutting_direction = EXCLUDED.cutting_direction,
          a1_length_m = EXCLUDED.a1_length_m,
          a2_length_m = EXCLUDED.a2_length_m,
          wire_on_spools_m = EXCLUDED.wire_on_spools_m,
          power_before = EXCLUDED.power_before,
          total_loops = EXCLUDED.total_loops;
      END IF;

      v_wire_serial := NULLIF(UPPER(TRIM(COALESCE(v_op->>'wire_serial', ''))), '');
      IF v_wire_serial IS NOT NULL THEN
        INSERT INTO public.wires (serial)
        VALUES (v_wire_serial)
        ON CONFLICT (serial) DO UPDATE SET serial = EXCLUDED.serial
        RETURNING id INTO v_wire_id;

        INSERT INTO public.operation_wire (operation_id, wire_id)
        VALUES (v_op_id, v_wire_id)
        ON CONFLICT (operation_id) DO UPDATE SET wire_id = EXCLUDED.wire_id;
      END IF;

      IF v_op ? 'stones' AND jsonb_typeof(v_op->'stones') = 'array' THEN
        DELETE FROM public.operation_stones WHERE operation_id = v_op_id;
        FOR v_stone IN SELECT * FROM jsonb_array_elements(v_op->'stones') LOOP
          v_stone_name := TRIM(COALESCE(v_stone->>'stone_name', 'Unknown'));
          SELECT id INTO v_stone_id
          FROM public.stones
          WHERE LOWER(name) = LOWER(v_stone_name)
             OR LOWER(v_stone_name) = ANY(SELECT LOWER(unnest(aliases)))
          LIMIT 1;

          IF v_stone_id IS NULL THEN
            INSERT INTO public.stones (name)
            VALUES (v_stone_name)
            ON CONFLICT (name) DO UPDATE SET name = EXCLUDED.name
            RETURNING id INTO v_stone_id;
          END IF;

          INSERT INTO public.operation_stones (
            operation_id, stone_id, stone_name, block_no,
            length_mm, width_mm, height_mm, slabs, slab_factor
          )
          VALUES (
            v_op_id,
            v_stone_id,
            (SELECT name FROM public.stones WHERE id = v_stone_id),
            NULLIF(v_stone->>'block_no', ''),
            NULLIF(v_stone->>'length_mm', '')::numeric,
            NULLIF(v_stone->>'width_mm', '')::numeric,
            NULLIF(v_stone->>'height_mm', '')::numeric,
            NULLIF(v_stone->>'slabs', '')::integer,
            v_slab_factor
          );
          v_stones_count := v_stones_count + 1;
        END LOOP;
      END IF;

      IF v_op ? 'machine_job' AND jsonb_typeof(v_op->'machine_job') = 'object' THEN
        INSERT INTO public.machine_jobs (
          operation_id, cutting_number, cutting_start_time,
          marble_length_mm, marble_width_mm, marble_height_mm, marble_hardness,
          planned_minutes, acc_time_s, jerk_time_s, extra_cycle, max_slices,
          planned_line_cost_m, planned_line_cost_avg_m_m2, web_length_m,
          start_pos_mm, end_pos_mm, line_length_a1_m, line_length_a2_m,
          line_length_b1_m, line_length_b2_m
        )
        VALUES (
          v_op_id,
          v_op->'machine_job'->>'cutting_number',
          NULLIF(v_op->'machine_job'->>'cutting_start_time', '')::time without time zone,
          NULLIF(v_op->'machine_job'->>'marble_length_mm', '')::numeric,
          NULLIF(v_op->'machine_job'->>'marble_width_mm', '')::numeric,
          NULLIF(v_op->'machine_job'->>'marble_height_mm', '')::numeric,
          NULLIF(v_op->'machine_job'->>'marble_hardness', '')::numeric,
          NULLIF(v_op->'machine_job'->>'planned_minutes', '')::numeric,
          NULLIF(v_op->'machine_job'->>'acc_time_s', '')::numeric,
          NULLIF(v_op->'machine_job'->>'jerk_time_s', '')::numeric,
          NULLIF(v_op->'machine_job'->>'extra_cycle', '')::integer,
          NULLIF(v_op->'machine_job'->>'max_slices', '')::integer,
          NULLIF(v_op->'machine_job'->>'planned_line_cost_m', '')::numeric,
          NULLIF(v_op->'machine_job'->>'planned_line_cost_avg_m_m2', '')::numeric,
          NULLIF(v_op->'machine_job'->>'web_length_m', '')::numeric,
          NULLIF(v_op->'machine_job'->>'start_pos_mm', '')::numeric,
          NULLIF(v_op->'machine_job'->>'end_pos_mm', '')::numeric,
          NULLIF(v_op->'machine_job'->>'line_length_a1_m', '')::numeric,
          NULLIF(v_op->'machine_job'->>'line_length_a2_m', '')::numeric,
          COALESCE(NULLIF(v_op->'machine_job'->>'line_length_b1_m', '')::numeric, 0),
          COALESCE(NULLIF(v_op->'machine_job'->>'line_length_b2_m', '')::numeric, 0)
        )
        ON CONFLICT (operation_id) DO UPDATE SET
          cutting_number = EXCLUDED.cutting_number,
          cutting_start_time = EXCLUDED.cutting_start_time,
          marble_length_mm = EXCLUDED.marble_length_mm,
          marble_width_mm = EXCLUDED.marble_width_mm,
          marble_height_mm = EXCLUDED.marble_height_mm,
          marble_hardness = EXCLUDED.marble_hardness,
          planned_minutes = EXCLUDED.planned_minutes,
          acc_time_s = EXCLUDED.acc_time_s,
          jerk_time_s = EXCLUDED.jerk_time_s,
          extra_cycle = EXCLUDED.extra_cycle,
          max_slices = EXCLUDED.max_slices,
          planned_line_cost_m = EXCLUDED.planned_line_cost_m,
          planned_line_cost_avg_m_m2 = EXCLUDED.planned_line_cost_avg_m_m2,
          web_length_m = EXCLUDED.web_length_m,
          start_pos_mm = EXCLUDED.start_pos_mm,
          end_pos_mm = EXCLUDED.end_pos_mm,
          line_length_a1_m = EXCLUDED.line_length_a1_m,
          line_length_a2_m = EXCLUDED.line_length_a2_m,
          line_length_b1_m = EXCLUDED.line_length_b1_m,
          line_length_b2_m = EXCLUDED.line_length_b2_m;
      END IF;
    END LOOP;
  END IF;

  IF jsonb_typeof(p_payload->'steps') = 'array' AND jsonb_array_length(p_payload->'steps') > 0 THEN
    DELETE FROM public.operation_steps
    WHERE operation_id IN (
      SELECT DISTINCT (s->>'operation_id')::bigint
      FROM jsonb_array_elements(p_payload->'steps') s
      WHERE s ? 'operation_id'
    );

    FOR v_step IN SELECT * FROM jsonb_array_elements(p_payload->'steps') LOOP
      v_op_id := (v_step->>'operation_id')::bigint;
      INSERT INTO public.operations (id, started_at, status, batch_id)
      VALUES (v_op_id, COALESCE(NULLIF(v_step->>'started_at', '')::timestamp without time zone, now()), 'completed', v_batch_id)
      ON CONFLICT (id) DO NOTHING;

      INSERT INTO public.operation_steps (
        operation_id, step_no, feed_pos_mm, feed_vel_mm_min, line_vel_m_s,
        for_length_m, back_length_m, a1_tension_n, a2_tension_n,
        b1_tension_n, b2_tension_n, swing_angle_d, swing_velo_d_min,
        machine_cost_time_min, machine_cost_line_m, machine_avg_line_m_min,
        recorded_cost_time_min, recorded_cost_line_m, recorded_avg_line_m
      )
      VALUES (
        v_op_id,
        (v_step->>'step_no')::integer,
        COALESCE(NULLIF(v_step->>'feed_pos_mm', '')::numeric, 0),
        COALESCE(NULLIF(v_step->>'feed_vel_mm_min', '')::numeric, 0),
        COALESCE(NULLIF(v_step->>'line_vel_m_s', '')::numeric, 0),
        COALESCE(NULLIF(v_step->>'for_length_m', '')::numeric, 0),
        COALESCE(NULLIF(v_step->>'back_length_m', '')::numeric, 0),
        NULLIF(v_step->>'a1_tension_n', '')::numeric,
        NULLIF(v_step->>'a2_tension_n', '')::numeric,
        COALESCE(NULLIF(v_step->>'b1_tension_n', '')::numeric, 0),
        COALESCE(NULLIF(v_step->>'b2_tension_n', '')::numeric, 0),
        COALESCE(NULLIF(v_step->>'swing_angle_d', '')::numeric, 0),
        COALESCE(NULLIF(v_step->>'swing_velo_d_min', '')::numeric, 0),
        NULLIF(v_step->>'machine_cost_time_min', '')::numeric,
        NULLIF(v_step->>'machine_cost_line_m', '')::numeric,
        NULLIF(v_step->>'machine_avg_line_m_min', '')::numeric,
        NULLIF(v_step->>'recorded_cost_time_min', '')::numeric,
        NULLIF(v_step->>'recorded_cost_line_m', '')::numeric,
        NULLIF(v_step->>'recorded_avg_line_m', '')::numeric
      )
      ON CONFLICT (operation_id, step_no) DO UPDATE SET
        feed_pos_mm = EXCLUDED.feed_pos_mm,
        feed_vel_mm_min = EXCLUDED.feed_vel_mm_min,
        line_vel_m_s = EXCLUDED.line_vel_m_s,
        for_length_m = EXCLUDED.for_length_m,
        back_length_m = EXCLUDED.back_length_m,
        a1_tension_n = EXCLUDED.a1_tension_n,
        a2_tension_n = EXCLUDED.a2_tension_n,
        b1_tension_n = EXCLUDED.b1_tension_n,
        b2_tension_n = EXCLUDED.b2_tension_n,
        swing_angle_d = EXCLUDED.swing_angle_d,
        swing_velo_d_min = EXCLUDED.swing_velo_d_min,
        machine_cost_time_min = EXCLUDED.machine_cost_time_min,
        machine_cost_line_m = EXCLUDED.machine_cost_line_m,
        machine_avg_line_m_min = EXCLUDED.machine_avg_line_m_min,
        recorded_cost_time_min = EXCLUDED.recorded_cost_time_min,
        recorded_cost_line_m = EXCLUDED.recorded_cost_line_m,
        recorded_avg_line_m = EXCLUDED.recorded_avg_line_m;

      v_steps_count := v_steps_count + 1;
    END LOOP;
  END IF;

  IF jsonb_typeof(p_payload->'telemetry') = 'array' AND jsonb_array_length(p_payload->'telemetry') > 0 THEN
    DELETE FROM public.telemetry
    WHERE operation_id IN (
      SELECT DISTINCT (t->>'operation_id')::bigint
      FROM jsonb_array_elements(p_payload->'telemetry') t
      WHERE t ? 'operation_id'
    );

    FOR v_telem IN SELECT * FROM jsonb_array_elements(p_payload->'telemetry') LOOP
      INSERT INTO public.telemetry (operation_id, ts, channels)
      VALUES (
        (v_telem->>'operation_id')::bigint,
        (v_telem->>'ts')::timestamp without time zone,
        COALESCE(v_telem->'channels', '{}'::jsonb)
      )
      ON CONFLICT (operation_id, ts) DO UPDATE SET
        channels = EXCLUDED.channels;
      v_telem_count := v_telem_count + 1;
    END LOOP;
  END IF;

  IF jsonb_typeof(p_payload->'checks') = 'array' AND jsonb_array_length(p_payload->'checks') > 0 THEN
    DELETE FROM public.data_checks
    WHERE status = 'Open'
      AND operation_id IN (
        SELECT DISTINCT NULLIF(c->>'operation_id', '')::bigint
        FROM jsonb_array_elements(p_payload->'checks') c
        WHERE NULLIF(c->>'operation_id', '') IS NOT NULL
      );

    FOR v_check IN SELECT * FROM jsonb_array_elements(p_payload->'checks') LOOP
      INSERT INTO public.data_checks (
        operation_id, batch_id, severity, field, value, message, status
      )
      VALUES (
        NULLIF(v_check->>'operation_id', '')::bigint,
        v_batch_id,
        COALESCE(v_check->>'severity', 'Check'),
        COALESCE(v_check->>'field', 'general'),
        v_check->>'value',
        COALESCE(v_check->>'message', 'Validation check triggered'),
        'Open'
      );
      v_checks_count := v_checks_count + 1;
    END LOOP;
  END IF;

  UPDATE public.upload_batches
  SET checks_raised = v_checks_count
  WHERE id = v_batch_id;

  RETURN jsonb_build_object(
    'batch_id', v_batch_id,
    'kind', v_kind,
    'operations_upserted', v_ops_count,
    'stones_inserted', v_stones_count,
    'steps_upserted', v_steps_count,
    'telemetry_inserted', v_telem_count,
    'checks_raised', v_checks_count
  );
END;
$$;

REVOKE ALL ON FUNCTION public.import_log_payload(jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.import_log_payload(jsonb) TO authenticated, service_role;

-- -----------------------------------------------------------------------------
-- 5. Multi-Saw Partitioning in operation_kpis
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

-- -----------------------------------------------------------------------------
-- 6. Per-Stone Costing in operation_cost_kpis
-- -----------------------------------------------------------------------------
CREATE OR REPLACE VIEW public.operation_cost_kpis
WITH (security_invoker = true)
AS
WITH default_costs AS (
  SELECT
    COALESCE(wire_price_per_m, 18.50) AS wire_price_per_m,
    COALESCE(electricity_price_per_kwh, 0.14) AS electricity_price_per_kwh,
    COALESCE(labour_rate_per_h, 32.00) AS labour_rate_per_h,
    COALESCE(depreciation_per_h, 45.00) AS depreciation_per_h,
    COALESCE(selling_price_per_m2, 68.00) AS selling_price_per_m2
  FROM public.cost_inputs
  WHERE stone_id IS NULL
  LIMIT 1
),
op_stone_rates AS (
  SELECT
    ok.operation_id,
    CASE
      WHEN SUM(os.area_m2) > 0 THEN
        SUM(os.area_m2 * COALESCE(ci.wire_price_per_m, dc.wire_price_per_m, 18.50)) / SUM(os.area_m2)
      ELSE COALESCE(MAX(dc.wire_price_per_m), 18.50)
    END AS eff_wire_price_per_m,
    CASE
      WHEN SUM(os.area_m2) > 0 THEN
        SUM(os.area_m2 * COALESCE(ci.electricity_price_per_kwh, dc.electricity_price_per_kwh, 0.14)) / SUM(os.area_m2)
      ELSE COALESCE(MAX(dc.electricity_price_per_kwh), 0.14)
    END AS eff_elec_price_per_kwh,
    CASE
      WHEN SUM(os.area_m2) > 0 THEN
        SUM(os.area_m2 * COALESCE(ci.labour_rate_per_h, dc.labour_rate_per_h, 32.00)) / SUM(os.area_m2)
      ELSE COALESCE(MAX(dc.labour_rate_per_h), 32.00)
    END AS eff_labour_rate_per_h,
    CASE
      WHEN SUM(os.area_m2) > 0 THEN
        SUM(os.area_m2 * COALESCE(ci.depreciation_per_h, dc.depreciation_per_h, 45.00)) / SUM(os.area_m2)
      ELSE COALESCE(MAX(dc.depreciation_per_h), 45.00)
    END AS eff_depr_per_h,
    CASE
      WHEN SUM(os.area_m2) > 0 THEN
        SUM(os.area_m2 * COALESCE(ci.selling_price_per_m2, dc.selling_price_per_m2, 68.00)) / SUM(os.area_m2)
      ELSE COALESCE(MAX(dc.selling_price_per_m2), 68.00)
    END AS eff_selling_price_per_m2
  FROM public.operation_kpis ok
  LEFT JOIN public.operation_stones os ON os.operation_id = ok.operation_id
  LEFT JOIN public.cost_inputs ci ON ci.stone_id = os.stone_id
  LEFT JOIN default_costs dc ON true
  GROUP BY ok.operation_id
)
SELECT
  ok.operation_id,
  ok.started_at,
  ok.status,
  ok.stone_names,
  ok.wire_serial,
  ok.area_m2,
  ok.hours,
  ok.line_m,
  ok.power_used_kwh,
  (COALESCE(ok.line_m, 0) * r.eff_wire_price_per_m) AS wire_cost,
  (COALESCE(ok.power_used_kwh, 0) * r.eff_elec_price_per_kwh) AS power_cost,
  (COALESCE(ok.hours, 0) * r.eff_labour_rate_per_h) AS labour_cost,
  (COALESCE(ok.hours, 0) * r.eff_depr_per_h) AS depreciation_cost,
  (
    (COALESCE(ok.line_m, 0) * r.eff_wire_price_per_m) +
    (COALESCE(ok.power_used_kwh, 0) * r.eff_elec_price_per_kwh) +
    (COALESCE(ok.hours, 0) * r.eff_labour_rate_per_h) +
    (COALESCE(ok.hours, 0) * r.eff_depr_per_h)
  ) AS total_cost,
  CASE
    WHEN ok.area_m2 > 0 THEN
      (
        (COALESCE(ok.line_m, 0) * r.eff_wire_price_per_m) +
        (COALESCE(ok.power_used_kwh, 0) * r.eff_elec_price_per_kwh) +
        (COALESCE(ok.hours, 0) * r.eff_labour_rate_per_h) +
        (COALESCE(ok.hours, 0) * r.eff_depr_per_h)
      ) / ok.area_m2
    ELSE NULL
  END AS cost_per_m2,
  (COALESCE(ok.area_m2, 0) * r.eff_selling_price_per_m2) AS estimated_revenue
FROM public.operation_kpis ok
JOIN op_stone_rates r ON r.operation_id = ok.operation_id;

-- -----------------------------------------------------------------------------
-- 7. Sync settings.slab_factor Changes to operation_stones
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.sync_slab_factor_to_stones()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NEW.slab_factor IS DISTINCT FROM OLD.slab_factor THEN
    UPDATE public.operation_stones
    SET slab_factor = NEW.slab_factor
    WHERE slab_factor IS DISTINCT FROM NEW.slab_factor;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_sync_slab_factor ON public.settings;
CREATE TRIGGER trg_sync_slab_factor
  AFTER UPDATE OF slab_factor ON public.settings
  FOR EACH ROW EXECUTE FUNCTION public.sync_slab_factor_to_stones();

REVOKE ALL ON FUNCTION public.sync_slab_factor_to_stones() FROM PUBLIC, anon, authenticated;

-- -----------------------------------------------------------------------------
-- 8. Order Allocation Over-Allocation Guard
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.check_order_allocation_capacity()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_op_area numeric;
  v_allocated_area numeric;
BEGIN
  SELECT area_m2 INTO v_op_area
  FROM public.operation_kpis
  WHERE operation_id = NEW.operation_id;

  IF v_op_area IS NOT NULL AND v_op_area > 0 THEN
    SELECT COALESCE(SUM(allocated_area_m2), 0) INTO v_allocated_area
    FROM public.order_allocations
    WHERE operation_id = NEW.operation_id
      AND id IS DISTINCT FROM NEW.id;

    IF (v_allocated_area + NEW.allocated_area_m2) > (v_op_area + 0.01) THEN
      RAISE EXCEPTION 'Over-allocation: Operation #% has % m² total (% m² already allocated, cannot add % m²)',
        NEW.operation_id, round(v_op_area, 2), round(v_allocated_area, 2), round(NEW.allocated_area_m2, 2);
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_check_order_allocation_capacity ON public.order_allocations;
CREATE TRIGGER trg_check_order_allocation_capacity
  BEFORE INSERT OR UPDATE ON public.order_allocations
  FOR EACH ROW EXECUTE FUNCTION public.check_order_allocation_capacity();

REVOKE ALL ON FUNCTION public.check_order_allocation_capacity() FROM PUBLIC, anon, authenticated;

-- -----------------------------------------------------------------------------
-- 9. Distributed Rate-Limit Index on upload_batches
-- -----------------------------------------------------------------------------
CREATE INDEX IF NOT EXISTS idx_upload_batches_actor_created
  ON public.upload_batches (uploaded_by, created_at DESC);
