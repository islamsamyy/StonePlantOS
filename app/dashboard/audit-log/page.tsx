import Link from "next/link";
import { redirect } from "next/navigation";
import { getCurrentProfile } from "@/lib/auth";
import { createUserServerClient } from "@/lib/supabase/server";
import { fmtDate } from "@/lib/kpi";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Audit Log & Change Trail | WireCut OS",
  description:
    "Immutable database audit trail of all INSERT, UPDATE, and DELETE mutations across WireCut OS",
};

interface AuditLogPageProps {
  searchParams: Promise<{
    table?: string;
    action?: string;
    q?: string;
    page?: string;
  }>;
}

export default async function AuditLogPage({ searchParams }: AuditLogPageProps) {
  const profile = await getCurrentProfile();
  if (!profile || !["admin", "supervisor"].includes(profile.role)) {
    redirect("/dashboard");
  }

  const params = await searchParams;
  const page = Math.max(1, Number(params.page ?? 1) || 1);
  const pageSize = 30;
  const from = (page - 1) * pageSize;
  const to = from + pageSize - 1;

  const supabase = await createUserServerClient();
  let query = supabase
    .from("audit_log")
    .select("*", { count: "exact" })
    .order("created_at", { ascending: false });

  if (params.table && params.table !== "all") {
    query = query.eq("table_name", params.table);
  }
  if (params.action && params.action !== "all") {
    query = query.eq("action", params.action);
  }
  if (params.q && params.q.trim()) {
    const q = params.q.trim().replace(/[,()*%]/g, "");
    if (q) {
      query = query.or(
        `row_id.ilike.%${q}%,table_name.ilike.%${q}%,actor_role.ilike.%${q}%`
      );
    }
  }

  const buildPageHref = (targetPage: number) => {
    const sp = new URLSearchParams();
    if (params.table) sp.set("table", params.table);
    if (params.action) sp.set("action", params.action);
    if (params.q) sp.set("q", params.q);
    sp.set("page", String(targetPage));
    return `/dashboard/audit-log?${sp.toString()}`;
  };

  const { data: rows, count } = await query.range(from, to);
  const logs = rows ?? [];
  const totalCount = count ?? 0;
  const totalPages = Math.max(1, Math.ceil(totalCount / pageSize));

  const commonTables = [
    "operations",
    "operation_stones",
    "operation_steps",
    "data_checks",
    "upload_batches",
    "inventory_items",
    "inventory_movements",
    "work_orders",
    "orders",
    "order_allocations",
    "cost_inputs",
    "settings",
    "profiles",
  ];

  return (
    <main className="p-space-lg space-y-space-lg max-w-[1720px] mx-auto w-full">
      <div className="bg-surface-container-low rounded-xl p-space-md flex flex-wrap items-center justify-between gap-space-md border border-outline-variant/60">
        <div className="flex items-center gap-space-md min-w-0">
          <div className="w-10 h-10 rounded-lg bg-surface-container-highest flex items-center justify-center shrink-0 text-secondary">
            <span className="material-symbols-outlined text-[24px]">
              policy
            </span>
          </div>
          <div>
            <div className="flex items-center gap-space-sm flex-wrap">
              <h1 className="font-headline-md text-headline-md text-on-surface tracking-tight font-semibold">
                Audit Log &amp; Change Trail (`audit_log`)
              </h1>
              <span className="px-2 py-0.5 rounded-full bg-secondary/15 text-secondary font-label-sm text-[10px] tracking-wider uppercase font-bold">
                {totalCount} EVENTS
              </span>
            </div>
            <p className="font-body-sm text-body-sm text-outline mt-0.5">
              Automatic Postgres trigger ledger tracking every INSERT, UPDATE, and DELETE with actor role and before/after JSON snapshots.
            </p>
          </div>
        </div>

        <a
          href="/api/export?dataset=audit_log"
          className="px-space-sm py-1.5 rounded bg-surface-container hover:bg-surface-container-high text-on-surface font-label-sm text-label-sm uppercase flex items-center gap-1.5 transition-colors border border-outline-variant"
        >
          <span className="material-symbols-outlined text-[16px]">download</span>
          Export CSV
        </a>
      </div>

      {/* Filters */}
      <form
        method="GET"
        action="/dashboard/audit-log"
        className="bg-surface-container rounded-xl p-space-md border border-outline-variant/60 grid grid-cols-1 sm:grid-cols-4 gap-space-sm items-end"
      >
        <div>
          <label className="block font-label-sm text-[10px] uppercase text-outline mb-1">
            Search Row ID / Table / Role
          </label>
          <input
            type="text"
            name="q"
            defaultValue={params.q ?? ""}
            placeholder="e.g. 111, operations..."
            className="w-full h-9 px-3 rounded bg-surface-container-lowest border border-outline-variant text-on-surface text-body-sm"
          />
        </div>
        <div>
          <label className="block font-label-sm text-[10px] uppercase text-outline mb-1">
            Table Name
          </label>
          <select
            name="table"
            defaultValue={params.table ?? "all"}
            className="w-full h-9 px-2 rounded bg-surface-container-lowest border border-outline-variant text-on-surface text-body-sm font-mono"
          >
            <option value="all">All Tables</option>
            {commonTables.map((t) => (
              <option key={t} value={t}>
                {t}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="block font-label-sm text-[10px] uppercase text-outline mb-1">
            Action
          </label>
          <select
            name="action"
            defaultValue={params.action ?? "all"}
            className="w-full h-9 px-2 rounded bg-surface-container-lowest border border-outline-variant text-on-surface text-body-sm"
          >
            <option value="all">All Actions</option>
            <option value="INSERT">INSERT</option>
            <option value="UPDATE">UPDATE</option>
            <option value="DELETE">DELETE</option>
          </select>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="submit"
            className="flex-1 h-9 px-3 rounded bg-secondary text-on-secondary font-label-sm text-label-sm uppercase font-semibold"
          >
            Filter
          </button>
          <Link
            href="/dashboard/audit-log"
            className="h-9 px-3 rounded bg-surface-container-lowest border border-outline-variant text-outline hover:text-on-surface flex items-center justify-center font-label-sm text-label-sm uppercase"
          >
            Reset
          </Link>
        </div>
      </form>

      {/* Ledger Table */}
      <div className="bg-surface-container rounded-xl p-space-md border border-outline-variant/60 space-y-space-md">
        <div className="overflow-x-auto rounded-lg border border-outline-variant bg-surface-container-lowest">
          <table className="w-full text-left border-collapse text-body-sm">
            <thead>
              <tr className="bg-surface-container-low text-outline font-label-sm text-[11px] uppercase tracking-wider h-9 border-b border-outline-variant">
                <th className="px-3 py-2">Timestamp</th>
                <th className="px-3 py-2">Action</th>
                <th className="px-3 py-2">Table</th>
                <th className="px-3 py-2">Row ID</th>
                <th className="px-3 py-2">Actor Role</th>
                <th className="px-3 py-2">Payload Diff (Old → New)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-surface-container-high/40 font-mono text-[12px]">
              {logs.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-8 text-center text-outline font-sans">
                    No audit events match the selected filters.
                  </td>
                </tr>
              ) : (
                logs.map((log) => (
                  <tr key={log.id} className="hover:bg-surface-container-high/40 align-top">
                    <td className="px-3 py-2.5 text-outline whitespace-nowrap">
                      {fmtDate(log.created_at)}
                    </td>
                    <td className="px-3 py-2.5">
                      <span
                        className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${
                          log.action === "DELETE"
                            ? "bg-error/15 text-error"
                            : log.action === "UPDATE"
                              ? "bg-amber-400/15 text-amber-300"
                              : "bg-tertiary/15 text-tertiary"
                        }`}
                      >
                        {log.action}
                      </span>
                    </td>
                    <td className="px-3 py-2.5 text-secondary font-semibold">
                      {log.table_name}
                    </td>
                    <td className="px-3 py-2.5 text-on-surface">
                      {log.row_id ?? "—"}
                    </td>
                    <td className="px-3 py-2.5 text-outline uppercase text-[11px]">
                      {log.actor_role ?? "system"}
                    </td>
                    <td className="px-3 py-2.5 max-w-md">
                      <details className="cursor-pointer">
                        <summary className="text-[11px] text-secondary hover:underline">
                          Inspect JSON
                        </summary>
                        <div className="mt-1.5 space-y-1 text-[10px] bg-surface-container-low p-2 rounded overflow-x-auto max-h-48">
                          {log.old_data && (
                            <div className="text-error">
                              <strong>OLD:</strong> {JSON.stringify(log.old_data)}
                            </div>
                          )}
                          {log.new_data && (
                            <div className="text-tertiary">
                              <strong>NEW:</strong> {JSON.stringify(log.new_data)}
                            </div>
                          )}
                        </div>
                      </details>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        <div className="flex items-center justify-between pt-2 font-mono text-xs text-outline">
          <div>
            Page {page} of {totalPages} ({totalCount} total events)
          </div>
          <div className="flex items-center gap-2">
            {page > 1 && (
              <Link
                href={buildPageHref(page - 1)}
                className="px-3 py-1 rounded bg-surface-container-lowest border border-outline-variant text-on-surface"
              >
                ← Prev
              </Link>
            )}
            {page < totalPages && (
              <Link
                href={buildPageHref(page + 1)}
                className="px-3 py-1 rounded bg-surface-container-lowest border border-outline-variant text-on-surface"
              >
                Next →
              </Link>
            )}
          </div>
        </div>
      </div>
    </main>
  );
}
