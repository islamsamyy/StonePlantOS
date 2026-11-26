// =============================================================================
// OR-2: Order-to-Block Allocation Optimizer
// OR-4: Commercial Quote & Pricing Engine
// =============================================================================

import { calculateBlockYield } from "./yield";

export interface YardBlockInput {
  id: number;
  blockCode: string;
  stoneName: string;
  lengthMm: number;
  widthMm: number;
  heightMm: number;
  purchaseCost: number;
}

export interface OpenOrderLineInput {
  lineId: number;
  orderNumber: string;
  stoneName: string;
  thicknessMm: number;
  remainingAreaM2: number;
  unitPricePerM2: number;
  dueDate: string | null;
}

export interface BlockAllocationMatch {
  blockId: number;
  blockCode: string;
  orderLineId: number;
  orderNumber: string;
  stoneName: string;
  yieldAreaM2: number;
  assignedAreaM2: number;
  surplusAreaM2: number;
  estimatedMargin: number;
}

/**
 * Matches `in_yard` raw blocks to open order lines prioritizing:
 *   1. Exact stone variety match
 *   2. Earliest due date
 *   3. Highest net contribution margin (order value - block purchase cost)
 */
export function optimizeBlockAllocation(args: {
  blocks: YardBlockInput[];
  orderLines: OpenOrderLineInput[];
  kerfMm?: number;
  conversionCostPerM2?: number;
}): {
  matches: BlockAllocationMatch[];
  unfulfilledAreaM2: number;
  totalEstimatedMargin: number;
} {
  const kerf = args.kerfMm ?? 7.3;
  const convCost = args.conversionCostPerM2 ?? 20;

  // Sort open order lines by earliest due date, then highest unit price
  const sortedLines = [...args.orderLines]
    .filter((l) => l.remainingAreaM2 > 0)
    .sort((a, b) => {
      const da = a.dueDate ?? "9999-12-31";
      const db = b.dueDate ?? "9999-12-31";
      if (da !== db) return da.localeCompare(db);
      return b.unitPricePerM2 - a.unitPricePerM2;
    });

  const usedBlocks = new Set<number>();
  const matches: BlockAllocationMatch[] = [];
  let unfulfilledAreaM2 = 0;

  for (const line of sortedLines) {
    let needed = line.remainingAreaM2;
    const lineStoneLower = line.stoneName.trim().toLowerCase();

    while (needed > 0.5) {
      let bestBlock: YardBlockInput | null = null;
      let bestYieldM2 = 0;
      let bestScore = -Infinity;

      for (const b of args.blocks) {
        if (usedBlocks.has(b.id)) continue;
        const bStone = b.stoneName.trim().toLowerCase();
        if (
          lineStoneLower !== "mixed / any stone" &&
          lineStoneLower !== "any" &&
          bStone !== lineStoneLower
        ) {
          continue;
        }

        const y = calculateBlockYield({
          lengthMm: b.lengthMm,
          widthMm: b.widthMm,
          heightMm: b.heightMm,
          thicknessMm: line.thicknessMm,
          kerfMm: kerf,
          sellingPricePerM2: line.unitPricePerM2,
        });
        if (y.totalAreaM2 <= 0) continue;

        const assigned = Math.min(needed, y.totalAreaM2);
        const surplus = Math.max(0, y.totalAreaM2 - assigned);
        const margin =
          assigned * (line.unitPricePerM2 - convCost) - b.purchaseCost;
        // Prefer tight fit (low surplus) and high margin
        const score = margin - surplus * 4;
        if (score > bestScore) {
          bestScore = score;
          bestBlock = b;
          bestYieldM2 = y.totalAreaM2;
        }
      }

      if (!bestBlock) break;
      usedBlocks.add(bestBlock.id);
      const assigned = Math.min(needed, bestYieldM2);
      const surplus = Math.max(0, bestYieldM2 - assigned);
      const estimatedMargin =
        assigned * (line.unitPricePerM2 - convCost) - bestBlock.purchaseCost;

      matches.push({
        blockId: bestBlock.id,
        blockCode: bestBlock.blockCode,
        orderLineId: line.lineId,
        orderNumber: line.orderNumber,
        stoneName: bestBlock.stoneName,
        yieldAreaM2: bestYieldM2,
        assignedAreaM2: assigned,
        surplusAreaM2: surplus,
        estimatedMargin,
      });

      needed = Math.max(0, needed - assigned);
    }

    unfulfilledAreaM2 += needed;
  }

  return {
    matches,
    unfulfilledAreaM2,
    totalEstimatedMargin: matches.reduce((a, m) => a + m.estimatedMargin, 0),
  };
}

export interface QuoteInput {
  stoneName: string;
  areaM2: number;
  thicknessMm: number;
  targetMarginPct: number;
  expectedRateM2H: number;
  expectedWirePerM2: number;
  expectedKwhPerM2: number;
  wirePricePerM: number;
  electricityPricePerKwh: number;
  labourRatePerH: number;
  depreciationPerH: number;
  blockCostPerM3: number;
  kerfMm?: number;
}

export interface QuoteOutput {
  estimatedHours: number;
  wireCost: number;
  powerCost: number;
  labourCost: number;
  depreciationCost: number;
  materialCost: number;
  totalCost: number;
  breakEvenPricePerM2: number;
  recommendedPricePerM2: number;
  recommendedTotalQuote: number;
  expectedProfit: number;
}

export function computeCommercialQuote(input: QuoteInput): QuoteOutput {
  const area = Math.max(0.1, input.areaM2);
  const rate = Math.max(0.5, input.expectedRateM2H);
  const estimatedHours = area / rate;
  const kerf = input.kerfMm ?? 7.3;

  // Volume m³ consumed per m² of slabs = (thickness + kerf) / 1000
  const volumeM3 = area * ((input.thicknessMm + kerf) / 1000);
  const materialCost = volumeM3 * Math.max(0, input.blockCostPerM3);
  const wireCost = area * Math.max(0, input.expectedWirePerM2) * input.wirePricePerM;
  const powerCost = area * Math.max(0, input.expectedKwhPerM2) * input.electricityPricePerKwh;
  const labourCost = estimatedHours * input.labourRatePerH;
  const depreciationCost = estimatedHours * input.depreciationPerH;

  const totalCost =
    materialCost + wireCost + powerCost + labourCost + depreciationCost;
  const breakEvenPricePerM2 = totalCost / area;
  const marginClamped = Math.min(85, Math.max(0, input.targetMarginPct));
  const recommendedPricePerM2 =
    breakEvenPricePerM2 / (1 - marginClamped / 100);
  const recommendedTotalQuote = recommendedPricePerM2 * area;

  return {
    estimatedHours,
    wireCost,
    powerCost,
    labourCost,
    depreciationCost,
    materialCost,
    totalCost,
    breakEvenPricePerM2,
    recommendedPricePerM2,
    recommendedTotalQuote,
    expectedProfit: recommendedTotalQuote - totalCost,
  };
}
