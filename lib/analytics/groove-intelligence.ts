import type {
  OperationKpiRow,
  RollerDrumKpiRow,
  RollerGrooveSetKpiRow,
} from "../kpi";

export type RiskTier = "healthy" | "warning" | "critical";

export interface DrumHealthAssessment {
  drumId: number;
  serial: string;
  coatingRemainingMm: number;
  coatingLifePct: number;
  estimatedRegroovesLeft: number;
  riskTier: RiskTier;
  diameterDiscrepancyMm: number | null;
  hasDiameterAdvisory: boolean;
}

export interface GrooveSetHealthAssessment {
  grooveSetId: number;
  drumId: number;
  grooveSet: number;
  currentUses: number;
  maxUses: number;
  remainingUses: number;
  useWearPct: number;
  riskTier: RiskTier;
}

export interface GrooveQualityRecordInput {
  operation_id: number;
  target_thickness_mm: number | null;
  measured_min_mm: number | null;
  measured_max_mm: number | null;
  bow_deflection_mm: number | null;
  rejected_slabs: number | null;
  status: string | null;
}

export interface GrooveStopInput {
  operation_id: number;
  category: string | null;
  reason: string | null;
  duration_min: number | null;
}

export interface GrooveCorrelationInput {
  grooveSets: RollerGrooveSetKpiRow[];
  operations: OperationKpiRow[];
  qualityRecords: GrooveQualityRecordInput[];
  stops: GrooveStopInput[];
}

export interface WearStageDiagnostic {
  stageKey: "early" | "mid" | "late" | "overdue";
  labelEn: string;
  labelAr: string;
  operationsCount: number;
  totalAreaM2: number;
  breakageStopsCount: number;
  breakagesPer100M2: number | null;
  avgThicknessSpreadMm: number | null;
  avgBowDeflectionMm: number | null;
  rejectedSlabs: number;
  qualityPassRatePct: number | null;
  avgSpeedM2H: number | null;
}

export interface GrooveSetDiagnostic {
  grooveSetId: number;
  drumId: number;
  drumSerial: string;
  machineCode: string | null;
  grooveSet: number;
  operationsCount: number;
  totalAreaM2: number;
  breakageStopsCount: number;
  breakagesPer100M2: number | null;
  recentBreakageStopsCount: number;
  avgThicknessSpreadMm: number | null;
  recentThicknessSpreadMm: number | null;
  avgBowDeflectionMm: number | null;
  rejectedSlabs: number;
  qualityPassRatePct: number | null;
  avgSpeedM2H: number | null;
}

export interface GrooveCorrelationReport {
  wearStages: WearStageDiagnostic[];
  bySet: GrooveSetDiagnostic[];
  bySetId: Map<number, GrooveSetDiagnostic>;
  plantBaselineBreakagesPer100M2: number | null;
  wornStageBreakagesCount: number;
}

export interface GrooveRecommendationCandidate {
  grooveSetId: number;
  grooveSet: number;
  pitchMm: number;
  targetSlabThicknessMm: number;
  currentUses: number;
  maxUses: number;
  remainingUses: number;
  useWearPct: number;
  score: number;
  riskTier: RiskTier;
  reasons: string[];
}

export interface MachineGrooveAlert {
  type: "drum_coating_critical" | "set_near_limit" | "no_eligible_sets" | "diameter_discrepancy";
  severity: "warning" | "critical";
  messageEn: string;
  messageAr: string;
}

export interface MachineGrooveRecommendation {
  machineCode: string;
  drumId: number;
  drumSerial: string;
  drumName: string;
  drumHealth: DrumHealthAssessment;
  recommended: GrooveRecommendationCandidate | null;
  backup: GrooveRecommendationCandidate | null;
  candidates: GrooveRecommendationCandidate[];
  alerts: MachineGrooveAlert[];
}

export interface NextGrooveInput {
  drums: RollerDrumKpiRow[];
  grooveSets: RollerGrooveSetKpiRow[];
  correlationBySetId: Map<number, GrooveSetDiagnostic>;
  targetSlabThicknessMm?: number | null;
  latestOpDiameterByDrumId?: Map<number, number>;
  plantBaselineBreakageRate?: number | null;
}

export interface GrooveEventSummary {
  drum_id: number;
  event_type: string;
  cost: number | null;
}

