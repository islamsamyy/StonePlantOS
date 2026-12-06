import Link from "next/link";
import { getCurrentProfile } from "@/lib/auth";
import { createUserServerClient } from "@/lib/supabase/server";
import { computeRangeStartIso, fmt, fmtDate, fmtInt } from "@/lib/kpi";
import NewOperationDrawer from "./NewOperationDrawer";
import { PageHeroBanner } from "../components/PageHeroBanner";
import { getDashboardLocale } from "@/lib/i18n/server";
import { createL, translateStatus } from "@/lib/i18n";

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
  const [profile, supabase, locale] = await Promise.all([
    getCurrentProfile(),
    createUserServerClient(),
    getDashboardLocale(),
  ]);
  const l = createL(locale);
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
    const cleanOp = params.operator.trim().replace(/[,()*%]/g, "");
    if (cleanOp) {
      const { data: shiftOps } = await supabase
        .from("operation_operator_shifts")
        .select("operation_id")
        .ilike("operator_name", `%${cleanOp}%`);
      const shiftOpIds = Array.from(
        new Set(
          (shiftOps ?? [])
            .map((r) => r.operation_id)
            .filter((id): id is number => Number.isFinite(id))
        )
      );
      if (shiftOpIds.length > 0) {
        query = query.or(
          `operator_start.ilike.%${cleanOp}%,operator_end.ilike.%${cleanOp}%,operation_id.in.(${shiftOpIds.join(",")})`
        );
      } else {
        query = query.or(
          `operator_start.ilike.%${cleanOp}%,operator_end.ilike.%${cleanOp}%`
        );
      }
    }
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
      <PageHeroBanner
        icon="precision_manufacturing"
        sectionTag={l("PRODUCTION", "الإنتاج")}
        title={l("Operations & Cut Tracking", "العمليات وتتبع النشر")}
        badge={
          <span className="px-2.5 py-0.5 rounded-full bg-secondary/15 text-secondary text-[11px] font-semibold">
            {l(`${totalCount} matching operations`, `${totalCount} عملية مطابقة`)}
          </span>
        }
        description={l(
          "Server-side database filtering & pagination across all cutting runs, stone blocks, diamond wires, and recipe steps.",
          "تصفية وترقيم مباشر من قاعدة البيانات عبر جميع عمليات النشر وكتل الرخام والأسلاك الماسية وخطوات الوصفة."
        )}
        actions={
          <>
            <a
              href={buildExportHref()}
              className="h-9 px-3 rounded-lg bg-surface-container hover:bg-surface-container-high text-on-surface text-xs font-medium flex items-center gap-1.5 transition-colors border border-outline-variant"
            >
              <span className="material-symbols-outlined text-[16px]" aria-hidden="true">download</span>
              {l("Export Filtered CSV", "تصدير CSV المصفّى")}
            </a>
            <Link
              href="/dashboard/upload"
              className="h-9 px-3 rounded-lg bg-surface-container hover:bg-surface-container-high text-on-surface text-xs font-medium flex items-center gap-1.5 transition-colors border border-outline-variant"
            >
              <span className="material-symbols-outlined text-[16px]" aria-hidden="true">upload_file</span>
              {l("Import CSV", "استيراد CSV")}
            </Link>
            {canCreateOp && (
              <NewOperationDrawer
                nextSuggestedOpId={nextSuggestedOpId}
                stoneOptions={(stonesRes.data ?? []).map((s) => s.name)}
                wireOptions={(wiresRes.data ?? []).map((w) => w.serial)}
              />
            )}
          </>
        }
      />

      {/* Server-Side Filter Form */}
      <form
        method="GET"
        action="/dashboard/operations"
        aria-label={l("Filter operations", "تصفية العمليات")}
        className="bg-surface-container rounded-xl p-space-md border border-outline-variant/60 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-7 gap-space-sm items-end"
      >
        <div>
          <label htmlFor="ops-filter-q" className="block text-[11px] font-medium text-outline mb-1">
            {l("Search Op / Block / Wire", "بحث: عملية / كتلة / سلك")}
          </label>
          <input
            id="ops-filter-q"
            type="text"
            name="q"
            defaultValue={params.q ?? ""}
            placeholder={l("e.g. 108, BL60LF, Volax...", "مثال: 108، BL60LF، Volax...")}
            className="w-full h-9 px-3 rounded bg-surface-container-lowest border border-outline-variant text-on-surface text-body-sm"
          />
        </div>

        <div>
          <label htmlFor="ops-filter-stone" className="block text-[11px] font-medium text-outline mb-1">
            {l("Stone Type", "نوع الحجر")}
          </label>
          <select
            id="ops-filter-stone"
            name="stone"
            defaultValue={params.stone ?? "all"}
            className="w-full h-9 px-2 rounded bg-surface-container-lowest border border-outline-variant text-on-surface text-body-sm"
          >
            <option value="all">{l("All Stones", "جميع الأحجار")}</option>
            {(stonesRes.data ?? []).map((s) => (
              <option key={s.name} value={s.name}>
                {s.name}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label htmlFor="ops-filter-wire" className="block text-[11px] font-medium text-outline mb-1">
            {l("Wire Serial", "رقم السلك")}
          </label>
          <select
            id="ops-filter-wire"
            name="wire"
            defaultValue={params.wire ?? "all"}
            className="w-full h-9 px-2 rounded bg-surface-container-lowest border border-outline-variant text-on-surface text-body-sm font-mono"
          >
            <option value="all">
              {l(`All Wires (${wiresRes.data?.length ?? 0})`, `جميع الأسلاك (${wiresRes.data?.length ?? 0})`)}
            </option>
            {(wiresRes.data ?? []).map((w) => (
              <option key={w.serial} value={w.serial}>
                {w.serial}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label htmlFor="ops-filter-status" className="block text-[11px] font-medium text-outline mb-1">
            {l("Status", "الحالة")}
          </label>
          <select
            id="ops-filter-status"
            name="status"
            defaultValue={params.status ?? "all"}
            className="w-full h-9 px-2 rounded bg-surface-container-lowest border border-outline-variant text-on-surface text-body-sm"
          >
            <option value="all">{l("All Statuses", "جميع الحالات")}</option>
            <option value="running">{l("Running", "جارية")}</option>
            <option value="completed">{l("Completed", "مكتملة")}</option>
            <option value="aborted">{l("Aborted / Incomplete", "متوقفة / غير مكتملة")}</option>
          </select>
        </div>

        <div>
          <label htmlFor="ops-filter-groove" className="block text-[11px] font-medium text-outline mb-1">
            {l("Groove Set (1–24)", "مجموعة المجاري (1–24)")}
          </label>
          <select
            id="ops-filter-groove"
            name="groove"
            defaultValue={params.groove ?? "all"}
            className="w-full h-9 px-2 rounded bg-surface-container-lowest border border-outline-variant text-on-surface text-body-sm"
          >
            <option value="all">{l("All Groove Sets", "جميع مجموعات المجاري")}</option>
            {Array.from({ length: 24 }, (_, i) => i + 1).map((g) => (
              <option key={g} value={String(g)}>
                {l(`Groove Set #${g}`, `مجموعة مجاري #${g}`)}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label htmlFor="ops-filter-sort" className="block text-[11px] font-medium text-outline mb-1">
            {l("Sort By", "ترتيب حسب")}
          </label>
          <select
            id="ops-filter-sort"
            name="sort"
            defaultValue={params.sort ?? "id_desc"}
            className="w-full h-9 px-2 rounded bg-surface-container-lowest border border-outline-variant text-on-surface text-body-sm"
          >
            <option value="id_desc">{l("Op ID (Newest First)", "رقم العملية (الأحدث أولاً)")}</option>
            <option value="started_asc">{l("Start Date (Oldest First)", "تاريخ البدء (الأقدم أولاً)")}</option>
            <option value="area_desc">{l("Sawn Area (Highest)", "المساحة المنشورة (الأعلى)")}</option>
            <option value="rate_desc">{l("Cutting Rate (Fastest m²/h)", "معدل النشر (الأسرع m²/h)")}</option>
            <option value="hours_desc">{l("Duration (Longest h)", "المدة (الأطول h)")}</option>
          </select>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="submit"
            className="flex-1 h-9 px-3 rounded bg-secondary text-on-secondary font-label-sm text-label-sm uppercase font-semibold cursor-pointer"
          >
            {l("Apply Filters", "تطبيق")}
          </button>
          <Link
            href="/dashboard/operations"
            className="h-9 px-3 rounded bg-surface-container-lowest border border-outline-variant text-outline hover:text-on-surface flex items-center justify-center font-label-sm text-label-sm uppercase"
          >
            {l("Reset", "مسح")}
          </Link>
        </div>
      </form>

      {/* Operations Table */}
      <div className="bg-surface-container rounded-xl p-space-md border border-outline-variant/60 space-y-space-md">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="font-mono text-xs text-outline">
            {l(`Page ${page} of ${totalPages}`, `صفحة ${page} من ${totalPages}`)} •{" "}
            {l("Page Σ Area:", "مجموع مساحة الصفحة:")}{" "}
            <strong className="text-secondary" dir="ltr">{fmt(pageAreaSum, 2, "m²")}</strong> •{" "}
            {l("Page Σ Hours:", "مجموع ساعات الصفحة:")}{" "}
            <strong className="text-on-surface" dir="ltr">{fmt(pageHoursSum, 2, "h")}</strong>
          </div>
          <div className="text-xs text-outline">
            {l("Live production & cutting ledger", "دفتر الإنتاج والنشر المباشر")}
          </div>
        </div>

        <div className="overflow-x-auto rounded-lg border border-outline-variant bg-surface-container-lowest">
          <table className="w-full text-start border-collapse text-body-sm">
            <thead>
              <tr className="bg-surface-container-low text-outline font-label-sm text-[11px] uppercase tracking-wider h-9 border-b border-outline-variant">
                <th className="px-3 py-2 text-start">{l("Op #", "العملية #")}</th>
                <th className="px-3 py-2 text-start">{l("Status", "الحالة")}</th>
                <th className="px-3 py-2 text-start">{l("Started / Ended", "البداية / النهاية")}</th>
                <th className="px-3 py-2 text-start">{l("Stone(s) & Block(s)", "الأحجار والكتل")}</th>
                <th className="px-3 py-2 text-start">{l("Wire Serial", "رقم السلك")}</th>
                <th className="px-3 py-2 text-start">{l("Operator / Groove", "المشغل / المجاري")}</th>
                <th className="px-3 py-2 text-end">{l("Slabs", "الألواح")}</th>
                <th className="px-3 py-2 text-end">{l("Area (m²)", "المساحة (m²)")}</th>
                <th className="px-3 py-2 text-end">{l("Hours", "الساعات")}</th>
                <th className="px-3 py-2 text-end">{l("Rate (m²/h)", "المعدل (m²/h)")}</th>
                <th className="px-3 py-2 text-end">{l("Wire (m)", "السلك (m)")}</th>
                <th className="px-3 py-2 text-end">m/m²</th>
                <th className="px-3 py-2 text-end">{l("Downtime (h)", "التوقف (h)")}</th>
                <th className="px-3 py-2 text-end">{l("Checks", "الفحوصات")}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-surface-container-high/40 font-mono text-[12px]">
              {operations.length === 0 ? (
                <tr>
                  <td colSpan={14} className="px-4 py-10 text-center text-outline font-sans">
                    {l("No operations match the selected database filters.", "لا توجد عمليات مطابقة لعوامل التصفية المحددة.")}
                  </td>
                </tr>
              ) : (
                operations.map((op) => {
                  const opId = op.operation_id ?? 0;
                  const isRunning = op.status === "running";
                  const isAborted = op.status === "aborted";
                  const openIssues = (op.open_errors ?? 0) + (op.open_checks ?? 0);

                  return (
                    <tr
                      key={opId}
                      className="hover:bg-surface-container-high/50 transition-colors"
                    >
                      <td className="px-3 py-2.5 text-secondary font-bold text-start">
                        <Link
                          href={`/dashboard/operations/${opId}`}
                          className="hover:underline"
                        >
                          #{opId}
                        </Link>
                      </td>
                      <td className="px-3 py-2.5 font-sans text-start">
                        {isRunning ? (
                          <span className="px-2 py-0.5 rounded bg-warning-container text-warning text-[10px] font-bold uppercase border border-warning/30">
                            {translateStatus("running", locale)}
                          </span>
                        ) : isAborted ? (
                          <span className="px-2 py-0.5 rounded bg-error/15 text-error text-[10px] font-bold uppercase border border-error/35">
                            {translateStatus("aborted", locale)}
                          </span>
                        ) : (
                          <span className="px-2 py-0.5 rounded bg-tertiary/15 text-tertiary text-[10px] font-bold uppercase border border-tertiary/30">
                            {translateStatus("completed", locale)}
                          </span>
                        )}
                      </td>
                      <td className="px-3 py-2.5 text-on-surface-variant text-start">
                        <span dir="ltr" className="inline-block">
                          <div>{fmtDate(op.started_at)}</div>
                          <div className="text-[10px] text-outline">
                            → {fmtDate(op.ended_at)}
                          </div>
                        </span>
                      </td>
                      <td className="px-3 py-2.5 font-sans text-start">
                        <div className="text-on-surface font-semibold">
                          {op.stone_names || "—"}
                        </div>
                        <div className="text-[11px] font-mono text-outline">
                          {l("Block:", "الكتلة:")} {op.block_nos || "—"}
                        </div>
                      </td>
                      <td className="px-3 py-2.5 text-on-surface text-start">
                        {op.wire_serial ? (
                          <Link
                            href={`/dashboard/wires/${encodeURIComponent(op.wire_serial)}`}
                            className="text-secondary hover:underline font-semibold"
                            dir="ltr"
                          >
                            {op.wire_serial}
                          </Link>
                        ) : (
                          <span>—</span>
                        )}
                      </td>
                      <td className="px-3 py-2.5 font-sans text-on-surface-variant text-xs text-start">
                        <div>{op.operator_start || "—"}</div>
                        <div className="text-[10px] font-mono text-outline">
                          {l("Groove:", "المجاري:")}{" "}
                          {op.groove_set
                            ? `#${op.groove_set} (${l("Use", "استخدام")} ${op.groove_use_no ?? "—"})`
                            : "—"}
                        </div>
                      </td>
                      <td className="px-3 py-2.5 text-end">
                        {fmtInt(op.slabs)}
                      </td>
                      <td className="px-3 py-2.5 text-end text-secondary font-bold">
                        {fmt(op.area_m2, 2)}
                      </td>
                      <td className="px-3 py-2.5 text-end">{fmt(op.hours, 2)}</td>
                      <td className="px-3 py-2.5 text-end text-tertiary font-semibold">
                        {fmt(op.rate_m2_h, 2)}
                      </td>
                      <td className="px-3 py-2.5 text-end">{fmt(op.line_m, 1)}</td>
                      <td className="px-3 py-2.5 text-end">
                        {fmt(op.line_per_m2, 2)}
                      </td>
                      <td className="px-3 py-2.5 text-end text-outline">
                        {fmt(op.downtime_before_h, 2)}
                      </td>
                      <td className="px-3 py-2.5 text-end">
                        {openIssues > 0 ? (
                          <Link
                            href={`/dashboard/operations/${opId}`}
                            className="px-2 py-0.5 rounded bg-warning-container text-warning text-[10px] font-bold border border-warning/30"
                          >
                            {l(`${openIssues} Open`, `${openIssues} مفتوح`)}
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
            {l(
              `Showing ${totalCount === 0 ? 0 : from + 1} – ${Math.min(to + 1, totalCount)} of ${totalCount} operations`,
              `عرض ${totalCount === 0 ? 0 : from + 1} – ${Math.min(to + 1, totalCount)} من أصل ${totalCount} عملية`
            )}
          </div>
          <div className="flex items-center gap-2">
            {page > 1 && (
              <Link
                href={buildPageHref(page - 1)}
                className="px-3 py-1 rounded bg-surface-container-lowest border border-outline-variant text-on-surface hover:border-secondary"
              >
                {l("← Previous", "→ السابق")}
              </Link>
            )}
            <span className="px-2 text-on-surface">
              {l(`Page ${page} / ${totalPages}`, `صفحة ${page} / ${totalPages}`)}
            </span>
            {page < totalPages && (
              <Link
                href={buildPageHref(page + 1)}
                className="px-3 py-1 rounded bg-surface-container-lowest border border-outline-variant text-on-surface hover:border-secondary"
              >
                {l("Next →", "التالي ←")}
              </Link>
            )}
          </div>
        </div>
      </div>
    </main>
  );
}
