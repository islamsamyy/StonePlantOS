"use client";

import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  Legend,
  AreaChart,
  Area,
} from "recharts";
import { useLocale } from "@/app/components/LocaleProvider";

const TOOLTIP_STYLE = {
  backgroundColor: "var(--surface-container-lowest)",
  borderColor: "var(--outline-variant)",
  color: "var(--on-surface)",
  borderRadius: "8px",
  fontSize: "12px",
};

export function WireEfficiencyChart({
  data,
}: {
  data: Array<{ serial: string; area_m2: number; line_per_m2: number }>;
}) {
  const { t } = useLocale();
  if (data.length === 0) return null;
  return (
    <div className="bg-surface-container rounded-xl p-space-md border border-outline-variant/60 space-y-2">
      <div className="flex items-center justify-between">
        <h3 className="font-headline-sm text-sm font-semibold text-on-surface">
          {t("dash.charts.wireTitle")}
        </h3>
        <span className="font-mono text-[10px] text-outline uppercase">
          {t("dash.charts.wireTop", { count: data.length })}
        </span>
      </div>
      <div className="h-64 w-full" dir="ltr">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={data}>
            <CartesianGrid strokeDasharray="3 3" stroke="var(--outline-variant)" strokeOpacity={0.5} />
            <XAxis dataKey="serial" stroke="var(--outline)" fontSize={11} />
            <YAxis yAxisId="left" stroke="var(--secondary)" fontSize={11} />
            <YAxis yAxisId="right" orientation="right" stroke="var(--tertiary)" fontSize={11} />
            <Tooltip contentStyle={TOOLTIP_STYLE} />
            <Legend wrapperStyle={{ fontSize: "11px" }} />
            <Bar yAxisId="left" dataKey="area_m2" name={t("dash.charts.areaCut")} fill="#0ea5e9" radius={[4, 4, 0, 0]} />
            <Bar yAxisId="right" dataKey="line_per_m2" name={t("dash.charts.wireM2")} fill="#10b981" radius={[4, 4, 0, 0]} />
          </BarChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}

export function StoneSpeedChart({
  data,
}: {
  data: Array<{ stone: string; speed_m2_h: number; line_per_m2: number }>;
}) {
  const { t } = useLocale();
  if (data.length === 0) return null;
  return (
    <div className="bg-surface-container rounded-xl p-space-md border border-outline-variant/60 space-y-2">
      <div className="flex items-center justify-between">
        <h3 className="font-headline-sm text-sm font-semibold text-on-surface">
          {t("dash.charts.stoneTitle")}
        </h3>
        <span className="font-mono text-[10px] text-outline uppercase">
          {t("dash.charts.stoneProRata")}
        </span>
      </div>
      <div className="h-64 w-full" dir="ltr">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={data}>
            <CartesianGrid strokeDasharray="3 3" stroke="var(--outline-variant)" strokeOpacity={0.5} />
            <XAxis dataKey="stone" stroke="var(--outline)" fontSize={11} />
            <YAxis yAxisId="left" stroke="var(--secondary)" fontSize={11} />
            <YAxis yAxisId="right" orientation="right" stroke="var(--warning)" fontSize={11} />
            <Tooltip contentStyle={TOOLTIP_STYLE} />
            <Legend wrapperStyle={{ fontSize: "11px" }} />
            <Bar yAxisId="left" dataKey="speed_m2_h" name={t("dash.charts.speedM2h")} fill="#0ea5e9" radius={[4, 4, 0, 0]} />
            <Bar yAxisId="right" dataKey="line_per_m2" name={t("dash.charts.wireM2")} fill="#f59e0b" radius={[4, 4, 0, 0]} />
          </BarChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}

export function EnergyTrendChart({
  data,
}: {
  data: Array<{ date: string; power_kwh: number; area_m2: number }>;
}) {
  const { t } = useLocale();
  if (data.length === 0) return null;
  return (
    <div className="bg-surface-container rounded-xl p-space-md border border-outline-variant/60 space-y-2">
      <div className="flex items-center justify-between">
        <h3 className="font-headline-sm text-sm font-semibold text-on-surface">
          {t("dash.charts.energyTitle")}
        </h3>
        <span className="font-mono text-[10px] text-outline uppercase">
          {t("dash.charts.daysCount", { count: data.length })}
        </span>
      </div>
      <div className="h-64 w-full" dir="ltr">
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart data={data}>
            <CartesianGrid strokeDasharray="3 3" stroke="var(--outline-variant)" strokeOpacity={0.5} />
            <XAxis dataKey="date" stroke="var(--outline)" fontSize={11} />
            <YAxis stroke="var(--outline)" fontSize={11} />
            <Tooltip contentStyle={TOOLTIP_STYLE} />
            <Legend wrapperStyle={{ fontSize: "11px" }} />
            <Area type="monotone" dataKey="power_kwh" name={t("dash.charts.powerKwh")} stroke="#f59e0b" fill="#f59e0b" fillOpacity={0.18} />
            <Area type="monotone" dataKey="area_m2" name={t("dash.charts.areaM2")} stroke="#0ea5e9" fill="#0ea5e9" fillOpacity={0.18} />
          </AreaChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}

export function StepComparisonChart({
  data,
}: {
  data: Array<{ step: string; calc_avg: number; recorded_avg: number }>;
}) {
  const { t } = useLocale();
  if (data.length === 0) return null;
  return (
    <div className="bg-surface-container rounded-xl p-space-md border border-outline-variant/60 space-y-2">
      <div className="flex items-center justify-between">
        <h3 className="font-headline-sm text-sm font-semibold text-on-surface">
          {t("dash.charts.stepTitle")}
        </h3>
        <span className="font-mono text-[10px] text-outline uppercase">
          {t("dash.charts.stepsCount", { count: data.length })}
        </span>
      </div>
      <div className="h-56 w-full" dir="ltr">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={data}>
            <CartesianGrid strokeDasharray="3 3" stroke="var(--outline-variant)" strokeOpacity={0.5} />
            <XAxis dataKey="step" stroke="var(--outline)" fontSize={11} />
            <YAxis stroke="var(--outline)" fontSize={11} />
            <Tooltip contentStyle={TOOLTIP_STYLE} />
            <Legend wrapperStyle={{ fontSize: "11px" }} />
            <Bar dataKey="calc_avg" name={t("dash.charts.calculated")} fill="#0ea5e9" radius={[3, 3, 0, 0]} />
            <Bar dataKey="recorded_avg" name={t("dash.charts.recorded")} fill="#10b981" radius={[3, 3, 0, 0]} />
          </BarChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}

export function RecipeAdherenceChart({
  data,
}: {
  data: Array<{
    step: string;
    planned_feed_vel: number;
    actual_feed_vel: number;
    planned_time_min: number;
    actual_active_min: number;
    actual_stop_min: number;
  }>;
}) {
  const { t } = useLocale();
  if (data.length === 0) return null;
  return (
    <div className="bg-surface-container rounded-xl p-space-md border border-outline-variant/60 space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="font-headline-sm text-sm font-semibold text-on-surface">
            {t("dash.charts.adherenceTitle")}
          </h3>
          <span className="text-[11px] text-outline">
            {t("dash.charts.adherenceSub")}
          </span>
        </div>
        <span className="font-mono text-[10px] text-secondary uppercase">
          {t("dash.charts.activeSteps", { count: data.length })}
        </span>
      </div>
      <div className="h-60 w-full" dir="ltr">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={data}>
            <CartesianGrid
              strokeDasharray="3 3"
              stroke="var(--outline-variant)"
              strokeOpacity={0.5}
            />
            <XAxis dataKey="step" stroke="var(--outline)" fontSize={11} />
            <YAxis
              yAxisId="vel"
              stroke="var(--secondary)"
              fontSize={11}
              label={{
                value: "mm/min",
                angle: -90,
                position: "insideLeft",
                fill: "var(--outline)",
                fontSize: 10,
              }}
            />
            <YAxis
              yAxisId="time"
              orientation="right"
              stroke="var(--tertiary)"
              fontSize={11}
              label={{
                value: "min",
                angle: 90,
                position: "insideRight",
                fill: "var(--outline)",
                fontSize: 10,
              }}
            />
            <Tooltip contentStyle={TOOLTIP_STYLE} />
            <Legend wrapperStyle={{ fontSize: "11px" }} />
            <Bar
              yAxisId="vel"
              dataKey="planned_feed_vel"
              name={t("dash.charts.plannedFeedVel")}
              fill="#0ea5e9"
              radius={[3, 3, 0, 0]}
            />
            <Bar
              yAxisId="vel"
              dataKey="actual_feed_vel"
              name={t("dash.charts.actualFeedVel")}
              fill="#10b981"
              radius={[3, 3, 0, 0]}
            />
            <Bar
              yAxisId="time"
              dataKey="planned_time_min"
              name={t("dash.charts.plannedTime")}
              fill="#6366f1"
              radius={[3, 3, 0, 0]}
            />
            <Bar
              yAxisId="time"
              dataKey="actual_active_min"
              name={t("dash.charts.actualActiveTime")}
              fill="#14b8a6"
              radius={[3, 3, 0, 0]}
            />
            <Bar
              yAxisId="time"
              dataKey="actual_stop_min"
              name={t("dash.charts.inStepStopTime")}
              fill="#f59e0b"
              radius={[3, 3, 0, 0]}
            />
          </BarChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}
