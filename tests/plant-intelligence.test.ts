import { describe, expect, it } from "vitest";
import {
  computeEnergyIntelligence,
  computeGrooveQualityCorrelation,
  computeLiveCutAndRisk,
  computeNormalizedOperators,
  computeQuarryAndCopq,
  computeSixBigLosses,
  computeSpeedWireFrontier,
  computeWireBatchRoi,
  simulatePlantWhatIf,
} from "../lib/analytics/plant-intelligence";

describe("Plant Intelligence & Economics Engine", () => {
  it("computes Six Big Losses OEE waterfall in hours and currency and identifies top money leak", () => {
    const res = computeSixBigLosses({
      totalCuttingHours: 100,
      plannedOffShiftHours: 40,
      breakdownAndIdleHours: 25,
      changeoverHours: 15,
      inOpStopHours: 10,
      retractionHours: 2,
      totalAreaM2: 1440,
      targetRateM2H: 18, // ideal = 80h → slowSpeed = 20h
      rejectedSlabs: 20,
      totalSlabs: 400, // 5% reject → qualityLoss = 4h
      contributionPerSawHour: 200,
    });

    expect(res.netProductiveHours).toBe(76);
    expect(res.biggestMoneyLeak?.id).toBe("breakdowns");
    expect(res.biggestMoneyLeak?.financialImpact).toBe(5000);
    expect(res.totalFinancialLoss).toBeGreaterThan(5000);
    expect(res.bars.length).toBe(8);
  });

  it("simulates What-If Digital Twin profit impact accurately", () => {
    const sim = simulatePlantWhatIf(
      {
        activeSaws: 1,
        monthlyAreaM2: 4000,
        oeePct: 55,
        fullCostPerM2: 38,
        wireCostPerM2: 18,
        sellingPricePerM2: 68,
        avgChangeoverHoursPerMonth: 60,
        avgUnplannedStopHoursPerMonth: 80,
        avgRateM2H: 15,
      },
      {
        smedReductionPct: 50,
        stopReductionPct: 25,
        speedGainPct: 0,
        wireCostDeltaPct: -10,
        extraSaws: 0,
      }
    );

    expect(sim.recoveredHoursPerMonth).toBe(50);
    expect(sim.projectedMonthlyAreaM2).toBe(4750);
    expect(sim.projectedCostPerM2).toBeLessThan(38);
    expect(sim.annualProfitDelta).toBeGreaterThan(0);
  });

  it("computes Quarry Block-to-Cash P&L, COPQ, and Yard Working Capital Aging", () => {
    const nowMs = Date.parse("2026-12-06T12:00:00Z");
    const res = computeQuarryAndCopq({
      rawBlocks: [
        {
          id: 1,
          quarry: "Galala Quarry",
          stone_name: "Galala",
          purchase_cost: 5000,
          status: "in_yard",
          received_at: "2026-08-01T00:00:00Z", // >90d
        },
      ],
      slabBundles: [
        {
          raw_block_id: 1,
          stone_name: "Galala",
          grade: "A",
          slab_count: 50,
          area_m2: 200,
          status: "in_stock",
          produced_at: "2026-11-25T00:00:00Z", // 0-30d
        },
        {
          raw_block_id: 1,
          stone_name: "Galala",
          grade: "B",
          slab_count: 10,
          area_m2: 40,
          status: "in_stock",
          produced_at: "2026-11-25T00:00:00Z",
        },
      ],
      avgProcessingCostPerM2: 20,
      sellingPricePerM2: 60,
      rejectedSlabsFromQc: 4,
      totalSlabsFromOps: 200,
      nowMs,
    });

    expect(res.quarries.length).toBe(1);
    expect(res.quarries[0].quarry).toBe("Galala Quarry");
    expect(res.quarries[0].gradeAPct).toBeCloseTo(83.3, 1);
    expect(res.copq.firstPassYieldPct).toBe(98);
    expect(res.copq.totalCopq).toBeGreaterThan(0);
    expect(res.aging.find((b) => b.bucket === "90+d")?.rawCapital).toBe(5000);
    expect(res.totalYardCapital).toBeGreaterThan(5000);
  });

  it("computes Speed-vs-Wire Frontier, Wire ROI, Fair Operators, Groove Quality, Cut ETA & Energy ESG", () => {
    const frontier = computeSpeedWireFrontier(
      [
        { stone_names: "Sunny", rate_m2_h: 10, line_per_m2: 22, power_per_m2_kwh: 12 },
        { stone_names: "Sunny", rate_m2_h: 15, line_per_m2: 20, power_per_m2_kwh: 11 },
        { stone_names: "Sunny", rate_m2_h: 22, line_per_m2: 34, power_per_m2_kwh: 13 },
      ],
      18,
      0.15,
      70
    );
    expect(frontier.length).toBe(1);
    expect(frontier[0].optimalBand).toBe("mid");

    const wireRoi = computeWireBatchRoi(
      [
        { serial: "W-01", ops_count: 5, total_area_m2: 1200, line_per_m2: 18, avg_rate_m2_h: 15, status: "active" },
        { serial: "W-02", ops_count: 4, total_area_m2: 900, line_per_m2: 24, avg_rate_m2_h: 14, status: "active" },
      ],
      20
    );
    expect(wireRoi[0].wireSerial).toBe("W-01");

    const opsNorm = computeNormalizedOperators(
      [
        { operation_id: 1, operator_start: "Ali", stone_names: "Sunny", rate_m2_h: 18, line_per_m2: 18, area_m2: 400, hours: 22 },
        { operation_id: 2, operator_start: "Ali", stone_names: "Sunny", rate_m2_h: 18, line_per_m2: 18, area_m2: 400, hours: 22 },
        { operation_id: 3, operator_start: "Omar", stone_names: "Sunny", rate_m2_h: 12, line_per_m2: 24, area_m2: 300, hours: 25 },
        { operation_id: 4, operator_start: "Omar", stone_names: "Sunny", rate_m2_h: 12, line_per_m2: 24, area_m2: 300, hours: 25 },
      ],
      new Map([[1, 1], [3, 5]])
    );
    expect(opsNorm[0].operator).toBe("Ali");
    expect(opsNorm[0].speedIndexPct).toBeGreaterThan(100);

    const gq = computeGrooveQualityCorrelation(
      [
        { operation_id: 1, measured_min_mm: 19.6, measured_max_mm: 20.4, bow_deflection_mm: 0.4, rejected_slabs: 0 },
        { operation_id: 2, measured_min_mm: 18.8, measured_max_mm: 21.1, bow_deflection_mm: 1.9, rejected_slabs: 4 },
      ],
      new Map([[1, 3], [2, 18]])
    );
    expect(gq.find((b) => b.band === "Uses 1–5")?.status).toBe("healthy");
    expect(gq.find((b) => b.band === "Uses 16+")?.status).toBe("regroove");

    const live = computeLiveCutAndRisk(
      [
        { operation_id: 99, machine_code: "MWS-01", stone_names: "Galala", status: "in_progress", started_at: "2026-12-06 10:00:00", hours: 4, calc_time_min: 720 },
      ],
      new Map([[99, { stop_count: 7, adherence_pct: 68, maxTorquePct: 88, maxTempC: 78 }]]),
      Date.parse("2026-12-06T14:00:00Z")
    );
    expect(live[0].breakRiskLevel).toBe("critical");
    expect(live[0].remainingHours).toBeGreaterThan(0);

    const esg = computeEnergyIntelligence(
      [
        { stone_names: "Galala", started_at: "2026-12-06 19:00:00", area_m2: 400, power_used_kwh: 4000 },
        { stone_names: "Galala", started_at: "2026-12-06 04:00:00", area_m2: 400, power_used_kwh: 4000 },
      ],
      new Map([["galala", 4]])
    );
    expect(esg.avgKwhPerM2).toBe(10);
    expect(esg.peakSharePct).toBe(50);
    expect(esg.co2KgPerM2).toBe(4.5);
  });
});
