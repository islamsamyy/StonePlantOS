"use client";

import type { OperationKpiRow } from "@/lib/kpi";
import { fmt, fmtDate, fmtInt } from "@/lib/kpi";
import {
  extractPrimaryStone,
  getOpenIssueCount,
  type OperationBenchmark,
} from "@/lib/operations-explorer";
import { createL, translateStatus, type Locale } from "@/lib/i18n";

export interface OperationItemProps {
  operation: OperationKpiRow;
  benchmark: OperationBenchmark;
  locale: Locale;
  isSelected: boolean;
  isComparing: boolean;
  compareDisabled: boolean;
  onInspect: (opId: number) => void;
  onToggleCompare: (opId: number) => void;
  onFilterStone: (stone: string) => void;
  onFilterWire: (wire: string) => void;
}

function StatusPill({
  status,
  locale,
}: {
  status: string | null | undefined;
  locale: Locale;
}) {
  if (status === "running") {
    return (
      <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full bg-warning-container text-warning text-[10px] font-bold uppercase border border-warning/30">
        <span className="size-1.5 rounded-full bg-warning animate-pulse" aria-hidden="true" />
        {translateStatus("running", locale)}
      </span>
    );
  }
  if (status === "aborted") {
    return (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-error/15 text-error text-[10px] font-bold uppercase border border-error/35">
        {translateStatus("aborted", locale)}
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-tertiary/15 text-tertiary text-[10px] font-bold uppercase border border-tertiary/30">
      {translateStatus("completed", locale)}
    </span>
  );
}

function DeltaBadge({
  deltaPct,
  locale,
}: {
  deltaPct: number | null;
  locale: Locale;
}) {
  if (deltaPct === null || !Number.isFinite(deltaPct) || Math.abs(deltaPct) < 1) {
    return null;
  }
  const l = createL(locale);
  const isPositive = deltaPct > 0;
  const sign = isPositive ? "+" : "";
  return (
    <span
      title={l(
        "Cutting rate vs. same-stone average",
        "معدل النشر مقارنة بمتوسط نفس الحجر"
      )}
      className={`inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded text-[10px] font-mono font-semibold ${
        isPositive
          ? "bg-tertiary/15 text-tertiary border border-tertiary/25"
          : "bg-error/12 text-error border border-error/25"
      }`}
      dir="ltr"
    >
      <span className="material-symbols-outlined text-[12px]" aria-hidden="true">
        {isPositive ? "trending_up" : "trending_down"}
      </span>
      {sign}
      {Math.round(deltaPct)}%
    </span>
  );
}

export function OperationCard({
  operation: op,
  benchmark,
  locale,
  isSelected,
  isComparing,
  compareDisabled,
  onInspect,
  onToggleCompare,
  onFilterStone,
  onFilterWire,
}: OperationItemProps) {
  const l = createL(locale);
  const opId = op.operation_id ?? 0;
  const openIssues = getOpenIssueCount(op);
  const primaryStone = extractPrimaryStone(op.stone_names);

  const accentBarClass =
    op.status === "running"
      ? "bg-warning"
      : op.status === "aborted"
        ? "bg-error"
        : "bg-tertiary";

  return (
    <article
      role="button"
      tabIndex={0}
      onClick={() => onInspect(opId)}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          onInspect(opId);
        }
      }}
      className={`group relative flex flex-col justify-between rounded-xl border bg-surface-container-lowest overflow-hidden transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-secondary ${
        isSelected
          ? "border-secondary ring-2 ring-secondary/35 shadow-md"
          : isComparing
            ? "border-secondary/70 bg-secondary/[0.03] shadow-sm"
            : "border-outline-variant/70 hover:border-secondary/60 hover:shadow-md hover:-translate-y-0.5"
      }`}
    >
      {/* Top Status Accent Strip */}
      <div className={`h-1 w-full ${accentBarClass}`} />

      <div className="p-3.5 space-y-3 flex-1 flex flex-col justify-between">
        {/* Header: Op ID, Status, Issues, Compare */}
        <div className="space-y-2">
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0 flex-wrap">
              <span className="font-mono text-base font-bold text-secondary tracking-tight" dir="ltr">
                #{opId}
              </span>
              <StatusPill status={op.status} locale={locale} />
              {openIssues > 0 && (
                <span
                  className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-full bg-warning-container text-warning text-[10px] font-bold border border-warning/30"
                  title={l("Open quality checks / errors", "فحوصات أو تنبيهات مفتوحة")}
                >
                  <span className="material-symbols-outlined text-[12px]" aria-hidden="true">
                    warning
                  </span>
                  {openIssues}
                </span>
              )}
            </div>

            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onToggleCompare(opId);
              }}
              disabled={!isComparing && compareDisabled}
              aria-pressed={isComparing}
              title={
                isComparing
                  ? l("Remove from comparison", "إزالة من المقارنة")
                  : compareDisabled
                    ? l("Maximum 4 operations can be compared", "الحد الأقصى للمقارنة 4 عمليات")
                    : l("Add to side-by-side comparison", "إضافة للمقارنة جنباً إلى جنب")
              }
              className={`shrink-0 h-7 px-2 rounded-lg text-[11px] font-medium flex items-center gap-1 border transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${
                isComparing
                  ? "bg-secondary text-on-secondary border-secondary font-semibold"
                  : "bg-surface-container text-outline border-outline-variant/70 hover:border-secondary hover:text-on-surface"
              }`}
            >
              <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
                {isComparing ? "check_box" : "compare_arrows"}
              </span>
              <span>{isComparing ? l("Added", "مُختارة") : l("Compare", "قارن")}</span>
            </button>
          </div>

          {/* Stone & Block */}
          <div>
            <div className="flex items-center justify-between gap-2">
              {primaryStone ? (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onFilterStone(primaryStone);
                  }}
                  title={l("Filter by this stone", "تصفية بهذا الحجر")}
                  className="text-start text-sm font-bold text-on-surface hover:text-secondary transition-colors truncate cursor-pointer"
                >
                  {op.stone_names}
                </button>
              ) : (
                <span className="text-sm font-bold text-outline">—</span>
              )}
              {benchmark.stoneSampleCount >= 2 && (
                <DeltaBadge deltaPct={benchmark.rateDeltaVsStonePct} locale={locale} />
              )}
            </div>

            <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] text-outline">
              <span className="font-mono truncate max-w-[150px]" title={op.block_nos ?? undefined}>
                {l("Block:", "كتلة:")} <strong className="text-on-surface-variant">{op.block_nos || "—"}</strong>
              </span>
              <span aria-hidden="true">•</span>
              <span className="font-mono">
                {fmtInt(op.slabs)} {l("slabs", "لوح")}
              </span>
            </div>
          </div>
        </div>

        {/* 4-Metric KPI Mini-Grid */}
        <div className="grid grid-cols-2 gap-1.5 bg-surface-container/75 rounded-lg p-2 border border-outline-variant/40">
          <div className="px-1.5 py-1">
            <div className="text-[10px] text-outline uppercase tracking-wide">
              {l("Area", "المساحة")}
            </div>
            <div className="font-mono text-sm font-bold text-secondary tabular-nums" dir="ltr">
              {fmt(op.area_m2, 1)} <span className="text-[10px] font-normal text-outline">m²</span>
            </div>
          </div>
          <div className="px-1.5 py-1">
            <div className="text-[10px] text-outline uppercase tracking-wide">
              {l("Rate", "المعدل")}
            </div>
            <div className="font-mono text-sm font-bold text-tertiary tabular-nums" dir="ltr">
              {fmt(op.rate_m2_h, 2)} <span className="text-[10px] font-normal text-outline">m²/h</span>
            </div>
          </div>
          <div className="px-1.5 py-1 border-t border-outline-variant/30">
            <div className="text-[10px] text-outline uppercase tracking-wide">
              {l("Wire / m²", "استهلاك السلك")}
            </div>
            <div className="font-mono text-xs font-semibold text-on-surface tabular-nums" dir="ltr">
              {fmt(op.line_per_m2, 2)} <span className="text-[10px] font-normal text-outline">m/m²</span>
            </div>
          </div>
          <div className="px-1.5 py-1 border-t border-outline-variant/30">
            <div className="text-[10px] text-outline uppercase tracking-wide">
              {l("Duration", "المدة")}
            </div>
            <div className="font-mono text-xs font-semibold text-on-surface tabular-nums" dir="ltr">
              {fmt(op.hours, 1)} <span className="text-[10px] font-normal text-outline">h</span>
            </div>
          </div>
        </div>

        {/* Footer: Wire Chip, Operator/Groove, Date */}
        <div className="flex items-center justify-between gap-2 pt-1 border-t border-outline-variant/40 text-[11px]">
          <div className="flex items-center gap-1.5 min-w-0">
            {op.wire_serial ? (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onFilterWire(op.wire_serial!);
                }}
                title={l("Filter by this wire", "تصفية بهذا السلك")}
                className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-secondary/10 text-secondary hover:bg-secondary/20 font-mono font-semibold text-[11px] transition-colors truncate max-w-[120px] cursor-pointer"
                dir="ltr"
              >
                <span className="material-symbols-outlined text-[12px]" aria-hidden="true">
                  cable
                </span>
                {op.wire_serial}
              </button>
            ) : (
              <span className="text-outline font-mono">—</span>
            )}
            {op.groove_set ? (
              <span className="px-1.5 py-0.5 rounded bg-surface-container text-outline font-mono text-[10px] border border-outline-variant/50 shrink-0">
                G#{op.groove_set}
              </span>
            ) : null}
          </div>

          <span className="font-mono text-[10px] text-outline shrink-0" dir="ltr">
            {fmtDate(op.started_at)}
          </span>
        </div>
      </div>
    </article>
  );
}

