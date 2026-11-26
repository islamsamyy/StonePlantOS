import { describe, expect, it } from "vitest";
import { computeExecutiveScorecard, computeSpcAndCpk } from "../lib/kpi-scorecard";
import { calculateBlockYield, optimizeThicknessMix } from "../lib/or/yield";
import { scheduleProductionJobs, simulateCapacityWhatIf } from "../lib/or/scheduler";
import { computeCommercialQuote, optimizeBlockAllocation } from "../lib/or/allocation-quote";
import {
  computeInventoryPolicy,
  forecastExponentialSmoothing,
  simulateDueDateMonteCarlo,
} from "../lib/or/reliability-inventory";

describe("Roadmap v2: KPI Scorecard & SPC Cpk", () => {
  it("computes Cpk and capability status accurately", () => {
    const tight = computeSpcAndCpk([20.0, 20.05, 19.95, 20.02, 19.98, 20.01], 19.0, 21.0);
    expect(tight.status).toBe("capable");
    expect(tight.cpk).toBeGreaterThan(1.33);
    expect(tight.outOfControlCount).toBe(0);

    const wide = computeSpcAndCpk([18.5, 21.6, 19.2, 20.9], 19.0, 21.0);
    expect(wide.status).toBe("incapable");
  });

  it("computes OEE, MTBF/MTTR, Cost of Downtime, and Kerf Loss", () => {
    const sc = computeExecutiveScorecard({
      ops: [
        { operation_id: 1, status: "completed", hours: 10, area_m2: 180, slabs: 40, rate_m2_h: 18, downtime_before_h: 2 },
      ],
      costs: [
        { total_cost: 3000, wire_cost: 1200, power_cost: 300, estimated_revenue: 9000, hours: 10, area_m2: 180 },
      ],
      workOrders: [
        { task_id: 1, status: "completed", created_at: "2026-11-01T08:00:00Z", completed_at: "2026-11-01T10:00:00Z" },
        { task_id: null, status: "completed", created_at: "2026-11-02T08:00:00Z", completed_at: "2026-11-02T12:00:00Z" },
      ],
      qualityRecords: [
        { operation_id: 1, target_thickness_mm: 20, measured_min_mm: 19.9, measured_max_mm: 20.1, rejected_slabs: 2 },
      ],
      orders: [
        { status: "fulfilled", due_date: "2026-11-10", created_at: "2026-11-01T00:00:00Z", fulfilled_at: "2026-11-08T00:00:00Z" },
      ],
      openOrderAreaM2: 360,
      blockLoadingGapsH: [1.5, 2.5],
      targetRateM2H: 20,
      workingUtilizationPct: 80,
      countableDowntimeH: 5,
      unplannedStopCount: 1,
    });

    // Avail=80%, Perf=18/20=90%, Qual=38/40=95% => OEE = 68.4%
    expect(sc.oeePct).toBeCloseTo(68.4, 1);
    expect(sc.mttrHours).toBeCloseTo(3.0, 2);
    expect(sc.contributionPerSawHour).toBeCloseTo(750, 1);
    expect(sc.costOfDowntime).toBeCloseTo(3750, 1);
    expect(sc.otdPct).toBe(100);
    expect(sc.kerfLossPct).toBeCloseTo((7.3 / 27.3) * 100, 2);
  });
});

