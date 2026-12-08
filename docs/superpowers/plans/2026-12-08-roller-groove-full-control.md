# Roller & Groove Full Control Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Deliver 4-drum × 736-groove × 6-set full groove control with centered-block wear heatmaps, cut planning & conflict detection, and `DX3623J.80.5-22` engineering spec alignment.

**Architecture:** Relational Hybrid — keep `roller_drums` as the 4-piece assembly (preserving full backward compatibility with `/dashboard/grooves` and `/dashboard/groove-sheet`), add `roller_drum_units` (4 synchronized drums with offsets `1 / 3 / 5 / 5`) and sparse `roller_groove_states` (individual groove overrides/defects), compute centered-block wear dynamically in a pure TypeScript math engine (`lib/roller-groove-map.ts`), and render an interactive 4-drum ruler & zoomed inspector (`RollerGrooveMapPanel`).

**Tech Stack:** Next.js 16 (App Router, React 19, TypeScript), Supabase Postgres (RLS + SECURITY DEFINER RPCs), Tailwind CSS 4, Zod 4, Vitest 4.

**Spec:** `docs/superpowers/specs/2026-12-08-roller-groove-full-control-design.md`

## Global Constraints
- Blueprint `DX3623J.80.5-22`: OD `330 mm` (`±0.02 mm` 4-piece match), core `273 mm`, total length `2410 ± 0.05 mm`, coating `2300 mm`, end face margin `55 ± 0.05 mm`, first groove offset `10 ± 0.05 mm`, grooved span `735 × 3.1 = 2278.50 mm` (`736` grooves), pitch `3.10 ± 0.02 mm`, depth `1.20 ± 0.01 mm`, angle `75°`, radius `R0.35 ± 0.01 mm`.
- Default sets: `6` interleaved sets (`step = 6`, `18.6 mm` spacing → `18 mm` slab); Set 1 start offsets: `right_upper = 1`, `left_upper = 3`, `left_lower = 5`, `right_lower = 5`.
- Never delete existing Set #7 rows that have linked operations; preserve 100% backward compatibility with existing views and offline sync.
- Physical groove ruler (`G#1 → G#736`) remains LTR even in Arabic RTL UI.

