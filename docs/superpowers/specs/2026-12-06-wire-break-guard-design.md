# Wire Break Guard & Early Warning System (`/dashboard/wire-guard`) — Design Specification

**Date:** 2026-12-06
**Status:** Approved
**Target App:** WireCut OS (`d:\maddi marbl\maadi`)

---

## 1. Intent & Why

Multi-wire diamond saw wire breaks are one of the highest-cost shop-floor failures at Maadi Marble: each break halts cutting mid-block, risks damaging slabs, forces splice downtime, and accelerates wire and roller wear.

The saw's native log (`samples/log.CSV`, written live by the saw PC HMI every 5 seconds while cutting) already captures the physical precursors of a wire break — `Dancer A1/A2` oscillations, `Tension A1/A2` drift and imbalance, `Main1..4 Torque` load surges and inter-motor imbalance, `Feed Velocity` vs `Line Velocity`, and bearing/motor temperatures — while WireCut OS already tracks wire bead wear, roller groove wear, stone hardness, and historical `Wire Break / Splice` stop events.

Today, however:
1. 1-minute telemetry bucketing in `lib/machine-log.ts` averages `Dancer A1/A2` (canceling symmetric ± oscillations to ~0) and takes raw peak `Torque` (which captures routine direction-reversal spikes of ~108% every cycle rather than steady-state cutting load and motor imbalance).
2. There is no live ingestion endpoint or automated early-warning engine to alert the entire shop floor (operators, production engineers, and the factory TV wallboard) in time to slow down or stop the saw before a wire snaps.

This project introduces **Wire Break Guard**: a transparent, physics-based early-warning and prevention module calibrated from Maadi's historical wire-break logs, working immediately on uploaded CSVs and live-ready for real-time 5-second machine streaming.

---

## 2. Goals, Non-Goals & Anti-Goals

### Goals
- **Preserve wire-stability signals** during telemetry bucketing without breaking any existing telemetry charts or channel names.
- **Historical Pre-Break Forensics & Calibration**: Analyze the 15-minute cutting window immediately preceding past `Wire Break / Splice` stops vs. healthy cutting windows, visualize the precursor signals, and suggest calibrated plant or per-machine thresholds (applicable with one click by Admin/Supervisor).
- **Unified Physics-Based Risk Engine (`lib/wire-break-guard.ts`)**: Compute a transparent `0–100` risk score (`safe` / `watch` / `warning` / `critical`) with exact bilingual (`en`/`ar`) root causes and actionable stop/slowdown guidance.
- **Immediate Value on Uploaded CSVs**:
  - Automatically detect **Near-Miss** high-stress windows during CSV ingest and surface them in the Alert Center and `/dashboard/wire-guard`.
  - Provide a **Pre-Cut Risk Checker** combining wire remaining life + prior breaks on that wire + roller groove wear stage + proposed stone/recipe (`Feed Velocity`, `Tension`, `Line Velocity`) compared against historical break-free cuts.
- **Live-Ready Real-Time Ingestion & Shop-Floor Stop Alerts**:
  - Authenticated `POST /api/telemetry/live` endpoint accepting 5-second machine telemetry batches for an operator-opened `running` operation, maintaining exact sub-minute rolling windows on stateless Vercel, updating 1-minute `telemetry` buckets accurately, and automatically raising a `critical` `wire_break_risk` Andon call (`andon_calls`) when sustained break risk is detected.
  - Zero-dependency Node.js **Edge Agent** (`scripts/live-telemetry-agent.mjs`) designed specifically for the saw HMI's pre-allocated live `.CSV` file (using timestamp-cursor snapshot diffing rather than naive EOF byte-tailing), streaming new 5-second rows every 5 seconds to `/api/telemetry/live` (plus a `--simulate` replay mode using any saved CSV).
  - **Plant-wide Instant Alerts**: A global Supabase Realtime listener mounted in `DashboardShell` (covering operators, engineers, managers, and TV Wallboard) that displays a pulsing red **STOP SAW** alert banner, plays an audible Web Audio alarm chime, and optionally triggers Browser Notifications — with 1-click Acknowledge & Resolve actions that never pollute confirmed wire-break KPIs.
- Full Arabic / English bilingual support (`createL` / `LocaleProvider`) and RTL/LTR compatibility.

