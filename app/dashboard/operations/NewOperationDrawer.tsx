"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import OperationDataForm from "./OperationDataForm";
import { useLocale } from "@/app/components/LocaleProvider";

export default function NewOperationDrawer({
  nextSuggestedOpId,
  stoneOptions,
  wireOptions,
}: {
  nextSuggestedOpId: number;
  stoneOptions: string[];
  wireOptions: string[];
}) {
  const { l } = useLocale();
  const [open, setOpen] = useState(false);
  const router = useRouter();

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setOpen(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open]);

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="h-9 px-3.5 rounded bg-secondary text-on-secondary text-xs font-semibold flex items-center gap-1.5 hover:bg-secondary-fixed transition-colors cursor-pointer"
      >
        <span className="material-symbols-outlined text-[17px]" aria-hidden="true">
          add_circle
        </span>
        <span>{l("New Operation", "عملية جديدة")}</span>
      </button>

      {open && (
        <div
          className="fixed inset-0 z-50 flex justify-end"
          role="dialog"
          aria-modal="true"
          aria-labelledby="new-op-drawer-title"
        >
          <div
            className="fixed inset-0 bg-black/65 backdrop-blur-xs"
            onClick={() => setOpen(false)}
            aria-hidden="true"
          />

          <div className="relative z-10 w-full max-w-4xl h-full bg-surface border-s border-outline-variant shadow-2xl flex flex-col overflow-hidden">
            <div className="px-6 py-4 bg-surface-container-low border-b border-outline-variant flex items-center justify-between gap-4 shrink-0">
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-lg bg-secondary/15 text-secondary flex items-center justify-center">
                  <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                    precision_manufacturing
                  </span>
                </div>
                <div>
                  <h2
                    id="new-op-drawer-title"
                    className="font-headline-sm text-headline-sm font-semibold text-on-surface"
                  >
                    {l("Log New Cutting Operation", "تسجيل عملية نشر جديدة")}
                  </h2>
                  <p className="text-xs text-outline">
                    {l(
                      "Enter cut details, stone blocks, and recipe steps directly without leaving the Operations page.",
                      "أدخل تفاصيل النشر وكتل الحجر وخطوات الوصفة مباشرةً دون مغادرة صفحة العمليات."
                    )}
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label={l("Close new operation drawer", "إغلاق نافذة العملية الجديدة")}
                className="w-9 h-9 rounded-lg bg-surface-container border border-outline-variant text-on-surface-variant hover:text-on-surface hover:border-secondary flex items-center justify-center transition-colors cursor-pointer"
              >
                <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                  close
                </span>
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-6">
              <OperationDataForm
                nextSuggestedOpId={nextSuggestedOpId}
                stoneOptions={stoneOptions}
                wireOptions={wireOptions}
                onSaved={() => {
                  setOpen(false);
                  router.refresh();
                }}
              />
            </div>
          </div>
        </div>
      )}
    </>
  );
}
