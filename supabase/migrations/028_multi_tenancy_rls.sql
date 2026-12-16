-- =============================================================================
-- WireCut OS — Migration 028: Multi-Tenancy & Row Level Security (RLS)
-- =============================================================================
-- 1. Creates public.tenants & public.memberships for multi-tenant isolation + RBAC.
-- 2. Adds public.current_tenant_id() and public.get_my_tenant_role(uuid).
-- 3. Adds tenant_id + index to all 53 operational tables, backfills a default
--    tenant ('maadi-marble'), and migrates public.settings from singleton id=1
--    to per-tenant rows.
-- 4. Replaces legacy single-tenant RLS policies with strict tenant-isolated
--    policies across tenants, memberships, profiles, and all operational tables.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 1. Core Multi-Tenancy Tables: tenants & memberships
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.tenants (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  slug text UNIQUE NOT NULL,
  name text NOT NULL,
  custom_domain text UNIQUE,
  plan text NOT NULL DEFAULT 'starter',
  limits jsonb NOT NULL DEFAULT '{"max_machines": 2, "max_users": 5}'::jsonb,
  stripe_customer_id text,
  subscription_status text,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.tenants ENABLE ROW LEVEL SECURITY;
GRANT SELECT, UPDATE ON public.tenants TO authenticated;

CREATE TABLE IF NOT EXISTS public.memberships (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  role text NOT NULL CHECK (role IN ('admin', 'supervisor', 'operator', 'accountant', 'viewer')),
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, tenant_id)
);

CREATE INDEX IF NOT EXISTS idx_memberships_user_id ON public.memberships (user_id);
CREATE INDEX IF NOT EXISTS idx_memberships_tenant_id ON public.memberships (tenant_id);

ALTER TABLE public.memberships ENABLE ROW LEVEL SECURITY;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.memberships TO authenticated;

-- -----------------------------------------------------------------------------
-- 2. Tenant Context & Role Helper Functions
-- -----------------------------------------------------------------------------
-- Reads active tenant_id from transaction setting (app.current_tenant_id)
-- or from trusted JWT app_metadata/top-level claim (never user_metadata).
CREATE OR REPLACE FUNCTION public.current_tenant_id()
RETURNS uuid
LANGUAGE sql
STABLE
AS $$
  SELECT COALESCE(
    NULLIF(current_setting('app.current_tenant_id', true), '')::uuid,
    NULLIF(auth.jwt() -> 'app_metadata' ->> 'tenant_id', '')::uuid,
    NULLIF(auth.jwt() ->> 'tenant_id', '')::uuid
  );
$$;

REVOKE ALL ON FUNCTION public.current_tenant_id() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.current_tenant_id() TO authenticated;

CREATE OR REPLACE FUNCTION public.get_my_tenant_role(p_tenant_id uuid)
RETURNS text
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT m.role
  FROM public.memberships m
  JOIN public.tenants t ON t.id = m.tenant_id
  WHERE m.user_id = (SELECT auth.uid())
    AND m.tenant_id = p_tenant_id
    AND m.is_active = true
    AND t.is_active = true
  LIMIT 1;
$$;

