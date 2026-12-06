import { timingSafeEqual } from "node:crypto";
import { z } from "zod";
import { aggregateMinuteBucketChannels } from "./machine-log";
import {
  kpiConfigSchema,
  resolveWireGuardThresholds,
  type WireGuardThresholds,
} from "./platform-config";
import {
  advanceLiveDebounceState,
  createInitialDebounceState,
  evaluateWireBreakWindow,
  extractWindowStabilitySignals,
  type LiveDebounceState,
  type WireGuardRiskLevel,
} from "./wire-break-guard";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database, Json } from "./database.types";

const liveStepSchema = z.object({
  step_no: z.coerce.number().int().positive(),
  feed_pos_mm: z.coerce.number().min(0),
  feed_vel_mm_min: z.coerce.number().min(0),
  line_vel_m_s: z.coerce.number().min(0),
  for_length_m: z.coerce.number().min(0).default(0),
  back_length_m: z.coerce.number().min(0).default(0),
  a1_tension_n: z.coerce.number().min(0).nullable().optional(),
  a2_tension_n: z.coerce.number().min(0).nullable().optional(),
  b1_tension_n: z.coerce.number().min(0).nullable().optional(),
  b2_tension_n: z.coerce.number().min(0).nullable().optional(),
});

const liveSampleSchema = z.object({
  ts: z
    .string()
    .trim()
    .regex(
      /^\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}:\d{2}/,
      "Sample timestamp must be ISO YYYY-MM-DDTHH:MM:SS"
    ),
  channels: z.record(z.string(), z.number().finite()),
});

export const liveTelemetryPayloadSchema = z.object({
  machine_code: z.string().trim().min(1).max(40).default("MWS-01"),
  operation_id: z.coerce.number().int().positive().optional(),
  steps: z.array(liveStepSchema).max(64).optional(),
  samples: z.array(liveSampleSchema).min(1).max(200),
});

export type LiveTelemetryPayload = z.infer<typeof liveTelemetryPayloadSchema>;
export type LiveStepInput = z.infer<typeof liveStepSchema>;

export interface LiveTelemetryIngestResponse {
  ok: boolean;
  status: "ingested" | "no_running_operation";
  message?: string;
  operation_id: number | null;
  machine_code: string;
  samples_buffered: number;
  buckets_upserted: number;
  risk_score: number;
  risk_level: WireGuardRiskLevel;
  reasons_en: string[];
  reasons_ar: string[];
  recommended_action_en: string;
  recommended_action_ar: string;
  andon_triggered: boolean;
  andon_call_id: number | null;
}

export interface LiveTelemetryStore {
  findRunningOperation(
    machineCode: string,
    explicitOpId?: number
  ): Promise<{ id: number; machine_code: string; wire_serial: string | null } | null>;
  countOperationSteps(operationId: number): Promise<number>;
  insertOperationSteps(operationId: number, steps: LiveStepInput[]): Promise<void>;
  getOperationSteps(
    operationId: number
  ): Promise<
    Array<{
      step_no: number;
      feed_pos_mm: number | null;
      a1_tension_n: number | null;
      a2_tension_n: number | null;
    }>
  >;
  upsertBufferSamples(
    operationId: number,
    machineCode: string,
    samples: Array<{ ts: string; channels: Record<string, number> }>
  ): Promise<void>;
  pruneBufferBefore(operationId: number, cutoffIso: string): Promise<void>;
  getBufferSamplesForMinutes(
    operationId: number,
    minutePrefixes: string[]
  ): Promise<Array<{ ts: string; channels: Record<string, number> }>>;
  getRecentBufferSamples(
    operationId: number,
    limit: number
  ): Promise<Array<{ ts: string; channels: Record<string, number> }>>;
  upsertTelemetryBuckets(
    operationId: number,
    buckets: Array<{ ts: string; channels: Record<string, number> }>
  ): Promise<void>;
  getThresholdsForMachine(machineCode: string): Promise<WireGuardThresholds>;
  getLiveState(operationId: number): Promise<LiveDebounceState | null>;
  upsertLiveState(
    operationId: number,
    state: LiveDebounceState & {
      machine_code: string;
      last_sample_ts: string;
      last_risk_score: number;
      last_risk_level: WireGuardRiskLevel;
      last_signals_json: Record<string, unknown>;
    }
  ): Promise<void>;
  hasOpenWireRiskAndon(operationId: number): Promise<boolean>;
  insertAutoAndon(row: {
    machine_code: string;
    operation_id: number;
    call_type: "wire_break_risk";
    severity: "critical";
    notes: string;
    raised_by: string;
  }): Promise<number | null>;
  insertGuardEvent(row: {
    operation_id: number;
    machine_code: string;
    source: "live";
    risk_score: number;
    risk_level: "watch" | "warning" | "critical";
    depth_mm: number | null;
    signals_json: Record<string, unknown>;
    reasons_en: string[];
    reasons_ar: string[];
    recommended_action_en: string;
    recommended_action_ar: string;
    andon_call_id: number | null;
    triggered_at: string;
  }): Promise<void>;
}

