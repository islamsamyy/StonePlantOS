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
import QuickStopClassifier from "./QuickStopClassifier";
import { DowntimeExplorer } from "./components/DowntimeExplorer";
import {
  isCategoryUnclassified,
  type DowntimeExplorerItem,
} from "@/lib/downtime-explorer";
import { buildPareto } from "@/lib/analytics/pareto";
import ParetoChartPanel from "../components/ParetoChartPanel";
import { PageHeroBanner } from "../components/PageHeroBanner";
import { getDashboardLocale } from "@/lib/i18n/server";
import { createL } from "@/lib/i18n";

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

  const [gapsRes, platformConfig, summaryRes, dbStopsRes, opsMetaRes] = await Promise.all([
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
    supabase
      .from("operation_kpis")
      .select("operation_id, machine_code, wire_serial, started_at")
      .order("operation_id", { ascending: false })
      .limit(2000),
  ]);

  const opMetaMap = new Map<
    number,
    { machine_code: string | null; wire_serial: string | null; started_at: string | null }
  >();
  for (const row of opsMetaRes.data ?? []) {
    if (typeof row.operation_id === "number") {
      opMetaMap.set(row.operation_id, {
        machine_code: row.machine_code ?? null,
        wire_serial: row.wire_serial ?? null,
        started_at: row.started_at ?? null,
      });
    }
  }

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

  // Build unified DowntimeExplorer items (both in-op stops & inter-op gaps)
  const explorerItems: DowntimeExplorerItem[] = [
    ...allInOpStops.map((st): DowntimeExplorerItem => {
      const meta = opMetaMap.get(st.operation_id);
      const cat = st.category || "Unclassified";
      return {
        key: `in_op-${st.operation_id}-${st.stop_no}`,
        kind: "in_op",
        operationId: st.operation_id,
        prevOperationId: null,
        stopNo: st.stop_no,
        durationMin: st.duration_min,
        durationH: st.duration_min / 60,
        category: cat,
        reason: st.reason ?? null,
        isUnclassified: isCategoryUnclassified(cat),
        timestampIso: meta?.started_at ?? null,
        stoppedAt: st.stopped_at,
        resumedAt: st.resumed_at,
        feedPosMm: st.feed_pos_mm,
        source: st.source,
        machineCode: meta?.machine_code ?? null,
        wireSerial: meta?.wire_serial ?? null,
        isOverlap: false,
        gapClass: null,
        rawGapH: null,
        weekendExcludedH: 0,
      };
    }),
    ...resolvedGaps
      .filter((g) => g.row.prev_operation_id !== null)
      .map(({ row: ev, metrics }): DowntimeExplorerItem => {
        const opId = ev.operation_id ?? 0;
        const meta = opMetaMap.get(opId);
        const isOverlap = ev.is_overlap === true || metrics.isOverlap;
        const gapClass = isOverlap
          ? "overlap"
          : classifyInterOpGap(metrics.netDowntimeH, ev.category, metrics.weekendExcludedH);
        const cat = ev.category || "Unclassified";
        const netH = metrics.netDowntimeH ?? 0;
        return {
          key: `inter_op-${opId}`,
          kind: "inter_op",
          operationId: opId,
          prevOperationId: ev.prev_operation_id,
          stopNo: null,
          durationMin: netH * 60,
          durationH: netH,
          category: cat,
          reason: ev.reason ?? null,
          isUnclassified: isCategoryUnclassified(cat) && !isOverlap && gapClass !== "holiday",
          timestampIso: ev.gap_end ?? ev.gap_start ?? meta?.started_at ?? null,
          stoppedAt: fmtDate(ev.gap_start),
          resumedAt: fmtDate(ev.gap_end),
          feedPosMm: null,
          source: null,
          machineCode: meta?.machine_code ?? null,
          wireSerial: ev.wire_serial ?? meta?.wire_serial ?? null,
          isOverlap,
          gapClass,
          rawGapH: metrics.rawGapH,
          weekendExcludedH: metrics.weekendExcludedH,
        };
      }),
  ];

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

      {/* Lean 1-Tap Stop Classifier (Eliminate Unclassified Waste) */}
      <QuickStopClassifier stops={allInOpStops} canEdit={canEdit} />

      {/* Interactive Downtime & Stop Log Explorer (Replaces both legacy tables) */}
      <DowntimeExplorer
        initialItems={explorerItems}
        downtimeCategories={downtimeCategories}
        inOpStopCategories={inOpStopCategories}
        canEdit={canEdit}
      />
    </div>
  );
}
