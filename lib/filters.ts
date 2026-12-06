import { computeRangeStartIso } from "./kpi";

export interface GlobalFilterParams {
  range?: string;
  machine?: string;
  q?: string;
}

export interface ParsedGlobalFilters {
  range: string;
  machine: string;
  q: string;
  hasActiveFilter: boolean;
}

export function parseGlobalFilters(
  params?: GlobalFilterParams | null
): ParsedGlobalFilters {
  const range = (params?.range ?? "all").trim() || "all";
  const machine = (params?.machine ?? "all").trim() || "all";
  const q = (params?.q ?? "").trim();
  return {
    range,
    machine,
    q,
    hasActiveFilter: range !== "all" || machine !== "all" || q.length > 0,
  };
}

/**
 * Filters any array of operation-linked records by global header URL parameters
 * (`?range=7d|30d|90d|365d`, `?machine=MWS-01`, `?q=...`) using the latest
 * record timestamp as the range anchor (consistent with `/dashboard` and `/dashboard/operations`).
 */
export function filterRowsByGlobalParams<T>(
  rows: T[],
  filters: ParsedGlobalFilters,
  accessors: {
    getDate?: (row: T) => string | null | undefined;
    getMachine?: (row: T) => string | null | undefined;
    getSearchText?: (row: T) => string;
  }
): { filtered: T[]; cutoffDate: string | null } {
  let latestIso: string | null = null;
  if (filters.range !== "all" && accessors.getDate) {
    for (const r of rows) {
      const d = accessors.getDate(r);
      if (d && (!latestIso || d > latestIso)) {
        latestIso = d;
      }
    }
  }

  const cutoffDate =
    filters.range !== "all"
      ? computeRangeStartIso(filters.range, latestIso)
      : null;
  const qLower = filters.q.toLowerCase();

  const filtered = rows.filter((row) => {
    if (filters.machine !== "all" && accessors.getMachine) {
      const m = accessors.getMachine(row);
      if (m && m !== filters.machine) return false;
    }
    if (cutoffDate && accessors.getDate) {
      const d = accessors.getDate(row);
      if (d && d.slice(0, 10) < cutoffDate) return false;
    }
    if (qLower && accessors.getSearchText) {
      if (!accessors.getSearchText(row).toLowerCase().includes(qLower)) {
        return false;
      }
    }
    return true;
  });

  return { filtered, cutoffDate };
}

export const ROUTES_WITHOUT_GLOBAL_FILTERS = new Set([
  "/dashboard/settings",
  "/dashboard/users",
  "/dashboard/audit-log",
  "/dashboard/upload",
  "/dashboard/import-history",
  "/dashboard/reports",
  "/dashboard/wallboard",
  "/dashboard/lean",
  "/dashboard/intelligence",
]);
