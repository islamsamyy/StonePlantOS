-- =============================================================================
-- WireCut OS — Migration 024: Wire Break Guard & Live Telemetry Early Warning
-- Tables: live_telemetry_buffer, wire_guard_live_state, wire_guard_events
-- Alterations: operation_telemetry_summary.wire_stability,
--              machines.wire_guard_config, andon_calls.call_type ('wire_break_risk')
-- =============================================================================

-- 1. Extend operation_telemetry_summary with compact wire stability summary
ALTER TABLE public.operation_telemetry_summary
  ADD COLUMN IF NOT EXISTS wire_stability jsonb NOT NULL DEFAULT '{}'::jsonb;

-- 2. Optional per-machine threshold override on public.machines
ALTER TABLE public.machines
  ADD COLUMN IF NOT EXISTS wire_guard_config jsonb;

-- 3. Isolate automated preventive wire-break alerts from confirmed wire_break stops
ALTER TABLE public.andon_calls
  DROP CONSTRAINT IF EXISTS andon_calls_call_type_check;

ALTER TABLE public.andon_calls
  ADD CONSTRAINT andon_calls_call_type_check CHECK (
    call_type IN (
      'maintenance',
      'wire_break',
      'wire_break_risk',
      'crane',
      'quality',
      'safety',
      'material'
    )
  );

-- 4. Short-lived 5-second raw telemetry ring buffer for stateless Vercel live ingestion
CREATE TABLE IF NOT EXISTS public.live_telemetry_buffer (
  id bigserial PRIMARY KEY,
  operation_id bigint NOT NULL REFERENCES public.operations(id) ON DELETE CASCADE,
  machine_code text NOT NULL DEFAULT 'MWS-01',
  ts timestamp without time zone NOT NULL,
  channels jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamp without time zone NOT NULL DEFAULT now(),
  UNIQUE (operation_id, ts)
);

CREATE INDEX IF NOT EXISTS idx_live_telem_buffer_op_ts
  ON public.live_telemetry_buffer (operation_id, ts DESC);

ALTER TABLE public.live_telemetry_buffer ENABLE ROW LEVEL SECURITY;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.live_telemetry_buffer TO authenticated;
GRANT USAGE, SELECT ON SEQUENCE public.live_telemetry_buffer_id_seq TO authenticated;

DROP POLICY IF EXISTS "live_telem_buffer_select_auth" ON public.live_telemetry_buffer;
CREATE POLICY "live_telem_buffer_select_auth" ON public.live_telemetry_buffer
  FOR SELECT TO authenticated
  USING ((SELECT public.get_my_role()) IS NOT NULL);

DROP POLICY IF EXISTS "live_telem_buffer_write_opsup" ON public.live_telemetry_buffer;
CREATE POLICY "live_telem_buffer_write_opsup" ON public.live_telemetry_buffer
  FOR ALL TO authenticated
  USING ((SELECT public.get_my_role()) IN ('admin', 'supervisor', 'operator'))
  WITH CHECK ((SELECT public.get_my_role()) IN ('admin', 'supervisor', 'operator'));

