export interface PmTaskInput {
  id: number;
  code: string;
  machine_code: string;
  title: string;
  trigger_type: string;
  interval_value: number;
  last_completed_at: string | null;
  last_completed_hours: number;
  last_completed_area_m2: number;
  created_at: string;
  status: string;
}

export interface MachineCumulativeUsage {
  totalHours: number;
  totalAreaM2: number;
}

export interface EvaluatedPmTask extends PmTaskInput {
  elapsedValue: number;
  remainingValue: number;
  progressPct: number;
  unitLabel: string;
  dueState: "ok" | "due_soon" | "overdue";
}

/**
 * Evaluates Preventive Maintenance (PM) schedules against live machine runtime hours,
 * sawn area (m²), or elapsed calendar days since last completion (or creation).
 */
export function evaluatePmTask(
  task: PmTaskInput,
  usage: MachineCumulativeUsage,
  nowMs: number = Date.now()
): EvaluatedPmTask {
  const interval = Math.max(1, Number(task.interval_value || 1));
  let elapsedValue = 0;
  let unitLabel = "h";

  if (task.trigger_type === "area_m2") {
    unitLabel = "m²";
    elapsedValue = Math.max(
      0,
      usage.totalAreaM2 - (task.last_completed_area_m2 ?? 0)
    );
  } else if (task.trigger_type === "calendar_days") {
    unitLabel = "days";
    const refIso = task.last_completed_at ?? task.created_at;
    const refMs = Date.parse(refIso);
    elapsedValue = Number.isFinite(refMs)
      ? Math.max(0, (nowMs - refMs) / (86400 * 1000))
      : 0;
  } else {
    unitLabel = "h";
    elapsedValue = Math.max(
      0,
      usage.totalHours - (task.last_completed_hours ?? 0)
    );
  }

  const progressPct = (elapsedValue / interval) * 100;
  const remainingValue = Math.max(0, interval - elapsedValue);

  let dueState: "ok" | "due_soon" | "overdue" = "ok";
  if (progressPct >= 100) {
    dueState = "overdue";
  } else if (progressPct >= 85) {
    dueState = "due_soon";
  }

  return {
    ...task,
    elapsedValue,
    remainingValue,
    progressPct,
    unitLabel,
    dueState,
  };
}
