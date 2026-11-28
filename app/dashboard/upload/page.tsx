import Link from "next/link";
import { createUserServerClient } from "@/lib/supabase/server";
import { fmtInt, fmtDate } from "@/lib/kpi";
import UploadClientForm from "./UploadClientForm";
import { RemoveBatchButton } from "./RemoveBatchButton";
import { PageHeroBanner } from "../components/PageHeroBanner";
import { getDashboardLocale } from "@/lib/i18n/server";
import { createL } from "@/lib/i18n";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Upload Log & CSV ETL Ingestor | WireCut OS",
  description:
    "Auto-detecting CSV ingestor for native machine logs (log.CSV), flat operations logs, and recipe steps logs",
};

export default async function UploadPage() {
  const [supabase, locale] = await Promise.all([
    createUserServerClient(),
    getDashboardLocale(),
  ]);
  const l = createL(locale);

  const [maxOpRes, batchesRes, stonesRes, wiresRes] = await Promise.all([
    supabase
      .from("operations")
      .select("id")
      .order("id", { ascending: false })
      .limit(1)
      .maybeSingle(),
    supabase
      .from("upload_batches")
      .select("*")
      .order("created_at", { ascending: false })
      .limit(10),
    supabase.from("stones").select("name").order("name", { ascending: true }),
    supabase.from("wires").select("serial").order("serial", { ascending: true }),
  ]);

  const nextSuggestedOpId = (maxOpRes.data?.id ?? 110) + 1;
  const recentBatches = batchesRes.data ?? [];
  const stoneOptions = (stonesRes.data ?? []).map((s) => s.name);
  const wireOptions = (wiresRes.data ?? []).map((w) => w.serial);

  return (
    <main className="relative bg-surface min-h-[calc(100vh-3.5rem)] text-on-surface">
      <div className="p-space-lg space-y-space-lg max-w-[1720px] mx-auto w-full">
        {/* Top Action Breadcrumb & Pipeline Bar */}
        <PageHeroBanner
          icon="upload_file"
          sectionTag={l("DATA ETL", "استيراد البيانات ETL")}
          title={l("ETL Pipeline & CSV Log Ingestor", "خط معالجة البيانات واستيراد ملفات CSV")}
          badge={
            <span className="px-2 py-0.5 rounded-full bg-tertiary/15 text-tertiary font-label-sm text-[10px] tracking-wider uppercase flex items-center gap-1.5 font-mono font-bold">
              <span className="w-1.5 h-1.5 rounded-full bg-tertiary animate-pulse" />
              {l("ATOMIC IMPORT_LOG_PAYLOAD RPC", "استيراد ذري IMPORT_LOG_PAYLOAD RPC")}
            </span>
          }
          description={
            <>
              {l("Upload Native Machine Log", "ارفع سجل الماكينة الأصلي")} (
              <code className="font-mono">log.CSV</code>)
              {l(
                ", Operations Log, or Recipe Steps Log. Enforces all cleaning and validation rules automatically.",
                "، أو سجل العمليات، أو سجل خطوات الوصفة. يطبّق قواعد التنظيف والتحقق تلقائيًا."
              )}
            </>
          }
          actions={
            <Link
              href="/dashboard/import-history"
              className="px-space-sm py-1.5 rounded-lg bg-surface-container hover:bg-surface-container-high text-on-surface font-label-sm text-label-sm uppercase flex items-center gap-1.5 border border-outline-variant/60 transition-colors"
            >
              <span className="material-symbols-outlined text-[16px]">
                history
              </span>
              {l("Full Import History", "سجل الاستيراد الكامل")}
            </Link>
          }
        />

        {/* Interactive Client Upload Form */}
        <UploadClientForm
          nextSuggestedOpId={nextSuggestedOpId}
          stoneOptions={stoneOptions}
          wireOptions={wireOptions}
        />

        {/* Cleaning & Validation Rules Reference */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-space-md font-mono text-xs">
          <div className="bg-surface-container rounded-xl p-space-md border border-outline-variant/60 space-y-1.5">
            <div className="text-secondary font-bold uppercase">
              {l("1. Native Machine Log (log.CSV)", "1. سجل الماكينة الأصلي (log.CSV)")}
            </div>
            <p className="text-outline text-[11px] font-sans">
              {l(
                "Parses header metadata (Cutting Number, block L×W×H, hardness, planned time, max slices, A1/A2 wire spools, 10 recipe steps) and downsamples 20-second telemetry rows into 60-second mean buckets. Never creates operation_stones rows.",
                "يحلل ترويسة السجل (رقم القص، الأبعاد، الصلابة، الوقت المخطط، البكرات A1/A2، و10 خطوات وصفة) ويجمع صفوف القياس كل 20 ثانية إلى متوسطات دقيقة واحدة. لا ينشئ صفوف operation_stones."
              )}
            </p>
          </div>
          <div className="bg-surface-container rounded-xl p-space-md border border-outline-variant/60 space-y-1.5">
            <div className="text-tertiary font-bold uppercase">
              {l("2. Operations Log (Flat CSV)", "2. سجل العمليات (ملف CSV مسطح)")}
            </div>
            <p className="text-outline text-[11px] font-sans">
              {l(
                "Groups multi-block rows by Operation ID, converts Arabic-Indic digits (٠-٩), strips unit suffixes, resolves stone spelling aliases, and checks timestamp order, overlaps, power meter monotonicity, and slab-vs-loop totals.",
                "يجمع صفوف البلوكات حسب رقم العملية، ويحوّل الأرقام العربية (٠-٩)، ويزيل الوحدات، ويوحّد أسماء الحجر، ويفحص ترتيب التوقيتات والتداخلات وتزايد عداد الكهرباء."
              )}
            </p>
          </div>
          <div className="bg-surface-container rounded-xl p-space-md border border-outline-variant/60 space-y-1.5">
            <div className="text-primary font-bold uppercase">
              {l("3. Recipe Steps Log (Flat CSV)", "3. سجل خطوات الوصفة (CSV)")}
            </div>
            <p className="text-outline text-[11px] font-sans">
              {l(
                "Imports up to 10 recipe steps per operation and compares machine-reported Cost Time, Avg Line, and Cost Line against calculated formulas in operation_steps_calc.",
                "يستورد حتى 10 خطوات وصفة لكل عملية ويقارن الوقت والسلك المسجلين من الماكينة بالمعادلات المحسوبة في operation_steps_calc."
              )}
            </p>
          </div>
        </div>

        {/* Recent Upload Batches */}
        <div className="bg-surface-container rounded-xl p-space-md border border-outline-variant/60 space-y-space-md">
          <div className="flex items-center justify-between">
            <h2 className="font-headline-sm text-headline-sm text-on-surface font-semibold">
              {l("Recent Ingestion Batches", "أحدث دفعات الاستيراد")} (upload_batches)
            </h2>
            <Link
              href="/dashboard/import-history"
              className="font-mono text-xs text-secondary hover:underline"
            >
              {l("View All Batches →", "عرض كل الدفعات ←")}
            </Link>
          </div>

          <div className="overflow-x-auto rounded-lg bg-surface-container-lowest">
            <table className="w-full text-start border-collapse text-body-sm">
              <thead>
                <tr className="bg-surface-container-low text-outline font-label-sm text-[11px] uppercase tracking-wider h-9">
                  <th className="px-3 py-2">{l("Batch ID", "معرّف الدفعة")}</th>
                  <th className="px-3 py-2">{l("Filename", "اسم الملف")}</th>
                  <th className="px-3 py-2">{l("Detected Format", "التنسيق المكتشف")}</th>
                  <th className="px-3 py-2">{l("Uploaded At", "وقت الرفع")}</th>
                  <th className="px-3 py-2 text-center">{l("Accepted / Read", "المقبول / المقروء")}</th>
                  <th className="px-3 py-2 text-center">{l("Checks Raised", "فحوصات التدقيق")}</th>
                  <th className="px-3 py-2 text-end">{l("Raw File", "الملف الخام")}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-surface-container-high/40 font-mono text-[12px]">
                {recentBatches.map((b) => (
                  <tr
                    key={b.id}
                    className="hover:bg-surface-container-high/40 transition-colors"
                  >
                    <td className="px-3 py-2 text-secondary font-bold">
                      {b.id.slice(0, 8)}
                    </td>
                    <td className="px-3 py-2 text-on-surface font-sans font-semibold">
                      {b.filename}
                    </td>
                    <td className="px-3 py-2 text-outline">{b.kind}</td>
                    <td className="px-3 py-2 text-outline text-[11px]">
                      {fmtDate(b.created_at)}
                    </td>
                    <td className="px-3 py-2 text-center text-tertiary font-bold">
                      {fmtInt(b.rows_accepted)} / {fmtInt(b.rows_read)}
                    </td>
                    <td className="px-3 py-2 text-center text-warning font-bold">
                      {fmtInt(b.checks_raised)}
                    </td>
                    <td className="px-3 py-2 text-end">
                      <div className="inline-flex items-center gap-3">
                        {b.storage_path ? (
                          <a
                            href={`/api/ingest/download?batchId=${b.id}`}
                            className="text-secondary hover:underline text-[11px] font-bold"
                          >
                            {l("Download CSV", "تحميل CSV")}
                          </a>
                        ) : (
                          "—"
                        )}
                        <RemoveBatchButton batchId={b.id} filename={b.filename} />
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </main>
  );
}
