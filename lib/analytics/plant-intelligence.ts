// =============================================================================
// WireCut OS — Plant Intelligence & Economics Engine
// Covers:
//   1. Six Big Losses OEE Waterfall (Hours & Currency)
//   2. Block-to-Cash Quarry Margin, COPQ & Yard Capital Aging
//   3. Interactive What-If Plant Profit Simulator (Digital Twin)
//   4. Cutting Physics (Speed vs Wire-Wear Frontier & Wire Batch ROI)
//   5. Stone-Normalized Fair Operator Performance Index
//   6. Groove-Age vs Slab Quality (Bow & Thickness Variance)
//   7. Live Cut Finish ETA, Wire-Break Risk Score & Energy/ESG Intelligence
// =============================================================================

function r2(n: number): number {
  return Math.round(n * 100) / 100;
}

function r1(n: number): number {
  return Math.round(n * 10) / 10;
}

// -----------------------------------------------------------------------------
// 1. SIX BIG LOSSES OEE WATERFALL (HOURS & CURRENCY)
// -----------------------------------------------------------------------------

export interface SixBigLossBar {
  id: string;
  labelEn: string;
  labelAr: string;
  kind: "total" | "loss" | "net";
  hours: number;
  pctOfCalendar: number;
  financialImpact: number;
  tone: "neutral" | "amber" | "rose" | "sky" | "emerald";
}

export interface SixBigLossesSummary {
  totalCalendarHours: number;
  valueRatePerHour: number;
  totalLostHours: number;
  totalFinancialLoss: number;
  netProductiveHours: number;
  netProductivePct: number;
  biggestMoneyLeak: SixBigLossBar | null;
  bars: SixBigLossBar[];
}

export function computeSixBigLosses(input: {
  totalCuttingHours: number;
  plannedOffShiftHours: number;
  breakdownAndIdleHours: number;
  changeoverHours: number;
  inOpStopHours: number;
  retractionHours: number;
  totalAreaM2: number;
  targetRateM2H: number;
  rejectedSlabs: number;
  totalSlabs: number;
  contributionPerSawHour: number;
}): SixBigLossesSummary {
  const rateH = Math.max(0, input.contributionPerSawHour);
  const activeCutH = Math.max(0, input.totalCuttingHours);
  const plannedOffH = Math.max(0, input.plannedOffShiftHours);
  const breakdownH = Math.max(0, input.breakdownAndIdleHours);
  const changeoverH = Math.max(0, input.changeoverHours);
  const inOpStopH = Math.max(0, input.inOpStopHours);
  const retractH = Math.max(0, input.retractionHours);

  // Speed loss = time spent cutting slower than target rate + retractions
  const idealCuttingH =
    input.targetRateM2H > 0 ? Math.max(0, input.totalAreaM2 / input.targetRateM2H) : activeCutH;
  const slowSpeedH = Math.max(0, activeCutH - idealCuttingH);
  const speedAndRetractLossH = r2(slowSpeedH + retractH);

  // Quality loss = fraction of ideal productive hours lost to rejected slabs
  const rejectRatio =
    input.totalSlabs > 0 ? Math.min(1, Math.max(0, input.rejectedSlabs / input.totalSlabs)) : 0;
  const qualityLossH = r2(idealCuttingH * rejectRatio);

  const netProductiveH = r2(Math.max(0, idealCuttingH - qualityLossH));
  const totalCalendarHours = r2(
    plannedOffH +
      breakdownH +
      changeoverH +
      inOpStopH +
      speedAndRetractLossH +
      qualityLossH +
      netProductiveH
  );

  const pct = (h: number) =>
    totalCalendarHours > 0 ? r1((h / totalCalendarHours) * 100) : 0;

  const lossBars: SixBigLossBar[] = [
    {
      id: "planned_off",
      labelEn: "1. Planned Off-Shift / Holidays",
      labelAr: "1. العطلات والوقت غير المخطط",
      kind: "loss",
      hours: r2(plannedOffH),
      pctOfCalendar: pct(plannedOffH),
      financialImpact: 0, // Planned off-shift is not an unplanned money leak
      tone: "sky",
    },
    {
      id: "breakdowns",
      labelEn: "2. Breakdowns & Unplanned Idle",
      labelAr: "2. الأعطال وتوقفات الماكينة غير المخططة",
      kind: "loss",
      hours: r2(breakdownH),
      pctOfCalendar: pct(breakdownH),
      financialImpact: r2(breakdownH * rateH),
      tone: "rose",
    },
    {
      id: "changeover",
      labelEn: "3. Setup & Block Changeover (SMED)",
      labelAr: "3. التبديل وتحميل الكتل (SMED)",
      kind: "loss",
      hours: r2(changeoverH),
      pctOfCalendar: pct(changeoverH),
      financialImpact: r2(changeoverH * rateH),
      tone: "amber",
    },
    {
      id: "micro_stops",
      labelEn: "4. In-Cut Micro-Stops & Delays",
      labelAr: "4. التوقفات القصيرة أثناء النشر",
      kind: "loss",
      hours: r2(inOpStopH),
      pctOfCalendar: pct(inOpStopH),
      financialImpact: r2(inOpStopH * rateH),
      tone: "amber",
    },
    {
      id: "speed_loss",
      labelEn: "5. Slow Speed & Wire Retractions",
      labelAr: "5. فقدان السرعة وإرجاع السلك",
      kind: "loss",
      hours: speedAndRetractLossH,
      pctOfCalendar: pct(speedAndRetractLossH),
      financialImpact: r2(speedAndRetractLossH * rateH),
      tone: "amber",
    },
    {
      id: "quality_loss",
      labelEn: "6. Quality Loss (Rejected Slabs)",
      labelAr: "6. خسائر الجودة والألواح المرفوضة",
      kind: "loss",
      hours: qualityLossH,
      pctOfCalendar: pct(qualityLossH),
      financialImpact: r2(qualityLossH * rateH),
      tone: "rose",
    },
  ];

  const bars: SixBigLossBar[] = [
    {
      id: "calendar",
      labelEn: "Total Calendar Capacity",
      labelAr: "إجمالي الطاقة الزمنية الكلية",
      kind: "total",
      hours: totalCalendarHours,
      pctOfCalendar: 100,
      financialImpact: r2(totalCalendarHours * rateH),
      tone: "neutral",
    },
    ...lossBars,
    {
      id: "net_productive",
      labelEn: "Fully Productive Value Time",
      labelAr: "الوقت الإنتاجي الصافي (قيمة مضافة)",
      kind: "net",
      hours: netProductiveH,
      pctOfCalendar: pct(netProductiveH),
      financialImpact: r2(netProductiveH * rateH),
      tone: "emerald",
    },
  ];

  const actionableLosses = lossBars
    .filter((b) => b.id !== "planned_off" && b.financialImpact > 0)
    .sort((a, b) => b.financialImpact - a.financialImpact);

  const totalLostHours = r2(
    breakdownH + changeoverH + inOpStopH + speedAndRetractLossH + qualityLossH
  );
  const totalFinancialLoss = r2(
    actionableLosses.reduce((acc, b) => acc + b.financialImpact, 0)
  );

  return {
    totalCalendarHours,
    valueRatePerHour: r2(rateH),
    totalLostHours,
    totalFinancialLoss,
    netProductiveHours: netProductiveH,
    netProductivePct: pct(netProductiveH),
    biggestMoneyLeak: actionableLosses[0] ?? null,
    bars,
  };
}

