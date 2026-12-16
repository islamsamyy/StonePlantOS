import Papa from "papaparse";
import { isMachineLog } from "./machine-log/shared";
import {
  cleanDate,
  cleanTime,
  cleanNumber,
  cleanInteger,
  cleanText,
  cleanOperatorName,
  cleanWireSerial,
  cleanWireState,
  cleanDirection,
  cleanStoneName,
  addDays,
} from "./clean";

export type CheckSeverity = "Error" | "Check" | "Info";

export interface ValidationCheck {
  operation_id: number | null;
  severity: CheckSeverity;
  field: string;
  value: string | null;
  message: string;
}

export interface ParsedStoneLine {
  stone_name: string;
  block_no: string | null;
  length_mm: number | null;
  width_mm: number | null;
  height_mm: number | null;
  slabs: number | null;
}

export interface ParsedOperation {
  id: number;
  machine_code: string;
  started_at: string;
  ended_at: string;
  status: "completed" | "running" | "aborted";
  wire_serial: string | null;
  details: {
    operator_start: string | null;
    operator_end: string | null;
    groove_set: number | null;
    groove_use_no: number | null;
    wire_state: "First use" | "Second use" | null;
    cutting_direction: "From A1 to A2" | "From A2 to A1" | null;
    a1_length_m: number | null;
    a2_length_m: number | null;
    wire_on_spools_m: number | null;
    power_before: number | null;
    total_loops: number | null;
  };
  stones: ParsedStoneLine[];
}

export interface ParsedStepRow {
  operation_id: number;
  step_no: number;
  feed_pos_mm: number;
  feed_vel_mm_min: number;
  line_vel_m_s: number;
  for_length_m: number;
  back_length_m: number;
  a1_tension_n: number | null;
  a2_tension_n: number | null;
  recorded_cost_time_min: number | null;
  recorded_cost_line_m: number | null;
  recorded_avg_line_m: number | null;
}

export interface OperationsIngestResult {
  kind: "operations";
  rows_read: number;
  rows_accepted: number;
  rows_rejected: number;
  operations: ParsedOperation[];
  checks: ValidationCheck[];
}

export interface StepsIngestResult {
  kind: "steps";
  rows_read: number;
  rows_accepted: number;
  rows_rejected: number;
  steps: ParsedStepRow[];
  checks: ValidationCheck[];
}

export type CsvLogKind = "machine_log" | "operations" | "steps" | "unknown";

/**
 * Detects whether text is in the `read_me.txt` key-value operator notes format (`process id :75 ...`).
 */
export function isOperatorNotesText(text: string): boolean {
  if (!text) return false;
  return (
    /process\s*id\s*:\s*\d+/i.test(text) &&
    /wire\s*serial\s*number\s*:/i.test(text)
  );
}

function parseDimTuple(raw: string | undefined): [number | null, number | null, number | null] {
  if (!raw) return [null, null, null];
  const parenMatch = raw.match(/\(([^)]+)\)/);
  const target = parenMatch ? parenMatch[1] : raw;
  const parts = target.split(",").map((p) => cleanNumber(p.trim()));
  return [parts[0] ?? null, parts[1] ?? null, parts[2] ?? null];
}

/**
 * Converts `read_me.txt` multi-record key-value operator notes (`process id :75 ... ===`)
 * into the canonical flat Operations CSV format.
 */
