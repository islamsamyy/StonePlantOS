-- =============================================================================
-- WireCut OS — Migration 003: Production Profiles, RLS, Audit, Storage,
-- Complete KPI Views, Atomic Import RPC, ERP Modules & Master Seeds
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 1. Profiles & Role Helper Functions
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.profiles (
  id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  email text NOT NULL,
  full_name text,
  role text NOT NULL DEFAULT 'viewer' CHECK (role IN ('admin', 'supervisor', 'operator', 'accountant', 'viewer')),
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamp without time zone NOT NULL DEFAULT now(),
  updated_at timestamp without time zone NOT NULL DEFAULT now()
);

ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
GRANT SELECT, INSERT, UPDATE ON public.profiles TO authenticated;

-- Helper function to retrieve current user's active role
CREATE OR REPLACE FUNCTION public.get_my_role()
RETURNS text
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT role FROM public.profiles
  WHERE id = (SELECT auth.uid()) AND is_active = true
  LIMIT 1;
$$;

REVOKE ALL ON FUNCTION public.get_my_role() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_my_role() TO authenticated;

-- Trigger on auth.users to automatically create profile; first user becomes admin
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_count integer;
  v_role text;
BEGIN
  SELECT count(*) INTO v_count FROM public.profiles;
  IF v_count = 0 THEN
    v_role := 'admin';
  ELSE
    v_role := COALESCE(
      NULLIF(NEW.raw_app_meta_data->>'role', ''),
      'viewer'
    );
    IF v_role NOT IN ('admin', 'supervisor', 'operator', 'accountant', 'viewer') THEN
      v_role := 'viewer';
    END IF;
  END IF;

  INSERT INTO public.profiles (id, email, full_name, role, is_active)
  VALUES (
    NEW.id,
    COALESCE(NEW.email, 'unknown@wirecut.local'),
    COALESCE(NEW.raw_user_meta_data->>'full_name', split_part(COALESCE(NEW.email, 'User'), '@', 1)),
    v_role,
    true
  )
  ON CONFLICT (id) DO NOTHING;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- Backfill any existing auth.users into profiles
INSERT INTO public.profiles (id, email, full_name, role, is_active)
SELECT
  u.id,
  COALESCE(u.email, 'user@wirecut.local'),
  COALESCE(u.raw_user_meta_data->>'full_name', split_part(COALESCE(u.email, 'Admin'), '@', 1)),
  CASE WHEN ROW_NUMBER() OVER (ORDER BY u.created_at) = 1 THEN 'admin' ELSE 'viewer' END,
  true
FROM auth.users u
ON CONFLICT (id) DO NOTHING;

-- -----------------------------------------------------------------------------
-- 2. ERP Phase 2 Tables & Downtime Reason Extensions
-- -----------------------------------------------------------------------------

-- Downtime annotations (editable reasons per gap before an operation)
CREATE TABLE IF NOT EXISTS public.downtime_reasons (
  operation_id bigint PRIMARY KEY REFERENCES public.operations(id) ON DELETE CASCADE,
  category text NOT NULL DEFAULT 'Unclassified' CHECK (
    category IN ('Block Loading', 'Wire Dressing / Splice', 'Roller Groove Change', 'Preventive Maintenance', 'Power Outage', 'Shift Handover', 'Unclassified')
  ),
  reason text,
  updated_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  updated_at timestamp without time zone NOT NULL DEFAULT now()
);

-- Machine Health Alert Rules
CREATE TABLE IF NOT EXISTS public.machine_alert_rules (
  id bigserial PRIMARY KEY,
  metric_key text NOT NULL UNIQUE,
  label text NOT NULL,
  unit text NOT NULL,
  warn_threshold numeric NOT NULL,
  crit_threshold numeric NOT NULL,
  enabled boolean NOT NULL DEFAULT true,
  updated_at timestamp without time zone NOT NULL DEFAULT now()
);

-- Inventory Locations
CREATE TABLE IF NOT EXISTS public.inventory_locations (
  id bigserial PRIMARY KEY,
  code text NOT NULL UNIQUE,
  name text NOT NULL,
  zone_type text NOT NULL DEFAULT 'warehouse' CHECK (zone_type IN ('warehouse', 'saw_bay', 'quarry_yard', 'maintenance')),
  created_at timestamp without time zone NOT NULL DEFAULT now()
);

-- Inventory Items
CREATE TABLE IF NOT EXISTS public.inventory_items (
  id bigserial PRIMARY KEY,
  sku text NOT NULL UNIQUE,
  name text NOT NULL,
  category text NOT NULL CHECK (category IN ('diamond_wire', 'diamond_beads', 'guide_rollers', 'coolant', 'spares')),
  unit text NOT NULL DEFAULT 'pcs',
  qty_on_hand numeric NOT NULL DEFAULT 0,
  min_level numeric NOT NULL DEFAULT 0,
  unit_cost numeric NOT NULL DEFAULT 0,
  location_id bigint REFERENCES public.inventory_locations(id) ON DELETE SET NULL,
  wire_serial text REFERENCES public.wires(serial) ON DELETE SET NULL,
  updated_at timestamp without time zone NOT NULL DEFAULT now()
);

-- Inventory Movements
CREATE TABLE IF NOT EXISTS public.inventory_movements (
  id bigserial PRIMARY KEY,
  item_id bigint NOT NULL REFERENCES public.inventory_items(id) ON DELETE CASCADE,
  movement_type text NOT NULL CHECK (movement_type IN ('receive', 'issue', 'adjust')),
  qty numeric NOT NULL,
  reference_op_id bigint REFERENCES public.operations(id) ON DELETE SET NULL,
  notes text,
  created_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at timestamp without time zone NOT NULL DEFAULT now()
);

-- Guide Roller Grooves (Sets 1-6 usage tracking)
CREATE TABLE IF NOT EXISTS public.roller_grooves (
  groove_set smallint PRIMARY KEY CHECK (groove_set >= 1 AND groove_set <= 6),
  max_uses integer NOT NULL DEFAULT 30,
  manual_offset_uses integer NOT NULL DEFAULT 0,
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'worn', 're-grooving')),
  last_inspected_at timestamp without time zone,
  notes text
);

-- Maintenance Tasks (Preventive Schedules)
CREATE TABLE IF NOT EXISTS public.maintenance_tasks (
  id bigserial PRIMARY KEY,
  code text NOT NULL UNIQUE,
  title text NOT NULL,
  machine_code text NOT NULL DEFAULT 'MWS-01',
  trigger_type text NOT NULL CHECK (trigger_type IN ('hours', 'area_m2', 'calendar_days')),
  interval_value numeric NOT NULL,
  last_completed_hours numeric NOT NULL DEFAULT 0,
  last_completed_area_m2 numeric NOT NULL DEFAULT 0,
  last_completed_at timestamp without time zone,
  status text NOT NULL DEFAULT 'scheduled' CHECK (status IN ('scheduled', 'due', 'overdue')),
  created_at timestamp without time zone NOT NULL DEFAULT now()
);

