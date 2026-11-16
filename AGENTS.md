# AGENTS.md — WireCut OS (multi-wire saw ERP & analytics)

> Read this file completely before changing anything. It is the single source of truth for the domain,
> the data, the KPIs, the database, the pages and the rules. If code and this file disagree, ask the
> owner, then update this file together with the code.
> (Antigravity reads `AGENTS.md`; copy to `GEMINI.md` or `.agent/rules/project.md` if you prefer.)

---

## 1. What we are building

**WireCut OS** is a web ERP + analytics system for a **marble factory (Marbelila)** that runs
**multi-wire diamond saw machines**. Everything is driven by **machine log files (CSV)** uploaded by staff.
The system must **parse → clean → validate → store → analyze** those logs, show KPIs, and grow into a
full ERP (inventory, maintenance, costing, orders).

Users: plant manager, shift supervisor, machine operator, accountant, viewer.
Language of UI: English (keep text in one place so Arabic/RTL can be added later).
The owner is not a native English writer; keep UI copy short and plain.

**Stack (fixed):** Next.js 15 (App Router, TypeScript strict) · Supabase (Postgres, Auth, Storage) ·
Tailwind CSS 3 · Recharts · PapaParse. No other frameworks without asking.

---

## 2. Domain glossary

| Term | Meaning |
|---|---|
| Operation / process / cutting | One saw run on one block (or several blocks). Has a start and end date-time. |
| Block / stone | A raw marble/granite block; "stone" is also the stone *type* (Volax, Botticino…). |
| Slab / slice / loop | A cut piece. In operator notes "number of loops" = slabs per stone. |
| Wire | Diamond wire; identified by a **serial** like `BL60LF25121507CEB` (UPPERCASE). A wire is reused across many operations. |
| First use / Second use | Wire state; wire can be run in the opposite direction on a second pass. |
| A1 / A2 / B1 / B2 | Wire spools (winders). Only A1/A2 are used on this machine; B1/B2 are always 0. |
| Forward / Backward length | Wire travel (m) in each direction per cycle. Net use per cycle = Forward − Backward. |
| Feed position / velocity | Saw frame descent into the block (mm and mm/min). |
| Step | One row of the cutting recipe (feed position, speeds, lengths, tensions). |
| Groove set (1–6) | Which slot of the guide rollers was used; "use no." counts how often. |
| Line cost / wire cost | Metres of wire consumed. Per m² = "m/m²". |
| Downtime | Gap between the end of one operation and the start of the next. |
| Main1–4 | Four main drive motors (torque, bearing and motor temperatures). |
| Dancer | Tension-compensating arm on each winder. |

---

## 3. Data sources (three CSV formats)

The upload pipeline auto-detects the format from the headers/first cell.

### 3.1 Native machine log — `log.CSV` (the real, primary source)
One file = **one cutting job**. Three blocks separated by blank rows. Values carry **unit suffixes**
(`2500mm`, `12647.17m`, `3.921603m/m2`, `21h`). **There is no date, only times.**

**Block A — header (key, value[, value, value]):**
`Cutting Number` · `Cutting Start Time` (HH:MM:SS) · `Marble Length/Width/Height` (mm) · `Marble Hardness` ·
`Time Need` (three cells: `21h`,`28m`,`0s`) · `Acc Time` (s) · `Jerk Time` (s) · `Extra Cycle` · `Max Slices` ·
`Line Cost` (m) · `Line Cost Avg` (m/m²) · `Web Length` (m) · `Start Position` / `End Position` (mm) ·
`Line Length A1 / A2 / B1 / B2` (m, wire on each spool at start).

**Block B — planned step table** (header row begins with `Step`):
`Step, Feed Position mm, Feed Velocity mm/min, Line m/s, Forword Length m, Backword Length m, Tension A1 N,
Tension A2 N, Tension B1 N, Tension B2 N, Swing Angle d, Swing Velo d/min, Time Cost Step min, Line Cost Step m`
(note the vendor typos "Forword/Backword"). Unused slots are all-zero rows (e.g. steps 11–12) → ignore.

**Block C — telemetry, every 5 s** (header row begins with `Time`, 39 columns): Time, Feed abs Position,
Feed Cutting Position, Feed Velocity, Line Velocity, Forward Length, Backward Length, Winder A1/A2/B1/B2 Length,
Main1–4 Torque, Tension A1/A2/B1/B2, Dancer A1/A2/B1/B2, Main1–4 Bearing Temp1/Temp2,
Main1/Main3/**Main3 (duplicate name — probably Main2)**/Main4 Motor Temp, WinderA1/A2/B1/B2 Motor Temp.