REVOKE ALL ON FUNCTION public.get_my_tenant_role(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_my_tenant_role(uuid) TO authenticated;

-- -----------------------------------------------------------------------------
-- 3. Update record_audit_log() to propagate tenant_id into audit_log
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
  v_tenant_id uuid;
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

  v_tenant_id := COALESCE(
    NULLIF(v_new->>'tenant_id', '')::uuid,
    NULLIF(v_old->>'tenant_id', '')::uuid,
    public.current_tenant_id()
  );

  v_actor_id := COALESCE(
    (SELECT auth.uid()),
    NULLIF(current_setting('app.actor_id', true), '')::uuid
  );
  v_actor_role := COALESCE(
    public.get_my_tenant_role(v_tenant_id),
    public.get_my_role(),
    NULLIF(current_setting('app.actor_role', true), '')
  );

  INSERT INTO public.audit_log (tenant_id, actor_id, actor_role, action, table_name, row_id, old_data, new_data)
  VALUES (
    v_tenant_id,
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

REVOKE ALL ON FUNCTION public.record_audit_log() FROM PUBLIC, anon, authenticated;

-- -----------------------------------------------------------------------------
-- 4. Seed Default Tenant, Backfill Memberships & Add tenant_id to All Tables
-- -----------------------------------------------------------------------------
DO $$
DECLARE
  v_default_tenant_id uuid;
  v_tbl text;
  v_tables text[] := ARRAY[
    'ai_conversations',
    'ai_memory_notes',
    'ai_messages',
    'andon_calls',
    'audit_log',
    'cost_inputs',
    'customers',
    'data_checks',
    'downtime_reasons',
    'five_s_audits',
    'inventory_items',
    'inventory_locations',
    'inventory_movements',
    'kaizen_actions',
    'live_telemetry_buffer',
    'machine_alert_rules',
    'machine_jobs',
    'machines',
    'maintenance_tasks',
    'offline_sync_receipts',
    'operation_details',
    'operation_operator_shifts',
    'operation_steps',
    'operation_stones',
    'operation_stops',
    'operation_telemetry_summary',
    'operation_wire',
    'operations',
    'operators',
    'or_runs',
    'order_allocations',
    'order_lines',
    'orders',
    'plant_holidays',
    'quality_records',
    'raw_blocks',
    'roller_drum_units',
    'roller_drums',
    'roller_groove_events',
    'roller_groove_sets',
    'roller_groove_states',
    'roller_grooves',
    'settings',
    'slab_bundles',
    'smed_changeovers',
    'stones',
    'telemetry',
    'upload_batches',
    'wire_guard_events',
    'wire_guard_live_state',
    'wires',
    'work_orders',
    'work_shifts'
  ];
BEGIN
  INSERT INTO public.tenants (slug, name, plan, limits)
  VALUES (
    'maadi-marble',
    'Maadi Marble',
    'enterprise',
    '{"max_machines": 100, "max_users": 100}'::jsonb
  )
  ON CONFLICT (slug) DO UPDATE SET name = EXCLUDED.name
  RETURNING id INTO v_default_tenant_id;

  -- Backfill existing profiles into memberships for the default tenant
  INSERT INTO public.memberships (user_id, tenant_id, role, is_active)
  SELECT p.id, v_default_tenant_id, p.role, p.is_active
  FROM public.profiles p
  ON CONFLICT (user_id, tenant_id) DO NOTHING;

  -- Pass 1: Add tenant_id column to all tables first (so audit_log has tenant_id before triggers fire)
  FOREACH v_tbl IN ARRAY v_tables LOOP
    EXECUTE format(
      'ALTER TABLE public.%I ADD COLUMN IF NOT EXISTS tenant_id uuid REFERENCES public.tenants(id) ON DELETE CASCADE;',
      v_tbl
    );
  END LOOP;

  -- Pass 2: Backfill, enforce NOT NULL + DEFAULT, and create index
  FOREACH v_tbl IN ARRAY v_tables LOOP
    EXECUTE format(
      'UPDATE public.%I SET tenant_id = %L WHERE tenant_id IS NULL;',
      v_tbl,
      v_default_tenant_id
    );
    EXECUTE format(
      'ALTER TABLE public.%I ALTER COLUMN tenant_id SET NOT NULL;',
      v_tbl
    );
    EXECUTE format(
      'ALTER TABLE public.%I ALTER COLUMN tenant_id SET DEFAULT public.current_tenant_id();',
      v_tbl
    );
    EXECUTE format(
      'CREATE INDEX IF NOT EXISTS %I ON public.%I (tenant_id);',
      'idx_' || v_tbl || '_tenant_id',
      v_tbl
    );
  END LOOP;
END $$;

-- audit_log may record global events (e.g. profiles creation via auth trigger)
ALTER TABLE public.audit_log ALTER COLUMN tenant_id DROP NOT NULL;
ALTER TABLE public.audit_log ALTER COLUMN tenant_id DROP DEFAULT;

-- Convert public.settings from singleton id = 1 to one row per tenant_id
ALTER TABLE public.settings DROP CONSTRAINT IF EXISTS settings_id_check;
CREATE SEQUENCE IF NOT EXISTS public.settings_id_seq;
SELECT setval('public.settings_id_seq', COALESCE((SELECT MAX(id) FROM public.settings), 1));
ALTER TABLE public.settings ALTER COLUMN id SET DEFAULT nextval('public.settings_id_seq');

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'uq_settings_tenant_id'
  ) THEN
    ALTER TABLE public.settings ADD CONSTRAINT uq_settings_tenant_id UNIQUE (tenant_id);
  END IF;
END $$;

-- Scope machines primary key to (tenant_id, code) so every factory can use MWS-01
ALTER TABLE public.plant_holidays DROP CONSTRAINT IF EXISTS plant_holidays_machine_code_fkey;
ALTER TABLE public.roller_drums DROP CONSTRAINT IF EXISTS roller_drums_mounted_machine_code_fkey;
ALTER TABLE public.roller_groove_events DROP CONSTRAINT IF EXISTS roller_groove_events_machine_code_fkey;
ALTER TABLE public.ai_conversations DROP CONSTRAINT IF EXISTS ai_conversations_machine_code_fkey;
ALTER TABLE public.ai_memory_notes DROP CONSTRAINT IF EXISTS ai_memory_notes_machine_code_fkey;
ALTER TABLE public.machines DROP CONSTRAINT IF EXISTS machines_pkey;
ALTER TABLE public.machines ADD CONSTRAINT machines_pkey PRIMARY KEY (tenant_id, code);
ALTER TABLE public.plant_holidays ADD CONSTRAINT plant_holidays_machine_code_fkey FOREIGN KEY (tenant_id, machine_code) REFERENCES public.machines(tenant_id, code) ON UPDATE CASCADE ON DELETE SET NULL (machine_code);
ALTER TABLE public.roller_drums ADD CONSTRAINT roller_drums_mounted_machine_code_fkey FOREIGN KEY (tenant_id, mounted_machine_code) REFERENCES public.machines(tenant_id, code) ON UPDATE CASCADE ON DELETE SET NULL (mounted_machine_code);
ALTER TABLE public.roller_groove_events ADD CONSTRAINT roller_groove_events_machine_code_fkey FOREIGN KEY (tenant_id, machine_code) REFERENCES public.machines(tenant_id, code) ON UPDATE CASCADE ON DELETE SET NULL (machine_code);
ALTER TABLE public.ai_conversations ADD CONSTRAINT ai_conversations_machine_code_fkey FOREIGN KEY (tenant_id, machine_code) REFERENCES public.machines(tenant_id, code) ON UPDATE CASCADE ON DELETE SET NULL (machine_code);
ALTER TABLE public.ai_memory_notes ADD CONSTRAINT ai_memory_notes_machine_code_fkey FOREIGN KEY (tenant_id, machine_code) REFERENCES public.machines(tenant_id, code) ON UPDATE CASCADE ON DELETE SET NULL (machine_code);

-- -----------------------------------------------------------------------------
-- 4. RLS Policies for tenants, memberships, and profiles
-- -----------------------------------------------------------------------------
DROP POLICY IF EXISTS "tenants_select_member" ON public.tenants;
CREATE POLICY "tenants_select_member" ON public.tenants
  FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.memberships m
      WHERE m.tenant_id = tenants.id
        AND m.user_id = (SELECT auth.uid())
        AND m.is_active = true
    )
  );