-- Work Orders (Maintenance execution & alerts)
CREATE TABLE IF NOT EXISTS public.work_orders (
  id bigserial PRIMARY KEY,
  wo_number text NOT NULL UNIQUE,
  machine_code text NOT NULL DEFAULT 'MWS-01',
  task_id bigint REFERENCES public.maintenance_tasks(id) ON DELETE SET NULL,
  operation_id bigint REFERENCES public.operations(id) ON DELETE SET NULL,
  title text NOT NULL,
  description text,
  priority text NOT NULL DEFAULT 'normal' CHECK (priority IN ('low', 'normal', 'high', 'critical')),
  status text NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'in_progress', 'completed', 'cancelled')),
  assigned_to text,
  created_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  completed_at timestamp without time zone,
  created_at timestamp without time zone NOT NULL DEFAULT now()
);

-- Cost Inputs (Active costing parameters & stone selling prices)
CREATE TABLE IF NOT EXISTS public.cost_inputs (
  id bigserial PRIMARY KEY,
  stone_id bigint UNIQUE REFERENCES public.stones(id) ON DELETE CASCADE,
  wire_price_per_m numeric NOT NULL DEFAULT 18.50,
  electricity_price_per_kwh numeric NOT NULL DEFAULT 0.14,
  labour_rate_per_h numeric NOT NULL DEFAULT 32.00,
  depreciation_per_h numeric NOT NULL DEFAULT 45.00,
  selling_price_per_m2 numeric NOT NULL DEFAULT 68.00,
  updated_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  updated_at timestamp without time zone NOT NULL DEFAULT now()
);

-- Customers
CREATE TABLE IF NOT EXISTS public.customers (
  id bigserial PRIMARY KEY,
  code text NOT NULL UNIQUE,
  name text NOT NULL,
  contact_name text,
  phone text,
  email text,
  country text DEFAULT 'Egypt',
  created_at timestamp without time zone NOT NULL DEFAULT now()
);

-- Orders
CREATE TABLE IF NOT EXISTS public.orders (
  id bigserial PRIMARY KEY,
  order_number text NOT NULL UNIQUE,
  customer_id bigint NOT NULL REFERENCES public.customers(id) ON DELETE RESTRICT,
  status text NOT NULL DEFAULT 'confirmed' CHECK (status IN ('draft', 'confirmed', 'in_production', 'fulfilled', 'cancelled')),
  due_date date,
  notes text,
  created_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at timestamp without time zone NOT NULL DEFAULT now()
);

-- Order Lines
CREATE TABLE IF NOT EXISTS public.order_lines (
  id bigserial PRIMARY KEY,
  order_id bigint NOT NULL REFERENCES public.orders(id) ON DELETE CASCADE,
  stone_id bigint REFERENCES public.stones(id) ON DELETE RESTRICT,
  stone_name text NOT NULL,
  thickness_mm numeric NOT NULL DEFAULT 20,
  required_area_m2 numeric NOT NULL CHECK (required_area_m2 > 0),
  required_slabs integer,
  unit_price_per_m2 numeric NOT NULL DEFAULT 68.00
);

-- Order Allocations (linking produced operations/stones to order lines)
CREATE TABLE IF NOT EXISTS public.order_allocations (
  id bigserial PRIMARY KEY,
  order_line_id bigint NOT NULL REFERENCES public.order_lines(id) ON DELETE CASCADE,
  operation_id bigint NOT NULL REFERENCES public.operations(id) ON DELETE CASCADE,
  allocated_slabs integer NOT NULL DEFAULT 0,
  allocated_area_m2 numeric NOT NULL CHECK (allocated_area_m2 > 0),
  allocated_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  allocated_at timestamp without time zone NOT NULL DEFAULT now()
);

-- Quality Records (slab thickness variation & rejects)
CREATE TABLE IF NOT EXISTS public.quality_records (
  id bigserial PRIMARY KEY,
  operation_id bigint NOT NULL REFERENCES public.operations(id) ON DELETE CASCADE,
  stone_name text,
  target_thickness_mm numeric NOT NULL DEFAULT 20.0,
  measured_min_mm numeric NOT NULL,
  measured_max_mm numeric NOT NULL,
  Bow_deflection_mm numeric DEFAULT 0,
  rejected_slabs integer NOT NULL DEFAULT 0,
  reject_cause text,
  inspector text,
  status text NOT NULL DEFAULT 'pass' CHECK (status IN ('pass', 'deviation', 'reject')),
  created_at timestamp without time zone NOT NULL DEFAULT now()
);

-- Enable RLS on all ERP tables
ALTER TABLE public.downtime_reasons ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.machine_alert_rules ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.inventory_locations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.inventory_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.inventory_movements ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.roller_grooves ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.maintenance_tasks ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.work_orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.cost_inputs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.customers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.order_lines ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.order_allocations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.quality_records ENABLE ROW LEVEL SECURITY;

GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO authenticated;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO authenticated;

-- -----------------------------------------------------------------------------
-- 3. Audit Log Table & Automatic Write Triggers
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.audit_log (
  id bigserial PRIMARY KEY,
  actor_id uuid,
  actor_role text,
  action text NOT NULL CHECK (action IN ('INSERT', 'UPDATE', 'DELETE')),
  table_name text NOT NULL,
  row_id text,
  old_data jsonb,
  new_data jsonb,
  created_at timestamp without time zone NOT NULL DEFAULT now()
);

