"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useLocale } from "@/app/components/LocaleProvider";
import { listOfflineMutations } from "@/lib/offline-queue";

export default function OfflineFallbackPage() {
  const { l } = useLocale();
  const [pendingCount, setPendingCount] = useState(0);

  useEffect(() => {
    listOfflineMutations()
      .then((items) => setPendingCount(items.length))
      .catch(() => {});
  }, []);

  return (
    <main className="min-h-screen bg-surface text-on-surface flex items-center justify-center p-6">
      <div className="w-full max-w-md rounded-2xl bg-surface-container border border-outline-variant/60 p-6 space-y-5 shadow-xl text-center">
        <div className="w-14 h-14 mx-auto rounded-2xl bg-warning/15 border border-warning/30 flex items-center justify-center text-warning">
          <span className="material-symbols-outlined text-[30px]">
            wifi_off
          </span>
        </div>

        <div className="space-y-1.5">
          <h1 className="font-headline-sm text-xl font-bold text-on-surface">
            {l("You Are Currently Offline", "لا يوجد اتصال بالإنترنت حالياً")}
          </h1>
          <p className="text-xs text-outline leading-relaxed">
            {l(
              "Shop-floor Wi-Fi is temporarily unavailable. You can still open cached operator pages below — any shift handover, downtime reason, or groove entry you save will sync automatically when Wi-Fi returns.",
              "شبكة المصنع غير متاحة مؤقتاً. يمكنك فتح صفحات التشغيل المخبأة أدناه — وأي تسليم وردية أو سبب توقف أو سجل جروف تسجّله سيتم حفظه محلياً ورفعه تلقائياً فور عودة الإنترنت."
            )}
          </p>
        </div>

        {pendingCount > 0 && (
          <div className="px-3 py-2 rounded-lg bg-warning/10 border border-warning/30 text-warning text-xs font-semibold">
            {l(
              `${pendingCount} record(s) saved locally and waiting to sync.`,
              `يوجد ${pendingCount} سجل محفوظ محلياً في انتظار المزامنة.`
            )}
          </div>
        )}

        <div className="grid grid-cols-1 gap-2 text-start">
          <Link
            href="/dashboard/operator-log"
            className="flex items-center justify-between px-3.5 py-2.5 rounded-lg bg-surface-container-lowest border border-outline-variant/60 hover:border-secondary transition-colors text-xs font-semibold"
          >
            <span className="inline-flex items-center gap-2">
              <span className="material-symbols-outlined text-[18px] text-tertiary">
                assignment_ind
              </span>
              {l("Operator Shift Log", "سجل ورديات المشغلين")}
            </span>
            <span className="material-symbols-outlined text-[16px] text-outline">
              chevron_right
            </span>
          </Link>

          <Link
            href="/dashboard/groove-sheet"
            className="flex items-center justify-between px-3.5 py-2.5 rounded-lg bg-surface-container-lowest border border-outline-variant/60 hover:border-secondary transition-colors text-xs font-semibold"
          >
            <span className="inline-flex items-center gap-2">
              <span className="material-symbols-outlined text-[18px] text-secondary">
                grid_on
              </span>
              {l("Groove Sheet", "ورقة سجل الجروف")}
            </span>
            <span className="material-symbols-outlined text-[16px] text-outline">
              chevron_right
            </span>
          </Link>

          <Link
            href="/dashboard/downtime"
            className="flex items-center justify-between px-3.5 py-2.5 rounded-lg bg-surface-container-lowest border border-outline-variant/60 hover:border-secondary transition-colors text-xs font-semibold"
          >
            <span className="inline-flex items-center gap-2">
              <span className="material-symbols-outlined text-[18px] text-warning">
                warning
              </span>
              {l("Downtime & Stops", "الأعطال والتوقفات")}
            </span>
            <span className="material-symbols-outlined text-[16px] text-outline">
              chevron_right
            </span>
          </Link>
        </div>

        <button
          type="button"
          onClick={() => window.location.reload()}
          className="w-full py-2.5 rounded-lg bg-secondary text-on-secondary text-xs font-bold uppercase hover:bg-secondary-fixed transition-colors cursor-pointer inline-flex items-center justify-center gap-1.5"
        >
          <span className="material-symbols-outlined text-[16px]">refresh</span>
          {l("Retry Connection", "إعادة المحاولة")}
        </button>
      </div>
    </main>
  );
}
