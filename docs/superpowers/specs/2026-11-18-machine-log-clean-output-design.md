# Cleaned Machine Log Output & Operator Process Notes Ingestion — Design Spec

## 1. Intent & Why

Raw multi-wire diamond saw PLC exports (`log.CSV` and Excel `.xlsx` exports like `tarin.xlsx`) contain uncalibrated placeholder rows (`Cutting Number`, `Marble Length: 2500mm`, `Marble Width: 2000mm`, `Marble Height: 2000mm`, `Marble Hardness`, `Acc Time`, `Jerk Time`, `Extra Cycle`, `Max Slices: 645`, `Web Length`) and occasional spreadsheet export artifacts (`Column1..Column40`, section labels `primary recipe`, `cutting start`, `cutting end`, or manual review notes `right info` / `false info`).

Meanwhile, the actual stone block dimensions, block numbers, operator names, wire serials, groove sets, power meter readings, and dates come from operator process notes (`read_me.txt`, formatted as `process id :75 ... =============================================================`).

Every time a machine log file is uploaded in **WireCut OS**, the user wants the final output to match the cleaned `1970010168.xlsx` template — keeping only verified PLC data (`Cutting Start Time`, `Time Need`, `Line Cost`, `Line Cost Avg`, `Start Position`, `End Position`, initial `Line Length A1..B2`, the Step Recipe table, the 5-second Telemetry table, and the Footer's `Cutting End Time` + final `Line Length A1..B2`), without polluting the application or database with the false PLC block defaults. They also want to ingest `read_me.txt`-formatted operator process notes directly.

## 2. Goals, Non-Goals & Anti-Goals

### Goals
1. **Sanitize & Transform Every Uploaded Machine Log into the Clean `1970010168` Format:**
   - Accept both `.csv` and `.xlsx` machine log uploads.
   - Strip all false/junk rows (`Column1..`, `Cutting Number`, `Marble Length`, `Marble Width`, `Marble Height`, `Marble Hardness`, `Acc Time`, `Jerk Time`, `Extra Cycle`, `Max Slices`, `Web Length`, `primary recipe`, `cutting start`, `cutting end`) and strip any annotation cells (`right info`, `false info`).
   - Emit a canonical cleaned CSV (`cleaned_csv`) with the exact structure of `1970010168.xlsx`:
     - **Header Block:** `Cutting Start Time`, `Time Need`, `Line Cost`, `Line Cost Avg`, `Start Position`, `End Position`, blank spacer, `Line Length A1`, `Line Length A2`, `Line Length B1`, `Line Length B2`.
     - **Step Recipe Block:** `Step,Feed Position mm,...` header + step rows.
     - **Telemetry Block:** `Time,Feed abs Position,...` header + 5-second telemetry rows (converting any Excel fractional time serials to `HH:MM:SS`).
     - **Footer Block:** `Cutting End Time`, final `Line Length A1`, `Line Length A2`, `Line Length B1`, `Line Length B2`.
   - Archive the cleaned CSV to Supabase Storage (`raw-logs`) and provide a **"Download Cleaned CSV"** button on the Upload batch report, the Machine Log Auto-Fill preview banner, and the Operation Detail page.
2. **Capture Footer Final Spool Lengths (`a1_length_end_m`, `a2_length_end_m`, `b1_length_end_m`, `b2_length_end_m`) & Actual Spool Wire Delta:**
   - Parse the footer's ending `Line Length A1/A2/B1/B2` in `parseMachineLogCsv`.
   - Auto-fill `a1_length_end_m` and `a2_length_end_m` on `operation_details` when saving/ingesting a machine log.
   - Stop pre-filling fake PLC `2500×2000×2000 mm` / `645` max slices into `OperationDataForm` stone blocks when previewing a machine log.
   - Update the Operation Detail page (`app/dashboard/operations/[id]/page.tsx`) Machine Log card to show verified fields (`Start → End Position`, `Planned Time Need`, `Planned Wire Cost`, `Initial Spools A1 / A2`, `Final Spools A1 / A2`, and `Spool Wire Delta`) instead of the removed false PLC header fields (`Block Size 2500×2000×2000`, `Max Slices 645`, `Cutting Number`).
3. **Ingest `read_me.txt` Operator Process Notes (`process id :75..110`):**
   - Auto-detect and parse the multi-record key-value text note format (`process id :75 ... =============================================================`) in `lib/ingest.ts` (`detectCsvKind` + `parseOperatorNotesText` / `parseOperationsCsv`).
   - Automatically handle the swapped `start time` (holds end date) and `end date` (holds start time) labels and convert `(L, W, H)` cm dimensions (`< 500`) to `mm`.

### Non-Goals
- Modifying existing historical operations in the database unless the user uploads or re-imports a file.
- Dropping columns from PostgreSQL tables (`machine_jobs` columns remain nullable for backward compatibility with existing views and migrations, while false header fields are set to `null` by the cleaned parser).

### Anti-Goals
- Never reject a valid raw PLC machine log in strict mode just because it has `Column1..`, `primary recipe`, `cutting start`, `cutting end`, or `right info`/`false info` cells.
- Never populate `operation_stones` or the UI Stone Blocks form with the PLC header's fake `2500×2000×2000` dimensions or `645` max slices.

## 3. Constraints
- **Tech Stack:** Next.js 16 (App Router, React 19, TypeScript), Supabase (`raw-logs` storage + `import_log_payload` RPC), Vitest for unit tests, PapaParse for CSV parsing.
- **Zero Heavy External Binary Dependencies for `.xlsx`:** Parse `.xlsx` uploads (standard OpenXML ZIP containing `xl/sharedStrings.xml` and `xl/worksheets/sheet1.xml`) using Node's built-in `node:zlib` (`inflateRawSync`) + a small ZIP/XML reader in `lib/xlsx-reader.ts`, so no external npm package installation or network access is required.
- **Time Formatting:** Excel fractional day numbers (including scientific notation near midnight like `5.787e-5`) must normalize cleanly to `HH:MM:SS`.

## 4. Approaches Considered

1. **Approach A (Selected): Clean-on-Ingest Pipeline + Dedicated Cleaner & `.xlsx` / `.txt` Readers**
   - Add `lib/xlsx-reader.ts` to convert `.xlsx` buffers into CSV text on the server (and client preview).
   - Add `cleanMachineLogCsv(csvText)` in `lib/machine-log.ts` that strips false header keys, section divider rows, and annotation columns, normalizes Excel time fractions to `HH:MM:SS`, and outputs the exact `1970010168` CSV structure.
   - Run `cleanMachineLogCsv` inside `parseMachineLogCsv` (and expose `cleaned_csv` on `MachineLogParseResult`), extract footer `line_length_a1_end_m` / `line_length_a2_end_m`, store the cleaned CSV in `raw-logs`, and expose a one-click download of the cleaned CSV in the UI.
   - Add `isOperatorNotesText` and `parseOperatorNotesText` in `lib/ingest.ts` so `read_me.txt` files work in both File Upload and Paste tabs.
   - *Pros:* Every entry point (`/api/ingest`, `/api/ingest/preview`, file upload, paste, `.xlsx`, `.csv`, `.txt`) produces the exact same clean output.
2. **Approach B: Client-Only Preprocessing before Upload**
   - Only transform files in `UploadClientForm.tsx` before sending to the server.
   - *Tradeoff / Why rejected:* Bypasses direct API calls, seed scripts, and server-side `/api/ingest` validation.
3. **Approach C: Post-Upload Transformation Only on Download**
   - Store the dirty file with false info and only strip rows when the user clicks download.
   - *Tradeoff / Why rejected:* Still pollutes `machine_jobs`, `OperationDataForm`, and the Operation Detail page with fake `2500×2000×2000` dimensions and `645` max slices.

## 5. Detailed Design Decisions

### 5.1 `lib/clean.ts` — Excel Fractional Time Enhancement
- Update `cleanTime(raw)` so string numbers representing `[0, 1)` in standard or scientific notation (e.g. `"0.88534722222222217"`, `"5.787037037037037E-5"`) are parsed as fractional days (`Math.round(frac * 86400)` seconds) and formatted as `HH:MM:SS`.

### 5.2 `lib/xlsx-reader.ts` — Zero-Dependency `.xlsx` to CSV Converter
- Export `isXlsxBuffer(buf: Uint8Array): boolean` (checks PK ZIP magic bytes `0x50, 0x4b, 0x03, 0x04`).
- Export `xlsxBufferToCsv(buf: Uint8Array): string`:
  - Reads the ZIP central directory / local file entries using `node:zlib` (`inflateRawSync`).
  - Parses `xl/sharedStrings.xml` and the first worksheet `xl/worksheets/sheet1.xml`.
  - Respects cell column references (`A`, `B`, `C`...) so sparse rows keep proper comma alignment.
  - Returns standard CSV text ready for `cleanMachineLogCsv` or `parseOperationsCsv`.

### 5.3 `lib/machine-log.ts` — `cleanMachineLogCsv` & Footer Spool Lengths
- Define the kept header keys (in canonical output order):
  1. `Cutting Start Time` (value normalized via `cleanTime` if it is an Excel fraction)
  2. `Time Need` (3 cells: `<h>,<m>,<s>`)
  3. `Line Cost`
  4. `Line Cost Avg`
  5. `Start Position`
  6. `End Position`
  7. *(blank row)*
  8. `Line Length A1`
  9. `Line Length A2`
  10. `Line Length B1`
  11. `Line Length B2`
- Define the stripped/ignored header & divider keys (`STRIPPED_MACHINE_LOG_KEYS`):
  - `column1` (any row where cell 0 matches `/^column\d+$/i`)
  - `cutting number`
  - `marble length`
  - `marble width`
  - `marble height`
  - `marble hardness`
  - `acc time`
  - `jerk time`
  - `extra cycle`
  - `max slices`
  - `web length`
  - `primary recipe`
  - `cutting start`
  - `cutting end`
- Strip any cell matching `/^(right info|false info)$/i` from any row.
- In `cleanMachineLogCsv(csvText: string): string`:
  - Parse input grid, filter and reorder Block A (Header) to the exact 10 kept keys above, emit a blank row, emit Block B (Step header + all 12 step rows from the file), emit a blank row, emit Block C (Telemetry header + all telemetry rows with column 0 normalized via `cleanTime`), emit a blank row, and emit Footer (`Cutting End Time` normalized via `cleanTime`, followed by footer `Line Length A1`, `Line Length A2`, `Line Length B1`, `Line Length B2` if present).
- In `MachineHeaderJob`:
  - Keep existing fields for TypeScript compatibility, setting the stripped fields (`cutting_number`, `marble_length_mm`, `marble_width_mm`, `marble_height_mm`, `marble_hardness`, `acc_time_s`, `jerk_time_s`, `extra_cycle`, `max_slices`, `web_length_m`, `planned_area_m2`) to `null`.
  - Add footer spool fields to `MachineHeaderJob`:
    - `line_length_a1_end_m: number | null`
    - `line_length_a2_end_m: number | null`
    - `line_length_b1_end_m: number | null`
    - `line_length_b2_end_m: number | null`
- Add `cleaned_csv: string` to `MachineLogParseResult`.

### 5.4 `lib/ingest.ts` — `read_me.txt` Operator Process Notes Parser
- Add `isOperatorNotesText(text: string): boolean`: returns `true` when the text contains `process id` and `wire serial number` with `:` key-value lines.
- Update `detectCsvKind(text: string)`: returns `"operations"` when `isOperatorNotesText(text)` is `true`.
- Add `convertOperatorNotesToCsv(text: string): string` and support it automatically inside `parseOperationsCsv(text, options)`:
  - Splits blocks by `={5,}` or repeated `process id\s*:` headers.
  - Extracts each key-value pair (`process id`, `wire serial number`, `operator begins the cutting process`, `operator ending the cutting process`, `grooves set used`, `grooes set using num`, `stone name 1`, `stone one number`, `stone 1 dim ... :(L, W, H)`, `number of loops stone 1`, `stone name 2`, `stone two number`, `stone 2 dim ... :(L, W, H)`, `number of loops stone 2`, `total loops`, `A1 length before the cutting`, `A2 length before the cutting`, `cutting direction`, `Wire state`, `consumed power before the cutting`, `start date`, `start time`, `end date`, `end time`).
  - Auto-detects when `start time` is a date (`cleanDate(rawST) !== null`) and `end date` is a time (`cleanTime(rawED) !== null`) and swaps them automatically even if `swapNoteDateLabels` was not manually passed.
  - Emits 1 or 2 stone rows per operation (skipping stone 2 when its dimensions are `(0, 0, 0)` or `null` and loops are `0` or `null`).

### 5.5 UI & API Updates
- **`/api/ingest` & `/api/ingest/preview`**:
  - Accept `.xlsx`, `.csv`, `.txt`, and `.gz` files; if the uploaded file or storage blob is an `.xlsx` binary, convert it via `xlsxBufferToCsv` before parsing.
  - For `machine_log` uploads, save `parsed.cleaned_csv` to the `raw-logs` storage bucket so stored files are always in the clean `1970010168` format, and return `cleaned_csv` in the response.
  - Persist `a1_length_end_m` and `a2_length_end_m` from `parsed.header` into `operation_details`.
- **`UploadClientForm.tsx`**:
  - Allow selecting `.csv,.xlsx,.txt` files in the file input.
  - In `handlePreviewMachineLog`, do **not** pre-fill fake PLC `stones` (`250×200×200 cm`, `645 slabs`); initialize `stones: []` (or a blank row only when the user clicks "+ Add Stone Line") and pre-fill `a1_length_end_m` / `a2_length_end_m` from the footer.
  - Add a **"Download Cleaned CSV (`1970010168` Format)"** button in the Ingestion Report and in `OperationDataForm` when `raw_csv_text` (`cleaned_csv`) is present.
- **`app/dashboard/operations/[id]/page.tsx`**:
  - Update the Machine Log Plan-vs-Actual card to display verified metrics (`Cut Depth Start → End Position`, `Planned Time Need`, `Planned Wire Cost`, `Initial Spools A1 / A2`, `Final Spools A1 / A2`, `Reversal Needed`) without displaying the removed false PLC `2500×2000×2000` block header or `Max Slices: 645`.
