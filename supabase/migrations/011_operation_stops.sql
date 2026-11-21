-- =============================================================================
-- WireCut OS — Migration 011: Persisted In-Operation Stops per Operation
-- Stores every in-operation stoppage (`Stopped At -> Resumed At`, duration,
-- cut depth, category, reason) for both machine-log telemetry operations and
-- manually entered / operator-sheet operations.
-- =============================================================================

CREATE TABLE IF NOT EXISTS public.operation_stops (
  id bigserial PRIMARY KEY,
  operation_id bigint NOT NULL REFERENCES public.operations(id) ON DELETE CASCADE,
  stop_no integer NOT NULL,
  stopped_at text NOT NULL,
  resumed_at text NOT NULL,
  duration_min numeric NOT NULL DEFAULT 0 CHECK (duration_min >= 0),
  feed_pos_mm numeric,
  category text NOT NULL DEFAULT 'Unclassified',
  reason text,
  source text NOT NULL DEFAULT 'manual' CHECK (source IN ('telemetry', 'manual')),
  created_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  updated_at timestamp without time zone NOT NULL DEFAULT now(),
  created_at timestamp without time zone NOT NULL DEFAULT now(),
  UNIQUE (operation_id, stop_no)
);

CREATE INDEX IF NOT EXISTS idx_operation_stops_op_id
  ON public.operation_stops (operation_id, stop_no);

ALTER TABLE public.operation_stops ENABLE ROW LEVEL SECURITY;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.operation_stops TO authenticated;
GRANT USAGE, SELECT ON SEQUENCE public.operation_stops_id_seq TO authenticated;

DROP POLICY IF EXISTS "operation_stops_select_auth" ON public.operation_stops;
CREATE POLICY "operation_stops_select_auth" ON public.operation_stops
  FOR SELECT TO authenticated
  USING (public.get_my_role() IS NOT NULL);

DROP POLICY IF EXISTS "operation_stops_insert_opsup" ON public.operation_stops;
CREATE POLICY "operation_stops_insert_opsup" ON public.operation_stops
  FOR INSERT TO authenticated
  WITH CHECK ((SELECT public.get_my_role()) IN ('admin', 'supervisor', 'operator'));

DROP POLICY IF EXISTS "operation_stops_update_opsup" ON public.operation_stops;
CREATE POLICY "operation_stops_update_opsup" ON public.operation_stops
  FOR UPDATE TO authenticated
  USING ((SELECT public.get_my_role()) IN ('admin', 'supervisor', 'operator'))
  WITH CHECK ((SELECT public.get_my_role()) IN ('admin', 'supervisor', 'operator'));

DROP POLICY IF EXISTS "operation_stops_delete_opsup" ON public.operation_stops;
CREATE POLICY "operation_stops_delete_opsup" ON public.operation_stops
  FOR DELETE TO authenticated
  USING ((SELECT public.get_my_role()) IN ('admin', 'supervisor', 'operator'));

DROP TRIGGER IF EXISTS trg_audit_operation_stops ON public.operation_stops;
CREATE TRIGGER trg_audit_operation_stops
  AFTER INSERT OR UPDATE OR DELETE ON public.operation_stops
  FOR EACH ROW EXECUTE FUNCTION public.record_audit_log();
