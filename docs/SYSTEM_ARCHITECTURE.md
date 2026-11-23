# WireCut OS — System Architecture & Technical Specification

> **Target System:** Marbelila / Maadi Marble Multi-Wire Diamond Saw (`MWS-01`)
> **Stack:** Next.js 16.4.6 (App Router, React 19, TypeScript strict) · Supabase (PostgreSQL 15+, Auth, Storage, RLS) · Tailwind CSS 4 · Recharts 3 · Vitest 4 · Playwright
> **Last Audited:** 2026-11-23

---

## 1. Executive Summary & Business Utility

**WireCut OS** is a vertical-specific Manufacturing Execution System (MES), PLC Telemetry Historian, and Production ERP built for **multi-wire diamond saw marble block cutting** (`MWS-01`).

### Why This System Is Useful (Operational & Financial ROI)
In industrial marble processing, a single multi-wire diamond saw cuts raw marble blocks worth thousands of dollars using diamond-beaded wire spools and precision grooved rollers. Without centralized telemetry and unit-economics tracking, factories suffer from:
1. **Unmeasured Wire & Roller Wear:** Diamond wire consumption ($m / m^2$) varies drastically by stone hardness, feed velocity, and wire tension. WireCut OS tracks wire lifecycle across `First use` and `Second use` spools and monitors roller groove wear across sets `1..6` (`wire_kpis`, `roller_groove_kpis`).
2. **Hidden Machine Downtime:** Gaps between cutting operations (`downtime_gaps`) and unplanned stops are automatically detected from timestamps and categorized via `downtime_reasons`, exposing true machine utilization (`%`).
3. **Plan-vs-Actual Blind Spots:** Native PLC `log.CSV` files contain the machine's planned cutting time, planned wire cost, and max slices (`Block A`), plus the 12-slot feed recipe (`Block B`) and 5-second sensor telemetry (`Block C`). WireCut OS joins PLC recipes with actual operator logbooks (`plan_vs_actual`) to detect loop mismatches, wire over-consumption, and tension/vibration anomalies.
4. **Inaccurate Costing & Margin Leakage:** By combining `cost_inputs` (wire cost per meter, electricity kWh tariff, labor, overhead) with SQL-computed slab area ($L \times W \times H \times 52$ in $m^2$), `operation_cost_kpis` calculates true **cost per $m^2$** and **cost per slab** for every block cut, feeding directly into customer `orders` and `order_allocations`.
5. **Auditability & Data Hygiene:** Every uploaded CSV is archived immutably in private Supabase Storage (`raw-logs`), validated into `data_checks` (`Error`, `Check`, `Info`), scored via `data_quality_score`, and every database mutation is recorded in `audit_log`.

---

## 2. High-Level Architecture

WireCut OS follows a **SQL-First / Server-First** architecture:

```mermaid
flowchart TB
    subgraph Client["Browser (React 19 + Recharts + Tailwind 4)"]
        UI["19 Dashboard Modules (/dashboard/*)"]
        UploadUI["CSV Upload / Paste / Preview Form"]
        Charts["Interactive Telemetry Zoom & KPI Charts"]
    end

    subgraph Edge["Next.js 16 App Router (Server)"]
        MW["middleware.ts (Supabase SSR Auth Gate)"]
        SC["Server Components (RSC) -> createUserServerClient()"]
        SA["Server Actions (app/dashboard/*/actions.ts)"]
        API["Route Handlers (/api/ingest*, /api/export, /api/operations/save, /api/health)"]
        ETL["Pure TypeScript ETL (lib/clean.ts, lib/ingest.ts, lib/machine-log.ts)"]
    end

    subgraph Supabase["Supabase Platform (PostgreSQL 15+ / Auth / Storage)"]
        Auth["Supabase Auth + public.profiles (RBAC)"]
        Storage["Private Bucket: raw-logs (25 MB limit)"]
        RPC["Atomic RPC: public.import_log_payload(jsonb)"]
        Tables["28 Relational & ERP Tables + audit_log_trigger()"]
        Views["12 SQL KPI Views (security_invoker = true)"]
    end

    UI --> MW --> SC
    UploadUI --> API
    UI --> SA
    API --> ETL --> RPC
    API --> Storage
    SA --> Tables
    SC --> Views
    RPC --> Tables
    Tables --> Views
    Auth --> SC
    Auth --> SA
    Auth --> API
```