/**
 * Constant-time Bearer token check for headless Edge Agent authentication.
 */
export function verifyLiveIngestBearer(
  authHeader: string | null,
  expectedKey: string | undefined
): boolean {
  if (!authHeader || !expectedKey || expectedKey.trim().length === 0) {
    return false;
  }
  const match = authHeader.match(/^Bearer\s+(.+)$/i);
  if (!match) return false;
  const provided = match[1].trim();
  const a = Buffer.from(provided, "utf8");
  const b = Buffer.from(expectedKey.trim(), "utf8");
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}

function normalizeIsoTs(ts: string): string {
  return ts.trim().replace(" ", "T").slice(0, 19);
}

function subtractMinutesIso(iso: string, minutes: number): string {
  const ms = Date.parse(`${iso}Z`);
  if (!Number.isFinite(ms)) return iso;
  return new Date(ms - minutes * 60_000).toISOString().slice(0, 19);
}

function resolvePlannedTension(
  depthMm: number | null,
  steps: Array<{
    feed_pos_mm: number | null;
    a1_tension_n: number | null;
    a2_tension_n: number | null;
  }>
): number {
  if (!steps || steps.length === 0) return 180;
  const sorted = [...steps].sort(
    (a, b) => (a.feed_pos_mm ?? 0) - (b.feed_pos_mm ?? 0)
  );
  let chosen = sorted[0];
  if (depthMm !== null) {
    for (const s of sorted) {
      if ((s.feed_pos_mm ?? 0) <= depthMm) chosen = s;
    }
  }
  const t1 = chosen?.a1_tension_n ?? 0;
  const t2 = chosen?.a2_tension_n ?? 0;
  if (t1 > 20 && t2 > 20) return (t1 + t2) / 2;
  if (t1 > 20) return t1;
  if (t2 > 20) return t2;
  return 180;
}

/**
 * Core stateless live telemetry processor:
 *  - Requires operator-opened `running` operation (returns 202 if none open)
 *  - Syncs Block B recipe steps once if running op has 0 steps
 *  - Buffers 5s samples in `live_telemetry_buffer` (20-min ring retention)
 *  - Recomputes exact 1-minute `telemetry` buckets with full stability keys
 *  - Runs Wire Break Guard + debounce + cooldown -> isolated `wire_break_risk` Auto-Andon
 */
