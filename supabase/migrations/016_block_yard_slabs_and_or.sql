-- =============================================================================
-- WireCut OS — Migration 016: Block Yard, Finished Slab Stock, Material Cost & OR Runs
-- =============================================================================
-- Closes Roadmap v2 structural gaps G1–G3 and adds audit persistence for
-- Operations Research optimization runs:
--   1. public.raw_blocks       (incoming raw marble block yard + purchase cost)
--   2. public.slab_bundles     (finished slab bundles by thickness, grade & stock)
--   3. public.or_runs          (saved Operations Research optimization runs)
--   4. Additive columns:
--        - operation_stones.raw_block_id
--        - orders.fulfilled_at
--        - inventory_items.lead_time_days
--        - cost_inputs.block_cost_per_m3
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 1. Raw Block Yard Inventory (`public.raw_blocks`)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.raw_blocks (
  id bigserial PRIMARY KEY,
  block_code text NOT NULL UNIQUE,
  stone_id bigint REFERENCES public.stones(id) ON DELETE SET NULL,
  stone_name text NOT NULL,
  quarry text,
  supplier text,
  length_mm numeric NOT NULL CHECK (length_mm > 0),
  width_mm numeric NOT NULL CHECK (width_mm > 0),
  height_mm numeric NOT NULL CHECK (height_mm > 0),
  volume_m3 numeric GENERATED ALWAYS AS (
    ROUND(((length_mm * width_mm * height_mm) / 1000000000.0)::numeric, 4)
  ) STORED,
  weight_tons numeric,
  purchase_cost numeric NOT NULL DEFAULT 0 CHECK (purchase_cost >= 0),
  location text,
  status text NOT NULL DEFAULT 'in_yard'
    CHECK (status IN ('in_yard', 'on_saw', 'consumed', 'sold')),
  received_at timestamp without time zone NOT NULL DEFAULT now(),
  notes text,
  created_at timestamp without time zone NOT NULL DEFAULT now(),
  updated_at timestamp without time zone NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_raw_blocks_status ON public.raw_blocks (status);
CREATE INDEX IF NOT EXISTS idx_raw_blocks_stone_id ON public.raw_blocks (stone_id);

ALTER TABLE public.raw_blocks ENABLE ROW LEVEL SECURITY;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.raw_blocks TO authenticated;
GRANT USAGE, SELECT ON SEQUENCE public.raw_blocks_id_seq TO authenticated;

DROP POLICY IF EXISTS "raw_blocks_select_auth" ON public.raw_blocks;
CREATE POLICY "raw_blocks_select_auth" ON public.raw_blocks
  FOR SELECT TO authenticated
  USING ((SELECT public.get_my_role()) IS NOT NULL);

DROP POLICY IF EXISTS "raw_blocks_write_opsup" ON public.raw_blocks;
CREATE POLICY "raw_blocks_write_opsup" ON public.raw_blocks
  FOR ALL TO authenticated
  USING ((SELECT public.get_my_role()) IN ('admin', 'supervisor', 'accountant'))
  WITH CHECK ((SELECT public.get_my_role()) IN ('admin', 'supervisor', 'accountant'));

DROP TRIGGER IF EXISTS trg_audit_raw_blocks ON public.raw_blocks;
CREATE TRIGGER trg_audit_raw_blocks
  AFTER INSERT OR UPDATE OR DELETE ON public.raw_blocks
  FOR EACH ROW EXECUTE FUNCTION public.record_audit_log();

-- -----------------------------------------------------------------------------
-- 2. Finished Slab Bundles Stock (`public.slab_bundles`)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.slab_bundles (
  id bigserial PRIMARY KEY,
  bundle_code text NOT NULL UNIQUE,
  operation_id bigint REFERENCES public.operations(id) ON DELETE SET NULL,
  raw_block_id bigint REFERENCES public.raw_blocks(id) ON DELETE SET NULL,
  stone_id bigint REFERENCES public.stones(id) ON DELETE SET NULL,
  stone_name text NOT NULL,
  thickness_mm integer NOT NULL DEFAULT 20 CHECK (thickness_mm > 0),
  grade text NOT NULL DEFAULT 'A' CHECK (grade IN ('A', 'B', 'C', 'reject')),
  slab_count integer NOT NULL DEFAULT 0 CHECK (slab_count >= 0),
  area_m2 numeric NOT NULL DEFAULT 0 CHECK (area_m2 >= 0),
  location text,
  status text NOT NULL DEFAULT 'in_stock'
    CHECK (status IN ('in_stock', 'reserved', 'shipped')),
  produced_at timestamp without time zone NOT NULL DEFAULT now(),
  notes text,
  created_at timestamp without time zone NOT NULL DEFAULT now(),
  updated_at timestamp without time zone NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_slab_bundles_status ON public.slab_bundles (status);
CREATE INDEX IF NOT EXISTS idx_slab_bundles_operation_id ON public.slab_bundles (operation_id);
CREATE INDEX IF NOT EXISTS idx_slab_bundles_stone_id ON public.slab_bundles (stone_id);

ALTER TABLE public.slab_bundles ENABLE ROW LEVEL SECURITY;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.slab_bundles TO authenticated;
GRANT USAGE, SELECT ON SEQUENCE public.slab_bundles_id_seq TO authenticated;

DROP POLICY IF EXISTS "slab_bundles_select_auth" ON public.slab_bundles;
CREATE POLICY "slab_bundles_select_auth" ON public.slab_bundles
  FOR SELECT TO authenticated
  USING ((SELECT public.get_my_role()) IS NOT NULL);

DROP POLICY IF EXISTS "slab_bundles_write_opsup" ON public.slab_bundles;
CREATE POLICY "slab_bundles_write_opsup" ON public.slab_bundles
  FOR ALL TO authenticated
  USING ((SELECT public.get_my_role()) IN ('admin', 'supervisor', 'operator', 'accountant'))
  WITH CHECK ((SELECT public.get_my_role()) IN ('admin', 'supervisor', 'operator', 'accountant'));

DROP TRIGGER IF EXISTS trg_audit_slab_bundles ON public.slab_bundles;
CREATE TRIGGER trg_audit_slab_bundles
  AFTER INSERT OR UPDATE OR DELETE ON public.slab_bundles
  FOR EACH ROW EXECUTE FUNCTION public.record_audit_log();

-- -----------------------------------------------------------------------------
-- 3. Additive Columns on Existing ERP Tables
-- -----------------------------------------------------------------------------
ALTER TABLE public.operation_stones
  ADD COLUMN IF NOT EXISTS raw_block_id bigint REFERENCES public.raw_blocks(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_operation_stones_raw_block_id
  ON public.operation_stones (raw_block_id);

ALTER TABLE public.orders
  ADD COLUMN IF NOT EXISTS fulfilled_at timestamp without time zone;

ALTER TABLE public.inventory_items
  ADD COLUMN IF NOT EXISTS lead_time_days integer NOT NULL DEFAULT 7 CHECK (lead_time_days >= 1);

ALTER TABLE public.cost_inputs
  ADD COLUMN IF NOT EXISTS block_cost_per_m3 numeric NOT NULL DEFAULT 0 CHECK (block_cost_per_m3 >= 0);

-- -----------------------------------------------------------------------------
-- 4. Operations Research Run History (`public.or_runs`)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.or_runs (
  id bigserial PRIMARY KEY,
  module_key text NOT NULL,
  inputs_json jsonb NOT NULL DEFAULT '{}'::jsonb,
  outputs_json jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at timestamp without time zone NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_or_runs_module_created
  ON public.or_runs (module_key, created_at DESC);

ALTER TABLE public.or_runs ENABLE ROW LEVEL SECURITY;
GRANT SELECT, INSERT, DELETE ON public.or_runs TO authenticated;
GRANT USAGE, SELECT ON SEQUENCE public.or_runs_id_seq TO authenticated;

DROP POLICY IF EXISTS "or_runs_select_auth" ON public.or_runs;
CREATE POLICY "or_runs_select_auth" ON public.or_runs
  FOR SELECT TO authenticated
  USING ((SELECT public.get_my_role()) IS NOT NULL);

DROP POLICY IF EXISTS "or_runs_insert_auth" ON public.or_runs;
CREATE POLICY "or_runs_insert_auth" ON public.or_runs
  FOR INSERT TO authenticated
  WITH CHECK ((SELECT public.get_my_role()) IN ('admin', 'supervisor', 'accountant'));
