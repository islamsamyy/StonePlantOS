# Operator Roller Groove Sheet Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build a dedicated, shop-floor digital Roller Groove Sheet (`/dashboard/groove-sheet`) synchronized with `operations`, `operation_details`, `operation_stones`, and `roller_groove_sets`, reproducing the physical paper sheet's checkmark grid, continuous blue vertical "worn/dead" groove strikethrough, slabs/block-type columns, and quick-add cut row.

**Architecture:** Pure domain helpers (`lib/groove-sheet.ts`) compute cell states, blue vertical worn-line ranges, multi-block parsing (`88/24` + `Daino / S.E`), and operator 15-minute undo eligibility. A new Supabase migration (`020_groove_sheet_operator_log.sql`) adds `worn_at_operation_id` / `worn_at` / `worn_by` to `roller_groove_sets`, exposes them on KPI views, clears them on `regroove`/`recoat`, and adds two `SECURITY DEFINER` RPCs (`mark_groove_set_worn`, `reopen_groove_set`). Server Actions in `app/dashboard/groove-sheet/actions.ts` drive an optimistic, print-ready interactive matrix component at `/dashboard/groove-sheet`.

**Tech Stack:** Next.js 16 (App Router, Server Actions), React 19, TypeScript, Tailwind CSS v4, Supabase Postgres + RLS, Zod v4, Vitest.

**Spec:** `docs/superpowers/specs/2026-12-05-operator-groove-sheet-design.md`

## Global Constraints

- Bilingual Arabic (`ar`) and English (`en`) UI using `createL` / `useLocale()` and full RTL/LTR support.
- Unknown/null numeric values display `"—"`, never `0` or `NaN` (`lib/kpi.ts` Hard Rule 1).
- Operators (`operator` role) may mark grooves worn and quick-add cuts, may undo a worn mark only within 15 minutes of `worn_at`, and may never delete operations or edit regroove/recoat costs.
- Supervisors and admins (`supervisor`, `admin`) may reopen any worn groove at any time.
- Existing `roller_groove_set_kpis` and `roller_groove_kpis` view columns must remain backward-compatible (new columns appended at the end).

## Review Focus

1. **Multi-block input mismatch**: Operator enters `88/24` slabs with a single stone `"S.E"` (or 1 slab count with 2 stones `"Daino / S.E"`) — must pair cleanly without crashing or dropping blocks (reuse single stone name across slab entries, or distribute/keep null slabs on extra stones).
2. **Worn groove marked before visible window**: A groove has `status = 'worn'` and `worn_at_operation_id = 95`, while the sheet shows cuts `117..146` — the entire visible column must still render the continuous blue vertical line and stay locked.
3. **Worn groove with null `worn_at_operation_id`**: A groove was marked `worn` from `/dashboard/grooves` admin page without a cut ID — the entire visible column must render as worn/locked in blue rather than appearing active.
4. **Selecting a worn groove via race condition or quick-add**: Server action must reject assigning `groove_set` if that groove set is currently `worn`, `regrooving`, or `retired` on the machine's mounted drum.
5. **Operator undo expiry**: Operator tries to reopen a groove 16 minutes after marking it worn — both UI helper and Postgres RPC `reopen_groove_set` must enforce the 15-minute limit and return a clear message.

---

### Task 1: Pure Groove-Sheet Domain Helpers & Unit Tests

**Files:**
- Create: `lib/groove-sheet.ts`
- Test: `tests/groove-sheet.test.ts`

**Interfaces:**
- Consumes: none (pure TypeScript module)
- Produces:
  - `export type GrooveCellState = "empty" | "checked" | "worn_start" | "worn_line" | "checked_then_worn";`
  - `export interface GrooveSheetSetInfo { id: number; groove_set: number; status: string; current_uses: number; max_uses: number; worn_at_operation_id: number | null; worn_at: string | null; worn_by: string | null; notes: string | null; }`
  - `export interface ParsedBlockEntry { stone_name: string; slabs: number | null; }`
  - `export function parseQuickBlocks(slabsInput: string, stonesInput: string): ParsedBlockEntry[]`
  - `export function formatOperationSlabsAndStones(stoneRows: Array<{ stone_name: string; slabs: number | null }>): { slabsLabel: string; stonesLabel: string }`
  - `export function computeGrooveCellState(params: { operationId: number; opGrooveSet: number | null; grooveSetInfo: GrooveSheetSetInfo }): GrooveCellState`
  - `export function isGrooveColumnLockedAtRow(operationId: number, grooveSetInfo: GrooveSheetSetInfo): boolean`
  - `export function canReopenGrooveSet(role: string | null | undefined, wornAtIso: string | null | undefined, nowMs?: number): boolean`