// -----------------------------------------------------------------------------
// 2. BLOCK-TO-CASH QUARRY PROFITABILITY, COPQ & YARD CAPITAL AGING
// -----------------------------------------------------------------------------

export interface QuarryProfitRow {
  quarry: string;
  blockCount: number;
  purchaseCost: number;
  estProcessingCost: number;
  totalAreaM2: number;
  gradeAPct: number;
  estRevenue: number;
  netMargin: number;
  marginPct: number;
}

export interface CopqSummary {
  rejectedSlabs: number;
  rejectedAreaM2: number;
  rejectCost: number;
  downgradeAreaM2: number;
  downgradeLoss: number;
  totalCopq: number;
  firstPassYieldPct: number;
}

export interface YardAgingBucket {
  bucket: "0-30d" | "31-60d" | "61-90d" | "90+d";
  rawBlockCount: number;
  rawCapital: number;
  bundleCount: number;
  bundleCapital: number;
  totalCapital: number;
}

export function computeQuarryAndCopq(input: {
  rawBlocks: Array<{
    id: number;
    quarry: string | null;
    stone_name: string;
    purchase_cost: number;
    status: string;
    received_at: string;
  }>;
  slabBundles: Array<{
    raw_block_id: number | null;
    stone_name: string;
    grade: string;
    slab_count: number;
    area_m2: number;
    status: string;
    produced_at: string;
  }>;
  avgProcessingCostPerM2: number;
  sellingPricePerM2: number;
  avgAreaPerSlabM2?: number;
  rejectedSlabsFromQc?: number;
  totalSlabsFromOps?: number;
  nowMs?: number;
}): {
  quarries: QuarryProfitRow[];
  copq: CopqSummary;
  aging: YardAgingBucket[];
  totalYardCapital: number;
} {
  const price = Math.max(1, input.sellingPricePerM2);
  const procCost = Math.max(0, input.avgProcessingCostPerM2);
  const slabArea = input.avgAreaPerSlabM2 ?? 4.5;
  const now = input.nowMs ?? Date.now();

  const blockQuarryMap = new Map<number, string>();
  const qMap = new Map<
    string,
    {
      blockCount: number;
      purchaseCost: number;
      areaA: number;
      areaB: number;
      areaC: number;
      areaReject: number;
    }
  >();

  for (const b of input.rawBlocks) {
    const q = (b.quarry || b.stone_name || "Unassigned Quarry").trim();
    blockQuarryMap.set(b.id, q);
    const cur = qMap.get(q) ?? {
      blockCount: 0,
      purchaseCost: 0,
      areaA: 0,
      areaB: 0,
      areaC: 0,
      areaReject: 0,
    };
    cur.blockCount += 1;
    cur.purchaseCost += Number(b.purchase_cost ?? 0);
    qMap.set(q, cur);
  }

  let downgradeAreaM2 = 0;
  let downgradeLoss = 0;
  let bundleRejectAreaM2 = 0;

  for (const sb of input.slabBundles) {
    const area = Math.max(0, Number(sb.area_m2 ?? 0));
    const grade = (sb.grade || "A").toLowerCase();
    const q =
      (sb.raw_block_id ? blockQuarryMap.get(sb.raw_block_id) : null) ??
      sb.stone_name ??
      "Unassigned Quarry";

    const cur = qMap.get(q) ?? {
      blockCount: 0,
      purchaseCost: 0,
      areaA: 0,
      areaB: 0,
      areaC: 0,
      areaReject: 0,
    };

    if (grade === "a") {
      cur.areaA += area;
    } else if (grade === "b") {
      cur.areaB += area;
      downgradeAreaM2 += area;
      downgradeLoss += area * price * 0.22; // 22% price markdown on Grade B
    } else if (grade === "c") {
      cur.areaC += area;
      downgradeAreaM2 += area;
      downgradeLoss += area * price * 0.45; // 45% markdown on Grade C
    } else {
      cur.areaReject += area;
      bundleRejectAreaM2 += area;
    }
    qMap.set(q, cur);
  }

  const quarries: QuarryProfitRow[] = Array.from(qMap.entries())
    .map(([quarry, v]) => {
      const totalArea = v.areaA + v.areaB + v.areaC + v.areaReject;
      const estRevenue =
        v.areaA * price + v.areaB * price * 0.78 + v.areaC * price * 0.55;
      const estProcessingCost = totalArea * procCost;
      const netMargin = estRevenue - v.purchaseCost - estProcessingCost;
      return {
        quarry,
        blockCount: v.blockCount,
        purchaseCost: r2(v.purchaseCost),
        estProcessingCost: r2(estProcessingCost),
        totalAreaM2: r1(totalArea),
        gradeAPct: totalArea > 0 ? r1((v.areaA / totalArea) * 100) : 0,
        estRevenue: r2(estRevenue),
        netMargin: r2(netMargin),
        marginPct: estRevenue > 0 ? r1((netMargin / estRevenue) * 100) : 0,
      };
    })
    .sort((a, b) => b.netMargin - a.netMargin);

  const rejectedSlabs = Math.max(0, input.rejectedSlabsFromQc ?? 0);
  const rejectedAreaM2 = r1(
    Math.max(bundleRejectAreaM2, rejectedSlabs * slabArea)
  );
  const rejectCost = r2(rejectedAreaM2 * price);
  const totalCopq = r2(rejectCost + downgradeLoss);
  const totalSlabs = Math.max(0, input.totalSlabsFromOps ?? 0);
  const firstPassYieldPct =
    totalSlabs > 0
      ? r1(Math.max(0, ((totalSlabs - rejectedSlabs) / totalSlabs) * 100))
      : 100;

  // Yard Working Capital Aging
  const buckets: Record<YardAgingBucket["bucket"], YardAgingBucket> = {
    "0-30d": { bucket: "0-30d", rawBlockCount: 0, rawCapital: 0, bundleCount: 0, bundleCapital: 0, totalCapital: 0 },
    "31-60d": { bucket: "31-60d", rawBlockCount: 0, rawCapital: 0, bundleCount: 0, bundleCapital: 0, totalCapital: 0 },
    "61-90d": { bucket: "61-90d", rawBlockCount: 0, rawCapital: 0, bundleCount: 0, bundleCapital: 0, totalCapital: 0 },
    "90+d": { bucket: "90+d", rawBlockCount: 0, rawCapital: 0, bundleCount: 0, bundleCapital: 0, totalCapital: 0 },
  };

  const pickBucket = (iso: string): YardAgingBucket["bucket"] => {
    const ms = Date.parse(iso);
    const days = Number.isFinite(ms) ? Math.max(0, (now - ms) / 86400000) : 0;
    if (days <= 30) return "0-30d";
    if (days <= 60) return "31-60d";
    if (days <= 90) return "61-90d";
    return "90+d";
  };

  for (const b of input.rawBlocks) {
    if (b.status !== "in_yard" && b.status !== "on_saw") continue;
    const bk = buckets[pickBucket(b.received_at)];
    bk.rawBlockCount += 1;
    bk.rawCapital = r2(bk.rawCapital + Number(b.purchase_cost ?? 0));
  }

  for (const sb of input.slabBundles) {
    if (sb.status !== "in_stock" && sb.status !== "reserved") continue;
    const bk = buckets[pickBucket(sb.produced_at)];
    const g = (sb.grade || "A").toLowerCase();
    const mult = g === "a" ? 1 : g === "b" ? 0.78 : g === "c" ? 0.55 : 0;
    const val = Number(sb.area_m2 ?? 0) * price * mult;
    bk.bundleCount += 1;
    bk.bundleCapital = r2(bk.bundleCapital + val);
  }

  const aging = Object.values(buckets).map((bk) => ({
    ...bk,
    totalCapital: r2(bk.rawCapital + bk.bundleCapital),
  }));
  const totalYardCapital = r2(aging.reduce((a, b) => a + b.totalCapital, 0));

  return {
    quarries,
    copq: {
      rejectedSlabs,
      rejectedAreaM2,
      rejectCost,
      downgradeAreaM2: r1(downgradeAreaM2),
      downgradeLoss: r2(downgradeLoss),
      totalCopq,
      firstPassYieldPct,
    },
    aging,
    totalYardCapital,
  };
}

