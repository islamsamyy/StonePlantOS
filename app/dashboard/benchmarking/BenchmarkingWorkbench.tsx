"use client";

import { useState } from "react";
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ReferenceLine,
} from "recharts";
import type { BenchmarkingSuite } from "@/lib/analytics/benchmarking";
import type { PlantForecastSuite } from "@/lib/analytics/forecasts";
import { formatMoney, type LocalizationConfig } from "@/lib/platform-config";
import { useLocale } from "@/app/components/LocaleProvider";
import { translateStatus } from "@/lib/i18n";

type TabKey = "machines" | "operators" | "shifts" | "recipes" | "forecasts";

const TOOLTIP_STYLE = {
  backgroundColor: "var(--surface-container-lowest)",
  borderColor: "var(--outline-variant)",
  color: "var(--on-surface)",
  borderRadius: "8px",
  fontSize: "12px",
};

export default function BenchmarkingWorkbench({
  bench,
  forecasts,
  loc,
}: {
  bench: BenchmarkingSuite;
  forecasts: PlantForecastSuite;
  loc: LocalizationConfig;
}) {
  const { l, locale } = useLocale();
  const [tab, setTab] = useState<TabKey>("forecasts");

  const tabs: Array<{ key: TabKey; icon: string; label: string; count?: number }> = [
    { key: "forecasts", icon: "trending_up", label: l("Forecasts (Wire · Orders · Output)", "التنبؤات (السلك · الطلبات · الإنتاج)") },
    { key: "machines", icon: "precision_manufacturing", label: l("Machines", "الماكينات"), count: bench.machines.length },
    { key: "operators", icon: "badge", label: l("Operators (Normalized)", "المشغلون (معياري)"), count: bench.operators.length },
    { key: "shifts", icon: "schedule", label: l("Shifts", "الورديات"), count: bench.shifts.length },
    { key: "recipes", icon: "auto_awesome", label: l("Best-Practice Recipes", "أفضل إعدادات الوصفات"), count: bench.recipes.length },
  ];

  const ws = forecasts.wireStock;
  const mo = forecasts.monthlyOutput;

  return (
    <div className="space-y-space-md">
      {/* Tab Bar */}
      <div className="flex items-center gap-1.5 flex-wrap bg-surface-container p-1.5 rounded-xl border border-outline-variant/60">
        {tabs.map((t) => (
          <button
            key={t.key}
            type="button"
            onClick={() => setTab(t.key)}
            className={`px-3 py-2 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer ${
              tab === t.key
                ? "bg-secondary text-on-secondary shadow-xs"
                : "text-on-surface-variant hover:text-on-surface hover:bg-surface-container-high"
            }`}
          >
            <span className="material-symbols-outlined text-[16px]">{t.icon}</span>
            <span>{t.label}</span>
            {t.count !== undefined && (
              <span className="px-1.5 py-0.2 rounded-full bg-black/15 text-[10px] font-mono">
                {t.count}
              </span>
            )}
          </button>
        ))}
      </div>

      {/* TAB 1: FORECASTS */}
      {tab === "forecasts" && (
        <div className="space-y-space-md">
          {/* Top Forecast Summary Row */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-space-sm font-mono">
            {/* Wire Stock Runway */}
            <div className="bg-surface-container rounded-xl p-space-md border border-outline-variant/60 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-[10px] uppercase font-sans font-semibold text-outline">
                  {l("Diamond Wire Stock Runway", "تغطية مخزون السلك الماسي")}
                </span>
                <span
                  className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${
                    ws.status === "critical"
                      ? "bg-error/15 text-error"
                      : ws.status === "warning"
                        ? "bg-warning-container text-warning"
                        : "bg-tertiary/15 text-tertiary"
                  }`}
                >
                  {translateStatus(ws.status, locale)}
                </span>
              </div>
              <div className="text-3xl font-bold text-on-surface">
                {ws.daysUntilStockout !== null ? `${ws.daysUntilStockout} ${l("days", "يوم")}` : "—"}
              </div>
              <div className="text-[11px] text-outline space-y-0.5">
                <div>
                  {l("Stock On Hand:", "الرصيد المتاح:")}{" "}
                  <strong className="text-on-surface">{ws.totalWireStockM.toLocaleString()} m</strong>{" "}
                  ({l("Min:", "الحد:")} {ws.minLevelM.toLocaleString()} m)
                </div>
                <div>
                  {l("Daily Burn Rate:", "الاستهلاك اليومي:")}{" "}
                  <strong className="text-secondary">
                    {ws.dailyWireBurnM !== null ? `${ws.dailyWireBurnM} m/d` : "—"}
                  </strong>
                </div>
                <div>
                  {l("Projected Reorder Date:", "تاريخ إعادة الطلب المتوقع:")}{" "}
                  <strong className="text-warning">{ws.projectedReorderDate ?? "—"}</strong>
                </div>
              </div>
            </div>

            {/* Monthly Output Run-Rate */}
            <div className="bg-surface-container rounded-xl p-space-md border border-outline-variant/60 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-[10px] uppercase font-sans font-semibold text-outline">
                  {l(`Monthly Output Forecast (${mo.currentMonthKey})`, `توقعات الإنتاج الشهري (${mo.currentMonthKey})`)}
                </span>
                <span className="px-2 py-0.5 rounded bg-secondary/15 text-secondary text-[10px] font-bold uppercase">
                  {mo.confidence}
                </span>
              </div>
              <div className="text-3xl font-bold text-tertiary">
                {mo.projectedMonthEndM2.toLocaleString()} <span className="text-sm font-normal text-outline">m²</span>
              </div>
              <div className="text-[11px] text-outline space-y-0.5">
                <div>
                  {l("Actual MTD:", "الفعلي حتى اليوم:")}{" "}
                  <strong className="text-on-surface">{mo.actualMtdM2.toLocaleString()} m²</strong>
                </div>
                <div>
                  {l("Monthly Target:", "الهدف الشهري:")}{" "}
                  <strong className="text-on-surface">{mo.monthlyTargetM2.toLocaleString()} m²</strong>{" "}
                  ({mo.targetAttainmentPct !== null ? `${mo.targetAttainmentPct}%` : "—"})
                </div>
                <div>
                  {l("Next Month (Holt):", "الشهر القادم (تنبؤ Holt):")}{" "}
                  <strong className="text-secondary">{mo.nextMonthForecastM2.toLocaleString()} m²</strong>
                </div>
              </div>
            </div>

            {/* Open Orders Capacity Summary */}
            <div className="bg-surface-container rounded-xl p-space-md border border-outline-variant/60 space-y-2">
              <span className="text-[10px] uppercase font-sans font-semibold text-outline block">
                {l("Open Orders ETA & Fleet Capacity", "توقعات تسليم الطلبات المفتوحة وطاقة المصنع")}
              </span>
              <div className="text-3xl font-bold text-secondary">
                {forecasts.plantDailyCapacityM2.toLocaleString()}{" "}
                <span className="text-sm font-normal text-outline">m²/{l("day", "يوم")}</span>
              </div>
              <div className="text-[11px] text-outline space-y-0.5">
                <div>
                  {l("Queued Open Orders:", "الطلبات المفتوحة:")}{" "}
                  <strong className="text-on-surface">{forecasts.orderEtas.length}</strong>
                </div>
                <div>
                  {l("Projected Late:", "معرّض للتأخير:")}{" "}
                  <strong className="text-error">
                    {forecasts.orderEtas.filter((o) => o.risk === "late").length}
                  </strong>{" "}
                  · {l("At Risk:", "تحت المراقبة:")}{" "}
                  <strong className="text-warning">
                    {forecasts.orderEtas.filter((o) => o.risk === "at_risk").length}
                  </strong>
                </div>
              </div>
            </div>
          </div>

          {/* Monthly Output Forecast Chart */}
          <div className="bg-surface-container rounded-xl p-space-md border border-outline-variant/60 space-y-3">
            <h3 className="font-headline-sm text-sm font-semibold text-on-surface">
              {l(
                "Monthly Production Actual vs Holt 3-Month Forecast (m²)",
                "الإنتاج الشهري الفعلي مقابل التنبؤ لـ 3 أشهر قادمة (m²)"
              )}
            </h3>
            <div className="h-64 w-full" dir="ltr">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={mo.series}>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--outline-variant)" strokeOpacity={0.5} />
                  <XAxis dataKey="period" stroke="var(--outline)" fontSize={11} />
                  <YAxis stroke="var(--outline)" fontSize={11} />
                  <Tooltip contentStyle={TOOLTIP_STYLE} />
                  <Legend wrapperStyle={{ fontSize: "11px" }} />
                  <ReferenceLine
                    y={mo.monthlyTargetM2}
                    stroke="#10b981"
                    strokeDasharray="4 4"
                    label={{ value: l("Target", "الهدف"), fill: "#10b981", fontSize: 10 }}
                  />
                  <Line type="monotone" dataKey="actual" name={l("Actual m²", "الفعلي m²")} stroke="#0ea5e9" strokeWidth={2.5} dot={{ r: 4 }} />
                  <Line type="monotone" dataKey="forecast" name={l("Forecast m²", "المتوقع m²")} stroke="#f59e0b" strokeDasharray="5 5" strokeWidth={2} dot={{ r: 3 }} />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </div>

          {/* Order Completion Date Forecasts Table */}
          <div className="bg-surface-container rounded-xl p-space-md border border-outline-variant/60 space-y-3">
            <h3 className="font-headline-sm text-sm font-semibold text-on-surface">
              {l("Open Order Completion Date Forecasts", "توقعات تواريخ إنجاز الطلبات المفتوحة")}
            </h3>
            {forecasts.orderEtas.length === 0 ? (
              <div className="py-6 text-center text-xs text-outline">
                {l("No open unallocated orders in queue.", "لا توجد طلبات مفتوحة غير مخصصة في قائمة الانتظار.")}
              </div>
            ) : (
              <div className="overflow-x-auto rounded-lg bg-surface-container-lowest border border-outline-variant/40">
                <table className="w-full text-start border-collapse text-xs font-mono">
                  <thead>
                    <tr className="bg-surface-container-low text-outline text-[10px] uppercase">
                      <th className="px-3 py-2 text-start">{l("Order #", "رقم الطلب")}</th>
                      <th className="px-3 py-2 text-start">{l("Customer", "العميل")}</th>
                      <th className="px-2.5 py-2 text-end">{l("Remaining m²", "المتبقي m²")}</th>
                      <th className="px-2.5 py-2 text-end">{l("Est. Cut h", "ساعات النشر")}</th>
                      <th className="px-2.5 py-2 text-center">{l("Due Date", "تاريخ التسليم")}</th>
                      <th className="px-2.5 py-2 text-center">{l("Predicted ETA", "التاريخ المتوقع")}</th>
                      <th className="px-2.5 py-2 text-center">{l("Risk", "الحالة")}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-outline-variant/30">
                    {forecasts.orderEtas.map((o) => (
                      <tr key={o.orderId} className="hover:bg-surface-container-high/30">
                        <td className="px-3 py-2 font-bold text-secondary">{o.orderNumber}</td>
                        <td className="px-3 py-2 font-sans text-on-surface">{o.customerName}</td>
                        <td className="px-2.5 py-2 text-end font-semibold">{o.remainingAreaM2}</td>
                        <td className="px-2.5 py-2 text-end">{o.estimatedCutHours} h</td>
                        <td className="px-2.5 py-2 text-center">{o.dueDate ?? "—"}</td>
                        <td className="px-2.5 py-2 text-center font-bold text-on-surface">
                          {o.predictedCompletionDate}
                        </td>
                        <td className="px-2.5 py-2 text-center">
                          <span
                            className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${
                              o.risk === "late"
                                ? "bg-error/15 text-error"
                                : o.risk === "at_risk"
                                  ? "bg-warning-container text-warning"
                                  : o.risk === "on_track"
                                    ? "bg-tertiary/15 text-tertiary"
                                    : "bg-surface-container-high text-outline"
                            }`}
                          >
                            {o.risk === "late"
                              ? l(`Late (+${o.varianceDays}d)`, `متأخر (+${o.varianceDays} يوم)`)
                              : o.risk === "at_risk"
                                ? l("At Risk", "معرّض للخطر")
                                : o.risk === "on_track"
                                  ? l("On Track", "في المسار")
                                  : l("No Due Date", "بدون موعد")}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 2: MACHINES */}
      {tab === "machines" && (
        <div className="bg-surface-container rounded-xl p-space-md border border-outline-variant/60 space-y-4">
          <h3 className="font-headline-sm text-sm font-semibold text-on-surface">
            {l("Machine Fleet Benchmarking", "مقارنة أداء أسطول المناشير")}
          </h3>
          {bench.machines.length > 0 && (
            <div className="h-60 w-full bg-surface-container-lowest rounded-lg p-3 border border-outline-variant/40" dir="ltr">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={bench.machines}>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--outline-variant)" strokeOpacity={0.5} />
                  <XAxis dataKey="machineCode" stroke="var(--outline)" fontSize={11} />
                  <YAxis stroke="var(--outline)" fontSize={11} />
                  <Tooltip contentStyle={TOOLTIP_STYLE} />
                  <Legend wrapperStyle={{ fontSize: "11px" }} />
                  <Bar dataKey="speedM2H" name={l("Speed (m²/h)", "السرعة (m²/h)")} fill="#0ea5e9" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="wirePerM2" name={l("Wire (m/m²)", "السلك (m/m²)")} fill="#10b981" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
          <div className="overflow-x-auto rounded-lg bg-surface-container-lowest border border-outline-variant/40">
            <table className="w-full text-start border-collapse text-xs font-mono">
              <thead>
                <tr className="bg-surface-container-low text-outline text-[10px] uppercase">
                  <th className="px-3 py-2 text-center">#</th>
                  <th className="px-3 py-2 text-start">{l("Machine", "الماكينة")}</th>
                  <th className="px-2.5 py-2 text-end">{l("Ops", "العمليات")}</th>
                  <th className="px-2.5 py-2 text-end">{l("Area (m²)", "المساحة")}</th>
                  <th className="px-2.5 py-2 text-end">{l("Speed (m²/h)", "السرعة")}</th>
                  <th className="px-2.5 py-2 text-end">{l("Wire (m/m²)", "السلك")}</th>
                  <th className="px-2.5 py-2 text-end">{l("kWh/m²", "الطاقة")}</th>
                  <th className="px-2.5 py-2 text-end">{l("Cost / m²", "التكلفة / m²")}</th>
                  <th className="px-2.5 py-2 text-end">{l("Adherence", "الالتزام")}</th>
                  <th className="px-2.5 py-2 text-end">{l("Stops/Op", "توقفات/عملية")}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-outline-variant/30">
                {bench.machines.map((m) => (
                  <tr key={m.machineCode} className="hover:bg-surface-container-high/30">
                    <td className="px-3 py-2 text-center font-bold text-secondary">#{m.rank}</td>
                    <td className="px-3 py-2 font-bold text-on-surface">{m.machineCode}</td>
                    <td className="px-2.5 py-2 text-end">{m.opsCount}</td>
                    <td className="px-2.5 py-2 text-end font-semibold">{m.totalAreaM2}</td>
                    <td className="px-2.5 py-2 text-end font-bold text-tertiary">{m.speedM2H?.toFixed(2) ?? "—"}</td>
                    <td className="px-2.5 py-2 text-end">{m.wirePerM2?.toFixed(2) ?? "—"}</td>
                    <td className="px-2.5 py-2 text-end">{m.kwhPerM2?.toFixed(2) ?? "—"}</td>
                    <td className="px-2.5 py-2 text-end">{formatMoney(m.costPerM2, loc)}</td>
                    <td className="px-2.5 py-2 text-end">{m.avgAdherencePct !== null ? `${m.avgAdherencePct.toFixed(1)}%` : "—"}</td>
                    <td className="px-2.5 py-2 text-end">{m.avgStopsPerOp !== null ? m.avgStopsPerOp.toFixed(1) : "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 3: OPERATORS (HARDNESS-NORMALIZED) */}
      {tab === "operators" && (
        <div className="bg-surface-container rounded-xl p-space-md border border-outline-variant/60 space-y-3">
          <div className="flex items-center justify-between flex-wrap gap-2">
            <div>
              <h3 className="font-headline-sm text-sm font-semibold text-on-surface">
                {l("Operator Ranking (Normalized by Stone Hardness)", "تصنيف المشغلين (معاير حسب صلابة الحجر)")}
              </h3>
              <p className="font-mono text-[11px] text-outline">
                {l(
                  `Normalized Speed = Raw Speed × (Operator Avg Hardness ÷ Fleet Avg Hardness ${bench.fleetAvgHardness}) for fair comparison across hard & soft marble.`,
                  `السرعة المعايرة = السرعة الفعلية × (متوسط صلابة المشغل ÷ متوسط المصنع ${bench.fleetAvgHardness}) لمقارنة عادلة بين الأحجار الصلبة واللينة.`
                )}
              </p>
            </div>
          </div>
          <div className="overflow-x-auto rounded-lg bg-surface-container-lowest border border-outline-variant/40">
            <table className="w-full text-start border-collapse text-xs font-mono">
              <thead>
                <tr className="bg-surface-container-low text-outline text-[10px] uppercase">
                  <th className="px-3 py-2 text-center">{l("Rank", "الترتيب")}</th>
                  <th className="px-3 py-2 text-start">{l("Operator", "المشغل")}</th>
                  <th className="px-2.5 py-2 text-end">{l("Ops", "العمليات")}</th>
                  <th className="px-2.5 py-2 text-end">{l("Area (m²)", "المساحة")}</th>
                  <th className="px-2.5 py-2 text-end">{l("Raw Speed", "السرعة الفعلية")}</th>
                  <th className="px-2.5 py-2 text-center">{l("Avg Hardness", "متوسط الصلابة")}</th>
                  <th className="px-2.5 py-2 text-end">{l("Norm. Speed", "السرعة المعايرة")}</th>
                  <th className="px-2.5 py-2 text-end">{l("Adherence", "الالتزام")}</th>
                  <th className="px-2.5 py-2 text-end">{l("Stops/Op", "توقفات/عملية")}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-outline-variant/30">
                {bench.operators.map((op) => (
                  <tr key={op.operatorName} className="hover:bg-surface-container-high/30">
                    <td className="px-3 py-2 text-center font-bold text-secondary">#{op.rank}</td>
                    <td className="px-3 py-2 font-sans font-semibold text-on-surface">{op.operatorName}</td>
                    <td className="px-2.5 py-2 text-end">{op.opsCount}</td>
                    <td className="px-2.5 py-2 text-end">{op.totalAreaM2}</td>
                    <td className="px-2.5 py-2 text-end">{op.rawSpeedM2H?.toFixed(2) ?? "—"}</td>
                    <td className="px-2.5 py-2 text-center">{op.avgHardness !== null ? `H:${op.avgHardness}` : "—"}</td>
                    <td className="px-2.5 py-2 text-end font-bold text-tertiary">{op.normalizedSpeedM2H?.toFixed(2) ?? "—"}</td>
                    <td className="px-2.5 py-2 text-end">{op.avgAdherencePct !== null ? `${op.avgAdherencePct.toFixed(1)}%` : "—"}</td>
                    <td className="px-2.5 py-2 text-end">{op.avgStopsPerOp !== null ? op.avgStopsPerOp.toFixed(1) : "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 4: SHIFTS */}
      {tab === "shifts" && (
        <div className="bg-surface-container rounded-xl p-space-md border border-outline-variant/60 space-y-3">
          <h3 className="font-headline-sm text-sm font-semibold text-on-surface">
            {l("Shift Utilization & Output Comparison", "مقارنة استغلال وإنتاجية الورديات")}
          </h3>
          {bench.shifts.length === 0 ? (
            <div className="py-8 text-center text-xs text-outline">
              {l(
                "No operator shift logs recorded yet. Log shifts in Operator Shift Log to compare Day vs Night shifts.",
                "لا توجد سجلات ورديات بعد. سجّل الورديات في سجل ورديات المشغلين لمقارنة الوردية النهارية والليلية."
              )}
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-space-sm font-mono">
              {bench.shifts.map((s) => (
                <div key={s.shiftCode} className="p-4 rounded-xl bg-surface-container-lowest border border-outline-variant/50 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="font-sans font-bold text-on-surface text-sm">{s.shiftName}</span>
                    <span className="px-2 py-0.5 rounded bg-secondary/15 text-secondary text-[10px] font-bold uppercase">{s.shiftCode}</span>
                  </div>
                  <div className="grid grid-cols-2 gap-2 text-xs pt-2 border-t border-outline-variant/30">
                    <div>
                      <span className="text-[10px] text-outline block">{l("Area Cut", "المساحة")}</span>
                      <strong className="text-base text-tertiary">{s.proportionalAreaM2} m²</strong>
                    </div>
                    <div>
                      <span className="text-[10px] text-outline block">{l("Utilization", "الاستغلال")}</span>
                      <strong className="text-base text-secondary">{s.utilizationPct?.toFixed(1) ?? "—"}%</strong>
                    </div>
                    <div>
                      <span className="text-[10px] text-outline block">{l("Speed", "السرعة")}</span>
                      <strong>{s.speedM2H?.toFixed(2) ?? "—"} m²/h</strong>
                    </div>
                    <div>
                      <span className="text-[10px] text-outline block">{l("Stops / Op", "توقفات / عملية")}</span>
                      <strong>{s.avgStopsPerOp?.toFixed(1) ?? "—"}</strong>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB 5: BEST-PRACTICE RECIPES */}
      {tab === "recipes" && (
        <div className="bg-surface-container rounded-xl p-space-md border border-outline-variant/60 space-y-3">
          <div>
            <h3 className="font-headline-sm text-sm font-semibold text-on-surface">
              {l("Recipe & Cutting Profile Benchmarking — Best-Practice Settings", "مقارنة الوصفات وإعدادات النشر المثلى")}
            </h3>
            <p className="font-mono text-[11px] text-outline">
              {l(
                "Composite score balances cutting speed (40%), low wire consumption (30%), recipe adherence (20%), and minimal in-op stops (10%).",
                "الدرجة المركبة توازن بين سرعة النشر (40%)، انخفاض استهلاك السلك (30%)، الالتزام بالوصفة (20%)، وقلة التوقفات (10%)."
              )}
            </p>
          </div>
          {bench.recipes.length === 0 ? (
            <div className="py-8 text-center text-xs text-outline">
              {l("No telemetry recipe summaries available yet.", "لا توجد ملخصات وصفات قياس متاحة بعد.")}
            </div>
          ) : (
            <div className="overflow-x-auto rounded-lg bg-surface-container-lowest border border-outline-variant/40">
              <table className="w-full text-start border-collapse text-xs font-mono">
                <thead>
                  <tr className="bg-surface-container-low text-outline text-[10px] uppercase">
                    <th className="px-3 py-2 text-start">{l("Stone Variety", "نوع الحجر")}</th>
                    <th className="px-2.5 py-2 text-center">{l("Line Speed Profile", "نطاق سرعة السلك")}</th>
                    <th className="px-2.5 py-2 text-end">{l("Ops", "العمليات")}</th>
                    <th className="px-2.5 py-2 text-end">{l("Avg Speed", "السرعة")}</th>
                    <th className="px-2.5 py-2 text-end">{l("Wire m/m²", "السلك")}</th>
                    <th className="px-2.5 py-2 text-end">{l("Adherence", "الالتزام")}</th>
                    <th className="px-2.5 py-2 text-end">{l("Stops/Op", "التوقفات")}</th>
                    <th className="px-2.5 py-2 text-end">{l("Score", "التقييم")}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-outline-variant/30">
                  {bench.recipes.map((r) => (
                    <tr key={r.recipeKey} className={r.isBestPractice ? "bg-tertiary/8" : "hover:bg-surface-container-high/30"}>
                      <td className="px-3 py-2.5 font-sans font-semibold text-on-surface flex items-center gap-1.5">
                        {r.isBestPractice && (
                          <span className="px-1.5 py-0.5 rounded bg-tertiary/20 text-tertiary text-[9px] font-mono font-bold uppercase">
                            ★ {l("BEST", "الأمثل")}
                          </span>
                        )}
                        <span>{r.stoneName}</span>
                      </td>
                      <td className="px-2.5 py-2.5 text-center font-bold text-secondary">{r.speedBracketM_S}</td>
                      <td className="px-2.5 py-2.5 text-end">{r.opsCount}</td>
                      <td className="px-2.5 py-2.5 text-end font-semibold">{r.avgSpeedM2H?.toFixed(2) ?? "—"} m²/h</td>
                      <td className="px-2.5 py-2.5 text-end">{r.avgWirePerM2?.toFixed(2) ?? "—"}</td>
                      <td className="px-2.5 py-2.5 text-end">{r.avgAdherencePct !== null ? `${r.avgAdherencePct.toFixed(1)}%` : "—"}</td>
                      <td className="px-2.5 py-2.5 text-end">{r.avgStopsPerOp !== null ? r.avgStopsPerOp.toFixed(1) : "—"}</td>
                      <td className="px-2.5 py-2.5 text-end font-bold text-tertiary">{r.compositeScore}/100</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
