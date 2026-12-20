"use client";

import { useState } from "react";
import Link from "next/link";
import {
  ResponsiveContainer,
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ReferenceLine,
  Legend,
} from "recharts";
import type { PredictiveMaintenanceSummary } from "@/lib/analytics/predictive-maintenance";
import { useLocale } from "@/app/components/LocaleProvider";

export default function PredictiveMaintenancePanel({
  summary,
  tempCritC,
  torqueCritPct,
}: {
  summary: PredictiveMaintenanceSummary;
  tempCritC: number;
  torqueCritPct: number;
}) {
  const { l } = useLocale();
  const [selectedIdx, setSelectedIdx] = useState(0);
  const selected = summary.motors[selectedIdx] ?? summary.motors[0] ?? null;

  const riskBadge = (risk: string) => {
    switch (risk) {
      case "overdue":
        return {
          cls: "bg-error/15 text-error border border-error/40",
          label: l("SERVICE OVERDUE", "صيانة متأخرة"),
        };
      case "urgent":
        return {
          cls: "bg-warning-container text-warning border border-warning/40",
          label: l("URGENT (≤14d)", "عاجل (≤14 يوم)"),
        };
      case "watch":
        return {
          cls: "bg-sky-500/15 text-sky-400 border border-sky-500/30",
          label: l("WATCH (≤45d)", "متابعة (≤45 يوم)"),
        };
      case "healthy":
        return {
          cls: "bg-tertiary/15 text-tertiary border border-tertiary/30",
          label: l("STABLE", "مستقر"),
        };
      default:
        return {
          cls: "bg-surface-container-high text-outline border border-outline-variant",
          label: l("LOW SAMPLES", "عينات قليلة"),
        };
    }
  };

  return (
    <section className="bg-surface-container rounded-xl p-space-md border border-outline-variant/60 space-y-4">
      <div className="flex items-start justify-between flex-wrap gap-3">
        <div>
          <h2 className="font-headline-sm text-headline-sm text-on-surface font-semibold">
            {l(
              "Predictive Maintenance: Motor Temp & Torque Degradation → Days-to-Service",
              "الصيانة التنبؤية: اتجاهات حرارة وعزم المحركات ← الأيام المتبقية للصيانة"
            )}
          </h2>
          <p className="font-mono text-[11px] text-outline mt-0.5">
            {l(
              `Estimated from uploaded operation telemetry summaries (not live PLC streaming) against limits (${tempCritC}°C / ${torqueCritPct}% nominal torque).`,
              `تقدير من ملخصات قياسات العمليات المرفوعة (وليس قراءة لحظية مباشرة) مقارنة بالحدود الحرجة (${tempCritC}°م / ${torqueCritPct}% من العزم الاسمي).`
            )}
          </p>
        </div>
        <div className="flex items-center gap-2 font-mono text-xs">
          <span className="px-2.5 py-1 rounded-full bg-error/15 text-error font-bold">
            {summary.urgentCount} {l("Urgent/Overdue", "عاجل/متأخر")}
          </span>
          <span className="px-2.5 py-1 rounded-full bg-sky-500/15 text-sky-400 font-bold">
            {summary.watchCount} {l("Watch", "متابعة")}
          </span>
          <Link
            href="/dashboard/maintenance"
            className="px-3 py-1 rounded-lg bg-secondary text-on-secondary font-semibold hover:opacity-90"
          >
            {l("Schedule PM", "جدولة صيانة")}
          </Link>
        </div>
      </div>

      {summary.motors.length === 0 ? (
        <div className="py-8 text-center text-sm text-outline bg-surface-container-lowest rounded-lg border border-outline-variant/40">
          {l(
            "No telemetry motor peak history available yet. Upload machine telemetry logs to activate predictive Days-to-Service.",
            "لا يتوفر سجل ذروات محركات بعد. قم برفع سجلات قياسات الماكينة لتفعيل التنبؤ بالأيام المتبقية للصيانة."
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-space-md">
          {/* Motor Cards List */}
          <div className="xl:col-span-7 overflow-x-auto rounded-lg bg-surface-container-lowest border border-outline-variant/40">
            <table className="w-full text-start border-collapse text-xs font-mono">
              <thead>
                <tr className="bg-surface-container-low text-outline text-[10px] uppercase">
                  <th className="px-3 py-2 text-start">{l("Machine / Motor", "الماكينة / المحرك")}</th>
                  <th className="px-2.5 py-2 text-end">{l("Latest Temp", "أحدث حرارة")}</th>
                  <th className="px-2.5 py-2 text-end">{l("Temp Slope", "معدل الحرارة")}</th>
                  <th className="px-2.5 py-2 text-end">{l("Latest Torque", "أحدث عزم")}</th>
                  <th className="px-2.5 py-2 text-end">{l("Days-to-Service", "أيام للصيانة")}</th>
                  <th className="px-2.5 py-2 text-center">{l("Risk", "المخاطر")}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-outline-variant/30">
                {summary.motors.map((m, idx) => {
                  const badge = riskBadge(m.risk);
                  const isActive = idx === selectedIdx;
                  return (
                    <tr
                      key={`${m.machineCode}-${m.motor}`}
                      onClick={() => setSelectedIdx(idx)}
                      className={`cursor-pointer transition-colors ${
                        isActive
                          ? "bg-secondary/10"
                          : "hover:bg-surface-container-high/40"
                      }`}
                    >
                      <td className="px-3 py-2.5 font-sans font-semibold text-on-surface">
                        <div>{m.motor}</div>
                        <span className="font-mono text-[10px] text-outline">
                          {m.machineCode} · {m.sampleCount} {l("ops", "عملية")}
                        </span>
                      </td>
                      <td className="px-2.5 py-2.5 text-end font-semibold text-on-surface">
                        {m.latestTempC !== null ? `${m.latestTempC}°C` : "—"}
                      </td>
                      <td
                        className={`px-2.5 py-2.5 text-end ${
                          (m.tempSlopeCPerDay ?? 0) > 0.1
                            ? "text-warning font-bold"
                            : "text-outline"
                        }`}
                      >
                        {m.tempSlopeCPerDay !== null
                          ? `${m.tempSlopeCPerDay >= 0 ? "+" : ""}${m.tempSlopeCPerDay}°/d`
                          : "—"}
                      </td>
                      <td className="px-2.5 py-2.5 text-end font-semibold text-on-surface">
                        {m.latestTorquePct !== null ? `${m.latestTorquePct}%` : "—"}
                      </td>
                      <td className="px-2.5 py-2.5 text-end font-bold text-secondary">
                        {m.daysToService !== null
                          ? m.daysToService === 0
                            ? l("NOW", "فوراً")
                            : `${m.daysToService}d`
                          : l("Stable", "مستقر")}
                      </td>
                      <td className="px-2.5 py-2.5 text-center">
                        <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${badge.cls}`}>
                          {badge.label}
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* Selected Motor Trend Chart */}
          {selected && (
            <div className="xl:col-span-5 bg-surface-container-lowest rounded-lg p-3.5 border border-outline-variant/40 space-y-2">
              <div className="flex items-center justify-between">
                <div>
                  <div className="text-xs font-bold text-on-surface">
                    {selected.machineCode} — {selected.motor}
                  </div>
                  <div className="text-[11px] font-mono text-outline">
                    {l("Driving factor:", "العامل الرئيسي:")}{" "}
                    <span className="text-secondary uppercase">{selected.drivingFactor}</span>
                  </div>
                </div>
                <div className="text-end font-mono">
                  <div className="text-[10px] uppercase text-outline">
                    {l("Est. Days-to-Service", "الأيام المقدرة للصيانة")}
                  </div>
                  <div className="text-lg font-bold text-warning">
                    {selected.daysToService !== null
                      ? selected.daysToService === 0
                        ? l("Immediate", "فورية")
                        : `${selected.daysToService} ${l("days", "يوم")}`
                      : l("No Degradation", "لا يوجد تدهور")}
                  </div>
                </div>
              </div>

              <div className="h-56 w-full" dir="ltr">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={selected.points}>
                    <CartesianGrid strokeDasharray="3 3" stroke="var(--outline-variant)" strokeOpacity={0.5} />
                    <XAxis dataKey="date" stroke="var(--outline)" fontSize={10} />
                    <YAxis yAxisId="temp" stroke="#ef4444" fontSize={10} />
                    <YAxis yAxisId="torque" orientation="right" stroke="#0ea5e9" fontSize={10} />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: "var(--surface-container-lowest)",
                        borderColor: "var(--outline-variant)",
                        color: "var(--on-surface)",
                        borderRadius: "8px",
                        fontSize: "11px",
                      }}
                    />
                    <Legend wrapperStyle={{ fontSize: "11px" }} />
                    <ReferenceLine yAxisId="temp" y={tempCritC} stroke="#ef4444" strokeDasharray="4 4" />
                    <Line
                      yAxisId="temp"
                      type="monotone"
                      dataKey="tempC"
                      name={l("Peak Temp (°C)", "ذروة الحرارة (°C)")}
                      stroke="#ef4444"
                      strokeWidth={2}
                      dot={{ r: 3 }}
                    />
                    <Line
                      yAxisId="torque"
                      type="monotone"
                      dataKey="torquePct"
                      name={l("Peak Torque (%)", "ذروة العزم (%)")}
                      stroke="#0ea5e9"
                      strokeWidth={2}
                      dot={{ r: 3 }}
                    />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