ALTER TABLE public.audit_log ENABLE ROW LEVEL SECURITY;
GRANT SELECT ON public.audit_log TO authenticated;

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
BEGIN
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

  INSERT INTO public.audit_log (actor_id, actor_role, action, table_name, row_id, old_data, new_data)
  VALUES (
    (SELECT auth.uid()),
    public.get_my_role(),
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

DO $$
DECLARE
  t text;
  tables text[] := ARRAY[
    'settings', 'upload_batches', 'stones', 'wires', 'operations',
    'operation_details', 'operation_wire', 'operation_stones', 'operation_steps',
    'machine_jobs', 'data_checks', 'profiles', 'downtime_reasons',
    'machine_alert_rules', 'inventory_locations', 'inventory_items',
    'inventory_movements', 'roller_grooves', 'maintenance_tasks', 'work_orders',
    'cost_inputs', 'customers', 'orders', 'order_lines', 'order_allocations',
    'quality_records'
  ];
BEGIN
  FOREACH t IN ARRAY tables LOOP
    EXECUTE format('DROP TRIGGER IF EXISTS trg_audit_%I ON public.%I;', t, t);
    EXECUTE format(
      'CREATE TRIGGER trg_audit_%I AFTER INSERT OR UPDATE OR DELETE ON public.%I FOR EACH ROW EXECUTE FUNCTION public.record_audit_log();',
      t, t
    );
  END LOOP;
END $$;

-- -----------------------------------------------------------------------------
-- 4. Performance Indexes for Every Filter/Sort Used by Pages
-- -----------------------------------------------------------------------------
CREATE INDEX IF NOT EXISTS idx_operations_started_at ON public.operations (started_at DESC);
CREATE INDEX IF NOT EXISTS idx_operations_status ON public.operations (status);
CREATE INDEX IF NOT EXISTS idx_operation_details_groove ON public.operation_details (groove_set);
CREATE INDEX IF NOT EXISTS idx_operation_details_op_start ON public.operation_details (operator_start);
CREATE INDEX IF NOT EXISTS idx_operation_wire_wire_id ON public.operation_wire (wire_id);
CREATE INDEX IF NOT EXISTS idx_operation_stones_op_id ON public.operation_stones (operation_id);
CREATE INDEX IF NOT EXISTS idx_operation_stones_stone_id ON public.operation_stones (stone_id);
CREATE INDEX IF NOT EXISTS idx_operation_stones_stone_name ON public.operation_stones (stone_name);
CREATE INDEX IF NOT EXISTS idx_operation_steps_op_id ON public.operation_steps (operation_id, step_no);
CREATE INDEX IF NOT EXISTS idx_data_checks_status_severity ON public.data_checks (status, severity);
CREATE INDEX IF NOT EXISTS idx_data_checks_operation_id ON public.data_checks (operation_id);
CREATE INDEX IF NOT EXISTS idx_telemetry_op_ts ON public.telemetry (operation_id, ts);
CREATE INDEX IF NOT EXISTS idx_audit_log_created_at ON public.audit_log (created_at DESC);
CREATE INDEX IF NOT EXISTS idx_inventory_movements_item ON public.inventory_movements (item_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_work_orders_status ON public.work_orders (status, priority);
CREATE INDEX IF NOT EXISTS idx_orders_status_due ON public.orders (status, due_date);

-- -----------------------------------------------------------------------------
-- 5. Complete Authoritative SQL KPI Views (AGENTS22.md §5 & §6)
-- -----------------------------------------------------------------------------

-- 5.1 View: operation_kpis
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
    LAG(o.ended_at) OVER (ORDER BY o.started_at, o.id) AS prev_ended_at,
    LAG(o.id) OVER (ORDER BY o.started_at, o.id) AS prev_operation_id,
    LEAD(d.power_before) OVER (ORDER BY o.started_at, o.id) AS next_power_before,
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
  oo.duration_hours AS hours,
  oo.prev_operation_id,
  oo.prev_ended_at,
  CASE
    WHEN oo.prev_ended_at IS NOT NULL
    THEN EXTRACT(EPOCH FROM (oo.started_at - oo.prev_ended_at)) / 3600.0
    ELSE NULL
  END AS downtime_before_h,
  sa.area_m2,
  sa.total_slabs AS slabs,
  sa.stone_names,
  sa.block_nos,
  COALESCE(sa.stone_rows_count, 0) AS stone_rows_count,
  CASE
    WHEN oo.status = 'completed' AND oo.duration_hours IS NOT NULL AND oo.duration_hours > 0 AND sa.area_m2 IS NOT NULL
    THEN sa.area_m2 / oo.duration_hours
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
  oo.a1_length_m,
  oo.a2_length_m,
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
         AND sa.area_m2 IS NOT NULL AND sa.area_m2 > 0
    THEN (oo.next_power_before - oo.power_before) / sa.area_m2
    ELSE NULL
  END AS power_per_m2_kwh,
  (oo.power_before IS NOT NULL AND oo.next_power_before IS NOT NULL AND oo.next_power_before < oo.power_before) AS power_meter_reset,
  COALESCE(st.line_m, st.machine_line_m) AS line_m,
  st.calc_time_min,
  st.step_count,
  CASE
    WHEN COALESCE(st.line_m, st.machine_line_m) IS NOT NULL AND sa.area_m2 IS NOT NULL AND sa.area_m2 > 0
    THEN COALESCE(st.line_m, st.machine_line_m) / sa.area_m2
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
LEFT JOIN check_agg ca ON ca.operation_id = oo.operation_id;

-- 5.2 View: wire_kpis (per wire yield, hours, consumption)
CREATE OR REPLACE VIEW public.wire_kpis
WITH (security_invoker = true)
AS
SELECT
  w.id AS wire_id,
  w.serial AS wire_serial,
  w.bead_diameter_initial_mm,
  w.bead_diameter_min_mm,
  w.initial_length_m,
  w.status AS wire_status,
  COUNT(ok.operation_id) FILTER (WHERE ok.status = 'completed') AS operations_count,
  SUM(ok.area_m2) FILTER (WHERE ok.status = 'completed') AS total_area_m2,
  SUM(ok.hours) FILTER (WHERE ok.status = 'completed') AS total_hours,
  MIN(ok.started_at) AS first_use_at,
  MAX(COALESCE(ok.ended_at, ok.started_at)) AS last_use_at,
  SUM(ok.line_m) FILTER (WHERE ok.status = 'completed') AS total_line_used_m,
  CASE
    WHEN SUM(ok.area_m2) FILTER (WHERE ok.status = 'completed') > 0
         AND SUM(ok.line_m) FILTER (WHERE ok.status = 'completed') IS NOT NULL
    THEN SUM(ok.line_m) FILTER (WHERE ok.status = 'completed') / SUM(ok.area_m2) FILTER (WHERE ok.status = 'completed')
    ELSE NULL
  END AS line_per_m2,
  -- Estimated current bead diameter from cumulative area (linear wear model towards min diameter at 450 m2 target yield)
  CASE
    WHEN SUM(ok.area_m2) FILTER (WHERE ok.status = 'completed') IS NOT NULL
    THEN GREATEST(
      w.bead_diameter_min_mm,
      ROUND(
        w.bead_diameter_initial_mm - (
          (w.bead_diameter_initial_mm - w.bead_diameter_min_mm) *
          (SUM(ok.area_m2) FILTER (WHERE ok.status = 'completed') / 450.0)
        ),
        2
      )
    )
    ELSE w.bead_diameter_initial_mm
  END AS estimated_bead_diameter_mm
FROM public.wires w
LEFT JOIN public.operation_kpis ok ON ok.wire_id = w.id
GROUP BY w.id, w.serial, w.bead_diameter_initial_mm, w.bead_diameter_min_mm, w.initial_length_m, w.status;

-- 5.3 View: stone_kpis (hours allocated pro-rata by area share inside each operation)
CREATE OR REPLACE VIEW public.stone_kpis
WITH (security_invoker = true)
AS
WITH stone_lines AS (
  SELECT
    os.stone_id,
    COALESCE(s.name, os.stone_name) AS stone_name,
    os.operation_id,
    os.slabs,
    os.area_m2,
    ok.area_m2 AS op_total_area_m2,
    ok.hours AS op_hours,
    ok.line_m AS op_line_m,
    ok.power_used_kwh AS op_power_kwh,
    ok.status,
    CASE
      WHEN ok.status = 'completed' AND ok.hours IS NOT NULL AND ok.area_m2 > 0 AND os.area_m2 IS NOT NULL
      THEN ok.hours * (os.area_m2 / ok.area_m2)
      ELSE NULL
    END AS allocated_hours,
    CASE
      WHEN ok.status = 'completed' AND ok.line_m IS NOT NULL AND ok.area_m2 > 0 AND os.area_m2 IS NOT NULL
      THEN ok.line_m * (os.area_m2 / ok.area_m2)
      ELSE NULL
    END AS allocated_line_m,
    CASE
      WHEN ok.status = 'completed' AND ok.power_used_kwh IS NOT NULL AND ok.area_m2 > 0 AND os.area_m2 IS NOT NULL
      THEN ok.power_used_kwh * (os.area_m2 / ok.area_m2)
      ELSE NULL
    END AS allocated_power_kwh
  FROM public.operation_stones os
  JOIN public.operation_kpis ok ON ok.operation_id = os.operation_id
  LEFT JOIN public.stones s ON s.id = os.stone_id
)
SELECT
  sl.stone_id,
  sl.stone_name,
  COUNT(DISTINCT sl.operation_id) FILTER (WHERE sl.status = 'completed') AS operations_count,
  SUM(sl.slabs) FILTER (WHERE sl.status = 'completed') AS total_slabs,
  SUM(sl.area_m2) FILTER (WHERE sl.status = 'completed') AS total_area_m2,
  SUM(sl.allocated_hours) AS allocated_hours,
  CASE
    WHEN SUM(sl.allocated_hours) > 0 AND SUM(sl.area_m2) FILTER (WHERE sl.status = 'completed') > 0
    THEN SUM(sl.area_m2) FILTER (WHERE sl.status = 'completed') / SUM(sl.allocated_hours)
    ELSE NULL
  END AS speed_m2_h,
  CASE
    WHEN SUM(sl.area_m2) FILTER (WHERE sl.status = 'completed') > 0 AND SUM(sl.allocated_line_m) IS NOT NULL
    THEN SUM(sl.allocated_line_m) / SUM(sl.area_m2) FILTER (WHERE sl.status = 'completed')
    ELSE NULL
  END AS line_per_m2,
  CASE
    WHEN SUM(sl.area_m2) FILTER (WHERE sl.status = 'completed') > 0 AND SUM(sl.allocated_power_kwh) IS NOT NULL
    THEN SUM(sl.allocated_power_kwh) / SUM(sl.area_m2) FILTER (WHERE sl.status = 'completed')
    ELSE NULL
  END AS power_per_m2_kwh
FROM stone_lines sl
GROUP BY sl.stone_id, sl.stone_name;

-- 5.4 View: operator_kpis (output & downtime per operator)
CREATE OR REPLACE VIEW public.operator_kpis
WITH (security_invoker = true)
AS
SELECT
  COALESCE(NULLIF(TRIM(ok.operator_start), ''), 'Unassigned') AS operator_name,
  COUNT(ok.operation_id) FILTER (WHERE ok.status = 'completed') AS operations_count,
  SUM(ok.area_m2) FILTER (WHERE ok.status = 'completed') AS total_area_m2,
  SUM(ok.slabs) FILTER (WHERE ok.status = 'completed') AS total_slabs,
  SUM(ok.hours) FILTER (WHERE ok.status = 'completed') AS total_hours,
  CASE
    WHEN SUM(ok.hours) FILTER (WHERE ok.status = 'completed') > 0
    THEN SUM(ok.area_m2) FILTER (WHERE ok.status = 'completed') / SUM(ok.hours) FILTER (WHERE ok.status = 'completed')
    ELSE NULL
  END AS avg_rate_m2_h,
  AVG(ok.downtime_before_h) FILTER (WHERE ok.downtime_before_h >= 0) AS avg_downtime_before_h,
  SUM(ok.downtime_before_h) FILTER (WHERE ok.downtime_before_h >= 0) AS total_downtime_before_h,
  COUNT(ok.operation_id) FILTER (WHERE ok.loops_diff IS NOT NULL AND ok.loops_diff <> 0) AS loop_mismatch_count
FROM public.operation_kpis ok
GROUP BY COALESCE(NULLIF(TRIM(ok.operator_start), ''), 'Unassigned');

-- 5.5 View: daily_kpis (daily production aggregation)
CREATE OR REPLACE VIEW public.daily_kpis
WITH (security_invoker = true)
AS
SELECT
  DATE_TRUNC('day', ok.started_at)::date AS cut_date,
  COUNT(ok.operation_id) FILTER (WHERE ok.status = 'completed') AS operations_count,
  SUM(ok.area_m2) FILTER (WHERE ok.status = 'completed') AS total_area_m2,
  SUM(ok.slabs) FILTER (WHERE ok.status = 'completed') AS total_slabs,
  SUM(ok.hours) FILTER (WHERE ok.status = 'completed') AS total_hours,
  CASE
    WHEN SUM(ok.hours) FILTER (WHERE ok.status = 'completed') > 0
    THEN SUM(ok.area_m2) FILTER (WHERE ok.status = 'completed') / SUM(ok.hours) FILTER (WHERE ok.status = 'completed')
    ELSE NULL
  END AS rate_m2_h,
  SUM(ok.downtime_before_h) FILTER (WHERE ok.downtime_before_h >= 0) AS downtime_hours,
  SUM(ok.line_m) FILTER (WHERE ok.status = 'completed') AS wire_used_m,
  SUM(ok.power_used_kwh) FILTER (WHERE ok.status = 'completed') AS power_used_kwh
FROM public.operation_kpis ok
GROUP BY DATE_TRUNC('day', ok.started_at)::date
ORDER BY cut_date DESC;

-- 5.6 View: downtime_gaps (Gantt/timeline gaps with editable reasons)
CREATE OR REPLACE VIEW public.downtime_gaps
WITH (security_invoker = true)
AS
SELECT
  ok.operation_id,
  ok.prev_operation_id,
  ok.prev_ended_at AS gap_start,
  ok.started_at AS gap_end,
  ok.downtime_before_h AS gap_hours,
  (ok.downtime_before_h < 0) AS is_overlap,
  ok.operator_start,
  ok.wire_serial,
  ok.groove_set,
  COALESCE(dr.category, 'Unclassified') AS category,
  dr.reason,
  dr.updated_at AS reason_updated_at
FROM public.operation_kpis ok
LEFT JOIN public.downtime_reasons dr ON dr.operation_id = ok.operation_id
WHERE ok.prev_ended_at IS NOT NULL;

-- 5.7 View: machine_health_kpis (from telemetry JSONB channels)
CREATE OR REPLACE VIEW public.machine_health_kpis
WITH (security_invoker = true)
AS
WITH telemetry_extracted AS (
  SELECT
    t.operation_id,
    t.ts,
    (t.channels->>'Main1 Torque')::numeric AS main1_torque,
    (t.channels->>'Main2 Torque')::numeric AS main2_torque,
    (t.channels->>'Main3 Torque')::numeric AS main3_torque,
    (t.channels->>'Main4 Torque')::numeric AS main4_torque,
    GREATEST(
      (t.channels->>'Main1 Bearing Temp1')::numeric,
      (t.channels->>'Main1 Bearing Temp2')::numeric,
      (t.channels->>'Main2 Bearing Temp1')::numeric,
      (t.channels->>'Main2 Bearing Temp2')::numeric,
      (t.channels->>'Main3 Bearing Temp1')::numeric,
      (t.channels->>'Main3 Bearing Temp2')::numeric,
      (t.channels->>'Main4 Bearing Temp1')::numeric,
      (t.channels->>'Main4 Bearing Temp2')::numeric
    ) AS max_bearing_temp_c,
    GREATEST(
      (t.channels->>'Main1 Motor Temp')::numeric,
      (t.channels->>'Main3 Motor Temp')::numeric,
      (t.channels->>'Main3 Motor Temp (2)')::numeric,
      (t.channels->>'Main4 Motor Temp')::numeric
    ) AS max_motor_temp_c,
    (t.channels->>'Tension A1')::numeric AS tension_a1_n,
    (t.channels->>'Tension A2')::numeric AS tension_a2_n,
    (t.channels->>'Dancer A1')::numeric AS dancer_a1,
    (t.channels->>'Dancer A2')::numeric AS dancer_a2
  FROM public.telemetry t
),
step_setpoints AS (
  SELECT
    s.operation_id,
    AVG(s.a1_tension_n) AS setpoint_a1_n,
    AVG(s.a2_tension_n) AS setpoint_a2_n
  FROM public.operation_steps s
  WHERE s.a1_tension_n > 0 OR s.a2_tension_n > 0
  GROUP BY s.operation_id
)
SELECT
  te.operation_id,
  o.machine_code,
  o.started_at,
  o.status,
  COUNT(*) AS telemetry_buckets,
  AVG(ABS(te.main1_torque)) AS mean_main1_torque,
  AVG(ABS(te.main2_torque)) AS mean_main2_torque,
  AVG(ABS(te.main3_torque)) AS mean_main3_torque,
  AVG(ABS(te.main4_torque)) AS mean_main4_torque,
  MAX(te.max_bearing_temp_c) AS max_bearing_temp_c,
  MAX(te.max_motor_temp_c) AS max_motor_temp_c,
  AVG(ABS(te.tension_a1_n - COALESCE(sp.setpoint_a1_n, 180))) AS tension_a1_deviation_n,
  AVG(ABS(te.tension_a2_n - COALESCE(sp.setpoint_a2_n, 180))) AS tension_a2_deviation_n,
  (MAX(te.dancer_a1) - MIN(te.dancer_a1)) AS dancer_a1_amplitude,
  (MAX(te.dancer_a2) - MIN(te.dancer_a2)) AS dancer_a2_amplitude
FROM telemetry_extracted te
JOIN public.operations o ON o.id = te.operation_id
LEFT JOIN step_setpoints sp ON sp.operation_id = te.operation_id
GROUP BY te.operation_id, o.machine_code, o.started_at, o.status;

-- 5.8 View: plan_vs_actual (native machine log jobs comparison, AGENTS22.md §6)
CREATE OR REPLACE VIEW public.plan_vs_actual
WITH (security_invoker = true)
AS
SELECT
  mj.operation_id,
  mj.cutting_number,
  mj.cutting_start_time,
  mj.marble_length_mm,
  mj.marble_width_mm,
  mj.marble_height_mm,
  mj.marble_hardness,
  mj.planned_minutes,
  mj.planned_minutes / 60.0 AS planned_hours,
  ok.hours AS actual_hours,
  CASE
    WHEN mj.planned_minutes > 0 AND ok.hours IS NOT NULL
    THEN (ok.hours / (mj.planned_minutes / 60.0)) * 100.0
    ELSE NULL
  END AS time_pct,
  mj.max_slices,
  mj.planned_area_m2,
  ok.area_m2 AS actual_area_m2,
  mj.planned_line_cost_m,
  ok.line_m AS actual_line_cost_m,
  mj.planned_line_cost_avg_m_m2,
  ok.line_per_m2 AS actual_line_per_m2,
  CASE
    WHEN mj.planned_line_cost_avg_m_m2 > 0 AND ok.line_per_m2 IS NOT NULL
    THEN (ok.line_per_m2 / mj.planned_line_cost_avg_m_m2) * 100.0
    ELSE NULL
  END AS wire_pct,
  mj.line_length_a1_m,
  mj.line_length_a2_m,
  GREATEST(COALESCE(mj.line_length_a1_m, 0), COALESCE(mj.line_length_a2_m, 0)) AS larger_spool_m,
  CASE
    WHEN mj.planned_line_cost_m > 0
    THEN (GREATEST(COALESCE(mj.line_length_a1_m, 0), COALESCE(mj.line_length_a2_m, 0)) / mj.planned_line_cost_m) * 100.0
    ELSE NULL
  END AS wire_coverage_pct,
  (
    mj.planned_line_cost_m > GREATEST(COALESCE(mj.line_length_a1_m, 0), COALESCE(mj.line_length_a2_m, 0))
  ) AS reversal_needed,
  ok.status
FROM public.machine_jobs mj
JOIN public.operation_kpis ok ON ok.operation_id = mj.operation_id;

-- 5.9 View: data_quality_score (AGENTS22.md §6: 1 - (Error*3 + Check*1) / (3 * operations), floor 0)
CREATE OR REPLACE VIEW public.data_quality_score
WITH (security_invoker = true)
AS
WITH counts AS (
  SELECT
    (SELECT COUNT(*) FROM public.operations) AS total_operations,
    COUNT(*) FILTER (WHERE severity = 'Error' AND status = 'Open') AS open_errors,
    COUNT(*) FILTER (WHERE severity = 'Check' AND status = 'Open') AS open_checks,
    COUNT(*) FILTER (WHERE severity = 'Info' AND status = 'Open') AS open_infos,
    COUNT(*) FILTER (WHERE status = 'Confirmed') AS confirmed_count,
    COUNT(*) FILTER (WHERE status = 'Fixed') AS fixed_count,
    COUNT(*) FILTER (WHERE status = 'Ignored') AS ignored_count,
    COUNT(*) AS total_checks
  FROM public.data_checks
)
SELECT
  total_operations,
  open_errors,
  open_checks,
  open_infos,
  confirmed_count,
  fixed_count,
  ignored_count,
  total_checks,
  CASE
    WHEN total_operations <= 0 THEN NULL
    ELSE GREATEST(
      0::numeric,
      ROUND(
        (1.0 - ((open_errors * 3.0 + open_checks * 1.0) / (3.0 * total_operations))) * 100.0,
        2
      )
    )
  END AS score_pct
FROM counts;

-- 5.10 View: operation_cost_kpis (Costing view combining operation_kpis with cost_inputs)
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
  (COALESCE(ok.line_m, 0) * COALESCE(dc.wire_price_per_m, 18.50)) AS wire_cost,
  (COALESCE(ok.power_used_kwh, 0) * COALESCE(dc.electricity_price_per_kwh, 0.14)) AS power_cost,
  (COALESCE(ok.hours, 0) * COALESCE(dc.labour_rate_per_h, 32.00)) AS labour_cost,
  (COALESCE(ok.hours, 0) * COALESCE(dc.depreciation_per_h, 45.00)) AS depreciation_cost,
  (
    (COALESCE(ok.line_m, 0) * COALESCE(dc.wire_price_per_m, 18.50)) +
    (COALESCE(ok.power_used_kwh, 0) * COALESCE(dc.electricity_price_per_kwh, 0.14)) +
    (COALESCE(ok.hours, 0) * COALESCE(dc.labour_rate_per_h, 32.00)) +
    (COALESCE(ok.hours, 0) * COALESCE(dc.depreciation_per_h, 45.00))
  ) AS total_cost,
  CASE
    WHEN ok.area_m2 > 0 THEN
      (
        (COALESCE(ok.line_m, 0) * COALESCE(dc.wire_price_per_m, 18.50)) +
        (COALESCE(ok.power_used_kwh, 0) * COALESCE(dc.electricity_price_per_kwh, 0.14)) +
        (COALESCE(ok.hours, 0) * COALESCE(dc.labour_rate_per_h, 32.00)) +
        (COALESCE(ok.hours, 0) * COALESCE(dc.depreciation_per_h, 45.00))
      ) / ok.area_m2
    ELSE NULL
  END AS cost_per_m2,
  (COALESCE(ok.area_m2, 0) * COALESCE(dc.selling_price_per_m2, 68.00)) AS estimated_revenue
FROM public.operation_kpis ok
LEFT JOIN default_costs dc ON true;

-- 5.11 View: roller_groove_kpis (Combines roller_grooves with operation_details usage)
CREATE OR REPLACE VIEW public.roller_groove_kpis
WITH (security_invoker = true)
AS
SELECT
  rg.groove_set,
  rg.max_uses,
  rg.manual_offset_uses,
  rg.status,
  rg.last_inspected_at,
  rg.notes,
  COUNT(ok.operation_id) AS logged_operations,
  COALESCE(MAX(ok.groove_use_no), COUNT(ok.operation_id)::integer) + rg.manual_offset_uses AS current_uses,
  SUM(ok.area_m2) AS total_area_m2,
  SUM(ok.hours) AS total_hours,
  MAX(ok.started_at) AS last_used_at
FROM public.roller_grooves rg
LEFT JOIN public.operation_kpis ok ON ok.groove_set = rg.groove_set
GROUP BY rg.groove_set, rg.max_uses, rg.manual_offset_uses, rg.status, rg.last_inspected_at, rg.notes
ORDER BY rg.groove_set;

GRANT SELECT ON public.operation_kpis TO authenticated;
GRANT SELECT ON public.wire_kpis TO authenticated;
GRANT SELECT ON public.stone_kpis TO authenticated;
GRANT SELECT ON public.operator_kpis TO authenticated;
GRANT SELECT ON public.daily_kpis TO authenticated;
GRANT SELECT ON public.downtime_gaps TO authenticated;
GRANT SELECT ON public.machine_health_kpis TO authenticated;
GRANT SELECT ON public.plan_vs_actual TO authenticated;
GRANT SELECT ON public.data_quality_score TO authenticated;
GRANT SELECT ON public.operation_cost_kpis TO authenticated;
GRANT SELECT ON public.roller_groove_kpis TO authenticated;

-- -----------------------------------------------------------------------------
-- 6. Row-Level Security Policies (Role-Scoped per HARD RULES)
-- Rules:
--   viewer     = read all operational/ERP tables
--   operator   = read + upload logs (upload_batches, operations, steps, telemetry, checks)
--   supervisor = operator + resolve data checks + edit master data, inventory, maintenance, quality, downtime
--   accountant = read + costing/orders/customers
--   admin      = everything (including settings, profiles, audit_log)
-- -----------------------------------------------------------------------------

-- Profiles policies
DROP POLICY IF EXISTS "profiles_select_authenticated" ON public.profiles;
CREATE POLICY "profiles_select_authenticated" ON public.profiles
  FOR SELECT TO authenticated
  USING ( (SELECT auth.uid()) IS NOT NULL );

DROP POLICY IF EXISTS "profiles_update_admin_or_self" ON public.profiles;
CREATE POLICY "profiles_update_admin_or_self" ON public.profiles
  FOR UPDATE TO authenticated
  USING ( public.get_my_role() = 'admin' OR id = (SELECT auth.uid()) )
  WITH CHECK ( public.get_my_role() = 'admin' OR (id = (SELECT auth.uid()) AND role = public.get_my_role()) );

DROP POLICY IF EXISTS "profiles_insert_admin" ON public.profiles;
CREATE POLICY "profiles_insert_admin" ON public.profiles
  FOR INSERT TO authenticated
  WITH CHECK ( public.get_my_role() = 'admin' OR id = (SELECT auth.uid()) );

-- Audit log policies (read by admin & supervisor)
DROP POLICY IF EXISTS "audit_log_select_admin_sup" ON public.audit_log;
CREATE POLICY "audit_log_select_admin_sup" ON public.audit_log
  FOR SELECT TO authenticated
  USING ( public.get_my_role() IN ('admin', 'supervisor') );

-- Universal SELECT policy for authenticated users on operational & ERP tables
DO $$
DECLARE
  t text;
  read_tables text[] := ARRAY[
    'settings', 'upload_batches', 'stones', 'wires', 'operations',
    'operation_details', 'operation_wire', 'operation_stones', 'operation_steps',
    'machine_jobs', 'telemetry', 'data_checks', 'downtime_reasons',
    'machine_alert_rules', 'inventory_locations', 'inventory_items',
    'inventory_movements', 'roller_grooves', 'maintenance_tasks', 'work_orders',
    'cost_inputs', 'customers', 'orders', 'order_lines', 'order_allocations',
    'quality_records'
  ];
BEGIN
  FOREACH t IN ARRAY read_tables LOOP
    EXECUTE format('DROP POLICY IF EXISTS %I ON public.%I;', t || '_select_auth', t);
    EXECUTE format(
      'CREATE POLICY %I ON public.%I FOR SELECT TO authenticated USING ((SELECT auth.uid()) IS NOT NULL);',
      t || '_select_auth', t
    );
  END LOOP;
END $$;

-- Ingestion tables write policies (operator, supervisor, admin)
DO $$
DECLARE
  t text;
  ingest_tables text[] := ARRAY[
    'upload_batches', 'operations', 'operation_details', 'operation_wire',
    'operation_stones', 'operation_steps', 'machine_jobs', 'telemetry'
  ];
BEGIN
  FOREACH t IN ARRAY ingest_tables LOOP
    EXECUTE format('DROP POLICY IF EXISTS %I ON public.%I;', t || '_write_ingest', t);
    EXECUTE format(
      'CREATE POLICY %I ON public.%I FOR ALL TO authenticated USING (public.get_my_role() IN (''admin'', ''supervisor'', ''operator'')) WITH CHECK (public.get_my_role() IN (''admin'', ''supervisor'', ''operator''));',
      t || '_write_ingest', t
    );
  END LOOP;
END $$;

-- Data checks: insert by operator/supervisor/admin; update (resolve) by supervisor/admin
DROP POLICY IF EXISTS "data_checks_insert_ingest" ON public.data_checks;
CREATE POLICY "data_checks_insert_ingest" ON public.data_checks
  FOR INSERT TO authenticated
  WITH CHECK ( public.get_my_role() IN ('admin', 'supervisor', 'operator') );

DROP POLICY IF EXISTS "data_checks_update_sup_admin" ON public.data_checks;
CREATE POLICY "data_checks_update_sup_admin" ON public.data_checks
  FOR UPDATE TO authenticated
  USING ( public.get_my_role() IN ('admin', 'supervisor') )
  WITH CHECK ( public.get_my_role() IN ('admin', 'supervisor') );

DROP POLICY IF EXISTS "data_checks_delete_sup_admin" ON public.data_checks;
CREATE POLICY "data_checks_delete_sup_admin" ON public.data_checks
  FOR DELETE TO authenticated
  USING ( public.get_my_role() IN ('admin', 'supervisor') );

-- Master data, Inventory, Maintenance, Quality, Downtime (supervisor & admin; operator can also log downtime/work orders)
DO $$
DECLARE
  t text;
  sup_tables text[] := ARRAY[
    'stones', 'wires', 'machine_alert_rules', 'inventory_locations',
    'inventory_items', 'inventory_movements', 'roller_grooves',
    'maintenance_tasks', 'quality_records'
  ];
BEGIN
  FOREACH t IN ARRAY sup_tables LOOP
    EXECUTE format('DROP POLICY IF EXISTS %I ON public.%I;', t || '_write_sup', t);
    EXECUTE format(
      'CREATE POLICY %I ON public.%I FOR ALL TO authenticated USING (public.get_my_role() IN (''admin'', ''supervisor'')) WITH CHECK (public.get_my_role() IN (''admin'', ''supervisor''));',
      t || '_write_sup', t
    );
  END LOOP;
END $$;

-- Downtime reasons & Work orders (operator, supervisor, admin)
DO $$
DECLARE
  t text;
  op_sup_tables text[] := ARRAY['downtime_reasons', 'work_orders'];
BEGIN
  FOREACH t IN ARRAY op_sup_tables LOOP
    EXECUTE format('DROP POLICY IF EXISTS %I ON public.%I;', t || '_write_opsup', t);
    EXECUTE format(
      'CREATE POLICY %I ON public.%I FOR ALL TO authenticated USING (public.get_my_role() IN (''admin'', ''supervisor'', ''operator'')) WITH CHECK (public.get_my_role() IN (''admin'', ''supervisor'', ''operator''));',
      t || '_write_opsup', t
    );
  END LOOP;
END $$;

-- Costing & Orders tables (accountant, supervisor, admin)
DO $$
DECLARE
  t text;
  fin_tables text[] := ARRAY[
    'cost_inputs', 'customers', 'orders', 'order_lines', 'order_allocations'
  ];
BEGIN
  FOREACH t IN ARRAY fin_tables LOOP
    EXECUTE format('DROP POLICY IF EXISTS %I ON public.%I;', t || '_write_fin', t);
    EXECUTE format(
      'CREATE POLICY %I ON public.%I FOR ALL TO authenticated USING (public.get_my_role() IN (''admin'', ''accountant'', ''supervisor'')) WITH CHECK (public.get_my_role() IN (''admin'', ''accountant'', ''supervisor''));',
      t || '_write_fin', t
    );
  END LOOP;
END $$;

-- Settings (admin & supervisor)
DROP POLICY IF EXISTS "settings_write_admin" ON public.settings;
CREATE POLICY "settings_write_admin" ON public.settings
  FOR UPDATE TO authenticated
  USING ( public.get_my_role() IN ('admin', 'supervisor') )
  WITH CHECK ( public.get_my_role() IN ('admin', 'supervisor') );

-- -----------------------------------------------------------------------------
-- 7. Private Storage Bucket "raw-logs" & Storage RLS Policies
-- -----------------------------------------------------------------------------
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'raw-logs',
  'raw-logs',
  false,
  52428800, -- 50 MB limit
  ARRAY['text/csv', 'text/plain', 'application/csv', 'application/vnd.ms-excel']
)
ON CONFLICT (id) DO UPDATE SET
  public = false,
  file_size_limit = 52428800;

DROP POLICY IF EXISTS "raw_logs_select_auth" ON storage.objects;
CREATE POLICY "raw_logs_select_auth" ON storage.objects
  FOR SELECT TO authenticated
  USING ( bucket_id = 'raw-logs' AND (SELECT auth.uid()) IS NOT NULL );

DROP POLICY IF EXISTS "raw_logs_insert_ingest" ON storage.objects;
CREATE POLICY "raw_logs_insert_ingest" ON storage.objects
  FOR INSERT TO authenticated
  WITH CHECK (
    bucket_id = 'raw-logs'
    AND public.get_my_role() IN ('admin', 'supervisor', 'operator')
  );

DROP POLICY IF EXISTS "raw_logs_update_ingest" ON storage.objects;
CREATE POLICY "raw_logs_update_ingest" ON storage.objects
  FOR UPDATE TO authenticated
  USING (
    bucket_id = 'raw-logs'
    AND public.get_my_role() IN ('admin', 'supervisor', 'operator')
  )
  WITH CHECK (
    bucket_id = 'raw-logs'
    AND public.get_my_role() IN ('admin', 'supervisor', 'operator')
  );

-- -----------------------------------------------------------------------------
-- 8. Atomic Idempotent Import RPC
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.import_log_payload(p_payload jsonb)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_role text;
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
  -- Verify caller role (allow service_role OR authenticated admin/supervisor/operator)
  IF current_setting('request.jwt.claim.role', true) IS DISTINCT FROM 'service_role' THEN
    v_role := public.get_my_role();
    IF v_role IS NULL OR v_role NOT IN ('admin', 'supervisor', 'operator') THEN
      RAISE EXCEPTION 'Insufficient permissions to import machine logs (role: %)', COALESCE(v_role, 'none');
    END IF;
  END IF;

  SELECT COALESCE(slab_factor, 53) INTO v_slab_factor FROM public.settings WHERE id = 1;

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
    v_filename, v_kind, v_storage_path, v_rows_read, v_rows_accepted, v_rows_rejected, (SELECT auth.uid())
  )
  RETURNING id INTO v_batch_id;

  -- Process operations array
  IF jsonb_typeof(p_payload->'operations') = 'array' THEN
    FOR v_op IN SELECT * FROM jsonb_array_elements(p_payload->'operations') LOOP
      v_op_id := (v_op->>'id')::bigint;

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
        started_at = EXCLUDED.started_at,
        ended_at = COALESCE(EXCLUDED.ended_at, public.operations.ended_at),
        status = EXCLUDED.status,
        batch_id = EXCLUDED.batch_id,
        updated_at = now();

      v_ops_count := v_ops_count + 1;

      -- Upsert operation_details if provided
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

      -- Upsert wire & operation_wire if provided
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

      -- Replace operation_stones if provided (never from machine_log)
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

      -- Upsert machine_jobs if provided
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

  -- Process steps array (idempotent per operation_id)
  IF jsonb_typeof(p_payload->'steps') = 'array' AND jsonb_array_length(p_payload->'steps') > 0 THEN
    DELETE FROM public.operation_steps
    WHERE operation_id IN (
      SELECT DISTINCT (s->>'operation_id')::bigint
      FROM jsonb_array_elements(p_payload->'steps') s
      WHERE s ? 'operation_id'
    );

    FOR v_step IN SELECT * FROM jsonb_array_elements(p_payload->'steps') LOOP
      v_op_id := (v_step->>'operation_id')::bigint;
      -- Ensure operation exists if steps uploaded before operations log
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

  -- Process telemetry array (idempotent per operation_id)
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

  -- Process data_checks (replace Open checks for affected operations)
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

