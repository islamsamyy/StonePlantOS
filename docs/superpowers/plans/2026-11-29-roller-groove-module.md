# Roller & Groove Management Module Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build an asset-centric Roller & Groove Management module (`/dashboard/grooves` and `/dashboard/grooves/[serial]`) covering serialized guide roller drums, per-drum groove sets, cross-machine next-groove scheduling, wear-to-quality & wire-breakage correlation, and regrooving/recoating cost amortization.

**Architecture:** Normalize physical roller drum assets (`roller_drums`), per-drum groove sets (`roller_groove_sets`), and an append-only lifecycle/cost ledger (`roller_groove_events`) in migration `018_roller_groove_module.sql`, with a DB trigger auto-linking all `operation_details` rows to the machine's mounted drum. A pure TypeScript intelligence engine (`lib/analytics/groove-intelligence.ts`) computes coating/use life, next-groove recommendations, quality/breakage correlation, and cost amortization, powering bilingual EN/AR Server Components and Server Actions.

**Tech Stack:** Next.js 16 (App Router, React 19), TypeScript, Tailwind CSS v4, Zod v4, Supabase (PostgreSQL + RLS + Views + Triggers), Vitest.

**Spec:** `docs/superpowers/specs/2026-11-29-roller-groove-module-design.md`

## Global Constraints

- All new tables MUST enable RLS with `get_my_role()` policies and attach `public.record_audit_log()` audit triggers.
- All new SQL views MUST use `WITH (security_invoker = true)` and `GRANT SELECT ... TO authenticated`.
- Operators MUST continue selecting only `Groove Set` on cuts; `roller_drum_id` and `groove_set_id` resolve automatically via DB trigger on `operation_details`.
- Legacy `roller_groove_kpis` column names (`groove_set`, `max_uses`, `manual_offset_uses`, `status`, `last_inspected_at`, `notes`, `logged_operations`, `current_uses`, `total_area_m2`, `total_hours`, `last_used_at`) MUST remain backward-compatible.
- All UI surfaces MUST be bilingual (English/Arabic via `createL(locale)` / `t(...)`), follow WireCut OS surface/outline tokens, and render `"—"` for null/NaN numbers via `fmt()`.
- Cost analytics panels MUST be UI-gated to `role IN ('admin', 'supervisor', 'accountant')`.
- `npm test`, `npm run typecheck`, `npm run lint`, and `npm run build` MUST pass cleanly.

## Review Focus

- **Zero-area or brand-new drums (`total_area_m2 === 0` or `null`):** `costPerM2`, `breakagesPer100M2`, and `projectedCostPerM2AtEndOfLife` must return `null` (rendering `"—"`), never `Infinity` or `NaN` — pinned in Task 2.
- **Degenerate diameter specs (`initial_diameter_mm <= min_diameter_mm` or `current_diameter_mm < min_diameter_mm`):** `coatingLifePct` and `coatingRemainingMm` must clamp cleanly to `[0, 100]` and `>= 0`, and `estimatedRegroovesLeft` must return `0` without negative numbers or division by zero — pinned in Task 2.
- **Aborted operations in wear vs. diagnostics:** Operations with `status === 'aborted'` must NOT inflate `current_uses` in `roller_groove_set_kpis`, yet MUST still count in wire-breakage diagnostics — pinned in Task 1 & Task 2.
- **Multi-position mounted drums on the same machine:** When a machine has both a `main_set` and a `guide_roller` mounted, auto-linking must deterministically pick `main_set` first, and mounting a new drum in an occupied `(machine_code, roller_position)` slot must atomically unmount the prior drum and log both `unmount` and `mount` events — pinned in Task 1 & Task 4.
- **Operation-sheet diameter divergence (> 2 mm):** Historical `operation_details.roller_diameter_mm` must never overwrite `roller_drums.current_diameter_mm`, and a > 2 mm discrepancy against the latest operation must trigger a non-blocking inspection advisory — pinned in Task 2.

---

## File Structure

