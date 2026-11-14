import path from "node:path";
import XLSX from "xlsx";

const workbookPath = path.join(
  process.cwd(),
  "samples",
  "MultiWireSawMachine_DataBase.xlsx"
);
const wb = XLSX.readFile(workbookPath, { cellDates: false });
console.log("Sheet names:", wb.SheetNames);

for (const name of wb.SheetNames) {
  const sheet = wb.Sheets[name];
  const rows = XLSX.utils.sheet_to_json<unknown[]>(sheet, { header: 1 });
  console.log(`\n=== Sheet: ${name} (${rows.length} rows) ===`);
  for (let i = 0; i < Math.min(5, rows.length); i++) {
    console.log(`Row ${i}:`, JSON.stringify(rows[i]));
  }
}
