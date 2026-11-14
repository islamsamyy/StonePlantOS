import Link from "next/link";
import { createUserServerClient } from "@/lib/supabase/server";
import { fmt, fmtInt, type OperatorKpiRow } from "@/lib/kpi";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Operators & Shift Analytics | WireCut OS",
  description:
    "Shift supervisor and machine operator performance, sawn volume per operator, and handover logs",
};

export default async function OperatorsPage() {
  const supabase = await createUserServerClient();

  const { data } = await supabase
    .from("operator_kpis")
    .select("*")
    .order("total_area_m2", { ascending: false });

  const operators = (data ?? []) as OperatorKpiRow[];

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

  return (
    <div className="p-space-lg space-y-space-lg max-w-[1720px] mx-auto w-full">
      {/* Header Banner */}
      <div className="bg-surface-container-low rounded-xl p-space-md flex flex-wrap items-center justify-between gap-space-md border border-outline-variant/60">
        <div className="flex items-center gap-space-md min-w-0">
          <div className="w-10 h-10 rounded-lg bg-surface-container-highest flex items-center justify-center shrink-0 text-secondary">
            <span className="material-symbols-outlined text-[24px]">badge</span>
          </div>
          <div>
            <div className="flex items-center gap-space-sm flex-wrap">
              <h1 className="font-headline-md text-headline-md text-on-surface tracking-tight font-semibold">
                Operators &amp; Shift Performance
              </h1>
              <span className="px-2 py-0.5 rounded-full bg-tertiary/15 text-tertiary font-label-sm text-[10px] tracking-wider uppercase font-bold flex items-center gap-1.5">
                <span className="w-1.5 h-1.5 rounded-full bg-tertiary" />
                {operators.length} OPERATOR RECORD{operators.length === 1 ? "" : "S"} IN LOGS
              </span>
            </div>
            <p className="font-body-sm text-body-sm text-outline mt-0.5">
              Production output by operator from <code className="font-mono">operator_kpis</code> SQL view: operations count, area cut, cutting speed, changeover downtime, and loop reconciliation.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-space-sm">
          <a
            href="/api/export?dataset=operators"
            className="px-space-sm py-1.5 rounded bg-surface-container hover:bg-surface-container-high text-on-surface font-label-sm text-label-sm uppercase flex items-center gap-1.5 border border-outline-variant/40 transition-colors"
          >
            <span className="material-symbols-outlined text-[15px]">
              file_download
            </span>
            Export Operators CSV
          </a>
          <Link
            href="/dashboard/users"
            className="px-space-sm py-1.5 rounded bg-secondary text-on-secondary font-label-sm text-label-sm uppercase font-semibold flex items-center gap-1 hover:bg-secondary-fixed transition-colors"
          >
            <span className="material-symbols-outlined text-[15px]">
              manage_accounts
            </span>
            Manage User Accounts
          </Link>
        </div>
      </div>

      {/* Summary Banner */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-space-sm font-mono">
        <div className="bg-surface-container rounded-lg p-space-sm border border-outline-variant/60">
          <span className="font-label-sm text-[10px] uppercase text-outline">
            Total Completed Operations
          </span>
          <div className="font-data-display text-data-display text-on-surface font-bold mt-1">
            {fmtInt(totalJobs)}
          </div>
          <span className="text-[11px] text-outline">
            Note: Historical flat logs without operator name are grouped under &ldquo;Unassigned&rdquo;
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
            Across {fmt(totalHours, 1, "h")} total machine runtime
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
            Calculated directly in SQL view
          </span>
        </div>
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
                      {fmt(op.total_hours, 1, "h")} total runtime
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
                <th className="px-4 py-2 text-right">Total Slabs</th>
                <th className="px-4 py-2 text-right">Total Area (m²)</th>
                <th className="px-4 py-2 text-right">Cutting Hours</th>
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
