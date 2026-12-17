-- =============================================================================
-- WireCut OS — Migration 030: Tenant Context in import_log_payload & Order RPC
-- =============================================================================
-- 1. Updates import_log_payload(p_payload jsonb) to extract tenant_id from
--    p_payload->>'tenant_id' (or current_tenant_id()), set app.current_tenant_id
--    for the transaction, scope settings/wires/stones lookups & ON CONFLICT clauses
--    by tenant_id, and check get_my_tenant_role(v_tenant_id).
-- 2. Updates create_order_with_line() to check get_my_tenant_role(current_tenant_id()).
-- =============================================================================

CREATE OR REPLACE FUNCTION public.import_log_payload(p_payload jsonb)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_tenant_id uuid;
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
  v_tenant_id := COALESCE(
    NULLIF(p_payload->>'tenant_id', '')::uuid,
    public.current_tenant_id()
  );

  IF v_tenant_id IS NULL THEN
    RAISE EXCEPTION 'tenant_id is required for import_log_payload';
  END IF;

  PERFORM set_config('app.current_tenant_id', v_tenant_id::text, true);

  IF (SELECT auth.role()) NOT IN ('service_role', 'postgres', 'supabase_admin')
     AND current_setting('role', true) NOT IN ('service_role', 'postgres', 'supabase_admin') THEN
    v_role := COALESCE(public.get_my_tenant_role(v_tenant_id), public.get_my_role());
    IF v_role IS NULL OR v_role NOT IN ('admin', 'supervisor', 'operator') THEN
      RAISE EXCEPTION 'Insufficient permissions to import machine logs (role: %)', COALESCE(v_role, 'none');
    END IF;
  END IF;

  v_actor_id := COALESCE(
    (SELECT auth.uid()),
    NULLIF(p_payload->>'actor_id', '')::uuid
  );
  v_actor_role := COALESCE(
    public.get_my_tenant_role(v_tenant_id),
    public.get_my_role(),
    NULLIF(p_payload->>'actor_role', '')
  );

  IF v_actor_id IS NOT NULL THEN
    PERFORM set_config('app.actor_id', v_actor_id::text, true);
  END IF;
  IF v_actor_role IS NOT NULL THEN
    PERFORM set_config('app.actor_role', v_actor_role, true);
  END IF;

  SELECT COALESCE(slab_factor, 52) INTO v_slab_factor
  FROM public.settings
  WHERE tenant_id = v_tenant_id
  LIMIT 1;
  v_slab_factor := COALESCE(v_slab_factor, 52);

  v_kind := COALESCE(p_payload->>'kind', 'operations');
  v_filename := COALESCE(p_payload->>'filename', 'upload.csv');
  v_storage_path := p_payload->>'storage_path';
  v_rows_read := COALESCE((p_payload->>'rows_read')::integer, 0);
  v_rows_accepted := COALESCE((p_payload->>'rows_accepted')::integer, 0);
  v_rows_rejected := COALESCE((p_payload->>'rows_rejected')::integer, 0);

  INSERT INTO public.upload_batches (
    tenant_id, filename, kind, storage_path, rows_read, rows_accepted, rows_rejected, uploaded_by
  )
  VALUES (
    v_tenant_id, v_filename, v_kind, v_storage_path, v_rows_read, v_rows_accepted, v_rows_rejected, v_actor_id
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

      INSERT INTO public.operations (
        id, tenant_id, machine_code, started_at, ended_at, status, batch_id, created_batch_id, updated_at
      )
      VALUES (
        v_op_id,
        v_tenant_id,
        COALESCE(v_op->>'machine_code', 'MWS-01'),
        (v_op->>'started_at')::timestamp without time zone,
        NULLIF(v_op->>'ended_at', '')::timestamp without time zone,
        COALESCE(v_op->>'status', 'completed'),
        v_batch_id,
        v_batch_id,
        now()
      )
      ON CONFLICT (id) DO UPDATE SET
        machine_code = EXCLUDED.machine_code,
        started_at = EXCLUDED.started_at,
        ended_at = COALESCE(EXCLUDED.ended_at, public.operations.ended_at),
        status = EXCLUDED.status,
        batch_id = EXCLUDED.batch_id,
        created_batch_id = COALESCE(public.operations.created_batch_id, EXCLUDED.created_batch_id),
        updated_at = now();

      v_ops_count := v_ops_count + 1;

      IF v_op ? 'details' AND jsonb_typeof(v_op->'details') = 'object' THEN
        INSERT INTO public.operation_details (
          tenant_id, operation_id, operator_start, operator_end, groove_set, groove_use_no,
          wire_state, cutting_direction, a1_length_m, a2_length_m,
          wire_on_spools_m, power_before, total_loops
        )
        VALUES (
          v_tenant_id,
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
        INSERT INTO public.wires (tenant_id, serial)
        VALUES (v_tenant_id, v_wire_serial)
        ON CONFLICT (tenant_id, serial) DO UPDATE SET serial = EXCLUDED.serial
        RETURNING id INTO v_wire_id;

        INSERT INTO public.operation_wire (tenant_id, operation_id, wire_id)
        VALUES (v_tenant_id, v_op_id, v_wire_id)
        ON CONFLICT (operation_id) DO UPDATE SET wire_id = EXCLUDED.wire_id;
      END IF;

      IF v_op ? 'stones' AND jsonb_typeof(v_op->'stones') = 'array' THEN
        DELETE FROM public.operation_stones WHERE operation_id = v_op_id AND tenant_id = v_tenant_id;
        FOR v_stone IN SELECT * FROM jsonb_array_elements(v_op->'stones') LOOP
          v_stone_name := TRIM(COALESCE(v_stone->>'stone_name', 'Unknown'));
          SELECT id INTO v_stone_id
          FROM public.stones
          WHERE tenant_id = v_tenant_id
            AND (
              LOWER(name) = LOWER(v_stone_name)
              OR LOWER(v_stone_name) = ANY(SELECT LOWER(unnest(aliases)))
            )
          LIMIT 1;

          IF v_stone_id IS NULL THEN
            INSERT INTO public.stones (tenant_id, name)
            VALUES (v_tenant_id, v_stone_name)
            ON CONFLICT (tenant_id, name) DO UPDATE SET name = EXCLUDED.name
            RETURNING id INTO v_stone_id;
          END IF;

          INSERT INTO public.operation_stones (
            tenant_id, operation_id, stone_id, stone_name, block_no,
            length_mm, width_mm, height_mm, slabs, slab_factor
          )
          VALUES (
            v_tenant_id,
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
          tenant_id, operation_id, cutting_number, cutting_start_time,
          marble_length_mm, marble_width_mm, marble_height_mm, marble_hardness,
          planned_minutes, acc_time_s, jerk_time_s, extra_cycle, max_slices,
          planned_line_cost_m, planned_line_cost_avg_m_m2, web_length_m,
          start_pos_mm, end_pos_mm, line_length_a1_m, line_length_a2_m,
          line_length_b1_m, line_length_b2_m
        )
        VALUES (
          v_tenant_id,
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
    WHERE tenant_id = v_tenant_id
      AND operation_id IN (
        SELECT DISTINCT (s->>'operation_id')::bigint
        FROM jsonb_array_elements(p_payload->'steps') s
        WHERE s ? 'operation_id'
      );

    FOR v_step IN SELECT * FROM jsonb_array_elements(p_payload->'steps') LOOP
      v_op_id := (v_step->>'operation_id')::bigint;
      INSERT INTO public.operations (id, tenant_id, started_at, status, batch_id, created_batch_id)
      VALUES (v_op_id, v_tenant_id, COALESCE(NULLIF(v_step->>'started_at', '')::timestamp without time zone, now()), 'completed', v_batch_id, v_batch_id)
      ON CONFLICT (id) DO NOTHING;

      INSERT INTO public.operation_steps (
        tenant_id, operation_id, step_no, feed_pos_mm, feed_vel_mm_min, line_vel_m_s,
        for_length_m, back_length_m, a1_tension_n, a2_tension_n,
        b1_tension_n, b2_tension_n, swing_angle_d, swing_velo_d_min,
        machine_cost_time_min, machine_cost_line_m, machine_avg_line_m_min,
        recorded_cost_time_min, recorded_cost_line_m, recorded_avg_line_m
      )
      VALUES (
        v_tenant_id,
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
    WHERE tenant_id = v_tenant_id
      AND operation_id IN (
        SELECT DISTINCT (t->>'operation_id')::bigint
        FROM jsonb_array_elements(p_payload->'telemetry') t
        WHERE t ? 'operation_id'
      );

    FOR v_telem IN SELECT * FROM jsonb_array_elements(p_payload->'telemetry') LOOP
      INSERT INTO public.telemetry (tenant_id, operation_id, ts, channels)
      VALUES (
        v_tenant_id,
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
    WHERE tenant_id = v_tenant_id
      AND status = 'Open'
      AND operation_id IN (
        SELECT DISTINCT NULLIF(c->>'operation_id', '')::bigint
        FROM jsonb_array_elements(p_payload->'checks') c
        WHERE NULLIF(c->>'operation_id', '') IS NOT NULL
      );

    FOR v_check IN SELECT * FROM jsonb_array_elements(p_payload->'checks') LOOP
      INSERT INTO public.data_checks (
        tenant_id, operation_id, batch_id, severity, field, value, message, status
      )
      VALUES (
        v_tenant_id,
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

CREATE OR REPLACE FUNCTION public.create_order_with_line(
  p_order_number text,
  p_customer_id bigint,
  p_due_date date,
  p_stone_id bigint,
  p_thickness_mm numeric,
  p_requested_area_m2 numeric,
  p_unit_price_per_m2 numeric
)
RETURNS bigint
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public
AS $$
DECLARE
  v_tenant_id uuid := public.current_tenant_id();
  v_order_id bigint;
  v_stone_name text := 'Marble Slab';
BEGIN
  IF v_tenant_id IS NULL OR public.get_my_tenant_role(v_tenant_id) NOT IN ('admin', 'supervisor', 'accountant') THEN
    RAISE EXCEPTION 'Permission denied to create sales orders';
  END IF;

  IF p_stone_id IS NOT NULL THEN
    SELECT COALESCE(name, 'Marble Slab') INTO v_stone_name
    FROM public.stones
    WHERE id = p_stone_id AND tenant_id = v_tenant_id;
  END IF;

  INSERT INTO public.orders (tenant_id, order_number, customer_id, due_date, status, created_by)
  VALUES (v_tenant_id, p_order_number, p_customer_id, p_due_date, 'confirmed', (SELECT auth.uid()))
  RETURNING id INTO v_order_id;

  INSERT INTO public.order_lines (
    tenant_id, order_id, stone_id, stone_name, thickness_mm, required_area_m2, unit_price_per_m2
  )
  VALUES (
    v_tenant_id, v_order_id, p_stone_id, v_stone_name, p_thickness_mm, p_requested_area_m2, p_unit_price_per_m2
  );

  RETURN v_order_id;
END;
$$;

REVOKE ALL ON FUNCTION public.create_order_with_line(text, bigint, date, bigint, numeric, numeric, numeric) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.create_order_with_line(text, bigint, date, bigint, numeric, numeric, numeric) TO authenticated;
