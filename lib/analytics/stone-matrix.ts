export interface StoneMatrixBlockInput {
  operation_id: number;
  stone_name: string;
  stone_id?: number | null;
  length_mm?: number | null;
  width_mm?: number | null;
  height_mm?: number | null;
  slabs?: number | null;
  area_m2?: number | null;
}

export interface StoneMatrixOpInput {
  operation_id: number | null;
  status: string | null;
  hours: number | null;
  area_m2: number | null;
  line_m: number | null;
  power_used_kwh: number | null;
}

export interface StoneMatrixCostInput {
  operation_id: number | null;
  total_cost: number | null;
  estimated_revenue: number | null;
}

export interface StoneMatrixRow {
  key: string;
  stoneName: string;
  thicknessMm: number;
  hardness: number | null;
  opsCount: number;
  blocksCount: number;
  totalSlabs: number;
  totalAreaM2: number;
  allocatedHours: number;
  speedM2H: number | null;
  wirePerM2: number | null;
  kwhPerM2: number | null;
  costPerM2: number | null;
  marginPerM2: number | null;
  blockYieldM2PerM3: number | null;
}

const STANDARD_THICKNESSES = [15, 18, 20, 25, 30, 40, 50];

function snapThicknessMm(rawMm: number): number {
  let best = STANDARD_THICKNESSES[0];
  let bestDiff = Math.abs(rawMm - best);
  for (const t of STANDARD_THICKNESSES) {
    const diff = Math.abs(rawMm - t);
    if (diff < bestDiff) {
      best = t;
      bestDiff = diff;
    }
  }
  return best;
}

/**
 * Infers slab thickness (mm) for an operation_stones block using:
 * 1) Quality record target_thickness_mm for the operation (if logged)
 * 2) Geometric pitch: (width_mm / slabs) - kerf_mm snapped to standard stone thicknesses
 * 3) Plant default thickness fallback (e.g. 20mm)
 */
export function inferSlabThicknessMm(args: {
  qcTargetThicknessMm?: number | null;
  widthMm?: number | null;
  slabs?: number | null;
  kerfMm?: number;
  defaultThicknessMm?: number;
}): number {
  if (
    args.qcTargetThicknessMm !== null &&
    args.qcTargetThicknessMm !== undefined &&
    Number.isFinite(args.qcTargetThicknessMm) &&
    args.qcTargetThicknessMm >= 8 &&
    args.qcTargetThicknessMm <= 120
  ) {
    return Math.round(args.qcTargetThicknessMm);
  }
  const kerf = args.kerfMm ?? 7.3;
  if (
    args.widthMm &&
    args.widthMm > 0 &&
    args.slabs &&
    args.slabs > 0
  ) {
    const pitch = args.widthMm / args.slabs;
    const estThick = pitch - kerf;
    if (estThick >= 10 && estThick <= 80) {
      return snapThicknessMm(estThick);
    }
  }
  return args.defaultThicknessMm ?? 20;
}

/**
 * Builds the Stone-Type × Thickness Performance Matrix with pro-rata allocation
 * of hours, wire, power, cost, and revenue across multi-block operations.
 */
