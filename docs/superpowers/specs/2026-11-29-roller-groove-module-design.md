# Roller & Groove Management Module — Design Document

**Date:** 2026-11-29  
**Project:** WireCut OS (`maadi`)  
**Status:** Draft (Pending Approval)  
**Scope:** Project-sized feature (Database schema + Analytics engine + Bilingual UI + Maintenance/Costing/Quality integration)

---

## 1. Intent & Why

Multi-wire marble saws rely on polyurethane-coated guide roller drums cut with multiple groove sets (typically Sets 1–6 per drum) to guide diamond wires at exact slab pitches. Today, WireCut OS only tracks `roller_grooves` as a flat 6-row table (`groove_set` 1–6) without machine scoping, physical drum serials, coating diameter wear, regrooving history, quality/breakage correlation, or cost tracking.

This module introduces a dedicated, asset-centric **Roller & Groove Management** module (`/dashboard/grooves` and `/dashboard/grooves/[serial]`) solving four interconnected shop-floor needs:
1. **Physical roller & coating lifecycle:** Track serialized guide roller drums from new polyurethane coating diameter down to minimum re-coating diameter, recording inspections, regrooving passes, recoating cycles, and mounting/unmounting across machines.
2. **Next-groove scheduling across machines:** Recommend which groove set to run next on every active machine based on remaining uses, coating health, target slab thickness/pitch, and recent wear risk.
3. **Wear-to-quality & breakage correlation:** Tie groove set & use count to slab thickness variance, bow deflection, rejected slabs (`quality_records`), and wire breakage stoppages (`operation_stops`) so supervisors can retire or regroove a set *before* scrap or wire snaps spike.
4. **Regrooving & coating cost tracking:** Record regrooving, recoating, and drum purchase costs in an immutable event ledger and calculate amortized roller/groove cost per m² and per operation.

---

## 2. Goals, Non-Goals & Anti-Goals