REVOKE ALL ON FUNCTION public.import_log_payload(jsonb) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.import_log_payload(jsonb) TO authenticated;

-- -----------------------------------------------------------------------------
-- 9. Idempotent Master Seed (Stones, Aliases, Grooves, Alert Rules, Cost Inputs)
--    NO demo operations in production seeds (per HARD RULES)
-- -----------------------------------------------------------------------------
INSERT INTO public.stones (name, aliases, hardness)
VALUES
  ('Volax', ARRAY['Volakas', 'Volaks', 'Volks', 'فولاكس'], 4.5),
  ('Botticino', ARRAY['Bottocino', 'بوتشينو'], 5.5),
  ('Daino', ARRAY['Dyno', 'Daino Reale', 'داينو'], 5.5),
  ('Turkish Piatra Gray', ARRAY['Turkish Piatra Grey', 'Pietra Grey', 'Piatra Gray'], 6.0),
  ('Sunny Menia', ARRAY['Sunny', 'صنى المنيا'], 5.0),
  ('Silvia', ARRAY['سيلفيا'], 5.0),
  ('Galala', ARRAY['Galala Extra', 'جلالة'], 6.0),
  ('Sinai Pearl', ARRAY['Triesta', 'تريستا'], 6.5),
  ('Carrara', ARRAY['Bianco Carrara', 'كراره'], 5.0),
  ('Statuario', ARRAY['ستاتواريو'], 5.5),
  ('Calacatta', ARRAY['كلاكاتا'], 5.5),
  ('Crema Marfil', ARRAY['كريما مارفيل'], 5.0),
  ('Emperador Dark', ARRAY['امبرادور غامق'], 6.0),
  ('Emperador Light', ARRAY['امبرادور فاتح'], 5.5),
  ('Brescia', ARRAY['Brecia', 'بريشيا'], 6.0),
  ('Serpeggiante', ARRAY['سربجنتي'], 5.5)