**Facts verified on the sample file (use as test fixtures):**
- Cutting Number `1970010115`; start `13:21:37`; block 2500×2000×2000 mm; hardness 10; planned 21 h 28 m;
  Max Slices 645; planned line cost 12,647.17 m; 3.921603 m/m²; A1 6066.34 m, A2 404.16 m.
- 9 real steps; Σ step line cost = 12,647.17 m and Σ step time = 1,288 min (= 21 h 28 m) → header reconciles.
- 12,647.17 / 3.921603 = **3,225 m² = 2.5 m × 2.0 m × 645** → the machine computes area from Max Slices.
- Only **20 telemetry rows** (13:21:38 → 13:23:13) contain data; ~12,635 rows are blank. The sample was exported
  right after start. A finished job should have thousands of rows.
- Duplicate telemetry column name `Main3 Motor Temp`; B1/B2 channels are always 0.
- Planned wire cost (12,647 m) > wire on the larger spool (6,066 m) → a reversal / second pass is needed.

### 3.2 Operations log (flat CSV, one row per operation × stone; operation fields repeated)
Columns (header aliases are matched loosely in `src/lib/ingest.ts`): Operation ID, Start Date, Start Time, End Date,
End Time, Wire Serial, Operator (Start), Operator (End), Groove Set (1-6), Groove Set Use No., Wire State,
Cutting Direction, A1 Length Before (m), A2 Length Before (m), Wire on Spools Before (m), Power Before Cutting
(reading), Total Loops (from note), Stone Name, Block No., Length (mm), Width (mm), Height (mm), No. of Slabs.
Source of truth for history: `MultiWireSawMachine_DataBase.xlsx` (110 operations, 172 stone rows, 31 wires, 16 stones).
- Dates are **day/month/year**. In the *operator note* format the labels are swapped: "start time" holds the END
  DATE and "end date" holds the START TIME (option `swapNoteDateLabels`).
- **Unit trap:** the workbook labels dimensions "mm" but they were **cm in practice**. The system standardizes on
  **true millimetres**. Sample CSV `samples/sample-operations-log.csv` has been converted ×10.

### 3.3 Steps log (flat CSV, one row per step)
Operation ID, Steps, FeedPos(mm), FeedVelocity(mm/min), LineVelocity(m/s), ForLength(m), BackLength(m), A1 tension,
A2 tension (+ optional recorded CostTime/CostLine/AvgLine). 469 rows for 62 operations in the workbook.

---

## 4. Cleaning & validation rules (never silently "fix" data)

Implemented in `src/lib/clean.ts`, `src/lib/ingest.ts`, `src/lib/machine-log.ts`.

**Normalization:** trim + collapse spaces · Arabic-Indic digits (٠-٩) and separators (٫ ٬) → Latin · `null`, `N/A`,
`-`, empty → NULL · decimal comma `272,5` → `272.5` · strip units from values · dates day-first, ISO, Excel serials ·
times HH:MM[:SS], AM/PM, Excel fractions · wire serial → UPPERCASE without spaces · direction → `From A1 to A2` /
`From A2 to A1` · wire state → `First use` / `Second use` · stone names resolved through aliases
(Dyno=Daino; Volakas/Volaks/Volks=Volax; Bottocino=Botticino; Turkish Piatra Grey=Gray).
**Overnight runs:** end ≤ start on the same date → assume next day (Info). Telemetry clock wrap past midnight → +1 day.

**Checks written to `data_checks` (severity Error / Check / Info):**
1. Missing/unreadable start or end → **Error**, operation skipped. End ≤ start → Error.
2. Year differs ≥1 from the file's median year (e.g. 2028 typo) → Check. Duration > 120 h → Check.
3. Cutting direction vs A1/A2: "From A1 to A2" but A2 holds more wire (and vice-versa) → Check.
4. A1/A2 identical to previous operation on the same wire → Check (possible copy-paste).
5. Power meter reading lower than previous (meter only increases) → Check.
6. Σ slabs ≠ "Total loops" in the note → Check. Missing/≤0 dimension → Check. No stone lines / no wire serial → Check.
7. Step BackLength > ForLength → Check. Feed position decreases → Check. Feed velocity 0/missing → Check.
8. Machine log: header line cost or time ≠ Σ steps (>0.5 %) → Check. Planned wire > larger spool → Check.
   Duplicate telemetry channel name → Check (renamed `"<name> (2)"`). Telemetry gaps > 3× median interval → Check.
   Always-zero channels → Info. Cutting Number starting `1970` → Info (clock not set). Unknown stone → Info (auto-created once).
   Log shorter than 95 % of planned time → Info, operation status = `running`.
