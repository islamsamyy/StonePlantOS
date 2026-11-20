import { describe, it, expect } from "vitest";
import fs from "node:fs";
import path from "node:path";
import {
  detectCsvKind,
  isOperatorNotesText,
  convertOperatorNotesToCsv,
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

  it("raises Rule 1-6 validation checks on anomalous operations CSV rows", () => {
    const csv = `Operation ID,Start Date,Start Time,End Date,End Time,Wire Serial,Cutting Direction,A1 length,A2 length,Power Before,Total loops,Stone Name,Block No.,Length,Width,Height,No. of Slabs
1,2026-10-01,10:00:00,2026-10-01,09:00:00,K3150,From A1 to A2,200,1200,5000,10,Volax,BLK-1,250,180,180,8
2,2026-10-01,08:30:00,2026-10-01,12:00:00,K3150,From A1 to A2,200,1200,4500,5,Volax,BLK-1,250,180,180,5
3,2026-10-01,11:00:00,2026-10-01,14:00:00,K3150,From A1 to A2,200,1200,4500,5,Volax,BLK-2,250,180,180,5`;

    const res = parseOperationsCsv(csv);
    const fields = new Set(res.checks.map((c) => c.field));
    expect(fields.has("ended_at")).toBe(true); // Rule 1: ended before started
    expect(fields.has("cutting_direction")).toBe(true); // Rule 3: A1 < A2 when A1->A2
    expect(fields.has("a1_length_m / a2_length_m")).toBe(true); // Rule 4: copy-paste
    expect(fields.has("power_before")).toBe(true); // Rule 5: power decreased
    expect(fields.has("total_loops")).toBe(true); // Rule 6: 10 != 8
    expect(fields.has("block_no")).toBe(true); // Duplicate block BLK-1
  });

  it("raises Rule 7 checks on anomalous steps CSV rows", () => {
    const csv = `Operation ID,Steps,FeedPos(mm),FeedVelocity(mm/min),LineVelociy(m/s),ForLength(m),BackLength(m)
10,1,100,0,21,1200,1190
10,2,50,1.6,21,1100,1200`;

    const res = parseStepsCsv(csv);
    const fields = new Set(res.checks.map((c) => c.field));
    expect(fields.has("step_1.feed_vel_mm_min")).toBe(true);
    expect(fields.has("step_2.feed_pos_mm")).toBe(true);
    expect(fields.has("step_2.back_length_m")).toBe(true);
  });

  it("scales all dimensions in a stone row consistently without inflating thin blocks", () => {
    const csv = `Operation ID,Start Date,Start Time,End Date,End Time,Stone Name,Length,Width,Height,No. of Slabs
12,15/03/2026,08:00,15/03/2026,18:00,Volax,2600,1600,450,40`;

    const res = parseOperationsCsv(csv);
    expect(res.operations).toHaveLength(1);
    const stone = res.operations[0].stones[0];
    expect(stone.length_mm).toBe(2600);
    expect(stone.width_mm).toBe(1600);
    expect(stone.height_mm).toBe(450);
  });

  it("auto-detects and parses read_me.txt operator process notes (process id :75..110) with swapped date/time labels and cm dimensions", () => {
    const notesText = `process id :75 
Wire serial number:BL60LF26080508DEB
operator begins the cutting process:Wang
operator ending the cutting process:Li
grooves set used :5 
grooes set using num :2
stone name 1: Spanish Emprador
stone one number :27413
stone name 2: Spanish Emprador
stone two number :null
stone 1 dim (length, width, height) in mm :(258, 170, 165)
number of loops stone 1 : 86
stone 2 dim (length, width, height) in mm :(255, 45, 171)
number of loops stone 2: 22
total loops : 108
A1 length before the cutting:300
A2 length before the cutting :18700
cutting direction : From A2 to A1
Wire state : first use
consumed power before the cutting :78404
start date:17/9/2026
start time:18/9/2026
end date: 10:32 AM
end time: 1:17 AM
=============================================================
process id :83 
Wire serial number:BL60LF26080509DEB
operator begins the cutting process:WANG
operator ending the cutting process:YANG
grooves set used :2 
grooes set using num :3
stone name 1: VOLKS
stone one number :27709
stone 1 dim (length, width, height) in mm :(302, 155, 173)
number of loops stone 1 : 80
total loops :80
A1 length before the cutting:580
A2 length before the cutting :15640
cutting direction : From A2 to A1
Wire state : second use
consumed power before the cutting : 86110
start date:26/9/2026
start time:26/9/2026
end date: 10:17 AM
end time: 9:49 PM`;

    expect(isOperatorNotesText(notesText)).toBe(true);
    expect(detectCsvKind(notesText)).toBe("operations");

    const convertedCsv = convertOperatorNotesToCsv(notesText);
    expect(convertedCsv).toContain("Operation ID,Start Date,Start Time");

    const res = parseOperationsCsv(notesText);
    expect(res.operations).toHaveLength(2);

    const op75 = res.operations.find((o) => o.id === 75);
    expect(op75).toBeDefined();
    expect(op75?.started_at).toBe("2026-09-17T10:32:00");
    expect(op75?.ended_at).toBe("2026-09-18T01:17:00");
    expect(op75?.wire_serial).toBe("BL60LF26080508DEB");
    expect(op75?.details.operator_start).toBe("Wang");
    expect(op75?.details.operator_end).toBe("Li");
    expect(op75?.details.groove_set).toBe(5);
    expect(op75?.details.groove_use_no).toBe(2);
    expect(op75?.details.a1_length_m).toBe(300);
    expect(op75?.details.a2_length_m).toBe(18700);
    expect(op75?.details.cutting_direction).toBe("From A2 to A1");
    expect(op75?.details.wire_state).toBe("First use");
    expect(op75?.details.power_before).toBe(78404);
    expect(op75?.details.total_loops).toBe(108);
    expect(op75?.stones).toHaveLength(2);
    expect(op75?.stones[0]).toEqual({
      stone_name: "Spanish Emprador",
      block_no: "27413",
      length_mm: 2580,
      width_mm: 1700,
      height_mm: 1650,
      slabs: 86,
    });
    expect(op75?.stones[1]).toEqual({
      stone_name: "Spanish Emprador",
      block_no: null,
      length_mm: 2550,
      width_mm: 450,
      height_mm: 1710,
      slabs: 22,
    });

    const op83 = res.operations.find((o) => o.id === 83);
    expect(op83).toBeDefined();
    // Operator names normalized from "WANG" / "YANG" to Title Case "Wang" / "Yang"
    expect(op83?.details.operator_start).toBe("Wang");
    expect(op83?.details.operator_end).toBe("Yang");
    expect(op83?.stones).toHaveLength(1);
    expect(op83?.stones[0].stone_name).toBe("Volax");
    expect(op83?.stones[0].length_mm).toBe(3020);
    expect(op83?.stones[0].width_mm).toBe(1550);
    expect(op83?.stones[0].height_mm).toBe(1730);
    expect(op83?.stones[0].slabs).toBe(80);

    // Passing swapNoteDateLabels: true must not double-swap already-normalized operator notes
    const resWithSwapFlag = parseOperationsCsv(notesText, {
      swapNoteDateLabels: true,
    });
    expect(resWithSwapFlag.operations).toHaveLength(2);
    expect(resWithSwapFlag.operations[0].started_at).toBe("2026-09-17T10:32:00");

    // Fallback stone 2 name when stone name 2 is null, and preserve mm dims >= 500 without x10
    const noteWithNullStone2NameAndMmDims = `process id :999
Wire serial number:BL60LF26080508DEB
stone name 1: Daino
stone one number :1001
stone name 2: null
stone two number :1002
stone 1 dim (length, width, height) in mm :(2580, 1700, 1650)
number of loops stone 1 : 80
stone 2 dim (length, width, height) in mm :(255, 45, 171)
number of loops stone 2: 20
total loops : 100
start date:17/9/2026
start time:18/9/2026
end date: 10:32 AM
end time: 1:17 AM`;
    const res999 = parseOperationsCsv(noteWithNullStone2NameAndMmDims);
    expect(res999.operations).toHaveLength(1);
    expect(res999.operations[0].stones).toHaveLength(2);
    expect(res999.operations[0].stones[0].length_mm).toBe(2580);
    expect(res999.operations[0].stones[1].stone_name).toBe("Daino");
    expect(res999.operations[0].stones[1].length_mm).toBe(2550);
  });

  it("flags overlapping operations, runs over 30 hours, and 10x spool length typos (>35,000 m)", () => {
    const csv = `Operation ID,Start Date,Start Time,End Date,End Time,Wire Serial,Cutting Direction,A1 length,A2 length,Power Before,Total loops,Stone Name,Block No.,Length,Width,Height,No. of Slabs
87,29/09/2026,15:06:00,04/10/2026,07:34:00,BL60LF,From A2 to A1,2000,15000,90000,50,Daino,27872,311,151,101,50
100,18/10/2026,10:00:00,19/10/2026,16:36:00,BL60LF,From A2 to A1,1800,14000,91000,50,Daino,24229,194,176,169,50
101,18/10/2026,18:40:00,19/10/2026,06:00:00,BL60LF,From A2 to A1,1600,13000,92000,50,Daino,27393,288,193,173,50
109,29/10/2026,08:00:00,29/10/2026,18:00:00,BL60LF,From A2 to A1,1200,90557,93000,50,Daino,27603,250,160,166,50`;

    const res = parseOperationsCsv(csv);
    const checkFields = new Set(res.checks.map((c) => c.field));
    expect(checkFields.has("duration_hours")).toBe(true); // #87 (112.5h) & #100 (30.6h) > 30h
    expect(checkFields.has("operation_overlap")).toBe(true); // #101 overlaps #100
    expect(checkFields.has("spool_length_outlier")).toBe(true); // #109 A2 = 90557 > 35000
  });
});

