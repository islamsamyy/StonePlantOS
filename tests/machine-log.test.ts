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

  it("strict mode parses Cutting Start Time + Cutting End Time midnight rollover and denies unknown fields", () => {
    const snippet = `,,,
,,,
Cutting Start Time,09:43:18,,,
Time Need,13h,23m,0s
Line Cost,7467.94m,,,
Line Cost Avg,2.31564m/m2,,,
Line Length A1,9989.70m,,,
Line Length A2,10607.99m,,,
Step,Feed Position mm,Feed Velocity mm/min,Line m/s,Forword Length m,Backword Length m,Tension A1 N,Tension A2 N,Tension B1 N,Tension B2 N,Swing Angle d,Swing Velo d/min,Time Cost Step min,Line Cost Step m,Line Cost Avg m/min
1,0,1.8,22,1200,1195,180,180,0,0,0,0,0,0,0
2,100,1.8,22,1200,1195,180,180,0,0,0,0,55.55556,137.8965,2.482136
9,0,0,0,0,0,0,0,0,0,0,0,0,0,0
Time,Feed abs Position,Feed Cutting Position,Feed Velocity,Line Velocity
09:43:23,426.4,0,0,0
09:43:28,426.5,0.13,1.8,-17.7
Cutting End Time,03:43:00,,,`;

    expect(isMachineLog(snippet)).toBe(true);
    const res = parseMachineLogCsv(snippet, {
      operationId: 1,
      cuttingDate: "2026-11-16",
      strict: true,
    });
    expect(res.status).toBe("completed");
    expect(res.started_at).toBe("2026-11-16T09:43:23");
    expect(res.ended_at).toBe("2026-11-17T03:43:00"); // Midnight rollover!
    expect(res.steps.length).toBe(2); // Step 9 all-zero ignored
    expect(res.header.line_length_a1_m).toBeCloseTo(9989.7, 2);

    // Strict mode denies unexpected keys
    const badSnippet = snippet.replace(
      "Cutting Start Time,09:43:18,,,",
      "Unknown Rogue Field,123,,,\nCutting Start Time,09:43:18,,,"
    );
    expect(() =>
      parseMachineLogCsv(badSnippet, {
        operationId: 1,
        cuttingDate: "2026-11-16",
        strict: true,
      })
    ).toThrow(/Denied: Unexpected header key/);
  });
});
