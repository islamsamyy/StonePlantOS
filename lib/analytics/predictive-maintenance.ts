import type { MotorPeakStat } from "../advanced-kpis";

export interface TelemetrySummaryTrendInput {
  operation_id: number;
  machine_code: string | null;
  started_at: string | null;
  motor_peaks: MotorPeakStat[] | null;
}

export interface MotorHealthPoint {
  opId: number;
  date: string;
  tempC: number | null;
  torquePct: number | null;
}

export type PredictiveRisk = "overdue" | "urgent" | "watch" | "healthy" | "insufficient";

export interface MotorPredictiveForecast {
  motor: string;
  machineCode: string;
  sampleCount: number;
  latestTempC: number | null;
  peakTempC: number | null;
  tempSlopeCPerDay: number | null;
  daysToTempLimit: number | null;
  latestTorquePct: number | null;
  peakTorquePct: number | null;
  torqueSlopePctPerDay: number | null;
  daysToTorqueLimit: number | null;
  daysToService: number | null;
  drivingFactor: "temperature" | "torque" | "stable" | "insufficient";
  risk: PredictiveRisk;
  points: MotorHealthPoint[];
}

export interface PredictiveMaintenanceSummary {
  motors: MotorPredictiveForecast[];
  soonestServiceDays: number | null;
  soonestMotor: string | null;
  urgentCount: number;
  watchCount: number;
  healthyCount: number;
}

/**
 * Simple OLS linear regression slope (dy / dx) in units per day.
 */
function linearSlopePerDay(pairs: Array<{ dayOffset: number; value: number }>): number | null {
  const n = pairs.length;
  if (n < 2) return null;
  let sumX = 0;
  let sumY = 0;
  for (const p of pairs) {
    sumX += p.dayOffset;
    sumY += p.value;
  }
  const meanX = sumX / n;
  const meanY = sumY / n;
  let num = 0;
  let den = 0;
  for (const p of pairs) {
    const dx = p.dayOffset - meanX;
    num += dx * (p.value - meanY);
    den += dx * dx;
  }
  if (den < 1e-6) return null;
  return num / den;
}

export const DEFAULT_NOMINAL_MOTOR_TORQUE_NM = 450;

/**
 * Normalizes raw motor torque readings to % of nominal torque.
 * Telemetry motor_peaks may store raw N·m (e.g. 311.7 N·m) in `maxTorquePct`.
 * Values > 100 are treated as N·m and converted using `nominalTorqueNm`.
 */
export function normalizeTorqueToPct(
  raw: number | null | undefined,
  nominalTorqueNm = DEFAULT_NOMINAL_MOTOR_TORQUE_NM
): number | null {
  if (raw === null || raw === undefined || !Number.isFinite(raw)) return null;
  const abs = Math.abs(raw);
  if (abs > 100 && nominalTorqueNm > 0) {
    return Math.round((abs / nominalTorqueNm) * 1000) / 10;
  }
  return raw;
}

/**
 * Computes predictive maintenance Days-to-Service per motor from chronological
 * `operation_telemetry_summary.motor_peaks` against warn/critical thresholds.
 */
