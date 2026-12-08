# Roller & Groove Full Control (4-Drum × 736-Groove × 6-Set Centered-Block System)

**Date:** 2026-12-08  
**Project:** WireCut OS (`maadi`)  
**Blueprint Reference:** Changsha Beto New Material Technology Co., Ltd — `DX3623J.80.5-22` ("Roller grooving")  
**Status:** Proposed (pending final user approval)

---

## 1. Intent & Why

Maadi Marble's multiwire saw roller assembly consists of **4 synchronized guide drums** (`Right Upper`, `Left Upper`, `Left Lower`, `Right Lower`), each carrying **736 physical grooves** partitioned into **6 interleaved sets** (`step = 6`). Today, WireCut OS models the 4-roller assembly as a single row (`roller_drums`) and only tracks wear at the aggregate `Set 1..6` level (`roller_groove_sets`), using older defaults (`DX3623J.50.5-22`, 272 mm core, 7 sets / 20 mm slabs).

Because marble blocks are always loaded **centered** on the roller span, the center grooves (around groove `#368`) wear significantly faster than edge grooves, and an individual chipped or worn groove on any one of the 4 drums can ruin a slab or snap a wire even when the rest of the set is healthy.

This feature delivers **Full Control of All Grooves Sets**:
- Aligns all engineering defaults to blueprint **`DX3623J.80.5-22`**.
- Models the **4 individual drums** with their exact physical starting-groove offsets (`1`, `3`, `5`, `5`).
- Tracks individual groove states (`1..736` per drum) sparsely without database bloat.
- Automatically computes a **center-weighted wear heatmap** from logged operations and provides an interactive **Centered-Block Cut Planner** that warns when a planned cut intersects damaged grooves on any of the 4 drums.

---

## 2. Goals, Non-Goals & Anti-Goals

### Goals
1. **Accurate Blueprint Specs (`DX3623J.80.5-22`):** OD `330 mm` (`±0.02 mm` 4-piece match), steel core `273 mm`, total length `2410 ± 0.05 mm`, coating length `2300 mm`, end-face-to-coating margin `55 ± 0.05 mm`, first groove offset `10 ± 0.05 mm`, grooved span `735 × 3.1 = 2278.50 mm` (**736 grooves**), slot pitch `3.10 ± 0.02 mm`, depth `1.20 ± 0.01 mm`, angle `75°`, radius `R0.35 ± 0.01 mm`, **6 interleaved sets** (`6 × 3.1 = 18.6 mm` spacing → **18 mm** slab).
2. **4-Drum Offset Mapping:** Track `right_upper` (Set 1 starts at groove `1`), `left_upper` (starts at `3`), `left_lower` (starts at `5`), and `right_lower` (starts at `5`). Each set `s ∈ {1..6}` shifts by `+1` modulo `6`, yielding **4 sets of 123 grooves** (starts `1, 2, 3, 4`) and **2 sets of 122 grooves** (starts `5, 6`), totaling `736` grooves per drum.
3. **Centered-Block Wear Heatmap:** Automatically map every completed operation's `groove_set` and slab count onto the centered slice of grooves across all 4 drums, exposing center-vs-edge wear distribution.
4. **Per-Groove Control:** Allow operators, supervisors, and admins to inspect and mark individual grooves or ranges (`healthy`, `worn`, `chipped`, `blocked`, `repaired`) with measured depth and notes on any of the 4 drums.
5. **Cut Planner & Conflict Detection:** Given a target `Set 1..6`, slab count (or block width in cm), and optional off-center shift, visualize the exact active grooves on all 4 drums and warn if any active groove is `chipped`, `blocked`, or `worn`.
6. **100% Backward Compatibility:** Keep existing `/dashboard/grooves`, `/dashboard/groove-sheet`, offline sync queue, and `operation_kpis` working seamlessly.

