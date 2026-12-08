import type { ExtendedOperationDetailsPatch, MachineHeaderJob } from "./types";

export function buildMachineLogDetailsUpsert(
  operationId: number,
  header: MachineHeaderJob
): {
  operation_id: number;
  a1_length_m: number | null;
  a2_length_m: number | null;
  wire_on_spools_m: number | null;
  a1_length_end_m: number | null;
  a2_length_end_m: number | null;
} {
  const a1 = header.line_length_a1_m ?? null;
  const a2 = header.line_length_a2_m ?? null;
  const spoolsSum =
    a1 !== null || a2 !== null
      ? Math.round(((a1 ?? 0) + (a2 ?? 0)) * 10000) / 10000
      : null;
  return {
    operation_id: operationId,
    a1_length_m: a1,
    a2_length_m: a2,
    wire_on_spools_m: spoolsSum,
    a1_length_end_m: header.line_length_a1_end_m ?? null,
    a2_length_end_m: header.line_length_a2_end_m ?? null,
  };
}

const EXTENDED_DETAIL_KEYS = [
  "notes",
  "wire_diameter_mm",
  "roller_diameter_mm",
  "spool_a1_condition",
  "spool_a2_condition",
  "power_after",
  "a1_length_end_m",
  "a2_length_end_m",
  "tables_condition",
  "cut_straightness",
  "cabin_pulleys_condition",
  "roller_condition",
] as const;


export function buildExtendedDetailsPatch(
  rawInput: Record<string, unknown>,
  parsedData: Record<string, unknown>
): ExtendedOperationDetailsPatch {
  const patch: Record<string, unknown> = {};
  for (const key of EXTENDED_DETAIL_KEYS) {
    if (Object.prototype.hasOwnProperty.call(rawInput, key) && rawInput[key] !== undefined) {
      patch[key] = parsedData[key] ?? null;
    }
  }
  const mj =
    rawInput.machine_job && typeof rawInput.machine_job === "object"
      ? (rawInput.machine_job as Record<string, unknown>)
      : null;
  if (mj) {
    if (
      patch.a1_length_end_m === undefined &&
      typeof mj.line_length_a1_end_m === "number"
    ) {
      patch.a1_length_end_m = mj.line_length_a1_end_m;
    }
    if (
      patch.a2_length_end_m === undefined &&
      typeof mj.line_length_a2_end_m === "number"
    ) {
      patch.a2_length_end_m = mj.line_length_a2_end_m;
    }
  }
  return patch as ExtendedOperationDetailsPatch;
}


