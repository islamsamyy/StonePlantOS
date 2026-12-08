import type { WireKpiRow } from "./kpi";
import type { WireLifePrediction } from "./wire-life";

export type WireSort =
  | "area_desc"
  | "wear_asc"
  | "life_desc"
  | "ops_desc"
  | "last_use_desc"
  | "serial_asc";

export type WireGroupBy = "none" | "status" | "life_stage" | "spec";

export type WireViewMode = "cards" | "feed";

export interface WireRecentOp {
  operationId: number;
  stoneNames: string | null;
  areaM2: number | null;
  rateM2H: number | null;
  linePerM2: number | null;
  startedAt: string | null;
  status: string | null;
}

export interface WireExplorerItem {
  kpi: WireKpiRow;
  serial: string;
  status: string;
  specLabel: string;
  breakCount: number;
  recentOps: WireRecentOp[];
  wearCurve: Array<{ operationId: number; linePerM2: number; areaM2: number | null }>;
  prediction: WireLifePrediction;
  avgRateM2H: number | null;
  costPerM2: number | null;
}

export interface WireFilters {
  q: string;
  status: string;
  sort: WireSort;
}

export const DEFAULT_WIRE_FILTERS: WireFilters = {
  q: "",
  status: "ALL",
  sort: "area_desc",
};

export interface WireGroup {
  key: string;
  label: string;
  items: WireExplorerItem[];
  totalAreaM2: number;
  avgWearPerM2: number | null;
}

