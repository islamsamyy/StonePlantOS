export interface QuickStopPreset {
  category: string;
  labelEn: string;
  labelAr: string;
  icon: string;
  toneClass: string;
}

export const QUICK_STOP_PRESETS: QuickStopPreset[] = [
  {
    category: "Wire Break",
    labelEn: "Wire Break",
    labelAr: "قطع سلك",
    icon: "content_cut",
    toneClass: "bg-error/10 border-error/35 text-error hover:bg-error/20",
  },
  {
    category: "Spool Change",
    labelEn: "Spool Change",
    labelAr: "تغيير بكر",
    icon: "sync",
    toneClass: "bg-indigo-500/10 border-indigo-500/35 text-indigo-400 hover:bg-indigo-500/20",
  },
  {
    category: "Wire Tension / Slip",
    labelEn: "Wire Tension",
    labelAr: "شد / انزلاق سلك",
    icon: "cable",
    toneClass: "bg-warning/10 border-warning/35 text-warning hover:bg-warning/20",
  },
  {
    category: "Coolant / Water",
    labelEn: "Coolant / Water",
    labelAr: "مياه وتبريد",
    icon: "water_drop",
    toneClass: "bg-sky-500/10 border-sky-500/35 text-sky-400 hover:bg-sky-500/20",
  },
  {
    category: "Power / Electrical",
    labelEn: "Power / Electric",
    labelAr: "كهرباء",
    icon: "bolt",
    toneClass: "bg-amber-500/10 border-amber-500/35 text-amber-400 hover:bg-amber-500/20",
  },
  {
    category: "Block / Stone Issue",
    labelEn: "Block / Stone",
    labelAr: "مشكلة بالبلوك",
    icon: "view_in_ar",
    toneClass: "bg-orange-500/10 border-orange-500/35 text-orange-400 hover:bg-orange-500/20",
  },
  {
    category: "Roller / Groove",
    labelEn: "Roller / Groove",
    labelAr: "رولر / أخاديد",
    icon: "donut_large",
    toneClass: "bg-purple-500/10 border-purple-500/35 text-purple-400 hover:bg-purple-500/20",
  },
  {
    category: "Operator Inspection",
    labelEn: "Inspection",
    labelAr: "فحص المشغل",
    icon: "visibility",
    toneClass: "bg-secondary/10 border-secondary/35 text-secondary hover:bg-secondary/20",
  },
  {
    category: "Machine Adjustment",
    labelEn: "Adjustment",
    labelAr: "ضبط الماكينة",
    icon: "tune",
    toneClass: "bg-tertiary/10 border-tertiary/35 text-tertiary hover:bg-tertiary/20",
  },
  {
    category: "Maintenance",
    labelEn: "Maintenance",
    labelAr: "صيانة",
    icon: "build",
    toneClass: "bg-rose-500/10 border-rose-500/35 text-rose-400 hover:bg-rose-500/20",
  },
];

export interface StopForLeanStats {
  operation_id: number;
  stop_no: number;
  stopped_at: string;
  resumed_at: string;
  duration_min: number;
  feed_pos_mm: number | null;
  category: string;
  reason: string | null;
  source: "telemetry" | "manual";
}

export interface StopClassificationStats {
  totalStops: number;
  unclassifiedStops: number;
  classifiedStops: number;
  totalMinutes: number;
  unclassifiedMinutes: number;
  classifiedCoveragePct: number;
  unclassifiedPct: number;
  prioritizedUnclassified: StopForLeanStats[];
}

export function isStopUnclassified(category: string | null | undefined): boolean {
  const c = (category ?? "").trim().toLowerCase();
  return !c || c === "unclassified" || c === "غير مصنف";
}