## Review Focus
- `slabsCount` larger than set capacity (`> 122` or `> 123`) or `<= 0`: must clamp cleanly without out-of-bounds indices.
- `centerOffsetGrooves` pushing the block past the left or right edge of the drum: must clamp strictly within `[0, M - K]`.
- Existing drum assemblies created before migration 026 (or missing `roller_drum_units` rows if migration hasn't been applied yet): UI must gracefully synthesize default 4 units in-memory for visualization while prompting migration for writes.
- Operations with `status = 'aborted'` or `started_at <= last_regrooved_at`: must be excluded from active wear heatmap counts.
- Existing unit tests in `tests/groove-sheet.test.ts`: must remain green when `BETO_DX3623J_SPECS` updates to `DX3623J.80.5-22`.

---

### Task 1: Supabase Migration `026_roller_groove_full_control.sql`
**Files:**
- Create: `supabase/migrations/026_roller_groove_full_control.sql`
- Modify: `lib/database.types.ts` (if typed tables/RPCs are declared there)

**Steps:**
- [ ] Add blueprint geometry columns to `roller_drums` (`total_length_mm`, `coating_length_mm`, `first_groove_offset_mm`, `end_face_margin_mm`) and update defaults (`DX3623J.80.5-22`, `core_diameter_mm = 273`, `groove_sets_count = 6`, `pitch_mm = 18.6`, `target_slab_thickness_mm = 18`).
- [ ] Add `block_center_offset_grooves smallint NOT NULL DEFAULT 0` to `operation_details`.
- [ ] Create `roller_drum_units` and `roller_groove_states` tables with indexes, RLS policies, grants, audit triggers, backfill for existing drums, and auto-seed trigger for newly inserted drums.
- [ ] Create `upsert_roller_groove_states` and `update_roller_drum_units_diameters` SECURITY DEFINER RPCs, and update `log_roller_groove_event` to reset `roller_groove_states` on full-drum `regroove` / `recoat`.

### Task 2: Pure Engineering & Centered-Block Math Library (`lib/roller-groove-map.ts`) + Unit Tests
**Files:**
- Create: `lib/roller-groove-map.ts`
- Modify: `lib/groove-sheet.ts` (align `BETO_DX3623J_SPECS` to `DX3623J.80.5-22` & add `18 mm` support)
- Create: `tests/roller-groove-map.test.ts`
- Check/Update: `tests/groove-sheet.test.ts`

**Steps:**
- [ ] Write failing unit tests in `tests/roller-groove-map.test.ts` covering all spec math & Review Focus edge cases.
- [ ] Implement `lib/roller-groove-map.ts` (`getGroovePhysicalPositionMm`, `getSetStartGroove`, `getGroovesForSet`, `getSetForGroove`, `computeCenteredBlockSlice`, `computeDrumWearHeatmap`, `evaluateCutPlan`, `buildDefaultDrumUnits`, `parseGrooveRangeInput`).
- [ ] Update `lib/groove-sheet.ts` (`BETO_DX3623J_SPECS` updated to `DX3623J.80.5-22`, core `273`, default 6 sets / `18.6 mm` / `18 mm` slab, `computeGrooveCapacity` returning 6 sets for 18 mm).
- [ ] Run `npm test` and verify all tests pass.

### Task 3: Server Actions for 4-Drum Units & Per-Groove States
**Files:**
- Modify: `app/dashboard/grooves/actions.ts`

**Steps:**
- [ ] Add `upsertGrooveStatesAction` (operator/supervisor/admin; validates unit ID, groove range/list, status, optional depth & notes; calls `upsert_roller_groove_states` RPC and revalidates groove paths).
- [ ] Add `updateDrumUnitsAction` (supervisor/admin; validates the 4 units' measured ODs, serials, and offsets; calls `update_roller_drum_units_diameters` RPC and returns `±0.02 mm` match feedback).

### Task 4: Interactive 4-Drum Groove Map & Control UI (`RollerGrooveMapPanel.tsx`)
**Files:**
- Create: `app/dashboard/grooves/RollerGrooveMapPanel.tsx`

**Steps:**
- [ ] Build bilingual EN/AR interactive panel with:
  - Blueprint `DX3623J.80.5-22` spec strip + 4-drum matched OD editor (`±0.02 mm` live check).
  - Centered-Block Cut Planner (Set `1..6`, Slabs or Block Width cm, Center Shift slider, conflict alerts & best-set recommendation).
  - 4-Drum LTR Ruler Minimap (`G#1..736`, `0..2278.5 mm`) with Centerline, Centered-Block overlay, and 3 modes (`Wear Heatmap`, `By Set`, `Defects`).
  - Zoomed 48-groove Inspector Strip across all 4 drums with click-to-select and batch/range status editor (`healthy`, `worn`, `chipped`, `blocked`, `repaired`, measured depth, notes).

### Task 5: Integrate into `/dashboard/grooves/[serial]`, `/dashboard/grooves`, and `/dashboard/groove-sheet`
**Files:**
- Modify: `app/dashboard/grooves/[serial]/page.tsx`
- Modify: `app/dashboard/grooves/page.tsx`
- Modify: `app/dashboard/groove-sheet/page.tsx`
- Modify: `app/dashboard/groove-sheet/GrooveSheetClient.tsx`

**Steps:**
- [ ] Fetch `roller_drum_units` and `roller_groove_states` (with graceful fallback if table isn't migrated yet) on `/dashboard/grooves/[serial]` and render `RollerGrooveMapPanel`.
- [ ] Add "4-Drum Map" quick link on `/dashboard/grooves` drum cards.
- [ ] Add `18 mm` (6 sets) slab thickness option (default) alongside `20 mm` and `30 mm` on `/dashboard/groove-sheet`, plus center-zone defect warning badges per Set column and direct link to the 4-drum map.

### Task 6: Verification (`vitest`, `tsc`, `eslint`, `next build`)
- [ ] Run `npm test` in `maadi/`.
- [ ] Run `npm run typecheck` in `maadi/`.
- [ ] Run `npm run lint` in `maadi/`.
- [ ] Run `npm run build` in `maadi/`.
