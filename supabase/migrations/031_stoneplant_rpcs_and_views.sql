-- =============================================================================
-- StonePlant OS — Migration 031: Hybrid Bundle RPCs, Sync Triggers & Cost Views
-- =============================================================================
-- Implements:
--   1. public.split_bundle(...) — splits a non-serialized bundle into a child
--      bundle with lineage tracking and -S1/-S2/... code suffixes.
--   2. public.serialize_bundle_to_slabs(...) — materializes individual QR slabs
--      (-L01, -L02, ...) and marks the parent bundle as is_serialized = true.
--   3. public.sync_serialized_bundle() + trg_sync_serialized_bundle — keeps
--      serialized slab_bundles.slab_count and area_m2 in sync with non-broken,
--      non-scrapped slabs.
--   4. public.bundle_cost_kpis (security_invoker = true) — cumulative costing
--      across block_landed_cost (quarry_prep precedence over squaring_cost,
--      volume-weighted allocation), sawing_cost (operation_cost_kpis +
--      stage_runs), and downstream_cost (resin, polishing, cut_to_size),
--      with NULLIF(..., 0) division guards.
--   5. public.slab_cost_kpis (security_invoker = true) — per-slab accumulated
--      cost and net area projection.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 1. RPC: public.split_bundle
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.split_bundle(
  p_bundle_id bigint,
  p_slabs_to_split integer,
  p_new_grade text DEFAULT NULL,
  p_new_stage text DEFAULT NULL
)
RETURNS bigint
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public
AS $$
DECLARE
  v_parent public.slab_bundles%ROWTYPE;
  v_split_area_m2 numeric;
  v_remaining_area_m2 numeric;
  v_remaining_slabs integer;
  v_suffix_idx integer;
  v_child_code text;
  v_child_id bigint;
BEGIN
  SELECT *
  INTO v_parent
  FROM public.slab_bundles
  WHERE id = p_bundle_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Bundle % not found', p_bundle_id;
  END IF;

  IF v_parent.is_serialized THEN
    RAISE EXCEPTION 'Cannot split serialized bundle %', p_bundle_id;
  END IF;

  IF p_slabs_to_split IS NULL OR p_slabs_to_split <= 0 THEN
    RAISE EXCEPTION 'p_slabs_to_split must be greater than 0';
  END IF;

  IF p_slabs_to_split >= v_parent.slab_count THEN
    RAISE EXCEPTION 'p_slabs_to_split (%) must be less than bundle slab_count (%)',
      p_slabs_to_split, v_parent.slab_count;
  END IF;

  v_split_area_m2 := ROUND(
    ((v_parent.area_m2 * p_slabs_to_split) / NULLIF(v_parent.slab_count, 0))::numeric,
    4
  );
  v_remaining_slabs := v_parent.slab_count - p_slabs_to_split;
  v_remaining_area_m2 := GREATEST(0, ROUND((v_parent.area_m2 - v_split_area_m2)::numeric, 4));

  UPDATE public.slab_bundles
  SET
    slab_count = v_remaining_slabs,
    area_m2 = v_remaining_area_m2,
    status = CASE WHEN v_remaining_slabs = 0 THEN 'consumed' ELSE status END,
    updated_at = now()
  WHERE id = p_bundle_id;

  SELECT COUNT(*) + 1
  INTO v_suffix_idx
  FROM public.slab_bundles
  WHERE parent_bundle_id = p_bundle_id;

  LOOP
    v_child_code := v_parent.bundle_code || '-S' || v_suffix_idx::text;
    EXIT WHEN NOT EXISTS (
      SELECT 1
      FROM public.slab_bundles
      WHERE bundle_code = v_child_code
    );
    v_suffix_idx := v_suffix_idx + 1;
  END LOOP;

  INSERT INTO public.slab_bundles (
    tenant_id,
    bundle_code,
    operation_id,
    raw_block_id,
    stone_id,
    stone_name,
    thickness_mm,
    grade,
    slab_count,
    area_m2,
    location,
    status,
    produced_at,
    notes,
    parent_bundle_id,
    current_stage,
    is_serialized
  )
  VALUES (
    v_parent.tenant_id,
    v_child_code,
    v_parent.operation_id,
    v_parent.raw_block_id,
    v_parent.stone_id,
    v_parent.stone_name,
    v_parent.thickness_mm,
    COALESCE(p_new_grade, v_parent.grade),
    p_slabs_to_split,
    v_split_area_m2,
    v_parent.location,
    CASE WHEN v_parent.status = 'consumed' THEN 'in_stock' ELSE v_parent.status END,
    v_parent.produced_at,
    v_parent.notes,
    p_bundle_id,
    COALESCE(p_new_stage, v_parent.current_stage),
    false
  )
  RETURNING id INTO v_child_id;

  RETURN v_child_id;
