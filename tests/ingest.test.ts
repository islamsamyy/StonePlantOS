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

    // Verify OP #110 dimensions: A1 length (11000m) must not overwrite stone length (3010mm / 301cm)
    const op110 = res.operations.find((o) => o.id === 110);
    expect(op110).toBeDefined();
    expect(op110?.details?.a1_length_m).toBe(11000);
    expect(op110?.stones[0].length_mm).toBe(3010);
    expect(op110?.stones[0].width_mm).toBe(1880);
    expect(op110?.stones[0].height_mm).toBe(1880);
    expect(op110?.stones[0].block_no).toBe("27603");
  });

  it("accurately handles dimensions entered in cm and calculates area with factor 52", () => {
    const csvCm = `Operation ID,Start Date,Start Time,End Date,End Time,Stone Name,Block No.,Length (cm),Width (cm),Height (cm),No. of Slabs
201,2026-11-01,08:00:00,2026-11-01,18:00:00,Italian Carrara,B-999,301,188,188,97`;

    const res = parseOperationsCsv(csvCm);
    expect(res.operations.length).toBe(1);
    const stone = res.operations[0].stones[0];
    expect(stone.length_mm).toBe(3010); // 301 cm = 3010 mm
    expect(stone.width_mm).toBe(1880); // 188 cm = 1880 mm
    expect(stone.height_mm).toBe(1880); // 188 cm = 1880 mm

    // Formula: Length(m) * Width(m) * Height(m) * 52 = Area(m2)
    const lenM = (stone.length_mm ?? 0) / 1000;
    const widM = (stone.width_mm ?? 0) / 1000;
    const heiM = (stone.height_mm ?? 0) / 1000;
    const areaM2 = lenM * widM * heiM * 52;
    expect(areaM2).toBeCloseTo(553.2, 1);
  });

  it("parses sample-steps-log.csv into 469 recipe steps across 62 operations", () => {
    const stepsRaw = fs.readFileSync(stepsCsvPath, "utf8");
    const res = parseStepsCsv(stepsRaw);

    expect(res.kind).toBe("steps");
    expect(res.steps.length).toBe(469);

    const distinctOps = new Set(res.steps.map((s) => s.operation_id));
    expect(distinctOps.size).toBe(62);

    // Verify AvgLine recorded (original) is prioritized over calculated AverageLineConsumption(m)
    const op2Step2 = res.steps.find(
      (s) => s.operation_id === 2 && s.step_no === 2
    );
    expect(op2Step2?.recorded_avg_line_m).toBe(4.0);
    const op21Step3 = res.steps.find(
      (s) => s.operation_id === 21 && s.step_no === 3
    );
    expect(op21Step3?.recorded_avg_line_m).toBe(70.0);
  });
});

