import { describe, expect, it } from "vitest";
import { evaluateKpiTarget } from "../lib/analytics/targets";
import { computePeriodComparisons } from "../lib/analytics/trends";
import { buildPareto, buildDefectAndAbortPareto } from "../lib/analytics/pareto";
import { buildStonePerformanceMatrix, inferSlabThicknessMm } from "../lib/analytics/stone-matrix";
import { computePredictiveMaintenance } from "../lib/analytics/predictive-maintenance";
import { computePlantForecasts } from "../lib/analytics/forecasts";
import { computeBenchmarkingSuite } from "../lib/analytics/benchmarking";
import { buildSmartAlerts } from "../lib/alert-center";
import { mergePlatformConfig } from "../lib/platform-config";
import { getReportTemplate, REPORT_TEMPLATES } from "../lib/reports/registry";

describe("Target Management (RAG evaluation)", () => {
  it("evaluates higher-is-better and lower-is-better KPIs accurately", () => {
    expect(evaluateKpiTarget(75, 70, "higher").status).toBe("green");
    expect(evaluateKpiTarget(64, 70, "higher").status).toBe("amber");
    expect(evaluateKpiTarget(50, 70, "higher").status).toBe("red");

    expect(evaluateKpiTarget(40, 45, "lower").status).toBe("green");
    expect(evaluateKpiTarget(48, 45, "lower").status).toBe("amber");
    expect(evaluateKpiTarget(60, 45, "lower").status).toBe("red");
    expect(evaluateKpiTarget(null, 45, "lower").status).toBe("neutral");
  });

  it("merges new KPI target & module defaults safely over legacy settings rows", () => {
    const cfg = mergePlatformConfig({ company_name: "Maadi Test", kpi_config: { target_rate_m2_h: 22 } });
    expect(cfg.kpi_config.target_rate_m2_h).toBe(22);
    expect(cfg.kpi_config.oee_target_pct).toBe(70);
    expect(cfg.kpi_config.max_cost_per_m2).toBe(45);
    expect(cfg.kpi_config.motor_temp_crit_c).toBe(85);
    expect(cfg.feature_flags.modules.reports).toBe(true);
    expect(cfg.feature_flags.modules.benchmarking).toBe(true);
    expect(cfg.feature_flags.modules.wallboard).toBe(true);
  });
});

describe("Period Comparisons (WoW / MoM / YTD) & Sparklines", () => {
  it("computes WoW deltas and sparklines anchored to latest operation", () => {
    const ops = [
      { operation_id: 1, started_at: "2026-11-10T08:00:00Z", status: "completed", area_m2: 100, hours: 10, slabs: 40, power_used_kwh: 800, line_m: 1200, downtime_before_h: 2 },
      { operation_id: 2, started_at: "2026-11-12T08:00:00Z", status: "completed", area_m2: 100, hours: 10, slabs: 40, power_used_kwh: 800, line_m: 1200, downtime_before_h: 2 },
      { operation_id: 3, started_at: "2026-11-18T08:00:00Z", status: "completed", area_m2: 150, hours: 10, slabs: 60, power_used_kwh: 900, line_m: 1500, downtime_before_h: 1 },
      { operation_id: 4, started_at: "2026-11-20T08:00:00Z", status: "completed", area_m2: 150, hours: 10, slabs: 60, power_used_kwh: 900, line_m: 1500, downtime_before_h: 1 },
    ];
    const costs = [
      { operation_id: 1, started_at: "2026-11-10T08:00:00Z", area_m2: 100, total_cost: 4000 },
      { operation_id: 3, started_at: "2026-11-18T08:00:00Z", area_m2: 150, total_cost: 5250 },
    ];

    const res = computePeriodComparisons({ ops, costs });
    expect(res.wow.currentOpsCount).toBe(2);
    expect(res.wow.previousOpsCount).toBe(2);
    expect(res.wow.areaM2.current).toBe(300);
    expect(res.wow.areaM2.previous).toBe(200);
    expect(res.wow.areaM2.deltaPct).toBeCloseTo(50, 1);
    expect(res.wow.areaM2.sparkline.length).toBe(2);
  });
});

