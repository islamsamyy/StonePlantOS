<p align="center">
  <img src="public/maadi-logo.png" alt="Maadi Marble — WireCut OS" width="140" />
</p>

<h1 align="center">WireCut OS</h1>

<p align="center">
  Operations, PLC telemetry, and production costing platform for <strong>Marbelila / Maadi Marble</strong> multi-wire diamond saw operations (<code>MWS-01</code>).<br />
  Built with <strong>Next.js 16 (App Router, React 19, TypeScript)</strong>, <strong>Supabase (PostgreSQL 15+, RLS, Auth, Storage)</strong>, <strong>Tailwind CSS 4</strong>, and <strong>Recharts 3</strong>.
</p>

---

## Documentation Suite
- **[Commercial & Engineering Proposal (بربوزال تجاري وهندسي)](docs/COMMERCIAL_AND_ENGINEERING_PROPOSAL.md)** — Bilingual (AR/EN) business case, ROI, engineering architecture, and full module scope.
- **[Financial & Business Logic Specification](docs/FINANCIAL_AND_BUSINESS_LOGIC.md)** — Exact SQL formulas for slab area (`slab_factor = 52`), wire wear ($m/m^2$), roller grooves, energy intensity, 3-tier downtime, and per-stone unit costing (`operation_cost_kpis`).
- **[System Architecture & Technical Specification](docs/SYSTEM_ARCHITECTURE.md)** — End-to-end architecture, ETL pipeline, 29-table schema, 12 SQL KPI views, and verification suite.
- **[Production Operations & Security Runbook](PRODUCTION.md)** — Environment validation, RBAC matrix, storage retention, and recovery procedures.

---