DROP POLICY IF EXISTS "tenants_update_admin" ON public.tenants;
CREATE POLICY "tenants_update_admin" ON public.tenants
  FOR UPDATE TO authenticated
  USING (public.get_my_tenant_role(id) = 'admin')
  WITH CHECK (public.get_my_tenant_role(id) = 'admin');

DROP POLICY IF EXISTS "memberships_select_own_or_admin" ON public.memberships;
CREATE POLICY "memberships_select_own_or_admin" ON public.memberships
  FOR SELECT TO authenticated
  USING (
    user_id = (SELECT auth.uid())
    OR public.get_my_tenant_role(tenant_id) = 'admin'
  );

DROP POLICY IF EXISTS "memberships_insert_admin" ON public.memberships;
CREATE POLICY "memberships_insert_admin" ON public.memberships
  FOR INSERT TO authenticated
  WITH CHECK (public.get_my_tenant_role(tenant_id) = 'admin');

DROP POLICY IF EXISTS "memberships_update_admin" ON public.memberships;
CREATE POLICY "memberships_update_admin" ON public.memberships
  FOR UPDATE TO authenticated
  USING (public.get_my_tenant_role(tenant_id) = 'admin')
  WITH CHECK (public.get_my_tenant_role(tenant_id) = 'admin');

