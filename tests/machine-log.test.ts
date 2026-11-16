import { describe, it, expect } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { isMachineLog, parseMachineLogCsv } from "../lib/machine-log";

const machineCsvPath = path.resolve(__dirname, "../samples/log.CSV");

describe("machine-log.ts — Native Machine Log Parser (AGENTS22.md §3.1)", () => {
  it("parses samples/log.CSV and matches all AGENTS22.md §3.1 expected figures", () => {
    const raw = fs.readFileSync(machineCsvPath, "utf8");
    expect(isMachineLog(raw)).toBe(true);

    const res = parseMachineLogCsv(raw, {
      operationId: 111,
      cuttingDate: "2026-04-19",
      bucketSeconds: 60,
    });

    expect(res.kind).toBe("machine_log");
    expect(res.operation_id).toBe(111);

    // Header checks (AGENTS22.md §3.1)
    expect(res.header.cutting_number).toBe("1970010115");
    expect(res.header.cutting_start_time).toBe("13:21:37");
    expect(res.header.marble_length_mm).toBe(2500);
    expect(res.header.marble_width_mm).toBe(2000);
    expect(res.header.marble_height_mm).toBe(2000);
    expect(res.header.planned_minutes).toBe(1288); // 21h 28m 0s
    expect(res.header.max_slices).toBe(645);
    expect(res.header.planned_line_cost_m).toBeCloseTo(12647.17, 2);
    expect(res.header.planned_line_cost_avg_m_m2).toBeCloseTo(3.921603, 5);
    expect(res.header.planned_area_m2).toBeCloseTo(3225, 2); // 2.5 * 2.0 * 645 = 3225 m2

    // 10 rows total (step 1 at pos 0 + 9 active cutting steps); sum = 12,647.17 m & 1,288 min
    expect(res.steps.length).toBe(10);
    const activeSteps = res.steps.filter((s) => s.machine_cost_time_min > 0);
    expect(activeSteps.length).toBe(9);

    const sumStepTime = res.steps.reduce(
      (acc, s) => acc + s.machine_cost_time_min,
      0
    );
    const sumStepLine = res.steps.reduce(
      (acc, s) => acc + s.machine_cost_line_m,
      0
    );
    expect(Math.round(sumStepTime)).toBe(1288);
    expect(sumStepLine).toBeCloseTo(12647.17, 2);

    // Telemetry: 20 raw samples @ 5s (13:21:38 -> 13:23:13), down-sampled into 3 60s buckets
    expect(res.raw_telemetry_rows).toBe(20);
    expect(res.telemetry.length).toBe(3);
    expect(res.status).toBe("running");

    // Verify checks raised: 1970 clock Info, reversal needed Check, duplicate telemetry columns Check, running status Info
    const fieldsChecked = new Set(res.checks.map((c) => c.field));
    expect(fieldsChecked.has("cutting_number")).toBe(true);
    expect(fieldsChecked.has("planned_line_cost_m")).toBe(true);
    expect(fieldsChecked.has("telemetry_columns")).toBe(true);
    expect(fieldsChecked.has("status")).toBe(true);
  });

  it("rejects non-machine-log CSVs and throws when cuttingDate is invalid", () => {
    expect(isMachineLog("Operation ID,Stone Name\n1,Volax")).toBe(false);
    const raw = fs.readFileSync(machineCsvPath, "utf8");
    expect(() =>
      parseMachineLogCsv(raw, {
        operationId: 112,
        cuttingDate: "bad-date",
      })
    ).toThrow();
  });
});
