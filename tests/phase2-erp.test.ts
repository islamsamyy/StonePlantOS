import { describe, expect, it } from "vitest";
import { predictWireRemainingLife } from "../lib/wire-life";
import { evaluatePmTask, type PmTaskInput } from "../lib/maintenance-engine";

describe("Phase 2: predictWireRemainingLife", () => {
  it("computes observed wear rate and remaining m² accurately", () => {
    // 7.3 -> 6.7 = 0.6 mm used over 600 m² (0.1 mm / 100 m²)
    // Remaining until 6.1 = 0.6 mm -> ~600 m² remaining, 50% life left
    const res = predictWireRemainingLife({
      initialBeadMm: 7.3,
      minBeadMm: 6.1,
      currentBeadMm: 6.7,
      totalAreaM2: 600,
      dbStatus: "active",
    });

    expect(res.wearUsedMm).toBeCloseTo(0.6, 5);
    expect(res.remainingBeadMm).toBeCloseTo(0.6, 5);
    expect(res.lifeRemainingPct).toBeCloseTo(50, 5);
    expect(res.wearMmPer100M2).toBeCloseTo(0.1, 5);
    expect(res.estimatedRemainingM2).toBeCloseTo(600, 1);
    expect(res.urgency).toBe("healthy");
  });

  it("flags inspect when remaining life drops below 30% and retire at <= 10% or retired status", () => {
    const warn = predictWireRemainingLife({
      initialBeadMm: 7.3,
      minBeadMm: 6.1,
      currentBeadMm: 6.4, // 0.3 / 1.2 = 25%
      totalAreaM2: 900,
      dbStatus: "active",
    });
    expect(warn.urgency).toBe("inspect");

    const retired = predictWireRemainingLife({
      initialBeadMm: 7.3,
      minBeadMm: 6.1,
      currentBeadMm: 6.05,
      totalAreaM2: 1200,
      dbStatus: "active",
    });
    expect(retired.remainingBeadMm).toBe(0);
    expect(retired.estimatedRemainingM2).toBe(0);
    expect(retired.urgency).toBe("retire");
  });
});

describe("Phase 2: evaluatePmTask", () => {
  const baseTask: PmTaskInput = {
    id: 1,
    code: "PM-101",
    machine_code: "MWS-01",
    title: "Spindle Bearing Greasing",
    trigger_type: "hours",
    interval_value: 200,
    last_completed_at: "2026-10-01T00:00:00Z",
    last_completed_hours: 1000,
    last_completed_area_m2: 5000,
    created_at: "2026-09-01T00:00:00Z",
    status: "scheduled",
  };

  it("marks hours-based PM as ok, due_soon (>=85%), and overdue (>=100%)", () => {
    const ok = evaluatePmTask(baseTask, { totalHours: 1100, totalAreaM2: 5500 });
    expect(ok.dueState).toBe("ok");
    expect(ok.progressPct).toBeCloseTo(50, 5);
    expect(ok.remainingValue).toBeCloseTo(100, 5);

    const dueSoon = evaluatePmTask(baseTask, { totalHours: 1180, totalAreaM2: 5500 });
    expect(dueSoon.dueState).toBe("due_soon");
    expect(dueSoon.progressPct).toBeCloseTo(90, 5);

    const overdue = evaluatePmTask(baseTask, { totalHours: 1240, totalAreaM2: 5500 });
    expect(overdue.dueState).toBe("overdue");
    expect(overdue.remainingValue).toBe(0);
  });

  it("evaluates area_m2 and calendar_days triggers properly", () => {
    const areaTask: PmTaskInput = {
      ...baseTask,
      trigger_type: "area_m2",
      interval_value: 1000,
    };
    const areaEval = evaluatePmTask(areaTask, { totalHours: 1100, totalAreaM2: 6100 });
    expect(areaEval.dueState).toBe("overdue");
    expect(areaEval.unitLabel).toBe("m²");

    const calTask: PmTaskInput = {
      ...baseTask,
      trigger_type: "calendar_days",
      interval_value: 30,
      last_completed_at: "2026-10-01T00:00:00Z",
    };
    const nowMs = Date.parse("2026-10-28T00:00:00Z"); // 27 days = 90%
    const calEval = evaluatePmTask(calTask, { totalHours: 0, totalAreaM2: 0 }, nowMs);
    expect(calEval.dueState).toBe("due_soon");
    expect(calEval.elapsedValue).toBeCloseTo(27, 3);
    expect(calEval.unitLabel).toBe("days");
  });
});