- **Create:** `supabase/migrations/018_roller_groove_module.sql` — Tables (`roller_drums`, `roller_groove_sets`, `roller_groove_events`), indexes, RLS, audit triggers, `operation_details` columns + auto-link trigger, `operation_kpis` extension, KPI views (`roller_drum_kpis`, `roller_groove_set_kpis`, upgraded `roller_groove_kpis`), idempotent seed & backfill.
- **Modify:** `lib/database.types.ts` — Add generated-shape TS types for the 3 new tables, new `operation_details`/`operation_kpis` columns, and new/updated views.
- **Modify:** `lib/kpi.ts` — Export `RollerDrumKpiRow` and `RollerGrooveSetKpiRow` view types.
- **Create:** `lib/analytics/groove-intelligence.ts` — Pure TS calculations for coating/groove health, cross-machine next-groove recommendations, wear-stage & per-set quality/breakage correlation, cost amortization, and diameter discrepancy advisories.
- **Create:** `tests/groove-intelligence.test.ts` — Comprehensive Vitest unit test suite covering all intelligence functions and Review Focus edge cases.
- **Modify:** `lib/platform-config.ts` — Add `"grooves"` to `MODULE_KEYS` and `featureFlagsSchema.modules`.
- **Modify:** `lib/i18n.ts` — Add `nav.item.grooves` and groove status translation keys (`mounted`, `spare`, `regrooving`, `recoating`, `standby`).
- **Modify:** `app/dashboard/components/Sidebar.tsx` — Add Grooves navigation item under Production.
- **Create:** `app/dashboard/grooves/actions.ts` — Zod-validated RBAC Server Actions (`registerRollerDrumAction`, `mountRollerDrumAction`, `updateGrooveSetAction`, `logGrooveEventAction`).
- **Create:** `app/dashboard/grooves/GrooveForms.tsx` — Client forms/drawers for registering drums, mounting/swapping drums, logging inspections/regrooves/recoats (with optional Work Order creation), and inline groove-set editing.
- **Create:** `app/dashboard/grooves/GrooveSchedulerPanel.tsx` — Cross-machine Next-Groove Scheduler with slab-thickness filter and explainable recommendation cards.
- **Create:** `app/dashboard/grooves/GrooveQualityPanel.tsx` — Wear-stage comparison (`0–50%`, `50–80%`, `80–100%`, `>100%`) and per-groove-set breakage/quality risk table.
- **Create:** `app/dashboard/grooves/page.tsx` — Main `/dashboard/grooves` bilingual Server Component workbench (KPI hero, Scheduler, Drum Fleet, Groove Set Matrix, Quality/Breakage Diagnostics, Cost Ledger).
- **Create:** `app/dashboard/grooves/[serial]/page.tsx` — Per-drum drill-down page (diameter gauge, groove sets editor, service/diameter timeline, quality/breakage summary, linked operations).
- **Modify:** `app/dashboard/operations/actions.ts`, `app/dashboard/operations/OperationDataForm.tsx`, `app/dashboard/operations/page.tsx` — Widen `groove_set` validation & selector from `1..6` to `1..24`.
- **Modify:** `app/dashboard/components/DashboardAnalyticsSuite.tsx`, `app/dashboard/inventory/page.tsx`, `app/dashboard/settings/tabs/MachinesShiftsTabs.tsx`, `lib/reports/queries.ts` — Key by `groove_set_id ?? groove_set`, show machine/drum context, link to `/dashboard/grooves`.

---

### Task 1: Database Migration `018_roller_groove_module.sql` & TypeScript Schema Types

**Files:**
- Create: `supabase/migrations/018_roller_groove_module.sql`
- Modify: `lib/database.types.ts`
- Modify: `lib/kpi.ts:1-20`

**Interfaces:**
- Produces SQL tables: `public.roller_drums`, `public.roller_groove_sets`, `public.roller_groove_events`.
- Produces SQL views: `public.roller_drum_kpis`, `public.roller_groove_set_kpis`, upgraded `public.roller_groove_kpis`, updated `public.operation_kpis` (adds `roller_drum_id`, `groove_set_id`).
- Produces TS types in `lib/kpi.ts`: `RollerDrumKpiRow`, `RollerGrooveSetKpiRow`, updated `RollerGrooveKpiRow`.