export function computeStopClassificationStats(
  stops: StopForLeanStats[]
): StopClassificationStats {
  let totalMinutes = 0;
  let unclassifiedMinutes = 0;
  const unclassifiedList: StopForLeanStats[] = [];

  for (const s of stops) {
    const dur = Math.max(0, Number(s.duration_min) || 0);
    totalMinutes += dur;
    if (isStopUnclassified(s.category)) {
      unclassifiedMinutes += dur;
      unclassifiedList.push(s);
    }
  }

  // Pareto order: longest stops first so 1-tap classification eliminates the most waste fastest
  unclassifiedList.sort((a, b) => b.duration_min - a.duration_min);

  const totalStops = stops.length;
  const unclassifiedStops = unclassifiedList.length;
  const classifiedStops = totalStops - unclassifiedStops;
  const classifiedCoveragePct =
    totalMinutes > 0
      ? Math.round(((totalMinutes - unclassifiedMinutes) / totalMinutes) * 1000) / 10
      : totalStops > 0
        ? Math.round((classifiedStops / totalStops) * 1000) / 10
        : 100;

  return {
    totalStops,
    unclassifiedStops,
    classifiedStops,
    totalMinutes: Math.round(totalMinutes * 10) / 10,
    unclassifiedMinutes: Math.round(unclassifiedMinutes * 10) / 10,
    classifiedCoveragePct,
    unclassifiedPct: Math.round((100 - classifiedCoveragePct) * 10) / 10,
    prioritizedUnclassified: unclassifiedList,
  };
}

export interface OpenOrderDemandRow {
  orderId: number;
  dueDate: string | null;
  remainingAreaM2: number;
}

export interface TaktPaceInput {
  openOrders: OpenOrderDemandRow[];
  actualRateM2H: number | null;
  targetRateM2H: number;
  activeSawsCount: number;
  workingHoursPerDay?: number; // default 24h (2 x 12h shifts)
  workingDaysPerWeek?: number; // default 6 (Friday weekend off)
  avgAreaPerSlabM2?: number; // default 4.5 m²
  nowIso?: string;
}