export function buildStonePerformanceMatrix(args: {
  blocks: StoneMatrixBlockInput[];
  ops: StoneMatrixOpInput[];
  costs: StoneMatrixCostInput[];
  qcThicknessByOp?: Map<number, number>;
  hardnessByStoneName?: Map<string, number | null>;
  kerfMm?: number;
  defaultThicknessMm?: number;
}): StoneMatrixRow[] {
  const opById = new Map<number, StoneMatrixOpInput>();
  for (const o of args.ops) {
    if (o.operation_id !== null && o.status === "completed") {
      opById.set(o.operation_id, o);
    }
  }
  const costByOp = new Map<number, StoneMatrixCostInput>();
  for (const c of args.costs) {
    if (c.operation_id !== null) costByOp.set(c.operation_id, c);
  }

  // Compute total block area per operation for pro-rata sharing
  const opBlockAreaSum = new Map<number, number>();
  for (const b of args.blocks) {
    if (!opById.has(b.operation_id)) continue;
    opBlockAreaSum.set(
      b.operation_id,
      (opBlockAreaSum.get(b.operation_id) ?? 0) + Math.max(0, b.area_m2 ?? 0)
    );
  }

  interface Acc {
    stoneName: string;
    thicknessMm: number;
    opIds: Set<number>;
    blocksCount: number;
    totalSlabs: number;
    totalAreaM2: number;
    allocatedHours: number;
    wireSum: number;
    wireArea: number;
    kwhSum: number;
    kwhArea: number;
    costSum: number;
    costArea: number;
    revSum: number;
    revArea: number;
    blockVolM3: number;
    blockVolArea: number;
  }

  const cells = new Map<string, Acc>();

  for (const b of args.blocks) {
    const op = opById.get(b.operation_id);
    if (!op) continue;
    const area = Math.max(0, b.area_m2 ?? 0);
    if (area <= 0) continue;

    const stoneName = (b.stone_name ?? "").trim() || "Unknown Stone";
    const thicknessMm = inferSlabThicknessMm({
      qcTargetThicknessMm: args.qcThicknessByOp?.get(b.operation_id),
      widthMm: b.width_mm,
      slabs: b.slabs,
      kerfMm: args.kerfMm,
      defaultThicknessMm: args.defaultThicknessMm,
    });
    const key = `${stoneName.toLowerCase()}::${thicknessMm}`;

    const totalOpArea = opBlockAreaSum.get(b.operation_id) || op.area_m2 || area;
    const share = totalOpArea > 0 ? Math.min(1, area / totalOpArea) : 1;

    const cur = cells.get(key) ?? {
      stoneName,
      thicknessMm,
      opIds: new Set<number>(),
      blocksCount: 0,
      totalSlabs: 0,
      totalAreaM2: 0,
      allocatedHours: 0,
      wireSum: 0,
      wireArea: 0,
      kwhSum: 0,
      kwhArea: 0,
      costSum: 0,
      costArea: 0,
      revSum: 0,
      revArea: 0,
      blockVolM3: 0,
      blockVolArea: 0,
    };

    cur.opIds.add(b.operation_id);
    cur.blocksCount += 1;
    cur.totalSlabs += b.slabs ?? 0;
    cur.totalAreaM2 += area;
    cur.allocatedHours += (op.hours ?? 0) * share;

    if (op.line_m !== null && op.line_m > 0) {
      cur.wireSum += op.line_m * share;
      cur.wireArea += area;
    }
    if (op.power_used_kwh !== null && op.power_used_kwh > 0) {
      cur.kwhSum += op.power_used_kwh * share;
      cur.kwhArea += area;
    }
    const cost = costByOp.get(b.operation_id);
    if (cost?.total_cost !== null && cost?.total_cost !== undefined && cost.total_cost > 0) {
      cur.costSum += cost.total_cost * share;
      cur.costArea += area;
    }
    if (
      cost?.estimated_revenue !== null &&
      cost?.estimated_revenue !== undefined &&
      cost.estimated_revenue > 0
    ) {
      cur.revSum += cost.estimated_revenue * share;
      cur.revArea += area;
    }
    if (b.length_mm && b.width_mm && b.height_mm) {
      const volM3 = (b.length_mm * b.width_mm * b.height_mm) / 1e9;
      if (volM3 > 0) {
        cur.blockVolM3 += volM3;
        cur.blockVolArea += area;
      }
    }

    cells.set(key, cur);
  }

  const rows: StoneMatrixRow[] = Array.from(cells.entries()).map(([key, c]) => {
    const costPerM2 = c.costArea > 0 ? c.costSum / c.costArea : null;
    const revPerM2 = c.revArea > 0 ? c.revSum / c.revArea : null;
    return {
      key,
      stoneName: c.stoneName,
      thicknessMm: c.thicknessMm,
      hardness: args.hardnessByStoneName?.get(c.stoneName.toLowerCase()) ?? null,
      opsCount: c.opIds.size,
      blocksCount: c.blocksCount,
      totalSlabs: c.totalSlabs,
      totalAreaM2: Math.round(c.totalAreaM2 * 100) / 100,
      allocatedHours: Math.round(c.allocatedHours * 100) / 100,
      speedM2H: c.allocatedHours > 0 ? c.totalAreaM2 / c.allocatedHours : null,
      wirePerM2: c.wireArea > 0 ? c.wireSum / c.wireArea : null,
      kwhPerM2: c.kwhArea > 0 ? c.kwhSum / c.kwhArea : null,
      costPerM2,
      marginPerM2:
        costPerM2 !== null && revPerM2 !== null ? revPerM2 - costPerM2 : null,
      blockYieldM2PerM3: c.blockVolM3 > 0 ? c.blockVolArea / c.blockVolM3 : null,
    };
  });

  rows.sort((a, b) => b.totalAreaM2 - a.totalAreaM2);
  return rows;
}