describe("Pareto (Downtime & Defects/Aborts)", () => {
  it("sorts causes descending and marks 80% vital few", () => {
    const p = buildPareto([
      { category: "Wire Break", value: 12 },
      { category: "Power Outage", value: 5 },
      { category: "Coolant", value: 2 },
      { category: "Other", value: 1 },
    ]);
    expect(p.totalValue).toBe(20);
    expect(p.items[0].category).toBe("Wire Break");
    expect(p.items[0].sharePct).toBe(60);
    expect(p.items[0].isVital80).toBe(true);
    expect(p.items[1].cumulativePct).toBe(85);
    expect(p.items[1].isVital80).toBe(true);
    expect(p.items[2].isVital80).toBe(false);
  });

  it("combines quality record rejections and aborted cuts", () => {
    const p = buildDefectAndAbortPareto({
      qualityRecords: [{ reject_cause: "Crack / Vein", rejected_slabs: 6 }],
      abortedOperations: [{ status: "aborted", abort_reason: "Wire snapped", slabs: 4 }],
    });
    expect(p.totalValue).toBe(10);
    expect(p.items.length).toBe(2);
  });
});

describe("Stone-Type × Thickness Performance Matrix", () => {
  it("infers thickness and allocates multi-block metrics pro-rata", () => {
    expect(inferSlabThicknessMm({ widthMm: 1638, slabs: 60, kerfMm: 7.3 })).toBe(20);
    expect(inferSlabThicknessMm({ qcTargetThicknessMm: 30 })).toBe(30);

    const rows = buildStonePerformanceMatrix({
      blocks: [
        { operation_id: 10, stone_name: "Galala", length_mm: 2500, width_mm: 1638, height_mm: 1600, slabs: 60, area_m2: 200 },
        { operation_id: 10, stone_name: "Sunny", length_mm: 2500, width_mm: 1638, height_mm: 1600, slabs: 60, area_m2: 200 },
      ],
      ops: [{ operation_id: 10, status: "completed", hours: 20, area_m2: 400, line_m: 4000, power_used_kwh: 3200 }],
      costs: [{ operation_id: 10, total_cost: 12000, estimated_revenue: 24000 }],
      hardnessByStoneName: new Map([["galala", 4], ["sunny", 5]]),
    });

    expect(rows.length).toBe(2);
    expect(rows[0].thicknessMm).toBe(20);
    expect(rows[0].speedM2H).toBeCloseTo(20, 1);
    expect(rows[0].wirePerM2).toBeCloseTo(10, 1);
    expect(rows[0].costPerM2).toBeCloseTo(30, 1);
    expect(rows[0].marginPerM2).toBeCloseTo(30, 1);
  });
});

describe("Predictive Maintenance (Days-to-Service)", () => {
  it("projects days to critical temp threshold from rising motor peaks", () => {
    const res = computePredictiveMaintenance({
      summaries: [
        {
          operation_id: 1,
          machine_code: "MWS-01",
          started_at: "2026-11-01T08:00:00Z",
          motor_peaks: [{ motor: "Main 1", maxTempC: 60, maxTempOpId: 1, maxTorquePct: 65, maxTorqueSigned: 65, maxTorqueOpId: 1, avgTorquePct: 50 }],
        },
        {
          operation_id: 2,
          machine_code: "MWS-01",
          started_at: "2026-11-06T08:00:00Z",
          motor_peaks: [{ motor: "Main 1", maxTempC: 65, maxTempOpId: 2, maxTorquePct: 68, maxTorqueSigned: 68, maxTorqueOpId: 2, avgTorquePct: 52 }],
        },
        {
          operation_id: 3,
          machine_code: "MWS-01",
          started_at: "2026-11-11T08:00:00Z",
          motor_peaks: [{ motor: "Main 1", maxTempC: 70, maxTempOpId: 3, maxTorquePct: 70, maxTorqueSigned: 70, maxTorqueOpId: 3, avgTorquePct: 55 }],
        },
      ],
      tempWarnC: 70,
      tempCritC: 85,
    });

    expect(res.motors.length).toBe(1);
    expect(res.motors[0].tempSlopeCPerDay).toBeCloseTo(1.0, 1);
    expect(res.motors[0].daysToTempLimit).toBe(15);
    expect(res.motors[0].risk).toBe("urgent");
  });
});