export interface DrumCostBreakdown {
  drumId: number;
  serial: string;
  purchaseCost: number;
  serviceCost: number;
  lifecycleCost: number;
  totalAreaM2: number;
  amortizedCostPerM2: number | null;
  projectedCostPerM2AtEndOfLife: number | null;
}

export interface GrooveCostSummary {
  totalPurchaseCost: number;
  totalRegrooveCost: number;
  totalRecoatCost: number;
  totalRepairCost: number;
  totalServiceCost: number;
  totalLifecycleCost: number;
  regrooveCount: number;
  recoatCount: number;
  avgRegrooveCost: number | null;
  avgRecoatCost: number | null;
  totalFleetAreaM2: number;
  fleetAmortizedCostPerM2: number | null;
  perDrum: DrumCostBreakdown[];
}

function clamp(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return Math.min(max, Math.max(min, value));
}

function avgOrNull(values: number[]): number | null {
  if (values.length === 0) return null;
  return values.reduce((a, b) => a + b, 0) / values.length;
}

export function isWireBreakageStop(stop: GrooveStopInput): boolean {
  const haystack = `${stop.category ?? ""} ${stop.reason ?? ""}`.toLowerCase();
  return (
    haystack.includes("break") ||
    haystack.includes("snap") ||
    haystack.includes("splice") ||
    haystack.includes("قطع سلك")
  );
}

export function computeDrumHealth(
  drum: RollerDrumKpiRow,
  latestOpDiameterMm?: number | null
): DrumHealthAssessment {
  const initial = Number(drum.initial_diameter_mm ?? 320);
  const current = Number(drum.current_diameter_mm ?? initial);
  const min = Number(drum.min_diameter_mm ?? 290);
  const depthLoss = Number(drum.regroove_depth_loss_mm ?? 3.5);

  const coatingRemainingMm = Math.max(0, current - min);
  const span = initial - min;
  const coatingLifePct =
    span > 0 ? clamp(((current - min) / span) * 100, 0, 100) : 0;
  const estimatedRegroovesLeft =
    depthLoss > 0 && coatingRemainingMm > 0
      ? Math.floor(coatingRemainingMm / depthLoss)
      : 0;

  let riskTier: RiskTier = "healthy";
  if (
    coatingLifePct <= 15 ||
    drum.status === "recoating" ||
    drum.status === "regrooving"
  ) {
    riskTier = "critical";
  } else if (coatingLifePct <= 30) {
    riskTier = "warning";
  }

  const diameterDiscrepancyMm =
    latestOpDiameterMm !== null &&
    latestOpDiameterMm !== undefined &&
    Number.isFinite(latestOpDiameterMm)
      ? Math.abs(current - latestOpDiameterMm)
      : null;

  return {
    drumId: drum.drum_id ?? 0,
    serial: drum.serial ?? "—",
    coatingRemainingMm,
    coatingLifePct,
    estimatedRegroovesLeft,
    riskTier,
    diameterDiscrepancyMm,
    hasDiameterAdvisory:
      diameterDiscrepancyMm !== null && diameterDiscrepancyMm > 2,
  };
}

export function computeGrooveSetHealth(
  set: RollerGrooveSetKpiRow,
  drumHealth?: DrumHealthAssessment | null,
  breakageRatePer100M2?: number | null,
  plantBaselineBreakageRate?: number | null
): GrooveSetHealthAssessment {
  const maxUses = Math.max(1, Number(set.max_uses ?? 30));
  const currentUses = Math.max(0, Number(set.current_uses ?? 0));
  const remainingUses = Math.max(0, maxUses - currentUses);
  const useWearPct = (currentUses / maxUses) * 100;

  const elevatedBreakages =
    breakageRatePer100M2 !== null &&
    breakageRatePer100M2 !== undefined &&
    plantBaselineBreakageRate !== null &&
    plantBaselineBreakageRate !== undefined &&
    plantBaselineBreakageRate > 0 &&
    breakageRatePer100M2 > plantBaselineBreakageRate * 1.5;

  let riskTier: RiskTier = "healthy";
  if (
    useWearPct >= 95 ||
    set.status === "worn" ||
    set.status === "regrooving" ||
    drumHealth?.riskTier === "critical"
  ) {
    riskTier = "critical";
  } else if (
    useWearPct >= 80 ||
    elevatedBreakages ||
    drumHealth?.riskTier === "warning"
  ) {
    riskTier = "warning";
  }

  return {
    grooveSetId: set.groove_set_id ?? 0,
    drumId: set.drum_id ?? 0,
    grooveSet: set.groove_set ?? 0,
    currentUses,
    maxUses,
    remainingUses,
    useWearPct,
    riskTier,
  };
}

