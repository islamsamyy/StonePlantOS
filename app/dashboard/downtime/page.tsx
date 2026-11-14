import Link from "next/link";
import { getCurrentProfile } from "@/lib/auth";
import { createUserServerClient } from "@/lib/supabase/server";
import { fmt, fmtInt, fmtDate, type DowntimeGapRow } from "@/lib/kpi";
import { saveDowntimeReasonAction } from "./actions";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Downtime Analytics & Gantt Timeline | WireCut OS",
  description:
    "Machine gap analysis, block setup changeovers, diamond wire stringing downtime, and editable gap reasons",
};

const DOWNTIME_CATEGORIES = [
  "Normal Changeover",
  "Block Positioning / Crane",
  "Diamond Wire Stringing",
  "Blade / Wire Reversal",
  "Mechanical / Bearing Maintenance",
  "Hydraulic / Tensioner Check",
  "Power / Utility Interruption",
  "Timestamp Overlap (Log Error)",
];

export default async function DowntimePage() {
  const [profile, supabase] = await Promise.all([
    getCurrentProfile(),
    createUserServerClient(),
  ]);

  const canEdit =
    profile?.role === "admin" ||
    profile?.role === "supervisor" ||
    profile?.role === "operator";

  const [gapsRes, settingsRes] = await Promise.all([
    supabase
      .from("downtime_gaps")
      .select("*")
      .order("operation_id", { ascending: false }),
    supabase
      .from("settings")
      .select("reversal_overhead_min")
      .maybeSingle(),
  ]);

  const allGaps = (gapsRes.data ?? []) as DowntimeGapRow[];
  const reversalOverheadMin = settingsRes.data?.reversal_overhead_min ?? 0.2;

  const validGaps = allGaps.filter(
    (g) => g.gap_hours !== null && g.gap_hours >= 0 && !g.is_overlap
  );
  const overlapGaps = allGaps.filter((g) => g.is_overlap === true);

  const totalDowntimeH = validGaps.reduce(
    (acc, g) => acc + (g.gap_hours ?? 0),
    0
  );
  const meanDowntimeH =
    validGaps.length > 0 ? totalDowntimeH / validGaps.length : null;
  const maxDowntimeH =
    validGaps.length > 0
      ? Math.max(...validGaps.map((g) => g.gap_hours ?? 0))
      : null;

  return (
    <div className="p-space-lg space-y-space-lg max-w-[1720px] mx-auto w-full">
      {/* Header Banner */}
      <div className="bg-surface-container-low rounded-xl p-space-md flex flex-wrap items-center justify-between gap-space-md border border-outline-variant/60">
        <div className="flex items-center gap-space-md min-w-0">
          <div className="w-10 h-10 rounded-lg bg-surface-container-highest flex items-center justify-center shrink-0 text-warning">
            <span className="material-symbols-outlined text-[24px]">
              timer_off
            </span>
          </div>
          <div>
            <div className="flex items-center gap-space-sm flex-wrap">
              <h1 className="font-headline-md text-headline-md text-on-surface tracking-tight font-semibold">
                Downtime Analytics &amp; Changeover Timeline
              </h1>
              <span className="px-2 py-0.5 rounded-full bg-surface-container-high text-on-surface font-label-sm text-[10px] tracking-wider uppercase font-bold">
                {validGaps.length} VALID GAPS • {overlapGaps.length} OVERLAPS
              </span>
            </div>
            <p className="font-body-sm text-body-sm text-outline mt-0.5">
              Gaps between consecutive operations (<code className="font-mono">started_at - LAG(ended_at)</code>) from <code className="font-mono">downtime_gaps</code> SQL view, with editable categorization.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-space-sm">
          <a
            href="/api/export?dataset=downtime"
            className="px-space-sm py-1.5 rounded bg-surface-container hover:bg-surface-container-high text-on-surface font-label-sm text-label-sm uppercase flex items-center gap-1.5 border border-outline-variant/40 transition-colors"
          >
            <span className="material-symbols-outlined text-[15px]">
              file_download
            </span>
            Export Downtime CSV
          </a>
        </div>
      </div>

      {/* KPI Blocks */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-space-sm font-mono">
        <div className="bg-surface-container rounded-lg p-space-sm border border-outline-variant/60">
          <span className="font-label-sm text-[10px] uppercase text-outline">
            Mean Downtime Between Ops
          </span>
          <div className="font-data-display text-data-display text-on-surface font-bold mt-1">
            {fmt(meanDowntimeH, 2)}{" "}
            <span className="text-[14px] font-normal text-on-surface-variant">
              hours
            </span>
          </div>
          <span className="text-[11px] text-tertiary mt-1 block">
            Across {validGaps.length} non-negative changeovers
          </span>
        </div>

        <div className="bg-surface-container rounded-lg p-space-sm border border-outline-variant/60">
          <span className="font-label-sm text-[10px] uppercase text-outline">
            Total Changeover Time
          </span>
          <div className="font-data-display text-data-display text-secondary font-bold mt-1">
            {fmt(totalDowntimeH, 1, "h")}
          </div>
          <span className="text-[11px] text-outline mt-1 block">
            Peak single gap: {fmt(maxDowntimeH, 1, "h")}
          </span>
        </div>

        <div className="bg-surface-container rounded-lg p-space-sm border border-outline-variant/60">
          <span className="font-label-sm text-[10px] uppercase text-outline">
            Negative Overlaps (Data Checks)
          </span>
          <div className="font-data-display text-data-display text-error font-bold mt-1">
            {fmtInt(overlapGaps.length)}
          </div>
          <span className="text-[11px] text-error/80 mt-1 block">
            Excluded from KPI averages per AGENTS22.md §4 Rule 2
          </span>
        </div>

        <div className="bg-surface-container rounded-lg p-space-sm border border-outline-variant/60">
          <span className="font-label-sm text-[10px] uppercase text-outline">
            Reversal Overhead Factor
          </span>
          <div className="font-data-display text-data-display text-tertiary font-bold mt-1">
            {fmt(reversalOverheadMin, 2)}{" "}
            <span className="text-[14px] font-normal text-on-surface-variant">
              min / cycle
            </span>
          </div>
          <span className="text-[11px] text-outline mt-1 block">
            AGENTS22.md §6 step formula constant
          </span>
        </div>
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
                <th className="px-3 py-2">Wire Serial</th>
                <th className="px-3 py-2">Downtime Category &amp; Reason</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-surface-container-high/40 font-mono text-[12px]">
              {allGaps
                .filter((g) => g.prev_operation_id !== null)
                .map((ev) => {
                  const opId = ev.operation_id ?? 0;
                  const isOverlap = ev.is_overlap === true;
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
                            {fmt(ev.gap_hours, 2, "h")} (OVERLAP)
                          </span>
                        ) : (
                          <span className="text-primary">
                            {fmt(ev.gap_hours, 2, "h")}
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
                                ev.category ??
                                (isOverlap
                                  ? "Timestamp Overlap (Log Error)"
                                  : "Normal Changeover")
                              }
                              className="bg-surface-container border border-outline-variant rounded px-2 py-1 text-[11px] text-on-surface"
                            >
                              {DOWNTIME_CATEGORIES.map((c) => (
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