### Non-Goals
- Direct bidirectional PLC control (sending automatic E-Stop or Feed Override commands back to the saw PLC) — out of scope for safety/electrical integration reasons; operators stop or slow the machine upon alert.
- Auto-creating operations from the Edge Agent — operators always open the `running` operation in WireCut OS first (attaching wire, groove set, and blocks).
- Training or hosting an external Python ML/deep-learning service.
- External SMS, WhatsApp, or Telegram notification gateways in this phase (browser notifications + Web Audio + Realtime Andon banners cover all plant screens).
- Replacing existing wire-life (`/dashboard/wires`), roller-groove (`/dashboard/grooves`), or predictive motor-maintenance (`/dashboard/machine-health`) pages.

### Anti-Goals
- **Alert fatigue / false alarms**: Never fire a critical stop alert on a single 5-second glitch, during direction reversals (`Reversal`), while the saw is stopped, or while retracting (`Feed Velocity < 0`). Every critical alert requires sustained persistence or multi-signal confirmation plus a cooldown timer.
- **Polluting confirmed wire-break KPIs**: Never log an automated preventive `wire_break_risk` Andon resolution as a `"Wire Break"` stop in `operation_stops` — otherwise prevented breaks and false alarms would corrupt Calibration, Pre-Cut Risk, Roller Groove breakage analytics, and Downtime KPIs.
- **Black-box scores**: Never show a bare risk percentage without naming the exact offending channel(s), measured vs. threshold values, and the concrete physical action.
- **Breaking historical data**: Never alter existing channel keys in `telemetry.channels` or break compatibility with previously ingested `legacy_1m` buckets.

---

## 3. Constraints

- **Stack**: Next.js App Router (TypeScript) + Supabase Postgres (RLS + Realtime) deployed on Vercel (stateless API routes; sub-minute rolling-window samples and debounce streak state must persist in Postgres).
- **Native Machine Log Format (`samples/log.CSV`)**:
  - Written live by the saw PC HMI while cutting, with raw samples every ~5 seconds and **~12,600 pre-allocated trailing blank comma rows** (`,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,`).
  - Reciprocating `Line Velocity` (e.g., `+22 m/s` / `-22 m/s`), `Feed Velocity` (`~1.4–2.0 mm/min`), `Tension A1/A2` (`~180 N`), `Dancer A1/A2` (`±` around `0`), and `Main1..4 Torque` (steady ~`55–65%`, reversal peaks ~`100–110%`).
  - Existing parser handling for the vendor's duplicate `Main3 Motor Temp` header in `lib/machine-log.ts` must remain intact.
- **Database Schema & RLS**:
  - `telemetry` has `UNIQUE (operation_id, ts)` and stores 1 row per minute (or configured `telemetry_sampling_sec`).
  - `andon_calls` (Migration `023`) currently constrains `call_type IN ('maintenance', 'wire_break', 'crane', 'quality', 'safety', 'material')`, and `resolveAndonCallAction` (`app/dashboard/lean/actions.ts`) auto-inserts a `"Wire Break"` row into `operation_stops` when `call_type = 'wire_break'` is resolved. Migration `024` must add `'wire_break_risk'` cleanly so preventive alerts stay isolated.
  - Next migration is `024_wire_break_guard.sql`.
  - Edge Agent runs headless on the saw PC without browser cookies; live ingestion authenticates via `WIRECUT_LIVE_INGEST_KEY` verified with `crypto.timingSafeEqual` and writes via `createServiceRoleClient()`.
- **Browser Autoplay Policy**: Web Audio alarm must unlock cleanly on first user interaction and provide a visible "Sound Armed / Unmute Alarm" toggle on the Header and Wallboard.

---

## 4. Approaches Considered

1. **Approach 1: Physics-Based Rules + Historical Calibration *(Chosen by User)***
   - Preserves wire-stability metrics (`Dancer` peak/volatility, `Tension` drift/imbalance, reversal-filtered steady `Torque`, inter-motor `Torque` imbalance, `Torque/Feed` load ratio) across CSV and live ingestion.
   - Calibrates thresholds from Maadi's historical `Wire Break / Splice` pre-break windows, exposes manual tuning (plant-wide + per-machine overrides) in Settings, provides Pre-Cut Risk & Near-Miss detection on CSVs today, and powers real-time `/api/telemetry/live` + Edge Agent + Realtime Andon/audio alerts.
   - **Trade-offs:** 100% transparent root causes, zero extra infrastructure outside Next.js + Supabase, works immediately even with a small count of historical wire breaks; thresholds are reviewed and tuned manually by engineers over time (assisted by the calibration screen).
2. **Approach 2: External Python ML Anomaly Detection Service *(Rejected)***
   - Separate Python service training Isolation Forest / XGBoost on raw 5-second telemetry.
   - **Trade-offs:** High overfitting & false-alarm risk with limited break counts, opaque root causes for shop-floor operators, and adds separate non-Vercel infrastructure to host and maintain.
