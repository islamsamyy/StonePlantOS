export type ComparisonPeriodKey = "wow" | "mom" | "ytd";

export interface TrendOpInput {
  operation_id: number | null;
  started_at: string | null;
  status: string | null;
  area_m2: number | null;
  hours: number | null;
  slabs: number | null;
  power_used_kwh: number | null;
  line_m: number | null;
  downtime_before_h: number | null;
}

export interface TrendCostInput {
  operation_id: number | null;
  started_at: string | null;
  area_m2: number | null;
  total_cost: number | null;
}

export interface SparkPoint {
  label: string;
  value: number;
}

export interface PeriodMetricDelta {
  current: number | null;
  previous: number | null;
  deltaAbs: number | null;
  deltaPct: number | null;
  sparkline: SparkPoint[];
}

export interface PeriodComparisonSummary {
  period: ComparisonPeriodKey;
  currentLabel: string;
  previousLabel: string;
  currentOpsCount: number;
  previousOpsCount: number;
  areaM2: PeriodMetricDelta;
  rateM2H: PeriodMetricDelta;
  costPerM2: PeriodMetricDelta;
  kwhPerM2: PeriodMetricDelta;
  wirePerM2: PeriodMetricDelta;
  downtimeH: PeriodMetricDelta;
}

interface PeriodBucketStats {
  opsCount: number;
  areaM2: number;
  hours: number;
  rateM2H: number | null;
  costPerM2: number | null;
  kwhPerM2: number | null;
  wirePerM2: number | null;
  downtimeH: number;
}

function toDayMs(iso: string | null | undefined): number | null {
  if (!iso) return null;
  const ms = Date.parse(iso);
  return Number.isFinite(ms) ? ms : null;
}

function summarizeBucket(
  ops: TrendOpInput[],
  costByOp: Map<number, TrendCostInput>
): PeriodBucketStats {
  const completed = ops.filter((o) => o.status === "completed");
  const areaM2 = completed.reduce((a, o) => a + (o.area_m2 ?? 0), 0);
  const hours = completed.reduce((a, o) => a + (o.hours ?? 0), 0);
  const downtimeH = ops.reduce(
    (a, o) => a + (o.downtime_before_h && o.downtime_before_h > 0 ? o.downtime_before_h : 0),
    0
  );

  let kwhSum = 0;
  let kwhArea = 0;
  let wireSum = 0;
  let wireArea = 0;
  let costSum = 0;
  let costArea = 0;

  for (const o of completed) {
    const area = o.area_m2 ?? 0;
    if (area > 0 && o.power_used_kwh !== null && o.power_used_kwh > 0) {
      kwhSum += o.power_used_kwh;
      kwhArea += area;
    }
    if (area > 0 && o.line_m !== null && o.line_m > 0) {
      wireSum += o.line_m;
      wireArea += area;
    }
    if (o.operation_id !== null) {
      const c = costByOp.get(o.operation_id);
      if (c && c.total_cost !== null && (c.area_m2 ?? area) > 0) {
        costSum += c.total_cost;
        costArea += c.area_m2 ?? area;
      }
    }
  }

  return {
    opsCount: completed.length,
    areaM2,
    hours,
    rateM2H: hours > 0 ? areaM2 / hours : null,
    costPerM2: costArea > 0 ? costSum / costArea : null,
    kwhPerM2: kwhArea > 0 ? kwhSum / kwhArea : null,
    wirePerM2: wireArea > 0 ? wireSum / wireArea : null,
    downtimeH,
  };
}

function buildDelta(
  current: number | null,
  previous: number | null,
  sparkline: SparkPoint[]
): PeriodMetricDelta {
  if (current === null) {
    return { current: null, previous, deltaAbs: null, deltaPct: null, sparkline };
  }
  const deltaAbs = previous !== null ? current - previous : null;
  const deltaPct =
    previous !== null && Math.abs(previous) > 1e-6
      ? ((current - previous) / Math.abs(previous)) * 100
      : null;
  return { current, previous, deltaAbs, deltaPct, sparkline };
}

/**
 * Computes WoW (7d vs prior 7d), MoM (30d vs prior 30d), and YTD (Jan 1..anchor vs prior year same window)
 * anchored to the latest operation timestamp so historical datasets always produce meaningful trends.
 */
