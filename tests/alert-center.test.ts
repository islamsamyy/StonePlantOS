import { describe, expect, it } from "vitest";
import { buildSmartAlerts } from "../lib/alert-center";

describe("Smart Alert Center aggregator", () => {
  const fixedNow = Date.parse("2026-11-25T12:00:00Z");

  it("aggregates and prioritizes alerts across PM, wires, inventory, orders, and data quality", () => {
    const result = buildSmartAlerts({
      nowMs: fixedNow,
      pmTasks: [
        {
          id: 1,
          code: "PM-01",
          machine_code: "MWS-01",
          title: "Roller Bearing Grease",
          trigger_type: "operating_hours",
          interval_value: 200,
          last_completed_at: null,
          last_completed_hours: 100,
          last_completed_area_m2: 0,
          created_at: "2026-01-01T00:00:00Z",
          status: "scheduled",
        },
        {
          id: 2,
          code: "PM-02",
          machine_code: "MWS-01",
          title: "Completed Task Ignored",
          trigger_type: "operating_hours",
          interval_value: 50,
          last_completed_at: null,
          last_completed_hours: 0,
          last_completed_area_m2: 0,
          created_at: "2026-01-01T00:00:00Z",
          status: "completed",
        },
      ],
      machineUsageByCode: {
        "MWS-01": { totalHours: 350, totalAreaM2: 4000 },
      },
      wires: [
        {
          id: 10,
          serial: "W-CRIT",
          brand: "Diamant",
          status: "active",
          initial_bead_mm: 7.3,
          min_bead_mm: 6.1,
          current_bead_mm: 6.15,
          total_area_m2: 1800,
        },
        {
          id: 11,
          serial: "W-RET",
          brand: "Diamant",
          status: "retired",
          initial_bead_mm: 7.3,
          min_bead_mm: 6.1,
          current_bead_mm: 6.0,
          total_area_m2: 2000,
        },
      ],
      inventoryItems: [
        { id: 20, sku: "WIRE-99", name: "Diamond Wire Roll", qty_on_hand: 0, min_qty: 5, unit: "roll" },
        { id: 21, sku: "PULLEY-1", name: "Guide Pulley", qty_on_hand: 3, min_qty: 4, unit: "pcs" },
        { id: 22, sku: "BOLT-OK", name: "Hex Bolt", qty_on_hand: 200, min_qty: 20, unit: "pcs" },
      ],
      openOrders: [
        { id: 30, order_number: "ORD-101", status: "in_production", due_date: "2026-11-20" },
        { id: 31, order_number: "ORD-102", status: "confirmed", due_date: "2026-11-26" },
        { id: 32, order_number: "ORD-103", status: "dispatched", due_date: "2026-11-10" },
      ],
      dataChecks: [
        { id: 40, check_name: "Area mismatch", severity: "Error", message: "Delta > 10%", op_id: 55, created_at: "2026-11-25T10:00:00Z" },
        { id: 41, check_name: "Missing operator", severity: "Check", message: "Shift unlinked", op_id: null, created_at: "2026-11-25T11:00:00Z" },
      ],
    });

    // 4 critical: PM-01, W-CRIT, WIRE-99 stockout, ORD-101 overdue, CHK-40 Error => actually 5 critical!
    // 3 warning: PULLEY-1 low stock, ORD-102 due soon, CHK-41 Check
    expect(result.counts.critical).toBe(5);
    expect(result.counts.warning).toBe(3);
    expect(result.counts.total).toBe(8);

    // Critical alerts must sort ahead of warnings, and maintenance first
    expect(result.alerts[0].id).toBe("pm:1");
    expect(result.alerts[0].severity).toBe("critical");
    expect(result.alerts[result.alerts.length - 1].severity).toBe("warning");

    // Deep-link for operation-scoped data check
    const dqOp = result.alerts.find((a) => a.id === "dq:40");
    expect(dqOp?.href).toBe("/dashboard/operations/55");
  });

  it("returns empty feed cleanly when plant has zero alerts", () => {
    const result = buildSmartAlerts({
      nowMs: fixedNow,
      pmTasks: [],
      machineUsageByCode: {},
      wires: [],
      inventoryItems: [],
      openOrders: [],
      dataChecks: [],
    });
    expect(result.counts.total).toBe(0);
    expect(result.alerts).toEqual([]);
  });

  it("localizes alert titles and details to Arabic when locale is 'ar' while preserving codes", () => {
    const result = buildSmartAlerts({
      nowMs: fixedNow,
      locale: "ar",
      pmTasks: [
        {
          id: 1,
          code: "PM-01",
          machine_code: "MWS-01",
          title: "Roller Bearing Grease",
          trigger_type: "operating_hours",
          interval_value: 200,
          last_completed_at: null,
          last_completed_hours: 100,
          last_completed_area_m2: 0,
          created_at: "2026-01-01T00:00:00Z",
          status: "scheduled",
        },
        {
          id: 2,
          code: "PM-02",
          machine_code: "MWS-01",
          title: "Monthly Coolant Check",
          trigger_type: "calendar_days",
          interval_value: 30,
          last_completed_at: "2026-10-01T00:00:00Z",
          last_completed_hours: 0,
          last_completed_area_m2: 0,
          created_at: "2026-01-01T00:00:00Z",
          status: "scheduled",
        },
      ],
      machineUsageByCode: {
        "MWS-01": { totalHours: 350, totalAreaM2: 4000 },
      },
      wires: [
        {
          id: 10,
          serial: "W-CRIT",
          brand: "Diamant",
          status: "active",
          initial_bead_mm: 7.3,
          min_bead_mm: 6.1,
          current_bead_mm: 6.15,
          total_area_m2: 1800,
        },
      ],
      inventoryItems: [
        { id: 20, sku: "WIRE-99", name: "Diamond Wire Roll", qty_on_hand: 0, min_qty: 5, unit: "roll" },
      ],
      openOrders: [
        { id: 30, order_number: "ORD-101", status: "in_production", due_date: "2026-11-20" },
      ],
      dataChecks: [],
    });

    expect(result.alerts).toHaveLength(5);
    const pm = result.alerts.find((a) => a.id === "pm:1");
    const pmDays = result.alerts.find((a) => a.id === "pm:2");
    const wire = result.alerts.find((a) => a.id === "wire:10");
    const inv = result.alerts.find((a) => a.id === "inv:20");
    const ord = result.alerts.find((a) => a.id === "order:30");

    expect(pm?.title).toContain("صيانة وقائية متأخرة");
    expect(pm?.detail).toContain("MWS-01");
    expect(pmDays?.detail).toContain("يوم");
    expect(pmDays?.detail).not.toContain("days");
    expect(wire?.title).toContain("W-CRIT");
    expect(wire?.title).not.toContain("End-of-Life");
    expect(inv?.title).toContain("نفاد المخزون");
    expect(ord?.title).toContain("ORD-101");
    expect(ord?.title).toContain("طلب متأخر");
  });

  it("surfaces live and CSV Near-Miss Wire Break Guard events in both EN and AR", () => {
    const enRes = buildSmartAlerts({
      dataChecks: [],
      pmTasks: [],
      machineUsageByCode: {},
      wires: [],
      inventoryItems: [],
      openOrders: [],
      wireGuardEvents: [
        {
          id: 501,
          operation_id: 88,
          machine_code: "MWS-01",
          source: "live",
          risk_score: 92,
          risk_level: "critical",
          depth_mm: 1240,
          reasons_en: ["Dancer oscillation spike (4.10 vs limit 3.5)"],
          reasons_ar: ["تذبذب عالي في ذراع الدانسر (4.10 مقابل الحد 3.5)"],
          triggered_at: "2026-12-06T15:10:00",
        },
        {
          id: 502,
          operation_id: 87,
          machine_code: "MWS-01",
          source: "csv_ingest",
          risk_score: 74,
          risk_level: "warning",
          depth_mm: 860,
          reasons_en: ["High steady cutting torque 78.0% (limit 85%)"],
          reasons_ar: ["ارتفاع عزم القطع الثابت إلى 78.0% (الحد 85%)"],
          triggered_at: "2026-12-06T12:00:00",
        },
      ],
      locale: "en",
    });

    expect(enRes.alerts).toHaveLength(2);
    expect(enRes.alerts[0].severity).toBe("critical");
    expect(enRes.alerts[0].href).toBe("/dashboard/wire-guard");
    expect(enRes.alerts[0].detail).toContain("Dancer oscillation spike");
    expect(enRes.alerts[1].severity).toBe("warning");
    expect(enRes.alerts[1].href).toBe("/dashboard/operations/87");

    const arRes = buildSmartAlerts({
      dataChecks: [],
      pmTasks: [],
      machineUsageByCode: {},
      wires: [],
      inventoryItems: [],
      openOrders: [],
      wireGuardEvents: [
        {
          id: 501,
          operation_id: 88,
          machine_code: "MWS-01",
          source: "live",
          risk_score: 92,
          risk_level: "critical",
          depth_mm: 1240,
          reasons_en: ["Dancer oscillation spike (4.10 vs limit 3.5)"],
          reasons_ar: ["تذبذب عالي في ذراع الدانسر (4.10 مقابل الحد 3.5)"],
          triggered_at: "2026-12-06T15:10:00",
        },
      ],
      locale: "ar",
    });
    expect(arRes.alerts[0].title).toContain("إنذار انقطاع سلك");
    expect(arRes.alerts[0].detail).toContain("تذبذب عالي في ذراع الدانسر");
  });
});
