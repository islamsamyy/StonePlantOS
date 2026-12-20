import Link from "next/link";
import { getCurrentProfile } from "@/lib/auth";
import { createUserServerClient } from "@/lib/supabase/server";
import { fmt, fmtDate, type MachineHealthKpiRow } from "@/lib/kpi";
import { getPlatformConfig } from "@/lib/platform-config-server";
import { computePredictiveMaintenance } from "@/lib/analytics/predictive-maintenance";
import type { MotorPeakStat } from "@/lib/advanced-kpis";
import PredictiveMaintenancePanel from "../components/PredictiveMaintenancePanel";
import {
  updateAlertRuleAction,
  createAlertWorkOrderAction,
} from "./actions";
import { PageHeroBanner } from "../components/PageHeroBanner";
import { getDashboardLocale } from "@/lib/i18n/server";
import { createL } from "@/lib/i18n";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Machine Health & Predictive Maintenance | WireCut OS",
  description:
    "Motor torque Main 1-4, bearing temperatures, tension deviation, dancer amplitude, and configurable alert rules",
};

export default async function MachineHealthPage() {
  const [profile, supabase, locale] = await Promise.all([
    getCurrentProfile(),
    createUserServerClient(),
    getDashboardLocale(),
  ]);
  const l = createL(locale);

  const canManage =
    profile?.role === "admin" || profile?.role === "supervisor";

  const [
    healthRes,
    rulesRes,
    telemetryRes,
    workOrdersRes,
    telemSumRes,
    opsMetaRes,
    config,
  ] = await Promise.all([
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
    supabase
      .from("operation_telemetry_summary")
      .select("operation_id, motor_peaks")
      .order("operation_id", { ascending: false })
      .limit(120),
    supabase
      .from("operation_kpis")
      .select("operation_id, machine_code, started_at")
      .order("operation_id", { ascending: false })
      .limit(300),
    getPlatformConfig(),
  ]);

  const opMetaMap = new Map(
    (opsMetaRes.data ?? [])
      .filter((o) => o.operation_id !== null)
      .map((o) => [o.operation_id!, o])
  );
  const healthRows = (healthRes.data ?? []) as MachineHealthKpiRow[];
  const latestHealth = healthRows[0] ?? null;
  const rules = rulesRes.data ?? [];
  const telemetryBuckets = telemetryRes.data ?? [];
  const recentWorkOrders = workOrdersRes.data ?? [];

  const predictiveSummary = computePredictiveMaintenance({
    summaries: (telemSumRes.data ?? []).map((row) => {
      const meta = opMetaMap.get(row.operation_id);
      return {
        operation_id: row.operation_id,
        machine_code: meta?.machine_code ?? "MWS-01",
        started_at: meta?.started_at ?? null,
        motor_peaks: Array.isArray(row.motor_peaks)
          ? (row.motor_peaks as unknown as MotorPeakStat[])
          : [],
      };
    }),
    tempWarnC: config.kpi_config.motor_temp_warn_c,
    tempCritC: config.kpi_config.motor_temp_crit_c,
    torqueWarnPct: config.kpi_config.motor_torque_warn_pct,
    torqueCritPct: config.kpi_config.motor_torque_crit_pct,
    hasLiveTelemetry: healthRows.length > 0 && telemetryBuckets.length > 0,
  });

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
        <PageHeroBanner
          icon="monitor_heart"
          sectionTag={l("ANALYTICS", "التحليلات")}
          title={l("Machine Health & Telemetry Diagnostics", "صحة الماكينة وتشخيصات القياسات")}
          badge={
            <span className="px-2 py-0.5 rounded-full bg-tertiary/15 text-tertiary font-label-sm text-[10px] tracking-wider uppercase font-bold flex items-center gap-1.5">
              <span className="w-1.5 h-1.5 rounded-full bg-tertiary animate-pulse" />
              {healthRows.length}{" "}
              {l(
                `TELEMETRY-ENABLED OPERATION${healthRows.length === 1 ? "" : "S"}`,
                "عملية ببيانات قياس"
              )}
            </span>
          }
          description={
            <>
              {l("Live calculations from", "حسابات مباشرة من")}{" "}
              <code className="font-mono">machine_health_kpis</code>{" "}
              {l(
                "SQL view: Main 1–4 motor torque, bearing temperatures, tension deviation, and dancer amplitude.",
                "لعزم المحركات الرئيسية 1–4 ودرجات حرارة الرولمان بلي وانحراف الشد وسعة الراقص (Dancer)."
              )}
            </>
          }
          actions={
            <Link
              href="/dashboard/maintenance"
              className="px-space-sm py-1.5 rounded-lg bg-secondary text-on-secondary font-label-sm text-label-sm uppercase font-semibold flex items-center gap-1.5 hover:bg-secondary-fixed transition-colors"
            >
              <span className="material-symbols-outlined text-[16px]">
                build
              </span>
              {l("Work Orders", "أوامر الصيانة")} ({recentWorkOrders.length})
            </Link>
          }
        />

        {/* Top-Level Telemetry KPIs */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-space-sm font-mono">
          {/* KPI 1: Max Bearing Temp */}
          <div className="bg-surface-container p-space-md rounded-lg flex flex-col justify-between border border-outline-variant/40">
            <div className="flex items-center justify-between mb-1">
              <span className="font-label-sm text-label-sm uppercase text-outline">
                {l("Max Bearing Temperature", "أقصى حرارة للرولمان بلي")}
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
              <span>{l("Max Motor Temp", "أقصى حرارة للمحرك")}</span>
              <span className="text-on-surface font-semibold">
                {fmt(latestHealth?.max_motor_temp_c, 1, "°C")}
              </span>
            </div>
          </div>

          {/* KPI 2: Mean Main Motor Torque */}
          <div className="bg-surface-container p-space-md rounded-lg flex flex-col justify-between border border-outline-variant/40">
            <div className="flex items-center justify-between mb-1">
              <span className="font-label-sm text-label-sm uppercase text-outline">
                {l("Mean Torque (Main 1–4)", "متوسط العزم (المحركات 1–4)")}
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
                N·m (M1)
              </span>
            </div>
            <div className="text-[11px] text-outline flex justify-between pt-1 border-t border-outline-variant/20">
              <span>{l("M2 / M3 / M4 Mean", "متوسط M2 / M3 / M4")}</span>
              <span className="text-on-surface font-semibold">
                {fmt(latestHealth?.mean_main2_torque, 2)} /{" "}
                {fmt(latestHealth?.mean_main3_torque, 2)} /{" "}
                {fmt(latestHealth?.mean_main4_torque, 2)} N·m
              </span>
            </div>
          </div>

          {/* KPI 3: Tension Deviation */}
          <div className="bg-surface-container p-space-md rounded-lg flex flex-col justify-between border border-outline-variant/40">
            <div className="flex items-center justify-between mb-1">
              <span className="font-label-sm text-label-sm uppercase text-outline">
                {l("Tension Deviation (A1 / A2)", "انحراف شد السلك (A1 / A2)")}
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
              <span>{l("A2 Deviation", "انحراف A2")}</span>
              <span className="text-on-surface font-semibold">
                {fmt(latestHealth?.tension_a2_deviation_n, 2, "N")}
              </span>
            </div>
          </div>

          {/* KPI 4: Dancer Amplitude */}
          <div className="bg-surface-container p-space-md rounded-lg flex flex-col justify-between border border-outline-variant/40">
            <div className="flex items-center justify-between mb-1">
              <span className="font-label-sm text-label-sm uppercase text-outline">
                {l("Dancer A1 / A2 Amplitude", "سعة ذراع الشد A1 / A2")}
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
              <span>{l("Telemetry Buckets", "نقاط القياس")}</span>
              <span className="text-on-surface font-semibold">
                {latestHealth?.telemetry_buckets ?? 0} {l("buckets (60s)", "نقطة (60 ثانية)")}
              </span>
            </div>
          </div>
        </div>

        {/* Predictive Maintenance: Motor Temp & Torque Trends -> Days-to-Service */}
        <PredictiveMaintenancePanel
          summary={predictiveSummary}
          tempCritC={config.kpi_config.motor_temp_crit_c}
          torqueCritPct={config.kpi_config.motor_torque_crit_pct}
        />

        {/* Alert Rules Table & Quick Work Order Creation */}
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-space-md">
          {/* Alert Rules (8 cols) */}
          <div className="xl:col-span-8 bg-surface-container rounded-xl p-space-md border border-outline-variant/60 space-y-space-md">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="font-headline-sm text-headline-sm text-on-surface font-semibold">
                  {l("Configurable Telemetry Alert Rules", "قواعد تنبيهات القياسات القابلة للتخصيص")} (machine_alert_rules)
                </h2>
                <p className="text-[11px] font-mono text-outline">
                  {l("Evaluated against latest", "تُقيّم مقابل أحدث عملية في")}{" "}
                  <code className="text-secondary">machine_health_kpis</code> (#
                  {latestHealth?.operation_id ?? "—"})
                </p>
              </div>
            </div>

            <div className="overflow-x-auto rounded-lg bg-surface-container-lowest">
              <table className="w-full text-start border-collapse text-body-sm">
                <thead>
                  <tr className="bg-surface-container-low text-outline font-label-sm text-[11px] uppercase tracking-wider h-9">
                    <th className="px-3 py-2">{l("Metric / Sensor", "المؤشر / الحساس")}</th>
                    <th className="px-3 py-2 text-end">{l("Current Value", "القيمة الحالية")}</th>
                    <th className="px-3 py-2 text-end">{l("Warn Threshold", "حد التحذير")}</th>
                    <th className="px-3 py-2 text-end">{l("Crit Threshold", "الحد الحرج")}</th>
                    <th className="px-3 py-2 text-center">{l("State", "الحالة")}</th>
                    {canManage && <th className="px-3 py-2 text-end">{l("Update", "تحديث")}</th>}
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
                        <td className="px-3 py-2.5 text-end font-bold text-secondary">
                          {fmt(currentVal, 2, rule.unit)}
                        </td>
                        <td className="px-3 py-2.5 text-end text-warning">
                          {fmt(rule.warn_threshold, 1, rule.unit)}
                        </td>
                        <td className="px-3 py-2.5 text-end text-error">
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
                              ? l("DISABLED", "معطّل")
                              : isCrit
                              ? l("CRITICAL", "حرج")
                              : isWarn
                              ? l("WARNING", "تحذير")
                              : l("NOMINAL", "طبيعي")}
                          </span>
                        </td>
                        {canManage && (
                          <td className="px-3 py-2.5 text-end">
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
                                className="w-16 bg-surface-container border border-outline-variant rounded px-1.5 py-0.5 text-[11px] text-end"
                                title={l("Warning Threshold", "حد التحذير")}
                              />
                              <input
                                type="number"
                                step="0.1"
                                name="critThreshold"
                                defaultValue={rule.crit_threshold}
                                className="w-16 bg-surface-container border border-outline-variant rounded px-1.5 py-0.5 text-[11px] text-end"
                                title={l("Critical Threshold", "الحد الحرج")}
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
                                {l("Save", "حفظ")}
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
                {l("Dispatch Maintenance Work Order", "إصدار أمر عمل صيانة")}
              </h2>
              <p className="text-[11px] font-mono text-outline">
                {l(
                  "Create a work order linked to a telemetry alert or operation",
                  "إنشاء أمر عمل صيانة مرتبط بتنبيه قياس أو عملية"
                )}
              </p>
            </div>

            {canManage ? (
              <form
                action={createAlertWorkOrderAction}
                className="space-y-2.5 font-mono text-xs"
              >
                <div>
                  <label className="text-[10px] uppercase text-outline block mb-1">
                    {l("Machine Unit Code", "كود وحدة الماكينة")}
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
                    {l("Work Order Title", "عنوان أمر العمل")}
                  </label>
                  <input
                    type="text"
                    name="title"
                    required
                    placeholder={l(
                      "e.g. Inspect Sub-1 Bearing & Tensioner",
                      "مثال: فحص رولمان بلي Sub-1 وشداد السلك"
                    )}
                    className="w-full bg-surface-container-lowest border border-outline-variant rounded px-2.5 py-1.5 text-on-surface"
                  />
                </div>
                <div>
                  <label className="text-[10px] uppercase text-outline block mb-1">
                    {l("Priority", "الأولوية")}
                  </label>
                  <select
                    name="priority"
                    defaultValue="high"
                    className="w-full bg-surface-container-lowest border border-outline-variant rounded px-2.5 py-1.5 text-on-surface"
                  >
                    <option value="low">{l("Low", "منخفضة")}</option>
                    <option value="normal">{l("Normal", "عادية")}</option>
                    <option value="high">{l("High", "مرتفعة")}</option>
                    <option value="critical">{l("Critical", "حرجة")}</option>
                  </select>
                </div>
                <input
                  type="hidden"
                  name="operationId"
                  value={latestHealth?.operation_id ?? ""}
                />
                <div>
                  <label className="text-[10px] uppercase text-outline block mb-1">
                    {l("Technician Notes", "ملاحظات الفني")}
                  </label>
                  <textarea
                    name="description"
                    rows={2}
                    placeholder={l(
                      "Diagnostic context from telemetry...",
                      "تفاصيل التشخيص من القياسات..."
                    )}
                    className="w-full bg-surface-container-lowest border border-outline-variant rounded px-2.5 py-1.5 text-on-surface"
                  />
                </div>
                <button
                  type="submit"
                  className="w-full py-2 rounded bg-secondary text-on-secondary font-bold uppercase hover:bg-secondary-fixed transition-colors"
                >
                  {l("Create Work Order", "إنشاء أمر العمل")}
                </button>
              </form>
            ) : (
              <div className="p-4 rounded bg-surface-container-lowest text-outline text-xs font-mono">
                {l(
                  "Supervisor or Admin role required to modify thresholds or dispatch work orders.",
                  "يلزم صلاحية مشرف أو مدير لتعديل حدود التنبيه أو إصدار أوامر العمل."
                )}
              </div>
            )}
          </div>
        </div>

        {/* Raw Downsampled Telemetry Table */}
        <div className="bg-surface-container rounded-xl p-space-md border border-outline-variant/60 space-y-space-md">
          <div className="flex items-center justify-between flex-wrap gap-2">
            <h2 className="font-headline-sm text-headline-sm text-on-surface font-semibold">
              {l("60-Second Downsampled Telemetry Stream", "تدفق القياسات المجمع كل 60 ثانية")} (telemetry)
            </h2>
            <span className="font-mono text-[11px] text-outline">
              {l(`Showing ${telemetryBuckets.length} buckets`, `عرض ${telemetryBuckets.length} نقطة`)}
            </span>
          </div>

          <div className="overflow-x-auto rounded-lg bg-surface-container-lowest">
            <table className="w-full text-start border-collapse text-body-sm">
              <thead>
                <tr className="bg-surface-container-low text-outline font-label-sm text-[11px] uppercase tracking-wider h-9">
                  <th className="px-3 py-2">{l("Timestamp (UTC)", "الوقت (UTC)")}</th>
                  <th className="px-3 py-2">{l("Op #", "عملية #")}</th>
                  <th className="px-3 py-2 text-end">{l("Z-Pos (mm)", "موضع Z (mm)")}</th>
                  <th className="px-3 py-2 text-end">{l("Downfeed (mm/min)", "سرعة النزول (mm/min)")}</th>
                  <th className="px-3 py-2 text-end">{l("Main 1–4 Torque (N·m)", "عزم المحركات 1–4 (N·m)")}</th>
                  <th className="px-3 py-2 text-end">{l("Tension A1 / A2 (N)", "شد A1 / A2 (N)")}</th>
                  <th className="px-3 py-2 text-end">{l("Max Bearing Temp (°C)", "أقصى حرارة رولمان (°C)")}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-surface-container-high/40 font-mono text-[12px]">
                {telemetryBuckets.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="px-4 py-6 text-center text-outline">
                      {l("No telemetry points recorded yet.", "لم تُسجل نقاط قياس بعد.")}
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
                            {l(`OP #${t.operation_id}`, `عملية #${t.operation_id}`)}
                          </Link>
                        </td>
                        <td className="px-3 py-2 text-end text-on-surface font-semibold">
                          {fmt(ch["Current_Position"], 2)}
                        </td>
                        <td className="px-3 py-2 text-end text-secondary">
                          {fmt(ch["Down_Feed_Speed"], 2)}
                        </td>
                        <td className="px-3 py-2 text-end text-on-surface">
                          {fmt(ch["Main1_Actual_Torque"], 2)} /{" "}
                          {fmt(ch["Main2_Actual_Torque"], 2)} /{" "}
                          {fmt(ch["Main3_Actual_Torque"], 2)} /{" "}
                          {fmt(ch["Main4_Actual_Torque"], 2)}
                        </td>
                        <td className="px-3 py-2 text-end text-tertiary">
                          {fmt(ch["Tension_Display_A1"], 1)} /{" "}
                          {fmt(ch["Tension_Display_A2"], 1)}
                        </td>
                        <td className="px-3 py-2 text-end text-on-surface">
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
