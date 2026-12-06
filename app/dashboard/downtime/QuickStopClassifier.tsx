"use client";

import { useMemo, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useLocale } from "@/app/components/LocaleProvider";
import { useToast } from "@/app/components/ToastProvider";
import { fmt } from "@/lib/kpi";
import {
  QUICK_STOP_PRESETS,
  computeStopClassificationStats,
  type StopForLeanStats,
} from "@/lib/lean";
import {
  bulkClassifyStopsAction,
  quickClassifyStopAction,
} from "../operations/actions";

export default function QuickStopClassifier({
  stops,
  canEdit,
}: {
  stops: StopForLeanStats[];
  canEdit: boolean;
}) {
  const { locale, l } = useLocale();
  const { pushToast } = useToast();
  const router = useRouter();

  const [classifiedKeys, setClassifiedKeys] = useState<Set<string>>(new Set());
  const [note, setNote] = useState("");
  const [selectedKeys, setSelectedKeys] = useState<Set<string>>(new Set());
  const [showBatchMode, setShowBatchMode] = useState(false);
  const [isPending, startTransition] = useTransition();

  const effectiveStops = useMemo(
    () =>
      stops.map((s) =>
        classifiedKeys.has(`${s.operation_id}-${s.stop_no}`)
          ? { ...s, category: "Classified" }
          : s
      ),
    [stops, classifiedKeys]
  );

  const stats = useMemo(
    () => computeStopClassificationStats(effectiveStops),
    [effectiveStops]
  );

  const activeStop = stats.prioritizedUnclassified[0] ?? null;

  if (stops.length === 0) return null;

  function handleQuickTap(category: string) {
    if (!activeStop) return;
    const key = `${activeStop.operation_id}-${activeStop.stop_no}`;
    startTransition(async () => {
      const res = await quickClassifyStopAction({
        operation_id: activeStop.operation_id,
        stop_no: activeStop.stop_no,
        stopped_at: activeStop.stopped_at,
        resumed_at: activeStop.resumed_at,
        duration_min: activeStop.duration_min,
        feed_pos_mm: activeStop.feed_pos_mm,
        source: activeStop.source,
        category,
        reason: note.trim() || undefined,
      });
      pushToast(res.message, res.ok ? "success" : "error");
      if (res.ok) {
        setClassifiedKeys((prev) => new Set(prev).add(key));
        setNote("");
        router.refresh();
      }
    });
  }

  function toggleSelectStop(key: string) {
    setSelectedKeys((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  }

  function handleBulkClassify(category: string) {
    const targets = stats.prioritizedUnclassified.filter((s) =>
      selectedKeys.has(`${s.operation_id}-${s.stop_no}`)
    );
    if (targets.length === 0) return;

    startTransition(async () => {
      const res = await bulkClassifyStopsAction({
        stops: targets,
        category,
        reason: note.trim() || undefined,
      });
      pushToast(res.message, res.ok ? "success" : "error");
      if (res.ok) {
        setClassifiedKeys((prev) => {
          const next = new Set(prev);
          for (const t of targets) {
            next.add(`${t.operation_id}-${t.stop_no}`);
          }
          return next;
        });
        setSelectedKeys(new Set());
        setNote("");
        router.refresh();
      }
    });
  }

  const coverageColor =
    stats.classifiedCoveragePct >= 90
      ? "bg-tertiary"
      : stats.classifiedCoveragePct >= 50
        ? "bg-warning"
        : "bg-error";

  return (
    <div className="bg-surface-container rounded-xl p-space-md border border-warning/40 space-y-4">
      {/* Header & Lean Coverage Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div className="w-10 h-10 rounded-xl bg-warning/15 border border-warning/30 text-warning flex items-center justify-center shrink-0">
            <span className="material-symbols-outlined text-[22px]">
              touch_app
            </span>
          </div>
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h2 className="font-headline-sm text-headline-sm text-on-surface font-semibold">
                {l(
                  "Lean 1-Tap Stop Classifier (Zero-Loss Pareto)",
                  "تصنيف التوقفات بضغطة واحدة (Lean — القضاء على غير المصنّف)"
                )}
              </h2>
              <span
                className={`px-2 py-0.5 rounded-full font-mono text-[10px] font-bold uppercase ${
                  stats.unclassifiedStops === 0
                    ? "bg-tertiary/15 text-tertiary"
                    : "bg-error/15 text-error"
                }`}
              >
                {stats.unclassifiedStops === 0
                  ? l("100% CLASSIFIED", "100% مصنّف")
                  : l(
                      `${stats.unclassifiedStops} UNCLASSIFIED (${fmt(stats.unclassifiedPct, 1)}% MIN)`,
                      `${stats.unclassifiedStops} غير مصنّف (${fmt(stats.unclassifiedPct, 1)}% من الدقائق)`
                    )}
              </span>
            </div>
            <p className="text-xs text-outline mt-0.5">
              {l(
                "Sorted by longest stop first (Pareto 80/20). Tap one cause button to classify immediately.",
                "مرتّبة من أطول توقف للأقصر (مبدأ باريتو 80/20). اضغط على سبب واحد للتصنيف الفوري."
              )}
            </p>
          </div>
        </div>

        {canEdit && stats.unclassifiedStops > 1 && (
          <button
            type="button"
            onClick={() => {
              setShowBatchMode((v) => !v);
              setSelectedKeys(new Set());
            }}
            className="px-3 py-1.5 rounded-lg bg-surface-container-high border border-outline-variant hover:border-secondary text-xs font-semibold text-on-surface cursor-pointer inline-flex items-center gap-1.5"
          >
            <span className="material-symbols-outlined text-[15px]">
              checklist
            </span>
            {showBatchMode
              ? l("1-Tap Mode", "وضع الضغطة الواحدة")
              : l("Bulk Classify Top 20", "تصنيف جماعي (أعلى 20)")}
          </button>
        )}
      </div>

      {/* Classification Coverage Progress Bar */}
      <div className="space-y-1">
        <div className="flex items-center justify-between text-[11px] font-mono">
          <span className="text-outline font-sans">
            {l("Stop Classification Coverage", "نسبة التوقفات المصنّفة (هدف Lean: 100%)")}
          </span>
          <span className="font-bold text-on-surface" dir="ltr">
            {fmt(stats.classifiedCoveragePct, 1)}% ({stats.classifiedStops}/{stats.totalStops})
          </span>
        </div>
        <div className="w-full h-2.5 rounded-full bg-surface-container-lowest overflow-hidden border border-outline-variant/40">
          <div
            className={`h-full rounded-full transition-all duration-300 ${coverageColor}`}
            style={{ width: `${Math.min(100, Math.max(0, stats.classifiedCoveragePct))}%` }}
          />
        </div>
      </div>

      {/* All Classified Success State */}
      {stats.unclassifiedStops === 0 && (
        <div className="p-3 rounded-lg bg-tertiary/10 border border-tertiary/30 text-tertiary text-xs font-semibold flex items-center gap-2">
          <span className="material-symbols-outlined text-[18px]">check_circle</span>
          <span>
            {l(
              "All detected in-operation stops are classified! Your Downtime Pareto reflects 100% real root causes.",
              "ممتاز! جميع التوقفات مصنّفة بالكامل — مخطط باريتو يعرض الآن 100% من الأسباب الحقيقية."
            )}
          </span>
        </div>
      )}

      {/* Single 1-Tap Card Mode */}
      {canEdit && activeStop && !showBatchMode && (
        <div className="rounded-xl bg-surface-container-lowest border border-outline-variant/60 p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-outline-variant/40">
            <div className="flex flex-wrap items-center gap-2 font-mono text-xs">
              <span className="px-2 py-0.5 rounded bg-error/15 text-error font-bold">
                {fmt(activeStop.duration_min, 1, "min")}
              </span>
              <Link
                href={`/dashboard/operations/${activeStop.operation_id}`}
                className="font-bold text-secondary hover:underline"
              >
                {l(`OP #${activeStop.operation_id}`, `عملية #${activeStop.operation_id}`)}
              </Link>
              <span className="text-outline">
                · {l(`Stop #${activeStop.stop_no}`, `توقف #${activeStop.stop_no}`)}
              </span>
              {activeStop.feed_pos_mm !== null && (
                <span className="text-outline" dir="ltr">
                  · {fmt(activeStop.feed_pos_mm, 0)} mm
                </span>
              )}
            </div>
            <span className="font-mono text-[11px] text-outline" dir="ltr">
              {activeStop.stopped_at} → {activeStop.resumed_at}
            </span>
          </div>

          <input
            type="text"
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder={l(
              "Optional operator note before tapping a cause button...",
              "ملاحظة اختيارية للمشغل قبل الضغط على سبب التوقف..."
            )}
            className="w-full h-9 px-3 rounded-lg bg-surface-container border border-outline-variant text-xs text-on-surface font-sans focus:border-secondary focus:outline-none"
          />

          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2">
            {QUICK_STOP_PRESETS.map((preset) => (
              <button
                key={preset.category}
                type="button"
                disabled={isPending}
                onClick={() => handleQuickTap(preset.category)}
                className={`px-3 py-2.5 rounded-lg border text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer disabled:opacity-50 ${preset.toneClass}`}
              >
                <span className="material-symbols-outlined text-[17px]">
                  {preset.icon}
                </span>
                <span>{locale === "ar" ? preset.labelAr : preset.labelEn}</span>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Bulk Classify Mode (Top 20 longest unclassified stops) */}
      {canEdit && showBatchMode && stats.unclassifiedStops > 0 && (
        <div className="rounded-xl bg-surface-container-lowest border border-outline-variant/60 p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="font-semibold text-on-surface">
              {l(
                `Select stops below (${selectedKeys.size} selected), then tap a cause:`,
                `حدد التوقفات أدناه (${selectedKeys.size} محدد)، ثم اضغط على السبب:`
              )}
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() =>
                  setSelectedKeys(
                    new Set(
                      stats.prioritizedUnclassified
                        .slice(0, 20)
                        .map((s) => `${s.operation_id}-${s.stop_no}`)
                    )
                  )
                }
                className="text-secondary hover:underline cursor-pointer"
              >
                {l("Select Top 20", "تحديد أعلى 20")}
              </button>
              <button
                type="button"
                onClick={() => setSelectedKeys(new Set())}
                className="text-outline hover:text-on-surface cursor-pointer"
              >
                {l("Clear", "مسح")}
              </button>
            </div>
          </div>

          <div className="max-h-56 overflow-y-auto divide-y divide-outline-variant/30 rounded-lg border border-outline-variant/40">
            {stats.prioritizedUnclassified.slice(0, 20).map((s) => {
              const key = `${s.operation_id}-${s.stop_no}`;
              const checked = selectedKeys.has(key);
              return (
                <label
                  key={key}
                  className={`flex items-center justify-between gap-3 px-3 py-2 text-xs font-mono cursor-pointer ${
                    checked ? "bg-secondary/10" : "hover:bg-surface-container-high/40"
                  }`}
                >
                  <span className="flex items-center gap-2.5 min-w-0">
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => toggleSelectStop(key)}
                      className="accent-secondary w-4 h-4"
                    />
                    <span className="font-bold text-secondary">
                      OP #{s.operation_id}
                    </span>
                    <span className="text-outline">#{s.stop_no}</span>
                    <span className="text-outline text-[11px] truncate" dir="ltr">
                      {s.stopped_at}
                    </span>
                  </span>
                  <span className="font-bold text-error shrink-0" dir="ltr">
                    {fmt(s.duration_min, 1, "min")}
                  </span>
                </label>
              );
            })}
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2">
            {QUICK_STOP_PRESETS.map((preset) => (
              <button
                key={preset.category}
                type="button"
                disabled={isPending || selectedKeys.size === 0}
                onClick={() => handleBulkClassify(preset.category)}
                className={`px-2.5 py-2 rounded-lg border text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer disabled:opacity-40 ${preset.toneClass}`}
              >
                <span className="material-symbols-outlined text-[16px]">
                  {preset.icon}
                </span>
                <span>{locale === "ar" ? preset.labelAr : preset.labelEn}</span>
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
