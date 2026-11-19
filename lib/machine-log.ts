import Papa from "papaparse";
import {
  cleanNumber,
  cleanInteger,
  cleanText,
  cleanTime,
  addDays,
} from "./clean";
import type { ValidationCheck } from "./ingest";

export interface MachineHeaderJob {
  cutting_number: string | null;
  cutting_start_time: string | null;
  marble_length_mm: number | null;
  marble_width_mm: number | null;
  marble_height_mm: number | null;
  marble_hardness: number | null;
  planned_minutes: number | null;
  acc_time_s: number | null;
  jerk_time_s: number | null;
  extra_cycle: number | null;
  max_slices: number | null;
  planned_line_cost_m: number | null;
  planned_line_cost_avg_m_m2: number | null;
  web_length_m: number | null;
  start_pos_mm: number | null;
  end_pos_mm: number | null;
  line_length_a1_m: number | null;
  line_length_a2_m: number | null;
  line_length_b1_m: number;
  line_length_b2_m: number;
  line_length_a1_end_m?: number | null;
  line_length_a2_end_m?: number | null;
  line_length_b1_end_m?: number | null;
  line_length_b2_end_m?: number | null;
  planned_area_m2: number | null;
}

export interface MachineStepRow {
  operation_id: number;
  step_no: number;
  feed_pos_mm: number;
  feed_vel_mm_min: number;
  line_vel_m_s: number;
  for_length_m: number;
  back_length_m: number;
  a1_tension_n: number;
  a2_tension_n: number;
  b1_tension_n: number;
  b2_tension_n: number;
  swing_angle_d: number;
  swing_velo_d_min: number;
  machine_cost_time_min: number;
  machine_cost_line_m: number;
  machine_avg_line_m_min: number;
}

export interface TelemetryBucketRow {
  operation_id: number;
  ts: string;
  channels: Record<string, number>;
}

export interface MachineLogParseResult {
  kind: "machine_log";
  operation_id: number;
  started_at: string;
  ended_at: string | null;
  status: "running" | "completed";
  rows_read: number;
  rows_accepted: number;
  rows_rejected: number;
  raw_telemetry_rows: number;
  header: MachineHeaderJob;
  steps: MachineStepRow[];
  telemetry: TelemetryBucketRow[];
  checks: ValidationCheck[];
  cleaned_csv: string;
}

const KEPT_HEADER_KEYS = new Set([
  "cutting start time",
  "time need",
  "line cost",
  "line cost avg",
  "start position",
  "end position",
  "line length a1",
  "line length a2",
  "line length b1",
  "line length b2",
]);

const ALLOWED_FOOTER_KEYS = new Set([
  "cutting end time",
  "line length a1",
  "line length a2",
  "line length b1",
  "line length b2",
]);

const IGNORED_MACHINE_LOG_KEYS = new Set([
  "cutting number",
  "marble length",
  "marble width",
  "marble height",
  "marble hardness",
  "acc time",
  "jerk time",
  "extra cycle",
  "max slices",
  "web length",
  "primary recipe",
  "cutting start",
  "cutting end",
]);

function isIgnoredMachineLogKey(keyLower: string): boolean {
  return (
    IGNORED_MACHINE_LOG_KEYS.has(keyLower) ||
    /^column\d+$/i.test(keyLower) ||
    isAnnotationCell(keyLower)
  );
}

function isAnnotationCell(val: string | null | undefined): boolean {
  if (!val) return false;
  return /^(right info|false info)$/i.test(val.trim());
}

function trimTrailingEmpty(cells: string[]): string[] {
  const copy = cells.map((c) => (isAnnotationCell(c) ? "" : c.trim()));
  while (copy.length > 0 && copy[copy.length - 1] === "") {
    copy.pop();
  }
  return copy;
}

export function isMachineLog(csvText: string): boolean {
  const nonEmptyLines = csvText
    .replace(/^\uFEFF/, "")
    .split(/\r?\n/)
    .map((l) => l.replace(/,+$/, "").trim())
    .filter((l) => l.length > 0)
    .slice(0, 40);
  if (nonEmptyLines.length === 0) return false;

  const firstLower = nonEmptyLines[0].toLowerCase();
  if (firstLower.startsWith("cutting number")) {
    return true;
  }

  // Detect machine logs (including those starting with Column1,Column2... or Cutting Start Time)
  const hasMachineHeaderKey = nonEmptyLines.some((l) => {
    const lower = l.toLowerCase();
    return (
      lower.startsWith("cutting start time,") ||
      lower.startsWith("cutting number,")
    );
  });
  const hasStepRow = nonEmptyLines.some((l) => {
    const lower = l.toLowerCase();
    return lower.startsWith("step,") && lower.includes("feed position");
  });
  return hasMachineHeaderKey && hasStepRow;
}

