import type { ReactNode } from "react";
import type { PlatformConfig } from "@/lib/platform-config";
import type {
  ReportFilterKey,
  ReportLangMode,
  ReportOrientation,
  ReportTemplateId,
} from "@/lib/reports/registry";
import type { ActiveFilterBadge, ReportFilterOptions } from "@/lib/reports/queries";
import ReportPrintToolbar from "./ReportPrintToolbar";

/**
 * Helper to format a label in Bilingual (EN / AR), EN-only, or AR-only mode.
 */
export function bi(en: string, ar: string, mode: ReportLangMode): string {
  if (mode === "en") return en;
  if (mode === "ar") return ar;
  return `${en} / ${ar}`;
}

export function BilingualHeading({
  en,
  ar,
  mode,
  badge,
}: {
  en: string;
  ar: string;
  mode: ReportLangMode;
  badge?: string;
}) {
  return (
    <div className="flex items-center justify-between gap-3 pb-1.5 mb-2.5 border-b border-slate-300">
      <div className="flex items-baseline gap-2 flex-wrap">
        {mode !== "ar" && (
          <h2 className="text-xs font-extrabold uppercase tracking-wider text-slate-900">
            {en}
          </h2>
        )}
        {mode === "bilingual" && <span className="text-slate-300">|</span>}
        {mode !== "en" && (
          <h2 className="text-xs font-bold text-slate-800" dir="rtl">
            {ar}
          </h2>
        )}
      </div>
      {badge && (
        <span className="font-mono text-[10px] font-bold px-2 py-0.5 rounded bg-slate-100 text-slate-700 border border-slate-300">
          {badge}
        </span>
      )}
    </div>
  );
}

/**
 * Print-safe crisp horizontal bar chart in pure SVG (zero browser print resize bugs).
 */
