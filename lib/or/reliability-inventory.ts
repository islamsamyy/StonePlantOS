// =============================================================================
// OR-5: Wire Replacement Policy
// OR-8: Inventory Optimizer (EOQ / ROP / Safety Stock / ABC Pareto)
// OR-9: Holt Linear Exponential Smoothing Forecast
// OR-10: Deterministic Seeded Monte Carlo Due-Date Promise
// =============================================================================

export interface InventoryItemPolicyInput {
  id: number;
  sku: string;
  name: string;
  qtyOnHand: number;
  unitCost: number;
  annualDemandQty: number;
  dailyDemandStdDev?: number;
  leadTimeDays: number;
}

export interface InventoryPolicyRow {
  id: number;
  sku: string;
  name: string;
  annualUsageValue: number;
  abcClass: "A" | "B" | "C";
  eoq: number;
  safetyStock: number;
  reorderPoint: number;
  daysOfSupply: number | null;
  needsReorder: boolean;
}

export function computeInventoryPolicy(
  items: InventoryItemPolicyInput[],
  options?: { orderingCost?: number; holdingRatePct?: number; serviceZ?: number }
): InventoryPolicyRow[] {
  const S = options?.orderingCost ?? 50; // fixed ordering/setup cost
  const holdingRate = (options?.holdingRatePct ?? 20) / 100;
  const z = options?.serviceZ ?? 1.645; // 95% service level

  const withVal = items.map((it) => ({
    ...it,
    annualUsageValue: Math.max(0, it.annualDemandQty * it.unitCost),
  }));
  withVal.sort((a, b) => b.annualUsageValue - a.annualUsageValue);

  const totalAnnualVal = withVal.reduce((a, b) => a + b.annualUsageValue, 0);
  let cumulative = 0;

  return withVal.map((it) => {
    const prevSharePct = totalAnnualVal > 0 ? (cumulative / totalAnnualVal) * 100 : 100;
    cumulative += it.annualUsageValue;
    const abcClass: "A" | "B" | "C" =
      it.annualUsageValue <= 0
        ? "C"
        : prevSharePct < 80
          ? "A"
          : prevSharePct < 95
            ? "B"
            : "C";

    const D = Math.max(0, it.annualDemandQty);
    const H = Math.max(0.01, it.unitCost * holdingRate);
    const eoq = D > 0 ? Math.ceil(Math.sqrt((2 * D * S) / H)) : 0;

    const dailyDemand = D / 365;
    const sigmaD = it.dailyDemandStdDev ?? dailyDemand * 0.25;
    const L = Math.max(1, it.leadTimeDays);
    const safetyStock = Math.ceil(z * sigmaD * Math.sqrt(L));
    const reorderPoint = Math.ceil(dailyDemand * L + safetyStock);
    const daysOfSupply =
      dailyDemand > 0 ? Math.round((it.qtyOnHand / dailyDemand) * 10) / 10 : null;

    return {
      id: it.id,
      sku: it.sku,
      name: it.name,
      annualUsageValue: it.annualUsageValue,
      abcClass,
      eoq,
      safetyStock,
      reorderPoint,
      daysOfSupply,
      needsReorder: it.qtyOnHand <= reorderPoint && D > 0,
    };
  });
}

export interface ForecastPoint {
  period: string;
  actual: number | null;
  forecast: number;
}

export interface ForecastResult {
  points: ForecastPoint[];
  nextPeriodForecast: number;
  mapePct: number | null;
  confidence: "high" | "medium" | "low";
}

/**
 * Holt's Linear Exponential Smoothing for production / demand series with MAPE accuracy.
 */
