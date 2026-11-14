import fs from "node:fs";
import path from "node:path";
import { isMachineLog, parseMachineLogCsv } from "../lib/machine-log";

const logPath = path.join(process.cwd(), "samples", "log.CSV");
const csvText = fs.readFileSync(logPath, "utf8");

console.log("=== Testing Native Machine Log Parser (log.CSV) ===");
if (!isMachineLog(csvText)) {
  throw new Error("isMachineLog(csvText) returned false for log.CSV");
}

const result = parseMachineLogCsv(csvText, {
  operationId: 111,
  cuttingDate: "2026-10-15",
  bucketSeconds: 60,
});

// Non-zero steps (Step 1 is initial position at 0 min / 0 m; Steps 2-10 are the 9 active cutting steps)
const activeSteps = result.steps.filter((s) => s.machine_cost_time_min > 0);
const sumStepLineCost = result.steps.reduce(
  (acc, s) => acc + s.machine_cost_line_m,
  0
);
const sumStepTimeMin = result.steps.reduce(
  (acc, s) => acc + s.machine_cost_time_min,
  0
);
const areaFromLineCost =
  (result.header.planned_line_cost_m ?? 0) /
  (result.header.planned_line_cost_avg_m_m2 ?? 1);

console.log({
  cuttingNumber: result.header.cutting_number,
  cuttingStartTime: result.header.cutting_start_time,
  dimensionsMm: `${result.header.marble_length_mm}x${result.header.marble_width_mm}x${result.header.marble_height_mm}`,
  hardness: result.header.marble_hardness,
  plannedMinutes: result.header.planned_minutes,
  maxSlices: result.header.max_slices,
  plannedLineCostM: result.header.planned_line_cost_m,
  plannedLineCostAvg: result.header.planned_line_cost_avg_m_m2,
  plannedAreaM2: result.header.planned_area_m2,
  areaFromLineCost: Math.round(areaFromLineCost * 100) / 100,
  spoolA1: result.header.line_length_a1_m,
  spoolA2: result.header.line_length_a2_m,
  totalSteps: result.steps.length,
  activeCuttingSteps: activeSteps.length,
  sumStepLineCost: Math.round(sumStepLineCost * 100) / 100,
  sumStepTimeMin: Math.round(sumStepTimeMin * 100) / 100,
  rawTelemetryRows: result.raw_telemetry_rows,
  downsampledBuckets: result.telemetry.length,
  status: result.status,
  checks: result.checks.map((c) => `[${c.severity}] ${c.field}: ${c.message}`),
});

// Verify exact facts from AGENTS22.md §3.1:
// - Cutting Number 1970010115; start 13:21:37; block 2500x2000x2000 mm; hardness 10; planned 21 h 28 m (1288 min)
// - Max Slices 645; planned line cost 12,647.17 m; 3.921603 m/m2
// - 9 real cutting steps (10 rows including step 1 at pos 0); sum step line cost = 12,647.17 m and sum step time = 1,288 min
// - 3,225 m2 = 2.5 m * 2.0 m * 645
// - 20 telemetry rows (13:21:38 -> 13:23:13)
if (result.header.cutting_number !== "1970010115") {
  throw new Error(`Expected cutting_number 1970010115, got ${result.header.cutting_number}`);
}
if (result.header.cutting_start_time !== "13:21:37") {
  throw new Error(`Expected start time 13:21:37, got ${result.header.cutting_start_time}`);
}
if (result.header.planned_minutes !== 1288) {
  throw new Error(`Expected planned_minutes 1288, got ${result.header.planned_minutes}`);
}
if (result.header.max_slices !== 645) {
  throw new Error(`Expected max_slices 645, got ${result.header.max_slices}`);
}
if (result.header.planned_area_m2 !== 3225) {
  throw new Error(`Expected planned_area_m2 3225, got ${result.header.planned_area_m2}`);
}
if (activeSteps.length !== 9) {
  throw new Error(`Expected 9 active cutting steps, got ${activeSteps.length}`);
}
if (Math.abs(sumStepLineCost - 12647.17) > 0.01) {
  throw new Error(`Expected sum step line cost ~12647.17, got ${sumStepLineCost}`);
}
if (Math.round(sumStepTimeMin) !== 1288) {
  throw new Error(`Expected rounded sum step time 1288, got ${sumStepTimeMin}`);
}
if (result.raw_telemetry_rows !== 20) {
  throw new Error(`Expected 20 raw telemetry rows, got ${result.raw_telemetry_rows}`);
}
if (result.status !== "running") {
  throw new Error(`Expected status 'running' for partial telemetry log, got '${result.status}'`);
}

console.log("✅ All native machine log assertions passed (9 active steps, 12,647.17 m, 1,288 min, 3,225 m², 20 telemetry rows)!");
