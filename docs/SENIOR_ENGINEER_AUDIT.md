# WireCut OS — Senior Software Engineer System Audit

> **Auditor Perspective:** Principal / Staff Software Engineer (15+ years experience in industrial telemetry, distributed data pipelines, PostgreSQL/RLS, and production Next.js architectures)
> **Scope:** Full-stack audit of `maadi` (WireCut OS) — architecture, ETL ingestion, database & SQL views, security/RBAC, API surface, CI/CD, and operational readiness.
> **Baseline Verification (2026-11-16):**
> - `npm run typecheck` (`tsc --noEmit`): **PASS**
> - `npm run lint` (`eslint`): **PASS**
> - `npm test` (`vitest run tests`): **PASS** (5 files, 26/26 tests)

---

## 1. Executive Scorecard

| Dimension | Rating | Summary |
| :--- | :---: | :--- |
| **Domain Modeling & SQL Architecture** | **9.0 / 10** | Exceptional discipline: all 12 KPI views live in Postgres with `security_invoker = true`, atomic `import_log_payload(jsonb)` RPC, and `audit_log_trigger()` on write tables. |
| **ETL & Data Hygiene** | **8.5 / 10** | Battle-tested real-world factory parsing (Arabic-Indic digits, decimal commas, unit suffixes, Excel dates, 3-block PLC logs, 60s telemetry down-sampling, allowlist header validation). |
| **Security & RBAC Posture** | **7.5 / 10** | Strong RLS foundation, strict CSP/HSTS headers, and explicit `requireRole()` checks. Minor gaps in `/api/health` middleware exemption, error status codes, and `Content-Disposition` sanitization. |
| **Operational & Production Readiness** | **7.0 / 10** | Good health endpoint, raw CSV archival, and re-import workflow, but CI `working-directory` misconfiguration, in-memory rate limiting, and batch-delete/immutability conflict need attention. |
| **Test Coverage & Maintainability** | **7.5 / 10** | Strong unit coverage on pure ETL/KPI logic (`26/26` tests), but E2E coverage is minimal (`smoke.spec.ts` covers login/redirect only) and API routes lack integration tests. |

**Overall Verdict:** **Production-capable core with high engineering discipline**, especially in data integrity and SQL-first design. Addressing the **High** and **Medium** findings below will harden it for unattended multi-shift factory operations and serverless horizontal scaling.

---

## 2. Architectural Strengths (What Was Done Right)

1. **SQL Views as the Single Source of Truth:**
   Keeping all domain math (`slab_factor = 52`, wire consumption $m/m^2$, `downtime_gaps` via `LAG()`, `operation_cost_kpis`) inside PostgreSQL views (`supabase/migrations/001_schema.sql` – `007_update_slab_factor_52.sql`) eliminates formula drift between dashboards, CSV exports, and reports.
2. **Defense-in-Depth with `security_invoker = true`:**
   Migration `004_advisor_hardening.sql` explicitly sets `security_invoker = true` on all 12 KPI views and revokes `PUBLIC`/`anon` execution on `SECURITY DEFINER` functions. Server Components (`app/dashboard/page.tsx`) use `createUserServerClient()` so Postgres enforces RLS on every dashboard read.
3. **Resilient Real-World Factory ETL (`lib/clean.ts`, `lib/ingest.ts`, `lib/machine-log.ts`):**
   Industrial CSVs are notoriously messy. Handling Arabic-Indic numerals (`٠-٩`), decimal commas (`272,5`), trailing units (`2500mm`), Excel serial dates, and 5-second 28-channel PLC telemetry down-sampled to 60-second buckets—while isolating anomalies into `data_checks` rather than crashing the batch—is textbook industrial data engineering.
4. **No-Fake-Data Contract (`lib/kpi.ts`):**
   Enforcing `"—"` for `null`/`undefined`/`NaN` via `fmt()` prevents dangerous misinterpretations on the factory floor (e.g., mistaking missing telemetry for `0 kWh` or `0 m/m²`).
5. **Service-Role Secret Isolation & CI Guard:**
   `lib/db.ts` isolates `SUPABASE_SERVICE_ROLE_KEY` to server-only execution, and `.github/workflows/ci.yml` actively scans `.next/static/` for `sb_secret_` leaks on every build.

---

## 3. Audit Findings & Risk Register

### 🔴 High Priority