export interface WireComparisonHighlights {
  lowestWearSerial: string | null;
  lowestCostSerial: string | null;
  highestAreaSerial: string | null;
  highestLifeSerial: string | null;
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

export function getWireLifeStage(item: WireExplorerItem): "healthy" | "mid" | "critical" {
  if (item.status === "RETIRED" || item.prediction.urgency === "retire") return "critical";
  const pct = item.prediction.lifeRemainingPct;
  if (pct === null || !Number.isFinite(pct)) return "mid";
  if (pct >= 60) return "healthy";
  if (pct >= 30) return "mid";
  return "critical";
}

export function filterAndSortWires(
  items: WireExplorerItem[],
  filters: WireFilters
): WireExplorerItem[] {
  const q = filters.q.trim().toLowerCase();
  const filtered = items.filter((item) => {
    if (filters.status && filters.status !== "ALL" && item.status !== filters.status) {
      return false;
    }
    if (q && !item.serial.toLowerCase().includes(q)) {
      return false;
    }
    return true;
  });

  const sorted = [...filtered];
  sorted.sort((a, b) => {
    const fallback = a.serial.localeCompare(b.serial);
    switch (filters.sort) {
      case "wear_asc":
        return (
          nullableAsc(
            a.kpi.line_per_m2 && a.kpi.line_per_m2 > 0 ? a.kpi.line_per_m2 : null,
            b.kpi.line_per_m2 && b.kpi.line_per_m2 > 0 ? b.kpi.line_per_m2 : null
          ) || fallback
        );
      case "life_desc":
        return nullableDesc(a.prediction.lifeRemainingPct, b.prediction.lifeRemainingPct) || fallback;
      case "ops_desc":
        return nullableDesc(a.kpi.operations_count, b.kpi.operations_count) || fallback;
      case "last_use_desc": {
        const aDate = a.kpi.last_use_at;
        const bDate = b.kpi.last_use_at;
        if (aDate && bDate) return bDate.localeCompare(aDate) || fallback;
        if (aDate) return -1;
        if (bDate) return 1;
        return fallback;
      }
      case "serial_asc":
        return fallback;
      case "area_desc":
      default:
        return nullableDesc(a.kpi.total_area_m2, b.kpi.total_area_m2) || fallback;
    }
  });

  return sorted;
}

export function groupWires(
  items: WireExplorerItem[],
  groupBy: WireGroupBy,
  labels: {
    active: string;
    inspection: string;
    retired: string;
    healthy: string;
    mid: string;
    critical: string;
    other: string;
  }
): WireGroup[] {
  if (groupBy === "none") {
    return [];
  }

  if (groupBy === "spec") {
    const map = new Map<string, WireExplorerItem[]>();
    for (const item of items) {
      const key = item.specLabel || labels.other;
      const list = map.get(key) ?? [];
      list.push(item);
      map.set(key, list);
    }
    return Array.from(map.entries())
      .map(([key, groupItems]) => {
        const totalAreaM2 = groupItems.reduce((acc, w) => acc + (w.kpi.total_area_m2 ?? 0), 0);
        const totalLine = groupItems.reduce((acc, w) => acc + (w.kpi.total_line_used_m ?? 0), 0);
        const areaWithLine = groupItems.reduce(
          (acc, w) =>
            (w.kpi.total_line_used_m ?? 0) > 0 && (w.kpi.total_area_m2 ?? 0) > 0
              ? acc + (w.kpi.total_area_m2 ?? 0)
              : acc,
          0
        );
        return {
          key,
          label: key,
          items: groupItems,
          totalAreaM2,
          avgWearPerM2: areaWithLine > 0 ? totalLine / areaWithLine : null,
        };
      })
      .sort((a, b) => b.totalAreaM2 - a.totalAreaM2);
  }

  const order =
    groupBy === "status"
      ? ["ACTIVE", "INSPECTION", "RETIRED", "OTHER"]
      : ["healthy", "mid", "critical"];

  const map = new Map<string, WireExplorerItem[]>();
  for (const item of items) {
    let key: string;
    if (groupBy === "status") {
      key =
        item.status === "ACTIVE" || item.status === "INSPECTION" || item.status === "RETIRED"
          ? item.status
          : "OTHER";
    } else {
      key = getWireLifeStage(item);
    }
    const list = map.get(key) ?? [];
    list.push(item);
    map.set(key, list);
  }

  const labelFor = (key: string) => {
    switch (key) {
      case "ACTIVE":
        return labels.active;
      case "INSPECTION":
        return labels.inspection;
      case "RETIRED":
        return labels.retired;
      case "healthy":
        return labels.healthy;
      case "mid":
        return labels.mid;
      case "critical":
        return labels.critical;
      default:
        return labels.other;
    }
  };

  return order
    .filter((k) => (map.get(k)?.length ?? 0) > 0)
    .map((key) => {
      const groupItems = map.get(key)!;
      const totalAreaM2 = groupItems.reduce((acc, w) => acc + (w.kpi.total_area_m2 ?? 0), 0);
      const totalLine = groupItems.reduce((acc, w) => acc + (w.kpi.total_line_used_m ?? 0), 0);
      const areaWithLine = groupItems.reduce(
        (acc, w) =>
          (w.kpi.total_line_used_m ?? 0) > 0 && (w.kpi.total_area_m2 ?? 0) > 0
            ? acc + (w.kpi.total_area_m2 ?? 0)
            : acc,
        0
      );
      return {
        key,
        label: labelFor(key),
        items: groupItems,
        totalAreaM2,
        avgWearPerM2: areaWithLine > 0 ? totalLine / areaWithLine : null,
      };
    });
}

export function computeWireComparisonHighlights(
  items: WireExplorerItem[]
): WireComparisonHighlights {
  let lowestWearSerial: string | null = null;
  let lowestWearVal = Infinity;

  let lowestCostSerial: string | null = null;
  let lowestCostVal = Infinity;

  let highestAreaSerial: string | null = null;
  let highestAreaVal = -Infinity;

  let highestLifeSerial: string | null = null;
  let highestLifeVal = -Infinity;

  for (const item of items) {
    const wear = item.kpi.line_per_m2;
    if (isFiniteNum(wear) && wear > 0 && wear < lowestWearVal) {
      lowestWearVal = wear;
      lowestWearSerial = item.serial;
    }
    if (isFiniteNum(item.costPerM2) && item.costPerM2 > 0 && item.costPerM2 < lowestCostVal) {
      lowestCostVal = item.costPerM2;
      lowestCostSerial = item.serial;
    }
    const area = item.kpi.total_area_m2;
    if (isFiniteNum(area) && area > highestAreaVal) {
      highestAreaVal = area;
      highestAreaSerial = item.serial;
    }
    const life = item.prediction.lifeRemainingPct;
    if (isFiniteNum(life) && life > highestLifeVal) {
      highestLifeVal = life;
      highestLifeSerial = item.serial;
    }
  }

  return {
    lowestWearSerial,
    lowestCostSerial,
    highestAreaSerial,
    highestLifeSerial,
  };
}
