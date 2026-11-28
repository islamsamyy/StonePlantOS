"use client";

import { useState } from "react";
import {
  ResponsiveContainer,
  ComposedChart,
  Bar,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ReferenceLine,
  Legend,
  Cell,
} from "recharts";
import type { ParetoSummary } from "@/lib/analytics/pareto";
import { useLocale } from "@/app/components/LocaleProvider";
import { translateDowntimeCategory } from "@/lib/i18n";

export interface ParetoDatasetTab {
  key: string;
  labelEn: string;
  labelAr: string;
  unit: string;
  summary: ParetoSummary;
}

export default function ParetoChartPanel({
  titleEn,
  titleAr,
  subtitleEn,
  subtitleAr,
  tabs,
  translateCategories = false,
}: {
  titleEn: string;
  titleAr: string;
  subtitleEn: string;
  subtitleAr: string;
  tabs: ParetoDatasetTab[];
  translateCategories?: boolean;
}) {
  const { l, locale } = useLocale();
  const [activeKey, setActiveKey] = useState(tabs[0]?.key ?? "");
  const activeTab = tabs.find((t) => t.key === activeKey) ?? tabs[0];

  if (!activeTab) return null;

  const items = activeTab.summary.items.slice(0, 10).map((it) => ({
    ...it,
    displayCategory: translateCategories
      ? translateDowntimeCategory(it.category, locale)
      : it.category,
  }));

  return (
    <section className="bg-surface-container rounded-xl p-space-md border border-outline-variant/60 space-y-4">
      <div className="flex items-start justify-between flex-wrap gap-3">
        <div>
          <h2 className="font-headline-sm text-headline-sm text-on-surface font-semibold">
            {l(titleEn, titleAr)}
          </h2>
          <p className="font-mono text-[11px] text-outline mt-0.5">
            {l(subtitleEn, subtitleAr)}
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          {tabs.length > 1 && (
            <div className="inline-flex rounded-lg bg-surface-container-lowest p-1 border border-outline-variant/60 gap-1">
              {tabs.map((tab) => (
                <button
                  key={tab.key}
                  type="button"
                  onClick={() => setActiveKey(tab.key)}
                  className={`px-2.5 py-1 rounded text-xs font-semibold transition-colors cursor-pointer ${
                    tab.key === activeTab.key
                      ? "bg-secondary text-on-secondary"
                      : "text-on-surface-variant hover:text-on-surface"
                  }`}
                >
                  {l(tab.labelEn, tab.labelAr)}
                </button>
              ))}
            </div>
          )}
          <span className="px-2.5 py-1 rounded-full bg-warning-container text-warning font-mono text-[11px] font-bold">
            {l(
              `${activeTab.summary.vitalFewCount} Vital Causes (80% Rule)`,
              `${activeTab.summary.vitalFewCount} أسباب رئيسية (قاعدة 80%)`
            )}
          </span>
        </div>
      </div>

      {items.length === 0 ? (
        <div className="py-10 text-center text-sm text-outline bg-surface-container-lowest rounded-lg border border-outline-variant/40">
          {l(
            "No categorized events recorded in the selected window.",
            "لا توجد أحداث مصنفة مسجلة في النطاق المحدد."
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-space-md items-start">
          <div className="xl:col-span-7 h-72 w-full bg-surface-container-lowest rounded-lg p-3 border border-outline-variant/40" dir="ltr">
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart data={items} margin={{ top: 10, right: 16, bottom: 24, left: 4 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--outline-variant)" strokeOpacity={0.5} />
                <XAxis
                  dataKey="displayCategory"
                  stroke="var(--outline)"
                  fontSize={10}
                  interval={0}
                  angle={-18}
                  textAnchor="end"
                  height={48}
                />
                <YAxis
                  yAxisId="left"
                  stroke="var(--outline)"
                  fontSize={11}
                  label={{
                    value: activeTab.unit,
                    angle: -90,
                    position: "insideLeft",
                    style: { fill: "var(--outline)", fontSize: 10 },
                  }}
                />
                <YAxis
                  yAxisId="right"
                  orientation="right"
                  domain={[0, 100]}
                  stroke="#f59e0b"
                  fontSize={11}
                  tickFormatter={(v) => `${v}%`}
                />
                <Tooltip
                  contentStyle={{
                    backgroundColor: "var(--surface-container-lowest)",
                    borderColor: "var(--outline-variant)",
                    color: "var(--on-surface)",
                    borderRadius: "8px",
                    fontSize: "12px",
                  }}
                />
                <Legend wrapperStyle={{ fontSize: "11px" }} />
                <ReferenceLine
                  yAxisId="right"
                  y={80}
                  stroke="#ef4444"
                  strokeDasharray="4 4"
                  label={{ value: "80%", position: "right", fill: "#ef4444", fontSize: 10 }}
                />
                <Bar
                  yAxisId="left"
                  dataKey="value"
                  name={`${l("Impact", "الأثر")} (${activeTab.unit})`}
                  radius={[4, 4, 0, 0]}
                >
                  {items.map((entry) => (
                    <Cell
                      key={entry.category}
                      fill={entry.isVital80 ? "#ef4444" : "#64748b"}
                    />
                  ))}
                </Bar>
                <Line
                  yAxisId="right"
                  type="monotone"
                  dataKey="cumulativePct"
                  name={l("Cumulative %", "النسبة التراكمية %")}
                  stroke="#f59e0b"
                  strokeWidth={2.5}
                  dot={{ r: 3.5, fill: "#f59e0b" }}
                />
              </ComposedChart>
            </ResponsiveContainer>
          </div>

          <div className="xl:col-span-5 overflow-x-auto rounded-lg bg-surface-container-lowest border border-outline-variant/40">
            <table className="w-full text-start border-collapse text-xs font-mono">
              <thead>
                <tr className="bg-surface-container-low text-outline text-[10px] uppercase">
                  <th className="px-3 py-2 text-start">{l("Cause", "السبب")}</th>
                  <th className="px-2.5 py-2 text-end">{activeTab.unit}</th>
                  <th className="px-2.5 py-2 text-end">{l("Share", "النسبة")}</th>
                  <th className="px-2.5 py-2 text-end">{l("Cum %", "تراكمي")}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-outline-variant/30">
                {items.map((it) => (
                  <tr key={it.category} className="hover:bg-surface-container-high/30">
                    <td className="px-3 py-2 font-sans font-medium text-on-surface flex items-center gap-1.5">
                      <span
                        className={`w-2 h-2 rounded-full shrink-0 ${
                          it.isVital80 ? "bg-error" : "bg-outline"
                        }`}
                      />
                      <span className="truncate max-w-[180px]" title={it.displayCategory}>
                        {it.displayCategory}
                      </span>
                    </td>
                    <td className="px-2.5 py-2 text-end font-semibold text-on-surface">
                      {it.value.toFixed(1)}
                    </td>
                    <td className="px-2.5 py-2 text-end text-on-surface-variant">
                      {it.sharePct.toFixed(1)}%
                    </td>
                    <td className="px-2.5 py-2 text-end font-bold text-warning">
                      {it.cumulativePct.toFixed(1)}%
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </section>
  );
}
