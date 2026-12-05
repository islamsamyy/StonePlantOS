import { describe, expect, it } from "vitest";
import {
  computeDrumHealth,
  computeGrooveSetHealth,
  computeGrooveQualityCorrelation,
  recommendNextGrooveByMachine,
  computeGrooveCostAnalytics,
  formatCairoTimestamp,
  validateRecoatDiameter,
  buildGrooveSetUpdatePayload,
  type GrooveEventSummary,
  type GrooveQualityRecordInput,
  type GrooveStopInput,
} from "../lib/analytics/groove-intelligence";
import type {
  OperationKpiRow,
  RollerDrumKpiRow,
  RollerGrooveSetKpiRow,
} from "../lib/kpi";

function makeDrum(overrides: Partial<RollerDrumKpiRow> = {}): RollerDrumKpiRow {
  return {
    drum_id: 1,
    serial: "DRUM-MWS01-01",
    name: "MWS-01 Primary Drum",
    roller_position: "main_set",
    manufacturer: "Pedrini",
    coating_material: "Polyurethane 90A",
    initial_diameter_mm: 320,
    current_diameter_mm: 310,
    min_diameter_mm: 290,
    regroove_depth_loss_mm: 3.5,
    groove_sets_count: 6,
    purchase_cost: 4200,
    status: "mounted",
    mounted_machine_code: "MWS-01",
    mounted_at: "2026-11-01T08:00:00",
    installed_at: "2026-10-01T08:00:00",
    notes: null,
    coating_remaining_mm: 20,
    coating_life_pct: 66.67,
    estimated_regrooves_left: 5,
    active_sets_count: 6,
    worn_sets_count: 0,
    total_operations: 40,
    total_area_m2: 4000,
    total_hours: 320,
    regroove_events_count: 2,
    recoat_events_count: 0,
    total_service_cost: 1200,
    total_lifecycle_cost: 5400,
    cost_per_m2: 1.35,
    last_used_at: "2026-11-28T16:00:00",
    last_inspected_at: "2026-11-25T10:00:00",
    drawing_no: "DX3623J.50.5-22",
    core_diameter_mm: 272,
    slot_pitch_mm: 3.1,
    total_grooves: 736,
    groove_depth_mm: 1.2,
    set_pieces_count: 4,
    ...overrides,
  };
}

function makeSet(
  overrides: Partial<RollerGrooveSetKpiRow> = {}
): RollerGrooveSetKpiRow {
  return {
    groove_set_id: 101,
    drum_id: 1,
    drum_serial: "DRUM-MWS01-01",
    drum_name: "MWS-01 Primary Drum",
    drum_status: "mounted",
    machine_code: "MWS-01",
    groove_set: 1,
    pitch_mm: 22.5,
    target_slab_thickness_mm: 20,
    wire_diameter_mm: 7.3,
    max_uses: 30,
    manual_offset_uses: 0,
    regroove_count: 0,
    status: "active",
    last_regrooved_at: null,
    last_inspected_at: "2026-11-25T10:00:00",
    notes: null,
    current_diameter_mm: 310,
    min_diameter_mm: 290,
    logged_operations: 10,
    current_uses: 10,
    total_area_m2: 1200,
    total_hours: 90,
    last_used_at: "2026-11-28T12:00:00",
    worn_at_operation_id: null,
    worn_at: null,
    worn_by: null,
    ...overrides,
  };
}

function makeOp(overrides: Partial<OperationKpiRow> = {}): OperationKpiRow {
  return {
    operation_id: 1001,
    machine_code: "MWS-01",
    started_at: "2026-11-25T08:00:00",
    ended_at: "2026-11-25T18:00:00",
    status: "completed",
    batch_id: null,
    hours: 10,
    prev_operation_id: null,
    prev_ended_at: null,
    downtime_before_h: null,
    area_m2: 120,
    slabs: 30,
    stone_names: "Sunny",
    block_nos: "B-101",
    stone_rows_count: 1,
    rate_m2_h: 12,
    wire_id: 1,
    wire_serial: "W-01",
    operator_start: "Ahmed",
    operator_end: "Ahmed",
    groove_set: 1,
    groove_use_no: 10,
    wire_state: "Used",
    cutting_direction: "A1->A2",
    a1_length_m: 10000,
    a2_length_m: 500,
    wire_on_spools_m: 10500,
    power_before: 1000,
    next_power_before: 1300,
    power_used_kwh: 300,
    power_per_m2_kwh: 2.5,
    power_meter_reset: false,
    line_m: 1400,
    calc_time_min: 500,
    step_count: 5,
    line_per_m2: 11.6,
    total_loops: 30,
    loops_diff: 0,
    open_errors: 0,
    open_checks: 0,
    open_infos: 0,
    raw_gap_before_h: null,
    weekend_excluded_h: null,
    roller_drum_id: 1,
    groove_set_id: 101,
    ...overrides,
  };
}

