-- =============================================================================
-- StonePlant OS — Migration 032: Hardening, Atomic RPC & Tenant Isolation
-- =============================================================================
-- Addresses all Final Review blockers:
--   1. Allow 'stage_run_complete' in public.offline_sync_receipts.
--   2. Extend public.inventory_items category CHECK constraint for downstream
--      StonePlant consumables (resin_epoxy, fiber_mesh, polishing_abrasives,
--      cutting_blades).
--   3. Cross-tenant surrogate FK protection triggers on public.slabs,
--      public.stage_run_inputs, and public.stage_consumptions.
--   4. Tenant-scoped WHERE clause in public.apply_inventory_movement().
--   5. Atomic public.complete_stage_run(p_payload jsonb) RPC (SECURITY INVOKER)
--      performing ownership validation, stage_runs / stage_run_inputs /
--      stage_consumptions inserts, breakage & stage advancement, cut_to_size
--      consumption, inline split_bundle(), and inventory_movements issue rows
--      in one transaction.
--   6. Harden public.bundle_cost_kpis with fallback area denominator and
--      clean handling of quarry_prep / non-MWS raw_block_id sawing runs.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 1. Extend public.offline_sync_receipts mutation_type CHECK constraint
-- -----------------------------------------------------------------------------
DO $$
DECLARE
  v_con record;
BEGIN
  FOR v_con IN
    SELECT c.conname
    FROM pg_constraint c
    JOIN pg_class rel ON rel.oid = c.conrelid
    JOIN pg_namespace nsp ON nsp.oid = rel.relnamespace
    WHERE nsp.nspname = 'public'
      AND rel.relname = 'offline_sync_receipts'
      AND c.contype = 'c'
      AND pg_get_constraintdef(c.oid) ~* '\ymutation_type\y'
  LOOP
    EXECUTE format(
      'ALTER TABLE public.offline_sync_receipts DROP CONSTRAINT IF EXISTS %I;',
      v_con.conname
    );
  END LOOP;
END $$;

ALTER TABLE public.offline_sync_receipts
  DROP CONSTRAINT IF EXISTS offline_sync_receipts_mutation_type_check;

ALTER TABLE public.offline_sync_receipts
  ADD CONSTRAINT offline_sync_receipts_mutation_type_check
  CHECK (mutation_type IN (
    'operator_shift',
    'downtime_reason',
    'groove_cut_row',
    'stage_run_complete'
  ));

-- -----------------------------------------------------------------------------
-- 2. Extend public.inventory_items category CHECK constraint
-- -----------------------------------------------------------------------------
DO $$
DECLARE
  v_con record;
BEGIN
  FOR v_con IN
    SELECT c.conname
    FROM pg_constraint c
    JOIN pg_class rel ON rel.oid = c.conrelid
    JOIN pg_namespace nsp ON nsp.oid = rel.relnamespace
    WHERE nsp.nspname = 'public'
      AND rel.relname = 'inventory_items'
      AND c.contype = 'c'
      AND pg_get_constraintdef(c.oid) ~* '\ycategory\y'
  LOOP
    EXECUTE format(
      'ALTER TABLE public.inventory_items DROP CONSTRAINT IF EXISTS %I;',
      v_con.conname
    );
  END LOOP;
END $$;

ALTER TABLE public.inventory_items
  DROP CONSTRAINT IF EXISTS inventory_items_category_check;

ALTER TABLE public.inventory_items
  ADD CONSTRAINT inventory_items_category_check
  CHECK (category IN (
    'diamond_wire',
    'diamond_beads',
    'guide_rollers',
    'coolant',
    'spares',
    'resin_epoxy',
    'fiber_mesh',
    'polishing_abrasives',
    'cutting_blades'
  ));

-- -----------------------------------------------------------------------------
-- 3. Cross-Tenant Surrogate FK Guard Trigger on 030 Tables
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.enforce_stoneplant_tenant_match()
RETURNS trigger
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public
AS $$
DECLARE
  v_ref_tenant uuid;
