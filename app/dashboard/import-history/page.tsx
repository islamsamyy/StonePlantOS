import Link from "next/link";
import { getCurrentProfile } from "@/lib/auth";
import { createUserServerClient } from "@/lib/supabase/server";
import { fmtInt, fmtDate } from "@/lib/kpi";
import ReimportButton from "./ReimportButton";
import { PageHeroBanner } from "../components/PageHeroBanner";
import { getDashboardLocale } from "@/lib/i18n/server";
import { createL } from "@/lib/i18n";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Import History & CSV Batch Repository | WireCut OS",
  description:
    "Uploaded CNC machine logs, flat CSV batches, parse statistics, and audit vault",
};

export default async function ImportHistoryPage() {
  const [profile, supabase, locale] = await Promise.all([
    getCurrentProfile(),
    createUserServerClient(),
    getDashboardLocale(),
  ]);
  const l = createL(locale);

  const canReimport =
    profile?.role === "admin" ||
    profile?.role === "supervisor" ||
    profile?.role === "operator";

  const { data: batches } = await supabase
    .from("upload_batches")
    .select("*")
    .order("created_at", { ascending: false });

  const list = batches ?? [];

  const formatKindLabel = (kind: string | null) => {
    if (kind === "machine_log") return l("Native Machine Log (log.CSV)", "سجل الماكينة الأصلي (log.CSV)");
    if (kind === "operations") return l("Operations Log (Flat CSV)", "سجل العمليات (CSV)");
    if (kind === "steps") return l("Recipe Steps Log (Flat CSV)", "سجل خطوات الوصفة (CSV)");
    return kind ?? l("Unknown Format", "تنسيق غير معروف");
  };

  return (
    <div className="p-space-lg space-y-space-lg max-w-[1720px] mx-auto w-full">
      {/* Header Banner */}
      <PageHeroBanner
        icon="history"
        sectionTag={l("DATA ETL", "استيراد البيانات ETL")}
        title={l("Import History & CSV Audit Repository", "سجل الاستيراد ومستودع ملفات CSV")}
        badge={
          <span className="px-2 py-0.5 rounded-full bg-surface-container-high text-tertiary font-label-sm text-[10px] tracking-wider uppercase font-bold">
            {list.length} {l(`ARCHIVED BATCH${list.length === 1 ? "" : "ES"}`, "دفعة مؤرشفة")}
          </span>
        }
        description={
          <>
            {l("History of all machine exports ingested into", "سجل جميع ملفات الماكينة المستوردة إلى")}{" "}
            <code className="font-mono">upload_batches</code>
            {l(", row-level validation statistics, and original raw files in", "، وإحصاءات التحقق على مستوى الصف، والملفات الخام في")}{" "}
            <code className="font-mono">raw-logs</code>.
          </>
        }
        actions={
          <Link
            href="/dashboard/upload"
            className="px-space-sm py-1.5 rounded-lg bg-secondary text-on-secondary font-label-sm text-label-sm uppercase font-semibold flex items-center gap-1.5 hover:bg-secondary-fixed transition-colors"
          >
            <span className="material-symbols-outlined text-[16px]">
              cloud_upload
            </span>
            {l("Upload New Log", "رفع سجل جديد")}
          </Link>
        }
      />

      {/* Batches Table */}
      <div className="bg-surface-container rounded-xl p-space-md border border-outline-variant/60 space-y-space-md">
        <div className="flex items-center justify-between pb-1 flex-wrap gap-2">
          <h2 className="font-headline-sm text-headline-sm text-on-surface font-semibold">
            {l("Uploaded Batches Ledger", "دفتر الدفعات المرفوعة")} (upload_batches)
          </h2>
          <span className="font-mono text-[11px] text-outline">
            {l("Re-importing an archived batch is 100% idempotent via", "إعادة استيراد الدفعة المؤرشفة آمنة بالكامل عبر")}{" "}
            <code className="text-secondary">import_log_payload</code> RPC
          </span>
        </div>

        <div className="overflow-x-auto rounded-lg bg-surface-container-lowest">
          <table className="w-full text-start border-collapse text-body-sm">
            <thead>
              <tr className="bg-surface-container-low text-outline font-label-sm text-[11px] uppercase tracking-wider h-9">
                <th className="px-3 py-2">{l("Batch ID", "معرّف الدفعة")}</th>
                <th className="px-3 py-2">{l("Source Filename", "اسم الملف المصدر")}</th>
                <th className="px-3 py-2">{l("Detected Format", "التنسيق المكتشف")}</th>
                <th className="px-3 py-2">{l("Ingestion Time", "وقت الاستيراد")}</th>
                <th className="px-3 py-2 text-center">{l("Accepted / Read", "المقبول / المقروء")}</th>
                <th className="px-3 py-2 text-center">{l("Rejected", "المرفوض")}</th>
                <th className="px-3 py-2 text-center">{l("Checks Raised", "فحوصات التدقيق")}</th>
                <th className="px-3 py-2 text-end">{l("Storage & Actions", "التخزين والإجراءات")}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-surface-container-high/40 font-mono text-[12px]">
              {list.length === 0 ? (
                <tr>
                  <td colSpan={8} className="px-4 py-8 text-center text-outline">
                    {l("No upload batches recorded yet.", "لم تُسجل دفعات رفع بعد.")}
                  </td>
                </tr>
              ) : (
                list.map((batch) => (
                  <tr
                    key={batch.id}
                    className="hover:bg-surface-container-high/40 transition-colors"
                  >
                    <td className="px-3 py-2.5 text-secondary font-bold">
                      {batch.id.slice(0, 8)}
                    </td>
                    <td className="px-3 py-2.5 text-on-surface font-sans font-semibold">
                      {batch.filename}
                    </td>
                    <td className="px-3 py-2.5 text-outline font-sans text-[11px]">
                      {formatKindLabel(batch.kind)}
                    </td>
                    <td className="px-3 py-2.5 text-on-surface-variant text-[11px]">
                      {fmtDate(batch.created_at)}
                    </td>
                    <td className="px-3 py-2.5 text-center text-tertiary font-bold">
                      {fmtInt(batch.rows_accepted)} / {fmtInt(batch.rows_read)}
                    </td>
                    <td className="px-3 py-2.5 text-center text-outline">
                      {fmtInt(batch.rows_rejected)}
                    </td>
                    <td className="px-3 py-2.5 text-center">
                      <span
                        className={`px-2 py-0.5 rounded text-[11px] font-bold ${
                          (batch.checks_raised ?? 0) > 0
                            ? "text-warning bg-warning/10"
                            : "text-tertiary bg-tertiary/10"
                        }`}
                      >
                        {fmtInt(batch.checks_raised)}
                      </span>
                    </td>
                    <td className="px-3 py-2.5 text-end">
                      <div className="inline-flex items-center justify-end gap-2">
                        {batch.storage_path ? (
                          <a
                            href={`/api/ingest/download?batchId=${batch.id}`}
                            className="px-2 py-0.5 rounded bg-secondary/15 text-secondary hover:bg-secondary hover:text-on-secondary text-[10px] font-bold uppercase transition-colors"
                          >
                            {l("Download Raw", "تحميل الخام")}
                          </a>
                        ) : (
                          <span className="text-[10px] text-outline">{l("No File", "لا يوجد ملف")}</span>
                        )}
                        {canReimport && batch.storage_path && (
                          <ReimportButton
                            batchId={batch.id}
                            kind={batch.kind}
                          />
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