export interface TaktPaceSummary {
  mode: "order_demand" | "plant_target";
  backlogAreaM2: number;
  openOrdersCount: number;
  workingDaysHorizon: number;
  availableSawHours: number;
  requiredTaktRateM2H: number;
  requiredM2PerDay: number;
  taktMinutesPerSlab: number | null;
  actualRateM2H: number | null;
  actualM2PerDay: number | null;
  paceRatioPct: number | null; // actual / required * 100
  varianceM2H: number | null;
  projectedClearDays: number | null;
  status: "ahead" | "on_takt" | "behind" | "no_data";
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

export function computeTaktPace(input: TaktPaceInput): TaktPaceSummary {
  const saws = Math.max(1, input.activeSawsCount || 1);
  const hoursPerDay = Math.max(1, input.workingHoursPerDay ?? 24);
  const daysPerWeek = Math.max(1, Math.min(7, input.workingDaysPerWeek ?? 6));
  const slabArea = Math.max(0.5, input.avgAreaPerSlabM2 ?? 4.5);
  const actualRate =
    input.actualRateM2H !== null &&
    Number.isFinite(input.actualRateM2H) &&
    input.actualRateM2H > 0
      ? input.actualRateM2H
      : null;

  const activeDemand = input.openOrders.filter((o) => o.remainingAreaM2 > 0);
  const backlogAreaM2 = round2(
    activeDemand.reduce((acc, o) => acc + o.remainingAreaM2, 0)
  );

  const nowMs = input.nowIso ? Date.parse(input.nowIso) : Date.now();
  let mode: "order_demand" | "plant_target" = "plant_target";
  let workingDaysHorizon = 26; // ~1 working month (6 days/week)
  let requiredTaktRateM2H = Math.max(1, input.targetRateM2H || 20) * saws;

  if (backlogAreaM2 > 0) {
    mode = "order_demand";
    const dueDates = activeDemand
      .map((o) => (o.dueDate ? Date.parse(`${o.dueDate.slice(0, 10)}T20:00:00Z`) : NaN))
      .filter((ms) => Number.isFinite(ms));

    if (dueDates.length > 0) {
      const latestDueMs = Math.max(...dueDates);
      const calendarDays = Math.max(1, Math.ceil((latestDueMs - nowMs) / 86400000));
      workingDaysHorizon = Math.max(
        1,
        Math.round(calendarDays * (daysPerWeek / 7))
      );
    } else {
      workingDaysHorizon = 12; // Default 2 working weeks when orders have no due date
    }

    const totalAvailH = workingDaysHorizon * hoursPerDay * saws;
    requiredTaktRateM2H = round2(backlogAreaM2 / Math.max(1, totalAvailH));
  }

  const availableSawHours = round2(workingDaysHorizon * hoursPerDay * saws);
  const requiredM2PerDay = round2(requiredTaktRateM2H * hoursPerDay);
  const taktMinutesPerSlab =
    requiredTaktRateM2H > 0
      ? round2((slabArea / requiredTaktRateM2H) * 60)
      : null;

  const plantActualRate = actualRate !== null ? round2(actualRate * saws) : null;
  const actualM2PerDay =
    plantActualRate !== null ? round2(plantActualRate * hoursPerDay) : null;

  const paceRatioPct =
    plantActualRate !== null && requiredTaktRateM2H > 0
      ? round2((plantActualRate / requiredTaktRateM2H) * 100)
      : null;
  const varianceM2H =
    plantActualRate !== null
      ? round2(plantActualRate - requiredTaktRateM2H)
      : null;

  const projectedClearDays =
    backlogAreaM2 > 0 && actualM2PerDay && actualM2PerDay > 0
      ? round2(backlogAreaM2 / actualM2PerDay)
      : null;

  let status: TaktPaceSummary["status"] = "no_data";
  if (paceRatioPct !== null) {
    if (paceRatioPct >= 105) status = "ahead";
    else if (paceRatioPct >= 95) status = "on_takt";
    else status = "behind";
  }

  return {
    mode,
    backlogAreaM2,
    openOrdersCount: activeDemand.length,
    workingDaysHorizon,
    availableSawHours,
    requiredTaktRateM2H,
    requiredM2PerDay,
    taktMinutesPerSlab,
    actualRateM2H: plantActualRate,
    actualM2PerDay,
    paceRatioPct,
    varianceM2H,
    projectedClearDays,
    status,
  };
}

export interface StandardWorkCheckItem {
  id: string;
  labelEn: string;
  labelAr: string;
  icon: string;
  critical: boolean;
}

export const PRE_CUT_STANDARD_CHECKS: StandardWorkCheckItem[] = [
  {
    id: "coolant_water",
    labelEn: "Coolant & water flow pressure verified",
    labelAr: "فحص ضغط وتدفق مياه التبريد على الأسلاك",
    icon: "water_drop",
    critical: true,
  },
  {
    id: "wire_tension",
    labelEn: "Diamond wire tension & bead condition checked",
    labelAr: "مراجعة شد السلك الماسي وفحص الخرز",
    icon: "cable",
    critical: true,
  },
  {
    id: "roller_grooves",
    labelEn: "Guide roller alignment & groove set inspected",
    labelAr: "فحص محاذاة الرولر وحالة مجموعة الأخاديد",
    icon: "donut_large",
    critical: true,
  },
  {
    id: "block_clamping",
    labelEn: "Marble block squared & clamped securely on trolley",
    labelAr: "تربيع البلوك وتثبيته بإحكام على العربة",
    icon: "view_in_ar",
    critical: true,
  },
  {
    id: "safety_guards",
    labelEn: "Safety guards closed & E-stop tested",
    labelAr: "إغلاق حواجز الأمان والتأكد من زر الطوارئ",
    icon: "verified_user",
    critical: true,
  },
  {
    id: "work_area_5s",
    labelEn: "5S saw area clean & slurry drain clear",
    labelAr: "نظافة محيط المنشار (5S) وسلامة مجرى الصرف",
    icon: "cleaning_services",
    critical: false,
  },
];

export function formatStandardWorkTag(
  checkedIds: string[],
  bypassNote?: string
): string {
  const total = PRE_CUT_STANDARD_CHECKS.length;
  const count = PRE_CUT_STANDARD_CHECKS.filter((c) =>
    checkedIds.includes(c.id)
  ).length;
  if (count === total) {
    return `[Standard Work ${count}/${total} OK]`;
  }
  const missing = PRE_CUT_STANDARD_CHECKS.filter(
    (c) => !checkedIds.includes(c.id)
  ).map((c) => c.id);
  const notePart = bypassNote?.trim() ? ` — ${bypassNote.trim()}` : "";
  return `[Standard Work ${count}/${total} · Missing: ${missing.join(",")}${notePart}]`;
}

export function appendStandardWorkTag(
  existingNotes: string | null | undefined,
  tag: string
): string {
  const clean = (existingNotes ?? "")
    .replace(/\s*\[Standard Work [^\]]+\]\s*/g, " ")
    .trim();
  return clean ? `${clean}\n${tag}` : tag;
}


