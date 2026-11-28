import Link from "next/link";
import { redirect } from "next/navigation";
import { getCurrentProfile } from "@/lib/auth";
import { createUserServerClient } from "@/lib/supabase/server";
import { fmtDate } from "@/lib/kpi";
import { PageHeroBanner } from "../components/PageHeroBanner";
import AuditDiffViewer from "./AuditDiffViewer";
import { getDashboardLocale } from "@/lib/i18n/server";
import { createL, translateRole } from "@/lib/i18n";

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
    from?: string;
    to?: string;
    page?: string;
  }>;
}

export default async function AuditLogPage({ searchParams }: AuditLogPageProps) {
  const [profile, locale] = await Promise.all([
    getCurrentProfile(),
    getDashboardLocale(),
  ]);
  const l = createL(locale);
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
  if (params.from && /^\d{4}-\d{2}-\d{2}$/.test(params.from)) {
    query = query.gte("created_at", `${params.from}T00:00:00`);
  }
  if (params.to && /^\d{4}-\d{2}-\d{2}$/.test(params.to)) {
    query = query.lte("created_at", `${params.to}T23:59:59`);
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
    if (params.from) sp.set("from", params.from);
    if (params.to) sp.set("to", params.to);
    sp.set("page", String(targetPage));
    return `/dashboard/audit-log?${sp.toString()}`;
  };

  const [{ data: rows, count }, profilesRes] = await Promise.all([
    query.range(from, to),
    supabase.from("profiles").select("id, full_name, email"),
  ]);
  const logs = rows ?? [];
  const totalCount = count ?? 0;
  const totalPages = Math.max(1, Math.ceil(totalCount / pageSize));

  const actorMap = new Map<string, { name: string | null; email: string }>();
  for (const p of profilesRes.data ?? []) {
    actorMap.set(p.id, { name: p.full_name, email: p.email });
  }

  const commonTables = [
    "operations",
    "operation_stones",
    "operation_steps",
    "operation_stops",
    "operation_operator_shifts",
    "data_checks",
    "upload_batches",
    "inventory_items",
    "inventory_movements",
    "inventory_locations",
    "work_orders",
    "maintenance_tasks",
    "orders",
    "order_lines",
    "order_allocations",
    "cost_inputs",
    "settings",
    "machines",
    "work_shifts",
    "plant_holidays",
    "operators",
    "wires",
    "profiles",
  ];

  return (
    <main className="p-space-lg space-y-space-lg max-w-[1720px] mx-auto w-full">
      <PageHeroBanner
        icon="policy"
        sectionTag={l("ADMIN AUDIT", "تدقيق الإدارة")}
        title={l("Audit Log & Change Trail (audit_log)", "سجل التدقيق وتتبع التغييرات (audit_log)")}
        badge={
          <span className="px-2 py-0.5 rounded-full bg-secondary/15 text-secondary font-label-sm text-[10px] tracking-wider uppercase font-bold">
            {totalCount} {l("EVENTS", "حدث")}
          </span>
        }
        description={l(
          "Automatic Postgres trigger ledger tracking every INSERT, UPDATE, and DELETE with actor role and before/after JSON snapshots.",
          "سجل تدقيق تلقائي يتتبع كل عملية إضافة وتعديل وحذف مع دور المنفّذ ولقطات القيم قبل وبعد التغيير."
        )}
        actions={
          <a
            href="/api/export?dataset=audit_log"
            className="px-space-sm py-1.5 rounded-lg bg-surface-container hover:bg-surface-container-high text-on-surface font-label-sm text-label-sm uppercase flex items-center gap-1.5 transition-colors border border-outline-variant"
          >
            <span className="material-symbols-outlined text-[16px]">download</span>
            {l("Export CSV", "تصدير CSV")}
          </a>
        }
      />

      {/* Filters */}
      <form
        method="GET"
        action="/dashboard/audit-log"
        className="bg-surface-container rounded-xl p-space-md border border-outline-variant/60 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-space-sm items-end"
      >
        <div>
          <label className="block font-label-sm text-[10px] uppercase text-outline mb-1">
            {l("Search Row ID / Table / Role", "بحث بالمعرّف / الجدول / الدور")}
          </label>
          <input
            type="text"
            name="q"
            defaultValue={params.q ?? ""}
            placeholder={l("e.g. 111, operations...", "مثال: 111, operations...")}
            className="w-full h-9 px-3 rounded bg-surface-container-lowest border border-outline-variant text-on-surface text-body-sm"
          />
        </div>
        <div>
          <label className="block font-label-sm text-[10px] uppercase text-outline mb-1">
            {l("Table Name", "اسم الجدول")}
          </label>
          <select
            name="table"
            defaultValue={params.table ?? "all"}
            className="w-full h-9 px-2 rounded bg-surface-container-lowest border border-outline-variant text-on-surface text-body-sm font-mono"
          >
            <option value="all">{l("All Tables", "كل الجداول")}</option>
            {commonTables.map((t) => (
              <option key={t} value={t}>
                {t}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="block font-label-sm text-[10px] uppercase text-outline mb-1">
            {l("Action", "الإجراء")}
          </label>
          <select
            name="action"
            defaultValue={params.action ?? "all"}
            className="w-full h-9 px-2 rounded bg-surface-container-lowest border border-outline-variant text-on-surface text-body-sm"
          >
            <option value="all">{l("All Actions", "كل الإجراءات")}</option>
            <option value="INSERT">INSERT</option>
            <option value="UPDATE">UPDATE</option>
            <option value="DELETE">DELETE</option>
          </select>
        </div>
        <div>
          <label className="block font-label-sm text-[10px] uppercase text-outline mb-1">
            {l("From Date", "من تاريخ")}
          </label>
          <input
            type="date"
            name="from"
            defaultValue={params.from ?? ""}
            className="w-full h-9 px-2 rounded bg-surface-container-lowest border border-outline-variant text-on-surface text-body-sm font-mono"
          />
        </div>
        <div>
          <label className="block font-label-sm text-[10px] uppercase text-outline mb-1">
            {l("To Date", "إلى تاريخ")}
          </label>
          <input
            type="date"
            name="to"
            defaultValue={params.to ?? ""}
            className="w-full h-9 px-2 rounded bg-surface-container-lowest border border-outline-variant text-on-surface text-body-sm font-mono"
          />
        </div>
        <div className="flex items-center gap-2">
          <button
            type="submit"
            className="flex-1 h-9 px-3 rounded bg-secondary text-on-secondary font-label-sm text-label-sm uppercase font-semibold"
          >
            {l("Filter", "تصفية")}
          </button>
          <Link
            href="/dashboard/audit-log"
            className="h-9 px-3 rounded bg-surface-container-lowest border border-outline-variant text-outline hover:text-on-surface flex items-center justify-center font-label-sm text-label-sm uppercase"
          >
            {l("Reset", "إعادة ضبط")}
          </Link>
        </div>
      </form>

      {/* Ledger Table */}
      <div className="bg-surface-container rounded-xl p-space-md border border-outline-variant/60 space-y-space-md">
        <div className="overflow-x-auto rounded-lg border border-outline-variant bg-surface-container-lowest">
          <table className="w-full text-start border-collapse text-body-sm">
            <thead>
              <tr className="bg-surface-container-low text-outline font-label-sm text-[11px] uppercase tracking-wider h-9 border-b border-outline-variant">
                <th className="px-3 py-2">{l("Timestamp", "الوقت")}</th>
                <th className="px-3 py-2">{l("Action", "الإجراء")}</th>
                <th className="px-3 py-2">{l("Table", "الجدول")}</th>
                <th className="px-3 py-2">{l("Row ID", "معرّف الصف")}</th>
                <th className="px-3 py-2">{l("Actor Role", "المنفّذ")}</th>
                <th className="px-3 py-2">{l("Payload Diff (Old → New)", "فروقات البيانات (قبل ← بعد)")}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-surface-container-high/40 font-mono text-[12px]">
              {logs.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-8 text-center text-outline font-sans">
                    {l("No audit events match the selected filters.", "لا توجد أحداث تدقيق تطابق الفلاتر المحددة.")}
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
                              ? "bg-warning-container text-warning"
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
                    <td className="px-3 py-2.5 text-outline text-[11px]">
                      {log.actor_id && actorMap.get(log.actor_id) ? (
                        <div>
                          <div className="font-sans font-semibold text-on-surface leading-tight">
                            {actorMap.get(log.actor_id)?.name ||
                              actorMap.get(log.actor_id)?.email}
                          </div>
                          <div className="uppercase text-[10px] text-secondary">
                            {log.actor_role ? translateRole(log.actor_role, locale) : l("user", "مستخدم")}
                          </div>
                        </div>
                      ) : (
                        <span className="uppercase">
                          {log.actor_role ? translateRole(log.actor_role, locale) : l("system", "النظام")}
                        </span>
                      )}
                    </td>
                    <td className="px-3 py-2.5 max-w-xl">
                      <AuditDiffViewer
                        action={log.action}
                        oldData={log.old_data}
                        newData={log.new_data}
                        locale={locale}
                      />
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        <div className="flex items-center justify-between pt-2 font-mono text-xs text-outline">
          <div>
            {l(
              `Page ${page} of ${totalPages} (${totalCount} total events)`,
              `صفحة ${page} من ${totalPages} (إجمالي ${totalCount} حدث)`
            )}
          </div>
          <div className="flex items-center gap-2">
            {page > 1 && (
              <Link
                href={buildPageHref(page - 1)}
                className="px-3 py-1 rounded bg-surface-container-lowest border border-outline-variant text-on-surface"
              >
                {l("← Prev", "→ السابق")}
              </Link>
            )}
            {page < totalPages && (
              <Link
                href={buildPageHref(page + 1)}
                className="px-3 py-1 rounded bg-surface-container-lowest border border-outline-variant text-on-surface"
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
