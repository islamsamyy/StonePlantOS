import { describe, expect, it } from "vitest";
import {
  kpiConfigSchema,
  resolveWireGuardThresholds,
  wireGuardConfigOverrideSchema,
} from "../lib/platform-config";
import { getAndonPreset, shouldAutoLogAndonStop } from "../lib/lean";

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
    const override = wireGuardConfigOverrideSchema.parse({
      wbg_dancer_crit: 4.2,
      wbg_steady_torque_crit_pct: 88,
    });
    const merged = resolveWireGuardThresholds(plant, override);
    expect(merged.wbg_dancer_crit).toBe(4.2);
    expect(merged.wbg_steady_torque_crit_pct).toBe(88);
    expect(merged.wbg_dancer_warn).toBe(2.0);
    expect(merged.wbg_sustain_windows).toBe(3);
  });

  it("registers wire_break_risk Andon preset and never auto-logs operation_stops for it", () => {
    const preset = getAndonPreset("wire_break_risk");
    expect(preset).toBeDefined();
    expect(preset?.defaultSeverity).toBe("critical");
    expect(shouldAutoLogAndonStop("wire_break_risk")).toBe(false);
    expect(shouldAutoLogAndonStop("wire_break")).toBe(true);
    expect(shouldAutoLogAndonStop("maintenance")).toBe(true);
  });
});