3. **Approach 3: Hybrid Rules + Operator Alert-Feedback Loop *(Not Chosen)***
   - Same as Approach 1 plus True-Positive / False-Alarm rating buttons on every alert to auto-tune thresholds and build a labeled ML dataset.
   - **Trade-offs:** Richer automated tuning loop, but user selected the simpler, leaner Approach 1 first.

---

## 5. System Architecture & Component Design

### 5.1 Telemetry Stability Signal Preservation (`lib/machine-log.ts` & `lib/telemetry-summary.ts`)

During 1-minute bucketing in `parseMachineLogCsv` (and in `/api/telemetry/live` when recomputing a minute bucket from `live_telemetry_buffer`), keep all existing keys in `telemetry.channels` unchanged and append derived wire-stability keys computed from the raw 5-second samples inside that minute:

| Derived Channel Key | Computation (from raw 5s samples in bucket) | Why It Matters |
|---|---|---|
| `Dancer A1 Peak` / `Dancer A2 Peak` | `max(abs(val))` across active samples | Captures wire jerks/slips erased by signed averaging |
| `Dancer A1 Std` / `Dancer A2 Std` | Population standard deviation across active samples | Measures sustained tension-arm chatter/oscillation |
| `Tension A1 Dev` / `Tension A2 Dev` | `max(abs(val - plannedTension))` (fallback `180 N`) | Captures brief tension drops/surges within the minute |
| `Tension Imbalance` | `max(abs(TensionA1 - TensionA2))` on paired samples | Detects spool/brake asymmetry between A1 and A2 |
| `Steady Torque Avg` | Mean of `abs(Main1..4 Torque)` **only** on steady-state cutting samples (`Feed Velocity > 0.005` AND `abs(Line Velocity) >= 0.8 * steadyLineSpeed`) | Isolates true cutting load in stone by stripping out direction-reversal spikes |
| `Torque Imbalance` | Max over steady-state samples of `max(abs(Main1..4)) - min(abs(Main1..4))` (only non-zero motors) | Detects uneven drum/motor load or binding on one side |

**Backwards compatibility for legacy buckets:** When analyzing older DB rows that lack derived keys, `lib/wire-break-guard.ts` marks the series as `resolution: "legacy_1m"` (vs. `"high_res_5s"`), evaluates 1-minute-safe tension channels accurately, and treats legacy Dancer/Torque conservatively so old buckets never produce false alerts. Re-importing stored CSVs from the `raw-logs` Storage bucket (via existing `/api/ingest/reimport` or the new `scripts/backfill-wire-stability.ts` helper) upgrades historical operations to full `"high_res_5s"` stability channels.

**Summary Extension (`operation_telemetry_summary.wire_stability`):**
`buildOperationTelemetrySummary` computes and persists a compact `wire_stability` JSONB object on every operation:
- `resolution`: `"high_res_5s" | "legacy_1m"`
- `max_dancer_peak`, `max_dancer_std`
- `max_tension_drift_n`, `max_tension_imbalance_n`
- `steady_torque_avg_pct`, `steady_torque_peak_pct`, `torque_trend_pct_per_h`, `max_torque_imbalance_pct`
- `peak_risk_score`, `peak_risk_level`, `peak_risk_at`, `peak_risk_depth_mm`
- `near_miss_count`, `near_miss_events` (top 10 highest-risk windows with timestamp, depth, score, and triggers)

---

### 5.2 Physics-Based Wire Break Guard Engine (`lib/wire-break-guard.ts`)

A pure, deterministic TypeScript module (zero DB/browser imports, fully unit-tested) shared across CSV ingest, live ingestion, calibration, and UI previews.

#### Threshold Configuration (Plant Defaults + Optional Per-Machine Overrides)
Plant-wide defaults live in `kpiConfigSchema` (`lib/platform-config.ts`, saved in `settings.kpi_config`). Individual machines can optionally override any subset via `public.machines.wire_guard_config` (JSONB). Runtime lookup merges `{ ...plantDefaults, ...machineOverrides }`.

