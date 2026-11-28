import Link from "next/link";
import { createUserServerClient } from "@/lib/supabase/server";
import {
  getMachinesRegistry,
  getPlatformConfig,
} from "@/lib/platform-config-server";
import { REPORT_TEMPLATES } from "@/lib/reports/registry";
import { loadReportFilterOptions } from "@/lib/reports/queries";
import { PageHeroBanner } from "../components/PageHeroBanner";
import ReportsCatalogClient from "./ReportsCatalogClient";
import { getDashboardLocale } from "@/lib/i18n/server";
import { createL } from "@/lib/i18n";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Bilingual Print & PDF Reports Center | WireCut OS",
  description:
    "16 professional A4 bilingual (English + Arabic) reports with per-report filters for production, KPIs, reliability, quality SPC, maintenance, wires, blocks, orders, costing, energy, and anomalies",
};

export default async function ReportsCenterPage() {
  const [machines, config, locale, supabase] = await Promise.all([
    getMachinesRegistry(),
    getPlatformConfig(),
    getDashboardLocale(),
    createUserServerClient(),
  ]);
  const l = createL(locale);

  const filterOptions = await loadReportFilterOptions({
    supabase,
    config,
    machines,
  });

  return (
    <div className="p-space-lg space-y-space-lg max-w-[1720px] mx-auto w-full">
      <PageHeroBanner
        icon="print"
        sectionTag={l("REPORTS CENTER", "مركز التقارير المهنية")}
        title={l(
          "Bilingual Executive & Operations Print / PDF Reports",
          "تقارير الإدارة والتشغيل المهنية للطباعة وحفظ PDF (ثنائي اللغة)"
        )}
        badge={
          <span className="px-2.5 py-0.5 rounded-full bg-tertiary/15 text-tertiary font-label-sm text-[10px] tracking-wider uppercase font-bold">
            {l(
              `${REPORT_TEMPLATES.length} A4 BILINGUAL TEMPLATES · PER-REPORT FILTERS`,
              `${REPORT_TEMPLATES.length} تقريراً ثنائي اللغة A4 · تصفية مستقلة لكل تقرير`
            )}
          </span>
        }
        description={l(
          "Generate official, letterhead-branded bilingual (EN + AR) reports with independent per-report filters (stone, operator, wire, shift, customer, status, category, thickness, keyword), live filter controls in preview, vector charts, and ISO signature blocks.",
          "أصدر تقارير رسمية بترويسة وشعار المصنع وثنائية اللغة (إنجليزي + عربي) مع فلاتر مخصصة لكل تقرير (الحجر، المشغل، السلك، الوردية، العميل، الحالة، الفئة، السماكة، والبحث) وتعديل مباشر للفلاتر داخل المعاينة قبل الطباعة أو حفظ PDF."
        )}
        actions={
          <Link
            href="/dashboard/settings"
            className="px-space-sm py-1.5 rounded-lg bg-surface-container hover:bg-surface-container-high border border-outline-variant/60 text-on-surface font-label-sm text-label-sm uppercase font-semibold flex items-center gap-1.5 transition-colors"
          >
            <span className="material-symbols-outlined text-[16px]">business</span>
            {l("Letterhead & Logo", "الترويسة والشعار")}
          </Link>
        }
      />

      <ReportsCatalogClient filterOptions={filterOptions} />
    </div>
  );
}