// -----------------------------------------------------------------------------
// 3. INTERACTIVE WHAT-IF PLANT PROFIT SIMULATOR (DIGITAL TWIN)
// -----------------------------------------------------------------------------

export interface WhatIfBaseline {
  activeSaws: number;
  monthlyAreaM2: number;
  oeePct: number;
  fullCostPerM2: number;
  wireCostPerM2: number;
  sellingPricePerM2: number;
  avgChangeoverHoursPerMonth: number;
  avgUnplannedStopHoursPerMonth: number;
  avgRateM2H: number;
}

export interface WhatIfControls {
  smedReductionPct: number; // 0..70
  stopReductionPct: number; // 0..70
  speedGainPct: number; // -10..25
  wireCostDeltaPct: number; // -25..25
  extraSaws: number; // 0..3
}

export interface WhatIfResult {
  baselineMonthlyProfit: number;
  projectedMonthlyAreaM2: number;
  projectedOeePct: number;
  projectedCostPerM2: number;
  projectedMonthlyProfit: number;
  monthlyProfitDelta: number;
  annualProfitDelta: number;
  recoveredHoursPerMonth: number;
}

export function simulatePlantWhatIf(
  base: WhatIfBaseline,
  ctrl: WhatIfControls
): WhatIfResult {
  const saws = Math.max(1, base.activeSaws);
  const scale = (saws + Math.max(0, ctrl.extraSaws)) / saws;

  const recoveredSmedH =
    base.avgChangeoverHoursPerMonth * (ctrl.smedReductionPct / 100);
  const recoveredStopH =
    base.avgUnplannedStopHoursPerMonth * (ctrl.stopReductionPct / 100);
  const recoveredHoursPerMonth = r1(recoveredSmedH + recoveredStopH);

  const effectiveRate = Math.max(
    1,
    base.avgRateM2H * (1 + ctrl.speedGainPct / 100)
  );
  const extraAreaFromTime = recoveredHoursPerMonth * effectiveRate;
  const speedBoostArea = base.monthlyAreaM2 * (ctrl.speedGainPct / 100);

  const projectedMonthlyAreaM2 = r1(
    Math.max(0, (base.monthlyAreaM2 + extraAreaFromTime + speedBoostArea) * scale)
  );

  // Speed slightly increases wire wear (~0.35% wire cost per 1% speed gain)
  const speedWearPenalty = Math.max(0, ctrl.speedGainPct) * 0.0035;
  const newWireCost =
    base.wireCostPerM2 * (1 + ctrl.wireCostDeltaPct / 100 + speedWearPenalty);
  const nonWireCost = Math.max(0, base.fullCostPerM2 - base.wireCostPerM2);
  // Fixed overhead dilutes slightly as volume per saw rises
  const volRatio =
    base.monthlyAreaM2 > 0
      ? Math.max(0.7, Math.min(1.5, projectedMonthlyAreaM2 / (base.monthlyAreaM2 * scale)))
      : 1;
  const projectedCostPerM2 = r2(newWireCost + nonWireCost / Math.pow(volRatio, 0.35));

  const baselineMarginPerM2 = base.sellingPricePerM2 - base.fullCostPerM2;
  const projectedMarginPerM2 = base.sellingPricePerM2 - projectedCostPerM2;

  const baselineMonthlyProfit = r2(base.monthlyAreaM2 * baselineMarginPerM2);
  const projectedMonthlyProfit = r2(projectedMonthlyAreaM2 * projectedMarginPerM2);
  const monthlyProfitDelta = r2(projectedMonthlyProfit - baselineMonthlyProfit);
  const annualProfitDelta = r2(monthlyProfitDelta * 12);

  const oeeMultiplier =
    base.monthlyAreaM2 > 0
      ? (projectedMonthlyAreaM2 / scale) / base.monthlyAreaM2
      : 1;
  const projectedOeePct = r1(Math.min(96, Math.max(5, base.oeePct * oeeMultiplier)));

  return {
    baselineMonthlyProfit,
    projectedMonthlyAreaM2,
    projectedOeePct,
    projectedCostPerM2,
    projectedMonthlyProfit,
    monthlyProfitDelta,
    annualProfitDelta,
    recoveredHoursPerMonth,
  };
}

