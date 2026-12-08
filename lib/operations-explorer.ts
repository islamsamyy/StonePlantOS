import { computeRangeStartIso, type OperationKpiRow } from "./kpi";

export type ExplorerSort =
  | "id_desc"
  | "started_asc"
  | "area_desc"
  | "rate_desc"
  | "hours_desc"
  | "wire_eff_asc";

export type ExplorerGroupBy = "none" | "stone" | "wire" | "month";

export type ExplorerViewMode = "cards" | "feed";

export interface ExplorerFilters {
  q: string;
  stone: string;
  wire: string;
  operator: string;
  status: string;
  groove: string;
  sort: ExplorerSort;
  range: string;
  machine: string;
  issuesOnly: boolean;
}

export const DEFAULT_EXPLORER_FILTERS: ExplorerFilters = {
  q: "",
  stone: "all",
  wire: "all",
  operator: "all",
  status: "all",
  groove: "all",
  sort: "id_desc",
  range: "all",
  machine: "all",
  issuesOnly: false,
};

export interface ExplorerSummary {
  count: number;
  totalAreaM2: number;
  totalHours: number;
  totalSlabs: number;
  weightedRateM2H: number | null;
  weightedWirePerM2: number | null;
  runningCount: number;
  completedCount: number;
  abortedCount: number;
  openIssuesCount: number;
}

export interface OperationGroup {
  key: string;
  label: string;
  operations: OperationKpiRow[];
  summary: ExplorerSummary;
}

export interface OperationBenchmark {
  stoneLabel: string | null;
  stoneSampleCount: number;
  stoneAvgRate: number | null;
  stoneAvgWirePerM2: number | null;
  rateDeltaVsStonePct: number | null;
  wireDeltaVsStonePct: number | null;
  wireLabel: string | null;
  wireSampleCount: number;
  wireAvgRate: number | null;
  wireAvgWirePerM2: number | null;
  rateDeltaVsWirePct: number | null;
  wireDeltaVsWirePct: number | null;
}

export interface ComparisonHighlights {
  bestRateOpId: number | null;
  bestWireEffOpId: number | null;
  highestAreaOpId: number | null;
  lowestDowntimeOpId: number | null;
}

export function extractPrimaryStone(stoneNames: string | null | undefined): string | null {
  if (!stoneNames) return null;
  const first = stoneNames
    .split(/[,/+|]/)
    .map((s) => s.trim())
    .find(Boolean);
  return first || null;
}

export function getOpenIssueCount(op: OperationKpiRow): number {
  return (op.open_errors ?? 0) + (op.open_checks ?? 0);
}

function isFiniteNum(v: number | null | undefined): v is number {
  return typeof v === "number" && Number.isFinite(v);
}

function nullableDesc(a: number | null | undefined, b: number | null | undefined): number {
  const aValid = isFiniteNum(a);
  const bValid = isFiniteNum(b);
  if (aValid && bValid) return b - a;
  if (aValid) return -1;
  if (bValid) return 1;
  return 0;
}

function nullableAsc(a: number | null | undefined, b: number | null | undefined): number {
  const aValid = isFiniteNum(a);
  const bValid = isFiniteNum(b);
  if (aValid && bValid) return a - b;
  if (aValid) return -1;
  if (bValid) return 1;
  return 0;
}