describe("Roadmap v2: Operations Research Suite (OR-1 to OR-11)", () => {
  it("OR-1: calculates exact slab yield and bounded knapsack thickness mix", () => {
    const y20 = calculateBlockYield({
      lengthMm: 3000,
      widthMm: 1800,
      heightMm: 1500,
      thicknessMm: 20,
      kerfMm: 7.3,
      sellingPricePerM2: 70,
    });
    expect(y20.slabCount).toBe(Math.floor((1800 + 7.3) / 27.3));
    expect(y20.slabAreaM2).toBeCloseTo(4.5, 5);

    const mix = optimizeThicknessMix({
      lengthMm: 3000,
      widthMm: 1800,
      heightMm: 1500,
      kerfMm: 7.3,
      options: [
        { thicknessMm: 20, sellingPricePerM2: 70 },
        { thicknessMm: 30, sellingPricePerM2: 115 },
      ],
    });
    expect(mix.totalRevenue).toBeGreaterThanOrEqual(y20.estimatedRevenue);
    expect(mix.usedWidthMm).toBeLessThanOrEqual(1800 + 1e-6);
  });

  it("OR-2 & OR-4: allocates yard blocks and computes commercial quote", () => {
    const alloc = optimizeBlockAllocation({
      blocks: [
        { id: 1, blockCode: "BLK-1", stoneName: "Galala", lengthMm: 2900, widthMm: 1800, heightMm: 1600, purchaseCost: 2500 },
      ],
      orderLines: [
        { lineId: 10, orderNumber: "ORD-101", stoneName: "Galala", thicknessMm: 20, remainingAreaM2: 200, unitPricePerM2: 75, dueDate: "2026-12-01" },
      ],
    });
    expect(alloc.matches.length).toBe(1);
    expect(alloc.matches[0].assignedAreaM2).toBeCloseTo(200, 1);

    const quote = computeCommercialQuote({
      stoneName: "Galala",
      areaM2: 200,
      thicknessMm: 20,
      targetMarginPct: 25,
      expectedRateM2H: 20,
      expectedWirePerM2: 10,
      expectedKwhPerM2: 8,
      wirePricePerM: 18,
      electricityPricePerKwh: 0.14,
      labourRatePerH: 30,
      depreciationPerH: 40,
      blockCostPerM3: 300,
    });
    expect(quote.estimatedHours).toBe(10);
    expect(quote.recommendedPricePerM2).toBeGreaterThan(quote.breakEvenPricePerM2);
    expect((quote.expectedProfit / quote.recommendedTotalQuote) * 100).toBeCloseTo(25, 1);
  });

  it("OR-3 & OR-11: schedules jobs across parallel saws and simulates capacity expansion", () => {
    const sched = scheduleProductionJobs({
      jobs: [
        { id: "1", orderNumber: "ORD-1", customerName: "A", stoneName: "Galala", remainingAreaM2: 200, processingHours: 10, dueDateIso: "2026-11-27", valueAmount: 15000 },
        { id: "2", orderNumber: "ORD-2", customerName: "B", stoneName: "Sunny", remainingAreaM2: 200, processingHours: 10, dueDateIso: "2026-11-28", valueAmount: 15000 },
      ],
      machineCodes: ["MWS-01", "MWS-02"],
      strategy: "ATC",
      nowMs: Date.parse("2026-11-25T00:00:00Z"),
    });
    expect(sched.makespanHours).toBe(10);
    expect(sched.lateJobsCount).toBe(0);

    const cap1 = simulateCapacityWhatIf({ sawCount: 1, shiftHoursPerDay: 20, workDaysPerWeek: 6, avgRateM2H: 18, utilizationPct: 75, openBacklogAreaM2: 1000, contributionPerM2: 40 });
    const cap2 = simulateCapacityWhatIf({ sawCount: 2, shiftHoursPerDay: 20, workDaysPerWeek: 6, avgRateM2H: 18, utilizationPct: 75, openBacklogAreaM2: 1000, contributionPerM2: 40 });
    expect(cap2.monthlyAreaCapacityM2).toBeCloseTo(cap1.monthlyAreaCapacityM2 * 2, 1);
  });

  it("OR-8, OR-9 & OR-10: computes EOQ/ROP/ABC, Holt forecast, and deterministic Monte Carlo promise", () => {
    const inv = computeInventoryPolicy([
      { id: 1, sku: "WIRE-1", name: "Diamond Wire", qtyOnHand: 10, unitCost: 200, annualDemandQty: 365, leadTimeDays: 10 },
      { id: 2, sku: "BOLT-1", name: "Bolts", qtyOnHand: 500, unitCost: 1, annualDemandQty: 100, leadTimeDays: 7 },
    ]);
    expect(inv[0].abcClass).toBe("A");
    expect(inv[0].needsReorder).toBe(true);
    expect(inv[1].needsReorder).toBe(false);
    expect(inv[0].eoq).toBeGreaterThan(0);

    const fc = forecastExponentialSmoothing([
      { period: "2026-08", value: 1000 },
      { period: "2026-09", value: 1100 },
      { period: "2026-10", value: 1200 },
    ]);
    expect(fc.nextPeriodForecast).toBeGreaterThan(1200);

    const mc1 = simulateDueDateMonteCarlo({ requiredAreaM2: 360, historicalRatesM2H: [16, 18, 20], historicalGapHours: [1, 2, 3], targetDays: 4, seed: 42 });
    const mc2 = simulateDueDateMonteCarlo({ requiredAreaM2: 360, historicalRatesM2H: [16, 18, 20], historicalGapHours: [1, 2, 3], targetDays: 4, seed: 42 });
    expect(mc1.p80Days).toBe(mc2.p80Days);
    expect(mc1.p95Days).toBeGreaterThanOrEqual(mc1.p50Days);
  });
});
