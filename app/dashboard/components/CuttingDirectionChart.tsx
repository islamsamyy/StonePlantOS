"use client";

import {
  ResponsiveContainer,
  LineChart,
  Line,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  Legend,
  ReferenceLine,
} from "recharts";
import type { CuttingDirectionAnalysis } from "@/lib/cutting-direction";
import { useLocale } from "@/app/components/LocaleProvider";

const TOOLTIP_STYLE = {
  backgroundColor: "var(--surface-container-lowest)",
  borderColor: "var(--outline-variant)",
  color: "var(--on-surface)",
  borderRadius: "8px",
  fontSize: "12px",
};

export default function CuttingDirectionChart({
  analysis,
}: {
  analysis: CuttingDirectionAnalysis;
}) {
  const { t } = useLocale();

  if (analysis.cycles.length < 2) {
    return (
      <div className="bg-surface-container rounded-xl p-space-md border border-outline-variant/60 text-xs text-outline">
        {t("dash.charts.dirEmpty")}
      </div>
    );
  }

  const data = analysis.cycles
    .filter((c) => c.cut_pos_mm !== null)
    .map((c) => ({
      cut: c.cut_pos_mm as number,
      a1: c.a1_m,
      a2: c.a2_m,
      cycle: c.cycle_no,
      direction: c.direction,
    }));

  return (
    <div className="bg-surface-container rounded-xl p-space-md border border-outline-variant/60 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="font-headline-sm text-sm font-semibold text-on-surface">
          {t("dash.charts.dirTitle")}
        </h3>
        <span
          className={`font-mono text-[11px] px-2 py-0.5 rounded border ${
            analysis.direction_changed
              ? "text-warning border-warning/50 bg-warning/10"
              : "text-tertiary border-tertiary/40 bg-tertiary/10"
          }`}
        >
          {analysis.direction_changed
            ? t("dash.charts.dirChanges", { count: analysis.changes.length })
            : t("dash.charts.dirOne", { dir: analysis.dominant ?? "—" })}
        </span>
      </div>

      <div className="h-64 w-full" dir="ltr">
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={data}>
            <CartesianGrid strokeDasharray="3 3" stroke="var(--outline-variant)" strokeOpacity={0.5} />
            <XAxis
              dataKey="cut"
              type="number"
              domain={["dataMin", "dataMax"]}
              stroke="var(--outline)"
              fontSize={11}
              label={{ value: t("dash.charts.dirCutPos"), position: "insideBottom", offset: -2, fontSize: 11 }}
            />
            <YAxis yAxisId="a1" stroke="#0ea5e9" fontSize={11} domain={["auto", "auto"]} />
            <YAxis yAxisId="a2" orientation="right" stroke="#f59e0b" fontSize={11} domain={["auto", "auto"]} />
            <Tooltip contentStyle={TOOLTIP_STYLE} />
            <Legend wrapperStyle={{ fontSize: "11px" }} />
            {analysis.changes.map((c) =>
              c.at_cut_mm !== null ? (
                <ReferenceLine
                  key={c.at_cycle}
                  yAxisId="a1"
                  x={c.at_cut_mm}
                  stroke="#ef4444"
                  strokeDasharray="4 3"
                  label={{ value: `${c.from} → ${c.to}`, fontSize: 10, fill: "#ef4444", position: "top" }}
                />
              ) : null
            )}
            <Line yAxisId="a1" type="monotone" dataKey="a1" name="A1 (m)" stroke="#0ea5e9" dot={{ r: 2 }} strokeWidth={2} />
            <Line yAxisId="a2" type="monotone" dataKey="a2" name="A2 (m)" stroke="#f59e0b" dot={{ r: 2 }} strokeWidth={2} />
          </LineChart>
        </ResponsiveContainer>
      </div>

      <div className="flex flex-wrap gap-2 text-[11px] font-mono text-on-surface-variant">
        {analysis.segments.map((s) => (
          <span key={s.first_cycle} className="px-2 py-1 rounded bg-surface-container-low border border-outline-variant/50">
            {t("dash.charts.dirCycles", {
              dir: s.direction,
              first: s.first_cycle,
              last: s.last_cycle,
              start: s.start_cut_mm ?? "—",
              end: s.end_cut_mm ?? "—",
            })}
          </span>
        ))}
      </div>
      <p className="text-[11px] text-outline">
        {t("dash.charts.dirHint")}
      </p>
    </div>
  );
}