- [ ] **Step 1: Write the failing unit tests in `tests/groove-sheet.test.ts`**

Cover:
- `parseQuickBlocks("88/24", "Daino / S.E")` -> `[{ stone_name: "Daino", slabs: 88 }, { stone_name: "S.E", slabs: 24 }]`
- `parseQuickBlocks("88/24", "S.E")` -> `[{ stone_name: "S.E", slabs: 88 }, { stone_name: "S.E", slabs: 24 }]` (Review Focus #1)
- `parseQuickBlocks("90", "Italian Carrara")` -> `[{ stone_name: "Italian Carrara", slabs: 90 }]`
- `parseQuickBlocks("", "Daino / S.E")` -> `[{ stone_name: "Daino", slabs: null }, { stone_name: "S.E", slabs: null }]`
- `formatOperationSlabsAndStones([{ stone_name: "Daino", slabs: 88 }, { stone_name: "S.E", slabs: 24 }])` -> `{ slabsLabel: "88 / 24", stonesLabel: "Daino / S.E" }`
- `computeGrooveCellState`:
  - Active groove, matching `opGrooveSet` -> `"checked"`; non-matching -> `"empty"`.
  - Worn groove with `worn_at_operation_id = 126`:
    - At op `125` (checked) -> `"checked"`; at op `125` (unchecked) -> `"empty"`.
    - At op `126` (unchecked) -> `"worn_start"`; at op `126` (checked) -> `"checked_then_worn"`.
    - At op `127` -> `"worn_line"`.
  - Worn groove with `worn_at_operation_id = 95` viewed at op `117` -> `"worn_line"` (Review Focus #2).
  - Worn groove with `worn_at_operation_id = null` viewed at op `117` -> `"worn_line"` (Review Focus #3).
- `canReopenGrooveSet`:
  - `admin` / `supervisor` -> `true` even when `wornAtIso` is 2 days old.
  - `operator` with `wornAtIso` 5 minutes ago -> `true`; 16 minutes ago -> `false` (Review Focus #5).
  - `viewer` / `accountant` -> `false`.

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run tests/groove-sheet.test.ts` (in `d:\maddi marbl\maadi`)
Expected: FAIL because `lib/groove-sheet.ts` does not exist yet.

- [ ] **Step 3: Implement `lib/groove-sheet.ts`**

Implement all exported functions cleanly with zero external runtime dependencies.

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run tests/groove-sheet.test.ts`
Expected: PASS (all tests green).

---

### Task 2: Database Migration `020_groove_sheet_operator_log.sql` & Types

**Files:**
- Create: `supabase/migrations/020_groove_sheet_operator_log.sql`
- Modify: `lib/database.types.ts`

**Interfaces:**
- Consumes: `public.roller_groove_sets`, `public.roller_groove_events`, `public.roller_groove_set_kpis`, `public.roller_groove_kpis`, `public.log_roller_groove_event` (from `018_roller_groove_module.sql`)
- Produces:
  - Columns on `public.roller_groove_sets`: `worn_at_operation_id bigint`, `worn_at timestamp without time zone`, `worn_by text`
  - Appended columns on `public.roller_groove_set_kpis` and `public.roller_groove_kpis`
  - RPC `public.mark_groove_set_worn(p_groove_set_id bigint, p_operation_id bigint DEFAULT NULL, p_performed_by text DEFAULT NULL, p_notes text DEFAULT NULL) RETURNS jsonb`
  - RPC `public.reopen_groove_set(p_groove_set_id bigint, p_performed_by text DEFAULT NULL, p_notes text DEFAULT NULL) RETURNS jsonb`

- [ ] **Step 1: Create `supabase/migrations/020_groove_sheet_operator_log.sql`**

Include:
- `ALTER TABLE public.roller_groove_sets ADD COLUMN IF NOT EXISTS worn_at_operation_id bigint REFERENCES public.operations(id) ON DELETE SET NULL`, `worn_at timestamp without time zone`, `worn_by text`.
- `CREATE INDEX IF NOT EXISTS idx_roller_groove_sets_worn_op ON public.roller_groove_sets (worn_at_operation_id) WHERE worn_at_operation_id IS NOT NULL;`.
- Recreate `public.roller_groove_set_kpis` and `public.roller_groove_kpis` with `worn_at_operation_id`, `worn_at`, `worn_by` appended at the end + `GRANT SELECT`.
- Update `public.log_roller_groove_event` so `regroove` and `recoat` reset `worn_at_operation_id = NULL, worn_at = NULL, worn_by = NULL`.
- Create `public.mark_groove_set_worn(...)` (`SECURITY DEFINER`, `SET search_path = public`): allows `admin`, `supervisor`, `operator`; updates `roller_groove_sets` to `status = 'worn'` with `worn_at_operation_id`, `worn_at = now()`, `worn_by`; inserts an `inspection` event into `roller_groove_events` (cost `0`).
- Create `public.reopen_groove_set(...)` (`SECURITY DEFINER`, `SET search_path = public`): allows `admin`/`supervisor` anytime, or `operator` when `worn_at IS NOT NULL AND now() - worn_at <= interval '15 minutes'`; resets `status = 'active'`, `worn_at_operation_id = NULL`, `worn_at = NULL`, `worn_by = NULL`; inserts an `inspection` event.
- `GRANT EXECUTE` on both RPCs to `authenticated`.

- [ ] **Step 2: Update `lib/database.types.ts`**

Add `worn_at_operation_id`, `worn_at`, `worn_by` to `roller_groove_sets`, `roller_groove_set_kpis`, and `roller_groove_kpis`, and add `mark_groove_set_worn` and `reopen_groove_set` under `Database["public"]["Functions"]`.

- [ ] **Step 3: Run typecheck**

Run: `npm run typecheck` (in `d:\maddi marbl\maadi`)
Expected: PASS with 0 errors.

---

### Task 3: Server Actions for Groove Sheet (`app/dashboard/groove-sheet/actions.ts`)

**Files:**
- Create: `app/dashboard/groove-sheet/actions.ts`

**Interfaces:**
- Consumes: `lib/groove-sheet.ts` (`parseQuickBlocks`), `lib/auth.ts` (`requireRole`), `lib/supabase/server.ts` (`createUserServerClient`), `lib/analytics/groove-intelligence.ts` (`formatCairoTimestamp`), `lib/platform-config.ts` (`ActionResult`)
- Produces:
  - `export async function setOperationGrooveAction(input: { operationId: number; machineCode: string; grooveSet: number | null }): Promise<ActionResult>`
  - `export async function markGrooveWornAction(input: { grooveSetId: number; operationId: number | null; notes?: string }): Promise<ActionResult>`
  - `export async function reopenGrooveAction(input: { grooveSetId: number; notes?: string }): Promise<ActionResult>`
  - `export async function quickAddCutRowAction(prev: ActionResult | null, formData: FormData): Promise<ActionResult>`

- [ ] **Step 1: Implement `app/dashboard/groove-sheet/actions.ts`**

Key rules:
- All 4 actions call `requireRole(["admin", "supervisor", "operator"])`.
- `setOperationGrooveAction`: if `grooveSet !== null`, verify the mounted drum's `roller_groove_sets` row for `(machineCode, grooveSet)` is NOT in `('worn', 'regrooving', 'retired')` (Review Focus #4). Upsert `operation_details` (`operation_id`, `groove_set`). Revalidate `/dashboard/groove-sheet`, `/dashboard/grooves`, `/dashboard/operations`, `/dashboard/operations/${operationId}`.
- `markGrooveWornAction`: calls `supabase.rpc("mark_groove_set_worn", ...)`. Revalidates paths.
- `reopenGrooveAction`: calls `supabase.rpc("reopen_groove_set", ...)`. Revalidates paths.
- `quickAddCutRowAction`: validates `operationId` (positive int), `machineCode`, optional `grooveSet` (rejects if worn), `slabsInput`, `stonesInput`, optional `notes`. Checks operation ID doesn't already exist. Inserts `operations` (status `completed`, `started_at = nowCairo`), `operation_details` (`groove_set`, `operator_start = profile.full_name || profile.email`, `notes`), and `operation_stones` rows from `parseQuickBlocks(slabsInput, stonesInput)` (resolving `stone_id` from `stones` table by case-insensitive name match when available). Revalidates paths.

- [ ] **Step 2: Run typecheck**

Run: `npm run typecheck`
Expected: PASS with 0 errors.

---

### Task 4: Operator Groove Sheet UI (`/dashboard/groove-sheet`) + Navigation & i18n

**Files:**
- Create: `app/dashboard/groove-sheet/page.tsx`
- Create: `app/dashboard/groove-sheet/GrooveSheetClient.tsx`
- Modify: `lib/i18n/dictionaries/nav.ts`
- Modify: `lib/platform-config.ts`
- Modify: `app/dashboard/components/Sidebar.tsx`
- Modify: `app/dashboard/components/Header.tsx`
- Modify: `app/dashboard/components/CommandPalette.tsx`
- Modify: `app/dashboard/grooves/page.tsx` (add quick link button to `/dashboard/groove-sheet`)
- Modify: `app/dashboard/operator-log/page.tsx` (add quick link button to `/dashboard/groove-sheet`)

**Interfaces:**
- Consumes: `lib/groove-sheet.ts`, `app/dashboard/groove-sheet/actions.ts`
- Produces: `/dashboard/groove-sheet` route accessible from Sidebar, Header, CommandPalette, `/dashboard/grooves`, and `/dashboard/operator-log`.

- [ ] **Step 1: Add i18n nav keys and module routing**
  - Add `"nav.item.grooveSheet"` (`"Groove Sheet (Operators)"` / `"ورقة سجل الجروف"`) and `"nav.title.grooveSheet"` (`"Operator Roller Groove Sheet"` / `"ورقة سجل جروف الرولر للمشغلين"`) in `lib/i18n/dictionaries/nav.ts`.
  - Map `"/dashboard/groove-sheet": "grooves"` in `lib/platform-config.ts`.
  - Add nav item in `Sidebar.tsx` (under Production, right after `operatorLog`, icon `"grid_on"`), `Header.tsx`, and `CommandPalette.tsx`.
  - Add quick link button to `/dashboard/groove-sheet` in `app/dashboard/grooves/page.tsx` and `app/dashboard/operator-log/page.tsx`.

- [ ] **Step 2: Build `app/dashboard/groove-sheet/GrooveSheetClient.tsx`**
  - Renders the paper-style header strip (Machine selector, mounted Drum serial, Diameter `320 Ø`, groove count, active/worn badge, `Show 40 / 100 / All` limit switcher, Print button, link to `/dashboard/grooves`).
  - Renders the matrix table (`رقم القصة` | `1..N` | `الطاولات` | `نوع البلوك`):
    - Each groove header shows `#`, usage `used/max`, and status indicator (green dot or blue `خلاص` badge) + quick button to mark worn or reopen (when `canReopenGrooveSet` is true).
    - Each cell renders based on `computeGrooveCellState`:
      - `"checked"` -> bold emerald/ink checkmark `✓`.
      - `"worn_start"` -> blue rounded marker cap + vertical blue bar (`w-2.5 bg-blue-600`) flowing down to the bottom edge.
      - `"checked_then_worn"` -> `✓` with blue marker cap & vertical bar starting downward from this row.
      - `"worn_line"` -> continuous vertical blue bar (`w-2.5 bg-blue-600`) spanning full cell height (`top-0 bottom-0`) with `bg-blue-500/10` tint, non-clickable.
      - `"empty"` -> clickable button that assigns `✓` immediately (with optimistic state + pending indicator).
    - Clicking a checked cell opens an inline action bar/popover: **«تعليم الجروف باظ من هنا (أزرق)»** / **«إلغاء الصح»**.
    - Bottom row: **Quick-Add Cut Form** (`+ إضافة قصة سريعة`) with auto-suggested next Cut #, active Groove picker (worn grooves disabled), Slabs input (`88` or `88/24`), Stone input with `<datalist>` from `stones` table, and Submit button.
  - Print styles (`print:hidden` on interactive controls/toolbars, crisp table borders for A4 print).

- [ ] **Step 3: Build `app/dashboard/groove-sheet/page.tsx`**
  - Reads `searchParams` (`machine`, `limit`).
  - Fetches `machines`, mounted `roller_drums` (`roller_drum_kpis`), `roller_groove_set_kpis` for the selected drum, latest N `operations` + `operation_details` + `operation_stones` for that machine (sorted ascending by `operation_id` for sheet display), and `stones` names for autocomplete.
  - Passes structured props to `<GrooveSheetClient />`.

- [ ] **Step 4: Run full verification**
  - Run: `npm run typecheck`
  - Run: `npm test`
  - Run: `npm run build`
  - Expected: All 3 pass cleanly with 0 errors.