- [ ] **Step 1: Write `supabase/migrations/018_roller_groove_module.sql`**

Create the idempotent migration containing:
1. `public.roller_drums` table with exact columns and constraints from Spec §4.1, plus partial unique index `idx_roller_drums_active_machine_pos ON (mounted_machine_code, roller_position) WHERE status = 'mounted' AND mounted_machine_code IS NOT NULL`, and btree indexes on `mounted_machine_code` and `status`.
2. `public.roller_groove_sets` table with `UNIQUE (drum_id, groove_set)` and index on `drum_id`.
3. `public.roller_groove_events` table with indexes on `(drum_id, performed_at DESC)` and `groove_set_id`.
4. RLS enabled + `GRANT` statements + policies (`SELECT` for authenticated; `INSERT`/`UPDATE` on drums & sets for `admin`/`supervisor`; `DELETE` for `admin`; `INSERT` on events for `admin`/`supervisor` all types and `operator` for `event_type = 'inspection'`; `UPDATE`/`DELETE` on events for `admin`).
5. Audit triggers calling `public.record_audit_log()` on all 3 new tables (following the pattern in `003_production_erp_rls.sql`).
6. `ALTER TABLE public.operation_details`: drop legacy `groove_set` `1..6` check constraint (dynamically by searching `pg_constraint` for `groove_set`), add `CHECK (groove_set >= 1 AND groove_set <= 24)`, add nullable `roller_drum_id` and `groove_set_id` FK columns with indexes.
7. Trigger function `public.resolve_operation_groove_links()` (`BEFORE INSERT OR UPDATE ON public.operation_details`): when `NEW.groove_set IS NOT NULL AND NEW.roller_drum_id IS NULL`, look up `machine_code` from `public.operations`, select mounted drum ordered by `(roller_position = 'main_set') DESC, mounted_at DESC NULLS LAST, id ASC LIMIT 1`, and populate `NEW.roller_drum_id` and matching `NEW.groove_set_id`.
8. Idempotent seed for every machine in `public.machines` (`DRUM-<UPPER(code)>-01`), seeding `roller_groove_sets` `1..groove_sets_count` (copying legacy `roller_grooves` values for the default machine with `'re-grooving'` mapped to `'regrooving'`), and backfilling `operation_details.roller_drum_id` / `groove_set_id`.
9. `CREATE OR REPLACE VIEW public.operation_kpis` appending `roller_drum_id` and `groove_set_id` (preserving exact existing column order from `014_platform_settings.sql` / `016_block_yard_slabs_and_or.sql`).
10. `CREATE OR REPLACE VIEW public.roller_drum_kpis`, `public.roller_groove_set_kpis`, and `public.roller_groove_kpis` (all `WITH (security_invoker = true)` and `GRANT SELECT ... TO authenticated`), implementing the exact aborted-operation exclusion and pre/post-regroove `current_uses` logic from Spec §4.1.

- [ ] **Step 2: Update `lib/database.types.ts` and `lib/kpi.ts`**

Add `roller_drums`, `roller_groove_sets`, `roller_groove_events` to `Database["public"]["Tables"]`; add `roller_drum_id` & `groove_set_id` to `operation_details` and `operation_kpis`; add `roller_drum_kpis`, `roller_groove_set_kpis`, and updated `roller_groove_kpis` to `Database["public"]["Views"]`. Export `RollerDrumKpiRow` and `RollerGrooveSetKpiRow` in `lib/kpi.ts`.

- [ ] **Step 3: Verify TypeScript compilation**

Run: `cd maadi && npm run typecheck`
Expected: PASS (0 errors).

- [ ] **Step 4: Commit**

```bash
git add supabase/migrations/018_roller_groove_module.sql lib/database.types.ts lib/kpi.ts
git commit -m "feat(db): add roller_drums, roller_groove_sets, roller_groove_events schema and views"
```

---