export async function processLiveTelemetryBatch(
  store: LiveTelemetryStore,
  payload: LiveTelemetryPayload
): Promise<{ httpStatus: 200 | 202; body: LiveTelemetryIngestResponse }> {
  const op = await store.findRunningOperation(
    payload.machine_code,
    payload.operation_id
  );
  if (!op) {
    return {
      httpStatus: 202,
      body: {
        ok: false,
        status: "no_running_operation",
        message: `No running operation found for machine ${payload.machine_code}. Operator must open a running cut in WireCut OS first.`,
        operation_id: null,
        machine_code: payload.machine_code,
        samples_buffered: 0,
        buckets_upserted: 0,
        risk_score: 0,
        risk_level: "safe",
        reasons_en: [],
        reasons_ar: [],
        recommended_action_en: "",
        recommended_action_ar: "",
        andon_triggered: false,
        andon_call_id: null,
      },
    };
  }

  // Optional one-time Block B steps sync when operator opened a cut without uploading steps yet
  if (payload.steps && payload.steps.length > 0) {
    const existingStepsCount = await store.countOperationSteps(op.id);
    if (existingStepsCount === 0) {
      await store.insertOperationSteps(op.id, payload.steps);
    }
  }

  const normalizedSamples = payload.samples
    .map((s) => ({
      ts: normalizeIsoTs(s.ts),
      channels: s.channels,
    }))
    .sort((a, b) => a.ts.localeCompare(b.ts));

  // 1. Buffer 5s raw samples and prune >20 min old rows
  await store.upsertBufferSamples(op.id, op.machine_code, normalizedSamples);
  const latestTs = normalizedSamples[normalizedSamples.length - 1].ts;
  const cutoffIso = subtractMinutesIso(latestTs, 20);
  await store.pruneBufferBefore(op.id, cutoffIso);

  // 2. Recompute exact 1-minute buckets for all touched minutes using full buffered 5s rows
  const touchedMinutes = Array.from(
    new Set(normalizedSamples.map((s) => s.ts.slice(0, 16)))
  ).sort();
  const [minuteRows, opSteps, thresholds, prevState] = await Promise.all([
    store.getBufferSamplesForMinutes(op.id, touchedMinutes),
    store.getOperationSteps(op.id),
    store.getThresholdsForMachine(op.machine_code),
    store.getLiveState(op.id),
  ]);

  const byMinute = new Map<string, Array<{ ts: string; channels: Record<string, number> }>>();
  for (const row of minuteRows) {
    const mKey = row.ts.slice(0, 16);
    const arr = byMinute.get(mKey) ?? [];
    arr.push(row);
    byMinute.set(mKey, arr);
  }

  const bucketsToUpsert: Array<{ ts: string; channels: Record<string, number> }> = [];
  for (const mKey of touchedMinutes) {
    const samplesInMin = byMinute.get(mKey);
    if (!samplesInMin || samplesInMin.length === 0) continue;
    const latestInMin = samplesInMin[samplesInMin.length - 1];
    const depth =
      latestInMin.channels["Feed Cutting Position"] ??
      latestInMin.channels["Feed abs Position"] ??
      null;
    const plannedT = resolvePlannedTension(depth, opSteps);
    const agg = aggregateMinuteBucketChannels(
      samplesInMin.map((s) => s.channels),
      plannedT
    );
    bucketsToUpsert.push({ ts: `${mKey}:00`, channels: agg });
  }
  if (bucketsToUpsert.length > 0) {
    await store.upsertTelemetryBuckets(op.id, bucketsToUpsert);
  }

  // 3. Evaluate Wire Break Guard using 90s buffer for steady-speed & reversal context,
  // while scoring instantaneous fault peaks STRICTLY on the newly arrived batch so a single
  // 5s glitch never lingers across subsequent healthy polls.
  const recentWindow = await store.getRecentBufferSamples(op.id, 18);
  const evalWindow = recentWindow.length > 0 ? recentWindow : normalizedSamples;
  const latestSample = evalWindow[evalWindow.length - 1];
  const latestDepth =
    latestSample.channels["Feed Cutting Position"] ??
    latestSample.channels["Feed abs Position"] ??
    null;
  const plannedTension = resolvePlannedTension(latestDepth, opSteps);

  const signals = extractWindowStabilitySignals(evalWindow, plannedTension, {
    evaluateLatestCount: Math.max(1, normalizedSamples.length),
  });
  const evaluation = evaluateWireBreakWindow(signals, thresholds);

  // Idempotency guard: if this POST is a duplicate/retry of an already-processed timestamp,
  // do NOT re-increment debounce streaks or fire Auto-Andon again.
  const isDuplicateRetry = Boolean(
    prevState?.last_sample_ts && latestTs <= prevState.last_sample_ts
  );

  const debounce = isDuplicateRetry
    ? {
        nextState: prevState ?? createInitialDebounceState(),
        effectiveRiskScore: evaluation.riskScore,
        effectiveRiskLevel:
          evaluation.riskLevel === "critical" ? ("warning" as const) : evaluation.riskLevel,
        shouldTriggerAndon: false,
        suppressedByCooldown: false,
        recommendedActionEn: evaluation.recommendedActionEn,
        recommendedActionAr: evaluation.recommendedActionAr,
      }
    : advanceLiveDebounceState(
        prevState ?? createInitialDebounceState(),
        evaluation,
        thresholds,
        latestTs
      );

  // 4. Fire isolated `wire_break_risk` Auto-Andon if sustained stop triggered & no open call exists
  let andonTriggered = false;
  let andonCallId: number | null = null;
  let finalLastAndonAt = debounce.nextState.last_andon_at;

  if (debounce.shouldTriggerAndon) {
    const alreadyOpen = await store.hasOpenWireRiskAndon(op.id);
    if (!alreadyOpen) {
      const depthTxt = latestDepth !== null ? ` @ ${Math.round(latestDepth)}mm` : "";
      const summaryEn = evaluation.reasonsEn.slice(0, 2).join(" + ") || "Sustained wire instability";
      const summaryAr = evaluation.reasonsAr.slice(0, 2).join(" + ") || "عدم استقرار مستمر في السلك";
      const notes = `STOP SAW${depthTxt} — ${summaryEn} | أوقف الماكينة فوراً — ${summaryAr}`;

      andonCallId = await store.insertAutoAndon({
        machine_code: op.machine_code,
        operation_id: op.id,
        call_type: "wire_break_risk",
        severity: "critical",
        notes: notes.slice(0, 400),
        raised_by: "Wire Break Guard (Auto)",
      });
      andonTriggered = andonCallId !== null;
    } else {
      // Keep prior last_andon_at unchanged if suppressed by already-open Andon
      finalLastAndonAt = prevState?.last_andon_at ?? debounce.nextState.last_andon_at;
    }
  }

  // 5. Persist live state & throttled warning/critical guard events
  // Throttle event inserts to prevent 720 rows/hour flooding Alert Center:
  // log on Auto-Andon trigger, risk level escalation, or >= 60s elapsed since prior event.
  const prevLevel = prevState?.last_risk_level ?? "safe";
  const latestMs = Date.parse(`${latestTs}Z`);
  const prevEventMs = prevState?.last_event_at ? Date.parse(`${prevState.last_event_at}Z`) : null;
  const shouldInsertEvent =
    !isDuplicateRetry &&
    (debounce.effectiveRiskLevel === "warning" ||
      debounce.effectiveRiskLevel === "critical") &&
    (andonTriggered ||
      debounce.effectiveRiskLevel !== prevLevel ||
      prevEventMs === null ||
      (Number.isFinite(latestMs) && Number.isFinite(prevEventMs) && latestMs - prevEventMs >= 60_000));

  const nextLastEventAt = shouldInsertEvent
    ? latestTs
    : (prevState?.last_event_at ?? null);

  await store.upsertLiveState(op.id, {
    ...debounce.nextState,
    last_andon_at: finalLastAndonAt,
    last_event_at: nextLastEventAt,
    machine_code: op.machine_code,
    last_sample_ts: isDuplicateRetry && prevState?.last_sample_ts ? prevState.last_sample_ts : latestTs,
    last_risk_score: debounce.effectiveRiskScore,
    last_risk_level: debounce.effectiveRiskLevel,
    last_signals_json: {
      depthMm: signals.depthMm,
      feedVelMmMin: signals.feedVelMmMin,
      lineVelMS: signals.lineVelMS,
      dancerPeak: signals.dancerPeak,
      dancerStd: signals.dancerStd,
      tensionDriftN: signals.tensionDriftN,
      tensionImbalanceN: signals.tensionImbalanceN,
      steadyTorqueAvgPct: signals.steadyTorqueAvgPct,
      torqueImbalancePct: signals.torqueImbalancePct,
      torqueFeedRatio: signals.torqueFeedRatio,
      lastEventAt: nextLastEventAt,
    },
  });

  if (shouldInsertEvent) {
    await store.insertGuardEvent({
      operation_id: op.id,
      machine_code: op.machine_code,
      source: "live",
      risk_score: debounce.effectiveRiskScore,
      risk_level: debounce.effectiveRiskLevel as "warning" | "critical",
      depth_mm: signals.depthMm,
      signals_json: {
        dancerPeak: signals.dancerPeak,
        dancerStd: signals.dancerStd,
        tensionDriftN: signals.tensionDriftN,
        tensionImbalanceN: signals.tensionImbalanceN,
        steadyTorqueAvgPct: signals.steadyTorqueAvgPct,
        torqueImbalancePct: signals.torqueImbalancePct,
        torqueFeedRatio: signals.torqueFeedRatio,
      },
      reasons_en: evaluation.reasonsEn,
      reasons_ar: evaluation.reasonsAr,
      recommended_action_en: debounce.recommendedActionEn,
      recommended_action_ar: debounce.recommendedActionAr,
      andon_call_id: andonCallId,
      triggered_at: latestTs,
    });
  }

  return {
    httpStatus: 200,
    body: {
      ok: true,
      status: "ingested",
      operation_id: op.id,
      machine_code: op.machine_code,
      samples_buffered: normalizedSamples.length,
      buckets_upserted: bucketsToUpsert.length,
      risk_score: debounce.effectiveRiskScore,
      risk_level: debounce.effectiveRiskLevel,
      reasons_en: evaluation.reasonsEn,
      reasons_ar: evaluation.reasonsAr,
      recommended_action_en: debounce.recommendedActionEn,
      recommended_action_ar: debounce.recommendedActionAr,
      andon_triggered: andonTriggered,
      andon_call_id: andonCallId,
    },
  };
}