export function convertOperatorNotesToCsv(text: string): string {
  const blocks = text
    .replace(/^\uFEFF/, "")
    .split(/={4,}|\r?\n(?=\s*process\s*id\s*:)/i)
    .map((b) => b.trim())
    .filter((b) => /process\s*id\s*:/i.test(b));

  const headers = [
    "Operation ID",
    "Start Date",
    "Start Time",
    "End Date",
    "End Time",
    "Wire Serial",
    "Operator (Start)",
    "Operator (End)",
    "Groove Set (1-6)",
    "Groove Set Use No.",
    "Wire State",
    "Cutting Direction",
    "A1 Length Before (m)",
    "A2 Length Before (m)",
    "Power Before Cutting (reading)",
    "Total Loops (from note)",
    "Stone Name",
    "Block No.",
    "Length",
    "Width",
    "Height",
    "No. of Slabs",
  ];

  const rows: Array<Array<string | number>> = [];

  for (const block of blocks) {
    const kv = new Map<string, string>();
    for (const rawLine of block.split(/\r?\n/)) {
      const line = rawLine.trim();
      if (!line || /^=+$/.test(line)) continue;
      // For lines with "in mm :(258, 170, 165)", split on the first ":"
      const colonIdx = line.indexOf(":");
      if (colonIdx === -1) continue;
      const key = line
        .slice(0, colonIdx)
        .toLowerCase()
        .replace(/\s+/g, " ")
        .trim();
      const val = line.slice(colonIdx + 1).trim();
      kv.set(key, val);
    }

    const findVal = (prefixCandidates: string[]): string | undefined => {
      for (const cand of prefixCandidates) {
        for (const [k, v] of kv.entries()) {
          if (k === cand || k.startsWith(cand)) {
            return v;
          }
        }
      }
      return undefined;
    };

    const opId = cleanInteger(findVal(["process id", "operation id"]));
    if (!opId) continue;

    const wireSerial = cleanText(findVal(["wire serial number", "wire serial"])) ?? "";
    const opStart =
      cleanOperatorName(findVal(["operator begins", "operator start"])) ?? "";
    const opEnd =
      cleanOperatorName(findVal(["operator ending", "operator end"])) ?? "";
    const grooveSet =
      cleanText(findVal(["grooves set used", "groove set used"])) ?? "";
    const grooveUse =
      cleanText(
        findVal([
          "grooes set using num",
          "grooves set using num",
          "groove set using num",
        ])
      ) ?? "";
    const a1Len =
      cleanText(findVal(["a1 length before"])) ?? "";
    const a2Len =
      cleanText(findVal(["a2 length before"])) ?? "";
    const direction =
      cleanText(findVal(["cutting direction"])) ?? "";
    const wireState = cleanText(findVal(["wire state"])) ?? "";
    const powerBefore =
      cleanText(findVal(["consumed power before", "power before"])) ?? "";
    const totalLoops = cleanText(findVal(["total loops"])) ?? "";

    const rawStartDate = cleanText(findVal(["start date"])) ?? "";
    let rawStartTime = cleanText(findVal(["start time"])) ?? "";
    let rawEndDate = cleanText(findVal(["end date"])) ?? "";
    const rawEndTime = cleanText(findVal(["end time"])) ?? "";

    // Auto-fix swapped "start time" (holds end date) and "end date" (holds start time)
    if (
      cleanTime(rawStartTime) === null &&
      cleanDate(rawStartTime) !== null &&
      cleanTime(rawEndDate) !== null
    ) {
      const tmp = rawStartTime;
      rawStartTime = rawEndDate;
      rawEndDate = tmp;
    }

    const stone1Name = cleanText(findVal(["stone name 1"])) ?? "";
    const stone1Block = cleanText(findVal(["stone one number", "stone 1 number"])) ?? "";
    const [s1L, s1W, s1H] = parseDimTuple(findVal(["stone 1 dim"]));
    const s1Loops = cleanInteger(findVal(["number of loops stone 1"]));

    const stone2Name = cleanText(findVal(["stone name 2"])) ?? "";
    const stone2Block = cleanText(findVal(["stone two number", "stone 2 number"])) ?? "";
    const [s2L, s2W, s2H] = parseDimTuple(findVal(["stone 2 dim"]));
    const s2Loops = cleanInteger(findVal(["number of loops stone 2"]));

    rows.push([
      opId,
      rawStartDate,
      rawStartTime,
      rawEndDate,
      rawEndTime,
      wireSerial,
      opStart,
      opEnd,
      grooveSet,
      grooveUse,
      wireState,
      direction,
      a1Len,
      a2Len,
      powerBefore,
      totalLoops,
      stone1Name,
      stone1Block,
      s1L ?? "",
      s1W ?? "",
      s1H ?? "",
      s1Loops ?? "",
    ]);

    const effectiveStone2Name = stone2Name || stone1Name;
    const hasStone2 =
      Boolean(effectiveStone2Name) &&
      ((s2L !== null && s2L > 0) ||
        (s2W !== null && s2W > 0) ||
        (s2H !== null && s2H > 0) ||
        (s2Loops !== null && s2Loops > 0));

    if (hasStone2) {
      rows.push([
        opId,
        rawStartDate,
        rawStartTime,
        rawEndDate,
        rawEndTime,
        wireSerial,
        opStart,
        opEnd,
        grooveSet,
        grooveUse,
        wireState,
        direction,
        a1Len,
        a2Len,
        powerBefore,
        totalLoops,
        effectiveStone2Name,
        stone2Block,
        s2L ?? "",
        s2W ?? "",
        s2H ?? "",
        s2Loops ?? "",
      ]);
    }
  }

  return Papa.unparse({ fields: headers, data: rows }, { newline: "\n" });
}

