# WireCut OS — Marble Multi-Wire Saw ERP & Analytics System

Production **Manufacturing Execution System (MES)**, **PLC Telemetry Historian**, and **Unit-Economics ERP** built for **Marbelila / Maadi Marble** multi-wire diamond saw operations (`MWS-01`).

Built with **Next.js 16 (App Router, React 19, TypeScript strict)** and **Supabase (PostgreSQL 15+, Row Level Security, Auth, Storage)**.

---

## Documentation Index

| Document | Description |
| :--- | :--- |
| [**System Architecture & Technical Specification**](./docs/SYSTEM_ARCHITECTURE.md) | Deep-dive into business utility, 3-format CSV/PLC ingestion pipeline, 28-table schema, 12 SQL KPI views, 19 UI modules, API endpoints, and RBAC matrix. |
| [**Senior Software Engineer System Audit**](./docs/SENIOR_ENGINEER_AUDIT.md) | Principal-level (15+ yrs) engineering audit covering architectural strengths, security & data-integrity findings, scalability review, and prioritized remediation roadmap. |
| [**Production Operations & Security Runbook**](./PRODUCTION.md) | Deployment checklist, environment variables, database migrations, RLS matrix, Storage policies, security headers, and backup/recovery procedures. |

---

## Why WireCut OS Is Useful (Operational & Financial Value)

Multi-wire diamond saw factories process high-value raw marble blocks where thin margins depend on wire wear, machine uptime, and cutting recipe accuracy. WireCut OS turns raw PLC exports and operator logbooks into actionable operational intelligence:

- **Real-Time & Historical PLC Telemetry:** Parses native 3-block `log.CSV` files (28 sensor channels sampled every 5s, down-sampled to 60s buckets) with interactive zoom charts (`/dashboard/operations/[id]`).
- **Diamond Wire & Roller Groove Lifecycle:** Tracks wire consumption ($m / m^2$) across `First use` and `Second use` spools and monitors wear across roller groove sets `1..6` (`wire_kpis`, `roller_groove_kpis`).
- **Plan-vs-Actual Variance:** Joins PLC planned cutting time, max slices, and planned wire cost (`machine_jobs`) against actual execution (`plan_vs_actual`) to surface loop mismatches and feed anomalies.
- **Automated Downtime & Utilization:** Computes inter-operation idle gaps via SQL window functions (`downtime_gaps`) and links root-cause tags (`downtime_reasons`).
- **True Unit Economics ($\$/m^2$ & $\$/\text{slab}$):** Combines `cost_inputs` (wire, electricity kWh, labor, overhead) with authoritative slab area ($L \times W \times H \times 52$) in `operation_cost_kpis`, feeding customer `orders` and `order_allocations`.
- **Zero-Trust Auditability:** Archives every raw CSV in private Supabase Storage (`raw-logs`), scores data hygiene (`data_quality_score`), and logs every database mutation in `audit_log`.

---

## Architecture Overview

```mermaid
flowchart LR
    PLC["PLC log.CSV / Operator Logs"] --> Ingest["/api/ingest (TypeScript ETL)"]
    Ingest --> Storage["Supabase Storage (raw-logs)"]
    Ingest --> RPC["import_log_payload(jsonb)"]
    RPC --> DB["28 Postgres Tables + audit_log_trigger()"]
    DB --> Views["12 SQL KPI Views (security_invoker=true)"]
    Views --> UI["Next.js 16 App Router (19 Dashboard Modules)"]
```

### Core Engineering Principles
1. **Zero Fake / Mock Data:** Every KPI card, chart, and table reads live Postgres rows and SQL views. Unknown or inapplicable values always render `"—"` via `fmt()`, never `0` or `NaN`.
2. **All KPI Formulas Live in SQL Views:** Domain math lives exclusively in PostgreSQL views (`supabase/migrations/001_schema.sql` through `007_update_slab_factor_52.sql`), eliminating frontend/backend formula drift.
3. **Immutable Raw Files & Atomic Ingestion:** Uploaded CSVs are archived in `raw-logs` (`upload_batches.storage_path`) and ingested atomically via `public.import_log_payload(jsonb)`.
4. **Role-Based Row Level Security (RLS):** 5 roles (`admin`, `supervisor`, `operator`, `accountant`, `viewer`) enforced at both route/action boundaries (`requireRole()`) and Postgres RLS.

---

## Dashboard Modules (19 Pages)

- **Production:** `/dashboard` (Executive KPIs), `/dashboard/operations` & `/dashboard/operations/[id]` (Cut Tracking & Telemetry Zoom), `/dashboard/live-jobs`, `/dashboard/wires`, `/dashboard/stones`, `/dashboard/operators`
- **Analytics:** `/dashboard/machine-health`, `/dashboard/energy`, `/dashboard/downtime`
- **Data & ETL:** `/dashboard/upload` (Multi-file + CSV Paste + Auto-fill Preview), `/dashboard/import-history` (Download & Re-import), `/dashboard/data-quality`
- **ERP:** `/dashboard/inventory`, `/dashboard/maintenance`, `/dashboard/costing`, `/dashboard/orders`
- **Admin:** `/dashboard/users`, `/dashboard/audit-log`, `/dashboard/settings`

---

## Quick Start (Local Development)

### Prerequisites
- Node.js 22 LTS recommended (Node.js 20+ supported)
- Supabase project (`PostgreSQL 15+`, Auth, Storage)

### Environment Setup
Copy `.env.example` to `.env.local` (never commit `.env.local`):

```bash
cp .env.example .env.local
```

Required variables in `.env.local`:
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

---

## Verification & Test Suite

```bash
# 1. Strict TypeScript check
npm run typecheck

# 2. ESLint check
npm run lint

# 3. Unit tests (clean.ts, ingest.ts, machine-log.ts, kpi.ts, env.ts — 26 tests)
npm test

# 4. Live Supabase SQL KPI View assertions
npm run test:sql

# 5. Playwright E2E smoke tests
npm run test:e2e

# 6. Production build
npm run build
```
