-- =============================================================================
-- StonePlant OS — Migration 030: Multi-Stage Production & Hybrid Slab Schema
-- =============================================================================
-- Expands WireCut OS into StonePlant OS with full-plant value-chain tracking:
--   1. Extends public.machines with machine_type, stage_type, input_mode,
--      optional per-machine depreciation/labour overrides, and consumable_profile.
--   2. Extends public.raw_blocks with gross quarry dimensions and pre-sawing
--      landed cost fields (transport_cost, squaring_cost).
--   3. Extends public.slab_bundles with split lineage (parent_bundle_id),
--      current_stage, is_serialized flag, and expanded lifecycle statuses.
--   4. Creates public.slabs, public.stage_runs, public.stage_run_inputs, and
--      public.stage_consumptions with composite tenant-scoped keys, indexes,
--      strict tenant-isolated RLS policies, and record_audit_log() triggers.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 1. Extend public.machines (Multi-Stage Fleet Registry)
-- -----------------------------------------------------------------------------
ALTER TABLE public.machines
  ADD COLUMN IF NOT EXISTS machine_type text NOT NULL DEFAULT 'multi_wire'
    CHECK (machine_type IN (
      'multi_wire',
      'gang_saw',
      'mono_wire',
      'block_cutter',
      'resin_line',
      'polisher',
      'bush_hammer',
      'bridge_saw',
      'cnc_waterjet'
    )),
  ADD COLUMN IF NOT EXISTS stage_type text NOT NULL DEFAULT 'sawing'
    CHECK (stage_type IN (
      'quarry_prep',
      'sawing',
      'resin',
      'polishing',
      'cut_to_size'
    )),
  ADD COLUMN IF NOT EXISTS input_mode text NOT NULL DEFAULT 'plc_csv'
    CHECK (input_mode IN ('plc_csv', 'tablet_manual', 'hybrid')),
  ADD COLUMN IF NOT EXISTS depreciation_per_h numeric
    CHECK (depreciation_per_h IS NULL OR depreciation_per_h >= 0),
  ADD COLUMN IF NOT EXISTS labour_rate_per_h numeric
    CHECK (labour_rate_per_h IS NULL OR labour_rate_per_h >= 0),
  ADD COLUMN IF NOT EXISTS consumable_profile jsonb NOT NULL DEFAULT '{}'::jsonb;

CREATE INDEX IF NOT EXISTS idx_machines_tenant_stage_type
  ON public.machines (tenant_id, stage_type);

-- -----------------------------------------------------------------------------
-- 2. Extend public.raw_blocks (Gross Quarry Dimensions & Pre-Sawing Costs)
-- -----------------------------------------------------------------------------
ALTER TABLE public.raw_blocks
  ADD COLUMN IF NOT EXISTS gross_length_mm numeric
    CHECK (gross_length_mm IS NULL OR gross_length_mm > 0),
  ADD COLUMN IF NOT EXISTS gross_width_mm numeric
    CHECK (gross_width_mm IS NULL OR gross_width_mm > 0),
  ADD COLUMN IF NOT EXISTS gross_height_mm numeric
    CHECK (gross_height_mm IS NULL OR gross_height_mm > 0),
  ADD COLUMN IF NOT EXISTS transport_cost numeric NOT NULL DEFAULT 0
    CHECK (transport_cost >= 0),
  ADD COLUMN IF NOT EXISTS squaring_cost numeric NOT NULL DEFAULT 0
    CHECK (squaring_cost >= 0);

