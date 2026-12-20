import { createUserServerClient } from "@/lib/supabase/server";
import { getMachinesRegistry, getPlatformConfig } from "@/lib/platform-config-server";
import type { MotorPeakStat } from "@/lib/advanced-kpis";
import {
  computeEnergyIntelligence,
  computePlantGrooveQualityBands,
  computeLiveCutAndRisk,
  computeNormalizedOperators,
  computeQuarryAndCopq,
  computeSixBigLosses,
  computeSpeedWireFrontier,
  computeWireBatchRoi,
} from "@/lib/analytics/plant-intelligence";
import IntelligenceHubClient from "./IntelligenceHubClient";
import { applyAmortizedWireCost } from "@/lib/costing";
import type { OperationCostKpiRow } from "@/lib/kpi";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Plant Intelligence & Economics Hub | WireCut OS",
  description:
    "OEE Six Big Losses Waterfall, Digital Twin Profit Simulator, Quarry Block-to-Cash P&L, Cutting Physics Frontier, Fair Operator Scorecard, Cut ETA, Wire-Break Risk & ESG Energy",
};

export default async function IntelligencePage() {
  const [supabase, config, machines] = await Promise.all([
    createUserServerClient(),
    getPlatformConfig(),
    getMachinesRegistry(),
  ]);

  const [
    opsRes,
    wiresRes,
    gapsRes,
    stopsRes,
    telemRes,
    qcRes,
    rawBlocksRes,
    slabBundlesRes,
    stonesRes,
    costsRes,
    costInputsRes,
  ] = await Promise.all([
    supabase
      .from("operation_kpis")
      .select(
        "operation_id, machine_code, stone_names, status, started_at, hours, calc_time_min, area_m2, slabs, rate_m2_h, line_per_m2, power_used_kwh, power_per_m2_kwh, operator_start, groove_use_no, weekend_excluded_h"
      )
      .order("operation_id", { ascending: false })
      .limit(500),
    supabase
      .from("wire_kpis")
      .select("wire_serial, initial_length_m, operations_count, total_area_m2, total_hours, line_per_m2, wire_status")
      .limit(200),
    supabase.from("downtime_gaps").select("gap_hours, category").limit(400),
    supabase.from("operation_stops").select("operation_id, duration_min").limit(1500),
    supabase
      .from("operation_telemetry_summary")
      .select(
        "operation_id, active_cutting_minutes, in_operation_stop_minutes, retraction_minutes, stop_count, adherence_pct, motor_peaks"
      )
      .order("operation_id", { ascending: false })
      .limit(250),
    supabase
      .from("quality_records")
      .select("operation_id, measured_min_mm, measured_max_mm, bow_deflection_mm, rejected_slabs")
      .limit(400),
    supabase
      .from("raw_blocks")
      .select("id, quarry, stone_name, purchase_cost, status, received_at")
      .limit(300),
    supabase
      .from("slab_bundles")
      .select("raw_block_id, stone_name, grade, slab_count, area_m2, status, produced_at")
      .limit(300),
    supabase.from("stones").select("name, hardness").limit(200),
    supabase
      .from("operation_cost_kpis")
      .select("*")
      .limit(400),
    supabase.from("cost_inputs").select("wire_price_per_m").is("stone_id", null).maybeSingle(),
  ]);

  const ops = opsRes.data ?? [];
  const gaps = gapsRes.data ?? [];
  const stops = stopsRes.data ?? [];
  const telems = telemRes.data ?? [];
  const qcRows = qcRes.data ?? [];
  const erp = config.erp_config;
  const kpi = config.kpi_config;
  const costs = applyAmortizedWireCost(
    (costsRes.data ?? []) as OperationCostKpiRow[],
    wiresRes.data ?? [],
    costsRes.data ? (costInputsRes.data?.wire_price_per_m ?? erp.default_wire_price_per_m) : erp.default_wire_price_per_m
  );
  const activeSaws = Math.max(
    1,
    machines.filter((m) => m.status === "active").length
  );

  // Aggregate cost & contribution baselines
  const totalCostArea = costs.reduce((a, c) => a + Number(c.area_m2 ?? 0), 0);
  const totalCostVal = costs.reduce((a, c) => a + Number(c.total_cost ?? 0), 0);
  const totalWireCostVal = costs.reduce((a, c) => a + Number(c.wire_cost ?? 0), 0);

  const avgFullCostPerM2 =
    totalCostArea > 0
      ? totalCostVal / totalCostArea
      : erp.default_wire_price_per_m * 0.4 + 12;
  const avgWireCostPerM2 =
    totalCostArea > 0
      ? totalWireCostVal / totalCostArea
      : erp.default_wire_price_per_m * 0.35;

  const totalAreaM2 = ops.reduce((a, o) => a + Number(o.area_m2 ?? 0), 0);
  const totalHours = ops.reduce((a, o) => a + Number(o.hours ?? 0), 0);
  const totalSlabs = ops.reduce((a, o) => a + Number(o.slabs ?? 0), 0);
  const avgRateM2H =
    totalHours > 0 ? totalAreaM2 / totalHours : kpi.target_rate_m2_h;

  const marginPerM2 = Math.max(5, erp.default_selling_price_per_m2 - avgFullCostPerM2);
  const contributionPerSawHour = marginPerM2 * avgRateM2H;

  // Six Big Losses inputs
  const plannedOffShiftHours =
    ops.reduce((a, o) => a + Number(o.weekend_excluded_h ?? 0), 0) +
    gaps
      .filter((g) => (g.category ?? "").toLowerCase().includes("holiday"))
      .reduce((a, g) => a + Number(g.gap_hours ?? 0), 0);

  const changeoverHours = gaps
    .filter((g) => (g.category ?? "").toLowerCase().includes("block"))
    .reduce((a, g) => a + Number(g.gap_hours ?? 0), 0);

  const breakdownAndIdleHours = gaps
    .filter((g) => {
      const cat = (g.category ?? "").toLowerCase();
      return !cat.includes("holiday") && !cat.includes("block");
    })
    .reduce((a, g) => a + Number(g.gap_hours ?? 0), 0);

  const inOpStopHours =
    telems.length > 0
      ? telems.reduce((a, t) => a + Number(t.in_operation_stop_minutes ?? 0), 0) / 60
      : stops.reduce((a, s) => a + Number(s.duration_min ?? 0), 0) / 60;

  const retractionHours =
    telems.reduce((a, t) => a + Number(t.retraction_minutes ?? 0), 0) / 60;

  const rejectedSlabs = qcRows.reduce(
    (a, q) => a + Number(q.rejected_slabs ?? 0),
    0
  );

  const sixBigLosses = computeSixBigLosses({
    totalCuttingHours: Math.max(0, totalHours - inOpStopHours),
    plannedOffShiftHours,
    breakdownAndIdleHours,
    changeoverHours,
    inOpStopHours,
    retractionHours,
    totalAreaM2,
    targetRateM2H: kpi.target_rate_m2_h,
    rejectedSlabs,
    totalSlabs,
    contributionPerSawHour,
  });

  // Estimate months covered by operations for monthly What-If baseline
  const dates = ops
    .map((o) => o.started_at?.slice(0, 10))
    .filter((d): d is string => Boolean(d))
    .sort();
  const spanDays =
    dates.length >= 2
      ? Math.max(
          30,
          (Date.parse(dates[dates.length - 1]) - Date.parse(dates[0])) / 86400000
        )
      : 30;
  const spanMonths = Math.max(1, spanDays / 30);

  const whatIfBaseline = {
    activeSaws,
    monthlyAreaM2: Math.round(totalAreaM2 / spanMonths),
    oeePct: Math.max(10, Math.min(95, sixBigLosses.netProductivePct || 55)),
    fullCostPerM2: Math.round(avgFullCostPerM2 * 100) / 100,
    wireCostPerM2: Math.round(avgWireCostPerM2 * 100) / 100,
    sellingPricePerM2: erp.default_selling_price_per_m2,
    avgChangeoverHoursPerMonth: Math.round((changeoverHours / spanMonths) * 10) / 10,
    avgUnplannedStopHoursPerMonth:
      Math.round(((breakdownAndIdleHours + inOpStopHours) / spanMonths) * 10) / 10,
    avgRateM2H: Math.round(avgRateM2H * 100) / 100,
  };

  // Quarry P&L, COPQ & Yard Aging
  const { quarries, copq, aging, totalYardCapital } = computeQuarryAndCopq({
    rawBlocks: rawBlocksRes.data ?? [],
    slabBundles: slabBundlesRes.data ?? [],
    avgProcessingCostPerM2: avgFullCostPerM2,
    sellingPricePerM2: erp.default_selling_price_per_m2,
    rejectedSlabsFromQc: rejectedSlabs,
    totalSlabsFromOps: totalSlabs,
  });

  // Cutting Physics Frontier & Wire Batch ROI
  const hourlyOverhead =
    erp.default_labour_rate_per_h + erp.default_depreciation_per_h;
  const frontier = computeSpeedWireFrontier(
    ops,
    erp.default_wire_price_per_m,
    erp.default_electricity_price_per_kwh,
    hourlyOverhead
  );
  const wireBatchRoi = computeWireBatchRoi(
    (wiresRes.data ?? []).map((w) => ({
      serial: w.wire_serial,
      ops_count: w.operations_count,
      total_area_m2: w.total_area_m2,
      line_per_m2: w.line_per_m2,
      avg_rate_m2_h:
        w.total_area_m2 && w.total_hours && w.total_hours > 0
          ? w.total_area_m2 / w.total_hours
          : 0,
      status: w.wire_status,
    })),
    erp.default_wire_price_per_m
  );

  // Stone-Normalized Fair Operators
  const stopsByOpId = new Map<number, number>();
  for (const s of stops) {
    stopsByOpId.set(s.operation_id, (stopsByOpId.get(s.operation_id) ?? 0) + 1);
  }
  const operators = computeNormalizedOperators(ops, stopsByOpId);

  // Groove-Age vs Slab Quality
  const opGrooveUseMap = new Map<number, number>();
  for (const o of ops) {
    if (o.operation_id !== null && o.groove_use_no !== null) {
      opGrooveUseMap.set(o.operation_id, o.groove_use_no);
    }
  }
  const grooveQuality = computePlantGrooveQualityBands(qcRows, opGrooveUseMap);

  // Live Cut ETA & Wire-Break Risk
  const telemMap = new Map<
    number,
    {
      stop_count: number;
      adherence_pct: number | null;
      maxTorquePct: number | null;
      maxTempC: number | null;
    }
  >();
  for (const t of telems) {
    const peaks = Array.isArray(t.motor_peaks)
      ? (t.motor_peaks as unknown as MotorPeakStat[])
      : [];
    const maxTorquePct = peaks.reduce<number | null>(
      (acc, p) =>
        p.maxTorquePct !== null
          ? acc === null
            ? p.maxTorquePct
            : Math.max(acc, p.maxTorquePct)
          : acc,
      null
    );
    const maxTempC = peaks.reduce<number | null>(
      (acc, p) =>
        p.maxTempC !== null
          ? acc === null
            ? p.maxTempC
            : Math.max(acc, p.maxTempC)
          : acc,
      null
    );
    telemMap.set(t.operation_id, {
      stop_count: t.stop_count,
      adherence_pct: t.adherence_pct,
      maxTorquePct,
      maxTempC,
    });
  }
  const liveCuts = computeLiveCutAndRisk(ops, telemMap);

  // Energy & ESG
  const stoneMohsMap = new Map<string, number>();
  for (const st of stonesRes.data ?? []) {
    if (st.name && st.hardness) {
      stoneMohsMap.set(st.name.trim().toLowerCase(), Number(st.hardness));
    }
  }
  const energyEsg = computeEnergyIntelligence(ops, stoneMohsMap);

  return (
    <IntelligenceHubClient
      sixBigLosses={sixBigLosses}
      whatIfBaseline={whatIfBaseline}
      quarries={quarries}
      copq={copq}
      aging={aging}
      totalYardCapital={totalYardCapital}
      frontier={frontier}
      wireBatchRoi={wireBatchRoi}
      operators={operators}
      grooveQuality={grooveQuality}
      liveCuts={liveCuts}
      energyEsg={energyEsg}
      opsAnalyzed={ops.length}
    />
  );
}