export function computePredictiveMaintenance(args: {
  summaries: TelemetrySummaryTrendInput[];
  tempWarnC?: number;
  tempCritC?: number;
  torqueWarnPct?: number;
  torqueCritPct?: number;
  nominalTorqueNm?: number;
  hasLiveTelemetry?: boolean;
}): PredictiveMaintenanceSummary {
  const tempWarn = args.tempWarnC ?? 70;
  const tempCrit = args.tempCritC ?? 85;
  const torqueWarn = args.torqueWarnPct ?? 80;
  const torqueCrit = args.torqueCritPct ?? 95;
  const nominalTorqueNm = args.nominalTorqueNm ?? DEFAULT_NOMINAL_MOTOR_TORQUE_NM;
  const hasLiveTelemetry = args.hasLiveTelemetry ?? true;

  // Group chronologically by (machineCode, motor)
  const sorted = [...args.summaries]
    .filter((s) => s.started_at && Array.isArray(s.motor_peaks) && s.motor_peaks.length > 0)
    .sort((a, b) => Date.parse(a.started_at!) - Date.parse(b.started_at!));

  const seriesMap = new Map<
    string,
    {
      motor: string;
      machineCode: string;
      entries: Array<{ ms: number; opId: number; date: string; tempC: number | null; torquePct: number | null }>;
    }
  >();

  for (const row of sorted) {
    const ms = Date.parse(row.started_at!);
    if (!Number.isFinite(ms)) continue;
    const machineCode = row.machine_code || "MWS-01";
    const dateStr = row.started_at!.slice(0, 10);

    for (const peak of row.motor_peaks ?? []) {
      if (peak.maxTempC === null && peak.maxTorquePct === null) continue;
      const key = `${machineCode}::${peak.motor}`;
      const bucket = seriesMap.get(key) ?? {
        motor: peak.motor,
        machineCode,
        entries: [],
      };
      bucket.entries.push({
        ms,
        opId: row.operation_id,
        date: dateStr,
        tempC: peak.maxTempC,
        torquePct: normalizeTorqueToPct(peak.maxTorquePct, nominalTorqueNm),
      });
      seriesMap.set(key, bucket);
    }
  }

  const dayMs = 86_400_000;
  const motors: MotorPredictiveForecast[] = [];

  for (const { motor, machineCode, entries } of seriesMap.values()) {
    const t0 = entries[0]?.ms ?? 0;
    const tempPairs: Array<{ dayOffset: number; value: number }> = [];
    const torquePairs: Array<{ dayOffset: number; value: number }> = [];

    for (const e of entries) {
      const dayOffset = (e.ms - t0) / dayMs;
      if (e.tempC !== null && Number.isFinite(e.tempC)) {
        tempPairs.push({ dayOffset, value: e.tempC });
      }
      if (e.torquePct !== null && Number.isFinite(e.torquePct)) {
        torquePairs.push({ dayOffset, value: e.torquePct });
      }
    }

    const latestTempC = tempPairs.length > 0 ? tempPairs[tempPairs.length - 1].value : null;
    const peakTempC = tempPairs.length > 0 ? Math.max(...tempPairs.map((p) => p.value)) : null;
    const tempSlope = linearSlopePerDay(tempPairs);

    const latestTorquePct =
      torquePairs.length > 0 ? torquePairs[torquePairs.length - 1].value : null;
    const peakTorquePct =
      torquePairs.length > 0 ? Math.max(...torquePairs.map((p) => p.value)) : null;
    const torqueSlope = linearSlopePerDay(torquePairs);

    let daysToTempLimit: number | null = null;
    if (latestTempC !== null) {
      if (latestTempC >= tempCrit) {
        daysToTempLimit = 0;
      } else if (tempSlope !== null && tempSlope > 0.02) {
        daysToTempLimit = Math.min(365, Math.max(1, Math.round((tempCrit - latestTempC) / tempSlope)));
      }
    }

    let daysToTorqueLimit: number | null = null;
    if (latestTorquePct !== null) {
      if (latestTorquePct >= torqueCrit) {
        daysToTorqueLimit = 0;
      } else if (torqueSlope !== null && torqueSlope > 0.05) {
        daysToTorqueLimit = Math.min(
          365,
          Math.max(1, Math.round((torqueCrit - latestTorquePct) / torqueSlope))
        );
      }
    }

    let daysToService: number | null = null;
    let drivingFactor: MotorPredictiveForecast["drivingFactor"] = "stable";

    if (entries.length < 2 && latestTempC !== null && latestTempC < tempWarn && (latestTorquePct ?? 0) < torqueWarn) {
      drivingFactor = "insufficient";
    } else if (daysToTempLimit !== null && daysToTorqueLimit !== null) {
      if (daysToTempLimit <= daysToTorqueLimit) {
        daysToService = daysToTempLimit;
        drivingFactor = "temperature";
      } else {
        daysToService = daysToTorqueLimit;
        drivingFactor = "torque";
      }
    } else if (daysToTempLimit !== null) {
      daysToService = daysToTempLimit;
      drivingFactor = "temperature";
    } else if (daysToTorqueLimit !== null) {
      daysToService = daysToTorqueLimit;
      drivingFactor = "torque";
    }

    let risk: PredictiveRisk = "healthy";
    const overCrit =
      (latestTempC !== null && latestTempC >= tempCrit) ||
      (latestTorquePct !== null && latestTorquePct >= torqueCrit);
    const overWarn =
      (latestTempC !== null && latestTempC >= tempWarn) ||
      (latestTorquePct !== null && latestTorquePct >= torqueWarn);

    if ((overCrit || daysToService === 0) && hasLiveTelemetry) {
      risk = "overdue";
    } else if ((daysToService !== null && daysToService <= 14) || overWarn || overCrit) {
      risk = "urgent";
    } else if (daysToService !== null && daysToService <= 45) {
      risk = "watch";
    } else if (entries.length < 2) {
      risk = "insufficient";
    }

    motors.push({
      motor,
      machineCode,
      sampleCount: entries.length,
      latestTempC: latestTempC !== null ? Math.round(latestTempC * 10) / 10 : null,
      peakTempC: peakTempC !== null ? Math.round(peakTempC * 10) / 10 : null,
      tempSlopeCPerDay: tempSlope !== null ? Math.round(tempSlope * 100) / 100 : null,
      daysToTempLimit,
      latestTorquePct: latestTorquePct !== null ? Math.round(latestTorquePct * 10) / 10 : null,
      peakTorquePct: peakTorquePct !== null ? Math.round(peakTorquePct * 10) / 10 : null,
      torqueSlopePctPerDay: torqueSlope !== null ? Math.round(torqueSlope * 100) / 100 : null,
      daysToTorqueLimit,
      daysToService,
      drivingFactor,
      risk,
      points: entries.slice(-15).map((e) => ({
        opId: e.opId,
        date: e.date,
        tempC: e.tempC !== null ? Math.round(e.tempC * 10) / 10 : null,
        torquePct: e.torquePct !== null ? Math.round(e.torquePct * 10) / 10 : null,
      })),
    });
  }

  const riskOrder: Record<PredictiveRisk, number> = {
    overdue: 0,
    urgent: 1,
    watch: 2,
    healthy: 3,
    insufficient: 4,
  };
  motors.sort((a, b) => {
    const rDiff = riskOrder[a.risk] - riskOrder[b.risk];
    if (rDiff !== 0) return rDiff;
    return (a.daysToService ?? 9999) - (b.daysToService ?? 9999);
  });

  const withDays = motors.filter((m) => m.daysToService !== null);
  const soonest = withDays.length > 0 ? withDays[0] : null;

  return {
    motors,
    soonestServiceDays: soonest?.daysToService ?? null,
    soonestMotor: soonest ? `${soonest.machineCode} · ${soonest.motor}` : null,
    urgentCount: motors.filter((m) => m.risk === "overdue" || m.risk === "urgent").length,
    watchCount: motors.filter((m) => m.risk === "watch").length,
    healthyCount: motors.filter((m) => m.risk === "healthy").length,
  };
}
