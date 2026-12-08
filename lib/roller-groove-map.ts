/**
 * Pure engineering & mathematical engine for 4-drum × 736-groove × 6-set
 * multiwire saw roller assemblies (Changsha Beto blueprint `DX3623J.80.5-22`).
 */

export type DrumUnitPosition =
  | "right_upper"
  | "left_upper"
  | "left_lower"
  | "right_lower";

export type GrooveConditionStatus =
  | "healthy"
  | "worn"
  | "chipped"
  | "blocked"
  | "repaired";

export interface DrumUnitSpec {
  id: number;
  assembly_drum_id: number;
  position: DrumUnitPosition;
  label: string;
  unit_serial: string | null;
  set1_start_groove: number;
  current_diameter_mm: number | null;
  status: string;
  notes?: string | null;
}

export interface GrooveStateRecord {
  id?: number;
  drum_unit_id: number;
  groove_no: number;
  status: GrooveConditionStatus;
  measured_depth_mm: number | null;
  last_operation_id?: number | null;
  notes: string | null;
  updated_by: string | null;
  updated_at: string | null;
}

export interface WearOperationInput {
  operation_id: number;
  groove_set: number | null;
  slabs: number | null;
  status: string | null;
  started_at: string | null;
  block_center_offset_grooves?: number | null;
}

export interface SetWearMeta {
  maxUses: number;
  lastRegroovedAt: string | null;
  status?: string;
}

export const DX3623J_80_SPEC = {
  drawingNo: "DX3623J.80.5-22",
  manufacturer: "Changsha Beto New Material Technology Co., Ltd",
  initialDiameterMm: 330,
  coreDiameterMm: 273,
  minDiameterMm: 290,
  totalLengthMm: 2410,
  totalLengthTolMm: 0.05,
  coatingLengthMm: 2300,
  endFaceMarginMm: 55,
  endFaceMarginTolMm: 0.05,
  firstGrooveOffsetMm: 10,
  firstGrooveOffsetTolMm: 0.05,
  groovedSpanMm: 2278.5, // 735 * 3.10
  slotPitchMm: 3.1,
  slotPitchTolMm: 0.02,
  totalGrooves: 736,
  grooveDepthMm: 1.2,
  grooveDepthTolMm: 0.01,
  grooveAngleDeg: 75,
  grooveRadiusMm: 0.35,
  grooveRadiusTolMm: 0.01,
  maxRunoutMm: 0.04,
  setPiecesCount: 4,
  setDiameterTolMm: 0.02,
  balanceGrade: "G2.5 (ISO 1940-1)",
  minTaperContactPct: 80,
  defaultWireDiameterMm: 0.6,
  defaultRegrooveLossMm: 2.8,
  defaultGrooveSetsCount: 6,
  defaultWireSpacingMm: 18.6, // 6 * 3.1
  defaultSlabThicknessMm: 18,
} as const;

export const DRUM_UNIT_ORDER: readonly DrumUnitPosition[] = [
  "right_upper",
  "left_upper",
  "left_lower",
  "right_lower",
] as const;

export const DEFAULT_DRUM_UNIT_DEFS: Record<
  DrumUnitPosition,
  { labelEn: string; labelAr: string; shortCode: string; defaultOffset: number }
> = {
  right_upper: {
    labelEn: "Right Upper Drum",
    labelAr: "البكرة العلوية يمين",
    shortCode: "RU",
    defaultOffset: 1,
  },
  left_upper: {
    labelEn: "Left Upper Drum",
    labelAr: "البكرة العلوية شمال",
    shortCode: "LU",
    defaultOffset: 3,
  },
  left_lower: {
    labelEn: "Left Lower Drum",
    labelAr: "البكرة السفلية شمال",
    shortCode: "LL",
    defaultOffset: 5,
  },
  right_lower: {
    labelEn: "Right Lower Drum",
    labelAr: "البكرة السفلية يمين",
    shortCode: "RL",
    defaultOffset: 5,
  },
};

export const CONFLICT_STATUSES = new Set<GrooveConditionStatus>([
  "chipped",
  "blocked",
  "worn",
]);

/**
 * Builds synthetic default 4-drum units in-memory when a drum assembly
 * does not yet have persisted `roller_drum_units` rows (pre-migration fallback).
 */