/**
 * Supabase Service-Role adapter implementing `LiveTelemetryStore`.
 */
export function createSupabaseLiveTelemetryStore(
  adminDb: SupabaseClient<Database>
): LiveTelemetryStore {
  return {
    async findRunningOperation(machineCode, explicitOpId) {
      let query = adminDb
        .from("operations")
        .select("id, machine_code, status")
        .eq("status", "running")
        .eq("machine_code", machineCode);
      if (explicitOpId) {
        query = query.eq("id", explicitOpId);
      }
      const { data, error } = await query
        .order("id", { ascending: false })
        .limit(1)
        .maybeSingle();
      if (error) throw new Error(`findRunningOperation failed: ${error.message}`);
      if (!data) return null;
      return {
        id: data.id,
        machine_code: data.machine_code,
        wire_serial: null,
      };
    },
    async countOperationSteps(operationId) {
      const { count } = await adminDb
        .from("operation_steps")
        .select("id", { count: "exact", head: true })
        .eq("operation_id", operationId);
      return count ?? 0;
    },
    async insertOperationSteps(operationId, steps) {
      const { error } = await adminDb.from("operation_steps").upsert(
        steps.map((s) => ({
          operation_id: operationId,
          step_no: s.step_no,
          feed_pos_mm: s.feed_pos_mm,
          feed_vel_mm_min: s.feed_vel_mm_min,
          line_vel_m_s: s.line_vel_m_s,
          for_length_m: s.for_length_m,
          back_length_m: s.back_length_m,
          a1_tension_n: s.a1_tension_n ?? 180,
          a2_tension_n: s.a2_tension_n ?? 180,
          b1_tension_n: s.b1_tension_n ?? 0,
          b2_tension_n: s.b2_tension_n ?? 0,
        })),
        { onConflict: "operation_id,step_no" }
      );
      if (error) throw new Error(`insertOperationSteps failed: ${error.message}`);
    },
    async getOperationSteps(operationId) {
      const { data } = await adminDb
        .from("operation_steps")
        .select("step_no, feed_pos_mm, a1_tension_n, a2_tension_n")
        .eq("operation_id", operationId)
        .order("step_no", { ascending: true });
      return data ?? [];
    },
    async upsertBufferSamples(operationId, machineCode, samples) {
      const { error } = await adminDb.from("live_telemetry_buffer").upsert(
        samples.map((s) => ({
          operation_id: operationId,
          machine_code: machineCode,
          ts: s.ts.replace("T", " "),
          channels: s.channels as unknown as Json,
        })),
        { onConflict: "operation_id,ts" }
      );
      if (error) throw new Error(`upsertBufferSamples failed: ${error.message}`);
    },
    async pruneBufferBefore(operationId, cutoffIso) {
      const { error } = await adminDb
        .from("live_telemetry_buffer")
        .delete()
        .eq("operation_id", operationId)
        .lt("ts", cutoffIso.replace("T", " "));
      if (error) console.warn("[telemetry/live] pruneBufferBefore warning:", error.message);
    },
    async getBufferSamplesForMinutes(operationId, minutePrefixes) {
      if (minutePrefixes.length === 0) return [];
      const minStart = `${minutePrefixes[0]}:00`.replace("T", " ");
      const maxEnd = `${minutePrefixes[minutePrefixes.length - 1]}:59`.replace("T", " ");
      const { data, error } = await adminDb
        .from("live_telemetry_buffer")
        .select("ts, channels")
        .eq("operation_id", operationId)
        .gte("ts", minStart)
        .lte("ts", maxEnd)
        .order("ts", { ascending: true });
      if (error) throw new Error(`getBufferSamplesForMinutes failed: ${error.message}`);
      const prefixSet = new Set(minutePrefixes);
      return (data ?? [])
        .map((r) => ({
          ts: String(r.ts).replace(" ", "T").slice(0, 19),
          channels: (r.channels ?? {}) as Record<string, number>,
        }))
        .filter((r) => prefixSet.has(r.ts.slice(0, 16)));
    },
    async getRecentBufferSamples(operationId, limit) {
      const { data, error } = await adminDb
        .from("live_telemetry_buffer")
        .select("ts, channels")
        .eq("operation_id", operationId)
        .order("ts", { ascending: false })
        .limit(limit);
      if (error) throw new Error(`getRecentBufferSamples failed: ${error.message}`);
      return (data ?? [])
        .map((r) => ({
          ts: String(r.ts).replace(" ", "T").slice(0, 19),
          channels: (r.channels ?? {}) as Record<string, number>,
        }))
        .reverse();
    },
    async upsertTelemetryBuckets(operationId, buckets) {
      const { error } = await adminDb.from("telemetry").upsert(
        buckets.map((b) => ({
          operation_id: operationId,
          ts: b.ts.replace("T", " "),
          channels: b.channels as unknown as Json,
        })),
        { onConflict: "operation_id,ts" }
      );
      if (error) throw new Error(`upsertTelemetryBuckets failed: ${error.message}`);
    },
    async getThresholdsForMachine(machineCode) {
      const [{ data: settingsRow }, { data: machRow }] = await Promise.all([
        adminDb.from("settings").select("kpi_config").eq("id", 1).maybeSingle(),
        adminDb
          .from("machines")
          .select("wire_guard_config")
          .eq("code", machineCode)
          .maybeSingle(),
      ]);
      return resolveWireGuardThresholds(
        (settingsRow?.kpi_config ?? kpiConfigSchema.parse({})) as Partial<WireGuardThresholds>,
        (machRow?.wire_guard_config ?? null) as Partial<WireGuardThresholds> | null
      );
    },
    async getLiveState(operationId) {
      const { data } = await adminDb
        .from("wire_guard_live_state")
        .select(
          "consecutive_crit_windows, consecutive_multi_crit_windows, consecutive_extreme_windows, last_andon_at, last_sample_ts, last_risk_level, last_signals_json"
        )
        .eq("operation_id", operationId)
        .maybeSingle();
      if (!data) return null;
      const sigJson = (data.last_signals_json ?? {}) as { lastEventAt?: string | null };
      const lvl = data.last_risk_level;
      return {
        consecutive_crit_windows: data.consecutive_crit_windows,
        consecutive_multi_crit_windows: data.consecutive_multi_crit_windows,
        consecutive_extreme_windows: data.consecutive_extreme_windows,
        last_andon_at: data.last_andon_at
          ? String(data.last_andon_at).replace(" ", "T").slice(0, 19)
          : null,
        last_sample_ts: data.last_sample_ts
          ? String(data.last_sample_ts).replace(" ", "T").slice(0, 19)
          : null,
        last_risk_level:
          lvl === "critical" || lvl === "warning" || lvl === "watch" || lvl === "safe"
            ? lvl
            : "safe",
        last_event_at: typeof sigJson.lastEventAt === "string" ? sigJson.lastEventAt : null,
      };
    },
    async upsertLiveState(operationId, state) {
      const { error } = await adminDb.from("wire_guard_live_state").upsert(
        {
          operation_id: operationId,
          machine_code: state.machine_code,
          consecutive_crit_windows: state.consecutive_crit_windows,
          consecutive_multi_crit_windows: state.consecutive_multi_crit_windows,
          consecutive_extreme_windows: state.consecutive_extreme_windows,
          last_sample_ts: state.last_sample_ts.replace("T", " "),
          last_risk_score: state.last_risk_score,
          last_risk_level: state.last_risk_level,
          last_signals_json: state.last_signals_json as unknown as Json,
          last_andon_at: state.last_andon_at
            ? state.last_andon_at.replace("T", " ")
            : null,
          updated_at: new Date().toISOString().slice(0, 19).replace("T", " "),
        },
        { onConflict: "operation_id" }
      );
      if (error) throw new Error(`upsertLiveState failed: ${error.message}`);
    },
    async hasOpenWireRiskAndon(operationId) {
      const { count } = await adminDb
        .from("andon_calls")
        .select("id", { count: "exact", head: true })
        .eq("operation_id", operationId)
        .eq("call_type", "wire_break_risk")
        .in("status", ["open", "acknowledged"]);
      return (count ?? 0) > 0;
    },
    async insertAutoAndon(row) {
      const { data, error } = await adminDb
        .from("andon_calls")
        .insert({
          machine_code: row.machine_code,
          operation_id: row.operation_id,
          call_type: row.call_type,
          severity: row.severity,
          status: "open",
          notes: row.notes,
          raised_by: row.raised_by,
        })
        .select("id")
        .single();
      if (error) {
        throw new Error(`insertAutoAndon failed: ${error.message}`);
      }
      return data?.id ?? null;
    },
    async insertGuardEvent(row) {
      const { error } = await adminDb.from("wire_guard_events").insert({
        operation_id: row.operation_id,
        machine_code: row.machine_code,
        source: row.source,
        risk_score: row.risk_score,
        risk_level: row.risk_level,
        depth_mm: row.depth_mm,
        signals_json: row.signals_json as unknown as Json,
        reasons_en: row.reasons_en,
        reasons_ar: row.reasons_ar,
        recommended_action_en: row.recommended_action_en,
        recommended_action_ar: row.recommended_action_ar,
        andon_call_id: row.andon_call_id,
        triggered_at: row.triggered_at.replace("T", " "),
      });
      if (error) throw new Error(`insertGuardEvent failed: ${error.message}`);
    },
  };
}