### Goals
- **Serialized physical drum assets** (`roller_drums`) that can be mounted on any machine, unmounted to spare stock, sent for regrooving/recoating, swapped between machines, and retired—preserving full lifetime history.
- **Per-drum groove sets** (`roller_groove_sets`) supporting `1..N` sets per drum (defaulting to the machine's `groove_sets_count`, typically 6) with pitch (mm), target slab thickness (mm), wire diameter (mm), max uses, manual offset, regroove count, and status.
- **Immutable service & inspection ledger** (`roller_groove_events`) recording inspections, regrooving, recoating, mounting/unmounting, repairs, and retirement—including before/after diameter (mm), groove depth (mm), vendor, cost, and optional link to `work_orders`.
- **Zero-friction backward compatibility:** Existing Excel/CSV imports, `operation_details.groove_set` / `groove_use_no`, `OperationDataForm`, `DashboardAnalyticsSuite`, and `roller_groove_kpis` continue working without breaking changes. A default mounted drum is auto-seeded per existing machine, and new operations automatically link to the machine's mounted drum when no explicit drum is provided.
- **Cross-machine Next-Groove Scheduler:** Clear per-machine recommendation ranking available groove sets by remaining life, condition, pitch match, and recent breakage/quality risk.
- **Wear vs. Quality & Breakages diagnostics:** Correlate groove set usage & wear stage against slab thickness tolerance spread, bow deflection, rejected slab counts, and wire breakage stops.
- **Cost & Amortization engine:** Calculate total lifecycle spend (purchase + regrooves + recoats), cost per regroove, and amortized roller/groove cost per m² per drum and fleet-wide.
- **Full bilingual (EN/AR) UI** following WireCut OS design tokens, dark/light themes, role-based access control (`admin`/`supervisor` manage assets & service events; `operator` can log inspections; `viewer`/`accountant` read-only, with `accountant` also seeing cost analytics), and `feature_flags.modules.grooves`.

### Non-Goals
- Real-time PLC/IoT laser measurement of groove depth during cutting (measurements remain manual inspection entries or operation-sheet `roller_diameter_mm`).
- Automated external vendor purchase-order generation (vendor name and invoice cost are recorded on service events; ERP accounting stays internal).
- Replacing `inventory_items` spare-parts SKU tracking (drums are serialized operational assets like `wires`, not bulk quantity SKUs).

### Anti-Goals (What Would Make This a Failure)
- **Forcing operators to type drum serials on every cut:** Operators must keep selecting `Groove Set 1–6` as before; drum linkage must resolve automatically from the machine's currently mounted drum.
- **Breaking existing `roller_groove_kpis` consumers or historical operations:** All historical operations with `groove_set` 1–6 must seamlessly appear in the new analytics.
- **Hidden/unexplainable recommendations:** The Next-Groove Scheduler must show *why* a set is recommended (e.g., remaining uses, coating margin, zero recent breakages) rather than an opaque score.

---

## 3. Approaches Considered

### Approach 1 — Dedicated Asset & Lifecycle Schema + Full `/dashboard/grooves` Module *(Selected)*
- **Design:** Three normalized tables (`roller_drums`, `roller_groove_sets`, `roller_groove_events`), upgraded KPI views (`roller_drum_kpis`, `roller_groove_kpis`), pure TypeScript intelligence module (`lib/analytics/groove-intelligence.ts`), `/dashboard/grooves` workbench, and `/dashboard/grooves/[serial]` drill-down page.
- **Tradeoff:** Larger migration and implementation surface, but cleanly separates physical drum assets from per-drum groove sets, handles cross-machine swaps and multi-recoat lifecycles cleanly, and mirrors the proven `/dashboard/wires` + `/dashboard/wires/[serial]` architecture.

### Approach 2 — Lightweight Extension of `roller_grooves` + Single-Page Workbench
- **Design:** Expand `roller_grooves` with `machine_code` and nullable `drum_serial`, add one `roller_service_logs` table, and build a single tabbed page.
- **Tradeoff:** Faster to build, but conflates machine slots with physical drum identity and makes cross-machine drum transfers and multi-recoat tracking brittle.

### Approach 3 — Reuse `inventory_items` + `work_orders` + Analytics Overlay
- **Design:** Store drums as `inventory_items` and regrooves as `work_orders`, adding an analytics overlay page.
- **Tradeoff:** Fewest new tables, but `inventory_items` is SKU/quantity-oriented and lacks typed diameter, coating, pitch, and per-set lifecycle tracking.

**Why Approach 1 was picked:** The user specifically selected serialized physical roller drum assets with full coating/regrooving history across machines, quality/breakage correlation, and cost amortization.

---

## 4. Technical Architecture & Data Model

### 4.1 Database Migration (`supabase/migrations/018_roller_groove_module.sql`)

All new tables enable Row Level Security (RLS), follow existing `get_my_role()` policies, and attach the existing `public.record_audit_log()` audit trigger.

#### Table 1: `public.roller_drums`
Represents a serialized physical guide roller drum assembly.
- `id` `bigserial PRIMARY KEY`
- `serial` `text NOT NULL UNIQUE` (uppercase normalized, e.g., `DRUM-MWS01-A`)
- `name` `text NOT NULL` (human label, e.g., `Main Guide Drum Assembly #1`)
- `roller_position` `text NOT NULL DEFAULT 'main_set' CHECK (roller_position IN ('main_set', 'drive_drum', 'guide_roller', 'tension_roller'))` *(Builder call: defaults to `'main_set'` for plants tracking the full synchronized drum set as one serialized unit, while allowing individual drum tracking if needed.)*
- `manufacturer` `text`
- `coating_material` `text NOT NULL DEFAULT 'Polyurethane 90A'`
- `initial_diameter_mm` `numeric NOT NULL DEFAULT 320 CHECK (initial_diameter_mm > 0)`
- `current_diameter_mm` `numeric NOT NULL DEFAULT 320 CHECK (current_diameter_mm > 0)`
- `min_diameter_mm` `numeric NOT NULL DEFAULT 290 CHECK (min_diameter_mm > 0 AND min_diameter_mm < initial_diameter_mm)`
- `regroove_depth_loss_mm` `numeric NOT NULL DEFAULT 3.5 CHECK (regroove_depth_loss_mm > 0)` (expected diameter loss per regroove pass, used to estimate remaining regrooves before recoating is mandatory)
- `groove_sets_count` `smallint NOT NULL DEFAULT 6 CHECK (groove_sets_count >= 1 AND groove_sets_count <= 24)`
- `purchase_cost` `numeric NOT NULL DEFAULT 0 CHECK (purchase_cost >= 0)`
- `status` `text NOT NULL DEFAULT 'spare' CHECK (status IN ('mounted', 'spare', 'regrooving', 'recoating', 'retired'))`
- `mounted_machine_code` `text REFERENCES public.machines(code) ON UPDATE CASCADE ON DELETE SET NULL`
- `mounted_at` `timestamp without time zone`
- `installed_at` `timestamp without time zone NOT NULL DEFAULT now()`
- `notes` `text`
- `created_at` `timestamp without time zone NOT NULL DEFAULT now()`
- `updated_at` `timestamp without time zone NOT NULL DEFAULT now()`
- **Constraint:** Partial unique index `idx_roller_drums_active_machine_pos` on `(mounted_machine_code, roller_position) WHERE status = 'mounted' AND mounted_machine_code IS NOT NULL` so a machine cannot accidentally have two active drums mounted in the same position simultaneously.

#### Table 2: `public.roller_groove_sets`
Represents each groove set (`1..N`) machined onto a physical drum.
- `id` `bigserial PRIMARY KEY`
- `drum_id` `bigint NOT NULL REFERENCES public.roller_drums(id) ON DELETE CASCADE`
- `groove_set` `smallint NOT NULL CHECK (groove_set >= 1 AND groove_set <= 24)`
- `pitch_mm` `numeric NOT NULL DEFAULT 22.5 CHECK (pitch_mm > 0)` (center-to-center wire pitch; e.g., 22.5mm for 20mm slab + kerf)
- `target_slab_thickness_mm` `numeric NOT NULL DEFAULT 20 CHECK (target_slab_thickness_mm > 0)`
- `wire_diameter_mm` `numeric DEFAULT 7.3 CHECK (wire_diameter_mm IS NULL OR wire_diameter_mm > 0)`
- `max_uses` `integer NOT NULL DEFAULT 30 CHECK (max_uses > 0)`
- `manual_offset_uses` `integer NOT NULL DEFAULT 0 CHECK (manual_offset_uses >= 0)`
- `regroove_count` `integer NOT NULL DEFAULT 0 CHECK (regroove_count >= 0)`
- `status` `text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'standby', 'worn', 'regrooving', 'retired'))`
- `last_regrooved_at` `timestamp without time zone`
- `last_inspected_at` `timestamp without time zone`
- `notes` `text`
- `updated_at` `timestamp without time zone NOT NULL DEFAULT now()`
- **Constraint:** `UNIQUE (drum_id, groove_set)`

#### Table 3: `public.roller_groove_events`
Immutable lifecycle, inspection, and cost ledger.
- `id` `bigserial PRIMARY KEY`
- `drum_id` `bigint NOT NULL REFERENCES public.roller_drums(id) ON DELETE CASCADE`
- `groove_set_id` `bigint REFERENCES public.roller_groove_sets(id) ON DELETE SET NULL` (nullable for drum-wide events like `recoat`, `mount`, `unmount`)
- `event_type` `text NOT NULL CHECK (event_type IN ('inspection', 'regroove', 'recoat', 'mount', 'unmount', 'repair', 'retire'))`
- `machine_code` `text REFERENCES public.machines(code) ON UPDATE CASCADE ON DELETE SET NULL`
- `diameter_before_mm` `numeric`
- `diameter_after_mm` `numeric`
- `groove_depth_mm` `numeric`
- `condition` `text` (matches `lookups_config.condition_options`, e.g., `Good`, `Needs Inspection`, `Worn / Attention`, `Critical / Fault`)
- `cost` `numeric NOT NULL DEFAULT 0 CHECK (cost >= 0)`
- `vendor` `text`
- `work_order_id` `bigint REFERENCES public.work_orders(id) ON DELETE SET NULL`
- `performed_by` `text`
- `performed_at` `timestamp without time zone NOT NULL DEFAULT now()`
- `notes` `text`
- `created_by` `uuid REFERENCES public.profiles(id) ON DELETE SET NULL`
- `created_at` `timestamp without time zone NOT NULL DEFAULT now()`

#### Extensions to Existing Tables, Triggers & Seed Migration
- Modify `public.operation_details`:
  - Widen the existing `groove_set` CHECK constraint from `1..6` to `1..24` (matching `machines.groove_sets_count` and `roller_groove_sets.groove_set`), and widen corresponding Zod schemas and UI selects. *(Our call: avoids blocking machines configured with >6 groove sets.)*
  - Add nullable columns:
    - `roller_drum_id bigint REFERENCES public.roller_drums(id) ON DELETE SET NULL`
    - `groove_set_id bigint REFERENCES public.roller_groove_sets(id) ON DELETE SET NULL`
  - Add a `BEFORE INSERT OR UPDATE` trigger (`resolve_operation_groove_links()`) on `public.operation_details`: whenever `groove_set IS NOT NULL` and `roller_drum_id IS NULL`, automatically look up the operation's `machine_code` in `public.operations`, find the currently `mounted` drum on that machine (preferring `roller_position = 'main_set'`, falling back to the most recently mounted drum), and populate `roller_drum_id` and `groove_set_id`. This ensures **all** ingestion paths—manual forms, operator sheets, and bulk CSV/Excel uploads via `import_log_payload`—automatically get drum lineage with zero operator friction. *(Our call.)*
  - Keep `operation_details.roller_diameter_mm` decoupled from automatically overwriting `roller_drums.current_diameter_mm` (so editing historical operations cannot clobber newer calibrated measurements); instead, surface any >2mm discrepancy as an inspection advisory in the UI. *(Our call.)*
- Append `roller_drum_id` and `groove_set_id` to `public.operation_kpis` via `CREATE OR REPLACE VIEW`.
- **Idempotent Seed & Backfill:**
  1. For every existing row in `public.machines`, insert a default mounted drum (`serial = 'DRUM-' || UPPER(code) || '-01'`, `status = 'mounted'`, `mounted_machine_code = code`, `groove_sets_count = machines.groove_sets_count`) if no drum is mounted on that machine.
  2. For each seeded drum, create `roller_groove_sets` `1..groove_sets_count`, copying `max_uses`, `manual_offset_uses`, `status` (mapping legacy `'re-grooving'` → `'regrooving'`), `last_inspected_at`, and `notes` from the legacy `public.roller_grooves` table for the default machine so zero existing data is lost.
  3. Backfill `operation_details.roller_drum_id` and `operation_details.groove_set_id` for existing operations where `groove_set IS NOT NULL` by matching `operations.machine_code` to the mounted drum and groove set number.
- **Views (Full Fleet + Backward-Compatible Mounted Summary):**
  - `public.roller_drum_kpis` (`security_invoker = true`): Aggregates per drum across the full fleet: mounted machine, diameter metrics (`initial_diameter_mm`, `current_diameter_mm`, `min_diameter_mm`, `coating_remaining_mm`, `coating_life_pct`, `estimated_regrooves_left`), `active_sets_count`, `worn_sets_count`, `total_operations`, `total_area_m2`, `total_hours`, `regroove_events_count`, `recoat_events_count`, `total_service_cost`, `total_lifecycle_cost` (`purchase_cost + total_service_cost`), `cost_per_m2`, `last_used_at`, `last_inspected_at`.
  - `public.roller_groove_set_kpis` (`security_invoker = true`): Full-fleet per-groove-set view across **all** drums (mounted, spare, regrooving, recoating, retired) with `groove_set_id`, `drum_id`, `drum_serial`, `drum_name`, `drum_status`, `machine_code`, `groove_set`, `pitch_mm`, `target_slab_thickness_mm`, `wire_diameter_mm`, `max_uses`, `manual_offset_uses`, `regroove_count`, `status`, `last_regrooved_at`, `last_inspected_at`, `notes`, `current_diameter_mm`, `min_diameter_mm`, `logged_operations`, `current_uses`, `total_area_m2`, `total_hours`, `last_used_at`.
  - Upgrade `public.roller_groove_kpis` (`security_invoker = true`): Thin filtered view over `roller_groove_set_kpis` returning **currently mounted drums only** (`drum_status = 'mounted'`), preserving all legacy column names (`groove_set`, `max_uses`, `manual_offset_uses`, `status`, `last_inspected_at`, `notes`, `logged_operations`, `current_uses`, `total_area_m2`, `total_hours`, `last_used_at`) plus `groove_set_id`, `drum_id`, `drum_serial`, `machine_code`, `pitch_mm`, `target_slab_thickness_mm`. *(Our call: keeps existing dashboard/inventory/report views focused on active mounted sets while `/dashboard/grooves` queries `roller_groove_set_kpis` for the entire fleet.)*
- **Use Counting & Service Reset Rules *(Our call)*:**
  - `status = 'aborted'` operations are excluded from `current_uses` (they did not complete a full block wear cycle), while remaining included in quality/breakage diagnostics.
  - Before the first regroove (`last_regrooved_at IS NULL`), `current_uses = GREATEST(COALESCE(MAX(groove_use_no), 0), COUNT(non-aborted ops)) + manual_offset_uses` so legacy `groove_use_no` counts are never unexpectedly lowered.
  - After a `regroove` event on a groove set: `last_regrooved_at` updates to `performed_at`, `regroove_count` increments by 1, `manual_offset_uses` resets to `0`, and `current_uses` counts non-aborted operations with `started_at > last_regrooved_at` plus `manual_offset_uses`.
  - On a `recoat` event on a drum: `current_diameter_mm` and `initial_diameter_mm` both reset to `diameter_after_mm` (fresh coating baseline so `coatingLifePct` returns to 100%), all groove sets on that drum reset `regroove_count = 0`, `manual_offset_uses = 0`, and `last_regrooved_at = performed_at` (lifetime recoat cycles remain tracked in `roller_groove_events`).

#### RLS & Permissions
- `SELECT`: any authenticated user (`get_my_role() IS NOT NULL`), matching existing `cost_inputs` / `operation_cost_kpis` pattern; cost analytics panels in `/dashboard/grooves` are UI-gated to `admin`, `supervisor`, and `accountant`. *(Our call.)*
- `INSERT` / `UPDATE` on `roller_drums` and `roller_groove_sets`: `admin`, `supervisor`.
- `DELETE` on `roller_drums` and `roller_groove_sets`: `admin`.
- `INSERT` on `roller_groove_events`: `admin`, `supervisor` for all event types; `operator` permitted for `event_type = 'inspection'`.
- `UPDATE` / `DELETE` on `roller_groove_events`: `admin` only (append-only ledger by default).

---

## 5. Pure Analytics & Intelligence Engine (`lib/analytics/groove-intelligence.ts`)

A zero-IO, fully unit-tested TypeScript module powering all four pillars:

1. **Physical Coating & Groove Life Calculator (`computeDrumHealth` & `computeGrooveSetHealth`)**
   - `coatingRemainingMm = Math.max(0, current_diameter_mm - min_diameter_mm)`
   - `coatingLifePct = clamp(((current_diameter_mm - min_diameter_mm) / (initial_diameter_mm - min_diameter_mm)) * 100, 0, 100)`
   - `estimatedRegroovesLeft = Math.floor(coatingRemainingMm / regroove_depth_loss_mm)`
   - `remainingUses = Math.max(0, max_uses - current_uses)`
   - `useWearPct = (current_uses / max_uses) * 100`
   - Risk tier (`healthy` / `warning` / `critical`):
     - `critical`: `useWearPct >= 95` or `coatingLifePct <= 15` or `status IN ('worn', 'regrooving', 'recoating')`
     - `warning`: `useWearPct >= 80` or `coatingLifePct <= 30` or breakage rate > 1.5× plant baseline
     - `healthy`: otherwise

2. **Cross-Machine Next-Groove Scheduler (`recommendNextGrooveByMachine`)**
   - For each active machine with a mounted drum (and optional target slab thickness filter), evaluates all `active` / `standby` groove sets on that drum.
   - Scores each eligible set (0–100) using transparent, explainable factors:
     - **Remaining Use Margin** (45% weight): favors sets with healthy remaining uses (penalizes sets ≥ 85% worn).
     - **Quality & Breakage Stability** (30% weight): penalizes sets with recent wire breakages or out-of-spec thickness variance in their last 5 operations.
     - **Pitch / Thickness Match** (15% weight): boosts sets matching the requested slab thickness (when filtered).
     - **Inspection Recency & Coating Margin** (10% weight): favors recently inspected sets on healthy drums.
   - Returns per machine: **Top Recommended Set**, **Backup Set**, **Action Alerts** (e.g., *"Set 3 has 2 uses left — schedule regroove"* or *"Drum DRUM-MWS01-01 coating at 12% — prepare spare drum"*), and human-readable reasons for the pick.

3. **Wear-to-Quality & Wire Breakage Correlator (`computeGrooveQualityCorrelation`)**
   - Joins operation rows (`operation_kpis` with `groove_set_id`/`groove_set` & `groove_use_no`), `quality_records` (`target_thickness_mm`, `measured_min_mm`, `measured_max_mm`, `bow_deflection_mm`, `rejected_slabs`), and `operation_stops` (filtering breakage stops where category/reason matches wire breakage / splice / snap).
   - Produces:
     - **Per-groove-set diagnostic metrics:** breakage stops count, breakages per 100 m², avg thickness spread (`measured_max_mm - measured_min_mm`), avg bow deflection (mm), total rejected slabs, quality pass rate %, and mean cutting speed (m²/h).
     - **Wear-Stage Buckets** (`Early: 0–50%`, `Mid: 50–80%`, `Late: 80–100%`, `Overdue: >100%` of `max_uses`): shows directly whether breakage rates and slab thickness spread accelerate past 80% wear, helping supervisors tune `max_uses` per machine/stone.

4. **Regrooving & Coating Cost Amortization (`computeGrooveCostAnalytics`)**
   - Aggregates `purchase_cost`, regroove event costs, recoat event costs, and repair costs per drum and across the fleet.
   - Computes:
     - `totalServiceCost`, `totalLifecycleCost`
     - `avgRegrooveCost`, `avgRecoatCost`
     - `amortizedCostPerM2 = totalLifecycleCost / total_area_m2` (when `total_area_m2 > 0`)
     - `projectedCostPerM2AtEndOfLife` based on remaining estimated regrooves × average m² per regroove cycle.

---

## 6. UI / UX & Module Integration

### 6.1 Navigation, Feature Flags & i18n
- Add `grooves` to `MODULE_KEYS` and `featureFlagsSchema.modules` in `lib/platform-config.ts` (default `true`).
- Add Sidebar link under **Production** (`nav.item.grooves`, `/dashboard/grooves`, icon `settings_input_component` or `donut_large`) right after Wires (`nav.item.wires`).
- Add full English & Arabic translations in `lib/i18n.ts` and `createL()` labels throughout the UI.

### 6.2 Main Page: `/dashboard/grooves`
Structured with WireCut OS's `PageHeroBanner`, KPI strip, filter bar (machine, status, target thickness, search), and focused operational sections:
1. **KPI Hero Strip (5 cards):**
   - Active / Mounted Drums (and spares ready)
   - Groove Sets Ready vs. Attention/Worn
   - Avg Coating Life Remaining (%) & Min Diameter Margin (mm)
   - Wire Breakages Linked to Worn Sets (>80% wear)
   - Fleet Amortized Groove Cost / m² & Total Service Spend
2. **Cross-Machine Next-Groove Scheduler Panel:**
   - One card per active machine showing its currently mounted drum (with serial link & coating diameter bar), the **Recommended Next Groove Set** (with pitch/thickness, remaining uses, and explainable reason tags), **Backup Set**, and any **Maintenance/Swap Warnings**.
   - Optional slab thickness selector (`All`, `20mm`, `30mm`, etc.) to filter recommendations.
3. **Serialized Roller Drum Fleet & Management:**
   - Table/cards of all `roller_drums` showing serial, mounted machine (or Spare / Regrooving / Recoating), coating diameter progress bar (`current / initial → min mm`), estimated regrooves left, active/worn sets, total m², lifecycle cost & cost/m², and quick actions:
     - **Mount / Swap Machine** (auto-unmounts prior drum on that machine/position and logs `unmount` + `mount` events atomically)
     - **Log Service Event** (Inspection, Regroove, Recoat, Repair, Retire — updates diameter, resets groove set uses on regroove/recoat, records cost/vendor, optional **Create Maintenance Work Order** checkbox)
     - **Register New Roller Drum** drawer/form (`admin`/`supervisor`)
4. **Groove Set Matrix (Per-Drum / Per-Machine):**
   - Interactive matrix of every groove set across mounted drums: Set #, pitch & slab thickness, use progress bar (`current_uses / max_uses`), regroove count, last inspected, status badge, inline edit (`max_uses`, `pitch_mm`, `target_slab_thickness_mm`, `status`, `manual_offset_uses`), and link to filtered `/dashboard/operations?groove=...`.
5. **Wear vs. Slab Quality & Wire Breakages Panel:**
   - **Wear-Stage Comparison Table/Bars** (`0–50%`, `50–80%`, `80–100%`, `>100%`): Breakages / 100 m², Avg Thickness Spread (mm), Avg Bow (mm), Rejected Slabs, Avg Cutting Speed (m²/h).
   - **Per-Groove-Set Risk Table** highlighting sets whose breakage rate or thickness variance exceeds healthy baselines.
6. **Regrooving & Coating Cost Ledger:**
   - Summary breakdown (Purchase vs. Regroove vs. Recoat vs. Repair spend, Avg Cost per Regroove, Fleet Cost/m²) + recent service events table with vendor, diameter delta, cost, and Work Order link.

### 6.3 Drum Drill-Down Page: `/dashboard/grooves/[serial]`
Mirrors `/dashboard/wires/[serial]`:
- Drum header with serial, coating specs, diameter gauge (`initial → current → min`), regrooves remaining, mounted machine badge, and quick actions (Mount/Unmount, Log Inspection/Regroove/Recoat, Create Work Order).
- Groove sets breakdown (`1..N`) for this specific drum with editable pitch/max-uses/status.
- Diameter & service timeline (chronological `roller_groove_events` showing diameter progression and cumulative spend).
- Quality & breakage summary specific to operations run on this drum.
- Recent cutting operations table linked to this drum.

### 6.4 Integration With Existing Pages
- **Operations (`OperationDataForm.tsx`, `actions.ts`, `/api/ingest`):** DB trigger `resolve_operation_groove_links()` automatically populates `roller_drum_id` and `groove_set_id` for all manual and CSV/Excel imports. Widen `groove_set` select/validation from `1..6` to `1..24`.
- **Dashboard (`DashboardAnalyticsSuite.tsx`), Inventory (`inventory/page.tsx`), Settings (`MachinesShiftsTabs.tsx`), and Reports (`lib/reports/queries.ts`):** Update React keys from `groove_set` to `groove_set_id ?? groove_set` and show machine/drum context so multi-machine setups never collide; replace the legacy Settings `roller_grooves` inline editor with a summary + direct link to `/dashboard/grooves` (retaining the legacy table untouched for safe rollback). *(Our call.)*
- **Maintenance (`work_orders`):** Allow logging a regroove/recoat event to optionally create a linked `work_orders` row (reusing `work_order_prefix` from `erp_config`).

---

## 7. What's Left to the Builder

- Exact Tailwind/SVG visual styling of the diameter gauges, wear-stage bars, and collapsible forms (matching existing WireCut OS surface/outline tokens).
- Exact Zod validation schemas and FormData parsing details in `app/dashboard/grooves/actions.ts`.
- Updating `lib/database.types.ts` manually (or via Supabase types) to include the 3 new tables, new `operation_details` columns, and `roller_drum_kpis` / updated `roller_groove_kpis` views.
- Comprehensive unit test suite (`tests/groove-intelligence.test.ts`) covering coating life math, regroove resets, cross-machine recommendations, wear-stage quality/breakage correlation, and cost amortization edge cases (zero area, retired drums, missing quality records).
- Applying migration `018_roller_groove_module.sql` and verifying `npm test`, `npm run lint`, and `npm run build` pass cleanly.
