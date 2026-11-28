import Link from "next/link";
import MaadiLogo from "@/app/components/MaadiLogo";
import ThemeToggle from "@/app/components/ThemeToggle";
import LanguageSwitcher from "@/app/components/LanguageSwitcher";
import { getServerLocale } from "@/lib/i18n/server";
import { createTranslator } from "@/lib/i18n";

export default async function NotFound() {
  const locale = await getServerLocale();
  const t = createTranslator(locale);

  return (
    <div className="min-h-screen bg-surface text-on-surface flex flex-col items-center justify-center p-6 select-none">
      <div className="fixed top-4 end-4 flex items-center gap-2">
        <LanguageSwitcher variant="pill" />
        <ThemeToggle variant="pill" />
      </div>
      <div className="max-w-md w-full bg-surface-container-low border border-outline-variant rounded-xl p-8 text-center space-y-6 shadow-2xl">
        <div className="flex justify-center">
          <MaadiLogo size="lg" />
        </div>

        <div className="space-y-2">
          <div className="flex items-center justify-center gap-2">
            <span className="font-mono text-xs uppercase px-2 py-0.5 rounded bg-secondary/10 text-secondary border border-secondary/30" dir="ltr">
              HTTP 404
            </span>
            <span className="font-mono text-xs uppercase text-outline" dir="ltr">
              PLANT 01 HELWAN
            </span>
          </div>
          <h1 className="font-headline-lg text-2xl font-bold text-on-surface">
            {t("common.notFoundTitle")}
          </h1>
          <p className="font-body-sm text-on-surface-variant text-sm leading-relaxed">
            {t("common.notFoundDesc")}
          </p>
        </div>

        <div className="pt-2 flex flex-col sm:flex-row items-center justify-center gap-3">
          <Link
            href="/dashboard"
            className="w-full sm:w-auto h-10 px-5 bg-secondary text-on-secondary rounded font-label-sm text-xs uppercase tracking-wider flex items-center justify-center gap-2 hover:bg-secondary-fixed transition-colors font-semibold"
          >
            <span className="material-symbols-outlined text-[18px]">dashboard</span>
            <span>{t("common.notFoundDashBtn")}</span>
          </Link>
          <Link
            href="/dashboard/upload"
            className="w-full sm:w-auto h-10 px-5 bg-surface-container border border-outline-variant text-on-surface rounded font-label-sm text-xs uppercase tracking-wider flex items-center justify-center gap-2 hover:bg-surface-container-high transition-colors font-semibold"
          >
            <span className="material-symbols-outlined text-[18px]">cloud_upload</span>
            <span>{t("common.notFoundImportBtn")}</span>
          </Link>
        </div>

        <div className="pt-4 border-t border-outline-variant/60 flex items-center justify-between text-[11px] font-mono text-outline" dir="ltr">
          <span>WIRECUT OS v0.1.0</span>
          <span>MULTI-WIRE SAW ERP</span>
        </div>
      </div>
    </div>
  );
}