| Setting Key | Default | Meaning |
|---|---|---|
| `wbg_dancer_warn` | `2.0` | Dancer peak/oscillation warning |
| `wbg_dancer_crit` | `3.5` | Dancer peak/oscillation critical (`extreme` = `1.5× crit` = `5.25`) |
| `wbg_tension_drift_warn_n` | `12` | Deviation from planned tension (N) warning |
| `wbg_tension_drift_crit_n` | `22` | Deviation from planned tension (N) critical (`extreme` = `1.6× crit` ≈ `35 N`) |
| `wbg_tension_imbalance_warn_n` | `10` | `|Tension A1 - Tension A2|` (N) warning |
| `wbg_tension_imbalance_crit_n` | `18` | `|Tension A1 - Tension A2|` (N) critical (`extreme` = `1.6× crit` ≈ `29 N`) |
| `wbg_steady_torque_warn_pct` | `72` | Reversal-filtered cutting torque (%) warning |
| `wbg_steady_torque_crit_pct` | `85` | Reversal-filtered cutting torque (%) critical (`extreme` = `96%`) |
| `wbg_torque_imbalance_warn_pct` | `12` | Main1..4 steady torque spread (%) warning |
| `wbg_torque_imbalance_crit_pct` | `20` | Main1..4 steady torque spread (%) critical (`extreme` = `30%`) |
| `wbg_torque_feed_ratio_warn` | `50` | `Steady Torque / max(0.3, Feed Vel)` warning |
| `wbg_torque_feed_ratio_crit` | `65` | `Steady Torque / max(0.3, Feed Vel)` critical (`extreme` = `85`) |
| `wbg_sustain_windows` | `3` | Consecutive elevated windows required before triggering Critical Stop (~15s on 5s live stream) |
| `wbg_alert_cooldown_min` | `5` | Minimum cooldown between duplicate Auto-Andon calls on the same operation |

#### Scoring, Floor Overrides & Anti-False-Alarm Debounce
1. **Active-Cutting Gate**: Only evaluates windows where the saw is actively cutting (`Feed Velocity > 0.005` AND `|Line Velocity| > 1.0`). Stopped, idle, and retracting windows immediately score `0` (`safe`) and reset live streak counters.
2. **Per-Signal Classification & Weighted Score (`0–100`)**:
   - Each of the 5 independent physical signals is classified as `normal` / `warn` / `crit` / `extreme`:
     - Dancer Instability (0–30 pts)
     - Tension Drift & A1/A2 Imbalance (0–25 pts)
     - Steady-State Cutting Torque & Upward Slope (0–25 pts)
     - Inter-Motor Torque Imbalance (0–10 pts)
     - Torque-to-Feed Resistance Ratio (0–10 pts)
     - Context Modifier: `+0..10` pts (capped at 100) when mounted wire is `inspect`/`retire` or mounted groove set is `late`/`overdue`.
3. **Consistency Floor Overrides** (ensures `risk_score`, `risk_level`, `wire_guard_events`, and Auto-Andon never contradict each other):
   - Any **1 signal** at `warn` → score floor `45` (`watch`).
   - Any **1 signal** at `crit` → score floor `70` (`warning` — action: reduce `Feed Velocity` 15–20% and check coolant/tension).
   - Any **1 signal** at `extreme` sustained for `wbg_sustain_windows` consecutive windows (e.g., catastrophic tension drop `>= 35 N` or severe Dancer pegging) → score floor `90` (`critical` — **STOP SAW IMMEDIATELY**).
   - Any **2 independent signals** simultaneously `>= crit` across `2` consecutive windows (fast path for sudden severe snagging) → score floor `90` (`critical` — **STOP SAW IMMEDIATELY**).
   - Composite score `>= 85` sustained for `wbg_sustain_windows` consecutive windows → `critical` (**STOP SAW IMMEDIATELY**).
4. **Risk Tiers**:
   - `0–39`: `safe`
   - `40–64`: `watch`
   - `65–84`: `warning`
   - `85–100`: `critical`

---

### 5.3 Historical Pre-Break Forensics & Calibration (`lib/analytics/wire-break-calibration.ts`)

1. Scans operations with stops matching `Wire Break` / `Wire Break / Splice` in `operation_stops` (filtering optionally by `machine_code` or plant-wide).
2. For each break stop, loads the active-cutting telemetry points in **`[stopped_at - 15 min, stopped_at)`** and extracts peak/p90 signal profiles.
3. **Strict Legacy Guard**:
   - Operations with `resolution === "high_res_5s"` contribute to **all** channels (`Dancer`, `Tension Drift/Imbalance`, `Steady Torque`, `Torque Imbalance`, `Torque/Feed`).
   - Operations with `resolution === "legacy_1m"` contribute **only** to 1-minute-safe tension channels (`Tension Drift`, `Tension Imbalance`) and are **strictly excluded** from `Dancer` and `Steady Torque` calibration so averaged Dancer (~0) and reversal Torque (~108%) never produce invalid thresholds.
   - When `legacy_1m` break operations exist, the Calibration UI clearly shows how many operations can be upgraded and provides an admin-only **"Upgrade Archived Logs"** action (plus CLI `scripts/backfill-wire-stability.ts`) that re-parses archived CSVs from `raw-logs` Storage to compute high-res 5s stability channels.