export function PrintSvgBarChart({
  titleEn,
  titleAr,
  mode,
  unit,
  rows,
}: {
  titleEn: string;
  titleAr: string;
  mode: ReportLangMode;
  unit: string;
  rows: Array<{ label: string; value: number; highlight?: boolean; extra?: string }>;
}) {
  if (rows.length === 0) return null;
  const maxVal = Math.max(...rows.map((r) => r.value), 1);

  return (
    <div className="report-avoid-break rounded-lg border border-slate-200 bg-slate-50/70 p-3 space-y-2">
      <div className="flex items-center justify-between text-[11px] font-bold text-slate-800">
        <span>{bi(titleEn, titleAr, mode)}</span>
        <span className="font-mono text-[10px] text-slate-500 uppercase">{unit}</span>
      </div>
      <div className="space-y-1.5">
        {rows.slice(0, 8).map((r) => {
          const pct = Math.max(2, Math.min(100, (r.value / maxVal) * 100));
          return (
            <div key={r.label} className="grid grid-cols-12 items-center gap-2 text-[10px]">
              <div className="col-span-4 truncate font-medium text-slate-800" title={r.label}>
                {r.label}
              </div>
              <div className="col-span-6 h-3.5 bg-slate-200 rounded-xs overflow-hidden">
                <div
                  className={r.highlight ? "h-full bg-rose-600" : "h-full bg-slate-800"}
                  style={{ width: `${pct}%` }}
                />
              </div>
              <div className="col-span-2 text-end font-mono font-bold text-slate-900" dir="ltr">
                {r.value.toFixed(1)} {r.extra ?? ""}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export default function BilingualReportLayout({
  config,
  templateId,
  docRef,
  docCode,
  titleEn,
  titleAr,
  subtitleEn,
  subtitleAr,
  periodLabel,
  machineLabel,
  generatedBy,
  generatedAt,
  langMode,
  orientation,
  supportedFilters = [],
  filterOptions,
  activeFilterBadges = [],
  children,
}: {
  config: PlatformConfig;
  templateId: ReportTemplateId;
  docRef: string;
  docCode: string;
  titleEn: string;
  titleAr: string;
  subtitleEn: string;
  subtitleAr: string;
  periodLabel: string;
  machineLabel: string;
  generatedBy: string;
  generatedAt: string;
  langMode: ReportLangMode;
  orientation: ReportOrientation;
  supportedFilters?: ReportFilterKey[];
  filterOptions?: ReportFilterOptions;
  activeFilterBadges?: ActiveFilterBadge[];
  children: ReactNode;
}) {
  const meta = config.company_meta;
  const pageDir = langMode === "ar" ? "rtl" : "ltr";

  return (
    <div className="min-h-screen bg-slate-200 text-slate-900 print:bg-white">
      {/* Dynamic A4 Orientation rule */}
      <style>{`@media print { @page { size: A4 ${orientation}; margin: 11mm 10mm 13mm 10mm; } }`}</style>

      <ReportPrintToolbar
        docCode={docCode}
        templateId={templateId}
        langMode={langMode}
        orientation={orientation}
        supportedFilters={supportedFilters}
        filterOptions={filterOptions}
        activeFilterCount={activeFilterBadges.length}
      />

      <article
        dir={pageDir}
        className={`report-sheet mx-auto my-6 print:my-0 bg-white p-7 sm:p-9 shadow-lg print:shadow-none border border-slate-300 print:border-0 space-y-5 ${
          orientation === "landscape" ? "max-w-[1160px]" : "max-w-[880px]"
        }`}
      >
        {/* Official Bilingual Letterhead */}
        <header className="pb-4 border-b-2 border-slate-900 space-y-3">
          {langMode === "bilingual" ? (
            <div className="grid grid-cols-12 items-center gap-3">
              {/* Left: English Brand Block */}
              <div className="col-span-5 text-left" dir="ltr">
                <div className="text-base font-extrabold tracking-tight text-slate-950">
                  {config.company_name}
                </div>
                <div className="text-[11px] font-semibold text-slate-600">
                  {config.plant_name} · {config.platform_title}
                </div>
                {meta.address && (
                  <div className="text-[10px] text-slate-500 mt-0.5">{meta.address}</div>
                )}
              </div>

              {/* Center: Official Logo */}
              <div className="col-span-2 flex justify-center">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={config.logo_url || "/stoneplant-logo.png"}
                  alt={config.company_name}
                  className="h-14 w-auto object-contain"
                />
              </div>

              {/* Right: Arabic Title & Doc Ref */}
              <div className="col-span-5 text-right" dir="rtl">
                <div className="text-base font-extrabold text-slate-950">{titleAr}</div>
                <div className="text-[11px] font-medium text-slate-600">{subtitleAr}</div>
                <div className="text-[10px] font-mono text-slate-500 mt-0.5" dir="ltr">
                  {docRef}
                </div>
              </div>
            </div>
          ) : (
            <div className="flex items-start justify-between gap-4">
              <div className="flex items-center gap-3.5">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={config.logo_url || "/stoneplant-logo.png"}
                  alt={config.company_name}
                  className="h-14 w-auto object-contain"
                />
                <div>
                  <div className="text-lg font-extrabold text-slate-950">
                    {config.company_name} — {config.plant_name}
                  </div>
                  <div className="text-xs text-slate-600">
                    {langMode === "ar" ? titleAr : titleEn}
                  </div>
                  {meta.address && (
                    <div className="text-[10px] text-slate-500 mt-0.5">{meta.address}</div>
                  )}
                </div>
              </div>
              <div className="text-end font-mono">
                <div className="text-sm font-bold text-slate-950" dir="ltr">{docRef}</div>
                <div className="text-[10px] text-slate-500">{docCode}</div>
              </div>
            </div>
          )}

          {/* Report Title Banner (Bilingual) */}
          {langMode === "bilingual" && (
            <div className="flex items-center justify-between gap-4 px-3.5 py-2 rounded bg-slate-900 text-white">
              <div dir="ltr">
                <div className="text-sm font-bold tracking-tight">{titleEn}</div>
                <div className="text-[10px] text-slate-300">{subtitleEn}</div>
              </div>
              <div className="text-right" dir="rtl">
                <div className="text-sm font-bold">{titleAr}</div>
                <div className="text-[10px] text-slate-300 font-mono" dir="ltr">
                  {docRef}
                </div>
              </div>
            </div>
          )}

          {/* Document Control Metadata Strip */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 px-3 py-2 rounded bg-slate-50 border border-slate-200 text-[10px] font-mono">
            <div>
              <span className="text-slate-500 font-sans block">
                {bi("Reporting Period", "فترة التقرير", langMode)}
              </span>
              <strong className="text-slate-900" dir="ltr">{periodLabel}</strong>
            </div>
            <div>
              <span className="text-slate-500 font-sans block">
                {bi("Machine Scope", "نطاق الماكينة", langMode)}
              </span>
              <strong className="text-slate-900">{machineLabel}</strong>
            </div>
            <div>
              <span className="text-slate-500 font-sans block">
                {bi("Generated By", "أُصدر بواسطة", langMode)}
              </span>
              <strong className="text-slate-900 font-sans">{generatedBy}</strong>
            </div>
            <div>
              <span className="text-slate-500 font-sans block">
                {bi("Issued Timestamp", "تاريخ ووقت الإصدار", langMode)}
              </span>
              <strong className="text-slate-900" dir="ltr">{generatedAt}</strong>
            </div>
          </div>

          {activeFilterBadges.length > 0 && (
            <div className="flex items-center flex-wrap gap-1.5 px-3 py-1.5 rounded bg-slate-100 border border-slate-200 text-[9px] font-mono">
              <span className="font-sans font-bold uppercase text-slate-600">
                {bi("Applied Filters:", "الفلاتر المطبقة:", langMode)}
              </span>
              {activeFilterBadges.map((b) => (
                <span
                  key={`${b.labelEn}-${b.value}`}
                  className="px-2 py-0.5 rounded bg-white border border-slate-300 text-slate-800 font-semibold"
                >
                  {bi(b.labelEn, b.labelAr, langMode)}: {b.value}
                </span>
              ))}
            </div>
          )}
        </header>

        {/* Report Body */}
        <div className="space-y-5">{children}</div>

        {/* Official Sign-Off & Footer */}
        <footer className="report-avoid-break pt-5 mt-6 border-t-2 border-slate-900 space-y-4">
          <div className="grid grid-cols-3 gap-6 text-[11px] pt-2">
            {[
              { en: "Prepared By", ar: "أُعد بواسطة", roleEn: "Production Engineer", roleAr: "مهندس الإنتاج" },
              { en: "Reviewed By", ar: "روجع بواسطة", roleEn: "Plant Supervisor", roleAr: "مشرف المصنع" },
              { en: "Approved By", ar: "اُعتمد بواسطة", roleEn: "Operations Director", roleAr: "مدير التشغيل" },
            ].map((sig) => (
              <div key={sig.en} className="space-y-6">
                <div className="font-bold text-slate-900">
                  {bi(sig.en, sig.ar, langMode)}
                  <span className="block text-[10px] font-normal text-slate-500">
                    {bi(sig.roleEn, sig.roleAr, langMode)}
                  </span>
                </div>
                <div className="border-b border-dashed border-slate-400 pt-2" />
                <div className="text-[9px] font-mono text-slate-500 flex justify-between">
                  <span>{bi("Name / Sig.", "الاسم / التوقيع", langMode)}</span>
                  <span>{bi("Date", "التاريخ", langMode)}</span>
                </div>
              </div>
            ))}
          </div>

          <div className="flex items-center justify-between flex-wrap gap-2 pt-3 border-t border-slate-200 text-[9px] text-slate-500 font-mono">
            <span>
              {config.company_name} · {config.plant_name}
              {meta.phone ? ` · ${meta.phone}` : ""}
              {meta.tax_id ? ` · Tax ID: ${meta.tax_id}` : ""}
              {meta.commercial_reg_no ? ` · CR: ${meta.commercial_reg_no}` : ""}
            </span>
            <span>
              {meta.footer_note ||
                bi(
                  "Confidential Internal Operations Document",
                  "مستند تشغيلي داخلي سري",
                  langMode
                )}{" "}
              · {docRef}
            </span>
          </div>
        </footer>
      </article>
    </div>
  );
}