ON CONFLICT (name) DO UPDATE SET
  aliases = EXCLUDED.aliases,
  hardness = COALESCE(public.stones.hardness, EXCLUDED.hardness);

INSERT INTO public.roller_grooves (groove_set, max_uses, manual_offset_uses, status, notes)
VALUES
  (1, 30, 0, 'active', 'Groove slot 1 — standard 20mm pitch'),
  (2, 30, 0, 'active', 'Groove slot 2 — standard 20mm pitch'),
  (3, 30, 0, 'active', 'Groove slot 3 — standard 20mm pitch'),
  (4, 30, 0, 'active', 'Groove slot 4 — standard 20mm pitch'),
  (5, 30, 0, 'active', 'Groove slot 5 — standard 20mm pitch'),
  (6, 30, 0, 'active', 'Groove slot 6 — standard 20mm pitch')
ON CONFLICT (groove_set) DO NOTHING;

INSERT INTO public.machine_alert_rules (metric_key, label, unit, warn_threshold, crit_threshold, enabled)
VALUES
  ('max_bearing_temp_c', 'Main Drive Bearing Temperature', '°C', 60.0, 75.0, true),
  ('max_motor_temp_c', 'Main Drive Motor Winding Temp', '°C', 65.0, 80.0, true),
  ('mean_main_torque', 'Main Drive Motor Torque Load', '%', 80.0, 95.0, true),
  ('tension_deviation_n', 'Wire Tension Setpoint Deviation', 'N', 12.0, 25.0, true),
  ('dancer_amplitude', 'Dancer Arm Oscillation Amplitude', 'deg', 4.0, 8.0, true)
ON CONFLICT (metric_key) DO NOTHING;

INSERT INTO public.inventory_locations (code, name, zone_type)
VALUES
  ('WH-WIRE-01', 'Diamond Wire Vault A', 'warehouse'),
  ('WH-SPARE-01', 'Mechanical Spares & Rollers', 'warehouse'),
  ('SAW-BAY-01', 'Multi-Wire Saw Bay MWS-01', 'saw_bay'),
  ('YARD-BLK-01', 'Raw Block Gantry Yard', 'quarry_yard')
ON CONFLICT (code) DO NOTHING;

-- Insert default global cost inputs row (stone_id IS NULL)
INSERT INTO public.cost_inputs (
  stone_id, wire_price_per_m, electricity_price_per_kwh, labour_rate_per_h, depreciation_per_h, selling_price_per_m2
)
SELECT NULL, 18.50, 0.14, 32.00, 45.00, 68.00
WHERE NOT EXISTS (SELECT 1 FROM public.cost_inputs WHERE stone_id IS NULL);