4. Compares pre-break distributions against healthy active-cutting baselines (p50/p90/p95) to propose calibrated thresholds with a confidence badge (`Low` < 3 high-res breaks, `Medium` 3–9, `High` 10+).
5. Admin/Supervisor can inspect every historical break's 15-minute precursor breakdown and click **"Apply Calibrated Thresholds"** to save them to either **Plant Defaults** (`settings.kpi_config`) or a **specific machine** (`machines.wire_guard_config`), audited via existing audit log.

---

### 5.4 Pre-Cut Risk Checker (`evaluatePreCutWireRisk`)

Evaluates wire-break risk **before starting a cut** from:
- **Wire factor**: Remaining bead life (`predictWireRemainingLife`) + count of prior confirmed `Wire Break / Splice` stops on that wire serial.
- **Groove factor**: Mounted roller groove set wear stage (`early`/`mid`/`late`/`overdue` from `groove-intelligence.ts`).
- **Recipe vs. Stone Benchmark**: Compares planned `Feed Velocity`, `Line Velocity`, and `Tension` against historical break-free operations for the same stone (or hardness band).
- Outputs a `0–100` Pre-Cut Risk Score, transparent risk factors, and a **Safe Recipe Adjustment** (e.g., *"Wire has 2 prior splices and 22% bead life left — recommend reducing initial Feed Velocity from 1.8 to 1.5 mm/min"*).
- Accessible on `/dashboard/wire-guard` (Pre-Cut tab) and embedded as a compact advisory banner inside `/dashboard/operator-log` alongside `PreCutChecklist`.

---

### 5.5 Database Migration (`supabase/migrations/024_wire_break_guard.sql`)

1. **`public.operation_telemetry_summary`**:
   - `ADD COLUMN IF NOT EXISTS wire_stability jsonb NOT NULL DEFAULT '{}'::jsonb;`
2. **`public.machines`**:
   - `ADD COLUMN IF NOT EXISTS wire_guard_config jsonb;` (nullable per-machine override of `wbg_*` thresholds).
3. **`public.andon_calls` — Isolate Preventive Risk Alerts from Confirmed Wire Breaks**:
   - Update `call_type` `CHECK` constraint to allow `'wire_break_risk'`:
     `call_type IN ('maintenance', 'wire_break', 'wire_break_risk', 'crane', 'quality', 'safety', 'material')`.
   - In `app/dashboard/lean/actions.ts` and `lib/lean.ts`:
     - Add `'wire_break_risk'` preset to `ANDON_PRESETS` (`Wire Break Risk (Auto)` / `خطر انقطاع سلك وشيك`).
     - When `resolveAndonCallAction` resolves a `'wire_break_risk'` call, it **does NOT** auto-insert a `"Wire Break"` row into `operation_stops` (preventing saved wires and false alarms from corrupting Calibration, Pre-Cut Risk, Groove Breakage, and Downtime KPIs).
4. **`public.live_telemetry_buffer`** (Stateless Vercel Sub-Minute Ring Buffer):
   - `id bigserial PRIMARY KEY`
   - `operation_id bigint NOT NULL REFERENCES public.operations(id) ON DELETE CASCADE`
   - `machine_code text NOT NULL DEFAULT 'MWS-01'`
   - `ts timestamp without time zone NOT NULL` (exact 5-second sample timestamp)
   - `channels jsonb NOT NULL DEFAULT '{}'::jsonb`
   - `created_at timestamp without time zone NOT NULL DEFAULT now()`
   - `UNIQUE (operation_id, ts)` + index on `(operation_id, ts DESC)`.
   - Auto-pruned on each live POST to keep only the latest 20 minutes per operation (so the table stays tiny, < 250 rows per active saw).
5. **`public.wire_guard_live_state`** (Per-Operation Debounce & Cooldown State):
   - `operation_id bigint PRIMARY KEY REFERENCES public.operations(id) ON DELETE CASCADE`
   - `machine_code text NOT NULL DEFAULT 'MWS-01'`
   - `consecutive_crit_windows integer NOT NULL DEFAULT 0`
   - `consecutive_multi_crit_windows integer NOT NULL DEFAULT 0`
   - `consecutive_extreme_windows integer NOT NULL DEFAULT 0`
   - `last_sample_ts timestamp without time zone`
   - `last_risk_score numeric NOT NULL DEFAULT 0`
   - `last_risk_level text NOT NULL DEFAULT 'safe'`
   - `last_signals_json jsonb NOT NULL DEFAULT '{}'::jsonb`
   - `last_andon_at timestamp without time zone`
   - `updated_at timestamp without time zone NOT NULL DEFAULT now()`
