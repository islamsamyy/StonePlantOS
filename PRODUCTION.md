# WireCut OS — Production Operations & Security Runbook

This runbook documents the production architecture, environment configuration, database migrations, Row Level Security (RLS) matrix, Storage policies, and backup/recovery procedures for **WireCut OS**.

---

## 1. Environment Variables (`lib/env.ts`)

`lib/env.ts` validates environment variables using `zod` at startup and throws a descriptive error if any variable is missing or malformed.

| Variable | Scope | Description |
| :--- | :--- | :--- |
| `NEXT_PUBLIC_SUPABASE_URL` | Public (Browser & Server) | Supabase project URL (`https://grmxwrrdlsgwbonskiyf.supabase.co`) |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Public (Browser & Server) | Supabase publishable / anon key (`sb_publishable_...`). Enforces RLS for authenticated users. |
| `SUPABASE_SERVICE_ROLE_KEY` | **Server-Only** (`lib/db.ts`) | Supabase secret key (`sb_secret_...`). Never exposed to client components or browser bundles. Used only in server routes/actions after explicit `requireRole()` checks. |

---

## 2. Database Migrations (`supabase/migrations/`)

All migrations are additive and idempotent:
1. `001_schema.sql`: Core tables (`settings`, `upload_batches`, `stones`, `wires`, `operations`, `operation_details`, `operation_wire`, `operation_stones`, `operation_steps`, `data_checks`), core KPI views (`operation_steps_calc`, `operation_kpis`, `wire_kpis`, `stone_kpis`, `operator_kpis`), and canonical stone seed data.
2. `002_machine_logs.sql`: Native PLC machine log tables (`machine_jobs`, `telemetry`) and views (`machine_health_kpis`, `plan_vs_actual`).
3. `003_production_erp_rls.sql`:
   - `profiles` (linked to `auth.users` with first-user auto-admin trigger `handle_new_user()`).
   - `audit_log` + generic row-level trigger `audit_log_trigger()` attached to all write-able tables.
   - Additional KPI views (`daily_kpis`, `downtime_gaps`, `data_quality_score`, `operation_cost_kpis`, `roller_groove_kpis`).
   - ERP tables (`downtime_reasons`, `machine_alert_rules`, `inventory_locations`, `inventory_items`, `inventory_movements`, `roller_grooves`, `maintenance_tasks`, `work_orders`, `cost_inputs`, `customers`, `orders`, `order_lines`, `order_allocations`, `quality_records`).
   - Atomic ingestion RPC `public.import_log_payload(p_payload jsonb)`.
   - Private Storage bucket `"raw-logs"` and storage RLS policies.
4. `004_advisor_hardening.sql`: Revokes `EXECUTE` from `PUBLIC, anon` on `SECURITY DEFINER` functions, sets `security_invoker = true` on all 12 views, adds FK indexes, and splits write RLS policies by operation (`INSERT`, `UPDATE`, `DELETE`).
5. `005_service_role_rpc_fix.sql`: Allows `auth.role() = 'service_role'` inside `public.import_log_payload(jsonb)` so server-verified ingestion and CLI seeding execute cleanly.
6. `006_machine_log_kpi_visibility.sql`: Native machine log KPI fallback for planned area, slices, and duration.
7. `007_update_slab_factor_52.sql`: Updates authoritative `slab_factor` default from 53 to 52, correcting block dimension parsing (header collision fix between A1 length and stone length) and aligning all area math to `L(m) × W(m) × H(m) × 52 = Area (m²)` with dimensions measured in cm.

---

## 3. Role-Based Access Control (RBAC & RLS Matrix)

Every authenticated request uses `@supabase/ssr` (`createUserServerClient()`) so Postgres enforces Row Level Security on every query:

| Role | Read KPI Views & Tables | Upload / Re-Import CSV Logs | Resolve Data Checks & Edit Master Data (`stones`, `wires`, `settings`, `inventory`, `maintenance`) | Costing, Customers & Orders (`cost_inputs`, `customers`, `orders`, `order_lines`, `order_allocations`) | Users & Roles Management + Full Delete |
| :--- | :---: | :---: | :---: | :---: | :---: |
| **`viewer`** | ✅ | ❌ | ❌ | ❌ | ❌ |
| **`operator`** | ✅ | ✅ | Work Orders & Quality Log only | ❌ | ❌ |
| **`accountant`** | ✅ | ❌ | ❌ | ✅ | ❌ |
| **`supervisor`** | ✅ | ✅ | ✅ | ✅ | ❌ |
| **`admin`** | ✅ | ✅ | ✅ | ✅ | ✅ |

---

## 4. Storage Policy & Raw File Retention

- Bucket: `raw-logs` (`public = false`, max file size `25 MB`, allowed MIME types `text/csv`, `text/plain`, `application/vnd.ms-excel`).
- Every file uploaded via `/api/ingest` is stored at `<batch_uuid>/<sanitized_filename>.csv` before database insertion.
- Original files are **never deleted or overwritten** (Hard Rule 4).
- Supervisors and Admins can download any historical raw CSV via `/api/ingest/download?batchId=<uuid>` or re-run the ingestion pipeline from the stored file via `/api/ingest/reimport`.

---

## 5. Security Headers & Bundle Verification

`next.config.ts` applies strict HTTP response headers to all routes:
- `X-Frame-Options: DENY`
- `X-Content-Type-Options: nosniff`
- `Referrer-Policy: strict-origin-when-cross-origin`
- `Strict-Transport-Security: max-age=63072000; includeSubDomains; preload`
- `Permissions-Policy: camera=(), microphone=(), geolocation=()`
- `Content-Security-Policy` restricting `connect-src` to `'self'` and `*.supabase.co`.

Before any deployment, CI (`maadi/.github/workflows/ci.yml`) scans `.next/static/` to guarantee that `SUPABASE_SERVICE_ROLE_KEY` (`sb_secret_...`) is never bundled into client JavaScript.

---

## 6. Backups, Monitoring & Recovery

1. **Automated Backups**: Enable daily Point-in-Time Recovery (PITR) or scheduled logical backups (`pg_dump --format=custom`) in the Supabase Dashboard under **Database -> Backups**.
2. **Raw Log Re-hydration**: Because every raw CSV is stored in the `raw-logs` Storage bucket and tracked in `public.upload_batches`, any analytical table can be reconstructed from scratch by running `npm run seed:logs` or triggering `/api/ingest/reimport`.
3. **Audit Trail Inspection**: All row mutations (`INSERT`, `UPDATE`, `DELETE`) across all 28 tables are logged with `actor_id`, `actor_role`, `old_data`, and `new_data` in `public.audit_log` and can be exported as CSV from `/api/export?dataset=audit_log`.

