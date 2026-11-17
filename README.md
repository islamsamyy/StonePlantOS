<p align="center">
  <img src="public/maadi-logo.png" alt="Maadi Marble — WireCut OS" width="140" />
</p>

<h1 align="center">WireCut OS — Marble Multi-Wire Saw ERP, PLC Historian & Analytics</h1>

<p align="center">
  Production <strong>Manufacturing Execution System (MES)</strong>, <strong>PLC Telemetry Historian</strong>, and <strong>Unit-Economics ERP</strong> built for <strong>Marbelila / Maadi Marble</strong> multi-wire diamond saw operations (<code>MWS-01</code>).<br />
  Powered by <strong>Next.js 16 (App Router, React 19, TypeScript strict)</strong> · <strong>Supabase (PostgreSQL 15+, RLS, Auth, Storage)</strong> · <strong>Tailwind CSS 4</strong> · <strong>Recharts 3</strong>.
</p>

---

## Table of Contents
1. [Executive Summary & Business Utility](#1-executive-summary--business-utility)
2. [Visual Showcase (UI & Dashboards)](#2-visual-showcase-ui--dashboards)
3. [System Architecture & Layers](#3-system-architecture--layers)
4. [Data & 3-Format ETL Pipeline (`/api/ingest`)](#4-data--3-format-etl-pipeline-apiingest)
5. [Database Schema, Migrations & 12 SQL KPI Views](#5-database-schema-migrations--12-sql-kpi-views)
6. [Application Modules & API Endpoints](#6-application-modules--api-endpoints)
7. [Security, RBAC Matrix & Production Operations](#7-security-rbac-matrix--production-operations)
8. [Senior Software Engineer System Audit (15+ Years Experience)](#8-senior-software-engineer-system-audit-15-years-experience)
9. [Quick Start & Verification Suite](#9-quick-start--verification-suite)

---

## 1. Executive Summary & Business Utility

In industrial marble processing, a single multi-wire diamond saw cuts raw marble blocks worth thousands of dollars using diamond-beaded wire spools and precision grooved rollers. Without centralized telemetry and unit-economics tracking, factories suffer from unmeasured wire wear, hidden downtime, and margin leakage.

**WireCut OS** turns raw PLC exports and operator logbooks into actionable operational and financial intelligence:

| Operational Challenge | How WireCut OS Solves It | Business & Financial ROI |
| :--- | :--- | :--- |
| **Unmeasured Diamond Wire Wear** | Tracks wire consumption ($m / m^2$) across `First use` and `Second use` spools and monitors wear across roller groove sets `1..6` (`wire_kpis`, `roller_groove_kpis`). | Extends wire spool lifespan, prevents mid-cut wire snaps, and benchmarks wire suppliers. |
| **Hidden Machine Downtime** | Automatically computes inter-operation idle gaps via SQL window functions (`downtime_gaps`) and links root-cause tags (`downtime_reasons`). | Exposes true machine utilization (`%`) and targets shift-handoff bottlenecks. |
| **Plan-vs-Actual Blind Spots** | Joins PLC planned cutting time, max slices, and planned wire cost (`machine_jobs`) against actual execution (`plan_vs_actual`) and 28-channel sensor telemetry. | Detects loop mismatches, feed-velocity deviations, and motor/tension anomalies early. |
| **Inaccurate Costing & Margin Leakage** | Combines `cost_inputs` (wire $/m, electricity kWh tariff, labor, overhead) with authoritative slab area ($L \times W \times H \times 52$) in `operation_cost_kpis`. | Computes true **cost per $m^2$** and **cost per slab** per block cut, feeding customer `orders` and `order_allocations`. |
| **Data Hygiene & Auditability** | Archives every raw CSV immutably in private Supabase Storage (`raw-logs`), flags anomalies into `data_checks`, and logs all DB mutations in `audit_log`. | Eliminates silent spreadsheet errors and provides full regulatory/financial traceability. |

---

## 2. Visual Showcase (UI & Dashboards)

| Production Dashboard | Operations & Cut Tracking |
| :---: | :---: |
| ![Production Dashboard](public/stitch/screenshots/ffdbc38d3a544bc6972fcccd0f8d2100.png) | ![Operations Tracking](public/stitch/screenshots/c285f87d7aff46aabd93547175640b28.png) |
| **Wires & Diamond Wear** | **Machine Health & Predictive Telemetry** |
| ![Wire Management](public/stitch/screenshots/aec4682b481140f38b9e5086c8714335.png) | ![Machine Health](public/stitch/screenshots/456fffa65a1a44dd9ec964328580c824.png) |
| **Energy Analytics** | **Upload Log & CSV ETL Ingestor** |
| ![Energy Analytics](public/stitch/screenshots/37e0cb72351945999556696b5f600f60.png) | ![Upload Ingestor](public/stitch/screenshots/f0721e168bdb4e18ac359e0fc80ac3ef.png) |

---

## 3. System Architecture & Layers

WireCut OS follows a **SQL-First / Server-First** layered architecture:

```mermaid
flowchart TB
    subgraph L1["Layer 1: Presentation & BI (Browser — React 19 + Recharts 3 + Tailwind 4)"]
        UI["19 Dashboard Modules (/dashboard/*)"]
        UploadUI["CSV Upload / Paste / Preview & Auto-Fill Form"]
        Charts["Interactive Telemetry Zoom & KPI Charts"]
    end

    subgraph L2["Layer 2: Edge & Auth Gate (Next.js 16 App Router)"]
        MW["middleware.ts (Supabase SSR Auth Gate)"]
        Headers["next.config.ts (CSP, HSTS, X-Frame-Options: DENY)"]
    end

    subgraph L3["Layer 3: Application, API & ETL (Server-Only)"]
        SC["Server Components (RSC) -> createUserServerClient()"]
        SA["Server Actions (app/dashboard/*/actions.ts)"]
        API["Route Handlers (/api/ingest*, /api/export, /api/operations/save, /api/health)"]
        ETL["Pure TypeScript ETL (lib/clean.ts, lib/ingest.ts, lib/machine-log.ts)"]
    end

    subgraph L4["Layer 4: Data, Security & Storage (Supabase PostgreSQL 15+)"]
        Auth["Supabase Auth + public.profiles (5-Role RBAC)"]
        Storage["Private Bucket: raw-logs (25 MB limit)"]
        RPC["Atomic RPC: public.import_log_payload(jsonb)"]
        Tables["28 Relational & ERP Tables + audit_log_trigger()"]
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

### Architectural Layers Breakdown

| Layer | Responsibility | Key Files & Modules |
| :--- | :--- | :--- |
| **1. Presentation & BI** | Interactive Recharts visualizations, tabular KPI grids, saw status cards, telemetry zoom, and editable operation forms. | `app/dashboard/components/{ActiveSawCards,AnalyticsCharts,DowntimeChart,OperationsTable,ProductionKPIGrid,Sidebar,Header}.tsx` |
| **2. Edge & Security Headers** | Session verification (`supabase.auth.getUser()`), login redirects, and strict HTTP security headers (`DENY` framing, `nosniff`, HSTS, CSP). | `middleware.ts`, `next.config.ts` |
| **3. Ingestion, API & Domain** | Multi-format CSV/PLC parsing, `zod` schema validation, role enforcement (`requireRole()`), rate limiting, and CSV dataset exports. | `app/api/ingest/*`, `app/api/export/route.ts`, `app/api/operations/save/route.ts`, `app/api/health/route.ts`, `lib/{clean,ingest,machine-log,kpi,auth,db,env}.ts` |
| **4. Persistence & SQL Views** | 28 Postgres tables, 12 `security_invoker = true` KPI views, atomic `import_log_payload(jsonb)` RPC, row-level `audit_log_trigger()`, and `raw-logs` Storage. | `supabase/migrations/001_schema.sql` – `007_update_slab_factor_52.sql` |
| **5. Quality Assurance & CI** | Strict TypeScript, ESLint, Vitest unit suite, live SQL view assertions, Playwright E2E smoke tests, and secret-leak bundle scanning. | `tests/*.test.ts`, `scripts/test-sql-views.ts`, `e2e/smoke.spec.ts`, `.github/workflows/ci.yml` |

### Core Engineering Principles
1. **Zero Fake / Mock Data (`lib/kpi.ts`):** Every KPI card, chart, and table reads live Postgres tables or SQL views. Unknown or inapplicable values always render `"—"` via `fmt()`, never `0` or `NaN`.
2. **Single Source of Truth in SQL Views:** Domain formulas (slab area, wire consumption $m/m^2$, downtime gaps, energy intensity $kWh/m^2$, unit costs) live exclusively in PostgreSQL views—never duplicated in React components.
3. **Immutable Raw Files & Atomic Ingestion:** Uploaded CSVs are archived in private Supabase Storage (`raw-logs`) and ingested atomically via `public.import_log_payload(jsonb)`.
4. **Defense-in-Depth Security:** `createUserServerClient()` passes the user's JWT so Postgres RLS enforces row-level access; `createServiceRoleClient()` (`lib/db.ts`) is strictly server-only and gated behind explicit `requireRole()` checks.

---

## 4. Data & 3-Format ETL Pipeline (`/api/ingest`)

WireCut OS auto-detects and ingests **three distinct factory log formats** via `detectCsvKind()` (`lib/ingest.ts`), supporting multipart file uploads (`<= 25 MB`, `<= 200,000` lines) and direct CSV paste (`application/json`).

### 4.1 Supported Formats

| Format | Identifier | Source | Tables Populated | Key Parsing Rules |
| :--- | :--- | :--- | :--- | :--- |
| **1. Native Machine Log (`log.CSV`)** | `Cutting Number` header | PLC export from `MWS-01` | `operations`, `machine_jobs`, `operation_steps`, `telemetry`, `data_checks` | 3-block parser (`Block A` key-value header, `Block B` 12-slot step recipe, `Block C` 5-second 28-channel telemetry down-sampled to 60s mean buckets). Does **not** create `operation_stones` (stone identity is absent from PLC logs). Requires `cuttingDate` (`YYYY-MM-DD`). |
| **2. Flat Operations Log** | `Operation ID` + `Start Date` | Operator logbook / Excel export | `operations`, `operation_details`, `operation_wire`, `operation_stones`, `wires`, `stones`, `data_checks` | Handles multi-stone rows per operation, Arabic-Indic numerals (`٠-٩`), decimal commas (`272,5`), unit suffixes (`2500mm`, `12647.17m`, `21h`), Excel serial dates, and `cm` vs `mm` dimension conversion. |
| **3. Flat Steps Log** | `Operation ID` + `Steps` + `FeedPos` | Step-by-step recipe export | `operation_steps`, `data_checks` | Upserts multi-step feed position (`mm`), feed velocity (`mm/min`), line velocity (`m/s`), forward/back length (`m`), A1/A2 tension (`N`), and recorded time/line consumption. |

### 4.2 Normalization & Atomic Persistence (`lib/clean.ts` & `app/api/ingest/route.ts`)
- **Arabic-Indic Numerals:** `normalizeArabicDigits()` converts `٠-٩`, `٫` (decimal), and `٬` (thousands) to Latin digits.
- **Null Coercion & Unit Stripping:** `cleanText()` normalizes `"null"`, `"N/A"`, `"-"`, `"—"` to `null`; `cleanNumber()` strips trailing units (`mm`, `m/m2`, `m/s`, `h`, `s`) and resolves decimal commas (`272,5` -> `272.5`).
- **Canonical Identifiers:** `cleanWireSerial()` uppercases and strips spaces/dashes; `cleanStoneName()` maps factory aliases to canonical stone types.
- **Atomic RPC + Telemetry Chunking:** `public.import_log_payload(jsonb)` atomically upserts batch metadata, operations, details, steps, checks, and the first `500` telemetry buckets; remaining telemetry buckets are upserted in chunks of `500` (`onConflict: "operation_id,ts"`).

---

## 5. Database Schema, Migrations & 12 SQL KPI Views

### 5.1 Migrations History (`supabase/migrations/`)

| Migration | Purpose |
| :--- | :--- |
| `001_schema.sql` | Core tables (`settings`, `upload_batches`, `stones`, `wires`, `operations`, `operation_details`, `operation_wire`, `operation_stones`, `operation_steps`, `data_checks`), core KPI views, and canonical stone seed data. |
| `002_machine_logs.sql` | Native PLC tables (`machine_jobs`, `telemetry`) and views (`machine_health_kpis`, `plan_vs_actual`). |
| `003_production_erp_rls.sql` | `profiles` + `handle_new_user()` first-admin trigger, `audit_log` + `audit_log_trigger()`, ERP tables (`downtime_reasons`, `machine_alert_rules`, `inventory_*`, `roller_grooves`, `maintenance_tasks`, `work_orders`, `cost_inputs`, `customers`, `orders`, `order_lines`, `order_allocations`, `quality_records`), `import_log_payload(jsonb)` RPC, and `raw-logs` Storage RLS. |
| `004_advisor_hardening.sql` | Security hardening: revokes `PUBLIC`/`anon` execute on `SECURITY DEFINER` functions, sets `security_invoker = true` on all 12 views, adds FK indexes, splits write RLS policies by `INSERT`/`UPDATE`/`DELETE`. |
| `005_service_role_rpc_fix.sql` | Permits `auth.role() = 'service_role'` inside `import_log_payload(jsonb)` for server-verified ingestion and CLI seeding. |
| `006_machine_log_kpi_visibility.sql` | Adds fallback calculations in KPI views for native PLC logs (planned area, slices, duration). |
| `007_update_slab_factor_52.sql` | Updates authoritative `slab_factor` default from `53` to `52` (`L(m) × W(m) × H(m) × 52 = Area (m²)`) and aligns cm/mm parsing. |

### 5.2 Authoritative SQL KPI Views (12 Views, `security_invoker = true`)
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

## 6. Application Modules & API Endpoints

### 6.1 Dashboard Modules (19 Pages under `app/dashboard/`)

| Section | Route | Purpose |
| :--- | :--- | :--- |
| **Production** | `/dashboard` | Executive KPI summary, active saw cards, downtime chart, and operations table with date/machine/search filters. |
| | `/dashboard/operations` | Full operations registry, manual/auto-filled operation entry (`OperationDataForm.tsx`), and CSV export. |
| | `/dashboard/operations/[id]` | Single-cut deep dive: stone blocks, step-by-step recipe comparison chart, and interactive `TelemetryZoomChart.tsx` over 60s PLC channels. |
| | `/dashboard/live-jobs` | Active (`status = 'running'`) saw jobs and progress tracking. |
| | `/dashboard/wires` | Diamond wire spool lifecycle, first/second use tracking, and $m/m^2$ efficiency. |
| | `/dashboard/stones` | Stone catalog management (canonical names, hardness, density) and per-stone production analytics. |
| | `/dashboard/operators` | Operator shift performance and handoff metrics. |
| **Analytics** | `/dashboard/machine-health` | PLC telemetry health indicators and `machine_alert_rules` threshold management. |
| | `/dashboard/energy` | Power meter consumption, $kWh/m^2$ trends, and energy cost analysis. |
| | `/dashboard/downtime` | Inter-operation gap analysis and root-cause classification (`downtime_reasons`). |
| **Data & ETL** | `/dashboard/upload` | Multi-file drag-and-drop CSV upload, direct CSV paste, machine-log preview/auto-fill, and batch removal. |
| | `/dashboard/import-history` | Immutable batch log with raw CSV download and one-click re-import (`ReimportButton.tsx`). |
| | `/dashboard/data-quality` | Data quality score and interactive resolution workflow for `data_checks` anomalies. |
| **ERP** | `/dashboard/inventory` | Warehouse `inventory_locations`, `inventory_items` (wire spools, consumables), and `inventory_movements`. |
| | `/dashboard/maintenance` | Preventive/corrective `maintenance_tasks` and `roller_grooves` wear tracking. |
| | `/dashboard/costing` | `cost_inputs` configuration and per-operation unit economics (`operation_cost_kpis`). |
| | `/dashboard/orders` | `customers`, `orders`, `order_lines`, `order_allocations`, and `quality_records`. |
| **Admin** | `/dashboard/users` | User invitation/creation, role assignment (`admin`, `supervisor`, `operator`, `accountant`, `viewer`), and activation toggle. |
| | `/dashboard/audit-log` | Searchable immutable `audit_log` viewer with actor, role, table, and JSON diff inspection. |
| | `/dashboard/settings` | Global factory parameters (`slab_factor`, `telemetry_sampling_sec`, machine defaults). |

### 6.2 API Endpoints (`app/api/`)

| Endpoint | Method | Roles Allowed | Purpose |
| :--- | :--- | :--- | :--- |
| `/api/health` | `GET` | *(See Audit H2)* | Queries `settings` (`id = 1`) and returns DB latency (`ms`) and `healthy`/`degraded` status. |
| `/api/ingest` | `POST` | `admin`, `supervisor`, `operator` | Ingests `multipart/form-data` CSVs or `application/json` pasted CSVs; rate-limited to 20 req/min/actor. |
| `/api/ingest/preview` | `POST` | `admin`, `supervisor`, `operator` | Parses and previews a CSV without committing to the database (powers auto-fill form). |
| `/api/ingest/reimport` | `POST` | `admin`, `supervisor`, `operator` | Downloads archived CSV from `raw-logs` by `batchId` and re-runs `processSingleCsvText()`. |
| `/api/ingest/download` | `GET` | All authenticated roles | Streams original archived CSV from `raw-logs` by `batchId`. |
| `/api/ingest/delete` | `DELETE` | `admin`, `supervisor` | Deletes an `upload_batches` record, associated `operations`/`data_checks`, and storage object. |
| `/api/operations/save` | `POST` | `admin`, `supervisor`, `operator` | JSON API wrapper around `saveOperationDataAction()` (avoids Next.js Server Action payload limits). |
| `/api/export` | `GET` | All authenticated roles | Exports 11 datasets (`operations`, `wires`, `stones`, `operators`, `downtime`, `data_checks`, `inventory`, `work_orders`, `costing`, `orders`, `audit_log`) as CSV. |

---

## 7. Security, RBAC Matrix & Production Operations

### 7.1 Role-Based Access Control (5 Roles)

| Role | Read KPI Views & Tables | Upload / Re-Import CSV Logs | Resolve Data Checks & Edit Master Data | Costing, Customers & Orders | Users, Roles & Full Delete |
| :--- | :---: | :---: | :---: | :---: | :---: |
| **`viewer`** | ✅ | ❌ | ❌ | ❌ | ❌ |
| **`operator`** | ✅ | ✅ | Work Orders & Quality Log only | ❌ | ❌ |
| **`accountant`** | ✅ | ❌ | ❌ | ✅ | ❌ |
| **`supervisor`** | ✅ | ✅ | ✅ | ✅ | ❌ |
| **`admin`** | ✅ | ✅ | ✅ | ✅ | ✅ |

### 7.2 Storage, Security Headers & Recovery
- **Storage (`raw-logs`):** Private bucket (`public = false`, max `25 MB`, MIME `text/csv`, `text/plain`, `application/vnd.ms-excel`).
- **Security Headers (`next.config.ts`):** `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, `Strict-Transport-Security: max-age=63072000; includeSubDomains; preload`, `Permissions-Policy: camera=(), microphone=(), geolocation=()`, and strict `Content-Security-Policy` restricting `connect-src` to `'self'` and `*.supabase.co`.
- **Bundle Secret Guard:** CI (`.github/workflows/ci.yml`) scans `.next/static/` to guarantee `SUPABASE_SERVICE_ROLE_KEY` (`sb_secret_...`) is never bundled into client JavaScript.
- **Backups & Re-hydration:** Enable PITR / daily `pg_dump` in Supabase; analytical tables can also be reconstructed from `raw-logs` via `npm run seed:logs` or `/api/ingest/reimport`.

---

## 8. Senior Software Engineer System Audit (15+ Years Experience)

> **Baseline Verification (2026-11-16):** `npm run typecheck` **PASS** · `npm run lint` **PASS** · `npm test` **PASS** (5 files, 26/26 tests).

### 8.1 Executive Scorecard

| Dimension | Rating | Summary |
| :--- | :---: | :--- |
| **Domain Modeling & SQL Architecture** | **9.0 / 10** | All 12 KPI views live in Postgres with `security_invoker = true`, atomic `import_log_payload(jsonb)` RPC, and `audit_log_trigger()` on write tables. |
| **ETL & Data Hygiene** | **8.5 / 10** | Battle-tested real-world factory parsing (Arabic-Indic digits, decimal commas, unit suffixes, Excel dates, 3-block PLC logs, 60s down-sampling, allowlist header validation). |
| **Security & RBAC Posture** | **7.5 / 10** | Strong RLS foundation, strict CSP/HSTS headers, and explicit `requireRole()` checks. Minor gaps in `/api/health` middleware exemption, error status codes, and `Content-Disposition`. |
| **Operational & Production Readiness** | **7.0 / 10** | Good health endpoint, raw CSV archival, and re-import workflow; CI `working-directory` mismatch, in-memory rate limiting, and batch-delete/immutability conflict need attention. |
| **Test Coverage & Maintainability** | **7.5 / 10** | Strong unit coverage on pure ETL/KPI logic (`26/26` tests); E2E coverage is minimal (`smoke.spec.ts` covers login/redirect only) and API routes lack integration tests. |

### 8.2 Architectural Strengths
1. **SQL Views as Single Source of Truth:** Keeping `slab_factor = 52`, `downtime_gaps` (`LAG()`), and `operation_cost_kpis` in Postgres views eliminates formula drift across UI, exports, and reports.
2. **Defense-in-Depth (`security_invoker = true`):** Migration `004_advisor_hardening.sql` enforces caller RLS on all 12 views and revokes `PUBLIC`/`anon` execute on `SECURITY DEFINER` functions.
3. **Resilient Industrial ETL:** Isolating anomalies into `data_checks` rather than crashing batches, while normalizing Arabic-Indic numerals and European decimal commas, is textbook industrial data engineering.
4. **No-Fake-Data Contract:** Enforcing `"—"` for `null`/`undefined`/`NaN` prevents mistaking missing telemetry for `0 kWh` or `0 m/m²` on the factory floor.

### 8.3 Findings & Risk Register

| Severity | ID | Finding & Location | Impact & Recommendation |
| :---: | :--- | :--- | :--- |
| 🔴 **High** | **H1** | **CI `working-directory: maadi` mismatch** (`.github/workflows/ci.yml#L15`) | Repo root is already `maadi/`; GitHub Actions will fail on `npm ci` and cache lookup. **Fix:** Remove `working-directory: maadi` and use `package-lock.json`. |
| 🔴 **High** | **H2** | **`/api/health` blocked by auth middleware** (`middleware.ts#L41-L46`) | Unauthenticated uptime/load-balancer probes receive `307` redirect to `/login` instead of `200 OK`. **Fix:** Add `pathname === "/api/health"` to `isPublicPath`. |
| 🔴 **High** | **H3** | **Immutability vs. `DELETE /api/ingest/delete`** (`app/api/ingest/delete/route.ts#L25-L35`) | Deletes `raw-logs` storage objects and `operations` by `batch_id`, conflicting with immutability and risking cascade deletes on shared `operation_id`s. **Fix:** Use soft-archive (`voided` status) on `upload_batches`. |
| 🔴 **High** | **H4** | **`reimport` defaults `cuttingDate` to today** (`app/api/ingest/reimport/route.ts#L66`) | Re-importing a historical PLC `log.CSV` without `cuttingDate` shifts all timestamps to today. **Fix:** Infer default date from the existing operation's `started_at`. |
| 🟡 **Med** | **M1** | **In-memory rate limiter** (`app/api/ingest/route.ts#L18-L34`) | `Map<string, number[]>` is per-instance in serverless and never evicts stale keys. **Fix:** Use Redis/Supabase rate-limit store or prune stale entries. |
| 🟡 **Med** | **M2** | **Silent Storage upload failure** (`app/api/ingest/route.ts#L123-L132`) | Logs warning and continues, leaving dangling `storage_path` in `upload_batches`. **Fix:** Fail fast or set `storage_path = null` on upload error. |
| 🟡 **Med** | **M3** | **In-memory dashboard filtering** (`app/dashboard/page.tsx#L36-L88`) | Fetches full views then filters in Node. **Fix:** Push `machine_code`, `started_at`, and pagination into PostgREST queries as row count grows past ~1,000 ops. |
| 🟡 **Med** | **M4** | **Blanket HTTP `400` on auth errors** (`app/api/ingest/route.ts#L474-L479`) | `requireRole()` errors return `400` instead of `401`/`403`. **Fix:** Introduce typed `AuthError` (`401`) and `ForbiddenError` (`403`) in `lib/auth.ts`. |
| 🟡 **Med** | **M5** | **Next.js 16 `middleware.ts` deprecation & Node 20 warning** | `next build` warns to migrate `middleware.ts` -> `proxy.ts` and `@supabase/supabase-js` deprecates Node 20. **Fix:** Standardize on Node 22 LTS and migrate to `proxy.ts`. |
| 🟢 **Low** | **L1** | **Unsanitized `Content-Disposition` filename** (`app/api/ingest/download/route.ts#L43`) | Interpolates `batch.filename` without stripping quotes/CRLF. **Fix:** Sanitize or use RFC 5987 `filename*=UTF-8''...`. |
| 🟢 **Low** | **L2** | **Minimal E2E coverage** (`e2e/smoke.spec.ts`) | Only tests `/login` redirect. **Fix:** Add authenticated Playwright tests for CSV upload, operation save, and RBAC routes. |

### 8.4 Prioritized Remediation Roadmap
1. **Phase 1 (Immediate — 1 hr):** Fix `.github/workflows/ci.yml` `working-directory`, exempt `/api/health` in `middleware.ts`, and sanitize `Content-Disposition` in `/api/ingest/download`.
2. **Phase 2 (Short-Term — 1 day):** Fix `reimport` `cuttingDate` fallback, prevent dangling `storage_path` on upload error, add `401`/`403` typed errors in `lib/auth.ts`, and convert batch delete to soft-archive.
3. **Phase 3 (Medium-Term — 1 sprint):** Push dashboard filters/pagination to Postgres queries, add authenticated Playwright E2E tests, and migrate `middleware.ts` to `proxy.ts` on Node 22.

---

## 9. Quick Start & Verification Suite

### Prerequisites & Environment
- **Node.js 22 LTS** recommended (Node.js 20+ supported) & **Supabase** project (`PostgreSQL 15+`, Auth, Storage)
- Copy `.env.example` to `.env.local` (never commit `.env.local`):

```ini
NEXT_PUBLIC_SUPABASE_URL=https://<project-ref>.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=sb_publishable_...
SUPABASE_SERVICE_ROLE_KEY=sb_secret_...
```

### Install & Run
```bash
npm install
npm run dev
```
Open [http://localhost:3000](http://localhost:3000). If no users exist yet in `public.profiles`, `/login` displays the **First Admin Bootstrap** form.

### Verification Commands
```bash
npm run typecheck   # Strict TypeScript check (tsc --noEmit)
npm run lint        # ESLint check
npm test            # Vitest unit tests (clean, ingest, machine-log, kpi, env — 26 tests)
npm run test:sql    # Live Supabase SQL KPI view assertions
npm run test:e2e    # Playwright E2E smoke tests
npm run build       # Production build
```

---

<p align="center">
  <sub>Additional standalone references: <a href="./docs/SYSTEM_ARCHITECTURE.md">System Architecture</a> · <a href="./docs/SENIOR_ENGINEER_AUDIT.md">Senior Engineer Audit</a> · <a href="./PRODUCTION.md">Production Runbook</a></sub>
</p>
