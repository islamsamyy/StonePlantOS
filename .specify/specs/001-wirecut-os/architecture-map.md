# WireCut OS — Fast-Lookup Architecture & File Map

Use this index to jump straight to the right file without broad directory scans. All paths are relative to `d:\maddi marbl\maadi\`.

---

## 1. Entrypoints, Auth & Config

| File | Purpose |
| :--- | :--- |
| `middleware.ts` | Supabase SSR session gate (`getUser()`), redirects unauthenticated traffic to `/login` (public: `/login`, `/auth`, `/offline`, `/api/health`, `/manifest.webmanifest`, `/sw.js`, `/icons`, `/fonts`, `/stitch`). |
| `next.config.ts` | CSP, HSTS, `X-Frame-Options: DENY`, `nosniff`, 25 MB server action limit, SW headers, legacy route redirects. |
| `lib/env.ts` | Zod-validated `getPublicEnv()` and server-only `getServerEnv()`. |
| `lib/auth.ts` | `getCurrentProfile()`, `requireRole(allowedRoles)`, `AuthError`, `ForbiddenError`. |
| `lib/db.ts` | `createServiceRoleClient()` (server-only, gated by `requireRole`). |
| `lib/supabase/server.ts` | `createUserServerClient()` (RLS-enforced via user JWT). |
| `lib/supabase/client.ts` | Browser Supabase client. |
| `lib/database.types.ts` | Generated Supabase TypeScript types. |

---

## 2. API Route Handlers (`app/api/`)

| Route | Purpose |
| :--- | :--- |
| `app/api/health/route.ts` | Public health check endpoint. |
| `app/api/ingest/route.ts` | Multipart/JSON CSV ingestion (`raw-logs` upload + ETL + `import_log_payload` + telemetry chunking). |
| `app/api/ingest/preview/route.ts` | Dry-run parse & preview before saving. |
| `app/api/ingest/upload-url/route.ts` | Signed upload URL generation for large files. |
| `app/api/ingest/reimport/route.ts` | Re-runs ETL from stored `raw-logs` batch. |
| `app/api/ingest/download/route.ts` | Downloads archived raw CSV for a `batchId`. |
| `app/api/ingest/delete/route.ts` | Admin-only batch deletion. |
| `app/api/operations/save/route.ts` | Manual / auto-filled operation save endpoint. |
| `app/api/export/route.ts` | CSV dataset export (`operations`, `audit_log`, etc.). |
| `app/api/telemetry/live/route.ts` | Edge agent live telemetry ingestion (`WIRECUT_LIVE_INGEST_KEY`) + Wire Break Guard evaluation. |
| `app/api/offline-sync/route.ts` | Idempotent shop-floor offline mutation sync (`offline_sync_receipts`). |
| `app/api/settings/logo/route.ts` | Brand logo upload/management (`brand-assets`). |
| `app/api/ai-agent/chat/route.ts` | Manager-only AI Data Agent streaming/response endpoint. |
| `app/api/ai-agent/conversations/route.ts` | List/create AI conversations. |
| `app/api/ai-agent/conversations/[id]/route.ts` | Get/delete specific AI conversation. |
| `app/api/ai-agent/memory/route.ts` | List/create long-term factory memory notes. |
| `app/api/ai-agent/memory/[id]/route.ts` | Update/delete specific memory note. |

---

## 3. Dashboard Modules (`app/dashboard/`)

- **Production:**
  - `/dashboard` (`page.tsx`) — Executive KPI summary, active saw cards, downtime chart, operations table
  - `/dashboard/operations` & `/dashboard/operations/[id]` — Operations registry, manual entry, 60s telemetry zoom
  - `/dashboard/live-jobs` — Running saw jobs
  - `/dashboard/operator-log` & `/dashboard/operators` — 12h shift handovers & operator directory
  - `/dashboard/wires` — Diamond wire spool lifecycle (`First use` / `Second use`)
  - `/dashboard/stones` — Stone catalog & per-stone KPIs
  - `/dashboard/grooves` & `/dashboard/groove-sheet` — Serialized roller drums (`DX3623J.50.5-22`), groove sets, QC & shop-floor sheet
- **Analytics & Guard:**
  - `/dashboard/machine-health` — PLC telemetry health & `machine_alert_rules`
  - `/dashboard/wire-guard` — Real-time Wire Break Guard early-warning monitor
  - `/dashboard/energy` — Power meter & `kWh/m²` analytics
  - `/dashboard/downtime` — Inter-operation gaps, in-operation stops, reason classification
  - `/dashboard/intelligence` — Plant intelligence overview
  - `/dashboard/kpi-scorecard` — SPC & KPI scorecard
  - `/dashboard/benchmarking` — Cross-period / stone / wire benchmarking & forecasts
  - `/dashboard/optimization` — Operations Research (OR) scheduler, yield, reliability, quote
  - `/dashboard/lean` — Andon calls, SMED changeovers, Kaizen actions, 5S audits
  - `/dashboard/wallboard` — TV executive wallboard & live Andon escalation view
  - `/dashboard/reports` — Bilingual printable reports center
  - `/dashboard/ai-agent` — AI Data Analyst & memory drawer
- **ERP & Yard:**
  - `/dashboard/block-yard` — Raw marble blocks (`raw_blocks`) & finished `slab_bundles`
  - `/dashboard/inventory` — Warehouse locations, consumables, movements
  - `/dashboard/maintenance` — Preventive/corrective tasks & work orders
  - `/dashboard/costing` — Cost inputs & `operation_cost_kpis`
  - `/dashboard/orders` — Customers, orders, lines, allocations, quality records
- **Data & Admin:**
  - `/dashboard/upload`, `/dashboard/import-history`, `/dashboard/data-quality`
  - `/dashboard/users`, `/dashboard/audit-log`, `/dashboard/settings`

---

## 4. Core Libraries (`lib/`)

- **ETL & Telemetry:** `lib/clean.ts`, `lib/ingest.ts`, `lib/machine-log.ts`, `lib/xlsx-reader.ts`, `lib/telemetry-summary.ts`, `lib/live-telemetry-ingest.ts`
- **KPIs & Domain Math:** `lib/kpi.ts` (`fmt()`, `fmtInt()`), `lib/advanced-kpis.ts`, `lib/kpi-scorecard.ts`, `lib/cutting-direction.ts`, `lib/wire-life.ts`, `lib/wire-metrics.ts`, `lib/wire-break-guard.ts`, `lib/groove-sheet.ts`, `lib/operation-stops.ts`, `lib/operator-shifts.ts`, `lib/maintenance-engine.ts`, `lib/lean.ts`
- **Platform & Alerts:** `lib/platform-config.ts`, `lib/platform-config-server.ts`, `lib/alert-center.ts`, `lib/alert-center-server.ts`, `lib/audit-diff.ts`, `lib/filters.ts`, `lib/offline-queue.ts`, `lib/utils.ts`
- **Analytics (`lib/analytics/`):** `benchmarking.ts`, `forecasts.ts`, `groove-intelligence.ts`, `pareto.ts`, `plant-intelligence.ts`, `predictive-maintenance.ts`, `stone-matrix.ts`, `targets.ts`, `trends.ts`, `wire-break-calibration.ts`
- **Operations Research (`lib/or/`):** `scheduler.ts`, `yield.ts`, `reliability-inventory.ts`, `allocation-quote.ts`
- **AI Agent (`lib/ai-agent/`):** `engine.ts`, `provider.ts`, `tools.ts`, `deterministic.ts`, `types.ts`
- **i18n (`lib/i18n/`):** `index.ts`, `server.ts`, `types.ts`, `dictionaries/{ai-agent,alerts,common,dashboard,login,nav}.ts`
- **Reports (`lib/reports/`):** `registry.ts`, `queries.ts`
- **UI Primitives:** `components/ui/{badge,button,card,input,separator,tabs,tooltip}.tsx`, `app/components/*`, `app/dashboard/components/*`

---

## 5. Tests & Scripts

- **Unit & API Tests (`tests/`):** 34 Vitest suites (`tests/*.test.ts`) covering `clean`, `ingest`, `machine-log`, `kpi`, `advanced-kpis`, `wire-metrics`, `wire-break-guard`, `wire-break-calibration`, `wire-stability-ingest`, `groove-sheet`, `groove-intelligence`, `operation-stops`, `operator-shifts`, `lean`, `or-and-scorecard`, `plant-intelligence`, `offline-queue`, `offline-sync-api`, `live-telemetry-api`, `ai-agent-*`, `i18n`, `env`, `platform-config`, `phase2-erp`, `phase3-perf`, etc.
- **E2E (`e2e/`):** `e2e/smoke.spec.ts`, `e2e/pwa-offline.spec.ts`
- **Operational Scripts (`scripts/`):** `apply-migrations.ts`, `seed-real-logs.ts`, `backfill-telemetry-summary.ts`, `backfill-wire-stability.ts`, `live-telemetry-agent.mjs`, `test-sql-views.ts`, `create-admin.ts`, `verify-login.ts`