export function buildDefaultDrumUnits(
  assemblyDrumId: number,
  assemblySerial: string,
  currentDiameterMm: number | null = DX3623J_80_SPEC.initialDiameterMm
): DrumUnitSpec[] {
  return DRUM_UNIT_ORDER.map((position, idx) => {
    const def = DEFAULT_DRUM_UNIT_DEFS[position];
    return {
      id: -(idx + 1),
      assembly_drum_id: assemblyDrumId,
      position,
      label: def.labelEn,
      unit_serial: `${assemblySerial}-${def.shortCode}`,
      set1_start_groove: def.defaultOffset,
      current_diameter_mm: currentDiameterMm,
      status: "active",
      notes: null,
    };
  });
}

/**
 * Returns the exact physical axial coordinates (in mm) of groove `grooveNo` (1-based)
 * per Changsha Beto drawing `DX3623J.80.5-22`.
 */
export function getGroovePhysicalPositionMm(
  grooveNo: number,
  spec: {
    slotPitchMm?: number;
    firstGrooveOffsetMm?: number;
    endFaceMarginMm?: number;
  } = {}
): { fromCoatingEdgeMm: number; fromEndFaceMm: number } {
  const pitch = spec.slotPitchMm ?? DX3623J_80_SPEC.slotPitchMm;
  const firstOffset =
    spec.firstGrooveOffsetMm ?? DX3623J_80_SPEC.firstGrooveOffsetMm;
  const endFaceMargin = spec.endFaceMarginMm ?? DX3623J_80_SPEC.endFaceMarginMm;
  const g = Math.max(1, Math.floor(grooveNo));
  const fromCoatingEdgeMm =
    Math.round((firstOffset + (g - 1) * pitch) * 100) / 100;
  const fromEndFaceMm =
    Math.round((endFaceMargin + fromCoatingEdgeMm) * 100) / 100;
  return { fromCoatingEdgeMm, fromEndFaceMm };
}

/**
 * Computes the 1-based starting groove number (1..setsCount) for `setNumber`
 * on a drum whose Set 1 begins at `set1StartGroove`.
 */
export function getSetStartGroove(
  set1StartGroove: number,
  setNumber: number,
  setsCount: number = DX3623J_80_SPEC.defaultGrooveSetsCount
): number {
  const safeSets = Math.max(1, Math.floor(setsCount));
  const offset = ((Math.floor(set1StartGroove) - 1) % safeSets + safeSets) % safeSets;
  const s = ((Math.floor(setNumber) - 1) % safeSets + safeSets) % safeSets;
  return ((offset + s) % safeSets) + 1;
}

/**
 * Returns all 1-based physical groove numbers (1..totalGrooves) belonging to `setNumber`
 * on a drum with `set1StartGroove`.
 * For 736 grooves & 6 sets: starts 1..4 yield 123 grooves; starts 5..6 yield 122 grooves.
 */
export function getGroovesForSet(
  set1StartGroove: number,
  setNumber: number,
  totalGrooves: number = DX3623J_80_SPEC.totalGrooves,
  setsCount: number = DX3623J_80_SPEC.defaultGrooveSetsCount
): number[] {
  const safeSets = Math.max(1, Math.floor(setsCount));
  const safeTotal = Math.max(1, Math.floor(totalGrooves));
  const start = getSetStartGroove(set1StartGroove, setNumber, safeSets);
  const result: number[] = [];
  for (let g = start; g <= safeTotal; g += safeSets) {
    result.push(g);
  }
  return result;
}

/**
 * Inverse mapping: given any 1-based physical groove number `grooveNo`,
 * returns which Set (1..setsCount) it belongs to on a drum with `set1StartGroove`.
 */
export function getSetForGroove(
  set1StartGroove: number,
  grooveNo: number,
  setsCount: number = DX3623J_80_SPEC.defaultGrooveSetsCount
): number {
  const safeSets = Math.max(1, Math.floor(setsCount));
  const diff = Math.floor(grooveNo) - Math.floor(set1StartGroove);
  return (((diff % safeSets) + safeSets) % safeSets) + 1;
}

