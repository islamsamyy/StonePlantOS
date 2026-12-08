import type { StoneKpiRow } from "./kpi";

export type StoneSort =
  | "area_desc"
  | "speed_desc"
  | "wear_asc"
  | "hardness_desc"
  | "ops_desc"
  | "name_asc";

export type StoneGroupBy = "none" | "hardness" | "activity";

export type StoneViewMode = "cards" | "feed";

export type HardnessTier = "soft" | "medium" | "hard" | "unrated";

export interface StoneExtremeOp {
  operationId: number;
  rateM2H: number;
  areaM2: number | null;
  wireSerial: string | null;
  startedAt: string | null;
}

export interface StoneExplorerItem {
  id: number;
  name: string;
  hardness: number | null;
  aliases: string[];
  kpi: StoneKpiRow | null;
  bestOp: StoneExtremeOp | null;
  worstOp: StoneExtremeOp | null;
}

export interface StoneFilters {
  q: string;
  hardnessTier: "ALL" | HardnessTier;
  activeOnly: boolean;
  sort: StoneSort;
}

export const DEFAULT_STONE_FILTERS: StoneFilters = {
  q: "",
  hardnessTier: "ALL",
  activeOnly: false,
  sort: "area_desc",
};

export interface StoneGroup {
  key: string;
  label: string;
  items: StoneExplorerItem[];
  totalAreaM2: number;
  weightedSpeedM2H: number | null;
}

export interface StoneComparisonHighlights {
  fastestSpeedId: number | null;
  lowestWearId: number | null;
  highestAreaId: number | null;
  lowestEnergyId: number | null;
}

function isFiniteNum(v: number | null | undefined): v is number {
  return typeof v === "number" && Number.isFinite(v);
}

function nullableDesc(a: number | null | undefined, b: number | null | undefined): number {
  const aOk = isFiniteNum(a);
  const bOk = isFiniteNum(b);
  if (aOk && bOk) return b - a;
  if (aOk) return -1;
  if (bOk) return 1;
  return 0;
}

function nullableAsc(a: number | null | undefined, b: number | null | undefined): number {
  const aOk = isFiniteNum(a);
  const bOk = isFiniteNum(b);
  if (aOk && bOk) return a - b;
  if (aOk) return -1;
  if (bOk) return 1;
  return 0;
}

export function getHardnessTier(hardness: number | null | undefined): HardnessTier {
  if (!isFiniteNum(hardness)) return "unrated";
  if (hardness >= 8) return "hard";
  if (hardness >= 6) return "medium";
  return "soft";
}

export function filterAndSortStones(
  items: StoneExplorerItem[],
  filters: StoneFilters
): StoneExplorerItem[] {
  const q = filters.q.trim().toLowerCase();
  const filtered = items.filter((item) => {
    if (filters.hardnessTier !== "ALL" && getHardnessTier(item.hardness) !== filters.hardnessTier) {
      return false;
    }
    if (filters.activeOnly && (item.kpi?.operations_count ?? 0) <= 0) {
      return false;
    }
    if (q) {
      const nameMatch = item.name.toLowerCase().includes(q);
      const aliasMatch = item.aliases.some((a) => a.toLowerCase().includes(q));
      if (!nameMatch && !aliasMatch) return false;
    }
    return true;
  });

  const sorted = [...filtered];
  sorted.sort((a, b) => {
    const fallback = a.name.localeCompare(b.name);
    switch (filters.sort) {
      case "speed_desc":
        return nullableDesc(a.kpi?.speed_m2_h, b.kpi?.speed_m2_h) || fallback;
      case "wear_asc":
        return (
          nullableAsc(
            a.kpi?.line_per_m2 && a.kpi.line_per_m2 > 0 ? a.kpi.line_per_m2 : null,
            b.kpi?.line_per_m2 && b.kpi.line_per_m2 > 0 ? b.kpi.line_per_m2 : null
          ) || fallback
        );
      case "hardness_desc":
        return nullableDesc(a.hardness, b.hardness) || fallback;
      case "ops_desc":
        return nullableDesc(a.kpi?.operations_count, b.kpi?.operations_count) || fallback;
      case "name_asc":
        return fallback;
      case "area_desc":
      default:
        return nullableDesc(a.kpi?.total_area_m2, b.kpi?.total_area_m2) || fallback;
    }
  });

  return sorted;
}

export function groupStones(
  items: StoneExplorerItem[],
  groupBy: StoneGroupBy,
  labels: {
    hard: string;
    medium: string;
    soft: string;
    unrated: string;
    active: string;
    noOps: string;
  }
): StoneGroup[] {
  if (groupBy === "none") return [];

  const order =
    groupBy === "hardness"
      ? ["hard", "medium", "soft", "unrated"]
      : ["active", "no_ops"];

  const map = new Map<string, StoneExplorerItem[]>();
  for (const item of items) {
    const key =
      groupBy === "hardness"
        ? getHardnessTier(item.hardness)
        : (item.kpi?.operations_count ?? 0) > 0
          ? "active"
          : "no_ops";
    const list = map.get(key) ?? [];
    list.push(item);
    map.set(key, list);
  }

  const labelFor = (key: string) => {
    switch (key) {
      case "hard":
        return labels.hard;
      case "medium":
        return labels.medium;
      case "soft":
        return labels.soft;
      case "unrated":
        return labels.unrated;
      case "active":
        return labels.active;
      default:
        return labels.noOps;
    }
  };

  return order
    .filter((k) => (map.get(k)?.length ?? 0) > 0)
    .map((key) => {
      const groupItems = map.get(key)!;
      const totalAreaM2 = groupItems.reduce((acc, s) => acc + (s.kpi?.total_area_m2 ?? 0), 0);
      const totalHours = groupItems.reduce((acc, s) => acc + (s.kpi?.allocated_hours ?? 0), 0);
      return {
        key,
        label: labelFor(key),
        items: groupItems,
        totalAreaM2,
        weightedSpeedM2H: totalHours > 0 ? totalAreaM2 / totalHours : null,
      };
    });
}

export function computeStoneComparisonHighlights(
  items: StoneExplorerItem[]
): StoneComparisonHighlights {
  let fastestSpeedId: number | null = null;
  let fastestSpeedVal = -Infinity;

  let lowestWearId: number | null = null;
  let lowestWearVal = Infinity;

  let highestAreaId: number | null = null;
  let highestAreaVal = -Infinity;

  let lowestEnergyId: number | null = null;
  let lowestEnergyVal = Infinity;

  for (const item of items) {
    const speed = item.kpi?.speed_m2_h;
    if (isFiniteNum(speed) && speed > fastestSpeedVal) {
      fastestSpeedVal = speed;
      fastestSpeedId = item.id;
    }
    const wear = item.kpi?.line_per_m2;
    if (isFiniteNum(wear) && wear > 0 && wear < lowestWearVal) {
      lowestWearVal = wear;
      lowestWearId = item.id;
    }
    const area = item.kpi?.total_area_m2;
    if (isFiniteNum(area) && area > highestAreaVal) {
      highestAreaVal = area;
      highestAreaId = item.id;
    }
    const energy = item.kpi?.power_per_m2_kwh;
    if (isFiniteNum(energy) && energy > 0 && energy < lowestEnergyVal) {
      lowestEnergyVal = energy;
      lowestEnergyId = item.id;
    }
  }

  return {
    fastestSpeedId,
    lowestWearId,
    highestAreaId,
    lowestEnergyId,
  };
}