BEGIN
  IF TG_TABLE_NAME = 'slabs' THEN
    IF NEW.bundle_id IS NOT NULL THEN
      SELECT tenant_id INTO v_ref_tenant
      FROM public.slab_bundles
      WHERE id = NEW.bundle_id;
      IF NOT FOUND OR v_ref_tenant IS DISTINCT FROM NEW.tenant_id THEN
        RAISE EXCEPTION 'Cross-tenant reference violation: slab_bundles % does not belong to tenant %',
          NEW.bundle_id, NEW.tenant_id;
      END IF;
    END IF;
  ELSIF TG_TABLE_NAME = 'stage_run_inputs' THEN
    IF NEW.stage_run_id IS NOT NULL THEN
      SELECT tenant_id INTO v_ref_tenant
      FROM public.stage_runs
      WHERE id = NEW.stage_run_id;
      IF NOT FOUND OR v_ref_tenant IS DISTINCT FROM NEW.tenant_id THEN
        RAISE EXCEPTION 'Cross-tenant reference violation: stage_runs % does not belong to tenant %',
          NEW.stage_run_id, NEW.tenant_id;
      END IF;
    END IF;

    IF NEW.raw_block_id IS NOT NULL THEN
      SELECT tenant_id INTO v_ref_tenant
      FROM public.raw_blocks
      WHERE id = NEW.raw_block_id;
      IF NOT FOUND OR v_ref_tenant IS DISTINCT FROM NEW.tenant_id THEN
        RAISE EXCEPTION 'Cross-tenant reference violation: raw_blocks % does not belong to tenant %',
          NEW.raw_block_id, NEW.tenant_id;
      END IF;
    END IF;

    IF NEW.bundle_id IS NOT NULL THEN
      SELECT tenant_id INTO v_ref_tenant
      FROM public.slab_bundles
      WHERE id = NEW.bundle_id;
      IF NOT FOUND OR v_ref_tenant IS DISTINCT FROM NEW.tenant_id THEN
        RAISE EXCEPTION 'Cross-tenant reference violation: slab_bundles % does not belong to tenant %',
          NEW.bundle_id, NEW.tenant_id;
      END IF;
    END IF;

    IF NEW.slab_id IS NOT NULL THEN
      SELECT tenant_id INTO v_ref_tenant
      FROM public.slabs
      WHERE id = NEW.slab_id;
      IF NOT FOUND OR v_ref_tenant IS DISTINCT FROM NEW.tenant_id THEN
        RAISE EXCEPTION 'Cross-tenant reference violation: slabs % does not belong to tenant %',
          NEW.slab_id, NEW.tenant_id;
      END IF;
    END IF;

    IF NEW.output_order_line_id IS NOT NULL THEN
      SELECT tenant_id INTO v_ref_tenant
      FROM public.order_lines
      WHERE id = NEW.output_order_line_id;
      IF NOT FOUND OR v_ref_tenant IS DISTINCT FROM NEW.tenant_id THEN
        RAISE EXCEPTION 'Cross-tenant reference violation: order_lines % does not belong to tenant %',
          NEW.output_order_line_id, NEW.tenant_id;
      END IF;
    END IF;
  ELSIF TG_TABLE_NAME = 'stage_consumptions' THEN
    IF NEW.stage_run_id IS NOT NULL THEN
      SELECT tenant_id INTO v_ref_tenant
      FROM public.stage_runs
      WHERE id = NEW.stage_run_id;
      IF NOT FOUND OR v_ref_tenant IS DISTINCT FROM NEW.tenant_id THEN
        RAISE EXCEPTION 'Cross-tenant reference violation: stage_runs % does not belong to tenant %',
          NEW.stage_run_id, NEW.tenant_id;
      END IF;
    END IF;

    IF NEW.inventory_item_id IS NOT NULL THEN
      SELECT tenant_id INTO v_ref_tenant
      FROM public.inventory_items
      WHERE id = NEW.inventory_item_id;
      IF NOT FOUND OR v_ref_tenant IS DISTINCT FROM NEW.tenant_id THEN
        RAISE EXCEPTION 'Cross-tenant reference violation: inventory_items % does not belong to tenant %',
          NEW.inventory_item_id, NEW.tenant_id;
      END IF;
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_enforce_slabs_tenant_match ON public.slabs;
CREATE TRIGGER trg_enforce_slabs_tenant_match
  BEFORE INSERT OR UPDATE ON public.slabs
  FOR EACH ROW EXECUTE FUNCTION public.enforce_stoneplant_tenant_match();

DROP TRIGGER IF EXISTS trg_enforce_stage_run_inputs_tenant_match ON public.stage_run_inputs;
CREATE TRIGGER trg_enforce_stage_run_inputs_tenant_match
  BEFORE INSERT OR UPDATE ON public.stage_run_inputs
  FOR EACH ROW EXECUTE FUNCTION public.enforce_stoneplant_tenant_match();

DROP TRIGGER IF EXISTS trg_enforce_stage_consumptions_tenant_match ON public.stage_consumptions;
CREATE TRIGGER trg_enforce_stage_consumptions_tenant_match
  BEFORE INSERT OR UPDATE ON public.stage_consumptions
  FOR EACH ROW EXECUTE FUNCTION public.enforce_stoneplant_tenant_match();

-- -----------------------------------------------------------------------------
-- 4. Tenant-Scoped Guard inside public.apply_inventory_movement()
-- -----------------------------------------------------------------------------
DO $$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM information_schema.columns
    WHERE table_schema = 'public'
      AND table_name = 'inventory_movements'
      AND column_name = 'tenant_id'
  ) AND EXISTS (
    SELECT 1
    FROM information_schema.columns
    WHERE table_schema = 'public'
      AND table_name = 'inventory_items'
      AND column_name = 'tenant_id'
  ) THEN
    EXECUTE $fn$
      CREATE OR REPLACE FUNCTION public.apply_inventory_movement()
      RETURNS trigger
      LANGUAGE plpgsql
      SECURITY DEFINER
      SET search_path = public
      AS $body$
      DECLARE
        v_current_qty numeric;
        v_next_qty numeric;
      BEGIN
        SELECT qty_on_hand INTO v_current_qty
        FROM public.inventory_items
        WHERE id = NEW.item_id
          AND tenant_id = NEW.tenant_id
        FOR UPDATE;

        IF NOT FOUND THEN
          RAISE EXCEPTION 'Inventory item % not found for tenant %', NEW.item_id, NEW.tenant_id;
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
        WHERE id = NEW.item_id
          AND tenant_id = NEW.tenant_id;

        RETURN NEW;
      END;
      $body$;
    $fn$;
  END IF;
END $$;

