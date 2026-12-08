import { cleanText } from "../clean";

export const KEPT_HEADER_KEYS = new Set([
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

export const ALLOWED_FOOTER_KEYS = new Set([
  "cutting end time",
  "line length a1",
  "line length a2",
  "line length b1",
  "line length b2",
  "active cutting time",
  "in-operation stop time",
  "in-operation stops count",
]);

export const IGNORED_MACHINE_LOG_KEYS = new Set([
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
  "in-operation stop #",
  "stop #",
]);

export function isIgnoredMachineLogKey(keyLower: string): boolean {
  return (
    IGNORED_MACHINE_LOG_KEYS.has(keyLower) ||
    /^column\d+$/i.test(keyLower) ||
    isAnnotationCell(keyLower)
  );
}

export function isAnnotationCell(val: string | null | undefined): boolean {
  if (!val) return false;
  return /^(right info|false info)$/i.test(val.trim());
}

export function trimTrailingEmpty(cells: string[]): string[] {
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

export function normalizeTelemetryHeaderChannelNames(rawHeaderCells: string[]): {
  headerCells: string[];
  channelNames: string[];
  renamedColumns: Array<{ from: string; to: string }>;
} {
  const hasExplicitMain2MotorTemp = rawHeaderCells
    .slice(1)
    .some((c) => (cleanText(c) ?? "").toLowerCase() === "main2 motor temp");

  const headerCells: string[] = [rawHeaderCells[0] ?? "Time"];
  const channelNames: string[] = [];
  const seenNames = new Map<string, number>();
  const renamedColumns: Array<{ from: string; to: string }> = [];

  for (let c = 1; c < rawHeaderCells.length; c++) {
    const baseName = cleanText(rawHeaderCells[c]);
    if (!baseName) {
      const fallback = `Channel_${c}`;
      headerCells.push(fallback);
      channelNames.push(fallback);
      continue;
    }
    const count = (seenNames.get(baseName) ?? 0) + 1;
    seenNames.set(baseName, count);
    if (count > 1) {
      const renamed =
        baseName.toLowerCase() === "main3 motor temp" &&
        count === 2 &&
        !hasExplicitMain2MotorTemp
          ? "Main2 Motor Temp"
          : `${baseName} (${count})`;
      headerCells.push(renamed);
      channelNames.push(renamed);
      renamedColumns.push({ from: baseName, to: renamed });
    } else {
      headerCells.push(baseName);
      channelNames.push(baseName);
    }
  }

  return { headerCells, channelNames, renamedColumns };
}

export function getChannelByPattern(
  channels: Record<string, number>,
  pattern: RegExp
): { found: boolean; value: number } {
  for (const [k, v] of Object.entries(channels)) {
    if (pattern.test(k) && typeof v === "number" && Number.isFinite(v)) {
      return { found: true, value: v };
    }
  }
  return { found: false, value: 0 };
}

/**
 * Aggregates reciprocating wire line velocity samples within a 1-minute bucket:
 * - Returns 0 when the majority of the minute is stopped (|v| <= 0.05) so stop detection stays accurate.
 * - Otherwise averages the steady-state active speed magnitude (|v| >= 80% of bucket peak),
 *   preventing +22/-22 direction reversals and stop-edge zeros from dragging down the speed.
 */
