import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  aggregateMinuteBucketChannels,
  parseMachineLogCsv,
} from "../lib/machine-log";
import { buildOperationTelemetrySummary } from "../lib/telemetry-summary";

const SAMPLE_LOG_PATH = path.resolve(__dirname, "../samples/log.CSV");

describe("Telemetry stability preservation in machine-log & summary", () => {
  it("preserves legacy channel keys and emits accurate derived 5s stability channels on real samples/log.CSV", () => {
    const csv = readFileSync(SAMPLE_LOG_PATH, "utf8");
    const parsed = parseMachineLogCsv(csv, {
      operationId: 9001,
      cuttingDate: "2026-12-06",
      bucketSeconds: 60,
    });

    expect(parsed.telemetry.length).toBeGreaterThanOrEqual(2);
    // Find an active cutting bucket
    const activeBucket = parsed.telemetry.find(
      (b) => (b.channels["Feed Velocity"] ?? 0) > 0.5
    );
    expect(activeBucket).toBeDefined();
    const ch = activeBucket!.channels;

    // Existing keys preserved intact
    expect(ch["Feed Velocity"]).toBeGreaterThan(0.5);
    expect(ch["Line Velocity"]).toBeGreaterThan(15);
    expect(ch["Tension A1"]).toBeGreaterThan(170);
    expect(ch["Tension A2"]).toBeGreaterThan(170);
    expect(typeof ch["Main1 Torque"]).toBe("number");
    expect(typeof ch["Dancer A1"]).toBe("number");

    // New high-res derived stability channels
    expect(ch["Dancer A1 Peak"]).toBeGreaterThan(1.0);
    expect(ch["Dancer A1 Std"]).toBeGreaterThan(0.4);
    expect(typeof ch["Dancer A2 Peak"]).toBe("number");
    expect(typeof ch["Tension A1 Dev"]).toBe("number");
    expect(typeof ch["Tension Imbalance"]).toBe("number");

    // Reversal spikes (~108%) MUST be excluded from Steady Torque Avg (~55-68%)
    expect(ch["Steady Torque Avg"]).toBeGreaterThan(45);
    expect(ch["Steady Torque Avg"]).toBeLessThan(75);
    expect(ch["Torque Imbalance"]).toBeGreaterThanOrEqual(0);
    expect(ch["Torque Imbalance"]).toBeLessThan(20);
  });

  it("aggregateMinuteBucketChannels matches direct 5s batch computation cleanly", () => {
    const agg = aggregateMinuteBucketChannels(
      [
        {
          "Feed Velocity": 1.6,
          "Line Velocity": -22,
          "Main1 Torque": -58,
          "Main2 Torque": -62,
          "Main3 Torque": -59,
          "Main4 Torque": -60,
          "Tension A1": 180,
          "Tension A2": 183,
          "Dancer A1": -1.5,
          "Dancer A2": 0.4,
        },
        {
          "Feed Velocity": 1.6,
          "Line Velocity": 0.5, // reversal
          "Main1 Torque": 107,
          "Main2 Torque": 108,
          "Main3 Torque": 106,
          "Main4 Torque": 105,
          "Tension A1": 181,
          "Tension A2": 182,
          "Dancer A1": 1.5,
          "Dancer A2": -0.4,
        },
        {
          "Feed Velocity": 1.6,
          "Line Velocity": 22,
          "Main1 Torque": 58,
          "Main2 Torque": 62,
          "Main3 Torque": 59,
          "Main4 Torque": 60,
          "Tension A1": 195,
          "Tension A2": 180,
          "Dancer A1": 2.4,
          "Dancer A2": -0.8,
        },
      ],
      180
    );

    expect(agg["Dancer A1 Peak"]).toBe(2.4);
    expect(agg["Dancer A1 Std"]).toBeGreaterThan(1.0);
    expect(agg["Tension A1 Dev"]).toBe(15);
    expect(agg["Tension Imbalance"]).toBe(15);
    expect(agg["Steady Torque Avg"]).toBeCloseTo(59.75, 1);
    expect(agg["Torque Imbalance"]).toBe(4);
    // Legacy peak torque behavior preserved
    expect(Math.abs(agg["Main2 Torque"])).toBe(108);
  });

  it("populates wire_stability on buildOperationTelemetrySummary", () => {
    const csv = readFileSync(SAMPLE_LOG_PATH, "utf8");
    const parsed = parseMachineLogCsv(csv, {
      operationId: 9001,
      cuttingDate: "2026-12-06",
      bucketSeconds: 60,
    });
    const summary = buildOperationTelemetrySummary({
      operationId: 9001,
      points: parsed.telemetry,
      steps: parsed.steps,
    });

    expect(summary.wire_stability).toBeDefined();
    expect(summary.wire_stability?.resolution).toBe("high_res_5s");
    expect(summary.wire_stability?.max_dancer_peak).toBeGreaterThan(1.0);
    expect(summary.wire_stability?.steady_torque_avg_pct).toBeGreaterThan(45);
    expect(summary.wire_stability?.steady_torque_avg_pct).toBeLessThan(70);
    expect(typeof summary.wire_stability?.peak_risk_score).toBe("number");
    // Healthy samples/log.CSV must NOT generate false Near-Misses during normal startup/reversals
    expect(summary.wire_stability?.near_miss_count).toBe(0);
  });
});
