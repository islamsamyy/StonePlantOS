# Wire Break Guard & Early Warning System Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build a transparent, physics-based wire-break early-warning and prevention system inside WireCut OS that works immediately on uploaded CSV logs (Near-Miss detection, Pre-Cut Risk Checker, Historical Pre-Break Forensics & Calibration) and supports real-time 5-second live machine streaming with plant-wide instant STOP alerts.

**Architecture:** Extend `lib/machine-log.ts` and `lib/telemetry-summary.ts` to preserve reversal-filtered wire-stability metrics (`Dancer Peak/Std`, `Tension Dev/Imbalance`, `Steady Torque Avg`, `Torque Imbalance`) in 1-minute buckets without altering legacy channel keys. Evaluate both CSV operations and live 5-second streams via a pure deterministic engine (`lib/wire-break-guard.ts`) backed by Postgres migration `024_wire_break_guard.sql` (`live_telemetry_buffer`, `wire_guard_live_state`, `wire_guard_events`, `machines.wire_guard_config`, and isolated `andon_calls.call_type = 'wire_break_risk'`). Deliver sub-2-second shop-floor STOP alerts across all pages and the TV Wallboard via Supabase Realtime + Web Audio + Browser Notifications.

**Tech Stack:** Next.js 16 App Router (TypeScript), React 19, Supabase Postgres (RLS + Realtime), Zod 4, Vitest 4, Node.js (>=18 zero-dep Edge Agent).

**Spec:** `docs/superpowers/specs/2026-12-06-wire-break-guard-design.md`

---

## Global Constraints

- Next.js App Router on Vercel is stateless: sub-minute rolling-window samples (`live_telemetry_buffer`, 20-min retention) and debounce streaks (`wire_guard_live_state`) must persist in Postgres, never in server memory globals.
- Existing `telemetry.channels` keys must remain completely unchanged for backwards compatibility with legacy charts and `legacy_1m` buckets.
- Automated preventive Andon alerts must use `call_type = 'wire_break_risk'` and MUST NEVER auto-insert a `"Wire Break"` stop into `operation_stops` when resolved.
- Calibration MUST strictly exclude `legacy_1m` operations from `Dancer` and `Steady Torque` threshold calculations (only 1-minute-safe Tension metrics may use `legacy_1m`).
- Operators always open the `running` operation first; `POST /api/telemetry/live` never auto-creates phantom operations (returns HTTP `202` `no_running_operation` when none is open for `machine_code`).
- `scripts/live-telemetry-agent.mjs` must have zero external npm dependencies (Node >=18 built-ins only) and must use timestamp-cursor snapshot diffing to handle the HMI's ~12,600 pre-allocated blank comma rows (`,,,,,`).
- Live API authentication must verify `Authorization: Bearer <WIRECUT_LIVE_INGEST_KEY>` using constant-time `crypto.timingSafeEqual`, with authenticated `admin`/`supervisor` session fallback for in-app testing.
- All UI strings must be bilingual Arabic / English (`createL` / `useLocale`) and RTL/LTR compatible.

## Review Focus

1. **Duplicate `Main3 Motor Temp` header & trailing blank comma rows in real HMI CSVs:** Both `lib/machine-log.ts` and `scripts/live-telemetry-agent.mjs` must ignore the ~12,600 trailing blank comma rows (`,,,,,`) and handle midnight timestamp wrap without duplicating or dropping samples (tested in Tasks 3 and 5).
2. **Direction reversal spikes (`±108%` torque, `Line Velocity` crossing zero):** Steady-state cutting torque and imbalance must exclude reversal transition samples (`|Line Velocity| < 0.8 * steadyLineSpeed`) so routine 60-second reversals never trigger false wire-break alerts (tested in Tasks 2 and 3).
3. **Single-channel catastrophic failure vs. brief 5-second glitch:** A single 5-second spike must never fire Auto-Andon, whereas a sustained single-channel extreme failure (e.g. Tension drop `>= 35 N` across `wbg_sustain_windows`) or 2 simultaneous critical signals across 2 consecutive windows must force `risk_score >= 90` and `risk_level = 'critical'` (tested in Task 2).
4. **Resolving a preventive `wire_break_risk` Andon call:** Clicking Resolve on an automated preventive alert must close the Andon call WITHOUT inserting a `"Wire Break"` row into `operation_stops`, leaving confirmed break KPIs and Calibration untouched (tested in Task 1).
5. **Partial-minute live POST merging on stateless Vercel:** Sending twelve separate 5-second POSTs within the same minute must recompute the exact 1-minute `telemetry` bucket (`Dancer Std`, `Steady Torque Avg`, `Line Velocity`) from `live_telemetry_buffer` identically to batch CSV parsing, and prune buffer rows older than 20 minutes (tested in Task 5).

---

## File Structure

### New Files
- `supabase/migrations/024_wire_break_guard.sql` — Schema extensions (`wire_stability`, `wire_guard_config`, `wire_break_risk` check constraint, `live_telemetry_buffer`, `wire_guard_live_state`, `wire_guard_events`, RLS, Realtime publication).
- `lib/wire-break-guard.ts` — Pure deterministic risk engine, signal extractor, live debounce state machine, CSV Near-Miss analyzer, and Pre-Cut Risk Checker.
- `lib/analytics/wire-break-calibration.ts` — Historical 15-min pre-break forensics, `legacy_1m` guard, healthy baseline comparison, and threshold recommender.
- `lib/live-telemetry-ingest.ts` — Pure/injectable live telemetry ingestion processor (auth verification, operation resolution, buffer upsert/prune, exact minute bucket recomputation, guard evaluation, Auto-Andon creation).
- `app/api/telemetry/live/route.ts` — `POST /api/telemetry/live` Next.js route handler.
- `scripts/live-telemetry-agent.mjs` — Zero-dependency Node.js Edge Agent (`--dir` live watch with timestamp-cursor diff + `--simulate` replay).
- `scripts/backfill-wire-stability.ts` — CLI backfill script to upgrade historical operations from archived `raw-logs` CSVs.
- `app/dashboard/components/WireBreakRealtimeBanner.tsx` — Global Realtime emergency STOP banner + Web Audio chime + Browser Notification + Acknowledge/Resolve actions.
- `app/dashboard/wire-guard/page.tsx` — Server page for `/dashboard/wire-guard`.
- `app/dashboard/wire-guard/actions.ts` — Server actions (`applyCalibratedThresholdsAction`, `upgradeArchivedWireLogsAction`).
- `app/dashboard/wire-guard/WireGuardHubClient.tsx` — 3-tab client hub (Live Guard & Alerts, Pre-Cut Risk Check, Pre-Break Forensics & Calibration).
- `tests/wire-break-guard.test.ts` — Unit tests for `lib/wire-break-guard.ts` & config/Andon isolation.
- `tests/wire-stability-ingest.test.ts` — Tests for derived stability channels in `lib/machine-log.ts` & `lib/telemetry-summary.ts` using real `samples/log.CSV`.
- `tests/wire-break-calibration.test.ts` — Tests for pre-break forensics & strict `legacy_1m` exclusion.
- `tests/live-telemetry-api.test.ts` — Tests for `/api/telemetry/live`, auth, 202 wait, buffer bucket merge, debounce Auto-Andon, cooldown, and Edge Agent CSV cursor parser.

