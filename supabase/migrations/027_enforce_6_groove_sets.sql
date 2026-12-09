-- =============================================================================
-- WireCut OS — Migration 027: Enforce 6 Groove Sets (Not 7) on 736-Groove Drums
-- Reverts migration 021's legacy 7-set / 21.7 mm upgrade back to the actual
-- factory setup: 6 interleaved sets (6 × 3.1 mm = 18.6 mm spacing, 18 mm slab)
-- on Changsha Beto DX3623J.80.5-22 (736 grooves, Ø273 core).
-- =============================================================================

-- 1. Update machines default/configured groove_sets_count from 7 -> 6
UPDATE public.machines
SET groove_sets_count = 6
WHERE groove_sets_count = 7;

-- 2. Update existing roller_drums from 7 sets -> 6 sets (DX3623J.80.5-22)
UPDATE public.roller_drums
SET
  groove_sets_count = 6,
  drawing_no = 'DX3623J.80.5-22',
  core_diameter_mm = 273,
  updated_at = now()
WHERE groove_sets_count = 7;

-- 3. Update roller_groove_sets pitch/thickness from 21.7mm/20mm -> 18.6mm/18mm
UPDATE public.roller_groove_sets
SET
  pitch_mm = 18.6,
  target_slab_thickness_mm = 18,
  updated_at = now()
WHERE pitch_mm = 21.7
  AND target_slab_thickness_mm = 20;

-- 4. Remove unused Set #7 rows (safe: skips any row referenced by an operation)
DELETE FROM public.roller_groove_sets rgs
WHERE rgs.groove_set = 7
  AND NOT EXISTS (
    SELECT 1
    FROM public.operation_details od
    WHERE od.groove_set_id = rgs.id
  );
