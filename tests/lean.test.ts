import { describe, expect, it } from "vitest";
import {
  ANDON_PRESETS,
  PRE_CUT_STANDARD_CHECKS,
  SMED_DEFAULT_STEPS,
  appendStandardWorkTag,
  computeFiveSSummary,
  computeSmedSummary,
  computeStopClassificationStats,
  computeTaktPace,
  computeValueStreamMap,
  formatStandardWorkTag,
  isStopUnclassified,
} from "../lib/lean";

describe("Lean Starter Pack #1 — Stop Classifier, Takt Time & Standard Work", () => {
  it("computes stop classification coverage and sorts unclassified stops longest-first (Pareto)", () => {
    const stats = computeStopClassificationStats([
      {
        operation_id: 101,
        stop_no: 1,
        stopped_at: "2026-10-01 09:00",
        resumed_at: "2026-10-01 09:20",
        duration_min: 20,
        feed_pos_mm: 100,
        category: "Unclassified",
        reason: null,
        source: "telemetry",
      },
      {
        operation_id: 105,
        stop_no: 2,
        stopped_at: "2026-10-02 10:00",
        resumed_at: "2026-10-02 12:00",
        duration_min: 120,
        feed_pos_mm: 300,
        category: "غير مصنف",
        reason: null,
        source: "telemetry",
      },
      {
        operation_id: 106,
        stop_no: 1,
        stopped_at: "2026-10-03 11:00",
        resumed_at: "2026-10-03 12:00",
        duration_min: 60,
        feed_pos_mm: 200,
        category: "Wire Break",
        reason: "Bead worn",
        source: "manual",
      },
    ]);

    expect(isStopUnclassified("Unclassified")).toBe(true);
    expect(isStopUnclassified("غير مصنف")).toBe(true);
    expect(isStopUnclassified("Wire Break")).toBe(false);

    expect(stats.totalStops).toBe(3);
    expect(stats.unclassifiedStops).toBe(2);
    expect(stats.classifiedStops).toBe(1);
    expect(stats.totalMinutes).toBe(200);
    expect(stats.unclassifiedMinutes).toBe(140);
    expect(stats.classifiedCoveragePct).toBe(30);
    expect(stats.prioritizedUnclassified[0].operation_id).toBe(105);
    expect(stats.prioritizedUnclassified[0].duration_min).toBe(120);
  });

  it("computes Customer Order Demand Takt pace and status accurately", () => {
    const res = computeTaktPace({
      openOrders: [
        { orderId: 1, dueDate: "2026-12-13", remainingAreaM2: 1440 },
      ],
      actualRateM2H: 15,
      targetRateM2H: 18,
      activeSawsCount: 1,
      workingHoursPerDay: 24,
      workingDaysPerWeek: 6,
      avgAreaPerSlabM2: 4.5,
      nowIso: "2026-12-06T08:00:00Z",
    });

    expect(res.mode).toBe("order_demand");
    expect(res.backlogAreaM2).toBe(1440);
    expect(res.requiredTaktRateM2H).toBeGreaterThan(0);
    expect(res.actualRateM2H).toBe(15);
    expect(res.taktMinutesPerSlab).toBeGreaterThan(0);
    expect(["ahead", "on_takt", "behind"]).toContain(res.status);
  });

  it("falls back to Plant Target mode when no open customer orders exist", () => {
    const res = computeTaktPace({
      openOrders: [],
      actualRateM2H: 21,
      targetRateM2H: 18,
      activeSawsCount: 1,
    });

    expect(res.mode).toBe("plant_target");
    expect(res.requiredTaktRateM2H).toBe(18);
    expect(res.actualRateM2H).toBe(21);
    expect(res.status).toBe("ahead");
    expect(res.varianceM2H).toBe(3);
  });

  it("formats and appends Pre-Cut Standard Work audit tags cleanly", () => {
    const allIds = PRE_CUT_STANDARD_CHECKS.map((c) => c.id);
    const okTag = formatStandardWorkTag(allIds);
    expect(okTag).toBe(`[Standard Work ${allIds.length}/${allIds.length} OK]`);

    const partialTag = formatStandardWorkTag(
      allIds.slice(0, 4),
      "Guard sensor awaiting replacement"
    );
    expect(partialTag).toContain("Missing:");
    expect(partialTag).toContain("Guard sensor awaiting replacement");

    const merged = appendStandardWorkTag(
      "Wire tension normal [Standard Work 3/6 · Missing: x]",
      okTag
    );
    expect(merged).toBe(`Wire tension normal\n${okTag}`);
  });
});

