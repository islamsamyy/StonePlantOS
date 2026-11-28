"use client";

import { useState } from "react";
import { ResponsiveContainer, AreaChart, Area, Tooltip } from "recharts";
import type {
  ComparisonPeriodKey,
  PeriodComparisonSummary,
  PeriodMetricDelta,
} from "@/lib/analytics/trends";
import { evaluateKpiTarget, ragBadgeClasses } from "@/lib/analytics/targets";
import { formatMoney, type KpiConfig, type LocalizationConfig } from "@/lib/platform-config";
import { useLocale } from "@/app/components/LocaleProvider";

function MiniSparkline({
  data,
  color,
  id,
}: {
  data: Array<{ label: string; value: number }>;
  color: string;
  id: string;
}) {
  if (data.length < 2) {
    return (
      <div className="h-10 flex items-center text-[10px] font-mono text-outline">
        —
      </div>
    );
  }
  return (
    <div className="h-11 w-full" dir="ltr">
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={data} margin={{ top: 2, right: 2, bottom: 2, left: 2 }}>
          <defs>
            <linearGradient id={`spark-${id}`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="5%" stopColor={color} stopOpacity={0.35} />
              <stop offset="95%" stopColor={color} stopOpacity={0.02} />
            </linearGradient>
          </defs>
          <Tooltip
            contentStyle={{
              backgroundColor: "var(--surface-container-lowest)",
              borderColor: "var(--outline-variant)",
              color: "var(--on-surface)",
              borderRadius: "6px",
              fontSize: "11px",
              padding: "4px 8px",
            }}
            formatter={(val) => [Number(val ?? 0).toFixed(2), ""]}
            labelFormatter={(lbl) => String(lbl)}
          />
          <Area
            type="monotone"
            dataKey="value"
            stroke={color}
            strokeWidth={2}
            fill={`url(#spark-${id})`}
            isAnimationActive={false}
          />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}

export default function SparklineTrendsPanel({
  comparisons,
  kpiConfig,
  loc,
}: {
  comparisons: Record<ComparisonPeriodKey, PeriodComparisonSummary>;
  kpiConfig: KpiConfig;
  loc: LocalizationConfig;
}) {
  const { l } = useLocale();
  const [period, setPeriod] = useState<ComparisonPeriodKey>("mom");
  const active = comparisons[period];

  const cards: Array<{
    key: string;
    label: string;
    metric: PeriodMetricDelta;
    formatValue: (v: number | null) => string;
    direction: "higher" | "lower";
    target?: number;
    targetLabel?: string;
    color: string;
  }> = [
    {
      key: "area",
      label: l("Sawn Output Area", "المساحة المنشورة"),
      metric: active.areaM2,
      formatValue: (v) => (v !== null ? `${v.toFixed(1)} m²` : "—"),
      direction: "higher",
      target:
        period === "mom"
          ? kpiConfig.monthly_area_target_m2
          : period === "wow"
            ? kpiConfig.monthly_area_target_m2 / 4.3
            : undefined,
      targetLabel:
        period === "mom"
          ? `${kpiConfig.monthly_area_target_m2} m²`
          : period === "wow"
            ? `${Math.round(kpiConfig.monthly_area_target_m2 / 4.3)} m²`
            : undefined,
      color: "#0ea5e9",
    },
    {
      key: "rate",
      label: l("Cutting Speed", "سرعة النشر"),
      metric: active.rateM2H,
      formatValue: (v) => (v !== null ? `${v.toFixed(2)} m²/h` : "—"),
      direction: "higher",
      target: kpiConfig.target_rate_m2_h,
      targetLabel: `${kpiConfig.target_rate_m2_h} m²/h`,
      color: "#10b981",
    },
    {
      key: "cost",
      label: l("Full Cost / m²", "التكلفة الكلية / m²"),
      metric: active.costPerM2,
      formatValue: (v) => formatMoney(v, loc),
      direction: "lower",
      target: kpiConfig.max_cost_per_m2,
      targetLabel: formatMoney(kpiConfig.max_cost_per_m2, loc),
      color: "#a855f7",
    },
    {
      key: "kwh",
      label: l("Energy Intensity", "كثافة الطاقة"),
      metric: active.kwhPerM2,
      formatValue: (v) => (v !== null ? `${v.toFixed(2)} kWh/m²` : "—"),
      direction: "lower",
      target: kpiConfig.max_kwh_per_m2,
      targetLabel: `≤ ${kpiConfig.max_kwh_per_m2} kWh/m²`,
      color: "#f59e0b",
    },
    {
      key: "wire",
      label: l("Wire Consumption", "استهلاك السلك"),
      metric: active.wirePerM2,
      formatValue: (v) => (v !== null ? `${v.toFixed(2)} m/m²` : "—"),
      direction: "lower",
      target: kpiConfig.max_wire_per_m2,
      targetLabel: `≤ ${kpiConfig.max_wire_per_m2} m/m²`,
      color: "#06b6d4",
    },
    {
      key: "downtime",
      label: l("Inter-Op Downtime", "توقفات بين العمليات"),
      metric: active.downtimeH,
      formatValue: (v) => (v !== null ? `${v.toFixed(1)} h` : "—"),
      direction: "lower",
      color: "#ef4444",
    },
  ];

  const tabs: Array<{ key: ComparisonPeriodKey; label: string }> = [
    { key: "wow", label: l("Week-on-Week (WoW)", "أسبوعي (WoW)") },
    { key: "mom", label: l("Month-on-Month (MoM)", "شهري (MoM)") },
    { key: "ytd", label: l("Year-to-Date (YTD)", "منذ بداية العام (YTD)") },
  ];

  return (
    <section className="bg-surface-container rounded-xl p-space-md border border-outline-variant/60 space-y-4">
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div>
          <h2 className="font-headline-sm text-headline-sm text-on-surface font-semibold">
            {l(
              "Period Trends, Sparklines & Target Attainment",
              "اتجاهات الفترات الزمنية ومخططات Sparkline وتحقيق الأهداف"
            )}
          </h2>
          <p className="font-mono text-[11px] text-outline">
            {active.currentLabel} ({active.currentOpsCount} {l("ops", "عملية")}) vs{" "}
            {active.previousLabel} ({active.previousOpsCount} {l("ops", "عملية")})
          </p>
        </div>
        <div className="inline-flex rounded-lg bg-surface-container-lowest p-1 border border-outline-variant/60 gap-1">
          {tabs.map((tab) => (
            <button
              key={tab.key}
              type="button"
              onClick={() => setPeriod(tab.key)}
              className={`px-3 py-1 rounded-md text-xs font-semibold transition-colors cursor-pointer ${
                period === tab.key
                  ? "bg-secondary text-on-secondary"
                  : "text-on-surface-variant hover:text-on-surface"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-space-sm">
        {cards.map((card) => {
          const delta = card.metric.deltaPct;
          const isPositiveMove =
            delta === null
              ? null
              : card.direction === "higher"
                ? delta >= 0
                : delta <= 0;
          const evalRes = card.target
            ? evaluateKpiTarget(card.metric.current, card.target, card.direction)
            : null;

          return (
            <div
              key={card.key}
              className="p-3.5 rounded-lg bg-surface-container-lowest border border-outline-variant/50 flex flex-col justify-between gap-2"
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <span className="text-[10px] font-semibold uppercase tracking-wider text-outline block">
                    {card.label}
                  </span>
                  <div className="font-mono text-xl font-bold text-on-surface mt-0.5" dir="ltr">
                    {card.formatValue(card.metric.current)}
                  </div>
                </div>
                <div className="flex flex-col items-end gap-1">
                  {delta !== null ? (
                    <span
                      className={`inline-flex items-center gap-0.5 px-2 py-0.5 rounded-full text-[11px] font-mono font-bold ${
                        isPositiveMove
                          ? "bg-tertiary/15 text-tertiary"
                          : "bg-error/15 text-error"
                      }`}
                      dir="ltr"
                    >
                      {delta >= 0 ? "▲" : "▼"} {Math.abs(delta).toFixed(1)}%
                    </span>
                  ) : (
                    <span className="text-[10px] font-mono text-outline">
                      {l("No prior", "لا توجد فترة سابقة")}
                    </span>
                  )}
                  {evalRes && evalRes.status !== "neutral" && (
                    <span
                      className={`px-1.5 py-0.5 rounded text-[10px] font-semibold ${ragBadgeClasses(
                        evalRes.status
                      )}`}
                    >
                      {l(evalRes.labelEn, evalRes.labelAr)}
                    </span>
                  )}
                </div>
              </div>

              <MiniSparkline
                data={card.metric.sparkline}
                color={card.color}
                id={`${period}-${card.key}`}
              />

              <div className="flex items-center justify-between text-[10px] font-mono text-outline pt-1 border-t border-outline-variant/30">
                <span>
                  {l("Prev:", "السابق:")} {card.formatValue(card.metric.previous)}
                </span>
                {card.targetLabel && (
                  <span>
                    {l("Target:", "الهدف:")} {card.targetLabel}
                  </span>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}