### Core Architectural Principles
1. **Zero Fake / Mock Data (`lib/kpi.ts`):** Every KPI card, chart, and table reads live Postgres tables or SQL views. Missing/unknown values render as `"—"` via `fmt()`, never `0` or `NaN`.
2. **Single Source of Truth in SQL Views:** Domain formulas (slab area, wire consumption $m/m^2$, downtime gaps, energy intensity $kWh/m^2$, unit costs) live in PostgreSQL views (`001_schema.sql` through `007_update_slab_factor_52.sql`), not duplicated across React components.
3. **Defense-in-Depth Security:**
   - `middleware.ts` enforces session verification via `supabase.auth.getUser()` on all non-public routes.
   - `createUserServerClient()` (`@supabase/ssr`) passes the user's JWT so Postgres RLS (`security_invoker = true`) enforces row-level access.
   - `createServiceRoleClient()` (`lib/db.ts`) is strictly server-only and gated behind explicit `requireRole()` checks (`lib/auth.ts`).
   - `next.config.ts` applies `DENY` framing, `nosniff`, HSTS, strict `Referrer-Policy`, `Permissions-Policy`, and CSP headers.

---

## 3. Data & ETL Pipeline (`/api/ingest`)

WireCut OS auto-detects and ingests **three distinct factory log formats** via `detectCsvKind()` (`lib/ingest.ts`), supporting both multipart file uploads (`<= 25 MB`, `<= 200,000` lines) and direct CSV paste (`application/json`).

### 3.1 Supported Formats

| Format | Identifier | Source | What It Populates | Key Parsing Rules |
| :--- | :--- | :--- | :--- | :--- |
| **1. Native Machine Log (`log.CSV`)** | `Cutting Number` header | PLC export from `MWS-01` | `operations`, `machine_jobs`, `operation_steps`, `telemetry`, `data_checks` | 3-block parser (`Block A` key-value header, `Block B` 12-slot step recipe, `Block C` 5-second 28-channel telemetry down-sampled to 60s mean buckets). Does **not** create `operation_stones` (stone identity is absent from PLC logs). Requires `cuttingDate` (`YYYY-MM-DD`) because PLC logs only store time-of-day. |
| **2. Flat Operations Log** | `Operation ID` + `Start Date` | Operator logbook / Excel export | `operations`, `operation_details`, `operation_wire`, `operation_stones`, `wires`, `stones`, `data_checks` | Handles multi-stone rows per operation, Arabic-Indic numerals (`٠-٩`), decimal commas (`272,5`), unit suffixes (`2500mm`, `12647.17m`, `21h`), Excel serial dates, and `cm` vs `mm` dimension conversion. |
| **3. Flat Steps Log** | `Operation ID` + `Steps` + `FeedPos` | Step-by-step recipe export | `operation_steps`, `data_checks` | Upserts multi-step feed position (`mm`), feed velocity (`mm/min`), line velocity (`m/s`), forward/back length (`m`), A1/A2 tension (`N`), and recorded time/line consumption. |

### 3.2 Normalization & Cleaning (`lib/clean.ts`)
- **Arabic-Indic Numerals:** `normalizeArabicDigits()` converts `٠-٩`, `٫` (decimal), and `٬` (thousands) to Latin digits.
- **Null Coercion:** `cleanText()` normalizes `"null"`, `"N/A"`, `"na"`, `"none"`, `"-"`, `"--"`, `"—"`, and whitespace-only strings to `null`.
- **Unit & Locale Parsing:** `cleanNumber()` strips trailing units (`mm`, `m/m2`, `m/s`, `h`, `s`) and resolves European/Arabic decimal commas (`272,5` -> `272.5`).
- **Canonical Identifiers:** `cleanWireSerial()` uppercases and strips spaces/dashes; `cleanStoneName()` maps factory aliases to canonical stone types.

### 3.3 Atomic Persistence & Telemetry Chunking
1. Raw CSV text is uploaded to private Supabase Storage bucket `raw-logs` at `<YYYY-MM-DD>/<timestamp>_<sanitized_filename>`.
2. `public.import_log_payload(jsonb)` atomically creates the `upload_batches` record and upserts `operations`, `operation_details`, `operation_wire`, `operation_stones`, `operation_steps`, `machine_jobs`, `data_checks`, and the first `500` telemetry buckets.
3. Any remaining telemetry buckets beyond `500` are upserted in chunks of `500` (`onConflict: "operation_id,ts"`) to stay within PostgREST payload limits.
4. Every parsed issue (`Error`, `Check`, `Info`) is logged in `data_checks` for review in `/dashboard/data-quality`.

---

## 4. Database Schema & SQL KPI Views (`supabase/migrations/`)

