# WireCut OS — Marble Multi-Wire Saw ERP & Analytics System

Production ERP, PLC telemetry ingestion, and unit economics platform built with **Next.js 16 (App Router, TypeScript strict)** and **Supabase (Postgres 15+, RLS, Auth, Storage)**.

Designed for **Marbelila** multi-wire diamond saw operations (`MWS-01`).

---

## 1. Architecture & Core Principles

1. **Zero Fake / Mock Data**: Every KPI card, chart, table, and status badge reads live rows from Supabase Postgres tables and SQL views (`operation_kpis`, `wire_kpis`, `stone_kpis`, `operator_kpis`, `daily_kpis`, `downtime_gaps`, `machine_health_kpis`, `plan_vs_actual`, `data_quality_score`, `operation_steps_calc`, `operation_cost_kpis`, `roller_groove_kpis`). Unknown or inapplicable numbers always display `"—"`, never `0` or `NaN`.
2. **All KPI Formulas Live in SQL Views**: Components and pages never re-implement domain formulas. All step calculations, slab area formulas, downtime gaps, wire consumption rates, and cost allocations are computed in Postgres views (`supabase/migrations/001_schema.sql` through `005_service_role_rpc_fix.sql`).
3. **Immutable Raw Files & Atomic Ingestion**: Every uploaded CSV is archived in the private Supabase Storage bucket `raw-logs` (`upload_batches.storage_path`) and ingested atomically via the Postgres RPC `public.import_log_payload(jsonb)`. Stored batches can be re-parsed and re-imported at any time from `/dashboard/import-history`.
4. **Role-Based Row Level Security (RLS) & Audit Trail**:
   - Roles (`profiles.role`): `admin`, `supervisor`, `operator`, `accountant`, `viewer`.
   - Every table enforces strict RLS policies per role, and all writes are recorded by `public.audit_log_trigger()` into `public.audit_log`.

---

## 2. Quick Start (Local Development)

### Prerequisites
- Node.js 20+ (Node.js 22 recommended)
- Supabase project (connected to `grmxwrrdlsgwbonskiyf`)

### Environment Setup
Copy `.env.example` to `.env.local` and fill in your credentials (never commit `.env.local`):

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
Open [http://localhost:3000](http://localhost:3000). If no users exist yet in `public.profiles`, `/login` displays the **First Admin Bootstrap** form so you can create your initial administrator account immediately.

---

## 3. Supported CSV Formats (`/api/ingest` & `/dashboard/upload`)

WireCut OS auto-detects and ingests all three factory log formats:
1. **Native Machine Log (`log.CSV`)**:
   - 3-block CSV exported directly by the PLC (`Block A` header key-values, `Block B` 12-slot cutting recipe, `Block C` 5-second 28-channel telemetry).
   - Requires a `cuttingDate` (`YYYY-MM-DD`, since the PLC file only stores time-of-day) and optional `operationId` (defaults to `max(id) + 1`).
   - Down-samples 5-second telemetry into 60-second mean buckets (`telemetry` table) and populates `machine_jobs` and `operation_steps`. Does **not** create `operation_stones` rows (stone identity is not in the PLC log).
2. **Flat Operations Log (`sample-operations-log.csv`)**:
   - Operator logbook rows (`Operation ID`, start/end dates & times, wire serial, groove set, A1/A2 spool lengths, power meter reading, total loops, stone name, block number, dimensions, slab count).
3. **Flat Steps Log (`sample-steps-log.csv`)**:
   - Multi-step feed & wire speed recipes (`Operation ID`, `Steps`, `FeedPos`, `FeedVelocity`, `LineVelociy`, `ForLength`, `BackLength`, `A1/A2 Tension`, `CostTime`, `CostLine`, `AverageLineConsumption`).

---

## 4. Verification & Test Suite

```bash
# 1. Strict TypeScript check
npm run typecheck

# 2. ESLint check
npm run lint

# 3. Unit tests (clean.ts, ingest.ts, machine-log.ts against /samples)
npm test

# 4. Live Supabase SQL KPI View assertions (110 completed ops + #111 running, 172 stone rows, 469+10 steps)
npm run test:sql

# 5. Production build
npm run build
```

See [PRODUCTION.md](./PRODUCTION.md) for deployment, database migrations, RLS matrix, backup procedures, and operational runbooks.
