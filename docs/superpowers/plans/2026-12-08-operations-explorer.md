# Operations Explorer Workspace Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace the paginated 14-column table on `/dashboard/operations` with a modern, bilingual Operations Explorer Workspace featuring smart cards, compact feed toggle, smart grouping (Stone / Wire / Month), instant client-side filtering & live KPIs, a keyboard-navigable Quick-Inspect Drawer with stone/wire benchmarking, and a 2–4 operation Side-by-Side Comparison Modal.

**Architecture:** `app/dashboard/operations/page.tsx` loads up to 2,000 `operation_kpis` rows plus filter metadata and operator shift mappings from Supabase and passes them to a client workspace (`OperationsExplorer.tsx`). All pure data logic (filtering, sorting, grouping, KPI summaries, stone/wire benchmarks, comparison winners) lives in `lib/operations-explorer.ts` with Vitest coverage. UI is cleanly split into `OperationsExplorer.tsx`, `OperationCard.tsx`, `OperationInspectDrawer.tsx`, and `OperationCompareModal.tsx`.

**Tech Stack:** Next.js 16 App Router, React 19, TypeScript, Tailwind CSS v4, Material Symbols Outlined, Supabase (`operation_kpis`), Vitest.

**Spec:** `docs/superpowers/specs/2026-12-08-operations-explorer-design.md`

## Global Constraints
- Bilingual Arabic + English (`useLocale` / `createL(locale)`) with logical RTL/LTR CSS classes (`start`/`end`, `ps-`/`pe-`).
- Follow HARD RULE 1 from `lib/kpi.ts`: null/undefined/NaN numbers always render `"—"`.
- Preserve all existing URL query params (`q`, `stone`, `wire`, `operator`, `status`, `groove`, `sort`, `range`, `machine`) as initial filter state.
- Preserve `NewOperationDrawer`, `Import CSV`, and dynamic `Export Filtered CSV`.
- No pagination buttons; use smooth progressive rendering (`IntersectionObserver`, initial chunk 48).

## Review Focus
- Empty or null `stone_names`, `wire_serial`, `started_at`, `rate_m2_h`, or `line_per_m2` must never crash grouping, sorting, or benchmark division-by-zero; they group under an "Unspecified" bucket and render `"—"`.
- Multi-stone operations (`stone_names` like `"Volax, Sunny"`) must match stone filters case-insensitively and still compute clean primary-stone benchmarks.
- Selecting > 4 operations for comparison must safely cap at 4 (or ignore/replace cleanly) without breaking the comparison modal layout.
- Keyboard navigation (`ArrowUp`/`ArrowDown`/`Escape`) in `OperationInspectDrawer` must not hijack arrow keys when the user is typing in an `<input>` or `<select>`.
- When active filters exclude the currently inspected operation, the drawer closes or clamps safely without referencing an out-of-bounds index.

---

### Task 1: Pure Explorer Engine (`lib/operations-explorer.ts`) + Unit Tests

**Files:**
- Create: `maadi/lib/operations-explorer.ts`
- Test: `maadi/tests/operations-explorer.test.ts`

**Interfaces:**
- Produces:
  - `ExplorerFilters`, `ExplorerSort`, `ExplorerGroupBy`, `ExplorerSummary`, `OperationGroup`, `OperationBenchmark`, `ComparisonHighlights`
  - `filterAndSortOperations(operations, filters, operatorShiftMap?): OperationKpiRow[]`
  - `summarizeExplorerOperations(operations): ExplorerSummary`
  - `groupExplorerOperations(operations, groupBy, unspecifiedLabel): OperationGroup[]`
  - `computeOperationBenchmark(op, allOperations): OperationBenchmark`
  - `computeComparisonHighlights(ops): ComparisonHighlights`
  - `buildOperationsExportUrl(filters): string`

- [ ] **Step 1: Write failing Vitest tests in `maadi/tests/operations-explorer.test.ts`** covering filtering (`q`, `status`, `issuesOnly`, `stone`, `wire`, `groove`, `operator` including shift map, `range`, `machine`), sorting (`id_desc`, `started_asc`, `area_desc`, `rate_desc`, `hours_desc`, `wire_eff_asc`), summary KPIs, grouping (`stone`, `wire`, `month`, null/empty buckets), stone/wire benchmarks (including single-op and zero-rate edge cases), and comparison highlights.
- [ ] **Step 2: Run `npm test -- tests/operations-explorer.test.ts` to verify failure.**
- [ ] **Step 3: Implement `maadi/lib/operations-explorer.ts`.**
- [ ] **Step 4: Run `npm test -- tests/operations-explorer.test.ts` to verify all tests pass.**

