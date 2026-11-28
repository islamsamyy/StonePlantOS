import Link from "next/link";
import { getCurrentProfile } from "@/lib/auth";
import { createUserServerClient } from "@/lib/supabase/server";
import {
  classifyInterOpGap,
  fmt,
  fmtInt,
  fmtDate,
  isManualHolidayCategory,
  resolveInterOpGapMetrics,
  type DowntimeGapRow,
} from "@/lib/kpi";
import { analyzeTelemetryStops, type InOperationStopEvent } from "@/lib/machine-log";
import {
  mergeOperationStops,
  type PersistedOperationStop,
} from "@/lib/operation-stops";
import { getPlatformConfig } from "@/lib/platform-config-server";
import {
  filterRowsByGlobalParams,
  parseGlobalFilters,
  type GlobalFilterParams,
} from "@/lib/filters";
import { saveOperationStopReasonAction } from "../operations/actions";
import { saveDowntimeReasonAction } from "./actions";
import { buildPareto } from "@/lib/analytics/pareto";
import ParetoChartPanel from "../components/ParetoChartPanel";
import { PageHeroBanner } from "../components/PageHeroBanner";
import { getDashboardLocale } from "@/lib/i18n/server";
import { createL, translateDowntimeCategory } from "@/lib/i18n";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Downtime Analytics & Gantt Timeline | WireCut OS",
  description:
    "Machine gap analysis, block setup changeovers, diamond wire stringing downtime, and editable gap reasons",
};

