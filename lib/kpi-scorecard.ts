export interface ScorecardOpRow {
  operation_id: number | null;
  status: string | null;
  hours: number | null;
  area_m2: number | null;
  slabs: number | null;
  rate_m2_h: number | null;
  downtime_before_h: number | null;
}

export interface ScorecardCostRow {
  total_cost: number | null;
  wire_cost: number | null;
  power_cost: number | null;
  estimated_revenue: number | null;
  hours: number | null;
  area_m2: number | null;
}

export interface ScorecardWorkOrderRow {
  task_id: number | null;
  status: string;
  created_at: string;
  completed_at: string | null;
}

export interface ScorecardQualityRow {
  operation_id: number;
  target_thickness_mm: number;
  measured_min_mm: number;
  measured_max_mm: number;
  rejected_slabs: number;
}

export interface ScorecardOrderRow {
  status: string;
  due_date: string | null;
  created_at: string;
  fulfilled_at?: string | null;
}

export interface SpcSummary {
  sampleCount: number;
  mean: number | null;
  stdDev: number | null;
  ucl: number | null;
  lcl: number | null;
  cp: number | null;
  cpk: number | null;
  outOfControlCount: number;
  status: "capable" | "marginal" | "incapable" | "insufficient_data";
}

export interface ExecutiveScorecard {
  // OEE = Availability * Performance * Quality
  availabilityPct: number | null;
  performancePct: number | null;
  qualityPct: number | null;
  oeePct: number | null;
  // Reliability & Maintenance
  mtbfHours: number | null;
  mttrHours: number | null;
  pmCompliancePct: number | null;
  plannedMaintRatioPct: number | null;
  avgChangeoverHours: number | null;
  // Material & Wire
  kerfLossPct: number;
  wireCostSharePct: number | null;
  // Throughput Accounting
  contributionPerSawHour: number | null;
  revenuePerSawHour: number | null;
  costOfDowntime: number | null;
  // Commercial
  otdPct: number | null;
  backlogDays: number | null;
  // SPC
  thicknessSpc: SpcSummary;
}

export function computeSpcAndCpk(
  values: number[],
  lsl: number,
  usl: number
): SpcSummary {
  const valid = values.filter((v) => Number.isFinite(v));
  const n = valid.length;
  if (n < 2) {
    return {
      sampleCount: n,
      mean: n === 1 ? valid[0] : null,
      stdDev: null,
      ucl: null,
      lcl: null,
      cp: null,
      cpk: null,
      outOfControlCount: 0,
      status: "insufficient_data",
    };
  }

  const mean = valid.reduce((a, b) => a + b, 0) / n;
  const variance =
    valid.reduce((acc, v) => acc + (v - mean) ** 2, 0) / (n - 1);
  const stdDev = Math.sqrt(variance);
  const ucl = mean + 3 * stdDev;
  const lcl = mean - 3 * stdDev;
  const outOfControlCount = valid.filter((v) => v > ucl || v < lcl).length;

  const cp = stdDev > 0 ? (usl - lsl) / (6 * stdDev) : null;
  const cpk =
    stdDev > 0
      ? Math.min((usl - mean) / (3 * stdDev), (mean - lsl) / (3 * stdDev))
      : null;

  let status: SpcSummary["status"] = "insufficient_data";
  if (cpk !== null) {
    if (cpk >= 1.33) status = "capable";
    else if (cpk >= 1.0) status = "marginal";
    else status = "incapable";
  }

  return {
    sampleCount: n,
    mean,
    stdDev,
    ucl,
    lcl,
    cp,
    cpk,
    outOfControlCount,
    status,
  };
}