---

### Task 2: Operation Card & Compact Feed Row (`app/dashboard/operations/components/OperationCard.tsx`)

**Files:**
- Create: `maadi/app/dashboard/operations/components/OperationCard.tsx`

**Interfaces:**
- Consumes: `OperationKpiRow`, `OperationBenchmark`, `fmt`, `fmtDate`, `fmtInt`, `createL`, `translateStatus`
- Produces: `OperationCard` and `OperationFeedRow` components with props `{ operation, benchmark, isSelected, isComparing, compareDisabled, onInspect, onToggleCompare, onFilterStone, onFilterWire }`.

- [ ] **Step 1: Build `OperationCard` (rich visual card with status accent stripe, stone/block header, clickable wire chip, 4-metric KPI mini-grid, stone-rate delta badge, open-issues pill, and compare toggle) and `OperationFeedRow` (sleek non-table compact row).**

---

### Task 3: Quick-Inspect Slide-Over Drawer (`app/dashboard/operations/components/OperationInspectDrawer.tsx`)

**Files:**
- Create: `maadi/app/dashboard/operations/components/OperationInspectDrawer.tsx`

**Interfaces:**
- Consumes: `OperationKpiRow`, `OperationBenchmark`, `fmt`, `fmtDate`, `fmtInt`, `createL`, `translateStatus`
- Produces: `OperationInspectDrawer` with Prev/Next navigation (`↑`/`↓` keyboard shortcuts + buttons), `Esc` close, full operation KPIs, instant stone & wire benchmark comparison bars, one-click filter chips ("Filter this Stone" / "Filter this Wire"), Compare toggle, and link to `/dashboard/operations/[id]`.

- [ ] **Step 1: Implement `OperationInspectDrawer.tsx` with full keyboard support (ignoring input/select focus), RTL/LTR slide-over styling, and benchmark visualization.**

---

### Task 4: Side-by-Side Comparison Modal (`app/dashboard/operations/components/OperationCompareModal.tsx`)

**Files:**
- Create: `maadi/app/dashboard/operations/components/OperationCompareModal.tsx`

**Interfaces:**
- Consumes: `OperationKpiRow[]`, `computeComparisonHighlights`, `fmt`, `fmtDate`, `fmtInt`, `createL`, `translateStatus`
- Produces: `OperationCompareModal` comparing 2–4 operations side-by-side with automatic winner badges (fastest rate, lowest `m/m²`, highest area, lowest downtime), remove-item controls, and quick open-detail links.

- [ ] **Step 1: Implement `OperationCompareModal.tsx`.**

---

### Task 5: Main Client Workspace (`app/dashboard/operations/components/OperationsExplorer.tsx`) & Server Page (`app/dashboard/operations/page.tsx`)

**Files:**
- Create: `maadi/app/dashboard/operations/components/OperationsExplorer.tsx`
- Modify: `maadi/app/dashboard/operations/page.tsx`

**Interfaces:**
- Consumes: `lib/operations-explorer.ts`, `OperationCard`, `OperationFeedRow`, `OperationInspectDrawer`, `OperationCompareModal`
- Produces: Complete interactive `/dashboard/operations` experience with instant search (`/` shortcut), status & time-range pills, Stone/Wire/Groove/Sort dropdowns, View Mode (`Cards` / `Feed`), Group By (`None` / `Stone` / `Wire` / `Month`) with collapsible group summaries & "Compare Group" shortcut, live KPI summary strip, synced Export CSV button, progressive auto-load on scroll (`IntersectionObserver`), floating Compare Dock, Quick-Inspect Drawer, and Compare Modal.

- [ ] **Step 1: Implement `OperationsExplorer.tsx`.**
- [ ] **Step 2: Update `app/dashboard/operations/page.tsx` to load operations (up to 2,000), stones, wires, and operator shifts, and render `OperationsExplorer` inside the page alongside `PageHeroBanner` and `NewOperationDrawer`.**

---

### Task 6: Verification (Tests, Typecheck, Lint, Build)

- [ ] **Step 1: Run `npm test` in `maadi/` and confirm all unit tests pass.**
- [ ] **Step 2: Run `npm run typecheck` in `maadi/` and confirm 0 TypeScript errors.**
- [ ] **Step 3: Run `npm run lint` (or targeted eslint on modified files) and confirm clean.**
- [ ] **Step 4: Run `npm run build` in `maadi/` and confirm production build succeeds cleanly.**
