export interface WireLifeInput {
  initialBeadMm: number | null | undefined;
  minBeadMm: number | null | undefined;
  currentBeadMm: number | null | undefined;
  totalAreaM2: number | null | undefined;
  dbStatus?: string | null;
}

export interface WireLifePrediction {
  initialBeadMm: number;
  minBeadMm: number;
  currentBeadMm: number;
  usableBeadMm: number;
  wearUsedMm: number;
  remainingBeadMm: number;
  lifeRemainingPct: number;
  wearMmPer100M2: number | null;
  estimatedRemainingM2: number | null;
  urgency: "healthy" | "inspect" | "retire";
}

/**
 * Predicts remaining diamond wire bead life and estimated remaining cuttable area (m²)
 * using actual observed wear rate when area > 0, or nominal fallback wear rate (0.04 mm / 100 m²).
 */
export function predictWireRemainingLife(
  input: WireLifeInput,
  defaults?: { initialBeadMm?: number; minBeadMm?: number }
): WireLifePrediction {
  const initialBeadMm =
    input.initialBeadMm && input.initialBeadMm > 0
      ? input.initialBeadMm
      : defaults?.initialBeadMm ?? 7.3;
  const minBeadMm =
    input.minBeadMm && input.minBeadMm > 0
      ? input.minBeadMm
      : defaults?.minBeadMm ?? 6.1;

  const usableBeadMm = Math.max(0.1, initialBeadMm - minBeadMm);
  const currentBeadMm =
    input.currentBeadMm && input.currentBeadMm > 0
      ? input.currentBeadMm
      : initialBeadMm;

  const wearUsedMm = Math.max(0, initialBeadMm - currentBeadMm);
  const remainingBeadMm = Math.max(0, currentBeadMm - minBeadMm);
  const lifeRemainingPct = Math.max(
    0,
    Math.min(100, (remainingBeadMm / usableBeadMm) * 100)
  );

  const area = input.totalAreaM2 && input.totalAreaM2 > 0 ? input.totalAreaM2 : 0;
  const wearMmPer100M2 =
    area > 0 && wearUsedMm > 0 ? (wearUsedMm / area) * 100 : null;

  const estimatedRemainingM2 =
    remainingBeadMm <= 0
      ? 0
      : wearMmPer100M2 && wearMmPer100M2 > 0
      ? (remainingBeadMm / wearMmPer100M2) * 100
      : null;

  const normStatus = (input.dbStatus ?? "").toLowerCase();
  let urgency: "healthy" | "inspect" | "retire" = "healthy";
  if (normStatus === "retired" || remainingBeadMm <= 0 || lifeRemainingPct <= 10) {
    urgency = "retire";
  } else if (normStatus === "warning" || normStatus === "inspection" || lifeRemainingPct <= 30) {
    urgency = "inspect";
  }

  return {
    initialBeadMm,
    minBeadMm,
    currentBeadMm,
    usableBeadMm,
    wearUsedMm,
    remainingBeadMm,
    lifeRemainingPct,
    wearMmPer100M2,
    estimatedRemainingM2,
    urgency,
  };
}