export function computeExecutiveScorecard(args: {
  ops: ScorecardOpRow[];
  costs: ScorecardCostRow[];
  workOrders: ScorecardWorkOrderRow[];
  qualityRecords: ScorecardQualityRow[];
  orders: ScorecardOrderRow[];
  openOrderAreaM2: number;
  blockLoadingGapsH: number[];
  targetRateM2H: number;
  defaultThicknessMm?: number;
  kerfMm?: number;
  workingUtilizationPct: number | null;
  countableDowntimeH: number | null;
  unplannedStopCount: number;
}): ExecutiveScorecard {
  const completedOps = args.ops.filter((o) => o.status === "completed");
  const totalHours = completedOps.reduce((a, o) => a + (o.hours ?? 0), 0);
  const totalArea = completedOps.reduce((a, o) => a + (o.area_m2 ?? 0), 0);
  const totalSlabs = completedOps.reduce((a, o) => a + (o.slabs ?? 0), 0);

  // 1. OEE Components
  const availabilityPct =
    args.workingUtilizationPct !== null
      ? Math.max(0, Math.min(100, args.workingUtilizationPct))
      : null;

  const actualRate = totalHours > 0 ? totalArea / totalHours : null;
  const performancePct =
    actualRate !== null && args.targetRateM2H > 0
      ? Math.max(0, Math.min(100, (actualRate / args.targetRateM2H) * 100))
      : null;

  const totalRejected = args.qualityRecords.reduce(
    (a, q) => a + (q.rejected_slabs ?? 0),
    0
  );
  const qualityPct =
    totalSlabs > 0
      ? Math.max(0, Math.min(100, ((totalSlabs - totalRejected) / totalSlabs) * 100))
      : args.qualityRecords.length > 0
      ? 100
      : null;

  const oeePct =
    availabilityPct !== null && performancePct !== null
      ? (availabilityPct / 100) *
        (performancePct / 100) *
        ((qualityPct ?? 100) / 100) *
        100
      : null;

  // 2. Reliability (MTBF / MTTR / PM Compliance)
  const reactiveWos = args.workOrders.filter((w) => w.task_id === null);
  const pmWos = args.workOrders.filter((w) => w.task_id !== null);
  const failureCount = reactiveWos.length + args.unplannedStopCount;
  const mtbfHours =
    totalHours > 0 && failureCount > 0 ? totalHours / failureCount : null;

  const completedWosWithDuration = args.workOrders
    .filter((w) => w.status === "completed" && w.completed_at)
    .map((w) => {
      const ms = Date.parse(w.completed_at!) - Date.parse(w.created_at);
      return Number.isFinite(ms) && ms > 0 ? ms / (3600 * 1000) : null;
    })
    .filter((h): h is number => h !== null);

  const mttrHours =
    completedWosWithDuration.length > 0
      ? completedWosWithDuration.reduce((a, b) => a + b, 0) /
        completedWosWithDuration.length
      : null;

  const pmCompletedCount = pmWos.filter((w) => w.status === "completed").length;
  const pmCompliancePct =
    pmWos.length > 0 ? (pmCompletedCount / pmWos.length) * 100 : null;
  const plannedMaintRatioPct =
    args.workOrders.length > 0
      ? (pmWos.length / args.workOrders.length) * 100
      : null;

  const avgChangeoverHours =
    args.blockLoadingGapsH.length > 0
      ? args.blockLoadingGapsH.reduce((a, b) => a + b, 0) /
        args.blockLoadingGapsH.length
      : null;

  // 3. Kerf Loss & Wire Cost Share
  const thick = args.defaultThicknessMm ?? 20;
  const kerf = args.kerfMm ?? 7.3;
  const kerfLossPct = (kerf / (thick + kerf)) * 100;

  const sumRev = args.costs.reduce((a, c) => a + (c.estimated_revenue ?? 0), 0);
  const sumWire = args.costs.reduce((a, c) => a + (c.wire_cost ?? 0), 0);
  const sumPower = args.costs.reduce((a, c) => a + (c.power_cost ?? 0), 0);
  const sumTotalCost = args.costs.reduce((a, c) => a + (c.total_cost ?? 0), 0);
  const sumCostHours = args.costs.reduce((a, c) => a + (c.hours ?? 0), 0);

  const wireCostSharePct =
    sumTotalCost > 0 ? (sumWire / sumTotalCost) * 100 : null;

  // 4. Throughput Accounting
  const variableCost = sumWire + sumPower;
  const contributionPerSawHour =
    sumCostHours > 0 ? (sumRev - variableCost) / sumCostHours : null;
  const revenuePerSawHour = sumCostHours > 0 ? sumRev / sumCostHours : null;
  const costOfDowntime =
    contributionPerSawHour !== null &&
    args.countableDowntimeH !== null &&
    args.countableDowntimeH > 0
      ? Math.max(0, contributionPerSawHour) * args.countableDowntimeH
      : null;

  // 5. Commercial OTD & Backlog Days
  const fulfilledWithDue = args.orders.filter(
    (o) => o.status === "fulfilled" && o.due_date
  );
  const onTimeCount = fulfilledWithDue.filter((o) => {
    const doneDate = (o.fulfilled_at ?? o.created_at).slice(0, 10);
    return doneDate <= (o.due_date ?? "9999-12-31");
  }).length;
  const otdPct =
    fulfilledWithDue.length > 0
      ? (onTimeCount / fulfilledWithDue.length) * 100
      : null;

  const avgDailyArea =
    actualRate !== null ? actualRate * 18 : args.targetRateM2H * 16;
  const backlogDays =
    args.openOrderAreaM2 > 0 && avgDailyArea > 0
      ? args.openOrderAreaM2 / avgDailyArea
      : 0;

  // 6. SPC on Slab Thickness midpoints vs target ± 1.0 mm
  const thicknessSamples = args.qualityRecords.map(
    (q) => (q.measured_min_mm + q.measured_max_mm) / 2
  );
  const specTarget = args.qualityRecords[0]?.target_thickness_mm ?? thick;
  const thicknessSpc = computeSpcAndCpk(
    thicknessSamples,
    specTarget - 1.0,
    specTarget + 1.0
  );

  return {
    availabilityPct,
    performancePct,
    qualityPct,
    oeePct,
    mtbfHours,
    mttrHours,
    pmCompliancePct,
    plannedMaintRatioPct,
    avgChangeoverHours,
    kerfLossPct,
    wireCostSharePct,
    contributionPerSawHour,
    revenuePerSawHour,
    costOfDowntime,
    otdPct,
    backlogDays,
    thicknessSpc,
  };
}