6. **`public.wire_guard_events`**:
   - `id bigserial PRIMARY KEY`
   - `operation_id bigint REFERENCES public.operations(id) ON DELETE CASCADE`
   - `machine_code text NOT NULL DEFAULT 'MWS-01'`
   - `source text NOT NULL CHECK (source IN ('live', 'csv_ingest'))`
   - `risk_score numeric NOT NULL`
   - `risk_level text NOT NULL CHECK (risk_level IN ('watch', 'warning', 'critical'))`
   - `depth_mm numeric`
   - `signals_json jsonb NOT NULL DEFAULT '{}'::jsonb`
   - `reasons_en text[] NOT NULL DEFAULT '{}'`
   - `reasons_ar text[] NOT NULL DEFAULT '{}'`
   - `recommended_action_en text`
   - `recommended_action_ar text`
   - `andon_call_id bigint REFERENCES public.andon_calls(id) ON DELETE SET NULL`
   - `triggered_at timestamp without time zone NOT NULL DEFAULT now()`
   - `created_at timestamp without time zone NOT NULL DEFAULT now()`
   - Indexes on `(machine_code, triggered_at DESC)` and `(operation_id, triggered_at DESC)`.
7. **RLS & Supabase Realtime Publication**:
   - Standard RLS on `live_telemetry_buffer`, `wire_guard_live_state`, and `wire_guard_events` (`SELECT` for authenticated; write for `admin`/`supervisor`/`operator`; service role bypasses for Edge Agent).
   - Add `andon_calls`, `wire_guard_events`, and `wire_guard_live_state` to `supabase_realtime` publication (guarded with `EXCEPTION WHEN duplicate_object THEN NULL`).

---

### 5.6 Live Telemetry Ingestion API (`POST /api/telemetry/live`) & Edge Agent

#### Live Operation Lifecycle (User Confirmed — Option A)
- Operators open the `running` operation on WireCut OS first (selecting wire, roller groove set, and stone/blocks).
- The Edge Agent streams 5-second Block C telemetry samples (plus optional Block B planned recipe `steps[]` on first sync of a file) to `POST /api/telemetry/live`.
- If no `running` operation exists for `machine_code`, `/api/telemetry/live` returns HTTP `202` `{ ok: false, status: "no_running_operation", message: "..." }` without creating a phantom operation or attaching data to a completed cut. The Edge Agent logs a clear message and retries on the next 5-second poll until the operator starts the cut.
- If the payload includes `steps[]` and the active `running` operation has zero rows in `operation_steps`, `/api/telemetry/live` inserts them once so planned tension & recipe checks work live immediately.

#### API Contract (`app/api/telemetry/live/route.ts`)
- **Authentication**:
  - Primary (Edge Agent): Header `Authorization: Bearer <WIRECUT_LIVE_INGEST_KEY>` verified with `crypto.timingSafeEqual` against `process.env.WIRECUT_LIVE_INGEST_KEY`.
  - Secondary (In-app test / simulator): Authenticated `admin` or `supervisor` session via `requireRole(["admin", "supervisor"])`.
- **Payload (Zod-validated)**:
  ```json
  {
    "machine_code": "MWS-01",
    "operation_id": 142,
    "steps": [
      { "step_no": 1, "feed_pos_mm": 0, "feed_vel_mm_min": 1.6, "line_vel_m_s": 22, "for_length_m": 1300, "back_length_m": 1296, "a1_tension_n": 180, "a2_tension_n": 180 }
    ],
    "samples": [
      {
        "ts": "2026-12-06T14:22:05",
        "channels": {
          "Feed Cutting Position": 1386.2,
          "Feed Velocity": 1.6,
          "Line Velocity": -22.0,
          "Main1 Torque": -58.9,
          "Main2 Torque": -66.4,
          "Main3 Torque": -59.6,
          "Main4 Torque": -56.0,
          "Tension A1": 181.9,
          "Tension A2": 181.5,
          "Dancer A1": -1.28,
          "Dancer A2": 0.02
        }
      }
    ]
  }
  ```
