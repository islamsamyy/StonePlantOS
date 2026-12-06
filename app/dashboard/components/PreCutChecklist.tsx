"use client";

import { useLocale } from "@/app/components/LocaleProvider";
import { PRE_CUT_STANDARD_CHECKS } from "@/lib/lean";

export default function PreCutChecklist({
  checkedIds,
  onChange,
  overrideActive,
  onToggleOverride,
  overrideNote,
  onChangeOverrideNote,
}: {
  checkedIds: string[];
  onChange: (next: string[]) => void;
  overrideActive: boolean;
  onToggleOverride: (next: boolean) => void;
  overrideNote: string;
  onChangeOverrideNote: (next: string) => void;
}) {
  const { locale, l } = useLocale();
  const total = PRE_CUT_STANDARD_CHECKS.length;
  const criticalChecks = PRE_CUT_STANDARD_CHECKS.filter((c) => c.critical);
  const allCriticalDone = criticalChecks.every((c) => checkedIds.includes(c.id));
  const allDone = checkedIds.length === total;

  function toggleItem(id: string) {
    if (checkedIds.includes(id)) {
      onChange(checkedIds.filter((x) => x !== id));
    } else {
      onChange([...checkedIds, id]);
    }
  }

  function handleCheckAll() {
    onChange(PRE_CUT_STANDARD_CHECKS.map((c) => c.id));
    onToggleOverride(false);
  }

  return (
    <div className="rounded-xl bg-surface-container-low border border-outline-variant/60 p-3.5 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span
            className={`material-symbols-outlined text-[19px] ${
              allCriticalDone ? "text-tertiary" : "text-warning"
            }`}
          >
            {allCriticalDone ? "verified" : "checklist_rtl"}
          </span>
          <div>
            <h3 className="text-xs font-bold text-on-surface flex items-center gap-2 flex-wrap">
              <span>
                {l(
                  "Pre-Cut Standard Work Checklist (Poka-Yoke)",
                  "قائمة الفحص القياسية قبل النشر / تسليم الوردية (Poka-Yoke)"
                )}
              </span>
              <span
                className={`px-2 py-0.5 rounded-full font-mono text-[10px] font-bold ${
                  allDone
                    ? "bg-tertiary/15 text-tertiary"
                    : allCriticalDone
                      ? "bg-secondary/15 text-secondary"
                      : "bg-warning/15 text-warning"
                }`}
              >
                {checkedIds.length}/{total} {l("OK", "مؤكد")}
              </span>
            </h3>
            <p className="text-[11px] text-outline">
              {l(
                "Verify critical saw & safety points to prevent wire breaks, uneven slabs, and downtime.",
                "تأكيد بنود الفحص الأساسية لمنع قطع السلك وتفاوت سماكة الألواح والتوقفات المفاجئة."
              )}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={handleCheckAll}
          className="px-2.5 py-1 rounded-lg bg-tertiary/15 border border-tertiary/35 text-tertiary text-[11px] font-bold hover:bg-tertiary/25 transition-colors cursor-pointer inline-flex items-center gap-1"
        >
          <span className="material-symbols-outlined text-[14px]">
            done_all
          </span>
          {l("Confirm All 6", "تأكيد الكل (6/6)")}
        </button>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
        {PRE_CUT_STANDARD_CHECKS.map((item) => {
          const isChecked = checkedIds.includes(item.id);
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => toggleItem(item.id)}
              className={`p-2.5 rounded-lg border text-start flex items-start gap-2.5 transition-colors cursor-pointer ${
                isChecked
                  ? "bg-tertiary/10 border-tertiary/45 text-on-surface"
                  : "bg-surface-container-lowest border-outline-variant/60 text-on-surface-variant hover:border-secondary/60"
              }`}
            >
              <span
                className={`material-symbols-outlined text-[18px] mt-0.5 ${
                  isChecked ? "text-tertiary" : "text-outline"
                }`}
              >
                {isChecked ? "check_box" : "check_box_outline_blank"}
              </span>
              <div className="min-w-0 flex-1">
                <div className="text-xs font-semibold leading-snug">
                  {locale === "ar" ? item.labelAr : item.labelEn}
                </div>
                {item.critical && (
                  <span className="text-[9.5px] font-mono uppercase text-warning font-semibold">
                    {l("Critical Gate", "شرط أساسي")}
                  </span>
                )}
              </div>
            </button>
          );
        })}
      </div>

      {!allCriticalDone && (
        <div className="pt-1 flex flex-wrap items-center justify-between gap-2 border-t border-outline-variant/40 text-[11px]">
          <label className="inline-flex items-center gap-1.5 text-outline cursor-pointer">
            <input
              type="checkbox"
              checked={overrideActive}
              onChange={(e) => onToggleOverride(e.target.checked)}
              className="accent-warning w-3.5 h-3.5"
            />
            <span>
              {l(
                "Supervisor override (log reason for skipped check)",
                "استثناء مشرف (تسجيل سبب تخطي بند فحص)"
              )}
            </span>
          </label>
          {overrideActive && (
            <input
              type="text"
              value={overrideNote}
              onChange={(e) => onChangeOverrideNote(e.target.value)}
              placeholder={l(
                "Explain exception (required for override)...",
                "اكتب سبب الاستثناء (مطلوب)..."
              )}
              className="flex-1 min-w-[200px] h-8 px-2.5 rounded bg-surface-container-lowest border border-warning/50 text-on-surface text-xs"
            />
          )}
        </div>
      )}
    </div>
  );
}