### Task 2: Groove Intelligence Engine & Unit Tests (TDD)

**Files:**
- Create: `lib/analytics/groove-intelligence.ts`
- Create: `tests/groove-intelligence.test.ts`

**Interfaces:**
- Consumes: `RollerDrumKpiRow`, `RollerGrooveSetKpiRow`, `OperationKpiRow` from `lib/kpi.ts`.
- Produces in `lib/analytics/groove-intelligence.ts`:
  - `computeDrumHealth(drum: RollerDrumKpiRow, latestOpDiameterMm?: number | null): DrumHealthAssessment`
  - `computeGrooveSetHealth(set: RollerGrooveSetKpiRow, drumHealth?: DrumHealthAssessment | null, breakageRatePer100M2?: number | null, plantBaselineBreakageRate?: number | null): GrooveSetHealthAssessment`
  - `computeGrooveQualityCorrelation(input: GrooveCorrelationInput): GrooveCorrelationReport`
  - `recommendNextGrooveByMachine(input: NextGrooveInput): MachineGrooveRecommendation[]`
  - `computeGrooveCostAnalytics(drums: RollerDrumKpiRow[], events: GrooveEventSummary[]): GrooveCostSummary`

- [ ] **Step 1: Write failing unit tests in `tests/groove-intelligence.test.ts`**

Cover:
1. `computeDrumHealth`: normal coating wear %, `estimatedRegroovesLeft`, warning (`<= 30%`) and critical (`<= 15%`) tiers, degenerate diameters (`initial <= min`, `current < min` clamped to `0`), and > 2 mm operation-sheet diameter discrepancy advisory.
2. `computeGrooveSetHealth`: `remainingUses`, `useWearPct`, healthy/warning (`>= 80%`)/critical (`>= 95%` or `worn`/`regrooving`), and breakage-rate escalation (`> 1.5x` baseline).
3. `computeGrooveQualityCorrelation`: wear-stage bucketing (`Early 0–50%`, `Mid 50–80%`, `Late 80–100%`, `Overdue >100%`), thickness spread (`measured_max_mm - measured_min_mm`), bow deflection, rejected slabs, wire breakage stop detection (including aborted operations in breakage diagnostics), and `null` rates when `area_m2 === 0`.
4. `recommendNextGrooveByMachine`: picks highest-scoring active/standby set per machine with explainable reason tags, filters/boosts by `targetSlabThicknessMm`, skips `worn`/`regrooving`/`retired` sets, returns backup set + maintenance warnings when a set is near end-of-life or drum coating is critical.
5. `computeGrooveCostAnalytics`: purchase + regroove + recoat + repair totals, `avgRegrooveCost`, `avgRecoatCost`, `amortizedCostPerM2`, `projectedCostPerM2AtEndOfLife`, and `null` (never `Infinity`/`NaN`) when `total_area_m2 === 0`.

- [ ] **Step 2: Run tests to verify they fail**

Run: `cd maadi && npx vitest run tests/groove-intelligence.test.ts`
Expected: FAIL with module not found (`../lib/analytics/groove-intelligence`).

- [ ] **Step 3: Implement `lib/analytics/groove-intelligence.ts`**

Implement all 5 exported pure functions and their TypeScript interfaces with zero IO, deterministic sorting, and safe null/zero guards.

- [ ] **Step 4: Run tests to verify they pass**

Run: `cd maadi && npx vitest run tests/groove-intelligence.test.ts`
Expected: PASS (all tests green).

- [ ] **Step 5: Commit**

```bash
git add lib/analytics/groove-intelligence.ts tests/groove-intelligence.test.ts
git commit -m "feat(analytics): add groove intelligence engine with unit tests"
```

---

### Task 3: Platform Feature Flag, Bilingual i18n & Sidebar Navigation

**Files:**
- Modify: `lib/platform-config.ts:125-198`
- Modify: `lib/i18n.ts`
- Modify: `app/dashboard/components/Sidebar.tsx:25-40`

