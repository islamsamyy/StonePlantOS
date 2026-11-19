# Cleaned Machine Log Output & Operator Process Notes Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Automatically strip all `false info` PLC rows (`Column1..`, `Cutting Number`, `Marble Length/Width/Height/Hardness`, `Acc/Jerk Time`, `Extra Cycle`, `Max Slices`, `Web Length`, `primary recipe`, `cutting start/end`, and `right info`/`false info` annotations) from every uploaded Machine Log (`.csv` or `.xlsx`) so the stored and downloadable output matches `1970010168.xlsx`, capture footer final spool lengths (`A1/A2/B1/B2`), remove fake PLC block defaults from the UI, and support direct ingestion of `read_me.txt` (`process id :75..110`) operator process notes.

**Architecture:** Enhance `lib/clean.ts` for scientific-notation Excel time fractions, add a zero-dependency OpenXML `.xlsx` to CSV converter in `lib/xlsx-reader.ts`, add `cleanMachineLogCsv` and footer spool extraction in `lib/machine-log.ts`, add `read_me.txt` key-value operator note parsing in `lib/ingest.ts`, and wire cleaned CSV archiving/downloading and verified spool metrics through `/api/ingest`, `/api/ingest/preview`, `UploadClientForm.tsx`, `OperationDataForm.tsx`, and `app/dashboard/operations/[id]/page.tsx`.

**Tech Stack:** Next.js 16 (App Router, React 19, TypeScript), PapaParse, Node `node:zlib`, Supabase, Vitest.

**Spec:** `docs/superpowers/specs/2026-11-18-machine-log-clean-output-design.md`

## Global Constraints

- **Tech Stack:** Next.js 16 (App Router, React 19, TypeScript), Supabase (`raw-logs` storage + `import_log_payload` RPC), Vitest for unit tests, PapaParse for CSV parsing.
- **Zero Heavy External Binary Dependencies for `.xlsx`:** Parse `.xlsx` uploads using Node's built-in `node:zlib` (`inflateRawSync`) + a small ZIP/XML reader in `lib/xlsx-reader.ts`.
- **Time Formatting:** Excel fractional day numbers (including scientific notation near midnight like `5.787e-5`) must normalize cleanly to `HH:MM:SS`.
- **Anti-Goal 1:** Never reject a valid raw PLC machine log in strict mode just because it has `Column1..`, `primary recipe`, `cutting start`, `cutting end`, or `right info`/`false info` cells.
- **Anti-Goal 2:** Never populate `operation_stones` or the UI Stone Blocks form with the PLC header's fake `2500×2000×2000` dimensions or `645` max slices.

## Review Focus

1. **Scientific-notation Excel time fractions near midnight (e.g. `"5.787037037037037E-5"` for `00:00:05`):** `cleanTime` must convert scientific-notation fractions in `[0, 1)` to `"00:00:05"` rather than returning `null` and causing telemetry rows to be misclassified as footer keys.
2. **Annotated raw PLC logs with `Column1..40`, `primary recipe`, `cutting start`, `cutting end`, and `right info` / `false info` cells (like `tarin.xlsx`):** `isMachineLog` and `parseMachineLogCsv(..., { strict: true })` must accept the file and `cleanMachineLogCsv` must strip all those markers cleanly.
3. **Header vs. Footer `Line Length A1/A2/B1/B2` disambiguation:** Both Block A (header) and the Footer use the identical keys `Line Length A1..B2`; `parseMachineLogCsv` must keep initial lengths in `line_length_a1_m..b2_m` and store footer lengths in `line_length_a1_end_m..b2_end_m` without overwriting initial lengths.
4. **Single-stone vs. dual-stone records in `read_me.txt` where Stone 2 has `null` or `(0, 0, 0)` dimensions and `0` or `null` loops:** `parseOperationsCsv` on `read_me.txt` must create only 1 stone line for single-stone operations (e.g. `process id :79, 80, 96`) and 2 stone lines when Stone 2 has positive dimensions or loops (even if `stone two number :null`, as in `process id :75`).
5. **Sparse cells in `.xlsx` worksheets (e.g. `r="E4"` skipped columns `C` and `D`):** `xlsxBufferToCsv` must place each cell at its 0-based column index derived from the Excel column letters (`A=0, B=1, ...`) so key-value columns and telemetry columns never shift left.

---