export interface CenteredBlockSlice {
  activeGrooves: number[];
  startIndexInSet: number;
  endIndexInSet: number;
  leftUnusedGrooves: number;
  rightUnusedGrooves: number;
  firstGrooveNo: number;
  lastGrooveNo: number;
  spanMm: number;
}

/**
 * Computes the centered slice of grooves within a Set for a marble block
 * placed in the center of the roller (with optional manual shift in grooves).
 */
export function computeCenteredBlockSlice(params: {
  setGrooves: number[];
  slabsCount: number;
  centerOffsetGrooves?: number;
  slotPitchMm?: number;
  setsCount?: number;
}): CenteredBlockSlice {
  const { setGrooves } = params;
  const totalInSet = setGrooves.length;
  if (totalInSet === 0) {
    return {
      activeGrooves: [],
      startIndexInSet: 0,
      endIndexInSet: -1,
      leftUnusedGrooves: 0,
      rightUnusedGrooves: 0,
      firstGrooveNo: 0,
      lastGrooveNo: 0,
      spanMm: 0,
    };
  }

  const k = Math.max(1, Math.min(totalInSet, Math.round(params.slabsCount)));
  const baseStart = Math.floor((totalInSet - k) / 2);
  const shift = Math.round(params.centerOffsetGrooves ?? 0);
  const maxStart = totalInSet - k;
  const startIdx = Math.max(0, Math.min(maxStart, baseStart + shift));
  const activeGrooves = setGrooves.slice(startIdx, startIdx + k);
  const wireSpacingMm =
    (params.setsCount ?? DX3623J_80_SPEC.defaultGrooveSetsCount) *
    (params.slotPitchMm ?? DX3623J_80_SPEC.slotPitchMm);
  const spanMm =
    activeGrooves.length > 1
      ? Math.round((activeGrooves.length - 1) * wireSpacingMm * 100) / 100
      : 0;

  return {
    activeGrooves,
    startIndexInSet: startIdx,
    endIndexInSet: startIdx + k - 1,
    leftUnusedGrooves: startIdx,
    rightUnusedGrooves: totalInSet - (startIdx + k),
    firstGrooveNo: activeGrooves[0],
    lastGrooveNo: activeGrooves[activeGrooves.length - 1],
    spanMm,
  };
}

/**
 * Converts a marble block width in cm into an estimated slab count
 * using the set's center-to-center wire spacing (default 6 × 3.1 = 18.6 mm).
 */
export function estimateSlabsFromBlockWidthCm(
  blockWidthCm: number,
  slotPitchMm: number = DX3623J_80_SPEC.slotPitchMm,
  setsCount: number = DX3623J_80_SPEC.defaultGrooveSetsCount
): number {
  const widthMm = Math.max(0, blockWidthCm * 10);
  const wireSpacingMm = Math.max(0.1, slotPitchMm * setsCount);
  return Math.max(1, Math.round(widthMm / wireSpacingMm));
}

export interface GrooveCellMetrics {
  grooveNo: number;
  setNo: number;
  fromCoatingEdgeMm: number;
  cutCount: number;
  wearPct: number;
  manualStatus: GrooveConditionStatus;
  measuredDepthMm: number | null;
  notes: string | null;
  updatedBy: string | null;
}

export interface DrumUnitHeatmap {
  unit: DrumUnitSpec;
  grooves: GrooveCellMetrics[];
  centerZoneAvgCuts: number;
  edgeZoneAvgCuts: number;
  maxCuts: number;
  defectCount: number;
  defectsBySet: Record<number, number>;
}

export interface DrumAssemblyHeatmap {
  byUnit: Record<DrumUnitPosition, DrumUnitHeatmap>;
  orderedUnits: DrumUnitHeatmap[];
  totalDefects: number;
  centerDefectsBySet: Record<number, number>;
}

function parseIsoMs(iso: string | null | undefined): number | null {
  if (!iso) return null;
  const normalized = iso.includes("T") ? iso : iso.replace(" ", "T");
  const hasTz = /(Z|[+-]\d{2}:?\d{2})$/i.test(normalized);
  const ms = Date.parse(hasTz ? normalized : `${normalized}Z`);
  return Number.isNaN(ms) ? null : ms;
}

/**
 * Computes per-drum × per-groove wear heatmaps driven by centered-block operations
 * merged with sparse manual groove states.
 */
