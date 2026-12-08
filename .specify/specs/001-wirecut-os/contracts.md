# WireCut OS — API, Ingestion, Guard & AI Contracts

---

## 1. HTTP API Route Contracts (`app/api/`)

All authenticated routes enforce `requireRole([...])` (`lib/auth.ts`), returning `401` (`AuthError`) or `403` (`ForbiddenError`).

### 1.1 Health & Config
- `GET /api/health` — Public (`middleware.ts` exempt). Health check for uptime probes.
- `POST /api/settings/logo` — Brand logo upload/management into `brand-assets` bucket.

### 1.2 CSV & PLC Ingestion (`/api/ingest/*`)
- `POST /api/ingest` — Roles: `admin`, `supervisor`, `operator`.
  - Accepts `multipart/form-data` (`file`, optional `cuttingDate` `YYYY-MM-DD`, optional `machineCode`) or `application/json` (pasted CSV text).
  - Limits: `<= 25 MB`, `<= 200,000` lines.
  - Pipeline:
    1. Upload raw CSV to private Storage `raw-logs`.
    2. `detectCsvKind()` (`lib/ingest.ts`) -> `"machine_log"` | `"operations"` | `"steps"`.
    3. Normalize via `lib/clean.ts` (Arabic-Indic `٠-٩`, decimal commas `272,5`, unit suffixes `mm`/`m`/`h`, Excel serial dates).
    4. Call atomic RPC `public.import_log_payload(jsonb)` (creates `upload_batches`, upserts operations/details/wire/stones/steps/machine_jobs/data_checks + first `500` telemetry buckets).
    5. Upsert remaining telemetry buckets in chunks of `500` (`onConflict: "operation_id,ts"`).
    6. Persist `operation_telemetry_summary` & `wire_stability`.
- `POST /api/ingest/preview` — Dry-run parse returning detected format, row counts, and `data_checks` preview without DB writes.
- `POST /api/ingest/upload-url` — Generates signed upload URL for large CSVs.
- `GET /api/ingest/download?batchId=<uuid>` — Roles: `admin`, `supervisor`. Downloads archived raw CSV from `raw-logs`.
- `POST /api/ingest/reimport` — Roles: `admin`, `supervisor`. Re-runs ETL from archived raw CSV without deleting/overwriting the original file.
- `POST /api/ingest/delete` — Roles: `admin`. Deletes an import batch.

### 1.3 Operations & Export
- `POST /api/operations/save` — Saves manual / auto-filled operation form (`OperationDataForm.tsx`).
- `GET /api/export?dataset=<name>` — Streams CSV export for datasets (`operations`, `audit_log`, etc.).

### 1.4 Live Telemetry & Wire Break Guard
- `POST /api/telemetry/live` (`runtime = "nodejs"`)
  - Auth: **Either** `Authorization: Bearer <WIRECUT_LIVE_INGEST_KEY>` (`verifyLiveIngestBearer()`) **or** session `requireRole(["admin", "supervisor"])`.
  - Payload validated by `liveTelemetryPayloadSchema` (`lib/live-telemetry-ingest.ts`).
  - Uses `createServiceRoleClient()` + `createSupabaseLiveTelemetryStore()` + `processLiveTelemetryBatch()`.
  - Evaluates **Wire Break Guard** (`lib/wire-break-guard.ts`) and updates `live_telemetry_buffer`, `wire_guard_live_state`, `wire_guard_events`, and auto-escalates `wire_break_risk` into `andon_calls`.

### 1.5 Offline Sync (`/api/offline-sync`)
- `POST /api/offline-sync` — Roles: `admin`, `supervisor`, `operator`.
  - Request envelope (Zod): `{ clientId: string (1..120), type: "operator_shift" | "downtime_reason" | "groove_cut_row", payload: Record<string, unknown> }`.
  - Checks `offline_sync_receipts` by `client_id` first; if found, returns `{ ok: true, deduplicated: true, ...cached }` without re-executing the mutation.
  - Otherwise dispatches to `saveOperatorShiftAction`, `saveDowntimeReasonResultAction`, or `quickAddCutRowAction` and persists receipt.

### 1.6 AI Data Agent (`/api/ai-agent/*`)
- Roles: `admin`, `supervisor` only (enforced via RLS + route checks).
- `POST /api/ai-agent/chat` — Executes AI query via `resolveAiProvider()` (`google`: `gemini-3.8-flash`, `openai`: `gpt-4o-mini`, `anthropic`: `claude-3-5-haiku-latest`, or `deterministic` Local Supabase Analyst when no API keys are configured).
- `GET / POST /api/ai-agent/conversations` & `GET / DELETE /api/ai-agent/conversations/[id]`
- `GET / POST /api/ai-agent/memory` & `PATCH / DELETE /api/ai-agent/memory/[id]`

---

## 2. Wire Break Guard Signal Model (`lib/wire-break-guard.ts`)

- **Risk Levels:** `"safe" | "watch" | "warning" | "critical"`
- **Signal Severities:** `"normal" | "warn" | "crit" | "extreme"`
- **Resolutions:** `"high_res_5s"` (live edge / 5s) | `"legacy_1m"` (60s downsampled)
- **Evaluated Signals (`WindowStabilitySignals`):**
  - `dancerPeak`, `dancerStd`
  - `tensionDriftN`, `tensionImbalanceN`
  - `steadyTorqueAvgPct`, `torqueImbalancePct`, `torqueFeedRatio`, `torqueSlopePctPerMin`
- **Context Multipliers (`WireGuardContext`):** `wireUrgency` (`healthy` / `inspect` / `retire`), `wirePriorBreaks`, `grooveWearStage` (`early` / `mid` / `late` / `overdue`), `grooveRiskTier`.
- **Debouncing & Cooldown (`LiveDebounceState`):** Tracks `consecutive_crit_windows`, `consecutive_multi_crit_windows`, `consecutive_extreme_windows`, and `last_andon_at` to prevent false-positive Andon storms.

---

## 3. AI Agent Analytical Tools (`lib/ai-agent/tools.ts`)

11 read/memory tools executed against the user's Supabase client (`AiToolContext`):
1. `getExecutiveOverview` — `operation_kpis`, `data_quality_score`, smart alerts
2. `getCostingAndMargins` — `operation_cost_kpis` & unit margins
3. `getWirePerformance` — `wire_kpis` (`First use` / `Second use`, `m/m²`)
4. `getRollerGrooveStatus` — `roller_drum_kpis` & `roller_groove_set_kpis`
5. `getDowntimeAndStops` — `downtime_gaps` & `operation_stops`
6. `getStoneAndBlockAnalytics` — `stone_kpis` & `raw_blocks`
7. `getOrdersAndInventory` — `orders`, `order_lines`, `inventory_items`
8. `getMachineHealthAndEnergy` — `machine_health_kpis` & `kWh/m²`
9. `getOperatorPerformance` — `operator_kpis` & shift handovers
10. `searchFactoryMemory` — `ai_memory_notes` lookup
11. `saveFactoryMemory` — persists manager-approved factory notes