### Task 1: Excel Fractional Time Support & Zero-Dependency `.xlsx` Reader

**Files:**
- Modify: `lib/clean.ts:275-320`
- Create: `lib/xlsx-reader.ts`
- Modify: `tests/clean.test.ts`

**Interfaces:**
- Produces:
  - `cleanTime(raw: unknown): string | null` in `lib/clean.ts`
  - `isXlsxBuffer(buf: Uint8Array): boolean` in `lib/xlsx-reader.ts`
  - `xlsxBufferToCsv(buf: Uint8Array): string` in `lib/xlsx-reader.ts`

- [ ] **Step 1: Add failing tests in `tests/clean.test.ts` for scientific-notation Excel time fractions and `.xlsx` buffer conversion**

```typescript
import { isXlsxBuffer, xlsxBufferToCsv } from "../lib/xlsx-reader";

it("converts standard and scientific-notation Excel time fractions in cleanTime", () => {
  expect(cleanTime("0.88534722222222217")).toBe("21:14:54");
  expect(cleanTime("0.96944444444444444")).toBe("23:16:00");
  expect(cleanTime("5.787037037037037E-5")).toBe("00:00:05");
  expect(cleanTime("3.3689999999978702E-2")).toBe("00:48:31");
});
```

- [ ] **Step 2: Run Vitest on `tests/clean.test.ts` to verify failure**

Run: `npx vitest run tests/clean.test.ts`
Expected: FAIL (`Cannot find module '../lib/xlsx-reader'` and `cleanTime("5.787037037037037E-5")` returns `null`).

- [ ] **Step 3: Update `cleanTime` in `lib/clean.ts` and implement `lib/xlsx-reader.ts`**

In `lib/clean.ts`, accept any numeric string without `:` that parses to a finite number `frac >= 0 && frac < 1` (matching `/^(?:0?\.\d+|\d+(?:\.\d+)?e-\d+)$/i`) and convert `Math.round(frac * 86400)` to `HH:MM:SS`.

In `lib/xlsx-reader.ts`:
- `isXlsxBuffer(buf: Uint8Array): boolean`: checks `buf.length >= 4 && buf[0] === 0x50 && buf[1] === 0x4b && buf[2] === 0x03 && buf[3] === 0x04`.
- `xlsxBufferToCsv(buf: Uint8Array): string`: locates ZIP Central Directory (`0x06054b50`), reads `xl/sharedStrings.xml` and `xl/worksheets/sheet1.xml` (decompressing deflate entries with `inflateRawSync` from `node:zlib`), decodes XML entities, maps cell ref column letters (`A..ZZ`) to column indices, and serializes rows with `Papa.unparse`.

- [ ] **Step 4: Run `tests/clean.test.ts` to verify it passes**