function resolveWearStage(
  useNo: number | null,
  maxUses: number
): WearStageDiagnostic["stageKey"] {
  const pct = maxUses > 0 && useNo !== null ? (useNo / maxUses) * 100 : 0;
  if (pct > 100) return "overdue";
  if (pct >= 80) return "late";
  if (pct >= 50) return "mid";
  return "early";
}

export function computeGrooveQualityCorrelation(
  input: GrooveCorrelationInput
): GrooveCorrelationReport {
  const setById = new Map<number, RollerGrooveSetKpiRow>();
  const setByMachineAndNum = new Map<string, RollerGrooveSetKpiRow>();
  for (const s of input.grooveSets) {
    if (s.groove_set_id !== null) setById.set(s.groove_set_id, s);
    if (s.machine_code && s.groove_set !== null && s.drum_status === "mounted") {
      setByMachineAndNum.set(`${s.machine_code}:${s.groove_set}`, s);
    }
  }

  const qcByOp = new Map<number, GrooveQualityRecordInput[]>();
  for (const q of input.qualityRecords) {
    const arr = qcByOp.get(q.operation_id) ?? [];
    arr.push(q);
    qcByOp.set(q.operation_id, arr);
  }

  const breakStopsByOp = new Map<number, number>();
  for (const st of input.stops) {
    if (isWireBreakageStop(st)) {
      breakStopsByOp.set(st.operation_id, (breakStopsByOp.get(st.operation_id) ?? 0) + 1);
    }
  }

  interface BucketAcc {
    ops: number;
    area: number;
    breakages: number;
    spreads: number[];
    bows: number[];
    rejects: number;
    qcTotal: number;
    qcPass: number;
    speeds: number[];
  }

  const makeAcc = (): BucketAcc => ({
    ops: 0,
    area: 0,
    breakages: 0,
    spreads: [],
    bows: [],
    rejects: 0,
    qcTotal: 0,
    qcPass: 0,
    speeds: [],
  });

  const stageAccs: Record<WearStageDiagnostic["stageKey"], BucketAcc> = {
    early: makeAcc(),
    mid: makeAcc(),
    late: makeAcc(),
    overdue: makeAcc(),
  };

  const setAccs = new Map<number, BucketAcc>();
  const opsBySetId = new Map<number, OperationKpiRow[]>();

  let totalPlantBreakages = 0;
  let totalPlantArea = 0;

  for (const op of input.operations) {
    if (op.operation_id === null) continue;
    const matchedSet =
      (op.groove_set_id !== null ? setById.get(op.groove_set_id) : undefined) ??
      (op.machine_code && op.groove_set !== null
        ? setByMachineAndNum.get(`${op.machine_code}:${op.groove_set}`)
        : undefined);

    if (!matchedSet || matchedSet.groove_set_id === null) continue;

    const setId = matchedSet.groove_set_id;
    const maxUses = Math.max(1, Number(matchedSet.max_uses ?? 30));
    const stageKey = resolveWearStage(op.groove_use_no, maxUses);

    const area = Math.max(0, Number(op.area_m2 ?? 0));
    const breakages = breakStopsByOp.get(op.operation_id) ?? 0;
    const qcs = qcByOp.get(op.operation_id) ?? [];

    totalPlantBreakages += breakages;
    totalPlantArea += area;

    const list = opsBySetId.get(setId) ?? [];
    list.push(op);
    opsBySetId.set(setId, list);

    const accs = [stageAccs[stageKey]];
    let sAcc = setAccs.get(setId);
    if (!sAcc) {
      sAcc = makeAcc();
      setAccs.set(setId, sAcc);
    }
    accs.push(sAcc);

    for (const acc of accs) {
      acc.ops += 1;
      acc.area += area;
      acc.breakages += breakages;
      if (op.rate_m2_h !== null && Number.isFinite(op.rate_m2_h) && op.rate_m2_h > 0) {
        acc.speeds.push(op.rate_m2_h);
      }
      for (const q of qcs) {
        acc.qcTotal += 1;
        if ((q.status ?? "").toLowerCase() === "pass") acc.qcPass += 1;
        acc.rejects += Math.max(0, Number(q.rejected_slabs ?? 0));
        if (q.measured_max_mm !== null && q.measured_min_mm !== null) {
          acc.spreads.push(Math.max(0, q.measured_max_mm - q.measured_min_mm));
        }
        if (q.bow_deflection_mm !== null) {
          acc.bows.push(q.bow_deflection_mm);
        }
      }
    }
  }

  const stageMeta: Array<{
    key: WearStageDiagnostic["stageKey"];
    en: string;
    ar: string;
  }> = [
    { key: "early", en: "Early (0–50%)", ar: "مبكر (0–50%)" },
    { key: "mid", en: "Mid (50–80%)", ar: "متوسط (50–80%)" },
    { key: "late", en: "Late (80–100%)", ar: "متأخر (80–100%)" },
    { key: "overdue", en: "Overdue (>100%)", ar: "متجاوز (>100%)" },
  ];

  const wearStages: WearStageDiagnostic[] = stageMeta.map(({ key, en, ar }) => {
    const a = stageAccs[key];
    return {
      stageKey: key,
      labelEn: en,
      labelAr: ar,
      operationsCount: a.ops,
      totalAreaM2: a.area,
      breakageStopsCount: a.breakages,
      breakagesPer100M2: a.area > 0 ? (a.breakages / a.area) * 100 : null,
      avgThicknessSpreadMm: avgOrNull(a.spreads),
      avgBowDeflectionMm: avgOrNull(a.bows),
      rejectedSlabs: a.rejects,
      qualityPassRatePct: a.qcTotal > 0 ? (a.qcPass / a.qcTotal) * 100 : null,
      avgSpeedM2H: avgOrNull(a.speeds),
    };
  });

  const bySet: GrooveSetDiagnostic[] = [];
  const bySetId = new Map<number, GrooveSetDiagnostic>();

  for (const s of input.grooveSets) {
    if (s.groove_set_id === null) continue;
    const a = setAccs.get(s.groove_set_id) ?? makeAcc();

    // Recent last-5 operations for scheduler stability scoring
    const setOps = (opsBySetId.get(s.groove_set_id) ?? [])
      .slice()
      .sort((x, y) => (y.started_at ?? "").localeCompare(x.started_at ?? ""))
      .slice(0, 5);

    let recentBreakageStopsCount = 0;
    const recentSpreads: number[] = [];
    for (const op of setOps) {
      if (op.operation_id === null) continue;
      recentBreakageStopsCount += breakStopsByOp.get(op.operation_id) ?? 0;
      for (const q of qcByOp.get(op.operation_id) ?? []) {
        if (q.measured_max_mm !== null && q.measured_min_mm !== null) {
          recentSpreads.push(Math.max(0, q.measured_max_mm - q.measured_min_mm));
        }
      }
    }

    const diag: GrooveSetDiagnostic = {
      grooveSetId: s.groove_set_id,
      drumId: s.drum_id ?? 0,
      drumSerial: s.drum_serial ?? "—",
      machineCode: s.machine_code ?? null,
      grooveSet: s.groove_set ?? 0,
      operationsCount: a.ops,
      totalAreaM2: a.area,
      breakageStopsCount: a.breakages,
      breakagesPer100M2: a.area > 0 ? (a.breakages / a.area) * 100 : null,
      recentBreakageStopsCount,
      avgThicknessSpreadMm: avgOrNull(a.spreads),
      recentThicknessSpreadMm: avgOrNull(recentSpreads),
      avgBowDeflectionMm: avgOrNull(a.bows),
      rejectedSlabs: a.rejects,
      qualityPassRatePct: a.qcTotal > 0 ? (a.qcPass / a.qcTotal) * 100 : null,
      avgSpeedM2H: avgOrNull(a.speeds),
    };
    bySet.push(diag);
    bySetId.set(s.groove_set_id, diag);
  }

  return {
    wearStages,
    bySet,
    bySetId,
    plantBaselineBreakagesPer100M2:
      totalPlantArea > 0 ? (totalPlantBreakages / totalPlantArea) * 100 : null,
    wornStageBreakagesCount: stageAccs.late.breakages + stageAccs.overdue.breakages,
  };
}