describe("computeDrumHealth", () => {
  it("computes coating remaining mm, life pct, estimated regrooves, and healthy tier", () => {
    const res = computeDrumHealth(makeDrum({
      initial_diameter_mm: 320,
      current_diameter_mm: 311,
      min_diameter_mm: 290,
      regroove_depth_loss_mm: 3.5,
    }));

    expect(res.coatingRemainingMm).toBeCloseTo(21, 5);
    expect(res.coatingLifePct).toBeCloseTo(70, 5);
    expect(res.estimatedRegroovesLeft).toBe(6);
    expect(res.riskTier).toBe("healthy");
    expect(res.diameterDiscrepancyMm).toBeNull();
    expect(res.hasDiameterAdvisory).toBe(false);
  });

  it("clamps degenerate diameters (initial <= min or current < min) cleanly without NaN or negative numbers", () => {
    const belowMin = computeDrumHealth(makeDrum({
      initial_diameter_mm: 320,
      current_diameter_mm: 285,
      min_diameter_mm: 290,
      regroove_depth_loss_mm: 3.5,
    }));
    expect(belowMin.coatingRemainingMm).toBe(0);
    expect(belowMin.coatingLifePct).toBe(0);
    expect(belowMin.estimatedRegroovesLeft).toBe(0);
    expect(belowMin.riskTier).toBe("critical");

    const equalBounds = computeDrumHealth(makeDrum({
      initial_diameter_mm: 300,
      current_diameter_mm: 300,
      min_diameter_mm: 300,
      regroove_depth_loss_mm: 0,
    }));
    expect(equalBounds.coatingRemainingMm).toBe(0);
    expect(equalBounds.coatingLifePct).toBe(0);
    expect(equalBounds.estimatedRegroovesLeft).toBe(0);
    expect(Number.isFinite(equalBounds.coatingLifePct)).toBe(true);
  });

  it("raises a non-blocking inspection advisory when operation-sheet diameter diverges by > 2 mm", () => {
    const res = computeDrumHealth(
      makeDrum({ current_diameter_mm: 312 }),
      309.5
    );
    expect(res.diameterDiscrepancyMm).toBeCloseTo(2.5, 5);
    expect(res.hasDiameterAdvisory).toBe(true);

    const minorDiff = computeDrumHealth(
      makeDrum({ current_diameter_mm: 312 }),
      310.5
    );
    expect(minorDiff.diameterDiscrepancyMm).toBeCloseTo(1.5, 5);
    expect(minorDiff.hasDiameterAdvisory).toBe(false);
  });
});

describe("computeGrooveSetHealth", () => {
  it("classifies healthy, warning (>= 80% wear or high breakage), and critical (>= 95% or worn)", () => {
    const healthy = computeGrooveSetHealth(makeSet({ current_uses: 12, max_uses: 30 }));
    expect(healthy.remainingUses).toBe(18);
    expect(healthy.useWearPct).toBeCloseTo(40, 5);
    expect(healthy.riskTier).toBe("healthy");

    const warningWear = computeGrooveSetHealth(makeSet({ current_uses: 25, max_uses: 30 }));
    expect(warningWear.riskTier).toBe("warning");

    const warningBreakage = computeGrooveSetHealth(
      makeSet({ current_uses: 10, max_uses: 30 }),
      null,
      1.8,
      1.0
    );
    expect(warningBreakage.riskTier).toBe("warning");

    const criticalWear = computeGrooveSetHealth(makeSet({ current_uses: 29, max_uses: 30 }));
    expect(criticalWear.riskTier).toBe("critical");

    const wornStatus = computeGrooveSetHealth(makeSet({ current_uses: 5, max_uses: 30, status: "worn" }));
    expect(wornStatus.riskTier).toBe("critical");
  });
});