### Non-Goals
- Replacing the shop-floor `/dashboard/groove-sheet` matrix workflow (we integrate with it rather than replacing it).
- Real-time PLC/sensor telemetry ingestion per individual groove (wear is derived from operation cuts + manual inspections).
- Pre-inserting 2,944 empty groove rows per drum assembly into Postgres.

### Anti-Goals
- **Breaking existing operations or Set #7 history:** Existing drums with linked operations on Set #7 must not lose data during migration.
- **Unreadable 736-cell wall of pixels:** The UI must pair a 4-drum overview minimap with a zoomed segment inspector so individual grooves are effortless to inspect and click on both desktop and tablet.

---

## 3. Approaches Considered

| Approach | Summary | Trade-offs | Decision |
| :--- | :--- | :--- | :--- |
| **1. Relational Hybrid (Selected)** | Keep `roller_drums` as the 4-piece assembly; add `roller_drum_units` (4 rows/assembly) + sparse `roller_groove_states` (only flagged/inspected grooves); compute centered-block wear dynamically from linked operations. | Zero DB bloat, 100% backward-compatible with Groove Sheet & offline sync, fast queries, exact per-groove control. | **Selected** |
| **2. Full Materialized Groove Ledger** | Pre-seed 2,944 rows per assembly + insert 300–500 rows per cut into a per-groove wear ledger. | Allows arbitrary historical snapshots per cut, but heavy DB write volume, slower queries, and complex offline-sync conflicts. | Rejected |
| **3. Stateless Visual Calculator Only** | Update specs and build a client-side calculator without saving per-groove states or per-drum units. | Fastest to build, but fails the core "full control of all grooves sets" requirement. | Rejected |

---

## 4. Technical Design

### 4.1 Mathematical Model (`lib/roller-groove-map.ts`)

1. **Physical Position:**
   - Distance from coating edge: `coatingPosMm(g) = 10 + (g - 1) * 3.1` for `g ∈ [1..736]`.
   - Distance from roller end face: `endFacePosMm(g) = 55 + 10 + (g - 1) * 3.1`.
   - Grooved span midpoint: `10 + (735 * 3.1) / 2 = 1149.25 mm` from coating edge (between grooves `368` and `369`).

2. **Set ↔ Groove Mapping (for `setsCount = 6`, `totalGrooves = 736`):**
   - For a drum unit with `set1StartGroove ∈ {1, 3, 5}`:
     - `startGroove(s) = ((set1StartGroove - 1 + (s - 1)) % setsCount) + 1`
     - `groovesForSet(s) = [startGroove(s), startGroove(s) + 6, ..., <= 736]`
       - If `startGroove(s) ∈ {1, 2, 3, 4}` → **123 grooves**
       - If `startGroove(s) ∈ {5, 6}` → **122 grooves**
     - Inverse: `setForGroove(g) = (((g - set1StartGroove) % setsCount) + setsCount) % setsCount + 1`.

   | Drum Position | Set 1 Start | Set 1 Count | Set 2 | Set 3 | Set 4 | Set 5 | Set 6 |
   | :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: |
   | `right_upper` | 1 | 123 | 2 (123) | 3 (123) | 4 (123) | 5 (122) | 6 (122) |
   | `left_upper` | 3 | 123 | 4 (123) | 5 (122) | 6 (122) | 1 (123) | 2 (123) |
   | `left_lower` | 5 | 122 | 6 (122) | 1 (123) | 2 (123) | 3 (123) | 4 (123) |
   | `right_lower` | 5 | 122 | 6 (122) | 1 (123) | 2 (123) | 3 (123) | 4 (123) |

3. **Centered-Block Active Groove Slice:**
   - Given a set's ordered groove array `G` of length `M` (`122` or `123`), a cut producing `K` slabs (`K` clamped to `[1, M]`), and optional `centerOffsetGrooves` (default `0`):
     - Base centered start index (0-based): `baseStart = Math.floor((M - K) / 2)`
     - Shifted start index: `startIdx = clamp(baseStart + centerOffsetGrooves, 0, M - K)`
     - Active grooves: `G.slice(startIdx, startIdx + K)`
     - Unused left margin: `startIdx` grooves; unused right margin: `M - (startIdx + K)` grooves.
     - Block cutting span: `(K - 1) * (setsCount * slotPitchMm)` mm.

