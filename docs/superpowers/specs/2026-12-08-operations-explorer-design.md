# Operations Explorer Workspace — Design Spec

**Date:** 2026-12-08
**Route:** `/dashboard/operations`
**Status:** Draft — awaiting user approval

---

## 1. Intent & Why

Currently, `/dashboard/operations` renders a 14-column HTML table paginated 20 rows per page, backed by a full-page-reload `GET` filter form. For daily factory review, this creates two major friction points:
1. **Slow sequential review:** Opening an operation to inspect its details navigates to `/dashboard/operations/[id]` (a heavy full-telemetry page), forcing the user to click Back, reload, and lose their scroll position.
2. **Hard stone/wire comparison:** Comparing multiple cuts of the same stone or the same diamond wire requires scanning wide columns across multiple pages with no grouping or side-by-side view.

The goal is to replace the table + pagination experience with a fast, modern, professional **Operations Explorer Workspace** tailored to rapid inspection (`open → review → ↑/↓ next → Esc close`) and effortless stone/wire comparison.

---

## 2. Goals, Non-Goals, and Anti-Goals

### Goals
- **Eliminate pagination & page reloads:** Load all operations (`operation_kpis`, up to 2,000 rows, matching `/dashboard`) on the server and provide instant client-side filtering, sorting, grouping, and smooth progressive rendering ("Load more" / automatic batch expansion when > 60 cards so DOM stays snappy while feeling continuous).
- **Non-table primary views:**
  - **Cards Grid (default):** Rich visual operation cards with status accent stripe, stone & block info, wire badge, key KPIs (`Area m²`, `Rate m²/h`, `Wire m/m²`, `Hours`), performance indicator vs. same-stone average, and open-checks badge.
  - **Compact Feed (secondary toggle):** Sleek high-density horizontal rows (not an HTML spreadsheet table) for ultra-fast scanning when browsing dozens of runs.