describe("Lean Packs #2 & #3 — Andon, SMED, 5S & Value Stream Map (VSM)", () => {
  it("exposes 6 Andon presets and 7 SMED internal/external default steps", () => {
    expect(ANDON_PRESETS.length).toBe(6);
    expect(ANDON_PRESETS.some((p) => p.type === "wire_break")).toBe(true);
    expect(SMED_DEFAULT_STEPS.some((s) => s.type === "internal")).toBe(true);
    expect(SMED_DEFAULT_STEPS.some((s) => s.type === "external")).toBe(true);
  });

  it("computes SMED internal/external averages, target adherence, and external share", () => {
    const empty = computeSmedSummary([]);
    expect(empty.count).toBe(0);
    expect(empty.avgInternalMin).toBeNull();

    const summary = computeSmedSummary([
      {
        id: 1,
        machine_code: "MWS-01",
        operator_name: "Ahmed",
        target_min: 45,
        internal_min: 30,
        external_min: 20,
        total_min: 50,
        steps_json: [],
        notes: null,
        created_at: "2026-12-01T10:00:00Z",
      },
      {
        id: 2,
        machine_code: "MWS-01",
        operator_name: "Hassan",
        target_min: 45,
        internal_min: 60,
        external_min: 30,
        total_min: 90,
        steps_json: [],
        notes: null,
        created_at: "2026-12-02T10:00:00Z",
      },
    ]);

    expect(summary.count).toBe(2);
    expect(summary.avgInternalMin).toBe(45);
    expect(summary.avgExternalMin).toBe(25);
    expect(summary.avgTotalMin).toBe(70);
    expect(summary.underTargetPct).toBe(50);
    expect(summary.externalSharePct).toBeCloseTo(35.71, 1);
  });

  it("computes 5S audit average score, percentage, and weakest pillar", () => {
    const empty = computeFiveSSummary([]);
    expect(empty.count).toBe(0);
    expect(empty.weakestPillar).toBeNull();

    const summary = computeFiveSSummary([
      {
        id: 1,
        zone: "MWS-01 Saw Bay",
        auditor_name: "Lead",
        sort_score: 5,
        set_in_order_score: 4,
        shine_score: 2,
        standardize_score: 4,
        sustain_score: 5,
        total_score: 20,
        notes: null,
        created_at: "2026-12-05T08:00:00Z",
      },
      {
        id: 2,
        zone: "Block Yard",
        auditor_name: "Lead",
        sort_score: 5,
        set_in_order_score: 4,
        shine_score: 2,
        standardize_score: 4,
        sustain_score: 5,
        total_score: 20,
        notes: null,
        created_at: "2026-12-06T08:00:00Z",
      },
    ]);

    expect(summary.count).toBe(2);
    expect(summary.avgTotalScore).toBe(20);
    expect(summary.avgPct).toBe(80);
    expect(summary.pillars.shine).toBe(2);
    expect(summary.weakestPillar).toBe("shine");
  });

  it("computes Value Stream Map lead time, VA/NVA split, PCE %, and biggest waste stage", () => {
    const vsm = computeValueStreamMap({
      avgYardWaitH: 20,
      avgChangeoverH: 1.5,
      avgActiveCuttingH: 15,
      avgInOpStopsH: 3.5,
      avgPostCutQcWaitH: 10,
    });

    expect(vsm.stages.length).toBe(5);
    expect(vsm.totalLeadTimeH).toBe(50);
    expect(vsm.valueAddedH).toBe(15);
    expect(vsm.nonValueAddedH).toBe(35);
    expect(vsm.pcePct).toBe(30);
    expect(vsm.biggestWasteStage?.id).toBe("yard_wait");
  });
});