// -----------------------------------------------------------------------------
// 4. CUTTING PHYSICS: SPEED VS WIRE-WEAR FRONTIER & WIRE BATCH ROI
// -----------------------------------------------------------------------------

export interface StoneFrontierRow {
  stoneName: string;
  opsCount: number;
  slowBand: { avgSpeed: number; avgWireM2: number; avgCostM2: number; count: number } | null;
  midBand: { avgSpeed: number; avgWireM2: number; avgCostM2: number; count: number } | null;
  fastBand: { avgSpeed: number; avgWireM2: number; avgCostM2: number; count: number } | null;
  optimalBand: "slow" | "mid" | "fast";
  recommendedSpeedM2H: number;
  potentialSavingsPerM2: number;
}

export function computeSpeedWireFrontier(
  ops: Array<{
    stone_names: string | null;
    rate_m2_h: number | null;
    line_per_m2: number | null;
    power_per_m2_kwh: number | null;
  }>,
  wirePricePerM: number,
  electricityPricePerKwh: number,
  hourlyOverhead: number
): StoneFrontierRow[] {
  const byStone = new Map<
    string,
    Array<{ speed: number; wire: number; cost: number }>
  >();

  for (const op of ops) {
    const stone = (op.stone_names || "").split(",")[0]?.trim();
    const speed = Number(op.rate_m2_h ?? 0);
    const wire = Number(op.line_per_m2 ?? 0);
    const kwh = Number(op.power_per_m2_kwh ?? 0);
    if (!stone || speed <= 0.5 || wire <= 0) continue;
    const cost = wire * wirePricePerM + kwh * electricityPricePerKwh + hourlyOverhead / speed;
    const arr = byStone.get(stone) ?? [];
    arr.push({ speed, wire, cost });
    byStone.set(stone, arr);
  }

  const results: StoneFrontierRow[] = [];
  for (const [stoneName, pts] of byStone.entries()) {
    if (pts.length < 3) continue;
    pts.sort((a, b) => a.speed - b.speed);
    const t1 = Math.floor(pts.length / 3);
    const t2 = Math.floor((pts.length * 2) / 3);
    const slowPts = pts.slice(0, Math.max(1, t1));
    const midPts = pts.slice(Math.max(1, t1), Math.max(2, t2));
    const fastPts = pts.slice(Math.max(2, t2));

    const summarize = (list: typeof pts) =>
      list.length === 0
        ? null
        : {
            avgSpeed: r2(list.reduce((a, x) => a + x.speed, 0) / list.length),
            avgWireM2: r2(list.reduce((a, x) => a + x.wire, 0) / list.length),
            avgCostM2: r2(list.reduce((a, x) => a + x.cost, 0) / list.length),
            count: list.length,
          };

    const slowBand = summarize(slowPts);
    const midBand = summarize(midPts);
    const fastBand = summarize(fastPts);

    const candidates: Array<["slow" | "mid" | "fast", NonNullable<typeof slowBand>]> = [];
    if (slowBand) candidates.push(["slow", slowBand]);
    if (midBand) candidates.push(["mid", midBand]);
    if (fastBand) candidates.push(["fast", fastBand]);
    candidates.sort((a, b) => a[1].avgCostM2 - b[1].avgCostM2);

    const best = candidates[0];
    const worst = candidates[candidates.length - 1];

    results.push({
      stoneName,
      opsCount: pts.length,
      slowBand,
      midBand,
      fastBand,
      optimalBand: best[0],
      recommendedSpeedM2H: best[1].avgSpeed,
      potentialSavingsPerM2: r2(Math.max(0, worst[1].avgCostM2 - best[1].avgCostM2)),
    });
  }

  return results.sort((a, b) => b.opsCount - a.opsCount).slice(0, 10);
}