END;
$$;

-- -----------------------------------------------------------------------------
-- 2. RPC: public.serialize_bundle_to_slabs
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.serialize_bundle_to_slabs(
  p_bundle_id bigint,
  p_default_length_mm numeric,
  p_default_width_mm numeric
)
RETURNS integer
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public
AS $$
DECLARE
  v_bundle public.slab_bundles%ROWTYPE;
BEGIN
  SELECT *
  INTO v_bundle
  FROM public.slab_bundles
  WHERE id = p_bundle_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Bundle % not found', p_bundle_id;
  END IF;

  IF v_bundle.is_serialized THEN
    RAISE EXCEPTION 'Bundle % is already serialized', p_bundle_id;
  END IF;

  IF v_bundle.slab_count IS NULL OR v_bundle.slab_count <= 0 THEN
    RAISE EXCEPTION 'Bundle % must have slab_count > 0 to serialize', p_bundle_id;
  END IF;

  IF p_default_length_mm IS NULL OR p_default_length_mm <= 0
     OR p_default_width_mm IS NULL OR p_default_width_mm <= 0 THEN
    RAISE EXCEPTION 'Default slab dimensions must be greater than 0';
  END IF;

  UPDATE public.slab_bundles
  SET
    is_serialized = true,
    updated_at = now()
  WHERE id = p_bundle_id;

  INSERT INTO public.slabs (
    tenant_id,
    slab_code,
    bundle_id,
    slab_index,
    net_length_mm,
    net_width_mm,
    thickness_mm,
    grade,
    current_stage,
    status
  )
  SELECT
    v_bundle.tenant_id,
    v_bundle.bundle_code || '-L' || LPAD(gs.i::text, 2, '0'),
    v_bundle.id,
    gs.i,
    p_default_length_mm,
    p_default_width_mm,
    v_bundle.thickness_mm,
    v_bundle.grade,
    v_bundle.current_stage,
    CASE
      WHEN v_bundle.status IN ('in_stock', 'in_process', 'reserved', 'consumed', 'shipped')
        THEN v_bundle.status
      ELSE 'in_stock'
    END
  FROM generate_series(1, v_bundle.slab_count) AS gs(i);

  RETURN v_bundle.slab_count;
END;
$$;

-- -----------------------------------------------------------------------------
-- 3. Trigger: public.sync_serialized_bundle() on public.slabs
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.sync_serialized_bundle()
RETURNS trigger
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public
AS $$
DECLARE
  v_bundle_id bigint;
  v_old_bundle_id bigint;
BEGIN
  v_bundle_id := CASE WHEN TG_OP = 'DELETE' THEN OLD.bundle_id ELSE NEW.bundle_id END;
  v_old_bundle_id := CASE WHEN TG_OP = 'UPDATE' THEN OLD.bundle_id ELSE NULL END;

  UPDATE public.slab_bundles sb
  SET
    slab_count = agg.good_count,
    area_m2 = agg.good_area_m2,
    updated_at = now()
  FROM (
    SELECT
      COUNT(*) FILTER (WHERE s.grade <> 'broken' AND s.status <> 'scrapped')::integer AS good_count,
      COALESCE(SUM(s.net_area_m2) FILTER (WHERE s.grade <> 'broken' AND s.status <> 'scrapped'), 0)::numeric AS good_area_m2
    FROM public.slabs s
    WHERE s.bundle_id = v_bundle_id
  ) agg
  WHERE sb.id = v_bundle_id
    AND sb.is_serialized = true;

  IF v_old_bundle_id IS NOT NULL AND v_old_bundle_id <> v_bundle_id THEN
    UPDATE public.slab_bundles sb
    SET
      slab_count = agg.good_count,
      area_m2 = agg.good_area_m2,
      updated_at = now()
    FROM (
      SELECT
        COUNT(*) FILTER (WHERE s.grade <> 'broken' AND s.status <> 'scrapped')::integer AS good_count,
        COALESCE(SUM(s.net_area_m2) FILTER (WHERE s.grade <> 'broken' AND s.status <> 'scrapped'), 0)::numeric AS good_area_m2
      FROM public.slabs s
      WHERE s.bundle_id = v_old_bundle_id
    ) agg
    WHERE sb.id = v_old_bundle_id
      AND sb.is_serialized = true;
  END IF;

  RETURN COALESCE(NEW, OLD);
END;
$$;