/**
 * Auto-detects which of the CSV/text formats was uploaded (AGENTS22.md §3)
 */
export function detectCsvKind(csvText: string): CsvLogKind {
  if (isMachineLog(csvText)) {
    return "machine_log";
  }
  if (isOperatorNotesText(csvText)) {
    return "operations";
  }

  const lines = csvText
    .replace(/^\uFEFF/, "")
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  if (lines.length === 0) return "unknown";

  const firstLineLower = lines[0].toLowerCase();
  if (
    firstLineLower.startsWith("cutting number") ||
    firstLineLower.includes("marble length")
  ) {
    return "machine_log";
  }

  if (
    firstLineLower.includes("feedpos") ||
    firstLineLower.includes("feedvelocity") ||
    firstLineLower.includes("forlength") ||
    (firstLineLower.includes("operation id") && firstLineLower.includes("steps"))
  ) {
    return "steps";
  }

  if (
    firstLineLower.includes("start date") ||
    firstLineLower.includes("wire serial") ||
    firstLineLower.includes("stone name") ||
    firstLineLower.includes("no. of slabs")
  ) {
    return "operations";
  }

  return "unknown";
}

function findHeaderKey(
  headers: string[],
  candidates: string[]
): string | undefined {
  const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, "");
  const normCandidates = candidates.map(norm);

  // Pass 1: exact match
  for (const c of normCandidates) {
    for (const h of headers) {
      if (norm(h) === c) {
        return h;
      }
    }
  }

  // Pass 2: substring match (avoiding collisions like A1/A2/wire/spool length matching stone length)
  for (const c of normCandidates) {
    for (const h of headers) {
      const nh = norm(h);
      if (
        (c === "length" ||
          c === "lengthmm" ||
          c === "lengthcm" ||
          c === "blocklength" ||
          c === "stonelength") &&
        (nh.includes("a1") ||
          nh.includes("a2") ||
          nh.includes("spool") ||
          nh.includes("wire") ||
          nh.includes("web") ||
          nh.includes("line"))
      ) {
        continue;
      }
      if (nh.includes(c)) {
        return h;
      }
    }
  }
  return undefined;
}

/**
 * Parses flat Operations Log CSV (AGENTS22.md §3.2 & §4)
 */