export interface WireBatchRoiRow {
  wireSerial: string;
  opsCount: number;
  totalAreaM2: number;
  wirePerM2: number;
  wireCostPerM2: number;
  avgSpeedM2H: number;
  status: string;
}

export function computeWireBatchRoi(
  wires: Array<{
    serial: string | null;
    ops_count: number | null;
    total_area_m2: number | null;
    line_per_m2: number | null;
    avg_rate_m2_h: number | null;
    status: string | null;
  }>,
  wirePricePerM: number
): WireBatchRoiRow[] {
  return wires
    .filter((w) => w.serial && (w.total_area_m2 ?? 0) > 20)
    .map((w) => {
      const wirePerM2 = r2(Number(w.line_per_m2 ?? 0));
      return {
        wireSerial: w.serial!,
        opsCount: Number(w.ops_count ?? 0),
        totalAreaM2: r1(Number(w.total_area_m2 ?? 0)),
        wirePerM2,
        wireCostPerM2: r2(wirePerM2 * wirePricePerM),
        avgSpeedM2H: r2(Number(w.avg_rate_m2_h ?? 0)),
        status: w.status || "active",
      };
    })
    .sort((a, b) => a.wireCostPerM2 - b.wireCostPerM2)
    .slice(0, 15);
}

// -----------------------------------------------------------------------------
// 5. STONE-NORMALIZED FAIR OPERATOR SCORECARD
// -----------------------------------------------------------------------------

