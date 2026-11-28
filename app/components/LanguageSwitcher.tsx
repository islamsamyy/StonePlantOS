"use client";

import { useLocale } from "./LocaleProvider";

interface LanguageSwitcherProps {
  variant?: "header" | "pill";
  className?: string;
}

export default function LanguageSwitcher({
  variant = "header",
  className = "",
}: LanguageSwitcherProps) {
  const { locale, isPending, toggleLocale, t } = useLocale();
  const isArabic = locale === "ar";
  const title = isArabic
    ? t("common.languageSwitchToEn")
    : t("common.languageSwitchToAr");

  if (variant === "pill") {
    return (
      <button
        type="button"
        onClick={toggleLocale}
        disabled={isPending}
        aria-label={title}
        title={title}
        className={`inline-flex items-center gap-2 px-2.5 py-1.5 rounded-lg bg-surface-container border border-outline-variant hover:border-secondary/60 hover:bg-surface-container-high text-on-surface text-xs font-medium transition-colors cursor-pointer shadow-xs disabled:opacity-60 ${className}`}
      >
        <span
          className="material-symbols-outlined text-[16px] text-secondary"
          aria-hidden="true"
        >
          translate
        </span>
        <span>
          {isArabic ? t("common.languagePillEn") : t("common.languagePillAr")}
        </span>
      </button>
    );
  }

  return (
    <button
      type="button"
      onClick={toggleLocale}
      disabled={isPending}
      aria-label={title}
      title={title}
      className={`h-9 px-2.5 rounded-lg bg-surface-container-lowest border border-outline-variant hover:border-secondary/60 hover:bg-surface-container-high text-on-surface-variant hover:text-on-surface flex items-center justify-center gap-1.5 text-xs font-semibold transition-colors cursor-pointer shrink-0 disabled:opacity-60 ${className}`}
    >
      <span
        className="material-symbols-outlined text-[16px] text-secondary"
        aria-hidden="true"
      >
        translate
      </span>
      <span className="leading-none">
        {isArabic ? t("common.languageLabelEn") : t("common.languageLabelAr")}
      </span>
    </button>
  );
}
