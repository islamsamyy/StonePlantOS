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
  if (data.length === 0) return null;
  return (
    <div className="bg-surface-container rounded-xl p-space-md border border-outline-variant/60 space-y-2">
      <div className="flex items-center justify-between">
        <h3 className="font-headline-sm text-sm font-semibold text-on-surface">
          Wire Yield (m²) vs Consumption (m/m²)
        </h3>
        <span className="font-mono text-[10px] text-outline uppercase">
          Top {data.length} Active Wires
        </span>
      </div>
      <div className="h-64 w-full">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={data}>
            <CartesianGrid strokeDasharray="3 3" stroke="var(--outline-variant)" strokeOpacity={0.5} />
            <XAxis dataKey="serial" stroke="var(--outline)" fontSize={11} />
            <YAxis yAxisId="left" stroke="var(--secondary)" fontSize={11} />
            <YAxis yAxisId="right" orientation="right" stroke="var(--tertiary)" fontSize={11} />
            <Tooltip contentStyle={TOOLTIP_STYLE} />
            <Legend wrapperStyle={{ fontSize: "11px" }} />
            <Bar yAxisId="left" dataKey="area_m2" name="Area Cut (m²)" fill="#0ea5e9" radius={[4, 4, 0, 0]} />
            <Bar yAxisId="right" dataKey="line_per_m2" name="Wire (m/m²)" fill="#10b981" radius={[4, 4, 0, 0]} />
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
  if (data.length === 0) return null;
  return (
    <div className="bg-surface-container rounded-xl p-space-md border border-outline-variant/60 space-y-2">
      <div className="flex items-center justify-between">
        <h3 className="font-headline-sm text-sm font-semibold text-on-surface">
          Stone Cutting Speed (m²/h) vs Wire Consumption (m/m²)
        </h3>
        <span className="font-mono text-[10px] text-outline uppercase">
          Pro-Rata by Area Share
        </span>
      </div>
      <div className="h-64 w-full">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={data}>
            <CartesianGrid strokeDasharray="3 3" stroke="var(--outline-variant)" strokeOpacity={0.5} />
            <XAxis dataKey="stone" stroke="var(--outline)" fontSize={11} />
            <YAxis yAxisId="left" stroke="var(--secondary)" fontSize={11} />
            <YAxis yAxisId="right" orientation="right" stroke="var(--warning)" fontSize={11} />
            <Tooltip contentStyle={TOOLTIP_STYLE} />
            <Legend wrapperStyle={{ fontSize: "11px" }} />
            <Bar yAxisId="left" dataKey="speed_m2_h" name="Speed (m²/h)" fill="#0ea5e9" radius={[4, 4, 0, 0]} />
            <Bar yAxisId="right" dataKey="line_per_m2" name="Wire (m/m²)" fill="#f59e0b" radius={[4, 4, 0, 0]} />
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
  if (data.length === 0) return null;
  return (
    <div className="bg-surface-container rounded-xl p-space-md border border-outline-variant/60 space-y-2">
      <div className="flex items-center justify-between">
        <h3 className="font-headline-sm text-sm font-semibold text-on-surface">
          Daily Energy Consumption (kWh) vs Production (m²)
        </h3>
        <span className="font-mono text-[10px] text-outline uppercase">
          {data.length} Days
        </span>
      </div>
      <div className="h-64 w-full">
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart data={data}>
            <CartesianGrid strokeDasharray="3 3" stroke="var(--outline-variant)" strokeOpacity={0.5} />
            <XAxis dataKey="date" stroke="var(--outline)" fontSize={11} />
            <YAxis stroke="var(--outline)" fontSize={11} />
            <Tooltip contentStyle={TOOLTIP_STYLE} />
            <Legend wrapperStyle={{ fontSize: "11px" }} />
            <Area type="monotone" dataKey="power_kwh" name="Power (kWh)" stroke="#f59e0b" fill="#f59e0b" fillOpacity={0.18} />
            <Area type="monotone" dataKey="area_m2" name="Area (m²)" stroke="#0ea5e9" fill="#0ea5e9" fillOpacity={0.18} />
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
  if (data.length === 0) return null;
  return (
    <div className="bg-surface-container rounded-xl p-space-md border border-outline-variant/60 space-y-2">
      <div className="flex items-center justify-between">
        <h3 className="font-headline-sm text-sm font-semibold text-on-surface">
          Step-by-Step Wire Consumption: Calculated vs Recorded (m/m²)
        </h3>
        <span className="font-mono text-[10px] text-outline uppercase">
          {data.length} Steps
        </span>
      </div>
      <div className="h-56 w-full">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={data}>
            <CartesianGrid strokeDasharray="3 3" stroke="var(--outline-variant)" strokeOpacity={0.5} />
            <XAxis dataKey="step" stroke="var(--outline)" fontSize={11} />
            <YAxis stroke="var(--outline)" fontSize={11} />
            <Tooltip contentStyle={TOOLTIP_STYLE} />
            <Legend wrapperStyle={{ fontSize: "11px" }} />
            <Bar dataKey="calc_avg" name="Calculated (m/m²)" fill="#0ea5e9" radius={[3, 3, 0, 0]} />
            <Bar dataKey="recorded_avg" name="Recorded (m/m²)" fill="#10b981" radius={[3, 3, 0, 0]} />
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
  if (data.length === 0) return null;
  return (
    <div className="bg-surface-container rounded-xl p-space-md border border-outline-variant/60 space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="font-headline-sm text-sm font-semibold text-on-surface">
            Planned vs. Actual Feed Velocity (mm/min) &amp; Step Duration (min)
          </h3>
          <span className="font-mono text-[10px] text-outline">
            مقارنة سرعة التغذية وزمن كل خطوة بين الـ Planned Recipe والـ Telemetry الفعلي
          </span>
        </div>
        <span className="font-mono text-[10px] text-secondary uppercase">
          {data.length} Active Steps
        </span>
      </div>
      <div className="h-60 w-full">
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
              name="Planned Feed Vel (mm/min)"
              fill="#0ea5e9"
              radius={[3, 3, 0, 0]}
            />
            <Bar
              yAxisId="vel"
              dataKey="actual_feed_vel"
              name="Actual Feed Vel (mm/min)"
              fill="#10b981"
              radius={[3, 3, 0, 0]}
            />
            <Bar
              yAxisId="time"
              dataKey="planned_time_min"
              name="Planned Time (min)"
              fill="#6366f1"
              radius={[3, 3, 0, 0]}
            />
            <Bar
              yAxisId="time"
              dataKey="actual_active_min"
              name="Actual Active Time (min)"
              fill="#14b8a6"
              radius={[3, 3, 0, 0]}
            />
            <Bar
              yAxisId="time"
              dataKey="actual_stop_min"
              name="In-Step Stop Time (min)"
              fill="#f59e0b"
              radius={[3, 3, 0, 0]}
            />
          </BarChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}