export interface NormalizedOperatorRow {
  operator: string;
  opsCount: number;
  totalAreaM2: number;
  speedIndexPct: number; // 100% = stone average, >100% faster than peers on same stones
  wireIndexPct: number; // 100% = stone average, >100% uses LESS wire than peers
  stopsPer10CutH: number;
  fairCompositeScore: number; // 0-100
}

export function computeNormalizedOperators(
  ops: Array<{
    operation_id: number | null;
    operator_start: string | null;
    stone_names: string | null;
    rate_m2_h: number | null;
    line_per_m2: number | null;
    area_m2: number | null;
    hours: number | null;
  }>,
  stopsByOpId: Map<number, number>
): NormalizedOperatorRow[] {
  // 1. Stone benchmarks
  const stoneSpeeds = new Map<string, number[]>();
  const stoneWires = new Map<string, number[]>();
  for (const op of ops) {
    const stone = (op.stone_names || "").split(",")[0]?.trim();
    if (!stone) continue;
    if ((op.rate_m2_h ?? 0) > 0) {
      const arr = stoneSpeeds.get(stone) ?? [];
      arr.push(Number(op.rate_m2_h));
      stoneSpeeds.set(stone, arr);
    }
    if ((op.line_per_m2 ?? 0) > 0) {
      const arr = stoneWires.get(stone) ?? [];
      arr.push(Number(op.line_per_m2));
      stoneWires.set(stone, arr);
    }
  }

  const avgOf = (arr?: number[]) =>
    arr && arr.length > 0 ? arr.reduce((a, b) => a + b, 0) / arr.length : null;

  const opAgg = new Map<
    string,
    {
      opsCount: number;
      area: number;
      hours: number;
      stops: number;
      speedRatios: number[];
      wireRatios: number[];
    }
  >();

  for (const op of ops) {
    const name = op.operator_start?.trim();
    if (!name) continue;
    const stone = (op.stone_names || "").split(",")[0]?.trim() ?? "";
    const cur = opAgg.get(name) ?? {
      opsCount: 0,
      area: 0,
      hours: 0,
      stops: 0,
      speedRatios: [],
      wireRatios: [],
    };
    cur.opsCount += 1;
    cur.area += Number(op.area_m2 ?? 0);
    cur.hours += Number(op.hours ?? 0);
    if (op.operation_id !== null) {
      cur.stops += stopsByOpId.get(op.operation_id) ?? 0;
    }

    const sBench = avgOf(stoneSpeeds.get(stone));
    if (sBench && (op.rate_m2_h ?? 0) > 0) {
      cur.speedRatios.push((Number(op.rate_m2_h) / sBench) * 100);
    }
    const wBench = avgOf(stoneWires.get(stone));
    if (wBench && (op.line_per_m2 ?? 0) > 0) {
      // Lower wire consumption is better → invert ratio
      cur.wireRatios.push((wBench / Number(op.line_per_m2)) * 100);
    }
    opAgg.set(name, cur);
  }

  return Array.from(opAgg.entries())
    .filter(([, v]) => v.opsCount >= 2)
    .map(([operator, v]) => {
      const speedIndexPct = r1(avgOf(v.speedRatios) ?? 100);
      const wireIndexPct = r1(avgOf(v.wireRatios) ?? 100);
      const stopsPer10CutH =
        v.hours > 0 ? r1((v.stops / v.hours) * 10) : 0;

      // Composite score (0..100): 45% speed, 40% wire efficiency, 15% low-stops stability
      const speedScore = Math.min(100, Math.max(0, (speedIndexPct / 115) * 100));
      const wireScore = Math.min(100, Math.max(0, (wireIndexPct / 115) * 100));
      const stopScore = Math.max(0, 100 - stopsPer10CutH * 12);
      const fairCompositeScore = r1(
        speedScore * 0.45 + wireScore * 0.4 + stopScore * 0.15
      );

      return {
        operator,
        opsCount: v.opsCount,
        totalAreaM2: r1(v.area),
        speedIndexPct,
        wireIndexPct,
        stopsPer10CutH,
        fairCompositeScore,
      };
    })
    .sort((a, b) => b.fairCompositeScore - a.fairCompositeScore);
}

// -----------------------------------------------------------------------------
// 6. GROOVE-AGE VS SLAB QUALITY CORRELATION
// -----------------------------------------------------------------------------

