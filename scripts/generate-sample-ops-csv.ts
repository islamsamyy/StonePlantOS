import fs from "node:fs";
import path from "node:path";
import XLSX from "xlsx";
import Papa from "papaparse";
import { cleanDate, cleanTime, cleanNumber, cleanInteger, cleanText } from "../lib/clean";

const workbookPath = path.join(
  process.cwd(),
  "samples",
  "MultiWireSawMachine_DataBase.xlsx"
);
const wb = XLSX.readFile(workbookPath, { cellDates: false });

function readSheet(name: string): unknown[][] {
  return XLSX.utils.sheet_to_json<unknown[]>(wb.Sheets[name], { header: 1 });
}

const stonesRows = readSheet("Stones");
const stoneMap = new Map<number, string>();
console.log("=== STONES SHEET ===");
for (let i = 1; i < stonesRows.length; i++) {
  const r = stonesRows[i];
  if (!r || !r[0]) continue;
  stoneMap.set(Number(r[0]), String(r[1]).trim());
  console.log(r[0], "->", r[1], "| aliases:", r[2] ?? "");
}

const wiresRows = readSheet("Wires");
const wireMap = new Map<number, string>();
for (let i = 1; i < wiresRows.length; i++) {
  const r = wiresRows[i];
  if (!r || !r[0]) continue;
  wireMap.set(Number(r[0]), String(r[1]).trim());
}

const opWireRows = readSheet("Operation_Wire");
const opToWireSerial = new Map<number, string>();
for (let i = 1; i < opWireRows.length; i++) {
  const r = opWireRows[i];
  if (!r || !r[0]) continue;
  const opId = Number(r[0]);
  const wireId = Number(r[1]);
  const serial = wireMap.get(wireId);
  if (serial) opToWireSerial.set(opId, serial);
}

const detailsRows = readSheet("Operation_Details");
const detailsMap = new Map<number, unknown[]>();
for (let i = 1; i < detailsRows.length; i++) {
  const r = detailsRows[i];
  if (!r || !r[0]) continue;
  detailsMap.set(Number(r[0]), r);
}

const opStonesRows = readSheet("Operation_Stones");
const stonesByOp = new Map<number, unknown[][]>();
for (let i = 1; i < opStonesRows.length; i++) {
  const r = opStonesRows[i];
  if (!r || !r[0]) continue;
  const opId = Number(r[0]);
  if (!stonesByOp.has(opId)) stonesByOp.set(opId, []);
  stonesByOp.get(opId)!.push(r);
}

const opsRows = readSheet("Operations");
const flatRows: Record<string, string | number | null>[] = [];

for (let i = 1; i < opsRows.length; i++) {
  const op = opsRows[i];
  if (!op || !op[0]) continue;
  const opId = Number(op[0]);
  const startDate = cleanDate(op[1]);
  const startTime = cleanTime(op[3]);
  const endDate = cleanDate(op[4]);
  const endTime = cleanTime(op[6]);
  const wireSerial = opToWireSerial.get(opId) ?? null;
  const det = detailsMap.get(opId) ?? [];

  const stoneLines = stonesByOp.get(opId) ?? [[]];
  for (const st of stoneLines) {
    const stoneId = cleanInteger(st[1]);
    const stoneName = stoneId ? stoneMap.get(stoneId) ?? `Stone ${stoneId}` : null;
    // AGENTS22.md §3.2: "the workbook labels dimensions 'mm' but they were cm in practice.
    // Sample CSV samples/sample-operations-log.csv has been converted x10."
    const lenCm = cleanNumber(st[2]);
    const widCm = cleanNumber(st[3]);
    const heiCm = cleanNumber(st[4]);

    flatRows.push({
      "Operation ID": opId,
      "Start Date": startDate,
      "Start Time": startTime,
      "End Date": endDate,
      "End Time": endTime,
      "Wire Serial": wireSerial,
      "Operator (Start)": cleanText(det[1]),
      "Operator (End)": cleanText(det[2]),
      "Groove Set (1-6)": cleanInteger(det[3]),
      "Groove Set Use No.": cleanInteger(det[4]),
      "Wire State": cleanText(det[5]),
      "Cutting Direction": cleanText(det[6]),
      "A1 Length Before (m)": cleanNumber(det[7]),
      "A2 Length Before (m)": cleanNumber(det[8]),
      "Wire on Spools Before (m)": cleanNumber(det[9]),
      "Power Before Cutting (reading)": cleanNumber(det[10]),
      "Total Loops (from note)": cleanInteger(det[11]),
      "Stone Name": stoneName,
      "Block No.": cleanText(st[8]),
      "Length (mm)": lenCm !== null ? Math.round(lenCm * 10 * 100) / 100 : null,
      "Width (mm)": widCm !== null ? Math.round(widCm * 10 * 100) / 100 : null,
      "Height (mm)": heiCm !== null ? Math.round(heiCm * 10 * 100) / 100 : null,
      "No. of Slabs": cleanInteger(st[6]),
    });
  }
}

const csvText = Papa.unparse(flatRows);
const outPath = path.join(process.cwd(), "samples", "sample-operations-log.csv");
fs.writeFileSync(outPath, csvText, "utf8");
console.log(
  `\nGenerated ${outPath}: ${flatRows.length} rows across ${opsRows.length - 1} operations.`
);
