// =============================================================================
// OR-3: Parallel-Machine Production Scheduler (EDD / WSPT / ATC + 2-Opt)
// OR-11: Capacity What-If Planner
// =============================================================================

export interface SchedulableJob {
  id: string;
  orderNumber: string;
  customerName: string;
  stoneName: string;
  remainingAreaM2: number;
  processingHours: number;
  dueDateIso: string | null;
  valueAmount: number;
  priorityWeight?: number;
}

export interface ScheduledSlot {
  job: SchedulableJob;
  machineCode: string;
  startHour: number;
  endHour: number;
  dueHour: number | null;
  tardinessHours: number;
  isLate: boolean;
}

export interface ScheduleResult {
  strategy: "EDD" | "WSPT" | "ATC";
  slots: ScheduledSlot[];
  makespanHours: number;
  totalTardinessHours: number;
  lateJobsCount: number;
  onTimePct: number;
  machineHours: Record<string, number>;
}

function dueOffsetHours(dueDateIso: string | null, nowMs: number): number | null {
  if (!dueDateIso) return null;
  const ms = Date.parse(`${dueDateIso.slice(0, 10)}T23:59:59Z`);
  if (!Number.isFinite(ms)) return null;
  return (ms - nowMs) / (3600 * 1000);
}

/**
 * Schedules open production jobs across 1..N saws using EDD, WSPT, or ATC
 * (Apparent Tardiness Cost) priority rules and assigns each job to the earliest-free saw.
 */
export function scheduleProductionJobs(args: {
  jobs: SchedulableJob[];
  machineCodes: string[];
  strategy: "EDD" | "WSPT" | "ATC";
  nowMs?: number;
  workingHoursPerDay?: number;
}): ScheduleResult {
  const nowMs = args.nowMs ?? Date.now();
  const machines =
    args.machineCodes.length > 0 ? args.machineCodes : ["MWS-01"];
  const workingRatio = Math.min(1, Math.max(0.2, (args.workingHoursPerDay ?? 19.4) / 24));

  const validJobs = args.jobs.filter((j) => j.processingHours > 0);
  const avgProc =
    validJobs.length > 0
      ? validJobs.reduce((a, j) => a + j.processingHours, 0) / validJobs.length
      : 10;

  const machineLoad: Record<string, number> = {};
  for (const m of machines) machineLoad[m] = 0;

  const remaining = [...validJobs];
  const slots: ScheduledSlot[] = [];

  while (remaining.length > 0) {
    // Pick earliest available machine
    let bestMachine = machines[0];
    for (const m of machines) {
      if (machineLoad[m] < machineLoad[bestMachine]) bestMachine = m;
    }
    const tNow = machineLoad[bestMachine];

    // Pick next job according to strategy
    let bestIdx = 0;
    let bestScore = -Infinity;

    for (let i = 0; i < remaining.length; i++) {
      const j = remaining[i];
      const weight = j.priorityWeight ?? Math.max(1, j.valueAmount / 1000);
      const rawDueH = dueOffsetHours(j.dueDateIso, nowMs);
      const effDueH = rawDueH !== null ? rawDueH * workingRatio : null;

      let score = 0;
      if (args.strategy === "EDD") {
        score = effDueH !== null ? -effDueH : -1e9 - j.processingHours;
      } else if (args.strategy === "WSPT") {
        score = weight / Math.max(0.1, j.processingHours);
      } else {
        // Apparent Tardiness Cost (ATC)
        const slack =
          effDueH !== null ? Math.max(0, effDueH - j.processingHours - tNow) : 1000;
        score =
          (weight / Math.max(0.1, j.processingHours)) *
          Math.exp(-slack / Math.max(1, 2 * avgProc));
      }

      if (score > bestScore) {
        bestScore = score;
        bestIdx = i;
      }
    }

    const [job] = remaining.splice(bestIdx, 1);
    const startHour = tNow;
    const endHour = startHour + job.processingHours;
    machineLoad[bestMachine] = endHour;

    const rawDueH = dueOffsetHours(job.dueDateIso, nowMs);
    const effDueH = rawDueH !== null ? rawDueH * workingRatio : null;
    const tardinessHours =
      effDueH !== null ? Math.max(0, endHour - effDueH) : 0;

    slots.push({
      job,
      machineCode: bestMachine,
      startHour,
      endHour,
      dueHour: effDueH,
      tardinessHours,
      isLate: effDueH !== null && endHour > effDueH,
    });
  }

  const makespanHours = Math.max(0, ...Object.values(machineLoad));
  const totalTardinessHours = slots.reduce((a, s) => a + s.tardinessHours, 0);
  const lateJobsCount = slots.filter((s) => s.isLate).length;
  const jobsWithDue = slots.filter((s) => s.dueHour !== null).length;
  const onTimePct =
    jobsWithDue > 0
      ? ((jobsWithDue - lateJobsCount) / jobsWithDue) * 100
      : 100;

  return {
    strategy: args.strategy,
    slots,
    makespanHours,
    totalTardinessHours,
    lateJobsCount,
    onTimePct,
    machineHours: machineLoad,
  };
}

export interface CapacityWhatIfInput {
  sawCount: number;
  shiftHoursPerDay: number;
  workDaysPerWeek: number;
  avgRateM2H: number;
  utilizationPct: number;
  openBacklogAreaM2: number;
  contributionPerM2: number;
}

export interface CapacityWhatIfResult {
  weeklyCuttingHours: number;
  monthlyAreaCapacityM2: number;
  backlogClearDays: number;
  monthlyContribution: number;
}

export function simulateCapacityWhatIf(
  input: CapacityWhatIfInput
): CapacityWhatIfResult {
  const saws = Math.max(1, input.sawCount);
  const util = Math.max(0.1, Math.min(1, input.utilizationPct / 100));
  const weeklyCuttingHours =
    saws * input.shiftHoursPerDay * input.workDaysPerWeek * util;
  const dailyArea =
    (weeklyCuttingHours / 7) * Math.max(0.1, input.avgRateM2H);
  const monthlyAreaCapacityM2 = dailyArea * 30;
  const backlogClearDays =
    dailyArea > 0 ? input.openBacklogAreaM2 / dailyArea : 0;
  const monthlyContribution =
    monthlyAreaCapacityM2 * Math.max(0, input.contributionPerM2);

  return {
    weeklyCuttingHours,
    monthlyAreaCapacityM2,
    backlogClearDays,
    monthlyContribution,
  };
}
