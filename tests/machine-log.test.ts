import { describe, it, expect } from "vitest";
import fs from "node:fs";
import path from "node:path";
import {
  isMachineLog,
  cleanMachineLogCsv,
  parseMachineLogCsv,
  normalizeCleanedCsvFilename,
  buildMachineLogDetailsUpsert,
  buildExtendedDetailsPatch,
} from "../lib/machine-log";

const machineCsvPath = path.resolve(__dirname, "../samples/log.CSV");

describe("machine-log.ts — Native Machine Log Parser & Cleaner (1970010168 format)", () => {
  it("parses samples/log.CSV, strips false PLC header fields, and produces cleaned_csv", () => {
    const raw = fs.readFileSync(machineCsvPath, "utf8");
    expect(isMachineLog(raw)).toBe(true);

    const res = parseMachineLogCsv(raw, {
      operationId: 111,
      cuttingDate: "2026-04-19",
      bucketSeconds: 60,
    });

    expect(res.kind).toBe("machine_log");
    expect(res.operation_id).toBe(111);

    // Stripped false PLC fields are null
    expect(res.header.cutting_number).toBeNull();
    expect(res.header.marble_length_mm).toBeNull();
    expect(res.header.marble_width_mm).toBeNull();
    expect(res.header.marble_height_mm).toBeNull();
    expect(res.header.marble_hardness).toBeNull();
    expect(res.header.acc_time_s).toBeNull();
    expect(res.header.jerk_time_s).toBeNull();
    expect(res.header.extra_cycle).toBeNull();
    expect(res.header.max_slices).toBeNull();
    expect(res.header.web_length_m).toBeNull();
    expect(res.header.planned_area_m2).toBeNull();

    // Kept verified PLC header fields
    expect(res.header.cutting_start_time).toBe("13:21:37");
    expect(res.header.planned_minutes).toBe(1288); // 21h 28m 0s
    expect(res.header.planned_line_cost_m).toBeCloseTo(12647.17, 2);
    expect(res.header.planned_line_cost_avg_m_m2).toBeCloseTo(3.921603, 5);
    expect(res.header.start_pos_mm).toBe(0);
    expect(res.header.end_pos_mm).toBe(2120);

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

    // Cleaned CSV has false info fields stripped
    expect(res.cleaned_csv).toContain("Cutting Start Time,13:21:37");
    expect(res.cleaned_csv).not.toContain("Cutting Number");
    expect(res.cleaned_csv).not.toContain("Marble Length");
    expect(res.cleaned_csv).not.toContain("Max Slices");
    expect(res.cleaned_csv).not.toContain("Web Length");

    // Verify checks raised: reversal needed Check, duplicate telemetry columns Check, running status Info
    const fieldsChecked = new Set(res.checks.map((c) => c.field));
    expect(fieldsChecked.has("planned_line_cost_m")).toBe(true);
    expect(fieldsChecked.has("telemetry_columns")).toBe(true);
    expect(fieldsChecked.has("status")).toBe(true);
  });

  it("cleans annotated tarin-style PLC logs into the exact 1970010168 output format and captures footer spool lengths", () => {
    const tarinAnnotated = `Column1,Column2,Column3,Column4,Column5
,,,,
Cutting Number,1970010169,,,false info
Cutting Start Time,0.88534722222222217,,,right info
Marble Length,2500mm,,,false info
Marble Width,2000mm,,,false info
Marble Height,2000mm,,,false info
Marble Hardness,10,,,right info
Time Need,20h,13m,0s,false info
Acc Time,5s,,,false info
Jerk Time,1s,,,false info
Extra Cycle,300,,,false info
Max Slices,645,,,false info
Line Cost,13104.44m,,,right info
Line Cost Avg,4.063393m/m2,,,right info
Web Length,7120.468m,,,false info
Start Position,0mm,,,right info
End Position,2130mm,,,right info
,,,,
Line Length A1,18572.3066928536m,,,
Line Length A2,9563.77744981647m,,,
Line Length B1,0m,,,
Line Length B2,0m,,,
,,,,
primary recipe,,,,
Step,Feed Position mm,Feed Velocity mm/min,Line m/s,Forword Length m,Backword Length m,Tension A1 N,Tension A2 N,Tension B1 N,Tension B2 N,Swing Angle d,Swing Velo d/min,Time Cost Step min,Line Cost Step m,Line Cost Avg m/min
1,0,1.4,22,1550,1540,180,180,0,0,0,0,0,0,0
2,100,1.4,22,1550,1540,180,180,0,0,0,0,71.42857,499.1936,6.98871
11,0,0,0,0,0,0,0,0,0,0,0,0,0,0
cutting start,,,,
Time,Feed abs Position,Feed Cutting Position,Feed Velocity,Line Velocity
0.88537037037037036,152.644819,0,0,0
0.88542824074074078,152.678509,0.03369,1.4,-4.9456
cutting end,,,,
Cutting End Time,0.96944444444444444,,right info,
Line Length A1,18241.2928950712m,,right info,
Line Length A2,9894.79124759883m,,right info,
Line Length B1,0m,,,
Line Length B2,0m,,,`;

    expect(isMachineLog(tarinAnnotated)).toBe(true);
    const cleaned = cleanMachineLogCsv(tarinAnnotated);

    expect(cleaned).not.toContain("Column1");
    expect(cleaned).not.toContain("false info");
    expect(cleaned).not.toContain("right info");
    expect(cleaned).not.toContain("Cutting Number");
    expect(cleaned).not.toContain("Marble Length");
    expect(cleaned).not.toContain("Marble Hardness");
    expect(cleaned).not.toContain("Acc Time");
    expect(cleaned).not.toContain("Max Slices");
    expect(cleaned).not.toContain("Web Length");
    expect(cleaned).not.toContain("primary recipe");
    expect(cleaned).not.toContain("cutting start");
    expect(cleaned).not.toContain("cutting end");

    // Verify normalized HH:MM:SS timestamps and kept sections
    expect(cleaned).toContain("Cutting Start Time,21:14:54");
    expect(cleaned).toContain("Time Need,20h,13m,0s");
    expect(cleaned).toContain("Line Cost,13104.44m");
    expect(cleaned).toContain("Start Position,0mm");
    expect(cleaned).toContain("End Position,2130mm");
    expect(cleaned).toContain("Line Length A1,18572.3066928536m");
    expect(cleaned).toContain("21:14:56,152.644819,0,0,0");
    expect(cleaned).toContain("Cutting End Time,23:16:00");
    expect(cleaned).toContain("Line Length A1,18241.2928950712m");
    expect(cleaned).toContain("Line Length A2,9894.79124759883m");

    const parsed = parseMachineLogCsv(tarinAnnotated, {
      operationId: 115,
      cuttingDate: "2026-11-18",
      strict: true,
    });
    expect(parsed.status).toBe("completed");
    expect(parsed.started_at).toBe("2026-11-18T21:14:56");
    expect(parsed.ended_at).toBe("2026-11-18T23:16:00");
    expect(parsed.header.line_length_a1_m).toBeCloseTo(18572.31, 2);
    expect(parsed.header.line_length_a2_m).toBeCloseTo(9563.78, 2);
    expect(parsed.header.line_length_a1_end_m).toBeCloseTo(18241.29, 2);
    expect(parsed.header.line_length_a2_end_m).toBeCloseTo(9894.79, 2);
    expect(parsed.header.line_length_b1_end_m).toBe(0);
    expect(parsed.header.line_length_b2_end_m).toBe(0);
  });

  it("ignores column-A annotations, strips trailing empty/annotation cells from telemetry headers, and parses midnight '0' timestamps", () => {
    const snippetWithTrailingHeaderPad = `Cutting Start Time,0:00:00,,,right info
Time Need,1h,0m,0s,
Line Cost,500m,,,
Line Cost Avg,2.0m/m2,,,
Start Position,0mm,,,
End Position,100mm,,,
Line Length A1,5000m,,,
Line Length A2,5000m,,,
right info,,,,
Step,Feed Position mm,Feed Velocity mm/min,Line m/s,Forword Length m,Backword Length m,Tension A1 N,Tension A2 N,Tension B1 N,Tension B2 N,Swing Angle d,Swing Velo d/min,Time Cost Step min,Line Cost Step m,Line Cost Avg m/min
1,0,1.4,22,1550,1540,180,180,0,0,0,0,0,0,0
2,100,1.4,22,1550,1540,180,180,0,0,0,0,60,500,8.33
Time,Feed abs Position,Feed Cutting Position,,,right info
0,152.64,0,,,
0.00005787037037037,152.68,0.04,,,
false info,,,,
Cutting End Time,01:00:00,,,`;

    const res = parseMachineLogCsv(snippetWithTrailingHeaderPad, {
      operationId: 120,
      cuttingDate: "2026-11-18",
      strict: true,
    });
    expect(res.raw_telemetry_rows).toBe(2);
    const channelKeys = Object.keys(res.telemetry[0].channels);
    expect(channelKeys).toEqual(["Feed abs Position", "Feed Cutting Position"]);
  });

  it("normalizes .xlsx filenames to .csv, builds operation_details upsert payload, and preserves omitted extended details", () => {
    expect(normalizeCleanedCsvFilename("1970010168.xlsx")).toBe("1970010168.csv");
    expect(normalizeCleanedCsvFilename("tarin.XLSX")).toBe("tarin.csv");
    expect(normalizeCleanedCsvFilename("log.CSV")).toBe("log.CSV");

    const parsed = parseMachineLogCsv(
      `Cutting Start Time,21:14:54
Time Need,1h,0m,0s
Line Length A1,18572.3m
Line Length A2,9563.7m
Step,Feed Position mm,Feed Velocity mm/min,Line m/s,Forword Length m,Backword Length m,Tension A1 N,Tension A2 N,Tension B1 N,Tension B2 N,Swing Angle d,Swing Velo d/min,Time Cost Step min,Line Cost Step m,Line Cost Avg m/min
1,0,1.4,22,1550,1540,180,180,0,0,0,0,0,0,0
Time,Feed abs Position
21:14:56,152.64
Cutting End Time,23:16:00
Line Length A1,18241.3m
Line Length A2,9894.8m`,
      { operationId: 118, cuttingDate: "2026-11-18", strict: true }
    );

    const upsertRow = buildMachineLogDetailsUpsert(parsed.operation_id, parsed.header);
    expect(upsertRow).toEqual({
      operation_id: 118,
      a1_length_m: 18572.3,
      a2_length_m: 9563.7,
      wire_on_spools_m: 28136,
      a1_length_end_m: 18241.3,
      a2_length_end_m: 9894.8,
    });

    // Omitted extended fields must not be overwritten with null
    const patchWhenOmitted = buildExtendedDetailsPatch(
      { operation_id: 118, machine_job: { line_length_a1_end_m: 18241.3, line_length_a2_end_m: 9894.8 } },
      { a1_length_end_m: undefined, a2_length_end_m: undefined, notes: undefined }
    );
    expect(patchWhenOmitted).toEqual({
      a1_length_end_m: 18241.3,
      a2_length_end_m: 9894.8,
    });

    const patchWhenEmptyEdit = buildExtendedDetailsPatch(
      { operation_id: 118 },
      { a1_length_end_m: undefined, a2_length_end_m: undefined, notes: undefined }
    );
    expect(patchWhenEmptyEdit).toEqual({});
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
