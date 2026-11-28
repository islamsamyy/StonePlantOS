import Link from "next/link";
import { createUserServerClient } from "@/lib/supabase/server";
import { getMachinesRegistry } from "@/lib/platform-config-server";
import { REPORT_TEMPLATES } from "@/lib/reports/registry";
import { PageHeroBanner } from "../components/PageHeroBanner";
import ReportsCatalogClient from "./ReportsCatalogClient";
import { getDashboardLocale } from "@/lib/i18n/server";
import { createL } from "@/lib/i18n";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Bilingual Print & PDF Reports Center | WireCut OS",
  description:
    "Professional A4 bilingual (English + Arabic) executive, production, reliability, wire, order, costing, energy, and inventory print/PDF reports",
};

export default async function ReportsCenterPage() {
  const [machines, locale, supabase] = await Promise.all([
    getMachinesRegistry(),
    getDashboardLocale(),
    createUserServerClient(),
  ]);
  const l = createL(locale);

  const wireKpisRes = await supabase
    .from("wire_kpis")
    .select("wire_serial, operations_count, wire_status")
    .order("total_area_m2", { ascending: false })
    .limit(200);

  const wireOptions = (wireKpisRes.data ?? [])
    .filter((w) => Boolean(w.wire_serial))
    .map((w) => ({
      serial: w.wire_serial as string,
      opsCount: w.operations_count ?? 0,
      status: w.wire_status ?? "ACTIVE",
    }));

  const activeMachines = machines
    .filter((m) => m.status !== "retired")
    .map((m) => ({ code: m.code, name: m.name }));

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
              `${REPORT_TEMPLATES.length} A4 BILINGUAL TEMPLATES · ISO SIGN-OFF`,
              `${REPORT_TEMPLATES.length} قوالب A4 ثنائية اللغة · اعتماد رسمي`
            )}
          </span>
        }
        description={l(
          "Generate official, letterhead-branded bilingual (EN + AR) reports with company logo, RAG target compliance, vector charts, repeating table headers, and signature blocks — ready for A4 Print or Save as PDF.",
          "أصدر تقارير رسمية بترويسة وشعار المصنع وثنائية اللغة (إنجليزي + عربي) مع تقييم الأهداف والرسوم البيانية وتكرار عناوين الجداول وخانات التوقيع والاعتماد — جاهزة لطباعة A4 أو الحفظ كـ PDF."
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

      <ReportsCatalogClient machines={activeMachines} wires={wireOptions} />
    </div>
  );
}
