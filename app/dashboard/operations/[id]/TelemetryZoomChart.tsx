"use client";

import { useState } from "react";
import { useLocale } from "@/app/components/LocaleProvider";

export interface TelemetryBucketClient {
  ts: string;
  channels: Record<string, number>;
}

const CHANNEL_GROUPS: Record<string, { ar: string; channels: string[] }> = {
  "Velocity & Feed": {
    ar: "السرعة والتغذية",
    channels: ["Feed Velocity", "Line Velocity", "Feed Cutting Position"],
  },
  "Main Drive Torque (N·m)": {
    ar: "عزم المحركات الرئيسية (N·m)",
    channels: ["Main1 Torque", "Main2 Torque", "Main3 Torque", "Main4 Torque"],
  },
  "Wire Tensions & Dancers": {
    ar: "شد السلك والراقصات (Dancers)",
    channels: ["Tension A1", "Tension A2", "Dancer A1", "Dancer A2"],
  },
  "Bearing & Motor Temps": {
    ar: "حرارة الرولمان بلي والمحركات",
    channels: [
      "Main1 Bearing Temp1",
      "Main2 Bearing Temp1",
      "Main1 Motor Temp",
      "Main3 Motor Temp",
      "Main3 Motor Temp (2)",
    ],
  },
};

const DEFAULT_VISIBLE_ROWS = 30;

export default function TelemetryZoomChart({
  buckets,
}: {
  buckets: TelemetryBucketClient[];
}) {
  const { l } = useLocale();
  const [groupKey, setGroupKey] = useState<string>("Velocity & Feed");
  const [zoomStart, setZoomStart] = useState(0);
  const [zoomEnd, setZoomEnd] = useState(Math.max(0, buckets.length - 1));
  const [expanded, setExpanded] = useState(false);

  if (buckets.length === 0) {
    return (
      <div className="py-10 text-center text-outline font-body-sm">
        {l(
          "No telemetry time-series recorded for this operation (only native machine logs include 5s/60s telemetry streams).",
          "لا توجد سلسلة زمنية للقياسات المسجلة لهذه العملية (تتوفر القياسات كل 5s/60s فقط في سجلات الماكينة الأصلية)."
        )}
      </div>
    );
  }

  const safeStart = Math.max(0, Math.min(zoomStart, buckets.length - 1));
  const safeEnd = Math.max(safeStart, Math.min(zoomEnd, buckets.length - 1));
  const visible = buckets.slice(safeStart, safeEnd + 1);
  const hasMore = visible.length > DEFAULT_VISIBLE_ROWS;
  const displayed = expanded ? visible : visible.slice(0, DEFAULT_VISIBLE_ROWS);
  const selectedChannels =
    (CHANNEL_GROUPS[groupKey] ?? CHANNEL_GROUPS["Velocity & Feed"]).channels;

  return (
    <div className="space-y-space-sm">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap gap-1">
          {Object.entries(CHANNEL_GROUPS).map(([g, meta]) => (
            <button
              key={g}
              type="button"
              onClick={() => setGroupKey(g)}
              className={`px-2.5 py-1 rounded font-label-sm text-[11px] uppercase transition-colors cursor-pointer ${
                groupKey === g
                  ? "bg-secondary text-on-secondary font-semibold"
                  : "bg-surface-container-low text-outline hover:text-on-surface"
              }`}
            >
              {l(g, meta.ar)}
            </button>
          ))}
        </div>

        {/* Zoom Controls */}
        <div className="flex items-center gap-2 font-mono text-xs text-outline">
          <span className="font-sans">{l("Zoom Window:", "نطاق التكبير:")}</span>
          <input
            type="number"
            min={0}
            max={Math.max(0, buckets.length - 1)}
            value={safeStart}
            onChange={(e) => setZoomStart(Number(e.target.value))}
            aria-label={l("Zoom start bucket", "بداية نطاق التكبير")}
            className="w-14 h-7 px-1.5 rounded bg-surface-container-lowest border border-outline-variant text-on-surface text-center"
          />
          <span className="font-sans">{l("to", "إلى")}</span>
          <input
            type="number"
            min={0}
            max={Math.max(0, buckets.length - 1)}
            value={safeEnd}
            onChange={(e) => setZoomEnd(Number(e.target.value))}
            aria-label={l("Zoom end bucket", "نهاية نطاق التكبير")}
            className="w-14 h-7 px-1.5 rounded bg-surface-container-lowest border border-outline-variant text-on-surface text-center"
          />
          <button
            type="button"
            onClick={() => {
              setZoomStart(0);
              setZoomEnd(buckets.length - 1);
            }}
            className="px-2 py-0.5 rounded bg-surface-container-high text-on-surface hover:text-secondary cursor-pointer font-sans"
          >
            {l("Reset", "إعادة ضبط")}
          </button>
        </div>
      </div>

      {/* Telemetry Bucket Table */}
      <div className="rounded border border-outline-variant bg-surface-container-lowest overflow-hidden">
        <div
          className={`overflow-x-auto overflow-y-auto ${
            expanded ? "max-h-[75vh]" : "max-h-[420px]"
          }`}
        >
          <table className="w-full text-start border-collapse font-mono text-[11px]">
            <thead className="sticky top-0 z-10">
              <tr className="bg-surface-container-low text-outline uppercase h-8 border-b border-outline-variant">
                <th className="px-3 py-1 text-start font-sans">
                  {l("Bucket Timestamp (60s Mean)", "الطابع الزمني (متوسط 60s)")}
                </th>
                {selectedChannels.map((ch) => (
                  <th key={ch} className="px-3 py-1 text-end">
                    <span dir="ltr">{ch}</span>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-surface-container-high/40">
              {displayed.map((b) => (
                <tr key={b.ts} className="hover:bg-surface-container-high/40">
                  <td className="px-3 py-1.5 text-secondary font-semibold text-start">
                    <span dir="ltr">{b.ts.replace("T", " ")}</span>
                  </td>
                  {selectedChannels.map((ch) => {
                    const val = b.channels[ch];
                    return (
                      <td key={ch} className="px-3 py-1.5 text-end text-on-surface">
                        {val !== undefined && Number.isFinite(val)
                          ? val.toFixed(2)
                          : "—"}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {hasMore && (
          <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 border-t border-outline-variant bg-surface-container-low text-xs">
            <span className="text-outline font-mono">
              {l(
                `Showing ${displayed.length.toLocaleString()} of ${visible.length.toLocaleString()} rows`,
                `عرض ${displayed.length.toLocaleString()} من ${visible.length.toLocaleString()} صف`
              )}
            </span>
            <button
              type="button"
              onClick={() => setExpanded((prev) => !prev)}
              className="px-3 py-1 rounded bg-secondary text-on-secondary font-semibold hover:opacity-90 transition-opacity cursor-pointer"
            >
              {expanded
                ? l(
                    `Collapse to ${DEFAULT_VISIBLE_ROWS} rows`,
                    `طي إلى ${DEFAULT_VISIBLE_ROWS} صف`
                  )
                : l(
                    `Expand all (${visible.length.toLocaleString()} rows)`,
                    `توسيع الكل (${visible.length.toLocaleString()} صف)`
                  )}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