REVOKE ALL ON FUNCTION public.apply_inventory_movement() FROM PUBLIC, anon, authenticated;

-- -----------------------------------------------------------------------------
-- 5. Atomic RPC: public.complete_stage_run(p_payload jsonb)
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.complete_stage_run(p_payload jsonb)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public
AS $$
DECLARE
  v_tenant_id uuid;
  v_role text;
  v_machine_code text;
  v_stage_type text;
  v_run_code text;
  v_run_id bigint;
  v_operator_id bigint;
  v_shift_id bigint;
  v_meter_area_m2 numeric;
  v_next_stage text;
  v_inputs_len integer;
  v_inp jsonb;
  v_raw_block_id bigint;
  v_bundle_id bigint;
  v_slab_id bigint;
  v_order_line_id bigint;
  v_delivered_area numeric;
  v_broken_count integer;
  v_new_grade text;
  v_block public.raw_blocks%ROWTYPE;
  v_bundle public.slab_bundles%ROWTYPE;
  v_slab public.slabs%ROWTYPE;
  v_input_slabs integer;
  v_output_slabs integer;
  v_input_area numeric;
  v_output_area numeric;
  v_slab_broken boolean;
  v_broken_applied integer;
  v_new_slab_count integer;
  v_new_area_m2 numeric;
  v_first_bundle_id bigint;
  v_auto_split jsonb;
  v_split_bundle_id bigint;
  v_split_count integer;
  v_split_bundle public.slab_bundles%ROWTYPE;
  v_child_bundle_id bigint;
  v_cons jsonb;
  v_item_id bigint;
  v_qty_used numeric;
  v_unit_cost numeric;
  v_item_unit_cost numeric;
  v_cons_notes text;
  v_auto_deduct boolean;
