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
            <CartesianGrid strokeDasharray="3 3" stroke="#2c3340" />
            <XAxis dataKey="serial" stroke="#94a3b8" fontSize={11} />
            <YAxis yAxisId="left" stroke="#38bdf8" fontSize={11} />
            <YAxis yAxisId="right" orientation="right" stroke="#34d399" fontSize={11} />
            <Tooltip
              contentStyle={{
                backgroundColor: "#0f172a",
                borderColor: "#334155",
                fontSize: "12px",
              }}
            />
            <Legend wrapperStyle={{ fontSize: "11px" }} />
            <Bar yAxisId="left" dataKey="area_m2" name="Area Cut (m²)" fill="#38bdf8" radius={[4, 4, 0, 0]} />
            <Bar yAxisId="right" dataKey="line_per_m2" name="Wire (m/m²)" fill="#34d399" radius={[4, 4, 0, 0]} />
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
            <CartesianGrid strokeDasharray="3 3" stroke="#2c3340" />
            <XAxis dataKey="stone" stroke="#94a3b8" fontSize={11} />
            <YAxis yAxisId="left" stroke="#38bdf8" fontSize={11} />
            <YAxis yAxisId="right" orientation="right" stroke="#f59e0b" fontSize={11} />
            <Tooltip
              contentStyle={{
                backgroundColor: "#0f172a",
                borderColor: "#334155",
                fontSize: "12px",
              }}
            />
            <Legend wrapperStyle={{ fontSize: "11px" }} />
            <Bar yAxisId="left" dataKey="speed_m2_h" name="Speed (m²/h)" fill="#38bdf8" radius={[4, 4, 0, 0]} />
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
            <CartesianGrid strokeDasharray="3 3" stroke="#2c3340" />
            <XAxis dataKey="date" stroke="#94a3b8" fontSize={11} />
            <YAxis stroke="#94a3b8" fontSize={11} />
            <Tooltip
              contentStyle={{
                backgroundColor: "#0f172a",
                borderColor: "#334155",
                fontSize: "12px",
              }}
            />
            <Legend wrapperStyle={{ fontSize: "11px" }} />
            <Area type="monotone" dataKey="power_kwh" name="Power (kWh)" stroke="#f59e0b" fill="#f59e0b" fillOpacity={0.18} />
            <Area type="monotone" dataKey="area_m2" name="Area (m²)" stroke="#38bdf8" fill="#38bdf8" fillOpacity={0.18} />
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
            <CartesianGrid strokeDasharray="3 3" stroke="#2c3340" />
            <XAxis dataKey="step" stroke="#94a3b8" fontSize={11} />
            <YAxis stroke="#94a3b8" fontSize={11} />
            <Tooltip
              contentStyle={{
                backgroundColor: "#0f172a",
                borderColor: "#334155",
                fontSize: "12px",
              }}
            />
            <Legend wrapperStyle={{ fontSize: "11px" }} />
            <Bar dataKey="calc_avg" name="Calculated (m/m²)" fill="#38bdf8" radius={[3, 3, 0, 0]} />
            <Bar dataKey="recorded_avg" name="Recorded (m/m²)" fill="#34d399" radius={[3, 3, 0, 0]} />
          </BarChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}
