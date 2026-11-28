import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getCurrentProfile } from "@/lib/auth";
import { createUserServerClient } from "@/lib/supabase/server";
import { getMachinesRegistry, getPlatformConfig } from "@/lib/platform-config-server";
import { formatMoney } from "@/lib/platform-config";
import { fmt, fmtDate, fmtInt, type OperationKpiRow } from "@/lib/kpi";
import { computeWireDetailMetrics } from "@/lib/wire-metrics";
import { evaluateKpiTarget, ragPrintBadgeClasses } from "@/lib/analytics/targets";
import {
  getReportTemplate,
  isReportLangMode,
  isReportOrientation,
  type ReportLangMode,
  type ReportOrientation,
} from "@/lib/reports/registry";
import { loadReportDataset } from "@/lib/reports/queries";
import BilingualReportLayout, {
  BilingualHeading,
  PrintSvgBarChart,
  bi,
} from "@/app/components/report/BilingualReportLayout";

export const dynamic = "force-dynamic";

type PrintSearchParams = {
  range?: string;
  from?: string;
  to?: string;
  machine?: string;
  wire?: string;
  lang?: string;
  orientation?: string;
};

export async function generateMetadata({
  params,
  searchParams,
}: {
  params: Promise<{ template: string }>;
  searchParams: Promise<PrintSearchParams>;
}): Promise<Metadata> {
  const [{ template }, query] = await Promise.all([params, searchParams]);
  const meta = getReportTemplate(template);
  const config = await getPlatformConfig();
  const wireSuffix =
    template === "wire-operations" && query.wire && query.wire !== "all"
      ? ` — ${query.wire}`
      : "";
  return {
    title: meta
      ? `${meta.titleEn}${wireSuffix} | ${config.company_name}`
      : `Report | ${config.company_name}`,
  };
}

function KpiBox({
  labelEn,
  labelAr,
  value,
  sub,
  mode,
  ragStatus,
}: {
  labelEn: string;
  labelAr: string;
  value: string;
  sub?: string;
  mode: ReportLangMode;
  ragStatus?: "green" | "amber" | "red" | "neutral";
}) {
  return (
    <div className="report-avoid-break p-2.5 rounded border border-slate-200 bg-slate-50 space-y-0.5">
      <div className="flex items-center justify-between gap-1">
        <span className="text-[9px] font-bold uppercase text-slate-500">
          {bi(labelEn, labelAr, mode)}
        </span>
        {ragStatus && ragStatus !== "neutral" && (
          <span
            className={`px-1.5 py-0.2 rounded text-[8px] font-bold uppercase ${ragPrintBadgeClasses(
              ragStatus
            )}`}
          >
            {ragStatus === "green"
              ? bi("OK", "مطابق", mode)
              : ragStatus === "amber"
                ? bi("Watch", "متابعة", mode)
                : bi("Alert", "تنبيه", mode)}
          </span>
        )}
      </div>
      <div className="font-mono text-base font-extrabold text-slate-950" dir="ltr">
        {value}
      </div>
      {sub && <div className="text-[9px] font-mono text-slate-500">{sub}</div>}
    </div>
  );
}