export function computePeriodComparisons(args: {
  ops: TrendOpInput[];
  costs: TrendCostInput[];
  anchorDateIso?: string | null;
}): Record<ComparisonPeriodKey, PeriodComparisonSummary> {
  const datedOps = args.ops
    .map((o) => ({ op: o, ms: toDayMs(o.started_at) }))
    .filter((x): x is { op: TrendOpInput; ms: number } => x.ms !== null);

  let anchorMs = args.anchorDateIso ? toDayMs(args.anchorDateIso) : null;
  if (anchorMs === null && datedOps.length > 0) {
    anchorMs = Math.max(...datedOps.map((x) => x.ms));
  }
  if (anchorMs === null) {
    anchorMs = Date.now();
  }

  const costByOp = new Map<number, TrendCostInput>();
  for (const c of args.costs) {
    if (c.operation_id !== null) costByOp.set(c.operation_id, c);
  }

  const dayMs = 86_400_000;
  const anchorDate = new Date(anchorMs);

  // Build daily sparkline buckets over up to 14 recent active days for WoW, 30 days for MoM, monthly for YTD
  const buildSparklines = (
    subset: Array<{ op: TrendOpInput; ms: number }>,
    granularity: "day" | "month"
  ) => {
    const groups = new Map<string, TrendOpInput[]>();
    for (const item of subset) {
      const iso = new Date(item.ms).toISOString();
      const key = granularity === "day" ? iso.slice(0, 10) : iso.slice(0, 7);
      const arr = groups.get(key) ?? [];
      arr.push(item.op);
      groups.set(key, arr);
    }
    const sortedKeys = Array.from(groups.keys()).sort();
    const area: SparkPoint[] = [];
    const rate: SparkPoint[] = [];
    const cost: SparkPoint[] = [];
    const kwh: SparkPoint[] = [];
    const wire: SparkPoint[] = [];
    const downtime: SparkPoint[] = [];

    for (const key of sortedKeys) {
      const st = summarizeBucket(groups.get(key) ?? [], costByOp);
      const label = granularity === "day" ? key.slice(5) : key;
      area.push({ label, value: Math.round(st.areaM2 * 10) / 10 });
      if (st.rateM2H !== null) rate.push({ label, value: Math.round(st.rateM2H * 100) / 100 });
      if (st.costPerM2 !== null) cost.push({ label, value: Math.round(st.costPerM2 * 100) / 100 });
      if (st.kwhPerM2 !== null) kwh.push({ label, value: Math.round(st.kwhPerM2 * 100) / 100 });
      if (st.wirePerM2 !== null) wire.push({ label, value: Math.round(st.wirePerM2 * 100) / 100 });
      downtime.push({ label, value: Math.round(st.downtimeH * 100) / 100 });
    }
    return { area, rate, cost, kwh, wire, downtime };
  };

  const makeComparison = (
    period: ComparisonPeriodKey,
    curStartMs: number,
    curEndMs: number,
    prevStartMs: number,
    prevEndMs: number,
    currentLabel: string,
    previousLabel: string,
    granularity: "day" | "month"
  ): PeriodComparisonSummary => {
    const curItems = datedOps.filter((x) => x.ms >= curStartMs && x.ms <= curEndMs);
    const prevItems = datedOps.filter((x) => x.ms >= prevStartMs && x.ms < prevEndMs);
    const curStats = summarizeBucket(curItems.map((x) => x.op), costByOp);
    const prevStats = summarizeBucket(prevItems.map((x) => x.op), costByOp);
    const sparks = buildSparklines(curItems, granularity);

    return {
      period,
      currentLabel,
      previousLabel,
      currentOpsCount: curStats.opsCount,
      previousOpsCount: prevStats.opsCount,
      areaM2: buildDelta(
        curItems.length > 0 ? curStats.areaM2 : null,
        prevItems.length > 0 ? prevStats.areaM2 : null,
        sparks.area
      ),
      rateM2H: buildDelta(curStats.rateM2H, prevStats.rateM2H, sparks.rate),
      costPerM2: buildDelta(curStats.costPerM2, prevStats.costPerM2, sparks.cost),
      kwhPerM2: buildDelta(curStats.kwhPerM2, prevStats.kwhPerM2, sparks.kwh),
      wirePerM2: buildDelta(curStats.wirePerM2, prevStats.wirePerM2, sparks.wire),
      downtimeH: buildDelta(
        curItems.length > 0 ? curStats.downtimeH : null,
        prevItems.length > 0 ? prevStats.downtimeH : null,
        sparks.downtime
      ),
    };
  };

  // WoW: last 7d vs prior 7d
  const wowCurStart = anchorMs - 7 * dayMs;
  const wowPrevStart = anchorMs - 14 * dayMs;

  // MoM: last 30d vs prior 30d
  const momCurStart = anchorMs - 30 * dayMs;
  const momPrevStart = anchorMs - 60 * dayMs;

  // YTD: Jan 1 of anchor year .. anchor vs Jan 1 of prior year .. same day prior year
  const ytdCurStart = Date.UTC(anchorDate.getUTCFullYear(), 0, 1);
  const ytdPrevStart = Date.UTC(anchorDate.getUTCFullYear() - 1, 0, 1);
  const ytdElapsedMs = anchorMs - ytdCurStart;
  const ytdPrevEnd = ytdPrevStart + ytdElapsedMs + 1;

  return {
    wow: makeComparison(
      "wow",
      wowCurStart,
      anchorMs,
      wowPrevStart,
      wowCurStart,
      "Last 7d",
      "Prior 7d",
      "day"
    ),
    mom: makeComparison(
      "mom",
      momCurStart,
      anchorMs,
      momPrevStart,
      momCurStart,
      "Last 30d",
      "Prior 30d",
      "day"
    ),
    ytd: makeComparison(
      "ytd",
      ytdCurStart,
      anchorMs,
      ytdPrevStart,
      ytdPrevEnd,
      `YTD ${anchorDate.getUTCFullYear()}`,
      `YTD ${anchorDate.getUTCFullYear() - 1}`,
      "month"
    ),
  };
}
