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
import { PageHeroBanner } from "../components/PageHeroBanner";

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
  const [rawParams, profile, supabase] = await Promise.all([
    searchParams,
    getCurrentProfile(),
    createUserServerClient(),
  ]);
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

  return (
    <div className="p-space-lg space-y-space-lg max-w-[1720px] mx-auto w-full">
      {/* Header Banner */}
      <PageHeroBanner
        icon="timer_off"
        iconColorClass="text-warning"
        sectionTag="ANALYTICS"
        title="Downtime Analytics & Changeover Timeline"
        badge={
          <span className="px-2 py-0.5 rounded-full bg-surface-container-high text-on-surface font-label-sm text-[10px] tracking-wider uppercase font-bold">
            {validGaps.length} VALID GAPS • {overlapGaps.length} OVERLAPS
          </span>
        }
        description={
          <>
            Gaps between consecutive operations (<code className="font-mono">started_at - LAG(ended_at)</code>) from <code className="font-mono">downtime_gaps</code> SQL view, with editable categorization.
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
            Export Downtime CSV
          </a>
        }
      />

      {/* KPI Blocks: Differentiating In-Operation Stops vs Countable Downtime vs Friday Off-Shift & Holidays */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-space-sm font-mono">
        <div className="bg-surface-container rounded-lg p-space-sm border border-outline-variant/60">
          <span className="font-label-sm text-[10px] uppercase text-outline">
            1. In-Operation Stops (Speed = 0 / أثناء العملية)
          </span>
          <div className="font-data-display text-data-display text-warning font-bold mt-1">
            {fmt(totalInOpStopH, 2)}{" "}
            <span className="text-[14px] font-normal text-on-surface-variant">
              hours ({fmtInt(totalInOpStopMin, "min")})
            </span>
          </div>
          <span className="text-[11px] text-tertiary mt-1 block">
            {allInOpStops.length} stops in cuts • Active efficiency:{" "}
            {fmt(activeCutEfficiencyPct, 1, "%")}
          </span>
        </div>

        <div className="bg-surface-container rounded-lg p-space-sm border border-outline-variant/60">
          <span className="font-label-sm text-[10px] uppercase text-outline">
            2. Machine Rest &amp; Downtime (راحة وتوقفات المكنة)
          </span>
          <div className="font-data-display text-data-display text-secondary font-bold mt-1">
            {fmt(totalMachineRestH, 1, "h")}
          </div>
          <span className="text-[11px] text-on-surface-variant mt-1 block">
            Mean: {fmt(meanMachineRestH, 2, "h")} across{" "}
            {machineRestGapCount} gaps (Fri → Sat 08:00 excluded)
          </span>
        </div>

        <div className="bg-surface-container rounded-lg p-space-sm border border-outline-variant/60">
          <span className="font-label-sm text-[10px] uppercase text-outline">
            3. Friday Off-Shift &amp; Holidays (إجازة الجمعة والعطلات)
          </span>
          <div className="font-data-display text-data-display text-primary font-bold mt-1">
            {fmt(totalHolidayH, 1, "h")}
          </div>
          <span className="text-[11px] text-outline mt-1 block">
            {holidayGapCount} off-shift windows (Mean: {fmt(meanHolidayH, 1, "h")} • Countable:{" "}
            {fmt(totalDowntimeH, 1, "h")})
          </span>
        </div>

        <div className="bg-surface-container rounded-lg p-space-sm border border-outline-variant/60">
          <span className="font-label-sm text-[10px] uppercase text-outline">
            Overlaps &amp; Reversal Factor
          </span>
          <div className="font-data-display text-data-display text-error font-bold mt-1">
            {fmtInt(overlapGaps.length)}{" "}
            <span className="text-[14px] font-normal text-on-surface-variant">
              overlaps
            </span>
          </div>
          <span className="text-[11px] text-outline mt-1 block">
            Reversal overhead: {fmt(reversalOverheadMin, 2)} min / cycle
          </span>
        </div>
      </div>

      {/* Section 1: In-Operation Stops Log (وقف وبدأ امتى أثناء العملية من شيت الماكينة) */}
      <div className="bg-surface-container rounded-xl p-space-md border border-outline-variant/60 space-y-space-md">
        <div className="flex items-center justify-between pb-1 flex-wrap gap-2">
          <div>
            <h2 className="font-headline-sm text-headline-sm text-on-surface font-semibold">
              In-Operation Stops Schedule — Zero Velocity in Machine Log (توقفات أثناء العملية: وقف وبدأ امتى)
            </h2>
            <span className="font-mono text-[11px] text-outline block">
              Exact stop and resume timestamps inside active cuts when sheet velocity is 0 (1-minute resolution)
            </span>
          </div>
          <span className="px-2.5 py-1 rounded bg-warning-container text-warning font-mono text-xs font-bold">
            {allInOpStops.length} IN-OPERATION STOPS • {fmt(totalInOpStopMin, 1, "min")}
          </span>
        </div>

        {allInOpStops.length === 0 ? (
          <div className="py-6 text-center text-outline font-mono text-xs bg-surface-container-lowest rounded-lg">
            No in-operation zero-velocity stops (≥ 1 min) detected in uploaded telemetry logs yet.
          </div>
        ) : (
          <div className="overflow-x-auto rounded-lg bg-surface-container-lowest">
            <table className="w-full text-left border-collapse text-body-sm">
              <thead>
                <tr className="bg-surface-container-low text-outline font-label-sm text-[11px] uppercase tracking-wider h-9">
                  <th className="px-3 py-2">Operation</th>
                  <th className="px-3 py-2">Stop #</th>
                  <th className="px-3 py-2">Stopped At (وقف امتى)</th>
                  <th className="px-3 py-2">Resumed At (بدأ امتى)</th>
                  <th className="px-3 py-2 text-right">Stop Duration</th>
                  <th className="px-3 py-2 text-right">Cut Depth</th>
                  <th className="px-3 py-2">Category &amp; Reason (سبب التوقف)</th>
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
                        OP #{st.operation_id}
                      </Link>
                    </td>
                    <td className="px-3 py-2 text-on-surface">
                      Stop #{st.stop_no}
                      <span className="block text-[9px] text-outline uppercase">
                        {st.source}
                      </span>
                    </td>
                    <td className="px-3 py-2 text-warning font-semibold">
                      {st.stopped_at}
                    </td>
                    <td className="px-3 py-2 text-tertiary font-semibold">
                      {st.resumed_at}
                    </td>
                    <td className="px-3 py-2 text-right font-bold text-on-surface">
                      {fmt(st.duration_min, 1, "min")}
                    </td>
                    <td className="px-3 py-2 text-right text-outline">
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
                                {c}
                              </option>
                            ))}
                          </select>
                          <input
                            type="text"
                            name="reason"
                            defaultValue={st.reason ?? ""}
                            placeholder="سبب التوقف..."
                            className="flex-1 min-w-[130px] bg-surface-container border border-outline-variant rounded px-2 py-1 text-[11px] text-on-surface font-sans"
                          />
                          <button
                            type="submit"
                            className="px-2.5 py-1 rounded bg-secondary text-on-secondary text-[10px] font-bold uppercase hover:opacity-90"
                          >
                            Save
                          </button>
                        </form>
                      ) : (
                        <span className="font-sans text-xs text-on-surface">
                          {st.category}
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
            Downtime &amp; Changeover Event Log (downtime_gaps SQL View)
          </h2>
          <span className="font-mono text-[11px] text-outline">
            Assign changeover category &amp; notes directly per operation gap
          </span>
        </div>

        <div className="overflow-x-auto rounded-lg bg-surface-container-lowest">
          <table className="w-full text-left border-collapse text-body-sm">
            <thead>
              <tr className="bg-surface-container-low text-outline font-label-sm text-[11px] uppercase tracking-wider h-9">
                <th className="px-3 py-2">Gap Transition</th>
                <th className="px-3 py-2">Prev End → Next Start</th>
                <th className="px-3 py-2 text-right">Gap Duration</th>
                <th className="px-3 py-2">Gap Classification (النوع)</th>
                <th className="px-3 py-2">Wire Serial</th>
                <th className="px-3 py-2">Downtime Category &amp; Reason</th>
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
                          OP #{ev.prev_operation_id}
                        </Link>{" "}
                        →{" "}
                        <Link
                          href={`/dashboard/operations/${opId}`}
                          className="hover:underline"
                        >
                          OP #{opId}
                        </Link>
                      </td>
                      <td className="px-3 py-2.5 text-outline text-[11px]">
                        {fmtDate(ev.gap_start)} → {fmtDate(ev.gap_end)}
                      </td>
                      <td className="px-3 py-2.5 text-right font-bold">
                        {isOverlap ? (
                          <span className="text-error">
                            {fmt(metrics.netDowntimeH, 2, "h")} (OVERLAP)
                          </span>
                        ) : (
                          <div>
                            <span className="text-primary">
                              {fmt(metrics.netDowntimeH, 2, "h")}
                            </span>
                            {hasFridayExclusion && (
                              <span className="block text-[10px] font-normal text-outline">
                                Raw {fmt(metrics.rawGapH, 1, "h")} −{" "}
                                {fmt(metrics.weekendExcludedH, 1, "h")} Fri off
                              </span>
                            )}
                          </div>
                        )}
                      </td>
                      <td className="px-3 py-2.5">
                        {isOverlap ? (
                          <span className="px-2 py-0.5 rounded bg-error/15 text-error text-[10px] font-bold uppercase">
                            Overlap Check
                          </span>
                        ) : gapClass === "holiday" ? (
                          <span className="px-2 py-0.5 rounded bg-primary/15 text-primary text-[10px] font-bold uppercase">
                            {hasFridayExclusion && (metrics.netDowntimeH ?? 0) === 0
                              ? "Friday Off-Shift (إجازة الجمعة)"
                              : "Holiday / Off-Shift (إجازة)"}
                          </span>
                        ) : hasFridayExclusion ? (
                          <span className="px-2 py-0.5 rounded bg-secondary/15 text-secondary text-[10px] font-bold uppercase">
                            Post-Sat 08:00 Downtime (بعد 8 ص السبت)
                          </span>
                        ) : (
                          <span className="px-2 py-0.5 rounded bg-secondary/15 text-secondary text-[10px] font-bold uppercase">
                            Machine Rest / Setup (راحة المكنة)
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
                                  {c}
                                </option>
                              ))}
                            </select>
                            <input
                              type="text"
                              name="reason"
                              defaultValue={ev.reason ?? ""}
                              placeholder="Add operator note..."
                              className="flex-1 min-w-[160px] bg-surface-container border border-outline-variant rounded px-2 py-1 text-[11px] text-on-surface font-sans"
                            />
                            <button
                              type="submit"
                              className="px-2.5 py-1 rounded bg-secondary text-on-secondary text-[10px] font-bold uppercase hover:bg-secondary-fixed transition-colors"
                            >
                              Save
                            </button>
                          </form>
                        ) : (
                          <span className="font-sans text-xs text-on-surface">
                            {ev.category} {ev.reason ? `— ${ev.reason}` : ""}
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
