-- =============================================================================
-- WireCut OS — Migration 029: Scope Natural Keys by tenant_id & Ingest Key
-- =============================================================================
-- 1. Replaces global UNIQUE constraints on natural keys (codes, serials, SKUs,
--    stone names, operator names, order numbers, alert metric keys, etc.)
--    with tenant-scoped UNIQUE (tenant_id, ...) constraints so different
--    factories never collide.
-- 2. Adds optional per-tenant ingest_api_key on public.tenants for isolated
--    saw telemetry ingestion.
-- =============================================================================

ALTER TABLE public.tenants
  ADD COLUMN IF NOT EXISTS ingest_api_key text UNIQUE;

-- Scope natural-key UNIQUE constraints by tenant_id
ALTER TABLE public.customers DROP CONSTRAINT IF EXISTS customers_code_key;
ALTER TABLE public.customers ADD CONSTRAINT customers_tenant_code_key UNIQUE (tenant_id, code);

ALTER TABLE public.inventory_items DROP CONSTRAINT IF EXISTS inventory_items_sku_key;
ALTER TABLE public.inventory_items ADD CONSTRAINT inventory_items_tenant_sku_key UNIQUE (tenant_id, sku);

ALTER TABLE public.inventory_locations DROP CONSTRAINT IF EXISTS inventory_locations_code_key;
ALTER TABLE public.inventory_locations ADD CONSTRAINT inventory_locations_tenant_code_key UNIQUE (tenant_id, code);

ALTER TABLE public.machine_alert_rules DROP CONSTRAINT IF EXISTS machine_alert_rules_metric_key_key;
ALTER TABLE public.machine_alert_rules ADD CONSTRAINT machine_alert_rules_tenant_metric_key UNIQUE (tenant_id, metric_key);

ALTER TABLE public.maintenance_tasks DROP CONSTRAINT IF EXISTS maintenance_tasks_code_key;
ALTER TABLE public.maintenance_tasks ADD CONSTRAINT maintenance_tasks_tenant_code_key UNIQUE (tenant_id, code);

ALTER TABLE public.operators DROP CONSTRAINT IF EXISTS operators_name_key;
ALTER TABLE public.operators ADD CONSTRAINT operators_tenant_name_key UNIQUE (tenant_id, name);

ALTER TABLE public.orders DROP CONSTRAINT IF EXISTS orders_order_number_key;
ALTER TABLE public.orders ADD CONSTRAINT orders_tenant_order_number_key UNIQUE (tenant_id, order_number);

ALTER TABLE public.raw_blocks DROP CONSTRAINT IF EXISTS raw_blocks_block_code_key;
ALTER TABLE public.raw_blocks ADD CONSTRAINT raw_blocks_tenant_block_code_key UNIQUE (tenant_id, block_code);

ALTER TABLE public.roller_drums DROP CONSTRAINT IF EXISTS roller_drums_serial_key;
ALTER TABLE public.roller_drums ADD CONSTRAINT roller_drums_tenant_serial_key UNIQUE (tenant_id, serial);

ALTER TABLE public.slab_bundles DROP CONSTRAINT IF EXISTS slab_bundles_bundle_code_key;
ALTER TABLE public.slab_bundles ADD CONSTRAINT slab_bundles_tenant_bundle_code_key UNIQUE (tenant_id, bundle_code);

ALTER TABLE public.stones DROP CONSTRAINT IF EXISTS stones_name_key;
ALTER TABLE public.stones ADD CONSTRAINT stones_tenant_name_key UNIQUE (tenant_id, name);

ALTER TABLE public.inventory_items DROP CONSTRAINT IF EXISTS inventory_items_wire_serial_fkey;
ALTER TABLE public.wires DROP CONSTRAINT IF EXISTS wires_serial_key;
ALTER TABLE public.wires ADD CONSTRAINT wires_tenant_serial_key UNIQUE (tenant_id, serial);
ALTER TABLE public.inventory_items
  ADD CONSTRAINT inventory_items_wire_serial_fkey
  FOREIGN KEY (tenant_id, wire_serial)
  REFERENCES public.wires(tenant_id, serial)
  ON UPDATE CASCADE ON DELETE SET NULL (wire_serial);

ALTER TABLE public.work_orders DROP CONSTRAINT IF EXISTS work_orders_wo_number_key;
ALTER TABLE public.work_orders ADD CONSTRAINT work_orders_tenant_wo_number_key UNIQUE (tenant_id, wo_number);

ALTER TABLE public.operators DROP CONSTRAINT IF EXISTS operators_default_shift_code_fkey;
ALTER TABLE public.operation_operator_shifts DROP CONSTRAINT IF EXISTS operation_operator_shifts_shift_code_fkey;
ALTER TABLE public.work_shifts DROP CONSTRAINT IF EXISTS work_shifts_code_key;
ALTER TABLE public.work_shifts ADD CONSTRAINT work_shifts_tenant_code_key UNIQUE (tenant_id, code);
ALTER TABLE public.operators
  ADD CONSTRAINT operators_default_shift_code_fkey
  FOREIGN KEY (tenant_id, default_shift_code)
  REFERENCES public.work_shifts(tenant_id, code)
  ON UPDATE CASCADE ON DELETE SET NULL (default_shift_code);
ALTER TABLE public.operation_operator_shifts
  ADD CONSTRAINT operation_operator_shifts_shift_code_fkey
  FOREIGN KEY (tenant_id, shift_code)
  REFERENCES public.work_shifts(tenant_id, code)
  ON UPDATE CASCADE ON DELETE RESTRICT;
