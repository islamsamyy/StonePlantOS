-- =============================================================================
-- WireCut OS — Migration 023: Lean Manufacturing Suite
-- Tables: andon_calls, smed_changeovers, kaizen_actions, five_s_audits
-- =============================================================================

-- 1. Interactive Andon Calls (Shop-Floor -> Wallboard Escalation)
CREATE TABLE IF NOT EXISTS public.andon_calls (
  id bigserial PRIMARY KEY,
  machine_code text NOT NULL DEFAULT 'MWS-01',
  operation_id bigint REFERENCES public.operations(id) ON DELETE SET NULL,
  call_type text NOT NULL CHECK (
    call_type IN ('maintenance', 'wire_break', 'crane', 'quality', 'safety', 'material')
  ),
  severity text NOT NULL DEFAULT 'warning' CHECK (
    severity IN ('info', 'warning', 'critical')
  ),
  status text NOT NULL DEFAULT 'open' CHECK (
    status IN ('open', 'acknowledged', 'resolved')
  ),
  notes text,
  raised_by text,
  acknowledged_by text,
  acknowledged_at timestamp without time zone,
  resolved_by text,
  resolved_at timestamp without time zone,
  response_min numeric,
  resolution_min numeric,
  created_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at timestamp without time zone NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_andon_calls_status_created
  ON public.andon_calls (status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_andon_calls_machine
  ON public.andon_calls (machine_code, created_at DESC);

ALTER TABLE public.andon_calls ENABLE ROW LEVEL SECURITY;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.andon_calls TO authenticated;
GRANT USAGE, SELECT ON SEQUENCE public.andon_calls_id_seq TO authenticated;

DROP POLICY IF EXISTS "andon_calls_select_auth" ON public.andon_calls;
CREATE POLICY "andon_calls_select_auth" ON public.andon_calls
  FOR SELECT TO authenticated
  USING ((SELECT public.get_my_role()) IS NOT NULL);

DROP POLICY IF EXISTS "andon_calls_write_opsup" ON public.andon_calls;
CREATE POLICY "andon_calls_write_opsup" ON public.andon_calls
  FOR ALL TO authenticated
  USING ((SELECT public.get_my_role()) IN ('admin', 'supervisor', 'operator'))
  WITH CHECK ((SELECT public.get_my_role()) IN ('admin', 'supervisor', 'operator'));

DROP TRIGGER IF EXISTS trg_audit_andon_calls ON public.andon_calls;
CREATE TRIGGER trg_audit_andon_calls
  AFTER INSERT OR UPDATE OR DELETE ON public.andon_calls
  FOR EACH ROW EXECUTE FUNCTION public.record_audit_log();

-- 2. SMED Changeover Logs (Internal vs External Setup Split)
CREATE TABLE IF NOT EXISTS public.smed_changeovers (
  id bigserial PRIMARY KEY,
  machine_code text NOT NULL DEFAULT 'MWS-01',
  prev_operation_id bigint REFERENCES public.operations(id) ON DELETE SET NULL,
  next_operation_id bigint REFERENCES public.operations(id) ON DELETE SET NULL,
  operator_name text,
  target_min numeric NOT NULL DEFAULT 45,
  internal_min numeric NOT NULL DEFAULT 0,
  external_min numeric NOT NULL DEFAULT 0,
  total_min numeric GENERATED ALWAYS AS (ROUND((internal_min + external_min)::numeric, 2)) STORED,
  steps_json jsonb NOT NULL DEFAULT '[]'::jsonb,
  notes text,
  created_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at timestamp without time zone NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_smed_changeovers_created
  ON public.smed_changeovers (created_at DESC);

ALTER TABLE public.smed_changeovers ENABLE ROW LEVEL SECURITY;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.smed_changeovers TO authenticated;
GRANT USAGE, SELECT ON SEQUENCE public.smed_changeovers_id_seq TO authenticated;

DROP POLICY IF EXISTS "smed_changeovers_select_auth" ON public.smed_changeovers;
CREATE POLICY "smed_changeovers_select_auth" ON public.smed_changeovers
  FOR SELECT TO authenticated
  USING ((SELECT public.get_my_role()) IS NOT NULL);

DROP POLICY IF EXISTS "smed_changeovers_write_opsup" ON public.smed_changeovers;
CREATE POLICY "smed_changeovers_write_opsup" ON public.smed_changeovers
  FOR ALL TO authenticated
  USING ((SELECT public.get_my_role()) IN ('admin', 'supervisor', 'operator'))
  WITH CHECK ((SELECT public.get_my_role()) IN ('admin', 'supervisor', 'operator'));

DROP TRIGGER IF EXISTS trg_audit_smed_changeovers ON public.smed_changeovers;
CREATE TRIGGER trg_audit_smed_changeovers
  AFTER INSERT OR UPDATE OR DELETE ON public.smed_changeovers
  FOR EACH ROW EXECUTE FUNCTION public.record_audit_log();

-- 3. Kaizen / 5-Whys / PDCA Continuous Improvement Tracker
CREATE TABLE IF NOT EXISTS public.kaizen_actions (
  id bigserial PRIMARY KEY,
  title text NOT NULL,
  category text NOT NULL DEFAULT 'downtime' CHECK (
    category IN ('downtime', 'wire_wear', 'changeover', 'quality', 'energy', 'safety', '5s')
  ),
  fishbone_cause text NOT NULL DEFAULT 'machine' CHECK (
    fishbone_cause IN ('man', 'machine', 'material', 'method', 'measurement', 'environment')
  ),
  why_1 text,
  why_2 text,
  why_3 text,
  why_4 text,
  why_5 text,
  root_cause text,
  countermeasure text,
  owner_name text,
  due_date date,
  status text NOT NULL DEFAULT 'plan' CHECK (
    status IN ('plan', 'do', 'check', 'act', 'closed')
  ),
  before_kpi text,
  after_kpi text,
  created_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at timestamp without time zone NOT NULL DEFAULT now(),
  updated_at timestamp without time zone NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_kaizen_actions_status
  ON public.kaizen_actions (status, created_at DESC);

ALTER TABLE public.kaizen_actions ENABLE ROW LEVEL SECURITY;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.kaizen_actions TO authenticated;
GRANT USAGE, SELECT ON SEQUENCE public.kaizen_actions_id_seq TO authenticated;

DROP POLICY IF EXISTS "kaizen_actions_select_auth" ON public.kaizen_actions;
CREATE POLICY "kaizen_actions_select_auth" ON public.kaizen_actions
  FOR SELECT TO authenticated
  USING ((SELECT public.get_my_role()) IS NOT NULL);

DROP POLICY IF EXISTS "kaizen_actions_write_opsup" ON public.kaizen_actions;
CREATE POLICY "kaizen_actions_write_opsup" ON public.kaizen_actions
  FOR ALL TO authenticated
  USING ((SELECT public.get_my_role()) IN ('admin', 'supervisor', 'operator'))
  WITH CHECK ((SELECT public.get_my_role()) IN ('admin', 'supervisor', 'operator'));

DROP TRIGGER IF EXISTS trg_audit_kaizen_actions ON public.kaizen_actions;
CREATE TRIGGER trg_audit_kaizen_actions
  AFTER INSERT OR UPDATE OR DELETE ON public.kaizen_actions
  FOR EACH ROW EXECUTE FUNCTION public.record_audit_log();

-- 4. 5S Shop-Floor Audits
CREATE TABLE IF NOT EXISTS public.five_s_audits (
  id bigserial PRIMARY KEY,
  zone text NOT NULL,
  auditor_name text,
  sort_score integer NOT NULL CHECK (sort_score BETWEEN 1 AND 5),
  set_in_order_score integer NOT NULL CHECK (set_in_order_score BETWEEN 1 AND 5),
  shine_score integer NOT NULL CHECK (shine_score BETWEEN 1 AND 5),
  standardize_score integer NOT NULL CHECK (standardize_score BETWEEN 1 AND 5),
  sustain_score integer NOT NULL CHECK (sustain_score BETWEEN 1 AND 5),
  total_score integer GENERATED ALWAYS AS (
    sort_score + set_in_order_score + shine_score + standardize_score + sustain_score
  ) STORED,
  notes text,
  created_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at timestamp without time zone NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_five_s_audits_created
  ON public.five_s_audits (created_at DESC);

ALTER TABLE public.five_s_audits ENABLE ROW LEVEL SECURITY;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.five_s_audits TO authenticated;
GRANT USAGE, SELECT ON SEQUENCE public.five_s_audits_id_seq TO authenticated;

DROP POLICY IF EXISTS "five_s_audits_select_auth" ON public.five_s_audits;
CREATE POLICY "five_s_audits_select_auth" ON public.five_s_audits
  FOR SELECT TO authenticated
  USING ((SELECT public.get_my_role()) IS NOT NULL);

DROP POLICY IF EXISTS "five_s_audits_write_admin_sup" ON public.five_s_audits;
CREATE POLICY "five_s_audits_write_admin_sup" ON public.five_s_audits
  FOR ALL TO authenticated
  USING ((SELECT public.get_my_role()) IN ('admin', 'supervisor', 'operator'))
  WITH CHECK ((SELECT public.get_my_role()) IN ('admin', 'supervisor', 'operator'));

DROP TRIGGER IF EXISTS trg_audit_five_s_audits ON public.five_s_audits;
CREATE TRIGGER trg_audit_five_s_audits
  AFTER INSERT OR UPDATE OR DELETE ON public.five_s_audits
  FOR EACH ROW EXECUTE FUNCTION public.record_audit_log();