### Modified Files
- `lib/database.types.ts` — Add types for `wire_stability`, `wire_guard_config`, `live_telemetry_buffer`, `wire_guard_live_state`, `wire_guard_events`.
- `lib/platform-config.ts` — Add 14 `wbg_*` fields to `kpiConfigSchema`, `wireGuardConfigOverrideSchema`, `resolveWireGuardThresholds`, `MachineRecord.wire_guard_config`, and `"wire_guard"` module key.
- `lib/lean.ts` & `app/dashboard/lean/actions.ts` — Add `'wire_break_risk'` Andon preset and exempt it from auto-logging `"Wire Break"` in `operation_stops`.
- `lib/machine-log.ts` — Export `aggregateMinuteBucketChannels` preserving existing keys + adding derived stability channels.
- `lib/telemetry-summary.ts` — Extend `OperationTelemetrySummaryRow` & `buildOperationTelemetrySummary` with `wire_stability`.
- `app/api/ingest/route.ts` — Persist `wire_stability` and insert CSV Near-Miss events into `wire_guard_events`.
- `lib/alert-center.ts` & `lib/alert-center-server.ts` — Surface Wire Break Guard events and CSV Near-Misses in Smart Alert Center.
- `app/dashboard/components/DashboardShell.tsx` — Mount `<WireBreakRealtimeBanner />` globally across all dashboard pages and Wallboard.
- `app/dashboard/wallboard/WallboardClient.tsx` — Subscribe to Supabase Realtime on `andon_calls` for `< 2s` TV reaction.
- `app/dashboard/components/Sidebar.tsx` & `lib/i18n/dictionaries/common.ts` (plus relevant dictionary files) — Add `/dashboard/wire-guard` nav link and bilingual labels.
- `app/dashboard/live-jobs/page.tsx` — Render live Wire Stability Risk badge on running saw cards.
- `app/dashboard/operator-log/OperatorLogWorkspace.tsx` & `page.tsx` — Embed compact Pre-Cut Wire Risk advisory next to `PreCutChecklist`.
- `app/dashboard/settings/SettingsWorkbench.tsx` & `actions.ts` — Add Wire Break Guard threshold controls (plant defaults + per-machine overrides).

---

### Task 1: Database Migration `024_wire_break_guard.sql`, Types, Config Thresholds & Andon Isolation

**Files:**
- Create: `supabase/migrations/024_wire_break_guard.sql`
- Modify: `lib/database.types.ts`
- Modify: `lib/platform-config.ts:44-265`
- Modify: `lib/lean.ts:361-425`
- Modify: `app/dashboard/lean/actions.ts:183-215`
- Test: `tests/wire-break-guard-config.test.ts`

**Interfaces:**
- Produces:
  - `WireGuardThresholds` (all 14 `wbg_*` numeric fields from `kpiConfigSchema`)
  - `wireGuardConfigOverrideSchema` (partial Zod schema for per-machine overrides)
  - `resolveWireGuardThresholds(kpiConfig: KpiConfig, machineOverride?: Partial<WireGuardThresholds> | null): WireGuardThresholds`
  - `shouldAutoLogAndonStop(callType: string): boolean` (exported from `lib/lean.ts`; returns `false` for `'wire_break_risk'`, `true` for all other Andon types)
  - `ANDON_PRESETS` including `type: "wire_break_risk"`

- [ ] **Step 1: Write failing tests in `tests/wire-break-guard-config.test.ts`**

```ts
import { describe, expect, it } from "vitest";
import {
  kpiConfigSchema,
  resolveWireGuardThresholds,
} from "../lib/platform-config";
import { ANDON_PRESETS, shouldAutoLogAndonStop } from "../lib/lean";

describe("Wire Break Guard config & Andon isolation", () => {
  it("provides exact default wbg_* thresholds in kpiConfigSchema", () => {
    const cfg = kpiConfigSchema.parse({});
    expect(cfg.wbg_dancer_warn).toBe(2.0);
    expect(cfg.wbg_dancer_crit).toBe(3.5);
    expect(cfg.wbg_tension_drift_warn_n).toBe(12);
    expect(cfg.wbg_tension_drift_crit_n).toBe(22);
    expect(cfg.wbg_tension_imbalance_warn_n).toBe(10);
    expect(cfg.wbg_tension_imbalance_crit_n).toBe(18);
    expect(cfg.wbg_steady_torque_warn_pct).toBe(72);
    expect(cfg.wbg_steady_torque_crit_pct).toBe(85);
    expect(cfg.wbg_torque_imbalance_warn_pct).toBe(12);
    expect(cfg.wbg_torque_imbalance_crit_pct).toBe(20);
    expect(cfg.wbg_torque_feed_ratio_warn).toBe(50);
    expect(cfg.wbg_torque_feed_ratio_crit).toBe(65);
    expect(cfg.wbg_sustain_windows).toBe(3);
    expect(cfg.wbg_alert_cooldown_min).toBe(5);
  });

  it("merges per-machine overrides on top of plant defaults", () => {
    const plant = kpiConfigSchema.parse({});
    const merged = resolveWireGuardThresholds(plant, {
      wbg_dancer_crit: 4.2,
      wbg_steady_torque_crit_pct: 88,
    });
    expect(merged.wbg_dancer_crit).toBe(4.2);
    expect(merged.wbg_steady_torque_crit_pct).toBe(88);
    expect(merged.wbg_dancer_warn).toBe(2.0);
  });

  it("registers wire_break_risk Andon preset and never auto-logs operation_stops for it", () => {
    const preset = ANDON_PRESETS.find((p) => p.type === "wire_break_risk");
    expect(preset).toBeDefined();
    expect(shouldAutoLogAndonStop("wire_break_risk")).toBe(false);
    expect(shouldAutoLogAndonStop("wire_break")).toBe(true);
    expect(shouldAutoLogAndonStop("maintenance")).toBe(true);
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run tests/wire-break-guard-config.test.ts` (from `d:\maddi marbl\maadi`)
Expected: FAIL (`resolveWireGuardThresholds` and `shouldAutoLogAndonStop` not exported / missing fields).

