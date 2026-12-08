export type OrderSort =
  | "due_asc"
  | "fulfillment_asc"
  | "value_desc"
  | "target_desc"
  | "newest";

export type OrderGroupBy = "none" | "status" | "customer" | "due_week";

export type OrderViewMode = "cards" | "feed";

export type OrderUrgency = "overdue" | "due_soon" | "on_track" | "fulfilled" | "no_date";

export interface OrderAllocationSummary {
  id: number;
  operationId: number;
  allocatedAreaM2: number;
  allocatedSlabs: number | null;
  allocatedAt: string | null;
}

export interface OrderLineExplorerItem {
  lineId: number;
  orderId: number;
  orderNumber: string;
  orderStatus: string;
  customerId: number;
  customerName: string;
  stoneId: number | null;
  stoneName: string;
  thicknessMm: number;
  requiredAreaM2: number;
  unitPricePerM2: number;
  allocatedAreaM2: number;
  remainingAreaM2: number;
  fulfillmentPct: number;
  lineValue: number;
  dueDate: string | null;
  createdAt: string | null;
  allocations: OrderAllocationSummary[];
}

export interface OrderFilters {
  q: string;
  urgency: "ALL" | OrderUrgency;
  status: string;
  sort: OrderSort;
}

export const DEFAULT_ORDER_FILTERS: OrderFilters = {
  q: "",
  urgency: "ALL",
  status: "ALL",
  sort: "due_asc",
};

export interface OrderGroup {
  key: string;
  label: string;
  items: OrderLineExplorerItem[];
  totalTargetM2: number;
  totalAllocatedM2: number;
  totalValue: number;
}

export interface OrderComparisonHighlights {
  highestValueLineId: number | null;
  highestFulfillmentLineId: number | null;
  largestTargetLineId: number | null;
  earliestDueLineId: number | null;
}

export function computeOrderUrgency(
  item: Pick<OrderLineExplorerItem, "dueDate" | "fulfillmentPct" | "orderStatus">,
  referenceDateIso: string
): { urgency: OrderUrgency; daysUntilDue: number | null } {
  if (
    item.fulfillmentPct >= 99.9 ||
    item.orderStatus === "completed" ||
    item.orderStatus === "delivered" ||
    item.orderStatus === "shipped"
  ) {
    return { urgency: "fulfilled", daysUntilDue: null };
  }
  if (!item.dueDate) {
    return { urgency: "no_date", daysUntilDue: null };
  }
  const refMs = Date.parse(`${referenceDateIso.slice(0, 10)}T00:00:00Z`);
  const dueMs = Date.parse(`${item.dueDate.slice(0, 10)}T00:00:00Z`);
  if (Number.isNaN(refMs) || Number.isNaN(dueMs)) {
    return { urgency: "no_date", daysUntilDue: null };
  }
  const days = Math.round((dueMs - refMs) / 86400000);
  if (days < 0) return { urgency: "overdue", daysUntilDue: days };
  if (days <= 7) return { urgency: "due_soon", daysUntilDue: days };
  return { urgency: "on_track", daysUntilDue: days };
}

