export interface ParetoItem {
  category: string;
  value: number;
  count: number;
  sharePct: number;
  cumulativePct: number;
  isVital80: boolean;
}

export interface ParetoSummary {
  items: ParetoItem[];
  totalValue: number;
  totalCount: number;
  vitalFewCount: number;
  topCategory: string | null;
}

/**
 * Aggregates raw cause events into a classic 80/20 Pareto breakdown sorted descending by impact value.
 */
export function buildPareto(
  events: Array<{ category: string | null | undefined; value: number }>
): ParetoSummary {
  const buckets = new Map<string, { value: number; count: number }>();

  for (const ev of events) {
    if (!Number.isFinite(ev.value) || ev.value <= 0) continue;
    const cat = (ev.category ?? "").trim() || "Unclassified";
    const cur = buckets.get(cat) ?? { value: 0, count: 0 };
    cur.value += ev.value;
    cur.count += 1;
    buckets.set(cat, cur);
  }

  const sorted = Array.from(buckets.entries()).sort((a, b) => b[1].value - a[1].value);
  const totalValue = sorted.reduce((acc, [, v]) => acc + v.value, 0);
  const totalCount = sorted.reduce((acc, [, v]) => acc + v.count, 0);

  let cumulative = 0;
  let vitalFewCount = 0;

  const items: ParetoItem[] = sorted.map(([category, stat], idx) => {
    const prevCumPct = totalValue > 0 ? (cumulative / totalValue) * 100 : 0;
    cumulative += stat.value;
    const sharePct = totalValue > 0 ? (stat.value / totalValue) * 100 : 0;
    const cumulativePct = totalValue > 0 ? (cumulative / totalValue) * 100 : 0;
    const isVital80 = idx === 0 || prevCumPct < 80;
    if (isVital80) vitalFewCount += 1;

    return {
      category,
      value: Math.round(stat.value * 100) / 100,
      count: stat.count,
      sharePct: Math.round(sharePct * 10) / 10,
      cumulativePct: Math.min(100, Math.round(cumulativePct * 10) / 10),
      isVital80,
    };
  });

  return {
    items,
    totalValue: Math.round(totalValue * 100) / 100,
    totalCount,
    vitalFewCount,
    topCategory: items[0]?.category ?? null,
  };
}

/**
 * Builds a Defect & Abort Pareto combining rejected slabs from quality_records
 * and aborted operation reasons.
 */
export function buildDefectAndAbortPareto(args: {
  qualityRecords: Array<{
    reject_cause: string | null;
    rejected_slabs: number | null;
  }>;
  abortedOperations: Array<{
    status: string | null;
    abort_reason?: string | null;
    slabs?: number | null;
  }>;
}): ParetoSummary {
  const events: Array<{ category: string; value: number }> = [];

  for (const q of args.qualityRecords) {
    const rej = Number(q.rejected_slabs ?? 0);
    if (rej > 0) {
      events.push({
        category: (q.reject_cause ?? "").trim() || "Slab Rejection (Unspecified)",
        value: rej,
      });
    }
  }

  for (const op of args.abortedOperations) {
    if ((op.status ?? "").toLowerCase() === "aborted") {
      events.push({
        category: (op.abort_reason ?? "").trim()
          ? `Aborted: ${(op.abort_reason ?? "").trim()}`
          : "Aborted Operation",
        value: Math.max(1, Number(op.slabs ?? 1)),
      });
    }
  }

  return buildPareto(events);
}