**Interfaces:**
- Produces: `ModuleKey` including `"grooves"`, `featureFlagsSchema.modules.grooves` (default `true`), `nav.item.grooves` translation key, status translations for `mounted`, `spare`, `regrooving`, `recoating`, `standby`.

- [ ] **Step 1: Add `"grooves"` module flag in `lib/platform-config.ts`**

Add `"grooves"` to `MODULE_KEYS` and `grooves: z.boolean().default(true)` to `featureFlagsSchema.modules` (and its `.default({...})` object) and any `isModuleEnabled` route-to-module mapping for `/dashboard/grooves`.

- [ ] **Step 2: Add bilingual translations in `lib/i18n.ts` and Sidebar entry in `app/dashboard/components/Sidebar.tsx`**

Add `nav.item.grooves` (`"Roller Grooves"` / `"أخاديد الرولر"`) in `lib/i18n.ts` and extend `translateStatus` for `mounted`, `spare`, `regrooving`, `recoating`, `standby`. Add `{ labelKey: "nav.item.grooves", href: "/dashboard/grooves", icon: "donut_large" }` right after `wires` in `Sidebar.tsx`.

- [ ] **Step 3: Run i18n and platform-config tests**

Run: `cd maadi && npx vitest run tests/i18n.test.ts tests/platform-config.test.ts`
Expected: PASS.

- [ ] **Step 4: Commit**

```bash
git add lib/platform-config.ts lib/i18n.ts app/dashboard/components/Sidebar.tsx
git commit -m "feat(nav): wire grooves module feature flag, i18n keys, and sidebar entry"
```

---

### Task 4: Server Actions for Roller Drums, Groove Sets & Service Events

**Files:**
- Create: `app/dashboard/grooves/actions.ts`

**Interfaces:**
- Consumes: `requireRole`, `getCurrentProfile` (`lib/auth.ts`), `createUserServerClient` (`lib/supabase/server.ts`), `ActionResult` (`lib/platform-config.ts`), `getPlatformConfig` (`lib/platform-config-server.ts`).
- Produces Server Actions (all returning `Promise<ActionResult>`):
  - `registerRollerDrumAction(_prev, formData)`: Validates with Zod (`serial` uppercase, `initialDiameterMm > minDiameterMm`, `grooveSetsCount` 1..24, `purchaseCost >= 0`), inserts `roller_drums`, auto-inserts `1..grooveSetsCount` rows in `roller_groove_sets` with default pitch/thickness, and if mounted immediately, atomically unmounts any prior drum in that `(machine_code, roller_position)` slot and logs `unmount` + `mount` events. Role: `admin`, `supervisor`.
  - `mountRollerDrumAction(_prev, formData)`: Mounts a drum onto a target machine (unmounting any prior drum in the same position first and logging `unmount` + `mount` events) OR unmounts a drum back to `'spare'` (logging `unmount`). Role: `admin`, `supervisor`.
  - `updateGrooveSetAction(_prev, formData)`: Updates `pitch_mm`, `target_slab_thickness_mm`, `wire_diameter_mm`, `max_uses`, `manual_offset_uses`, `status`, `notes` on a `roller_groove_sets` row. Role: `admin`, `supervisor`.
  - `logGrooveEventAction(_prev, formData)`: Role: `admin`, `supervisor` (or `operator` strictly when `eventType === 'inspection'`). Inserts `roller_groove_events`, optionally creates a linked `work_orders` row when `createWorkOrder === 'true'` (using `erp_config.work_order_prefix`), and applies state transitions:
    - `inspection`: updates `last_inspected_at` on groove set (if specified) and updates `current_diameter_mm` on drum if `diameterAfterMm` provided.
    - `regroove`: updates `roller_drums.current_diameter_mm` (if `diameterAfterMm` provided; else `current - regroove_depth_loss_mm`), increments `regroove_count`, resets `manual_offset_uses = 0`, sets `last_regrooved_at = performedAt`, sets set status back to `'active'`.
    - `recoat`: updates `roller_drums.initial_diameter_mm = diameterAfterMm`, `current_diameter_mm = diameterAfterMm`, resets `regroove_count = 0`, `manual_offset_uses = 0`, `last_regrooved_at = performedAt`, `status = 'active'` on all sets of that drum.
    - `retire`: sets `roller_drums.status = 'retired'`, `mounted_machine_code = null`, `mounted_at = null`, and sets all its groove sets to `'retired'`.
  - Revalidates `/dashboard/grooves`, `/dashboard/grooves/[serial]`, `/dashboard`, `/dashboard/inventory`, `/dashboard/maintenance`, `/dashboard/settings`.