// =============================================================================
// Phase 2 & 3 Lean Manufacturing Engines: Andon, SMED, Kaizen, 5S, VSM
// =============================================================================

export interface AndonPreset {
  type:
    | "maintenance"
    | "wire_break"
    | "wire_break_risk"
    | "crane"
    | "quality"
    | "safety"
    | "material";
  labelEn: string;
  labelAr: string;
  icon: string;
  defaultSeverity: "info" | "warning" | "critical";
  stopCategory: string;
  toneClass: string;
}

/**
 * Automated preventive `wire_break_risk` Andon calls must NEVER auto-insert a
 * confirmed `"Wire Break"` stop into `operation_stops` on resolve, so saved cuts
 * and false alarms do not poison Calibration, Pre-Cut Risk, or Groove Breakage KPIs.
 */
export function shouldAutoLogAndonStop(callType: string): boolean {
  return callType !== "wire_break_risk";
}

export const WIRE_BREAK_RISK_ANDON_PRESET: AndonPreset = {
  type: "wire_break_risk",
  labelEn: "Wire Break Risk (Auto)",
  labelAr: "خطر انقطاع سلك وشيك",
  icon: "gpp_maybe",
  defaultSeverity: "critical",
  stopCategory: "Tension / Sensor Check",
  toneClass: "bg-red-600/20 border-red-500/60 text-red-400 hover:bg-red-600/30",
};

export function getAndonPreset(callType: string): AndonPreset | undefined {
  if (callType === "wire_break_risk") return WIRE_BREAK_RISK_ANDON_PRESET;
  return ANDON_PRESETS.find((p) => p.type === callType);
}

export const ANDON_PRESETS: AndonPreset[] = [
  {
    type: "wire_break",
    labelEn: "Wire Break",
    labelAr: "قطع سلك",
    icon: "content_cut",
    defaultSeverity: "critical",
    stopCategory: "Wire Break",
    toneClass: "bg-error/15 border-error/40 text-error hover:bg-error/25",
  },
  {
    type: "maintenance",
    labelEn: "Maintenance",
    labelAr: "صيانة عاجلة",
    icon: "build",
    defaultSeverity: "critical",
    stopCategory: "Maintenance",
    toneClass: "bg-rose-500/15 border-rose-500/40 text-rose-400 hover:bg-rose-500/25",
  },
  {
    type: "safety",
    labelEn: "Safety Stop",
    labelAr: "توقف أمان",
    icon: "health_and_safety",
    defaultSeverity: "critical",
    stopCategory: "Safety Stop",
    toneClass: "bg-red-600/20 border-red-500/50 text-red-400 hover:bg-red-600/30",
  },
  {
    type: "crane",
    labelEn: "Crane / Trolley",
    labelAr: "ونش / عربة",
    icon: "precision_manufacturing",
    defaultSeverity: "warning",
    stopCategory: "Block / Stone Issue",
    toneClass: "bg-warning/15 border-warning/40 text-warning hover:bg-warning/25",
  },
  {
    type: "quality",
    labelEn: "QC Check",
    labelAr: "فحص جودة",
    icon: "verified",
    defaultSeverity: "warning",
    stopCategory: "Operator Inspection",
    toneClass: "bg-secondary/15 border-secondary/40 text-secondary hover:bg-secondary/25",
  },
  {
    type: "material",
    labelEn: "Material / Water",
    labelAr: "خامات / مياه",
    icon: "water_drop",
    defaultSeverity: "info",
    stopCategory: "Coolant / Water",
    toneClass: "bg-sky-500/15 border-sky-500/40 text-sky-400 hover:bg-sky-500/25",
  },
];

export interface SmedStepItem {
  id: string;
  labelEn: string;
  labelAr: string;
  type: "internal" | "external";
  durationMin: number;
}

