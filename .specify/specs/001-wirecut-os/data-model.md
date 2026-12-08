# WireCut OS — Data Model & Migrations Reference

> **Source of Truth:** `supabase/migrations/001_schema.sql` through `024_wire_break_guard.sql` and generated types in `lib/database.types.ts`.

---

## 1. Migrations Timeline (`supabase/migrations/`)

| # | File | Summary |
| :--- | :--- | :--- |
| 001 | `001_schema.sql` | Core tables (`settings`, `upload_batches`, `stones`, `wires`, `operations`, `operation_details`, `operation_wire`, `operation_stones`, `operation_steps`, `data_checks`), core KPI views, canonical stone seeds. |
| 002 | `002_machine_logs.sql` | PLC tables (`machine_jobs`, `telemetry`) and views (`machine_health_kpis`, `plan_vs_actual`). |
| 003 | `003_production_erp_rls.sql` | `profiles` + `handle_new_user()` first-admin trigger, `audit_log` + `audit_log_trigger()`, ERP tables, `import_log_payload(jsonb)` RPC, `raw-logs` storage bucket & RLS. |
| 004 | `004_advisor_hardening.sql` | Revokes `PUBLIC`/`anon` execute on `SECURITY DEFINER` functions, sets `security_invoker = true` on views, adds FK indexes, splits write RLS policies. |
| 005 | `005_service_role_rpc_fix.sql` | Permits `auth.role() = 'service_role'` inside `import_log_payload(jsonb)`. |
| 006 | `006_machine_log_kpi_visibility.sql` | Fallback KPI calculations for native PLC logs (planned area, slices, duration). |
| 007 | `007_update_slab_factor_52.sql` | Sets authoritative `slab_factor = 52` (`L(m) * W(m) * H(m) * 52 = Area (m²)`) and aligns cm/mm dimension math. |
| 008 | `008_architecture_hardening.sql` | Per-stone area-weighted costing in `operation_cost_kpis`, `trg_sync_slab_factor`, `check_order_allocation_capacity()`. |
| 009 | `009_order_rpc_and_batch_lineage.sql` | Preserves `operations.created_batch_id` on upserts; adds atomic `create_order_with_line()` RPC. |
| 010 | `010_operator_sheet_fields.sql` | Paper log sheet fields (`wire_diameter_mm`, `roller_diameter_mm`, `power_after`, `cut_straightness`, `block_owner`, `recorder_name`). |
| 011 | `011_operation_stops.sql` | `operation_stops` table (`telemetry` and `manual` in-operation stoppages) with RLS & audit trigger. |
| 012 | `012_friday_downtime_logic.sql` | Excludes weekly `[Friday 00:00, Saturday 08:00]` (32h) from countable downtime in `downtime_gaps`. |
| 013 | `013_shifts_and_operator_logs.sql` | Fixed `day`/`night` 12h shifts, operator directory, and per-operation shift handover logs. |
| 014 | `014_platform_settings.sql` | Extends `settings` (id=1), adds `machines` fleet registry, `plant_holidays`, `calc_offshift_excluded_hours()`, and `brand-assets` storage bucket. |
| 015 | `015_telemetry_summary.sql` | `operation_telemetry_summary` precomputed metrics table (avoids 10k-row telemetry scans). |
| 016 | `016_block_yard_slabs_and_or.sql` | `raw_blocks`, `slab_bundles`, `or_runs`, `operation_stones.raw_block_id`, `orders.fulfilled_at`, `inventory_items.lead_time_days`. |
| 017 | `017_operation_aborted_status.sql` | Adds `'aborted'` status and abort reason for incomplete/broken-block cuts. |
| 018 | `018_roller_groove_module.sql` | `roller_drums`, `roller_groove_sets`, `roller_groove_events`, automatic operation-to-drum linkage, and `roller_drum_kpis` / `roller_groove_set_kpis`. |
| 019 | `019_ai_agent_memory.sql` | Manager-only `ai_conversations`, `ai_messages`, and `ai_memory_notes` with RLS. |
| 020 | `020_groove_sheet_operator_log.sql` | Adds `worn_at_operation_id`, `worn_at`, `worn_by` on `roller_groove_sets` + `mark_groove_set_worn` / `reopen_groove_set` RPCs. |
| 021 | `021_roller_engineering_specs.sql` | Aligns defaults to Changsha Beto `DX3623J.50.5-22` (330mm OD, 736 grooves, 3.10mm pitch, 0.60mm wire, 7 staggered sets) + `qc_metadata jsonb`. |
| 022 | `022_offline_sync_idempotency.sql` | `offline_sync_receipts` keyed by `client_id` for `operator_shift`, `downtime_reason`, `groove_cut_row`. |
| 023 | `023_lean_manufacturing_suite.sql` | `andon_calls`, `smed_changeovers`, `kaizen_actions`, `five_s_audits`. |
| 024 | `024_wire_break_guard.sql` | `live_telemetry_buffer`, `wire_guard_live_state`, `wire_guard_events`, `operation_telemetry_summary.wire_stability`, `machines.wire_guard_config`, `andon_calls` `wire_break_risk`. |