- [ ] **Step 1: Implement `app/dashboard/grooves/actions.ts`**

Write all 4 Server Actions with strict Zod v4 schemas, RBAC checks, safe error mapping (duplicate serial, invalid diameter bounds), and path revalidation.

- [ ] **Step 2: Verify TypeScript compilation**

Run: `cd maadi && npm run typecheck`
Expected: PASS.

- [ ] **Step 3: Commit**

```bash
git add app/dashboard/grooves/actions.ts
git commit -m "feat(grooves): add RBAC server actions for drums, groove sets, and service events"
```

---

### Task 5: Grooves Module UI (`/dashboard/grooves` & `/dashboard/grooves/[serial]`)

**Files:**
- Create: `app/dashboard/grooves/GrooveForms.tsx`
- Create: `app/dashboard/grooves/GrooveSchedulerPanel.tsx`
- Create: `app/dashboard/grooves/GrooveQualityPanel.tsx`
- Create: `app/dashboard/grooves/page.tsx`
- Create: `app/dashboard/grooves/[serial]/page.tsx`

**Interfaces:**
- Consumes: `lib/analytics/groove-intelligence.ts` functions, `app/dashboard/grooves/actions.ts` actions, `PageHeroBanner`, `formatMoney`, `fmt`, `fmtInt`, `fmtDate`, `createL`, `translateStatus`.

- [ ] **Step 1: Create `app/dashboard/grooves/GrooveForms.tsx`**

Client component (`"use client"`) providing:
- `RegisterDrumForm` (collapsible drawer/panel to register a serialized roller drum + initial groove sets)
- `MountSwapDrumForm` (inline or modal action to mount a drum onto a machine or unmount to spare)
- `LogGrooveEventForm` (log `inspection`, `regroove`, `recoat`, `repair`, `retire` with before/after diameter, groove depth, condition, cost, vendor, notes, and optional "Create Maintenance Work Order" toggle; operators see inspection-only mode)
- `GrooveSetInlineEditForm` (compact inline editor for `pitch_mm`, `target_slab_thickness_mm`, `max_uses`, `manual_offset_uses`, `status`, `notes`)

- [ ] **Step 2: Create `app/dashboard/grooves/GrooveSchedulerPanel.tsx` and `app/dashboard/grooves/GrooveQualityPanel.tsx`**

- `GrooveSchedulerPanel`: Renders per-machine recommendation cards (mounted drum link, coating health bar, Recommended Next Groove Set with score & explainable reason badges, Backup Set, Maintenance/Swap alerts) and interactive slab-thickness filter.
- `GrooveQualityPanel`: Renders Wear-Stage comparison table/bars (`0–50%`, `50–80%`, `80–100%`, `>100%`) showing Breakages / 100 m², Avg Thickness Spread (mm), Avg Bow (mm), Rejected Slabs, Avg Speed (m²/h), plus the Per-Groove-Set Risk Table.

- [ ] **Step 3: Create `app/dashboard/grooves/page.tsx`**

Async Server Component (`force-dynamic`) querying `roller_drum_kpis`, `roller_groove_set_kpis`, `roller_groove_events` (recent 60), `machines`, `operation_kpis` (recent 500), `operation_details` (latest `roller_diameter_mm` per drum for discrepancy check), `quality_records`, `operation_stops`, and `getPlatformConfig()`. Computes intelligence via `lib/analytics/groove-intelligence.ts` and renders:
1. `PageHeroBanner` + 5-card KPI Hero Strip (cost card gated to `canViewCosts`)
2. Filter bar (machine, drum status, target thickness, search)
3. `GrooveSchedulerPanel`
4. Serialized Roller Drum Fleet table + `RegisterDrumForm` / `MountSwapDrumForm` / `LogGrooveEventForm`
5. Groove Set Matrix across drums with `GrooveSetInlineEditForm` & links to `/dashboard/operations?groove=...`
6. `GrooveQualityPanel`
7. Regrooving & Coating Cost Ledger (gated to `admin`/`supervisor`/`accountant`)