BEGIN
  v_tenant_id := public.current_tenant_id();
  IF v_tenant_id IS NULL THEN
    RAISE EXCEPTION 'Active tenant context is required';
  END IF;

  IF (SELECT auth.role()) NOT IN ('service_role', 'postgres', 'supabase_admin')
     AND current_setting('role', true) NOT IN ('service_role', 'postgres', 'supabase_admin') THEN
    v_role := public.get_my_tenant_role(v_tenant_id);
    IF v_role IS NULL OR v_role NOT IN ('admin', 'supervisor', 'operator') THEN
      RAISE EXCEPTION 'Insufficient permissions to complete stage run (role: %)', COALESCE(v_role, 'none');
    END IF;
  END IF;

  IF p_payload IS NULL OR jsonb_typeof(p_payload) <> 'object' THEN
    RAISE EXCEPTION 'Stage run payload must be a JSON object';
  END IF;

  v_machine_code := NULLIF(TRIM(COALESCE(p_payload->>'machine_code', '')), '');
  v_stage_type := NULLIF(TRIM(COALESCE(p_payload->>'stage_type', '')), '');

  IF v_machine_code IS NULL THEN
    RAISE EXCEPTION 'machine_code is required';
  END IF;
  IF v_stage_type IS NULL OR v_stage_type NOT IN ('quarry_prep', 'sawing', 'resin', 'polishing', 'cut_to_size') THEN
    RAISE EXCEPTION 'Invalid stage_type: %', COALESCE(v_stage_type, 'null');
  END IF;

  PERFORM 1
  FROM public.machines
  WHERE tenant_id = v_tenant_id
    AND code = v_machine_code;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Machine % not found for tenant', v_machine_code;
  END IF;

  v_operator_id := NULLIF(p_payload->>'operator_id', '')::bigint;
  IF v_operator_id IS NOT NULL THEN
    PERFORM 1 FROM public.operators WHERE id = v_operator_id AND tenant_id = v_tenant_id;
    IF NOT FOUND THEN
      RAISE EXCEPTION 'Operator % not found for tenant', v_operator_id;
    END IF;
  END IF;

  v_shift_id := NULLIF(p_payload->>'shift_id', '')::bigint;
  IF v_shift_id IS NOT NULL THEN
    PERFORM 1 FROM public.work_shifts WHERE id = v_shift_id AND tenant_id = v_tenant_id;
    IF NOT FOUND THEN
      RAISE EXCEPTION 'Work shift % not found for tenant', v_shift_id;
    END IF;
  END IF;

  IF p_payload->'inputs' IS NULL
     OR jsonb_typeof(p_payload->'inputs') <> 'array'
     OR jsonb_array_length(p_payload->'inputs') = 0 THEN
    RAISE EXCEPTION 'At least one stage run input is required';
  END IF;
  v_inputs_len := jsonb_array_length(p_payload->'inputs');

  v_auto_split := COALESCE(p_payload->'auto_split', p_payload->'autoSplit');
  IF v_auto_split IS NOT NULL AND jsonb_typeof(v_auto_split) <> 'object' THEN
    v_auto_split := NULL;
  END IF;

  v_next_stage := CASE v_stage_type
    WHEN 'sawing' THEN 'raw_sawn'
    WHEN 'resin' THEN 'resined'
    WHEN 'polishing' THEN 'polished'
    WHEN 'cut_to_size' THEN 'cut_to_size'
    ELSE NULL
  END;

  v_run_code := COALESCE(
    NULLIF(TRIM(COALESCE(p_payload->>'run_code', '')), ''),
    'SR-' || v_machine_code || '-' || FLOOR(EXTRACT(EPOCH FROM clock_timestamp()) * 1000)::bigint::text
      || '-' || LPAD(FLOOR(random() * 10000)::integer::text, 4, '0')
  );
  v_meter_area_m2 := NULLIF(p_payload->>'meter_area_m2', '')::numeric;

  INSERT INTO public.stage_runs (
    tenant_id,
    run_code,
    machine_code,
    stage_type,
    operator_id,
    shift_id,
    started_at,
    ended_at,
    duration_hours,
    meter_area_m2,
    power_kwh,
    status,
    source,
    notes
  )
  VALUES (
    v_tenant_id,
    v_run_code,
    v_machine_code,
    v_stage_type,
    v_operator_id,
    v_shift_id,
    COALESCE(NULLIF(p_payload->>'started_at', '')::timestamptz, now()),
    COALESCE(NULLIF(p_payload->>'ended_at', '')::timestamptz, now()),
    COALESCE(NULLIF(p_payload->>'duration_hours', '')::numeric, 0),
    v_meter_area_m2,
    NULLIF(p_payload->>'power_kwh', '')::numeric,
    'completed',
    COALESCE(NULLIF(p_payload->>'source', ''), 'tablet'),
    NULLIF(p_payload->>'notes', '')
  )
  RETURNING id, run_code INTO v_run_id, v_run_code;

  FOR v_inp IN SELECT * FROM jsonb_array_elements(p_payload->'inputs') LOOP
    v_raw_block_id := NULLIF(v_inp->>'raw_block_id', '')::bigint;
    v_bundle_id := NULLIF(v_inp->>'bundle_id', '')::bigint;
    v_slab_id := NULLIF(v_inp->>'slab_id', '')::bigint;
    v_order_line_id := NULLIF(v_inp->>'output_order_line_id', '')::bigint;
    v_delivered_area := NULLIF(v_inp->>'delivered_area_m2', '')::numeric;
    v_broken_count := GREATEST(0, COALESCE(NULLIF(v_inp->>'broken_count', '')::integer, 0));
    v_new_grade := NULLIF(v_inp->>'new_grade', '');

    IF v_raw_block_id IS NULL AND v_bundle_id IS NULL AND v_slab_id IS NULL THEN
      RAISE EXCEPTION 'Each stage run input must reference raw_block_id, bundle_id, or slab_id';
    END IF;

    IF v_raw_block_id IS NOT NULL THEN
      SELECT * INTO v_block
      FROM public.raw_blocks
      WHERE id = v_raw_block_id
        AND tenant_id = v_tenant_id
      FOR UPDATE;
      IF NOT FOUND THEN
        RAISE EXCEPTION 'Raw block % not found for tenant', v_raw_block_id;
      END IF;
    END IF;

    IF v_bundle_id IS NOT NULL THEN
      SELECT * INTO v_bundle
      FROM public.slab_bundles
      WHERE id = v_bundle_id
        AND tenant_id = v_tenant_id
      FOR UPDATE;
      IF NOT FOUND THEN
        RAISE EXCEPTION 'Slab bundle % not found for tenant', v_bundle_id;
      END IF;
      v_first_bundle_id := COALESCE(v_first_bundle_id, v_bundle_id);
    END IF;

    IF v_slab_id IS NOT NULL THEN
      SELECT * INTO v_slab
      FROM public.slabs
      WHERE id = v_slab_id
        AND tenant_id = v_tenant_id
      FOR UPDATE;
      IF NOT FOUND THEN
        RAISE EXCEPTION 'Slab % not found for tenant', v_slab_id;
      END IF;
    END IF;

    IF v_order_line_id IS NOT NULL THEN
      PERFORM 1
      FROM public.order_lines
      WHERE id = v_order_line_id
        AND tenant_id = v_tenant_id;
      IF NOT FOUND THEN
        RAISE EXCEPTION 'Order line % not found for tenant', v_order_line_id;
      END IF;
    END IF;

    IF v_slab_id IS NOT NULL THEN
      v_input_slabs := COALESCE(NULLIF(v_inp->>'input_slabs_count', '')::integer, 1);
      v_input_area := COALESCE(NULLIF(v_inp->>'input_area_m2', '')::numeric, v_slab.net_area_m2, 0);
      v_slab_broken := (v_broken_count > 0) OR (v_new_grade = 'broken');
      v_output_slabs := COALESCE(
        NULLIF(v_inp->>'output_slabs_count', '')::integer,
        CASE WHEN v_slab_broken THEN 0 ELSE v_input_slabs END
      );
    ELSIF v_bundle_id IS NOT NULL THEN
      v_input_slabs := COALESCE(NULLIF(v_inp->>'input_slabs_count', '')::integer, v_bundle.slab_count, 0);
      v_input_area := COALESCE(NULLIF(v_inp->>'input_area_m2', '')::numeric, v_bundle.area_m2, 0);
      v_output_slabs := COALESCE(
        NULLIF(v_inp->>'output_slabs_count', '')::integer,
        GREATEST(0, v_input_slabs - v_broken_count)
      );
    ELSE
      v_input_slabs := NULLIF(v_inp->>'input_slabs_count', '')::integer;
      v_input_area := COALESCE(
        NULLIF(v_inp->>'input_area_m2', '')::numeric,
        ROUND(((v_block.length_mm * v_block.width_mm) / 1000000.0)::numeric, 4),
        0
      );
      v_output_slabs := NULLIF(v_inp->>'output_slabs_count', '')::integer;
    END IF;

    v_output_area := COALESCE(
      NULLIF(v_inp->>'output_area_m2', '')::numeric,
      CASE WHEN v_inputs_len = 1 AND v_meter_area_m2 IS NOT NULL THEN v_meter_area_m2 ELSE NULL END,
      CASE
        WHEN COALESCE(v_input_slabs, 0) > 0 AND v_broken_count > 0 THEN
          GREATEST(
            0,
            ROUND((v_input_area * (GREATEST(0, v_input_slabs - LEAST(v_broken_count, v_input_slabs))::numeric / v_input_slabs::numeric))::numeric, 4)
          )
        ELSE v_input_area
      END
    );

    INSERT INTO public.stage_run_inputs (
      tenant_id,
      stage_run_id,
      raw_block_id,
      bundle_id,
      slab_id,
      input_slabs_count,
      output_slabs_count,
      broken_count,
      input_area_m2,
      output_area_m2,
      new_grade,
      output_order_line_id,
      delivered_area_m2
    )
    VALUES (
      v_tenant_id,
      v_run_id,
      v_raw_block_id,
      v_bundle_id,
      v_slab_id,
      v_input_slabs,
      v_output_slabs,
      v_broken_count,
      v_input_area,
      v_output_area,
      v_new_grade,
      v_order_line_id,
      v_delivered_area
    );

    IF v_slab_id IS NOT NULL THEN
      v_slab_broken := (v_broken_count > 0) OR (v_new_grade = 'broken');
      UPDATE public.slabs
      SET
        current_stage = COALESCE(v_next_stage, current_stage),
        grade = CASE WHEN v_slab_broken THEN 'broken' ELSE COALESCE(v_new_grade, grade) END,
        status = CASE
          WHEN v_slab_broken THEN 'scrapped'
          WHEN v_stage_type = 'cut_to_size' THEN 'consumed'
          ELSE status
        END,
        updated_at = now()
      WHERE id = v_slab_id
        AND tenant_id = v_tenant_id;

      IF v_next_stage IS NOT NULL OR v_stage_type = 'cut_to_size' THEN
        UPDATE public.slab_bundles sb
        SET
          current_stage = COALESCE(v_next_stage, sb.current_stage),
          status = CASE
            WHEN v_stage_type = 'cut_to_size' AND NOT EXISTS (
              SELECT 1
              FROM public.slabs s2
              WHERE s2.bundle_id = v_slab.bundle_id
                AND s2.status NOT IN ('consumed', 'shipped', 'scrapped')
            ) THEN 'consumed'
            ELSE sb.status
          END,
          updated_at = now()
        WHERE sb.id = v_slab.bundle_id
          AND sb.tenant_id = v_tenant_id;
      END IF;
    ELSIF v_bundle_id IS NOT NULL THEN
      IF v_bundle.is_serialized THEN
        IF v_broken_count > 0 THEN
          UPDATE public.slabs
          SET
            grade = 'broken',
            status = 'scrapped',
            updated_at = now()
          WHERE id IN (
            SELECT id
            FROM public.slabs
            WHERE bundle_id = v_bundle_id
              AND tenant_id = v_tenant_id
              AND grade <> 'broken'
              AND status NOT IN ('scrapped', 'consumed', 'shipped')
            ORDER BY slab_index DESC
            LIMIT v_broken_count
          );
        END IF;

        IF v_next_stage IS NOT NULL OR v_stage_type = 'cut_to_size' THEN
          UPDATE public.slabs
          SET
            current_stage = COALESCE(v_next_stage, current_stage),
            status = CASE
              WHEN v_stage_type = 'cut_to_size' AND status NOT IN ('scrapped', 'shipped') THEN 'consumed'
              ELSE status
            END,
            updated_at = now()
          WHERE bundle_id = v_bundle_id
            AND tenant_id = v_tenant_id
            AND grade <> 'broken'
            AND status <> 'scrapped';

          UPDATE public.slab_bundles
          SET
            current_stage = COALESCE(v_next_stage, current_stage),
            status = CASE WHEN v_stage_type = 'cut_to_size' THEN 'consumed' ELSE status END,
            updated_at = now()
          WHERE id = v_bundle_id
            AND tenant_id = v_tenant_id;
        END IF;
      ELSE
        IF v_bundle.slab_count > 0 AND v_broken_count > 0 THEN
          v_broken_applied := LEAST(v_broken_count, v_bundle.slab_count);
          v_new_slab_count := v_bundle.slab_count - v_broken_applied;
          v_new_area_m2 := GREATEST(
            0,
            ROUND((v_bundle.area_m2 * (v_new_slab_count::numeric / v_bundle.slab_count::numeric))::numeric, 4)
          );
        ELSE
          v_new_slab_count := v_bundle.slab_count;
          v_new_area_m2 := v_bundle.area_m2;
        END IF;

        UPDATE public.slab_bundles
        SET
          slab_count = v_new_slab_count,
          area_m2 = v_new_area_m2,
          grade = CASE WHEN v_auto_split IS NULL AND v_new_grade IS NOT NULL THEN v_new_grade ELSE grade END,
          current_stage = COALESCE(v_next_stage, current_stage),
          status = CASE
            WHEN v_new_slab_count = 0 THEN 'consumed'
            WHEN v_stage_type = 'cut_to_size' AND v_auto_split IS NULL THEN 'consumed'
            ELSE status
          END,
          updated_at = now()
        WHERE id = v_bundle_id
          AND tenant_id = v_tenant_id;
      END IF;
    END IF;
  END LOOP;

  IF v_auto_split IS NOT NULL THEN
    v_split_bundle_id := COALESCE(NULLIF(v_auto_split->>'bundle_id', '')::bigint, v_first_bundle_id);
    v_split_count := NULLIF(v_auto_split->>'slabs_to_split', '')::integer;
    IF v_split_bundle_id IS NOT NULL AND v_split_count IS NOT NULL AND v_split_count > 0 THEN
      SELECT * INTO v_split_bundle
      FROM public.slab_bundles
      WHERE id = v_split_bundle_id
        AND tenant_id = v_tenant_id;
      IF NOT FOUND THEN
        RAISE EXCEPTION 'Auto-split target bundle % not found for tenant', v_split_bundle_id;
      END IF;
      IF NOT v_split_bundle.is_serialized THEN
        v_child_bundle_id := public.split_bundle(
          v_split_bundle_id,
          v_split_count,
          NULLIF(v_auto_split->>'new_grade', ''),
          COALESCE(NULLIF(v_auto_split->>'new_stage', ''), v_next_stage)
        );
        IF v_stage_type = 'cut_to_size' THEN
          UPDATE public.slab_bundles
          SET status = 'consumed', updated_at = now()
          WHERE id = v_split_bundle_id
            AND tenant_id = v_tenant_id;
        END IF;
      END IF;
    END IF;
  END IF;

  v_auto_deduct := COALESCE((p_payload->>'auto_deduct_inventory')::boolean, false);

  IF p_payload->'consumptions' IS NOT NULL
     AND jsonb_typeof(p_payload->'consumptions') = 'array' THEN
    FOR v_cons IN SELECT * FROM jsonb_array_elements(p_payload->'consumptions') LOOP
      v_item_id := NULLIF(v_cons->>'inventory_item_id', '')::bigint;
      v_qty_used := NULLIF(v_cons->>'qty_used', '')::numeric;
      v_unit_cost := NULLIF(v_cons->>'unit_cost_snapshot', '')::numeric;
      v_cons_notes := NULLIF(v_cons->>'notes', '');

      IF v_item_id IS NULL OR v_qty_used IS NULL OR v_qty_used <= 0 THEN
        RAISE EXCEPTION 'Each consumption requires valid inventory_item_id and positive qty_used';
      END IF;

      SELECT unit_cost INTO v_item_unit_cost
      FROM public.inventory_items
      WHERE id = v_item_id
        AND tenant_id = v_tenant_id;
      IF NOT FOUND THEN
        RAISE EXCEPTION 'Inventory item % not found for tenant', v_item_id;
      END IF;

      INSERT INTO public.stage_consumptions (
        tenant_id,
        stage_run_id,
        inventory_item_id,
        qty_used,
        unit_cost_snapshot,
        notes
      )
      VALUES (
        v_tenant_id,
        v_run_id,
        v_item_id,
        v_qty_used,
        COALESCE(v_unit_cost, v_item_unit_cost, 0),
        v_cons_notes
      );

      IF v_auto_deduct THEN
        INSERT INTO public.inventory_movements (
          tenant_id,
          item_id,
          movement_type,
          qty,
          notes,
          created_by
        )
        VALUES (
          v_tenant_id,
          v_item_id,
          'issue',
          v_qty_used,
          COALESCE(v_cons_notes, 'Stage run ' || v_run_code),
          COALESCE((SELECT auth.uid()), NULLIF(p_payload->>'actor_id', '')::uuid)
        );
      END IF;
    END LOOP;
  END IF;

  RETURN jsonb_build_object(
    'run_id', v_run_id,
    'run_code', v_run_code,
    'child_bundle_id', v_child_bundle_id
  );