/**
 * Strips all uncalibrated/false PLC header rows, section divider markers, and manual
 * `right info` / `false info` annotations, producing the canonical `1970010168` CSV structure.
 */
export function cleanMachineLogCsv(csvText: string): string {
  const parsed = Papa.parse<string[]>(csvText.replace(/^\uFEFF/, ""), {
    header: false,
    skipEmptyLines: false,
  });
  const grid = parsed.data;

  let stepHeaderIdx = -1;
  let telemHeaderIdx = -1;
  for (let i = 0; i < grid.length; i++) {
    const firstCell = cleanText(grid[i]?.[0])?.toLowerCase();
    if (firstCell === "step" && stepHeaderIdx === -1) {
      stepHeaderIdx = i;
    } else if (
      firstCell === "time" &&
      stepHeaderIdx !== -1 &&
      i > stepHeaderIdx &&
      telemHeaderIdx === -1
    ) {
      telemHeaderIdx = i;
      break;
    }
  }

  if (stepHeaderIdx === -1) {
    return csvText;
  }

  const headerRowsByKey = new Map<string, string[]>();
  const canonicalLabels: Record<string, string> = {
    "cutting start time": "Cutting Start Time",
    "time need": "Time Need",
    "line cost": "Line Cost",
    "line cost avg": "Line Cost Avg",
    "start position": "Start Position",
    "end position": "End Position",
    "line length a1": "Line Length A1",
    "line length a2": "Line Length A2",
    "line length b1": "Line Length B1",
    "line length b2": "Line Length B2",
    "cutting end time": "Cutting End Time",
  };

  for (let i = 0; i < stepHeaderIdx; i++) {
    const row = grid[i] ?? [];
    const key = cleanText(row[0]);
    if (!key) continue;
    const keyLower = key.toLowerCase();
    if (!KEPT_HEADER_KEYS.has(keyLower)) continue;

    const vals = row
      .slice(1)
      .map((c) => cleanText(c))
      .filter((c): c is string => c !== null && !isAnnotationCell(c));

    if (keyLower === "cutting start time" && vals[0]) {
      vals[0] = cleanTime(vals[0]) ?? vals[0];
    }
    headerRowsByKey.set(keyLower, [
      canonicalLabels[keyLower] ?? key,
      ...vals,
    ]);
  }

  const outLines: string[] = [];
  const pushRow = (cells: string[]) => {
    outLines.push(Papa.unparse([cells], { newline: "\n" }).trim());
  };

  const group1Keys = [
    "cutting start time",
    "time need",
    "line cost",
    "line cost avg",
    "start position",
    "end position",
  ];
  for (const k of group1Keys) {
    const r = headerRowsByKey.get(k);
    if (r) pushRow(r);
  }

  const group2Keys = [
    "line length a1",
    "line length a2",
    "line length b1",
    "line length b2",
  ];
  const hasGroup2 = group2Keys.some((k) => headerRowsByKey.has(k));
  if (hasGroup2) {
    outLines.push("");
    for (const k of group2Keys) {
      const r = headerRowsByKey.get(k);
      if (r) pushRow(r);
    }
  }

  // Step Recipe table
  outLines.push("");
  pushRow(trimTrailingEmpty(grid[stepHeaderIdx] ?? []));
  const stepEndIdx = telemHeaderIdx !== -1 ? telemHeaderIdx : grid.length;
  for (let i = stepHeaderIdx + 1; i < stepEndIdx; i++) {
    const row = grid[i] ?? [];
    const stepNo = cleanInteger(row[0]);
    if (stepNo === null || stepNo <= 0) continue;
    pushRow(trimTrailingEmpty(row));
  }

  // Telemetry table & Footer
  if (telemHeaderIdx !== -1) {
    outLines.push("");
    pushRow(trimTrailingEmpty(grid[telemHeaderIdx] ?? []));

    const footerRowsByKey = new Map<string, string[]>();

    for (let r = telemHeaderIdx + 1; r < grid.length; r++) {
      const row = grid[r];
      if (!row || row.length === 0) continue;
      const rawFirst = cleanText(row[0]);
      if (!rawFirst) continue;

      const timeStr = cleanTime(rawFirst);
      if (timeStr) {
        const cleanedTelemRow = trimTrailingEmpty(row);
        cleanedTelemRow[0] = timeStr;
        pushRow(cleanedTelemRow);
      } else {
        const keyLower = rawFirst.toLowerCase();
        if (ALLOWED_FOOTER_KEYS.has(keyLower)) {
          const vals = row
            .slice(1)
            .map((c) => cleanText(c))
            .filter((c): c is string => c !== null && !isAnnotationCell(c));
          if (keyLower === "cutting end time" && vals[0]) {
            vals[0] = cleanTime(vals[0]) ?? vals[0];
          }
          footerRowsByKey.set(keyLower, [
            canonicalLabels[keyLower] ?? rawFirst,
            ...vals,
          ]);
        }
      }
    }

    const footerOrder = [
      "cutting end time",
      "line length a1",
      "line length a2",
      "line length b1",
      "line length b2",
    ];
    const hasFooter = footerOrder.some((k) => footerRowsByKey.has(k));
    if (hasFooter) {
      outLines.push("");
      for (const k of footerOrder) {
        const r = footerRowsByKey.get(k);
        if (r) pushRow(r);
      }
    }
  }

  return outLines.join("\n");
}