export const SMED_DEFAULT_STEPS: SmedStepItem[] = [
  {
    id: "unload_slabs",
    labelEn: "Unload finished slabs & pull trolley",
    labelAr: "تفريغ الألواح المنشورة وسحب العربة",
    type: "internal",
    durationMin: 12,
  },
  {
    id: "clean_trolley",
    labelEn: "Clean slurry bed & inspect clamps",
    labelAr: "تنظيف العربة ومراجعة التثبيت",
    type: "internal",
    durationMin: 8,
  },
  {
    id: "position_block",
    labelEn: "Position & square new marble block",
    labelAr: "إدخال وتربيع البلوك الجديد على المنشار",
    type: "internal",
    durationMin: 15,
  },
  {
    id: "thread_tension",
    labelEn: "Align groove set & tension diamond wires",
    labelAr: "ضبط مجموعة الأخاديد وشد الأسلاك الماسية",
    type: "internal",
    durationMin: 10,
  },
  {
    id: "prep_second_trolley",
    labelEn: "Pre-load next block on 2nd trolley (External)",
    labelAr: "تجهيز البلوك التالي على العربة الثانية (خارجي)",
    type: "external",
    durationMin: 15,
  },
  {
    id: "prep_wedges_resin",
    labelEn: "Stage wedges, shims & resin (External)",
    labelAr: "تجهيز الخوابير والدعامات والغراء مسبقاً (خارجي)",
    type: "external",
    durationMin: 6,
  },
  {
    id: "prep_wire_spool",
    labelEn: "Inspect next wire spool & rollers (External)",
    labelAr: "فحص بكرة السلك التالية والرولر مسبقاً (خارجي)",
    type: "external",
    durationMin: 5,
  },
];

export interface SmedLogRow {
  id: number;
  machine_code: string;
  operator_name: string | null;
  target_min: number;
  internal_min: number;
  external_min: number;
  total_min: number | null;
  steps_json: SmedStepItem[] | unknown;
  notes: string | null;
  created_at: string;
}

export interface SmedSummary {
  count: number;
  avgInternalMin: number | null;
  avgExternalMin: number | null;
  avgTotalMin: number | null;
  underTargetPct: number | null;
  externalSharePct: number | null;
}

export function computeSmedSummary(logs: SmedLogRow[]): SmedSummary {
  if (logs.length === 0) {
    return {
      count: 0,
      avgInternalMin: null,
      avgExternalMin: null,
      avgTotalMin: null,
      underTargetPct: null,
      externalSharePct: null,
    };
  }

  let sumInt = 0;
  let sumExt = 0;
  let underTarget = 0;
  for (const l of logs) {
    const intM = Number(l.internal_min ?? 0);
    const extM = Number(l.external_min ?? 0);
    sumInt += intM;
    sumExt += extM;
    if (intM <= Number(l.target_min ?? 45)) {
      underTarget += 1;
    }
  }
  const n = logs.length;
  const total = sumInt + sumExt;
  return {
    count: n,
    avgInternalMin: round2(sumInt / n),
    avgExternalMin: round2(sumExt / n),
    avgTotalMin: round2(total / n),
    underTargetPct: round2((underTarget / n) * 100),
    externalSharePct: total > 0 ? round2((sumExt / total) * 100) : 0,
  };
}

export interface FiveSAuditRow {
  id: number;
  zone: string;
  auditor_name: string | null;
  sort_score: number;
  set_in_order_score: number;
  shine_score: number;
  standardize_score: number;
  sustain_score: number;
  total_score: number | null;
  notes: string | null;
  created_at: string;
}

export interface FiveSSummary {
  count: number;
  avgTotalScore: number | null; // out of 25
  avgPct: number | null; // out of 100
  pillars: {
    sort: number | null;
    setInOrder: number | null;
    shine: number | null;
    standardize: number | null;
    sustain: number | null;
  };
  weakestPillar: "sort" | "setInOrder" | "shine" | "standardize" | "sustain" | null;
}

