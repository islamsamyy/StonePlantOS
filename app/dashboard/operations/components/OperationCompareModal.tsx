"use client";

import { useEffect } from "react";
import Link from "next/link";
import type { OperationKpiRow } from "@/lib/kpi";
import { fmt, fmtDate, fmtInt } from "@/lib/kpi";
import {
  computeComparisonHighlights,
  getOpenIssueCount,
} from "@/lib/operations-explorer";
import { createL, translateStatus, type Locale } from "@/lib/i18n";

interface OperationCompareModalProps {
  operations: OperationKpiRow[];
  open: boolean;
  locale: Locale;
  onClose: () => void;
  onRemove: (opId: number) => void;
  onClearAll: () => void;
}

export function OperationCompareModal({
  operations,
  open,
  locale,
  onClose,
  onRemove,
  onClearAll,
}: OperationCompareModalProps) {
  const l = createL(locale);

  useEffect(() => {
    if (!open) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [open, onClose]);

  if (!open || operations.length === 0) return null;

  const highlights = computeComparisonHighlights(operations);

  const gridColsClass =
    operations.length === 1
      ? "grid-cols-1 max-w-md mx-auto"
      : operations.length === 2
        ? "grid-cols-1 md:grid-cols-2"
        : operations.length === 3
          ? "grid-cols-1 md:grid-cols-3"
          : "grid-cols-1 sm:grid-cols-2 xl:grid-cols-4";

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label={l("Compare operations side by side", "مقارنة العمليات جنباً إلى جنب")}
    >
      <div
        className="fixed inset-0 bg-black/55 backdrop-blur-[2px]"
        onClick={onClose}
        aria-hidden="true"
      />

      <div className="relative z-10 w-full max-w-6xl max-h-[90vh] rounded-2xl bg-surface-container-lowest border border-outline-variant shadow-2xl flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-5 py-4 border-b border-outline-variant bg-surface-container flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5">
            <span className="material-symbols-outlined text-secondary text-[22px]" aria-hidden="true">
              compare_arrows
            </span>
            <div>
              <h2 className="text-base font-bold text-on-surface">
                {l("Side-by-Side Operation Comparison", "مقارنة العمليات جنباً إلى جنب")}
              </h2>
              <p className="text-xs text-outline">
                {l(
                  `Comparing ${operations.length} operations — best rate, lowest wire/m², highest area, and lowest downtime are highlighted.`,
                  `مقارنة ${operations.length} عمليات — يتم تمييز الأسرع والأوفر في السلك والأعلى مساحة والأقل توقفاً تلقائياً.`
                )}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                onClearAll();
                onClose();
              }}
              className="h-8 px-3 rounded-lg bg-surface-container-lowest border border-outline-variant text-xs text-outline hover:text-error hover:border-error/50 cursor-pointer"
            >
              {l("Clear All", "مسح الكل")}
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label={l("Close comparison", "إغلاق المقارنة")}
              className="size-8 rounded-lg bg-surface-container-lowest border border-outline-variant text-outline hover:text-on-surface flex items-center justify-center cursor-pointer"
            >
              <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                close
              </span>
            </button>
          </div>
        </div>

        {/* Comparison Columns */}
        <div className="flex-1 overflow-y-auto p-5">
          <div className={`grid ${gridColsClass} gap-4`}>
            {operations.map((op) => {
              const opId = op.operation_id ?? 0;
              const isBestRate =
                operations.length > 1 && highlights.bestRateOpId === opId;
              const isBestWire =
                operations.length > 1 && highlights.bestWireEffOpId === opId;
              const isHighestArea =
                operations.length > 1 && highlights.highestAreaOpId === opId;
              const isLowestDowntime =
                operations.length > 1 && highlights.lowestDowntimeOpId === opId;
              const openIssues = getOpenIssueCount(op);

              return (
                <div
                  key={opId}
                  className="rounded-xl border border-outline-variant bg-surface-container/60 flex flex-col overflow-hidden"
                >
                  {/* Column Header */}
                  <div className="p-3.5 bg-surface-container border-b border-outline-variant/60 flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-lg font-bold text-secondary" dir="ltr">
                          #{opId}
                        </span>
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold uppercase bg-surface-container-lowest border border-outline-variant text-on-surface-variant">
                          {translateStatus(op.status ?? "completed", locale)}
                        </span>
                      </div>
                      <div className="mt-1 text-sm font-bold text-on-surface truncate">
                        {op.stone_names || "—"}
                      </div>
                      <div className="text-[11px] font-mono text-outline truncate">
                        {l("Block:", "كتلة:")} {op.block_nos || "—"}
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => onRemove(opId)}
                      title={l("Remove from comparison", "إزالة من المقارنة")}
                      className="size-7 rounded-lg hover:bg-error/15 text-outline hover:text-error flex items-center justify-center cursor-pointer shrink-0"
                    >
                      <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                        close
                      </span>
                    </button>
                  </div>

                  {/* Highlighted Metrics */}
                  <div className="p-3.5 space-y-2.5 flex-1 text-xs">
                    {/* Rate */}
                    <div
                      className={`rounded-lg p-2.5 border ${
                        isBestRate
                          ? "bg-tertiary/12 border-tertiary/45"
                          : "bg-surface-container-lowest border-outline-variant/50"
                      }`}
                    >
                      <div className="flex items-center justify-between gap-1">
                        <span className="text-[10px] text-outline uppercase">
                          {l("Cutting Rate", "معدل النشر")}
                        </span>
                        {isBestRate && (
                          <span className="px-1.5 py-0.5 rounded bg-tertiary text-on-tertiary text-[9px] font-bold uppercase">
                            {l("Fastest", "الأسرع")}
                          </span>
                        )}
                      </div>
                      <div className="mt-0.5 font-mono text-base font-bold text-tertiary" dir="ltr">
                        {fmt(op.rate_m2_h, 2, "m²/h")}
                      </div>
                    </div>

                    {/* Wire Efficiency */}
                    <div
                      className={`rounded-lg p-2.5 border ${
                        isBestWire
                          ? "bg-tertiary/12 border-tertiary/45"
                          : "bg-surface-container-lowest border-outline-variant/50"
                      }`}
                    >
                      <div className="flex items-center justify-between gap-1">
                        <span className="text-[10px] text-outline uppercase">
                          {l("Wire Consumption", "استهلاك السلك")}
                        </span>
                        {isBestWire && (
                          <span className="px-1.5 py-0.5 rounded bg-tertiary text-on-tertiary text-[9px] font-bold uppercase">
                            {l("Most Economical", "الأوفر")}
                          </span>
                        )}
                      </div>
                      <div className="mt-0.5 font-mono text-base font-bold text-on-surface" dir="ltr">
                        {fmt(op.line_per_m2, 2, "m/m²")}
                      </div>
                      <div className="text-[10px] font-mono text-outline" dir="ltr">
                        {l("Total:", "الإجمالي:")} {fmt(op.line_m, 1, "m")}
                      </div>
                    </div>

                    {/* Sawn Area */}
                    <div
                      className={`rounded-lg p-2.5 border ${
                        isHighestArea
                          ? "bg-secondary/12 border-secondary/45"
                          : "bg-surface-container-lowest border-outline-variant/50"
                      }`}
                    >
                      <div className="flex items-center justify-between gap-1">
                        <span className="text-[10px] text-outline uppercase">
                          {l("Sawn Area", "المساحة المنشورة")}
                        </span>
                        {isHighestArea && (
                          <span className="px-1.5 py-0.5 rounded bg-secondary text-on-secondary text-[9px] font-bold uppercase">
                            {l("Highest", "الأعلى")}
                          </span>
                        )}
                      </div>
                      <div className="mt-0.5 font-mono text-base font-bold text-secondary" dir="ltr">
                        {fmt(op.area_m2, 2, "m²")}
                      </div>
                      <div className="text-[10px] font-mono text-outline">
                        {fmtInt(op.slabs)} {l("slabs", "لوح")} • {fmt(op.hours, 2, "h")}
                      </div>
                    </div>

                    {/* Downtime */}
                    <div
                      className={`rounded-lg p-2.5 border ${
                        isLowestDowntime
                          ? "bg-tertiary/10 border-tertiary/35"
                          : "bg-surface-container-lowest border-outline-variant/50"
                      }`}
                    >
                      <div className="flex items-center justify-between gap-1">
                        <span className="text-[10px] text-outline uppercase">
                          {l("Downtime Before", "التوقف قبل العملية")}
                        </span>
                        {isLowestDowntime && (
                          <span className="px-1.5 py-0.5 rounded bg-tertiary/20 text-tertiary text-[9px] font-bold uppercase">
                            {l("Lowest", "الأقل")}
                          </span>
                        )}
                      </div>
                      <div className="mt-0.5 font-mono text-sm font-semibold text-on-surface" dir="ltr">
                        {fmt(op.downtime_before_h, 2, "h")}
                      </div>
                    </div>

                    {/* Secondary Attributes */}
                    <div className="pt-2 border-t border-outline-variant/40 space-y-1.5 text-[11px]">
                      <div className="flex justify-between gap-2">
                        <span className="text-outline">{l("Wire", "السلك")}</span>
                        <span className="font-mono font-semibold text-secondary" dir="ltr">
                          {op.wire_serial || "—"}
                        </span>
                      </div>
                      <div className="flex justify-between gap-2">
                        <span className="text-outline">{l("Operator", "المشغل")}</span>
                        <span className="text-on-surface truncate">
                          {op.operator_start || "—"}
                        </span>
                      </div>
                      <div className="flex justify-between gap-2">
                        <span className="text-outline">{l("Groove", "المجاري")}</span>
                        <span className="font-mono text-on-surface" dir="ltr">
                          {op.groove_set ? `#${op.groove_set} (U${op.groove_use_no ?? "—"})` : "—"}
                        </span>
                      </div>
                      <div className="flex justify-between gap-2">
                        <span className="text-outline">{l("Energy", "الكهرباء")}</span>
                        <span className="font-mono text-on-surface" dir="ltr">
                          {fmt(op.power_per_m2_kwh, 2, "kWh/m²")}
                        </span>
                      </div>
                      <div className="flex justify-between gap-2">
                        <span className="text-outline">{l("Started", "البداية")}</span>
                        <span className="font-mono text-outline" dir="ltr">
                          {fmtDate(op.started_at)}
                        </span>
                      </div>
                      <div className="flex justify-between gap-2">
                        <span className="text-outline">{l("Open Checks", "الفحوصات")}</span>
                        <span className={openIssues > 0 ? "text-warning font-bold" : "text-outline"}>
                          {openIssues > 0 ? openIssues : "—"}
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Footer Link */}
                  <div className="px-3.5 py-2.5 border-t border-outline-variant/50 bg-surface-container">
                    <Link
                      href={`/dashboard/operations/${opId}`}
                      className="w-full h-8 rounded-lg bg-surface-container-lowest border border-outline-variant hover:border-secondary text-xs font-semibold text-secondary flex items-center justify-center gap-1 transition-colors"
                    >
                      <span>{l("Open Full Page", "فتح الصفحة الكاملة")}</span>
                      <span className="material-symbols-outlined text-[14px] rtl:rotate-180" aria-hidden="true">
                        arrow_forward
                      </span>
                    </Link>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