describe("computeGrooveQualityCorrelation", () => {
  it("buckets wear stages, computes thickness spread/bow/rejects, and includes aborted ops in breakage diagnostics", () => {
    const sets = [
      makeSet({ groove_set_id: 101, groove_set: 1, max_uses: 30 }),
      makeSet({ groove_set_id: 102, groove_set: 2, max_uses: 30 }),
    ];
    const operations: OperationKpiRow[] = [
      makeOp({ operation_id: 1, groove_set_id: 101, groove_set: 1, groove_use_no: 6, area_m2: 100, rate_m2_h: 15, status: "completed" }),
      makeOp({ operation_id: 2, groove_set_id: 101, groove_set: 1, groove_use_no: 27, area_m2: 100, rate_m2_h: 11, status: "completed" }),
      makeOp({ operation_id: 3, groove_set_id: 102, groove_set: 2, groove_use_no: 32, area_m2: 0, rate_m2_h: null, status: "aborted" }),
    ];
    const qualityRecords: GrooveQualityRecordInput[] = [
      { operation_id: 1, target_thickness_mm: 20, measured_min_mm: 19.8, measured_max_mm: 20.2, bow_deflection_mm: 0.3, rejected_slabs: 0, status: "pass" },
      { operation_id: 2, target_thickness_mm: 20, measured_min_mm: 19.1, measured_max_mm: 20.9, bow_deflection_mm: 1.4, rejected_slabs: 3, status: "reject" },
    ];
    const stops: GrooveStopInput[] = [
      { operation_id: 2, category: "Wire Breakage", reason: "Wire snap mid-block", duration_min: 45 },
      { operation_id: 3, category: "Wire Dressing / Splice", reason: "Wire break caused abort", duration_min: 60 },
      { operation_id: 1, category: "Power Outage", reason: "Grid dip", duration_min: 15 },
    ];

    const report = computeGrooveQualityCorrelation({
      grooveSets: sets,
      operations,
      qualityRecords,
      stops,
    });

    const early = report.wearStages.find((s) => s.stageKey === "early")!;
    const late = report.wearStages.find((s) => s.stageKey === "late")!;
    const overdue = report.wearStages.find((s) => s.stageKey === "overdue")!;

    expect(early.operationsCount).toBe(1);
    expect(early.breakageStopsCount).toBe(0);
    expect(early.avgThicknessSpreadMm).toBeCloseTo(0.4, 5);
    expect(early.rejectedSlabs).toBe(0);

    expect(late.operationsCount).toBe(1);
    expect(late.breakageStopsCount).toBe(1);
    expect(late.breakagesPer100M2).toBeCloseTo(1.0, 5);
    expect(late.avgThicknessSpreadMm).toBeCloseTo(1.8, 5);
    expect(late.avgBowDeflectionMm).toBeCloseTo(1.4, 5);
    expect(late.rejectedSlabs).toBe(3);

    // Aborted operation with 0 area still logs breakage stop, rate is null (never Infinity)
    expect(overdue.breakageStopsCount).toBe(1);
    expect(overdue.breakagesPer100M2).toBeNull();
  });
});

describe("recommendNextGrooveByMachine", () => {
  it("picks the healthiest active/standby set, respects thickness filter, skips worn sets, and emits action alerts", () => {
    const drum = makeDrum({
      drum_id: 1,
      serial: "DRUM-MWS01-01",
      mounted_machine_code: "MWS-01",
      current_diameter_mm: 293, // 10% coating life -> critical alert
      min_diameter_mm: 290,
      initial_diameter_mm: 320,
    });
    const sets = [
      makeSet({ groove_set_id: 101, groove_set: 1, current_uses: 28, max_uses: 30, target_slab_thickness_mm: 20, status: "active" }),
      makeSet({ groove_set_id: 102, groove_set: 2, current_uses: 4, max_uses: 30, target_slab_thickness_mm: 30, status: "active" }),
      makeSet({ groove_set_id: 103, groove_set: 3, current_uses: 6, max_uses: 30, target_slab_thickness_mm: 20, status: "standby" }),
      makeSet({ groove_set_id: 104, groove_set: 4, current_uses: 1, max_uses: 30, target_slab_thickness_mm: 20, status: "worn" }),
    ];

    const recs = recommendNextGrooveByMachine({
      drums: [drum],
      grooveSets: sets,
      correlationBySetId: new Map(),
      targetSlabThicknessMm: 20,
    });

    expect(recs).toHaveLength(1);
    expect(recs[0].machineCode).toBe("MWS-01");
    expect(recs[0].recommended?.grooveSet).toBe(3); // matches 20mm, healthy uses, skips worn #4
    expect(recs[0].backup?.grooveSet).toBe(2);
    expect(recs[0].recommended?.reasons.length).toBeGreaterThan(0);
    expect(recs[0].alerts.some((a) => a.type === "drum_coating_critical")).toBe(true);
    expect(recs[0].alerts.some((a) => a.type === "set_near_limit")).toBe(true);
  });
});

