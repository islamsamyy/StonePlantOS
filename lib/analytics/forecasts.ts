import { forecastExponentialSmoothing, type ForecastPoint } from "../or/reliability-inventory";

export interface WireStockForecast {
  totalWireStockM: number;
  minLevelM: number;
  dailyWireBurnM: number | null;
  daysUntilStockout: number | null;
  daysUntilReorder: number | null;
  projectedStockoutDate: string | null;
  projectedReorderDate: string | null;
  status: "critical" | "warning" | "healthy" | "no_data";
}

export interface OrderEtaForecastRow {
  orderId: number;
  orderNumber: string;
  customerName: string;
  status: string;
  dueDate: string | null;
  remainingAreaM2: number;
  estimatedCutHours: number;
  predictedCompletionDate: string;
  varianceDays: number | null; // negative = early, positive = days late
  risk: "on_track" | "at_risk" | "late" | "no_due_date";
}

export interface MonthlyOutputForecast {
  currentMonthKey: string;
  actualMtdM2: number;
  projectedMonthEndM2: number;
  monthlyTargetM2: number;
  targetAttainmentPct: number | null;
  nextMonthForecastM2: number;
  confidence: "high" | "medium" | "low";
  series: ForecastPoint[];
}

export interface PlantForecastSuite {
  wireStock: WireStockForecast;
  orderEtas: OrderEtaForecastRow[];
  monthlyOutput: MonthlyOutputForecast;
  plantDailyCapacityM2: number;
}

function addDaysIso(baseMs: number, days: number): string {
  return new Date(baseMs + Math.round(days) * 86_400_000).toISOString().slice(0, 10);
}

/**
 * Computes plant-wide operational forecasts:
 * 1. Wire stock runway (m on hand vs recent daily wire burn rate)
 * 2. Open order completion ETAs (queue-sequenced by due date at fleet cutting capacity)
 * 3. Monthly output run-rate & 3-month Holt exponential smoothing forecast
 */