export default async function DowntimePage({
  searchParams,
}: {
  searchParams: Promise<GlobalFilterParams>;
}) {
  const [rawParams, profile, supabase, locale] = await Promise.all([
    searchParams,
    getCurrentProfile(),
    createUserServerClient(),
    getDashboardLocale(),
  ]);
  const l = createL(locale);
  const filters = parseGlobalFilters(rawParams);

  const canEdit =
    profile?.role === "admin" ||
    profile?.role === "supervisor" ||
    profile?.role === "operator";

  const [gapsRes, platformConfig, summaryRes, dbStopsRes] = await Promise.all([
    supabase
      .from("downtime_gaps")
      .select("*")
      .order("operation_id", { ascending: false }),
    getPlatformConfig(),
    supabase
      .from("operation_telemetry_summary")
      .select(
        "operation_id, elapsed_minutes, active_cutting_minutes, in_operation_stop_minutes, in_op_stops"
      )
      .order("operation_id", { ascending: false })
      .limit(2000),
    supabase
      .from("operation_stops")
      .select("*")
      .order("operation_id", { ascending: false })
      .order("stop_no", { ascending: true })
      .limit(1000),
  ]);

  const { filtered: allGaps } = filterRowsByGlobalParams(
    (gapsRes.data ?? []) as DowntimeGapRow[],
    filters,
    {
      getDate: (g) => g.gap_end ?? g.gap_start,
      getSearchText: (g) =>
        `${g.operation_id ?? ""} ${g.wire_serial ?? ""} ${g.category ?? ""} ${g.reason ?? ""}`,
    }
  );
  const reversalOverheadMin = platformConfig.reversal_overhead_min;
  const downtimeCategories = platformConfig.lookups_config.downtime_categories;
  const inOpStopCategories = platformConfig.lookups_config.in_op_stop_categories;

  const summaryByOp = new Map<
    number,
    {
      elapsed_minutes: number;
      active_cutting_minutes: number;
      in_operation_stop_minutes: number;
      in_op_stops: InOperationStopEvent[];
    }
  >();
  for (const row of summaryRes.data ?? []) {
    summaryByOp.set(row.operation_id, {
      elapsed_minutes: Number(row.elapsed_minutes ?? 0),
      active_cutting_minutes: Number(row.active_cutting_minutes ?? 0),
      in_operation_stop_minutes: Number(row.in_operation_stop_minutes ?? 0),
      in_op_stops: (row.in_op_stops ?? []) as unknown as InOperationStopEvent[],
    });
  }

  const useSummaryFastPath = summaryByOp.size > 0;
  const telemByOp = new Map<
    number,
    Array<{ ts: string; channels: Record<string, number> }>
  >();
  if (!useSummaryFastPath) {
    const telemRes = await supabase
      .from("telemetry")
      .select("operation_id, ts, channels")
      .order("operation_id", { ascending: false })
      .order("ts", { ascending: true })
      .limit(10000);
    for (const row of telemRes.data ?? []) {
      const list = telemByOp.get(row.operation_id) ?? [];
      list.push({
        ts: row.ts,
        channels: (row.channels ?? {}) as Record<string, number>,
      });
      telemByOp.set(row.operation_id, list);
    }
  }

  const dbStopsByOp = new Map<number, PersistedOperationStop[]>();
  for (const row of dbStopsRes.data ?? []) {
    const list = dbStopsByOp.get(row.operation_id) ?? [];
    list.push({
      id: row.id,
      operation_id: row.operation_id,
      stop_no: row.stop_no,
      stopped_at: row.stopped_at,
      resumed_at: row.resumed_at,
      duration_min: Number(row.duration_min ?? 0),
      feed_pos_mm: row.feed_pos_mm !== null ? Number(row.feed_pos_mm) : null,
      category: row.category || "Unclassified",
      reason: row.reason ?? null,
      source: row.source === "telemetry" ? "telemetry" : "manual",
    });
    dbStopsByOp.set(row.operation_id, list);
  }

  const allowedOpIds = filters.hasActiveFilter
    ? new Set(allGaps.map((g) => g.operation_id).filter((id): id is number => id !== null))
    : null;

  const opIdsWithStops = Array.from(
    new Set([
      ...(useSummaryFastPath ? summaryByOp.keys() : telemByOp.keys()),
      ...dbStopsByOp.keys(),
    ])
  )
    .filter((id) => !allowedOpIds || allowedOpIds.has(id))
    .sort((a, b) => b - a);

  const allInOpStops: PersistedOperationStop[] = [];
  let totalInOpStopMin = 0;
  let totalActiveCutMin = 0;
  let totalTelemElapsedMin = 0;

  for (const opId of opIdsWithStops) {
    const dbStops = dbStopsByOp.get(opId) ?? [];
    if (useSummaryFastPath) {
      const sum = summaryByOp.get(opId);
      const merged = mergeOperationStops(opId, dbStops, sum?.in_op_stops ?? []);
      const mergedMin = merged.reduce((acc, s) => acc + s.duration_min, 0);
      totalInOpStopMin +=
        merged.length > 0 ? mergedMin : (sum?.in_operation_stop_minutes ?? 0);
      if (sum) {
        totalActiveCutMin += sum.active_cutting_minutes;
        totalTelemElapsedMin += sum.elapsed_minutes;
      }
      allInOpStops.push(...merged);
    } else {
      const pts = telemByOp.get(opId) ?? [];
      const analysis = pts.length > 0 ? analyzeTelemetryStops(pts) : null;
      const merged = mergeOperationStops(
        opId,
        dbStops,
        analysis?.in_operation_stops ?? []
      );
      const mergedMin = merged.reduce((acc, s) => acc + s.duration_min, 0);
      totalInOpStopMin +=
        merged.length > 0
          ? mergedMin
          : (analysis?.in_operation_stop_minutes ?? 0);
      if (analysis) {
        totalActiveCutMin += analysis.active_cutting_minutes;
        totalTelemElapsedMin += analysis.elapsed_minutes;
      }
      allInOpStops.push(...merged);
    }
  }
  const totalInOpStopH =
    opIdsWithStops.length > 0 ? totalInOpStopMin / 60 : null;
  const activeCutEfficiencyPct =
    totalTelemElapsedMin > 0
      ? (totalActiveCutMin / totalTelemElapsedMin) * 100
      : null;

  const resolvedGaps = allGaps.map((g) => ({
    row: g,
    metrics: resolveInterOpGapMetrics(
      g.gap_hours,
      g.gap_start,
      g.gap_end,
      g.raw_gap_hours,
      g.weekend_excluded_h
    ),
  }));

  const validGaps = resolvedGaps.filter(
    (g) => !g.metrics.isOverlap && g.metrics.netDowntimeH !== null && !g.row.is_overlap
  );
  const overlapGaps = resolvedGaps.filter(
    (g) => g.row.is_overlap === true || g.metrics.isOverlap
  );

  let totalMachineRestH = 0;
  let machineRestGapCount = 0;
  let totalHolidayH = 0;
  let holidayGapCount = 0;

  for (const g of validGaps) {
    const netH = g.metrics.netDowntimeH ?? 0;
    const excludedH = g.metrics.weekendExcludedH;
    const manualHoliday = isManualHolidayCategory(g.row.category);

    if (manualHoliday) {
      totalHolidayH += excludedH + netH;
      holidayGapCount++;
    } else {
      if (excludedH > 0) {
        totalHolidayH += excludedH;
        holidayGapCount++;
      }
      if (netH > 0 || excludedH === 0) {
        totalMachineRestH += netH;
        machineRestGapCount++;
      }
    }
  }

  const meanMachineRestH =
    machineRestGapCount > 0 ? totalMachineRestH / machineRestGapCount : null;
  const meanHolidayH =
    holidayGapCount > 0 ? totalHolidayH / holidayGapCount : null;
  const totalDowntimeH = totalMachineRestH;

  // Build Pareto datasets (Inter-Op Gaps, In-Op Stops, and Combined Hours)
  const interOpEvents = validGaps
    .filter((g) => !isManualHolidayCategory(g.row.category) && (g.metrics.netDowntimeH ?? 0) > 0)
    .map((g) => ({
      category: g.row.category || "Unclassified",
      value: g.metrics.netDowntimeH ?? 0,
    }));
  const inOpEventsH = allInOpStops
    .filter((s) => s.duration_min > 0)
    .map((s) => ({
      category: s.category || "Unclassified",
      value: s.duration_min / 60,
    }));
  const combinedDowntimePareto = buildPareto([...interOpEvents, ...inOpEventsH]);
  const interOpDowntimePareto = buildPareto(interOpEvents);
  const inOpDowntimePareto = buildPareto(inOpEventsH);

  return (
    <div className="p-space-lg space-y-space-lg max-w-[1720px] mx-auto w-full">
      {/* Header Banner */}
      <PageHeroBanner
        icon="timer_off"
        iconColorClass="text-warning"
        sectionTag={l("ANALYTICS", "التحليلات")}
        title={l("Downtime Analytics & Changeover Timeline", "تحليل التوقفات والجدول الزمني للتبديلات")}
        badge={
          <span className="px-2 py-0.5 rounded-full bg-surface-container-high text-on-surface font-label-sm text-[10px] tracking-wider uppercase font-bold">
            {validGaps.length} {l("VALID GAPS", "فاصل صالح")} • {overlapGaps.length} {l("OVERLAPS", "تداخل")}
          </span>
        }
        description={
          <>
            {l("Gaps between consecutive operations", "الفواصل بين العمليات المتتالية")} (
            <code className="font-mono">started_at - LAG(ended_at)</code>) {l("from", "من")}{" "}
            <code className="font-mono">downtime_gaps</code>{" "}
            {l("SQL view, with editable categorization.", "مع تصنيف قابل للتعديل.")}
          </>
        }
        actions={
          <a
            href="/api/export?dataset=downtime"
            className="px-space-sm py-1.5 rounded-lg bg-surface-container hover:bg-surface-container-high text-on-surface font-label-sm text-label-sm uppercase flex items-center gap-1.5 border border-outline-variant/60 transition-colors"
          >
            <span className="material-symbols-outlined text-[15px]">
              file_download
            </span>
            {l("Export Downtime CSV", "تصدير التوقفات CSV")}
          </a>
        }
      />

      {/* KPI Blocks */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-space-sm font-mono">
        <div className="bg-surface-container rounded-lg p-space-sm border border-outline-variant/60">
          <span className="font-label-sm text-[10px] uppercase text-outline">
            {l("1. In-Operation Stops (Speed = 0)", "1. التوقفات أثناء العملية (السرعة = 0)")}
          </span>
          <div className="font-data-display text-data-display text-warning font-bold mt-1">
            {fmt(totalInOpStopH, 2)}{" "}
            <span className="text-[14px] font-normal text-on-surface-variant">
              {l("hours", "ساعة")} ({fmtInt(totalInOpStopMin, "min")})
            </span>
          </div>
          <span className="text-[11px] text-tertiary mt-1 block">
            {allInOpStops.length} {l("stops in cuts", "توقف أثناء القص")} •{" "}
            {l("Active efficiency:", "كفاءة التشغيل النشط:")} {fmt(activeCutEfficiencyPct, 1, "%")}
          </span>
        </div>

        <div className="bg-surface-container rounded-lg p-space-sm border border-outline-variant/60">
          <span className="font-label-sm text-[10px] uppercase text-outline">
            {l("2. Machine Rest & Downtime", "2. راحة وتوقفات الماكينة")}
          </span>
          <div className="font-data-display text-data-display text-secondary font-bold mt-1">
            {fmt(totalMachineRestH, 1, "h")}
          </div>
          <span className="text-[11px] text-on-surface-variant mt-1 block">
            {l("Mean:", "المتوسط:")} {fmt(meanMachineRestH, 2, "h")} {l("across", "عبر")}{" "}
            {machineRestGapCount} {l("gaps (Fri → Sat 08:00 excluded)", "فواصل (استبعاد الجمعة ← السبت 08:00)")}
          </span>
        </div>

        <div className="bg-surface-container rounded-lg p-space-sm border border-outline-variant/60">
          <span className="font-label-sm text-[10px] uppercase text-outline">
            {l("3. Friday Off-Shift & Holidays", "3. إجازة الجمعة والعطلات")}
          </span>
          <div className="font-data-display text-data-display text-primary font-bold mt-1">
            {fmt(totalHolidayH, 1, "h")}
          </div>
          <span className="text-[11px] text-outline mt-1 block">
            {holidayGapCount} {l("off-shift windows", "فترة عطلة")} ({l("Mean:", "المتوسط:")}{" "}
            {fmt(meanHolidayH, 1, "h")} • {l("Countable:", "المحتسب:")} {fmt(totalDowntimeH, 1, "h")})
          </span>
        </div>

        <div className="bg-surface-container rounded-lg p-space-sm border border-outline-variant/60">
          <span className="font-label-sm text-[10px] uppercase text-outline">
            {l("Overlaps & Reversal Factor", "التداخلات ومعامل عكس الاتجاه")}
          </span>
          <div className="font-data-display text-data-display text-error font-bold mt-1">
            {fmtInt(overlapGaps.length)}{" "}
            <span className="text-[14px] font-normal text-on-surface-variant">
              {l("overlaps", "تداخل")}
            </span>
          </div>
          <span className="text-[11px] text-outline mt-1 block">
            {l("Reversal overhead:", "فاقد عكس الاتجاه:")} {fmt(reversalOverheadMin, 2)}{" "}
            {l("min / cycle", "دقيقة / دورة")}
          </span>
        </div>
      </div>

      {/* Downtime Causes Pareto Chart (80/20 Vital Few) */}
      <ParetoChartPanel
        titleEn="Downtime Root-Cause Pareto Analysis (80/20)"
        titleAr="تحليل باريتو لأسباب التوقفات الجذرية (قاعدة 80/20)"
        subtitleEn="Hours lost by downtime category with cumulative percentage curve highlighting the vital few causes driving 80% of downtime."
        subtitleAr="الساعات المفقودة حسب فئة التوقف مع المنحنى التراكمي لتحديد الأسباب الرئيسية المسؤولة عن 80% من التوقفات."
        translateCategories
        tabs={[
          {
            key: "combined",
            labelEn: "Combined (h)",
            labelAr: "الإجمالي (ساعة)",
            unit: "h",
            summary: combinedDowntimePareto,
          },
          {
            key: "inter_op",
            labelEn: "Inter-Op Gaps",
            labelAr: "فواصل بين العمليات",
            unit: "h",
            summary: interOpDowntimePareto,
          },
          {
            key: "in_op",
            labelEn: "In-Op Stops",
            labelAr: "توقفات أثناء القص",
            unit: "h",
            summary: inOpDowntimePareto,
          },
        ]}
      />

      {/* Section 1: In-Operation Stops Log */}
      <div className="bg-surface-container rounded-xl p-space-md border border-outline-variant/60 space-y-space-md">
        <div className="flex items-center justify-between pb-1 flex-wrap gap-2">
          <div>
            <h2 className="font-headline-sm text-headline-sm text-on-surface font-semibold">
              {l(
                "In-Operation Stops Schedule — Zero Velocity in Machine Log",
                "جدول التوقفات أثناء العملية — توقف السرعة في سجل الماكينة"
              )}
            </h2>
            <span className="font-mono text-[11px] text-outline block">
              {l(
                "Exact stop and resume timestamps inside active cuts when sheet velocity is 0 (1-minute resolution)",
                "أوقات التوقف والاستئناف الدقيقة داخل عمليات القص عندما تكون السرعة صفراً (دقة دقيقة واحدة)"
              )}
            </span>
          </div>
          <span className="px-2.5 py-1 rounded bg-warning-container text-warning font-mono text-xs font-bold">
            {allInOpStops.length} {l("IN-OPERATION STOPS", "توقف أثناء التشغيل")} • {fmt(totalInOpStopMin, 1, "min")}
          </span>
        </div>

        {allInOpStops.length === 0 ? (
          <div className="py-6 text-center text-outline font-mono text-xs bg-surface-container-lowest rounded-lg">
            {l(
              "No in-operation zero-velocity stops (≥ 1 min) detected in uploaded telemetry logs yet.",
              "لم تُرصد توقفات سرعة صفرية (≥ دقيقة) في سجلات القياس المرفوعة بعد."
            )}
          </div>
        ) : (
          <div className="overflow-x-auto rounded-lg bg-surface-container-lowest">
            <table className="w-full text-start border-collapse text-body-sm">
              <thead>
                <tr className="bg-surface-container-low text-outline font-label-sm text-[11px] uppercase tracking-wider h-9">
                  <th className="px-3 py-2">{l("Operation", "العملية")}</th>
                  <th className="px-3 py-2">{l("Stop #", "توقف #")}</th>
                  <th className="px-3 py-2">{l("Stopped At", "وقت التوقف")}</th>
                  <th className="px-3 py-2">{l("Resumed At", "وقت الاستئناف")}</th>
                  <th className="px-3 py-2 text-end">{l("Stop Duration", "مدة التوقف")}</th>
                  <th className="px-3 py-2 text-end">{l("Cut Depth", "عمق القص")}</th>
                  <th className="px-3 py-2">{l("Category & Reason", "الفئة وسبب التوقف")}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-surface-container-high/40 font-mono text-[12px]">
                {allInOpStops.map((st) => (
                  <tr
                    key={`${st.operation_id}-${st.stop_no}`}
                    className="hover:bg-surface-container-high/40 transition-colors"
                  >
                    <td className="px-3 py-2 font-bold text-secondary">
                      <Link
                        href={`/dashboard/operations/${st.operation_id}`}
                        className="hover:underline"
                      >
                        {l(`OP #${st.operation_id}`, `عملية #${st.operation_id}`)}
                      </Link>
                    </td>
                    <td className="px-3 py-2 text-on-surface">
                      {l(`Stop #${st.stop_no}`, `توقف #${st.stop_no}`)}
                      <span className="block text-[9px] text-outline uppercase">
                        {st.source === "telemetry" ? l("telemetry", "قياسات") : l("manual", "يدوي")}
                      </span>
                    </td>
                    <td className="px-3 py-2 text-warning font-semibold">
                      {st.stopped_at}
                    </td>
                    <td className="px-3 py-2 text-tertiary font-semibold">
                      {st.resumed_at}
                    </td>
                    <td className="px-3 py-2 text-end font-bold text-on-surface">
                      {fmt(st.duration_min, 1, "min")}
                    </td>
                    <td className="px-3 py-2 text-end text-outline">
                      {st.feed_pos_mm !== null
                        ? `${fmt(st.feed_pos_mm, 1)} mm`
                        : "—"}
                    </td>
                    <td className="px-3 py-2">
                      {canEdit ? (
                        <form
                          action={saveOperationStopReasonAction}
                          className="flex flex-wrap items-center gap-1.5"
                        >
                          <input type="hidden" name="operation_id" value={st.operation_id} />
                          <input type="hidden" name="stop_no" value={st.stop_no} />
                          <input type="hidden" name="stopped_at" value={st.stopped_at} />
                          <input type="hidden" name="resumed_at" value={st.resumed_at} />
                          <input type="hidden" name="duration_min" value={st.duration_min} />
                          <input
                            type="hidden"
                            name="feed_pos_mm"
                            value={st.feed_pos_mm ?? ""}
                          />
                          <input type="hidden" name="source" value={st.source} />
                          <select
                            name="category"
                            defaultValue={st.category || "Unclassified"}
                            className="bg-surface-container border border-outline-variant rounded px-2 py-1 text-[11px] text-on-surface"
                          >
                            {inOpStopCategories.map((c) => (
                              <option key={c} value={c}>
                                {translateDowntimeCategory(c, locale)}
                              </option>
                            ))}
                          </select>
                          <input
                            type="text"
                            name="reason"
                            defaultValue={st.reason ?? ""}
                            placeholder={l("Stop reason...", "سبب التوقف...")}
                            className="flex-1 min-w-[130px] bg-surface-container border border-outline-variant rounded px-2 py-1 text-[11px] text-on-surface font-sans"
                          />
                          <button
                            type="submit"
                            className="px-2.5 py-1 rounded bg-secondary text-on-secondary text-[10px] font-bold uppercase hover:opacity-90"
                          >
                            {l("Save", "حفظ")}
                          </button>
                        </form>
                      ) : (
                        <span className="font-sans text-xs text-on-surface">
                          {translateDowntimeCategory(st.category, locale)}
                          {st.reason ? ` — ${st.reason}` : ""}
                        </span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Downtime Events Ledger */}
      <div className="bg-surface-container rounded-xl p-space-md border border-outline-variant/60 space-y-space-md">
        <div className="flex items-center justify-between pb-1 flex-wrap gap-2">
          <h2 className="font-headline-sm text-headline-sm text-on-surface font-semibold">
            {l("Downtime & Changeover Event Log", "سجل أحداث التوقف وتبديل البلوكات")} (downtime_gaps)
          </h2>
          <span className="font-mono text-[11px] text-outline">
            {l(
              "Assign changeover category & notes directly per operation gap",
              "حدّد فئة التبديل والملاحظات مباشرة لكل فاصل بين عمليتين"
            )}
          </span>
        </div>

        <div className="overflow-x-auto rounded-lg bg-surface-container-lowest">
          <table className="w-full text-start border-collapse text-body-sm">
            <thead>
              <tr className="bg-surface-container-low text-outline font-label-sm text-[11px] uppercase tracking-wider h-9">
                <th className="px-3 py-2">{l("Gap Transition", "الانتقال بين العمليتين")}</th>
                <th className="px-3 py-2">{l("Prev End → Next Start", "نهاية السابقة ← بدء التالية")}</th>
                <th className="px-3 py-2 text-end">{l("Gap Duration", "مدة الفاصل")}</th>
                <th className="px-3 py-2">{l("Gap Classification", "تصنيف الفاصل")}</th>
                <th className="px-3 py-2">{l("Wire Serial", "رقم السلك")}</th>
                <th className="px-3 py-2">{l("Downtime Category & Reason", "فئة وسبب التوقف")}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-surface-container-high/40 font-mono text-[12px]">
              {resolvedGaps
                .filter((g) => g.row.prev_operation_id !== null)
                .map(({ row: ev, metrics }) => {
                  const opId = ev.operation_id ?? 0;
                  const isOverlap = ev.is_overlap === true || metrics.isOverlap;
                  const gapClass = classifyInterOpGap(
                    metrics.netDowntimeH,
                    ev.category,
                    metrics.weekendExcludedH
                  );
                  const hasFridayExclusion = metrics.weekendExcludedH > 0;
                  return (
                    <tr
                      key={opId}
                      className="hover:bg-surface-container-high/40 transition-colors"
                    >
                      <td className="px-3 py-2.5 text-secondary font-bold">
                        <Link
                          href={`/dashboard/operations/${ev.prev_operation_id}`}
                          className="hover:underline"
                        >
                          {l(`OP #${ev.prev_operation_id}`, `عملية #${ev.prev_operation_id}`)}
                        </Link>{" "}
                        →{" "}
                        <Link
                          href={`/dashboard/operations/${opId}`}
                          className="hover:underline"
                        >
                          {l(`OP #${opId}`, `عملية #${opId}`)}
                        </Link>
                      </td>
                      <td className="px-3 py-2.5 text-outline text-[11px]">
                        {fmtDate(ev.gap_start)} → {fmtDate(ev.gap_end)}
                      </td>
                      <td className="px-3 py-2.5 text-end font-bold">
                        {isOverlap ? (
                          <span className="text-error">
                            {fmt(metrics.netDowntimeH, 2, "h")} ({l("OVERLAP", "تداخل")})
                          </span>
                        ) : (
                          <div>
                            <span className="text-primary">
                              {fmt(metrics.netDowntimeH, 2, "h")}
                            </span>
                            {hasFridayExclusion && (
                              <span className="block text-[10px] font-normal text-outline">
                                {l("Raw", "إجمالي")} {fmt(metrics.rawGapH, 1, "h")} −{" "}
                                {fmt(metrics.weekendExcludedH, 1, "h")} {l("Fri off", "جمعة")}
                              </span>
                            )}
                          </div>
                        )}
                      </td>
                      <td className="px-3 py-2.5">
                        {isOverlap ? (
                          <span className="px-2 py-0.5 rounded bg-error/15 text-error text-[10px] font-bold uppercase">
                            {l("Overlap Check", "فحص تداخل")}
                          </span>
                        ) : gapClass === "holiday" ? (
                          <span className="px-2 py-0.5 rounded bg-primary/15 text-primary text-[10px] font-bold uppercase">
                            {hasFridayExclusion && (metrics.netDowntimeH ?? 0) === 0
                              ? l("Friday Off-Shift", "إجازة الجمعة")
                              : l("Holiday / Off-Shift", "إجازة / خارج الوردية")}
                          </span>
                        ) : hasFridayExclusion ? (
                          <span className="px-2 py-0.5 rounded bg-secondary/15 text-secondary text-[10px] font-bold uppercase">
                            {l("Post-Sat 08:00 Downtime", "توقف بعد 8 ص السبت")}
                          </span>
                        ) : (
                          <span className="px-2 py-0.5 rounded bg-secondary/15 text-secondary text-[10px] font-bold uppercase">
                            {l("Machine Rest / Setup", "راحة الماكينة / تجهيز")}
                          </span>
                        )}
                      </td>
                      <td className="px-3 py-2.5 text-on-surface-variant text-[11px]">
                        {ev.wire_serial ?? "—"}
                      </td>
                      <td className="px-3 py-2">
                        {canEdit ? (
                          <form
                            action={saveDowntimeReasonAction}
                            className="flex flex-wrap items-center gap-1.5"
                          >
                            <input
                              type="hidden"
                              name="operationId"
                              value={opId}
                            />
                            <select
                              name="category"
                              defaultValue={
                                ev.category ?? "Unclassified"
                              }
                              className="bg-surface-container border border-outline-variant rounded px-2 py-1 text-[11px] text-on-surface"
                            >
                              {downtimeCategories.map((c) => (
                                <option key={c} value={c}>
                                  {translateDowntimeCategory(c, locale)}
                                </option>
                              ))}
                            </select>
                            <input
                              type="text"
                              name="reason"
                              defaultValue={ev.reason ?? ""}
                              placeholder={l("Add operator note...", "أضف ملاحظة المشغل...")}
                              className="flex-1 min-w-[160px] bg-surface-container border border-outline-variant rounded px-2 py-1 text-[11px] text-on-surface font-sans"
                            />
                            <button
                              type="submit"
                              className="px-2.5 py-1 rounded bg-secondary text-on-secondary text-[10px] font-bold uppercase hover:bg-secondary-fixed transition-colors"
                            >
                              {l("Save", "حفظ")}
                            </button>
                          </form>
                        ) : (
                          <span className="font-sans text-xs text-on-surface">
                            {translateDowntimeCategory(ev.category ?? "", locale)}{" "}
                            {ev.reason ? `— ${ev.reason}` : ""}
                          </span>
                        )}
                      </td>
                    </tr>
                  );
                })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
