"use client";

import { useEffect } from "react";
import Link from "next/link";
import type { OperationKpiRow } from "@/lib/kpi";
import { fmt, fmtDate, fmtInt } from "@/lib/kpi";
import {
  extractPrimaryStone,
  getOpenIssueCount,
  type OperationBenchmark,
} from "@/lib/operations-explorer";
import { createL, translateStatus, type Locale } from "@/lib/i18n";

interface OperationInspectDrawerProps {
  operation: OperationKpiRow | null;
  benchmark: OperationBenchmark | null;
  locale: Locale;
  currentIndex: number;
  totalCount: number;
  hasPrev: boolean;
  hasNext: boolean;
  isComparing: boolean;
  compareDisabled: boolean;
  onClose: () => void;
  onPrev: () => void;
  onNext: () => void;
  onToggleCompare: (opId: number) => void;
  onFilterStone: (stone: string) => void;
  onFilterWire: (wire: string) => void;
}

function BenchmarkRow({
  label,
  sampleCount,
  currentRate,
  avgRate,
  rateDeltaPct,
  currentWire,
  avgWire,
  wireDeltaPct,
  onFilterClick,
  filterTitle,
  locale,
}: {
  label: string;
  sampleCount: number;
  currentRate: number | null | undefined;
  avgRate: number | null;
  rateDeltaPct: number | null;
  currentWire: number | null | undefined;
  avgWire: number | null;
  wireDeltaPct: number | null;
  onFilterClick: () => void;
  filterTitle: string;
  locale: Locale;
}) {
  const l = createL(locale);
  const rateGood = rateDeltaPct !== null && rateDeltaPct >= 0;
  // For wire consumption (m/m²), lower is better!
  const wireGood = wireDeltaPct !== null && wireDeltaPct <= 0;

  return (
    <div className="rounded-xl bg-surface-container p-3 border border-outline-variant/60 space-y-2.5">
      <div className="flex items-center justify-between gap-2">
        <div className="min-w-0">
          <div className="text-xs font-bold text-on-surface truncate">{label}</div>
          <div className="text-[11px] text-outline">
            {l(`Avg across ${sampleCount} ops`, `المتوسط عبر ${sampleCount} عملية`)}
          </div>
        </div>
        <button
          type="button"
          onClick={onFilterClick}
          className="shrink-0 h-7 px-2.5 rounded-lg bg-surface-container-lowest border border-outline-variant hover:border-secondary text-[11px] font-medium text-secondary flex items-center gap-1 transition-colors cursor-pointer"
        >
          <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
            filter_alt
          </span>
          {filterTitle}
        </button>
      </div>

      <div className="grid grid-cols-2 gap-2 text-xs">
        <div className="rounded-lg bg-surface-container-lowest p-2 border border-outline-variant/40">
          <div className="text-[10px] text-outline">{l("Rate (m²/h)", "المعدل (m²/h)")}</div>
          <div className="mt-0.5 flex items-baseline justify-between gap-1 font-mono" dir="ltr">
            <span className="font-bold text-on-surface">{fmt(currentRate, 2)}</span>
            <span className="text-[10px] text-outline">avg {fmt(avgRate, 2)}</span>
          </div>
          {rateDeltaPct !== null && Number.isFinite(rateDeltaPct) && (
            <div
              className={`mt-1 text-[10px] font-mono font-semibold ${
                rateGood ? "text-tertiary" : "text-error"
              }`}
              dir="ltr"
            >
              {rateDeltaPct >= 0 ? "+" : ""}
              {rateDeltaPct.toFixed(1)}%{" "}
              {rateGood ? l("faster", "أسرع") : l("slower", "أبطأ")}
            </div>
          )}
        </div>

        <div className="rounded-lg bg-surface-container-lowest p-2 border border-outline-variant/40">
          <div className="text-[10px] text-outline">{l("Wire (m/m²)", "السلك (m/m²)")}</div>
          <div className="mt-0.5 flex items-baseline justify-between gap-1 font-mono" dir="ltr">
            <span className="font-bold text-on-surface">{fmt(currentWire, 2)}</span>
            <span className="text-[10px] text-outline">avg {fmt(avgWire, 2)}</span>
          </div>
          {wireDeltaPct !== null && Number.isFinite(wireDeltaPct) && (
            <div
              className={`mt-1 text-[10px] font-mono font-semibold ${
                wireGood ? "text-tertiary" : "text-error"
              }`}
              dir="ltr"
            >
              {wireDeltaPct >= 0 ? "+" : ""}
              {wireDeltaPct.toFixed(1)}%{" "}
              {wireGood ? l("less wire", "أوفر سلكاً") : l("more wire", "استهلاك أعلى")}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export function OperationInspectDrawer({
  operation: op,
  benchmark,
  locale,
  currentIndex,
  totalCount,
  hasPrev,
  hasNext,
  isComparing,
  compareDisabled,
  onClose,
  onPrev,
  onNext,
  onToggleCompare,
  onFilterStone,
  onFilterWire,
}: OperationInspectDrawerProps) {
  const l = createL(locale);

  useEffect(() => {
    if (!op) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const tag = target?.tagName?.toLowerCase();
      if (tag === "input" || tag === "select" || tag === "textarea" || target?.isContentEditable) {
        if (e.key === "Escape") {
          onClose();
        }
        return;
      }

      if (e.key === "Escape") {
        e.preventDefault();
        onClose();
      } else if (e.key === "ArrowUp" || e.key === "k") {
        if (hasPrev) {
          e.preventDefault();
          onPrev();
        }
      } else if (e.key === "ArrowDown" || e.key === "j") {
        if (hasNext) {
          e.preventDefault();
          onNext();
        }
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [op, hasPrev, hasNext, onClose, onPrev, onNext]);

  if (!op) return null;

  const opId = op.operation_id ?? 0;
  const openIssues = getOpenIssueCount(op);
  const primaryStone = extractPrimaryStone(op.stone_names);

  const statusTone =
    op.status === "running"
      ? "bg-warning-container text-warning border-warning/30"
      : op.status === "aborted"
        ? "bg-error/15 text-error border-error/35"
        : "bg-tertiary/15 text-tertiary border-tertiary/30";

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end"
      role="dialog"
      aria-modal="true"
      aria-label={l(`Quick inspect operation #${opId}`, `معاينة سريعة للعملية #${opId}`)}
    >
      {/* Backdrop */}
      <div
        className="fixed inset-0 bg-black/45 backdrop-blur-[2px] transition-opacity"
        onClick={onClose}
        aria-hidden="true"
      />

      {/* Slide-over Panel */}
      <aside className="relative z-10 w-full max-w-lg bg-surface-container-lowest border-s border-outline-variant shadow-2xl flex flex-col h-full overflow-hidden">
        {/* Sticky Header */}
        <div className="px-5 py-4 border-b border-outline-variant bg-surface-container flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="font-mono text-xl font-bold text-secondary" dir="ltr">
              #{opId}
            </span>
            <span
              className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase border ${statusTone}`}
            >
              {translateStatus(op.status ?? "completed", locale)}
            </span>
            <span className="text-[11px] font-mono text-outline hidden sm:inline" dir="ltr">
              {currentIndex + 1} / {totalCount}
            </span>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={onPrev}
              disabled={!hasPrev}
              title={l("Previous operation (↑)", "العملية السابقة (↑)")}
              aria-label={l("Previous operation", "العملية السابقة")}
              className="size-8 rounded-lg bg-surface-container-lowest border border-outline-variant text-on-surface hover:border-secondary disabled:opacity-35 disabled:cursor-not-allowed flex items-center justify-center cursor-pointer"
            >
              <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                keyboard_arrow_up
              </span>
            </button>
            <button
              type="button"
              onClick={onNext}
              disabled={!hasNext}
              title={l("Next operation (↓)", "العملية التالية (↓)")}
              aria-label={l("Next operation", "العملية التالية")}
              className="size-8 rounded-lg bg-surface-container-lowest border border-outline-variant text-on-surface hover:border-secondary disabled:opacity-35 disabled:cursor-not-allowed flex items-center justify-center cursor-pointer"
            >
              <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                keyboard_arrow_down
              </span>
            </button>
            <button
              type="button"
              onClick={onClose}
              title={l("Close (Esc)", "إغلاق (Esc)")}
              aria-label={l("Close drawer", "إغلاق المعاينة")}
              className="size-8 rounded-lg bg-surface-container-lowest border border-outline-variant text-outline hover:text-on-surface hover:border-secondary flex items-center justify-center cursor-pointer ms-1"
            >
              <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                close
              </span>
            </button>
          </div>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-5">
          {/* Stone & Block Headline */}
          <div className="space-y-1">
            <h2 className="text-lg font-bold text-on-surface leading-snug">
              {op.stone_names || l("Unspecified Stone", "حجر غير محدد")}
            </h2>
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-outline">
              <span className="font-mono">
                {l("Blocks:", "الكتل:")}{" "}
                <strong className="text-on-surface">{op.block_nos || "—"}</strong>
              </span>
              <span aria-hidden="true">•</span>
              <span className="font-mono" dir="ltr">
                {fmtDate(op.started_at)} → {fmtDate(op.ended_at)}
              </span>
            </div>
          </div>

          {/* Open Checks Alert */}
          {openIssues > 0 && (
            <div className="rounded-xl bg-warning-container/70 border border-warning/35 px-3.5 py-2.5 flex items-center justify-between gap-2 text-xs text-warning">
              <div className="flex items-center gap-2 font-semibold">
                <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                  warning
                </span>
                <span>
                  {l(
                    `${openIssues} open quality checks / errors require review`,
                    `يوجد ${openIssues} فحص/تنبيه مفتوح يحتاج مراجعة`
                  )}
                </span>
              </div>
              <Link
                href={`/dashboard/operations/${opId}`}
                className="underline font-bold shrink-0"
              >
                {l("Inspect", "مراجعة")}
              </Link>
            </div>
          )}

          {/* Primary 4 KPI Tiles */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            <div className="rounded-xl bg-surface-container p-3 border border-outline-variant/60">
              <div className="text-[10px] text-outline uppercase">
                {l("Sawn Area", "المساحة")}
              </div>
              <div className="mt-1 font-mono text-base font-bold text-secondary tabular-nums" dir="ltr">
                {fmt(op.area_m2, 2)}
              </div>
              <div className="text-[10px] text-outline font-mono">m²</div>
            </div>
            <div className="rounded-xl bg-surface-container p-3 border border-outline-variant/60">
              <div className="text-[10px] text-outline uppercase">
                {l("Cut Rate", "المعدل")}
              </div>
              <div className="mt-1 font-mono text-base font-bold text-tertiary tabular-nums" dir="ltr">
                {fmt(op.rate_m2_h, 2)}
              </div>
              <div className="text-[10px] text-outline font-mono">m²/h</div>
            </div>
            <div className="rounded-xl bg-surface-container p-3 border border-outline-variant/60">
              <div className="text-[10px] text-outline uppercase">
                {l("Duration", "المدة")}
              </div>
              <div className="mt-1 font-mono text-base font-bold text-on-surface tabular-nums" dir="ltr">
                {fmt(op.hours, 2)}
              </div>
              <div className="text-[10px] text-outline font-mono">h</div>
            </div>
            <div className="rounded-xl bg-surface-container p-3 border border-outline-variant/60">
              <div className="text-[10px] text-outline uppercase">
                {l("Slabs", "الألواح")}
              </div>
              <div className="mt-1 font-mono text-base font-bold text-on-surface tabular-nums" dir="ltr">
                {fmtInt(op.slabs)}
              </div>
              <div className="text-[10px] text-outline">{l("pcs", "لوح")}</div>
            </div>
          </div>

          {/* Instant Stone & Wire Benchmark Section */}
          {benchmark && (benchmark.stoneLabel || benchmark.wireLabel) && (
            <div className="space-y-2.5">
              <div className="flex items-center gap-1.5 text-xs font-bold text-on-surface uppercase tracking-wide">
                <span className="material-symbols-outlined text-[16px] text-secondary" aria-hidden="true">
                  analytics
                </span>
                {l("Instant Benchmark Comparison", "مقارنة فورية بالمتوسط")}
              </div>

              {benchmark.stoneLabel && primaryStone && (
                <BenchmarkRow
                  label={`${l("Stone:", "الحجر:")} ${benchmark.stoneLabel}`}
                  sampleCount={benchmark.stoneSampleCount}
                  currentRate={op.rate_m2_h}
                  avgRate={benchmark.stoneAvgRate}
                  rateDeltaPct={benchmark.rateDeltaVsStonePct}
                  currentWire={op.line_per_m2}
                  avgWire={benchmark.stoneAvgWirePerM2}
                  wireDeltaPct={benchmark.wireDeltaVsStonePct}
                  onFilterClick={() => {
                    onFilterStone(primaryStone);
                    onClose();
                  }}
                  filterTitle={l("All Stone Ops", "كل عمليات الحجر")}
                  locale={locale}
                />
              )}

              {benchmark.wireLabel && op.wire_serial && (
                <BenchmarkRow
                  label={`${l("Wire:", "السلك:")} ${benchmark.wireLabel}`}
                  sampleCount={benchmark.wireSampleCount}
                  currentRate={op.rate_m2_h}
                  avgRate={benchmark.wireAvgRate}
                  rateDeltaPct={benchmark.rateDeltaVsWirePct}
                  currentWire={op.line_per_m2}
                  avgWire={benchmark.wireAvgWirePerM2}
                  wireDeltaPct={benchmark.wireDeltaVsWirePct}
                  onFilterClick={() => {
                    onFilterWire(op.wire_serial!);
                    onClose();
                  }}
                  filterTitle={l("All Wire Ops", "كل عمليات السلك")}
                  locale={locale}
                />
              )}
            </div>
          )}

          {/* Wire, Downtime & Energy Details */}
          <div className="space-y-2.5">
            <div className="text-xs font-bold text-on-surface uppercase tracking-wide">
              {l("Wire, Downtime & Operational Context", "السلك والتوقف وتفاصيل التشغيل")}
            </div>
            <div className="rounded-xl border border-outline-variant/60 divide-y divide-outline-variant/40 bg-surface-container/40 text-xs">
              <div className="px-3.5 py-2.5 flex items-center justify-between gap-2">
                <span className="text-outline">{l("Wire Serial", "رقم السلك")}</span>
                {op.wire_serial ? (
                  <Link
                    href={`/dashboard/wires/${encodeURIComponent(op.wire_serial)}`}
                    className="font-mono font-semibold text-secondary hover:underline"
                    dir="ltr"
                  >
                    {op.wire_serial}
                  </Link>
                ) : (
                  <span className="font-mono text-outline">—</span>
                )}
              </div>
              <div className="px-3.5 py-2.5 flex items-center justify-between gap-2">
                <span className="text-outline">{l("Wire Consumed / Rate", "السلك المستهلك / المعدل")}</span>
                <span className="font-mono text-on-surface" dir="ltr">
                  {fmt(op.line_m, 1, "m")} •{" "}
                  <strong className="text-secondary">{fmt(op.line_per_m2, 2, "m/m²")}</strong>
                </span>
              </div>
              <div className="px-3.5 py-2.5 flex items-center justify-between gap-2">
                <span className="text-outline">{l("Downtime Before Cut", "التوقف قبل العملية")}</span>
                <span className="font-mono text-on-surface" dir="ltr">
                  {fmt(op.downtime_before_h, 2, "h")}
                </span>
              </div>
              <div className="px-3.5 py-2.5 flex items-center justify-between gap-2">
                <span className="text-outline">{l("Energy Used", "استهلاك الكهرباء")}</span>
                <span className="font-mono text-on-surface" dir="ltr">
                  {fmt(op.power_used_kwh, 1, "kWh")} ({fmt(op.power_per_m2_kwh, 2, "kWh/m²")})
                </span>
              </div>
              <div className="px-3.5 py-2.5 flex items-center justify-between gap-2">
                <span className="text-outline">{l("Operator (Start / End)", "المشغل (بداية / نهاية)")}</span>
                <span className="text-on-surface font-medium">
                  {op.operator_start || "—"}
                  {op.operator_end && op.operator_end !== op.operator_start
                    ? ` → ${op.operator_end}`
                    : ""}
                </span>
              </div>
              <div className="px-3.5 py-2.5 flex items-center justify-between gap-2">
                <span className="text-outline">{l("Groove Set / Use", "مجموعة المجاري / الاستخدام")}</span>
                <span className="font-mono text-on-surface" dir="ltr">
                  {op.groove_set
                    ? `#${op.groove_set} (${l("Use", "استخدام")} ${op.groove_use_no ?? "—"})`
                    : "—"}
                </span>
              </div>
              <div className="px-3.5 py-2.5 flex items-center justify-between gap-2">
                <span className="text-outline">{l("Machine", "الماكينة")}</span>
                <span className="font-mono text-on-surface" dir="ltr">
                  {op.machine_code || "—"}
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* Sticky Footer */}
        <div className="px-5 py-3.5 border-t border-outline-variant bg-surface-container flex flex-wrap items-center justify-between gap-2 shrink-0">
          <button
            type="button"
            onClick={() => onToggleCompare(opId)}
            disabled={!isComparing && compareDisabled}
            className={`h-9 px-3.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 border transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${
              isComparing
                ? "bg-secondary/15 text-secondary border-secondary"
                : "bg-surface-container-lowest text-on-surface border-outline-variant hover:border-secondary"
            }`}
          >
            <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
              {isComparing ? "check_box" : "compare_arrows"}
            </span>
            {isComparing
              ? l("In Comparison", "في المقارنة")
              : l("Add to Compare", "إضافة للمقارنة")}
          </button>

          <Link
            href={`/dashboard/operations/${opId}`}
            className="h-9 px-4 rounded-lg bg-secondary text-on-secondary hover:opacity-90 text-xs font-semibold flex items-center gap-1.5 transition-opacity"
          >
            <span>{l("Full Details & Telemetry", "التفاصيل الكاملة والـ Telemetry")}</span>
            <span className="material-symbols-outlined text-[16px] rtl:rotate-180" aria-hidden="true">
              arrow_forward
            </span>
          </Link>
        </div>
      </aside>
    </div>
  );
}
