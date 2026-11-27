"use client";

import Link from "next/link";

export default function PrintToolbar({
  backHref,
  backLabel = "Back",
  documentTitle = "Print / Save PDF",
}: {
  backHref: string;
  backLabel?: string;
  documentTitle?: string;
}) {
  return (
    <div className="print:hidden flex items-center justify-between gap-3 px-6 py-3 bg-neutral-950 text-[#ededed] border-b border-neutral-800 sticky top-0 z-20">
      <Link
        href={backHref}
        className="inline-flex items-center gap-1.5 text-xs font-medium text-neutral-400 hover:text-white"
      >
        <span className="material-symbols-outlined text-[16px]">arrow_back</span>
        {backLabel}
      </Link>
      <div className="flex items-center gap-2">
        <span className="text-xs text-neutral-400 hidden sm:inline">
          A4 Print-Ready View (use browser &ldquo;Save as PDF&rdquo;)
        </span>
        <button
          type="button"
          onClick={() => window.print()}
          className="px-3.5 py-1.5 rounded-lg bg-white hover:bg-neutral-200 text-black font-bold text-xs uppercase inline-flex items-center gap-1.5 cursor-pointer"
        >
          <span className="material-symbols-outlined text-[16px]">print</span>
          {documentTitle}
        </button>
      </div>
    </div>
  );
}
