import Papa from "papaparse";
import { cleanInteger, cleanNumber, cleanText, cleanTime } from "../clean";
import { ALLOWED_FOOTER_KEYS, KEPT_HEADER_KEYS, isAnnotationCell, normalizeTelemetryHeaderChannelNames, trimTrailingEmpty } from "./shared";
import { aggregateBucketFeedVelocity, aggregateBucketLineVelocity } from "./telemetry-buckets";
import { analyzeTelemetryStops } from "./stops";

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

  // Telemetry table (1 row per minute) & Footer + In-Operation Stops
  if (telemHeaderIdx !== -1) {
    outLines.push("");
    const rawHeaderCells = trimTrailingEmpty(grid[telemHeaderIdx] ?? []);
    const { headerCells, channelNames } =
      normalizeTelemetryHeaderChannelNames(rawHeaderCells);
    pushRow(headerCells);

    const footerRowsByKey = new Map<string, string[]>();

    interface CleanerRawRow {
      timeStr: string;
      epochSec: number;
      cells: string[];
      channels: Record<string, number>;
    }
    const cleanerRawRows: CleanerRawRow[] = [];
    let dayOffset = 0;
    let prevTodSec: number | null = null;

    for (let r = telemHeaderIdx + 1; r < grid.length; r++) {
      const row = grid[r];
      if (!row || row.length === 0) continue;
      const rawFirst = cleanText(row[0]);
      if (!rawFirst) continue;

      const keyLower = rawFirst.toLowerCase();
      if (keyLower === "in-operation stop #" || keyLower === "stop #") {
        // Stop table at bottom of an already-cleaned CSV -> break and regenerate fresh
        break;
      }

      const timeStr = cleanTime(rawFirst);
      if (timeStr) {
        const cleanedTelemRow = trimTrailingEmpty(row);
        cleanedTelemRow[0] = timeStr;

        const [hh, mm, ss] = timeStr.split(":").map(Number);
        const todSec = hh * 3600 + mm * 60 + ss;
        if (prevTodSec !== null && todSec < prevTodSec - 3600) {
          dayOffset += 1;
        }
        prevTodSec = todSec;
        const epochSec = dayOffset * 86400 + todSec;

        const channels: Record<string, number> = {};
        for (let c = 0; c < channelNames.length; c++) {
          const num = cleanNumber(cleanedTelemRow[c + 1]);
          if (num !== null) {
            channels[channelNames[c]] = num;
          }
        }

        cleanerRawRows.push({
          timeStr,
          epochSec,
          cells: cleanedTelemRow,
          channels,
        });
      } else {
        if (
          ALLOWED_FOOTER_KEYS.has(keyLower) &&
          keyLower !== "active cutting time" &&
          keyLower !== "in-operation stop time" &&
          keyLower !== "in-operation stops count"
        ) {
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

    // Group telemetry rows into 1-minute (60s) buckets
    const minuteBuckets = new Map<number, CleanerRawRow[]>();
    for (const item of cleanerRawRows) {
      const bucketKey = Math.floor(item.epochSec / 60) * 60;
      const list = minuteBuckets.get(bucketKey);
      if (list) {
        list.push(item);
      } else {
        minuteBuckets.set(bucketKey, [item]);
      }
    }

    const sortedBucketKeys = Array.from(minuteBuckets.keys()).sort(
      (a, b) => a - b
    );
    for (const bKey of sortedBucketKeys) {
      const bucketItems = minuteBuckets.get(bKey)!;
      if (bucketItems.length === 1) {
        pushRow(bucketItems[0].cells);
        continue;
      }

      const firstTimeStr = bucketItems[0].timeStr;
      const aggregatedRow: string[] = [firstTimeStr];
      const maxCols = Math.max(
        headerCells.length,
        ...bucketItems.map((b) => b.cells.length)
      );

      for (let colIdx = 1; colIdx < maxCols; colIdx++) {
        const colName = headerCells[colIdx] ?? "";
        const nums: number[] = [];
        for (const bItem of bucketItems) {
          const n = cleanNumber(bItem.cells[colIdx]);
          if (n !== null) nums.push(n);
        }
        if (nums.length === 0) {
          aggregatedRow.push("");
          continue;
        }
        if (/torque/i.test(colName)) {
          // Keep max magnitude torque in the minute so reversal spikes aren't flattened
          let peak = nums[0];
          for (const v of nums) {
            if (Math.abs(v) > Math.abs(peak)) peak = v;
          }
          aggregatedRow.push(String(Math.round(peak * 10000) / 10000));
        } else if (/temp/i.test(colName)) {
          // Keep max temperature in the minute
          const maxTemp = Math.max(...nums);
          aggregatedRow.push(String(Math.round(maxTemp * 10000) / 10000));
        } else if (/^line (?:actual )?vel/i.test(colName)) {
          // Use steady-state active wire speed magnitude so +22/-22 reversals & stop zeros don't cancel out
          aggregatedRow.push(String(aggregateBucketLineVelocity(nums)));
        } else if (/^feed (?:actual )?vel/i.test(colName)) {
          // Keep active cutting feed velocity without partial stop-edge zeros dragging it down
          aggregatedRow.push(String(aggregateBucketFeedVelocity(nums)));
        } else {
          const sum = nums.reduce((a, b) => a + b, 0);
          const mean = sum / nums.length;
          aggregatedRow.push(String(Math.round(mean * 10000) / 10000));
        }
      }

      pushRow(trimTrailingEmpty(aggregatedRow));
    }

    // Analyze in-operation stops from telemetry points
    const stopAnalysis = analyzeTelemetryStops(
      cleanerRawRows.map((r) => ({
        ts: r.timeStr,
        epochSec: r.epochSec,
        channels: r.channels,
      }))
    );

    const footerOrder = [
      "cutting end time",
      "line length a1",
      "line length a2",
      "line length b1",
      "line length b2",
    ];
    const hasFooter = footerOrder.some((k) => footerRowsByKey.has(k));
    const hasStops = stopAnalysis.in_operation_stops.length > 0;

    if (hasFooter || hasStops) {
      outLines.push("");
      for (const k of footerOrder) {
        const r = footerRowsByKey.get(k);
        if (r) pushRow(r);
      }
      if (hasStops) {
        pushRow([
          "Active Cutting Time",
          `${stopAnalysis.active_cutting_minutes}m`,
        ]);
        pushRow([
          "In-Operation Stop Time",
          `${stopAnalysis.in_operation_stop_minutes}m`,
        ]);
        pushRow([
          "In-Operation Stops Count",
          String(stopAnalysis.in_operation_stops.length),
        ]);
        outLines.push("");
        pushRow([
          "In-Operation Stop #",
          "Stopped At",
          "Resumed At",
          "Duration (min)",
          "Feed Position (mm)",
        ]);
        for (const st of stopAnalysis.in_operation_stops) {
          pushRow([
            String(st.stop_no),
            st.stopped_at,
            st.resumed_at,
            String(st.duration_min),
            st.feed_pos_mm !== null ? String(st.feed_pos_mm) : "",
          ]);
        }
      }
    }
  }

  return outLines.join("\n");
}

/**
 * Pure parser for native multi-wire saw machine log (`log.CSV`)
 * Source of Truth: AGENTS22.md §3.1, §4 (rule 8), §8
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
