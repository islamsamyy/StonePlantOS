export type RagStatus = "green" | "amber" | "red" | "neutral";

export interface TargetEvaluation {
  status: RagStatus;
  attainmentPct: number | null;
  deltaFromTarget: number | null;
  labelEn: string;
  labelAr: string;
}

/**
 * Evaluates a KPI value against a configured target using a Green/Amber/Red band.
 * - direction = "higher": value >= target => green; >= target * (1 - amberBand) => amber; else red
 * - direction = "lower": value <= target => green; <= target * (1 + amberBand) => amber; else red
 */
export function evaluateKpiTarget(
  value: number | null | undefined,
  target: number | null | undefined,
  direction: "higher" | "lower",
  amberBand = 0.12
): TargetEvaluation {
  if (
    value === null ||
    value === undefined ||
    !Number.isFinite(value) ||
    target === null ||
    target === undefined ||
    !Number.isFinite(target) ||
    target <= 0
  ) {
    return {
      status: "neutral",
      attainmentPct: null,
      deltaFromTarget: null,
      labelEn: "No Target",
      labelAr: "لا يوجد هدف",
    };
  }

  const delta = value - target;

  if (direction === "higher") {
    const attainmentPct = (value / target) * 100;
    if (value >= target) {
      return {
        status: "green",
        attainmentPct,
        deltaFromTarget: delta,
        labelEn: "On Target",
        labelAr: "مطابق للهدف",
      };
    }
    if (value >= target * (1 - amberBand)) {
      return {
        status: "amber",
        attainmentPct,
        deltaFromTarget: delta,
        labelEn: "Watch",
        labelAr: "قريب من الهدف",
      };
    }
    return {
      status: "red",
      attainmentPct,
      deltaFromTarget: delta,
      labelEn: "Below Target",
      labelAr: "أقل من الهدف",
    };
  }

  // lower is better
  const attainmentPct = value > 0 ? (target / value) * 100 : 100;
  if (value <= target) {
    return {
      status: "green",
      attainmentPct,
      deltaFromTarget: delta,
      labelEn: "Within Limit",
      labelAr: "ضمن الحد",
    };
  }
  if (value <= target * (1 + amberBand)) {
    return {
      status: "amber",
      attainmentPct,
      deltaFromTarget: delta,
      labelEn: "Near Limit",
      labelAr: "قريب من الحد",
    };
  }
  return {
    status: "red",
    attainmentPct,
    deltaFromTarget: delta,
    labelEn: "Over Limit",
    labelAr: "متجاوز للحد",
  };
}

export function ragBadgeClasses(status: RagStatus): string {
  switch (status) {
    case "green":
      return "bg-tertiary/15 text-tertiary border border-tertiary/30";
    case "amber":
      return "bg-warning-container text-warning border border-warning/35";
    case "red":
      return "bg-error/15 text-error border border-error/35";
    default:
      return "bg-surface-container-high text-outline border border-outline-variant/50";
  }
}

export function ragPrintBadgeClasses(status: RagStatus): string {
  switch (status) {
    case "green":
      return "bg-emerald-50 text-emerald-800 border border-emerald-300";
    case "amber":
      return "bg-amber-50 text-amber-800 border border-amber-300";
    case "red":
      return "bg-red-50 text-red-800 border border-red-300";
    default:
      return "bg-slate-100 text-slate-600 border border-slate-300";
  }
}