## Contents
1. [What It Does & Why It Matters](#1-what-it-does--why-it-matters)
2. [Screenshots](#2-screenshots)
3. [Architecture & Layers](#3-architecture--layers)
4. [CSV & PLC Ingestion Pipeline (`/api/ingest`)](#4-csv--plc-ingestion-pipeline-apiingest)
5. [Database Schema, Migrations & SQL Views](#5-database-schema-migrations--sql-views)
6. [Dashboard Modules & API Routes](#6-dashboard-modules--api-routes)
7. [Access Control, Security & Operations](#7-access-control-security--operations)
8. [Local Setup & Verification](#8-local-setup--verification)

---

## 1. What It Does & Why It Matters

Multi-wire diamond saws cut raw marble blocks where small differences in wire wear, feed rate, or unplanned idle time directly eat into margins. On the floor, data usually ends up split between PLC exports (`log.CSV`) and operator spreadsheets.

**WireCut OS** pulls those sources into one Postgres-backed system:

| Problem on the Floor | How WireCut OS Handles It | Practical Impact |
| :--- | :--- | :--- |
| **Wire & groove wear goes untracked** | Tracks wire consumption ($m / m^2$) across `First use` and `Second use` spools and logs roller groove sets `1..6` (`wire_kpis`, `roller_groove_kpis`). | Helps catch abnormal wear before a wire snaps mid-cut and lets you compare wire batches objectively. |
| **Downtime hides between shifts** | Calculates gaps between consecutive cuts using SQL window functions (`downtime_gaps`) and tags causes (`downtime_reasons`). | Shows real machine utilization (`%`) instead of guessed shift hours. |
| **PLC plans don't match actual cuts** | Joins PLC planned time, max slices, and planned wire cost (`machine_jobs`) with actual operator logs (`plan_vs_actual`) and 28-channel sensor data. | Flags loop mismatches, feed-speed drops, and tension spikes early. |
| **Unit costs are rough estimates** | Combines `cost_inputs` (wire $/m, kWh rate, labor, overhead) with slab area ($L \times W \times H \times 52$) in `operation_cost_kpis`. | Gives actual **cost per $m^2$** and **cost per slab** per block, tied directly to customer `orders`. |
| **Spreadsheet edits leave no trail** | Archives every uploaded CSV in private Supabase Storage (`raw-logs`), logs anomalies in `data_checks`, and records table writes in `audit_log`. | Prevents silent overwrites and keeps a clean audit trail for finance and operations. |

---

## 2. Screenshots

### Live Production System (`docs/screenshots/system/`)

| Executive Dashboard | Operations & Cut Tracking |
| :---: | :---: |
| ![Executive Dashboard](docs/screenshots/system/02-dashboard.png) | ![Operations Registry](docs/screenshots/system/03-operations.png) |
| **Operation Deep-Dive & 60s Telemetry** | **Live Saw Jobs** |
| ![Operation Detail](docs/screenshots/system/04-operation-detail.png) | ![Live Jobs](docs/screenshots/system/05-live-jobs.png) |
| **Wires & Diamond Wear** | **Stones & Blocks** |
| ![Wires](docs/screenshots/system/06-wires.png) | ![Stones](docs/screenshots/system/07-stones.png) |
| **Operators & Shifts** | **Machine Health & Predictive** |
| ![Operators](docs/screenshots/system/08-operators.png) | ![Machine Health](docs/screenshots/system/09-machine-health.png) |
| **Energy Analytics** | **Downtime & Stops** |
| ![Energy](docs/screenshots/system/10-energy.png) | ![Downtime](docs/screenshots/system/11-downtime.png) |
| **Costing & Gross Margin Engine** | **Customer Orders & Quality** |
| ![Costing](docs/screenshots/system/12-costing.png) | ![Orders](docs/screenshots/system/13-orders.png) |
| **Inventory & Consumables** | **Maintenance & Roller Grooves** |
| ![Inventory](docs/screenshots/system/14-inventory.png) | ![Maintenance](docs/screenshots/system/15-maintenance.png) |
| **CSV Upload & ETL Preview** | **Import History & Re-Import** |
| ![Upload](docs/screenshots/system/16-upload.png) | ![Import History](docs/screenshots/system/17-import-history.png) |
| **Data Quality & Anomalies** | **Audit Log** |
| ![Data Quality](docs/screenshots/system/18-data-quality.png) | ![Audit Log](docs/screenshots/system/19-audit-log.png) |
| **Users & RBAC** | **Factory Settings & Login** |
| ![Users](docs/screenshots/system/20-users.png) | ![Settings](docs/screenshots/system/21-settings.png) |
| **AI Data Agent & Supabase Memory** | **Roller Drums & Groove Management** |
| ![AI Data Agent](docs/screenshots/system/24-ai-agent.png) | ![Roller Grooves](docs/screenshots/system/22-grooves.png) |
| **KPI Scorecard & SPC** | **Benchmarking & Forecasts** |
| ![KPI Scorecard](docs/screenshots/system/26-kpi-scorecard.png) | ![Benchmarking](docs/screenshots/system/27-benchmarking.png) |
| **Operations Research (OR) Suite** | **Executive Wallboard (TV)** |
| ![OR Optimization](docs/screenshots/system/29-optimization.png) | ![Executive Wallboard](docs/screenshots/system/28-wallboard.png) |
| **Block Yard & Slab Stock** | **Operator Shift Log** |
| ![Block Yard](docs/screenshots/system/30-block-yard.png) | ![Operator Shift Log](docs/screenshots/system/23-operator-log.png) |
| **Reports Center** | **Login & First-Admin Setup** |
| ![Reports Center](docs/screenshots/system/25-reports.png) | ![Login](docs/screenshots/system/01-login.png) |

---

## 3. Architecture & Layers

The app keeps business calculations in PostgreSQL views rather than React components. Next.js Server Components read directly through the user's Supabase session so Row Level Security applies on every query.

```mermaid
flowchart TB
    subgraph L1["1. UI Layer (React 19 + Recharts 3 + Tailwind 4)"]
        UI["19 Dashboard Pages (/dashboard/*)"]
        UploadUI["CSV Upload / Paste / Preview Form"]
        Charts["Telemetry Zoom & KPI Charts"]
    end

    subgraph L2["2. Request & Security Gate (Next.js 16)"]
        MW["middleware.ts (Supabase SSR Session Check)"]
        Headers["next.config.ts (CSP, HSTS, X-Frame-Options: DENY)"]
    end

    subgraph L3["3. Server Logic, APIs & ETL"]
        SC["Server Components -> createUserServerClient()"]
        SA["Server Actions (app/dashboard/*/actions.ts)"]
        API["Route Handlers (/api/ingest*, /api/export, /api/operations/save, /api/health)"]
        ETL["TypeScript Parsers (lib/clean.ts, lib/ingest.ts, lib/machine-log.ts)"]
    end

    subgraph L4["4. Postgres, Auth & Storage (Supabase)"]
        Auth["Supabase Auth + public.profiles"]
        Storage["Private Bucket: raw-logs (25 MB limit)"]
        RPC["public.import_log_payload(jsonb)"]
        Tables["28 Tables + audit_log_trigger()"]
        Views["12 SQL KPI Views (security_invoker = true)"]
    end

    L1 --> L2 --> L3
    UploadUI --> API
    UI --> SA
    SC --> Views
    API --> ETL --> RPC
    API --> Storage
    SA --> Tables
    RPC --> Tables
    Tables --> Views
    Auth --> SC
    Auth --> SA
    Auth --> API
```

### Layer Summary

| Layer | What It Does | Key Files |
| :--- | :--- | :--- |
| **UI & Charts** | KPI grids, saw status cards, Recharts graphs, telemetry zoom, and manual operation forms. | `app/dashboard/components/{ActiveSawCards,AnalyticsCharts,DowntimeChart,OperationsTable,ProductionKPIGrid,Sidebar,Header}.tsx` |
| **Auth Gate & Headers** | Verifies sessions via `supabase.auth.getUser()`, redirects unauthenticated requests to `/login`, and sets security headers. | `middleware.ts`, `next.config.ts` |
| **API & ETL** | Parses 3 CSV/PLC formats, validates inputs with `zod`, enforces roles via `requireRole()`, and exports CSVs. | `app/api/ingest/*`, `app/api/export/route.ts`, `app/api/operations/save/route.ts`, `app/api/health/route.ts`, `lib/{clean,ingest,machine-log,kpi,auth,db,env}.ts` |
| **Database & Storage** | 29 tables, 12 `security_invoker` views, atomic `import_log_payload(jsonb)` RPC, `audit_log_trigger()`, and `raw-logs` bucket. | `supabase/migrations/001_schema.sql` – `011_operation_stops.sql` |
| **Testing & CI** | TypeScript strict check, ESLint, Vitest unit tests, SQL view checks, Playwright smoke tests, and client-bundle secret scan. | `tests/*.test.ts`, `scripts/test-sql-views.ts`, `e2e/smoke.spec.ts`, `.github/workflows/ci.yml` |

### Key Design Rules
- **No placeholder numbers:** Missing or inapplicable metrics render as `"—"` via `fmt()` in `lib/kpi.ts`, never `0` or `NaN`.
- **Formulas stay in SQL:** Slab area, wire wear ($m/m^2$), downtime gaps, and unit costs are calculated in Postgres views so UI tables and CSV exports always match.
- **Service-role isolation:** `createServiceRoleClient()` (`lib/db.ts`) is server-only and only called after `requireRole()` passes.

---

## 4. CSV & PLC Ingestion Pipeline (`/api/ingest`)

`detectCsvKind()` in `lib/ingest.ts` auto-detects three factory file formats from either multipart uploads (`<= 25 MB`, `<= 200,000` lines) or pasted CSV text:

| Format | Detection Key | Source | Tables Written | Notes |
| :--- | :--- | :--- | :--- | :--- |
| **Native Machine Log (`log.CSV`)** | `Cutting Number` header | PLC export (`MWS-01`) | `operations`, `machine_jobs`, `operation_steps`, `telemetry`, `data_checks` | 3-block parser: `Block A` header, `Block B` 12-slot step recipe, `Block C` 5-second 28-channel telemetry averaged into 60s buckets. Requires `cuttingDate` (`YYYY-MM-DD`) since PLC files only store time-of-day. Does not create `operation_stones`. |
| **Flat Operations Log** | `Operation ID` + `Start Date` | Operator logbook | `operations`, `operation_details`, `operation_wire`, `operation_stones`, `wires`, `stones`, `data_checks` | Supports multi-stone rows per operation, Arabic-Indic digits (`٠-٩`), decimal commas (`272,5`), unit suffixes (`2500mm`, `12647.17m`, `21h`), Excel serial dates, and `cm`/`mm` conversion. |
| **Flat Steps Log** | `Operation ID` + `Steps` + `FeedPos` | Step recipe export | `operation_steps`, `data_checks` | Upserts feed position (`mm`), feed velocity (`mm/min`), line speed (`m/s`), forward/back length (`m`), A1/A2 tension (`N`), and recorded time/wire usage. |

### How Persistence Works
1. Raw CSV text is saved to `raw-logs/<YYYY-MM-DD>/<timestamp>_<filename>`.
2. `public.import_log_payload(jsonb)` atomically inserts the `upload_batches` row and upserts operations, details, steps, checks, and the first `500` telemetry rows.
3. Remaining telemetry rows are upserted in batches of `500` (`onConflict: "operation_id,ts"`).
4. Validation warnings and errors are written to `data_checks` for review in `/dashboard/data-quality`.

---

## 5. Database Schema, Migrations & SQL Views

### Migrations (`supabase/migrations/`)
1. `001_schema.sql` — Core tables (`settings`, `upload_batches`, `stones`, `wires`, `operations`, `operation_details`, `operation_wire`, `operation_stones`, `operation_steps`, `data_checks`), base KPI views, and stone seed data.
2. `002_machine_logs.sql` — `machine_jobs`, `telemetry`, `machine_health_kpis`, and `plan_vs_actual`.
3. `003_production_erp_rls.sql` — `profiles` + `handle_new_user()` first-admin trigger, `audit_log` + `audit_log_trigger()`, ERP tables (`downtime_reasons`, `machine_alert_rules`, `inventory_*`, `roller_grooves`, `maintenance_tasks`, `work_orders`, `cost_inputs`, `customers`, `orders`, `order_lines`, `order_allocations`, `quality_records`), `import_log_payload(jsonb)`, and `raw-logs` Storage policies.
4. `004_advisor_hardening.sql` — Revokes `PUBLIC`/`anon` execute on `SECURITY DEFINER` functions, sets `security_invoker = true` on all 12 views, adds FK indexes, and splits write RLS policies by operation.
5. `005_service_role_rpc_fix.sql` — Allows `auth.role() = 'service_role'` inside `import_log_payload(jsonb)`.
6. `006_machine_log_kpi_visibility.sql` — Adds fallback calculations for native PLC logs (planned area, slices, duration).
7. `007_update_slab_factor_52.sql` — Updates `slab_factor` default from `53` to `52` (`L(m) × W(m) × H(m) × 52 = Area (m²)`) and aligns cm/mm parsing.
8. `008_architecture_hardening.sql` — Per-stone area-weighted costing in `operation_cost_kpis`, `trg_sync_slab_factor`, and `check_order_allocation_capacity()`.
9. `009_order_rpc_and_batch_lineage.sql` — Preserves `operations.created_batch_id` on upserts and adds atomic `create_order_with_line()` RPC.
10. `010_operator_sheet_fields.sql` — Adds factory single-cut paper log sheet fields.
11. `011_operation_stops.sql` — Persists in-operation stoppages (`operation_stops`) with RLS and audit logging.

### 12 SQL KPI Views (`security_invoker = true`)
- `operation_steps_calc` — Step duration, wire travel, and forward/back deltas.
- `operation_kpis` — Per-cut duration, slab count, area ($m^2$), output rate ($m^2/h$), wire used ($m$ & $m/m^2$), energy ($kWh$ & $kWh/m^2$), loop mismatch flag, stones, and blocks.
- `wire_kpis` — Per-spool lifetime area, meters consumed, cut count, and wear rate.
- `stone_kpis` — Cut volume, area, average speed, and energy/wire intensity by stone type.
- `operator_kpis` — Shift handoffs, completed cuts, and total area per operator.
- `daily_kpis` — Daily rolled-up area, slabs, machine hours, and kWh.
- `downtime_gaps` — Inter-operation idle gaps via `LAG(ended_at)` joined with `downtime_reasons`.
- `machine_health_kpis` — Aggregated telemetry averages (tension, feed/line speed, current/voltage) per cut.
- `plan_vs_actual` — PLC `machine_jobs` plan vs. actual `operation_kpis`.
- `data_quality_score` — Overall validation pass rate (`%`).
- `operation_cost_kpis` — Wire, power, labor, and overhead costs per cut ($\$/m^2$, $\$/\text{slab}$).
- `roller_groove_kpis` — Cumulative area and cut count per `roller_grooves` slot (`1..6`).

---

## 6. Dashboard Modules & API Routes

### Dashboard Pages (`app/dashboard/`)
- **Production:** `/dashboard` (overview), `/dashboard/operations` (registry & manual form), `/dashboard/operations/[id]` (step comparison + 60s telemetry zoom chart), `/dashboard/live-jobs`, `/dashboard/wires`, `/dashboard/stones`, `/dashboard/operators`
- **Analytics:** `/dashboard/machine-health`, `/dashboard/energy`, `/dashboard/downtime`
- **Data:** `/dashboard/upload` (drag-and-drop, CSV paste, preview), `/dashboard/import-history` (download & re-import), `/dashboard/data-quality`
- **ERP:** `/dashboard/inventory`, `/dashboard/maintenance`, `/dashboard/costing`, `/dashboard/orders`
- **Admin:** `/dashboard/users`, `/dashboard/audit-log`, `/dashboard/settings`

### API Endpoints (`app/api/`)

| Endpoint | Method | Roles Allowed | Purpose |
| :--- | :--- | :--- | :--- |
| `/api/health` | `GET` | Health check | Checks DB connectivity on `settings` (`id = 1`) and returns latency in ms. |
| `/api/ingest` | `POST` | `admin`, `supervisor`, `operator` | Ingests CSV files or pasted CSV text (20 req/min/actor limit). |
| `/api/ingest/preview` | `POST` | `admin`, `supervisor`, `operator` | Dry-run parse for previewing and auto-filling operation forms. |
| `/api/ingest/reimport` | `POST` | `admin`, `supervisor`, `operator` | Re-runs `processSingleCsvText()` on an archived file from `raw-logs`. |
| `/api/ingest/download` | `GET` | All authenticated roles | Downloads the original archived CSV by `batchId`. |
| `/api/ingest/delete` | `DELETE` | `admin`, `supervisor` | Deletes an `upload_batches` record, linked operations/checks, and storage file. |
| `/api/operations/save` | `POST` | `admin`, `supervisor`, `operator` | JSON wrapper around `saveOperationDataAction()` to avoid Server Action payload limits. |
| `/api/export` | `GET` | All authenticated roles | Exports 11 datasets (`operations`, `wires`, `stones`, `operators`, `downtime`, `data_checks`, `inventory`, `work_orders`, `costing`, `orders`, `audit_log`) as CSV. |

---

## 7. Access Control, Security & Operations

### RBAC Matrix (5 Roles)

| Role | Read KPIs & Tables | Upload / Re-Import CSVs | Data Checks & Master Data | Costing, Customers & Orders | Users, Roles & Deletes |
| :--- | :---: | :---: | :---: | :---: | :---: |
| **`viewer`** | ✅ | ❌ | ❌ | ❌ | ❌ |
| **`operator`** | ✅ | ✅ | Work Orders & Quality Log only | ❌ | ❌ |
| **`accountant`** | ✅ | ❌ | ❌ | ✅ | ❌ |
| **`supervisor`** | ✅ | ✅ | ✅ | ✅ | ❌ |
| **`admin`** | ✅ | ✅ | ✅ | ✅ | ✅ |

- **Storage (`raw-logs`):** Private bucket (`25 MB` max; `text/csv`, `text/plain`, `application/vnd.ms-excel`).
- **HTTP Headers (`next.config.ts`):** `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, HSTS, `Permissions-Policy`, and CSP restricting `connect-src` to `'self'` and `*.supabase.co`.
- **Secret Leak Check:** `.github/workflows/ci.yml` scans `.next/static/` on every build to verify `sb_secret_` is absent from client JS.
- **Backups:** Enable Supabase PITR or daily `pg_dump`. Analytical tables can also be rebuilt from `raw-logs` via `npm run seed:logs` or `/api/ingest/reimport`.

---

## 8. Local Setup & Verification

### Environment
- **Node.js 22 LTS** recommended (Node 20+ supported) and a **Supabase** project.
- Copy `.env.example` to `.env.local` (never commit `.env.local`):

```ini
NEXT_PUBLIC_SUPABASE_URL=https://<project-ref>.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=sb_publishable_...
SUPABASE_SERVICE_ROLE_KEY=sb_secret_...
```

### Run Locally
```bash
npm install
npm run dev
```
Open [http://localhost:3000](http://localhost:3000). If `public.profiles` is empty, `/login` shows the **First Admin Bootstrap** form.

### Verification Commands
```bash
npm run typecheck   # tsc --noEmit
npm run lint        # eslint
npm test            # vitest run tests (26 tests)
npm run test:sql    # Live Supabase SQL view checks
npm run test:e2e    # Playwright E2E smoke tests
npm run build       # Production build
```
