# StonePlant OS Vertical Expansion Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Expand WireCut OS into **StonePlant OS** to track the full stone plant value chain (Quarry/Block Receipt → Sawing → Resin/Epoxy → Polishing → Cut-to-Size) with hybrid Bundle + QR Slab tracking, auto-splitting, cumulative SQL unit costing, and a tablet-first Floor Terminal with camera QR scanning.

**Architecture:** We extend the existing multi-tenant PostgreSQL/Supabase core (`machines`, `raw_blocks`, `slab_bundles`) with unified `stage_runs`, `stage_run_inputs`, `stage_consumptions`, and `slabs` tables, plus `security_invoker = true` SQL views (`bundle_cost_kpis`, `slab_cost_kpis`) that union MWS-01 `operation_cost_kpis` with manual/tablet stage runs. On the frontend, we add a tablet-first `/dashboard/floor-terminal` with offline-sync support and an integrated camera QR scanner, gated by `MODULE_KEYS` in `lib/platform-config.ts`.

**Tech Stack:** Next.js 16 (App Router, React 19, TypeScript strict), Supabase (PostgreSQL 15+, RLS, RPC), Tailwind CSS 4, Zod 4, Vitest 4, Playwright, `html5-qrcode` (with `BarcodeDetector` fast path).

**Spec:** [2026-12-16-stoneplant-vertical-expansion-design.md](file:///d:/versions/maddi%20marbl%20saas/maadi/docs/superpowers/specs/2026-12-16-stoneplant-vertical-expansion-design.md)

## Global Constraints
- **Multi-Tenancy & RLS:** Every new table and view MUST include `tenant_id` scoped via `public.current_tenant_id()`, and natural-key `UNIQUE` constraints MUST be composite `(tenant_id, <key>)` per `028_multi_tenancy_rls.sql` and `029_scope_natural_keys_and_billing.sql`.
- **SQL-First KPIs:** All cumulative cost, breakage adjustment, and waste calculations MUST live in PostgreSQL views with `security_invoker = true`, never duplicated in React.
- **Audit & Bilingual UI:** Every new table MUST attach `record_audit_log()` trigger; all new UI labels MUST exist in both `ar` and `en` i18n dictionaries.
- **Backward Compatibility:** Existing `MWS-01` `operations`, `operation_cost_kpis`, `raw_blocks`, and `slab_bundles` records MUST continue working with zero breaking changes.
- **Zero Fake Data:** Missing numeric metrics MUST render as `"—"` via `fmt()`, never `0` or `NaN`.

## Review Focus
- **Partial bundle split / serialization boundary:** Splitting a non-serialized bundle (`split_bundle`) where `p_slabs_to_split <= 0` or `>= slab_count`, or attempting to split an already `is_serialized = true` bundle, must be rejected cleanly without corrupting `area_m2`.
- **Double-counting `quarry_prep` squaring cost:** When a `raw_block` has both a manual `squaring_cost` and `quarry_prep` `stage_runs`, `bundle_cost_kpis` must use the `quarry_prep` run cost and ignore manual `squaring_cost`.
- **Total breakage in a stage run (`good_area_m2 = 0`):** If all slabs in a run break, `effective_cost_per_m2` in `bundle_cost_kpis` / `slab_cost_kpis` must return `NULL` (rendered as `"—"`), never division-by-zero.
- **Offline duplicate submission on Floor Terminal:** Re-syncing the same `stage_run_complete` mutation from `offline-queue.ts` must deduplicate via `offline_sync_receipts.client_id` without double-deducting inventory.
- **Camera permission denied / unsupported browser in QR scanner:** `QrScannerModal` must gracefully fall back to manual `slab_code` / `bundle_code` text input without crashing.

---

### Task 1: Database Schema Migration (`030_stoneplant_vertical_expansion.sql`)

**Files:**
- Create: `maadi/supabase/migrations/030_stoneplant_vertical_expansion.sql`
- Test: `maadi/tests/stoneplant-schema.test.ts`

**Interfaces:**
- Produces: Tables `public.slabs`, `public.stage_runs`, `public.stage_run_inputs`, `public.stage_consumptions`; new columns on `public.machines`, `public.raw_blocks`, `public.slab_bundles`; tenant-scoped RLS policies and audit triggers.

- [ ] **Step 1: Write the failing schema contract test**
  Create `maadi/tests/stoneplant-schema.test.ts` asserting that `030_stoneplant_vertical_expansion.sql` defines `slabs`, `stage_runs`, `stage_run_inputs`, `stage_consumptions`, `parent_bundle_id`, `is_serialized`, `machine_type`, `stage_type`, `input_mode`, `gross_length_mm`, `transport_cost`, `squaring_cost`, `security_invoker`, and `tenant_id` RLS policies.
- [ ] **Step 2: Run test to verify it fails**
  Run: `npx vitest run tests/stoneplant-schema.test.ts`
  Expected: FAIL with file not found for `030_stoneplant_vertical_expansion.sql`.
- [ ] **Step 3: Create `maadi/supabase/migrations/030_stoneplant_vertical_expansion.sql`**
  - `ALTER TABLE public.machines` adding `machine_type`, `stage_type`, `input_mode`, `depreciation_per_h`, `labour_rate_per_h`, `consumable_profile` with `CHECK` constraints and defaults (`multi_wire`, `sawing`, `plc_csv` for existing rows).
  - `ALTER TABLE public.raw_blocks` adding `gross_length_mm`, `gross_width_mm`, `gross_height_mm`, `transport_cost`, `squaring_cost`.
  - `ALTER TABLE public.slab_bundles` adding `parent_bundle_id`, `current_stage`, `is_serialized`, and updating `status` `CHECK` to `('in_stock', 'in_process', 'reserved', 'consumed', 'shipped')`.
  - `CREATE TABLE public.slabs` (`tenant_id`, `slab_code`, `bundle_id`, `slab_index`, `net_length_mm`, `net_width_mm`, `thickness_mm`, generated `net_area_m2`, `grade`, `current_stage`, `defect_notes`, `photo_url`, `status`, `UNIQUE(tenant_id, slab_code)`).
  - `CREATE TABLE public.stage_runs` (`tenant_id`, `run_code`, `machine_code`, `stage_type`, `operator_id`, `shift_id`, `started_at`, `ended_at`, `duration_hours`, `meter_area_m2`, `power_kwh`, `status`, `source`, `legacy_operation_id`, `UNIQUE(tenant_id, run_code)`).
  - `CREATE TABLE public.stage_run_inputs` (`tenant_id`, `stage_run_id`, `raw_block_id`, `bundle_id`, `slab_id`, `input_slabs_count`, `output_slabs_count`, `broken_count`, `input_area_m2`, `output_area_m2`, `new_grade`, `output_order_line_id`, `delivered_area_m2`).
  - `CREATE TABLE public.stage_consumptions` (`tenant_id`, `stage_run_id`, `inventory_item_id`, `qty_used`, `unit_cost_snapshot`, `notes`).
  - Enable RLS, tenant-isolated `SELECT`/`INSERT`/`UPDATE`/`DELETE` policies (`operator` allowed on `slabs`, `stage_runs`, `stage_run_inputs`, `stage_consumptions`; `admin`/`supervisor` for `DELETE`), and `record_audit_log()` triggers on all 4 new tables.
- [ ] **Step 4: Run test to verify it passes**
  Run: `npx vitest run tests/stoneplant-schema.test.ts`
  Expected: PASS.
- [ ] **Step 5: Commit**
  ```bash
  git add supabase/migrations/030_stoneplant_vertical_expansion.sql tests/stoneplant-schema.test.ts
  git commit -m "feat(db): add StonePlant OS multi-stage and hybrid slab schema (030)"
  ```

---

### Task 2: Hybrid Bundle RPCs, Sync Triggers & Cumulative Costing SQL Views (`031_stoneplant_rpcs_and_views.sql`)

**Files:**
- Create: `maadi/supabase/migrations/031_stoneplant_rpcs_and_views.sql`
- Modify: `maadi/tests/stoneplant-schema.test.ts`

**Interfaces:**
- Consumes: Tables from `030_stoneplant_vertical_expansion.sql`, `public.operation_cost_kpis`, `public.cost_inputs`.
- Produces:
  - `public.split_bundle(p_bundle_id bigint, p_slabs_to_split integer, p_new_grade text, p_new_stage text) RETURNS bigint`
  - `public.serialize_bundle_to_slabs(p_bundle_id bigint, p_default_length_mm numeric, p_default_width_mm numeric) RETURNS integer`
  - `public.bundle_cost_kpis` view (`security_invoker = true`)
  - `public.slab_cost_kpis` view (`security_invoker = true`)

- [ ] **Step 1: Add failing tests for RPCs, guards, and view formulas in `maadi/tests/stoneplant-schema.test.ts`**
  Assert presence of `split_bundle`, `serialize_bundle_to_slabs`, `trg_sync_serialized_bundle`, `bundle_cost_kpis`, `slab_cost_kpis`, `security_invoker = true`, volume-weighted block allocation (`area_m2 * thickness_mm`), and `NULLIF(..., 0)` division guards.
- [ ] **Step 2: Run test to verify it fails**
  Run: `npx vitest run tests/stoneplant-schema.test.ts`
  Expected: FAIL.
- [ ] **Step 3: Create `maadi/supabase/migrations/031_stoneplant_rpcs_and_views.sql`**
  - Implement `split_bundle(...)` (`SECURITY INVOKER`): rejects if `is_serialized = true` or `p_slabs_to_split <= 0` or `p_slabs_to_split >= slab_count`; computes proportional `split_area_m2`; decrements parent `slab_count` and `area_m2`; inserts child bundle with `parent_bundle_id = p_bundle_id` and unique `bundle_code` suffix (`-S1`, `-S2`, ...).
  - Implement `serialize_bundle_to_slabs(...)` (`SECURITY INVOKER`): generates `1..slab_count` rows in `public.slabs` with `slab_code = bundle_code || '-L' || LPAD(i::text, 2, '0')`, marks `is_serialized = true`.
  - Create `sync_serialized_bundle()` trigger on `public.slabs` (`AFTER INSERT OR UPDATE OR DELETE`) updating parent `slab_bundles.slab_count` and `area_m2` from non-broken/non-scrapped slabs.
  - Create `bundle_cost_kpis` (`security_invoker = true`) computing:
    - `block_landed_cost` (with `quarry_prep` run cost precedence over manual `raw_blocks.squaring_cost`), allocated by `area_m2 * thickness_mm`.
    - `sawing_cost` unioning `operation_cost_kpis` and `stage_runs` (`stage_type = 'sawing'`).
    - `downstream_cost` from `stage_runs` (`resin`, `polishing`, `cut_to_size`) using per-machine `depreciation_per_h`/`labour_rate_per_h` fallback to `cost_inputs`, estimated power `power_rating_kw * duration_hours` when `power_kwh IS NULL`, and `stage_consumptions`, allocated proportionally by `output_area_m2`.
    - `effective_cost_per_m2 = total_accumulated_cost / NULLIF(good_area_m2, 0)`.
  - Create `slab_cost_kpis` (`security_invoker = true`) projecting per-slab accumulated cost and net area.
- [ ] **Step 4: Run test to verify it passes**
  Run: `npx vitest run tests/stoneplant-schema.test.ts`
  Expected: PASS.
- [ ] **Step 5: Commit**
  ```bash
  git add supabase/migrations/031_stoneplant_rpcs_and_views.sql tests/stoneplant-schema.test.ts
  git commit -m "feat(db): add bundle split/serialize RPCs and cumulative cost KPI views (031)"
  ```

---

### Task 3: Platform Config & Pure Domain Logic (`lib/platform-config.ts`, `lib/stoneplant.ts`)

**Files:**
- Modify: `maadi/lib/platform-config.ts:192-335`
- Create: `maadi/lib/stoneplant.ts`
- Create: `maadi/tests/stoneplant-domain.test.ts`

**Interfaces:**
- Produces:
  - Updated `MODULE_KEYS` in `lib/platform-config.ts` (`stage_resin`, `stage_polishing`, `stage_cut_to_size`, `slab_qr_registry`) and extended `MachineRecord` (`machine_type`, `stage_type`, `input_mode`, `depreciation_per_h`, `labour_rate_per_h`).
  - `lib/stoneplant.ts`: `STAGE_TYPES`, `MACHINE_TYPES`, `INPUT_MODES`, `stageRunCompleteSchema`, `splitBundleSchema`, `serializeBundleSchema`, `calculateBundleSplit(...)`, `calculateLandedCost(...)`, `calculateWasteMetrics(...)`.

- [ ] **Step 1: Write failing unit tests in `maadi/tests/stoneplant-domain.test.ts`**
  Test `calculateBundleSplit(30, 240, 5)` -> `{ parentSlabs: 25, parentAreaM2: 200, childSlabs: 5, childAreaM2: 40 }`, rejection of `splitCount >= totalSlabs`, `calculateLandedCost` precedence (`quarryPrepCost > 0` overrides manual `squaringCost`), `calculateWasteMetrics(100, 82)` -> `{ wasteM2: 18, wastePct: 18 }`, and `MODULE_KEYS` containing all 4 new module keys.
- [ ] **Step 2: Run test to verify it fails**
  Run: `npx vitest run tests/stoneplant-domain.test.ts`
  Expected: FAIL.
- [ ] **Step 3: Update `maadi/lib/platform-config.ts` and create `maadi/lib/stoneplant.ts`**
  Add the 4 new module keys to `MODULE_KEYS` and `featureFlagsSchema.shape.modules` (default `true`), extend `MachineRecord`, and implement the Zod schemas and pure helper functions in `lib/stoneplant.ts`.
- [ ] **Step 4: Run test & typecheck**
  Run: `npx vitest run tests/stoneplant-domain.test.ts tests/platform-config.test.ts && npm run typecheck`
  Expected: PASS with 0 type errors.
- [ ] **Step 5: Commit**
  ```bash
  git add lib/platform-config.ts lib/stoneplant.ts tests/stoneplant-domain.test.ts
  git commit -m "feat(domain): add StonePlant stage schemas, module flags, and pure cost/split helpers"
  ```

---

### Task 4: Floor Terminal Server Actions & Offline Sync Integration

**Files:**
- Create: `maadi/app/dashboard/floor-terminal/actions.ts`
- Modify: `maadi/lib/offline-queue.ts:1-60`
- Modify: `maadi/app/api/offline-sync/route.ts:1-85`
- Create: `maadi/tests/stoneplant-actions.test.ts`

**Interfaces:**
- Consumes: `lib/stoneplant.ts` schemas, `requireRole` from `lib/auth.ts`.
- Produces:
  - `completeStageRunAction(input: StageRunCompleteInput): Promise<ActionResult<{ runId: number; runCode: string }>>`
  - `splitBundleAction(input: SplitBundleInput): Promise<ActionResult<{ childBundleId: number }>>`
  - `serializeBundleAction(input: SerializeBundleInput): Promise<ActionResult<{ slabCount: number }>>`
  - `OfflineMutationType` extended with `"stage_run_complete"`.

- [ ] **Step 1: Write failing tests in `maadi/tests/stoneplant-actions.test.ts`**
  Mock Supabase client + `requireRole` and assert: `operator` role is permitted for `completeStageRunAction`, `splitBundleAction`, `serializeBundleAction`; `viewer` role is rejected; invalid split counts return `{ ok: false }`; `/api/offline-sync` accepts `type: "stage_run_complete"` and deduplicates by `clientId`.
- [ ] **Step 2: Run test to verify it fails**
  Run: `npx vitest run tests/stoneplant-actions.test.ts`
  Expected: FAIL.
- [ ] **Step 3: Implement `actions.ts` and extend `offline-queue.ts` + `/api/offline-sync/route.ts`**
  Implement `completeStageRunAction`, `splitBundleAction`, `serializeBundleAction` with `requireRole(["admin", "supervisor", "operator"])`, optional `auto_deduct_inventory` movement insertion, and wire `"stage_run_complete"` into `offline-queue.ts` and `/api/offline-sync/route.ts`.
- [ ] **Step 4: Run tests & typecheck**
  Run: `npx vitest run tests/stoneplant-actions.test.ts tests/offline-queue.test.ts tests/offline-sync-api.test.ts && npm run typecheck`
  Expected: PASS.
- [ ] **Step 5: Commit**
  ```bash
  git add app/dashboard/floor-terminal/actions.ts lib/offline-queue.ts app/api/offline-sync/route.ts tests/stoneplant-actions.test.ts
  git commit -m "feat(api): add floor terminal server actions and offline-sync stage_run support"
  ```

---

### Task 5: Camera QR Scanner & Printable QR Labels

**Files:**
- Modify: `maadi/package.json` (add `html5-qrcode`)
- Create: `maadi/app/components/QrScannerModal.tsx`
- Create: `maadi/app/components/QrLabelSheet.tsx`
- Create: `maadi/tests/qr-scanner-smoke.test.tsx`

**Interfaces:**
- Produces:
  - `<QrScannerModal open={boolean} onClose={() => void} onScan={(code: string) => void} />`
  - `<QrLabelSheet items={Array<{ code: string; title: string; subtitle: string }>} />`

- [ ] **Step 1: Write failing component smoke test in `maadi/tests/qr-scanner-smoke.test.tsx`**
  Render `QrScannerModal` in a test DOM without `navigator.mediaDevices`, verify it falls back cleanly to the manual code input and invokes `onScan("BND-01-L01")` on submit without throwing.
- [ ] **Step 2: Run test to verify it fails**
  Run: `npx vitest run tests/qr-scanner-smoke.test.tsx`
  Expected: FAIL.
- [ ] **Step 3: Install `html5-qrcode` and implement `QrScannerModal.tsx` + `QrLabelSheet.tsx`**
  Use native `BarcodeDetector` when supported, otherwise `html5-qrcode`, with a manual code fallback input when camera permission is denied or unavailable.
- [ ] **Step 4: Run test & typecheck**
  Run: `npx vitest run tests/qr-scanner-smoke.test.tsx && npm run typecheck`
  Expected: PASS.
- [ ] **Step 5: Commit**
  ```bash
  git add package.json package-lock.json app/components/QrScannerModal.tsx app/components/QrLabelSheet.tsx tests/qr-scanner-smoke.test.tsx
  git commit -m "feat(ui): add camera QR scanner modal with manual fallback and QR label sheet"
  ```

---

### Task 6: Floor Terminal UI, Block Yard & Slab QR Registry + i18n

**Files:**
- Create: `maadi/app/dashboard/floor-terminal/page.tsx`
- Create: `maadi/app/dashboard/floor-terminal/FloorTerminalClient.tsx`
- Create: `maadi/app/dashboard/slabs/page.tsx`
- Modify: `maadi/app/dashboard/block-yard/BlockYardPanels.tsx`
- Modify: `maadi/lib/i18n/dictionaries/en.ts` and `maadi/lib/i18n/dictionaries/ar.ts`
- Modify: `maadi/app/dashboard/components/Sidebar.tsx` (or navigation config where `MODULE_KEYS` are mapped)
- Create: `maadi/tests/stoneplant-ui-smoke.test.tsx`

**Interfaces:**
- Consumes: `floor-terminal/actions.ts`, `QrScannerModal.tsx`, `QrLabelSheet.tsx`, `bundle_cost_kpis`, `slab_cost_kpis`, `enqueueOfflineMutation`.

- [ ] **Step 1: Write failing UI & i18n parity tests in `maadi/tests/stoneplant-ui-smoke.test.tsx`**
  Assert that `FloorTerminalClient` renders machine/stage selection, QR scan trigger, meter area input, breakage input, and offline queue fallback; verify all new i18n keys exist in both `en` and `ar` dictionaries.
- [ ] **Step 2: Run test to verify it fails**
  Run: `npx vitest run tests/stoneplant-ui-smoke.test.tsx`
  Expected: FAIL.
- [ ] **Step 3: Implement Floor Terminal, Slab QR Registry, Block Yard enhancements, i18n & Sidebar links**
  - `/dashboard/floor-terminal`: tablet-friendly large touch controls, Camera QR scan button, bundle/slab selector, consumables picker, breakage & grade split inputs, online/offline submission.
  - `/dashboard/slabs`: individual QR slab registry showing `slab_cost_kpis`, net dimensions, grade, photo, and `QrLabelSheet` print button.
  - `/dashboard/block-yard`: add `gross_*` vs `net_*`, `transport_cost`, `squaring_cost`, cumulative `bundle_cost_kpis` cost/m², "Split Bundle", and "Generate QR Slabs" buttons.
  - Add navigation links gated by `stage_resin`, `stage_polishing`, `stage_cut_to_size`, `slab_qr_registry` and add `ar`/`en` translations.
- [ ] **Step 4: Run full test suite & typecheck**
  Run: `npm run typecheck && npm test`
  Expected: All unit & smoke tests PASS.
- [ ] **Step 5: Commit**
  ```bash
  git add app/dashboard/floor-terminal app/dashboard/slabs app/dashboard/block-yard lib/i18n tests/stoneplant-ui-smoke.test.tsx
  git commit -m "feat(ui): add tablet Floor Terminal, QR Slab Registry, and cumulative Block Yard views"
  ```

---

## Self-Review Checklist (Verified)
- **Spec Coverage:** Every section (5.1 Machines, 5.2 Raw Blocks, 5.3 Hybrid Bundle + QR Slabs + Auto-Split, 5.4 Stage Runs & Consumptions, 5.5 Cumulative SQL Views & RBAC, 5.6 Floor Terminal + Camera QR + Module Flags) maps directly to Tasks 1–6.
- **Type & Name Consistency:** `split_bundle`, `serialize_bundle_to_slabs`, `bundle_cost_kpis`, `slab_cost_kpis`, `stage_runs`, `stage_run_inputs`, `stage_consumptions`, `stage_run_complete` match across all tasks.
- **Review Focus Coverage:** Each of the 5 failure modes has explicit assertions in Tasks 2, 3, 4, and 5.
