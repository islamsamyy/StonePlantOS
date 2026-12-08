# WireCut OS — Master Domain & Functional Specification

## 1. Product Purpose

**WireCut OS** is a vertical-specific Manufacturing Execution System (MES), PLC Telemetry Historian, Operations Research (OR) Optimizer, and Production ERP for **multi-wire diamond saw marble block cutting** (primary saw `MWS-01`, multi-machine capable).

It unifies:
- Native PLC `log.CSV` exports (5-second 28-channel sensor telemetry + 12-slot feed recipe)
- Shop-floor operator logbooks, shift handovers, and roller groove sheets
- Real-time edge telemetry & Wire Break Guard early-warning alerts
- Block yard -> saw cut -> finished slab stock -> customer order costing & allocation
- Lean manufacturing workflows (Andon, SMED, Kaizen, 5S) and an AI Data Analyst

---

## 2. Core Functional Domains

### 2.1 CSV & PLC Ingestion Pipeline (`/api/ingest*`, `lib/ingest.ts`, `lib/clean.ts`, `lib/machine-log.ts`)
Auto-detects 3 factory formats via `detectCsvKind()` (multipart upload `<= 25 MB`, `<= 200,000` lines, or JSON paste):
1. **Native Machine Log (`log.CSV`):** Identified by `Cutting Number` header. 3-block parser:
   - `Block A`: Key-value header (planned cut time, planned wire cost, max slices). Requires `cuttingDate` (`YYYY-MM-DD`) because PLC logs only store time-of-day. Does **not** create `operation_stones`.
   - `Block B`: 12-slot step recipe (`operation_steps`).
   - `Block C`: 5-second 28-channel telemetry down-sampled to 60s mean buckets (`telemetry`), plus `operation_telemetry_summary` & `wire_stability` metrics.
2. **Flat Operations Log:** Identified by `Operation ID` + `Start Date`. Populates `operations`, `operation_details`, `operation_wire`, `operation_stones`, `wires`, `stones`, `data_checks`. Supports multi-stone rows, Arabic-Indic digits (`٠-٩`), decimal commas (`272,5`), unit suffixes (`2500mm`, `12647.17m`, `21h`), Excel serial dates, and `cm`/`mm` conversion.
3. **Flat Steps Log:** Identified by `Operation ID` + `Steps` + `FeedPos`. Upserts step feed position (`mm`), feed velocity (`mm/min`), line velocity (`m/s`), forward/back length (`m`), A1/A2 tension (`N`), and recorded time/wire usage.

Every import archives the raw CSV in private Supabase Storage (`raw-logs`), invokes atomic RPC `import_log_payload(jsonb)`, chunks remaining telemetry in batches of 500, and records validation issues (`Error`, `Check`, `Info`) in `data_checks`.

### 2.2 Production & Shift Operations
- **Operations & Live Jobs:** Track running, completed, and aborted (`017_operation_aborted_status.sql`) cuts, multi-stone blocks per cut, and deep-dive 60s telemetry zoom charts (`/dashboard/operations/[id]`, `/dashboard/live-jobs`).
- **Operator Shift Handovers (`013_shifts_and_operator_logs.sql`):** Fixed 12h shifts (`day`: 08:00–20:00, `night`: 20:00–08:00) where any operator can work any shift, recording power meter readings (`power_after`), wire/roller diameters, cut straightness, and handover notes (`/dashboard/operator-log`, `/dashboard/operators`).
- **3-Tier Downtime & Weekend Exclusion (`011_operation_stops.sql`, `012_friday_downtime_logic.sql`, `014_platform_settings.sql`):**
  - Inter-operation gaps via SQL `LAG(ended_at)` (`downtime_gaps`), excluding configurable weekly off-shift window (default Friday 00:00 -> Saturday 08:00, 32h) and `plant_holidays`.
  - In-operation `operation_stops` (`telemetry` auto-detected + `manual` classified).
  - Reason tagging via `downtime_reasons` (`/dashboard/downtime`).