### 4.1 Migrations History
| Migration | Purpose |
| :--- | :--- |
| `001_schema.sql` | Core production tables (`settings`, `upload_batches`, `stones`, `wires`, `operations`, `operation_details`, `operation_wire`, `operation_stones`, `operation_steps`, `data_checks`), core KPI views, and canonical stone seed data. |
| `002_machine_logs.sql` | PLC tables (`machine_jobs`, `telemetry`) and views (`machine_health_kpis`, `plan_vs_actual`). |
| `003_production_erp_rls.sql` | `profiles` + `handle_new_user()` first-admin trigger, `audit_log` + `audit_log_trigger()`, ERP tables (`downtime_reasons`, `machine_alert_rules`, `inventory_*`, `roller_grooves`, `maintenance_tasks`, `work_orders`, `cost_inputs`, `customers`, `orders`, `order_lines`, `order_allocations`, `quality_records`), `import_log_payload(jsonb)` RPC, and `raw-logs` Storage RLS. |
| `004_advisor_hardening.sql` | Security hardening: revokes `PUBLIC`/`anon` execute on `SECURITY DEFINER` functions, sets `security_invoker = true` on all 12 views, adds FK indexes, splits write RLS policies by `INSERT`/`UPDATE`/`DELETE`. |
| `005_service_role_rpc_fix.sql` | Permits `auth.role() = 'service_role'` inside `import_log_payload(jsonb)` for server-verified ingestion and CLI seeding. |
| `006_machine_log_kpi_visibility.sql` | Adds fallback calculations in KPI views for native PLC logs (planned area, slices, duration). |
| `007_update_slab_factor_52.sql` | Updates authoritative `slab_factor` default from `53` to `52` (`L(m) × W(m) × H(m) × 52 = Area (m²)`) and aligns cm/mm parsing. |
| `008_architecture_hardening.sql` | Adds per-stone area-weighted costing in `operation_cost_kpis`, `trg_sync_slab_factor` trigger, and `check_order_allocation_capacity()` over-allocation guard. |
| `009_order_rpc_and_batch_lineage.sql` | Preserves `operations.created_batch_id` on upserts and adds atomic `create_order_with_line()` RPC. |
| `010_operator_sheet_fields.sql` | Adds factory paper log sheet fields (`wire_diameter_mm`, `roller_diameter_mm`, `power_after`, `cut_straightness`, `block_owner`, `recorder_name`). |
| `011_operation_stops.sql` | Adds `operation_stops` table (`telemetry` and `manual` in-operation stoppages) with RLS and `record_audit_log()` trigger. |

### 4.2 Authoritative SQL KPI Views (12 Views)
All 12 views execute with `security_invoker = true`:
1. `operation_steps_calc` — Step-level duration, wire travel, and forward/back delta calculations.
2. `operation_kpis` — Per-operation summary: duration (h), total slabs, slab area ($m^2$), output rate ($m^2/h$), wire used ($m$), wire consumption ($m/m^2$), energy ($kWh$, $kWh/m^2$), loop mismatch flag, stone names, block numbers.
3. `wire_kpis` — Per-wire-spool lifetime area ($m^2$), total meters consumed, operations count, and wear efficiency.
4. `stone_kpis` — Per-stone-type cut volume, slab area, average cutting speed, and energy/wire intensity.
5. `operator_kpis` — Per-operator shift handoffs, completed operations, total area, and average cycle metrics.
6. `daily_kpis` — Daily rolled-up production area, slab count, machine hours, and energy consumption.
7. `downtime_gaps` — Inter-operation idle gaps computed via SQL window functions (`LAG(ended_at)`), joined with `downtime_reasons`.
8. `machine_health_kpis` — Aggregated telemetry metrics (current/voltage, tension, feed/line velocity, spindle/vibration health) per operation.
9. `plan_vs_actual` — Compares PLC `machine_jobs` planned minutes/area/wire cost against actual `operation_kpis`.
10. `data_quality_score` — Overall dataset completeness and validation pass rate (`%`).
11. `operation_cost_kpis` — Joins `operation_kpis` with `cost_inputs` to compute wire cost, power cost, labor/overhead, total cost, and unit cost ($\$/m^2$, $\$/\text{slab}$).
12. `roller_groove_kpis` — Tracks cumulative area cut and operation count per `roller_grooves` slot (`1..6`).

---

## 5. Application Modules & Route Map