9. User workflow for each check: `Open → Confirmed | Fixed | Ignored`.

Re-uploading an operation is **idempotent** (upsert operation; delete+insert its stones/steps/telemetry; replace its Open checks).

---

## 5. Database (Supabase / Postgres) — `supabase/migrations/`

`001_schema.sql` (core) and `002_machine_logs.sql` (native log). All local factory time is stored as
**`timestamp` without time zone** (logs have no tz). RLS enabled: authenticated users **read**; all writes go
through server routes with the service role (add finer role policies — see §10).

| Table | Purpose / key columns |
|---|---|
| `settings` | `reversal_overhead_min` = 0.2, `slab_factor` = 52 |
| `upload_batches` | One row per uploaded file: filename, kind, rows read/accepted/rejected, checks raised |
| `stones`, `wires`, | Master lists. `stones.aliases text[]`; `wires.serial` unique |
| `operations` | `id` (operation no.), `started_at`, `ended_at`, `status` (`running`/`completed`), `batch_id` |
| `operation_details` | operators, `groove_set`, `groove_use_no`, `wire_state`, `cutting_direction`, `a1/a2_length_m`, `wire_on_spools_m`, `power_before`, `total_loops` |
| `operation_wire` | operation → wire |
| `operation_stones` | per stone line: `block_no`, `length/width/height_mm`, `slabs`, `slab_factor`, generated `area_m2 = L×W×H×slab_factor/1e9` (mm → m²) |
| `operation_steps` | recipe steps + `b1/b2_tension`, swing, and the **machine's own** `machine_cost_time_min`, `machine_cost_line_m` |
| `machine_jobs` | header block of the native log (planned minutes, max slices, planned line cost & m/m², web length, spool lengths, block size, hardness…) |
| `telemetry` | `(operation_id, ts, channels jsonb)` — **down-sampled to 1 row/min** (mean per bucket) to keep size small |
| `data_checks` | operation, severity, field, value, message, status, batch |

**Views (all KPI math lives here — pages must not re-implement formulas):**
- `operation_steps_calc` — recomputes per step: `cost_time_min`, `avg_line_m`, `cost_line_m`, `length_suspect`.
- `operation_kpis` — per operation: hours, downtime before, area, slabs, m²/h, wire, operators, `power_used`,
  `power_per_m2`, `line_m`, `line_per_m2`, `loops_diff`, `status`.
- `wire_kpis` — per wire: operations, area, hours, first/last use, line used, m/m².
- `stone_kpis` — per stone: operations, slabs, area, allocated hours, m²/h (hours allocated pro-rata by area share).

---

## 6. KPI definitions (authoritative)

Let `H` = (end − start) in hours. Only operations with `status = 'completed'` count in production KPIs.

