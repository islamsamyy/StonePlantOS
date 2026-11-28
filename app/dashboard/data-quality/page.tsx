import Link from "next/link";
import { getCurrentProfile } from "@/lib/auth";
import { createUserServerClient } from "@/lib/supabase/server";
import { fmt, fmtInt, type DataQualityScoreRow } from "@/lib/kpi";
import {
  updateCheckStatusAction,
  bulkResolveChecksAction,
} from "./actions";
import { PageHeroBanner } from "../components/PageHeroBanner";
import { getDashboardLocale } from "@/lib/i18n/server";
import { createL, translateStatus } from "@/lib/i18n";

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

  const [profile, supabase, locale] = await Promise.all([
    getCurrentProfile(),
    createUserServerClient(),
    getDashboardLocale(),
  ]);
  const l = createL(locale);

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

  const severityLabel = (sev: string) => {
    if (sev === "Error") return l("Error", "خطأ");
    if (sev === "Check") return l("Check", "تحقق");
    if (sev === "Info") return l("Info", "معلومة");
    return sev;
  };

  return (
    <div className="p-space-lg space-y-space-lg max-w-[1720px] mx-auto w-full">
      {/* Header Banner */}
      <PageHeroBanner
        icon="verified"
        sectionTag={l("DATA QUALITY", "جودة البيانات")}
        title={l("Data Quality & Integrity Hub", "مركز جودة وسلامة البيانات")}
        badge={
          <span className="px-2 py-0.5 rounded-full bg-tertiary/15 text-tertiary font-label-sm text-[10px] tracking-wider uppercase font-bold flex items-center gap-1.5">
            <span className="w-1.5 h-1.5 rounded-full bg-tertiary" />
            {l("INTEGRITY SCORE:", "درجة السلامة:")} {fmt(scoreRow?.score_pct, 2)}%
          </span>
        }
        description={l(
          "Automated validation rules: never silently fix data; track every discrepancy from Open → Confirmed / Fixed / Ignored.",
          "قواعد تحقق آلية: لا تُعدّل البيانات بصمت مطلقًا؛ تتبّع كل ملاحظة من مفتوح ← مؤكّد / تم الإصلاح / متجاهل."
        )}
        actions={
          <>
            <a
              href="/api/export?dataset=data_checks"
              className="px-space-sm py-1.5 rounded-lg bg-surface-container hover:bg-surface-container-high text-on-surface font-label-sm text-label-sm uppercase flex items-center gap-1.5 border border-outline-variant/60 transition-colors"
            >
              <span className="material-symbols-outlined text-[15px]">
                file_download
              </span>
              {l("Export Checks CSV", "تصدير الفحوصات CSV")}
            </a>

            {canResolve && (
              <form
                action={bulkResolveChecksAction}
                className="flex items-center gap-1.5 font-mono text-xs"
              >
                <select
                  name="severity"
                  defaultValue="ALL"
                  className="bg-surface-container border border-outline-variant rounded-lg px-2 py-1 text-on-surface"
                >
                  <option value="ALL">{l("All Open Checks", "كل الفحوصات المفتوحة")}</option>
                  <option value="Check">{l("Severity: Check", "الخطورة: تحقق")}</option>
                  <option value="Info">{l("Severity: Info", "الخطورة: معلومة")}</option>
                  <option value="Error">{l("Severity: Error", "الخطورة: خطأ")}</option>
                </select>
                <select
                  name="status"
                  defaultValue="Confirmed"
                  className="bg-surface-container border border-outline-variant rounded-lg px-2 py-1 text-on-surface"
                >
                  <option value="Confirmed">{l("Mark Confirmed", "تحديد كمؤكد")}</option>
                  <option value="Fixed">{l("Mark Fixed", "تحديد كتم الإصلاح")}</option>
                  <option value="Ignored">{l("Mark Ignored", "تحديد كمتجاهل")}</option>
                </select>
                <button
                  type="submit"
                  className="px-3 py-1 rounded-lg bg-secondary text-on-secondary font-bold uppercase hover:bg-secondary-fixed transition-colors cursor-pointer"
                >
                  {l("Bulk Apply", "تطبيق جماعي")}
                </button>
              </form>
            )}
          </>
        }
      />

      {/* KPI Blocks */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-space-sm font-mono">
        <div className="bg-surface-container rounded-lg p-space-sm border border-outline-variant/60">
          <span className="font-label-sm text-[10px] uppercase text-outline">
            {l("Data Quality Score", "درجة جودة البيانات")} (data_quality_score)
          </span>
          <div className="font-data-display text-data-display text-tertiary font-bold mt-1">
            {fmt(scoreRow?.score_pct, 2)}%
          </div>
          <span className="text-[11px] text-outline mt-1 block">
            {l("Formula:", "المعادلة:")} 1 − (3E + 1C) / (3 × {fmtInt(scoreRow?.total_operations)} {l("Ops", "عملية")})
          </span>
        </div>

        <div className="bg-surface-container rounded-lg p-space-sm border border-outline-variant/60">
          <span className="font-label-sm text-[10px] uppercase text-outline">
            {l("Open Checks Pending Review", "فحوصات مفتوحة بانتظار المراجعة")}
          </span>
          <div className="font-data-display text-data-display text-warning font-bold mt-1">
            {fmtInt(
              (scoreRow?.open_errors ?? 0) +
                (scoreRow?.open_checks ?? 0) +
                (scoreRow?.open_infos ?? 0)
            )}
          </div>
          <span className="text-[11px] text-outline mt-1 block">
            {fmtInt(scoreRow?.open_errors)} {l("Errors", "أخطاء")} ·{" "}
            {fmtInt(scoreRow?.open_checks)} {l("Checks", "تحقق")} ·{" "}
            {fmtInt(scoreRow?.open_infos)} {l("Info", "معلومة")}
          </span>
        </div>

        <div className="bg-surface-container rounded-lg p-space-sm border border-outline-variant/60">
          <span className="font-label-sm text-[10px] uppercase text-outline">
            {l("Resolved Checks (Confirmed / Fixed / Ignored)", "الفحوصات المحلولة (مؤكد / مصلح / متجاهل)")}
          </span>
          <div className="font-data-display text-data-display text-on-surface font-bold mt-1">
            {fmtInt(resolvedCount)}
          </div>
          <span className="text-[11px] text-tertiary mt-1 block">
            {fmtInt(scoreRow?.confirmed_count)} {l("Confirmed", "مؤكد")} ·{" "}
            {fmtInt(scoreRow?.fixed_count)} {l("Fixed", "تم الإصلاح")} ·{" "}
            {fmtInt(scoreRow?.ignored_count)} {l("Ignored", "متجاهل")}
          </span>
        </div>

        <div className="bg-surface-container rounded-lg p-space-sm border border-outline-variant/60">
          <span className="font-label-sm text-[10px] uppercase text-outline">
            {l("Open Critical Errors", "أخطاء حرجة مفتوحة")}
          </span>
          <div className="font-data-display text-data-display text-error font-bold mt-1">
            {fmtInt(scoreRow?.open_errors)}
          </div>
          <span className="text-[11px] text-outline mt-1 block">
            {l("Zero silent mutations on import", "صفر تعديلات صامتة أثناء الاستيراد")}
          </span>
        </div>
      </div>

      {/* Data Checks Table */}
      <div className="bg-surface-container rounded-xl p-space-md border border-outline-variant/60 space-y-space-md">
        <div className="flex flex-wrap items-center justify-between gap-2 pb-1">
          <div>
            <h2 className="font-headline-sm text-headline-sm text-on-surface font-semibold">
              {l("Validation Ledger", "دفتر فحوصات التحقق")} (data_checks)
            </h2>
            <span className="font-mono text-[11px] text-outline">
              {l(
                `Showing ${checks.length} records • Workflow: Open → Confirmed | Fixed | Ignored`,
                `عرض ${checks.length} سجل • سير العمل: مفتوح ← مؤكد | تم الإصلاح | متجاهل`
              )}
            </span>
          </div>

          <form method="GET" className="flex items-center gap-2 font-mono text-xs">
            <input
              type="text"
              name="op"
              defaultValue={opFilter}
              placeholder={l("Op ID (e.g. 111)", "رقم العملية (111)")}
              className="w-28 bg-surface-container-lowest border border-outline-variant rounded px-2 py-1 text-on-surface"
            />
            <select
              name="severity"
              defaultValue={severityFilter}
              className="bg-surface-container-lowest border border-outline-variant rounded px-2 py-1 text-on-surface"
            >
              <option value="ALL">{l("All Severities", "كل درجات الخطورة")}</option>
              <option value="Error">{l("Error", "خطأ")}</option>
              <option value="Check">{l("Check", "تحقق")}</option>
              <option value="Info">{l("Info", "معلومة")}</option>
            </select>
            <select
              name="status"
              defaultValue={statusFilter}
              className="bg-surface-container-lowest border border-outline-variant rounded px-2 py-1 text-on-surface"
            >
              <option value="ALL">{l("All Statuses", "كل الحالات")}</option>
              <option value="Open">{l("Open", "مفتوح")}</option>
              <option value="Confirmed">{l("Confirmed", "مؤكد")}</option>
              <option value="Fixed">{l("Fixed", "تم الإصلاح")}</option>
              <option value="Ignored">{l("Ignored", "متجاهل")}</option>
            </select>
            <button
              type="submit"
              className="px-3 py-1 rounded bg-secondary text-on-secondary font-semibold uppercase"
            >
              {l("Filter", "تصفية")}
            </button>
          </form>
        </div>

        <div className="overflow-x-auto rounded-lg bg-surface-container-lowest">
          <table className="w-full text-start border-collapse text-body-sm">
            <thead>
              <tr className="bg-surface-container-low text-outline font-label-sm text-[11px] uppercase tracking-wider h-9">
                <th className="px-3 py-2">{l("Check ID", "معرّف الفحص")}</th>
                <th className="px-3 py-2">{l("Operation", "العملية")}</th>
                <th className="px-3 py-2 text-center">{l("Severity", "الخطورة")}</th>
                <th className="px-3 py-2">{l("Field & Discrepancy", "الحقل والقيمة")}</th>
                <th className="px-3 py-2">{l("Diagnostic Message", "رسالة التشخيص")}</th>
                <th className="px-3 py-2 text-center">{l("Status", "الحالة")}</th>
                {canResolve && <th className="px-3 py-2 text-end">{l("Actions", "إجراءات")}</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-surface-container-high/40 font-mono text-[12px]">
              {checks.length === 0 ? (
                <tr>
                  <td
                    colSpan={canResolve ? 7 : 6}
                    className="px-4 py-8 text-center text-outline"
                  >
                    {l("No data checks match the selected filters.", "لا توجد فحوصات تطابق الفلاتر المحددة.")}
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
                            {l(`OP #${chk.operation_id}`, `عملية #${chk.operation_id}`)}
                          </Link>
                        ) : (
                          "—"
                        )}
                      </td>
                      <td className="px-3 py-2.5 text-center">
                        <span
                          className={`px-2 py-0.5 rounded text-[10px] font-bold border ${sevBadge}`}
                        >
                          {severityLabel(chk.severity)}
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
                          {translateStatus(chk.status, locale)}
                        </span>
                      </td>
                      {canResolve && (
                        <td className="px-3 py-2.5 text-end font-sans">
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
                                    {translateStatus(nextSt, locale)}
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
