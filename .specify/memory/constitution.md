# WireCut OS — Project Constitution

> **System:** WireCut OS (Marbelila / Maadi Marble Multi-Wire Diamond Saw MES, Telemetry Historian & Production ERP)
> **Primary Machine:** `MWS-01` (multi-saw capable via `public.machines`)
> **Stack:** Next.js 16.4.6 (App Router, React 19.3, TypeScript strict) · Supabase (PostgreSQL 15+, Auth, Storage, RLS) · Tailwind CSS 4 · Recharts 3 · Vercel AI SDK 6 · Vitest 4 · Playwright

---

## 1. Non-Negotiable Engineering Invariants

1. **Zero Fake / Mock Data (`lib/kpi.ts` Hard Rule 1):**
   - Never fabricate metrics or render `0` / `NaN` for missing values.
   - Always format numeric KPIs through `fmt()` / `fmtInt()` in `lib/kpi.ts`, which returns `"—"` for `null`, `undefined`, or non-finite values.
2. **SQL-First Business Formulas:**
   - Authoritative formulas (slab area, wire consumption `m/m²`, energy intensity `kWh/m²`, downtime gaps, plan-vs-actual, unit costs) live in **PostgreSQL views** (`supabase/migrations/`), not duplicated in React components.
   - Every SQL view **MUST** execute with `security_invoker = true` so RLS is enforced for the calling user.
3. **Authoritative Slab Area Formula (`007_update_slab_factor_52.sql`):**
   - $\text{Area (m}^2\text{)} = L\text{ (m)} \times W\text{ (m)} \times H\text{ (m)} \times 52$ (default `slab_factor = 52`, configurable in `settings` and synced via `trg_sync_slab_factor`).
   - Block dimensions are stored in `cm` and converted cleanly when ingested from `mm` or `cm`.
4. **Defense-in-Depth Auth & Service-Role Isolation:**
   - `middleware.ts` gates all non-public routes using `supabase.auth.getUser()`.
   - Server Components and user-scoped actions **MUST** use `createUserServerClient()` (`lib/supabase/server.ts`) so the user's JWT enforces Postgres RLS.
   - `createServiceRoleClient()` (`lib/db.ts`) is **strictly server-only** and **MUST** only be called after an explicit `requireRole([...])` check (`lib/auth.ts`) or verified machine-ingest token (`WIRECUT_LIVE_INGEST_KEY` for `/api/telemetry/live`).
   - Never expose `SUPABASE_SERVICE_ROLE_KEY` or `getServerEnv()` (`lib/env.ts`) to client components or `NEXT_PUBLIC_*` variables.
5. **Immutable Raw Log Archive:**
   - Every uploaded CSV is archived in private Supabase Storage bucket `raw-logs` (`<= 25 MB`) before DB ingestion. Original raw files are never overwritten or deleted on re-import.
6. **Precomputed Telemetry Summaries (`015_telemetry_summary.sql`):**
   - Dashboard and downtime pages **MUST** read from `operation_telemetry_summary` rather than scanning raw 60s `telemetry` rows on every request.
7. **Offline Sync Idempotency (`022_offline_sync_idempotency.sql`):**
   - Shop-floor offline mutations (`operator_shift`, `downtime_reason`, `groove_cut_row`) sent to `/api/offline-sync` **MUST** include a `client_id` recorded in `offline_sync_receipts` so retries never duplicate rows.
8. **Bilingual EN / AR & RTL Support:**
   - UI strings belong in `lib/i18n/dictionaries/*` (`en` and `ar`). Layouts and print reports (`BilingualReportLayout.tsx`) must support both LTR and RTL.
9. **Next.js 16 Compatibility:**
   - Check `node_modules/next/dist/docs/` before using unfamiliar Next.js APIs; keep the `<!-- BEGIN:nextjs-agent-rules -->` block in `AGENTS.md`.
   - Production build uses Webpack (`next build --webpack`) per `package.json`.

---

## 2. Role-Based Access Control (`lib/auth.ts`)

Roles: `"admin" | "supervisor" | "operator" | "accountant" | "viewer"`

| Capability | `viewer` | `operator` | `accountant` | `supervisor` | `admin` |
| :--- | :---: | :---: | :---: | :---: | :---: |
| Read KPI views & dashboards | Yes | Yes | Yes | Yes | Yes |
| Upload / re-import CSV logs | No | Yes | No | Yes | Yes |
| Operator shift log, groove sheet, work orders, quality | No | Yes | No | Yes | Yes |
| Master data (`stones`, `wires`, `inventory`, `maintenance`, `data_checks`, `lean`) | No | No | No | Yes | Yes |
| Costing, customers, orders, allocations | No | No | Yes | Yes | Yes |
| AI Data Agent (`/dashboard/ai-agent`) | No | No | No | Yes | Yes |
| User/role management, factory settings, delete batches | No | No | No | No | Yes |

---

## 3. Mandatory Verification Gates

Run from `d:\maddi marbl\maadi`:

```bash
npm run typecheck   # tsc --noEmit (TypeScript strict)
npm run lint        # eslint
npm test            # vitest run tests (unit & API tests)
npm run build       # next build --webpack
```

Optional / integration checks:
- `npm run test:sql` — verifies SQL KPI views against live Supabase
- `npm run test:e2e` — Playwright smoke & PWA offline tests (`e2e/`)