export interface GrooveQualityBand {
  band: string;
  samples: number;
  avgSpreadMm: number;
  avgBowMm: number | null;
  totalRejectedSlabs: number;
  status: "healthy" | "watch" | "regroove";
}

export function computeGrooveQualityCorrelation(
  qcRows: Array<{
    operation_id: number;
    measured_min_mm: number;
    measured_max_mm: number;
    bow_deflection_mm: number | null;
    rejected_slabs: number;
  }>,
  opGrooveUseMap: Map<number, number>
): GrooveQualityBand[] {
  const bands = [
    { band: "Uses 1–5", min: 1, max: 5 },
    { band: "Uses 6–10", min: 6, max: 10 },
    { band: "Uses 11–15", min: 11, max: 15 },
    { band: "Uses 16+", min: 16, max: 9999 },
  ];

  return bands.map((b) => {
    const matched = qcRows.filter((q) => {
      const useNo = opGrooveUseMap.get(q.operation_id);
      return useNo !== undefined && useNo >= b.min && useNo <= b.max;
    });

    if (matched.length === 0) {
      return {
        band: b.band,
        samples: 0,
        avgSpreadMm: 0,
        avgBowMm: null,
        totalRejectedSlabs: 0,
        status: "healthy",
      };
    }

    const avgSpreadMm = r2(
      matched.reduce(
        (acc, q) => acc + Math.max(0, q.measured_max_mm - q.measured_min_mm),
        0
      ) / matched.length
    );
    const bows = matched
      .map((q) => q.bow_deflection_mm)
      .filter((v): v is number => v !== null && Number.isFinite(v));
    const avgBowMm =
      bows.length > 0 ? r2(bows.reduce((a, x) => a + x, 0) / bows.length) : null;
    const totalRejectedSlabs = matched.reduce(
      (acc, q) => acc + Number(q.rejected_slabs ?? 0),
      0
    );

    const status: GrooveQualityBand["status"] =
      avgSpreadMm >= 1.8 || (avgBowMm !== null && avgBowMm >= 1.5)
        ? "regroove"
        : avgSpreadMm >= 1.2 || (avgBowMm !== null && avgBowMm >= 1.0)
          ? "watch"
          : "healthy";

    return {
      band: b.band,
      samples: matched.length,
      avgSpreadMm,
      avgBowMm,
      totalRejectedSlabs,
      status,
    };
  });
}

// -----------------------------------------------------------------------------
// 7. LIVE CUT ETA, WIRE-BREAK RISK SCORE & ENERGY / ESG INTELLIGENCE
// -----------------------------------------------------------------------------

export interface LiveCutEtaCard {
  operationId: number;
  machineCode: string;
  stoneName: string;
  status: string;
  elapsedHours: number;
  expectedTotalHours: number;
  remainingHours: number;
  progressPct: number;
  etaIso: string | null;
  breakRiskScore: number; // 0..100
  breakRiskLevel: "low" | "elevated" | "critical";
  riskFactors: string[];
}

export function computeLiveCutAndRisk(
  ops: Array<{
    operation_id: number | null;
    machine_code: string | null;
    stone_names: string | null;
    status: string | null;
    started_at: string | null;
    hours: number | null;
    calc_time_min: number | null;
  }>,
  telemMap: Map<
    number,
    {
      stop_count: number;
      adherence_pct: number | null;
      maxTorquePct: number | null;
      maxTempC: number | null;
    }
  >,
  nowMs?: number
): LiveCutEtaCard[] {
  const now = nowMs ?? Date.now();
  const active = ops
    .filter(
      (o) =>
        o.operation_id !== null &&
        (o.status === "in_progress" || o.status === "running")
    )
    .slice(0, 6);

  const targetList =
    active.length > 0
      ? active
      : ops.filter((o) => o.operation_id !== null).slice(0, 4);

  return targetList.map((o) => {
    const opId = o.operation_id!;
    const isRunning = o.status === "in_progress" || o.status === "running";
    const startMs = o.started_at ? Date.parse(o.started_at.replace(" ", "T")) : NaN;
    const elapsedHours = isRunning && Number.isFinite(startMs)
      ? r1(Math.max(0.1, (now - startMs) / 3600000))
      : r1(Number(o.hours ?? 0));

    const expectedTotalHours = r1(
      o.calc_time_min && o.calc_time_min > 30
        ? o.calc_time_min / 60
        : Math.max(16, elapsedHours + 2)
    );
    const remainingHours = isRunning
      ? r1(Math.max(0, expectedTotalHours - elapsedHours))
      : 0;
    const progressPct = isRunning
      ? r1(Math.min(99, (elapsedHours / Math.max(0.5, expectedTotalHours)) * 100))
      : 100;
    const etaIso =
      isRunning && remainingHours > 0
        ? new Date(now + remainingHours * 3600000).toISOString()
        : null;

    const tm = telemMap.get(opId);
    let score = 15;
    const riskFactors: string[] = [];

    if (tm) {
      if ((tm.maxTorquePct ?? 0) >= 85) {
        score += 35;
        riskFactors.push(`High torque ${tm.maxTorquePct}%`);
      } else if ((tm.maxTorquePct ?? 0) >= 70) {
        score += 18;
        riskFactors.push(`Elevated torque ${tm.maxTorquePct}%`);
      }
      if ((tm.maxTempC ?? 0) >= 75) {
        score += 25;
        riskFactors.push(`Motor temp ${tm.maxTempC}°C`);
      }
      if (tm.stop_count >= 6) {
        score += 25;
        riskFactors.push(`${tm.stop_count} stops in cut`);
      } else if (tm.stop_count >= 3) {
        score += 12;
        riskFactors.push(`${tm.stop_count} stops`);
      }
      if (tm.adherence_pct !== null && tm.adherence_pct < 75) {
        score += 15;
        riskFactors.push(`Low recipe adherence ${tm.adherence_pct}%`);
      }
    }

    const breakRiskScore = Math.min(100, Math.round(score));
    const breakRiskLevel: LiveCutEtaCard["breakRiskLevel"] =
      breakRiskScore >= 70 ? "critical" : breakRiskScore >= 40 ? "elevated" : "low";

    return {
      operationId: opId,
      machineCode: o.machine_code || "MWS-01",
      stoneName: o.stone_names || "Marble Block",
      status: o.status || "completed",
      elapsedHours,
      expectedTotalHours,
      remainingHours,
      progressPct,
      etaIso,
      breakRiskScore,
      breakRiskLevel,
      riskFactors,
    };
  });
}