- [ ] **Step 3: Create `supabase/migrations/024_wire_break_guard.sql`**

Create idempotent Postgres migration following existing conventions (`015_telemetry_summary.sql` & `023_lean_manufacturing_suite.sql`):
- `ALTER TABLE public.operation_telemetry_summary ADD COLUMN IF NOT EXISTS wire_stability jsonb NOT NULL DEFAULT '{}'::jsonb;`
- `ALTER TABLE public.machines ADD COLUMN IF NOT EXISTS wire_guard_config jsonb;`
- Drop & recreate `andon_calls_call_type_check` constraint on `public.andon_calls` adding `'wire_break_risk'`.
- Create `public.live_telemetry_buffer`, `public.wire_guard_live_state`, and `public.wire_guard_events` with exact columns, constraints, indexes, RLS policies (`get_my_role()`), grants, and `DO $$ ... ALTER PUBLICATION supabase_realtime ADD TABLE ... EXCEPTION WHEN duplicate_object THEN NULL; END $$;`.

- [ ] **Step 4: Update `lib/database.types.ts`, `lib/platform-config.ts`, `lib/lean.ts`, and `app/dashboard/lean/actions.ts`**

- In `lib/database.types.ts`: add `wire_stability` to `operation_telemetry_summary`, `wire_guard_config` to `machines`, and full `Row/Insert/Update` table definitions for `live_telemetry_buffer`, `wire_guard_live_state`, and `wire_guard_events`.
- In `lib/platform-config.ts`: add the 14 `wbg_*` fields with exact defaults to `kpiConfigSchema`, export `WireGuardThresholds`, `wireGuardConfigOverrideSchema`, `resolveWireGuardThresholds(...)`, add `wire_guard_config?: Partial<WireGuardThresholds> | null` to `MachineRecord`, and add `"wire_guard"` to `MODULE_KEYS` & `featureFlagsSchema`. Also update `lib/platform-config-server.ts` if `getMachinesRegistry` projects columns explicitly so `wire_guard_config` is included.
- In `lib/lean.ts`: extend `AndonPreset["type"]` union with `"wire_break_risk"`, append the `wire_break_risk` preset (`labelEn: "Wire Break Risk (Auto)"`, `labelAr: "خطر انقطاع سلك وشيك"`, `defaultSeverity: "critical"`, `stopCategory: "Tension / Sensor Check"`), and export `shouldAutoLogAndonStop(callType: string): boolean`.
- In `app/dashboard/lean/actions.ts:183-207`: guard the auto-insert into `operation_stops` with `if (row.operation_id && shouldAutoLogAndonStop(row.call_type))`.

- [ ] **Step 5: Run tests to verify pass**

Run: `npx vitest run tests/wire-break-guard-config.test.ts tests/platform-config.test.ts`
Expected: PASS (all tests green).

- [ ] **Step 6: Commit**

```bash
git add supabase/migrations/024_wire_break_guard.sql lib/database.types.ts lib/platform-config.ts lib/platform-config-server.ts lib/lean.ts app/dashboard/lean/actions.ts tests/wire-break-guard-config.test.ts
git commit -m "feat(wire-guard): add schema migration 024, thresholds config, and wire_break_risk Andon isolation"
```

---

### Task 2: Physics-Based Wire Break Guard Engine (`lib/wire-break-guard.ts`)

**Files:**
- Create: `lib/wire-break-guard.ts`
- Test: `tests/wire-break-guard.test.ts`

**Interfaces:**
- Consumes: `WireGuardThresholds` (`lib/platform-config.ts`), `predictWireRemainingLife` (`lib/wire-life.ts`), `RiskTier` (`lib/analytics/groove-intelligence.ts`).
- Produces:
  - Types: `WireGuardRiskLevel = "safe" | "watch" | "warning" | "critical"`, `SignalSeverity = "normal" | "warn" | "crit" | "extreme"`, `StabilityResolution = "high_res_5s" | "legacy_1m"`, `WindowStabilitySignals`, `WireGuardContext`, `WireGuardEvaluation`, `LiveDebounceState`, `LiveDebounceResult`, `WireStabilitySummary`, `NearMissEvent`, `PreCutRiskInput`, `PreCutRiskResult`.
  - Functions:
    - `extractWindowStabilitySignals(samples: Array<{ ts: string; channels: Record<string, number> }>, plannedTensionN?: number | null): WindowStabilitySignals`
    - `evaluateWireBreakWindow(signals: WindowStabilitySignals, thresholds: WireGuardThresholds, context?: WireGuardContext): WireGuardEvaluation`
    - `advanceLiveDebounceState(prev: LiveDebounceState, evaluation: WireGuardEvaluation, thresholds: WireGuardThresholds, nowIso: string): LiveDebounceResult`
    - `evaluateOperationStabilitySeries(points: Array<{ ts: string; channels: Record<string, number> }>, steps: Array<{ feed_pos_mm?: number | null; a1_tension_n?: number | null; a2_tension_n?: number | null }>, thresholds: WireGuardThresholds, context?: WireGuardContext): WireStabilitySummary`
    - `evaluatePreCutWireRisk(input: PreCutRiskInput): PreCutRiskResult`