-- 5. Per-operation live debounce streak, latest risk snapshot, and cooldown state
CREATE TABLE IF NOT EXISTS public.wire_guard_live_state (
  operation_id bigint PRIMARY KEY REFERENCES public.operations(id) ON DELETE CASCADE,
  machine_code text NOT NULL DEFAULT 'MWS-01',
  consecutive_crit_windows integer NOT NULL DEFAULT 0,
  consecutive_multi_crit_windows integer NOT NULL DEFAULT 0,
  consecutive_extreme_windows integer NOT NULL DEFAULT 0,
  last_sample_ts timestamp without time zone,
  last_risk_score numeric NOT NULL DEFAULT 0,
  last_risk_level text NOT NULL DEFAULT 'safe' CHECK (
    last_risk_level IN ('safe', 'watch', 'warning', 'critical')
  ),
  last_signals_json jsonb NOT NULL DEFAULT '{}'::jsonb,
  last_andon_at timestamp without time zone,
  updated_at timestamp without time zone NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_wire_guard_live_state_machine
  ON public.wire_guard_live_state (machine_code, updated_at DESC);

ALTER TABLE public.wire_guard_live_state ENABLE ROW LEVEL SECURITY;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.wire_guard_live_state TO authenticated;

DROP POLICY IF EXISTS "wire_guard_live_state_select_auth" ON public.wire_guard_live_state;
CREATE POLICY "wire_guard_live_state_select_auth" ON public.wire_guard_live_state
  FOR SELECT TO authenticated
  USING ((SELECT public.get_my_role()) IS NOT NULL);

DROP POLICY IF EXISTS "wire_guard_live_state_write_opsup" ON public.wire_guard_live_state;
CREATE POLICY "wire_guard_live_state_write_opsup" ON public.wire_guard_live_state
  FOR ALL TO authenticated
  USING ((SELECT public.get_my_role()) IN ('admin', 'supervisor', 'operator'))
  WITH CHECK ((SELECT public.get_my_role()) IN ('admin', 'supervisor', 'operator'));

-- 6. Persistent log of live & CSV-detected Wire Break Guard events / Near-Misses
CREATE TABLE IF NOT EXISTS public.wire_guard_events (
  id bigserial PRIMARY KEY,
  operation_id bigint REFERENCES public.operations(id) ON DELETE CASCADE,
  machine_code text NOT NULL DEFAULT 'MWS-01',
  source text NOT NULL CHECK (source IN ('live', 'csv_ingest')),
  risk_score numeric NOT NULL,
  risk_level text NOT NULL CHECK (risk_level IN ('watch', 'warning', 'critical')),
  depth_mm numeric,
  signals_json jsonb NOT NULL DEFAULT '{}'::jsonb,
  reasons_en text[] NOT NULL DEFAULT '{}',
  reasons_ar text[] NOT NULL DEFAULT '{}',
  recommended_action_en text,
  recommended_action_ar text,
  andon_call_id bigint REFERENCES public.andon_calls(id) ON DELETE SET NULL,
  triggered_at timestamp without time zone NOT NULL DEFAULT now(),
  created_at timestamp without time zone NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_wire_guard_events_machine_triggered
  ON public.wire_guard_events (machine_code, triggered_at DESC);

CREATE INDEX IF NOT EXISTS idx_wire_guard_events_op_triggered
  ON public.wire_guard_events (operation_id, triggered_at DESC);

ALTER TABLE public.wire_guard_events ENABLE ROW LEVEL SECURITY;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.wire_guard_events TO authenticated;
GRANT USAGE, SELECT ON SEQUENCE public.wire_guard_events_id_seq TO authenticated;

DROP POLICY IF EXISTS "wire_guard_events_select_auth" ON public.wire_guard_events;
CREATE POLICY "wire_guard_events_select_auth" ON public.wire_guard_events
  FOR SELECT TO authenticated
  USING ((SELECT public.get_my_role()) IS NOT NULL);

DROP POLICY IF EXISTS "wire_guard_events_write_opsup" ON public.wire_guard_events;
CREATE POLICY "wire_guard_events_write_opsup" ON public.wire_guard_events
  FOR ALL TO authenticated
  USING ((SELECT public.get_my_role()) IN ('admin', 'supervisor', 'operator'))
  WITH CHECK ((SELECT public.get_my_role()) IN ('admin', 'supervisor', 'operator'));

-- 7. Ensure Realtime publication emits instant push events for stop alerts
DO $$
BEGIN
  ALTER PUBLICATION supabase_realtime ADD TABLE public.andon_calls;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$
BEGIN
  ALTER PUBLICATION supabase_realtime ADD TABLE public.wire_guard_events;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$
BEGIN
  ALTER PUBLICATION supabase_realtime ADD TABLE public.wire_guard_live_state;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