### 2.3 Wire, Roller & Engineering Assets
- **Diamond Wire Lifecycle (`/dashboard/wires`, `lib/wire-life.ts`, `lib/wire-metrics.ts`):** Tracks `First use` and `Second use` spools, cumulative `m²` cut, and `m/m²` wear efficiency.
- **Roller Drums & Groove Management (`018`, `020`, `021`):** Aligned with **Changsha Beto DX3623J.50.5-22** blueprint (330mm initial OD, 272mm steel core, 290mm min recoat, 3.10mm slot pitch, 736 grooves, 1.20mm depth, 75° angle, R0.35mm, 4-piece matched set ±0.02mm, 7 staggered groove sets for 20mm slabs, 0.60mm thin wire). Tracks physical `roller_drums`, `roller_groove_sets`, `roller_groove_events` with QC metadata, and shop-floor `/dashboard/groove-sheet`.
- **Wire Break Guard & Live Telemetry (`024_wire_break_guard.sql`, `lib/wire-break-guard.ts`, `/api/telemetry/live`, `/dashboard/wire-guard`):** Edge agent (`scripts/live-telemetry-agent.mjs`) streams live readings authenticated by `WIRECUT_LIVE_INGEST_KEY`; evaluates early-warning wire break risk into `wire_guard_live_state`, `wire_guard_events`, and escalates `wire_break_risk` to `andon_calls`.

### 2.4 Inventory, Block Yard, Costing & Orders (ERP)
- **Block Yard & Slab Stock (`016_block_yard_slabs_and_or.sql`, `/dashboard/block-yard`):** Tracks `raw_blocks` (incoming marble blocks + purchase cost) linked to `operation_stones.raw_block_id`, and finished `slab_bundles` by thickness, grade, and stock.
- **Inventory & Maintenance (`/dashboard/inventory`, `/dashboard/maintenance`):** `inventory_locations`, `inventory_items` (with `lead_time_days`), `inventory_movements`, `maintenance_tasks`, and `work_orders`.
- **Unit Costing & Orders (`/dashboard/costing`, `/dashboard/orders`):** Joins `operation_kpis` with `cost_inputs` (wire $/m, electricity kWh tariff, labor, overhead) in `operation_cost_kpis` for per-stone area-weighted `$/m²` and `$/slab`, feeding `customers`, `orders`, `order_lines`, `order_allocations` (with over-allocation guard), and `quality_records`.

### 2.5 Analytics, Intelligence, Lean & Operations Research
- **Plant Intelligence & KPI Scorecard (`/dashboard/intelligence`, `/dashboard/kpi-scorecard`, `/dashboard/benchmarking`, `/dashboard/energy`, `/dashboard/machine-health`):** SPC charts, Pareto analysis, stone-matrix, takt pace, predictive maintenance, wire-break calibration, and forecasting (`lib/analytics/*`).
- **Operations Research (OR) Suite (`/dashboard/optimization`, `lib/or/*`):** Cutting scheduler (`scheduler.ts`), yield optimizer (`yield.ts`), reliability & spare inventory (`reliability-inventory.ts`), and customer allocation quote (`allocation-quote.ts`), persisted in `or_runs`.
- **Lean Manufacturing Suite (`023_lean_manufacturing_suite.sql`, `/dashboard/lean`, `lib/lean.ts`):** Interactive `andon_calls` (escalating to `/dashboard/wallboard`), `smed_changeovers`, `kaizen_actions`, and `five_s_audits`.
- **Reports Center (`/dashboard/reports`, `lib/reports/*`, `/api/export`):** Bilingual printable reports and CSV dataset exports.

### 2.6 AI Data Agent (`/dashboard/ai-agent`, `019_ai_agent_memory.sql`, `lib/ai-agent/*`)
- Manager-only (`supervisor`, `admin`) analytical assistant backed by `ai_conversations`, `ai_messages`, and `ai_memory_notes`.
- Supports LLM providers via Vercel AI SDK (`google`, `openai`, `anthropic` configured in env) **or** zero-key `deterministic` mode (Local Supabase Analyst) via `resolveAiProvider()` (`lib/ai-agent/provider.ts`).

### 2.7 PWA, Offline Sync & Bilingual UI
- **Offline Queue (`lib/offline-queue.ts`, `/api/offline-sync`, `022_offline_sync_idempotency.sql`):** Queues shop-floor mutations in browser storage and syncs idempotently via `offline_sync_receipts`.
- **Bilingual EN / AR:** `LocaleProvider` + `lib/i18n/dictionaries/*` with full RTL support, theme toggle, readability toggle, command palette, and TV wallboard (`/dashboard/wallboard`).

---

