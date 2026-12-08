"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import type { OperationKpiRow } from "@/lib/kpi";
import { fmt, fmtInt } from "@/lib/kpi";
import {
  buildBenchmarkIndex,
  buildOperationsExportUrl,
  DEFAULT_EXPLORER_FILTERS,
  filterAndSortOperations,
  groupExplorerOperations,
  summarizeExplorerOperations,
  type ExplorerFilters,
  type ExplorerGroupBy,
  type ExplorerSort,
  type ExplorerViewMode,
} from "@/lib/operations-explorer";
import { useLocale } from "@/app/components/LocaleProvider";
import { createL } from "@/lib/i18n";
import { OperationCard, OperationFeedRow } from "./OperationCard";
import { OperationInspectDrawer } from "./OperationInspectDrawer";
import { OperationCompareModal } from "./OperationCompareModal";

interface OperationsExplorerProps {
  operations: OperationKpiRow[];
  stoneOptions: string[];
  wireOptions: string[];
  operatorShiftMap: Record<number, string[]>;
  initialFilters: Partial<ExplorerFilters>;
}

const INITIAL_VISIBLE_CHUNK = 48;
const MAX_COMPARE = 4;

export function OperationsExplorer({
  operations,
  stoneOptions,
  wireOptions,
  operatorShiftMap,
  initialFilters,
}: OperationsExplorerProps) {
  const { locale } = useLocale();
  const l = createL(locale);

  const [filters, setFilters] = useState<ExplorerFilters>({
    ...DEFAULT_EXPLORER_FILTERS,
    ...initialFilters,
  });
  const [viewMode, setViewMode] = useState<ExplorerViewMode>("cards");
  const [groupBy, setGroupBy] = useState<ExplorerGroupBy>("none");
  const [visibleCount, setVisibleCount] = useState(INITIAL_VISIBLE_CHUNK);
  const [collapsedGroups, setCollapsedGroups] = useState<Record<string, boolean>>({});
  const [inspectedOpId, setInspectedOpId] = useState<number | null>(null);
  const [compareIds, setCompareIds] = useState<number[]>([]);
  const [compareModalOpen, setCompareModalOpen] = useState(false);

  const searchInputRef = useRef<HTMLInputElement>(null);
  const loadMoreRef = useRef<HTMLDivElement>(null);

  // Press "/" to focus instant search
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== "/") return;
      const target = e.target as HTMLElement | null;
      const tag = target?.tagName?.toLowerCase();
      if (tag === "input" || tag === "textarea" || tag === "select" || target?.isContentEditable) {
        return;
      }
      e.preventDefault();
      searchInputRef.current?.focus();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  // Precompute global stone & wire benchmark averages once
  const benchmarkIndex = useMemo(() => buildBenchmarkIndex(operations), [operations]);

  // Base counts for status quick pills (computed without status/issuesOnly filters so counts stay helpful)
  const baseSummaryForPills = useMemo(() => {
    const withoutStatus = filterAndSortOperations(
      operations,
      { ...filters, status: "all", issuesOnly: false },
      operatorShiftMap
    );
    return summarizeExplorerOperations(withoutStatus);
  }, [operations, filters, operatorShiftMap]);

  // Filtered & sorted operations
  const filteredOps = useMemo(
    () => filterAndSortOperations(operations, filters, operatorShiftMap),
    [operations, filters, operatorShiftMap]
  );

  const summary = useMemo(
    () => summarizeExplorerOperations(filteredOps),
    [filteredOps]
  );

  // Reset visible chunk when filters or grouping change
  const updateFilters = (patch: Partial<ExplorerFilters>) => {
    setFilters((prev) => ({ ...prev, ...patch }));
    setVisibleCount(INITIAL_VISIBLE_CHUNK);
  };

  const resetFilters = () => {
    setFilters(DEFAULT_EXPLORER_FILTERS);
    setVisibleCount(INITIAL_VISIBLE_CHUNK);
  };

  const hasActiveFilters =
    filters.q.trim() !== "" ||
    filters.stone !== "all" ||
    filters.wire !== "all" ||
    filters.operator !== "all" ||
    filters.status !== "all" ||
    filters.groove !== "all" ||
    filters.range !== "all" ||
    filters.machine !== "all" ||
    filters.issuesOnly;

  // Flat progressive slice when not grouped
  const visibleFlatOps = useMemo(
    () => (groupBy === "none" ? filteredOps.slice(0, visibleCount) : filteredOps),
    [filteredOps, groupBy, visibleCount]
  );
  const hasMoreFlat = groupBy === "none" && visibleCount < filteredOps.length;

  // Auto-load next chunk on scroll when in flat mode
  useEffect(() => {
    if (!hasMoreFlat) return;
    const node = loadMoreRef.current;
    if (!node || typeof IntersectionObserver === "undefined") return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) {
          setVisibleCount((c) => Math.min(filteredOps.length, c + INITIAL_VISIBLE_CHUNK));
        }
      },
      { rootMargin: "320px" }
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, [hasMoreFlat, filteredOps.length]);

  // Grouped operations
  const groups = useMemo(
    () =>
      groupBy === "none"
        ? []
        : groupExplorerOperations(
            filteredOps,
            groupBy,
            l("Unspecified", "غير محدد")
          ),
    [filteredOps, groupBy, l]
  );

  // Quick-inspect drawer state
  const inspectedIndex = useMemo(
    () =>
      inspectedOpId === null
        ? -1
        : filteredOps.findIndex((op) => op.operation_id === inspectedOpId),
    [filteredOps, inspectedOpId]
  );
  const inspectedOp = inspectedIndex >= 0 ? filteredOps[inspectedIndex] : null;
  const inspectedBenchmark = useMemo(
    () => (inspectedOp ? benchmarkIndex.getBenchmark(inspectedOp) : null),
    [inspectedOp, benchmarkIndex]
  );

  // Compare state
  const compareOps = useMemo(() => {
    const byId = new Map<number, OperationKpiRow>();
    for (const op of operations) {
      if (op.operation_id !== null && op.operation_id !== undefined) {
        byId.set(op.operation_id, op);
      }
    }
    return compareIds
      .map((id) => byId.get(id))
      .filter((op): op is OperationKpiRow => Boolean(op));
  }, [operations, compareIds]);

  const toggleCompare = (opId: number) => {
    setCompareIds((prev) => {
      if (prev.includes(opId)) return prev.filter((id) => id !== opId);
      if (prev.length >= MAX_COMPARE) return prev;
      return [...prev, opId];
    });
  };

  const compareGroup = (opsInGroup: OperationKpiRow[]) => {
    const ids = opsInGroup
      .map((o) => o.operation_id)
      .filter((id): id is number => typeof id === "number")
      .slice(0, MAX_COMPARE);
    if (ids.length === 0) return;
    setCompareIds(ids);
    if (ids.length >= 2) {
      setCompareModalOpen(true);
    }
  };

  const exportUrl = useMemo(() => buildOperationsExportUrl(filters), [filters]);

  const toggleGroupCollapse = (key: string) => {
    setCollapsedGroups((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const renderOperationItem = (op: OperationKpiRow) => {
    const opId = op.operation_id ?? 0;
    const isComparing = compareIds.includes(opId);
    const props = {
      operation: op,
      benchmark: benchmarkIndex.getBenchmark(op),
      locale,
      isSelected: inspectedOpId === opId,
      isComparing,
      compareDisabled: compareIds.length >= MAX_COMPARE,
      onInspect: (id: number) => setInspectedOpId(id),
      onToggleCompare: toggleCompare,
      onFilterStone: (stone: string) => updateFilters({ stone }),
      onFilterWire: (wire: string) => updateFilters({ wire }),
    };

    return viewMode === "cards" ? (
      <OperationCard key={opId} {...props} />
    ) : (
      <OperationFeedRow key={opId} {...props} />
    );
  };

  return (
    <div className="space-y-space-md pb-20">
      {/* Live KPI Summary Strip */}
      <section
        aria-label={l("Live filtered summary", "ملخص حي للعمليات المصفّاة")}
        className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-space-sm"
      >
        <div className="rounded-xl bg-surface-container border border-outline-variant/60 p-3.5">
          <div className="text-[11px] text-outline font-medium">
            {l("Matching Operations", "العمليات المطابقة")}
          </div>
          <div className="mt-1 flex items-baseline justify-between gap-2">
            <span className="font-mono text-xl font-bold text-on-surface tabular-nums" dir="ltr">
              {fmtInt(summary.count)}
            </span>
            <span className="text-[11px] font-mono text-outline" dir="ltr">
              {l("of", "من")} {fmtInt(operations.length)}
            </span>
          </div>
        </div>

        <div className="rounded-xl bg-surface-container border border-outline-variant/60 p-3.5">
          <div className="text-[11px] text-outline font-medium">
            {l("Total Sawn Area", "إجمالي المساحة")}
          </div>
          <div className="mt-1 font-mono text-xl font-bold text-secondary tabular-nums" dir="ltr">
            {fmt(summary.totalAreaM2, 1)} <span className="text-xs font-normal text-outline">m²</span>
          </div>
        </div>

        <div className="rounded-xl bg-surface-container border border-outline-variant/60 p-3.5">
          <div className="text-[11px] text-outline font-medium">
            {l("Weighted Cut Rate", "متوسط معدل النشر")}
          </div>
          <div className="mt-1 font-mono text-xl font-bold text-tertiary tabular-nums" dir="ltr">
            {fmt(summary.weightedRateM2H, 2)} <span className="text-xs font-normal text-outline">m²/h</span>
          </div>
        </div>

        <div className="rounded-xl bg-surface-container border border-outline-variant/60 p-3.5">
          <div className="text-[11px] text-outline font-medium">
            {l("Avg Wire Consumption", "متوسط استهلاك السلك")}
          </div>
          <div className="mt-1 font-mono text-xl font-bold text-on-surface tabular-nums" dir="ltr">
            {fmt(summary.weightedWirePerM2, 2)} <span className="text-xs font-normal text-outline">m/m²</span>
          </div>
        </div>

        <div className="rounded-xl bg-surface-container border border-outline-variant/60 p-3.5 col-span-2 sm:col-span-1">
          <div className="text-[11px] text-outline font-medium">
            {l("Total Cut Hours", "إجمالي الساعات")}
          </div>
          <div className="mt-1 flex items-baseline justify-between gap-2">
            <span className="font-mono text-xl font-bold text-on-surface tabular-nums" dir="ltr">
              {fmt(summary.totalHours, 1)} <span className="text-xs font-normal text-outline">h</span>
            </span>
            <span className="text-[11px] font-mono text-outline" dir="ltr">
              {fmtInt(summary.totalSlabs)} {l("slabs", "لوح")}
            </span>
          </div>
        </div>
      </section>

      {/* Command & Filter Workspace Bar */}
      <section
        aria-label={l("Explore and filter operations", "تصفية وتنظيم العمليات")}
        className="rounded-2xl bg-surface-container border border-outline-variant/70 p-4 space-y-3.5"
      >
        {/* Row 1: Instant Search + View Mode + Group By + Export */}
        <div className="flex flex-col xl:flex-row xl:items-center gap-3">
          {/* Instant Search */}
          <div className="relative flex-1 min-w-0">
            <span
              className="material-symbols-outlined absolute start-3 top-1/2 -translate-y-1/2 text-outline text-[18px]"
              aria-hidden="true"
            >
              search
            </span>
            <input
              ref={searchInputRef}
              type="text"
              value={filters.q}
              onChange={(e) => updateFilters({ q: e.target.value })}
              placeholder={l(
                "Instant search: #108, stone, block, wire, operator... (Press /)",
                "بحث فوري: #108، حجر، كتلة، سلك، مشغل... (اضغط /)"
              )}
              aria-label={l("Search operations", "بحث في العمليات")}
              className="w-full h-10 ps-10 pe-9 rounded-xl bg-surface-container-lowest border border-outline-variant text-on-surface text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-secondary"
            />
            {filters.q && (
              <button
                type="button"
                onClick={() => updateFilters({ q: "" })}
                aria-label={l("Clear search", "مسح البحث")}
                className="absolute end-2.5 top-1/2 -translate-y-1/2 text-outline hover:text-on-surface cursor-pointer"
              >
                <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                  close
                </span>
              </button>
            )}
          </div>

          {/* Group By Segmented Control */}
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <div
              className="inline-flex items-center rounded-xl bg-surface-container-lowest border border-outline-variant p-1"
              role="group"
              aria-label={l("Group operations by", "تجميع العمليات حسب")}
            >
              {(
                [
                  { id: "none", label: l("Flat", "مباشر"), icon: "apps" },
                  { id: "stone", label: l("By Stone", "بالحجر"), icon: "layers" },
                  { id: "wire", label: l("By Wire", "بالسلك"), icon: "cable" },
                  { id: "month", label: l("By Month", "بالشهر"), icon: "calendar_month" },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setGroupBy(opt.id)}
                  className={`h-8 px-2.5 rounded-lg text-xs font-semibold flex items-center gap-1 transition-colors cursor-pointer ${
                    groupBy === opt.id
                      ? "bg-secondary text-on-secondary shadow-xs"
                      : "text-outline hover:text-on-surface"
                  }`}
                >
                  <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                    {opt.icon}
                  </span>
                  <span>{opt.label}</span>
                </button>
              ))}
            </div>

            {/* View Mode Toggle */}
            <div
              className="inline-flex items-center rounded-xl bg-surface-container-lowest border border-outline-variant p-1"
              role="group"
              aria-label={l("Display layout", "شكل العرض")}
            >
              <button
                type="button"
                onClick={() => setViewMode("cards")}
                title={l("Smart Cards Grid", "عرض الكروت الذكية")}
                className={`h-8 px-2.5 rounded-lg text-xs font-semibold flex items-center gap-1 transition-colors cursor-pointer ${
                  viewMode === "cards"
                    ? "bg-secondary text-on-secondary"
                    : "text-outline hover:text-on-surface"
                }`}
              >
                <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                  grid_view
                </span>
                <span className="hidden sm:inline">{l("Cards", "كروت")}</span>
              </button>
              <button
                type="button"
                onClick={() => setViewMode("feed")}
                title={l("Compact Feed", "قائمة مدمجة")}
                className={`h-8 px-2.5 rounded-lg text-xs font-semibold flex items-center gap-1 transition-colors cursor-pointer ${
                  viewMode === "feed"
                    ? "bg-secondary text-on-secondary"
                    : "text-outline hover:text-on-surface"
                }`}
              >
                <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                  view_agenda
                </span>
                <span className="hidden sm:inline">{l("Feed", "مدمجة")}</span>
              </button>
            </div>

            <a
              href={exportUrl}
              className="h-10 px-3 rounded-xl bg-surface-container-lowest hover:bg-surface-container-high text-on-surface text-xs font-medium flex items-center gap-1.5 border border-outline-variant transition-colors"
            >
              <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                download
              </span>
              <span className="hidden md:inline">{l("Export CSV", "تصدير CSV")}</span>
            </a>
          </div>
        </div>

        {/* Row 2: Status Quick Pills + Time Range Pills */}
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                { id: "all", label: l("All", "الكل"), count: baseSummaryForPills.count },
                { id: "running", label: l("Running", "جارية"), count: baseSummaryForPills.runningCount },
                { id: "completed", label: l("Completed", "مكتملة"), count: baseSummaryForPills.completedCount },
                { id: "aborted", label: l("Aborted", "متوقفة"), count: baseSummaryForPills.abortedCount },
              ] as const
            ).map((pill) => {
              const active = !filters.issuesOnly && filters.status === pill.id;
              return (
                <button
                  key={pill.id}
                  type="button"
                  onClick={() => updateFilters({ status: pill.id, issuesOnly: false })}
                  className={`h-8 px-3 rounded-full text-xs font-semibold flex items-center gap-1.5 border transition-colors cursor-pointer ${
                    active
                      ? "bg-secondary text-on-secondary border-secondary"
                      : "bg-surface-container-lowest text-on-surface-variant border-outline-variant/70 hover:border-secondary"
                  }`}
                >
                  <span>{pill.label}</span>
                  <span
                    className={`font-mono text-[10px] px-1.5 py-0.2 rounded-full ${
                      active ? "bg-black/15 text-on-secondary" : "bg-surface-container text-outline"
                    }`}
                  >
                    {pill.count}
                  </span>
                </button>
              );
            })}

            <button
              type="button"
              onClick={() =>
                updateFilters({
                  issuesOnly: !filters.issuesOnly,
                  status: "all",
                })
              }
              className={`h-8 px-3 rounded-full text-xs font-semibold flex items-center gap-1.5 border transition-colors cursor-pointer ${
                filters.issuesOnly
                  ? "bg-warning-container text-warning border-warning"
                  : "bg-surface-container-lowest text-outline border-outline-variant/70 hover:border-warning hover:text-warning"
              }`}
            >
              <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
                warning
              </span>
              <span>{l("Open Checks", "فحوصات مفتوحة")}</span>
              <span className="font-mono text-[10px] px-1.5 rounded-full bg-surface-container">
                {baseSummaryForPills.openIssuesCount}
              </span>
            </button>
          </div>

          {/* Time Range Quick Pills */}
          <div className="flex items-center gap-1 flex-wrap">
            {(
              [
                { id: "all", label: l("All Time", "كل الفترات") },
                { id: "7d", label: l("7D", "7 أيام") },
                { id: "30d", label: l("30D", "30 يوم") },
                { id: "90d", label: l("90D", "90 يوم") },
                { id: "365d", label: l("1Y", "سنة") },
              ] as const
            ).map((r) => (
              <button
                key={r.id}
                type="button"
                onClick={() => updateFilters({ range: r.id })}
                className={`h-7 px-2.5 rounded-lg text-[11px] font-semibold border transition-colors cursor-pointer ${
                  filters.range === r.id
                    ? "bg-secondary/15 text-secondary border-secondary/50"
                    : "bg-surface-container-lowest text-outline border-outline-variant/60 hover:text-on-surface"
                }`}
              >
                {r.label}
              </button>
            ))}
          </div>
        </div>

        {/* Row 3: Stone, Wire, Groove, Sort Dropdowns + Reset */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5 pt-1 border-t border-outline-variant/40">
          <select
            aria-label={l("Filter by stone", "تصفية بنوع الحجر")}
            value={filters.stone}
            onChange={(e) => updateFilters({ stone: e.target.value })}
            className="h-9 px-2.5 rounded-lg bg-surface-container-lowest border border-outline-variant text-on-surface text-xs"
          >
            <option value="all">{l(`All Stones (${stoneOptions.length})`, `جميع الأحجار (${stoneOptions.length})`)}</option>
            {stoneOptions.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>

          <select
            aria-label={l("Filter by wire", "تصفية برقم السلك")}
            value={filters.wire}
            onChange={(e) => updateFilters({ wire: e.target.value })}
            className="h-9 px-2.5 rounded-lg bg-surface-container-lowest border border-outline-variant text-on-surface text-xs font-mono"
          >
            <option value="all">{l(`All Wires (${wireOptions.length})`, `جميع الأسلاك (${wireOptions.length})`)}</option>
            {wireOptions.map((w) => (
              <option key={w} value={w}>
                {w}
              </option>
            ))}
          </select>

          <select
            aria-label={l("Filter by groove set", "تصفية بمجموعة المجاري")}
            value={filters.groove}
            onChange={(e) => updateFilters({ groove: e.target.value })}
            className="h-9 px-2.5 rounded-lg bg-surface-container-lowest border border-outline-variant text-on-surface text-xs"
          >
            <option value="all">{l("All Groove Sets (1–24)", "جميع مجموعات المجاري (1–24)")}</option>
            {Array.from({ length: 24 }, (_, i) => i + 1).map((g) => (
              <option key={g} value={String(g)}>
                {l(`Groove Set #${g}`, `مجموعة مجاري #${g}`)}
              </option>
            ))}
          </select>

          <select
            aria-label={l("Sort operations", "ترتيب العمليات")}
            value={filters.sort}
            onChange={(e) => updateFilters({ sort: e.target.value as ExplorerSort })}
            className="h-9 px-2.5 rounded-lg bg-surface-container-lowest border border-outline-variant text-on-surface text-xs"
          >
            <option value="id_desc">{l("Sort: Newest Op #", "ترتيب: الأحدث أولاً")}</option>
            <option value="started_asc">{l("Sort: Oldest Date", "ترتيب: الأقدم أولاً")}</option>
            <option value="rate_desc">{l("Sort: Fastest Rate (m²/h)", "ترتيب: الأسرع (m²/h)")}</option>
            <option value="wire_eff_asc">{l("Sort: Most Economical Wire (m/m²)", "ترتيب: الأوفر في السلك (m/m²)")}</option>
            <option value="area_desc">{l("Sort: Largest Area (m²)", "ترتيب: الأعلى مساحة (m²)")}</option>
            <option value="hours_desc">{l("Sort: Longest Duration (h)", "ترتيب: الأطول مدة (h)")}</option>
          </select>

          <button
            type="button"
            onClick={resetFilters}
            disabled={!hasActiveFilters}
            className="h-9 px-3 rounded-lg bg-surface-container-lowest border border-outline-variant text-xs font-semibold text-outline hover:text-on-surface hover:border-secondary disabled:opacity-40 disabled:cursor-not-allowed flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
              restart_alt
            </span>
            {l("Reset Filters", "مسح التصفية")}
          </button>
        </div>

        {/* Active Filter Context Hint (Operator / Machine deep links) */}
        {(filters.operator !== "all" || filters.machine !== "all") && (
          <div className="flex flex-wrap items-center gap-2 pt-1 text-xs">
            {filters.operator !== "all" && (
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-secondary/15 text-secondary font-semibold">
                {l("Operator:", "المشغل:")} {filters.operator}
                <button
                  type="button"
                  onClick={() => updateFilters({ operator: "all" })}
                  className="hover:text-on-surface cursor-pointer"
                >
                  ×
                </button>
              </span>
            )}
            {filters.machine !== "all" && (
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-secondary/15 text-secondary font-semibold">
                {l("Machine:", "الماكينة:")} {filters.machine}
                <button
                  type="button"
                  onClick={() => updateFilters({ machine: "all" })}
                  className="hover:text-on-surface cursor-pointer"
                >
                  ×
                </button>
              </span>
            )}
          </div>
        )}
      </section>

      {/* Main Content Area: Empty State, Flat Stream, or Grouped Sections */}
      {filteredOps.length === 0 ? (
        <div className="rounded-2xl bg-surface-container border border-outline-variant/60 py-16 px-6 text-center space-y-3">
          <span className="material-symbols-outlined text-[40px] text-outline" aria-hidden="true">
            search_off
          </span>
          <h3 className="text-base font-bold text-on-surface">
            {l("No matching operations found", "لا توجد عمليات مطابقة للبحث الحالي")}
          </h3>
          <p className="text-xs text-outline max-w-md mx-auto">
            {l(
              "Try clearing one of the active filters or switching the time range to All Time.",
              "جرّب مسح أحد الفلاتر النشطة أو تغيير الفترة الزمنية إلى كل الفترات."
            )}
          </p>
          {hasActiveFilters && (
            <button
              type="button"
              onClick={resetFilters}
              className="h-9 px-4 rounded-lg bg-secondary text-on-secondary text-xs font-semibold cursor-pointer"
            >
              {l("Reset All Filters", "إعادة تعيين كل الفلاتر")}
            </button>
          )}
        </div>
      ) : groupBy === "none" ? (
        <div className="space-y-4">
          <div className="flex items-center justify-between text-xs text-outline px-1">
            <span>
              {l(
                "Click any operation for instant inspection (use ↑ / ↓ keys to step through)",
                "اضغط على أي عملية للمعاينة السريعة (استخدم أسهم ↑ / ↓ للتنقل بينها بدون إغلاق)"
              )}
            </span>
            <span className="font-mono" dir="ltr">
              {visibleFlatOps.length} / {filteredOps.length}
            </span>
          </div>

          <div
            className={
              viewMode === "cards"
                ? "grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3.5"
                : "space-y-2.5"
            }
          >
            {visibleFlatOps.map(renderOperationItem)}
          </div>

          {hasMoreFlat && (
            <div ref={loadMoreRef} className="pt-4 flex justify-center">
              <button
                type="button"
                onClick={() =>
                  setVisibleCount((c) => Math.min(filteredOps.length, c + INITIAL_VISIBLE_CHUNK))
                }
                className="h-9 px-5 rounded-xl bg-surface-container border border-outline-variant hover:border-secondary text-xs font-semibold text-on-surface flex items-center gap-2 cursor-pointer"
              >
                <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                  expand_more
                </span>
                {l(
                  `Load more (${filteredOps.length - visibleCount} remaining)`,
                  `عرض المزيد (${filteredOps.length - visibleCount} عملية متبقية)`
                )}
              </button>
            </div>
          )}
        </div>
      ) : (
        <div className="space-y-4">
          {groups.map((group) => {
            const isCollapsed = Boolean(collapsedGroups[group.key]);
            return (
              <section
                key={group.key}
                className="rounded-2xl bg-surface-container/60 border border-outline-variant/70 overflow-hidden"
              >
                {/* Collapsible Group Header with Live Group KPIs */}
                <div className="px-4 py-3 bg-surface-container border-b border-outline-variant/50 flex flex-wrap items-center justify-between gap-3">
                  <button
                    type="button"
                    onClick={() => toggleGroupCollapse(group.key)}
                    className="flex items-center gap-2.5 text-start cursor-pointer min-w-0"
                  >
                    <span className="material-symbols-outlined text-[20px] text-secondary" aria-hidden="true">
                      {isCollapsed ? "chevron_right" : "expand_more"}
                    </span>
                    <h3 className="text-sm font-bold text-on-surface truncate">
                      {group.label}
                    </h3>
                    <span className="px-2 py-0.5 rounded-full bg-secondary/15 text-secondary font-mono text-[11px] font-bold">
                      {group.operations.length}
                    </span>
                  </button>

                  <div className="flex flex-wrap items-center gap-4 text-xs">
                    <div className="flex items-center gap-3 font-mono text-[11px] text-outline" dir="ltr">
                      <span>
                        Σ <strong className="text-secondary">{fmt(group.summary.totalAreaM2, 1)} m²</strong>
                      </span>
                      <span>
                        avg <strong className="text-tertiary">{fmt(group.summary.weightedRateM2H, 2)} m²/h</strong>
                      </span>
                      <span className="hidden sm:inline">
                        wire <strong className="text-on-surface">{fmt(group.summary.weightedWirePerM2, 2)} m/m²</strong>
                      </span>
                    </div>

                    {group.operations.length >= 2 && (
                      <button
                        type="button"
                        onClick={() => compareGroup(group.operations)}
                        className="h-7 px-2.5 rounded-lg bg-surface-container-lowest border border-outline-variant hover:border-secondary text-[11px] font-semibold text-secondary flex items-center gap-1 transition-colors cursor-pointer"
                      >
                        <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
                          compare_arrows
                        </span>
                        {l(
                          `Compare (${Math.min(group.operations.length, MAX_COMPARE)})`,
                          `قارن (${Math.min(group.operations.length, MAX_COMPARE)})`
                        )}
                      </button>
                    )}
                  </div>
                </div>

                {!isCollapsed && (
                  <div className="p-3.5">
                    <div
                      className={
                        viewMode === "cards"
                          ? "grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3.5"
                          : "space-y-2.5"
                      }
                    >
                      {group.operations.map(renderOperationItem)}
                    </div>
                  </div>
                )}
              </section>
            );
          })}
        </div>
      )}

      {/* Floating Compare Dock */}
      {compareOps.length > 0 && (
        <div className="fixed bottom-4 inset-x-4 z-40 flex justify-center pointer-events-none">
          <div className="pointer-events-auto max-w-3xl w-full rounded-2xl bg-surface-container-lowest border-2 border-secondary shadow-2xl px-4 py-3 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2 min-w-0">
              <span className="text-xs font-bold text-on-surface flex items-center gap-1.5">
                <span className="material-symbols-outlined text-[18px] text-secondary" aria-hidden="true">
                  compare_arrows
                </span>
                {l(`Compare (${compareOps.length}/${MAX_COMPARE})`, `المقارنة (${compareOps.length}/${MAX_COMPARE})`)}
              </span>
              {compareOps.map((op) => {
                const id = op.operation_id ?? 0;
                return (
                  <span
                    key={id}
                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-secondary/15 text-secondary font-mono text-xs font-semibold"
                    dir="ltr"
                  >
                    #{id}
                    <button
                      type="button"
                      onClick={() => toggleCompare(id)}
                      aria-label={l(`Remove #${id}`, `إزالة #${id}`)}
                      className="hover:text-error cursor-pointer"
                    >
                      ×
                    </button>
                  </span>
                );
              })}
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setCompareIds([])}
                className="h-8 px-3 rounded-lg border border-outline-variant text-xs text-outline hover:text-error cursor-pointer"
              >
                {l("Clear", "مسح")}
              </button>
              <button
                type="button"
                onClick={() => setCompareModalOpen(true)}
                disabled={compareOps.length < 2}
                className="h-8 px-4 rounded-lg bg-secondary text-on-secondary text-xs font-bold hover:opacity-90 disabled:opacity-45 disabled:cursor-not-allowed cursor-pointer"
              >
                {compareOps.length < 2
                  ? l("Select 1 more", "اختر عملية أخرى")
                  : l("Compare Side-by-Side", "مقارنة جنباً إلى جنب")}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Quick-Inspect Slide-Over Drawer */}
      <OperationInspectDrawer
        operation={inspectedOp}
        benchmark={inspectedBenchmark}
        locale={locale}
        currentIndex={inspectedIndex}
        totalCount={filteredOps.length}
        hasPrev={inspectedIndex > 0}
        hasNext={inspectedIndex >= 0 && inspectedIndex < filteredOps.length - 1}
        isComparing={inspectedOpId !== null && compareIds.includes(inspectedOpId)}
        compareDisabled={compareIds.length >= MAX_COMPARE}
        onClose={() => setInspectedOpId(null)}
        onPrev={() => {
          if (inspectedIndex > 0) {
            setInspectedOpId(filteredOps[inspectedIndex - 1]?.operation_id ?? null);
          }
        }}
        onNext={() => {
          if (inspectedIndex >= 0 && inspectedIndex < filteredOps.length - 1) {
            setInspectedOpId(filteredOps[inspectedIndex + 1]?.operation_id ?? null);
          }
        }}
        onToggleCompare={toggleCompare}
        onFilterStone={(stone) => updateFilters({ stone })}
        onFilterWire={(wire) => updateFilters({ wire })}
      />

      {/* Side-by-Side Comparison Modal */}
      <OperationCompareModal
        operations={compareOps}
        open={compareModalOpen}
        locale={locale}
        onClose={() => setCompareModalOpen(false)}
        onRemove={(opId) => {
          setCompareIds((prev) => {
            const next = prev.filter((id) => id !== opId);
            if (next.length === 0) setCompareModalOpen(false);
            return next;
          });
        }}
        onClearAll={() => setCompareIds([])}
      />
    </div>
  );
}