- [ ] **Step 1: Write failing tests in `tests/wire-break-guard.test.ts`**

Test cases (covering all Review Focus physics & debounce rules):
1. **Active-cutting gate**: stopped (`Feed Velocity = 0`) and retracting (`Feed Velocity = -5`) windows return `riskScore: 0`, `riskLevel: "safe"`, `activeCutting: false`, and reset live debounce streaks to `0`.
2. **Reversal exclusion**: raw 5s samples containing a direction reversal (`Line Velocity = -0.8`, `Main1..4 Torque = -108`) alongside steady cutting (`Line Velocity = -22`, `Main1..4 Torque = -58`) compute `steadyTorqueAvgPct` ≈ `58` (NOT `108`) and evaluate as `safe`.
3. **Single-signal floor consistency**:
   - Single signal at `warn` (e.g., `dancerPeak = 2.2`) → `riskScore >= 45`, `riskLevel === "watch"`.
   - Single signal at `crit` (e.g., `dancerPeak = 3.8`) → `riskScore >= 70`, `riskLevel === "warning"`, includes bilingual feed-reduction action.
   - Single signal at `extreme` (e.g., `tensionDriftN = 38`) → `hasExtremeSignal === true`; after `wbg_sustain_windows` (`3`) consecutive windows in `advanceLiveDebounceState`, forces `effectiveRiskScore >= 90`, `effectiveRiskLevel === "critical"`, `shouldTriggerAndon === true`.
4. **2-signal fast path & anti-false-alarm debounce**:
   - A single isolated 5s spike (`2` signals at `crit` for only `1` window) does NOT fire `shouldTriggerAndon`.
   - On the `2nd` consecutive window with `>= 2` independent signals at `crit` (e.g., `dancerPeak = 3.8` + `tensionDriftN = 24`), `advanceLiveDebounceState` forces `effectiveRiskScore >= 90`, `effectiveRiskLevel === "critical"`, `shouldTriggerAndon === true`.
   - Cooldown: a subsequent critical window within `wbg_alert_cooldown_min` (`5` min) returns `shouldTriggerAndon === false` with `suppressedByCooldown === true`.
5. **Legacy 1-min fallback**: buckets lacking derived keys report `resolution === "legacy_1m"` and do not misclassify reversal peak torque (`108%`) as steady cutting overload.
6. **Pre-Cut Risk Checker**: wire with `20%` remaining bead life, `2` prior breaks, `overdue` groove set, and proposed `Feed Velocity = 2.0` vs stone break-free benchmark `1.6` returns `riskLevel === "critical"` (or `"warning"`) with concrete reduced `recommendedFeedVelMmMin`.

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run tests/wire-break-guard.test.ts`
Expected: FAIL (`Cannot find module '../lib/wire-break-guard'`).

- [ ] **Step 3: Implement `lib/wire-break-guard.ts`**

Implement the exact exported functions and types per spec §5.2 & §5.4:
- Channel matching uses case-insensitive regexes matching `lib/machine-log.ts` (`/^dancer a1/i`, `/^tension a1/i`, `/^main([1-4])\s+torque/i`, `/^feed (?:actual )?vel/i`, `/^line (?:actual )?vel/i`, `/^feed cutting pos/i`).
- Reversal filter for raw samples: compute steady line speed (`p90` of `|Line Velocity| > 1.0`), include sample in steady torque stats only when `Feed Velocity > 0.005` AND `|Line Velocity| >= 0.8 * steadyLineSpeed`.
- Score calculation + floor overrides + bilingual `reasons_en` / `reasons_ar` + `recommended_action_en` / `recommended_action_ar`.
- `advanceLiveDebounceState` returns `{ nextState, effectiveRiskScore, effectiveRiskLevel, shouldTriggerAndon, suppressedByCooldown }`.

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run tests/wire-break-guard.test.ts`
Expected: PASS (all tests green).

- [ ] **Step 5: Commit**

```bash
git add lib/wire-break-guard.ts tests/wire-break-guard.test.ts
git commit -m "feat(wire-guard): implement physics-based wire break guard engine and pre-cut risk evaluator"
```

---

### Task 3: Telemetry Stability Preservation in `machine-log.ts`, `telemetry-summary.ts`, Ingest & Backfill

**Files:**
- Modify: `lib/machine-log.ts:2240-2310`
- Modify: `lib/telemetry-summary.ts:20-150`
- Modify: `app/api/ingest/route.ts` (around telemetry summary upsert)
- Create: `scripts/backfill-wire-stability.ts`
- Test: `tests/wire-stability-ingest.test.ts`

**Interfaces:**
- Consumes: `evaluateOperationStabilitySeries`, `WireStabilitySummary` (`lib/wire-break-guard.ts`), `kpiConfigSchema`, `resolveWireGuardThresholds` (`lib/platform-config.ts`).
- Produces:
  - `aggregateMinuteBucketChannels(rawSamples: Array<Record<string, number>>, plannedTensionN?: number | null): Record<string, number>` exported from `lib/machine-log.ts` (reused identically by Task 5 `/api/telemetry/live`!).
  - `OperationTelemetrySummaryRow.wire_stability: WireStabilitySummary | null` in `lib/telemetry-summary.ts`.

- [ ] **Step 1: Write failing tests in `tests/wire-stability-ingest.test.ts`**