DROP POLICY IF EXISTS "memberships_delete_admin" ON public.memberships;
CREATE POLICY "memberships_delete_admin" ON public.memberships
  FOR DELETE TO authenticated
  USING (public.get_my_tenant_role(tenant_id) = 'admin');

-- Update profiles policies to scope visibility to shared-tenant teammates
DO $$
DECLARE
  pol record;
BEGIN
  FOR pol IN
    SELECT policyname FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'profiles'
  LOOP
    EXECUTE format('DROP POLICY IF EXISTS %I ON public.profiles;', pol.policyname);
  END LOOP;
END $$;

CREATE POLICY "profiles_select_self_or_teammate" ON public.profiles
  FOR SELECT TO authenticated
  USING (
    id = (SELECT auth.uid())
    OR EXISTS (
      SELECT 1
      FROM public.memberships m_self
      JOIN public.memberships m_other ON m_other.tenant_id = m_self.tenant_id
      WHERE m_self.user_id = (SELECT auth.uid())
        AND m_self.is_active = true
        AND m_other.user_id = profiles.id
        AND m_other.is_active = true
    )
  );

CREATE POLICY "profiles_update_self" ON public.profiles
  FOR UPDATE TO authenticated
  USING (id = (SELECT auth.uid()))
  WITH CHECK (id = (SELECT auth.uid()));

