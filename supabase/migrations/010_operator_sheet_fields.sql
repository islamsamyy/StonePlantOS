-- =============================================================================
-- Migration 008: Operator Paper Sheet Fields
-- Adds missing fields from the factory Single-Cut Paper Log Sheet
-- ("تسجيل عملية قطع واحدة - مكينة السلك 1") cleanly and additively.
-- =============================================================================

ALTER TABLE public.operation_details
  ADD COLUMN IF NOT EXISTS wire_diameter_mm numeric,
  ADD COLUMN IF NOT EXISTS roller_diameter_mm numeric,
  ADD COLUMN IF NOT EXISTS spool_a1_condition text,
  ADD COLUMN IF NOT EXISTS spool_a2_condition text,
  ADD COLUMN IF NOT EXISTS power_after numeric,
  ADD COLUMN IF NOT EXISTS a1_length_end_m numeric,
  ADD COLUMN IF NOT EXISTS a2_length_end_m numeric,
  ADD COLUMN IF NOT EXISTS tables_condition text,
  ADD COLUMN IF NOT EXISTS cut_straightness text,
  ADD COLUMN IF NOT EXISTS cabin_pulleys_condition text,
  ADD COLUMN IF NOT EXISTS roller_condition text;

ALTER TABLE public.operation_stones
  ADD COLUMN IF NOT EXISTS block_owner text;

ALTER TABLE public.operation_steps
  ADD COLUMN IF NOT EXISTS cut_status text,
  ADD COLUMN IF NOT EXISTS recorder_name text;