export default async function ReportPrintPage({
  params,
  searchParams,
}: {
  params: Promise<{ template: string }>;
  searchParams: Promise<PrintSearchParams>;
}) {
  const [{ template }, query, profile, supabase, config, machines] = await Promise.all([
    params,
    searchParams,
    getCurrentProfile(),
    createUserServerClient(),
    getPlatformConfig(),
    getMachinesRegistry(),
  ]);

  const meta = getReportTemplate(template);
  if (!meta) notFound();

  const langMode: ReportLangMode = isReportLangMode(query.lang)
    ? query.lang
    : "bilingual";
  const orientation: ReportOrientation = isReportOrientation(query.orientation)
    ? query.orientation
    : meta.defaultOrientation;

  const data = await loadReportDataset({
    supabase,
    config,
    machines,
    filters: {
      range: query.range,
      from: query.from,
      to: query.to,
      machine: query.machine,
    },
  });

  const nowIso = new Date().toISOString();
  const stamp = nowIso.slice(0, 10).replaceAll("-", "");
  const selectedWire =
    meta.id === "wire-operations" && query.wire && query.wire !== "all"
      ? query.wire.trim()
      : null;
  const docRef = selectedWire
    ? `${meta.docCode}-${selectedWire}-${stamp}`
    : `${meta.docCode}-${stamp}`;
  const generatedBy = profile?.full_name || profile?.role || "Plant User";
  const loc = config.localization_config;
  const kpiCfg = config.kpi_config;
  const sc = data.scorecard;

  const resolvedTitleEn = selectedWire
    ? `${meta.titleEn} — ${selectedWire}`
    : meta.titleEn;
  const resolvedTitleAr = selectedWire
    ? `${meta.titleAr} — ${selectedWire}`
    : meta.titleAr;

  // Per-wire grouped metrics for the "wire-operations" template
  const wireGroups =
    meta.id === "wire-operations"
      ? (() => {
          const grouped = new Map<string, OperationKpiRow[]>();
          for (const op of data.ops) {
            const serial = op.wire_serial?.trim();
            if (!serial) continue;
            if (selectedWire && serial !== selectedWire) continue;
            const list = grouped.get(serial) ?? [];
            list.push(op);
            grouped.set(serial, list);
          }
          if (selectedWire && !grouped.has(selectedWire)) {
            grouped.set(selectedWire, []);
          }
          const wireInfoMap = new Map(data.wires.map((w) => [w.serial, w]));
          return Array.from(grouped.entries())
            .map(([serial, wireOps]) => ({
              serial,
              info: wireInfoMap.get(serial) ?? null,
              metrics: computeWireDetailMetrics(wireOps, data.inOpStopsByOp),
            }))
            .sort(
              (a, b) =>
                b.metrics.totalProductionM2 - a.metrics.totalProductionM2
            );
        })()
      : [];

  return (
    <BilingualReportLayout
      config={config}
      docRef={docRef}
      docCode={meta.docCode}
      titleEn={resolvedTitleEn}
      titleAr={resolvedTitleAr}
      subtitleEn={meta.descEn}
      subtitleAr={meta.descAr}
      periodLabel={data.periodLabel}
      machineLabel={data.machineLabel}
      generatedBy={generatedBy}
      generatedAt={nowIso.replace("T", " ").slice(0, 16) + " UTC"}
      langMode={langMode}
      orientation={orientation}
    >
      {/* 1. DAILY PRODUCTION & SHIFT REPORT */}
      {meta.id === "daily-production" && (
        <>
          <section className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            <KpiBox labelEn="Completed Cuts" labelAr="العمليات المكتملة" value={fmtInt(data.summary.completedOperations)} sub={`${data.ops.length} total`} mode={langMode} />
            <KpiBox labelEn="Total Sawn Area" labelAr="إجمالي المساحة" value={fmt(data.summary.totalAreaM2, 1, "m²")} sub={`${fmtInt(data.summary.totalSlabs)} slabs`} mode={langMode} />
            <KpiBox
              labelEn="Avg Cutting Speed"
              labelAr="متوسط سرعة النشر"
              value={fmt(data.summary.outputRateM2H, 2, "m²/h")}
              sub={`Target ${kpiCfg.target_rate_m2_h}`}
              mode={langMode}
              ragStatus={evaluateKpiTarget(data.summary.outputRateM2H, kpiCfg.target_rate_m2_h, "higher").status}
            />
            <KpiBox
              labelEn="Working Utilization"
              labelAr="نسبة التشغيل"
              value={fmt(data.summary.workingUtilizationPct, 1, "%")}
              sub={`${fmt(data.summary.totalHours, 1, "h")} cut`}
              mode={langMode}
              ragStatus={evaluateKpiTarget(data.summary.workingUtilizationPct, kpiCfg.utilization_target_pct, "higher").status}
            />
          </section>

          {data.benchmarking.shifts.length > 0 && (
            <section>
              <BilingualHeading en="Shift Output Breakdown" ar="ملخص الإنتاج حسب الورديات" mode={langMode} />
              <table className="w-full text-[10px] font-mono border border-slate-300">
                <thead>
                  <tr className="bg-slate-900 text-white">
                    <th className="px-2 py-1.5 text-start">{bi("Shift", "الوردية", langMode)}</th>
                    <th className="px-2 py-1.5 text-end">{bi("Logs", "السجلات", langMode)}</th>
                    <th className="px-2 py-1.5 text-end">{bi("Hours", "الساعات", langMode)}</th>
                    <th className="px-2 py-1.5 text-end">{bi("Area (m²)", "المساحة", langMode)}</th>
                    <th className="px-2 py-1.5 text-end">{bi("Speed (m²/h)", "السرعة", langMode)}</th>
                    <th className="px-2 py-1.5 text-end">{bi("Util %", "الاستغلال %", langMode)}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {data.benchmarking.shifts.map((s) => (
                    <tr key={s.shiftCode}>
                      <td className="px-2 py-1.5 font-sans font-semibold">{s.shiftName}</td>
                      <td className="px-2 py-1.5 text-end">{s.logsCount}</td>
                      <td className="px-2 py-1.5 text-end">{s.totalHours}</td>
                      <td className="px-2 py-1.5 text-end font-bold">{s.proportionalAreaM2}</td>
                      <td className="px-2 py-1.5 text-end">{s.speedM2H?.toFixed(2) ?? "—"}</td>
                      <td className="px-2 py-1.5 text-end">{s.utilizationPct?.toFixed(1) ?? "—"}%</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </section>
          )}

          <section>
            <BilingualHeading en="Operations Production Ledger" ar="سجل عمليات النشر التفصيلي" mode={langMode} badge={`${data.ops.slice(0, 60).length} / ${data.ops.length}`} />
            <table className="w-full text-[10px] font-mono border border-slate-300">
              <thead>
                <tr className="bg-slate-900 text-white">
                  <th className="px-2 py-1.5 text-start">OP #</th>
                  <th className="px-2 py-1.5 text-start">{bi("Started", "البداية", langMode)}</th>
                  <th className="px-2 py-1.5 text-start">{bi("Saw", "المنشار", langMode)}</th>
                  <th className="px-2 py-1.5 text-start">{bi("Stone", "الحجر", langMode)}</th>
                  <th className="px-2 py-1.5 text-start">{bi("Operator", "المشغل", langMode)}</th>
                  <th className="px-2 py-1.5 text-end">{bi("Hours", "ساعات", langMode)}</th>
                  <th className="px-2 py-1.5 text-end">{bi("Slabs", "ألواح", langMode)}</th>
                  <th className="px-2 py-1.5 text-end">{bi("Area m²", "المساحة", langMode)}</th>
                  <th className="px-2 py-1.5 text-end">{bi("m²/h", "السرعة", langMode)}</th>
                  <th className="px-2 py-1.5 text-end">{bi("Wire m/m²", "السلك", langMode)}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {data.ops.slice(0, 60).map((op) => (
                  <tr key={op.operation_id}>
                    <td className="px-2 py-1 font-bold">#{op.operation_id}</td>
                    <td className="px-2 py-1" dir="ltr">{fmtDate(op.started_at)}</td>
                    <td className="px-2 py-1">{op.machine_code}</td>
                    <td className="px-2 py-1 font-sans">{op.stone_names || "—"}</td>
                    <td className="px-2 py-1 font-sans">{op.operator_start || "—"}</td>
                    <td className="px-2 py-1 text-end">{fmt(op.hours, 2)}</td>
                    <td className="px-2 py-1 text-end">{fmtInt(op.slabs)}</td>
                    <td className="px-2 py-1 text-end font-bold">{fmt(op.area_m2, 1)}</td>
                    <td className="px-2 py-1 text-end">{fmt(op.rate_m2_h, 2)}</td>
                    <td className="px-2 py-1 text-end">{fmt(op.line_per_m2, 2)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
        </>
      )}

      {/* 2. EXECUTIVE MANAGEMENT SUMMARY */}
      {meta.id === "management-summary" && (
        <>
          <section className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            <KpiBox labelEn="OEE" labelAr="الفعالية الكلية" value={fmt(sc.oeePct, 1, "%")} sub={`Target ${kpiCfg.oee_target_pct}%`} mode={langMode} ragStatus={evaluateKpiTarget(sc.oeePct, kpiCfg.oee_target_pct, "higher").status} />
            <KpiBox labelEn="Full Cost / m²" labelAr="التكلفة الكلية / m²" value={formatMoney(sc.fullCostPerM2, loc)} sub={`Limit ${formatMoney(kpiCfg.max_cost_per_m2, loc)}`} mode={langMode} ragStatus={evaluateKpiTarget(sc.fullCostPerM2, kpiCfg.max_cost_per_m2, "lower").status} />
            <KpiBox labelEn="On-Time Delivery" labelAr="التسليم في الموعد" value={fmt(sc.otdPct, 1, "%")} sub={`Target ${kpiCfg.otd_target_pct}%`} mode={langMode} ragStatus={evaluateKpiTarget(sc.otdPct, kpiCfg.otd_target_pct, "higher").status} />
            <KpiBox labelEn="Projected Month Output" labelAr="الإنتاج الشهري المتوقع" value={`${data.forecasts.monthlyOutput.projectedMonthEndM2.toLocaleString()} m²`} sub={`Target ${kpiCfg.monthly_area_target_m2} m²`} mode={langMode} ragStatus={evaluateKpiTarget(data.forecasts.monthlyOutput.projectedMonthEndM2, kpiCfg.monthly_area_target_m2, "higher").status} />
          </section>

          <section>
            <BilingualHeading en="Period Comparisons (WoW · MoM · YTD)" ar="مقارنات الأداء الزمنية (أسبوعي · شهري · سنوي)" mode={langMode} />
            <table className="w-full text-[10px] font-mono border border-slate-300">
              <thead>
                <tr className="bg-slate-900 text-white">
                  <th className="px-2.5 py-1.5 text-start">{bi("Period", "الفترة", langMode)}</th>
                  <th className="px-2 py-1.5 text-end">{bi("Area (m²)", "المساحة", langMode)}</th>
                  <th className="px-2 py-1.5 text-end">{bi("Area Δ%", "تغير المساحة", langMode)}</th>
                  <th className="px-2 py-1.5 text-end">{bi("Speed (m²/h)", "السرعة", langMode)}</th>
                  <th className="px-2 py-1.5 text-end">{bi("Cost / m²", "التكلفة", langMode)}</th>
                  <th className="px-2 py-1.5 text-end">{bi("kWh / m²", "الطاقة", langMode)}</th>
                  <th className="px-2 py-1.5 text-end">{bi("Wire m/m²", "السلك", langMode)}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {(["wow", "mom", "ytd"] as const).map((k) => {
                  const p = data.trends[k];
                  return (
                    <tr key={k}>
                      <td className="px-2.5 py-1.5 font-sans font-bold">{p.currentLabel} vs {p.previousLabel}</td>
                      <td className="px-2 py-1.5 text-end font-bold">{fmt(p.areaM2.current, 1)}</td>
                      <td className="px-2 py-1.5 text-end">{p.areaM2.deltaPct !== null ? `${p.areaM2.deltaPct >= 0 ? "+" : ""}${p.areaM2.deltaPct.toFixed(1)}%` : "—"}</td>
                      <td className="px-2 py-1.5 text-end">{fmt(p.rateM2H.current, 2)}</td>
                      <td className="px-2 py-1.5 text-end">{formatMoney(p.costPerM2.current, loc)}</td>
                      <td className="px-2 py-1.5 text-end">{fmt(p.kwhPerM2.current, 2)}</td>
                      <td className="px-2 py-1.5 text-end">{fmt(p.wirePerM2.current, 2)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </section>

          <section className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <PrintSvgBarChart
              titleEn="Top Downtime Causes (Hours)"
              titleAr="أبرز أسباب التوقفات (ساعات)"
              mode={langMode}
              unit="h"
              rows={data.downtimePareto.items.map((it) => ({
                label: it.category,
                value: it.value,
                highlight: it.isVital80,
                extra: `(${it.sharePct}%)`,
              }))}
            />
            <PrintSvgBarChart
              titleEn="Defects & Aborts Pareto (Slabs)"
              titleAr="باريتو العيوب والعمليات الملغاة (ألواح)"
              mode={langMode}
              unit="slabs"
              rows={data.defectPareto.items.map((it) => ({
                label: it.category,
                value: it.value,
                highlight: it.isVital80,
                extra: `(${it.sharePct}%)`,
              }))}
            />
          </section>
        </>
      )}

      {/* 3. OPERATOR, MACHINE, SHIFT & RECIPE BENCHMARK */}
      {meta.id === "operator-benchmark" && (
        <>
          <section>
            <BilingualHeading en="Hardness-Normalized Operator Ranking" ar="تصنيف المشغلين المعاير بصلابة الحجر" mode={langMode} badge={`Fleet H:${data.benchmarking.fleetAvgHardness}`} />
            <table className="w-full text-[10px] font-mono border border-slate-300">
              <thead>
                <tr className="bg-slate-900 text-white">
                  <th className="px-2 py-1.5 text-center">#</th>
                  <th className="px-2 py-1.5 text-start">{bi("Operator", "المشغل", langMode)}</th>
                  <th className="px-2 py-1.5 text-end">{bi("Ops", "عمليات", langMode)}</th>
                  <th className="px-2 py-1.5 text-end">{bi("Area m²", "المساحة", langMode)}</th>
                  <th className="px-2 py-1.5 text-end">{bi("Raw m²/h", "السرعة الفعلية", langMode)}</th>
                  <th className="px-2 py-1.5 text-center">{bi("Avg H", "الصلابة", langMode)}</th>
                  <th className="px-2 py-1.5 text-end">{bi("Norm m²/h", "السرعة المعايرة", langMode)}</th>
                  <th className="px-2 py-1.5 text-end">{bi("Adherence", "الالتزام", langMode)}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {data.benchmarking.operators.map((op) => (
                  <tr key={op.operatorName}>
                    <td className="px-2 py-1.5 text-center font-bold">#{op.rank}</td>
                    <td className="px-2 py-1.5 font-sans font-semibold">{op.operatorName}</td>
                    <td className="px-2 py-1.5 text-end">{op.opsCount}</td>
                    <td className="px-2 py-1.5 text-end">{op.totalAreaM2}</td>
                    <td className="px-2 py-1.5 text-end">{fmt(op.rawSpeedM2H, 2)}</td>
                    <td className="px-2 py-1.5 text-center">{op.avgHardness ?? "—"}</td>
                    <td className="px-2 py-1.5 text-end font-bold">{fmt(op.normalizedSpeedM2H, 2)}</td>
                    <td className="px-2 py-1.5 text-end">{op.avgAdherencePct !== null ? `${op.avgAdherencePct.toFixed(1)}%` : "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>

          <section>
            <BilingualHeading en="Best-Practice Cutting Recipes" ar="أفضل إعدادات وصفات النشر" mode={langMode} />
            <table className="w-full text-[10px] font-mono border border-slate-300">
              <thead>
                <tr className="bg-slate-900 text-white">
                  <th className="px-2 py-1.5 text-start">{bi("Stone", "الحجر", langMode)}</th>
                  <th className="px-2 py-1.5 text-center">{bi("Line Speed Profile", "سرعة السلك", langMode)}</th>
                  <th className="px-2 py-1.5 text-end">{bi("Ops", "عمليات", langMode)}</th>
                  <th className="px-2 py-1.5 text-end">{bi("Avg m²/h", "السرعة", langMode)}</th>
                  <th className="px-2 py-1.5 text-end">{bi("Wire m/m²", "السلك", langMode)}</th>
                  <th className="px-2 py-1.5 text-end">{bi("Score", "التقييم", langMode)}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {data.benchmarking.recipes.slice(0, 20).map((r) => (
                  <tr key={r.recipeKey} className={r.isBestPractice ? "bg-emerald-50" : ""}>
                    <td className="px-2 py-1.5 font-sans font-semibold">{r.isBestPractice ? "★ " : ""}{r.stoneName}</td>
                    <td className="px-2 py-1.5 text-center font-bold">{r.speedBracketM_S}</td>
                    <td className="px-2 py-1.5 text-end">{r.opsCount}</td>
                    <td className="px-2 py-1.5 text-end">{fmt(r.avgSpeedM2H, 2)}</td>
                    <td className="px-2 py-1.5 text-end">{fmt(r.avgWirePerM2, 2)}</td>
                    <td className="px-2 py-1.5 text-end font-bold">{r.compositeScore}/100</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
        </>
      )}

      {/* 4. MACHINE RELIABILITY & PREDICTIVE MAINTENANCE */}
      {meta.id === "machine-reliability" && (
        <>
          <section className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            <KpiBox labelEn="MTBF" labelAr="متوسط الزمن بين الأعطال" value={fmt(sc.mtbfHours, 1, "h")} sub={`Target ≥ ${kpiCfg.min_mtbf_hours}h`} mode={langMode} ragStatus={evaluateKpiTarget(sc.mtbfHours, kpiCfg.min_mtbf_hours, "higher").status} />
            <KpiBox labelEn="MTTR" labelAr="متوسط زمن الإصلاح" value={fmt(sc.mttrHours, 1, "h")} sub={`Limit ≤ ${kpiCfg.max_mttr_hours}h`} mode={langMode} ragStatus={evaluateKpiTarget(sc.mttrHours, kpiCfg.max_mttr_hours, "lower").status} />
            <KpiBox labelEn="PM Compliance" labelAr="الالتزام بالوقائية" value={fmt(sc.pmCompliancePct, 0, "%")} sub={`Planned ${fmt(sc.plannedMaintRatioPct, 0, "%")}`} mode={langMode} />
            <KpiBox labelEn="Soonest Motor Service" labelAr="أقرب صيانة محرك" value={data.predictive.soonestServiceDays !== null ? `${data.predictive.soonestServiceDays}d` : "Stable"} sub={data.predictive.soonestMotor ?? "All nominal"} mode={langMode} ragStatus={data.predictive.urgentCount > 0 ? "red" : data.predictive.watchCount > 0 ? "amber" : "green"} />
          </section>

          <PrintSvgBarChart
            titleEn="Downtime Root-Cause Pareto (80/20)"
            titleAr="تحليل باريتو لأسباب التوقفات (80/20)"
            mode={langMode}
            unit="h"
            rows={data.downtimePareto.items.map((it) => ({
              label: it.category,
              value: it.value,
              highlight: it.isVital80,
              extra: `(${it.cumulativePct}% cum)`,
            }))}
          />

          <section>
            <BilingualHeading en="Predictive Maintenance: Motor Temp & Torque Forecast" ar="الصيانة التنبؤية: توقعات حرارة وعزم المحركات" mode={langMode} />
            <table className="w-full text-[10px] font-mono border border-slate-300">
              <thead>
                <tr className="bg-slate-900 text-white">
                  <th className="px-2 py-1.5 text-start">{bi("Machine / Motor", "الماكينة / المحرك", langMode)}</th>
                  <th className="px-2 py-1.5 text-end">{bi("Latest Temp", "أحدث حرارة", langMode)}</th>
                  <th className="px-2 py-1.5 text-end">{bi("Temp Slope", "الميل اليومي", langMode)}</th>
                  <th className="px-2 py-1.5 text-end">{bi("Latest Torque", "أحدث عزم", langMode)}</th>
                  <th className="px-2 py-1.5 text-end">{bi("Days-to-Service", "أيام للصيانة", langMode)}</th>
                  <th className="px-2 py-1.5 text-center">{bi("Risk", "المخاطر", langMode)}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {data.predictive.motors.map((m) => (
                  <tr key={`${m.machineCode}-${m.motor}`}>
                    <td className="px-2 py-1.5 font-sans font-semibold">{m.machineCode} · {m.motor}</td>
                    <td className="px-2 py-1.5 text-end">{m.latestTempC !== null ? `${m.latestTempC}°C` : "—"}</td>
                    <td className="px-2 py-1.5 text-end">{m.tempSlopeCPerDay !== null ? `${m.tempSlopeCPerDay >= 0 ? "+" : ""}${m.tempSlopeCPerDay}°/d` : "—"}</td>
                    <td className="px-2 py-1.5 text-end">{m.latestTorquePct !== null ? `${m.latestTorquePct}%` : "—"}</td>
                    <td className="px-2 py-1.5 text-end font-bold">{m.daysToService !== null ? `${m.daysToService}d` : "Stable"}</td>
                    <td className="px-2 py-1.5 text-center uppercase font-bold">{m.risk}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
        </>
      )}

      {/* 5. WIRE CONSUMPTION & STOCK FORECAST */}
      {meta.id === "wire-consumption" && (
        <>
          <section className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            <KpiBox labelEn="Wire Stock On Hand" labelAr="مخزون السلك المتاح" value={`${data.forecasts.wireStock.totalWireStockM.toLocaleString()} m`} sub={`Min ${data.forecasts.wireStock.minLevelM} m`} mode={langMode} />
            <KpiBox labelEn="Daily Wire Burn" labelAr="الاستهلاك اليومي" value={data.forecasts.wireStock.dailyWireBurnM ? `${data.forecasts.wireStock.dailyWireBurnM} m/d` : "—"} mode={langMode} />
            <KpiBox labelEn="Runway to Stockout" labelAr="أيام تغطية المخزون" value={data.forecasts.wireStock.daysUntilStockout !== null ? `${data.forecasts.wireStock.daysUntilStockout} d` : "—"} sub={`Reorder: ${data.forecasts.wireStock.projectedReorderDate ?? "—"}`} mode={langMode} ragStatus={data.forecasts.wireStock.status === "critical" ? "red" : data.forecasts.wireStock.status === "warning" ? "amber" : "green"} />
            <KpiBox labelEn="Fleet Wire Intensity" labelAr="معدل استهلاك السلك" value={fmt(sc.wirePerM2, 2, "m/m²")} sub={`Limit ≤ ${kpiCfg.max_wire_per_m2}`} mode={langMode} ragStatus={evaluateKpiTarget(sc.wirePerM2, kpiCfg.max_wire_per_m2, "lower").status} />
          </section>

          <section>
            <BilingualHeading en="Diamond Wire Fleet Ledger & Remaining Life" ar="سجل الأسلاك الماسية والعمر المتبقي للخرز" mode={langMode} />
            <table className="w-full text-[10px] font-mono border border-slate-300">
              <thead>
                <tr className="bg-slate-900 text-white">
                  <th className="px-2 py-1.5 text-start">{bi("Serial", "الرقم التسلسلي", langMode)}</th>
                  <th className="px-2 py-1.5 text-center">{bi("Status", "الحالة", langMode)}</th>
                  <th className="px-2 py-1.5 text-end">{bi("Ops", "العمليات", langMode)}</th>
                  <th className="px-2 py-1.5 text-end">{bi("Area m²", "المساحة", langMode)}</th>
                  <th className="px-2 py-1.5 text-end">{bi("Used m", "المستهلك", langMode)}</th>
                  <th className="px-2 py-1.5 text-end">{bi("m/m²", "المعدل", langMode)}</th>
                  <th className="px-2 py-1.5 text-end">{bi("Bead mm", "قطر الخرز", langMode)}</th>
                  <th className="px-2 py-1.5 text-end">{bi("Life %", "العمر %", langMode)}</th>
                  <th className="px-2 py-1.5 text-end">{bi("Est Rem m²", "المتبقي المتوقع", langMode)}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {data.wires.map((w) => (
                  <tr key={w.serial}>
                    <td className="px-2 py-1.5 font-bold">{w.serial}</td>
                    <td className="px-2 py-1.5 text-center uppercase">{w.status}</td>
                    <td className="px-2 py-1.5 text-end">{w.opsCount}</td>
                    <td className="px-2 py-1.5 text-end">{w.totalAreaM2}</td>
                    <td className="px-2 py-1.5 text-end">{w.totalLineM}</td>
                    <td className="px-2 py-1.5 text-end font-bold">{fmt(w.wirePerM2, 2)}</td>
                    <td className="px-2 py-1.5 text-end">{fmt(w.currentBeadMm, 2)}</td>
                    <td className="px-2 py-1.5 text-end font-bold">{w.lifeRemainingPct}%</td>
                    <td className="px-2 py-1.5 text-end">{w.estRemainingM2 ?? "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
        </>
      )}

      {/* 5B. DIAMOND WIRE OPERATIONS & HOURS LEDGER */}
      {meta.id === "wire-operations" && (
        <>
          {wireGroups.length === 0 ? (
            <div className="p-6 text-center text-xs text-slate-500 border border-slate-200 rounded">
              {bi(
                "No wire operations found for the selected filter period.",
                "لا توجد عمليات أسلاك مسجلة في الفترة المختارة.",
                langMode
              )}
            </div>
          ) : (
            <>
              {/* Fleet overview when printing all wires */}
              {!selectedWire && wireGroups.length > 1 && (
                <>
                  {(() => {
                    const fleetArea = wireGroups.reduce(
                      (a, g) => a + g.metrics.totalProductionM2,
                      0
                    );
                    const fleetSlabs = wireGroups.reduce(
                      (a, g) => a + g.metrics.totalSlabs,
                      0
                    );
                    const fleetOps = wireGroups.reduce(
                      (a, g) => a + g.metrics.operationsCount,
                      0
                    );
                    const fleetTotalH = wireGroups.reduce(
                      (a, g) => a + g.metrics.totalHoursWithStops,
                      0
                    );
                    const fleetStopH = wireGroups.reduce(
                      (a, g) => a + g.metrics.totalStopHours,
                      0
                    );
                    const fleetStopCnt = wireGroups.reduce(
                      (a, g) => a + g.metrics.totalStopCount,
                      0
                    );
                    const fleetNetH = wireGroups.reduce(
                      (a, g) => a + g.metrics.netHoursWithoutStops,
                      0
                    );
                    const fleetEff =
                      fleetTotalH > 0 ? (fleetNetH / fleetTotalH) * 100 : null;
                    const fleetNetRate =
                      fleetNetH > 0 && fleetArea > 0 ? fleetArea / fleetNetH : null;

                    return (
                      <>
                        <section className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                          <KpiBox
                            labelEn="Total Production"
                            labelAr="إجمالي الإنتاج"
                            value={fmt(fleetArea, 2, "m²")}
                            sub={`${wireGroups.length} wires · ${fmtInt(fleetOps)} ops · ${fmtInt(fleetSlabs)} slabs`}
                            mode={langMode}
                          />
                          <KpiBox
                            labelEn="Total Hours (With Stops)"
                            labelAr="إجمالي الساعات (بالتوقفات)"
                            value={fmt(fleetTotalH, 2, "h")}
                            sub={
                              fleetTotalH > 0
                                ? `Gross ${fmt(fleetArea / fleetTotalH, 2, "m²/h")}`
                                : undefined
                            }
                            mode={langMode}
                          />
                          <KpiBox
                            labelEn="Net Hours (Without Stops)"
                            labelAr="ساعات التشغيل (بدون توقفات)"
                            value={fmt(fleetNetH, 2, "h")}
                            sub={`${fmt(fleetEff, 1)}% active · ${fmt(fleetNetRate, 2, "m²/h")}`}
                            mode={langMode}
                          />
                          <KpiBox
                            labelEn="In-Operation Stops"
                            labelAr="إجمالي التوقفات"
                            value={fmt(fleetStopH, 2, "h")}
                            sub={`${fmt(fleetStopH * 60, 0)} min · ${fmtInt(fleetStopCnt)} stops`}
                            mode={langMode}
                          />
                        </section>

                        <section>
                          <BilingualHeading
                            en="All Diamond Wires Summary"
                            ar="ملخص أداء جميع الأسلاك الماسية"
                            mode={langMode}
                            badge={`${wireGroups.length} WIRES`}
                          />
                          <table className="w-full text-[10px] font-mono border border-slate-300">
                            <thead>
                              <tr className="bg-slate-900 text-white">
                                <th className="px-2 py-1.5 text-start">{bi("Wire Serial", "رقم السلك", langMode)}</th>
                                <th className="px-2 py-1.5 text-center">{bi("Status", "الحالة", langMode)}</th>
                                <th className="px-2 py-1.5 text-end">{bi("Ops", "العمليات", langMode)}</th>
                                <th className="px-2 py-1.5 text-end">{bi("Slabs", "الألواح", langMode)}</th>
                                <th className="px-2 py-1.5 text-end">{bi("Production m²", "الإنتاج m²", langMode)}</th>
                                <th className="px-2 py-1.5 text-end">{bi("Total h (w/ Stops)", "إجمالي بالتوقفات", langMode)}</th>
                                <th className="px-2 py-1.5 text-end">{bi("Stops h", "التوقفات", langMode)}</th>
                                <th className="px-2 py-1.5 text-end">{bi("Net h (No Stops)", "صافي بدون توقفات", langMode)}</th>
                                <th className="px-2 py-1.5 text-end">{bi("Net m²/h", "المعدل الصافي", langMode)}</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-200">
                              {wireGroups.map((g) => (
                                <tr key={g.serial}>
                                  <td className="px-2 py-1.5 font-bold" dir="ltr">{g.serial}</td>
                                  <td className="px-2 py-1.5 text-center uppercase">{g.info?.status ?? "ACTIVE"}</td>
                                  <td className="px-2 py-1.5 text-end">{fmtInt(g.metrics.operationsCount)}</td>
                                  <td className="px-2 py-1.5 text-end">{fmtInt(g.metrics.totalSlabs)}</td>
                                  <td className="px-2 py-1.5 text-end font-bold">{fmt(g.metrics.totalProductionM2, 2)}</td>
                                  <td className="px-2 py-1.5 text-end">{fmt(g.metrics.totalHoursWithStops, 2, "h")}</td>
                                  <td className="px-2 py-1.5 text-end">{fmt(g.metrics.totalStopHours, 2, "h")}</td>
                                  <td className="px-2 py-1.5 text-end font-bold">{fmt(g.metrics.netHoursWithoutStops, 2, "h")}</td>
                                  <td className="px-2 py-1.5 text-end">{fmt(g.metrics.netRateM2H, 2)}</td>
                                </tr>
                              ))}
                            </tbody>
                            <tfoot>
                              <tr className="bg-slate-100 border-t-2 border-slate-400 font-bold">
                                <td colSpan={2} className="px-2 py-1.5 text-start font-sans uppercase">
                                  {bi("Total", "الإجمالي", langMode)}
                                </td>
                                <td className="px-2 py-1.5 text-end">{fmtInt(fleetOps)}</td>
                                <td className="px-2 py-1.5 text-end">{fmtInt(fleetSlabs)}</td>
                                <td className="px-2 py-1.5 text-end">{fmt(fleetArea, 2)}</td>
                                <td className="px-2 py-1.5 text-end">{fmt(fleetTotalH, 2, "h")}</td>
                                <td className="px-2 py-1.5 text-end">{fmt(fleetStopH, 2, "h")}</td>
                                <td className="px-2 py-1.5 text-end">{fmt(fleetNetH, 2, "h")}</td>
                                <td className="px-2 py-1.5 text-end">{fmt(fleetNetRate, 2)}</td>
                              </tr>
                            </tfoot>
                          </table>
                        </section>
                      </>
                    );
                  })()}
                </>
              )}

              {/* Dedicated section per wire */}
              {wireGroups.map((g, idx) => {
                const m = g.metrics;
                return (
                  <div
                    key={g.serial}
                    className={`space-y-3 ${
                      !selectedWire && (idx > 0 || wireGroups.length > 1)
                        ? "pt-4 border-t-2 border-slate-300 break-before-page"
                        : ""
                    }`}
                  >
                    <BilingualHeading
                      en={`Diamond Wire: ${g.serial}`}
                      ar={`السلك الماسي: ${g.serial}`}
                      mode={langMode}
                      badge={`${m.operationsCount} OPS · ${g.info?.status ?? "ACTIVE"}`}
                    />

                    <section className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                      <KpiBox
                        labelEn="Total Production"
                        labelAr="إجمالي الإنتاج"
                        value={fmt(m.totalProductionM2, 2, "m²")}
                        sub={`${fmtInt(m.totalSlabs)} slabs · ${fmtInt(m.operationsCount)} ops`}
                        mode={langMode}
                      />
                      <KpiBox
                        labelEn="Total Hours (With Stops)"
                        labelAr="إجمالي الساعات (بالتوقفات)"
                        value={fmt(m.totalHoursWithStops, 2, "h")}
                        sub={`Gross ${fmt(m.grossRateM2H, 2, "m²/h")}`}
                        mode={langMode}
                      />
                      <KpiBox
                        labelEn="Net Hours (Without Stops)"
                        labelAr="ساعات التشغيل (بدون توقفات)"
                        value={fmt(m.netHoursWithoutStops, 2, "h")}
                        sub={`${fmt(m.cuttingEfficiencyPct, 1)}% active · ${fmt(m.netRateM2H, 2, "m²/h")}`}
                        mode={langMode}
                      />
                      <KpiBox
                        labelEn="In-Operation Stops"
                        labelAr="التوقفات أثناء التشغيل"
                        value={fmt(m.totalStopHours, 2, "h")}
                        sub={`${fmt(m.totalStopMinutes, 0)} min · ${fmtInt(m.totalStopCount)} stops`}
                        mode={langMode}
                      />
                    </section>

                    <div className="report-avoid-break grid grid-cols-2 sm:grid-cols-5 gap-2 p-2.5 rounded border border-slate-200 bg-slate-50 font-mono text-[10px]">
                      <div>
                        <span className="text-slate-500 block font-sans">{bi("Est. Bead Ø", "قطر الخرز", langMode)}</span>
                        <strong dir="ltr">{fmt(g.info?.currentBeadMm, 2, "mm")}</strong>
                      </div>
                      <div>
                        <span className="text-slate-500 block font-sans">{bi("Remaining Life", "العمر المتبقي", langMode)}</span>
                        <strong dir="ltr">{g.info ? `${g.info.lifeRemainingPct}%` : "—"}</strong>
                      </div>
                      <div>
                        <span className="text-slate-500 block font-sans">{bi("Wire Used", "السلك المستهلك", langMode)}</span>
                        <strong dir="ltr">
                          {fmt(m.totalLineUsedM ?? g.info?.totalLineM, 1, "m")} ({fmt(m.linePerM2 ?? g.info?.wirePerM2, 2, "m/m²")})
                        </strong>
                      </div>
                      <div>
                        <span className="text-slate-500 block font-sans">{bi("Energy", "الطاقة", langMode)}</span>
                        <strong dir="ltr">{fmt(m.totalPowerKwh, 1, "kWh")}</strong>
                      </div>
                      <div>
                        <span className="text-slate-500 block font-sans">{bi("First → Last Use", "أول ← آخر استخدام", langMode)}</span>
                        <strong dir="ltr">
                          {fmtDate(m.firstUseAt).slice(0, 10)} → {fmtDate(m.lastUseAt).slice(0, 10)}
                        </strong>
                      </div>
                    </div>

                    <table className="w-full text-[10px] font-mono border border-slate-300">
                      <thead>
                        <tr className="bg-slate-900 text-white">
                          <th className="px-2 py-1.5 text-start">{bi("Op #", "العملية", langMode)}</th>
                          <th className="px-2 py-1.5 text-start">{bi("Started → Ended", "البداية ← النهاية", langMode)}</th>
                          <th className="px-2 py-1.5 text-start">{bi("Saw", "المنشار", langMode)}</th>
                          <th className="px-2 py-1.5 text-start">{bi("Stone / Blocks", "الحجر / الكتل", langMode)}</th>
                          <th className="px-2 py-1.5 text-end">{bi("Slabs", "الألواح", langMode)}</th>
                          <th className="px-2 py-1.5 text-end">{bi("Production m²", "الإنتاج m²", langMode)}</th>
                          <th className="px-2 py-1.5 text-end">{bi("Total h (w/ Stops)", "إجمالي بالتوقفات", langMode)}</th>
                          <th className="px-2 py-1.5 text-end">{bi("Stops", "التوقفات", langMode)}</th>
                          <th className="px-2 py-1.5 text-end">{bi("Net h (No Stops)", "صافي بدون توقفات", langMode)}</th>
                          <th className="px-2 py-1.5 text-end">{bi("Net m²/h", "المعدل", langMode)}</th>
                          <th className="px-2 py-1.5 text-center">{bi("Status", "الحالة", langMode)}</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-200">
                        {m.rows.length === 0 ? (
                          <tr>
                            <td colSpan={11} className="px-2 py-4 text-center text-slate-500 font-sans">
                              {bi("No operations recorded for this wire.", "لا توجد عمليات مسجلة لهذا السلك.", langMode)}
                            </td>
                          </tr>
                        ) : (
                          m.rows.map((row) => (
                            <tr key={row.op.operation_id}>
                              <td className="px-2 py-1.5 font-bold" dir="ltr">#{row.op.operation_id}</td>
                              <td className="px-2 py-1.5" dir="ltr">
                                {fmtDate(row.op.started_at)} → {fmtDate(row.op.ended_at)}
                              </td>
                              <td className="px-2 py-1.5" dir="ltr">{row.op.machine_code ?? "—"}</td>
                              <td className="px-2 py-1.5 font-sans">
                                {row.op.stone_names ?? "—"}
                                {row.op.block_nos ? ` (${row.op.block_nos})` : ""}
                              </td>
                              <td className="px-2 py-1.5 text-end">{fmtInt(row.op.slabs)}</td>
                              <td className="px-2 py-1.5 text-end font-bold">{fmt(row.op.area_m2, 2)}</td>
                              <td className="px-2 py-1.5 text-end">{fmt(row.totalHoursWithStops, 2, "h")}</td>
                              <td className="px-2 py-1.5 text-end">
                                {row.stopHours > 0
                                  ? `${fmt(row.stopHours, 2, "h")} (${row.stopCount}×)`
                                  : "0.00 h"}
                              </td>
                              <td className="px-2 py-1.5 text-end font-bold">{fmt(row.netHoursWithoutStops, 2, "h")}</td>
                              <td className="px-2 py-1.5 text-end">{fmt(row.netRateM2H, 2)}</td>
                              <td className="px-2 py-1.5 text-center uppercase">{row.op.status ?? "—"}</td>
                            </tr>
                          ))
                        )}
                      </tbody>
                      {m.rows.length > 0 && (
                        <tfoot>
                          <tr className="bg-slate-100 border-t-2 border-slate-400 font-bold">
                            <td colSpan={4} className="px-2 py-1.5 text-start font-sans uppercase">
                              {bi(`Total (${m.operationsCount} Ops)`, `الإجمالي (${m.operationsCount} عملية)`, langMode)}
                            </td>
                            <td className="px-2 py-1.5 text-end">{fmtInt(m.totalSlabs)}</td>
                            <td className="px-2 py-1.5 text-end">{fmt(m.totalProductionM2, 2, "m²")}</td>
                            <td className="px-2 py-1.5 text-end">{fmt(m.totalHoursWithStops, 2, "h")}</td>
                            <td className="px-2 py-1.5 text-end">
                              {fmt(m.totalStopHours, 2, "h")} ({fmtInt(m.totalStopCount)}×)
                            </td>
                            <td className="px-2 py-1.5 text-end">{fmt(m.netHoursWithoutStops, 2, "h")}</td>
                            <td className="px-2 py-1.5 text-end">{fmt(m.netRateM2H, 2)}</td>
                            <td />
                          </tr>
                        </tfoot>
                      )}
                    </table>
                  </div>
                );
              })}
            </>
          )}
        </>
      )}

      {/* 6. ORDER DELIVERY & ETA FORECAST */}
      {meta.id === "order-delivery" && (
        <>
          <section className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            <KpiBox labelEn="On-Time Delivery" labelAr="التسليم في الموعد" value={fmt(sc.otdPct, 1, "%")} sub={`Target ${kpiCfg.otd_target_pct}%`} mode={langMode} ragStatus={evaluateKpiTarget(sc.otdPct, kpiCfg.otd_target_pct, "higher").status} />
            <KpiBox labelEn="Avg Order Cycle" labelAr="متوسط دورة الطلب" value={fmt(sc.avgOrderCycleDays, 1, "days")} mode={langMode} />
            <KpiBox labelEn="Backlog Days" labelAr="أيام المتراكم" value={fmt(sc.backlogDays, 1, "days")} mode={langMode} />
            <KpiBox labelEn="Daily Capacity" labelAr="الطاقة اليومية" value={`${data.forecasts.plantDailyCapacityM2} m²/d`} mode={langMode} />
          </section>

          <section>
            <BilingualHeading en="Open Order Completion Forecasts (ETA)" ar="توقعات تواريخ إنجاز الطلبات المفتوحة" mode={langMode} />
            <table className="w-full text-[10px] font-mono border border-slate-300">
              <thead>
                <tr className="bg-slate-900 text-white">
                  <th className="px-2 py-1.5 text-start">{bi("Order #", "رقم الطلب", langMode)}</th>
                  <th className="px-2 py-1.5 text-start">{bi("Customer", "العميل", langMode)}</th>
                  <th className="px-2 py-1.5 text-end">{bi("Remaining m²", "المتبقي", langMode)}</th>
                  <th className="px-2 py-1.5 text-end">{bi("Est. Hours", "ساعات النشر", langMode)}</th>
                  <th className="px-2 py-1.5 text-center">{bi("Due Date", "التسليم", langMode)}</th>
                  <th className="px-2 py-1.5 text-center">{bi("Predicted ETA", "المتوقع", langMode)}</th>
                  <th className="px-2 py-1.5 text-center">{bi("Risk", "الحالة", langMode)}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {data.forecasts.orderEtas.map((o) => (
                  <tr key={o.orderId}>
                    <td className="px-2 py-1.5 font-bold">{o.orderNumber}</td>
                    <td className="px-2 py-1.5 font-sans">{o.customerName}</td>
                    <td className="px-2 py-1.5 text-end">{o.remainingAreaM2}</td>
                    <td className="px-2 py-1.5 text-end">{o.estimatedCutHours} h</td>
                    <td className="px-2 py-1.5 text-center">{o.dueDate ?? "—"}</td>
                    <td className="px-2 py-1.5 text-center font-bold">{o.predictedCompletionDate}</td>
                    <td className="px-2 py-1.5 text-center uppercase font-bold">{o.risk}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
        </>
      )}

      {/* 7. COST, MARGIN & STONE-THICKNESS MATRIX */}
      {meta.id === "cost-stone-matrix" && (
        <>
          <section className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            <KpiBox labelEn="Full Cost / m²" labelAr="التكلفة الكلية / m²" value={formatMoney(sc.fullCostPerM2, loc)} sub={`Limit ${formatMoney(kpiCfg.max_cost_per_m2, loc)}`} mode={langMode} ragStatus={evaluateKpiTarget(sc.fullCostPerM2, kpiCfg.max_cost_per_m2, "lower").status} />
            <KpiBox labelEn="Contribution / Saw-h" labelAr="الهامش / ساعة منشار" value={formatMoney(sc.contributionPerSawHour, loc, { decimals: 0 })} mode={langMode} />
            <KpiBox labelEn="Wire Cost Share" labelAr="حصة تكلفة السلك" value={fmt(sc.wireCostSharePct, 1, "%")} sub={`Wire/Op ${formatMoney(sc.wireCostPerOp, loc, { decimals: 0 })}`} mode={langMode} />
            <KpiBox labelEn="Block Yield" labelAr="معدل استخلاص الكتلة" value={fmt(sc.blockYieldM2PerM3, 1, "m²/m³")} sub={`Kerf ${fmt(sc.kerfLossPct, 1, "%")}`} mode={langMode} />
          </section>

          <section>
            <BilingualHeading en="Stone-Type × Thickness Performance Matrix" ar="مصفوفة أداء نوع الحجر × السماكة" mode={langMode} />
            <table className="w-full text-[10px] font-mono border border-slate-300">
              <thead>
                <tr className="bg-slate-900 text-white">
                  <th className="px-2 py-1.5 text-start">{bi("Stone", "نوع الحجر", langMode)}</th>
                  <th className="px-2 py-1.5 text-center">{bi("Thick", "السماكة", langMode)}</th>
                  <th className="px-2 py-1.5 text-end">{bi("Ops", "عمليات", langMode)}</th>
                  <th className="px-2 py-1.5 text-end">{bi("Area m²", "المساحة", langMode)}</th>
                  <th className="px-2 py-1.5 text-end">{bi("Speed m²/h", "السرعة", langMode)}</th>
                  <th className="px-2 py-1.5 text-end">{bi("Wire m/m²", "السلك", langMode)}</th>
                  <th className="px-2 py-1.5 text-end">{bi("kWh/m²", "الطاقة", langMode)}</th>
                  <th className="px-2 py-1.5 text-end">{bi("Cost / m²", "التكلفة", langMode)}</th>
                  <th className="px-2 py-1.5 text-end">{bi("Margin / m²", "الهامش", langMode)}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {data.stoneMatrix.map((r) => (
                  <tr key={r.key}>
                    <td className="px-2 py-1.5 font-sans font-semibold">{r.stoneName}</td>
                    <td className="px-2 py-1.5 text-center font-bold">{r.thicknessMm} mm</td>
                    <td className="px-2 py-1.5 text-end">{r.opsCount}</td>
                    <td className="px-2 py-1.5 text-end">{r.totalAreaM2}</td>
                    <td className="px-2 py-1.5 text-end font-bold">{fmt(r.speedM2H, 2)}</td>
                    <td className="px-2 py-1.5 text-end">{fmt(r.wirePerM2, 2)}</td>
                    <td className="px-2 py-1.5 text-end">{fmt(r.kwhPerM2, 2)}</td>
                    <td className="px-2 py-1.5 text-end">{formatMoney(r.costPerM2, loc)}</td>
                    <td className="px-2 py-1.5 text-end font-bold">{formatMoney(r.marginPerM2, loc)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
        </>
      )}

      {/* 8. ENERGY EFFICIENCY */}
      {meta.id === "energy-efficiency" && (
        <>
          <section className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
            <KpiBox labelEn="Total Energy Consumed" labelAr="إجمالي الطاقة المستهلكة" value={fmt(data.dailyEnergy.reduce((a, d) => a + d.kwh, 0), 0, "kWh")} mode={langMode} />
            <KpiBox labelEn="Energy Intensity" labelAr="كثافة الطاقة" value={fmt(sc.kwhPerM2, 2, "kWh/m²")} sub={`Limit ≤ ${kpiCfg.max_kwh_per_m2}`} mode={langMode} ragStatus={evaluateKpiTarget(sc.kwhPerM2, kpiCfg.max_kwh_per_m2, "lower").status} />
            <KpiBox labelEn="Total Power Cost" labelAr="إجمالي تكلفة الكهرباء" value={formatMoney(data.costs.reduce((a, c) => a + (c.power_cost ?? 0), 0), loc, { decimals: 0 })} mode={langMode} />
          </section>

          <PrintSvgBarChart
            titleEn="Daily Power Usage (Recent Active Days)"
            titleAr="الاستهلاك اليومي للكهرباء (أحدث الأيام)"
            mode={langMode}
            unit="kWh"
            rows={data.dailyEnergy.slice(-8).map((d) => ({
              label: d.date,
              value: d.kwh,
              extra: d.kwhPerM2 !== null ? `(${d.kwhPerM2} kWh/m²)` : "",
            }))}
          />

          <section>
            <BilingualHeading en="Daily Energy Log" ar="سجل الطاقة اليومي" mode={langMode} />
            <table className="w-full text-[10px] font-mono border border-slate-300">
              <thead>
                <tr className="bg-slate-900 text-white">
                  <th className="px-2 py-1.5 text-start">{bi("Date", "التاريخ", langMode)}</th>
                  <th className="px-2 py-1.5 text-end">{bi("Energy (kWh)", "الطاقة kWh", langMode)}</th>
                  <th className="px-2 py-1.5 text-end">{bi("Area (m²)", "المساحة", langMode)}</th>
                  <th className="px-2 py-1.5 text-end">{bi("Intensity (kWh/m²)", "الكثافة", langMode)}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {data.dailyEnergy.slice(-30).reverse().map((d) => (
                  <tr key={d.date}>
                    <td className="px-2 py-1.5">{d.date}</td>
                    <td className="px-2 py-1.5 text-end font-bold">{d.kwh}</td>
                    <td className="px-2 py-1.5 text-end">{d.areaM2}</td>
                    <td className="px-2 py-1.5 text-end">{fmt(d.kwhPerM2, 2)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
        </>
      )}

      {/* 9. INVENTORY, BLOCK YARD & DATA QUALITY */}
      {meta.id === "inventory-quality" && (
        <>
          <section className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            <KpiBox labelEn="Inventory Valuation" labelAr="قيمة المخزون" value={formatMoney(data.totalInventoryValue, loc, { decimals: 0 })} sub={`${data.inventory.length} SKUs`} mode={langMode} />
            <KpiBox labelEn="Raw Block Yard" labelAr="ساحة الكتل الخام" value={`${data.rawBlocksSummary.inYardCount} blocks`} sub={`${data.rawBlocksSummary.totalVolM3} m³ total`} mode={langMode} />
            <KpiBox labelEn="Finished Slab Stock" labelAr="مخزون الألواح الجاهزة" value={`${data.slabBundlesSummary.totalAreaM2} m²`} sub={`${data.slabBundlesSummary.totalSlabs} slabs`} mode={langMode} />
            <KpiBox labelEn="Data Quality Score" labelAr="مؤشر جودة البيانات" value={fmt(data.dqSummary.scorePct, 1, "%")} sub={`${data.dqSummary.openErrors} err · ${data.dqSummary.openChecks} checks`} mode={langMode} ragStatus={evaluateKpiTarget(data.dqSummary.scorePct, 95, "higher").status} />
          </section>

          <section>
            <BilingualHeading en="Warehouse Inventory Valuation & Reorder Status" ar="تقييم مخزون المستودع وحالة إعادة الطلب" mode={langMode} />
            <table className="w-full text-[10px] font-mono border border-slate-300">
              <thead>
                <tr className="bg-slate-900 text-white">
                  <th className="px-2 py-1.5 text-start">SKU</th>
                  <th className="px-2 py-1.5 text-start">{bi("Item", "الصنف", langMode)}</th>
                  <th className="px-2 py-1.5 text-start">{bi("Category", "الفئة", langMode)}</th>
                  <th className="px-2 py-1.5 text-end">{bi("On Hand", "المتاح", langMode)}</th>
                  <th className="px-2 py-1.5 text-end">{bi("Min Level", "الحد الأدنى", langMode)}</th>
                  <th className="px-2 py-1.5 text-end">{bi("Value", "القيمة", langMode)}</th>
                  <th className="px-2 py-1.5 text-center">{bi("Status", "الحالة", langMode)}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {data.inventory.map((it) => (
                  <tr key={it.sku} className={it.lowStock ? "bg-amber-50" : ""}>
                    <td className="px-2 py-1.5 font-bold">{it.sku}</td>
                    <td className="px-2 py-1.5 font-sans font-semibold">{it.name}</td>
                    <td className="px-2 py-1.5">{it.category}</td>
                    <td className="px-2 py-1.5 text-end font-bold">{it.qtyOnHand} {it.unit}</td>
                    <td className="px-2 py-1.5 text-end">{it.minLevel} {it.unit}</td>
                    <td className="px-2 py-1.5 text-end">{formatMoney(it.totalValue, loc)}</td>
                    <td className="px-2 py-1.5 text-center font-bold uppercase">{it.lowStock ? bi("LOW", "منخفض", langMode) : "OK"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
        </>
      )}
    </BilingualReportLayout>
  );
}
