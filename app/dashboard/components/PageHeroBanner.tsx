import type { ReactNode } from "react";
import MaadiLogo from "@/app/components/MaadiLogo";

interface PageHeroBannerProps {
  icon: string;
  iconColorClass?: string;
  sectionTag: string;
  title: string;
  badge?: ReactNode;
  description: ReactNode;
  actions?: ReactNode;
}

export function PageHeroBanner({
  icon,
  iconColorClass = "text-secondary",
  sectionTag,
  title,
  badge,
  description,
  actions,
}: PageHeroBannerProps) {
  return (
    <section className="relative overflow-hidden bg-surface-container-low rounded-xl p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 border border-outline-variant/70 shadow-xs">
      <div
        aria-hidden="true"
        className="absolute inset-x-0 top-0 h-[2px] bg-gradient-to-r from-secondary via-primary to-tertiary opacity-70"
      />
      <MaadiLogo
        variant="watermark"
        className="hidden xl:block absolute end-6 top-1/2 -translate-y-1/2"
      />

      <div className="relative z-10 flex items-start sm:items-center gap-3 sm:gap-space-md min-w-0 flex-1">
        <div
          className={`w-10 h-10 sm:w-11 sm:h-11 rounded-xl bg-surface-container-highest/80 border border-outline-variant/60 flex items-center justify-center shrink-0 shadow-xs ${iconColorClass}`}
        >
          <span className="material-symbols-outlined text-[22px] sm:text-[24px]" aria-hidden="true">
            {icon}
          </span>
        </div>
        <div className="min-w-0 flex-1 space-y-1">
          <div className="flex items-center gap-2 flex-wrap">
            <MaadiLogo variant="section" sectionLabel={sectionTag} />
          </div>
          <div className="flex items-center gap-space-sm flex-wrap pt-0.5">
            <h1 className="font-headline-md text-lg sm:text-headline-md text-on-surface tracking-tight font-semibold">
              {title}
            </h1>
            {badge}
          </div>
          <p className="font-body-sm text-xs sm:text-body-sm text-on-surface-variant/85 max-w-4xl leading-relaxed">
            {description}
          </p>
        </div>
      </div>

      {actions && (
        <div className="relative z-10 flex items-center gap-2 flex-wrap w-full sm:w-auto sm:shrink-0 pt-2 sm:pt-0 border-t sm:border-t-0 border-outline-variant/40">
          {actions}
        </div>
      )}
    </section>
  );
}

interface SectionHeaderProps {
  icon: string;
  iconColorClass?: string;
  title: string;
  subtitle?: string;
  brandTag?: string;
  badge?: ReactNode;
  rightSlot?: ReactNode;
}

export function SectionHeader({
  icon,
  iconColorClass = "text-secondary",
  title,
  subtitle,
  brandTag,
  badge,
  rightSlot,
}: SectionHeaderProps) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div className="flex items-center gap-2.5 flex-wrap min-w-0">
        <span
          className={`material-symbols-outlined text-[22px] ${iconColorClass}`}
          aria-hidden="true"
        >
          {icon}
        </span>
        <div className="min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <h2 className="font-headline-sm text-headline-sm font-semibold text-on-surface tracking-tight">
              {title}
            </h2>
            {badge}
            {brandTag && (
              <MaadiLogo
                variant="section"
                sectionLabel={brandTag}
                className="hidden sm:inline-flex"
              />
            )}
          </div>
          {subtitle && (
            <p className="font-body-sm text-body-sm text-on-surface-variant mt-0.5">
              {subtitle}
            </p>
          )}
        </div>
      </div>

      {rightSlot && (
        <div className="flex items-center gap-2 flex-wrap shrink-0">
          {rightSlot}
        </div>
      )}
    </div>
  );
}