describe("Operational Forecasts & 4-Axis Benchmarking", () => {
  it("computes wire runway, order ETAs, and monthly output projection", () => {
    const f = computePlantForecasts({
      ops: [
        { started_at: "2026-10-05T08:00:00Z", status: "completed", area_m2: 1200, hours: 60, line_m: 12000 },
        { started_at: "2026-11-01T08:00:00Z", status: "completed", area_m2: 500, hours: 25, line_m: 5000 },
        { started_at: "2026-11-11T08:00:00Z", status: "completed", area_m2: 500, hours: 25, line_m: 5000 },
      ],
      wireInventory: [{ category: "diamond_wire", qty_on_hand: 20000, min_level: 5000, unit: "m" }],
      openOrders: [
        { id: 1, order_number: "ORD-101", customer_name: "Acme", status: "in_production", due_date: "2026-11-14", remaining_area_m2: 400 },
      ],
      targetRateM2H: 20,
      monthlyTargetM2: 3000,
    });

    expect(f.wireStock.totalWireStockM).toBe(20000);
    expect(f.wireStock.daysUntilStockout).toBeGreaterThan(0);
    expect(f.orderEtas.length).toBe(1);
    expect(f.monthlyOutput.actualMtdM2).toBe(1000);
    expect(f.monthlyOutput.projectedMonthEndM2).toBeGreaterThan(2000);
  });

  it("normalizes operator speed by stone hardness and flags best-practice recipes", () => {
    const b = computeBenchmarkingSuite({
      ops: [
        { operation_id: 1, machine_code: "MWS-01", status: "completed", started_at: "2026-11-01T08:00:00Z", area_m2: 180, hours: 10, slabs: 60, line_m: 1800, power_used_kwh: 1200, stone_names: "Granite", operator_start: "Ali", operator_end: "Ali" },
        { operation_id: 2, machine_code: "MWS-01", status: "completed", started_at: "2026-11-02T08:00:00Z", area_m2: 200, hours: 10, slabs: 60, line_m: 2600, power_used_kwh: 1400, stone_names: "Marble", operator_start: "Omar", operator_end: "Omar" },
      ],
      costs: [
        { operation_id: 1, total_cost: 6000 },
        { operation_id: 2, total_cost: 7000 },
      ],
      summaries: [
        { operation_id: 1, avg_line_speed_m_s: 28, recipe_line_speed_m_s: 28, adherence_pct: 96, stop_count: 0, in_operation_stop_minutes: 0 },
        { operation_id: 2, avg_line_speed_m_s: 24, recipe_line_speed_m_s: 24, adherence_pct: 88, stop_count: 2, in_operation_stop_minutes: 15 },
      ],
      shiftLogs: [],
      workShifts: [],
      stoneHardnessByName: new Map([["granite", 8], ["marble", 4]]),
    });

    // Ali cut harder stone (H:8) at 18 m²/h -> normalized speed > Omar cutting soft marble (H:4) at 20 m²/h
    expect(b.operators[0].operatorName).toBe("Ali");
    expect(b.recipes.some((r) => r.isBestPractice)).toBe(true);
  });
});

describe("Alert Center Anomaly Detection & Report Registry", () => {
  it("emits line-speed, motor over-temp, motor torque, and wire overuse anomalies", () => {
    const feed = buildSmartAlerts({
      dataChecks: [],
      pmTasks: [],
      machineUsageByCode: {},
      wires: [],
      inventoryItems: [],
      openOrders: [],
      recentOperationAnomalies: [
        {
          operation_id: 99,
          machine_code: "MWS-01",
          avg_line_speed_m_s: 16,
          recipe_line_speed_m_s: 28,
          actual_wire_per_m2: 26,
          planned_wire_per_m2: 18,
          motor_peaks: [{ motor: "Main 1", maxTempC: 88, maxTorquePct: 97 }],
        },
      ],
    });

    expect(feed.counts.byCategory.anomaly).toBe(4);
    expect(feed.alerts.some((a) => a.id === "anom:speed:99")).toBe(true);
    expect(feed.alerts.some((a) => a.id === "anom:temp:99:Main 1")).toBe(true);
    expect(feed.alerts.some((a) => a.id === "anom:torque:99:Main 1")).toBe(true);
    expect(feed.alerts.some((a) => a.id === "anom:wire:99")).toBe(true);
  });

  it("exposes all 16 bilingual report templates with per-report supportedFilters", () => {
    expect(REPORT_TEMPLATES.length).toBe(16);
    expect(getReportTemplate("management-summary")?.docCode).toBe("RPT-MGT");
    expect(getReportTemplate("wire-operations")?.docCode).toBe("RPT-WOP");
    expect(getReportTemplate("downtime-stops-log")?.docCode).toBe("RPT-DWN");
    expect(getReportTemplate("quality-spc")?.docCode).toBe("RPT-QCS");
    expect(getReportTemplate("maintenance-pm")?.docCode).toBe("RPT-MNT");
    expect(getReportTemplate("stone-blocks-ledger")?.docCode).toBe("RPT-BLK");
    expect(getReportTemplate("operator-shifts-ledger")?.docCode).toBe("RPT-SHF");
    expect(getReportTemplate("aborted-anomalies")?.docCode).toBe("RPT-ANM");
    for (const tpl of REPORT_TEMPLATES) {
      expect(tpl.supportedFilters.length).toBeGreaterThan(0);
    }
    expect(getReportTemplate("non-existent")).toBeNull();
  });
});