Read real `samples/log.CSV` and assert:
1. `parseMachineLogCsv` keeps all existing keys (`Feed Velocity`, `Line Velocity`, `Main1 Torque`, `Tension A1`, `Dancer A1`, etc.) intact AND emits derived stability keys (`Dancer A1 Peak`, `Dancer A1 Std`, `Dancer A2 Peak`, `Dancer A2 Std`, `Tension A1 Dev`, `Tension A2 Dev`, `Tension Imbalance`, `Steady Torque Avg`, `Torque Imbalance`).
2. On `samples/log.CSV`, `Dancer A1 Peak` is `> 1.5` (not canceled to ~0), `Dancer A1 Std > 0.5`, and `Steady Torque Avg` is between `50` and `70` (proving the `-108%` / `+106%` reversal spikes were stripped out).
3. `aggregateMinuteBucketChannels` produces identical channel output whether called on a slice of raw 5s samples directly or through `parseMachineLogCsv`.
4. `buildOperationTelemetrySummary` populates `wire_stability` with `resolution: "high_res_5s"`, valid `max_dancer_peak`, `steady_torque_avg_pct`, and `peak_risk_score`.

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run tests/wire-stability-ingest.test.ts`
Expected: FAIL (`aggregateMinuteBucketChannels` not exported / derived keys missing).

- [ ] **Step 3: Implement `aggregateMinuteBucketChannels` in `lib/machine-log.ts` and extend `lib/telemetry-summary.ts` & `app/api/ingest/route.ts`**

- In `lib/machine-log.ts`:
  - Export `aggregateMinuteBucketChannels(rawSamples, plannedTensionN)` implementing the exact existing per-channel aggregation (`peakTorques`, `maxTemps`, `aggregateBucketLineVelocity`, `aggregateBucketFeedVelocity`, mean for others) PLUS the derived keys from Spec §5.1 (`Dancer A1/A2 Peak`, `Dancer A1/A2 Std`, `Tension A1/A2 Dev`, `Tension Imbalance`, `Steady Torque Avg`, `Torque Imbalance`).
  - Refactor `parseMachineLogCsv` bucket assembly loop (`lines 2269-2300`) to delegate to `aggregateMinuteBucketChannels`, looking up the matching planned step tension for each bucket's cutting depth (fallback `180`).
- In `lib/telemetry-summary.ts`:
  - Add `wire_stability?: WireStabilitySummary | null` to `OperationTelemetrySummaryRow`.
  - Compute `wire_stability` inside `buildOperationTelemetrySummary` via `evaluateOperationStabilitySeries` (accepting optional `thresholds?: WireGuardThresholds` with default `kpiConfigSchema.parse({})`).
- In `app/api/ingest/route.ts`:
  - Pass resolved machine thresholds to `buildOperationTelemetrySummary` and include `wire_stability` in the `operation_telemetry_summary` upsert.
  - When `wire_stability.near_miss_events.length > 0`, delete prior `source = 'csv_ingest'` events for that `operation_id` and insert the newly detected Near-Miss `wire_guard_events` (`source: "csv_ingest"`).
- Create `scripts/backfill-wire-stability.ts` (following `scripts/backfill-telemetry-summary.ts`): iterates historical operations that have a `raw-logs` storage path in `upload_batches` (or existing `telemetry`), re-parses archived CSVs with `parseMachineLogCsv` to refresh `telemetry` stability channels and `operation_telemetry_summary.wire_stability`.

- [ ] **Step 4: Run tests to verify pass**

Run: `npx vitest run tests/wire-stability-ingest.test.ts tests/machine-log.test.ts tests/ingest.test.ts`
Expected: PASS (zero regressions in existing `machine-log` & `ingest` tests + new tests pass).

- [ ] **Step 5: Commit**

```bash
git add lib/machine-log.ts lib/telemetry-summary.ts app/api/ingest/route.ts scripts/backfill-wire-stability.ts tests/wire-stability-ingest.test.ts
git commit -m "feat(wire-guard): preserve 5s wire stability signals in telemetry buckets, summaries, and ingest"
```

---

### Task 4: Historical Pre-Break Forensics & Calibration Engine (`lib/analytics/wire-break-calibration.ts`)

**Files:**
- Create: `lib/analytics/wire-break-calibration.ts`
- Test: `tests/wire-break-calibration.test.ts`

**Interfaces:**
- Consumes: `WireGuardThresholds` (`lib/platform-config.ts`), `extractWindowStabilitySignals`, `StabilityResolution` (`lib/wire-break-guard.ts`).
- Produces:
  - Types: `CalibrationBreakInput`, `CalibrationOperationTelemetry`, `PreBreakForensicCase`, `ChannelCalibrationStat`, `WireBreakCalibrationReport`.
  - Functions:
    - `isConfirmedWireBreakStop(category: string | null | undefined): boolean`
    - `extractPreBreakWindow(points: Array<{ ts: string; channels: Record<string, number> }>, stoppedAtIsoOrTime: string, windowMin?: number): Array<{ ts: string; channels: Record<string, number> }>`
    - `computeWireBreakCalibration(args: { breakStops: CalibrationBreakInput[]; telemetryByOp: Map<number, CalibrationOperationTelemetry>; currentThresholds: WireGuardThresholds; machineCode?: string | null }): WireBreakCalibrationReport`

- [ ] **Step 1: Write failing tests in `tests/wire-break-calibration.test.ts`**

Test cases:
1. `extractPreBreakWindow` selects strictly active-cutting points in `[stopped_at - 15 min, stopped_at)` and handles overnight midnight rollover cleanly.
2. **Strict `legacy_1m` exclusion (Review Focus)**: when all break ops are `legacy_1m` (having `Dancer A1 = 0.02` and `Main1 Torque = 108` without derived keys), `recommendedThresholds` keeps `wbg_dancer_*` and `wbg_steady_torque_*` at `currentThresholds` (marked `calibrated: false, skippedLegacyCount: N`), while calibrating `wbg_tension_drift_*` and `wbg_tension_imbalance_*` when Tension data is present.
3. **High-res 5s calibration**: given 4 `high_res_5s` break ops with elevated pre-break Dancer (`3.2–4.0`) & Steady Torque (`80–86%`) vs healthy baseline (`Dancer <= 1.4`, `Steady Torque <= 62%`), computes separated `warn`/`crit` recommendations bounded within schema min/max, `confidence: "medium"`, and per-break `PreBreakForensicCase` summaries.
4. `isConfirmedWireBreakStop` matches `"Wire Break / Splice"` and `"Wire Break"`, and rejects `"Tension / Sensor Check"` and `"Coolant / Water"`.

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run tests/wire-break-calibration.test.ts`
Expected: FAIL (`Cannot find module`).

