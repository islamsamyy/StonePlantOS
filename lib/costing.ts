import type { OperationCostKpiRow, WireKpiRow } from "./kpi";

export const DEFAULT_SPOOL_LENGTH_M = 1000;
export const DEFAULT_SPOOL_PRODUCTIVITY_M2 = 1568.4;

/**
 * Recomputes operation wire_cost, total_cost, and cost_per_m2 using
 * spool-amortized wire economics:
 *   wire_cost = area_m2 * ((spool_length_m * wire_price_per_m) / spool_lifetime_area_m2)
 *
 * This avoids multiplying spool travel meters (ok.line_m ~21.7 m/m2) by the
 * per-meter diamond wire purchase price, which overstates wire cost by ~20x.
 */
export function applyAmortizedWireCost<T extends OperationCostKpiRow>(
  rows: T[],
  wires: Array<Pick<WireKpiRow, "wire_serial" | "initial_length_m" | "total_area_m2">>,
  wirePricePerM = 18.5
): T[] {
  const wireBySerial = new Map<
    string,
    { initialLengthM: number; totalAreaM2: number }
  >();
  for (const w of wires) {
    if (!w.wire_serial) continue;
    wireBySerial.set(w.wire_serial, {
      initialLengthM:
        w.initial_length_m && w.initial_length_m > 0
          ? w.initial_length_m
          : DEFAULT_SPOOL_LENGTH_M,
      totalAreaM2:
        w.total_area_m2 && w.total_area_m2 > 0
          ? w.total_area_m2
          : DEFAULT_SPOOL_PRODUCTIVITY_M2,
    });
  }

  return rows.map((row) => {
    const area = row.area_m2 ?? 0;
    if (area <= 0) {
      return row;
    }
    const wireMeta = row.wire_serial ? wireBySerial.get(row.wire_serial) : undefined;
    const spoolLengthM = wireMeta?.initialLengthM ?? DEFAULT_SPOOL_LENGTH_M;
    const spoolAreaM2 = Math.max(
      wireMeta?.totalAreaM2 ?? DEFAULT_SPOOL_PRODUCTIVITY_M2,
      1
    );
    const amortizedWirePerM2 = (spoolLengthM * wirePricePerM) / spoolAreaM2;
    const wireCost = area * amortizedWirePerM2;
    const powerCost = row.power_cost ?? 0;
    const labourCost = row.labour_cost ?? 0;
    const deprCost = row.depreciation_cost ?? 0;
    const totalCost = wireCost + powerCost + labourCost + deprCost;
    const costPerM2 = totalCost / area;

    return {
      ...row,
      wire_cost: wireCost,
      total_cost: totalCost,
      cost_per_m2: costPerM2,
    };
  });
}