- [ ] **Step 4: Create `app/dashboard/grooves/[serial]/page.tsx`**

Async Server Component (`force-dynamic`) mirroring `/dashboard/wires/[serial]/page.tsx`:
- Drum header with serial, coating specs, SVG/Tailwind diameter gauge (`initial → current → min`), regrooves left, diameter discrepancy warning (if > 2 mm), and quick actions (`MountSwapDrumForm`, `LogGrooveEventForm`).
- Drum's Groove Sets (`1..N`) with `GrooveSetInlineEditForm`.
- Chronological Service & Diameter Timeline (`roller_groove_events` with cost & Work Order link).
- Drum-specific Quality & Wire Breakage Summary.
- Recent Cutting Operations table linked to this drum.

- [ ] **Step 5: Verify TypeScript compilation**

Run: `cd maadi && npm run typecheck`
Expected: PASS.

- [ ] **Step 6: Commit**

```bash
git add app/dashboard/grooves/
git commit -m "feat(grooves): build /dashboard/grooves workbench and /dashboard/grooves/[serial] detail page"
```

---

### Task 6: Existing Module Integrations & Full Verification

**Files:**
- Modify: `app/dashboard/operations/actions.ts:55-65`
- Modify: `app/dashboard/operations/OperationDataForm.tsx:580-615`
- Modify: `app/dashboard/operations/page.tsx:285-310`
- Modify: `app/dashboard/components/DashboardAnalyticsSuite.tsx:395-445`
- Modify: `app/dashboard/inventory/page.tsx:165-178`
- Modify: `app/dashboard/settings/tabs/MachinesShiftsTabs.tsx:288-340`
- Modify: `lib/reports/queries.ts:195-210,850-875`

- [ ] **Step 1: Widen `groove_set` to `1..24` in Operations**

Update Zod schema in `app/dashboard/operations/actions.ts` (`max(24)`), and widen groove set dropdown options in `OperationDataForm.tsx` and `operations/page.tsx` to support dynamic `1..24` (defaulting to machine's `groove_sets_count` or 6+ options).

- [ ] **Step 2: Update existing `roller_groove_kpis` consumers**

- `DashboardAnalyticsSuite.tsx`: link "Manage Grooves" to `/dashboard/grooves`, key by `g.groove_set_id ?? g.groove_set`, show machine badge when `g.machine_code` is present.
- `inventory/page.tsx`: wrap/add direct link to `/dashboard/grooves` from the Guide Roller Grooves card.
- `MachinesShiftsTabs.tsx`: key by `g.groove_set_id ?? g.groove_set`, show `machine_code` / `drum_serial`, and replace the legacy inline `roller_grooves` form with a clean read-only summary + "Open Roller & Groove Module →" button linking to `/dashboard/grooves`.
- `lib/reports/queries.ts`: include `machineCode` / `drumSerial` in `RollerGrooveReportRow` if available.

- [ ] **Step 3: Run full verification suite**

Run:
1. `cd maadi && npm test`
2. `cd maadi && npm run typecheck`
3. `cd maadi && npm run lint`
4. `cd maadi && npm run build`

Expected: All 4 commands exit with code 0 and zero errors.

- [ ] **Step 4: Commit**

```bash
git add app/dashboard/operations/ app/dashboard/components/DashboardAnalyticsSuite.tsx app/dashboard/inventory/page.tsx app/dashboard/settings/tabs/MachinesShiftsTabs.tsx lib/reports/queries.ts
git commit -m "feat(grooves): integrate groove module links, 1-24 set support, and multi-machine keys"
```
