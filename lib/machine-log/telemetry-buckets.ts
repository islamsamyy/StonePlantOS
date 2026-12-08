import { getChannelByPattern } from "./shared";

export function aggregateBucketLineVelocity(values: number[]): number {
  if (values.length === 0) return 0;
  const active = values
    .map((v) => Math.abs(v))
    .filter((v) => Number.isFinite(v) && v > 0.05);
  if (active.length === 0 || active.length * 2 < values.length) {
    return 0;
  }
  const peak = Math.max(...active);
  const steady = active.filter((v) => v >= peak * 0.8);
  const pool = steady.length > 0 ? steady : active;
  const mean = pool.reduce((a, b) => a + b, 0) / pool.length;
  return Math.round(mean * 10000) / 10000;
}

/**
 * Aggregates feed velocity samples within a 1-minute bucket without letting
 * partial stop-edge zeros pull down active cutting speed, while still returning 0
 * when the majority of the minute is stopped.
 */
export function aggregateBucketFeedVelocity(values: number[]): number {
  if (values.length === 0) return 0;
  const retracting = values.filter((v) => Number.isFinite(v) && v < -0.005);
  if (retracting.length * 2 >= values.length && retracting.length > 0) {
    const mean = retracting.reduce((a, b) => a + b, 0) / retracting.length;
    return Math.round(mean * 10000) / 10000;
  }
  const cutting = values.filter((v) => Number.isFinite(v) && v > 0.005);
  if (cutting.length * 2 >= values.length && cutting.length > 0) {
    const mean = cutting.reduce((a, b) => a + b, 0) / cutting.length;
    return Math.round(mean * 10000) / 10000;
  }
  return 0;
}

function popStdDevLocal(values: number[]): number {
  if (values.length < 2) return 0;
  const mean = values.reduce((a, b) => a + b, 0) / values.length;
  const variance =
    values.reduce((acc, v) => acc + (v - mean) * (v - mean), 0) / values.length;
  return Math.sqrt(variance);
}

/**
 * Shared 1-minute bucket aggregator used by BOTH `parseMachineLogCsv` and `/api/telemetry/live`.
 * Preserves all existing raw channel keys identically while appending high-resolution 5s wire
 * stability channels (`Dancer A1/A2 Peak`, `Dancer A1/A2 Std`, `Tension A1/A2 Dev`,
 * `Tension Imbalance`, reversal-filtered `Steady Torque Avg`, and `Torque Imbalance`).
 */
