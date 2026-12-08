"use client";

import { useEffect, useMemo, useRef, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { fmt } from "@/lib/kpi";
import {
  DEFAULT_DOWNTIME_FILTERS,
  filterAndSortDowntime,
  groupDowntimeItems,
  isCategoryUnclassified,
  type DowntimeExplorerItem,
  type DowntimeFilters,
  type DowntimeGroupBy,
  type DowntimeSort,
  type DowntimeViewMode,
} from "@/lib/downtime-explorer";
import { useLocale } from "@/app/components/LocaleProvider";
import { useToast } from "@/app/components/ToastProvider";
import { createL, translateDowntimeCategory } from "@/lib/i18n";
import {
  enqueueOfflineMutation,
  isBrowserOffline,
  isLikelyNetworkError,
} from "@/lib/offline-queue";
import { quickClassifyStopAction } from "../../operations/actions";
import { saveDowntimeReasonResultAction } from "../actions";

interface DowntimeExplorerProps {
  initialItems: DowntimeExplorerItem[];
  downtimeCategories: string[];
  inOpStopCategories: string[];
  canEdit: boolean;
}

const INITIAL_CHUNK = 48;

export function DowntimeExplorer({
  initialItems,
  downtimeCategories,
  inOpStopCategories,
  canEdit,
}: DowntimeExplorerProps) {
  const { locale } = useLocale();
  const l = createL(locale);
  const { pushToast } = useToast();
  const router = useRouter();

  const [overrides, setOverrides] = useState<
    Record<string, { category: string; reason: string | null }>
  >({});
  const [filters, setFilters] = useState<DowntimeFilters>(DEFAULT_DOWNTIME_FILTERS);
  const [viewMode, setViewMode] = useState<DowntimeViewMode>("feed");
  const [groupBy, setGroupBy] = useState<DowntimeGroupBy>("none");
  const [visibleCount, setVisibleCount] = useState(INITIAL_CHUNK);
  const [collapsedGroups, setCollapsedGroups] = useState<Record<string, boolean>>({});
  const [inspectedKey, setInspectedKey] = useState<string | null>(null);
  const [draftReason, setDraftReason] = useState("");
  const [autoAdvance, setAutoAdvance] = useState(true);
  const [isPending, startTransition] = useTransition();

  const searchRef = useRef<HTMLInputElement>(null);
  const loadMoreRef = useRef<HTMLDivElement>(null);

  const items = useMemo(
    () =>
      initialItems.map((item) => {
        const ov = overrides[item.key];
        if (!ov) return item;
        return {
          ...item,
          category: ov.category,
          reason: ov.reason,
          isUnclassified: isCategoryUnclassified(ov.category),
        };
      }),
    [initialItems, overrides]
  );

  // Press "/" to focus instant search
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "/") return;
      const target = e.target as HTMLElement | null;
      const tag = target?.tagName?.toLowerCase();
      if (tag === "input" || tag === "select" || tag === "textarea" || target?.isContentEditable) {
        return;
      }
      e.preventDefault();
      searchRef.current?.focus();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const counts = useMemo(() => {
    const base = filterAndSortDowntime(items, {
      ...filters,
      kind: "ALL",
      unclassifiedOnly: false,
    });
    return {
      all: base.length,
      unclassified: base.filter((i) => i.isUnclassified).length,
      inOp: base.filter((i) => i.kind === "in_op").length,
      interOp: base.filter((i) => i.kind === "inter_op").length,
    };
  }, [items, filters]);

  const allCategoryNames = useMemo(
    () =>
      Array.from(
        new Set([
          ...inOpStopCategories,
          ...downtimeCategories,
          ...items.map((i) => i.category).filter(Boolean),
        ])
      ),
    [inOpStopCategories, downtimeCategories, items]
  );

  const filtered = useMemo(
    () => filterAndSortDowntime(items, filters),
    [items, filters]
  );

  const visibleFlat = useMemo(
    () => (groupBy === "none" ? filtered.slice(0, visibleCount) : filtered),
    [filtered, groupBy, visibleCount]
  );
  const hasMoreFlat = groupBy === "none" && visibleCount < filtered.length;

  useEffect(() => {
    if (!hasMoreFlat) return;
    const node = loadMoreRef.current;
    if (!node || typeof IntersectionObserver === "undefined") return;
    const obs = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) {
          setVisibleCount((c) => Math.min(filtered.length, c + INITIAL_CHUNK));
        }
      },
      { rootMargin: "300px" }
    );
    obs.observe(node);
    return () => obs.disconnect();
  }, [hasMoreFlat, filtered.length]);

  const groups = useMemo(
    () =>
      groupDowntimeItems(filtered, groupBy, {
        unclassified: l("Unclassified (Needs Triage)", "غير مصنّفة (تحتاج تصنيف)"),
        classified: l("Classified Stops", "توقفات مصنّفة"),
        unspecifiedMachine: l("Unspecified Machine", "ماكينة غير محددة"),
        unspecifiedMonth: l("Unknown Month", "شهر غير محدد"),
        translateCategory: (c) => translateDowntimeCategory(c, locale),
      }),
    [filtered, groupBy, l, locale]
  );

  const inspectedIndex = useMemo(
    () => (inspectedKey ? filtered.findIndex((i) => i.key === inspectedKey) : -1),
    [filtered, inspectedKey]
  );
  const inspectedItem = inspectedIndex >= 0 ? filtered[inspectedIndex] : null;

  const openItem = (item: DowntimeExplorerItem) => {
    setInspectedKey(item.key);
    setDraftReason(item.reason ?? "");
  };

  // Drawer keyboard navigation
  useEffect(() => {
    if (!inspectedItem) return;
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const tag = target?.tagName?.toLowerCase();
      if (tag === "input" || tag === "select" || tag === "textarea" || target?.isContentEditable) {
        if (e.key === "Escape") setInspectedKey(null);
        return;
      }
      if (e.key === "Escape") {
        e.preventDefault();
        setInspectedKey(null);
      } else if ((e.key === "ArrowUp" || e.key === "k") && inspectedIndex > 0) {
        e.preventDefault();
        openItem(filtered[inspectedIndex - 1]);
      } else if ((e.key === "ArrowDown" || e.key === "j") && inspectedIndex < filtered.length - 1) {
        e.preventDefault();
        openItem(filtered[inspectedIndex + 1]);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [inspectedItem, inspectedIndex, filtered]);

  function startRapidTriage() {
    const firstUnclassified =
      filtered.find((i) => i.isUnclassified) ??
      items.find((i) => i.isUnclassified);
    if (!firstUnclassified) return;
    setFilters((f) => ({ ...f, unclassifiedOnly: true, sort: "longest_desc" }));
    openItem(firstUnclassified);
  }

  function handleClassify(item: DowntimeExplorerItem, category: string) {
    if (!canEdit) return;
    const nextItem =
      inspectedIndex >= 0 && inspectedIndex < filtered.length - 1
        ? filtered[inspectedIndex + 1]
        : null;
    const cleanReason = draftReason.trim() || null;

    startTransition(async () => {
      if (item.kind === "in_op") {
        const res = await quickClassifyStopAction({
          operation_id: item.operationId,
          stop_no: item.stopNo ?? 1,
          stopped_at: item.stoppedAt ?? "00:00:00",
          resumed_at: item.resumedAt ?? "00:00:00",
          duration_min: item.durationMin,
          feed_pos_mm: item.feedPosMm,
          source: item.source ?? "telemetry",
          category,
          reason: cleanReason ?? undefined,
        });
        pushToast(res.message, res.ok ? "success" : "error");
        if (res.ok) {
          setOverrides((prev) => ({
            ...prev,
            [item.key]: { category, reason: cleanReason },
          }));
          if (autoAdvance && nextItem) {
            openItem(nextItem);
          }
          router.refresh();
        }
      } else {
        if (isBrowserOffline()) {
          await enqueueOfflineMutation({
            type: "downtime_reason",
            summary: `Downtime OP #${item.operationId} · ${category}`,
            payload: {
              operationId: item.operationId,
              category,
              reason: cleanReason ?? undefined,
            },
          });
          pushToast(
            l(
              `Saved offline for OP #${item.operationId} — will sync automatically.`,
              `تم الحفظ أوفلاين للعملية #${item.operationId} — سيتم الرفع تلقائياً.`
            ),
            "info"
          );
          setOverrides((prev) => ({
            ...prev,
            [item.key]: { category, reason: cleanReason },
          }));
          if (autoAdvance && nextItem) openItem(nextItem);
          return;
        }

        const fd = new FormData();
        fd.set("operationId", String(item.operationId));
        fd.set("category", category);
        fd.set("reason", cleanReason ?? "");

        try {
          const res = await saveDowntimeReasonResultAction(fd);
          pushToast(res.message, res.ok ? "success" : "error");
          if (res.ok) {
            setOverrides((prev) => ({
              ...prev,
              [item.key]: { category, reason: cleanReason },
            }));
            if (autoAdvance && nextItem) {
              openItem(nextItem);
            }
            router.refresh();
          }
        } catch (err) {
          if (isLikelyNetworkError(err)) {
            await enqueueOfflineMutation({
              type: "downtime_reason",
              summary: `Downtime OP #${item.operationId} · ${category}`,
              payload: {
                operationId: item.operationId,
                category,
                reason: cleanReason ?? undefined,
              },
            });
            pushToast(
              l("Saved offline — will sync automatically.", "تم الحفظ أوفلاين — سيتم الرفع تلقائياً."),
              "info"
            );
          } else {
            pushToast(
              err instanceof Error ? err.message : l("Failed to save.", "فشل الحفظ."),
              "error"
            );
          }
        }
      }
    });
  }

  const renderItem = (item: DowntimeExplorerItem) => {
    const isSelected = inspectedKey === item.key;
    const isInOp = item.kind === "in_op";
    const accent = item.isOverlap
      ? { bg: "bg-error", borderS: "border-s-error" }
      : item.isUnclassified
        ? { bg: "bg-warning", borderS: "border-s-warning" }
        : isInOp
          ? { bg: "bg-secondary", borderS: "border-s-secondary" }
          : { bg: "bg-tertiary", borderS: "border-s-tertiary" };

    const durationLabel = isInOp
      ? `${fmt(item.durationMin, 1)} min`
      : `${fmt(item.durationH, 2)} h`;

    if (viewMode === "feed") {
      return (
        <article
          key={item.key}
          role="button"
          tabIndex={0}
          onClick={() => openItem(item)}
          onKeyDown={(e) => {
            if (e.key === "Enter" || e.key === " ") {
              e.preventDefault();
              openItem(item);
            }
          }}
          className={`flex flex-col lg:flex-row lg:items-center justify-between gap-2.5 px-4 py-3 rounded-xl border border-s-4 ${accent.borderS} bg-surface-container-lowest transition-all cursor-pointer ${
            isSelected
              ? "border-secondary ring-2 ring-secondary/30"
              : "border-outline-variant/70 hover:border-secondary/60"
          }`}
        >
          <div className="flex flex-wrap items-center gap-2.5 min-w-0 flex-1">
            <span
              className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase border ${
                isInOp
                  ? "bg-warning-container text-warning border-warning/30"
                  : "bg-secondary/12 text-secondary border-secondary/30"
              }`}
            >
              {isInOp ? l("In-Op Stop", "توقف أثناء القص") : l("Inter-Op Gap", "فاصل بين عمليتين")}
            </span>

            <span className="font-mono text-sm font-bold text-secondary" dir="ltr">
              {isInOp
                ? `#${item.operationId} · S${item.stopNo}`
                : `#${item.prevOperationId ?? "?"} → #${item.operationId}`}
            </span>

            <span
              className={`px-2 py-0.5 rounded-full text-[11px] font-semibold border ${
                item.isUnclassified
                  ? "bg-error/12 text-error border-error/30"
                  : "bg-surface-container text-on-surface border-outline-variant/60"
              }`}
            >
              {translateDowntimeCategory(item.category, locale)}
            </span>

            {item.reason && (
              <span className="text-xs text-outline truncate max-w-md">{item.reason}</span>
            )}
          </div>

          <div className="flex flex-wrap items-center justify-between lg:justify-end gap-3 shrink-0">
            <div className="flex items-center gap-3 font-mono text-xs" dir="ltr">
              {item.machineCode && (
                <span className="px-1.5 py-0.5 rounded bg-surface-container text-outline text-[10px]">
                  {item.machineCode}
                </span>
              )}
              <span className="text-[11px] text-outline hidden sm:inline">
                {item.stoppedAt} → {item.resumedAt}
              </span>
              <span className="font-bold text-on-surface min-w-[64px] text-end">
                {durationLabel}
              </span>
            </div>

            <span className="h-7 px-2.5 rounded-lg bg-surface-container border border-outline-variant text-[11px] font-semibold text-secondary flex items-center gap-1">
              <span className="material-symbols-outlined text-[14px]">
                {item.isUnclassified ? "label" : "visibility"}
              </span>
              {item.isUnclassified ? l("Classify", "تصنيف") : l("Inspect", "معاينة")}
            </span>
          </div>
        </article>
      );
    }

    return (
      <article
        key={item.key}
        role="button"
        tabIndex={0}
        onClick={() => openItem(item)}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            openItem(item);
          }
        }}
        className={`group flex flex-col justify-between rounded-xl border bg-surface-container-lowest overflow-hidden transition-all cursor-pointer ${
          isSelected
            ? "border-secondary ring-2 ring-secondary/35 shadow-md"
            : "border-outline-variant/70 hover:border-secondary/60 hover:shadow-md hover:-translate-y-0.5"
        }`}
      >
        <div className={`h-1 w-full ${accent.bg}`} />
        <div className="p-3.5 space-y-2.5 flex-1 flex flex-col justify-between">
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span
                className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase border ${
                  isInOp
                    ? "bg-warning-container text-warning border-warning/30"
                    : "bg-secondary/12 text-secondary border-secondary/30"
                }`}
              >
                {isInOp ? l("In-Op Stop", "أثناء القص") : l("Inter-Op Gap", "بين عمليتين")}
              </span>
              <span className="font-mono text-sm font-bold text-on-surface" dir="ltr">
                {durationLabel}
              </span>
            </div>

            <div className="flex items-center justify-between gap-2">
              <span className="font-mono text-sm font-bold text-secondary" dir="ltr">
                {isInOp
                  ? `OP #${item.operationId} · Stop #${item.stopNo}`
                  : `OP #${item.prevOperationId ?? "?"} → #${item.operationId}`}
              </span>
              {item.machineCode && (
                <span className="font-mono text-[10px] px-1.5 py-0.5 rounded bg-surface-container text-outline">
                  {item.machineCode}
                </span>
              )}
            </div>

            <div>
              <span
                className={`inline-block px-2 py-0.5 rounded-md text-xs font-bold border ${
                  item.isUnclassified
                    ? "bg-error/12 text-error border-error/30"
                    : "bg-surface-container text-on-surface border-outline-variant/60"
                }`}
              >
                {translateDowntimeCategory(item.category, locale)}
              </span>
              {item.reason && (
                <p className="mt-1 text-xs text-outline line-clamp-2">{item.reason}</p>
              )}
            </div>
          </div>

          <div className="pt-2 border-t border-outline-variant/40 flex items-center justify-between text-[10px] font-mono text-outline">
            <span dir="ltr" className="truncate">
              {item.stoppedAt} → {item.resumedAt}
            </span>
            {item.weekendExcludedH > 0 && (
              <span className="text-primary font-semibold shrink-0 ms-1">
                -{fmt(item.weekendExcludedH, 1)}h Fri
              </span>
            )}
          </div>
        </div>
      </article>
    );
  };

  const activeCategoryChoices =
    inspectedItem?.kind === "in_op" ? inOpStopCategories : downtimeCategories;

  return (
    <section className="space-y-4 pb-16">
      {/* Toolbar */}
      <div className="rounded-2xl bg-surface-container border border-outline-variant/70 p-4 space-y-3">
        <div className="flex flex-col xl:flex-row xl:items-center gap-3">
          <div className="relative flex-1 min-w-0">
            <span className="material-symbols-outlined absolute start-3 top-1/2 -translate-y-1/2 text-outline text-[18px]">
              search
            </span>
            <input
              ref={searchRef}
              type="text"
              value={filters.q}
              onChange={(e) => {
                setFilters((f) => ({ ...f, q: e.target.value }));
                setVisibleCount(INITIAL_CHUNK);
              }}
              placeholder={l(
                "Search OP #, cause, reason, wire, or machine... (Press /)",
                "بحث برقم العملية أو السبب أو السلك أو الماكينة... (اضغط /)"
              )}
              className="w-full h-10 ps-10 pe-9 rounded-xl bg-surface-container-lowest border border-outline-variant text-on-surface text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-secondary"
            />
            {filters.q && (
              <button
                type="button"
                onClick={() => setFilters((f) => ({ ...f, q: "" }))}
                className="absolute end-2.5 top-1/2 -translate-y-1/2 text-outline hover:text-on-surface cursor-pointer"
              >
                <span className="material-symbols-outlined text-[16px]">close</span>
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {/* Group By */}
            <div className="inline-flex items-center rounded-xl bg-surface-container-lowest border border-outline-variant p-1">
              {(
                [
                  { id: "none", label: l("Flat", "مباشر"), icon: "apps" },
                  { id: "category", label: l("By Cause", "بالسبب"), icon: "category" },
                  { id: "triage", label: l("Unclassified", "غير المصنفة"), icon: "label_important" },
                  { id: "machine", label: l("By Machine", "بالماكينة"), icon: "precision_manufacturing" },
                  { id: "month", label: l("By Month", "بالشهر"), icon: "calendar_month" },
                ] as const
              ).map((g) => (
                <button
                  key={g.id}
                  type="button"
                  onClick={() => setGroupBy(g.id)}
                  className={`h-8 px-2.5 rounded-lg text-xs font-semibold flex items-center gap-1 cursor-pointer ${
                    groupBy === g.id ? "bg-secondary text-on-secondary" : "text-outline hover:text-on-surface"
                  }`}
                >
                  <span className="material-symbols-outlined text-[15px]">{g.icon}</span>
                  <span>{g.label}</span>
                </button>
              ))}
            </div>

            {/* View Toggle */}
            <div className="inline-flex items-center rounded-xl bg-surface-container-lowest border border-outline-variant p-1">
              <button
                type="button"
                onClick={() => setViewMode("feed")}
                className={`h-8 px-2.5 rounded-lg text-xs font-semibold flex items-center gap-1 cursor-pointer ${
                  viewMode === "feed" ? "bg-secondary text-on-secondary" : "text-outline hover:text-on-surface"
                }`}
              >
                <span className="material-symbols-outlined text-[16px]">view_agenda</span>
                <span className="hidden sm:inline">{l("Feed", "مدمجة")}</span>
              </button>
              <button
                type="button"
                onClick={() => setViewMode("cards")}
                className={`h-8 px-2.5 rounded-lg text-xs font-semibold flex items-center gap-1 cursor-pointer ${
                  viewMode === "cards" ? "bg-secondary text-on-secondary" : "text-outline hover:text-on-surface"
                }`}
              >
                <span className="material-symbols-outlined text-[16px]">grid_view</span>
                <span className="hidden sm:inline">{l("Cards", "كروت")}</span>
              </button>
            </div>
          </div>
        </div>

        {/* Row 2: Quick Triage Pills + Category & Sort + Rapid Triage CTA */}
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() =>
                setFilters((f) => ({ ...f, kind: "ALL", unclassifiedOnly: false }))
              }
              className={`h-8 px-3 rounded-full text-xs font-semibold flex items-center gap-1.5 border cursor-pointer ${
                filters.kind === "ALL" && !filters.unclassifiedOnly
                  ? "bg-secondary text-on-secondary border-secondary"
                  : "bg-surface-container-lowest text-on-surface-variant border-outline-variant/70 hover:border-secondary"
              }`}
            >
              <span>{l("All Events", "كل التوقفات")}</span>
              <span className="font-mono text-[10px] px-1.5 rounded-full bg-surface-container text-outline">
                {counts.all}
              </span>
            </button>

            <button
              type="button"
              onClick={() =>
                setFilters((f) => ({ ...f, unclassifiedOnly: !f.unclassifiedOnly }))
              }
              className={`h-8 px-3 rounded-full text-xs font-semibold flex items-center gap-1.5 border cursor-pointer ${
                filters.unclassifiedOnly
                  ? "bg-error text-on-error border-error"
                  : "bg-surface-container-lowest text-error border-error/40 hover:bg-error/10"
              }`}
            >
              <span className="material-symbols-outlined text-[14px]">warning</span>
              <span>{l("Unclassified", "غير مصنّفة")}</span>
              <span className="font-mono text-[10px] px-1.5 rounded-full bg-black/15">
                {counts.unclassified}
              </span>
            </button>

            <button
              type="button"
              onClick={() =>
                setFilters((f) => ({ ...f, kind: f.kind === "in_op" ? "ALL" : "in_op" }))
              }
              className={`h-8 px-3 rounded-full text-xs font-semibold flex items-center gap-1.5 border cursor-pointer ${
                filters.kind === "in_op"
                  ? "bg-warning-container text-warning border-warning"
                  : "bg-surface-container-lowest text-on-surface-variant border-outline-variant/70 hover:border-warning"
              }`}
            >
              <span>{l("In-Op Stops", "أثناء القص")}</span>
              <span className="font-mono text-[10px] px-1.5 rounded-full bg-surface-container text-outline">
                {counts.inOp}
              </span>
            </button>

            <button
              type="button"
              onClick={() =>
                setFilters((f) => ({ ...f, kind: f.kind === "inter_op" ? "ALL" : "inter_op" }))
              }
              className={`h-8 px-3 rounded-full text-xs font-semibold flex items-center gap-1.5 border cursor-pointer ${
                filters.kind === "inter_op"
                  ? "bg-secondary/15 text-secondary border-secondary"
                  : "bg-surface-container-lowest text-on-surface-variant border-outline-variant/70 hover:border-secondary"
              }`}
            >
              <span>{l("Inter-Op Gaps", "بين العمليات")}</span>
              <span className="font-mono text-[10px] px-1.5 rounded-full bg-surface-container text-outline">
                {counts.interOp}
              </span>
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              value={filters.category}
              onChange={(e) => setFilters((f) => ({ ...f, category: e.target.value }))}
              className="h-8 px-2.5 rounded-lg bg-surface-container-lowest border border-outline-variant text-on-surface text-xs"
            >
              <option value="ALL">{l("All Causes", "كل الأسباب")}</option>
              {allCategoryNames.map((c) => (
                <option key={c} value={c}>
                  {translateDowntimeCategory(c, locale)}
                </option>
              ))}
            </select>

            <select
              value={filters.sort}
              onChange={(e) => setFilters((f) => ({ ...f, sort: e.target.value as DowntimeSort }))}
              className="h-8 px-2.5 rounded-lg bg-surface-container-lowest border border-outline-variant text-on-surface text-xs"
            >
              <option value="newest">{l("Sort: Newest First", "ترتيب: الأحدث أولاً")}</option>
              <option value="longest_desc">{l("Sort: Longest Duration", "ترتيب: الأطول مدة")}</option>
              <option value="unclassified_first">{l("Sort: Unclassified First", "ترتيب: غير المصنفة أولاً")}</option>
            </select>

            {canEdit && counts.unclassified > 0 && (
              <button
                type="button"
                onClick={startRapidTriage}
                className="h-8 px-3.5 rounded-lg bg-secondary text-on-secondary text-xs font-bold flex items-center gap-1.5 hover:opacity-90 cursor-pointer"
              >
                <span className="material-symbols-outlined text-[15px]">bolt</span>
                {l(
                  `Rapid Classify (${counts.unclassified})`,
                  `تصنيف سريع (${counts.unclassified})`
                )}
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Content */}
      {filtered.length === 0 ? (
        <div className="rounded-2xl bg-surface-container border border-outline-variant/60 py-14 text-center text-sm text-outline">
          {l("No downtime events match your filters.", "لا توجد توقفات مطابقة للبحث الحالي.")}
        </div>
      ) : groupBy === "none" ? (
        <div className="space-y-3">
          <div className="flex items-center justify-between text-xs text-outline px-1">
            <span>
              {l(
                "Click any stop to open the Rapid Classify Drawer (↑/↓ to step through consecutive stops)",
                "اضغط على أي توقف لفتح درج المعاينة والتصنيف السريع (استخدم ↑/↓ للتصنيف المتتالي)"
              )}
            </span>
            <span className="font-mono" dir="ltr">
              {visibleFlat.length} / {filtered.length}
            </span>
          </div>
          <div
            className={
              viewMode === "cards"
                ? "grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3.5"
                : "space-y-2"
            }
          >
            {visibleFlat.map(renderItem)}
          </div>
          {hasMoreFlat && (
            <div ref={loadMoreRef} className="pt-3 flex justify-center">
              <button
                type="button"
                onClick={() =>
                  setVisibleCount((c) => Math.min(filtered.length, c + INITIAL_CHUNK))
                }
                className="h-9 px-5 rounded-xl bg-surface-container border border-outline-variant hover:border-secondary text-xs font-semibold cursor-pointer"
              >
                {l(
                  `Load more (${filtered.length - visibleCount} remaining)`,
                  `عرض المزيد (${filtered.length - visibleCount} متبقي)`
                )}
              </button>
            </div>
          )}
        </div>
      ) : (
        <div className="space-y-4">
          {groups.map((grp) => {
            const collapsed = Boolean(collapsedGroups[grp.key]);
            return (
              <div
                key={grp.key}
                className="rounded-2xl bg-surface-container/60 border border-outline-variant/70 overflow-hidden"
              >
                <div className="px-4 py-3 bg-surface-container border-b border-outline-variant/50 flex flex-wrap items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      setCollapsedGroups((p) => ({ ...p, [grp.key]: !p[grp.key] }))
                    }
                    className="flex items-center gap-2 text-start cursor-pointer"
                  >
                    <span className="material-symbols-outlined text-[20px] text-secondary">
                      {collapsed ? "chevron_right" : "expand_more"}
                    </span>
                    <h3 className="text-sm font-bold text-on-surface">{grp.label}</h3>
                    <span className="px-2 py-0.5 rounded-full bg-secondary/15 text-secondary font-mono text-[11px] font-bold">
                      {grp.items.length}
                    </span>
                    {grp.unclassifiedCount > 0 && (
                      <span className="px-2 py-0.5 rounded-full bg-error/15 text-error font-mono text-[10px] font-bold">
                        {grp.unclassifiedCount} {l("unclassified", "غير مصنف")}
                      </span>
                    )}
                  </button>

                  <span className="font-mono text-xs text-outline" dir="ltr">
                    Σ <strong className="text-warning">{fmt(grp.totalHours, 2)} h</strong>
                  </span>
                </div>

                {!collapsed && (
                  <div className="p-3.5">
                    <div
                      className={
                        viewMode === "cards"
                          ? "grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3.5"
                          : "space-y-2"
                      }
                    >
                      {grp.items.map(renderItem)}
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Quick-Inspect & Rapid-Classify Slide-Over Drawer */}
      {inspectedItem && (
        <div className="fixed inset-0 z-50 flex justify-end" role="dialog" aria-modal="true">
          <div
            className="fixed inset-0 bg-black/45 backdrop-blur-[2px]"
            onClick={() => setInspectedKey(null)}
            aria-hidden="true"
          />
          <aside className="relative z-10 w-full max-w-lg bg-surface-container-lowest border-s border-outline-variant shadow-2xl flex flex-col h-full overflow-hidden">
            {/* Header */}
            <div className="px-5 py-4 border-b border-outline-variant bg-surface-container flex items-center justify-between gap-2 shrink-0">
              <div className="flex items-center gap-2 min-w-0">
                <span className="font-mono text-base font-bold text-secondary" dir="ltr">
                  {inspectedItem.kind === "in_op"
                    ? `OP #${inspectedItem.operationId} · S${inspectedItem.stopNo}`
                    : `OP #${inspectedItem.prevOperationId ?? "?"} → #${inspectedItem.operationId}`}
                </span>
                <span className="text-[11px] font-mono text-outline" dir="ltr">
                  {inspectedIndex + 1} / {filtered.length}
                </span>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  disabled={inspectedIndex <= 0}
                  onClick={() => openItem(filtered[inspectedIndex - 1])}
                  title={l("Previous stop (↑)", "التوقف السابق (↑)")}
                  className="size-8 rounded-lg bg-surface-container-lowest border border-outline-variant flex items-center justify-center disabled:opacity-35 cursor-pointer"
                >
                  <span className="material-symbols-outlined text-[18px]">keyboard_arrow_up</span>
                </button>
                <button
                  type="button"
                  disabled={inspectedIndex >= filtered.length - 1}
                  onClick={() => openItem(filtered[inspectedIndex + 1])}
                  title={l("Next stop (↓)", "التوقف التالي (↓)")}
                  className="size-8 rounded-lg bg-surface-container-lowest border border-outline-variant flex items-center justify-center disabled:opacity-35 cursor-pointer"
                >
                  <span className="material-symbols-outlined text-[18px]">keyboard_arrow_down</span>
                </button>
                <button
                  type="button"
                  onClick={() => setInspectedKey(null)}
                  title={l("Close (Esc)", "إغلاق (Esc)")}
                  className="size-8 rounded-lg bg-surface-container-lowest border border-outline-variant flex items-center justify-center cursor-pointer ms-1"
                >
                  <span className="material-symbols-outlined text-[18px]">close</span>
                </button>
              </div>
            </div>

            {/* Body */}
            <div className="flex-1 overflow-y-auto p-5 space-y-5">
              {/* Summary Metrics */}
              <div className="grid grid-cols-2 gap-2.5">
                <div className="rounded-xl bg-surface-container p-3 border border-outline-variant/60">
                  <div className="text-[10px] text-outline uppercase">{l("Duration", "المدة")}</div>
                  <div className="mt-1 font-mono text-lg font-bold text-warning" dir="ltr">
                    {inspectedItem.kind === "in_op"
                      ? `${fmt(inspectedItem.durationMin, 1)} min`
                      : `${fmt(inspectedItem.durationH, 2)} h`}
                  </div>
                  {inspectedItem.weekendExcludedH > 0 && (
                    <div className="text-[10px] font-mono text-outline">
                      {l("Fri off excluded:", "استبعاد الجمعة:")} {fmt(inspectedItem.weekendExcludedH, 1)}h
                    </div>
                  )}
                </div>
                <div className="rounded-xl bg-surface-container p-3 border border-outline-variant/60">
                  <div className="text-[10px] text-outline uppercase">{l("Current Cause", "التصنيف الحالي")}</div>
                  <div
                    className={`mt-1 text-sm font-bold ${
                      inspectedItem.isUnclassified ? "text-error" : "text-tertiary"
                    }`}
                  >
                    {translateDowntimeCategory(inspectedItem.category, locale)}
                  </div>
                  <div className="text-[10px] font-mono text-outline">
                    {inspectedItem.kind === "in_op"
                      ? l("In-Operation Stop", "توقف أثناء القص")
                      : l("Inter-Operation Gap", "فاصل بين عمليتين")}
                  </div>
                </div>
              </div>

              {/* Time & Context */}
              <div className="rounded-xl border border-outline-variant/60 divide-y divide-outline-variant/40 bg-surface-container/40 text-xs">
                <div className="px-3.5 py-2.5 flex justify-between gap-2">
                  <span className="text-outline">{l("Window", "الفترة")}</span>
                  <span className="font-mono text-on-surface" dir="ltr">
                    {inspectedItem.stoppedAt} → {inspectedItem.resumedAt}
                  </span>
                </div>
                {inspectedItem.feedPosMm !== null && (
                  <div className="px-3.5 py-2.5 flex justify-between gap-2">
                    <span className="text-outline">{l("Cut Depth", "عمق القص")}</span>
                    <span className="font-mono text-on-surface" dir="ltr">
                      {fmt(inspectedItem.feedPosMm, 1, "mm")}
                    </span>
                  </div>
                )}
                {inspectedItem.machineCode && (
                  <div className="px-3.5 py-2.5 flex justify-between gap-2">
                    <span className="text-outline">{l("Machine", "الماكينة")}</span>
                    <span className="font-mono text-on-surface" dir="ltr">
                      {inspectedItem.machineCode}
                    </span>
                  </div>
                )}
                {inspectedItem.wireSerial && (
                  <div className="px-3.5 py-2.5 flex justify-between gap-2">
                    <span className="text-outline">{l("Wire Serial", "رقم السلك")}</span>
                    <span className="font-mono text-secondary font-semibold" dir="ltr">
                      {inspectedItem.wireSerial}
                    </span>
                  </div>
                )}
              </div>

              {/* 1-Tap Rapid Classification Panel */}
              {canEdit && (
                <div className="rounded-xl border border-secondary/40 bg-surface-container p-4 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-on-surface flex items-center gap-1.5">
                      <span className="material-symbols-outlined text-[16px] text-secondary">
                        bolt
                      </span>
                      {l("1-Tap Classification", "تصنيف بضغطة واحدة")}
                    </span>
                    <label className="inline-flex items-center gap-1.5 text-[11px] text-outline cursor-pointer">
                      <input
                        type="checkbox"
                        checked={autoAdvance}
                        onChange={(e) => setAutoAdvance(e.target.checked)}
                        className="accent-secondary"
                      />
                      {l("Auto-next", "انتقال تلقائي للتالي")}
                    </label>
                  </div>

                  <input
                    type="text"
                    value={draftReason}
                    onChange={(e) => setDraftReason(e.target.value)}
                    placeholder={l(
                      "Optional note / root cause detail before tapping a category...",
                      "ملاحظة اختيارية للسبب قبل الضغط على الفئة..."
                    )}
                    className="w-full h-9 px-3 rounded-lg bg-surface-container-lowest border border-outline-variant text-xs text-on-surface"
                  />

                  <div className="flex flex-wrap gap-1.5">
                    {activeCategoryChoices.map((cat) => {
                      const isCurrent = inspectedItem.category === cat;
                      return (
                        <button
                          key={cat}
                          type="button"
                          disabled={isPending}
                          onClick={() => handleClassify(inspectedItem, cat)}
                          className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors cursor-pointer disabled:opacity-45 ${
                            isCurrent
                              ? "bg-secondary text-on-secondary border-secondary"
                              : "bg-surface-container-lowest text-on-surface border-outline-variant hover:border-secondary hover:bg-secondary/10"
                          }`}
                        >
                          {translateDowntimeCategory(cat, locale)}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>

            {/* Footer */}
            <div className="px-5 py-3.5 border-t border-outline-variant bg-surface-container flex items-center justify-between gap-2 shrink-0">
              <span className="text-[11px] text-outline font-mono">
                {l("Use ↑ / ↓ keys to step", "استخدم ↑ / ↓ للتنقل")}
              </span>
              <Link
                href={`/dashboard/operations/${inspectedItem.operationId}`}
                className="h-9 px-4 rounded-lg bg-secondary text-on-secondary text-xs font-semibold flex items-center gap-1.5"
              >
                <span>{l(`Open OP #${inspectedItem.operationId}`, `فتح العملية #${inspectedItem.operationId}`)}</span>
                <span className="material-symbols-outlined text-[16px] rtl:rotate-180">
                  arrow_forward
                </span>
              </Link>
            </div>
          </aside>
        </div>
      )}
    </section>
  );
}
