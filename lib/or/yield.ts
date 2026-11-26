// =============================================================================
// OR-1: Cutting Yield & Multi-Thickness Mix Optimizer (Bounded Knapsack DP)
// =============================================================================

export interface ThicknessOption {
  thicknessMm: number;
  sellingPricePerM2: number;
  maxSlabs?: number;
}

export interface SingleThicknessYield {
  thicknessMm: number;
  slabCount: number;
  slabAreaM2: number;
  totalAreaM2: number;
  kerfWasteMm: number;
  kerfLossPct: number;
  leftoverMm: number;
  recoveryYieldPct: number;
  estimatedRevenue: number;
}

export interface ThicknessMixItem {
  thicknessMm: number;
  slabCount: number;
  areaM2: number;
  revenue: number;
}

export interface ThicknessMixResult {
  items: ThicknessMixItem[];
  totalSlabs: number;
  totalAreaM2: number;
  totalRevenue: number;
  usedWidthMm: number;
  leftoverMm: number;
  kerfLossPct: number;
}

/**
 * Exact marble block slicing yield for a single slab thickness `t` and diamond wire kerf `k`:
 *   slabCount = floor((blockWidthMm + kerfMm) / (thicknessMm + kerfMm))
 *   slabAreaM2 = (blockLengthMm * blockHeightMm) / 1,000,000
 */
export function calculateBlockYield(args: {
  lengthMm: number;
  widthMm: number;
  heightMm: number;
  thicknessMm: number;
  kerfMm?: number;
  sellingPricePerM2?: number;
}): SingleThicknessYield {
  const kerf = Math.max(0.5, args.kerfMm ?? 7.3);
  const t = Math.max(5, args.thicknessMm);
  const slabCount = Math.max(0, Math.floor((args.widthMm + kerf) / (t + kerf)));
  const slabAreaM2 = (args.lengthMm * args.heightMm) / 1_000_000;
  const totalAreaM2 = slabCount * slabAreaM2;
  const cuts = Math.max(0, slabCount - 1);
  const kerfWasteMm = cuts * kerf;
  const usedMm = slabCount * t + kerfWasteMm;
  const leftoverMm = Math.max(0, args.widthMm - usedMm);
  const kerfLossPct = (kerf / (t + kerf)) * 100;
  const recoveryYieldPct =
    args.widthMm > 0 ? ((slabCount * t) / args.widthMm) * 100 : 0;

  return {
    thicknessMm: t,
    slabCount,
    slabAreaM2,
    totalAreaM2,
    kerfWasteMm,
    kerfLossPct,
    leftoverMm,
    recoveryYieldPct,
    estimatedRevenue: totalAreaM2 * (args.sellingPricePerM2 ?? 68),
  };
}

/**
 * Dynamic-programming bounded knapsack over candidate slab thicknesses (e.g. 20mm, 30mm, 40mm)
 * maximizing total block revenue within `widthMm` accounting for wire kerf between every slab.
 */
export function optimizeThicknessMix(args: {
  lengthMm: number;
  widthMm: number;
  heightMm: number;
  kerfMm?: number;
  options: ThicknessOption[];
}): ThicknessMixResult {
  const kerf = Math.max(0.5, args.kerfMm ?? 7.3);
  const slabAreaM2 = (args.lengthMm * args.heightMm) / 1_000_000;
  // Scale to integer 0.5mm units for exact DP
  const scale = 2;
  const cap = Math.max(0, Math.floor((args.widthMm + kerf) * scale));

  const validOpts = args.options.filter(
    (o) => o.thicknessMm >= 5 && o.sellingPricePerM2 >= 0
  );
  if (validOpts.length === 0 || cap === 0) {
    return {
      items: [],
      totalSlabs: 0,
      totalAreaM2: 0,
      totalRevenue: 0,
      usedWidthMm: 0,
      leftoverMm: args.widthMm,
      kerfLossPct: 0,
    };
  }

  const dp = new Float64Array(cap + 1);
  const choice = new Int32Array(cap + 1).fill(-1);

  for (let w = 1; w <= cap; w++) {
    dp[w] = dp[w - 1];
    choice[w] = -2; // carry from w-1
    for (let i = 0; i < validOpts.length; i++) {
      const step = Math.round((validOpts[i].thicknessMm + kerf) * scale);
      if (step <= w) {
        const val = dp[w - step] + slabAreaM2 * validOpts[i].sellingPricePerM2;
        if (val > dp[w] + 1e-9) {
          dp[w] = val;
          choice[w] = i;
        }
      }
    }
  }

  // Reconstruct counts
  const counts = new Map<number, number>();
  let cur = cap;
  while (cur > 0) {
    const c = choice[cur];
    if (c === -2) {
      cur -= 1;
    } else if (c >= 0) {
      counts.set(c, (counts.get(c) ?? 0) + 1);
      const step = Math.round((validOpts[c].thicknessMm + kerf) * scale);
      cur -= step;
    } else {
      break;
    }
  }

  const items: ThicknessMixItem[] = [];
  let totalSlabs = 0;
  let totalSlabMm = 0;
  for (const [idx, count] of counts.entries()) {
    const opt = validOpts[idx];
    const areaM2 = count * slabAreaM2;
    totalSlabs += count;
    totalSlabMm += count * opt.thicknessMm;
    items.push({
      thicknessMm: opt.thicknessMm,
      slabCount: count,
      areaM2,
      revenue: areaM2 * opt.sellingPricePerM2,
    });
  }
  items.sort((a, b) => a.thicknessMm - b.thicknessMm);

  const totalAreaM2 = totalSlabs * slabAreaM2;
  const totalRevenue = items.reduce((a, it) => a + it.revenue, 0);
  const kerfTotalMm = Math.max(0, totalSlabs - 1) * kerf;
  const usedWidthMm = totalSlabMm + kerfTotalMm;
  const leftoverMm = Math.max(0, args.widthMm - usedWidthMm);
  const kerfLossPct =
    usedWidthMm > 0 ? (kerfTotalMm / usedWidthMm) * 100 : 0;

  return {
    items,
    totalSlabs,
    totalAreaM2,
    totalRevenue,
    usedWidthMm,
    leftoverMm,
    kerfLossPct,
  };
}
