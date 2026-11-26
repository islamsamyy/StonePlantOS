-- =============================================================================
-- WireCut OS — Migration 015: Precomputed Operation Telemetry Summary Table
-- =============================================================================
-- Eliminates 10,000-row raw telemetry JSONB scans on /dashboard and
-- /dashboard/downtime by persisting per-operation summary metrics at ingest
-- time (and via scripts/backfill-telemetry-summary.ts for historical runs).
-- =============================================================================

CREATE TABLE IF NOT EXISTS public.operation_telemetry_summary (
  operation_id bigint PRIMARY KEY REFERENCES public.operations(id) ON DELETE CASCADE,
  telemetry_points_count integer NOT NULL DEFAULT 0,
  elapsed_minutes numeric NOT NULL DEFAULT 0,
  active_cutting_minutes numeric NOT NULL DEFAULT 0,
  in_operation_stop_minutes numeric NOT NULL DEFAULT 0,
  retraction_minutes numeric NOT NULL DEFAULT 0,
  stop_count integer NOT NULL DEFAULT 0,
  avg_line_speed_m_s numeric,
  recipe_line_speed_m_s numeric,
  adherence_pct numeric,
  spool_a1_end_m numeric,
  spool_a2_end_m numeric,
  spool_wire_used_m numeric,
  direction_changed boolean NOT NULL DEFAULT false,
  motor_peaks jsonb NOT NULL DEFAULT '[]'::jsonb,
  in_op_stops jsonb NOT NULL DEFAULT '[]'::jsonb,
  computed_at timestamp without time zone NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_op_telem_summary_computed_at
  ON public.operation_telemetry_summary (computed_at DESC);

ALTER TABLE public.operation_telemetry_summary ENABLE ROW LEVEL SECURITY;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.operation_telemetry_summary TO authenticated;

DROP POLICY IF EXISTS "op_telem_summary_select_auth" ON public.operation_telemetry_summary;
CREATE POLICY "op_telem_summary_select_auth" ON public.operation_telemetry_summary
  FOR SELECT TO authenticated
  USING ((SELECT public.get_my_role()) IS NOT NULL);

DROP POLICY IF EXISTS "op_telem_summary_write_opsup" ON public.operation_telemetry_summary;
CREATE POLICY "op_telem_summary_write_opsup" ON public.operation_telemetry_summary
  FOR ALL TO authenticated
  USING ((SELECT public.get_my_role()) IN ('admin', 'supervisor', 'operator'))
  WITH CHECK ((SELECT public.get_my_role()) IN ('admin', 'supervisor', 'operator'));