### 5.1 Dashboard Pages (`app/dashboard/`)
| Section | Route | Purpose |
| :--- | :--- | :--- |
| **Production** | `/dashboard` | Executive KPI summary, active saw cards, downtime chart, and operations table with date/machine/search filters. |
| | `/dashboard/operations` | Full operations registry, manual/auto-filled operation entry (`OperationDataForm.tsx`), and CSV export. |
| | `/dashboard/operations/[id]` | Deep-dive for a single cut: stone blocks, step-by-step recipe comparison chart, and interactive `TelemetryZoomChart.tsx` over 60s PLC channels. |
| | `/dashboard/live-jobs` | Active (`status = 'running'`) saw jobs and progress tracking. |
| | `/dashboard/wires` | Diamond wire spool lifecycle, first/second use tracking, and $m/m^2$ efficiency. |
| | `/dashboard/stones` | Stone catalog management (canonical names, hardness, density) and per-stone production analytics. |
| | `/dashboard/operators` | Operator shift performance and handoff metrics. |
| **Analytics** | `/dashboard/machine-health` | PLC telemetry health indicators and `machine_alert_rules` threshold management. |
| | `/dashboard/energy` | Power meter consumption, $kWh/m^2$ trends, and energy cost analysis. |
| | `/dashboard/downtime` | Inter-operation gap analysis and root-cause classification (`downtime_reasons`). |
| **Data** | `/dashboard/upload` | Multi-file drag-and-drop CSV upload, direct CSV paste, machine-log preview/auto-fill, and batch removal. |
| | `/dashboard/import-history` | Immutable batch log with raw CSV download and one-click re-import (`ReimportButton.tsx`). |
| | `/dashboard/data-quality` | Data quality score and interactive resolution workflow for `data_checks` anomalies. |
| **ERP** | `/dashboard/inventory` | Warehouse `inventory_locations`, `inventory_items` (wire spools, consumables), and `inventory_movements`. |
| | `/dashboard/maintenance` | Preventive/corrective `maintenance_tasks` and `roller_grooves` wear tracking. |
| | `/dashboard/costing` | `cost_inputs` configuration and per-operation unit economics (`operation_cost_kpis`). |
| | `/dashboard/orders` | `customers`, `orders`, `order_lines`, `order_allocations`, and `quality_records`. |
| **Admin** | `/dashboard/users` | User invitation/creation, role assignment (`admin`, `supervisor`, `operator`, `accountant`, `viewer`), and activation toggle. |
| | `/dashboard/audit-log` | Searchable immutable `audit_log` viewer with actor, role, table, and JSON diff inspection. |
| | `/dashboard/settings` | Global factory parameters (`slab_factor`, `telemetry_sampling_sec`, machine defaults). |

### 5.2 API Endpoints (`app/api/`)
| Endpoint | Method | Roles Allowed | Purpose |
| :--- | :--- | :--- | :--- |
| `/api/health` | `GET` | *(See Audit §2.1)* | Queries `settings` (`id = 1`) and returns DB latency (`ms`) and `healthy`/`degraded` status. |
| `/api/ingest` | `POST` | `admin`, `supervisor`, `operator` | Ingests `multipart/form-data` CSVs or `application/json` pasted CSVs; rate-limited to 20 req/min/actor. |
| `/api/ingest/preview` | `POST` | `admin`, `supervisor`, `operator` | Parses and previews a CSV without committing to the database (powers auto-fill form). |
| `/api/ingest/reimport` | `POST` | `admin`, `supervisor`, `operator` | Downloads archived CSV from `raw-logs` by `batchId` and re-runs `processSingleCsvText()`. |
| `/api/ingest/download` | `GET` | All authenticated roles | Streams original archived CSV from `raw-logs` by `batchId`. |
| `/api/ingest/delete` | `DELETE` | `admin`, `supervisor` | Deletes an `upload_batches` record, associated `operations`/`data_checks`, and storage object. |
| `/api/operations/save` | `POST` | `admin`, `supervisor`, `operator` | JSON API wrapper around `saveOperationDataAction()` (avoids Next.js Server Action payload serialization limits). |
| `/api/export` | `GET` | All authenticated roles | Exports 11 datasets (`operations`, `wires`, `stones`, `operators`, `downtime`, `data_checks`, `inventory`, `work_orders`, `costing`, `orders`, `audit_log`) as CSV. |

---

## 6. Security, RBAC & Testing

### 6.1 Role-Based Access Control (5 Roles)
- **`viewer`:** Read-only access to KPI views, dashboards, and CSV exports.
- **`operator`:** Read + CSV upload/re-import + operation/work-order/quality data entry.
- **`accountant`:** Read + full access to `cost_inputs`, `customers`, `orders`, `order_lines`, `order_allocations`.
- **`supervisor`:** All operational, master data, costing, and batch management permissions (no user/role admin).
- **`admin`:** Full system access including user/role management (`profiles`) and destructive deletes.

### 6.2 Verification Suite
- **TypeScript:** `npm run typecheck` (`tsc --noEmit`, strict mode)
- **Linting:** `npm run lint` (`eslint` with `eslint-config-next`)
- **Unit Tests:** `npm test` (`vitest run tests` — 5 test files, 26 tests covering `clean.ts`, `ingest.ts`, `machine-log.ts`, `kpi.ts`, `env.ts`)
- **Live SQL View Tests:** `npm run test:sql` (`tsx scripts/test-sql-views.ts` against live Supabase)
- **E2E Smoke Suite:** `npm run test:e2e` (`playwright test` in `e2e/smoke.spec.ts`)
- **CI Pipeline:** `.github/workflows/ci.yml` runs typecheck, lint, unit tests, production build, and scans `.next/static/` to guarantee `sb_secret_` never leaks into client bundles.