export function recommendNextGrooveByMachine(
  input: NextGrooveInput
): MachineGrooveRecommendation[] {
  const mountedDrums = input.drums.filter(
    (d) => d.status === "mounted" && d.mounted_machine_code
  );

  // One primary mounted drum per machine (preferring main_set)
  const drumByMachine = new Map<string, RollerDrumKpiRow>();
  for (const d of mountedDrums) {
    const code = d.mounted_machine_code!;
    const existing = drumByMachine.get(code);
    if (!existing || (d.roller_position === "main_set" && existing.roller_position !== "main_set")) {
      drumByMachine.set(code, d);
    }
  }

  const results: MachineGrooveRecommendation[] = [];

  for (const [machineCode, drum] of Array.from(drumByMachine.entries()).sort(([a], [b]) =>
    a.localeCompare(b)
  )) {
    const drumId = drum.drum_id ?? 0;
    const latestOpDiam = input.latestOpDiameterByDrumId?.get(drumId) ?? null;
    const drumHealth = computeDrumHealth(drum, latestOpDiam);
    const alerts: MachineGrooveAlert[] = [];

    if (drumHealth.coatingLifePct <= 15) {
      alerts.push({
        type: "drum_coating_critical",
        severity: "critical",
        messageEn: `Drum ${drumHealth.serial} coating at ${drumHealth.coatingLifePct.toFixed(0)}% (${drumHealth.coatingRemainingMm.toFixed(1)} mm left) — prepare spare drum for recoating`,
        messageAr: `طبقة البولي يوريثان للرولر ${drumHealth.serial} عند ${drumHealth.coatingLifePct.toFixed(0)}% (${drumHealth.coatingRemainingMm.toFixed(1)} مم متبقي) — جهز رولر احتياطي لإعادة التلبيس`,
      });
    }

    if (drumHealth.hasDiameterAdvisory && drumHealth.diameterDiscrepancyMm !== null) {
      alerts.push({
        type: "diameter_discrepancy",
        severity: "warning",
        messageEn: `Operation sheet diameter differs from drum ledger by ${drumHealth.diameterDiscrepancyMm.toFixed(1)} mm — verify with caliper inspection`,
        messageAr: `قطر الرولر في ورقة التشغيل يختلف بمقدار ${drumHealth.diameterDiscrepancyMm.toFixed(1)} مم عن السجل — يرجى الفحص والقياس`,
      });
    }

    const drumSets = input.grooveSets.filter((s) => s.drum_id === drumId);
    const candidates: GrooveRecommendationCandidate[] = [];

    for (const s of drumSets) {
      const diag = s.groove_set_id !== null ? input.correlationBySetId.get(s.groove_set_id) : undefined;
      const health = computeGrooveSetHealth(
        s,
        drumHealth,
        diag?.breakagesPer100M2 ?? null,
        input.plantBaselineBreakageRate ?? null
      );

      if (health.remainingUses <= 3 && (s.status === "active" || s.status === "standby")) {
        alerts.push({
          type: "set_near_limit",
          severity: health.remainingUses <= 1 ? "critical" : "warning",
          messageEn: `Set #${health.grooveSet} has ${health.remainingUses} uses left — schedule regroove`,
          messageAr: `المجموعة #${health.grooveSet} متبقي لها ${health.remainingUses} استخدامات — جدوِل إعادة التخديد`,
        });
      }

      if (s.status !== "active" && s.status !== "standby") {
        continue;
      }

      const reasons: string[] = [];

      // 1. Remaining Use Margin (45%)
      const remainingRatio = health.maxUses > 0 ? health.remainingUses / health.maxUses : 0;
      let useScore = remainingRatio * 45;
      if (health.useWearPct >= 85) {
        useScore *= 0.4;
      } else if (health.remainingUses >= 10) {
        reasons.push(`${health.remainingUses} uses remaining`);
      }

      // 2. Quality & Breakage Stability (30%)
      let qualityScore = 30;
      if (diag) {
        if (diag.recentBreakageStopsCount > 0) {
          qualityScore -= Math.min(20, diag.recentBreakageStopsCount * 10);
        } else if (diag.operationsCount > 0) {
          reasons.push("Zero recent wire breakages");
        }
        if (diag.recentThicknessSpreadMm !== null && diag.recentThicknessSpreadMm > 1.2) {
          qualityScore -= Math.min(10, (diag.recentThicknessSpreadMm - 1.2) * 8);
        }
      } else {
        reasons.push("Clean breakage history");
      }

      // 3. Pitch / Target Slab Thickness Match (15%)
      let thicknessScore = 10;
      const setThickness = Number(s.target_slab_thickness_mm ?? 20);
      if (input.targetSlabThicknessMm !== null && input.targetSlabThicknessMm !== undefined) {
        if (Math.abs(setThickness - input.targetSlabThicknessMm) < 0.5) {
          thicknessScore = 15;
          reasons.push(`Matches ${input.targetSlabThicknessMm} mm slab pitch`);
        } else {
          thicknessScore = 2;
        }
      }

      // 4. Inspection Recency & Coating Margin (10%)
      const coatingScore = (drumHealth.coatingLifePct / 100) * 6;
      const inspectionScore = s.last_inspected_at ? 4 : 1;
      if (s.last_inspected_at) {
        reasons.push("Inspected");
      }

      const totalScore = Math.round(
        clamp(useScore + qualityScore + thicknessScore + coatingScore + inspectionScore, 0, 100)
      );

      candidates.push({
        grooveSetId: health.grooveSetId,
        grooveSet: health.grooveSet,
        pitchMm: Number(s.pitch_mm ?? 22.5),
        targetSlabThicknessMm: setThickness,
        currentUses: health.currentUses,
        maxUses: health.maxUses,
        remainingUses: health.remainingUses,
        useWearPct: health.useWearPct,
        score: totalScore,
        riskTier: health.riskTier,
        reasons: reasons.length > 0 ? reasons : [`${health.remainingUses} uses left`],
      });
    }

    candidates.sort((a, b) => b.score - a.score || b.remainingUses - a.remainingUses || a.grooveSet - b.grooveSet);

    if (candidates.length === 0) {
      alerts.push({
        type: "no_eligible_sets",
        severity: "critical",
        messageEn: `No active or standby groove sets available on ${machineCode} — regroove or swap drum`,
        messageAr: `لا توجد مجموعات أخاديد جاهزة على الماكينة ${machineCode} — يلزم إعادة تخديد أو تبديل الرولر`,
      });
    }

    results.push({
      machineCode,
      drumId,
      drumSerial: drumHealth.serial,
      drumName: drum.name ?? drumHealth.serial,
      drumHealth,
      recommended: candidates[0] ?? null,
      backup: candidates[1] ?? null,
      candidates,
      alerts,
    });
  }

  return results;
}

