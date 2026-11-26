import { computeJsonDiff } from "@/lib/audit-diff";

export default function AuditDiffViewer({
  action,
  oldData,
  newData,
}: {
  action: string;
  oldData: unknown;
  newData: unknown;
}) {
  const diffs = computeJsonDiff(oldData, newData);

  if (diffs.length === 0) {
    return <span className="text-[11px] text-outline">No field changes</span>;
  }

  const previewKeys = diffs
    .slice(0, 3)
    .map((d) => d.key)
    .join(", ");
  const extraCount = Math.max(0, diffs.length - 3);

  return (
    <details className="cursor-pointer group">
      <summary className="text-[11px] text-secondary hover:underline flex items-center gap-1.5 list-none">
        <span className="px-1.5 py-0.5 rounded bg-secondary/10 text-secondary font-bold text-[10px]">
          {diffs.length} {diffs.length === 1 ? "field" : "fields"}
        </span>
        <span className="text-on-surface-variant truncate max-w-[260px]">
          {previewKeys}
          {extraCount > 0 ? ` +${extraCount} more` : ""}
        </span>
      </summary>

      <div className="mt-2 rounded-lg border border-outline-variant/60 bg-surface-container-low overflow-x-auto max-h-64">
        <table className="w-full text-left border-collapse text-[11px] font-mono">
          <thead>
            <tr className="bg-surface-container text-outline text-[10px] uppercase border-b border-outline-variant/40">
              <th className="px-2 py-1">Field</th>
              {action !== "INSERT" && <th className="px-2 py-1">Before</th>}
              {action !== "DELETE" && <th className="px-2 py-1">After</th>}
            </tr>
          </thead>
          <tbody className="divide-y divide-outline-variant/30">
            {diffs.map((d) => (
              <tr key={d.key}>
                <td className="px-2 py-1 font-semibold text-on-surface whitespace-nowrap">
                  {d.key}
                </td>
                {action !== "INSERT" && (
                  <td className="px-2 py-1 text-error break-all max-w-[220px]">
                    {d.before}
                  </td>
                )}
                {action !== "DELETE" && (
                  <td className="px-2 py-1 text-tertiary break-all max-w-[220px]">
                    {d.after}
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </details>
  );
}
