import { describe, it, expect } from "vitest";
import fs from "node:fs";
import path from "node:path";
import {
  detectCsvKind,
  parseOperationsCsv,
  parseStepsCsv,
} from "../lib/ingest";

const opsCsvPath = path.resolve(
  __dirname,
  "../samples/sample-operations-log.csv"
);
const stepsCsvPath = path.resolve(
  __dirname,
  "../samples/sample-steps-log.csv"
);
const machineCsvPath = path.resolve(__dirname, "../samples/log.CSV");

describe("ingest.ts — Operations & Steps CSV Parsers (AGENTS22.md §3.2 & §3.3)", () => {
  it("auto-detects all 3 CSV formats accurately", () => {
    const opsRaw = fs.readFileSync(opsCsvPath, "utf8");
    const stepsRaw = fs.readFileSync(stepsCsvPath, "utf8");
    const machineRaw = fs.readFileSync(machineCsvPath, "utf8");

    expect(detectCsvKind(opsRaw)).toBe("operations");
    expect(detectCsvKind(stepsRaw)).toBe("steps");
    expect(detectCsvKind(machineRaw)).toBe("machine_log");
  });

  it("parses sample-operations-log.csv into 110 operations and 172 stone lines", () => {
    const opsRaw = fs.readFileSync(opsCsvPath, "utf8");
    const res = parseOperationsCsv(opsRaw);

    expect(res.kind).toBe("operations");
    expect(res.operations.length).toBe(110);

    const totalStoneRows = res.operations.reduce(
      (acc, op) => acc + op.stones.length,
      0
    );
    expect(totalStoneRows).toBe(172);

    const distinctWires = new Set(
      res.operations.map((o) => o.wire_serial).filter(Boolean)
    );
    expect(distinctWires.size).toBe(31);

    const distinctStones = new Set(
      res.operations.flatMap((o) => o.stones.map((s) => s.stone_name))
    );
    expect(distinctStones.size).toBe(16);
  });

  it("parses sample-steps-log.csv into 469 recipe steps across 62 operations", () => {
    const stepsRaw = fs.readFileSync(stepsCsvPath, "utf8");
    const res = parseStepsCsv(stepsRaw);

    expect(res.kind).toBe("steps");
    expect(res.steps.length).toBe(469);

    const distinctOps = new Set(res.steps.map((s) => s.operation_id));
    expect(distinctOps.size).toBe(62);
  });
});

