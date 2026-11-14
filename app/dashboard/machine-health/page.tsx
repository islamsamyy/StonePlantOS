import Link from "next/link";
import { getCurrentProfile } from "@/lib/auth";
import { createUserServerClient } from "@/lib/supabase/server";
import { fmt, fmtDate, type MachineHealthKpiRow } from "@/lib/kpi";
import {
  updateAlertRuleAction,
  createAlertWorkOrderAction,
} from "./actions";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Machine Health & Predictive Maintenance | WireCut OS",
  description:
    "Motor torque Main 1-4, bearing temperatures, tension deviation, dancer amplitude, and configurable alert rules",
};

export default async function MachineHealthPage() {
  const [profile, supabase] = await Promise.all([
    getCurrentProfile(),
    createUserServerClient(),
  ]);

  const canManage =
    profile?.role === "admin" || profile?.role === "supervisor";

  const [healthRes, rulesRes, telemetryRes, workOrdersRes] = await Promise.all([
    supabase
      .from("machine_health_kpis")
      .select("*")
      .order("operation_id", { ascending: false }),
    supabase
      .from("machine_alert_rules")
      .select("*")
      .order("id", { ascending: true }),
    supabase
      .from("telemetry")
      .select("operation_id, ts, channels")
      .order("ts", { ascending: false })
      .limit(30),
    supabase
      .from("work_orders")
      .select("*")
      .order("created_at", { ascending: false })
      .limit(10),
  ]);

  const healthRows = (healthRes.data ?? []) as MachineHealthKpiRow[];
  const latestHealth = healthRows[0] ?? null;
  const rules = rulesRes.data ?? [];
  const telemetryBuckets = telemetryRes.data ?? [];
  const recentWorkOrders = workOrdersRes.data ?? [];

  const getMetricValueForRule = (
    metricKey: string,
    h: MachineHealthKpiRow | null
  ): number | null => {
    if (!h) return null;
    if (metricKey.includes("temp")) return h.max_bearing_temp_c;
    if (metricKey.includes("torque")) {
      return Math.max(
        h.mean_main1_torque ?? 0,
        h.mean_main2_torque ?? 0,
        h.mean_main3_torque ?? 0,
        h.mean_main4_torque ?? 0
      );
    }
    if (metricKey.includes("tension")) {
      return Math.max(
        h.tension_a1_deviation_n ?? 0,
        h.tension_a2_deviation_n ?? 0
      );
    }
    if (metricKey.includes("dancer")) {
      return Math.max(h.dancer_a1_amplitude ?? 0, h.dancer_a2_amplitude ?? 0);
    }
    return h.max_motor_temp_c ?? h.max_bearing_temp_c;
  };

  return (
    <main className="relative bg-surface min-h-[calc(100vh-3.5rem)]">
      <div className="p-space-lg space-y-space-lg max-w-[1720px] mx-auto w-full text-on-surface">
        {/* Header Banner */}
        <div className="bg-surface-container-low rounded-xl p-space-md flex flex-wrap items-center justify-between gap-space-md border border-outline-variant/60">
          <div className="flex items-center gap-space-md min-w-0">
            <div className="w-10 h-10 rounded-lg bg-surface-container-highest flex items-center justify-center shrink-0 text-secondary">
              <span className="material-symbols-outlined text-[24px]">
                monitor_heart
              </span>
            </div>
            <div>
              <div className="flex items-center gap-space-sm flex-wrap">
                <h1 className="font-headline-md text-headline-md text-on-surface tracking-tight font-semibold">
                  Machine Health &amp; Telemetry Diagnostics
                </h1>
                <span className="px-2 py-0.5 rounded-full bg-tertiary/15 text-tertiary font-label-sm text-[10px] tracking-wider uppercase font-bold flex items-center gap-1.5">
                  <span className="w-1.5 h-1.5 rounded-full bg-tertiary animate-pulse" />
                  {healthRows.length} TELEMETRY-ENABLED OPERATION
                  {healthRows.length === 1 ? "" : "S"}
                </span>
              </div>
              <p className="font-body-sm text-body-sm text-outline mt-0.5">
                Live calculations from <code className="font-mono">machine_health_kpis</code> SQL view: Main 1–4 motor torque, bearing temperatures, tension deviation, and dancer amplitude.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-space-sm">
            <Link
              href="/dashboard/maintenance"
              className="px-space-sm py-1.5 rounded bg-secondary text-on-secondary font-label-sm text-label-sm uppercase font-semibold flex items-center gap-1.5 hover:bg-secondary-fixed transition-colors"
            >
              <span className="material-symbols-outlined text-[16px]">
                build
              </span>
              Work Orders ({recentWorkOrders.length})
            </Link>
          </div>
        </div>

        {/* Top-Level Telemetry KPIs */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-space-sm font-mono">
          {/* KPI 1: Max Bearing Temp */}
          <div className="bg-surface-container p-space-md rounded-lg flex flex-col justify-between border border-outline-variant/40">
            <div className="flex items-center justify-between mb-1">
              <span className="font-label-sm text-label-sm uppercase text-outline">
                Max Bearing Temperature
              </span>
              <span className="material-symbols-outlined text-secondary text-[18px]">
                thermostat
              </span>
            </div>
            <div className="flex items-baseline gap-2 my-1">
              <span className="font-data-display text-data-display text-tertiary font-bold tabular-nums">
                {fmt(latestHealth?.max_bearing_temp_c, 1)}
              </span>
              <span className="font-label-md text-label-md text-on-surface-variant">
                °C
              </span>
            </div>
            <div className="text-[11px] text-outline flex justify-between pt-1 border-t border-outline-variant/20">
              <span>Max Motor Temp</span>
              <span className="text-on-surface font-semibold">
                {fmt(latestHealth?.max_motor_temp_c, 1, "°C")}
              </span>
            </div>
          </div>

          {/* KPI 2: Mean Main Motor Torque */}
          <div className="bg-surface-container p-space-md rounded-lg flex flex-col justify-between border border-outline-variant/40">
            <div className="flex items-center justify-between mb-1">
              <span className="font-label-sm text-label-sm uppercase text-outline">
                Mean Torque (Main 1–4)
              </span>
              <span className="material-symbols-outlined text-primary text-[18px]">
                speed
              </span>
            </div>
            <div className="flex items-baseline gap-2 my-1">
              <span className="font-data-display text-data-display text-on-surface font-bold tabular-nums">
                {fmt(latestHealth?.mean_main1_torque, 2)}
              </span>
              <span className="font-label-md text-label-md text-on-surface-variant">
                % (M1)
              </span>
            </div>
            <div className="text-[11px] text-outline flex justify-between pt-1 border-t border-outline-variant/20">
              <span>M2 / M3 / M4 Mean</span>
              <span className="text-on-surface font-semibold">
                {fmt(latestHealth?.mean_main2_torque, 2)}% /{" "}
                {fmt(latestHealth?.mean_main3_torque, 2)}% /{" "}
                {fmt(latestHealth?.mean_main4_torque, 2)}%
              </span>
            </div>
          </div>

          {/* KPI 3: Tension Deviation */}
          <div className="bg-surface-container p-space-md rounded-lg flex flex-col justify-between border border-outline-variant/40">
            <div className="flex items-center justify-between mb-1">
              <span className="font-label-sm text-label-sm uppercase text-outline">
                Tension Deviation (A1 / A2)
              </span>
              <span className="material-symbols-outlined text-tertiary text-[18px]">
                compress
              </span>
            </div>
            <div className="flex items-baseline gap-2 my-1">
              <span className="font-data-display text-data-display text-secondary font-bold tabular-nums">
                {fmt(latestHealth?.tension_a1_deviation_n, 2)}
              </span>
              <span className="font-label-md text-label-md text-on-surface-variant">
                N (A1)
              </span>
            </div>
            <div className="text-[11px] text-outline flex justify-between pt-1 border-t border-outline-variant/20">
              <span>A2 Deviation</span>
              <span className="text-on-surface font-semibold">
                {fmt(latestHealth?.tension_a2_deviation_n, 2, "N")}
              </span>
            </div>
          </div>

          {/* KPI 4: Dancer Amplitude */}
          <div className="bg-surface-container p-space-md rounded-lg flex flex-col justify-between border border-outline-variant/40">
            <div className="flex items-center justify-between mb-1">
              <span className="font-label-sm text-label-sm uppercase text-outline">
                Dancer A1 / A2 Amplitude
              </span>
              <span className="material-symbols-outlined text-warning text-[18px]">
                graphic_eq
              </span>
            </div>
            <div className="flex items-baseline gap-2 my-1">
              <span className="font-data-display text-data-display text-on-surface font-bold tabular-nums">
                {fmt(latestHealth?.dancer_a1_amplitude, 2)} /{" "}
                {fmt(latestHealth?.dancer_a2_amplitude, 2)}
              </span>
            </div>
            <div className="text-[11px] text-outline flex justify-between pt-1 border-t border-outline-variant/20">
              <span>Telemetry Buckets</span>
              <span className="text-on-surface font-semibold">
                {latestHealth?.telemetry_buckets ?? 0} buckets (60s)
              </span>
            </div>
          </div>
        </div>

        {/* Alert Rules Table & Quick Work Order Creation */}
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-space-md">
          {/* Alert Rules (8 cols) */}
          <div className="xl:col-span-8 bg-surface-container rounded-xl p-space-md border border-outline-variant/60 space-y-space-md">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="font-headline-sm text-headline-sm text-on-surface font-semibold">
                  Configurable Telemetry Alert Rules (machine_alert_rules)
                </h2>
                <p className="text-[11px] font-mono text-outline">
                  Evaluated against latest <code className="text-secondary">machine_health_kpis</code> operation (#
                  {latestHealth?.operation_id ?? "—"})
                </p>
              </div>
            </div>

            <div className="overflow-x-auto rounded-lg bg-surface-container-lowest">
              <table className="w-full text-left border-collapse text-body-sm">
                <thead>
                  <tr className="bg-surface-container-low text-outline font-label-sm text-[11px] uppercase tracking-wider h-9">
                    <th className="px-3 py-2">Metric / Sensor</th>
                    <th className="px-3 py-2 text-right">Current Value</th>
                    <th className="px-3 py-2 text-right">Warn Threshold</th>
                    <th className="px-3 py-2 text-right">Crit Threshold</th>
                    <th className="px-3 py-2 text-center">State</th>
                    {canManage && <th className="px-3 py-2 text-right">Update</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-surface-container-high/40 font-mono text-[12px]">
                  {rules.map((rule) => {
                    const currentVal = getMetricValueForRule(
                      rule.metric_key,
                      latestHealth
                    );
                    const isCrit =
                      rule.enabled &&
                      currentVal !== null &&
                      currentVal >= rule.crit_threshold;
                    const isWarn =
                      rule.enabled &&
                      !isCrit &&
                      currentVal !== null &&
                      currentVal >= rule.warn_threshold;

                    return (
                      <tr
                        key={rule.id}
                        className="hover:bg-surface-container-high/40 transition-colors"
                      >
                        <td className="px-3 py-2.5">
                          <div className="text-on-surface font-sans font-semibold">
                            {rule.label}
                          </div>
                          <div className="text-[10px] text-outline">
                            {rule.metric_key} ({rule.unit})
                          </div>
                        </td>
                        <td className="px-3 py-2.5 text-right font-bold text-secondary">
                          {fmt(currentVal, 2, rule.unit)}
                        </td>
                        <td className="px-3 py-2.5 text-right text-warning">
                          {fmt(rule.warn_threshold, 1, rule.unit)}
                        </td>
                        <td className="px-3 py-2.5 text-right text-error">
                          {fmt(rule.crit_threshold, 1, rule.unit)}
                        </td>
                        <td className="px-3 py-2.5 text-center">
                          <span
                            className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                              !rule.enabled
                                ? "text-outline bg-surface-container-high"
                                : isCrit
                                ? "text-error bg-error/15 border border-error/30"
                                : isWarn
                                ? "text-warning bg-warning/15 border border-warning/30"
                                : "text-tertiary bg-tertiary/10 border border-tertiary/30"
                            }`}
                          >
                            {!rule.enabled
                              ? "DISABLED"
                              : isCrit
                              ? "CRITICAL"
                              : isWarn
                              ? "WARNING"
                              : "NOMINAL"}
                          </span>
                        </td>
                        {canManage && (
                          <td className="px-3 py-2.5 text-right">
                            <form
                              action={updateAlertRuleAction}
                              className="inline-flex items-center gap-1"
                            >
                              <input
                                type="hidden"
                                name="ruleId"
                                value={rule.id}
                              />
                              <input
                                type="number"
                                step="0.1"
                                name="warnThreshold"
                                defaultValue={rule.warn_threshold}
                                className="w-16 bg-surface-container border border-outline-variant rounded px-1.5 py-0.5 text-[11px] text-right"
                                title="Warning Threshold"
                              />
                              <input
                                type="number"
                                step="0.1"
                                name="critThreshold"
                                defaultValue={rule.crit_threshold}
                                className="w-16 bg-surface-container border border-outline-variant rounded px-1.5 py-0.5 text-[11px] text-right"
                                title="Critical Threshold"
                              />
                              <input
                                type="hidden"
                                name="enabled"
                                value="true"
                              />
                              <button
                                type="submit"
                                className="px-2 py-0.5 rounded bg-secondary text-on-secondary text-[10px] font-bold uppercase"
                              >
                                Save
                              </button>
                            </form>
                          </td>
                        )}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          {/* Create Work Order from Machine Health Alert (4 cols) */}
          <div className="xl:col-span-4 bg-surface-container rounded-xl p-space-md border border-outline-variant/60 space-y-3">
            <div>
              <h2 className="font-headline-sm text-headline-sm text-on-surface font-semibold">
                Dispatch Maintenance Work Order
              </h2>
              <p className="text-[11px] font-mono text-outline">
                Create a work order linked to a telemetry alert or operation
              </p>
            </div>

            {canManage ? (
              <form
                action={createAlertWorkOrderAction}
                className="space-y-2.5 font-mono text-xs"
              >
                <div>
                  <label className="text-[10px] uppercase text-outline block mb-1">
                    Machine Unit Code
                  </label>
                  <input
                    type="text"
                    name="machineCode"
                    defaultValue="SAW-01"
                    required
                    className="w-full bg-surface-container-lowest border border-outline-variant rounded px-2.5 py-1.5 text-on-surface"
                  />
                </div>
                <div>
                  <label className="text-[10px] uppercase text-outline block mb-1">
                    Work Order Title
                  </label>
                  <input
                    type="text"
                    name="title"
                    required
                    placeholder="e.g. Inspect Sub-1 Bearing & Tensioner"
                    className="w-full bg-surface-container-lowest border border-outline-variant rounded px-2.5 py-1.5 text-on-surface"
                  />
                </div>
                <div>
                  <label className="text-[10px] uppercase text-outline block mb-1">
                    Priority
                  </label>
                  <select
                    name="priority"
                    defaultValue="high"
                    className="w-full bg-surface-container-lowest border border-outline-variant rounded px-2.5 py-1.5 text-on-surface"
                  >
                    <option value="low">Low</option>
                    <option value="normal">Normal</option>
                    <option value="high">High</option>
                    <option value="critical">Critical</option>
                  </select>
                </div>
                <input
                  type="hidden"
                  name="operationId"
                  value={latestHealth?.operation_id ?? ""}
                />
                <div>
                  <label className="text-[10px] uppercase text-outline block mb-1">
                    Technician Notes
                  </label>
                  <textarea
                    name="description"
                    rows={2}
                    placeholder="Diagnostic context from telemetry..."
                    className="w-full bg-surface-container-lowest border border-outline-variant rounded px-2.5 py-1.5 text-on-surface"
                  />
                </div>
                <button
                  type="submit"
                  className="w-full py-2 rounded bg-secondary text-on-secondary font-bold uppercase hover:bg-secondary-fixed transition-colors"
                >
                  Create Work Order
                </button>
              </form>
            ) : (
              <div className="p-4 rounded bg-surface-container-lowest text-outline text-xs font-mono">
                Supervisor or Admin role required to modify thresholds or dispatch work orders.
              </div>
            )}
          </div>
        </div>

        {/* Raw Downsampled Telemetry Table */}
        <div className="bg-surface-container rounded-xl p-space-md border border-outline-variant/60 space-y-space-md">
          <div className="flex items-center justify-between flex-wrap gap-2">
            <h2 className="font-headline-sm text-headline-sm text-on-surface font-semibold">
              60-Second Downsampled Telemetry Stream (telemetry table)
            </h2>
            <span className="font-mono text-[11px] text-outline">
              Showing {telemetryBuckets.length} buckets
            </span>
          </div>

          <div className="overflow-x-auto rounded-lg bg-surface-container-lowest">
            <table className="w-full text-left border-collapse text-body-sm">
              <thead>
                <tr className="bg-surface-container-low text-outline font-label-sm text-[11px] uppercase tracking-wider h-9">
                  <th className="px-3 py-2">Timestamp (UTC)</th>
                  <th className="px-3 py-2">Op #</th>
                  <th className="px-3 py-2 text-right">Z-Pos (mm)</th>
                  <th className="px-3 py-2 text-right">Downfeed (mm/min)</th>
                  <th className="px-3 py-2 text-right">Main 1–4 Torque (%)</th>
                  <th className="px-3 py-2 text-right">Tension A1 / A2 (N)</th>
                  <th className="px-3 py-2 text-right">Max Bearing Temp (°C)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-surface-container-high/40 font-mono text-[12px]">
                {telemetryBuckets.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="px-4 py-6 text-center text-outline">
                      No telemetry points recorded yet.
                    </td>
                  </tr>
                ) : (
                  telemetryBuckets.map((t) => {
                    const ch = (t.channels ?? {}) as Record<string, number>;
                    return (
                      <tr
                        key={`${t.operation_id}-${t.ts}`}
                        className="hover:bg-surface-container-high/40 transition-colors"
                      >
                        <td className="px-3 py-2 text-outline">
                          {fmtDate(t.ts)}:{t.ts.slice(17, 19)}
                        </td>
                        <td className="px-3 py-2 text-secondary font-bold">
                          <Link
                            href={`/dashboard/operations/${t.operation_id}`}
                            className="hover:underline"
                          >
                            OP #{t.operation_id}
                          </Link>
                        </td>
                        <td className="px-3 py-2 text-right text-on-surface font-semibold">
                          {fmt(ch["Current_Position"], 2)}
                        </td>
                        <td className="px-3 py-2 text-right text-secondary">
                          {fmt(ch["Down_Feed_Speed"], 2)}
                        </td>
                        <td className="px-3 py-2 text-right text-on-surface">
                          {fmt(ch["Main1_Actual_Torque"], 2)} /{" "}
                          {fmt(ch["Main2_Actual_Torque"], 2)} /{" "}
                          {fmt(ch["Main3_Actual_Torque"], 2)} /{" "}
                          {fmt(ch["Main4_Actual_Torque"], 2)}
                        </td>
                        <td className="px-3 py-2 text-right text-tertiary">
                          {fmt(ch["Tension_Display_A1"], 1)} /{" "}
                          {fmt(ch["Tension_Display_A2"], 1)}
                        </td>
                        <td className="px-3 py-2 text-right text-on-surface">
                          {fmt(ch["Max_Bearing_Temp"], 1, "°C")}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </main>
  );
}