export function computeGrooveCostAnalytics(
  drums: RollerDrumKpiRow[],
  events: GrooveEventSummary[]
): GrooveCostSummary {
  let totalPurchaseCost = 0;
  let totalServiceCost = 0;
  let totalFleetAreaM2 = 0;

  let totalRegrooveCost = 0;
  let regrooveCount = 0;
  let totalRecoatCost = 0;
  let recoatCount = 0;
  let totalRepairCost = 0;

  for (const ev of events) {
    const cost = Math.max(0, Number(ev.cost ?? 0));
    if (ev.event_type === "regroove") {
      totalRegrooveCost += cost;
      regrooveCount += 1;
    } else if (ev.event_type === "recoat") {
      totalRecoatCost += cost;
      recoatCount += 1;
    } else if (ev.event_type === "repair") {
      totalRepairCost += cost;
    }
  }

  const avgRegrooveCost = regrooveCount > 0 ? totalRegrooveCost / regrooveCount : null;
  const avgRecoatCost = recoatCount > 0 ? totalRecoatCost / recoatCount : null;

  const perDrum: DrumCostBreakdown[] = drums.map((d) => {
    const purchaseCost = Math.max(0, Number(d.purchase_cost ?? 0));
    const serviceCost = Math.max(0, Number(d.total_service_cost ?? 0));
    const lifecycleCost = purchaseCost + serviceCost;
    const totalAreaM2 = Math.max(0, Number(d.total_area_m2 ?? 0));

    totalPurchaseCost += purchaseCost;
    totalServiceCost += serviceCost;
    totalFleetAreaM2 += totalAreaM2;

    const amortizedCostPerM2 = totalAreaM2 > 0 ? lifecycleCost / totalAreaM2 : null;

    // Project end-of-life cost/m² based on remaining regrooves & avg area per completed regroove cycle
    const completedCycles = Math.max(1, Number(d.regroove_events_count ?? 0) + 1);
    const remainingRegrooves = Math.max(0, Number(d.estimated_regrooves_left ?? 0));
    let projectedCostPerM2AtEndOfLife: number | null = null;
    if (totalAreaM2 > 0) {
      const avgAreaPerCycle = totalAreaM2 / completedCycles;
      const projectedTotalArea = totalAreaM2 + remainingRegrooves * avgAreaPerCycle;
      const projectedFutureRegrooveCost = remainingRegrooves * (avgRegrooveCost ?? 0);
      projectedCostPerM2AtEndOfLife =
        projectedTotalArea > 0
          ? (lifecycleCost + projectedFutureRegrooveCost) / projectedTotalArea
          : null;
    }

    return {
      drumId: d.drum_id ?? 0,
      serial: d.serial ?? "—",
      purchaseCost,
      serviceCost,
      lifecycleCost,
      totalAreaM2,
      amortizedCostPerM2,
      projectedCostPerM2AtEndOfLife,
    };
  });

  const totalLifecycleCost = totalPurchaseCost + totalServiceCost;
  const fleetAmortizedCostPerM2 =
    totalFleetAreaM2 > 0 ? totalLifecycleCost / totalFleetAreaM2 : null;

  return {
    totalPurchaseCost,
    totalRegrooveCost,
    totalRecoatCost,
    totalRepairCost,
    totalServiceCost,
    totalLifecycleCost,
    regrooveCount,
    recoatCount,
    avgRegrooveCost,
    avgRecoatCost,
    totalFleetAreaM2,
    fleetAmortizedCostPerM2,
    perDrum,
  };
}