- **Smart Grouping:** One-click grouping by **None (Flat)**, **Stone Type**, **Wire Serial**, or **Month**, with collapsible group headers displaying live group KPIs (count, total area `m²`, avg rate `m²/h`, avg wire consumption `m/m²`).
- **Quick-Inspect Slide-Over Drawer:** Clicking any operation opens a sleek slide-over drawer without leaving the page or losing scroll position. Supports:
  - Full KPI breakdown (Area, Slabs, Hours, Rate `m²/h`, Wire used `m`, `m/m²`, Downtime before `h`, Groove set & use #, Machine, Operator, Start/End timestamps, Open issues/checks).
  - **Instant Benchmark Strip:** Automatically compares this operation's `Rate (m²/h)` and `Wire (m/m²)` against the average of all operations for the **same stone** and the **same wire**.
  - **Keyboard & Button Navigation:** `↑` / `↓` (or Prev / Next buttons) to step through the currently filtered list seamlessly; `Esc` to close.
  - One-click **"Add to Compare"** and **"Open Full Details →"** (`/dashboard/operations/[id]`).
- **Side-by-Side Comparison (2–4 Operations):** Checkbox/button on each card or inside the drawer adds an operation to a floating bottom **Compare Dock**. Clicking "Compare Now" opens a clean comparison modal highlighting:
  - Fastest cutting rate (`m²/h` — highest)
  - Most economical wire usage (`m/m²` — lowest)
  - Largest sawn area (`m²` — highest)
  - Shortest downtime (`h` — lowest)
  - Plus a quick "Compare all in this stone/wire" shortcut from group headers (picks top/recent 4).
- **Live Summary Strip:** Dynamic KPI strip above the explorer updating immediately with active filters (Matching count, Total Area `m²`, Total Hours `h`, Weighted Avg Rate `m²/h`, Weighted Avg Wire `m/m²`, Running / Aborted / Open Issues counts).
- **Full Backward Compatibility:** Preserve all existing URL query parameters (`q`, `stone`, `wire`, `operator`, `status`, `groove`, `sort`, `range`, `machine`) as initial filter state, keep `NewOperationDrawer`, `Import CSV`, and dynamic `Export Filtered CSV` (reflecting current active client filters!).
- **Bilingual & RTL-first:** Full Arabic + English support via `useLocale` / `createL(locale)`, using logical CSS properties (`start`/`end`, `ps-`/`pe-`) and existing WireCut OS semantic tokens.

### Non-Goals
- Do not modify `/dashboard/operations/[id]` (the full telemetry detail page remains the deep-dive destination).
- Do not change database schemas or Supabase views.
- Do not touch `OperationsTable` on the main `/dashboard` overview page unless requested separately.

### Anti-Goals
- No cramped 14-column horizontal-scroll spreadsheet table.
- No manual page numbers ("Page 1 of 12") blocking browsing.
- No heavy telemetry fetches inside the Quick-Inspect Drawer (keep inspection instant at 0ms latency using already-loaded `operation_kpis` data).

---

## 3. Approaches Considered

1. **Operations Explorer Workspace (Cards + Compact Feed + Smart Grouping + Quick-Inspect Drawer + Side-by-Side Compare)** *(Selected)*
   - *Trade-off:* Full telemetry charts stay on `/dashboard/operations/[id]` (one click away from the drawer) so the drawer opens instantaneously.
   - *Why selected:* Directly serves both primary user workflows (rapid sequential review with ↑/↓ + stone/wire comparison) while keeping the workspace spacious and responsive.
2. **Always-Open Master-Detail Split View**
   - *Trade-off:* Fastest sequential click-through, but squeezes horizontal space and makes multi-operation comparison and wide visual scanning cramped.
3. **Visual Timeline & Kanban Columns**
   - *Trade-off:* Great for chronological gap visualization, but poor for scanning and numerically comparing dozens/hundreds of operations.

---

## 4. Architecture & Component Structure

### Server Component: `app/dashboard/operations/page.tsx`
- Fetches in parallel from Supabase:
  - `operation_kpis` (ordered by `operation_id desc`, `.limit(2000)`)
  - `stones` (`name`), `wires` (`serial`)
  - `operation_operator_shifts` (`operation_id, operator_name`) — lightweight map so `?operator=` filtering works identically to before.
- Reads `searchParams` and passes `initialFilters` + `operations` + `stoneOptions` + `wireOptions` + `operatorShiftMap` + `canCreateOp` + `nextSuggestedOpId` to the client workspace.
- Keeps `PageHeroBanner` with `NewOperationDrawer` and `Import CSV` (and moves `Export Filtered CSV` into the explorer toolbar or keeps it synced with active filters).

### Client Components (under `app/dashboard/operations/components/`)
1. **`OperationsExplorer.tsx`** (Main orchestrator)
   - Holds filter state (`q`, `status`, `stone`, `wire`, `groove`, `operator`, `range`, `machine`, `sort`), view mode (`cards` | `feed`), group mode (`none` | `stone` | `wire` | `month`), selected inspect `operationId`, and `compareIds` (array of up to 4 IDs).
   - Pure helper module `lib/operations-explorer.ts` for:
     - Filtering & sorting operations
     - Computing live KPI summary metrics
     - Grouping operations by stone / wire / month with per-group aggregates
     - Computing stone & wire benchmark averages for any operation
   - Renders:
     - **Command & Filter Bar:** Instant search input (`/` shortcut to focus), status filter pills with live counts (`All`, `Running`, `Completed`, `Aborted`, `Has Issues`), quick time-range pills (`All`, `7d`, `30d`, `90d`, `1y`), collapsible/inline dropdowns for Stone, Wire, Groove Set, Sort, plus View Mode toggle (`Cards` / `Feed`) and Group By selector (`None` / `Stone` / `Wire` / `Month`).
     - **Live KPI Summary Strip:** 4–5 crisp metric tiles updating live with filtered results + synced `Export Filtered CSV` button.
     - **Grouped or Flat Explorer Grid:** Renders `OperationCard` or compact `OperationFeedRow`. Uses progressive chunking (initial 48 items + IntersectionObserver auto-load-more sentinel) so browsing feels completely continuous without pagination buttons while keeping rendering fast even with 1,000+ operations.
     - **Floating Compare Dock:** Appears at bottom when 1–4 operations are selected, showing chips of selected ops + "Compare (N)" button + "Clear".
2. **`OperationCard.tsx`**
   - Clean, scannable card with status color indicator, `#opId`, date/time, Stone name & Block #, Wire serial chip (clickable to filter by that wire!), 4-metric mini grid (`Area`, `Rate`, `m/m²`, `Hours`), subtle performance badge vs. stone average (e.g. `+12% faster` / `-8% slower`), open-checks alert pill if any, and a quick `Compare` toggle button.
3. **`OperationInspectDrawer.tsx`**
   - Slide-over drawer (end-aligned for RTL/LTR) with backdrop, keyboard listeners (`ArrowUp`/`ArrowDown` or `ArrowLeft`/`ArrowRight`, `Escape`), header with `#opId`, status badge, Prev/Next buttons showing position (`3 / 42`), and Close button.
   - Body sections:
     - Primary KPIs (Area, Rate, Hours, Slabs)
     - Stone / Wire / Machine / Groove / Operator metadata (with quick "Filter by this Stone" and "Filter by this Wire" action chips!)
     - **Benchmark vs. Stone & Wire Averages** (visual comparison bars showing how this cut performed vs. the average of the same stone and same wire)
     - Wire & Downtime metrics (`Wire m`, `m/m²`, `Downtime before h`, `Open checks/errors`)
     - Footer actions: `Add/Remove Compare` + `Open Full Details & Telemetry →` (`/dashboard/operations/[id]`).
4. **`OperationCompareModal.tsx`**
   - Responsive side-by-side comparison modal for 2–4 operations.
   - Rows for Status, Stone & Blocks, Wire Serial, Date, Slabs, Area (`m²`), Hours (`h`), Cutting Rate (`m²/h`), Wire Used (`m`), Wire Consumption (`m/m²`), Downtime (`h`), Groove Set, Operator, Open Issues.
   - Automatically badges the best value in each numeric row (e.g., highest Rate, lowest `m/m²`, highest Area, lowest Downtime) and shows delta vs. the group average.

---

## 5. Decisions Made (Builder Calls)

- **Continuous browsing without pagination:** Load up to 2,000 rows from `operation_kpis` (matching `/dashboard`) and auto-reveal in smooth chunks via `IntersectionObserver` as the user scrolls, so there are no page numbers and no DOM lag.
- **Two non-table layouts:** Default to **Smart Cards Grid**, with a one-click toggle to **Compact Feed** for denser scanning.
- **Unit tests:** Extract pure filtering, grouping, summary, and benchmark logic into `lib/operations-explorer.ts` and cover it with unit tests (`tests/`).
