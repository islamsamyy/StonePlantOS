import Link from "next/link";
import { getCurrentProfile } from "@/lib/auth";
import { createUserServerClient } from "@/lib/supabase/server";
import { fmt, fmtInt, type OperatorKpiRow } from "@/lib/kpi";
import {
  DEFAULT_WORK_SHIFTS,
  formatShiftTimeShort,
  type OperatorDirectoryRow,
  type WorkShiftConfig,
} from "@/lib/operator-shifts";
import {
  saveOperatorDirectoryAction,
  toggleOperatorActiveAction,
} from "../operator-log/actions";
import { PageHeroBanner } from "../components/PageHeroBanner";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Operators & Shift Analytics | WireCut OS",
  description:
    "Shift supervisor and machine operator performance, fixed shift schedule, operator directory, sawn volume per operator, and handover logs",
};

export default async function OperatorsPage() {
  const [profile, supabase] = await Promise.all([
    getCurrentProfile(),
    createUserServerClient(),
  ]);

  const canManage =
    profile?.role === "admin" || profile?.role === "supervisor";

  const [kpiRes, shiftsRes, directoryRes] = await Promise.all([
    supabase
      .from("operator_kpis")
      .select("*")
      .order("total_area_m2", { ascending: false }),
    supabase
      .from("work_shifts")
      .select("code, name, start_time, end_time, sort_order, is_active")
      .eq("is_active", true)
      .order("sort_order", { ascending: true }),
    supabase
      .from("operators")
      .select("id, name, default_shift_code, employee_code, phone, is_active, notes")
      .order("name", { ascending: true }),
  ]);

  const operators = (kpiRes.data ?? []) as OperatorKpiRow[];
  const workShifts: WorkShiftConfig[] =
    shiftsRes.data && shiftsRes.data.length > 0
      ? shiftsRes.data
      : DEFAULT_WORK_SHIFTS;
  const directory: OperatorDirectoryRow[] = directoryRes.data ?? [];
  const shiftByCode = new Map(workShifts.map((s) => [s.code, s]));

  const totalArea = operators.reduce(
    (acc, o) => acc + (o.total_area_m2 ?? 0),
    0
  );
  const totalHours = operators.reduce(
    (acc, o) => acc + (o.total_hours ?? 0),
    0
  );
  const totalJobs = operators.reduce(
    (acc, o) => acc + (o.operations_count ?? 0),
    0
  );
  const totalLoggedShifts = operators.reduce(
    (acc, o) => acc + (o.logged_shifts_count ?? 0),
    0
  );

  return (
    <div className="p-space-lg space-y-space-lg max-w-[1720px] mx-auto w-full">
      {/* Header Banner */}
      <PageHeroBanner
        icon="badge"
        sectionTag="PRODUCTION"
        title="Operators & Shift Performance"
        badge={
          <span className="px-2 py-0.5 rounded-full bg-tertiary/15 text-tertiary font-label-sm text-[10px] tracking-wider uppercase font-bold flex items-center gap-1.5">
            <span className="w-1.5 h-1.5 rounded-full bg-tertiary" />
            {directory.length} REGISTERED · {operators.length} IN KPI LOGS
          </span>
        }
        description={
          <>
            Shift-weighted production output from{" "}
            <code className="font-mono">operator_kpis</code> SQL view (hours,
            proportional sawn area &amp; slabs across logged shifts) plus
            operator directory and fixed 2-shift schedule.
          </>
        }
        actions={
          <>
            <Link
              href="/dashboard/operator-log"
              className="px-space-sm py-1.5 rounded-lg bg-tertiary text-on-tertiary font-label-sm text-label-sm uppercase font-semibold flex items-center gap-1.5 hover:opacity-90 transition-opacity"
            >
              <span className="material-symbols-outlined text-[15px]">
                assignment_ind
              </span>
              Operator Shift Form
            </Link>
            <a
              href="/api/export?dataset=operators"
              className="px-space-sm py-1.5 rounded-lg bg-surface-container hover:bg-surface-container-high text-on-surface font-label-sm text-label-sm uppercase flex items-center gap-1.5 border border-outline-variant/60 transition-colors"
            >
              <span className="material-symbols-outlined text-[15px]">
                file_download
              </span>
              Export Operators CSV
            </a>
            <Link
              href="/dashboard/settings"
              className="px-space-sm py-1.5 rounded-lg bg-secondary text-on-secondary font-label-sm text-label-sm uppercase font-semibold flex items-center gap-1 hover:bg-secondary-fixed transition-colors"
            >
              <span className="material-symbols-outlined text-[15px]">
                schedule
              </span>
              Shift Times
            </Link>
          </>
        }
      />

      {/* Fixed Work Shifts Schedule Banner */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-space-sm">
        {workShifts.map((sh) => (
          <div
            key={sh.code}
            className="bg-surface-container rounded-lg p-3.5 border border-outline-variant/60 flex items-center justify-between gap-3"
          >
            <div className="flex items-center gap-2.5">
              <div
                className={`w-9 h-9 rounded-lg flex items-center justify-center ${
                  sh.code === "day"
                    ? "bg-amber-500/15 text-amber-400"
                    : "bg-indigo-500/15 text-indigo-300"
                }`}
              >
                <span className="material-symbols-outlined text-[20px]">
                  {sh.code === "day" ? "wb_sunny" : "dark_mode"}
                </span>
              </div>
              <div>
                <div className="text-sm font-semibold text-on-surface">
                  {sh.name}
                </div>
                <div className="text-[11px] font-mono text-outline">
                  Fixed shift hours · Flexible operator rotation
                </div>
              </div>
            </div>
            <div className="font-mono text-sm font-bold text-secondary whitespace-nowrap">
              {formatShiftTimeShort(sh.start_time)} →{" "}
              {formatShiftTimeShort(sh.end_time)}
            </div>
          </div>
        ))}
      </div>

      {/* Summary Banner */}
      <div className="grid grid-cols-1 sm:grid-cols-4 gap-space-sm font-mono">
        <div className="bg-surface-container rounded-lg p-space-sm border border-outline-variant/60">
          <span className="font-label-sm text-[10px] uppercase text-outline">
            Operator-Op Assignments
          </span>
          <div className="font-data-display text-data-display text-on-surface font-bold mt-1">
            {fmtInt(totalJobs)}
          </div>
          <span className="text-[11px] text-outline">
            Historical flat logs without operator name are grouped under &ldquo;Unassigned&rdquo;
          </span>
        </div>
        <div className="bg-surface-container rounded-lg p-space-sm border border-outline-variant/60">
          <span className="font-label-sm text-[10px] uppercase text-outline">
            Logged Shift Handovers
          </span>
          <div className="font-data-display text-data-display text-primary font-bold mt-1">
            {fmtInt(totalLoggedShifts)}
          </div>
          <span className="text-[11px] text-outline">
            Verified entries in <code className="font-mono">operation_operator_shifts</code>
          </span>
        </div>
        <div className="bg-surface-container rounded-lg p-space-sm border border-outline-variant/60">
          <span className="font-label-sm text-[10px] uppercase text-outline">
            Total Verified Sawn Area
          </span>
          <div className="font-data-display text-data-display text-secondary font-bold mt-1">
            {fmt(totalArea, 1, "m²")}
          </div>
          <span className="text-[11px] text-tertiary">
            Across {fmt(totalHours, 1, "h")} attributed runtime
          </span>
        </div>
        <div className="bg-surface-container rounded-lg p-space-sm border border-outline-variant/60">
          <span className="font-label-sm text-[10px] uppercase text-outline">
            Mean Cutting Output Rate
          </span>
          <div className="font-data-display text-data-display text-tertiary font-bold mt-1">
            {fmt(totalHours > 0 ? totalArea / totalHours : null, 2, "m²/h")}
          </div>
          <span className="text-[11px] text-outline">
            Shift-weighted in SQL view
          </span>
        </div>
      </div>

      {/* Operators Directory Management */}
      <div className="bg-surface-container rounded-xl p-space-md border border-outline-variant/60 space-y-space-md">
        <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-outline-variant/40">
          <div>
            <h2 className="font-headline-sm text-headline-sm text-on-surface font-semibold">
              Operators Directory (دليل العمال)
            </h2>
            <p className="font-mono text-[11px] text-outline">
              Registered machine operators available in the Operator Shift Log form. Any operator can work Day or Night shift.
            </p>
          </div>
        </div>

        {canManage && (
          <form
            action={saveOperatorDirectoryAction}
            className="bg-surface-container-low rounded-lg p-3 border border-outline-variant/50 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-2.5 items-end font-mono text-xs"
          >
            <div>
              <label className="block text-[10px] uppercase text-outline mb-1">
                Operator Name (الاسم) *
              </label>
              <input
                type="text"
                name="name"
                required
                placeholder="e.g. Song / Ahmed"
                className="w-full h-9 px-2.5 rounded bg-surface-container-lowest border border-outline-variant text-on-surface font-sans"
              />
            </div>
            <div>
              <label className="block text-[10px] uppercase text-outline mb-1">
                Usual Shift (اختياري)
              </label>
              <select
                name="default_shift_code"
                defaultValue=""
                className="w-full h-9 px-2 rounded bg-surface-container-lowest border border-outline-variant text-on-surface"
              >
                <option value="">Flexible / Rotating (متغير)</option>
                {workShifts.map((sh) => (
                  <option key={sh.code} value={sh.code}>
                    {sh.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-[10px] uppercase text-outline mb-1">
                Employee Code
              </label>
              <input
                type="text"
                name="employee_code"
                placeholder="OP-01"
                className="w-full h-9 px-2.5 rounded bg-surface-container-lowest border border-outline-variant text-on-surface"
              />
            </div>
            <div>
              <label className="block text-[10px] uppercase text-outline mb-1">
                Phone
              </label>
              <input
                type="text"
                name="phone"
                placeholder="010..."
                className="w-full h-9 px-2.5 rounded bg-surface-container-lowest border border-outline-variant text-on-surface"
              />
            </div>
            <div>
              <label className="block text-[10px] uppercase text-outline mb-1">
                Notes
              </label>
              <input
                type="text"
                name="notes"
                placeholder="Optional note"
                className="w-full h-9 px-2.5 rounded bg-surface-container-lowest border border-outline-variant text-on-surface font-sans"
              />
            </div>
            <button
              type="submit"
              className="h-9 px-4 rounded bg-secondary text-on-secondary font-bold uppercase text-[11px] hover:bg-secondary-fixed transition-colors"
            >
              + Add Operator
            </button>
          </form>
        )}

        {directory.length > 0 && (
          <div className="overflow-x-auto rounded-lg bg-surface-container-lowest">
            <table className="w-full text-left border-collapse text-body-sm">
              <thead>
                <tr className="bg-surface-container-low text-outline font-label-sm text-[10px] uppercase tracking-wider h-9">
                  <th className="px-3 py-2">Operator</th>
                  <th className="px-3 py-2">Usual Shift</th>
                  <th className="px-3 py-2">Code</th>
                  <th className="px-3 py-2">Phone</th>
                  <th className="px-3 py-2">Status</th>
                  {canManage && <th className="px-3 py-2 text-right">Action</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-surface-container-high/40 font-mono text-[12px]">
                {directory.map((op) => {
                  const sh = op.default_shift_code
                    ? shiftByCode.get(op.default_shift_code)
                    : null;
                  return (
                    <tr
                      key={op.id ?? op.name}
                      className="hover:bg-surface-container-high/40 transition-colors"
                    >
                      <td className="px-3 py-2 font-sans font-semibold text-on-surface">
                        {op.name}
                      </td>
                      <td className="px-3 py-2 text-[11px]">
                        {sh ? (
                          <span className="px-2 py-0.5 rounded-full bg-secondary/15 text-secondary font-semibold">
                            {sh.name}
                          </span>
                        ) : (
                          <span className="text-outline">Flexible (متغير)</span>
                        )}
                      </td>
                      <td className="px-3 py-2 text-outline">
                        {op.employee_code || "—"}
                      </td>
                      <td className="px-3 py-2 text-outline">
                        {op.phone || "—"}
                      </td>
                      <td className="px-3 py-2">
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${
                            op.is_active !== false
                              ? "bg-tertiary/15 text-tertiary"
                              : "bg-outline/20 text-outline"
                          }`}
                        >
                          {op.is_active !== false ? "Active" : "Inactive"}
                        </span>
                      </td>
                      {canManage && op.id && (
                        <td className="px-3 py-2 text-right">
                          <form action={toggleOperatorActiveAction}>
                            <input type="hidden" name="id" value={op.id} />
                            <input
                              type="hidden"
                              name="is_active"
                              value={op.is_active !== false ? "false" : "true"}
                            />
                            <button
                              type="submit"
                              className="px-2 py-0.5 rounded bg-surface-container-high border border-outline-variant text-[10px] text-on-surface hover:border-secondary"
                            >
                              {op.is_active !== false ? "Deactivate" : "Activate"}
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
        )}
      </div>

      {/* Operators Cards Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-space-md">
        {operators.map((op) => {
          const name = op.operator_name ?? "Unassigned";
          const mismatches = op.loop_mismatch_count ?? 0;
          const totalJobsForOp = op.operations_count ?? 0;
          const compliancePct =
            totalJobsForOp > 0
              ? ((totalJobsForOp - mismatches) / totalJobsForOp) * 100
              : null;

          return (
            <div
              key={name}
              className="bg-surface-container rounded-xl p-space-md border border-outline-variant/60 space-y-space-md flex flex-col justify-between hover:bg-surface-container-high transition-colors"
            >
              <div>
                <div className="flex items-start justify-between">
                  <div className="flex items-center gap-2.5">
                    <div className="w-10 h-10 rounded-full bg-surface-container-highest border border-outline-variant flex items-center justify-center text-primary font-bold">
                      <span className="material-symbols-outlined text-[20px]">
                        person
                      </span>
                    </div>
                    <div>
                      <h3 className="font-headline-sm text-body-lg text-on-surface font-semibold leading-tight">
                        {name}
                      </h3>
                      <span className="font-label-sm text-[10px] text-outline uppercase block mt-0.5 font-mono">
                        {name === "Unassigned"
                          ? "Historical Log (Operator Blank in CSV)"
                          : (op.logged_shifts_count ?? 0) > 0
                            ? `${fmtInt(op.logged_shifts_count)} Logged Shift Handovers`
                            : "Assigned Machine Operator"}
                      </span>
                    </div>
                  </div>
                </div>

                <div className="mt-4 grid grid-cols-2 gap-2 font-mono text-[11px]">
                  <div className="bg-surface-container-lowest p-2.5 rounded">
                    <span className="text-[10px] text-outline block">
                      OUTPUT AREA
                    </span>
                    <span className="text-secondary font-bold text-body-md mt-0.5 block">
                      {fmt(op.total_area_m2, 1, "m²")}
                    </span>
                    <span className="text-outline text-[10px]">
                      {fmtInt(op.operations_count)} jobs ·{" "}
                      {fmtInt(op.total_slabs)} slabs
                    </span>
                  </div>
                  <div className="bg-surface-container-lowest p-2.5 rounded">
                    <span className="text-[10px] text-outline block">
                      AVG CUTTING SPEED
                    </span>
                    <span className="text-on-surface font-bold text-body-md mt-0.5 block">
                      {fmt(op.avg_rate_m2_h, 2, "m²/h")}
                    </span>
                    <span className="text-tertiary text-[10px]">
                      {fmt(op.total_hours, 1, "h")} worked hours
                    </span>
                  </div>
                </div>
              </div>

              <div className="pt-2 border-t border-outline-variant/40 flex items-center justify-between text-[11px] font-mono text-outline">
                <span>
                  Avg Changeover:{" "}
                  <strong className="text-on-surface">
                    {fmt(op.avg_downtime_before_h, 2, "h")}
                  </strong>
                </span>
                <span>
                  Loop Match:{" "}
                  <strong className="text-tertiary">
                    {fmt(compliancePct, 1)}% ({mismatches} diff)
                  </strong>
                </span>
              </div>
            </div>
          );
        })}
      </div>

      {/* Detailed Table */}
      <div className="bg-surface-container rounded-xl p-space-md border border-outline-variant/60 space-y-space-md">
        <h2 className="font-headline-sm text-headline-sm text-on-surface font-semibold">
          Operator Performance Ledger (operator_kpis SQL View)
        </h2>
        <div className="overflow-x-auto rounded-lg bg-surface-container-lowest">
          <table className="w-full text-left border-collapse text-body-sm">
            <thead>
              <tr className="bg-surface-container-low text-outline font-label-sm text-[11px] uppercase tracking-wider h-9">
                <th className="px-4 py-2">Operator Name</th>
                <th className="px-4 py-2 text-center">Completed Ops</th>
                <th className="px-4 py-2 text-center">Logged Shifts</th>
                <th className="px-4 py-2 text-right">Total Slabs</th>
                <th className="px-4 py-2 text-right">Total Area (m²)</th>
                <th className="px-4 py-2 text-right">Worked Hours</th>
                <th className="px-4 py-2 text-right">Avg Speed (m²/h)</th>
                <th className="px-4 py-2 text-right">Avg Downtime (h)</th>
                <th className="px-4 py-2 text-right">Loop Mismatches</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-surface-container-high/40 font-mono text-[12px]">
              {operators.map((op) => (
                <tr
                  key={op.operator_name}
                  className="hover:bg-surface-container-high/40 transition-colors"
                >
                  <td className="px-4 py-2.5 text-on-surface font-sans font-semibold">
                    {op.operator_name}
                  </td>
                  <td className="px-4 py-2.5 text-center text-on-surface font-semibold">
                    {fmtInt(op.operations_count)}
                  </td>
                  <td className="px-4 py-2.5 text-center text-secondary font-semibold">
                    {fmtInt(op.logged_shifts_count)}
                  </td>
                  <td className="px-4 py-2.5 text-right text-on-surface">
                    {fmtInt(op.total_slabs)}
                  </td>
                  <td className="px-4 py-2.5 text-right text-secondary font-bold">
                    {fmt(op.total_area_m2, 2)}
                  </td>
                  <td className="px-4 py-2.5 text-right text-on-surface">
                    {fmt(op.total_hours, 2, "h")}
                  </td>
                  <td className="px-4 py-2.5 text-right text-tertiary font-bold">
                    {fmt(op.avg_rate_m2_h, 2)}
                  </td>
                  <td className="px-4 py-2.5 text-right text-outline">
                    {fmt(op.avg_downtime_before_h, 2, "h")}
                  </td>
                  <td className="px-4 py-2.5 text-right text-warning font-bold">
                    {fmtInt(op.loop_mismatch_count)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