DROP TRIGGER IF EXISTS trg_sync_serialized_bundle ON public.slabs;
CREATE TRIGGER trg_sync_serialized_bundle
  AFTER INSERT OR UPDATE OR DELETE ON public.slabs
  FOR EACH ROW EXECUTE FUNCTION public.sync_serialized_bundle();

-- -----------------------------------------------------------------------------
-- 4. View: public.bundle_cost_kpis (security_invoker = true)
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
    sri.raw_block_id,
    src.run_total_cost,
    COALESCE(sri.output_area_m2, sri.input_area_m2, 1)::numeric AS weight_val,
    SUM(COALESCE(sri.output_area_m2, sri.input_area_m2, 1))
      OVER (PARTITION BY src.stage_run_id)::numeric AS total_run_weight
  FROM public.stage_run_inputs sri
  JOIN stage_run_costs src
    ON src.stage_run_id = sri.stage_run_id
   AND src.stage_type = 'quarry_prep'
  WHERE sri.raw_block_id IS NOT NULL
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
run_output_totals AS (
  SELECT
    sri.stage_run_id,
    SUM(COALESCE(sri.output_area_m2, 0))::numeric AS total_output_area_m2
  FROM public.stage_run_inputs sri
  GROUP BY sri.stage_run_id
),
bundle_stage_costs AS (
  SELECT
    COALESCE(sri.bundle_id, sl.bundle_id) AS bundle_id,
    SUM(
      CASE
        WHEN src.stage_type = 'sawing' AND src.legacy_operation_id IS NULL THEN
          src.run_total_cost * (
            COALESCE(sri.output_area_m2, 0) / NULLIF(rot.total_output_area_m2, 0)
          )
        ELSE 0
      END
    )::numeric AS stage_sawing_cost,
    SUM(
      CASE
        WHEN src.stage_type IN ('resin', 'polishing', 'cut_to_size') THEN
          src.run_total_cost * (
            COALESCE(sri.output_area_m2, 0) / NULLIF(rot.total_output_area_m2, 0)
          )
        ELSE 0
      END
    )::numeric AS downstream_cost,
    COALESCE(SUM(sri.broken_count), 0)::integer AS input_broken_count
  FROM public.stage_run_inputs sri
  JOIN stage_run_costs src
    ON src.stage_run_id = sri.stage_run_id
  JOIN run_output_totals rot
    ON rot.stage_run_id = sri.stage_run_id
  LEFT JOIN public.slabs sl
    ON sl.id = sri.slab_id
  WHERE COALESCE(sri.bundle_id, sl.bundle_id) IS NOT NULL
  GROUP BY COALESCE(sri.bundle_id, sl.bundle_id)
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

-- -----------------------------------------------------------------------------
-- 5. View: public.slab_cost_kpis (security_invoker = true)
-- -----------------------------------------------------------------------------
CREATE OR REPLACE VIEW public.slab_cost_kpis
WITH (security_invoker = true)
AS
SELECT
  s.id AS slab_id,
  s.tenant_id,
  s.slab_code,
  s.bundle_id,
  bck.bundle_code,
  s.slab_index,
  s.stone_id_col AS stone_id,
  bck.stone_name,
  s.net_length_mm,
  s.net_width_mm,
  s.thickness_mm,
  s.net_area_m2,
  s.grade,
  s.current_stage,
  s.status,
  CASE
    WHEN s.grade <> 'broken' AND s.status <> 'scrapped'
      THEN ROUND(COALESCE(bck.effective_cost_per_m2, 0) * s.net_area_m2, 2)
    ELSE 0::numeric
  END AS total_accumulated_cost,
  CASE
    WHEN s.grade <> 'broken' AND s.status <> 'scrapped'
      THEN ROUND(
        (COALESCE(bck.effective_cost_per_m2, 0) * s.net_area_m2)
        / NULLIF(s.net_area_m2, 0),
        2
      )
    ELSE NULL
  END AS effective_cost_per_m2
FROM (
  SELECT
    sl.*,
    sb.stone_id AS stone_id_col
  FROM public.slabs sl
  JOIN public.slab_bundles sb ON sb.id = sl.bundle_id
) s
JOIN public.bundle_cost_kpis bck
  ON bck.bundle_id = s.bundle_id;

-- -----------------------------------------------------------------------------
-- 6. Grants
-- -----------------------------------------------------------------------------
GRANT EXECUTE ON FUNCTION public.split_bundle(bigint, integer, text, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.serialize_bundle_to_slabs(bigint, numeric, numeric) TO authenticated;
GRANT SELECT ON public.bundle_cost_kpis TO authenticated;
GRANT SELECT ON public.slab_cost_kpis TO authenticated;
