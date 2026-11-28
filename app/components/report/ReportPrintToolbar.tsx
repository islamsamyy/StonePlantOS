"use client";

import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import type { ReportLangMode, ReportOrientation } from "@/lib/reports/registry";

export default function ReportPrintToolbar({
  backHref = "/dashboard/reports",
  docCode,
  langMode,
  orientation,
}: {
  backHref?: string;
  docCode: string;
  langMode: ReportLangMode;
  orientation: ReportOrientation;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();

  const updateParam = (key: string, value: string) => {
    const params = new URLSearchParams(searchParams.toString());
    params.set(key, value);
    router.replace(`${pathname}?${params.toString()}`);
  };

  return (
    <div className="print:hidden no-print flex items-center justify-between flex-wrap gap-3 px-5 py-3 bg-neutral-950 text-neutral-100 border-b border-neutral-800 sticky top-0 z-30 shadow-md">
      <div className="flex items-center gap-3">
        <Link
          href={backHref}
          className="inline-flex items-center gap-1.5 text-xs font-medium text-neutral-400 hover:text-white transition-colors"
        >
          <span className="material-symbols-outlined text-[16px] rtl:rotate-180">arrow_back</span>
          <span>Reports Center / مركز التقارير</span>
        </Link>
        <span className="hidden sm:inline text-neutral-600">|</span>
        <span className="hidden sm:inline font-mono text-[11px] px-2 py-0.5 rounded bg-neutral-800 text-neutral-200">
          {docCode}
        </span>
      </div>

      <div className="flex items-center gap-2 flex-wrap">
        {/* Language Mode Switcher */}
        <div className="inline-flex rounded-lg bg-neutral-900 border border-neutral-700 p-0.5 text-[11px] font-semibold">
          {(
            [
              { id: "bilingual", label: "EN + عربي" },
              { id: "en", label: "EN" },
              { id: "ar", label: "عربي" },
            ] as const
          ).map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() => updateParam("lang", opt.id)}
              className={`px-2.5 py-1 rounded-md transition-colors cursor-pointer ${
                langMode === opt.id
                  ? "bg-white text-black font-bold"
                  : "text-neutral-400 hover:text-white"
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>

        {/* Orientation Switcher */}
        <div className="inline-flex rounded-lg bg-neutral-900 border border-neutral-700 p-0.5 text-[11px] font-semibold">
          {(
            [
              { id: "portrait", label: "A4 Portrait" },
              { id: "landscape", label: "A4 Landscape" },
            ] as const
          ).map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() => updateParam("orientation", opt.id)}
              className={`px-2.5 py-1 rounded-md transition-colors cursor-pointer ${
                orientation === opt.id
                  ? "bg-white text-black font-bold"
                  : "text-neutral-400 hover:text-white"
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>

        <button
          type="button"
          onClick={() => window.print()}
          className="px-4 py-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-black font-bold text-xs uppercase inline-flex items-center gap-1.5 cursor-pointer shadow-xs"
        >
          <span className="material-symbols-outlined text-[16px]">print</span>
          <span>Print / Save PDF · طباعة</span>
        </button>
      </div>
    </div>
  );
}