export function computeFiveSSummary(audits: FiveSAuditRow[]): FiveSSummary {
  if (audits.length === 0) {
    return {
      count: 0,
      avgTotalScore: null,
      avgPct: null,
      pillars: {
        sort: null,
        setInOrder: null,
        shine: null,
        standardize: null,
        sustain: null,
      },
      weakestPillar: null,
    };
  }
  const n = audits.length;
  const sort = round2(audits.reduce((a, r) => a + r.sort_score, 0) / n);
  const setInOrder = round2(audits.reduce((a, r) => a + r.set_in_order_score, 0) / n);
  const shine = round2(audits.reduce((a, r) => a + r.shine_score, 0) / n);
  const standardize = round2(audits.reduce((a, r) => a + r.standardize_score, 0) / n);
  const sustain = round2(audits.reduce((a, r) => a + r.sustain_score, 0) / n);
  const avgTotalScore = round2(sort + setInOrder + shine + standardize + sustain);

  const entries: Array<[NonNullable<FiveSSummary["weakestPillar"]>, number]> = [
    ["sort", sort],
    ["setInOrder", setInOrder],
    ["shine", shine],
    ["standardize", standardize],
    ["sustain", sustain],
  ];
  entries.sort((a, b) => a[1] - b[1]);

  return {
    count: n,
    avgTotalScore,
    avgPct: round2((avgTotalScore / 25) * 100),
    pillars: { sort, setInOrder, shine, standardize, sustain },
    weakestPillar: entries[0][0],
  };
}

export interface VsmStage {
  id: string;
  labelEn: string;
  labelAr: string;
  kind: "va" | "nva";
  avgHours: number;
  sharePct: number;
  icon: string;
}

export interface VsmSummary {
  stages: VsmStage[];
  totalLeadTimeH: number;
  valueAddedH: number;
  nonValueAddedH: number;
  pcePct: number; // Process Cycle Efficiency = VA / Total Lead Time * 100
  biggestWasteStage: VsmStage | null;
}

export function computeValueStreamMap(input: {
  avgYardWaitH: number;
  avgChangeoverH: number;
  avgActiveCuttingH: number;
  avgInOpStopsH: number;
  avgPostCutQcWaitH: number;
}): VsmSummary {
  const rawStages: Array<Omit<VsmStage, "sharePct">> = [
    {
      id: "yard_wait",
      labelEn: "Block Yard Wait",
      labelAr: "انتظار البلوك بالساحة",
      kind: "nva",
      avgHours: Math.max(0, round2(input.avgYardWaitH)),
      icon: "warehouse",
    },
    {
      id: "changeover",
      labelEn: "Setup / Changeover",
      labelAr: "التبديل والتجهيز (SMED)",
      kind: "nva",
      avgHours: Math.max(0, round2(input.avgChangeoverH)),
      icon: "swap_horiz",
    },
    {
      id: "active_cutting",
      labelEn: "Active Wire Cutting (VA)",
      labelAr: "النشر الفعلي (قيمة مضافة)",
      kind: "va",
      avgHours: Math.max(0, round2(input.avgActiveCuttingH)),
      icon: "precision_manufacturing",
    },
    {
      id: "in_op_stops",
      labelEn: "In-Cut Stops & Delays",
      labelAr: "توقفات أثناء النشر",
      kind: "nva",
      avgHours: Math.max(0, round2(input.avgInOpStopsH)),
      icon: "pause_circle",
    },
    {
      id: "post_cut_qc",
      labelEn: "QC & Dispatch Wait",
      labelAr: "فحص الجودة وانتظار الشحن",
      kind: "nva",
      avgHours: Math.max(0, round2(input.avgPostCutQcWaitH)),
      icon: "local_shipping",
    },
  ];

  const totalLeadTimeH = round2(
    rawStages.reduce((acc, s) => acc + s.avgHours, 0)
  );
  const valueAddedH = round2(
    rawStages
      .filter((s) => s.kind === "va")
      .reduce((acc, s) => acc + s.avgHours, 0)
  );
  const nonValueAddedH = round2(totalLeadTimeH - valueAddedH);
  const pcePct =
    totalLeadTimeH > 0 ? round2((valueAddedH / totalLeadTimeH) * 100) : 0;

  const stages: VsmStage[] = rawStages.map((s) => ({
    ...s,
    sharePct:
      totalLeadTimeH > 0 ? round2((s.avgHours / totalLeadTimeH) * 100) : 0,
  }));

  const nvaStages = stages
    .filter((s) => s.kind === "nva" && s.avgHours > 0)
    .sort((a, b) => b.avgHours - a.avgHours);

  return {
    stages,
    totalLeadTimeH,
    valueAddedH,
    nonValueAddedH,
    pcePct,
    biggestWasteStage: nvaStages[0] ?? null,
  };
}