/**
 * Pure parser for native multi-wire saw machine log (`log.CSV`)
 * Source of Truth: AGENTS22.md §3.1, §4 (rule 8), §8
 */
export function parseMachineLogCsv(
  csvText: string,
  options: {
    operationId: number;
    cuttingDate: string; // YYYY-MM-DD
    bucketSeconds?: number; // default 60
    strict?: boolean; // when true, deny any unknown keys or malformed machine log blocks
  }
): MachineLogParseResult {
  const opId = options.operationId;
  const cuttingDate = options.cuttingDate;
  const bucketSeconds = options.bucketSeconds ?? 60;
  const strict = options.strict ?? false;

  if (!/^\d{4}-\d{2}-\d{2}$/.test(cuttingDate)) {
    throw new Error(`Invalid cuttingDate "${cuttingDate}" (expected YYYY-MM-DD).`);
  }

  if (strict && !isMachineLog(csvText)) {
    throw new Error(
      "Denied: File is not a valid Native Machine Log (must contain Cutting Start Time / Cutting Number and Step table)."
    );
  }

  const parsed = Papa.parse<string[]>(csvText.replace(/^\uFEFF/, ""), {
    header: false,
    skipEmptyLines: false,
  });

  const grid = parsed.data;
  const checks: ValidationCheck[] = [];

  // Locate Block B ("Step,...") and Block C ("Time,...") header indices
  let stepHeaderIdx = -1;
  let telemHeaderIdx = -1;

  for (let i = 0; i < grid.length; i++) {
    const firstCell = cleanText(grid[i]?.[0])?.toLowerCase();
    if (firstCell === "step" && stepHeaderIdx === -1) {
      stepHeaderIdx = i;
    } else if (
      firstCell === "time" &&
      stepHeaderIdx !== -1 &&
      i > stepHeaderIdx &&
      telemHeaderIdx === -1
    ) {
      telemHeaderIdx = i;
      break;
    }
  }

  if (stepHeaderIdx === -1) {
    throw new Error("Invalid machine log: missing Block B 'Step' header row.");
  }

  if (strict) {
    const stepHeaderJoined = (grid[stepHeaderIdx] ?? [])
      .map((c) => (cleanText(c) ?? "").toLowerCase())
      .join(",");
    if (
      !stepHeaderJoined.includes("feed position") ||
      !stepHeaderJoined.includes("feed velocity")
    ) {
      throw new Error(
        "Denied: Machine log Step table does not match allowed columns (Step, Feed Position mm, Feed Velocity mm/min, ...)."
      );
    }
    if (telemHeaderIdx !== -1) {
      const telemHeaderJoined = (grid[telemHeaderIdx] ?? [])
        .map((c) => (cleanText(c) ?? "").toLowerCase())
        .join(",");
      if (!telemHeaderJoined.includes("feed abs position")) {
        throw new Error(
          "Denied: Machine log Telemetry table does not match allowed columns (Time, Feed abs Position, ...)."
        );
      }
    }
  }

  // ---------------------------------------------------------------------------
  // 1. Parse Block A — Header key-values (rows 0 .. stepHeaderIdx - 1)
  // ---------------------------------------------------------------------------
  const kvMap = new Map<string, string[]>();
  let rowsRead = 0;
  let rowsAccepted = 0;
  let rowsRejected = 0;

  for (let i = 0; i < stepHeaderIdx; i++) {
    const row = grid[i] ?? [];
    const key = cleanText(row[0]);
    if (!key) continue;
    const keyLower = key.toLowerCase();
    if (isIgnoredMachineLogKey(keyLower)) {
      rowsRead++;
      rowsRejected++;
      continue;
    }
    if (strict && !KEPT_HEADER_KEYS.has(keyLower) && !ALLOWED_FOOTER_KEYS.has(keyLower)) {
      throw new Error(
        `Denied: Unexpected header key "${key}" is not allowed in strict machine log mode.`
      );
    }
    rowsRead++;
    rowsAccepted++;
    const vals = row
      .slice(1)
      .map((c) => cleanText(c))
      .filter((c): c is string => c !== null && !isAnnotationCell(c));
    kvMap.set(keyLower, vals);
  }

  const getSingleNum = (key: string): number | null => {
    const vals = kvMap.get(key.toLowerCase());
    if (!vals || vals.length === 0) return null;
    return cleanNumber(vals[0]);
  };

  const getSingleText = (key: string): string | null => {
    const vals = kvMap.get(key.toLowerCase());
    if (!vals || vals.length === 0) return null;
    return vals[0];
  };

  const cuttingStartTime = cleanTime(getSingleText("cutting start time")) ?? "00:00:00";

  // Time Need has 3 cells: e.g. ["21h", "28m", "0s"] -> 1288 minutes
  const timeNeedCells = kvMap.get("time need") ?? [];
  let plannedMinutes: number | null = null;
  if (timeNeedCells.length > 0) {
    let totalMin = 0;
    for (const cell of timeNeedCells) {
      const lower = cell.toLowerCase();
      const val = cleanNumber(cell) ?? 0;
      if (lower.endsWith("h")) totalMin += val * 60;
      else if (lower.endsWith("m")) totalMin += val;
      else if (lower.endsWith("s")) totalMin += val / 60;
    }
    plannedMinutes = Math.round(totalMin * 1000) / 1000;
  }

  const plannedLineCostM = getSingleNum("line cost");
  const plannedLineCostAvg = getSingleNum("line cost avg");
  const startPosMm = getSingleNum("start position");
  const endPosMm = getSingleNum("end position");
  const lineLengthA1 = getSingleNum("line length a1");
  const lineLengthA2 = getSingleNum("line length a2");
  const lineLengthB1 = getSingleNum("line length b1") ?? 0;
  const lineLengthB2 = getSingleNum("line length b2") ?? 0;

  const header: MachineHeaderJob = {
    cutting_number: null,
    cutting_start_time: cuttingStartTime,
    marble_length_mm: null,
    marble_width_mm: null,
    marble_height_mm: null,
    marble_hardness: null,
    planned_minutes: plannedMinutes,
    acc_time_s: null,
    jerk_time_s: null,
    extra_cycle: null,
    max_slices: null,
    planned_line_cost_m: plannedLineCostM,
    planned_line_cost_avg_m_m2: plannedLineCostAvg,
    web_length_m: null,
    start_pos_mm: startPosMm,
    end_pos_mm: endPosMm,
    line_length_a1_m: lineLengthA1,
    line_length_a2_m: lineLengthA2,
    line_length_b1_m: lineLengthB1,
    line_length_b2_m: lineLengthB2,
    line_length_a1_end_m: null,
    line_length_a2_end_m: null,
    line_length_b1_end_m: null,
    line_length_b2_end_m: null,
    planned_area_m2: null,
  };

  // Check planned wire > larger spool (Reversal needed -> Check)
  const largerSpoolM = Math.max(lineLengthA1 ?? 0, lineLengthA2 ?? 0);
  if (plannedLineCostM !== null && largerSpoolM > 0 && plannedLineCostM > largerSpoolM) {
    checks.push({
      operation_id: opId,
      severity: "Check",
      field: "planned_line_cost_m",
      value: `${plannedLineCostM} m > spool ${largerSpoolM.toFixed(2)} m`,
      message: `Planned wire cost (${plannedLineCostM} m) exceeds wire on larger spool (${largerSpoolM.toFixed(2)} m) — direction reversal / second pass required.`,
    });
  }

  // ---------------------------------------------------------------------------
  // 2. Parse Block B — Planned Step Table
  // ---------------------------------------------------------------------------
  const steps: MachineStepRow[] = [];
  const stepEndIdx = telemHeaderIdx !== -1 ? telemHeaderIdx : grid.length;

  for (let i = stepHeaderIdx + 1; i < stepEndIdx; i++) {
    const row = grid[i] ?? [];
    const stepNo = cleanInteger(row[0]);
    if (stepNo === null || stepNo <= 0) continue;

    rowsRead++;

    const feedPos = cleanNumber(row[1]) ?? 0;
    const feedVel = cleanNumber(row[2]) ?? 0;
    const lineVel = cleanNumber(row[3]) ?? 0;
    const forLen = cleanNumber(row[4]) ?? 0;
    const backLen = cleanNumber(row[5]) ?? 0;
    const tenA1 = cleanNumber(row[6]) ?? 0;
    const tenA2 = cleanNumber(row[7]) ?? 0;
    const tenB1 = cleanNumber(row[8]) ?? 0;
    const tenB2 = cleanNumber(row[9]) ?? 0;
    const swingAngle = cleanNumber(row[10]) ?? 0;
    const swingVelo = cleanNumber(row[11]) ?? 0;
    const timeCostMin = cleanNumber(row[12]) ?? 0;
    const lineCostM = cleanNumber(row[13]) ?? 0;
    const lineCostAvg = cleanNumber(row[14]) ?? 0;

    // AGENTS22.md §3.1: "Unused slots are all-zero rows (e.g. steps 11-12) -> ignore."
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

    rowsAccepted++;
    steps.push({
      operation_id: opId,
      step_no: stepNo,
      feed_pos_mm: feedPos,
      feed_vel_mm_min: feedVel,
      line_vel_m_s: lineVel,
      for_length_m: forLen,
      back_length_m: backLen,
      a1_tension_n: tenA1,
      a2_tension_n: tenA2,
      b1_tension_n: tenB1,
      b2_tension_n: tenB2,
      swing_angle_d: swingAngle,
      swing_velo_d_min: swingVelo,
      machine_cost_time_min: timeCostMin,
      machine_cost_line_m: lineCostM,
      machine_avg_line_m_min: lineCostAvg,
    });
  }

  // Reconcile header planned time & line cost vs Σ steps (>0.5% -> Check)
  const sumStepTime = steps.reduce((acc, s) => acc + s.machine_cost_time_min, 0);
  const sumStepLine = steps.reduce((acc, s) => acc + s.machine_cost_line_m, 0);

  if (plannedMinutes !== null && plannedMinutes > 0) {
    const diffPct = Math.abs(sumStepTime - plannedMinutes) / plannedMinutes;
    if (diffPct > 0.005) {
      checks.push({
        operation_id: opId,
        severity: "Check",
        field: "planned_minutes",
        value: `Header ${plannedMinutes} min vs Σ Steps ${sumStepTime.toFixed(2)} min`,
        message: "Header Time Need differs from sum of step times by > 0.5%.",
      });
    }
  }

  if (plannedLineCostM !== null && plannedLineCostM > 0) {
    const diffPct = Math.abs(sumStepLine - plannedLineCostM) / plannedLineCostM;
    if (diffPct > 0.005) {
      checks.push({
        operation_id: opId,
        severity: "Check",
        field: "planned_line_cost_m",
        value: `Header ${plannedLineCostM} m vs Σ Steps ${sumStepLine.toFixed(2)} m`,
        message: "Header Line Cost differs from sum of step line costs by > 0.5%.",
      });
    }
  }

  // ---------------------------------------------------------------------------
  // 3. Parse Block C — Telemetry (every 5 s, down-sampled to 60 s buckets)
  // ---------------------------------------------------------------------------
  let rawTelemetryRows = 0;
  const telemetry: TelemetryBucketRow[] = [];
  let firstTsStr = `${cuttingDate}T${cuttingStartTime}`;
  let lastTsStr: string | null = null;
  const footerMap = new Map<string, string>();

  if (telemHeaderIdx !== -1) {
    const rawHeaderCells = trimTrailingEmpty(grid[telemHeaderIdx] ?? []);
    const channelNames: string[] = [];
    const seenNames = new Map<string, number>();

    for (let c = 1; c < rawHeaderCells.length; c++) {
      const baseName = cleanText(rawHeaderCells[c]);
      if (!baseName) {
        channelNames.push(`Channel_${c}`);
        continue;
      }
      const count = (seenNames.get(baseName) ?? 0) + 1;
      seenNames.set(baseName, count);
      if (count > 1) {
        const renamed = `${baseName} (${count})`;
        channelNames.push(renamed);
        checks.push({
          operation_id: opId,
          severity: "Check",
          field: "telemetry_columns",
          value: `${baseName} -> ${renamed}`,
          message: `Duplicate telemetry column name "${baseName}" renamed to "${renamed}".`,
        });
      } else {
        channelNames.push(baseName);
      }
    }

    // Track raw samples for gap detection, clock wrap, and always-zero channels
    interface RawSample {
      epochSec: number;
      isoTs: string;
      values: Record<string, number>;
    }
    const rawSamples: RawSample[] = [];
    const channelNonZero = new Set<string>();

    let currentDayDate = cuttingDate;
    let prevTimeOfDaySec: number | null = null;

    for (let r = telemHeaderIdx + 1; r < grid.length; r++) {
      const row = grid[r];
      if (!row || row.length === 0) continue;

      const rawFirst = cleanText(row[0]);
      if (!rawFirst) {
        // Blank trailing rows (~12,635 rows in sample log.CSV) -> ignore
        continue;
      }

      const timeStr = cleanTime(rawFirst);
      if (!timeStr) {
        // Check if this is a footer metadata key (e.g. Cutting End Time, Line Length A1)
        const keyLower = rawFirst.toLowerCase();
        if (isIgnoredMachineLogKey(keyLower)) {
          continue;
        }
        if (ALLOWED_FOOTER_KEYS.has(keyLower) || KEPT_HEADER_KEYS.has(keyLower)) {
          const valCells = row
            .slice(1)
            .map((c) => cleanText(c))
            .filter((c): c is string => c !== null && !isAnnotationCell(c));
          const valText = valCells[0] ?? null;
          if (valText !== null) {
            footerMap.set(keyLower, valText);
          }
          rowsRead++;
          rowsAccepted++;
        } else if (strict) {
          throw new Error(
            `Denied: Unexpected footer/telemetry key "${rawFirst}" is not allowed in strict machine log mode.`
          );
        }
        continue;
      }

      rowsRead++;
      rowsAccepted++;
      rawTelemetryRows++;

      const [hh, mm, ss] = timeStr.split(":").map(Number);
      const timeOfDaySec = hh * 3600 + mm * 60 + ss;

      // Overnight clock wrap past midnight -> +1 day
      if (prevTimeOfDaySec !== null && timeOfDaySec < prevTimeOfDaySec - 3600) {
        currentDayDate = addDays(currentDayDate, 1);
      }
      prevTimeOfDaySec = timeOfDaySec;

      const isoTs = `${currentDayDate}T${timeStr}`;
      const epochSec = Math.floor(Date.parse(`${isoTs}Z`) / 1000);

      const values: Record<string, number> = {};
      for (let c = 0; c < channelNames.length; c++) {
        const chName = channelNames[c];
        const v = cleanNumber(row[c + 1]);
        if (v !== null) {
          values[chName] = v;
          if (v !== 0) {
            channelNonZero.add(chName);
          }
        }
      }

      rawSamples.push({ epochSec, isoTs, values });
    }

    if (rawSamples.length > 0) {
      firstTsStr = rawSamples[0].isoTs;
      lastTsStr = rawSamples[rawSamples.length - 1].isoTs;

      // Detect telemetry gaps > 3x median interval
      if (rawSamples.length >= 3) {
        const diffs: number[] = [];
        for (let i = 1; i < rawSamples.length; i++) {
          diffs.push(rawSamples[i].epochSec - rawSamples[i - 1].epochSec);
        }
        const sortedDiffs = [...diffs].sort((a, b) => a - b);
        const medianInterval = sortedDiffs[Math.floor(sortedDiffs.length / 2)] || 5;
        const maxGap = Math.max(...diffs);
        if (maxGap > medianInterval * 3) {
          checks.push({
            operation_id: opId,
            severity: "Check",
            field: "telemetry_gaps",
            value: `Max gap ${maxGap}s (median ${medianInterval}s)`,
            message: `Telemetry gap (${maxGap}s) exceeds 3× median interval (${medianInterval}s).`,
          });
        }
      }

      // Report always-zero channels -> Info
      const alwaysZero = channelNames.filter((ch) => !channelNonZero.has(ch));
      if (alwaysZero.length > 0) {
        checks.push({
          operation_id: opId,
          severity: "Info",
          field: "telemetry_zero_channels",
          value: alwaysZero.join(", "),
          message: `${alwaysZero.length} telemetry channels are always 0 (${alwaysZero.slice(0, 6).join(", ")}${alwaysZero.length > 6 ? "…" : ""}).`,
        });
      }

      // Down-sample into `bucketSeconds` (60s) buckets by mean per bucket
      const buckets = new Map<
        number,
        { sums: Record<string, number>; counts: Record<string, number> }
      >();

      for (const sample of rawSamples) {
        const bucketEpoch =
          Math.floor(sample.epochSec / bucketSeconds) * bucketSeconds;
        let b = buckets.get(bucketEpoch);
        if (!b) {
          b = { sums: {}, counts: {} };
          buckets.set(bucketEpoch, b);
        }
        for (const [k, v] of Object.entries(sample.values)) {
          b.sums[k] = (b.sums[k] ?? 0) + v;
          b.counts[k] = (b.counts[k] ?? 0) + 1;
        }
      }

      const sortedBucketEpochs = Array.from(buckets.keys()).sort((a, b) => a - b);
      for (const be of sortedBucketEpochs) {
        const b = buckets.get(be)!;
        const meanChannels: Record<string, number> = {};
        for (const [k, sum] of Object.entries(b.sums)) {
          const cnt = b.counts[k] || 1;
          meanChannels[k] = Math.round((sum / cnt) * 10000) / 10000;
        }
        const bucketIso = new Date(be * 1000).toISOString().slice(0, 19);
        telemetry.push({
          operation_id: opId,
          ts: bucketIso,
          channels: meanChannels,
        });
      }
    }
  }

  header.line_length_a1_end_m = footerMap.has("line length a1")
    ? cleanNumber(footerMap.get("line length a1"))
    : null;
  header.line_length_a2_end_m = footerMap.has("line length a2")
    ? cleanNumber(footerMap.get("line length a2"))
    : null;
  header.line_length_b1_end_m = footerMap.has("line length b1")
    ? cleanNumber(footerMap.get("line length b1"))
    : null;
  header.line_length_b2_end_m = footerMap.has("line length b2")
    ? cleanNumber(footerMap.get("line length b2"))
    : null;

  // Determine operation status & ended_at:
  // If footer "Cutting End Time" is present, the cut completed (handle midnight rollover if end < start).
  let status: "running" | "completed" = "completed";
  let endedAtStr: string | null = lastTsStr;

  const footerEndRaw =
    footerMap.get("cutting end time") ??
    kvMap.get("cutting end time")?.[0] ??
    null;
  const footerEndTime = footerEndRaw ? cleanTime(footerEndRaw) : null;

  if (footerEndTime) {
    const endDate =
      footerEndTime < cuttingStartTime
        ? addDays(cuttingDate, 1)
        : cuttingDate;
    endedAtStr = `${endDate}T${footerEndTime}`;
    status = "completed";
  } else {
    // AGENTS22.md §4 Rule 8: "Log shorter than 95 % of planned time -> Info, operation status = running."
    let elapsedMinutes = 0;
    if (lastTsStr) {
      elapsedMinutes =
        (Date.parse(`${lastTsStr}Z`) - Date.parse(`${firstTsStr}Z`)) / 60000;
    }

    if (plannedMinutes !== null && plannedMinutes > 0) {
      if (elapsedMinutes < plannedMinutes * 0.95) {
        status = "running";
        checks.push({
          operation_id: opId,
          severity: "Info",
          field: "status",
          value: `Elapsed ${elapsedMinutes.toFixed(2)} min / Planned ${plannedMinutes} min`,
          message: `Telemetry log duration (${elapsedMinutes.toFixed(1)} min) is shorter than 95% of planned time (${plannedMinutes} min); operation marked as running.`,
        });
      }
    }
  }

  return {
    kind: "machine_log",
    operation_id: opId,
    started_at: firstTsStr,
    ended_at: endedAtStr,
    status,
    rows_read: rowsRead,
    rows_accepted: rowsAccepted,
    rows_rejected: rowsRejected,
    raw_telemetry_rows: rawTelemetryRows,
    header,
    steps,
    telemetry,
    checks,
    cleaned_csv: cleanMachineLogCsv(csvText),
  };
}