Run: `npx vitest run tests/clean.test.ts`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add lib/clean.ts lib/xlsx-reader.ts tests/clean.test.ts
git commit -m "feat: support scientific Excel time fractions and xlsx buffer to CSV conversion"
```

---

### Task 2: Machine Log Cleaner (`cleanMachineLogCsv`) & Footer Spool Extraction

**Files:**
- Modify: `lib/machine-log.ts`
- Modify: `tests/machine-log.test.ts`

**Interfaces:**
- Consumes: `cleanTime`, `cleanNumber`, `cleanInteger`, `cleanText`, `addDays` from `lib/clean.ts`
- Produces:
  - `cleanMachineLogCsv(csvText: string): string` in `lib/machine-log.ts`
  - `MachineHeaderJob` with `line_length_a1_end_m: number | null`, `line_length_a2_end_m: number | null`, `line_length_b1_end_m: number | null`, `line_length_b2_end_m: number | null` (and stripped false fields `cutting_number`, `marble_length_mm`, `marble_width_mm`, `marble_height_mm`, `marble_hardness`, `acc_time_s`, `jerk_time_s`, `extra_cycle`, `max_slices`, `web_length_m`, `planned_area_m2` set to `null`)
  - `MachineLogParseResult` with `cleaned_csv: string`

- [ ] **Step 1: Write failing tests in `tests/machine-log.test.ts` for `cleanMachineLogCsv`, annotated raw PLC logs (`tarin`), and footer spool lengths**

Update `tests/machine-log.test.ts` to assert:
1. `cleanMachineLogCsv` strips `Column1..Column40`, `Cutting Number`, `Marble Length`, `Marble Width`, `Marble Height`, `Marble Hardness`, `Acc Time`, `Jerk Time`, `Extra Cycle`, `Max Slices`, `Web Length`, `primary recipe`, `cutting start`, `cutting end`, and `right info` / `false info` annotations, producing the exact `1970010168` section layout (`Cutting Start Time`, `Time Need`, `Line Cost`, `Line Cost Avg`, `Start Position`, `End Position`, blank row, `Line Length A1..B2`, blank row, `Step,...` + step rows, blank row, `Time,...` + telemetry rows with `HH:MM:SS` times, blank row, `Cutting End Time` + footer `Line Length A1..B2`).
2. `parseMachineLogCsv` on `samples/log.CSV` and on an annotated `tarin`-style snippet succeeds in `strict: true` mode, sets `header.marble_length_mm`, `header.max_slices`, `header.cutting_number`, `header.planned_area_m2` to `null`, populates `header.line_length_a1_end_m` and `header.line_length_a2_end_m` when footer spool rows exist, and returns `res.cleaned_csv`.

- [ ] **Step 2: Run `npx vitest run tests/machine-log.test.ts` to verify failure**

Run: `npx vitest run tests/machine-log.test.ts`
Expected: FAIL (`cleanMachineLogCsv is not a function`).

- [ ] **Step 3: Implement `cleanMachineLogCsv` and update `isMachineLog` and `parseMachineLogCsv` in `lib/machine-log.ts`**

- In `isMachineLog(csvText)`: detect a machine log even when line 1 is `Column1,Column2,...` by scanning the first 40 non-empty lines for (`cutting start time` or `cutting number`) and `step,` with `feed position`.
- Define `KEPT_HEADER_KEYS = ["cutting start time", "time need", "line cost", "line cost avg", "start position", "end position", "line length a1", "line length a2", "line length b1", "line length b2"]` and `IGNORED_MACHINE_LOG_KEYS = new Set(["cutting number", "marble length", "marble width", "marble height", "marble hardness", "acc time", "jerk time", "extra cycle", "max slices", "web length", "primary recipe", "cutting start", "cutting end"])` plus `/^column\d+$/i`.
- Strip any cell matching `/^(right info|false info)$/i`.
- In `parseMachineLogCsv`:
  - Call `cleanMachineLogCsv(csvText)` to produce `cleaned_csv`.
  - In strict mode, allow `KEPT_HEADER_KEYS` and ignore `IGNORED_MACHINE_LOG_KEYS` (and `/^column\d+$/i`), while still throwing `Denied: Unexpected header key` on genuine unknown keys (such as `"Unknown Rogue Field"`).
  - Set `cutting_number`, `marble_length_mm`, `marble_width_mm`, `marble_height_mm`, `marble_hardness`, `acc_time_s`, `jerk_time_s`, `extra_cycle`, `max_slices`, `web_length_m`, and `planned_area_m2` to `null`.
  - Parse footer `line length a1`, `line length a2`, `line length b1`, `line length b2` from `footerMap` into `header.line_length_a1_end_m`, `header.line_length_a2_end_m`, `header.line_length_b1_end_m`, `header.line_length_b2_end_m`.
  - Include `cleaned_csv` on the returned `MachineLogParseResult`.

- [ ] **Step 4: Run `npx vitest run tests/machine-log.test.ts` to verify it passes**

Run: `npx vitest run tests/machine-log.test.ts`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add lib/machine-log.ts tests/machine-log.test.ts
git commit -m "feat: auto-clean machine logs to 1970010168 format and extract footer spool lengths"
```

---

### Task 3: Operator Process Notes (`read_me.txt` / `process id :75..110`) Parser

**Files:**
- Modify: `lib/ingest.ts`
- Modify: `tests/ingest.test.ts`

**Interfaces:**
- Consumes: `cleanDate`, `cleanTime`, `cleanNumber`, `cleanInteger`, `cleanText` from `lib/clean.ts`
- Produces:
  - `isOperatorNotesText(text: string): boolean` in `lib/ingest.ts`
  - `convertOperatorNotesToCsv(text: string): string` in `lib/ingest.ts`
  - Updated `detectCsvKind(text: string)` and `parseOperationsCsv(text: string, options?)` in `lib/ingest.ts`

- [ ] **Step 1: Write failing tests in `tests/ingest.test.ts` for `read_me.txt` format (`process id :75..110`)**