/**
 * Formats a Date into naive Africa/Cairo wall-clock ISO (`YYYY-MM-DDTHH:mm:ss`)
 * matching `operations.started_at` / `ended_at` storage conventions.
 */
export function formatCairoTimestamp(date: Date = new Date()): string {
  return new Intl.DateTimeFormat("sv-SE", {
    timeZone: "Africa/Cairo",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
  })
    .format(date)
    .replace(" ", "T");
}

export function validateRecoatDiameter(
  diameterAfterMm: number | null | undefined,
  minDiameterMm: number
): { ok: true } | { ok: false; message: string } {
  if (
    diameterAfterMm === null ||
    diameterAfterMm === undefined ||
    !Number.isFinite(diameterAfterMm)
  ) {
    return {
      ok: false,
      message: "Please enter the fresh coating diameter (mm) after recoating.",
    };
  }
  if (diameterAfterMm <= minDiameterMm) {
    return {
      ok: false,
      message: `Recoat diameter (${diameterAfterMm} mm) must be greater than minimum diameter (${minDiameterMm} mm).`,
    };
  }
  return { ok: true };
}

export interface GrooveSetUpdateInput {
  pitchMm: number;
  targetSlabThicknessMm: number;
  maxUses: number;
  manualOffsetUses: number;
  status: "active" | "standby" | "worn" | "regrooving" | "retired";
  hasWireDiameter: boolean;
  wireDiameterMm: number | null;
  hasNotes: boolean;
  notes: string;
  updatedAt: string;
}

export function buildGrooveSetUpdatePayload(input: GrooveSetUpdateInput) {
  const payload: {
    pitch_mm: number;
    target_slab_thickness_mm: number;
    max_uses: number;
    manual_offset_uses: number;
    status: GrooveSetUpdateInput["status"];
    updated_at: string;
    wire_diameter_mm?: number | null;
    notes?: string | null;
  } = {
    pitch_mm: input.pitchMm,
    target_slab_thickness_mm: input.targetSlabThicknessMm,
    max_uses: input.maxUses,
    manual_offset_uses: input.manualOffsetUses,
    status: input.status,
    updated_at: input.updatedAt,
  };

  if (input.hasWireDiameter) {
    payload.wire_diameter_mm = input.wireDiameterMm;
  }
  if (input.hasNotes) {
    payload.notes = input.notes.trim() || null;
  }

  return payload;
}