/**
 * Ensures files converted to CSV text (such as `.xlsx` uploads) always carry a `.csv` extension.
 */
export function normalizeCleanedCsvFilename(filename: string): string {
  const trimmed = (filename || "download.csv").trim();
  const converted = trimmed.replace(/\.xlsx$/i, ".csv");
  return converted.replace(/[^a-zA-Z0-9._-]/g, "_");
}

/**
 * Builds the `operation_details` upsert row for a native machine log so both initial
 * and footer spool lengths are persisted even when no `operation_details` row exists yet.
 */
export function buildMachineLogDetailsUpsert(
  operationId: number,
  header: MachineHeaderJob
): {
  operation_id: number;
  a1_length_m: number | null;
  a2_length_m: number | null;
  wire_on_spools_m: number | null;
  a1_length_end_m: number | null;
  a2_length_end_m: number | null;
} {
  const a1 = header.line_length_a1_m ?? null;
  const a2 = header.line_length_a2_m ?? null;
  const spoolsSum =
    a1 !== null || a2 !== null
      ? Math.round(((a1 ?? 0) + (a2 ?? 0)) * 10000) / 10000
      : null;
  return {
    operation_id: operationId,
    a1_length_m: a1,
    a2_length_m: a2,
    wire_on_spools_m: spoolsSum,
    a1_length_end_m: header.line_length_a1_end_m ?? null,
    a2_length_end_m: header.line_length_a2_end_m ?? null,
  };
}