- **Stateless Server Execution Flow (True ~15-Second Stop Latency)**:
  1. Resolve active `running` operation for `machine_code` (or explicit `operation_id`). Return `202` `no_running_operation` if none is open.
  2. If `steps[]` provided and operation currently has no `operation_steps`, insert them once.
  3. Upsert incoming 5-second rows into `live_telemetry_buffer` (`onConflict: "operation_id,ts"`), and prune rows older than `latest_ts - 20 minutes` for that operation.
  4. For each affected minute touched by the incoming batch, fetch all raw 5s rows of that minute from `live_telemetry_buffer` and recompute the **exact** 1-minute `telemetry` bucket (with `Dancer Peak/Std`, `Tension Dev/Imbalance`, `Steady Torque Avg`, `Torque Imbalance`, `aggregateBucketLineVelocity`, `aggregateBucketFeedVelocity`) and upsert into `public.telemetry` (`onConflict: "operation_id,ts"`).
  5. Load the last 18 raw 5s rows (~90 seconds) from `live_telemetry_buffer`, `wire_guard_live_state`, active planned step tension, wire/groove context, and merged machine thresholds (`{ ...plantDefaults, ...machineOverrides }`).
  6. Evaluate `evaluateWireBreakGuard(...)` on the latest 5s/15s sliding window, updating `wire_guard_live_state` (`consecutive_crit_windows`, `consecutive_multi_crit_windows`, `consecutive_extreme_windows`, `last_risk_score`, `last_risk_level`, `last_signals_json`).
  7. If `risk_level` is `warning` or `critical`:
     - Insert row in `wire_guard_events` (`source = 'live'`).
     - If `critical` **and** debounce criteria met **and** cooldown (`wbg_alert_cooldown_min`) elapsed since `last_andon_at` (and no open `wire_break_risk` Andon call exists for this operation):
       - Insert a `critical` **`wire_break_risk`** row into `andon_calls` with `raised_by = 'Wire Break Guard (Auto)'` and clear bilingual notes (depth + exact root cause + `"STOP SAW IMMEDIATELY"`).
       - Link `wire_guard_events.andon_call_id` and update `wire_guard_live_state.last_andon_at`.
  8. Return `{ ok: true, operation_id, samples_buffered, buckets_upserted, risk_score, risk_level, reasons_en, reasons_ar, recommended_action_en, recommended_action_ar, andon_triggered, andon_call_id }`.

#### Edge Agent (`scripts/live-telemetry-agent.mjs`)
- Standalone Node.js (>=18) script with zero external npm dependencies (`node:fs`, `node:path`, `fetch`).
- **Pre-Allocated HMI CSV Compatibility**: Because the saw HMI pre-allocates ~12,600 blank comma rows (`,,,,,`) and populates them live while cutting, the agent **does NOT use naive EOF byte-offset tailing**. Instead, on every 5-second poll it:
  1. Finds the newest `.CSV` file in `--dir`.
  2. Reads a snapshot of the file (with short retry backoff if Windows briefly locks the file during an HMI write).
  3. Parses Block B recipe `steps[]` once per file and skips empty comma rows in Block C.
  4. Tracks a monotonic **timestamp cursor** (`lastSentEpochSec`, with midnight rollover handling matching `lib/machine-log.ts`), sending only newly populated 5-second rows to `/api/telemetry/live`.
  5. Buffers unsent rows in memory with retry backoff during brief factory Wi-Fi/LAN dropouts.
- **Two CLI Modes**:
  1. **Live Watch Mode**: `node scripts/live-telemetry-agent.mjs --dir "C:\SawLogs" --machine MWS-01 --url https://<host>/api/telemetry/live --key <KEY> --interval 5`
  2. **Replay / Simulation Mode**: `node scripts/live-telemetry-agent.mjs --simulate samples/log.CSV --machine MWS-01 --op 1 --speed 12 ...` — replays any real machine CSV in accelerated time so the team can verify live risk gauges, Wallboard takeover, and alarm audio end-to-end immediately.

---

### 5.7 Real-Time Shop-Floor Alerting & UI Surfaces

1. **Global Realtime Stop-Saw Alert Banner (`app/dashboard/components/WireBreakRealtimeBanner.tsx`)**:
   - Mounted once inside `DashboardShell.tsx` so **every logged-in user on every page** (Operators, Engineers, Managers, and TV Wallboard) receives instant alerts.
   - Subscribes via Supabase Realtime to `andon_calls` (`INSERT` / `UPDATE` where `call_type IN ('wire_break_risk', 'wire_break')`) and hydrates any already-open calls on mount.
   - Renders a high-contrast pulsing red top emergency bar showing: Machine Code, Cut #, Depth (`mm`), exact Arabic/English root cause, bold action (**"أوقف الماكينة فوراً / STOP SAW IMMEDIATELY"**), elapsed timer, and 1-click **Acknowledge (تم الاستلام)** / **Resolve (تم المعالجة)** buttons (for `admin`, `supervisor`, `operator`).
   - **Web Audio Alarm**: Synthesizes a clear industrial two-tone chime via `AudioContext` (works offline with zero audio assets). Includes a persistent sound arm/mute toggle stored in `localStorage`.
   - **Browser Notification**: User-initiated toggle calling `Notification.requestPermission()` so engineers in another tab or on mobile PWA receive OS-level alerts immediately.