export function filterAndSortOperations(
  operations: OperationKpiRow[],
  filters: ExplorerFilters,
  operatorShiftMap?: Record<number, string[]>
): OperationKpiRow[] {
  const latestStartedAt = operations.reduce<string | null>((latest, op) => {
    if (!op.started_at) return latest;
    if (!latest || op.started_at > latest) return op.started_at;
    return latest;
  }, null);

  const cutoffDate = computeRangeStartIso(filters.range, latestStartedAt);
  const cutoffIso = cutoffDate ? `${cutoffDate}T00:00:00` : null;

  const qRaw = filters.q.trim().toLowerCase();
  const qNumStr = qRaw.replace(/^#/, "");
  const qNum = qNumStr && /^\d+$/.test(qNumStr) ? Number(qNumStr) : null;

  const stoneNeedle =
    filters.stone && filters.stone !== "all" ? filters.stone.trim().toLowerCase() : null;
  const wireNeedle =
    filters.wire && filters.wire !== "all" ? filters.wire.trim().toLowerCase() : null;
  const operatorNeedle =
    filters.operator && filters.operator !== "all"
      ? filters.operator.trim().toLowerCase()
      : null;
  const grooveNum =
    filters.groove && filters.groove !== "all" && Number.isFinite(Number(filters.groove))
      ? Number(filters.groove)
      : null;
  const machineNeedle =
    filters.machine && filters.machine !== "all"
      ? filters.machine.trim().toLowerCase()
      : null;

  const filtered = operations.filter((op) => {
    if (filters.status && filters.status !== "all" && op.status !== filters.status) {
      return false;
    }

    if (filters.issuesOnly && getOpenIssueCount(op) <= 0) {
      return false;
    }

    if (stoneNeedle) {
      if (!(op.stone_names ?? "").toLowerCase().includes(stoneNeedle)) {
        return false;
      }
    }

    if (wireNeedle) {
      if ((op.wire_serial ?? "").trim().toLowerCase() !== wireNeedle) {
        return false;
      }
    }

    if (operatorNeedle) {
      const startMatch = (op.operator_start ?? "").toLowerCase().includes(operatorNeedle);
      const endMatch = (op.operator_end ?? "").toLowerCase().includes(operatorNeedle);
      const opId = op.operation_id ?? -1;
      const shiftOperators = operatorShiftMap?.[opId] ?? [];
      const shiftMatch = shiftOperators.some((name) =>
        name.toLowerCase().includes(operatorNeedle)
      );
      if (!startMatch && !endMatch && !shiftMatch) {
        return false;
      }
    }

    if (grooveNum !== null && op.groove_set !== grooveNum) {
      return false;
    }

    if (machineNeedle && (op.machine_code ?? "").trim().toLowerCase() !== machineNeedle) {
      return false;
    }

    if (cutoffIso) {
      if (!op.started_at || op.started_at < cutoffIso) {
        return false;
      }
    }

    if (qRaw) {
      const idExact = qNum !== null && op.operation_id === qNum;
      const idStrMatch = String(op.operation_id ?? "").includes(qNumStr);
      const wireMatch = (op.wire_serial ?? "").toLowerCase().includes(qRaw);
      const stoneMatch = (op.stone_names ?? "").toLowerCase().includes(qRaw);
      const blockMatch = (op.block_nos ?? "").toLowerCase().includes(qRaw);
      const opStartMatch = (op.operator_start ?? "").toLowerCase().includes(qRaw);
      const opEndMatch = (op.operator_end ?? "").toLowerCase().includes(qRaw);
      const machineMatch = (op.machine_code ?? "").toLowerCase().includes(qRaw);
      if (
        !idExact &&
        !idStrMatch &&
        !wireMatch &&
        !stoneMatch &&
        !blockMatch &&
        !opStartMatch &&
        !opEndMatch &&
        !machineMatch
      ) {
        return false;
      }
    }

    return true;
  });

  const sorted = [...filtered];
  sorted.sort((a, b) => {
    const fallback = (b.operation_id ?? 0) - (a.operation_id ?? 0);
    switch (filters.sort) {
      case "started_asc": {
        if (a.started_at && b.started_at) {
          const cmp = a.started_at.localeCompare(b.started_at);
          return cmp !== 0 ? cmp : fallback;
        }
        if (a.started_at) return -1;
        if (b.started_at) return 1;
        return fallback;
      }
      case "area_desc":
        return nullableDesc(a.area_m2, b.area_m2) || fallback;
      case "rate_desc":
        return nullableDesc(a.rate_m2_h, b.rate_m2_h) || fallback;
      case "hours_desc":
        return nullableDesc(a.hours, b.hours) || fallback;
      case "wire_eff_asc":
        return nullableAsc(a.line_per_m2, b.line_per_m2) || fallback;
      case "id_desc":
      default:
        return fallback;
    }
  });

  return sorted;
}

export function summarizeExplorerOperations(operations: OperationKpiRow[]): ExplorerSummary {
  let totalAreaM2 = 0;
  let totalHours = 0;
  let totalSlabs = 0;
  let wireMetersSum = 0;
  let wireAreaSum = 0;
  let runningCount = 0;
  let completedCount = 0;
  let abortedCount = 0;
  let openIssuesCount = 0;

  for (const op of operations) {
    if (isFiniteNum(op.area_m2)) totalAreaM2 += op.area_m2;
    if (isFiniteNum(op.hours)) totalHours += op.hours;
    if (isFiniteNum(op.slabs)) totalSlabs += op.slabs;
    if (isFiniteNum(op.line_m) && isFiniteNum(op.area_m2) && op.area_m2 > 0) {
      wireMetersSum += op.line_m;
      wireAreaSum += op.area_m2;
    }
    if (op.status === "running") runningCount += 1;
    else if (op.status === "aborted") abortedCount += 1;
    else completedCount += 1;

    if (getOpenIssueCount(op) > 0) openIssuesCount += 1;
  }

  return {
    count: operations.length,
    totalAreaM2,
    totalHours,
    totalSlabs,
    weightedRateM2H: totalHours > 0 ? totalAreaM2 / totalHours : null,
    weightedWirePerM2: wireAreaSum > 0 ? wireMetersSum / wireAreaSum : null,
    runningCount,
    completedCount,
    abortedCount,
    openIssuesCount,
  };
}

const UNSPECIFIED_KEY = "__unspecified__";

export function groupExplorerOperations(
  operations: OperationKpiRow[],
  groupBy: ExplorerGroupBy,
  unspecifiedLabel = "Unspecified"
): OperationGroup[] {
  if (groupBy === "none") {
    return [
      {
        key: "all",
        label: "All",
        operations,
        summary: summarizeExplorerOperations(operations),
      },
    ];
  }

  const map = new Map<string, { label: string; operations: OperationKpiRow[] }>();

  for (const op of operations) {
    let key = UNSPECIFIED_KEY;
    let label = unspecifiedLabel;

    if (groupBy === "stone") {
      const primary = extractPrimaryStone(op.stone_names);
      if (primary) {
        key = primary.toLowerCase();
        label = primary;
      }
    } else if (groupBy === "wire") {
      const serial = op.wire_serial?.trim();
      if (serial) {
        key = serial.toLowerCase();
        label = serial;
      }
    } else if (groupBy === "month") {
      const ym = op.started_at ? op.started_at.slice(0, 7) : null;
      if (ym && /^\d{4}-\d{2}$/.test(ym)) {
        key = ym;
        label = ym;
      }
    }

    const existing = map.get(key);
    if (existing) {
      existing.operations.push(op);
    } else {
      map.set(key, { label, operations: [op] });
    }
  }

  const groups: OperationGroup[] = Array.from(map.entries()).map(([key, bucket]) => ({
    key,
    label: bucket.label,
    operations: bucket.operations,
    summary: summarizeExplorerOperations(bucket.operations),
  }));

  if (groupBy === "month") {
    groups.sort((a, b) => {
      if (a.key === UNSPECIFIED_KEY) return 1;
      if (b.key === UNSPECIFIED_KEY) return -1;
      return b.key.localeCompare(a.key);
    });
  } else {
    groups.sort((a, b) => {
      if (a.key === UNSPECIFIED_KEY) return 1;
      if (b.key === UNSPECIFIED_KEY) return -1;
      return b.operations.length - a.operations.length || b.summary.totalAreaM2 - a.summary.totalAreaM2;
    });
  }

  return groups;
}

interface AggregateBucket {
  count: number;
  rateSum: number;
  rateCount: number;
  wireEffSum: number;
  wireEffCount: number;
}

function pctDelta(value: number | null | undefined, baseline: number | null): number | null {
  if (!isFiniteNum(value) || baseline === null || baseline <= 0) return null;
  return ((value - baseline) / baseline) * 100;
}

export function buildBenchmarkIndex(allOperations: OperationKpiRow[]) {
  const stoneStats = new Map<string, AggregateBucket>();
  const wireStats = new Map<string, AggregateBucket>();

  const addToBucket = (
    map: Map<string, AggregateBucket>,
    key: string,
    op: OperationKpiRow
  ) => {
    const b = map.get(key) ?? {
      count: 0,
      rateSum: 0,
      rateCount: 0,
      wireEffSum: 0,
      wireEffCount: 0,
    };
    b.count += 1;
    if (isFiniteNum(op.rate_m2_h) && op.rate_m2_h > 0) {
      b.rateSum += op.rate_m2_h;
      b.rateCount += 1;
    }
    if (isFiniteNum(op.line_per_m2) && op.line_per_m2 > 0) {
      b.wireEffSum += op.line_per_m2;
      b.wireEffCount += 1;
    }
    map.set(key, b);
  };

  for (const op of allOperations) {
    const stone = extractPrimaryStone(op.stone_names);
    if (stone) addToBucket(stoneStats, stone.toLowerCase(), op);
    const wire = op.wire_serial?.trim();
    if (wire) addToBucket(wireStats, wire.toLowerCase(), op);
  }

  return {
    getBenchmark(op: OperationKpiRow): OperationBenchmark {
      const stoneLabel = extractPrimaryStone(op.stone_names);
      const wireLabel = op.wire_serial?.trim() || null;

      const sBucket = stoneLabel ? stoneStats.get(stoneLabel.toLowerCase()) : undefined;
      const wBucket = wireLabel ? wireStats.get(wireLabel.toLowerCase()) : undefined;

      const stoneAvgRate =
        sBucket && sBucket.rateCount > 0 ? sBucket.rateSum / sBucket.rateCount : null;
      const stoneAvgWirePerM2 =
        sBucket && sBucket.wireEffCount > 0 ? sBucket.wireEffSum / sBucket.wireEffCount : null;

      const wireAvgRate =
        wBucket && wBucket.rateCount > 0 ? wBucket.rateSum / wBucket.rateCount : null;
      const wireAvgWirePerM2 =
        wBucket && wBucket.wireEffCount > 0 ? wBucket.wireEffSum / wBucket.wireEffCount : null;

      return {
        stoneLabel,
        stoneSampleCount: sBucket?.count ?? 0,
        stoneAvgRate,
        stoneAvgWirePerM2,
        rateDeltaVsStonePct: pctDelta(op.rate_m2_h, stoneAvgRate),
        wireDeltaVsStonePct: pctDelta(op.line_per_m2, stoneAvgWirePerM2),
        wireLabel,
        wireSampleCount: wBucket?.count ?? 0,
        wireAvgRate,
        wireAvgWirePerM2,
        rateDeltaVsWirePct: pctDelta(op.rate_m2_h, wireAvgRate),
        wireDeltaVsWirePct: pctDelta(op.line_per_m2, wireAvgWirePerM2),
      };
    },
  };
}

export function computeOperationBenchmark(
  op: OperationKpiRow,
  allOperations: OperationKpiRow[]
): OperationBenchmark {
  return buildBenchmarkIndex(allOperations).getBenchmark(op);
}

export function computeComparisonHighlights(ops: OperationKpiRow[]): ComparisonHighlights {
  let bestRateOpId: number | null = null;
  let bestRateVal = -Infinity;

  let bestWireEffOpId: number | null = null;
  let bestWireEffVal = Infinity;

  let highestAreaOpId: number | null = null;
  let highestAreaVal = -Infinity;

  let lowestDowntimeOpId: number | null = null;
  let lowestDowntimeVal = Infinity;

  for (const op of ops) {
    const id = op.operation_id;
    if (id === null || id === undefined) continue;

    if (isFiniteNum(op.rate_m2_h) && op.rate_m2_h > bestRateVal) {
      bestRateVal = op.rate_m2_h;
      bestRateOpId = id;
    }
    if (isFiniteNum(op.line_per_m2) && op.line_per_m2 > 0 && op.line_per_m2 < bestWireEffVal) {
      bestWireEffVal = op.line_per_m2;
      bestWireEffOpId = id;
    }
    if (isFiniteNum(op.area_m2) && op.area_m2 > highestAreaVal) {
      highestAreaVal = op.area_m2;
      highestAreaOpId = id;
    }
    if (isFiniteNum(op.downtime_before_h) && op.downtime_before_h >= 0 && op.downtime_before_h < lowestDowntimeVal) {
      lowestDowntimeVal = op.downtime_before_h;
      lowestDowntimeOpId = id;
    }
  }

  return {
    bestRateOpId,
    bestWireEffOpId,
    highestAreaOpId,
    lowestDowntimeOpId,
  };
}

export function buildOperationsExportUrl(filters: ExplorerFilters): string {
  const sp = new URLSearchParams({ dataset: "operations" });
  if (filters.q.trim()) sp.set("q", filters.q.trim());
  if (filters.stone && filters.stone !== "all") sp.set("stone", filters.stone);
  if (filters.wire && filters.wire !== "all") sp.set("wire", filters.wire);
  if (filters.status && filters.status !== "all") sp.set("status", filters.status);
  if (filters.groove && filters.groove !== "all") sp.set("groove", filters.groove);
  if (filters.machine && filters.machine !== "all") sp.set("machine", filters.machine);
  return `/api/export?${sp.toString()}`;
}