export function parseOperationsCsv(
  csvText: string,
  options?: {
    swapNoteDateLabels?: boolean;
    dimensionsInCm?: boolean;
    extraAliases?: Record<string, string>;
  }
): OperationsIngestResult {
  const wasOperatorNotes = isOperatorNotesText(csvText);
  const normalizedInput = wasOperatorNotes
    ? convertOperatorNotesToCsv(csvText)
    : csvText;
  const parsed = Papa.parse<Record<string, unknown>>(
    normalizedInput.replace(/^\uFEFF/, ""),
    {
      header: true,
      skipEmptyLines: true,
    }
  );

  const rows = parsed.data;
  const headers = parsed.meta.fields ?? [];

  const kOpId = findHeaderKey(headers, ["operation id", "process id", "op id", "id"]);
  const kStartDate = findHeaderKey(headers, ["start date", "date start"]);
  const kStartTime = findHeaderKey(headers, ["start time", "time start"]);
  const kEndDate = findHeaderKey(headers, ["end date", "date end"]);
  const kEndTime = findHeaderKey(headers, ["end time", "time end"]);
  const kWire = findHeaderKey(headers, ["wire serial", "wire"]);
  const kOpStart = findHeaderKey(headers, ["operator (start)", "operator start"]);
  const kOpEnd = findHeaderKey(headers, ["operator (end)", "operator end"]);
  const kGrooveSet = findHeaderKey(headers, ["groove set (1-6)", "groove set"]);
  const kGrooveUse = findHeaderKey(headers, ["groove set use no", "groove use"]);
  const kWireState = findHeaderKey(headers, ["wire state"]);
  const kDirection = findHeaderKey(headers, ["cutting direction", "direction"]);
  const kA1 = findHeaderKey(headers, ["a1 length before (m)", "a1 length before", "a1 length", "a1"]);
  const kA2 = findHeaderKey(headers, ["a2 length before (m)", "a2 length before", "a2 length", "a2"]);
  const kSpools = findHeaderKey(headers, ["wire on spools before (m)", "wire on spools before", "wire on spools", "spools"]);
  const kPower = findHeaderKey(headers, ["power before cutting", "power before"]);
  const kTotalLoops = findHeaderKey(headers, ["total loops"]);
  const kStoneName = findHeaderKey(headers, ["stone name", "stone"]);
  const kBlockNo = findHeaderKey(headers, ["block no", "block"]);
  const kLen = findHeaderKey(headers, [
    "length (mm)",
    "length (cm)",
    "length mm",
    "length cm",
    "block length",
    "stone length",
    "length",
  ]);
  const kWid = findHeaderKey(headers, [
    "width (mm)",
    "width (cm)",
    "width mm",
    "width cm",
    "block width",
    "stone width",
    "width",
  ]);
  const kHei = findHeaderKey(headers, [
    "height (mm)",
    "height (cm)",
    "height mm",
    "height cm",
    "block height",
    "stone height",
    "height",
  ]);
  const kSlabs = findHeaderKey(headers, ["no. of slabs", "slabs"]);

  const checks: ValidationCheck[] = [];
  const opMap = new Map<number, ParsedOperation>();
  const unknownStonesReported = new Set<string>();
  let rowsRead = 0;
  let rowsAccepted = 0;
  let rowsRejected = 0;

  for (const row of rows) {
    // Skip completely empty or junk placeholder rows
    const rawOpId = kOpId ? row[kOpId] : undefined;
    const opId = cleanInteger(rawOpId);
    if (opId === null || opId <= 0) {
      const hasAnyValue = Object.values(row).some((v) => cleanText(v) !== null);
      if (hasAnyValue) {
        rowsRead++;
        rowsRejected++;
      }
      continue;
    }

    rowsRead++;

    const rawSD = kStartDate ? row[kStartDate] : null;
    let rawST = kStartTime ? row[kStartTime] : null;
    let rawED = kEndDate ? row[kEndDate] : null;
    const rawET = kEndTime ? row[kEndTime] : null;

    if (
      (!wasOperatorNotes && options?.swapNoteDateLabels) ||
      (cleanTime(rawST) === null &&
        cleanDate(rawST) !== null &&
        cleanTime(rawED) !== null)
    ) {
      // AGENTS22.md §3.2: "start time" holds END DATE and "end date" holds START TIME
      const tmp = rawST;
      rawST = rawED;
      rawED = tmp;
    }

    const startDate = cleanDate(rawSD);
    const startTime = cleanTime(rawST) ?? "00:00:00";
    let endDate = cleanDate(rawED) ?? startDate;
    const endTime = cleanTime(rawET) ?? "00:00:00";

    if (!startDate || !endDate) {
      checks.push({
        operation_id: opId,
        severity: "Error",
        field: "started_at / ended_at",
        value: `${String(rawSD ?? "")} -> ${String(rawED ?? "")}`,
        message: "Missing or unreadable start or end date; operation skipped.",
      });
      rowsRejected++;
      continue;
    }

    // Overnight run check: if end <= start on the same date, assume next day (Info)
    const startedAt = `${startDate}T${startTime}`;
    let endedAt = `${endDate}T${endTime}`;
    if (endDate === startDate && endedAt <= startedAt) {
      endDate = addDays(endDate, 1);
      endedAt = `${endDate}T${endTime}`;
      checks.push({
        operation_id: opId,
        severity: "Info",
        field: "ended_at",
        value: endedAt,
        message: "End time <= start time on same date; assumed overnight run (+1 day).",
      });
    }

    const startMs = Date.parse(`${startedAt}Z`);
    const endMs = Date.parse(`${endedAt}Z`);
    if (Number.isNaN(startMs) || Number.isNaN(endMs) || endMs <= startMs) {
      checks.push({
        operation_id: opId,
        severity: "Error",
        field: "ended_at",
        value: `${startedAt} -> ${endedAt}`,
        message: "End date-time is earlier than or equal to start date-time.",
      });
      rowsRejected++;
      continue;
    }

    let op = opMap.get(opId);
    if (!op) {
      const a1 = kA1 ? cleanNumber(row[kA1]) : null;
      const a2 = kA2 ? cleanNumber(row[kA2]) : null;
      const spoolsRaw = kSpools ? cleanNumber(row[kSpools]) : null;
      const wireOnSpools =
        spoolsRaw !== null
          ? spoolsRaw
          : a1 !== null || a2 !== null
          ? (a1 ?? 0) + (a2 ?? 0)
          : null;

      op = {
        id: opId,
        machine_code: "MWS-01",
        started_at: startedAt,
        ended_at: endedAt,
        status: "completed",
        wire_serial: kWire ? cleanWireSerial(row[kWire]) : null,
        details: {
          operator_start: kOpStart ? cleanOperatorName(row[kOpStart]) : null,
          operator_end: kOpEnd ? cleanOperatorName(row[kOpEnd]) : null,
          groove_set: kGrooveSet ? cleanInteger(row[kGrooveSet]) : null,
          groove_use_no: kGrooveUse ? cleanInteger(row[kGrooveUse]) : null,
          wire_state: kWireState ? cleanWireState(row[kWireState]) : null,
          cutting_direction: kDirection ? cleanDirection(row[kDirection]) : null,
          a1_length_m: a1,
          a2_length_m: a2,
          wire_on_spools_m: wireOnSpools,
          power_before: kPower ? cleanNumber(row[kPower]) : null,
          total_loops: kTotalLoops ? cleanInteger(row[kTotalLoops]) : null,
        },
        stones: [],
      };
      opMap.set(opId, op);
    }

    // Parse stone line
    const rawStone = kStoneName ? row[kStoneName] : null;
    const { canonical: stoneName, wasUnknown } = cleanStoneName(
      rawStone,
      options?.extraAliases
    );
    if (stoneName) {
      if (wasUnknown && !unknownStonesReported.has(stoneName)) {
        unknownStonesReported.add(stoneName);
        checks.push({
          operation_id: opId,
          severity: "Info",
          field: "stone_name",
          value: stoneName,
          message: `Unknown stone "${stoneName}" auto-registered once.`,
        });
      }

      const rawL = kLen ? cleanNumber(row[kLen]) : null;
      const rawW = kWid ? cleanNumber(row[kWid]) : null;
      const rawH = kHei ? cleanNumber(row[kHei]) : null;
      const slabs = kSlabs ? cleanInteger(row[kSlabs]) : null;

      const isExplicitCm =
        Boolean(options?.dimensionsInCm) ||
        Boolean(kLen && kLen.toLowerCase().includes("cm")) ||
        Boolean(kWid && kWid.toLowerCase().includes("cm")) ||
        Boolean(kHei && kHei.toLowerCase().includes("cm"));

      const presentDims = [rawL, rawW, rawH].filter(
        (v): v is number => v !== null && v > 0
      );
      const rowScale = (() => {
        if (presentDims.length === 0) return 1;
        if (isExplicitCm) return 10;
        const maxDim = Math.max(...presentDims);
        if (maxDim < 10) return 1000; // meters
        if (maxDim < 500) return 10; // centimeters
        return 1; // millimeters
      })();

      const length_mm = rawL !== null ? Math.round(rawL * rowScale * 100) / 100 : null;
      const width_mm = rawW !== null ? Math.round(rawW * rowScale * 100) / 100 : null;
      const height_mm = rawH !== null ? Math.round(rawH * rowScale * 100) / 100 : null;

      if (
        length_mm === null ||
        width_mm === null ||
        height_mm === null ||
        length_mm <= 0 ||
        width_mm <= 0 ||
        height_mm <= 0
      ) {
        checks.push({
          operation_id: opId,
          severity: "Check",
          field: "dimensions_mm",
          value: `${length_mm ?? "—"}×${width_mm ?? "—"}×${height_mm ?? "—"}`,
          message: "Missing or <= 0 block dimension (mm).",
        });
      }

      op.stones.push({
        stone_name: stoneName,
        block_no: kBlockNo ? cleanText(row[kBlockNo]) : null,
        length_mm,
        width_mm,
        height_mm,
        slabs,
      });
    }

    rowsAccepted++;
  }

  // Cross-operation and per-operation checks (AGENTS22.md §4 rules 2-6)
  const operations = Array.from(opMap.values()).sort((a, b) => a.id - b.id);

  // Compute median year
  const years = operations
    .map((o) => Number(o.started_at.slice(0, 4)))
    .filter((y) => Number.isFinite(y))
    .sort((a, b) => a - b);
  const medianYear =
    years.length > 0 ? years[Math.floor(years.length / 2)] : new Date().getFullYear();

  const prevWireSpools = new Map<string, { opId: number; a1: number; a2: number }>();
  const seenBlocks = new Map<string, number>();
  let prevPower: { opId: number; reading: number } | null = null;
  let prevOpWindow: { opId: number; startedAt: string; endedAt: string } | null =
    null;

  for (const op of operations) {
    const startYear = Number(op.started_at.slice(0, 4));
    const endYear = Number(op.ended_at.slice(0, 4));
    if (Math.abs(startYear - medianYear) >= 1 || Math.abs(endYear - medianYear) >= 1) {
      checks.push({
        operation_id: op.id,
        severity: "Check",
        field: "started_at / ended_at",
        value: `${op.started_at.slice(0, 10)} / ${op.ended_at.slice(0, 10)}`,
        message: `Year differs by >= 1 from file median year (${medianYear}).`,
      });
    }

    const durationH =
      (Date.parse(`${op.ended_at}Z`) - Date.parse(`${op.started_at}Z`)) / 3600000;
    if (durationH > 30) {
      checks.push({
        operation_id: op.id,
        severity: "Check",
        field: "duration_hours",
        value: durationH.toFixed(2),
        message:
          durationH > 120
            ? `Operation duration (${durationH.toFixed(1)} h) exceeds 120 hours.`
            : `Operation duration (${durationH.toFixed(1)} h) exceeds 30 hours — verify start/end dates against paper sheets.`,
      });
    }

    if (prevOpWindow && op.started_at < prevOpWindow.endedAt) {
      checks.push({
        operation_id: op.id,
        severity: "Check",
        field: "operation_overlap",
        value: `${op.started_at} < OP #${prevOpWindow.opId} end ${prevOpWindow.endedAt}`,
        message: `Operation #${op.id} start (${op.started_at}) overlaps previous operation #${prevOpWindow.opId} end (${prevOpWindow.endedAt}).`,
      });
    }
    if (!prevOpWindow || op.ended_at > prevOpWindow.endedAt) {
      prevOpWindow = {
        opId: op.id,
        startedAt: op.started_at,
        endedAt: op.ended_at,
      };
    }

    if (!op.wire_serial) {
      checks.push({
        operation_id: op.id,
        severity: "Check",
        field: "wire_serial",
        value: null,
        message: "Missing wire serial on operation.",
      });
    }

    if (op.stones.length === 0) {
      checks.push({
        operation_id: op.id,
        severity: "Check",
        field: "stones",
        value: "0",
        message: "Operation has no stone lines.",
      });
    }

    // Rule 3: Cutting direction vs A1/A2 + outlier spool length (>35,000 m, e.g. 10x typo)
    const { cutting_direction, a1_length_m, a2_length_m, power_before, total_loops } =
      op.details;
    if (
      (a1_length_m !== null && a1_length_m > 35000) ||
      (a2_length_m !== null && a2_length_m > 35000)
    ) {
      checks.push({
        operation_id: op.id,
        severity: "Check",
        field: "spool_length_outlier",
        value: `A1: ${a1_length_m ?? "—"} m, A2: ${a2_length_m ?? "—"} m`,
        message: `Spool length exceeds 35,000 m (10× normal spool capacity) — likely an extra-digit typo.`,
      });
    }
    if (cutting_direction && a1_length_m !== null && a2_length_m !== null) {
      if (cutting_direction === "From A1 to A2" && a2_length_m > a1_length_m) {
        checks.push({
          operation_id: op.id,
          severity: "Check",
          field: "cutting_direction",
          value: `From A1 to A2 (A1 ${a1_length_m}, A2 ${a2_length_m})`,
          message: "Direction is From A1 to A2, but A2 holds more wire than A1.",
        });
      } else if (cutting_direction === "From A2 to A1" && a1_length_m > a2_length_m) {
        checks.push({
          operation_id: op.id,
          severity: "Check",
          field: "cutting_direction",
          value: `From A2 to A1 (A1 ${a1_length_m}, A2 ${a2_length_m})`,
          message: "Direction is From A2 to A1, but A1 holds more wire than A2.",
        });
      }
    }

    // Rule 4: A1/A2 identical to previous operation on the same wire
    if (op.wire_serial && a1_length_m !== null && a2_length_m !== null) {
      const prev = prevWireSpools.get(op.wire_serial);
      if (prev && prev.a1 === a1_length_m && prev.a2 === a2_length_m) {
        checks.push({
          operation_id: op.id,
          severity: "Check",
          field: "a1_length_m / a2_length_m",
          value: `${a1_length_m} / ${a2_length_m}`,
          message: `A1/A2 lengths identical to operation #${prev.opId} on wire ${op.wire_serial} (possible copy-paste).`,
        });
      }
      prevWireSpools.set(op.wire_serial, {
        opId: op.id,
        a1: a1_length_m,
        a2: a2_length_m,
      });
    }

    // Rule 5: Power meter reading lower than previous
    if (power_before !== null) {
      if (prevPower && power_before < prevPower.reading) {
        checks.push({
          operation_id: op.id,
          severity: "Check",
          field: "power_before",
          value: String(power_before),
          message: `Power reading (${power_before}) is lower than operation #${prevPower.opId} (${prevPower.reading}) — meter reset or typo.`,
        });
      }
      prevPower = { opId: op.id, reading: power_before };
    }

    // Rule 6: Sum of slabs != Total loops in note
    const sumSlabs = op.stones.reduce((acc, s) => acc + (s.slabs ?? 0), 0);
    if (total_loops !== null && sumSlabs !== total_loops) {
      checks.push({
        operation_id: op.id,
        severity: "Check",
        field: "total_loops",
        value: `Note: ${total_loops}, Σ Slabs: ${sumSlabs}`,
        message: `Total loops in note (${total_loops}) does not match Σ slabs (${sumSlabs}).`,
      });
    }

    // Check duplicate block numbers across operations
    for (const st of op.stones) {
      if (st.block_no) {
        const prevOpForBlock = seenBlocks.get(st.block_no);
        if (prevOpForBlock && prevOpForBlock !== op.id) {
          checks.push({
            operation_id: op.id,
            severity: "Check",
            field: "block_no",
            value: st.block_no,
            message: `Block ${st.block_no} was already logged in operation #${prevOpForBlock}.`,
          });
        }
        seenBlocks.set(st.block_no, op.id);
      }
    }
  }

  return {
    kind: "operations",
    rows_read: rowsRead,
    rows_accepted: rowsAccepted,
    rows_rejected: rowsRejected,
    operations,
    checks,
  };
}