#### H1. CI Workflow `working-directory: maadi` Path Mismatch
- **Where:** `.github/workflows/ci.yml#L15`
- **Observation:** The GitHub repository (`islamsamyy/wirecut-`) has `.git/` and `.github/` at the root of `maadi/`. However, `ci.yml` sets `defaults.run.working-directory: maadi` and `cache-dependency-path: maadi/package-lock.json`.
- **Impact:** On GitHub Actions runners, the repository checks out at `$GITHUB_WORKSPACE`, where `package.json` is at `./package.json`, not `./maadi/package.json`. CI jobs will fail immediately on `actions/setup-node` cache lookup and `npm ci`.
- **Recommendation:** Remove `working-directory: maadi` and change `cache-dependency-path` to `package-lock.json`.

#### H2. `/api/health` Is Blocked by Auth Middleware
- **Where:** `middleware.ts#L41-L46`, `app/api/health/route.ts`
- **Observation:** `middleware.ts` redirects any unauthenticated request not matching `isPublicPath` to `/login`. `/api/health` is **not** in `isPublicPath`.
- **Impact:** External uptime monitors, Docker `HEALTHCHECK`, or load balancer probes hitting `GET /api/health` without a session cookie receive a `307 Redirect` to `/login` instead of `200 OK` JSON.
- **Recommendation:** Add `pathname === "/api/health"` to `isPublicPath` in `middleware.ts` (and ensure `/api/health` does not expose sensitive error internals in production).

#### H3. Immutability Policy vs. `DELETE /api/ingest/delete`
- **Where:** `app/api/ingest/delete/route.ts#L25-L35`, `PRODUCTION.md#L56`
- **Observation:** `PRODUCTION.md` states *"Original files are never deleted or overwritten"*. However, `DELETE /api/ingest/delete` permanently removes the object from `raw-logs` Storage and deletes `operations` matching `batch_id`. Additionally, if a later batch upserted an existing `operation_id`, deleting the batch can cascade-delete shared operation data (`telemetry`, `operation_steps`, `operation_stones`).
- **Impact:** Violates raw-log immutability guarantees and risks accidental data loss on re-imported operations.
- **Recommendation:** Replace hard delete with a **soft-archive / voided** status on `upload_batches` (retaining `raw-logs` files), or restrict hard deletes strictly to `admin` with a pre-flight check verifying no shared `operation_id` dependencies.

