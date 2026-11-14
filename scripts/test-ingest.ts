import fs from "node:fs";
import path from "node:path";
import { parseOperationsCsv, parseStepsCsv, detectCsvKind } from "../lib/ingest";

const opsCsvPath = path.join(process.cwd(), "samples", "sample-operations-log.csv");
const stepsCsvPath = path.join(process.cwd(), "samples", "sample-steps-log.csv");

const opsCsv = fs.readFileSync(opsCsvPath, "utf8");
const stepsCsv = fs.readFileSync(stepsCsvPath, "utf8");

console.log("=== Testing Flat CSV Ingestion ===");
const detectedOps = detectCsvKind(opsCsv);
const detectedSteps = detectCsvKind(stepsCsv);
console.log("Detected kinds:", { detectedOps, detectedSteps });

if (detectedOps !== "operations") {
  throw new Error(`Expected 'operations' kind, got '${detectedOps}'`);
}
if (detectedSteps !== "steps") {
  throw new Error(`Expected 'steps' kind, got '${detectedSteps}'`);
}

const opsResult = parseOperationsCsv(opsCsv);
const totalStoneRows = opsResult.operations.reduce(
  (acc, op) => acc + op.stones.length,
  0
);
const uniqueWires = new Set(
  opsResult.operations.map((o) => o.wire_serial).filter(Boolean)
);
const uniqueStones = new Set(
  opsResult.operations.flatMap((o) => o.stones.map((s) => s.stone_name))
);

console.log({
  operationsCount: opsResult.operations.length,
  stoneRowsCount: totalStoneRows,
  uniqueWiresCount: uniqueWires.size,
  uniqueStonesCount: uniqueStones.size,
  checksRaised: opsResult.checks.length,
});

const stepsResult = parseStepsCsv(stepsCsv);
const uniqueStepOps = new Set(stepsResult.steps.map((s) => s.operation_id));
console.log({
  stepsCount: stepsResult.steps.length,
  operationsWithSteps: uniqueStepOps.size,
  stepChecksRaised: stepsResult.checks.length,
});

// Assert exact expected counts from AGENTS22.md §3.2 & §3.3
if (opsResult.operations.length !== 110) {
  throw new Error(`Expected 110 operations, got ${opsResult.operations.length}`);
}
if (totalStoneRows !== 172) {
  throw new Error(`Expected 172 stone rows, got ${totalStoneRows}`);
}
if (uniqueWires.size !== 31) {
  throw new Error(`Expected 31 unique wires, got ${uniqueWires.size}`);
}
if (uniqueStones.size !== 16) {
  throw new Error(`Expected 16 unique stones, got ${uniqueStones.size}`);
}
if (stepsResult.steps.length !== 469) {
  throw new Error(`Expected 469 steps, got ${stepsResult.steps.length}`);
}
if (uniqueStepOps.size !== 62) {
  throw new Error(`Expected 62 operations in steps log, got ${uniqueStepOps.size}`);
}

console.log("✅ All flat-CSV ingestion assertions passed (110 ops, 172 stones, 31 wires, 16 stones, 469 steps across 62 ops)!");