4. **Wear Heatmap & Conflict Evaluation:**
   - For each non-aborted operation linked to `assembly_drum_id` after the set's `last_regrooved_at`:
     - Resolve `slabs = operation.slabs ?? setGrooves.length` (fallback to full set if slabs unrecorded).
     - Increment `cutCount` on every groove in `computeCenteredBlockSlice(...)` for each of the 4 drum units.
   - `wearPct = Math.min(100, (cutCount / set.max_uses) * 100)`.
   - `evaluateCutPlan(...)` intersects the planned centered slice across all 4 drum units against `roller_groove_states`, flagging any groove with status in `('chipped', 'blocked', 'worn')`, and ranks all 6 sets by fewest conflicts & lowest average wear in the target zone.

---

### 4.2 Database Migration (`supabase/migrations/026_roller_groove_full_control.sql`)

1. **Blueprint Columns & Defaults on `public.roller_drums`:**
   - Add `total_length_mm numeric NOT NULL DEFAULT 2410`, `coating_length_mm numeric NOT NULL DEFAULT 2300`, `first_groove_offset_mm numeric NOT NULL DEFAULT 10`, `end_face_margin_mm numeric NOT NULL DEFAULT 55`.
   - Set defaults: `drawing_no = 'DX3623J.80.5-22'`, `core_diameter_mm = 273`, `groove_sets_count = 6`.
   - Set `roller_groove_sets` defaults: `pitch_mm = 18.6`, `target_slab_thickness_mm = 18`.
   - Update untouched auto-seeded default drums from `DX3623J.50.5-22` / `272` to `DX3623J.80.5-22` / `273` (without deleting any Set #7 row that already has operations).
   - Add nullable `block_center_offset_grooves smallint DEFAULT 0` to `public.operation_details`.

2. **New Table: `public.roller_drum_units`:**
   - Columns: `id`, `assembly_drum_id` (FK → `roller_drums.id` ON DELETE CASCADE), `position` (`'right_upper' | 'left_upper' | 'left_lower' | 'right_lower'`), `label`, `unit_serial`, `set1_start_groove` (`1`, `3`, `5`, `5`), `current_diameter_mm`, `status`, `notes`, `created_at`, `updated_at`.
   - Unique constraint: `(assembly_drum_id, position)`.
   - Index on `(assembly_drum_id)`.
   - Backfill 4 rows for every existing `roller_drums` record + `AFTER INSERT` trigger `trg_seed_roller_drum_units` so every new drum assembly automatically gets its 4 units.

3. **New Table: `public.roller_groove_states`:**
   - Columns: `id`, `drum_unit_id` (FK → `roller_drum_units.id` ON DELETE CASCADE), `groove_no` (`1..2000`), `status` (`'healthy' | 'worn' | 'chipped' | 'blocked' | 'repaired'`), `measured_depth_mm`, `last_operation_id` (FK → `operations.id` ON DELETE SET NULL), `notes`, `updated_by`, `updated_at`.
   - Unique constraint: `(drum_unit_id, groove_no)`.
   - Index on `(drum_unit_id, status)` for fast conflict queries.

4. **Security (RLS), Audit Triggers, & RPCs:**
   - Enable RLS + `record_audit_log()` trigger on both new tables.
   - `authenticated` can `SELECT` both tables; `admin` / `supervisor` can manage `roller_drum_units`.
   - **`upsert_roller_groove_states(p_drum_unit_id bigint, p_groove_nos integer[], p_status text, p_measured_depth_mm numeric DEFAULT NULL, p_notes text DEFAULT NULL, p_performed_by text DEFAULT NULL)`** (`SECURITY DEFINER`, `SET search_path = public`): allows `admin`, `supervisor`, and `operator` to batch-update one groove or a range of grooves atomically.
   - **`update_roller_drum_units_diameters(p_assembly_drum_id bigint, p_units jsonb)`**: allows `admin` / `supervisor` to update individual unit ODs, serials, and offsets, and returns the 4-piece `±0.02 mm` match evaluation.
   - Update `log_roller_groove_event`: on `regroove` (full drum) or `recoat`, reset `roller_groove_states` for that assembly's 4 units back to clean state.

---

### 4.3 UI & Integration

1. **Primary Workspace — `RollerGrooveMapPanel` on `/dashboard/grooves/[serial]`:**
   - **Header & 4-Unit Diameter Strip:** Shows `DX3623J.80.5-22` dimensions + the 4 physical drums (`RU`, `LU`, `LL`, `RL`) with their offsets (`1 / 3 / 5 / 5`), individual ODs, and live `±0.02 mm` match indicator.
   - **Centered-Block Cut Planner:** Inputs for `Set (1–6)`, `Slabs` (or `Block Width cm`), and optional `Center Shift (grooves)`. Displays active groove range per drum, unused edge margins, and a **Conflict & Best-Set Recommendation Banner**.
   - **4-Drum Ruler Minimap (`G#1..736` / `0..2278.5 mm`):** Stacked horizontal tracks for all 4 drums with centerline indicator, shaded centered-block overlay, and mode toggle (`Wear Heatmap` / `By Set 1–6` / `Defects`). Clicking any region focuses the zoom inspector below.
   - **Zoomed Groove Inspector & Control Bar:** Displays a 48–60 groove window across all 4 drums with clickable cells. Selecting a groove (or entering a range / whole set) lets operators & supervisors mark `healthy / worn / chipped / blocked / repaired`, log measured depth (`mm`), and save notes.
2. **Links & Groove Sheet Integration:**
   - `/dashboard/grooves`: Add quick "4-Drum Map" link on each drum card.
   - `/dashboard/groove-sheet`: Add `18 mm` (6 sets, `18.6 mm` spacing) as default thickness toggle alongside `20 mm` and `30 mm`, plus a defect-warning badge on any Set column that has `chipped` / `blocked` grooves in the center zone and a link to open the 4-drum map.
3. **Bilingual Support:** Full English & Arabic (`createL(locale)`) labels, RTL-safe ruler layout (physical ruler stays LTR `1 → 736` so it matches the physical machine).

---

## 5. Verification Plan

- **Unit tests (`tests/roller-groove-map.test.ts`):** Verify `736`-groove set counts (`4 × 123 + 2 × 122 = 736`), offsets `1 / 3 / 5 / 5` across all 6 sets, centered-block slicing (even/odd slabs, center shift clamping), physical mm coordinates against `DX3623J.80.5-22`, wear heatmap center-vs-edge accumulation, and conflict detection + best-set ranking.
- **Typecheck & Lint:** `npx tsc --noEmit` and `npm run lint` in `maadi/`.
- **Build check:** `npm run build` in `maadi/` to confirm zero SSR/Next.js build issues.
- **Migration check:** Validate SQL syntax and idempotency of `026_roller_groove_full_control.sql`.

---

## 6. Calls Made by Designer (for Review)

- **Set progression rule:** Assumed `Set 1 → Set 6` shifts each drum's starting groove by `+1` wrapping `1..6` (e.g., `Left Lower`: `5 → 6 → 1 → 2 → 3 → 4`).
- **Default slabs-to-wires mapping:** `K` slabs = `K` active centered grooves in the selected set (clamped to set capacity `122` or `123`).
- **Ruler direction in Arabic UI:** Physical groove ruler (`G#1 → G#736`, `0 → 2278.5 mm`) stays left-to-right even in RTL Arabic mode so it matches the physical machine orientation.