function getIsoWeekKey(dateStr: string): string {
  const d = new Date(`${dateStr.slice(0, 10)}T00:00:00Z`);
  if (Number.isNaN(d.getTime())) return "__no_date__";
  const dayNum = d.getUTCDay() || 7;
  d.setUTCDate(d.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
  const weekNo = Math.ceil(((d.getTime() - yearStart.getTime()) / 86400000 + 1) / 7);
  return `${d.getUTCFullYear()}-W${String(weekNo).padStart(2, "0")}`;
}

export function filterAndSortOrders(
  items: OrderLineExplorerItem[],
  filters: OrderFilters,
  referenceDateIso: string
): OrderLineExplorerItem[] {
  const q = filters.q.trim().toLowerCase();
  const filtered = items.filter((item) => {
    if (filters.status !== "ALL" && item.orderStatus !== filters.status) {
      return false;
    }
    if (filters.urgency !== "ALL") {
      const { urgency } = computeOrderUrgency(item, referenceDateIso);
      if (urgency !== filters.urgency) return false;
    }
    if (q) {
      const match =
        item.orderNumber.toLowerCase().includes(q) ||
        item.customerName.toLowerCase().includes(q) ||
        item.stoneName.toLowerCase().includes(q);
      if (!match) return false;
    }
    return true;
  });

  const sorted = [...filtered];
  sorted.sort((a, b) => {
    const fallback = b.lineId - a.lineId;
    switch (filters.sort) {
      case "due_asc": {
        if (a.dueDate && b.dueDate) return a.dueDate.localeCompare(b.dueDate) || fallback;
        if (a.dueDate) return -1;
        if (b.dueDate) return 1;
        return fallback;
      }
      case "fulfillment_asc":
        return a.fulfillmentPct - b.fulfillmentPct || fallback;
      case "value_desc":
        return b.lineValue - a.lineValue || fallback;
      case "target_desc":
        return b.requiredAreaM2 - a.requiredAreaM2 || fallback;
      case "newest":
      default:
        return fallback;
    }
  });
  return sorted;
}

export function groupOrders(
  items: OrderLineExplorerItem[],
  groupBy: OrderGroupBy,
  labels: {
    noDueDate: string;
    unknownCustomer: string;
    statusLabel: (status: string) => string;
  }
): OrderGroup[] {
  if (groupBy === "none") return [];

  const map = new Map<string, { label: string; items: OrderLineExplorerItem[] }>();
  for (const item of items) {
    let key: string;
    let label: string;
    if (groupBy === "status") {
      key = item.orderStatus || "confirmed";
      label = labels.statusLabel(key);
    } else if (groupBy === "customer") {
      key = item.customerName ? item.customerName.toLowerCase() : "__unknown__";
      label = item.customerName || labels.unknownCustomer;
    } else {
      key = item.dueDate ? getIsoWeekKey(item.dueDate) : "__no_date__";
      label = key === "__no_date__" ? labels.noDueDate : key;
    }

    const existing = map.get(key);
    if (existing) existing.items.push(item);
    else map.set(key, { label, items: [item] });
  }

  const groups: OrderGroup[] = Array.from(map.entries()).map(([key, bucket]) => ({
    key,
    label: bucket.label,
    items: bucket.items,
    totalTargetM2: bucket.items.reduce((a, x) => a + x.requiredAreaM2, 0),
    totalAllocatedM2: bucket.items.reduce((a, x) => a + x.allocatedAreaM2, 0),
    totalValue: bucket.items.reduce((a, x) => a + x.lineValue, 0),
  }));

  if (groupBy === "due_week") {
    groups.sort((a, b) => {
      if (a.key === "__no_date__") return 1;
      if (b.key === "__no_date__") return -1;
      return a.key.localeCompare(b.key);
    });
  } else {
    groups.sort((a, b) => b.totalTargetM2 - a.totalTargetM2);
  }

  return groups;
}

export function computeOrderComparisonHighlights(
  items: OrderLineExplorerItem[]
): OrderComparisonHighlights {
  let highestValueLineId: number | null = null;
  let highestValue = -Infinity;

  let highestFulfillmentLineId: number | null = null;
  let highestFulfillment = -Infinity;

  let largestTargetLineId: number | null = null;
  let largestTarget = -Infinity;

  let earliestDueLineId: number | null = null;
  let earliestDue: string | null = null;

  for (const item of items) {
    if (item.lineValue > highestValue) {
      highestValue = item.lineValue;
      highestValueLineId = item.lineId;
    }
    if (item.fulfillmentPct > highestFulfillment) {
      highestFulfillment = item.fulfillmentPct;
      highestFulfillmentLineId = item.lineId;
    }
    if (item.requiredAreaM2 > largestTarget) {
      largestTarget = item.requiredAreaM2;
      largestTargetLineId = item.lineId;
    }
    if (item.dueDate && (!earliestDue || item.dueDate < earliestDue)) {
      earliestDue = item.dueDate;
      earliestDueLineId = item.lineId;
    }
  }

  return {
    highestValueLineId,
    highestFulfillmentLineId,
    largestTargetLineId,
    earliestDueLineId,
  };
}