export function aggregateMinuteBucketChannels(
  rawSamples: Array<Record<string, number>>,
  plannedTensionN?: number | null
): Record<string, number> {
  if (!rawSamples || rawSamples.length === 0) return {};

  const targetTension =
    typeof plannedTensionN === "number" && plannedTensionN > 20
      ? plannedTensionN
      : 180;

  const sums: Record<string, number> = {};
  const counts: Record<string, number> = {};
  const peakTorques: Record<string, number> = {};
  const maxTemps: Record<string, number> = {};
  const lineVelSamples: Record<string, number[]> = {};
  const feedVelSamples: Record<string, number[]> = {};

  for (const sample of rawSamples) {
    for (const [k, v] of Object.entries(sample)) {
      if (typeof v !== "number" || !Number.isFinite(v)) continue;
      sums[k] = (sums[k] ?? 0) + v;
      counts[k] = (counts[k] ?? 0) + 1;
      if (/torque/i.test(k)) {
        const prevPeak = peakTorques[k];
        if (prevPeak === undefined || Math.abs(v) > Math.abs(prevPeak)) {
          peakTorques[k] = v;
        }
      } else if (/temp/i.test(k)) {
        const prevMax = maxTemps[k];
        if (prevMax === undefined || v > prevMax) {
          maxTemps[k] = v;
        }
      } else if (/^line (?:actual )?vel/i.test(k)) {
        (lineVelSamples[k] ??= []).push(v);
      } else if (/^feed (?:actual )?vel/i.test(k)) {
        (feedVelSamples[k] ??= []).push(v);
      }
    }
  }

  const aggChannels: Record<string, number> = {};
  for (const [k, sum] of Object.entries(sums)) {
    const cnt = counts[k] || 1;
    if (/torque/i.test(k) && peakTorques[k] !== undefined) {
      aggChannels[k] = Math.round(peakTorques[k] * 10000) / 10000;
    } else if (/temp/i.test(k) && maxTemps[k] !== undefined) {
      aggChannels[k] = Math.round(maxTemps[k] * 10000) / 10000;
    } else if (/^line (?:actual )?vel/i.test(k) && lineVelSamples[k] !== undefined) {
      aggChannels[k] = aggregateBucketLineVelocity(lineVelSamples[k]);
    } else if (/^feed (?:actual )?vel/i.test(k) && feedVelSamples[k] !== undefined) {
      aggChannels[k] = aggregateBucketFeedVelocity(feedVelSamples[k]);
    } else {
      aggChannels[k] = Math.round((sum / cnt) * 10000) / 10000;
    }
  }

  // Derive high-resolution 5s wire stability channels from active cutting samples
  const activeSamples = rawSamples.filter((s) => {
    const fv = getChannelByPattern(s, /^feed (?:actual )?vel/i);
    const lv = getChannelByPattern(s, /^line (?:actual )?vel/i);
    return (!fv.found || fv.value > 0.005) && (!lv.found || Math.abs(lv.value) > 0.05);
  });
  const pool = activeSamples.length > 0 ? activeSamples : rawSamples;

  const dancerA1: number[] = [];
  const dancerA2: number[] = [];
  const tensionA1Devs: number[] = [];
  const tensionA2Devs: number[] = [];
  const tensionImbs: number[] = [];
  const activeLineMags: number[] = [];

  for (const s of pool) {
    const d1 = getChannelByPattern(s, /^dancer a1$/i);
    const d2 = getChannelByPattern(s, /^dancer a2$/i);
    if (d1.found) dancerA1.push(d1.value);
    if (d2.found) dancerA2.push(d2.value);

    const t1 = getChannelByPattern(s, /^tension a1$/i);
    const t2 = getChannelByPattern(s, /^tension a2$/i);
    if (t1.found && t1.value > 0) tensionA1Devs.push(Math.abs(t1.value - targetTension));
    if (t2.found && t2.value > 0) tensionA2Devs.push(Math.abs(t2.value - targetTension));
    if (t1.found && t2.found && t1.value > 0 && t2.value > 0) {
      tensionImbs.push(Math.abs(t1.value - t2.value));
    }

    const lv = getChannelByPattern(s, /^line (?:actual )?vel/i);
    if (lv.found && Math.abs(lv.value) > 1.0) {
      activeLineMags.push(Math.abs(lv.value));
    }
  }

  const r4 = (v: number) => Math.round(v * 10000) / 10000;
  if (dancerA1.length > 0) {
    aggChannels["Dancer A1 Peak"] = r4(Math.max(...dancerA1.map((v) => Math.abs(v))));
    aggChannels["Dancer A1 Std"] = r4(popStdDevLocal(dancerA1));
  }
  if (dancerA2.length > 0) {
    aggChannels["Dancer A2 Peak"] = r4(Math.max(...dancerA2.map((v) => Math.abs(v))));
    aggChannels["Dancer A2 Std"] = r4(popStdDevLocal(dancerA2));
  }
  if (tensionA1Devs.length > 0) {
    aggChannels["Tension A1 Dev"] = r4(Math.max(...tensionA1Devs));
  }
  if (tensionA2Devs.length > 0) {
    aggChannels["Tension A2 Dev"] = r4(Math.max(...tensionA2Devs));
  }
  if (tensionImbs.length > 0) {
    aggChannels["Tension Imbalance"] = r4(Math.max(...tensionImbs));
  }

  // Reversal-filtered steady-state cutting torque & inter-motor spread:
  // Exclude both zero-crossing reversals AND immediate post-reversal acceleration surges
  // (|lv(t) - lv(t-1)| > 1.5 m/s or sign flip vs previous sample).
  if (activeLineMags.length > 0) {
    const sortedLv = [...activeLineMags].sort((a, b) => a - b);
    const p90Lv = sortedLv[Math.floor((sortedLv.length - 1) * 0.9)];
    const steadyLvFloor = p90Lv * 0.85;
    const steadyTorqueMeans: number[] = [];
    const steadyTorqueSpreads: number[] = [];

    for (let i = 0; i < rawSamples.length; i++) {
      const s = rawSamples[i];
      const fv = getChannelByPattern(s, /^feed (?:actual )?vel/i);
      const lv = getChannelByPattern(s, /^line (?:actual )?vel/i);
      if (fv.found && fv.value <= 0.005) continue;
      if (!lv.found || Math.abs(lv.value) < steadyLvFloor) continue;

      const prevLv =
        i > 0
          ? getChannelByPattern(rawSamples[i - 1], /^line (?:actual )?vel/i)
          : { found: false, value: 0 };

      const prevIsTransition =
        prevLv.found &&
        (Math.abs(prevLv.value) <= 1.0 ||
          Math.sign(prevLv.value) !== Math.sign(lv.value) ||
          Math.abs(lv.value - prevLv.value) > 1.5);

      if (prevIsTransition) continue;

      const mainMags: number[] = [];
      for (const [k, v] of Object.entries(s)) {
        if (/^main[1-4]\s*torque/i.test(k) && Number.isFinite(v) && Math.abs(v) > 0.01) {
          mainMags.push(Math.abs(v));
        }
      }
      if (mainMags.length > 0) {
        steadyTorqueMeans.push(mainMags.reduce((a, b) => a + b, 0) / mainMags.length);
        if (mainMags.length >= 2) {
          steadyTorqueSpreads.push(Math.max(...mainMags) - Math.min(...mainMags));
        }
      }
    }

    if (steadyTorqueMeans.length > 0) {
      aggChannels["Steady Torque Avg"] = r4(
        steadyTorqueMeans.reduce((a, b) => a + b, 0) / steadyTorqueMeans.length
      );
    }
    if (steadyTorqueSpreads.length > 0) {
      aggChannels["Torque Imbalance"] = r4(Math.max(...steadyTorqueSpreads));
    }
  }

  return aggChannels;
}

/**
 * Computes the steady-state active wire line speed (m/s) across a step's active cutting points,
 * excluding stopped (0) readings, brief reversal zero-crossings, and legacy signed-cancellation buckets.
 */