- [ ] **Step 3: Implement `lib/analytics/wire-break-calibration.ts`**

Implement `isConfirmedWireBreakStop`, `extractPreBreakWindow`, percentile helper (`p50`, `p75`, `p90`, `p95`), and `computeWireBreakCalibration`:
- Separates `highResBreaks` vs `legacyBreaks` by checking for derived stability keys (`Dancer A1 Peak` / `Steady Torque Avg`).
- For each calibratable channel, computes healthy p90/p95 and pre-break p50/p75; sets `warn` between healthy p95 and pre-break p50, and `crit` near pre-break p75 (clamped to safe physical bounds and enforcing `warn < crit`).
- Confidence tiers: `low` (`< 3` high-res breaks), `medium` (`3–9`), `high` (`>= 10`).

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run tests/wire-break-calibration.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add lib/analytics/wire-break-calibration.ts tests/wire-break-calibration.test.ts
git commit -m "feat(wire-guard): add historical 15-min pre-break forensics and legacy-safe calibration engine"
```

---

### Task 5: Live Telemetry Ingestion API (`POST /api/telemetry/live`) & Edge Agent (`scripts/live-telemetry-agent.mjs`)

**Files:**
- Create: `lib/live-telemetry-ingest.ts`
- Create: `app/api/telemetry/live/route.ts`
- Create: `scripts/live-telemetry-agent.mjs`
- Modify: `.env.example` (document `WIRECUT_LIVE_INGEST_KEY`)
- Test: `tests/live-telemetry-api.test.ts`

**Interfaces:**
- Consumes: `aggregateMinuteBucketChannels` (`lib/machine-log.ts`), `extractWindowStabilitySignals`, `evaluateWireBreakWindow`, `advanceLiveDebounceState` (`lib/wire-break-guard.ts`), `resolveWireGuardThresholds` (`lib/platform-config.ts`).
- Produces:
  - `verifyLiveIngestBearer(authHeader: string | null, expectedKey: string | undefined): boolean` (constant-time `timingSafeEqual`)
  - `liveTelemetryPayloadSchema` (Zod schema)
  - `processLiveTelemetryBatch(deps, payload)` returning `{ httpStatus: 200 | 202, body: LiveTelemetryIngestResponse }`
  - `POST /api/telemetry/live` route
  - `scripts/live-telemetry-agent.mjs` exporting `parseLiveCsvSnapshot(csvText, lastSentEpochSec)` (when imported in tests) and running CLI when invoked directly.

- [ ] **Step 1: Write failing tests in `tests/live-telemetry-api.test.ts`**

Test cases:
1. `verifyLiveIngestBearer` returns `true` for exact Bearer match, `false` for wrong key, different length, or missing env var.
2. `processLiveTelemetryBatch` returns `httpStatus: 202` and `body.status === "no_running_operation"` when no `running` operation exists for `machine_code` (never creates an operation).
3. **Partial-minute buffer merge (Review Focus)**: sending 2 sequential 5s batches inside the same minute buffers both rows in `live_telemetry_buffer`, recomputes the exact 1-minute `telemetry` bucket using all buffered rows of that minute, prunes buffer rows older than 20 min, and inserts Block B `steps[]` once when the running op has 0 steps.
4. **Live Debounce -> Auto-Andon `wire_break_risk` & Cooldown**: sending sustained critical samples triggers exactly ONE `andon_calls` insert with `call_type: "wire_break_risk"`, `severity: "critical"`, `raised_by: "Wire Break Guard (Auto)"`, links `wire_guard_events.andon_call_id`, and suppresses duplicate Auto-Andon calls during the cooldown window.
5. **Edge Agent pre-allocated CSV cursor (Review Focus)**: `parseLiveCsvSnapshot` on `samples/log.CSV` extracts Block B `steps` (`>= 9` steps), extracts the 20 populated Block C samples while ignoring all `12,629` trailing blank comma rows (`,,,,,`), and on a second call with `lastSentEpochSec` returns `0` rows until a new row with a later timestamp is filled into a previously blank line.

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run tests/live-telemetry-api.test.ts`
Expected: FAIL (`Cannot find module`).

- [ ] **Step 3: Implement `lib/live-telemetry-ingest.ts`, `app/api/telemetry/live/route.ts`, `scripts/live-telemetry-agent.mjs`, and `.env.example`**

- `lib/live-telemetry-ingest.ts`: dependency-injected pure orchestration layer so unit tests run against mock DB adapters while `app/api/telemetry/live/route.ts` passes `createServiceRoleClient()`.
- `app/api/telemetry/live/route.ts`: checks `verifyLiveIngestBearer`, falling back to `requireRole(["admin", "supervisor"])` when no Bearer header is sent; validates payload with `liveTelemetryPayloadSchema`; executes `processLiveTelemetryBatch`; returns JSON with `httpStatus` (`200` or `202`).
- `scripts/live-telemetry-agent.mjs`: zero-dep ESM script supporting `--dir`, `--machine`, `--url`, `--key`, `--interval` (default `5`), `--op` (optional), and `--simulate <path>` + `--speed <multiplier>`. Uses safe retry on `EBUSY`/`EACCES` read errors and monotonic timestamp cursor with midnight rollover.

- [ ] **Step 4: Run tests to verify pass**

Run: `npx vitest run tests/live-telemetry-api.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add lib/live-telemetry-ingest.ts app/api/telemetry/live/route.ts scripts/live-telemetry-agent.mjs .env.example tests/live-telemetry-api.test.ts
git commit -m "feat(wire-guard): add live telemetry ingestion API and zero-dep Edge Agent"
```

---

### Task 6: Global Realtime STOP Banner, Wallboard Realtime Upgrade & Alert Center Integration