-- -----------------------------------------------------------------------------
-- 3. Extend public.slab_bundles (Lineage, Stage Tracking & Hybrid Serialization)
-- -----------------------------------------------------------------------------
ALTER TABLE public.slab_bundles
  ADD COLUMN IF NOT EXISTS parent_bundle_id bigint
    REFERENCES public.slab_bundles(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS current_stage text NOT NULL DEFAULT 'raw_sawn'
    CHECK (current_stage IN (
      'raw_sawn',
      'resining',
      'resined',
      'polishing',
      'polished',
      'cut_to_size',
      'ready',
      'shipped'
    )),
  ADD COLUMN IF NOT EXISTS is_serialized boolean NOT NULL DEFAULT false;

-- Replace legacy status CHECK constraint to include in_process & consumed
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
      AND rel.relname = 'slab_bundles'
      AND c.contype = 'c'
      AND pg_get_constraintdef(c.oid) ~* '\ystatus\y'
      AND pg_get_constraintdef(c.oid) !~* '\ycurrent_stage\y'
  LOOP
    EXECUTE format('ALTER TABLE public.slab_bundles DROP CONSTRAINT IF EXISTS %I;', v_con.conname);
  END LOOP;
END $$;

ALTER TABLE public.slab_bundles
  DROP CONSTRAINT IF EXISTS slab_bundles_status_check;

ALTER TABLE public.slab_bundles
  ADD CONSTRAINT slab_bundles_status_check
  CHECK (status IN ('in_stock', 'in_process', 'reserved', 'consumed', 'shipped'));

CREATE INDEX IF NOT EXISTS idx_slab_bundles_parent_bundle_id
  ON public.slab_bundles (parent_bundle_id)
  WHERE parent_bundle_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_slab_bundles_tenant_stage
  ON public.slab_bundles (tenant_id, current_stage);

-- -----------------------------------------------------------------------------
-- 4. Individual QR-Tracked Slabs (public.slabs)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.slabs (
  id bigserial PRIMARY KEY,
  tenant_id uuid NOT NULL DEFAULT public.current_tenant_id()
    REFERENCES public.tenants(id) ON DELETE CASCADE,
  slab_code text NOT NULL,
  bundle_id bigint NOT NULL
    REFERENCES public.slab_bundles(id) ON DELETE CASCADE,
  slab_index integer NOT NULL DEFAULT 1 CHECK (slab_index >= 1),
  net_length_mm numeric NOT NULL CHECK (net_length_mm > 0),
  net_width_mm numeric NOT NULL CHECK (net_width_mm > 0),
  thickness_mm numeric NOT NULL DEFAULT 20 CHECK (thickness_mm > 0),
  net_area_m2 numeric GENERATED ALWAYS AS (
    ROUND(((net_length_mm * net_width_mm) / 1000000.0)::numeric, 4)
  ) STORED,
  grade text NOT NULL DEFAULT 'A'
    CHECK (grade IN ('A', 'B', 'C', 'reject', 'broken')),
  current_stage text NOT NULL DEFAULT 'raw_sawn'
    CHECK (current_stage IN (
      'raw_sawn',
      'resining',
      'resined',
      'polishing',
      'polished',
      'cut_to_size',
      'ready',
      'shipped'
    )),
  defect_notes text,
  photo_url text,
  status text NOT NULL DEFAULT 'in_stock'
    CHECK (status IN ('in_stock', 'in_process', 'reserved', 'consumed', 'shipped', 'scrapped')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT slabs_tenant_slab_code_key UNIQUE (tenant_id, slab_code)
);

CREATE INDEX IF NOT EXISTS idx_slabs_tenant_id
  ON public.slabs (tenant_id);
CREATE INDEX IF NOT EXISTS idx_slabs_bundle_index
  ON public.slabs (bundle_id, slab_index);
CREATE INDEX IF NOT EXISTS idx_slabs_tenant_status_stage
  ON public.slabs (tenant_id, status, current_stage);

-- -----------------------------------------------------------------------------
-- 5. Unified Stage Runs (public.stage_runs)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.stage_runs (
  id bigserial PRIMARY KEY,
  tenant_id uuid NOT NULL DEFAULT public.current_tenant_id()
    REFERENCES public.tenants(id) ON DELETE CASCADE,
  run_code text NOT NULL,
  machine_code text NOT NULL,
  stage_type text NOT NULL
    CHECK (stage_type IN ('quarry_prep', 'sawing', 'resin', 'polishing', 'cut_to_size')),
  operator_id bigint
    REFERENCES public.operators(id) ON DELETE SET NULL,
  shift_id bigint
    REFERENCES public.work_shifts(id) ON DELETE SET NULL,
  started_at timestamptz NOT NULL DEFAULT now(),
  ended_at timestamptz,
  duration_hours numeric
    CHECK (duration_hours IS NULL OR duration_hours >= 0),
  meter_area_m2 numeric
    CHECK (meter_area_m2 IS NULL OR meter_area_m2 >= 0),
  power_kwh numeric
    CHECK (power_kwh IS NULL OR power_kwh >= 0),
  status text NOT NULL DEFAULT 'running'
    CHECK (status IN ('running', 'completed', 'paused', 'aborted')),
  source text NOT NULL DEFAULT 'tablet'
    CHECK (source IN ('tablet', 'plc_import')),
  legacy_operation_id bigint
    REFERENCES public.operations(id) ON DELETE SET NULL,
  notes text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT stage_runs_tenant_run_code_key UNIQUE (tenant_id, run_code),
  CONSTRAINT stage_runs_machine_fkey FOREIGN KEY (tenant_id, machine_code)
    REFERENCES public.machines(tenant_id, code)
    ON UPDATE CASCADE ON DELETE RESTRICT,
  CONSTRAINT stage_runs_ended_after_started CHECK (ended_at IS NULL OR ended_at >= started_at)
);

CREATE INDEX IF NOT EXISTS idx_stage_runs_tenant_started
  ON public.stage_runs (tenant_id, started_at DESC);
CREATE INDEX IF NOT EXISTS idx_stage_runs_tenant_machine_stage
  ON public.stage_runs (tenant_id, machine_code, stage_type);
CREATE INDEX IF NOT EXISTS idx_stage_runs_legacy_operation_id
  ON public.stage_runs (legacy_operation_id)
  WHERE legacy_operation_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_stage_runs_operator_id
  ON public.stage_runs (operator_id)
  WHERE operator_id IS NOT NULL;

-- -----------------------------------------------------------------------------
-- 6. Stage Run Inputs & Outputs (public.stage_run_inputs)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.stage_run_inputs (
  id bigserial PRIMARY KEY,
  tenant_id uuid NOT NULL DEFAULT public.current_tenant_id()
    REFERENCES public.tenants(id) ON DELETE CASCADE,
  stage_run_id bigint NOT NULL
    REFERENCES public.stage_runs(id) ON DELETE CASCADE,
  raw_block_id bigint
    REFERENCES public.raw_blocks(id) ON DELETE SET NULL,
  bundle_id bigint
    REFERENCES public.slab_bundles(id) ON DELETE SET NULL,
  slab_id bigint
    REFERENCES public.slabs(id) ON DELETE SET NULL,
  input_slabs_count integer
    CHECK (input_slabs_count IS NULL OR input_slabs_count >= 0),
  output_slabs_count integer
    CHECK (output_slabs_count IS NULL OR output_slabs_count >= 0),
  broken_count integer NOT NULL DEFAULT 0
    CHECK (broken_count >= 0),
  input_area_m2 numeric
    CHECK (input_area_m2 IS NULL OR input_area_m2 >= 0),
  output_area_m2 numeric
    CHECK (output_area_m2 IS NULL OR output_area_m2 >= 0),
  new_grade text
    CHECK (new_grade IS NULL OR new_grade IN ('A', 'B', 'C', 'reject', 'broken')),
  output_order_line_id bigint
    REFERENCES public.order_lines(id) ON DELETE SET NULL,
  delivered_area_m2 numeric
    CHECK (delivered_area_m2 IS NULL OR delivered_area_m2 >= 0),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_stage_run_inputs_tenant_id
  ON public.stage_run_inputs (tenant_id);
CREATE INDEX IF NOT EXISTS idx_stage_run_inputs_stage_run_id
  ON public.stage_run_inputs (stage_run_id);
CREATE INDEX IF NOT EXISTS idx_stage_run_inputs_raw_block_id
  ON public.stage_run_inputs (raw_block_id)
  WHERE raw_block_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_stage_run_inputs_bundle_id
  ON public.stage_run_inputs (bundle_id)
  WHERE bundle_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_stage_run_inputs_slab_id
  ON public.stage_run_inputs (slab_id)
  WHERE slab_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_stage_run_inputs_order_line_id
  ON public.stage_run_inputs (output_order_line_id)
  WHERE output_order_line_id IS NOT NULL;

-- -----------------------------------------------------------------------------
-- 7. Stage Consumptions (public.stage_consumptions)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.stage_consumptions (
  id bigserial PRIMARY KEY,
  tenant_id uuid NOT NULL DEFAULT public.current_tenant_id()
    REFERENCES public.tenants(id) ON DELETE CASCADE,
  stage_run_id bigint NOT NULL
    REFERENCES public.stage_runs(id) ON DELETE CASCADE,
  inventory_item_id bigint NOT NULL
    REFERENCES public.inventory_items(id) ON DELETE RESTRICT,
  qty_used numeric NOT NULL CHECK (qty_used >= 0),
  unit_cost_snapshot numeric NOT NULL DEFAULT 0 CHECK (unit_cost_snapshot >= 0),
  notes text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_stage_consumptions_tenant_id
  ON public.stage_consumptions (tenant_id);
CREATE INDEX IF NOT EXISTS idx_stage_consumptions_stage_run_id
  ON public.stage_consumptions (stage_run_id);
CREATE INDEX IF NOT EXISTS idx_stage_consumptions_inventory_item_id
  ON public.stage_consumptions (inventory_item_id);

-- -----------------------------------------------------------------------------
-- 8. Grants, Tenant-Isolated RLS Policies & Audit Triggers
-- -----------------------------------------------------------------------------
GRANT SELECT, INSERT, UPDATE, DELETE ON
  public.slabs,
  public.stage_runs,
  public.stage_run_inputs,
  public.stage_consumptions
TO authenticated;

GRANT USAGE, SELECT ON SEQUENCE
  public.slabs_id_seq,
  public.stage_runs_id_seq,
  public.stage_run_inputs_id_seq,
  public.stage_consumptions_id_seq
TO authenticated;

-- slabs RLS
ALTER TABLE public.slabs ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "slabs_tenant_select" ON public.slabs;
CREATE POLICY "slabs_tenant_select" ON public.slabs
  FOR SELECT TO authenticated
  USING (
    tenant_id = (SELECT public.current_tenant_id())
    AND public.get_my_tenant_role(tenant_id) IS NOT NULL
  );

DROP POLICY IF EXISTS "slabs_tenant_insert" ON public.slabs;
CREATE POLICY "slabs_tenant_insert" ON public.slabs
  FOR INSERT TO authenticated
  WITH CHECK (
    tenant_id = (SELECT public.current_tenant_id())
    AND public.get_my_tenant_role(tenant_id) IN ('admin', 'supervisor', 'operator')
  );

DROP POLICY IF EXISTS "slabs_tenant_update" ON public.slabs;
CREATE POLICY "slabs_tenant_update" ON public.slabs
  FOR UPDATE TO authenticated
  USING (
    tenant_id = (SELECT public.current_tenant_id())
    AND public.get_my_tenant_role(tenant_id) IN ('admin', 'supervisor', 'operator')
  )
  WITH CHECK (
    tenant_id = (SELECT public.current_tenant_id())
    AND public.get_my_tenant_role(tenant_id) IN ('admin', 'supervisor', 'operator')
  );

DROP POLICY IF EXISTS "slabs_tenant_delete" ON public.slabs;
CREATE POLICY "slabs_tenant_delete" ON public.slabs
  FOR DELETE TO authenticated
  USING (
    tenant_id = (SELECT public.current_tenant_id())
    AND public.get_my_tenant_role(tenant_id) IN ('admin', 'supervisor')
  );

-- stage_runs RLS
ALTER TABLE public.stage_runs ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "stage_runs_tenant_select" ON public.stage_runs;
CREATE POLICY "stage_runs_tenant_select" ON public.stage_runs
  FOR SELECT TO authenticated
  USING (
    tenant_id = (SELECT public.current_tenant_id())
    AND public.get_my_tenant_role(tenant_id) IS NOT NULL
  );

DROP POLICY IF EXISTS "stage_runs_tenant_insert" ON public.stage_runs;
CREATE POLICY "stage_runs_tenant_insert" ON public.stage_runs
  FOR INSERT TO authenticated
  WITH CHECK (
    tenant_id = (SELECT public.current_tenant_id())
    AND public.get_my_tenant_role(tenant_id) IN ('admin', 'supervisor', 'operator')
  );

DROP POLICY IF EXISTS "stage_runs_tenant_update" ON public.stage_runs;
CREATE POLICY "stage_runs_tenant_update" ON public.stage_runs
  FOR UPDATE TO authenticated
  USING (
    tenant_id = (SELECT public.current_tenant_id())
    AND public.get_my_tenant_role(tenant_id) IN ('admin', 'supervisor', 'operator')
  )
  WITH CHECK (
    tenant_id = (SELECT public.current_tenant_id())
    AND public.get_my_tenant_role(tenant_id) IN ('admin', 'supervisor', 'operator')
  );

DROP POLICY IF EXISTS "stage_runs_tenant_delete" ON public.stage_runs;
CREATE POLICY "stage_runs_tenant_delete" ON public.stage_runs
  FOR DELETE TO authenticated
  USING (
    tenant_id = (SELECT public.current_tenant_id())
    AND public.get_my_tenant_role(tenant_id) IN ('admin', 'supervisor')
  );

-- stage_run_inputs RLS
ALTER TABLE public.stage_run_inputs ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "stage_run_inputs_tenant_select" ON public.stage_run_inputs;
CREATE POLICY "stage_run_inputs_tenant_select" ON public.stage_run_inputs
  FOR SELECT TO authenticated
  USING (
    tenant_id = (SELECT public.current_tenant_id())
    AND public.get_my_tenant_role(tenant_id) IS NOT NULL
  );

DROP POLICY IF EXISTS "stage_run_inputs_tenant_insert" ON public.stage_run_inputs;
CREATE POLICY "stage_run_inputs_tenant_insert" ON public.stage_run_inputs
  FOR INSERT TO authenticated
  WITH CHECK (
    tenant_id = (SELECT public.current_tenant_id())
    AND public.get_my_tenant_role(tenant_id) IN ('admin', 'supervisor', 'operator')
  );

DROP POLICY IF EXISTS "stage_run_inputs_tenant_update" ON public.stage_run_inputs;
CREATE POLICY "stage_run_inputs_tenant_update" ON public.stage_run_inputs
  FOR UPDATE TO authenticated
  USING (
    tenant_id = (SELECT public.current_tenant_id())
    AND public.get_my_tenant_role(tenant_id) IN ('admin', 'supervisor', 'operator')
  )
  WITH CHECK (
    tenant_id = (SELECT public.current_tenant_id())
    AND public.get_my_tenant_role(tenant_id) IN ('admin', 'supervisor', 'operator')
  );

DROP POLICY IF EXISTS "stage_run_inputs_tenant_delete" ON public.stage_run_inputs;
CREATE POLICY "stage_run_inputs_tenant_delete" ON public.stage_run_inputs
  FOR DELETE TO authenticated
  USING (
    tenant_id = (SELECT public.current_tenant_id())
    AND public.get_my_tenant_role(tenant_id) IN ('admin', 'supervisor')
  );

-- stage_consumptions RLS
ALTER TABLE public.stage_consumptions ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "stage_consumptions_tenant_select" ON public.stage_consumptions;
CREATE POLICY "stage_consumptions_tenant_select" ON public.stage_consumptions
  FOR SELECT TO authenticated
  USING (
    tenant_id = (SELECT public.current_tenant_id())
    AND public.get_my_tenant_role(tenant_id) IS NOT NULL
  );

DROP POLICY IF EXISTS "stage_consumptions_tenant_insert" ON public.stage_consumptions;
CREATE POLICY "stage_consumptions_tenant_insert" ON public.stage_consumptions
  FOR INSERT TO authenticated
  WITH CHECK (
    tenant_id = (SELECT public.current_tenant_id())
    AND public.get_my_tenant_role(tenant_id) IN ('admin', 'supervisor', 'operator')
  );

DROP POLICY IF EXISTS "stage_consumptions_tenant_update" ON public.stage_consumptions;
CREATE POLICY "stage_consumptions_tenant_update" ON public.stage_consumptions
  FOR UPDATE TO authenticated
  USING (
    tenant_id = (SELECT public.current_tenant_id())
    AND public.get_my_tenant_role(tenant_id) IN ('admin', 'supervisor', 'operator')
  )
  WITH CHECK (
    tenant_id = (SELECT public.current_tenant_id())
    AND public.get_my_tenant_role(tenant_id) IN ('admin', 'supervisor', 'operator')
  );

DROP POLICY IF EXISTS "stage_consumptions_tenant_delete" ON public.stage_consumptions;
CREATE POLICY "stage_consumptions_tenant_delete" ON public.stage_consumptions
  FOR DELETE TO authenticated
  USING (
    tenant_id = (SELECT public.current_tenant_id())
    AND public.get_my_tenant_role(tenant_id) IN ('admin', 'supervisor')
  );

-- Audit log triggers on all 4 new tables
DROP TRIGGER IF EXISTS trg_audit_slabs ON public.slabs;
CREATE TRIGGER trg_audit_slabs
  AFTER INSERT OR UPDATE OR DELETE ON public.slabs
  FOR EACH ROW EXECUTE FUNCTION public.record_audit_log();

DROP TRIGGER IF EXISTS trg_audit_stage_runs ON public.stage_runs;
CREATE TRIGGER trg_audit_stage_runs
  AFTER INSERT OR UPDATE OR DELETE ON public.stage_runs
  FOR EACH ROW EXECUTE FUNCTION public.record_audit_log();

DROP TRIGGER IF EXISTS trg_audit_stage_run_inputs ON public.stage_run_inputs;
CREATE TRIGGER trg_audit_stage_run_inputs
  AFTER INSERT OR UPDATE OR DELETE ON public.stage_run_inputs
  FOR EACH ROW EXECUTE FUNCTION public.record_audit_log();

DROP TRIGGER IF EXISTS trg_audit_stage_consumptions ON public.stage_consumptions;
CREATE TRIGGER trg_audit_stage_consumptions
  AFTER INSERT OR UPDATE OR DELETE ON public.stage_consumptions
  FOR EACH ROW EXECUTE FUNCTION public.record_audit_log();
