import { describe, expect, it } from "vitest";
import { kpiConfigSchema } from "../lib/platform-config";
import {
  computeWireBreakCalibration,
  extractPreBreakWindow,
  isConfirmedWireBreakStop,
  type CalibrationOperationTelemetry,
} from "../lib/analytics/wire-break-calibration";

const DEFAULT_THRESHOLDS = kpiConfigSchema.parse({});

describe("lib/analytics/wire-break-calibration", () => {
  it("matches confirmed wire break stop categories and rejects preventive/other categories", () => {
    expect(isConfirmedWireBreakStop("Wire Break / Splice")).toBe(true);
    expect(isConfirmedWireBreakStop("Wire Break")).toBe(true);
    expect(isConfirmedWireBreakStop("قطع سلك")).toBe(true);
    expect(isConfirmedWireBreakStop("Tension / Sensor Check")).toBe(false);
    expect(isConfirmedWireBreakStop("Coolant / Water")).toBe(false);
    expect(isConfirmedWireBreakStop(null)).toBe(false);
  });

  it("extracts active-cutting telemetry in [stopped_at - 15 min, stopped_at) including overnight wraps", () => {
    const points = [
      { ts: "2026-12-05T23:40:00", channels: { "Feed Velocity": 1.6, "Line Velocity": 22 } }, // too early
      { ts: "2026-12-05T23:52:00", channels: { "Feed Velocity": 1.6, "Line Velocity": 22 } }, // inside 15m
      { ts: "2026-12-05T23:58:00", channels: { "Feed Velocity": 1.6, "Line Velocity": 22 } }, // inside 15m
      { ts: "2026-12-06T00:03:00", channels: { "Feed Velocity": 1.6, "Line Velocity": 22 } }, // inside 15m
      { ts: "2026-12-06T00:05:00", channels: { "Feed Velocity": 0, "Line Velocity": 0 } }, // stopped at break
    ];
    const win = extractPreBreakWindow(points, "00:05:00", 15);
    expect(win.map((p) => p.ts)).toEqual([
      "2026-12-05T23:52:00",
      "2026-12-05T23:58:00",
      "2026-12-06T00:03:00",
    ]);

    // When stop occurs just after midnight (00:02:00) and last telemetry point was 23:59:00
    const preMidnightOnly = [
      { ts: "2026-12-05T23:40:00", channels: { "Feed Velocity": 1.6, "Line Velocity": 22 } },
      { ts: "2026-12-05T23:52:00", channels: { "Feed Velocity": 1.6, "Line Velocity": 22 } },
      { ts: "2026-12-05T23:59:00", channels: { "Feed Velocity": 1.6, "Line Velocity": 22 } },
    ];
    const crossMidnight = extractPreBreakWindow(preMidnightOnly, "00:02:00", 15);
    expect(crossMidnight.map((p) => p.ts)).toEqual([
      "2026-12-05T23:52:00",
      "2026-12-05T23:59:00",
    ]);
  });

  it("strictly excludes legacy_1m operations from Dancer & Steady Torque calibration while allowing Tension", () => {
    const telemetryByOp = new Map<number, CalibrationOperationTelemetry>([
      [
        10,
        {
          operationId: 10,
          machineCode: "MWS-01",
          wireSerial: "W-10",
          stoneName: "Dyno",
          plannedTensionN: 180,
          points: [
            {
              ts: "2026-12-06T10:00:00",
              channels: {
                "Feed Velocity": 1.6,
                "Line Velocity": 22,
                "Dancer A1": 0.02, // averaged near 0 (legacy_1m!)
                "Main1 Torque": 108, // peak reversal (legacy_1m!)
                "Tension A1": 205, // 25N drift
                "Tension A2": 182, // 23N imbalance
              },
            },
            {
              ts: "2026-12-06T10:05:00",
              channels: { "Feed Velocity": 0, "Line Velocity": 0 },
            },
          ],
        },
      ],
      [
        11,
        {
          operationId: 11,
          machineCode: "MWS-01",
          wireSerial: "W-11",
          stoneName: "Dyno",
          plannedTensionN: 180,
          points: [
            {
              ts: "2026-12-06T12:00:00",
              channels: {
                "Feed Velocity": 1.6,
                "Line Velocity": 22,
                "Dancer A1": 0.01,
                "Main1 Torque": 107,
                "Tension A1": 181,
                "Tension A2": 181.5,
              },
            },
          ],
        },
      ],
    ]);

    const report = computeWireBreakCalibration({
      breakStops: [
        {
          operation_id: 10,
          stopped_at: "10:05:00",
          feed_pos_mm: 900,
          category: "Wire Break / Splice",
          duration_min: 30,
        },
      ],
      telemetryByOp,
      currentThresholds: DEFAULT_THRESHOLDS,
    });

    expect(report.highResBreakCount).toBe(0);
    expect(report.legacyBreakCount).toBe(1);
    expect(report.confidence).toBe("low");
    // Dancer & Steady Torque MUST remain at currentThresholds (never calibrated to 0.02 or 108!)
    expect(report.recommendedThresholds.wbg_dancer_warn).toBe(DEFAULT_THRESHOLDS.wbg_dancer_warn);
    expect(report.recommendedThresholds.wbg_dancer_crit).toBe(DEFAULT_THRESHOLDS.wbg_dancer_crit);
    expect(report.recommendedThresholds.wbg_steady_torque_warn_pct).toBe(
      DEFAULT_THRESHOLDS.wbg_steady_torque_warn_pct
    );
    expect(report.recommendedThresholds.wbg_steady_torque_crit_pct).toBe(
      DEFAULT_THRESHOLDS.wbg_steady_torque_crit_pct
    );
    const dancerStat = report.channels.find((c) => c.key === "dancer");
    expect(dancerStat?.calibrated).toBe(false);
    expect(dancerStat?.skippedLegacyCount).toBe(1);
  });

  it("calibrates all high-res 5s channels from multiple historical breaks vs healthy baseline", () => {
    const telemetryByOp = new Map();
    const breakStops = [];

    // 4 high-res break operations with elevated pre-break Dancer (3.6–4.4) & Steady Torque (81–88%)
    for (let i = 1; i <= 4; i++) {
      const opId = 100 + i;
      breakStops.push({
        operation_id: opId,
        stopped_at: "14:15:00",
        feed_pos_mm: 1000 + i * 50,
        category: "Wire Break / Splice",
        duration_min: 25,
      });
      telemetryByOp.set(opId, {
        operationId: opId,
        machineCode: "MWS-01",
        wireSerial: `W-${opId}`,
        stoneName: "Botticino",
        plannedTensionN: 180,
        points: [
          {
            ts: "2026-12-06T14:05:00",
            channels: {
              "Feed Velocity": 1.6,
              "Line Velocity": 22,
              "Dancer A1 Peak": 3.4 + i * 0.25,
              "Dancer A1 Std": 1.4 + i * 0.1,
              "Tension A1 Dev": 18 + i * 2,
              "Tension Imbalance": 14 + i * 2,
              "Steady Torque Avg": 80 + i * 2,
              "Torque Imbalance": 15 + i * 2,
            },
          },
          {
            ts: "2026-12-06T14:12:00",
            channels: {
              "Feed Velocity": 1.6,
              "Line Velocity": 22,
              "Dancer A1 Peak": 3.6 + i * 0.2,
              "Dancer A1 Std": 1.6 + i * 0.1,
              "Tension A1 Dev": 20 + i * 2,
              "Tension Imbalance": 16 + i * 2,
              "Steady Torque Avg": 82 + i * 1.5,
              "Torque Imbalance": 16 + i * 2,
            },
          },
        ],
      });
    }

    // 4 healthy operations with calm Dancer (0.9–1.3) & Steady Torque (56–62%)
    for (let i = 1; i <= 4; i++) {
      const opId = 200 + i;
      telemetryByOp.set(opId, {
        operationId: opId,
        machineCode: "MWS-01",
        wireSerial: `W-${opId}`,
        stoneName: "Botticino",
        plannedTensionN: 180,
        points: [
          {
            ts: "2026-12-06T11:00:00",
            channels: {
              "Feed Velocity": 1.6,
              "Line Velocity": 22,
              "Dancer A1 Peak": 0.9 + i * 0.1,
              "Dancer A1 Std": 0.35,
              "Tension A1 Dev": 3 + i * 0.5,
              "Tension Imbalance": 2 + i * 0.5,
              "Steady Torque Avg": 56 + i * 1.5,
              "Torque Imbalance": 4 + i * 0.5,
            },
          },
        ],
      });
    }

    const report = computeWireBreakCalibration({
      breakStops,
      telemetryByOp,
      currentThresholds: DEFAULT_THRESHOLDS,
    });

    expect(report.highResBreakCount).toBe(4);
    expect(report.legacyBreakCount).toBe(0);
    expect(report.confidence).toBe("medium");
    expect(report.forensicCases.length).toBe(4);
    expect(report.recommendedThresholds.wbg_dancer_warn).toBeGreaterThan(1.3);
    expect(report.recommendedThresholds.wbg_dancer_warn).toBeLessThan(
      report.recommendedThresholds.wbg_dancer_crit
    );
    expect(report.recommendedThresholds.wbg_steady_torque_warn_pct).toBeGreaterThan(62);
    expect(report.recommendedThresholds.wbg_steady_torque_crit_pct).toBeLessThan(95);
    expect(report.channels.find((c) => c.key === "dancer")?.calibrated).toBe(true);
  });
});