export function forecastExponentialSmoothing(
  series: Array<{ period: string; value: number }>,
  horizon = 3,
  alpha = 0.35,
  beta = 0.15
): ForecastResult {
  if (series.length === 0) {
    return { points: [], nextPeriodForecast: 0, mapePct: null, confidence: "low" };
  }
  if (series.length === 1) {
    const v = series[0].value;
    return {
      points: [{ period: series[0].period, actual: v, forecast: v }],
      nextPeriodForecast: v,
      mapePct: null,
      confidence: "low",
    };
  }

  let level = series[0].value;
  let trend = series[1].value - series[0].value;
  const points: ForecastPoint[] = [];
  let apeSum = 0;
  let apeCount = 0;

  for (let i = 0; i < series.length; i++) {
    const pred = Math.max(0, level + trend);
    const actual = series[i].value;
    if (i > 0 && actual > 0) {
      apeSum += Math.abs(actual - pred) / actual;
      apeCount++;
    }
    points.push({ period: series[i].period, actual, forecast: Math.round(pred * 10) / 10 });
    const nextLevel = alpha * actual + (1 - alpha) * (level + trend);
    trend = beta * (nextLevel - level) + (1 - beta) * trend;
    level = nextLevel;
  }

  for (let h = 1; h <= horizon; h++) {
    const f = Math.max(0, level + h * trend);
    points.push({
      period: `+${h}`,
      actual: null,
      forecast: Math.round(f * 10) / 10,
    });
  }

  const mapePct = apeCount > 0 ? (apeSum / apeCount) * 100 : null;
  const confidence: ForecastResult["confidence"] =
    series.length >= 15 && (mapePct ?? 100) < 20
      ? "high"
      : series.length >= 6
      ? "medium"
      : "low";

  return {
    points,
    nextPeriodForecast: Math.max(0, Math.round((level + trend) * 10) / 10),
    mapePct,
    confidence,
  };
}

export interface MonteCarloPromiseResult {
  runs: number;
  p50Days: number;
  p80Days: number;
  p95Days: number;
  onTimeProbabilityPct: number | null;
}

/**
 * Deterministic seeded Monte Carlo simulation (Mulberry32 PRNG) estimating delivery days
 * for `requiredAreaM2` given historical cutting rate samples (m²/h) and gap hours samples.
 */
export function simulateDueDateMonteCarlo(args: {
  requiredAreaM2: number;
  historicalRatesM2H: number[];
  historicalGapHours: number[];
  workingHoursPerDay?: number;
  targetDays?: number | null;
  runs?: number;
  seed?: number;
}): MonteCarloPromiseResult {
  const runs = Math.min(5000, Math.max(200, args.runs ?? 1500));
  const rates =
    args.historicalRatesM2H.length > 0 ? args.historicalRatesM2H : [16, 18, 20];
  const gaps =
    args.historicalGapHours.length > 0 ? args.historicalGapHours : [1.5, 2.5, 4];
  const workHPerDay = Math.max(4, args.workingHoursPerDay ?? 18);

  // Seeded Mulberry32 PRNG for deterministic reproducible results
  let state = (args.seed ?? 20261125) >>> 0;
  const rand = () => {
    state += 0x6d2b79f5;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t ^= t + Math.imul(t ^ (t >>> 7), 61 | t);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };

  // Approximate number of block-cut cycles (~180 m² per block)
  const cycles = Math.max(1, Math.ceil(args.requiredAreaM2 / 180));
  const results: number[] = new Array(runs);

  for (let r = 0; r < runs; r++) {
    const sampledRate = rates[Math.floor(rand() * rates.length)];
    let totalH = args.requiredAreaM2 / Math.max(0.5, sampledRate);
    for (let c = 0; c < cycles; c++) {
      totalH += gaps[Math.floor(rand() * gaps.length)];
    }
    results[r] = totalH / workHPerDay;
  }

  results.sort((a, b) => a - b);
  const pct = (p: number) =>
    Math.round(results[Math.min(runs - 1, Math.floor(runs * p))] * 10) / 10;

  const onTimeProbabilityPct =
    args.targetDays !== null && args.targetDays !== undefined
      ? (results.filter((d) => d <= args.targetDays!).length / runs) * 100
      : null;

  return {
    runs,
    p50Days: pct(0.5),
    p80Days: pct(0.8),
    p95Days: pct(0.95),
    onTimeProbabilityPct,
  };
}
