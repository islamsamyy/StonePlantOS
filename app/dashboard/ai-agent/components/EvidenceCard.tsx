"use client";

import type { EvidenceBlock } from "@/lib/ai-agent/types";

const TONE_CLASS: Record<string, string> = {
  good: "text-emerald-700 dark:text-emerald-400",
  warn: "text-amber-700 dark:text-amber-400",
  critical: "text-rose-700 dark:text-rose-400",
  default: "text-on-surface",
};

const ALERT_CLASS: Record<string, string> = {
  info: "border-sky-500/30 bg-sky-500/10 text-sky-900 dark:text-sky-200",
  warn: "border-amber-500/30 bg-amber-500/10 text-amber-900 dark:text-amber-200",
  critical: "border-rose-500/30 bg-rose-500/10 text-rose-900 dark:text-rose-200",
};

export default function EvidenceCard({ block }: { block: EvidenceBlock }) {
  if (block.kind === "metrics") {
    return (
      <div className="rounded-xl border border-outline-variant bg-surface-container-low p-3">
        <div className="mb-2 text-xs font-semibold uppercase tracking-wider text-outline">
          {block.title}
        </div>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
          {block.items.map((item, idx) => (
            <div
              key={`${item.label}-${idx}`}
              className="rounded-lg border border-outline-variant/60 bg-surface-container px-2.5 py-2"
            >
              <div className="text-[11px] text-outline">{item.label}</div>
              <div
                className={`mt-0.5 text-sm font-semibold tabular-nums ${
                  TONE_CLASS[item.tone ?? "default"] ?? TONE_CLASS.default
                }`}
              >
                {item.value}
              </div>
              {item.sublabel ? (
                <div className="mt-0.5 text-[11px] text-outline/80">
                  {item.sublabel}
                </div>
              ) : null}
            </div>
          ))}
        </div>
      </div>
    );
  }

  if (block.kind === "table") {
    return (
      <div className="rounded-xl border border-outline-variant bg-surface-container-low overflow-hidden">
        <div className="border-b border-outline-variant/70 px-3 py-2 text-xs font-semibold uppercase tracking-wider text-outline">
          {block.title}
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead>
              <tr className="border-b border-outline-variant/60 bg-surface-container text-outline">
                {block.columns.map((col, idx) => (
                  <th
                    key={`${col}-${idx}`}
                    className="px-3 py-2 text-start font-medium whitespace-nowrap"
                  >
                    {col}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-outline-variant/40">
              {block.rows.map((row, rIdx) => (
                <tr
                  key={rIdx}
                  className="hover:bg-surface-container-high/40 transition-colors"
                >
                  {row.map((cell, cIdx) => (
                    <td
                      key={cIdx}
                      className="px-3 py-1.5 text-on-surface whitespace-nowrap tabular-nums"
                    >
                      {cell}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    );
  }

  return (
    <div
      className={`rounded-xl border px-3 py-2.5 text-xs ${
        ALERT_CLASS[block.severity] ?? ALERT_CLASS.info
      }`}
    >
      <div className="font-semibold">{block.title}</div>
      <div className="mt-0.5 opacity-90">{block.message}</div>
    </div>
  );
}