-- -----------------------------------------------------------------------------
-- 5. Replace Legacy RLS Policies on All 53 Operational Tables
-- -----------------------------------------------------------------------------
DO $$
DECLARE
  pol record;
  v_tbl text;
  v_all_tables text[] := ARRAY[
    'ai_conversations', 'ai_memory_notes', 'ai_messages', 'andon_calls',
    'audit_log', 'cost_inputs', 'customers', 'data_checks', 'downtime_reasons',
    'five_s_audits', 'inventory_items', 'inventory_locations',
    'inventory_movements', 'kaizen_actions', 'live_telemetry_buffer',
    'machine_alert_rules', 'machine_jobs', 'machines', 'maintenance_tasks',
    'offline_sync_receipts', 'operation_details', 'operation_operator_shifts',
    'operation_steps', 'operation_stones', 'operation_stops',
    'operation_telemetry_summary', 'operation_wire', 'operations', 'operators',
    'or_runs', 'order_allocations', 'order_lines', 'orders', 'plant_holidays',
    'quality_records', 'raw_blocks', 'roller_drum_units', 'roller_drums',
    'roller_groove_events', 'roller_groove_sets', 'roller_groove_states',
    'roller_grooves', 'settings', 'slab_bundles', 'smed_changeovers', 'stones',
    'telemetry', 'upload_batches', 'wire_guard_events',
    'wire_guard_live_state', 'wires', 'work_orders', 'work_shifts'
  ];
  v_admin_sup_tables text[] := ARRAY[
    'machines', 'plant_holidays', 'machine_alert_rules', 'wires', 'stones',
    'work_shifts', 'operators', 'roller_drum_units', 'roller_drums',
    'roller_groove_events', 'roller_groove_sets', 'roller_groove_states',
    'roller_grooves', 'inventory_locations'
  ];
  v_ops_tables text[] := ARRAY[
    'operations', 'operation_details', 'operation_operator_shifts',
    'operation_steps', 'operation_stones', 'operation_stops',
    'operation_telemetry_summary', 'operation_wire', 'downtime_reasons',
    'raw_blocks', 'telemetry', 'live_telemetry_buffer', 'upload_batches',
    'work_orders', 'machine_jobs', 'andon_calls', 'quality_records',
    'slab_bundles', 'smed_changeovers', 'kaizen_actions', 'five_s_audits',
    'maintenance_tasks', 'wire_guard_events', 'wire_guard_live_state',
    'offline_sync_receipts', 'data_checks', 'inventory_items',
    'inventory_movements', 'or_runs'
  ];
  v_acct_tables text[] := ARRAY[
    'customers', 'orders', 'order_lines', 'order_allocations', 'cost_inputs'
  ];
