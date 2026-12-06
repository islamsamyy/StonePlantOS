import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { kpiConfigSchema } from "../lib/platform-config";
import {
  liveTelemetryPayloadSchema,
  processLiveTelemetryBatch,
  verifyLiveIngestBearer,
  type LiveTelemetryStore,
} from "../lib/live-telemetry-ingest";
import { parseLiveCsvSnapshot } from "../scripts/live-telemetry-agent.mjs";

const SAMPLE_LOG_PATH = path.resolve(__dirname, "../samples/log.CSV");

function createInMemoryLiveStore(opts: {
  runningOp?: { id: number; machine_code: string; status: string } | null;
}) {
  const buffer = new Map<string, { operation_id: number; ts: string; channels: Record<string, number> }>();
  const telemetry = new Map<string, { operation_id: number; ts: string; channels: Record<string, number> }>();
  const stepsByOp = new Map<number, Array<{ step_no: number; feed_pos_mm: number; a1_tension_n: number; a2_tension_n: number }>>();
  const liveStates = new Map<number, {
    consecutive_crit_windows: number;
    consecutive_multi_crit_windows: number;
    consecutive_extreme_windows: number;
    last_andon_at: string | null;
    last_sample_ts?: string | null;
    last_risk_level?: "safe" | "watch" | "warning" | "critical" | null;
    last_event_at?: string | null;
  }>();
  const guardEvents: Array<Record<string, unknown>> = [];
  const andonCalls: Array<Record<string, unknown>> = [];

  const store: LiveTelemetryStore = {
    async findRunningOperation(machineCode, explicitOpId) {
      if (!opts.runningOp) return null;
      if (explicitOpId && opts.runningOp.id !== explicitOpId) return null;
      if (!explicitOpId && opts.runningOp.machine_code !== machineCode) return null;
      return opts.runningOp.status === "running"
        ? {
            id: opts.runningOp.id,
            machine_code: opts.runningOp.machine_code,
            wire_serial: "W-LIVE",
          }
        : null;
    },
    async countOperationSteps(opId) {
      return (stepsByOp.get(opId) ?? []).length;
    },
    async insertOperationSteps(opId, steps) {
      stepsByOp.set(
        opId,
        steps.map((s) => ({
          step_no: s.step_no,
          feed_pos_mm: s.feed_pos_mm,
          a1_tension_n: s.a1_tension_n ?? 180,
          a2_tension_n: s.a2_tension_n ?? 180,
        }))
      );
    },
    async getOperationSteps(opId) {
      return stepsByOp.get(opId) ?? [];
    },
    async upsertBufferSamples(opId, _machineCode, samples) {
      for (const s of samples) {
        buffer.set(`${opId}::${s.ts}`, { operation_id: opId, ts: s.ts, channels: s.channels });
      }
    },
    async pruneBufferBefore(opId, cutoffIso) {
      for (const [k, v] of buffer.entries()) {
        if (v.operation_id === opId && v.ts < cutoffIso) {
          buffer.delete(k);
        }
      }
    },
    async getBufferSamplesForMinutes(opId, minutePrefixes) {
      return Array.from(buffer.values())
        .filter((r) => r.operation_id === opId && minutePrefixes.includes(r.ts.slice(0, 16)))
        .sort((a, b) => a.ts.localeCompare(b.ts));
    },
    async getRecentBufferSamples(opId, limit) {
      return Array.from(buffer.values())
        .filter((r) => r.operation_id === opId)
        .sort((a, b) => a.ts.localeCompare(b.ts))
        .slice(-limit);
    },
    async upsertTelemetryBuckets(opId, buckets) {
      for (const b of buckets) {
        telemetry.set(`${opId}::${b.ts}`, { operation_id: opId, ts: b.ts, channels: b.channels });
      }
    },
    async getThresholdsForMachine() {
      return kpiConfigSchema.parse({});
    },
    async getLiveState(opId) {
      return liveStates.get(opId) ?? null;
    },
    async upsertLiveState(opId, state) {
      liveStates.set(opId, {
        consecutive_crit_windows: state.consecutive_crit_windows,
        consecutive_multi_crit_windows: state.consecutive_multi_crit_windows,
        consecutive_extreme_windows: state.consecutive_extreme_windows,
        last_andon_at: state.last_andon_at,
        last_sample_ts: state.last_sample_ts,
        last_risk_level: state.last_risk_level,
        last_event_at: state.last_event_at ?? null,
      });
    },
    async hasOpenWireRiskAndon(opId) {
      return andonCalls.some(
        (c) =>
          c.operation_id === opId &&
          c.call_type === "wire_break_risk" &&
          (c.status === "open" || c.status === "acknowledged")
      );
    },
    async insertAutoAndon(row) {
      const id = andonCalls.length + 1;
      andonCalls.push({ id, status: "open", ...row });
      return id;
    },
    async insertGuardEvent(row) {
      guardEvents.push(row);
    },
  };

  return { store, buffer, telemetry, stepsByOp, guardEvents, andonCalls };
}