export interface EnergyEsgSummary {
  totalKwh: number;
  totalAreaM2: number;
  avgKwhPerM2: number;
  co2KgPerM2: number;
  totalCo2Tons: number;
  peakSharePct: number;
  offPeakSharePct: number;
  stoneEnergy: Array<{
    stoneName: string;
    mohs: number;
    avgKwhPerM2: number;
    kwhPerM2PerMohs: number;
    co2KgPerM2: number;
    opsCount: number;
  }>;
}

export function computeEnergyIntelligence(
  ops: Array<{
    stone_names: string | null;
    started_at: string | null;
    area_m2: number | null;
    power_used_kwh: number | null;
  }>,
  stoneMohsMap: Map<string, number>,
  gridEmissionKgPerKwh = 0.45
): EnergyEsgSummary {
  let totalKwh = 0;
  let totalAreaM2 = 0;
  let peakKwh = 0;
  let offPeakKwh = 0;

  const byStone = new Map<string, { kwh: number; area: number; count: number }>();

  for (const op of ops) {
    const kwh = Number(op.power_used_kwh ?? 0);
    const area = Number(op.area_m2 ?? 0);
    if (kwh <= 0 || area <= 0) continue;

    totalKwh += kwh;
    totalAreaM2 += area;

    // Industrial peak tariff window: 17:00 – 22:00 local time
    const hourStr = op.started_at?.slice(11, 13);
    const hr = hourStr ? Number(hourStr) : 12;
    if (hr >= 17 && hr <= 22) {
      peakKwh += kwh;
    } else {
      offPeakKwh += kwh;
    }

    const stone = (op.stone_names || "").split(",")[0]?.trim();
    if (stone) {
      const cur = byStone.get(stone) ?? { kwh: 0, area: 0, count: 0 };
      cur.kwh += kwh;
      cur.area += area;
      cur.count += 1;
      byStone.set(stone, cur);
    }
  }

  const avgKwhPerM2 = totalAreaM2 > 0 ? r2(totalKwh / totalAreaM2) : 0;
  const co2KgPerM2 = r2(avgKwhPerM2 * gridEmissionKgPerKwh);
  const totalCo2Tons = r2((totalKwh * gridEmissionKgPerKwh) / 1000);
  const peakSharePct = totalKwh > 0 ? r1((peakKwh / totalKwh) * 100) : 0;
  const offPeakSharePct = totalKwh > 0 ? r1((offPeakKwh / totalKwh) * 100) : 0;

  const stoneEnergy = Array.from(byStone.entries())
    .map(([stoneName, v]) => {
      const mohs = stoneMohsMap.get(stoneName.toLowerCase()) ?? 3.5;
      const kwhM2 = r2(v.kwh / v.area);
      return {
        stoneName,
        mohs,
        avgKwhPerM2: kwhM2,
        kwhPerM2PerMohs: r2(kwhM2 / Math.max(1, mohs)),
        co2KgPerM2: r2(kwhM2 * gridEmissionKgPerKwh),
        opsCount: v.count,
      };
    })
    .sort((a, b) => b.kwhPerM2PerMohs - a.kwhPerM2PerMohs)
    .slice(0, 12);

  return {
    totalKwh: r1(totalKwh),
    totalAreaM2: r1(totalAreaM2),
    avgKwhPerM2,
    co2KgPerM2,
    totalCo2Tons,
    peakSharePct,
    offPeakSharePct,
    stoneEnergy,
  };
}
