"use client";

import Link from "next/link";
import { useLocale } from "./LocaleProvider";

export default function PrintToolbar({
  backHref,
  backLabel,
  documentTitle,
}: {
  backHref: string;
  backLabel?: string;
  documentTitle?: string;
}) {
  const { t } = useLocale();
  const resolvedBack = backLabel ?? t("common.back");
  const resolvedPrint = documentTitle ?? t("common.printSavePdf");

  return (
    <div className="print:hidden flex items-center justify-between gap-3 px-6 py-3 bg-neutral-950 text-[#ededed] border-b border-neutral-800 sticky top-0 z-20">
      <Link
        href={backHref}
        className="inline-flex items-center gap-1.5 text-xs font-medium text-neutral-400 hover:text-white"
      >
        <span className="material-symbols-outlined text-[16px] rtl:rotate-180">arrow_back</span>
        {resolvedBack}
      </Link>
      <div className="flex items-center gap-2">
        <span className="text-xs text-neutral-400 hidden sm:inline">
          {t("common.printHint")}
        </span>
        <button
          type="button"
          onClick={() => window.print()}
          className="px-3.5 py-1.5 rounded-lg bg-white hover:bg-neutral-200 text-black font-bold text-xs uppercase inline-flex items-center gap-1.5 cursor-pointer"
        >
          <span className="material-symbols-outlined text-[16px]">print</span>
          {resolvedPrint}
        </button>
      </div>
    </div>
  );
}