---

## 2. Core Tables by Domain

- **Config & Security:** `settings`, `machines`, `plant_holidays`, `profiles`, `audit_log`, `upload_batches`, `data_checks`, `offline_sync_receipts`
- **Production & PLC:** `operations`, `operation_details`, `operation_wire`, `operation_stones`, `operation_steps`, `operation_stops`, `machine_jobs`, `telemetry`, `operation_telemetry_summary`, `stones`, `wires`
- **Live Guard:** `live_telemetry_buffer`, `wire_guard_live_state`, `wire_guard_events`
- **Rollers & Grooves:** `roller_grooves` (legacy/compat), `roller_drums`, `roller_groove_sets`, `roller_groove_events`
- **ERP, Yard & Costing:** `raw_blocks`, `slab_bundles`, `cost_inputs`, `customers`, `orders`, `order_lines`, `order_allocations`, `quality_records`, `inventory_locations`, `inventory_items`, `inventory_movements`, `maintenance_tasks`, `work_orders`, `downtime_reasons`, `machine_alert_rules`, `or_runs`
- **Lean & AI:** `andon_calls`, `smed_changeovers`, `kaizen_actions`, `five_s_audits`, `ai_conversations`, `ai_messages`, `ai_memory_notes`

---

## 3. Authoritative SQL KPI Views (`security_invoker = true`)

Defined across `001`–`021` and typed in `lib/kpi.ts`:
- `operation_steps_calc` — Step duration, wire travel, forward/back deltas
- `operation_kpis` — Per-operation duration, slabs, area (`m²`), rate (`m²/h`), wire `m/m²`, energy `kWh/m²`, loop mismatch, off-shift exclusions
- `wire_kpis` — Per-spool lifetime area, meters consumed, operations count, wear efficiency
- `stone_kpis` — Per-stone cut volume, slab area, cutting speed, energy/wire intensity
- `operator_kpis` — Per-operator shift handoffs, completed operations, total area
- `daily_kpis` — Daily rolled-up area, slabs, machine hours, energy
- `downtime_gaps` — Inter-operation idle gaps via `LAG(ended_at)` minus off-shift/holiday hours, joined with `downtime_reasons`
- `machine_health_kpis` — Aggregated telemetry health per operation
- `plan_vs_actual` — PLC `machine_jobs` planned vs `operation_kpis` actual
- `data_quality_score` — Dataset completeness and validation pass rate (`%`)
- `operation_cost_kpis` — Wire, power, labor/overhead, total cost, unit cost (`$/m²`, `$/slab`)
- `roller_groove_kpis` — Cumulative area & cut count per groove slot
- `roller_drum_kpis` & `roller_groove_set_kpis` — Serialized drum & groove-set lifecycle KPIs

---

## 4. Storage Buckets & Key RPCs

- **Storage Buckets:**
  - `raw-logs` (private, `25 MB` limit, immutable CSV archive)
  - `brand-assets` (company logos managed via `/api/settings/logo`)
- **Key RPCs:**
  - `public.import_log_payload(p_payload jsonb)` — Atomic ingestion of batch + operations + steps + checks + first 500 telemetry points
  - `public.create_order_with_line(...)` — Atomic customer order + line creation
  - `public.mark_groove_set_worn(...)` / `public.reopen_groove_set(...)` — Operator groove-set lifecycle