describe("computeGrooveCostAnalytics", () => {
  it("computes lifecycle totals, average regroove/recoat costs, and returns null cost/m2 when area is zero", () => {
    const drums = [
      makeDrum({
        drum_id: 1,
        purchase_cost: 4000,
        total_service_cost: 1000,
        total_lifecycle_cost: 5000,
        total_area_m2: 5000,
        regroove_events_count: 2,
        estimated_regrooves_left: 4,
      }),
      makeDrum({
        drum_id: 2,
        serial: "DRUM-SPARE-01",
        status: "spare",
        mounted_machine_code: null,
        purchase_cost: 4000,
        total_service_cost: 0,
        total_lifecycle_cost: 4000,
        total_area_m2: 0,
        regroove_events_count: 0,
        estimated_regrooves_left: 8,
      }),
    ];
    const events: GrooveEventSummary[] = [
      { drum_id: 1, event_type: "regroove", cost: 350 },
      { drum_id: 1, event_type: "regroove", cost: 450 },
      { drum_id: 1, event_type: "recoat", cost: 1800 },
      { drum_id: 1, event_type: "repair", cost: 200 },
    ];

    const summary = computeGrooveCostAnalytics(drums, events);
    expect(summary.totalPurchaseCost).toBe(8000);
    expect(summary.totalRegrooveCost).toBe(800);
    expect(summary.totalRecoatCost).toBe(1800);
    expect(summary.totalRepairCost).toBe(200);
    expect(summary.avgRegrooveCost).toBeCloseTo(400, 5);
    expect(summary.avgRecoatCost).toBeCloseTo(1800, 5);
    expect(summary.fleetAmortizedCostPerM2).toBeCloseTo(9000 / 5000, 5);

    const zeroAreaSummary = computeGrooveCostAnalytics([drums[1]], []);
    expect(zeroAreaSummary.fleetAmortizedCostPerM2).toBeNull();
    expect(zeroAreaSummary.avgRegrooveCost).toBeNull();
    expect(zeroAreaSummary.perDrum[0].amortizedCostPerM2).toBeNull();
    expect(zeroAreaSummary.perDrum[0].projectedCostPerM2AtEndOfLife).toBeNull();
  });
});

describe("groove action helpers (review regression guards)", () => {
  it("formats naive Africa/Cairo wall-clock timestamps for last_regrooved_at alignment", () => {
    // 2026-11-30T10:00:00Z is 2026-11-30T12:00:00 in Africa/Cairo (UTC+2 in November)
    const cairo = formatCairoTimestamp(new Date("2026-11-30T10:00:00Z"));
    expect(cairo).toBe("2026-11-30T12:00:00");
  });

  it("rejects recoat diameter <= min_diameter_mm and accepts valid fresh diameter", () => {
    expect(validateRecoatDiameter(280, 290).ok).toBe(false);
    expect(validateRecoatDiameter(290, 290).ok).toBe(false);
    expect(validateRecoatDiameter(null, 290).ok).toBe(false);
    expect(validateRecoatDiameter(320, 290).ok).toBe(true);
  });

  it("preserves wire_diameter_mm and notes when omitted from inline groove-set form", () => {
    const partial = buildGrooveSetUpdatePayload({
      pitchMm: 22.5,
      targetSlabThicknessMm: 20,
      maxUses: 35,
      manualOffsetUses: 2,
      status: "active",
      hasWireDiameter: false,
      wireDiameterMm: null,
      hasNotes: false,
      notes: "",
      updatedAt: "2026-11-30T12:00:00",
    });

    expect("wire_diameter_mm" in partial).toBe(false);
    expect("notes" in partial).toBe(false);
    expect(partial.max_uses).toBe(35);

    const full = buildGrooveSetUpdatePayload({
      pitchMm: 22.5,
      targetSlabThicknessMm: 20,
      maxUses: 35,
      manualOffsetUses: 2,
      status: "active",
      hasWireDiameter: true,
      wireDiameterMm: 7.5,
      hasNotes: true,
      notes: "Checked",
      updatedAt: "2026-11-30T12:00:00",
    });

    expect(full.wire_diameter_mm).toBe(7.5);
    expect(full.notes).toBe("Checked");
  });
});
