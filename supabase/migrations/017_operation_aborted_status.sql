-- ============================================================================
-- Migration 017: Operation Aborted / Incomplete Status + Abort Reason
-- Allows operations where a stone block breaks/shifts/exits or a major fault
-- prevents completion to be classified distinctly as 'aborted' instead of
-- 'completed' or 'running'.
-- ============================================================================

DO $$
DECLARE
  constraint_name text;
BEGIN
  SELECT con.conname INTO constraint_name
  FROM pg_constraint con
  JOIN pg_class rel ON rel.oid = con.conrelid
  JOIN pg_namespace nsp ON nsp.oid = rel.relnamespace
  WHERE nsp.nspname = 'public'
    AND rel.relname = 'operations'
    AND con.contype = 'c'
    AND pg_get_constraintdef(con.oid) ILIKE '%status%';

  IF constraint_name IS NOT NULL THEN
    EXECUTE format('ALTER TABLE public.operations DROP CONSTRAINT %I', constraint_name);
  END IF;
END $$;

ALTER TABLE public.operations
  ADD CONSTRAINT operations_status_check
  CHECK (status IN ('running', 'completed', 'aborted'));

ALTER TABLE public.operations
  ADD COLUMN IF NOT EXISTS abort_reason text;

COMMENT ON COLUMN public.operations.abort_reason IS
  'Reason an operation was marked aborted/incomplete (e.g., Stone pulled out / Block cracked / Wire break / Machine fault).';

-- Fix plant name typo from Marbelila Plant -> Marble Plant
UPDATE public.settings
SET plant_name = 'Marble Plant'
WHERE plant_name = 'Marbelila Plant';