export function computeDrumWearHeatmap(params: {
  units: DrumUnitSpec[];
  operations: WearOperationInput[];
  grooveStates: GrooveStateRecord[];
  setMetaByNumber?: Record<number, SetWearMeta>;
  totalGrooves?: number;
  setsCount?: number;
  slotPitchMm?: number;
  firstGrooveOffsetMm?: number;
  endFaceMarginMm?: number;
}): DrumAssemblyHeatmap {
  const totalGrooves = Math.max(
    1,
    Math.floor(params.totalGrooves ?? DX3623J_80_SPEC.totalGrooves)
  );
  const setsCount = Math.max(
    1,
    Math.floor(params.setsCount ?? DX3623J_80_SPEC.defaultGrooveSetsCount)
  );
  const setMetaByNumber = params.setMetaByNumber ?? {};

  // Index sparse groove states by `${drum_unit_id}:${groove_no}`
  const stateMap = new Map<string, GrooveStateRecord>();
  for (const st of params.grooveStates) {
    stateMap.set(`${st.drum_unit_id}:${st.groove_no}`, st);
  }

  // Center zone = middle 50% of the roller (25%..75%)
  const centerStart = Math.floor(totalGrooves * 0.25) + 1;
  const centerEnd = Math.ceil(totalGrooves * 0.75);

  const byUnit = {} as Record<DrumUnitPosition, DrumUnitHeatmap>;
  const centerDefectsBySet: Record<number, number> = {};
  for (let s = 1; s <= setsCount; s++) centerDefectsBySet[s] = 0;

  let totalDefects = 0;

  for (const unit of params.units) {
    const cutCounts = new Int32Array(totalGrooves);

    // Precompute grooves per set for this drum unit
    const setGroovesCache = new Map<number, number[]>();
    for (let s = 1; s <= setsCount; s++) {
      setGroovesCache.set(
        s,
        getGroovesForSet(unit.set1_start_groove, s, totalGrooves, setsCount)
      );
    }

    for (const op of params.operations) {
      if (op.status === "aborted") continue;
      if (op.groove_set === null || op.groove_set < 1 || op.groove_set > setsCount) {
        continue;
      }

      const meta = setMetaByNumber[op.groove_set];
      if (meta?.lastRegroovedAt && op.started_at) {
        const opMs = parseIsoMs(op.started_at);
        const regrooveMs = parseIsoMs(meta.lastRegroovedAt);
        if (opMs !== null && regrooveMs !== null && opMs <= regrooveMs) {
          continue;
        }
      }

      const setGrooves = setGroovesCache.get(op.groove_set) ?? [];
      if (setGrooves.length === 0) continue;

      const slabs =
        op.slabs !== null && Number.isFinite(op.slabs) && op.slabs > 0
          ? op.slabs
          : setGrooves.length;

      const slice = computeCenteredBlockSlice({
        setGrooves,
        slabsCount: slabs,
        centerOffsetGrooves: op.block_center_offset_grooves ?? 0,
        slotPitchMm: params.slotPitchMm,
        setsCount,
      });

      for (const gNo of slice.activeGrooves) {
        cutCounts[gNo - 1] += 1;
      }
    }

    const grooves: GrooveCellMetrics[] = new Array(totalGrooves);
    const defectsBySet: Record<number, number> = {};
    for (let s = 1; s <= setsCount; s++) defectsBySet[s] = 0;

    let centerSum = 0;
    let centerCount = 0;
    let edgeSum = 0;
    let edgeCount = 0;
    let maxCuts = 0;
    let defectCount = 0;

    for (let i = 0; i < totalGrooves; i++) {
      const grooveNo = i + 1;
      const setNo = getSetForGroove(unit.set1_start_groove, grooveNo, setsCount);
      const cutCount = cutCounts[i];
      if (cutCount > maxCuts) maxCuts = cutCount;

      if (grooveNo >= centerStart && grooveNo <= centerEnd) {
        centerSum += cutCount;
        centerCount += 1;
      } else {
        edgeSum += cutCount;
        edgeCount += 1;
      }

      const st = stateMap.get(`${unit.id}:${grooveNo}`);
      const manualStatus: GrooveConditionStatus = st?.status ?? "healthy";
      if (CONFLICT_STATUSES.has(manualStatus)) {
        defectCount += 1;
        totalDefects += 1;
        defectsBySet[setNo] = (defectsBySet[setNo] ?? 0) + 1;
        if (grooveNo >= centerStart && grooveNo <= centerEnd) {
          centerDefectsBySet[setNo] = (centerDefectsBySet[setNo] ?? 0) + 1;
        }
      }

      const maxUses = Math.max(1, setMetaByNumber[setNo]?.maxUses ?? 30);
      const wearPct = Math.min(100, Math.round((cutCount / maxUses) * 1000) / 10);
      const pos = getGroovePhysicalPositionMm(grooveNo, {
        slotPitchMm: params.slotPitchMm,
        firstGrooveOffsetMm: params.firstGrooveOffsetMm,
        endFaceMarginMm: params.endFaceMarginMm,
      });

      grooves[i] = {
        grooveNo,
        setNo,
        fromCoatingEdgeMm: pos.fromCoatingEdgeMm,
        cutCount,
        wearPct,
        manualStatus,
        measuredDepthMm: st?.measured_depth_mm ?? null,
        notes: st?.notes ?? null,
        updatedBy: st?.updated_by ?? null,
      };
    }

    byUnit[unit.position] = {
      unit,
      grooves,
      centerZoneAvgCuts:
        centerCount > 0 ? Math.round((centerSum / centerCount) * 100) / 100 : 0,
      edgeZoneAvgCuts:
        edgeCount > 0 ? Math.round((edgeSum / edgeCount) * 100) / 100 : 0,
      maxCuts,
      defectCount,
      defectsBySet,
    };
  }

  const orderedUnits = DRUM_UNIT_ORDER.map((pos) => byUnit[pos]).filter(Boolean);

  return {
    byUnit,
    orderedUnits,
    totalDefects,
    centerDefectsBySet,
  };
}