BEGIN
  -- Drop all legacy single-tenant policies on operational tables
  FOREACH v_tbl IN ARRAY v_all_tables LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY;', v_tbl);
    FOR pol IN
      SELECT policyname FROM pg_policies
      WHERE schemaname = 'public' AND tablename = v_tbl
    LOOP
      EXECUTE format('DROP POLICY IF EXISTS %I ON public.%I;', pol.policyname, v_tbl);
    END LOOP;
  END LOOP;

  -- Base SELECT policy for all non-AI operational tables
  FOREACH v_tbl IN ARRAY v_all_tables LOOP
    IF v_tbl NOT IN ('ai_conversations', 'ai_messages', 'ai_memory_notes') THEN
      EXECUTE format($p$
        CREATE POLICY "tenant_isolation_select" ON public.%I
          FOR SELECT TO authenticated
          USING (
            tenant_id = public.current_tenant_id()
            AND public.get_my_tenant_role(tenant_id) IS NOT NULL
          );
      $p$, v_tbl);
    END IF;
  END LOOP;

  -- settings: admin write only
  CREATE POLICY "tenant_isolation_write_admin" ON public.settings
    FOR ALL TO authenticated
    USING (
      tenant_id = public.current_tenant_id()
      AND public.get_my_tenant_role(tenant_id) = 'admin'
    )
    WITH CHECK (
      tenant_id = public.current_tenant_id()
      AND public.get_my_tenant_role(tenant_id) = 'admin'
    );

  -- Admin + Supervisor tables
  FOREACH v_tbl IN ARRAY v_admin_sup_tables LOOP
    EXECUTE format($p$
      CREATE POLICY "tenant_isolation_write_admin_sup" ON public.%I
        FOR ALL TO authenticated
        USING (
          tenant_id = public.current_tenant_id()
          AND public.get_my_tenant_role(tenant_id) IN ('admin', 'supervisor')
        )
        WITH CHECK (
          tenant_id = public.current_tenant_id()
          AND public.get_my_tenant_role(tenant_id) IN ('admin', 'supervisor')
        );
    $p$, v_tbl);
  END LOOP;

  -- Operations / Operator tables (admin, supervisor, operator)
  FOREACH v_tbl IN ARRAY v_ops_tables LOOP
    EXECUTE format($p$
      CREATE POLICY "tenant_isolation_write_ops" ON public.%I
        FOR ALL TO authenticated
        USING (
          tenant_id = public.current_tenant_id()
          AND public.get_my_tenant_role(tenant_id) IN ('admin', 'supervisor', 'operator')
        )
        WITH CHECK (
          tenant_id = public.current_tenant_id()
          AND public.get_my_tenant_role(tenant_id) IN ('admin', 'supervisor', 'operator')
        );
    $p$, v_tbl);
  END LOOP;

  -- Commercial / Accounting tables (admin, supervisor, accountant)
  FOREACH v_tbl IN ARRAY v_acct_tables LOOP
    EXECUTE format($p$
      CREATE POLICY "tenant_isolation_write_acct" ON public.%I
        FOR ALL TO authenticated
        USING (
          tenant_id = public.current_tenant_id()
          AND public.get_my_tenant_role(tenant_id) IN ('admin', 'supervisor', 'accountant')
        )
        WITH CHECK (
          tenant_id = public.current_tenant_id()
          AND public.get_my_tenant_role(tenant_id) IN ('admin', 'supervisor', 'accountant')
        );
    $p$, v_tbl);
  END LOOP;

  -- AI conversations & messages (user-owned + tenant-isolated)
  CREATE POLICY "tenant_isolation_ai_conversations" ON public.ai_conversations
    FOR ALL TO authenticated
    USING (
      tenant_id = public.current_tenant_id()
      AND public.get_my_tenant_role(tenant_id) IN ('admin', 'supervisor', 'accountant')
      AND user_id = (SELECT auth.uid())
    )
    WITH CHECK (
      tenant_id = public.current_tenant_id()
      AND public.get_my_tenant_role(tenant_id) IN ('admin', 'supervisor', 'accountant')
      AND user_id = (SELECT auth.uid())
    );

  CREATE POLICY "tenant_isolation_ai_messages" ON public.ai_messages
    FOR ALL TO authenticated
    USING (
      tenant_id = public.current_tenant_id()
      AND public.get_my_tenant_role(tenant_id) IN ('admin', 'supervisor', 'accountant')
      AND EXISTS (
        SELECT 1 FROM public.ai_conversations c
        WHERE c.id = ai_messages.conversation_id
          AND c.tenant_id = ai_messages.tenant_id
          AND c.user_id = (SELECT auth.uid())
      )
    )
    WITH CHECK (
      tenant_id = public.current_tenant_id()
      AND public.get_my_tenant_role(tenant_id) IN ('admin', 'supervisor', 'accountant')
      AND EXISTS (
        SELECT 1 FROM public.ai_conversations c
        WHERE c.id = ai_messages.conversation_id
          AND c.tenant_id = ai_messages.tenant_id
          AND c.user_id = (SELECT auth.uid())
      )
    );

  CREATE POLICY "tenant_isolation_ai_memory_select" ON public.ai_memory_notes
    FOR SELECT TO authenticated
    USING (
      tenant_id = public.current_tenant_id()
      AND public.get_my_tenant_role(tenant_id) IN ('admin', 'supervisor', 'accountant')
      AND (scope = 'plant' OR created_by = (SELECT auth.uid()))
    );

  CREATE POLICY "tenant_isolation_ai_memory_write" ON public.ai_memory_notes
    FOR ALL TO authenticated
    USING (
      tenant_id = public.current_tenant_id()
      AND public.get_my_tenant_role(tenant_id) IN ('admin', 'supervisor', 'accountant')
      AND (
        created_by = (SELECT auth.uid())
        OR (public.get_my_tenant_role(tenant_id) = 'admin' AND scope = 'plant')
      )
    )
    WITH CHECK (
      tenant_id = public.current_tenant_id()
      AND public.get_my_tenant_role(tenant_id) IN ('admin', 'supervisor', 'accountant')
      AND (
        created_by = (SELECT auth.uid())
        OR (public.get_my_tenant_role(tenant_id) = 'admin' AND scope = 'plant')
      )
    );
END $$;
