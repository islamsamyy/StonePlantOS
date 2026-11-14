import Link from "next/link";
import { getCurrentProfile } from "@/lib/auth";
import { createUserServerClient } from "@/lib/supabase/server";
import { fmt, fmtInt, type DataQualityScoreRow } from "@/lib/kpi";
import {
  updateCheckStatusAction,
  bulkResolveChecksAction,
} from "./actions";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Data Quality & Validation Audit | WireCut OS",
  description:
    "Automated integrity checks, sensor anomaly resolution, and data quality scoring",
};

interface DataQualityPageProps {
  searchParams: Promise<{ status?: string; severity?: string; op?: string }>;
}

export default async function DataQualityPage({
  searchParams,
}: DataQualityPageProps) {
  const params = await searchParams;
  const statusFilter = params.status?.trim() || "ALL";
  const severityFilter = params.severity?.trim() || "ALL";
  const opFilter = params.op?.trim() || "";

  const [profile, supabase] = await Promise.all([
    getCurrentProfile(),
    createUserServerClient(),
  ]);

  const canResolve =
    profile?.role === "admin" || profile?.role === "supervisor";

  let checksQuery = supabase
    .from("data_checks")
    .select("*")
    .order("id", { ascending: false })
    .limit(250);

  if (statusFilter !== "ALL") {
    checksQuery = checksQuery.eq("status", statusFilter);
  }
  if (severityFilter !== "ALL") {
    checksQuery = checksQuery.eq("severity", severityFilter);
  }
  if (opFilter && /^\d+$/.test(opFilter)) {
    checksQuery = checksQuery.eq("operation_id", Number(opFilter));
  }

  const [scoreRes, checksRes] = await Promise.all([
    supabase.from("data_quality_score").select("*").maybeSingle(),
    checksQuery,
  ]);

  const scoreRow = (scoreRes.data ?? null) as DataQualityScoreRow | null;
  const checks = checksRes.data ?? [];

  const resolvedCount =
    (scoreRow?.confirmed_count ?? 0) +
    (scoreRow?.fixed_count ?? 0) +
    (scoreRow?.ignored_count ?? 0);

  return (
    <div className="p-space-lg space-y-space-lg max-w-[1720px] mx-auto w-full">
      {/* Header Banner */}
      <div className="bg-surface-container-low rounded-xl p-space-md flex flex-wrap items-center justify-between gap-space-md border border-outline-variant/60">
        <div className="flex items-center gap-space-md min-w-0">
          <div className="w-10 h-10 rounded-lg bg-surface-container-highest flex items-center justify-center shrink-0 text-secondary">
            <span className="material-symbols-outlined text-[24px]">
              verified
            </span>
          </div>
          <div>
            <div className="flex items-center gap-space-sm flex-wrap">
              <h1 className="font-headline-md text-headline-md text-on-surface tracking-tight font-semibold">
                Data Quality &amp; Integrity Hub
              </h1>
              <span className="px-2 py-0.5 rounded-full bg-tertiary/15 text-tertiary font-label-sm text-[10px] tracking-wider uppercase font-bold flex items-center gap-1.5">
                <span className="w-1.5 h-1.5 rounded-full bg-tertiary" />
                INTEGRITY SCORE: {fmt(scoreRow?.score_pct, 2)}%
              </span>
            </div>
            <p className="font-body-sm text-body-sm text-outline mt-0.5">
              Automated validation against AGENTS22.md §4 rules: never silently fix data; track Open → Confirmed / Fixed / Ignored.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-space-sm flex-wrap">
          <a
            href="/api/export?dataset=data_checks"
            className="px-space-sm py-1.5 rounded bg-surface-container hover:bg-surface-container-high text-on-surface font-label-sm text-label-sm uppercase flex items-center gap-1.5 border border-outline-variant/40 transition-colors"
          >
            <span className="material-symbols-outlined text-[15px]">
              file_download
            </span>
            Export Checks CSV
          </a>

          {canResolve && (
            <form
              action={bulkResolveChecksAction}
              className="flex items-center gap-1.5 font-mono text-xs"
            >
              <select
                name="severity"
                defaultValue="ALL"
                className="bg-surface-container border border-outline-variant rounded px-2 py-1 text-on-surface"
              >
                <option value="ALL">All Open Checks</option>
                <option value="Check">Severity: Check</option>
                <option value="Info">Severity: Info</option>
                <option value="Error">Severity: Error</option>
              </select>
              <select
                name="status"
                defaultValue="Confirmed"
                className="bg-surface-container border border-outline-variant rounded px-2 py-1 text-on-surface"
              >
                <option value="Confirmed">Mark Confirmed</option>
                <option value="Fixed">Mark Fixed</option>
                <option value="Ignored">Mark Ignored</option>
              </select>
              <button
                type="submit"
                className="px-3 py-1 rounded bg-secondary text-on-secondary font-bold uppercase hover:bg-secondary-fixed transition-colors"
              >
                Bulk Apply
              </button>
            </form>
          )}
        </div>
      </div>

      {/* KPI Blocks */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-space-sm font-mono">
        <div className="bg-surface-container rounded-lg p-space-sm border border-outline-variant/60">
          <span className="font-label-sm text-[10px] uppercase text-outline">
            Data Quality Score (data_quality_score)
          </span>
          <div className="font-data-display text-data-display text-tertiary font-bold mt-1">
            {fmt(scoreRow?.score_pct, 2)}%
          </div>
          <span className="text-[11px] text-outline mt-1 block">
            Formula: 1 − (3E + 1C) / (3 × {fmtInt(scoreRow?.total_operations)} Ops)
          </span>
        </div>

        <div className="bg-surface-container rounded-lg p-space-sm border border-outline-variant/60">
          <span className="font-label-sm text-[10px] uppercase text-outline">
            Open Checks Pending Review
          </span>
          <div className="font-data-display text-data-display text-warning font-bold mt-1">
            {fmtInt(
              (scoreRow?.open_errors ?? 0) +
                (scoreRow?.open_checks ?? 0) +
                (scoreRow?.open_infos ?? 0)
            )}
          </div>
          <span className="text-[11px] text-outline mt-1 block">
            {fmtInt(scoreRow?.open_errors)} Errors ·{" "}
            {fmtInt(scoreRow?.open_checks)} Checks ·{" "}
            {fmtInt(scoreRow?.open_infos)} Info
          </span>
        </div>

        <div className="bg-surface-container rounded-lg p-space-sm border border-outline-variant/60">
          <span className="font-label-sm text-[10px] uppercase text-outline">
            Resolved Checks (Confirmed / Fixed / Ignored)
          </span>
          <div className="font-data-display text-data-display text-on-surface font-bold mt-1">
            {fmtInt(resolvedCount)}
          </div>
          <span className="text-[11px] text-tertiary mt-1 block">
            {fmtInt(scoreRow?.confirmed_count)} Confirmed ·{" "}
            {fmtInt(scoreRow?.fixed_count)} Fixed ·{" "}
            {fmtInt(scoreRow?.ignored_count)} Ignored
          </span>
        </div>

        <div className="bg-surface-container rounded-lg p-space-sm border border-outline-variant/60">
          <span className="font-label-sm text-[10px] uppercase text-outline">
            Open Critical Errors
          </span>
          <div className="font-data-display text-data-display text-error font-bold mt-1">
            {fmtInt(scoreRow?.open_errors)}
          </div>
          <span className="text-[11px] text-outline mt-1 block">
            Zero silent mutations on import
          </span>
        </div>
      </div>

      {/* Data Checks Table */}
      <div className="bg-surface-container rounded-xl p-space-md border border-outline-variant/60 space-y-space-md">
        <div className="flex flex-wrap items-center justify-between gap-2 pb-1">
          <div>
            <h2 className="font-headline-sm text-headline-sm text-on-surface font-semibold">
              Validation Ledger (data_checks Table)
            </h2>
            <span className="font-mono text-[11px] text-outline">
              Showing {checks.length} records • Workflow: Open → Confirmed | Fixed | Ignored
            </span>
          </div>

          <form method="GET" className="flex items-center gap-2 font-mono text-xs">
            <input
              type="text"
              name="op"
              defaultValue={opFilter}
              placeholder="Op ID (e.g. 111)"
              className="w-28 bg-surface-container-lowest border border-outline-variant rounded px-2 py-1 text-on-surface"
            />
            <select
              name="severity"
              defaultValue={severityFilter}
              className="bg-surface-container-lowest border border-outline-variant rounded px-2 py-1 text-on-surface"
            >
              <option value="ALL">All Severities</option>
              <option value="Error">Error</option>
              <option value="Check">Check</option>
              <option value="Info">Info</option>
            </select>
            <select
              name="status"
              defaultValue={statusFilter}
              className="bg-surface-container-lowest border border-outline-variant rounded px-2 py-1 text-on-surface"
            >
              <option value="ALL">All Statuses</option>
              <option value="Open">Open</option>
              <option value="Confirmed">Confirmed</option>
              <option value="Fixed">Fixed</option>
              <option value="Ignored">Ignored</option>
            </select>
            <button
              type="submit"
              className="px-3 py-1 rounded bg-secondary text-on-secondary font-semibold uppercase"
            >
              Filter
            </button>
          </form>
        </div>

        <div className="overflow-x-auto rounded-lg bg-surface-container-lowest">
          <table className="w-full text-left border-collapse text-body-sm">
            <thead>
              <tr className="bg-surface-container-low text-outline font-label-sm text-[11px] uppercase tracking-wider h-9">
                <th className="px-3 py-2">Check ID</th>
                <th className="px-3 py-2">Operation</th>
                <th className="px-3 py-2 text-center">Severity</th>
                <th className="px-3 py-2">Field &amp; Discrepancy</th>
                <th className="px-3 py-2">Diagnostic Message</th>
                <th className="px-3 py-2 text-center">Status</th>
                {canResolve && <th className="px-3 py-2 text-right">Actions</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-surface-container-high/40 font-mono text-[12px]">
              {checks.length === 0 ? (
                <tr>
                  <td
                    colSpan={canResolve ? 7 : 6}
                    className="px-4 py-8 text-center text-outline"
                  >
                    No data checks match the selected filters.
                  </td>
                </tr>
              ) : (
                checks.map((chk) => {
                  const sevBadge =
                    chk.severity === "Error"
                      ? "text-error bg-error/15 border-error/30"
                      : chk.severity === "Check"
                      ? "text-warning bg-warning/15 border-warning/30"
                      : "text-secondary bg-secondary/15 border-secondary/30";

                  const statusBadge =
                    chk.status === "Open"
                      ? "text-error bg-error/10"
                      : chk.status === "Confirmed" || chk.status === "Fixed"
                      ? "text-tertiary bg-tertiary/10"
                      : "text-outline bg-surface-container-high";

                  return (
                    <tr
                      key={chk.id}
                      className="hover:bg-surface-container-high/40 transition-colors"
                    >
                      <td className="px-3 py-2.5 text-secondary font-bold">
                        CHK-{chk.id}
                      </td>
                      <td className="px-3 py-2.5 text-on-surface font-sans font-semibold">
                        {chk.operation_id ? (
                          <Link
                            href={`/dashboard/operations/${chk.operation_id}`}
                            className="text-secondary hover:underline font-mono"
                          >
                            OP #{chk.operation_id}
                          </Link>
                        ) : (
                          "—"
                        )}
                      </td>
                      <td className="px-3 py-2.5 text-center">
                        <span
                          className={`px-2 py-0.5 rounded text-[10px] font-bold border ${sevBadge}`}
                        >
                          {chk.severity}
                        </span>
                      </td>
                      <td className="px-3 py-2.5">
                        <div className="text-on-surface font-bold text-[11px]">
                          {chk.field ?? "—"}
                        </div>
                        <div className="text-outline text-[10px] max-w-[200px] truncate">
                          {chk.value ?? "—"}
                        </div>
                      </td>
                      <td className="px-3 py-2.5 text-on-surface-variant font-sans text-[11px] max-w-md">
                        {chk.message}
                      </td>
                      <td className="px-3 py-2.5 text-center">
                        <span
                          className={`px-2 py-0.5 rounded text-[10px] font-bold ${statusBadge}`}
                        >
                          {chk.status}
                        </span>
                      </td>
                      {canResolve && (
                        <td className="px-3 py-2.5 text-right font-sans">
                          <div className="inline-flex items-center justify-end gap-1">
                            {(["Confirmed", "Fixed", "Ignored"] as const).map(
                              (nextSt) => (
                                <form
                                  key={nextSt}
                                  action={updateCheckStatusAction}
                                >
                                  <input
                                    type="hidden"
                                    name="checkId"
                                    value={chk.id}
                                  />
                                  <input
                                    type="hidden"
                                    name="status"
                                    value={nextSt}
                                  />
                                  {chk.operation_id && (
                                    <input
                                      type="hidden"
                                      name="operationId"
                                      value={chk.operation_id}
                                    />
                                  )}
                                  <button
                                    type="submit"
                                    disabled={chk.status === nextSt}
                                    className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase transition-colors ${
                                      chk.status === nextSt
                                        ? "bg-surface-container text-outline opacity-50 cursor-not-allowed"
                                        : nextSt === "Confirmed"
                                        ? "bg-tertiary/20 text-tertiary hover:bg-tertiary hover:text-on-tertiary"
                                        : nextSt === "Fixed"
                                        ? "bg-secondary/20 text-secondary hover:bg-secondary hover:text-on-secondary"
                                        : "bg-surface-container-high text-on-surface hover:bg-surface-container-highest"
                                    }`}
                                  >
                                    {nextSt}
                                  </button>
                                </form>
                              )
                            )}
                          </div>
                        </td>
                      )}
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
