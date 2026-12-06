import { describe, expect, it } from "vitest";
import { kpiConfigSchema } from "../lib/platform-config";
import {
  advanceLiveDebounceState,
  createInitialDebounceState,
  evaluateOperationStabilitySeries,
  evaluatePreCutWireRisk,
  evaluateWireBreakWindow,
  extractWindowStabilitySignals,
} from "../lib/wire-break-guard";

const DEFAULT_THRESHOLDS = kpiConfigSchema.parse({});

describe("lib/wire-break-guard — physics engine", () => {
  it("gates out stopped and retracting windows and resets live streaks", () => {
    const stoppedSignals = extractWindowStabilitySignals(
      [
        {
          ts: "2026-12-06T10:00:00",
          channels: {
            "Feed Velocity": 0,
            "Line Velocity": 0,
            "Dancer A1": 5.0,
            "Tension A1": 120,
            "Tension A2": 180,
            "Main1 Torque": 95,
          },
        },
      ],
      180
    );
    const evStopped = evaluateWireBreakWindow(stoppedSignals, DEFAULT_THRESHOLDS);
    expect(evStopped.activeCutting).toBe(false);
    expect(evStopped.riskScore).toBe(0);
    expect(evStopped.riskLevel).toBe("safe");

    const retractSignals = extractWindowStabilitySignals(
      [
        {
          ts: "2026-12-06T10:00:05",
          channels: {
            "Feed Velocity": -2.5,
            "Line Velocity": 22,
            "Dancer A1": 4.5,
            "Main1 Torque": 90,
          },
        },
      ],
      180
    );
    const evRetract = evaluateWireBreakWindow(retractSignals, DEFAULT_THRESHOLDS);
    expect(evRetract.activeCutting).toBe(false);
    expect(evRetract.riskScore).toBe(0);

    const prevState = {
      consecutive_crit_windows: 2,
      consecutive_multi_crit_windows: 1,
      consecutive_extreme_windows: 2,
      last_andon_at: null,
    };
    const next = advanceLiveDebounceState(
      prevState,
      evRetract,
      DEFAULT_THRESHOLDS,
      "2026-12-06T10:00:05"
    );
    expect(next.nextState.consecutive_crit_windows).toBe(0);
    expect(next.nextState.consecutive_multi_crit_windows).toBe(0);
    expect(next.nextState.consecutive_extreme_windows).toBe(0);
    expect(next.shouldTriggerAndon).toBe(false);
  });

  it("excludes direction-reversal torque spikes (~108%) from steady-state cutting load", () => {
    const signals = extractWindowStabilitySignals(
      [
        {
          ts: "2026-12-06T10:01:00",
          channels: {
            "Feed Velocity": 1.6,
            "Line Velocity": -22,
            "Main1 Torque": -58,
            "Main2 Torque": -59,
            "Main3 Torque": -57,
            "Main4 Torque": -58,
            "Tension A1": 181,
            "Tension A2": 181.5,
            "Dancer A1": -0.8,
            "Dancer A2": 0.4,
          },
        },
        {
          ts: "2026-12-06T10:01:05",
          channels: {
            "Feed Velocity": 1.6,
            "Line Velocity": -0.9, // reversal transition
            "Main1 Torque": -108,
            "Main2 Torque": -107,
            "Main3 Torque": -108,
            "Main4 Torque": -106,
            "Tension A1": 181,
            "Tension A2": 181,
            "Dancer A1": 1.1,
            "Dancer A2": -0.6,
          },
        },
        {
          ts: "2026-12-06T10:01:10",
          channels: {
            "Feed Velocity": 1.6,
            "Line Velocity": 22,
            "Main1 Torque": 57,
            "Main2 Torque": 59,
            "Main3 Torque": 58,
            "Main4 Torque": 56,
            "Tension A1": 180.5,
            "Tension A2": 181,
            "Dancer A1": 0.6,
            "Dancer A2": -0.5,
          },
        },
      ],
      180
    );

    expect(signals.resolution).toBe("high_res_5s");
    expect(signals.steadyTorqueAvgPct).toBeGreaterThan(55);
    expect(signals.steadyTorqueAvgPct).toBeLessThan(62);
    const ev = evaluateWireBreakWindow(signals, DEFAULT_THRESHOLDS);
    expect(ev.riskLevel).toBe("safe");
    expect(ev.riskScore).toBeLessThan(40);
  });

  it("enforces single-signal floor overrides (warn->watch, crit->warning, extreme sustained->critical)", () => {
    const warnEval = evaluateWireBreakWindow(
      {
        activeCutting: true,
        resolution: "high_res_5s",
        depthMm: 950,
        feedVelMmMin: 1.6,
        lineVelMS: 22,
        dancerPeak: 2.3,
        dancerStd: 0.9,
        tensionDriftN: 2,
        tensionImbalanceN: 1,
        steadyTorqueAvgPct: 58,
        torqueImbalancePct: 3,
        torqueFeedRatio: 36,
      },
      DEFAULT_THRESHOLDS
    );
    expect(warnEval.riskScore).toBeGreaterThanOrEqual(45);
    expect(warnEval.riskLevel).toBe("watch");

    const critEval = evaluateWireBreakWindow(
      {
        activeCutting: true,
        resolution: "high_res_5s",
        depthMm: 950,
        feedVelMmMin: 1.6,
        lineVelMS: 22,
        dancerPeak: 3.9,
        dancerStd: 1.8,
        tensionDriftN: 2,
        tensionImbalanceN: 1,
        steadyTorqueAvgPct: 58,
        torqueImbalancePct: 3,
        torqueFeedRatio: 36,
      },
      DEFAULT_THRESHOLDS
    );
    expect(critEval.riskScore).toBeGreaterThanOrEqual(70);
    expect(critEval.riskLevel).toBe("warning");
    expect(critEval.reasonsEn.length).toBeGreaterThan(0);
    expect(critEval.reasonsAr.length).toBeGreaterThan(0);

    // Single-channel catastrophic tension drop >= 35N sustained across 3 windows
    const extremeEval = evaluateWireBreakWindow(
      {
        activeCutting: true,
        resolution: "high_res_5s",
        depthMm: 1120,
        feedVelMmMin: 1.6,
        lineVelMS: 22,
        dancerPeak: 1.0,
        dancerStd: 0.3,
        tensionDriftN: 40, // >= 1.6 * 22 (35.2N) => extreme
        tensionImbalanceN: 4,
        steadyTorqueAvgPct: 58,
        torqueImbalancePct: 3,
        torqueFeedRatio: 36,
      },
      DEFAULT_THRESHOLDS
    );
    expect(extremeEval.hasExtremeSignal).toBe(true);

    let state = createInitialDebounceState();
    let res = advanceLiveDebounceState(state, extremeEval, DEFAULT_THRESHOLDS, "2026-12-06T10:02:00");
    expect(res.shouldTriggerAndon).toBe(false);
    state = res.nextState;
    res = advanceLiveDebounceState(state, extremeEval, DEFAULT_THRESHOLDS, "2026-12-06T10:02:05");
    expect(res.shouldTriggerAndon).toBe(false);
    state = res.nextState;
    res = advanceLiveDebounceState(state, extremeEval, DEFAULT_THRESHOLDS, "2026-12-06T10:02:10");
    expect(res.shouldTriggerAndon).toBe(true);
    expect(res.effectiveRiskLevel).toBe("critical");
    expect(res.effectiveRiskScore).toBeGreaterThanOrEqual(90);
  });

  it("fires 2-signal fast path on 2nd consecutive window and enforces cooldown", () => {
    const twoCritEval = evaluateWireBreakWindow(
      {
        activeCutting: true,
        resolution: "high_res_5s",
        depthMm: 1200,
        feedVelMmMin: 1.6,
        lineVelMS: 22,
        dancerPeak: 3.8, // crit
        dancerStd: 1.9,
        tensionDriftN: 24, // crit
        tensionImbalanceN: 8,
        steadyTorqueAvgPct: 60,
        torqueImbalancePct: 4,
        torqueFeedRatio: 37.5,
      },
      DEFAULT_THRESHOLDS
    );
    expect(twoCritEval.criticalSignalCount).toBe(2);

    // 1st isolated glitch must NOT trigger Auto-Andon
    const r1 = advanceLiveDebounceState(
      createInitialDebounceState(),
      twoCritEval,
      DEFAULT_THRESHOLDS,
      "2026-12-06T10:05:00"
    );
    expect(r1.shouldTriggerAndon).toBe(false);

    // 2nd consecutive window triggers Auto-Andon and elevates score >= 90
    const r2 = advanceLiveDebounceState(
      r1.nextState,
      twoCritEval,
      DEFAULT_THRESHOLDS,
      "2026-12-06T10:05:05"
    );
    expect(r2.shouldTriggerAndon).toBe(true);
    expect(r2.effectiveRiskScore).toBeGreaterThanOrEqual(90);
    expect(r2.effectiveRiskLevel).toBe("critical");

    // Within 5-minute cooldown -> suppressed
    const r3 = advanceLiveDebounceState(
      r2.nextState,
      twoCritEval,
      DEFAULT_THRESHOLDS,
      "2026-12-06T10:07:00"
    );
    expect(r3.shouldTriggerAndon).toBe(false);
    expect(r3.suppressedByCooldown).toBe(true);
  });

  it("handles legacy_1m buckets safely without treating reversal peak torque (108%) as steady overload", () => {
    const legacySignals = extractWindowStabilitySignals(
      [
        {
          ts: "2026-12-06T10:00:00",
          channels: {
            "Feed Velocity": 1.6,
            "Line Velocity": 22,
            "Main1 Torque": 108,
            "Main2 Torque": 107,
            "Main3 Torque": 108,
            "Main4 Torque": 107,
            "Tension A1": 181,
            "Tension A2": 181.5,
            "Dancer A1": 0.05,
            "Dancer A2": -0.02,
          },
        },
      ],
      180
    );
    expect(legacySignals.resolution).toBe("legacy_1m");
    expect(legacySignals.steadyTorqueAvgPct).toBeNull();
    const ev = evaluateWireBreakWindow(legacySignals, DEFAULT_THRESHOLDS);
    expect(ev.riskLevel).toBe("safe");
  });

  it("computes operation stability summary and detects Near-Miss events from high-res buckets", () => {
    const summary = evaluateOperationStabilitySeries(
      [
        {
          ts: "2026-12-06T10:00:00",
          channels: {
            "Feed Cutting Position": 400,
            "Feed Velocity": 1.6,
            "Line Velocity": 22,
            "Dancer A1 Peak": 1.1,
            "Dancer A1 Std": 0.4,
            "Tension A1 Dev": 2,
            "Tension Imbalance": 1,
            "Steady Torque Avg": 58,
            "Torque Imbalance": 3,
          },
        },
        {
          ts: "2026-12-06T10:01:00",
          channels: {
            "Feed Cutting Position": 401.6,
            "Feed Velocity": 1.6,
            "Line Velocity": 22,
            "Dancer A1 Peak": 4.2,
            "Dancer A1 Std": 2.1,
            "Tension A1 Dev": 25,
            "Tension Imbalance": 19,
            "Steady Torque Avg": 87,
            "Torque Imbalance": 15,
          },
        },
      ],
      [{ feed_pos_mm: 400, a1_tension_n: 180, a2_tension_n: 180 }],
      DEFAULT_THRESHOLDS
    );

    expect(summary.resolution).toBe("high_res_5s");
    expect(summary.max_dancer_peak).toBe(4.2);
    expect(summary.near_miss_count).toBe(1);
    expect(summary.peak_risk_level).toBe("critical");
    expect(summary.peak_risk_depth_mm).toBe(401.6);
  });

  it("evaluates Pre-Cut Risk and recommends safer Feed Velocity for worn wire + overdue groove", () => {
    const result = evaluatePreCutWireRisk({
      wireLifeRemainingPct: 18,
      wirePriorBreaks: 2,
      grooveWearStage: "overdue",
      grooveUseWearPct: 105,
      stoneName: "Botticino",
      stoneHardness: 10,
      plannedFeedVelMmMin: 2.0,
      plannedLineVelMS: 22,
      plannedTensionN: 195,
      benchmarkBreakFreeFeedMmMin: 1.6,
      benchmarkBreakFreeTensionN: 180,
    });

    expect(result.riskScore).toBeGreaterThanOrEqual(70);
    expect(["warning", "critical"]).toContain(result.riskLevel);
    expect(result.recommendedFeedVelMmMin).toBeLessThan(2.0);
    expect(result.recommendedTensionN).toBeLessThanOrEqual(180);
    expect(result.factorsEn.length).toBeGreaterThanOrEqual(3);
    expect(result.factorsAr.length).toBeGreaterThanOrEqual(3);
  });

  it("excludes post-reversal acceleration surge (|ΔLineVel| > 1.5 m/s) and gates slow-feed Torque/Feed", () => {
    const signals = extractWindowStabilitySignals(
      [
        {
          ts: "2026-12-06T13:22:48",
          channels: {
            "Feed Velocity": 1.6,
            "Line Velocity": 0.78,
            "Main1 Torque": 97.6,
            "Main2 Torque": 97.4,
            "Main3 Torque": 97.6,
            "Main4 Torque": 97.3,
            "Tension A1": 180.6,
            "Tension A2": 180.7,
            "Dancer A1": 0.94,
          },
        },
        {
          ts: "2026-12-06T13:22:53",
          channels: {
            "Feed Velocity": 1.6,
            "Line Velocity": 21.63, // immediate post-reversal accel spike!
            "Main1 Torque": 106.3,
            "Main2 Torque": 105.2,
            "Main3 Torque": 106.4,
            "Main4 Torque": 104.7,
            "Tension A1": 180.0,
            "Tension A2": 181.2,
            "Dancer A1": 1.45,
          },
        },
        {
          ts: "2026-12-06T13:22:58",
          channels: {
            "Feed Velocity": 1.6,
            "Line Velocity": 22.0,
            "Main1 Torque": 55.2,
            "Main2 Torque": 59.3,
            "Main3 Torque": 61.0,
            "Main4 Torque": 55.4,
            "Tension A1": 181.1,
            "Tension A2": 181.7,
            "Dancer A1": -0.2,
          },
        },
        {
          ts: "2026-12-06T13:23:03",
          channels: {
            "Feed Velocity": 1.6,
            "Line Velocity": 22.0,
            "Main1 Torque": 57.5,
            "Main2 Torque": 58.2,
            "Main3 Torque": 61.1,
            "Main4 Torque": 61.6,
            "Tension A1": 181.3,
            "Tension A2": 181.0,
            "Dancer A1": -1.1,
          },
        },
      ],
      180
    );

    expect(signals.steadyTorqueAvgPct).toBeLessThan(65);

    // Operator slowing down feed to 0.7 mm/min during startup ramp or protection must NOT trigger extreme
    const slowFeedEval = evaluateWireBreakWindow(
      {
        activeCutting: true,
        resolution: "high_res_5s",
        depthMm: 500,
        feedVelMmMin: 0.64,
        lineVelMS: 22,
        dancerPeak: 1.0,
        dancerStd: 0.4,
        tensionDriftN: 1.5,
        tensionImbalanceN: 1.0,
        steadyTorqueAvgPct: 62,
        torqueImbalancePct: 3,
        torqueFeedRatio: 62 / 0.64, // 96.8!
      },
      DEFAULT_THRESHOLDS
    );
    expect(slowFeedEval.hasExtremeSignal).toBe(false);
    expect(slowFeedEval.riskLevel).toBe("safe");
  });

  it("gates out a stopped saw immediately in multi-sample live 5s windows (latestFv <= 0.005)", () => {
    const signals = extractWindowStabilitySignals(
      [
        {
          ts: "2026-12-06T10:00:00",
          channels: {
            "Feed Velocity": 1.6,
            "Line Velocity": 22,
            "Dancer A1": 4.2,
            "Tension A1": 210,
            "Tension A2": 180,
          },
        },
        {
          ts: "2026-12-06T10:00:05",
          channels: {
            "Feed Velocity": 0, // operator stopped the saw!
            "Line Velocity": 0,
            "Dancer A1": 0,
            "Tension A1": 180,
            "Tension A2": 180,
          },
        },
      ],
      180
    );
    expect(signals.activeCutting).toBe(false);
  });
});