export function computePlantForecasts(args: {
  ops: Array<{
    started_at: string | null;
    status: string | null;
    area_m2: number | null;
    hours: number | null;
    line_m: number | null;
  }>;
  wireInventory: Array<{
    category: string;
    qty_on_hand: number;
    min_level: number;
    unit: string | null;
  }>;
  openOrders: Array<{
    id: number;
    order_number: string;
    customer_name: string;
    status: string;
    due_date: string | null;
    remaining_area_m2: number;
  }>;
  targetRateM2H: number;
  monthlyTargetM2: number;
  activeMachineCount?: number;
  workingHoursPerDay?: number;
  nowMs?: number;
}): PlantForecastSuite {
  const completed = args.ops.filter((o) => o.status === "completed" && o.started_at);
  const timestamps = completed
    .map((o) => Date.parse(o.started_at!))
    .filter((ms) => Number.isFinite(ms));

  const nowMs = args.nowMs ?? (timestamps.length > 0 ? Math.max(...timestamps) : Date.now());
  const dayMs = 86_400_000;

  // 1. Wire Stock Runway
  const wireItems = args.wireInventory.filter(
    (i) => i.category.toLowerCase().includes("wire") || (i.unit ?? "").toLowerCase() === "m"
  );
  const totalWireStockM = wireItems.reduce((a, i) => a + Math.max(0, i.qty_on_hand), 0);
  const minLevelM = wireItems.reduce((a, i) => a + Math.max(0, i.min_level), 0);

  const recent30Start = nowMs - 30 * dayMs;
  const recentOps = completed.filter((o) => Date.parse(o.started_at!) >= recent30Start);
  const burnOps = recentOps.length >= 3 ? recentOps : completed;
  const burnTimestamps = burnOps
    .map((o) => Date.parse(o.started_at!))
    .filter((ms) => Number.isFinite(ms));
  const spanDays =
    burnTimestamps.length >= 2
      ? Math.max(1, (Math.max(...burnTimestamps) - Math.min(...burnTimestamps)) / dayMs)
      : Math.max(1, burnOps.length);
  const totalWireUsed = burnOps.reduce((a, o) => a + Math.max(0, o.line_m ?? 0), 0);
  const dailyWireBurnM = totalWireUsed > 0 ? totalWireUsed / spanDays : null;

  const daysUntilStockout =
    dailyWireBurnM && dailyWireBurnM > 0 && totalWireStockM > 0
      ? Math.round((totalWireStockM / dailyWireBurnM) * 10) / 10
      : null;
  const daysUntilReorder =
    dailyWireBurnM && dailyWireBurnM > 0
      ? Math.max(0, Math.round(((totalWireStockM - minLevelM) / dailyWireBurnM) * 10) / 10)
      : null;

  let wireStatus: WireStockForecast["status"] = "no_data";
  if (wireItems.length === 0) {
    wireStatus = "no_data";
  } else if (dailyWireBurnM && dailyWireBurnM > 0) {
    if (totalWireStockM <= minLevelM || (daysUntilStockout ?? 999) <= 7) {
      wireStatus = "critical";
    } else if ((daysUntilReorder ?? 999) <= 14 || (daysUntilStockout ?? 999) <= 21) {
      wireStatus = "warning";
    } else {
      wireStatus = "healthy";
    }
  } else if (totalWireStockM > 0) {
    wireStatus = totalWireStockM <= minLevelM ? "critical" : "healthy";
  }

  const wireStock: WireStockForecast = {
    totalWireStockM: Math.round(totalWireStockM * 10) / 10,
    minLevelM: Math.round(minLevelM * 10) / 10,
    dailyWireBurnM: dailyWireBurnM !== null ? Math.round(dailyWireBurnM * 10) / 10 : null,
    daysUntilStockout,
    daysUntilReorder,
    projectedStockoutDate:
      daysUntilStockout !== null ? addDaysIso(nowMs, daysUntilStockout) : null,
    projectedReorderDate:
      daysUntilReorder !== null ? addDaysIso(nowMs, daysUntilReorder) : null,
    status: wireStatus,
  };

  // 2. Plant Daily Capacity & Open Order Completion ETAs
  const totalArea = burnOps.reduce((a, o) => a + (o.area_m2 ?? 0), 0);
  const totalHours = burnOps.reduce((a, o) => a + (o.hours ?? 0), 0);
  const effectiveRateM2H =
    totalHours > 0 ? totalArea / totalHours : Math.max(1, args.targetRateM2H);
  const machines = Math.max(1, args.activeMachineCount ?? 1);
  const workH = Math.max(6, args.workingHoursPerDay ?? 16);
  const plantDailyCapacityM2 = Math.round(effectiveRateM2H * workH * machines * 10) / 10;

  const sortedOrders = [...args.openOrders]
    .filter((o) => o.remaining_area_m2 > 0)
    .sort((a, b) => (a.due_date ?? "9999-12-31").localeCompare(b.due_date ?? "9999-12-31"));

  let cumulativeDays = 0;
  const orderEtas: OrderEtaForecastRow[] = sortedOrders.map((ord) => {
    const estHours = ord.remaining_area_m2 / Math.max(1, effectiveRateM2H);
    const estDays = Math.max(0.25, ord.remaining_area_m2 / Math.max(1, plantDailyCapacityM2));
    cumulativeDays += estDays;
    const predictedCompletionDate = addDaysIso(nowMs, Math.ceil(cumulativeDays));

    let varianceDays: number | null = null;
    let risk: OrderEtaForecastRow["risk"] = "no_due_date";
    if (ord.due_date) {
      const dueMs = Date.parse(ord.due_date);
      const predMs = Date.parse(predictedCompletionDate);
      if (Number.isFinite(dueMs) && Number.isFinite(predMs)) {
        varianceDays = Math.round((predMs - dueMs) / dayMs);
        if (varianceDays > 0) risk = "late";
        else if (varianceDays >= -2) risk = "at_risk";
        else risk = "on_track";
      }
    }

    return {
      orderId: ord.id,
      orderNumber: ord.order_number,
      customerName: ord.customer_name,
      status: ord.status,
      dueDate: ord.due_date,
      remainingAreaM2: Math.round(ord.remaining_area_m2 * 10) / 10,
      estimatedCutHours: Math.round(estHours * 10) / 10,
      predictedCompletionDate,
      varianceDays,
      risk,
    };
  });

  // 3. Monthly Output Forecast (Month-to-date run-rate + 3-month Holt smoothing)
  const monthlyTotals = new Map<string, number>();
  for (const o of completed) {
    const ym = o.started_at!.slice(0, 7);
    monthlyTotals.set(ym, (monthlyTotals.get(ym) ?? 0) + (o.area_m2 ?? 0));
  }
  const nowDate = new Date(nowMs);
  const currentMonthKey = nowDate.toISOString().slice(0, 7);
  const dayOfMonth = Math.max(1, nowDate.getUTCDate());
  const daysInMonth = new Date(
    Date.UTC(nowDate.getUTCFullYear(), nowDate.getUTCMonth() + 1, 0)
  ).getUTCDate();

  const actualMtdM2 = Math.round((monthlyTotals.get(currentMonthKey) ?? 0) * 10) / 10;
  const projectedMonthEndM2 =
    actualMtdM2 > 0
      ? Math.round(((actualMtdM2 / dayOfMonth) * daysInMonth) * 10) / 10
      : Math.round(plantDailyCapacityM2 * 24 * 10) / 10;

  const sortedMonths = Array.from(monthlyTotals.keys()).sort();
  const holtInput = sortedMonths.map((ym) => ({
    period: ym,
    value: ym === currentMonthKey ? projectedMonthEndM2 : Math.round((monthlyTotals.get(ym) ?? 0) * 10) / 10,
  }));
  const holt = forecastExponentialSmoothing(holtInput, 3);

  // Label future months cleanly (+1 -> YYYY-MM)
  const lastYm = sortedMonths[sortedMonths.length - 1] ?? currentMonthKey;
  const [baseY, baseM] = lastYm.split("-").map(Number);
  const labeledSeries: ForecastPoint[] = holt.points.map((pt) => {
    if (pt.period.startsWith("+")) {
      const offset = Number(pt.period.slice(1));
      const d = new Date(Date.UTC(baseY, (baseM - 1) + offset, 1));
      return { ...pt, period: d.toISOString().slice(0, 7) };
    }
    return pt;
  });

  const targetAttainmentPct =
    args.monthlyTargetM2 > 0
      ? Math.round((projectedMonthEndM2 / args.monthlyTargetM2) * 1000) / 10
      : null;

  return {
    wireStock,
    orderEtas,
    monthlyOutput: {
      currentMonthKey,
      actualMtdM2,
      projectedMonthEndM2,
      monthlyTargetM2: args.monthlyTargetM2,
      targetAttainmentPct,
      nextMonthForecastM2: holt.nextPeriodForecast,
      confidence: holt.confidence,
      series: labeledSeries,
    },
    plantDailyCapacityM2,
  };
}