/**
 * Parses flat Steps Log CSV (AGENTS22.md §3.3 & §4 rule 7)
 */
export function parseStepsCsv(csvText: string): StepsIngestResult {
  const parsed = Papa.parse<Record<string, unknown>>(csvText.replace(/^\uFEFF/, ""), {
    header: true,
    skipEmptyLines: true,
  });

  const rows = parsed.data;
  const headers = parsed.meta.fields ?? [];

  const kOpId = findHeaderKey(headers, ["operation id", "process id", "op id"]);
  const kStep = findHeaderKey(headers, ["steps", "step"]);
  const kFeedPos = findHeaderKey(headers, ["feedpos", "feed position"]);
  const kFeedVel = findHeaderKey(headers, ["feedvelocity", "feed velocity"]);
  const kLineVel = findHeaderKey(headers, ["linevelociy", "linevelocity", "line m/s"]);
  const kForLen = findHeaderKey(headers, ["forlength", "forword length", "forward length"]);
  const kBackLen = findHeaderKey(headers, ["backlength", "backword length", "backward length"]);
  const kA1Ten = findHeaderKey(headers, ["a1 tension", "tension a1"]);
  const kA2Ten = findHeaderKey(headers, ["a2 tension", "tension a2"]);
  const kCostTime = findHeaderKey(headers, ["costtime", "time cost step"]);
  const kCostLine = findHeaderKey(headers, ["costline", "line cost step"]);
  const kAvgLine = findHeaderKey(headers, [
    "avgline recorded",
    "avgline",
    "averagelineconsumption",
  ]);

  const steps: ParsedStepRow[] = [];
  const checks: ValidationCheck[] = [];
  let rowsRead = 0;
  let rowsAccepted = 0;
  let rowsRejected = 0;

  for (const row of rows) {
    const opId = kOpId ? cleanInteger(row[kOpId]) : null;
    const stepNo = kStep ? cleanInteger(row[kStep]) : null;

    if (opId === null || stepNo === null || opId <= 0 || stepNo <= 0) {
      const hasAny = Object.values(row).some((v) => cleanText(v) !== null);
      if (hasAny) {
        rowsRead++;
        rowsRejected++;
      }
      continue;
    }

    rowsRead++;

    const feedPos = (kFeedPos ? cleanNumber(row[kFeedPos]) : null) ?? 0;
    const feedVel = (kFeedVel ? cleanNumber(row[kFeedVel]) : null) ?? 0;
    const lineVel = (kLineVel ? cleanNumber(row[kLineVel]) : null) ?? 0;
    const forLen = (kForLen ? cleanNumber(row[kForLen]) : null) ?? 0;
    const backLen = (kBackLen ? cleanNumber(row[kBackLen]) : null) ?? 0;

    // Ignore all-zero unused slots
    if (
      stepNo > 1 &&
      feedPos === 0 &&
      feedVel === 0 &&
      lineVel === 0 &&
      forLen === 0 &&
      backLen === 0
    ) {
      rowsRejected++;
      continue;
    }

    steps.push({
      operation_id: opId,
      step_no: stepNo,
      feed_pos_mm: feedPos,
      feed_vel_mm_min: feedVel,
      line_vel_m_s: lineVel,
      for_length_m: forLen,
      back_length_m: backLen,
      a1_tension_n: kA1Ten ? cleanNumber(row[kA1Ten]) : null,
      a2_tension_n: kA2Ten ? cleanNumber(row[kA2Ten]) : null,
      recorded_cost_time_min: kCostTime ? cleanNumber(row[kCostTime]) : null,
      recorded_cost_line_m: kCostLine ? cleanNumber(row[kCostLine]) : null,
      recorded_avg_line_m: kAvgLine ? cleanNumber(row[kAvgLine]) : null,
    });

    rowsAccepted++;
  }

  // Group by operation_id and run Rule 7 step checks
  const byOp = new Map<number, ParsedStepRow[]>();
  for (const s of steps) {
    if (!byOp.has(s.operation_id)) byOp.set(s.operation_id, []);
    byOp.get(s.operation_id)!.push(s);
  }

  for (const [opId, opSteps] of byOp.entries()) {
    opSteps.sort((a, b) => a.step_no - b.step_no);
    let prevFeedPos: number | null = null;
    for (const s of opSteps) {
      if (s.back_length_m > s.for_length_m) {
        checks.push({
          operation_id: opId,
          severity: "Check",
          field: `step_${s.step_no}.back_length_m`,
          value: `Back ${s.back_length_m} > For ${s.for_length_m}`,
          message: `Step ${s.step_no}: Backward length (${s.back_length_m} m) exceeds Forward length (${s.for_length_m} m).`,
        });
      }
      if (prevFeedPos !== null && s.feed_pos_mm < prevFeedPos) {
        checks.push({
          operation_id: opId,
          severity: "Check",
          field: `step_${s.step_no}.feed_pos_mm`,
          value: `${prevFeedPos} -> ${s.feed_pos_mm}`,
          message: `Step ${s.step_no}: Feed position decreased from ${prevFeedPos} mm to ${s.feed_pos_mm} mm.`,
        });
      }
      if (s.feed_vel_mm_min <= 0) {
        checks.push({
          operation_id: opId,
          severity: "Check",
          field: `step_${s.step_no}.feed_vel_mm_min`,
          value: String(s.feed_vel_mm_min),
          message: `Step ${s.step_no}: Feed velocity is 0 or missing.`,
        });
      }
      prevFeedPos = s.feed_pos_mm;
    }
  }

  return {
    kind: "steps",
    rows_read: rowsRead,
    rows_accepted: rowsAccepted,
    rows_rejected: rowsRejected,
    steps,
    checks,
  };
}
