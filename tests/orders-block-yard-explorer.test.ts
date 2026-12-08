import { describe, expect, it } from "vitest";
import {
  computeOrderComparisonHighlights,
  computeOrderUrgency,
  DEFAULT_ORDER_FILTERS,
  filterAndSortOrders,
  groupOrders,
  type OrderLineExplorerItem,
} from "../lib/orders-explorer";
import {
  computeBlockComparisonHighlights,
  DEFAULT_BLOCK_FILTERS,
  filterAndSortBlocks,
  groupBlocks,
  type RawBlockExplorerItem,
} from "../lib/block-yard-explorer";

const SAMPLE_ORDERS: OrderLineExplorerItem[] = [
  {
    lineId: 1,
    orderId: 10,
    orderNumber: "ORD-101",
    orderStatus: "in_production",
    customerId: 1,
    customerName: "Delta Marble",
    stoneId: 1,
    stoneName: "Volax",
    thicknessMm: 20,
    requiredAreaM2: 200,
    unitPricePerM2: 35,
    allocatedAreaM2: 80,
    remainingAreaM2: 120,
    fulfillmentPct: 40,
    lineValue: 7000,
    dueDate: "2026-12-05",
    createdAt: "2026-11-20T08:00:00Z",
    allocations: [{ id: 1, operationId: 108, allocatedAreaM2: 80, allocatedSlabs: 30, allocatedAt: "2026-12-01" }],
  },
  {
    lineId: 2,
    orderId: 11,
    orderNumber: "ORD-102",
    orderStatus: "confirmed",
    customerId: 2,
    customerName: "Cairo Projects",
    stoneId: 2,
    stoneName: "Sunny",
    thicknessMm: 20,
    requiredAreaM2: 150,
    unitPricePerM2: 25,
    allocatedAreaM2: 150,
    remainingAreaM2: 0,
    fulfillmentPct: 100,
    lineValue: 3750,
    dueDate: "2026-12-12",
    createdAt: "2026-11-25T08:00:00Z",
    allocations: [],
  },
];

const SAMPLE_BLOCKS: RawBlockExplorerItem[] = [
  {
    id: 1,
    blockCode: "BLK-01",
    stoneName: "Volax",
    quarry: "Drama",
    supplier: "Greek Stone",
    lengthMm: 2800,
    widthMm: 1600,
    heightMm: 1500,
    volumeM3: 6.72,
    estYieldAreaM2: 230,
    estYieldSlabs: 55,
    purchaseCost: 4600,
    costPerM3: 684.5,
    costPerYieldM2: 20,
    location: "Zone A",
    status: "in_yard",
    createdAt: "2026-12-01",
  },
  {
    id: 2,
    blockCode: "BLK-02",
    stoneName: "Volax",
    quarry: "Drama",
    supplier: "Greek Stone",
    lengthMm: 2600,
    widthMm: 1500,
    heightMm: 1400,
    volumeM3: 5.46,
    estYieldAreaM2: 180,
    estYieldSlabs: 45,
    purchaseCost: 3240,
    costPerM3: 593.4,
    costPerYieldM2: 18,
    location: "Zone B",
    status: "reserved",
    createdAt: "2026-12-02",
  },
];

describe("orders-explorer", () => {
  it("computes urgency, filters, groups, and highlights best orders", () => {
    expect(computeOrderUrgency(SAMPLE_ORDERS[0], "2026-12-08").urgency).toBe("overdue");
    expect(computeOrderUrgency(SAMPLE_ORDERS[1], "2026-12-08").urgency).toBe("fulfilled");

    expect(
      filterAndSortOrders(
        SAMPLE_ORDERS,
        { ...DEFAULT_ORDER_FILTERS, urgency: "overdue" },
        "2026-12-08"
      ).map((o) => o.lineId)
    ).toEqual([1]);

    const groups = groupOrders(SAMPLE_ORDERS, "customer", {
      noDueDate: "No Date",
      unknownCustomer: "Unknown",
      statusLabel: (s) => s,
    });
    expect(groups).toHaveLength(2);
    expect(groups[0].label).toBe("Delta Marble");

    const hl = computeOrderComparisonHighlights(SAMPLE_ORDERS);
    expect(hl.highestValueLineId).toBe(1);
    expect(hl.highestFulfillmentLineId).toBe(2);
    expect(hl.largestTargetLineId).toBe(1);
    expect(hl.earliestDueLineId).toBe(1);
  });
});

describe("block-yard-explorer", () => {
  it("filters, sorts, groups, and highlights candidate blocks", () => {
    expect(
      filterAndSortBlocks(SAMPLE_BLOCKS, {
        ...DEFAULT_BLOCK_FILTERS,
        sort: "cost_per_m2_asc",
      }).map((b) => b.id)
    ).toEqual([2, 1]);

    const groups = groupBlocks(SAMPLE_BLOCKS, "location", {
      unspecifiedLocation: "Unassigned",
      statusLabel: (s) => s,
    });
    expect(groups.map((g) => g.label)).toEqual(["Zone A", "Zone B"]);

    const hl = computeBlockComparisonHighlights(SAMPLE_BLOCKS);
    expect(hl.highestYieldId).toBe(1);
    expect(hl.lowestCostPerM2Id).toBe(2);
    expect(hl.largestVolumeId).toBe(1);
    expect(hl.lowestPurchaseCostId).toBe(2);
  });
});
