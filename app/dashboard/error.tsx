"use client";

import { useLocale } from "@/app/components/LocaleProvider";

export default function DashboardError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  const { t } = useLocale();
  return (
    <div className="p-space-lg max-w-[1720px] mx-auto w-full">
      <div className="bg-error-container/15 border border-error rounded-xl p-space-lg space-y-space-md">
        <div className="flex items-center gap-space-sm text-error">
          <span className="material-symbols-outlined text-[28px]">error</span>
          <h2 className="font-headline-md text-headline-md font-semibold">
            {t("common.errorDbTitle")}
          </h2>
        </div>
        <p className="font-mono text-body-sm text-on-surface-variant">
          {error.message || t("common.errorDbFallback")}
        </p>
        <button
          type="button"
          onClick={() => reset()}
          className="px-4 py-2 rounded bg-secondary text-on-secondary font-label-sm text-label-sm uppercase font-semibold cursor-pointer"
        >
          {t("common.retry")}
        </button>
      </div>
    </div>
  );
}