const EXTENDED_DETAIL_KEYS = [
  "notes",
  "wire_diameter_mm",
  "roller_diameter_mm",
  "spool_a1_condition",
  "spool_a2_condition",
  "power_after",
  "a1_length_end_m",
  "a2_length_end_m",
  "tables_condition",
  "cut_straightness",
  "cabin_pulleys_condition",
  "roller_condition",
] as const;

export interface ExtendedOperationDetailsPatch {
  notes?: string | null;
  wire_diameter_mm?: number | null;
  roller_diameter_mm?: number | null;
  spool_a1_condition?: string | null;
  spool_a2_condition?: string | null;
  power_after?: number | null;
  a1_length_end_m?: number | null;
  a2_length_end_m?: number | null;
  tables_condition?: string | null;
  cut_straightness?: string | null;
  cabin_pulleys_condition?: string | null;
  roller_condition?: string | null;
}

/**
 * Builds a partial `operation_details` update object containing only fields explicitly provided
 * in `rawInput` (plus `machine_job.line_length_a1_end_m` / `line_length_a2_end_m` fallback),
 * preventing partial form edits from wiping existing extended columns to `null`.
 */
export function buildExtendedDetailsPatch(
  rawInput: Record<string, unknown>,
  parsedData: Record<string, unknown>
): ExtendedOperationDetailsPatch {
  const patch: Record<string, unknown> = {};
  for (const key of EXTENDED_DETAIL_KEYS) {
    if (Object.prototype.hasOwnProperty.call(rawInput, key) && rawInput[key] !== undefined) {
      patch[key] = parsedData[key] ?? null;
    }
  }
  const mj =
    rawInput.machine_job && typeof rawInput.machine_job === "object"
      ? (rawInput.machine_job as Record<string, unknown>)
      : null;
  if (mj) {
    if (
      patch.a1_length_end_m === undefined &&
      typeof mj.line_length_a1_end_m === "number"
    ) {
      patch.a1_length_end_m = mj.line_length_a1_end_m;
    }
    if (
      patch.a2_length_end_m === undefined &&
      typeof mj.line_length_a2_end_m === "number"
    ) {
      patch.a2_length_end_m = mj.line_length_a2_end_m;
    }
  }
  return patch as ExtendedOperationDetailsPatch;
}

