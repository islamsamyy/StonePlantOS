export interface JsonDiffEntry {
  key: string;
  kind: "added" | "removed" | "changed";
  before: string;
  after: string;
}

function stringifyVal(val: unknown): string {
  if (val === undefined) return "—";
  if (val === null) return "null";
  if (typeof val === "string") return val;
  if (typeof val === "number" || typeof val === "boolean") return String(val);
  try {
    return JSON.stringify(val);
  } catch {
    return String(val);
  }
}

/**
 * Computes field-level diff entries between `oldData` and `newData` audit snapshots,
 * filtering out unchanged fields so auditors immediately see only mutated columns.
 */
export function computeJsonDiff(
  oldData: unknown,
  newData: unknown
): JsonDiffEntry[] {
  const oldObj =
    oldData && typeof oldData === "object" && !Array.isArray(oldData)
      ? (oldData as Record<string, unknown>)
      : null;
  const newObj =
    newData && typeof newData === "object" && !Array.isArray(newData)
      ? (newData as Record<string, unknown>)
      : null;

  if (!oldObj && !newObj) return [];

  const allKeys = Array.from(
    new Set([
      ...(oldObj ? Object.keys(oldObj) : []),
      ...(newObj ? Object.keys(newObj) : []),
    ])
  ).sort();

  const diffs: JsonDiffEntry[] = [];
  for (const key of allKeys) {
    const hasOld = oldObj !== null && key in oldObj;
    const hasNew = newObj !== null && key in newObj;
    const oldVal = hasOld ? oldObj[key] : undefined;
    const newVal = hasNew ? newObj[key] : undefined;

    if (!hasOld && hasNew) {
      diffs.push({
        key,
        kind: "added",
        before: "—",
        after: stringifyVal(newVal),
      });
    } else if (hasOld && !hasNew) {
      diffs.push({
        key,
        kind: "removed",
        before: stringifyVal(oldVal),
        after: "—",
      });
    } else if (stringifyVal(oldVal) !== stringifyVal(newVal)) {
      diffs.push({
        key,
        kind: "changed",
        before: stringifyVal(oldVal),
        after: stringifyVal(newVal),
      });
    }
  }

  return diffs;
}