**Files:**
- Create: `app/dashboard/components/WireBreakRealtimeBanner.tsx`
- Modify: `app/dashboard/components/DashboardShell.tsx`
- Modify: `app/dashboard/wallboard/WallboardClient.tsx`
- Modify: `lib/alert-center.ts`
- Modify: `lib/alert-center-server.ts`
- Test: `tests/alert-center.test.ts`

**Interfaces:**
- Consumes: `acknowledgeAndonCallAction`, `resolveAndonCallAction` (`app/dashboard/lean/actions.ts`), `createClient` (`lib/supabase/client.ts`), `SmartAlertInputs` (`lib/alert-center.ts`).
- Produces:
  - `WireBreakRealtimeBanner` client component (mounted in `DashboardShell` so operators, engineers, managers, and TV wallboard all receive `< 2s` visual + Web Audio + Browser Notification alerts).
  - `SmartAlertInputs.wireGuardEvents` optional field in `lib/alert-center.ts`.

- [ ] **Step 1: Add failing test cases in `tests/alert-center.test.ts`**

Add tests asserting `buildSmartAlerts` converts `wireGuardEvents` (`critical` live stop risk and `warning` CSV Near-Miss) into localized (`en` & `ar`) `SmartAlert` entries linking to `/dashboard/wire-guard` (or `/dashboard/operations/[id]`) with correct severity ranking.

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run tests/alert-center.test.ts`
Expected: FAIL (new `wireGuardEvents` input not handled yet).

- [ ] **Step 3: Implement `WireBreakRealtimeBanner.tsx`, wire `DashboardShell.tsx` & `WallboardClient.tsx`, and update `alert-center.ts` / `alert-center-server.ts`**

- `WireBreakRealtimeBanner.tsx`:
  - Fetches currently `open` / `acknowledged` `andon_calls` where `call_type IN ('wire_break_risk', 'wire_break')` on mount and subscribes via Supabase Realtime channel `"wire-break-guard-global"` to `postgres_changes` (`INSERT` / `UPDATE` on `public.andon_calls`).
  - Synthesizes a 2-tone Web Audio API chime (`880Hz` -> `660Hz`) via `window.AudioContext` when a new `open` critical call arrives and sound is armed (`localStorage` key `"wirecut:wbg-sound-armed"`).
  - Provides visible Sound Arm/Mute toggle + optional Browser Notification toggle (`Notification.requestPermission()`), plus 1-click **Acknowledge / تم الاستلام** and **Resolve / تم المعالجة** buttons when `profile.role` is in `['admin', 'supervisor', 'operator']`.
- `DashboardShell.tsx`: mount `<WireBreakRealtimeBanner userRole={profile.role} />` inside the shell wrapper (renders both in standard dashboard mode and chromeless Wallboard mode, skipped only on `/print` routes).
- `WallboardClient.tsx`: add Supabase Realtime subscription on `andon_calls` calling `router.refresh()` immediately on `INSERT`/`UPDATE` so factory TVs update in `< 2s` instead of waiting for the 60s timer.
- `lib/alert-center.ts` & `lib/alert-center-server.ts`: query recent 20 `wire_guard_events` (last 7 days) and pass into `buildSmartAlerts`.

- [ ] **Step 4: Run tests to verify pass**

Run: `npx vitest run tests/alert-center.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add app/dashboard/components/WireBreakRealtimeBanner.tsx app/dashboard/components/DashboardShell.tsx app/dashboard/wallboard/WallboardClient.tsx lib/alert-center.ts lib/alert-center-server.ts tests/alert-center.test.ts
git commit -m "feat(wire-guard): add global Realtime STOP banner, Web Audio alarm, Wallboard Realtime, and Alert Center feed"
```

---

### Task 7: Dedicated Wire Break Guard Hub (`/dashboard/wire-guard`), Server Actions, Sidebar & i18n

**Files:**
- Create: `app/dashboard/wire-guard/page.tsx`
- Create: `app/dashboard/wire-guard/actions.ts`
- Create: `app/dashboard/wire-guard/WireGuardHubClient.tsx`
- Modify: `app/dashboard/components/Sidebar.tsx`
- Modify: `lib/i18n/dictionaries/common.ts` (and verify `tests/i18n.test.ts`)

**Interfaces:**
- Consumes: `evaluatePreCutWireRisk` (`lib/wire-break-guard.ts`), `computeWireBreakCalibration` (`lib/analytics/wire-break-calibration.ts`), `resolveWireGuardThresholds` (`lib/platform-config.ts`), `predictWireRemainingLife` (`lib/wire-life.ts`), `computeGrooveSetHealth` (`lib/analytics/groove-intelligence.ts`), `parseMachineLogCsv` (`lib/machine-log.ts`), `buildOperationTelemetrySummary` (`lib/telemetry-summary.ts`).
- Produces:
  - Route `/dashboard/wire-guard` with 3 tabs (Live Guard & Alerts, Pre-Cut Risk Check, Pre-Break Forensics & Calibration).
  - Server actions:
    - `applyCalibratedThresholdsAction({ scope: "plant" | string, thresholds: Partial<WireGuardThresholds> })` (`admin`/`supervisor` only; updates `settings.kpi_config` or `machines.wire_guard_config` and revalidates).
    - `upgradeArchivedWireLogsAction({ limit?: number })` (`admin`/`supervisor` only; downloads archived CSVs from `raw-logs` for `legacy_1m` wire-break operations, re-computes `telemetry` stability channels & `operation_telemetry_summary.wire_stability`, returns `{ ok, upgradedCount, skippedCount, message }`).

- [ ] **Step 1: Add i18n navigation key (`nav.item.wireGuard`) in `lib/i18n/dictionaries/common.ts` and add nav link to `Sidebar.tsx`**

- Add `nav.item.wireGuard` (`en: "Wire Break Guard"`, `ar: "حماية انقطاع السلك"`) to both English and Arabic dictionaries.
- Add `{ labelKey: "nav.item.wireGuard", href: "/dashboard/wire-guard", icon: "shield_with_heart" }` (or `"gpp_maybe"` / `"security"`) to `NAV_SECTIONS[0]` (Production) in `Sidebar.tsx`, right below `liveJobs`.

- [ ] **Step 2: Implement `app/dashboard/wire-guard/actions.ts`**

Implement `applyCalibratedThresholdsAction` (Zod-validated via `wireGuardConfigOverrideSchema`, role-checked `["admin", "supervisor"]`) and `upgradeArchivedWireLogsAction` (role-checked `["admin", "supervisor"]`, processes up to 10 legacy wire-break ops per invocation to stay safely within serverless timeouts).

- [ ] **Step 3: Implement `app/dashboard/wire-guard/page.tsx` and `WireGuardHubClient.tsx`**

- Server page loads in parallel: active machines, `platformConfig`, running operations + `wire_guard_live_state`, recent `wire_guard_events`, open `andon_calls` (`wire_break_risk`/`wire_break`), recent `operation_telemetry_summary` with `wire_stability`, active `wires` + `wire_kpis`, active `roller_groove_sets`, `stone_kpis`, confirmed wire-break `operation_stops`, and telemetry for break operations + sample healthy ops for `computeWireBreakCalibration`.
- `WireGuardHubClient.tsx` renders 3 bilingual tabs:
  1. **Live Guard & Alerts**: Realtime-subscribed live gauges per active machine, active alerts list, recent CSV Near-Misses table with links to `/dashboard/operations/[id]`, and copyable Edge Agent CLI commands (Live Watch + `--simulate`).
  2. **Pre-Cut Risk Check**: Machine / Wire / Groove Set / Stone / Planned Feed & Tension inputs running `evaluatePreCutWireRisk` live in the browser with visual 0–100 gauge, risk drivers, and safe recipe recommendation.
  3. **Pre-Break Forensics & Calibration**: Scope selector (All / per-machine), confidence badge, `legacy_1m` upgrade banner + Admin button, per-break 15-minute precursor breakdown cards, current vs. recommended thresholds diff table, and 1-click **"Apply Calibrated Thresholds"** button.

- [ ] **Step 4: Run i18n and typecheck tests**

Run: `npx vitest run tests/i18n.test.ts && npm run typecheck`
Expected: PASS (0 TS errors, all i18n keys balanced).

- [ ] **Step 5: Commit**

```bash
git add app/dashboard/wire-guard/ app/dashboard/components/Sidebar.tsx lib/i18n/
git commit -m "feat(wire-guard): build /dashboard/wire-guard hub with live gauges, pre-cut checker, and calibration UI"
```

---

### Task 8: Operator Log Pre-Cut Advisory, Live Jobs Risk Badge & Settings Threshold Controls

**Files:**
- Modify: `app/dashboard/operator-log/page.tsx` & `app/dashboard/operator-log/OperatorShiftForm.tsx` (or `OperatorLogWorkspace.tsx`)
- Modify: `app/dashboard/live-jobs/page.tsx`
- Modify: `app/dashboard/settings/page.tsx`, `app/dashboard/settings/SettingsWorkbench.tsx`, `app/dashboard/settings/actions.ts`

**Interfaces:**
- Consumes: `evaluatePreCutWireRisk` (`lib/wire-break-guard.ts`), `resolveWireGuardThresholds`, `wireGuardConfigOverrideSchema` (`lib/platform-config.ts`).

- [ ] **Step 1: Add live Wire Stability Risk badge to running saw cards in `app/dashboard/live-jobs/page.tsx`**

Query `wire_guard_live_state` for `runningIds` (gracefully ignoring if table is empty), and display a color-coded risk pill (`Safe` / `Watch` / `Warning` / `Critical`) with score, Dancer Peak, and Steady Torque alongside a link to `/dashboard/wire-guard`.

- [ ] **Step 2: Embed compact Pre-Cut Wire Risk advisory card in `/dashboard/operator-log`**

Pass active wire life + prior wire breaks + active groove wear stages + stone speed benchmarks into the operator cut form; render a compact, non-blocking bilingual risk banner directly above/beside `PreCutChecklist` whenever a wire or groove set is selected (highlighting high risk with safe feed guidance and linking to `/dashboard/wire-guard?tab=precut`).

- [ ] **Step 3: Add Wire Break Guard Threshold Controls in `/dashboard/settings`**

Add a "Wire Break Guard Thresholds" subsection inside KPI Settings in `SettingsWorkbench.tsx` (editing the 14 `wbg_*` plant defaults via existing `saveKpiConfigAction`) plus a per-machine override selector/editor calling `saveMachineWireGuardConfigAction` in `app/dashboard/settings/actions.ts`.

- [ ] **Step 4: Run typecheck & lint**

Run: `npm run typecheck && npm run lint`
Expected: PASS with 0 errors.

- [ ] **Step 5: Commit**

```bash
git add app/dashboard/live-jobs/ app/dashboard/operator-log/ app/dashboard/settings/
git commit -m "feat(wire-guard): integrate live risk badges, operator pre-cut advisory, and settings thresholds"
```

---

### Task 9: Full Verification Suite & Edge Agent Simulation Dry-Run

**Files:**
- Verify all tests, build, and CLI parser across `d:\maddi marbl\maadi`.

- [ ] **Step 1: Run complete unit & integration test suite**

Run: `npm test`
Expected: ALL test files PASS with 0 failures.

- [ ] **Step 2: Run TypeScript typecheck, ESLint, and Next.js production build**

Run: `npm run typecheck && npm run lint && npm run build`
Expected: Exit code 0 with zero type/lint/build errors.

- [ ] **Step 3: Smoke-test `scripts/live-telemetry-agent.mjs` dry-run against `samples/log.CSV`**

Run: `node scripts/live-telemetry-agent.mjs --simulate samples/log.CSV --dry-run`
Expected: Parses Block B steps + 20 populated Block C samples while cleanly skipping all 12,629 trailing blank comma rows, printing sample summary with exit code 0.

- [ ] **Step 4: Final status check**

Run: `git status`
Expected: Clean working tree with all Wire Break Guard tasks committed cleanly.