Add a test in `tests/ingest.test.ts` that passes a multi-record `process id :75 ... === process id :79 ...` text snippet (including swapped `start time:18/9/2026` / `end date: 10:32 AM`, `(258, 170, 165)` cm dimensions labeled `in mm`, `stone two number :null` with active second stone in #75, and `stone 2 dim :(0, 0, 0)` with `number of loops stone 2: 0` in #79) to `detectCsvKind` and `parseOperationsCsv`:
- Assert `detectCsvKind(notesText) === "operations"`.
- Assert Operation #75 has `started_at === "2026-09-17T10:32:00"`, `ended_at === "2026-09-18T01:17:00"`, `stones.length === 2`, Stone 1 `2580 × 1700 × 1650 mm` (`86` slabs), Stone 2 `2550 × 450 × 1710 mm` (`22` slabs).
- Assert Operation #79 has `stones.length === 1` (zeroed Stone 2 skipped).

- [ ] **Step 2: Run `npx vitest run tests/ingest.test.ts` to verify failure**

Run: `npx vitest run tests/ingest.test.ts`
Expected: FAIL (`detectCsvKind(notesText)` returns `"unknown"`).

- [ ] **Step 3: Implement `isOperatorNotesText`, `convertOperatorNotesToCsv`, and auto-swapped date/time detection in `lib/ingest.ts`**

- `isOperatorNotesText(text: string): boolean`: checks `/process\s*id\s*:\s*\d+/i.test(text) && /wire\s*serial\s*number\s*:/i.test(text)`.
- `convertOperatorNotesToCsv(text: string): string`: parses each `process id` block separated by `={5,}` or `(?=process\s*id\s*:)` into rows with columns `Operation ID,Start Date,Start Time,End Date,End Time,Wire Serial,Operator (Start),Operator (End),Groove Set (1-6),Groove Set Use No.,Wire State,Cutting Direction,A1 Length Before (m),A2 Length Before (m),Power Before Cutting (reading),Total Loops (from note),Stone Name,Block No.,Length (cm),Width (cm),Height (cm),No. of Slabs`.
  - If `start time` parses as a date (`cleanDate(rawStartTime) !== null`) and `end date` parses as a time (`cleanTime(rawEndDate) !== null`), swap them when building the CSV row.
  - Parse `stone 1 dim ... :(L, W, H)` and `stone 2 dim ... :(L, W, H)` tuple numbers; emit Stone 2 row only when at least one dimension `> 0` or `loops2 > 0`.
- In `parseOperationsCsv`: if `isOperatorNotesText(csvText)` is true, convert it via `convertOperatorNotesToCsv(csvText)` before running `Papa.parse`. Also auto-swap `rawST` and `rawED` for any CSV row where `cleanTime(rawST) === null && cleanDate(rawST) !== null && cleanTime(rawED) !== null`.

- [ ] **Step 4: Run `npx vitest run tests/ingest.test.ts` to verify it passes**

Run: `npx vitest run tests/ingest.test.ts`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add lib/ingest.ts tests/ingest.test.ts
git commit -m "feat: support read_me.txt operator process notes format in ingest pipeline"
```

---

### Task 4: Wire Cleaned Machine Log & `.xlsx` / `.txt` Support into API Routes & UI

**Files:**
- Modify: `app/api/ingest/route.ts`
- Modify: `app/api/ingest/preview/route.ts`
- Modify: `app/dashboard/upload/UploadClientForm.tsx`
- Modify: `app/dashboard/operations/OperationDataForm.tsx`
- Modify: `app/dashboard/operations/[id]/page.tsx`

**Interfaces:**
- Consumes:
  - `isXlsxBuffer`, `xlsxBufferToCsv` from `lib/xlsx-reader.ts`
  - `cleanMachineLogCsv`, `parseMachineLogCsv` from `lib/machine-log.ts`
  - `detectCsvKind`, `parseOperationsCsv` from `lib/ingest.ts`
- Produces:
  - `cleaned_csv?: string | null` on `FileIngestReport` in `app/api/ingest/route.ts` and `UploadClientForm.tsx`
  - Updated `/api/ingest` and `/api/ingest/preview` accepting `.xlsx`, `.csv`, `.txt`, and `.gz`, archiving `parsed.cleaned_csv` for machine logs, and saving `a1_length_end_m` / `a2_length_end_m` to `operation_details`.
  - Download Cleaned CSV button in `UploadClientForm.tsx` and `OperationDataForm.tsx`.
  - Verified Machine Log Plan vs Actual card in `app/dashboard/operations/[id]/page.tsx`.

- [ ] **Step 1: Update `app/api/ingest/preview/route.ts` and `app/api/ingest/route.ts` to decode `.xlsx` uploads, archive `parsed.cleaned_csv`, and persist footer spool lengths**

In both `app/api/ingest/preview/route.ts` and `app/api/ingest/route.ts`:
- When reading a `File` or Storage `Blob`, check `isXlsxBuffer(new Uint8Array(arrayBuffer))`; if true, convert it to CSV text via `xlsxBufferToCsv`.
- In `processSingleCsvText` (`app/api/ingest/route.ts`), when `kind === "machine_log"`:
  - Parse with `parseMachineLogCsv` first, then upload `parsed.cleaned_csv` (not the uncleaned raw file) to `raw-logs` storage (or overwrite `existingStoragePath` with `parsed.cleaned_csv`).
  - After `import_log_payload`, if `parsed.header.line_length_a1_end_m !== null || parsed.header.line_length_a2_end_m !== null`, update `operation_details` (`a1_length_end_m`, `a2_length_end_m`) for `parsed.operation_id`.
  - Include `cleaned_csv: parsed.cleaned_csv` in the returned `FileIngestReport`.

- [ ] **Step 2: Update `UploadClientForm.tsx` and `OperationDataForm.tsx`**

In `app/dashboard/upload/UploadClientForm.tsx`:
- Update file input `accept=".csv,.xlsx,.txt,text/csv,text/plain,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"`.
- In `handlePreviewMachineLog`:
  - Set `stones: []` instead of pre-filling fake PLC `cutting_number`, `250×200×200 cm`, and `645` max slices.
  - Pass `raw_csv_text: pv.cleaned_csv ?? rawCsvText` so `OperationDataForm` archives and downloads the cleaned CSV.
- In the Structured Ingestion Report (`reports.map`), when `rep.cleaned_csv` is present, render a **"Download Cleaned CSV (`1970010168` format)"** button that triggers a browser download of `rep.cleaned_csv`.

In `app/dashboard/operations/OperationDataForm.tsx`:
- When `initialData?.raw_csv_text` is present on a Machine Log prefill, display a **"Download Cleaned Machine Log CSV"** button in the Machine Log Auto-Fill banner.

- [ ] **Step 3: Update `app/dashboard/operations/[id]/page.tsx` Machine Log card**

In `app/dashboard/operations/[id]/page.tsx`:
- Replace the header badge `Cutting Number: ... • Max Slices: ...` and the 2 false cards (`Block Size (Header)` and `Planned Area (Max Slices)`) with verified machine log cards:
  1. `Cut Depth Window`: `{plan.start_pos_mm ?? 0} → {plan.end_pos_mm ?? "—"} mm`
  2. `Initial Spools (A1 / A2)`: `{fmt(plan.line_length_a1_m, 1, "m")} / {fmt(plan.line_length_a2_m, 1, "m")}`
  3. `Planned Time Need`: `{fmt(plan.planned_minutes, 0, "min")} ({fmt(plan.planned_hours, 2, "h")})`
  4. `Planned Wire Cost`: `{fmt(plan.planned_line_cost_m, 2, "m")} ({fmt(plan.planned_line_cost_avg_m_m2, 3, "m/m²")})`
  5. `Spool Wire Coverage`: `{fmt(plan.wire_coverage_pct, 1, "%")}`
  6. `Reversal Needed`: `{plan.reversal_needed ? "YES (2nd Pass)" : "NO"}`

- [ ] **Step 4: Run full verification suite (`typecheck`, `lint`, `test`)**

Run:
- `npm run typecheck`
- `npm run lint`
- `npm test`
Expected: All commands exit with code 0 and all Vitest tests pass.

- [ ] **Step 5: Commit**

```bash
git add app/api/ingest/route.ts app/api/ingest/preview/route.ts app/dashboard/upload/UploadClientForm.tsx app/dashboard/operations/OperationDataForm.tsx app/dashboard/operations/[id]/page.tsx
git commit -m "feat: wire cleaned machine log format, xlsx support, and verified KPI cards into UI and API"
```