## 3. Exact Financial & Operational Formulas (SQL Views + `lib/kpi.ts`)

1. **Slab Area (`operation_stones`):**
   $$\text{Area (m}^2\text{)} = \frac{L_{mm} \times W_{mm} \times H_{mm} \times \text{slab\_factor}}{1{,}000{,}000{,}000} \quad (\text{default } \text{slab\_factor} = 52)$$
   - `trg_sync_slab_factor` propagates `settings.slab_factor` changes across `operation_stones`.
   - Native PLC logs without `operation_stones` fall back to `machine_jobs.planned_area_m2` and `max_slices`.
2. **Productivity & Wire Wear (`operation_kpis`, `wire_kpis`):**
   - Gross output rate: $\text{area\_m2} / \text{duration\_hours}$ (net active rate in `summarizeOperations` excludes in-operation zero-velocity stops).
   - Specific wire wear: $\text{line\_m} / \text{area\_m2}$ (`m/m²`).
   - Loop integrity check: $\text{loops\_diff} = \text{total\_loops} - \text{total\_slabs}$ (flags mismatches when `!= 0`).
3. **Energy Intensity (`operation_kpis`):**
   - Uses SQL `LEAD(power_before) OVER (PARTITION BY machine_code ORDER BY started_at, id)` to compute `power_used_kwh = next_power_before - power_before` (with `power_meter_reset` guard when `< 0`).
   - Specific energy: $\text{power\_used\_kwh} / \text{area\_m2}$ (`kWh/m²`).
4. **3-Tier Downtime & Weekend Exclusion (`downtime_gaps`, `012_friday_downtime_logic.sql`):**
   - Excludes `[Friday 00:00 → Saturday 08:00]` (32h/week) + `plant_holidays` + gaps tagged `"Holiday / Off-Shift"`.
   - Separates: (a) In-operation stops (`operation_stops` / 0-velocity), (b) Countable inter-op downtime (`max(0, raw_gap_h - weekend_excluded_h)`), (c) Excluded off-shift/holidays, and (d) Negative-gap timestamp overlaps flagged in `data_checks`.
5. **Area-Weighted Unit Costing (`operation_cost_kpis`, `cost_inputs`):**
   - Global (`stone_id IS NULL`) + per-stone (`stone_id`) overrides with defaults: `wire_price_per_m = 18.50`, `electricity_price_per_kwh = 0.14`, `labour_rate_per_h = 32.00`, `depreciation_per_h = 45.00`, `selling_price_per_m2 = 68.00`.
   - Multi-stone operations compute area-weighted effective rates $r_{\text{eff}}$ across `operation_stones`, then sum `wire_cost + power_cost + labour_cost + depreciation_cost = total_cost`.

---

## 4. Operations Research (OR) & Lean Engine Functions

### 4.1 OR Suite (`lib/or/`)
- `scheduler.ts`: `scheduleProductionJobs()`, `simulateCapacityWhatIf()`
- `yield.ts`: `calculateBlockYield()`, `optimizeThicknessMix()`
- `reliability-inventory.ts`: `computeInventoryPolicy()`, `forecastExponentialSmoothing()`, `simulateDueDateMonteCarlo()`
- `allocation-quote.ts`: `optimizeBlockAllocation()`, `computeCommercialQuote()`

### 4.2 Lean Suite (`lib/lean.ts`)
- `computeTaktPace()` — Target vs actual takt pace
- `computeStopClassificationStats()` & `isStopUnclassified()` — Unclassified stop tracking
- `shouldAutoLogAndonStop()` & `getAndonPreset()` — Andon escalation presets
- `computeSmedSummary()` — Changeover time analytics (`smed_changeovers`)
- `computeFiveSSummary()` — 5S audit scoring (`five_s_audits`)
- `computeValueStreamMap()` — End-to-end VSM lead vs value-add time

---

## 5. CI/CD & Testing Gates (`.github/workflows/ci.yml`)

Every push/PR to `main`, `master`, or `feature/**` runs on Node 22:
1. `npm run typecheck` (`tsc --noEmit`)
2. `npm run lint` (`eslint`)
3. `npm test` (`vitest run tests` — 34 unit & API suites)
4. `npm run build` (`next build --webpack`)
5. **Client Bundle Secret Scan:** Fails build if `sb_secret_` appears anywhere in `.next/static/`.

