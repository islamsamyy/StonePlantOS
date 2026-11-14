-- =============================================================================
-- WireCut OS — Migration 004: Security & Performance Advisor Hardening
-- 1. Revoke anon/public EXECUTE on SECURITY DEFINER trigger & RPC functions
-- 2. Split FOR ALL RLS policies into explicit INSERT / UPDATE / DELETE policies
--    so SELECT queries evaluate only a single permissive policy per table
-- =============================================================================

-- 1. Lock down SECURITY DEFINER functions from anon & public
REVOKE ALL ON FUNCTION public.get_my_role() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_my_role() TO authenticated, service_role;

REVOKE ALL ON FUNCTION public.handle_new_user() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.record_audit_log() FROM PUBLIC, anon, authenticated;

REVOKE ALL ON FUNCTION public.import_log_payload(jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.import_log_payload(jsonb) TO authenticated, service_role;

-- 2. Replace FOR ALL policies with explicit INSERT / UPDATE / DELETE policies
DO $$
DECLARE
  t text;
  ingest_tables text[] := ARRAY[
    'upload_batches', 'operations', 'operation_details', 'operation_wire',
    'operation_stones', 'operation_steps', 'machine_jobs', 'telemetry'
  ];
  sup_tables text[] := ARRAY[
    'stones', 'wires', 'machine_alert_rules', 'inventory_locations',
    'inventory_items', 'inventory_movements', 'roller_grooves',
    'maintenance_tasks', 'quality_records'
  ];
  op_sup_tables text[] := ARRAY['downtime_reasons', 'work_orders'];
  fin_tables text[] := ARRAY[
    'cost_inputs', 'customers', 'orders', 'order_lines', 'order_allocations'
  ];
BEGIN
  -- Ingestion tables (admin, supervisor, operator)
  FOREACH t IN ARRAY ingest_tables LOOP
    EXECUTE format('DROP POLICY IF EXISTS %I ON public.%I;', t || '_write_ingest', t);
    EXECUTE format('DROP POLICY IF EXISTS %I ON public.%I;', t || '_insert_ingest', t);
    EXECUTE format('DROP POLICY IF EXISTS %I ON public.%I;', t || '_update_ingest', t);
    EXECUTE format('DROP POLICY IF EXISTS %I ON public.%I;', t || '_delete_ingest', t);

    EXECUTE format(
      'CREATE POLICY %I ON public.%I FOR INSERT TO authenticated WITH CHECK ((SELECT public.get_my_role()) IN (''admin'', ''supervisor'', ''operator''));',
      t || '_insert_ingest', t
    );
    EXECUTE format(
      'CREATE POLICY %I ON public.%I FOR UPDATE TO authenticated USING ((SELECT public.get_my_role()) IN (''admin'', ''supervisor'', ''operator'')) WITH CHECK ((SELECT public.get_my_role()) IN (''admin'', ''supervisor'', ''operator''));',
      t || '_update_ingest', t
    );
    EXECUTE format(
      'CREATE POLICY %I ON public.%I FOR DELETE TO authenticated USING ((SELECT public.get_my_role()) IN (''admin'', ''supervisor'', ''operator''));',
      t || '_delete_ingest', t
    );
  END LOOP;

  -- Supervisor/Admin tables
  FOREACH t IN ARRAY sup_tables LOOP
    EXECUTE format('DROP POLICY IF EXISTS %I ON public.%I;', t || '_write_sup', t);
    EXECUTE format('DROP POLICY IF EXISTS %I ON public.%I;', t || '_insert_sup', t);
    EXECUTE format('DROP POLICY IF EXISTS %I ON public.%I;', t || '_update_sup', t);
    EXECUTE format('DROP POLICY IF EXISTS %I ON public.%I;', t || '_delete_sup', t);

    EXECUTE format(
      'CREATE POLICY %I ON public.%I FOR INSERT TO authenticated WITH CHECK ((SELECT public.get_my_role()) IN (''admin'', ''supervisor''));',
      t || '_insert_sup', t
    );
    EXECUTE format(
      'CREATE POLICY %I ON public.%I FOR UPDATE TO authenticated USING ((SELECT public.get_my_role()) IN (''admin'', ''supervisor'')) WITH CHECK ((SELECT public.get_my_role()) IN (''admin'', ''supervisor''));',
      t || '_update_sup', t
    );
    EXECUTE format(
      'CREATE POLICY %I ON public.%I FOR DELETE TO authenticated USING ((SELECT public.get_my_role()) IN (''admin'', ''supervisor''));',
      t || '_delete_sup', t
    );
  END LOOP;

  -- Operator/Supervisor/Admin tables
  FOREACH t IN ARRAY op_sup_tables LOOP
    EXECUTE format('DROP POLICY IF EXISTS %I ON public.%I;', t || '_write_opsup', t);
    EXECUTE format('DROP POLICY IF EXISTS %I ON public.%I;', t || '_insert_opsup', t);
    EXECUTE format('DROP POLICY IF EXISTS %I ON public.%I;', t || '_update_opsup', t);
    EXECUTE format('DROP POLICY IF EXISTS %I ON public.%I;', t || '_delete_opsup', t);

    EXECUTE format(
      'CREATE POLICY %I ON public.%I FOR INSERT TO authenticated WITH CHECK ((SELECT public.get_my_role()) IN (''admin'', ''supervisor'', ''operator''));',
      t || '_insert_opsup', t
    );
    EXECUTE format(
      'CREATE POLICY %I ON public.%I FOR UPDATE TO authenticated USING ((SELECT public.get_my_role()) IN (''admin'', ''supervisor'', ''operator'')) WITH CHECK ((SELECT public.get_my_role()) IN (''admin'', ''supervisor'', ''operator''));',
      t || '_update_opsup', t
    );
    EXECUTE format(
      'CREATE POLICY %I ON public.%I FOR DELETE TO authenticated USING ((SELECT public.get_my_role()) IN (''admin'', ''supervisor'', ''operator''));',
      t || '_delete_opsup', t
    );
  END LOOP;

  -- Financial/Sales tables (admin, accountant, supervisor)
  FOREACH t IN ARRAY fin_tables LOOP
    EXECUTE format('DROP POLICY IF EXISTS %I ON public.%I;', t || '_write_fin', t);
    EXECUTE format('DROP POLICY IF EXISTS %I ON public.%I;', t || '_insert_fin', t);
    EXECUTE format('DROP POLICY IF EXISTS %I ON public.%I;', t || '_update_fin', t);
    EXECUTE format('DROP POLICY IF EXISTS %I ON public.%I;', t || '_delete_fin', t);

    EXECUTE format(
      'CREATE POLICY %I ON public.%I FOR INSERT TO authenticated WITH CHECK ((SELECT public.get_my_role()) IN (''admin'', ''accountant'', ''supervisor''));',
      t || '_insert_fin', t
    );
    EXECUTE format(
      'CREATE POLICY %I ON public.%I FOR UPDATE TO authenticated USING ((SELECT public.get_my_role()) IN (''admin'', ''accountant'', ''supervisor'')) WITH CHECK ((SELECT public.get_my_role()) IN (''admin'', ''accountant'', ''supervisor''));',
      t || '_update_fin', t
    );
    EXECUTE format(
      'CREATE POLICY %I ON public.%I FOR DELETE TO authenticated USING ((SELECT public.get_my_role()) IN (''admin'', ''accountant'', ''supervisor''));',
      t || '_delete_fin', t
    );
  END LOOP;
END $$;

-- Add missing FK indexes flagged by performance advisor
CREATE INDEX IF NOT EXISTS idx_operations_batch_id ON public.operations (batch_id);
CREATE INDEX IF NOT EXISTS idx_data_checks_batch_id ON public.data_checks (batch_id);
CREATE INDEX IF NOT EXISTS idx_inventory_items_location_id ON public.inventory_items (location_id);
CREATE INDEX IF NOT EXISTS idx_inventory_items_wire_serial ON public.inventory_items (wire_serial);
CREATE INDEX IF NOT EXISTS idx_work_orders_task_id ON public.work_orders (task_id);
CREATE INDEX IF NOT EXISTS idx_work_orders_operation_id ON public.work_orders (operation_id);
CREATE INDEX IF NOT EXISTS idx_orders_customer_id ON public.orders (customer_id);
CREATE INDEX IF NOT EXISTS idx_order_lines_order_id ON public.order_lines (order_id);
CREATE INDEX IF NOT EXISTS idx_order_lines_stone_id ON public.order_lines (stone_id);
CREATE INDEX IF NOT EXISTS idx_order_allocations_line_id ON public.order_allocations (order_line_id);
CREATE INDEX IF NOT EXISTS idx_order_allocations_op_id ON public.order_allocations (operation_id);
CREATE INDEX IF NOT EXISTS idx_quality_records_op_id ON public.quality_records (operation_id);

