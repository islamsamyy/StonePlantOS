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
  extractFinalSpoolsAtRecipeSpeed,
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

  it("aggregates cleaned CSV to 1 row per minute (preserving peak torque & max temp), maps Main2 Motor Temp, and records In-Operation Stop & Resume times", () => {
    const rawWithStops = [
      "Cutting Start Time,03:47:00",
      "Time Need,1h,0m,0s",
      "Line Cost,500m",
      "Line Cost Avg,2.0m/m2",
      "Start Position,0mm",
      "End Position,1550mm",
      "Line Length A1,7077.5m",
      "Line Length A2,13779.8m",
      "Step,Feed Position mm,Feed Velocity mm/min,Line m/s,Forword Length m,Backword Length m,Tension A1 N,Tension A2 N,Tension B1 N,Tension B2 N,Swing Angle d,Swing Velo d/min,Time Cost Step min,Line Cost Step m,Line Cost Avg m/min",
      "1,0,1.5,22,1300,1290,180,180,0,0,0,0,0,0,0",
      "2,1550,1.5,22,1300,1290,180,180,0,0,0,0,60,500,8.33",
      "Time,Feed abs Position,Feed Cutting Position,Feed Velocity,Line Velocity,Winder A1 Length,Winder A2 Length,Main1 Torque,Main2 Torque,Main3 Torque,Main4 Torque,Main1 Motor Temp,Main3 Motor Temp,Main3 Motor Temp,Main4 Motor Temp",
      // Minute 03:47 (3 samples @ 5s -> should aggregate to 1 row for 03:47, keeping peak torque -115.5 and max temp 54.2)
      "03:47:00,600,510.0,1.5,22,7000,13857.2,85.0,85.0,85.0,85.0,48.0,49.0,50.0,48.5",
      "03:47:05,600.1,510.1,1.5,-22,6990,13867.2,-115.5,-114.0,-115.0,-114.5,48.2,54.2,50.5,48.8",
      "03:47:10,600.2,510.2,1.5,-22,6980,13877.2,-90.0,-90.0,-90.0,-90.0,48.1,51.0,50.1,48.6",
      // Minute 03:48 (active cutting)
      "03:48:00,601.5,511.5,1.5,22,6900,13957.2,90.0,90.0,90.0,90.0,49.0,50.0,51.0,49.5",
      "03:48:30,602.0,512.0,1.5,22,6850,14007.2,90.0,90.0,90.0,90.0,49.0,50.0,51.0,49.5",
      // Stop #1: Velocity = 0 from 03:49:00 until 04:19:00 (30 minutes stop at depth 512.4 mm)
      "03:49:00,602.4,512.4,0,0,6800,14057.2,0,0,0,0,47.0,47.5,48.0,47.2",
      "03:50:00,602.4,512.4,0,0,6800,14057.2,0,0,0,0,46.0,46.5,47.0,46.2",
      "04:00:00,602.4,512.4,0,0,6800,14057.2,0,0,0,0,44.0,44.5,45.0,44.2",
      "04:18:00,602.4,512.4,0,0,6800,14057.2,0,0,0,0,42.0,42.5,43.0,42.2",
      // Resumed cutting at 04:19:00 (with a spool sum jump +2078 m and motor torque imbalance to test baseline checks)
      "04:19:00,603.0,513.0,1.5,22,6800,16135.2,110.0,85.0,90.0,90.0,50.0,51.0,52.0,50.5",
      "04:20:00,604.5,514.5,1.5,22,6700,16235.2,112.0,84.0,90.0,90.0,50.5,51.5,52.5,51.0",
      "Cutting End Time,04:20:00",
      "Line Length A1,6700m",
      "Line Length A2,16235.2m",
    ].join("\n");

    const parsed = parseMachineLogCsv(rawWithStops, {
      operationId: 169,
      cuttingDate: "2026-11-19",
      strict: true,
    });

    // 1. Duplicate Main3 Motor Temp automatically mapped to Main2 Motor Temp
    expect(parsed.cleaned_csv).toContain(
      "Main1 Motor Temp,Main3 Motor Temp,Main2 Motor Temp,Main4 Motor Temp"
    );
    expect(parsed.telemetry[0].channels["Main2 Motor Temp"]).toBeDefined();

    // 2. 1-row-per-minute aggregation in cleaned_csv:
    // Minute 03:47 had 3 rows (03:47:00, 03:47:05, 03:47:10) -> only 1 row in cleaned_csv
    expect(parsed.cleaned_csv).toContain("03:47:00,");
    expect(parsed.cleaned_csv).not.toContain("03:47:05,");
    expect(parsed.cleaned_csv).not.toContain("03:47:10,");
    expect(parsed.cleaned_csv).not.toContain("03:48:30,");

    // Peak torque (-115.5) and max temp (54.2) in minute 03:47 are preserved
    expect(parsed.telemetry[0].channels["Main1 Torque"]).toBe(-115.5);
    expect(parsed.telemetry[0].channels["Main3 Motor Temp"]).toBe(54.2);

    // 3. In-Operation Stop detected: stopped at 03:49:00, resumed at 04:19:00 (30 min at 512.4 mm)
    expect(parsed.in_operation_stops).toHaveLength(1);
    expect(parsed.in_operation_stops[0]).toMatchObject({
      stop_no: 1,
      stopped_at: "03:49:00",
      resumed_at: "04:19:00",
      duration_min: 30,
      feed_pos_mm: 512.4,
    });

    // 4. Cleaned CSV includes In-Operation Stops summary & Stop/Resume schedule
    expect(parsed.cleaned_csv).toContain("In-Operation Stops Count,1");
    expect(parsed.cleaned_csv).toContain(
      "In-Operation Stop #,Stopped At,Resumed At,Duration (min),Feed Position (mm)"
    );
    expect(parsed.cleaned_csv).toContain("1,03:49:00,04:19:00,30,512.4");

    // 5. Baseline checks raised: in_operation_stops (>=5m), winder_spool_sum (>5m jump), motor_torque_balance (>5% spread)
    const checkFields = new Set(parsed.checks.map((c) => c.field));
    expect(checkFields.has("in_operation_stops")).toBe(true);
    expect(checkFields.has("winder_spool_sum")).toBe(true);
    expect(checkFields.has("motor_torque_balance")).toBe(true);

    // 6. Idempotency: re-cleaning and strict re-parsing the cleaned CSV succeeds cleanly
    const reCleaned = cleanMachineLogCsv(parsed.cleaned_csv);
    expect(reCleaned).toBe(parsed.cleaned_csv);

    const reParsed = parseMachineLogCsv(parsed.cleaned_csv, {
      operationId: 169,
      cuttingDate: "2026-11-19",
      strict: true,
    });
    expect(reParsed.in_operation_stops).toHaveLength(1);
    expect(reParsed.in_operation_stops[0].stopped_at).toBe("03:49:00");
    expect(reParsed.in_operation_stops[0].resumed_at).toBe("04:19:00");
  });

  it("compares Planned Recipe Steps vs Actual Telemetry Execution (Feed Position mm, Feed Velocity mm/min, Feed Cutting Position, Feed abs Position)", () => {
    const logWithSteps = [
      "Cutting Start Time,04:22:22",
      "Time Need,5h,30m,0s",
      "Line Cost,1800m",
      "Line Cost Avg,3.478m/m2",
      "Start Position,0mm",
      "End Position,400mm",
      "Line Length A1,300.29m",
      "Line Length A2,11256.09m",
      "Step,Feed Position mm,Feed Velocity mm/min,Line m/s,Forword Length m,Backword Length m,Tension A1 N,Tension A2 N,Tension B1 N,Tension B2 N,Swing Angle d,Swing Velo d/min,Time Cost Step min,Line Cost Step m,Line Cost Avg m/min",
      "1,0,1.2,22,1700,1690,180,180,0,0,0,0,0,0,0",
      "2,100,1.2,22,1700,1690,180,180,0,0,0,0,83.33333,301.0399,3.612479",
      "3,200,1.4,22,1700,1684,180,180,0,0,0,0,76.92308,445.3441,5.789474",
      "4,300,1.6,22,1700,1678,180,180,0,0,0,0,66.66666,531.576,7.97364",
      "5,400,1.8,22,1700,1672,180,180,0,0,0,0,58.82353,597.9421,10.16502",
      "Time,Feed abs Position,Feed Cutting Position,Feed Velocity,Line Velocity,Forward Length,Backward Length,Tension A1,Tension A2",
      // Step 2 (0 -> 100 mm): Followed planned 1.2 mm/min, Feed abs Position 540.68 -> 640.68
      "04:23:00,540.68,0.1,1.2,22,1700,1690,180.2,181.1",
      "05:00:00,590.68,50.0,1.2,22,1700,1690,180.1,180.9",
      "05:45:00,640.68,100.0,1.2,22,1700,1690,180.0,180.5",
      // Step 3 (100 -> 200 mm): Followed planned ramp 1.2 -> 1.4 mm/min (mean 1.35), Feed abs Position 641.88 -> 740.68
      "05:46:00,641.88,101.2,1.3,22,1700,1684,180.0,180.4",
      "06:20:00,690.68,150.0,1.4,22,1700,1684,180.3,180.7",
      "07:02:00,740.68,200.0,1.4,22,1700,1684,180.1,180.6",
      // Step 4 (200 -> 300 mm): Planned 1.4 -> 1.6 mm/min, but operator slowed down to 1.05 mm/min (Deviated!)
      "07:03:00,741.78,201.1,1.05,22,1700,1678,180.0,180.2",
      "07:50:00,790.68,250.0,1.05,22,1700,1678,180.0,180.2",
      "08:38:00,840.68,300.0,1.05,22,1700,1678,180.0,180.2",
      // Cut stopped at 300 mm -> Step 5 (300 -> 400 mm) not reached
      "Cutting End Time,08:38:00",
    ].join("\n");

    const parsed = parseMachineLogCsv(logWithSteps, {
      operationId: 200,
      cuttingDate: "2026-11-19",
      strict: true,
    });

    const rc = parsed.recipe_comparison;
    expect(rc.active_steps_planned).toBe(4); // Steps 2, 3, 4, 5
    expect(rc.steps_reached).toBe(3); // Steps 2, 3, 4
    expect(rc.steps_matched).toBe(2); // Steps 2 & 3
    expect(rc.steps_deviated).toBe(1); // Step 4
    expect(rc.actual_max_cut_pos_mm).toBe(300);
    expect(rc.actual_start_abs_pos_mm).toBe(540.68);
    expect(rc.actual_end_abs_pos_mm).toBe(840.68);

    const step1 = rc.steps.find((s) => s.step_no === 1)!;
    const step2 = rc.steps.find((s) => s.step_no === 2)!;
    const step3 = rc.steps.find((s) => s.step_no === 3)!;
    const step4 = rc.steps.find((s) => s.step_no === 4)!;
    const step5 = rc.steps.find((s) => s.step_no === 5)!;

    expect(step1.status).toBe("baseline");

    expect(step2.status).toBe("matched");
    expect(step2.planned_start_pos_mm).toBe(0);
    expect(step2.planned_end_pos_mm).toBe(100);
    expect(step2.actual_abs_start_mm).toBe(540.68);
    expect(step2.actual_abs_end_mm).toBe(640.68);
    expect(step2.actual_feed_vel_mm_min).toBeCloseTo(1.2, 2);

    expect(step3.status).toBe("matched");
    expect(step3.actual_abs_end_mm).toBe(740.68);
    expect(step3.actual_feed_vel_mm_min).toBeCloseTo(1.367, 2);

    expect(step4.status).toBe("deviated");
    expect(step4.actual_feed_vel_mm_min).toBeCloseTo(1.05, 2);
    expect(step4.feed_vel_diff_pct).toBeLessThan(-20);

    expect(step5.status).toBe("not_reached");
    expect(step5.completion_pct).toBe(0);

    // Verify recipe_adherence check is raised
    const adherenceCheck = parsed.checks.find(
      (c) => c.field === "recipe_adherence"
    );
    expect(adherenceCheck).toBeDefined();
    expect(adherenceCheck?.message).toContain("Step 4");
  });

  it("computes active wire line speed without letting 0-speed stops or +22/-22 reversals drag down the average", () => {
    const logWithReversalsAndStops = [
      "Cutting Start Time,04:00:00",
      "Time Need,2h,0m,0s",
      "Line Cost,500m",
      "Line Cost Avg,2.0m/m2",
      "Start Position,0mm",
      "End Position,200mm",
      "Line Length A1,5000m",
      "Line Length A2,5000m",
      "Step,Feed Position mm,Feed Velocity mm/min,Line m/s,Forword Length m,Backword Length m,Tension A1 N,Tension A2 N,Tension B1 N,Tension B2 N,Swing Angle d,Swing Velo d/min,Time Cost Step min,Line Cost Step m,Line Cost Avg m/min",
      "1,0,1.6,22,1300,1292,180,180,0,0,0,0,0,0,0",
      "2,100,1.6,22,1300,1292,180,180,0,0,0,0,60,250,4.17",
      "3,200,1.6,22,1300,1292,180,180,0,0,0,0,60,250,4.17",
      "Time,Feed abs Position,Feed Cutting Position,Feed Velocity,Line Velocity",
      // Step 2: minute 04:01 has +22, -22 reversal & brief 0.78 zero-crossing -> bucket should be ~22 m/s
      "04:01:00,464.2,10.0,1.6,-22",
      "04:01:10,464.5,10.3,1.6,-22",
      "04:01:20,464.8,10.6,1.6,-22",
      "04:01:30,465.1,10.9,1.6,0.78",
      "04:01:40,465.4,11.2,1.6,22",
      "04:01:50,465.7,11.5,1.6,22",
      // Stop inside Step 2 (04:02 - 04:10 at 0 speed) -> must NOT pull down Step 2 line speed
      "04:02:00,466.0,11.8,0,0",
      "04:05:00,466.0,11.8,0,0",
      "04:10:00,466.0,11.8,0,0",
      // Resume Step 2
      "04:11:00,514.2,60.0,1.6,22",
      "04:20:00,564.2,100.0,1.6,-22",
      // Step 3: genuinely running slower at 18 m/s (with reversals and a stop) -> should report ~18 m/s
      "04:21:00,574.2,110.0,1.6,-18",
      "04:21:20,574.7,110.5,1.6,0.5",
      "04:21:40,575.2,111.0,1.6,18",
      "04:22:00,576.0,111.8,0,0",
      "04:25:00,576.0,111.8,0,0",
      "04:26:00,614.2,150.0,1.6,18",
      "04:35:00,664.2,200.0,1.6,-18",
      "Cutting End Time,04:35:00",
    ].join("\n");

    const parsed = parseMachineLogCsv(logWithReversalsAndStops, {
      operationId: 201,
      cuttingDate: "2026-11-20",
      strict: true,
    });

    // Bucket 04:01 had +22, -22, and 0.78 -> must preserve ~22 m/s (not signed cancellation)
    const min0401 = parsed.telemetry.find((t) => t.ts.endsWith("04:01:00"));
    expect(min0401?.channels["Line Velocity"]).toBeCloseTo(22, 1);

    // Stopped minute 04:02 stays 0 so stop detection works
    const min0402 = parsed.telemetry.find((t) => t.ts.endsWith("04:02:00"));
    expect(min0402?.channels["Line Velocity"]).toBe(0);
    expect(parsed.in_operation_stops.length).toBeGreaterThanOrEqual(2);

    // Step 2 planned 22 -> actual ~22.0 (stops & reversals excluded)
    const step2 = parsed.recipe_comparison.steps.find((s) => s.step_no === 2)!;
    expect(step2.actual_line_vel_m_s).toBeCloseTo(22, 1);
    expect(step2.status).toBe("matched");

    // Step 3 genuinely ran at 18 vs planned 22 -> still reports ~18.0 & flags deviation
    const step3 = parsed.recipe_comparison.steps.find((s) => s.step_no === 3)!;
    expect(step3.actual_line_vel_m_s).toBeCloseTo(18, 1);
    expect(step3.status).toBe("deviated");
  });

  it("captures final A1 & A2 spool lengths at the last telemetry row running at planned recipe Line Velocity", () => {
    const logWithPostCutRewind = [
      "Cutting Start Time,05:00:00",
      "Time Need,2h,0m,0s",
      "Line Cost,8000m",
      "Line Cost Avg,2.5m/m2",
      "Start Position,0mm",
      "End Position,1800mm",
      "Line Length A1,8540.3m",
      "Line Length A2,20287.6m",
      "Step,Feed Position mm,Feed Velocity mm/min,Line m/s,Forword Length m,Backword Length m,Tension A1 N,Tension A2 N,Tension B1 N,Tension B2 N,Swing Angle d,Swing Velo d/min,Time Cost Step min,Line Cost Step m,Line Cost Avg m/min",
      "1,0,1.8,22,1300,1295,180,180,0,0,0,0,0,0,0",
      "2,1800,1.8,22,1300,1295,180,180,0,0,0,0,120,8000,66.67",
      "Time,Feed abs Position,Feed Cutting Position,Feed Velocity,Line Velocity,Winder A1 Length,Winder A2 Length",
      "05:01:00,513.8,10.0,1.8,22,8500.0,20327.9",
      "06:30:00,2313.8,1800.0,1.8,-22,540.3,28287.6",
      // Post-cut deceleration, stop, and slow wire rewind (should NOT be used for final spools)
      "06:31:00,2313.8,1800.0,0,5.0,400.0,29500.0",
      "06:35:00,2200.0,1686.2,-10.0,0,292.7,30203.9",
      "Cutting End Time,06:35:00",
      "Line Length A1,292.7m",
      "Line Length A2,30203.9m",
    ].join("\n");

    const parsed = parseMachineLogCsv(logWithPostCutRewind, {
      operationId: 64,
      cuttingDate: "2026-11-20",
      strict: true,
    });

    // Captured at 06:30:00 (last row where |Line Velocity| == 22 m/s), ignoring post-cut 292.7 / 30203.9
    expect(parsed.header.line_length_a1_end_m).toBeCloseTo(540.3, 1);
    expect(parsed.header.line_length_a2_end_m).toBeCloseTo(28287.6, 1);

    // Direct helper check on bucketed telemetry too
    const snap = extractFinalSpoolsAtRecipeSpeed(parsed.telemetry, parsed.steps);
    expect(snap.source).toBe("telemetry_recipe_speed");
    expect(snap.captured_at).toBe("06:30:00");
    expect(snap.a1_end_m).toBeCloseTo(540.3, 1);
    expect(snap.a2_end_m).toBeCloseTo(28287.6, 1);
    expect(snap.line_vel_m_s).toBeCloseTo(22, 1);
  });
});