#### H4. `reimport` Defaults `cuttingDate` to Today for Native PLC Logs
- **Where:** `app/api/ingest/reimport/route.ts#L66`
- **Observation:** When re-importing a `machine_log` without an explicit `cuttingDate` in the request body, line 66 falls back to `new Date().toISOString().slice(0, 10)` (today's date).
- **Impact:** Re-importing a historical PLC `log.CSV` without manually specifying its original date will shift all timestamps (`started_at`, `ended_at`, `telemetry.ts`) to today's date, corrupting historical timelines and `daily_kpis`.
- **Recommendation:** Persist `cutting_date` (or infer from the existing operation's `started_at` linked to `batchId`) as the default fallback during re-import.

---

### 🟡 Medium Priority

#### M1. In-Memory Rate Limiter in `/api/ingest` Is Non-Distributed
- **Where:** `app/api/ingest/route.ts#L18-L34`
- **Observation:** `rateLimitBuckets` uses an in-memory `Map<string, number[]>` with no key eviction.
- **Impact:** In serverless deployments (e.g., Vercel Functions), each cold instance has an isolated `Map`, making the 20 req/min limit ineffective across concurrent instances; in long-running Node servers, keys are never pruned.
- **Recommendation:** Move rate limiting to Upstash Redis / Supabase rate-limit table or edge middleware if deployed multi-instance, and add stale-key pruning for single-node deployments.

#### M2. Silent Storage Upload Failure Before DB Ingestion
- **Where:** `app/api/ingest/route.ts#L123-L132`
- **Observation:** If `adminDb.storage.from("raw-logs").upload(...)` returns an error, it only logs `console.error` and proceeds to store `storagePath` in `upload_batches`.
- **Impact:** Creates a dangling `storage_path` reference in `upload_batches` where `/api/ingest/download` and `/api/ingest/reimport` will later fail with `404`.
- **Recommendation:** Either fail fast if storage archival fails, or set `storage_path = null` and surface a warning in `FileIngestReport`.

#### M3. Dashboard Filtering & Aggregation Happens in Node Memory After Full Table Fetch
- **Where:** `app/dashboard/page.tsx#L36-L88`
- **Observation:** `DashboardPage` fetches all rows from `operation_kpis`, `wire_kpis`, `daily_kpis`, `downtime_gaps`, and `plan_vs_actual`, then filters by `machine`, `range`, and `q` in JavaScript.
- **Impact:** Fast and clean at current scale (~110–1,000 operations), but will degrade TTFB and memory footprint as operations grow to 10,000+ rows.
- **Recommendation:** Push `machine_code`, `started_at >= cutoffDate`, and `limit/offset` pagination into the Supabase PostgREST query when dataset size exceeds ~1,000 operations.

#### M4. Blanket HTTP `400` Error Mapping in API Routes
- **Where:** `app/api/ingest/route.ts#L474-L479`, `app/api/ingest/delete/route.ts#L44-L47`, `app/api/export/route.ts`
- **Observation:** `requireRole()` throws generic `Error` objects for both unauthenticated (`401`) and unauthorized (`403`) states, and route `catch` blocks return `400` for all thrown errors.
- **Impact:** Clients and monitoring tools cannot distinguish auth failures (`401`/`403`) from malformed input (`400`) or database outages (`500`).
- **Recommendation:** Introduce typed `AuthError` (`401`) and `ForbiddenError` (`403`) subclasses in `lib/auth.ts` and map them cleanly in route handlers.

#### M5. Next.js 16 `middleware.ts` Deprecation & Node 20 Runtime Warning
- **Where:** `middleware.ts`, `next build` output
- **Observation:** `next build` emits two framework warnings:
  1. `The "middleware" file convention is deprecated. Please use "proxy" instead.` (Next.js 16.4.6)
  2. `Node.js 20 and below are deprecated` from `@supabase/supabase-js` when running under Node 20 locally (CI already targets Node 22).
- **Recommendation:** Standardize local/production runtime on Node 22 LTS and plan migration from `middleware.ts` to Next.js 16's `proxy.ts` convention.

---

### 🟢 Low Priority / Hygiene

#### L1. Unsanitized `filename` in `Content-Disposition` Header
- **Where:** `app/api/ingest/download/route.ts#L43`
- **Observation:** `Content-Disposition: attachment; filename="${batch.filename}"` interpolates `batch.filename` directly without stripping quotes or CR/LF characters.
- **Recommendation:** Sanitize `batch.filename` (strip `"` and control chars, or use RFC 5987 `filename*=UTF-8''...`).

#### L2. Workspace Root Clutter (`AGENTS22.md` Outside Repo)
- **Where:** `d:\maddi marbl\AGENTS22.md` vs `d:\maddi marbl\maadi\AGENTS.md`
- **Observation:** An older `AGENTS22.md` sits in the parent directory outside `.git`, while `AGENTS.md` lives inside the repo.
- **Recommendation:** Keep `AGENTS.md` inside the repository as the single agent-instruction source and remove/archive the external duplicate.

#### L3. Minimal E2E Coverage
- **Where:** `e2e/smoke.spec.ts`
- **Observation:** Playwright smoke tests only verify unauthenticated redirect to `/login` and presence of email/password inputs. Authenticated flows (CSV upload, operation save, costing, RBAC enforcement) are not covered in E2E.
- **Recommendation:** Add authenticated Playwright tests using a seeded test user for `/dashboard/upload`, `/dashboard/operations/[id]`, and role-restricted routes (`/dashboard/users`).

---

## 4. Prioritized Remediation Roadmap

| Phase | Target | Action Items |
| :--- | :--- | :--- |
| **Phase 1 (Immediate — 1 hr)** | CI & Uptime | Fix `.github/workflows/ci.yml` `working-directory`; exempt `/api/health` in `middleware.ts`; sanitize `Content-Disposition` filename. |
| **Phase 2 (Short-Term — 1 day)** | Data Safety & Auth | Fix `reimport` `cuttingDate` fallback; prevent dangling `storage_path` on upload error; introduce `401`/`403` typed errors in `lib/auth.ts`; convert batch delete to soft-archive or guard shared `operation_id`s. |
| **Phase 3 (Medium-Term — 1 sprint)** | Scale & Testing | Push date/machine/search filters & pagination to Supabase queries in `app/dashboard/page.tsx`; add authenticated Playwright E2E tests for ingest & RBAC; migrate `middleware.ts` to `proxy.ts` on Node 22. |
