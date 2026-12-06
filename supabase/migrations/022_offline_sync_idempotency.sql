-- =============================================================================
-- WireCut OS — Migration 022: Offline Sync Idempotency Receipts
-- =============================================================================
-- Guarantees that retrying an offline queued mutation (operator shift handover,
-- downtime reason, or groove cut row) after a mid-request network drop NEVER
-- creates duplicate records on the server.
-- =============================================================================

CREATE TABLE IF NOT EXISTS public.offline_sync_receipts (
  client_id text PRIMARY KEY,
  mutation_type text NOT NULL CHECK (
    mutation_type IN ('operator_shift', 'downtime_reason', 'groove_cut_row')
  ),
  user_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  result_json jsonb,
  created_at timestamp without time zone NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_offline_sync_receipts_created_at
  ON public.offline_sync_receipts (created_at DESC);

CREATE INDEX IF NOT EXISTS idx_offline_sync_receipts_user_id
  ON public.offline_sync_receipts (user_id);

ALTER TABLE public.offline_sync_receipts ENABLE ROW LEVEL SECURITY;

GRANT SELECT, INSERT ON public.offline_sync_receipts TO authenticated;

DROP POLICY IF EXISTS "offline_sync_receipts_select_opsup" ON public.offline_sync_receipts;
CREATE POLICY "offline_sync_receipts_select_opsup"
  ON public.offline_sync_receipts
  FOR SELECT TO authenticated
  USING ((SELECT public.get_my_role()) IN ('admin', 'supervisor', 'operator'));

DROP POLICY IF EXISTS "offline_sync_receipts_insert_opsup" ON public.offline_sync_receipts;
CREATE POLICY "offline_sync_receipts_insert_opsup"
  ON public.offline_sync_receipts
  FOR INSERT TO authenticated
  WITH CHECK ((SELECT public.get_my_role()) IN ('admin', 'supervisor', 'operator'));