2. **TV Wallboard Realtime Upgrade (`app/dashboard/wallboard/WallboardClient.tsx`)**:
   - Adds Supabase Realtime subscription on `andon_calls` so the factory TV reacts in `< 2 seconds` instead of waiting for the 60-second refresh interval.
3. **Dedicated Page (`/dashboard/wire-guard`)** (added to Sidebar under Production):
   - **Tab 1 — Live Guard & Alerts**: Per-machine live risk gauges from `wire_guard_live_state` for active `running` operations, open/recent `wire_guard_events`, recent CSV **Near-Miss** operations with direct links to `/dashboard/operations/[id]`, and Edge Agent setup/simulation quick guide.
   - **Tab 2 — Pre-Cut Risk Check**: Interactive form (Machine, Wire, Groove Set, Stone, Planned Feed/Line Speed/Tension) returning instant 0–100 risk breakdown + safe recipe recommendation.
   - **Tab 3 — Pre-Break Forensics & Calibration**: Historical `Wire Break / Splice` operations with 15-minute pre-break signal breakdowns, comparison vs. healthy baseline, `legacy_1m` upgrade indicator + **"Upgrade Archived Logs"** admin action, recommended thresholds table, and 1-click **"Apply Calibrated Thresholds"** (to Plant Defaults or specific Machine).
4. **Live Jobs (`/dashboard/live-jobs`), Operator Log (`/dashboard/operator-log`), Settings & Alert Center**:
   - Running job cards on `/dashboard/live-jobs` display a live Wire Stability Risk badge (`Safe` / `Watch` / `Warning` / `Critical`) with latest Dancer/Tension/Steady Torque values.
   - `/dashboard/operator-log` embeds a compact Pre-Cut Wire Risk advisory card next to `PreCutChecklist` when opening a cut.
   - `/dashboard/settings` adds Wire Break Guard threshold controls (plant defaults + per-machine overrides).
   - `buildSmartAlerts` (`lib/alert-center.ts`) surfaces recent Critical/Warning `wire_guard_events` and CSV Near-Misses in the header Alert Center drawer.

---

## 6. Calls Made by Assistant (For Your Review)

1. **Sub-Minute Live Ring Buffer (`live_telemetry_buffer` + `wire_guard_live_state`)**: Keeps the Vercel API 100% stateless while achieving ~15-second stop-alert latency and exact 1-minute bucket recalculation (`Dancer Std`, `Steady Torque Avg`, `Line Velocity`) without polluting `telemetry.channels`.
2. **Dedicated `'wire_break_risk'` Andon Call Type**: Keeps automated preventive stop alerts completely separate from confirmed `'wire_break'` calls so resolving a prevented break or false alarm never auto-logs a fake `"Wire Break"` stop into `operation_stops` or poisons KPIs/Calibration.
3. **Single-Signal Extreme & 2-Signal Fast-Path Floor Overrides**: Guarantees mathematical consistency between `risk_score`, `risk_level`, and Auto-Andon, while ensuring a catastrophic single-channel failure (e.g., sudden 35+ N tension drop) still triggers a stop alert without needing a second sensor to fail.
4. **Per-Machine Threshold Overrides (`machines.wire_guard_config`)**: Uses plant-wide defaults in `settings.kpi_config` with optional per-machine overrides so multi-saw fleets can tune different saws independently while single-saw setups work out of the box.
5. **Strict `legacy_1m` Guard in Calibration + Archived Log Upgrade**: Prevents older averaged 1-minute logs from skewing Dancer/Torque calibration, while providing an admin action / backfill script to upgrade historical operations from archived `raw-logs` CSVs.
6. **Live Ingestion Authentication**: Uses `WIRECUT_LIVE_INGEST_KEY` (`Authorization: Bearer ...`) with constant-time verification for the headless saw-PC Edge Agent, plus `admin`/`supervisor` session support for in-app testing.
7. **Notification Channels**: Delivered via Supabase Realtime emergency Andon banner across all pages + TV Wallboard + synthesized Web Audio alarm + native Browser Notifications (no third-party SMS/Telegram/WhatsApp services in this phase).
8. **What's Left to the Builder**: Exact visual layout polish, unit/integration test suite (debounce, reversal filtering, floor overrides, calibration legacy exclusion, live API auth & bucket merging), and bilingual i18n keys matching `lib/i18n`.
