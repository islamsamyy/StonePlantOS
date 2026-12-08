export type DowntimeItemKind = "in_op" | "inter_op";

export type DowntimeSort = "longest_desc" | "newest" | "unclassified_first";

export type DowntimeGroupBy = "none" | "category" | "triage" | "machine" | "month";

export type DowntimeViewMode = "cards" | "feed";

export interface DowntimeExplorerItem {
  key: string;
  kind: DowntimeItemKind;
  operationId: number;
  prevOperationId: number | null;
  stopNo: number | null;
  durationMin: number;
  durationH: number;
  category: string;
  reason: string | null;
  isUnclassified: boolean;
  timestampIso: string | null;
  stoppedAt: string | null;
  resumedAt: string | null;
  feedPosMm: number | null;
  source: "telemetry" | "manual" | null;
  machineCode: string | null;
  wireSerial: string | null;
  isOverlap: boolean;
  gapClass: "holiday" | "downtime" | "overlap" | "machine_rest" | "unknown" | null;
  rawGapH: number | null;
  weekendExcludedH: number;
}

export interface DowntimeFilters {
  q: string;
  kind: "ALL" | DowntimeItemKind;
  unclassifiedOnly: boolean;
  category: string;
  sort: DowntimeSort;
}

export const DEFAULT_DOWNTIME_FILTERS: DowntimeFilters = {
  q: "",
  kind: "ALL",
  unclassifiedOnly: false,
  category: "ALL",
  sort: "newest",
};

export interface DowntimeGroup {
  key: string;
  label: string;
  items: DowntimeExplorerItem[];
  totalHours: number;
  unclassifiedCount: number;
}

export function isCategoryUnclassified(category: string | null | undefined): boolean {
  const norm = (category ?? "").trim().toLowerCase();
  return !norm || norm === "unclassified" || norm === "other" || norm === "unknown";
}

export function filterAndSortDowntime(
  items: DowntimeExplorerItem[],
  filters: DowntimeFilters
): DowntimeExplorerItem[] {
  const q = filters.q.trim().toLowerCase();

  const filtered = items.filter((item) => {
    if (filters.kind !== "ALL" && item.kind !== filters.kind) return false;
    if (filters.unclassifiedOnly && !item.isUnclassified) return false;
    if (
      filters.category !== "ALL" &&
      item.category.toLowerCase() !== filters.category.toLowerCase()
    ) {
      return false;
    }
    if (q) {
      const qNum = q.replace(/^#/, "");
      const match =
        String(item.operationId).includes(qNum) ||
        String(item.prevOperationId ?? "").includes(qNum) ||
        item.category.toLowerCase().includes(q) ||
        (item.reason ?? "").toLowerCase().includes(q) ||
        (item.wireSerial ?? "").toLowerCase().includes(q) ||
        (item.machineCode ?? "").toLowerCase().includes(q);
      if (!match) return false;
    }
    return true;
  });

  const sorted = [...filtered];
  sorted.sort((a, b) => {
    const fallback = b.operationId - a.operationId || (b.stopNo ?? 0) - (a.stopNo ?? 0);
    switch (filters.sort) {
      case "longest_desc":
        return b.durationMin - a.durationMin || fallback;
      case "unclassified_first": {
        if (a.isUnclassified !== b.isUnclassified) return a.isUnclassified ? -1 : 1;
        return b.durationMin - a.durationMin || fallback;
      }
      case "newest":
      default: {
        if (a.timestampIso && b.timestampIso) {
          const cmp = b.timestampIso.localeCompare(a.timestampIso);
          if (cmp !== 0) return cmp;
        }
        return fallback;
      }
    }
  });

  return sorted;
}

export function groupDowntimeItems(
  items: DowntimeExplorerItem[],
  groupBy: DowntimeGroupBy,
  labels: {
    unclassified: string;
    classified: string;
    unspecifiedMachine: string;
    unspecifiedMonth: string;
    translateCategory: (category: string) => string;
  }
): DowntimeGroup[] {
  if (groupBy === "none") return [];

  const map = new Map<string, { label: string; items: DowntimeExplorerItem[] }>();
  for (const item of items) {
    let key: string;
    let label: string;
    if (groupBy === "category") {
      key = item.category.toLowerCase() || "unclassified";
      label = labels.translateCategory(item.category || "Unclassified");
    } else if (groupBy === "triage") {
      key = item.isUnclassified ? "unclassified" : "classified";
      label = item.isUnclassified ? labels.unclassified : labels.classified;
    } else if (groupBy === "machine") {
      const m = item.machineCode?.trim();
      key = m ? m.toLowerCase() : "__unspecified__";
      label = m || labels.unspecifiedMachine;
    } else {
      const ym = item.timestampIso ? item.timestampIso.slice(0, 7) : null;
      if (ym && /^\d{4}-\d{2}$/.test(ym)) {
        key = ym;
        label = ym;
      } else {
        key = "__unspecified__";
        label = labels.unspecifiedMonth;
      }
    }

    const existing = map.get(key);
    if (existing) existing.items.push(item);
    else map.set(key, { label, items: [item] });
  }

  const groups: DowntimeGroup[] = Array.from(map.entries()).map(([key, bucket]) => ({
    key,
    label: bucket.label,
    items: bucket.items,
    totalHours: bucket.items.reduce((acc, x) => acc + x.durationH, 0),
    unclassifiedCount: bucket.items.filter((x) => x.isUnclassified).length,
  }));

  if (groupBy === "triage") {
    groups.sort((a, b) => (a.key === "unclassified" ? -1 : b.key === "unclassified" ? 1 : 0));
  } else if (groupBy === "month") {
    groups.sort((a, b) => {
      if (a.key === "__unspecified__") return 1;
      if (b.key === "__unspecified__") return -1;
      return b.key.localeCompare(a.key);
    });
  } else {
    groups.sort((a, b) => {
      if (a.key === "__unspecified__") return 1;
      if (b.key === "__unspecified__") return -1;
      return b.totalHours - a.totalHours;
    });
  }

  return groups;
}