export function OperationFeedRow({
  operation: op,
  benchmark,
  locale,
  isSelected,
  isComparing,
  compareDisabled,
  onInspect,
  onToggleCompare,
  onFilterStone,
  onFilterWire,
}: OperationItemProps) {
  const l = createL(locale);
  const opId = op.operation_id ?? 0;
  const openIssues = getOpenIssueCount(op);
  const primaryStone = extractPrimaryStone(op.stone_names);

  const accentBorder =
    op.status === "running"
      ? "border-s-warning"
      : op.status === "aborted"
        ? "border-s-error"
        : "border-s-tertiary";

  return (
    <article
      role="button"
      tabIndex={0}
      onClick={() => onInspect(opId)}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          onInspect(opId);
        }
      }}
      className={`group flex flex-col lg:flex-row lg:items-center justify-between gap-3 px-4 py-3 rounded-xl border border-s-4 ${accentBorder} bg-surface-container-lowest transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-secondary ${
        isSelected
          ? "border-secondary ring-2 ring-secondary/30 shadow-sm"
          : isComparing
            ? "border-secondary/60 bg-secondary/[0.03]"
            : "border-outline-variant/70 hover:border-secondary/60 hover:bg-surface-container/40"
      }`}
    >
      {/* Left / Start Identity */}
      <div className="flex flex-wrap items-center gap-3 min-w-0 flex-1">
        <div className="flex items-center gap-2 shrink-0">
          <span className="font-mono text-sm font-bold text-secondary w-14" dir="ltr">
            #{opId}
          </span>
          <StatusPill status={op.status} locale={locale} />
        </div>

        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2 flex-wrap">
            {primaryStone ? (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onFilterStone(primaryStone);
                }}
                className="text-sm font-bold text-on-surface hover:text-secondary truncate cursor-pointer"
              >
                {op.stone_names}
              </button>
            ) : (
              <span className="text-sm font-bold text-outline">—</span>
            )}
            <span className="text-xs font-mono text-outline">
              {l("Block:", "كتلة:")} {op.block_nos || "—"}
            </span>
            {op.wire_serial && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onFilterWire(op.wire_serial!);
                }}
                className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-secondary/10 text-secondary hover:bg-secondary/20 font-mono text-[11px] font-semibold cursor-pointer"
                dir="ltr"
              >
                <span className="material-symbols-outlined text-[12px]" aria-hidden="true">
                  cable
                </span>
                {op.wire_serial}
              </button>
            )}
            {openIssues > 0 && (
              <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-full bg-warning-container text-warning text-[10px] font-bold border border-warning/30">
                <span className="material-symbols-outlined text-[12px]" aria-hidden="true">
                  warning
                </span>
                {openIssues}
              </span>
            )}
          </div>
          <div className="text-[11px] text-outline flex flex-wrap items-center gap-x-3 gap-y-0.5 mt-0.5">
            <span dir="ltr" className="font-mono">
              {fmtDate(op.started_at)}
            </span>
            {op.operator_start && (
              <span>
                {l("Operator:", "المشغل:")} {op.operator_start}
              </span>
            )}
            {op.groove_set ? (
              <span className="font-mono">
                {l("Groove", "مجاري")} #{op.groove_set}
              </span>
            ) : null}
          </div>
        </div>
      </div>

      {/* Right / End Metrics + Compare */}
      <div className="flex flex-wrap items-center justify-between lg:justify-end gap-4 shrink-0">
        <div className="flex items-center gap-4 font-mono text-xs tabular-nums" dir="ltr">
          <div className="text-end">
            <div className="text-[10px] text-outline font-sans">{l("Area", "المساحة")}</div>
            <div className="font-bold text-secondary">{fmt(op.area_m2, 1)} m²</div>
          </div>
          <div className="text-end">
            <div className="text-[10px] text-outline font-sans">{l("Rate", "المعدل")}</div>
            <div className="font-bold text-tertiary flex items-center gap-1 justify-end">
              {fmt(op.rate_m2_h, 2)} m²/h
            </div>
          </div>
          <div className="text-end hidden sm:block">
            <div className="text-[10px] text-outline font-sans">{l("Wire", "السلك")}</div>
            <div className="font-semibold text-on-surface">{fmt(op.line_per_m2, 2)} m/m²</div>
          </div>
          <div className="text-end hidden md:block">
            <div className="text-[10px] text-outline font-sans">{l("Hours", "الساعات")}</div>
            <div className="text-on-surface-variant">{fmt(op.hours, 1)} h</div>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {benchmark.stoneSampleCount >= 2 && (
            <DeltaBadge deltaPct={benchmark.rateDeltaVsStonePct} locale={locale} />
          )}
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onToggleCompare(opId);
            }}
            disabled={!isComparing && compareDisabled}
            aria-pressed={isComparing}
            className={`h-7 px-2.5 rounded-lg text-[11px] font-medium flex items-center gap-1 border transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${
              isComparing
                ? "bg-secondary text-on-secondary border-secondary font-semibold"
                : "bg-surface-container text-outline border-outline-variant/70 hover:border-secondary hover:text-on-surface"
            }`}
          >
            <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
              {isComparing ? "check_box" : "compare_arrows"}
            </span>
            <span>{isComparing ? l("Added", "مُختارة") : l("Compare", "قارن")}</span>
          </button>
        </div>
      </div>
    </article>
  );
}