END;
$$;

REVOKE ALL ON FUNCTION public.complete_stage_run(jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.complete_stage_run(jsonb) TO authenticated;

-- -----------------------------------------------------------------------------
-- 6. Harden View: public.bundle_cost_kpis (fallback denominator + block runs)
-- -----------------------------------------------------------------------------
CREATE OR REPLACE VIEW public.bundle_cost_kpis
WITH (security_invoker = true)
AS
WITH tenant_default_costs AS (
  SELECT DISTINCT ON (ci.tenant_id)
    ci.tenant_id,
    COALESCE(ci.electricity_price_per_kwh, 0.14) AS electricity_price_per_kwh,
    COALESCE(ci.labour_rate_per_h, 32.00) AS labour_rate_per_h,
    COALESCE(ci.depreciation_per_h, 45.00) AS depreciation_per_h
  FROM public.cost_inputs ci
  WHERE ci.stone_id IS NULL
  ORDER BY ci.tenant_id, ci.updated_at DESC
),
stage_run_consumptions AS (
  SELECT
    sc.stage_run_id,
    COALESCE(SUM(sc.qty_used * sc.unit_cost_snapshot), 0)::numeric AS consumables_cost
  FROM public.stage_consumptions sc
  GROUP BY sc.stage_run_id
),
stage_run_costs AS (
  SELECT
    sr.id AS stage_run_id,
    sr.tenant_id,
    sr.stage_type,
    sr.legacy_operation_id,
    (
      (
        COALESCE(
          sr.power_kwh,
          COALESCE(m.power_rating_kw, 0) * COALESCE(sr.duration_hours, 0),
          0
        ) * COALESCE(tdc.electricity_price_per_kwh, 0.14)
      )
      + (
        COALESCE(sr.duration_hours, 0)
        * COALESCE(m.labour_rate_per_h, tdc.labour_rate_per_h, 32.00)
      )
      + (
        COALESCE(sr.duration_hours, 0)
        * COALESCE(m.depreciation_per_h, tdc.depreciation_per_h, 45.00)
      )
      + COALESCE(src.consumables_cost, 0)
    )::numeric AS run_total_cost
  FROM public.stage_runs sr
  LEFT JOIN public.machines m
    ON m.tenant_id = sr.tenant_id
   AND m.code = sr.machine_code
  LEFT JOIN tenant_default_costs tdc
    ON tdc.tenant_id = sr.tenant_id
  LEFT JOIN stage_run_consumptions src
    ON src.stage_run_id = sr.id
  WHERE sr.status <> 'aborted'
),
quarry_prep_run_weights AS (
  SELECT
    COALESCE(sri.raw_block_id, sb.raw_block_id) AS raw_block_id,
    src.run_total_cost,
    COALESCE(sri.output_area_m2, sri.input_area_m2, sb.area_m2, 1)::numeric AS weight_val,
    SUM(COALESCE(sri.output_area_m2, sri.input_area_m2, sb.area_m2, 1))
      OVER (PARTITION BY src.stage_run_id)::numeric AS total_run_weight
  FROM public.stage_run_inputs sri
  JOIN stage_run_costs src
    ON src.stage_run_id = sri.stage_run_id
   AND src.stage_type = 'quarry_prep'
  LEFT JOIN public.slabs sl
    ON sl.id = sri.slab_id
  LEFT JOIN public.slab_bundles sb
    ON sb.id = COALESCE(sri.bundle_id, sl.bundle_id)
  WHERE COALESCE(sri.raw_block_id, sb.raw_block_id) IS NOT NULL
),
quarry_prep_block_totals AS (
  SELECT
    raw_block_id,
    SUM(
      run_total_cost * (weight_val / NULLIF(total_run_weight, 0))
    )::numeric AS quarry_prep_cost
  FROM quarry_prep_run_weights
  GROUP BY raw_block_id
),
block_landed_totals AS (
  SELECT
    rb.id AS raw_block_id,
    (
      COALESCE(rb.purchase_cost, 0)
      + COALESCE(rb.transport_cost, 0)
      + COALESCE(qp.quarry_prep_cost, rb.squaring_cost, 0)
    )::numeric AS total_block_landed_cost
  FROM public.raw_blocks rb
  LEFT JOIN quarry_prep_block_totals qp
    ON qp.raw_block_id = rb.id
),
bundle_volume_weights AS (
  SELECT
    sb.id AS bundle_id,
    sb.raw_block_id,
    sb.operation_id,
    (COALESCE(sb.area_m2, 0) * COALESCE(sb.thickness_mm, 0))::numeric AS volume_weight,
    SUM(COALESCE(sb.area_m2, 0) * COALESCE(sb.thickness_mm, 0))
      OVER (PARTITION BY sb.raw_block_id) AS block_total_volume_weight,
    SUM(COALESCE(sb.area_m2, 0))
      OVER (PARTITION BY sb.operation_id) AS operation_total_area_m2
  FROM public.slab_bundles sb
),
run_input_weights AS (
  SELECT
    sri.stage_run_id,
    sri.raw_block_id,
    COALESCE(sri.bundle_id, sl.bundle_id) AS resolved_bundle_id,
    sri.broken_count,
    COALESCE(
      sri.output_area_m2,
      sri.input_area_m2,
      sl.net_area_m2,
      sb.area_m2,
      ROUND(((rb.length_mm * rb.width_mm) / 1000000.0)::numeric, 4),
      0
    )::numeric AS effective_area_m2
  FROM public.stage_run_inputs sri
  LEFT JOIN public.slabs sl
    ON sl.id = sri.slab_id
  LEFT JOIN public.slab_bundles sb
    ON sb.id = COALESCE(sri.bundle_id, sl.bundle_id)
  LEFT JOIN public.raw_blocks rb
    ON rb.id = sri.raw_block_id
),
run_output_totals AS (
  SELECT
    riw.stage_run_id,
    SUM(riw.effective_area_m2)::numeric AS total_output_area_m2
  FROM run_input_weights riw
  GROUP BY riw.stage_run_id
),
block_sawing_stage_costs AS (
  SELECT
    riw.raw_block_id,
    SUM(
      src.run_total_cost * (
        riw.effective_area_m2 / NULLIF(rot.total_output_area_m2, 0)
      )
    )::numeric AS block_sawing_cost
  FROM run_input_weights riw
  JOIN stage_run_costs src
    ON src.stage_run_id = riw.stage_run_id
   AND src.stage_type = 'sawing'
   AND src.legacy_operation_id IS NULL
  JOIN run_output_totals rot
    ON rot.stage_run_id = riw.stage_run_id
  WHERE riw.resolved_bundle_id IS NULL
    AND riw.raw_block_id IS NOT NULL
  GROUP BY riw.raw_block_id
),
bundle_stage_costs AS (
  SELECT
    riw.resolved_bundle_id AS bundle_id,
    SUM(
      CASE
        WHEN src.stage_type = 'sawing' AND src.legacy_operation_id IS NULL THEN
          src.run_total_cost * (
            riw.effective_area_m2 / NULLIF(rot.total_output_area_m2, 0)
          )
        ELSE 0
      END
    )::numeric AS stage_sawing_cost,
    SUM(
      CASE
        WHEN src.stage_type IN ('resin', 'polishing', 'cut_to_size') THEN
          src.run_total_cost * (
            riw.effective_area_m2 / NULLIF(rot.total_output_area_m2, 0)
          )
        ELSE 0
      END
    )::numeric AS downstream_cost,
    COALESCE(SUM(riw.broken_count), 0)::integer AS input_broken_count
  FROM run_input_weights riw
  JOIN stage_run_costs src
    ON src.stage_run_id = riw.stage_run_id
  JOIN run_output_totals rot
    ON rot.stage_run_id = riw.stage_run_id
  WHERE riw.resolved_bundle_id IS NOT NULL
  GROUP BY riw.resolved_bundle_id
),
serialized_slab_stats AS (
  SELECT
    s.bundle_id,
    COUNT(*) FILTER (WHERE s.grade <> 'broken' AND s.status <> 'scrapped')::integer AS good_slab_count,
    COUNT(*) FILTER (WHERE s.grade = 'broken' OR s.status = 'scrapped')::integer AS broken_slab_count,
    COALESCE(SUM(s.net_area_m2) FILTER (WHERE s.grade <> 'broken' AND s.status <> 'scrapped'), 0)::numeric AS good_area_m2
  FROM public.slabs s
  GROUP BY s.bundle_id
),
costed_bundles AS (
  SELECT
    sb.id AS bundle_id,
    sb.tenant_id,
    sb.bundle_code,
    sb.parent_bundle_id,
    sb.operation_id,
    sb.raw_block_id,
    sb.stone_id,
    sb.stone_name,
    sb.thickness_mm,
    sb.grade,
    sb.current_stage,
    sb.status,
    sb.is_serialized,
    CASE
      WHEN sb.is_serialized THEN COALESCE(sss.good_slab_count, 0)
      ELSE COALESCE(sb.slab_count, 0)
    END AS good_slab_count,
    CASE
      WHEN sb.is_serialized THEN COALESCE(sss.broken_slab_count, 0)
      ELSE COALESCE(bsc.input_broken_count, 0)
    END AS broken_slab_count,
    CASE
      WHEN sb.is_serialized THEN COALESCE(sss.good_area_m2, 0)
      ELSE COALESCE(sb.area_m2, 0)
    END AS good_area_m2,
    COALESCE(
      blt.total_block_landed_cost * (
        bvw.volume_weight / NULLIF(bvw.block_total_volume_weight, 0)
      ),
      0
    )::numeric AS block_landed_cost,
    (
      COALESCE(
        ock.total_cost * (
          COALESCE(sb.area_m2, 0) / NULLIF(bvw.operation_total_area_m2, 0)
        ),
        0
      )
      + COALESCE(bsc.stage_sawing_cost, 0)
      + COALESCE(
        bssc.block_sawing_cost * (
          bvw.volume_weight / NULLIF(bvw.block_total_volume_weight, 0)
        ),
        0
      )
    )::numeric AS sawing_cost,
    COALESCE(bsc.downstream_cost, 0)::numeric AS downstream_cost
  FROM public.slab_bundles sb
  LEFT JOIN bundle_volume_weights bvw
    ON bvw.bundle_id = sb.id
  LEFT JOIN block_landed_totals blt
    ON blt.raw_block_id = sb.raw_block_id
  LEFT JOIN public.operation_cost_kpis ock
    ON ock.operation_id = sb.operation_id
  LEFT JOIN bundle_stage_costs bsc
    ON bsc.bundle_id = sb.id
  LEFT JOIN block_sawing_stage_costs bssc
    ON bssc.raw_block_id = sb.raw_block_id
  LEFT JOIN serialized_slab_stats sss
    ON sss.bundle_id = sb.id
)
SELECT
  cb.bundle_id,
  cb.tenant_id,
  cb.bundle_code,
  cb.parent_bundle_id,
  cb.operation_id,
  cb.raw_block_id,
  cb.stone_id,
  cb.stone_name,
  cb.thickness_mm,
  cb.grade,
  cb.current_stage,
  cb.status,
  cb.is_serialized,
  cb.good_slab_count,
  cb.broken_slab_count,
  cb.good_area_m2,
  ROUND(cb.block_landed_cost, 2) AS block_landed_cost,
  ROUND(cb.sawing_cost, 2) AS sawing_cost,
  ROUND(cb.downstream_cost, 2) AS downstream_cost,
  ROUND(cb.block_landed_cost + cb.sawing_cost + cb.downstream_cost, 2) AS total_accumulated_cost,
  ROUND(
    (cb.block_landed_cost + cb.sawing_cost + cb.downstream_cost)
    / NULLIF(cb.good_area_m2, 0),
    2
  ) AS effective_cost_per_m2
FROM costed_bundles cb;
