import Link from "next/link";
import { getCurrentProfile } from "@/lib/auth";
import { createUserServerClient } from "@/lib/supabase/server";
import { computeRangeStartIso, fmt, fmtDate, fmtInt } from "@/lib/kpi";
import NewOperationDrawer from "./NewOperationDrawer";

export const metadata = {
  title: "Operations & Cut Tracking | WireCut OS",
  description:
    "Server-paginated operations log with stone, wire, operator, groove set, and date filtering from Supabase",
};

interface OperationsPageProps {
  searchParams: Promise<{
    page?: string;
    q?: string;
    stone?: string;
    wire?: string;
    operator?: string;
    status?: string;
    groove?: string;
    sort?: string;
    range?: string;
    machine?: string;
  }>;
}

export default async function OperationsPage({
  searchParams,
}: OperationsPageProps) {
  const params = await searchParams;
  const [profile, supabase] = await Promise.all([
    getCurrentProfile(),
    createUserServerClient(),
  ]);
  const canCreateOp =
    profile?.role === "admin" ||
    profile?.role === "supervisor" ||
    profile?.role === "operator";

  const page = Math.max(1, Number(params.page ?? 1) || 1);
  const pageSize = 20;

  // Fetch filter dropdown options + latest operation date/id
  const [stonesRes, wiresRes, latestOpRes] = await Promise.all([
    supabase.from("stones").select("name").order("name", { ascending: true }),
    supabase.from("wires").select("serial").order("serial", { ascending: true }),
    supabase
      .from("operation_kpis")
      .select("operation_id, started_at")
      .order("operation_id", { ascending: false })
      .limit(1)
      .maybeSingle(),
  ]);

  const nextSuggestedOpId = (latestOpRes.data?.operation_id ?? 0) + 1;

  const cutoffDate = computeRangeStartIso(
    params.range,
    latestOpRes.data?.started_at ?? null
  );

  // Build server-side Supabase query on operation_kpis view
  let query = supabase
    .from("operation_kpis")
    .select("*", { count: "exact" });

  if (params.status && params.status !== "all") {
    query = query.eq("status", params.status);
  }
  if (params.stone && params.stone !== "all") {
    query = query.ilike("stone_names", `%${params.stone}%`);
  }
  if (params.wire && params.wire !== "all") {
    query = query.eq("wire_serial", params.wire);
  }
  if (params.operator && params.operator !== "all") {
    query = query.ilike("operator_start", `%${params.operator}%`);
  }
  if (params.groove && params.groove !== "all") {
    const g = Number(params.groove);
    if (Number.isFinite(g)) {
      query = query.eq("groove_set", g);
    }
  }
  if (params.machine && params.machine !== "all") {
    query = query.eq("machine_code", params.machine);
  }
  if (cutoffDate) {
    query = query.gte("started_at", `${cutoffDate}T00:00:00`);
  }
  if (params.q && params.q.trim()) {
    const q = params.q.trim().replace(/[,()*%]/g, "");
    if (q) {
      const asNum = Number(q.replace(/^#/, ""));
      if (Number.isFinite(asNum) && asNum > 0) {
        query = query.or(
          `operation_id.eq.${asNum},wire_serial.ilike.%${q}%,stone_names.ilike.%${q}%,block_nos.ilike.%${q}%`
        );
      } else {
        query = query.or(
          `wire_serial.ilike.%${q}%,stone_names.ilike.%${q}%,block_nos.ilike.%${q}%,operator_start.ilike.%${q}%`
        );
      }
    }
  }

  // Sorting
  const sort = params.sort ?? "id_desc";
  if (sort === "started_asc") {
    query = query.order("started_at", { ascending: true });
  } else if (sort === "area_desc") {
    query = query.order("area_m2", { ascending: false, nullsFirst: false });
  } else if (sort === "rate_desc") {
    query = query.order("rate_m2_h", { ascending: false, nullsFirst: false });
  } else if (sort === "hours_desc") {
    query = query.order("hours", { ascending: false, nullsFirst: false });
  } else {
    query = query.order("operation_id", { ascending: false });
  }

  const from = (page - 1) * pageSize;
  const to = from + pageSize - 1;
  const { data: rows, count } = await query.range(from, to);

  const operations = rows ?? [];
  const totalCount = count ?? 0;
  const totalPages = Math.max(1, Math.ceil(totalCount / pageSize));

  // Build pagination URL helper
  const buildPageHref = (targetPage: number) => {
    const sp = new URLSearchParams();
    if (params.q) sp.set("q", params.q);
    if (params.stone) sp.set("stone", params.stone);
    if (params.wire) sp.set("wire", params.wire);
    if (params.operator) sp.set("operator", params.operator);
    if (params.status) sp.set("status", params.status);
    if (params.groove) sp.set("groove", params.groove);
    if (params.sort) sp.set("sort", params.sort);
    if (params.range) sp.set("range", params.range);
    if (params.machine) sp.set("machine", params.machine);
    sp.set("page", String(targetPage));
    return `/dashboard/operations?${sp.toString()}`;
  };

  const buildExportHref = () => {
    const sp = new URLSearchParams({ dataset: "operations" });
    if (params.q) sp.set("q", params.q);
    if (params.stone) sp.set("stone", params.stone);
    if (params.wire) sp.set("wire", params.wire);
    if (params.status) sp.set("status", params.status);
    if (params.groove) sp.set("groove", params.groove);
    if (params.machine) sp.set("machine", params.machine);
    return `/api/export?${sp.toString()}`;
  };

  const pageAreaSum = operations.reduce((a, r) => a + (r.area_m2 ?? 0), 0);
  const pageHoursSum = operations.reduce((a, r) => a + (r.hours ?? 0), 0);

  return (
    <main className="p-space-lg space-y-space-lg max-w-[1720px] mx-auto w-full">
      {/* Header Banner */}
      <div className="bg-surface-container-low rounded-xl p-space-md flex flex-wrap items-center justify-between gap-space-md border border-outline-variant/60">
        <div className="flex items-center gap-space-md min-w-0">
          <div className="w-10 h-10 rounded-lg bg-surface-container-highest flex items-center justify-center shrink-0 text-secondary">
            <span className="material-symbols-outlined text-[24px]">
              precision_manufacturing
            </span>
          </div>
          <div>
            <div className="flex items-center gap-space-sm flex-wrap">
              <h1 className="font-headline-md text-headline-md text-on-surface tracking-tight font-semibold">
                Operations &amp; Cut Tracking
              </h1>
              <span className="px-2.5 py-0.5 rounded-full bg-secondary/15 text-secondary text-[11px] font-semibold">
                {totalCount} matching operations
              </span>
            </div>
            <p className="font-body-sm text-body-sm text-outline mt-0.5">
              Server-side database filtering &amp; pagination across all cutting runs, stone blocks, diamond wires, and recipe steps.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-space-sm">
          <a
            href={buildExportHref()}
            className="h-9 px-3 rounded bg-surface-container hover:bg-surface-container-high text-on-surface text-xs font-medium flex items-center gap-1.5 transition-colors border border-outline-variant"
          >
            <span className="material-symbols-outlined text-[16px]" aria-hidden="true">download</span>
            Export Filtered CSV
          </a>
          <Link
            href="/dashboard/upload"
            className="h-9 px-3 rounded bg-surface-container hover:bg-surface-container-high text-on-surface text-xs font-medium flex items-center gap-1.5 transition-colors border border-outline-variant"
          >
            <span className="material-symbols-outlined text-[16px]" aria-hidden="true">upload_file</span>
            Import CSV
          </Link>
          {canCreateOp && (
            <NewOperationDrawer
              nextSuggestedOpId={nextSuggestedOpId}
              stoneOptions={(stonesRes.data ?? []).map((s) => s.name)}
              wireOptions={(wiresRes.data ?? []).map((w) => w.serial)}
            />
          )}
        </div>
      </div>

      {/* Server-Side Filter Form */}
      <form
        method="GET"
        action="/dashboard/operations"
        aria-label="Filter operations"
        className="bg-surface-container rounded-xl p-space-md border border-outline-variant/60 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-7 gap-space-sm items-end"
      >
        <div>
          <label htmlFor="ops-filter-q" className="block text-[11px] font-medium text-outline mb-1">
            Search Op / Block / Wire
          </label>
          <input
            id="ops-filter-q"
            type="text"
            name="q"
            defaultValue={params.q ?? ""}
            placeholder="e.g. 108, BL60LF, Volax..."
            className="w-full h-9 px-3 rounded bg-surface-container-lowest border border-outline-variant text-on-surface text-body-sm"
          />
        </div>

        <div>
          <label htmlFor="ops-filter-stone" className="block text-[11px] font-medium text-outline mb-1">
            Stone Type
          </label>
          <select
            id="ops-filter-stone"
            name="stone"
            defaultValue={params.stone ?? "all"}
            className="w-full h-9 px-2 rounded bg-surface-container-lowest border border-outline-variant text-on-surface text-body-sm"
          >
            <option value="all">All Stones</option>
            {(stonesRes.data ?? []).map((s) => (
              <option key={s.name} value={s.name}>
                {s.name}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label htmlFor="ops-filter-wire" className="block text-[11px] font-medium text-outline mb-1">
            Wire Serial
          </label>
          <select
            id="ops-filter-wire"
            name="wire"
            defaultValue={params.wire ?? "all"}
            className="w-full h-9 px-2 rounded bg-surface-container-lowest border border-outline-variant text-on-surface text-body-sm font-mono"
          >
            <option value="all">All Wires ({wiresRes.data?.length ?? 0})</option>
            {(wiresRes.data ?? []).map((w) => (
              <option key={w.serial} value={w.serial}>
                {w.serial}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label htmlFor="ops-filter-status" className="block text-[11px] font-medium text-outline mb-1">
            Status
          </label>
          <select
            id="ops-filter-status"
            name="status"
            defaultValue={params.status ?? "all"}
            className="w-full h-9 px-2 rounded bg-surface-container-lowest border border-outline-variant text-on-surface text-body-sm"
          >
            <option value="all">All Statuses</option>
            <option value="running">Running</option>
            <option value="completed">Completed</option>
          </select>
        </div>

        <div>
          <label htmlFor="ops-filter-groove" className="block text-[11px] font-medium text-outline mb-1">
            Groove Set (1–6)
          </label>
          <select
            id="ops-filter-groove"
            name="groove"
            defaultValue={params.groove ?? "all"}
            className="w-full h-9 px-2 rounded bg-surface-container-lowest border border-outline-variant text-on-surface text-body-sm"
          >
            <option value="all">All Groove Sets</option>
            {[1, 2, 3, 4, 5, 6].map((g) => (
              <option key={g} value={String(g)}>
                Groove Set #{g}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label htmlFor="ops-filter-sort" className="block text-[11px] font-medium text-outline mb-1">
            Sort By
          </label>
          <select
            id="ops-filter-sort"
            name="sort"
            defaultValue={params.sort ?? "id_desc"}
            className="w-full h-9 px-2 rounded bg-surface-container-lowest border border-outline-variant text-on-surface text-body-sm"
          >
            <option value="id_desc">Op ID (Newest First)</option>
            <option value="started_asc">Start Date (Oldest First)</option>
            <option value="area_desc">Sawn Area (Highest)</option>
            <option value="rate_desc">Cutting Rate (Fastest m²/h)</option>
            <option value="hours_desc">Duration (Longest h)</option>
          </select>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="submit"
            className="flex-1 h-9 px-3 rounded bg-secondary text-on-secondary font-label-sm text-label-sm uppercase font-semibold"
          >
            Apply Filters
          </button>
          <Link
            href="/dashboard/operations"
            className="h-9 px-3 rounded bg-surface-container-lowest border border-outline-variant text-outline hover:text-on-surface flex items-center justify-center font-label-sm text-label-sm uppercase"
          >
            Reset
          </Link>
        </div>
      </form>

      {/* Operations Table */}
      <div className="bg-surface-container rounded-xl p-space-md border border-outline-variant/60 space-y-space-md">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="font-mono text-xs text-outline">
            Page {page} of {totalPages} • Page Σ Area:{" "}
            <strong className="text-secondary">{fmt(pageAreaSum, 2, "m²")}</strong> •
            Page Σ Hours:{" "}
            <strong className="text-on-surface">{fmt(pageHoursSum, 2, "h")}</strong>
          </div>
          <div className="text-xs text-outline">
            Live production &amp; cutting ledger
          </div>
        </div>

        <div className="overflow-x-auto rounded-lg border border-outline-variant bg-surface-container-lowest">
          <table className="w-full text-left border-collapse text-body-sm">
            <thead>
              <tr className="bg-surface-container-low text-outline font-label-sm text-[11px] uppercase tracking-wider h-9 border-b border-outline-variant">
                <th className="px-3 py-2">Op #</th>
                <th className="px-3 py-2">Status</th>
                <th className="px-3 py-2">Started / Ended</th>
                <th className="px-3 py-2">Stone(s) &amp; Block(s)</th>
                <th className="px-3 py-2">Wire Serial</th>
                <th className="px-3 py-2">Operator / Groove</th>
                <th className="px-3 py-2 text-right">Slabs</th>
                <th className="px-3 py-2 text-right">Area (m²)</th>
                <th className="px-3 py-2 text-right">Hours</th>
                <th className="px-3 py-2 text-right">Rate (m²/h)</th>
                <th className="px-3 py-2 text-right">Wire (m)</th>
                <th className="px-3 py-2 text-right">m/m²</th>
                <th className="px-3 py-2 text-right">Downtime (h)</th>
                <th className="px-3 py-2 text-right">Checks</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-surface-container-high/40 font-mono text-[12px]">
              {operations.length === 0 ? (
                <tr>
                  <td colSpan={14} className="px-4 py-10 text-center text-outline font-sans">
                    No operations match the selected database filters.
                  </td>
                </tr>
              ) : (
                operations.map((op) => {
                  const opId = op.operation_id ?? 0;
                  const isRunning = op.status === "running";
                  const openIssues = (op.open_errors ?? 0) + (op.open_checks ?? 0);

                  return (
                    <tr
                      key={opId}
                      className="hover:bg-surface-container-high/50 transition-colors"
                    >
                      <td className="px-3 py-2.5 text-secondary font-bold">
                        <Link
                          href={`/dashboard/operations/${opId}`}
                          className="hover:underline"
                        >
                          #{opId}
                        </Link>
                      </td>
                      <td className="px-3 py-2.5 font-sans">
                        {isRunning ? (
                          <span className="px-2 py-0.5 rounded bg-amber-400/15 text-amber-300 text-[10px] font-bold uppercase border border-amber-400/30">
                            RUNNING
                          </span>
                        ) : (
                          <span className="px-2 py-0.5 rounded bg-tertiary/15 text-tertiary text-[10px] font-bold uppercase border border-tertiary/30">
                            COMPLETED
                          </span>
                        )}
                      </td>
                      <td className="px-3 py-2.5 text-on-surface-variant">
                        <div>{fmtDate(op.started_at)}</div>
                        <div className="text-[10px] text-outline">
                          → {fmtDate(op.ended_at)}
                        </div>
                      </td>
                      <td className="px-3 py-2.5 font-sans">
                        <div className="text-on-surface font-semibold">
                          {op.stone_names || "—"}
                        </div>
                        <div className="text-[11px] font-mono text-outline">
                          Block: {op.block_nos || "—"}
                        </div>
                      </td>
                      <td className="px-3 py-2.5 text-on-surface">
                        {op.wire_serial ?? "—"}
                      </td>
                      <td className="px-3 py-2.5 font-sans text-on-surface-variant text-xs">
                        <div>{op.operator_start || "—"}</div>
                        <div className="text-[10px] font-mono text-outline">
                          Groove: {op.groove_set ? `#${op.groove_set} (Use ${op.groove_use_no ?? "—"})` : "—"}
                        </div>
                      </td>
                      <td className="px-3 py-2.5 text-right">
                        {fmtInt(op.slabs)}
                      </td>
                      <td className="px-3 py-2.5 text-right text-secondary font-bold">
                        {fmt(op.area_m2, 2)}
                      </td>
                      <td className="px-3 py-2.5 text-right">{fmt(op.hours, 2)}</td>
                      <td className="px-3 py-2.5 text-right text-tertiary font-semibold">
                        {fmt(op.rate_m2_h, 2)}
                      </td>
                      <td className="px-3 py-2.5 text-right">{fmt(op.line_m, 1)}</td>
                      <td className="px-3 py-2.5 text-right">
                        {fmt(op.line_per_m2, 2)}
                      </td>
                      <td className="px-3 py-2.5 text-right text-outline">
                        {fmt(op.downtime_before_h, 2)}
                      </td>
                      <td className="px-3 py-2.5 text-right">
                        {openIssues > 0 ? (
                          <Link
                            href={`/dashboard/operations/${opId}`}
                            className="px-2 py-0.5 rounded bg-amber-400/15 text-amber-300 text-[10px] font-bold"
                          >
                            {openIssues} Open
                          </Link>
                        ) : (
                          <span className="text-outline">—</span>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination Bar */}
        <div className="flex items-center justify-between pt-2 font-mono text-xs text-outline">
          <div>
            Showing {totalCount === 0 ? 0 : from + 1} –{" "}
            {Math.min(to + 1, totalCount)} of {totalCount} operations
          </div>
          <div className="flex items-center gap-2">
            {page > 1 && (
              <Link
                href={buildPageHref(page - 1)}
                className="px-3 py-1 rounded bg-surface-container-lowest border border-outline-variant text-on-surface hover:border-secondary"
              >
                ← Previous
              </Link>
            )}
            <span className="px-2 text-on-surface">
              Page {page} / {totalPages}
            </span>
            {page < totalPages && (
              <Link
                href={buildPageHref(page + 1)}
                className="px-3 py-1 rounded bg-surface-container-lowest border border-outline-variant text-on-surface hover:border-secondary"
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
