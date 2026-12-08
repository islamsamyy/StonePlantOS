export type BlockSort =
  | "yield_desc"
  | "volume_desc"
  | "cost_per_m2_asc"
  | "cost_asc"
  | "newest";

export type BlockGroupBy = "none" | "stone" | "location" | "status";

export type BundleGroupBy = "none" | "stone" | "grade" | "status";

export type YardViewMode = "cards" | "feed";

export interface RawBlockExplorerItem {
  id: number;
  blockCode: string;
  stoneName: string;
  quarry: string | null;
  supplier: string | null;
  lengthMm: number;
  widthMm: number;
  heightMm: number;
  volumeM3: number;
  estYieldAreaM2: number;
  estYieldSlabs: number;
  purchaseCost: number | null;
  costPerM3: number | null;
  costPerYieldM2: number | null;
  location: string | null;
  status: string;
  createdAt: string | null;
}

export interface SlabBundleExplorerItem {
  id: number;
  bundleCode: string;
  stoneName: string;
  operationId: number | null;
  thicknessMm: number;
  grade: string;
  slabCount: number;
  areaM2: number;
  producedAt: string | null;
  status: string;
}

export interface BlockFilters {
  q: string;
  status: string;
  stone: string;
  sort: BlockSort;
}

export const DEFAULT_BLOCK_FILTERS: BlockFilters = {
  q: "",
  status: "ALL",
  stone: "ALL",
  sort: "yield_desc",
};

export interface BlockGroup {
  key: string;
  label: string;
  items: RawBlockExplorerItem[];
  totalVolumeM3: number;
  totalYieldM2: number;
  totalCost: number;
}

export interface BlockComparisonHighlights {
  highestYieldId: number | null;
  lowestCostPerM2Id: number | null;
  largestVolumeId: number | null;
  lowestPurchaseCostId: number | null;
}

function isFinitePos(v: number | null | undefined): v is number {
  return typeof v === "number" && Number.isFinite(v) && v > 0;
}

export function filterAndSortBlocks(
  items: RawBlockExplorerItem[],
  filters: BlockFilters
): RawBlockExplorerItem[] {
  const q = filters.q.trim().toLowerCase();
  const filtered = items.filter((b) => {
    if (filters.status !== "ALL" && b.status !== filters.status) return false;
    if (filters.stone !== "ALL" && b.stoneName.toLowerCase() !== filters.stone.toLowerCase()) {
      return false;
    }
    if (q) {
      const match =
        b.blockCode.toLowerCase().includes(q) ||
        b.stoneName.toLowerCase().includes(q) ||
        (b.quarry ?? "").toLowerCase().includes(q) ||
        (b.supplier ?? "").toLowerCase().includes(q) ||
        (b.location ?? "").toLowerCase().includes(q);
      if (!match) return false;
    }
    return true;
  });

  const sorted = [...filtered];
  sorted.sort((a, b) => {
    const fallback = b.id - a.id;
    switch (filters.sort) {
      case "volume_desc":
        return b.volumeM3 - a.volumeM3 || fallback;
      case "cost_per_m2_asc": {
        const aOk = isFinitePos(a.costPerYieldM2);
        const bOk = isFinitePos(b.costPerYieldM2);
        if (aOk && bOk) return a.costPerYieldM2! - b.costPerYieldM2! || fallback;
        if (aOk) return -1;
        if (bOk) return 1;
        return fallback;
      }
      case "cost_asc": {
        const aOk = isFinitePos(a.purchaseCost);
        const bOk = isFinitePos(b.purchaseCost);
        if (aOk && bOk) return a.purchaseCost! - b.purchaseCost! || fallback;
        if (aOk) return -1;
        if (bOk) return 1;
        return fallback;
      }
      case "newest":
        return fallback;
      case "yield_desc":
      default:
        return b.estYieldAreaM2 - a.estYieldAreaM2 || fallback;
    }
  });
  return sorted;
}

export function groupBlocks(
  items: RawBlockExplorerItem[],
  groupBy: BlockGroupBy,
  labels: {
    unspecifiedLocation: string;
    statusLabel: (status: string) => string;
  }
): BlockGroup[] {
  if (groupBy === "none") return [];

  const map = new Map<string, { label: string; items: RawBlockExplorerItem[] }>();
  for (const b of items) {
    let key: string;
    let label: string;
    if (groupBy === "stone") {
      key = b.stoneName.toLowerCase();
      label = b.stoneName;
    } else if (groupBy === "location") {
      const loc = b.location?.trim();
      key = loc ? loc.toLowerCase() : "__unspecified__";
      label = loc || labels.unspecifiedLocation;
    } else {
      key = b.status;
      label = labels.statusLabel(b.status);
    }

    const existing = map.get(key);
    if (existing) existing.items.push(b);
    else map.set(key, { label, items: [b] });
  }

  return Array.from(map.entries())
    .map(([key, bucket]) => ({
      key,
      label: bucket.label,
      items: bucket.items,
      totalVolumeM3: bucket.items.reduce((a, x) => a + x.volumeM3, 0),
      totalYieldM2: bucket.items.reduce((a, x) => a + x.estYieldAreaM2, 0),
      totalCost: bucket.items.reduce((a, x) => a + (x.purchaseCost ?? 0), 0),
    }))
    .sort((a, b) => {
      if (a.key === "__unspecified__") return 1;
      if (b.key === "__unspecified__") return -1;
      return b.totalYieldM2 - a.totalYieldM2;
    });
}

export function computeBlockComparisonHighlights(
  items: RawBlockExplorerItem[]
): BlockComparisonHighlights {
  let highestYieldId: number | null = null;
  let highestYield = -Infinity;

  let lowestCostPerM2Id: number | null = null;
  let lowestCostPerM2 = Infinity;

  let largestVolumeId: number | null = null;
  let largestVolume = -Infinity;

  let lowestPurchaseCostId: number | null = null;
  let lowestPurchaseCost = Infinity;

  for (const b of items) {
    if (b.estYieldAreaM2 > highestYield) {
      highestYield = b.estYieldAreaM2;
      highestYieldId = b.id;
    }
    if (isFinitePos(b.costPerYieldM2) && b.costPerYieldM2 < lowestCostPerM2) {
      lowestCostPerM2 = b.costPerYieldM2;
      lowestCostPerM2Id = b.id;
    }
    if (b.volumeM3 > largestVolume) {
      largestVolume = b.volumeM3;
      largestVolumeId = b.id;
    }
    if (isFinitePos(b.purchaseCost) && b.purchaseCost < lowestPurchaseCost) {
      lowestPurchaseCost = b.purchaseCost;
      lowestPurchaseCostId = b.id;
    }
  }

  return {
    highestYieldId,
    lowestCostPerM2Id,
    largestVolumeId,
    lowestPurchaseCostId,
  };
}