describe("Live Telemetry Ingestion API & Edge Agent", () => {
  it("verifies Bearer key with constant-time comparison", () => {
    expect(verifyLiveIngestBearer("Bearer secret-123", "secret-123")).toBe(true);
    expect(verifyLiveIngestBearer("Bearer wrong-key!", "secret-123")).toBe(false);
    expect(verifyLiveIngestBearer("Bearer short", "secret-123")).toBe(false);
    expect(verifyLiveIngestBearer(null, "secret-123")).toBe(false);
    expect(verifyLiveIngestBearer("Bearer secret-123", undefined)).toBe(false);
  });

  it("returns HTTP 202 no_running_operation when operator has not opened a running cut", async () => {
    const { store } = createInMemoryLiveStore({ runningOp: null });
    const payload = liveTelemetryPayloadSchema.parse({
      machine_code: "MWS-01",
      samples: [
        {
          ts: "2026-12-06T14:22:05",
          channels: { "Feed Velocity": 1.6, "Line Velocity": 22 },
        },
      ],
    });
    const res = await processLiveTelemetryBatch(store, payload);
    expect(res.httpStatus).toBe(202);
    expect(res.body.ok).toBe(false);
    expect(res.body.status).toBe("no_running_operation");
  });

  it("recomputes exact 1-minute bucket across sequential 5s POSTs, syncs steps once, and prunes >20m buffer", async () => {
    const { store, buffer, telemetry, stepsByOp } = createInMemoryLiveStore({
      runningOp: { id: 55, machine_code: "MWS-01", status: "running" },
    });

    // Seed an old sample (>20m ago) to prove pruning
    await store.upsertBufferSamples(55, "MWS-01", [
      { ts: "2026-12-06T13:50:00", channels: { "Feed Velocity": 1.6, "Line Velocity": 22 } },
    ]);

    // First 5s POST in minute 14:22 (with Block B steps)
    await processLiveTelemetryBatch(
      store,
      liveTelemetryPayloadSchema.parse({
        machine_code: "MWS-01",
        steps: [
          {
            step_no: 1,
            feed_pos_mm: 0,
            feed_vel_mm_min: 1.6,
            line_vel_m_s: 22,
            for_length_m: 1300,
            back_length_m: 1296,
            a1_tension_n: 180,
            a2_tension_n: 180,
          },
        ],
        samples: [
          {
            ts: "2026-12-06T14:22:05",
            channels: {
              "Feed Velocity": 1.6,
              "Line Velocity": -22,
              "Main1 Torque": -58,
              "Main2 Torque": -60,
              "Tension A1": 180,
              "Tension A2": 181,
              "Dancer A1": -1.4,
            },
          },
        ],
      })
    );

    // Second 5s POST in SAME minute 14:22 (with reversal + opposite dancer sign)
    const r2 = await processLiveTelemetryBatch(
      store,
      liveTelemetryPayloadSchema.parse({
        machine_code: "MWS-01",
        samples: [
          {
            ts: "2026-12-06T14:22:10",
            channels: {
              "Feed Velocity": 1.6,
              "Line Velocity": 0.4, // reversal
              "Main1 Torque": 107,
              "Main2 Torque": 108,
              "Tension A1": 181,
              "Tension A2": 181,
              "Dancer A1": 1.4,
            },
          },
        ],
      })
    );

    expect(r2.httpStatus).toBe(200);
    expect(stepsByOp.get(55)?.length).toBe(1);
    // Old 13:50 buffer sample pruned
    expect(buffer.has("55::2026-12-06T13:50:00")).toBe(false);
    // Recomputed exact 1-minute bucket for 14:22:00
    const bucket = telemetry.get("55::2026-12-06T14:22:00");
    expect(bucket).toBeDefined();
    expect(bucket!.channels["Dancer A1 Peak"]).toBe(1.4);
    expect(bucket!.channels["Dancer A1 Std"]).toBe(1.4);
    expect(bucket!.channels["Steady Torque Avg"]).toBe(59);
  });

  it("triggers isolated wire_break_risk Auto-Andon after sustained 2-signal critical and respects cooldown", async () => {
    const { store, andonCalls, guardEvents } = createInMemoryLiveStore({
      runningOp: { id: 77, machine_code: "MWS-01", status: "running" },
    });

    const critChannels = {
      "Feed Cutting Position": 1150,
      "Feed Velocity": 1.6,
      "Line Velocity": 22,
      "Main1 Torque": 88,
      "Main2 Torque": 86,
      "Main3 Torque": 87,
      "Main4 Torque": 88,
      "Tension A1": 206, // 26N drift (crit)
      "Tension A2": 181, // 25N imbalance (crit)
      "Dancer A1": 4.1, // crit
    };

    // 1st POST -> debounced (warning, no Auto-Andon yet)
    const p1 = await processLiveTelemetryBatch(
      store,
      liveTelemetryPayloadSchema.parse({
        machine_code: "MWS-01",
        samples: [{ ts: "2026-12-06T15:00:05", channels: critChannels }],
      })
    );
    expect(p1.body.andon_triggered).toBe(false);
    expect(andonCalls.length).toBe(0);

    // 2nd consecutive POST -> triggers wire_break_risk Auto-Andon!
    const p2 = await processLiveTelemetryBatch(
      store,
      liveTelemetryPayloadSchema.parse({
        machine_code: "MWS-01",
        samples: [{ ts: "2026-12-06T15:00:10", channels: critChannels }],
      })
    );
    expect(p2.body.andon_triggered).toBe(true);
    expect(p2.body.risk_level).toBe("critical");
    expect(andonCalls.length).toBe(1);
    expect(andonCalls[0].call_type).toBe("wire_break_risk");
    expect(andonCalls[0].severity).toBe("critical");
    expect(guardEvents.some((e) => e.andon_call_id === 1)).toBe(true);

    // 3rd POST within cooldown -> no duplicate Andon call
    const p3 = await processLiveTelemetryBatch(
      store,
      liveTelemetryPayloadSchema.parse({
        machine_code: "MWS-01",
        samples: [{ ts: "2026-12-06T15:00:15", channels: critChannels }],
      })
    );
    expect(p3.body.andon_triggered).toBe(false);
    expect(andonCalls.length).toBe(1);
  });

  it("Edge Agent parseLiveCsvSnapshot ignores 12,629 pre-allocated blank rows and advances timestamp cursor", () => {
    const csv = readFileSync(SAMPLE_LOG_PATH, "utf8");
    const first = parseLiveCsvSnapshot(csv, null, "2026-12-06");
    expect(first.steps.length).toBeGreaterThanOrEqual(9);
    expect(first.samples.length).toBe(20);
    expect(first.lastEpochSec).not.toBeNull();

    // Second poll on unchanged file -> 0 new samples
    const second = parseLiveCsvSnapshot(csv, first.lastEpochSec, "2026-12-06");
    expect(second.samples.length).toBe(0);

    // Simulate HMI filling in the next pre-allocated blank comma row right after 13:23:13
    const mutated = csv.replace(
      /(13:23:13[^\r\n]+\r?\n),+/,
      "$113:23:18,1549.92,1387.95,1.6,22,1300,1275,5366,1103,0,0,58,59,57,58,181,181.2,0,0,0.4,0.2,0,0,34,32,40,32,31,34,32,32,35,34,34,33,37,36,0,0"
    );
    const third = parseLiveCsvSnapshot(mutated, first.lastEpochSec, "2026-12-06");
    expect(third.samples.length).toBe(1);
    expect(third.samples[0].ts).toBe("2026-12-06T13:23:18");
    // Aligns duplicate Main3 Motor Temp header with lib/machine-log.ts (1st=Main3, 2nd=Main2)
    expect(third.samples[0].channels["Main3 Motor Temp"]).toBe(34);
    expect(third.samples[0].channels["Main2 Motor Temp"]).toBe(34);
  });

  it("does NOT trigger Auto-Andon on a single isolated 5s glitch followed by healthy samples", async () => {
    const { store, andonCalls } = createInMemoryLiveStore({
      runningOp: { id: 88, machine_code: "MWS-01", status: "running" },
    });

    const healthy = {
      "Feed Cutting Position": 1150,
      "Feed Velocity": 1.6,
      "Line Velocity": 22,
      "Main1 Torque": 58,
      "Main2 Torque": 59,
      "Main3 Torque": 57,
      "Main4 Torque": 58,
      "Tension A1": 181,
      "Tension A2": 181,
      "Dancer A1": 0.6,
    };
    const glitch = {
      ...healthy,
      "Tension A1": 220, // single-sample 40N extreme spike
      "Dancer A1": 4.5, // single-sample crit spike
    };

    // 1 isolated 5s glitch
    await processLiveTelemetryBatch(
      store,
      liveTelemetryPayloadSchema.parse({
        machine_code: "MWS-01",
        samples: [{ ts: "2026-12-06T16:00:05", channels: glitch }],
      })
    );
    // Next 4 polls are completely healthy — stale glitch in 90s buffer MUST NOT fire Auto-Andon!
    for (let i = 2; i <= 5; i++) {
      const r = await processLiveTelemetryBatch(
        store,
        liveTelemetryPayloadSchema.parse({
          machine_code: "MWS-01",
          samples: [{ ts: `2026-12-06T16:00:${String(i * 5).padStart(2, "0")}`, channels: healthy }],
        })
      );
      expect(r.body.andon_triggered).toBe(false);
      expect(r.body.risk_level).toBe("safe");
    }
    expect(andonCalls.length).toBe(0);
  });

  it("replays entire healthy samples/log.CSV live with ZERO false Auto-Andon triggers", async () => {
    const { store, andonCalls } = createInMemoryLiveStore({
      runningOp: { id: 91, machine_code: "MWS-01", status: "running" },
    });
    const csv = readFileSync(SAMPLE_LOG_PATH, "utf8");
    const snap = parseLiveCsvSnapshot(csv, null, "2026-12-06");

    let stepsSent = false;
    for (const s of snap.samples) {
      const res = await processLiveTelemetryBatch(
        store,
        liveTelemetryPayloadSchema.parse({
          machine_code: "MWS-01",
          ...(!stepsSent ? { steps: snap.steps } : {}),
          samples: [{ ts: s.ts, channels: s.channels }],
        })
      );
      stepsSent = true;
      expect(res.body.andon_triggered).toBe(false);
    }
    expect(andonCalls.length).toBe(0);
  });

  it("ignores duplicate retried timestamp POSTs for debounce progression", async () => {
    const { store, andonCalls } = createInMemoryLiveStore({
      runningOp: { id: 92, machine_code: "MWS-01", status: "running" },
    });
    const crit = {
      "Feed Cutting Position": 1150,
      "Feed Velocity": 1.6,
      "Line Velocity": 22,
      "Main1 Torque": 88,
      "Main2 Torque": 88,
      "Tension A1": 210,
      "Tension A2": 180,
      "Dancer A1": 4.2,
    };
    const payload = liveTelemetryPayloadSchema.parse({
      machine_code: "MWS-01",
      samples: [{ ts: "2026-12-06T17:00:05", channels: crit }],
    });
    const r1 = await processLiveTelemetryBatch(store, payload);
    const r2 = await processLiveTelemetryBatch(store, payload); // exact retry!
    expect(r1.body.andon_triggered).toBe(false);
    expect(r2.body.andon_triggered).toBe(false);
    expect(andonCalls.length).toBe(0);
  });
});