| KPI | Formula | Unit | Notes |
|---|---|---|---|
| Area per stone line | `L×W×H(mm) × slab_factor / 1e9` | m² | Confirmed by owner: Dimensions in cm. Formula: L(m) × W(m) × H(m) × 52 = Area(m²). Factor 52 = slabs per metre of block width |
| Operation area | Σ stone-line areas | m² | |
| Total area | Σ operation areas in period | m² | |
| Operation hours | `H` | h | |
| Output rate | area ÷ H | m²/h | |
| Cycle time (avg) | Σ H ÷ operations | h | |
| Downtime before op | start − previous end (ordered by start) | h | negative = overlap → data check; excluded from averages |
| Avg / total downtime | mean / Σ of non-negative gaps | h | |
| Utilization | Σ H ÷ (last end − first start) | % | calendar span of the filter |
| Avg area per op | total area ÷ operations | m² | |
| Slabs | Σ slabs | – | |
| Step CostTime | `(FeedPos − prevFeedPos) / ((FeedVel + prevFeedVel)/2)`; 0 on step 1 | min | verified against machine |
| Step AvgLine | `(For − Back) / ((For + Back)/(LineVel×60) + overhead)`; 0 on step 1; overhead = 0.2 min | m | |
| Step CostLine | CostTime × AvgLine | m | |
| Operation wire use | Σ step CostLine | m | |
| Wire consumption | wire use ÷ area | m/m² | machine plans 3.92 m/m² on the sample |
| Wire life yield | Σ area of all operations on a wire serial | m² | key wire-quality KPI |
| Avg area per wire | mean of wire yields (wires with ops) | m² | |
| Wire coverage | wire on larger spool ÷ planned line cost | % | <100 % → reversal needed |
| Energy intensity | (next op `power_before` − this op's) ÷ area, only if > 0 | kWh/m² | includes idle time; meter reset → check |
| Plan vs actual time | actual H ÷ planned minutes (header `Time Need`) | % | native log only |
| Plan vs actual wire | actual m/m² ÷ planned m/m² | % | |
| Loop mismatch | `Total loops (note) − Σ slabs` ≠ 0 | count | |
| Stone speed | stone area ÷ allocated hours | m²/h | allocation by area share inside an op |
| Data-quality score | 1 − (Error×3 + Check×1) ÷ (3 × operations) , floor 0 | % | proposed |
| Machine health (planned) | per op: mean torque Main1–4, max bearing temp, tension deviation from setpoint, dancer amplitude | various | from telemetry |

Never show a KPI computed from fewer inputs than required without a hint (e.g. wire consumption needs the steps log).

---

## 7. Pages (Next.js App Router, `src/app/`)

Style: dark industrial UI (design tokens in `tailwind.config.ts`: bg `#0f131c`, surface `#181b25`, card `#1c1f29`,
primary `#4cd7f6`, accent `#06b6d4`, good `#4edea3`, warn `#f5c451`, bad `#ffb4ab`). Fonts Inter (UI) and
JetBrains Mono (numbers, IDs; right-aligned, tabular). Server components fetch from Supabase; charts are client components.

| Route | Status | Content |
|---|---|---|
| `/` | ✅ built | Dashboard: 12 KPI cards, charts (area, rate, downtime), latest operations, date filter |
| `/operations` | ✅ built | Table of all operations with KPIs |
| `/operations/[id]` | ✅ built (extend) | KPIs, stones, steps (calc), checks. **TODO:** machine plan card, plan-vs-actual, telemetry charts, machine-vs-calculated step comparison |
| `/wires` | ✅ built | Wire yield table |
| `/stones` | ✅ built | Stone performance charts + table |
| `/upload` | ✅ built (extend) | Needs: multi-file, "cutting date" + "operation ID" fields for native logs, detected-type panel |
| `/data-quality` | ✅ built (extend) | Needs status actions (Confirm/Fix/Ignore), filters, score |
| `/imports` | ⬜ | Import history, re-import, download original (store original files in Supabase Storage) |
| `/live` | ⬜ | Running jobs: progress vs planned, current step, alerts |
| `/operators` | ⬜ | Output / downtime per operator and shift |
| `/machine-health` | ⬜ | Torque/temperature/tension trends, alert rules |
| `/energy` | ⬜ | kWh/m² trend, meter-reset detection |
| `/downtime` | ⬜ | Gantt-style timeline, gap histogram, editable reasons |
| `/inventory`, `/maintenance`, `/costing`, `/orders`, `/customers` | ⬜ | ERP phase 2 (§9) |
| `/settings`, `/users` | ⬜ | Settings, roles, audit log |
| `/login` | ⬜ **required before deploy** | Supabase Auth |

---

## 8. Ingestion code map

```
src/lib/clean.ts         number/date/time/serial normalizers
src/lib/ingest.ts        flat operations + steps CSV → rows + checks (pure, no DB)
src/lib/machine-log.ts   native log parser (header / steps / telemetry, 60 s down-sampling)  ⚠ not yet run
src/lib/db.ts            server-only Supabase client (service role)
src/lib/kpi.ts           queries the SQL views, summarize(), fmt()
src/app/api/ingest/route.ts   upload endpoint (currently flat formats only — add native-log branch)
scripts/test-ingest.ts   tests flat samples (passes: 110 ops, 172 stone rows, 469 steps)
scripts/test-machine.ts  tests the native log parser (to run)
samples/                 sample-operations-log.csv (mm), sample-steps-log.csv
```
Route logic to add for native logs: `isMachineLog(csv)` → require form fields `date` (YYYY-MM-DD) and optional
`operation_id` (default = max(id)+1) → upsert `operations` (status from parser), `machine_jobs`, `operation_steps`
(including machine cost columns), `telemetry` (batches of 500), `data_checks`. Do **not** create `operation_stones`
from the header block (stone type and real slab count come from the operator note).

---

## 9. ERP phase 2 (design intent)

- **Inventory:** items (wire, beads, guide rollers, coolant, spares), locations, movements (receive/issue/adjust),
  min levels. Wire serials link inventory ↔ `wires`. Roller groove usage (sets 1–6) tracked from `groove_use_no`.
- **Maintenance:** preventive schedules (hours/m² based), work orders, one-click creation from machine-health alerts.
- **Costing:** inputs (wire price, electricity price, labour rate, depreciation, selling price per m²) →
  cost per operation and per m², margin by stone.
- **Sales:** customers, orders, order lines (stone, m², due date), allocation of produced slabs to orders.
- **Quality:** slab thickness variation, rejects with cause.
- **Audit log** on every write; **roles:** admin, supervisor, operator, accountant, viewer.

---

## 10. Security & engineering rules

1. Service-role key is **server-only**. Never import `src/lib/db.ts` in a client component. Add Supabase Auth +
   middleware and per-role RLS **before any deployment**; today the pages read through the service key.
2. **Never overwrite or discard raw data**; keep original files (Storage) and the `upload_batches` record.
3. **No formula in a page.** Add/modify KPIs in SQL views, then read them in `kpi.ts`.
4. Keep parsers **pure** (no DB, no I/O) so they are unit-testable with the sample files.
5. TypeScript strict, no `any` unless justified; run `npx tsc --noEmit` and the test scripts before finishing.
6. Numbers: use `fmt()`; show "—" for missing values, never `NaN`/`0` for unknown.
7. Telemetry stays down-sampled (60 s default, configurable); do not store raw 5-second rows without asking
   (≈1.4 M rows for 110 jobs).
8. Migrations are additive; never edit an applied migration — add `003_…`.
9. Small PRs/steps: schema → parser + test → API → page. Explain assumptions in the final message.

---

## 11. Current status (honest)

**Completed & Verified in Production (`grmxwrrdlsgwbonskiyf`):**
- **Database & RLS (Migrations `001`–`005`)**: All 28 tables and 12 SQL KPI views (`operation_kpis`, `wire_kpis`, `stone_kpis`, `operator_kpis`, `daily_kpis`, `downtime_gaps`, `machine_health_kpis`, `plan_vs_actual`, `data_quality_score`, `operation_steps_calc`, `operation_cost_kpis`, `roller_groove_kpis`) applied to live Supabase, hardened with `security_invoker = true`, role-based RLS (`admin`, `supervisor`, `operator`, `accountant`, `viewer`), `audit_log` triggers, private Storage bucket `"raw-logs"`, and atomic RPC `public.import_log_payload(jsonb)`.
- **Authentication & Authorization**: `@supabase/ssr` cookie-based sessions, `middleware.ts` session refresh & route guards, first-admin bootstrap on `/login`, and role-aware UI + `/dashboard/users` management.
- **Ingestion Back-End (`/api/ingest`, `/api/ingest/reimport`, `/api/ingest/download`)**: Auto-detects and ingests all 3 formats (`log.CSV` native machine log, flat operations log, flat steps log), archives original files in Storage, and populates all real factory data (110 completed operations + 1 running native machine job `#111`, 172 stone lines, 31 wires, 16 stones, 469 flat steps + 10 machine steps, 3 telemetry buckets, 140 data checks).
- **Zero Dummy Data Across All 18 Dashboard & ERP Pages**: Dashboard, Operations, Operation Detail (with interactive Recharts telemetry zoom), Live Jobs, Wires, Stones & Blocks (+ alias manager), Operators & Shifts, Machine Health (+ alert rules & 1-click work order dispatch), Energy, Downtime (editable gap reasons), Data Quality (score & bulk actions), Import History (re-import from stored original), Upload, Inventory, Maintenance, Costing, Orders & Customers (+ Quality records), Users & Roles, and Settings.

## 12. Open questions for the owner (do not guess — ask)

1. Is `Max Slices` (645) a machine limit or the real slab count? (Slab pitch would be 3.1 mm, so it looks like a limit.)
2. What does `Cutting Number` `1970010115` encode (date `19700101` + counter `15`?) and does it map to operation IDs (workbook has 110)?
3. Need a **finished** job export (full telemetry) to validate duration, completeness logic and charts.
4. Which ERP module first: inventory, maintenance, or costing?
5. Meaning of the factor 53 and area formula — RESOLVED: Factory owner confirmed factor is 52. Formula: L(m) × W(m) × H(m) × 52 = Area(m²). Block dimensions measured in cm.
6. Which of the duplicate `Main3 Motor Temp` columns is really Main2?

## 13. Commands

```bash
npm install
cp .env.example .env.local        # NEXT_PUBLIC_SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY
npm run dev
npx tsc --noEmit
npx tsx scripts/test-ingest.ts    # flat formats
npx tsx scripts/test-machine.ts   # native log (edit the path to log.CSV)
```

## 14. Definition of done for any task
- Typecheck passes; relevant test script prints expected facts (§3.1, §3.2).
- New KPI = SQL view/column + entry in §6 + shown with unit and a hint.
- New check = rule in `ingest.ts`/`machine-log.ts` + entry in §4.
- This file updated if behaviour, schema, routes or assumptions changed.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->
