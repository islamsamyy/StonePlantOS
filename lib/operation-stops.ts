import { cleanTime } from "./clean";
import type { InOperationStopEvent } from "./machine-log";

export const IN_OP_STOP_CATEGORIES = [
  "Wire Break / Splice",
  "Spool Change",
  "Tension / Sensor Check",
  "Coolant / Water",
  "Coolant Inserts",
  "Reinforcement",
  "Power / Electrical",
  "Operator Inspection",
  "Machine Adjustment",
  "End of Cut Idle",
  "Unclassified",
] as const;

export interface PersistedOperationStop {
  id?: number;
  operation_id: number;
  stop_no: number;
  stopped_at: string; // HH:MM:SS
  resumed_at: string; // HH:MM:SS
  duration_min: number;
  feed_pos_mm: number | null;
  category: string;
  reason: string | null;
  source: "telemetry" | "manual";
}

/**
 * Computes duration in minutes between `stoppedAt` and `resumedAt` (`HH:MM` or `HH:MM:SS`),
 * handling overnight wrap past midnight.
 */
export function computeStopDurationMinutes(
  stoppedAt: string,
  resumedAt: string
): number | null {
  const s = cleanTime(stoppedAt);
  const r = cleanTime(resumedAt);
  if (!s || !r) return null;
  const [sh, sm, ss] = s.split(":").map(Number);
  const [rh, rm, rs] = r.split(":").map(Number);
  const startSec = sh * 3600 + sm * 60 + ss;
  let endSec = rh * 3600 + rm * 60 + rs;
  if (endSec < startSec) {
    endSec += 86400; // overnight wrap
  }
  const diffMin = (endSec - startSec) / 60;
  return Math.round(diffMin * 10) / 10;
}

/**
 * Merges persisted `operation_stops` rows from Postgres with live telemetry-detected stops.
 * Persisted rows take precedence (preserving operator category/reason and manual stops),
 * while any telemetry stops not yet saved in DB are appended cleanly.
 */
export function mergeOperationStops(
  operationId: number,
  dbStops: PersistedOperationStop[],
  telemetryStops: InOperationStopEvent[]
): PersistedOperationStop[] {
  const byStopNo = new Map<number, PersistedOperationStop>();
  for (const s of dbStops) {
    byStopNo.set(s.stop_no, {
      ...s,
      category: s.category || "Unclassified",
      source: s.source === "telemetry" ? "telemetry" : "manual",
    });
  }

  for (const ts of telemetryStops) {
    if (!byStopNo.has(ts.stop_no)) {
      byStopNo.set(ts.stop_no, {
        operation_id: operationId,
        stop_no: ts.stop_no,
        stopped_at: ts.stopped_at,
        resumed_at: ts.resumed_at,
        duration_min: ts.duration_min,
        feed_pos_mm: ts.feed_pos_mm,
        category: "Unclassified",
        reason: null,
        source: "telemetry",
      });
    }
  }

  return Array.from(byStopNo.values()).sort((a, b) => a.stop_no - b.stop_no);
}