export interface CutPlanConflict {
  position: DrumUnitPosition;
  unitLabel: string;
  grooveNo: number;
  status: GrooveConditionStatus;
  fromCoatingEdgeMm: number;
  notes: string | null;
}

export interface CutPlanUnitSlice {
  position: DrumUnitPosition;
  unit: DrumUnitSpec;
  startGroove: number;
  setCapacity: number;
  slice: CenteredBlockSlice;
  conflicts: CutPlanConflict[];
}

export interface SetRankingCandidate {
  setNumber: number;
  conflictCount: number;
  avgWearPct: number;
}

export interface CutPlanEvaluation {
  setNumber: number;
  slabsCount: number;
  centerOffsetGrooves: number;
  unitSlices: CutPlanUnitSlice[];
  conflicts: CutPlanConflict[];
  isClear: boolean;
  recommendedSet: number;
  setRankings: SetRankingCandidate[];
}

/**
 * Evaluates a planned centered-block cut on a selected Set across all 4 drums:
 * computes exact active groove ranges, detects any damaged grooves inside the
 * centered block window, and ranks all Sets to recommend the cleanest option.
 */
export function evaluateCutPlan(params: {
  units: DrumUnitSpec[];
  setNumber: number;
  slabsCount: number;
  centerOffsetGrooves?: number;
  grooveStates: GrooveStateRecord[];
  operations?: WearOperationInput[];
  setMetaByNumber?: Record<number, SetWearMeta>;
  totalGrooves?: number;
  setsCount?: number;
  slotPitchMm?: number;
}): CutPlanEvaluation {
  const totalGrooves = Math.max(
    1,
    Math.floor(params.totalGrooves ?? DX3623J_80_SPEC.totalGrooves)
  );
  const setsCount = Math.max(
    1,
    Math.floor(params.setsCount ?? DX3623J_80_SPEC.defaultGrooveSetsCount)
  );
  const selectedSet = Math.max(1, Math.min(setsCount, Math.floor(params.setNumber)));
  const centerOffsetGrooves = Math.round(params.centerOffsetGrooves ?? 0);

  const heatmap = computeDrumWearHeatmap({
    units: params.units,
    operations: params.operations ?? [],
    grooveStates: params.grooveStates,
    setMetaByNumber: params.setMetaByNumber,
    totalGrooves,
    setsCount,
    slotPitchMm: params.slotPitchMm,
  });

  function evaluateForSet(s: number) {
    const unitSlices: CutPlanUnitSlice[] = [];
    const conflicts: CutPlanConflict[] = [];
    let wearSum = 0;
    let wearCount = 0;

    for (const unit of params.units) {
      const setGrooves = getGroovesForSet(
        unit.set1_start_groove,
        s,
        totalGrooves,
        setsCount
      );
      const slice = computeCenteredBlockSlice({
        setGrooves,
        slabsCount: params.slabsCount,
        centerOffsetGrooves,
        slotPitchMm: params.slotPitchMm,
        setsCount,
      });

      const unitMap = heatmap.byUnit[unit.position];
      const unitConflicts: CutPlanConflict[] = [];

      for (const gNo of slice.activeGrooves) {
        const cell = unitMap?.grooves[gNo - 1];
        if (!cell) continue;
        wearSum += cell.wearPct;
        wearCount += 1;

        if (CONFLICT_STATUSES.has(cell.manualStatus)) {
          const conflict: CutPlanConflict = {
            position: unit.position,
            unitLabel: unit.label,
            grooveNo: gNo,
            status: cell.manualStatus,
            fromCoatingEdgeMm: cell.fromCoatingEdgeMm,
            notes: cell.notes,
          };
          unitConflicts.push(conflict);
          conflicts.push(conflict);
        }
      }

      unitSlices.push({
        position: unit.position,
        unit,
        startGroove: getSetStartGroove(unit.set1_start_groove, s, setsCount),
        setCapacity: setGrooves.length,
        slice,
        conflicts: unitConflicts,
      });
    }

    const avgWearPct =
      wearCount > 0 ? Math.round((wearSum / wearCount) * 10) / 10 : 0;

    return { unitSlices, conflicts, avgWearPct };
  }

  const chosen = evaluateForSet(selectedSet);
  const setRankings: SetRankingCandidate[] = [];

  for (let s = 1; s <= setsCount; s++) {
    const res = s === selectedSet ? chosen : evaluateForSet(s);
    setRankings.push({
      setNumber: s,
      conflictCount: res.conflicts.length,
      avgWearPct: res.avgWearPct,
    });
  }

  const sortedRankings = [...setRankings].sort((a, b) => {
    if (a.conflictCount !== b.conflictCount) return a.conflictCount - b.conflictCount;
    if (a.avgWearPct !== b.avgWearPct) return a.avgWearPct - b.avgWearPct;
    return a.setNumber - b.setNumber;
  });

  return {
    setNumber: selectedSet,
    slabsCount: params.slabsCount,
    centerOffsetGrooves,
    unitSlices: chosen.unitSlices,
    conflicts: chosen.conflicts,
    isClear: chosen.conflicts.length === 0,
    recommendedSet: sortedRankings[0]?.setNumber ?? selectedSet,
    setRankings: sortedRankings,
  };
}

/**
 * Parses operator groove selection strings like `"368"`, `"360-370"`, or `"1, 7, 13"`
 * into a sorted, deduplicated array of valid 1-based groove numbers.
 */
export function parseGrooveRangeInput(
  raw: string,
  maxGrooves: number = DX3623J_80_SPEC.totalGrooves
): number[] {
  const out = new Set<number>();
  const parts = raw
    .split(/[,;\s]+/)
    .map((p) => p.trim())
    .filter(Boolean);

  for (const part of parts) {
    const rangeMatch = /^(\d+)\s*[-–]\s*(\d+)$/.exec(part);
    if (rangeMatch) {
      const a = Number.parseInt(rangeMatch[1], 10);
      const b = Number.parseInt(rangeMatch[2], 10);
      if (Number.isFinite(a) && Number.isFinite(b)) {
        const lo = Math.max(1, Math.min(a, b));
        const hi = Math.min(maxGrooves, Math.max(a, b));
        for (let g = lo; g <= hi; g++) out.add(g);
      }
      continue;
    }

    const single = Number.parseInt(part, 10);
    if (Number.isFinite(single) && single >= 1 && single <= maxGrooves) {
      out.add(single);
    }
  }

  return Array.from(out).sort((a, b) => a - b);
}
