"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { fmt, fmtDate, fmtInt } from "@/lib/kpi";
import {
  computeStoneComparisonHighlights,
  DEFAULT_STONE_FILTERS,
  filterAndSortStones,
  getHardnessTier,
  groupStones,
  type HardnessTier,
  type StoneExplorerItem,
  type StoneFilters,
  type StoneGroupBy,
  type StoneSort,
  type StoneViewMode,
} from "@/lib/stones-explorer";
import { useLocale } from "@/app/components/LocaleProvider";
import { createL } from "@/lib/i18n";
import { StoneRowActions, type RawStoneRecord } from "../StonesManagerPanel";

interface StonesExplorerProps {
  items: StoneExplorerItem[];
  rawStoneMap: Record<number, RawStoneRecord>;
  canManage: boolean;
  fleetMeanRate: number | null;
  fleetMeanWirePerM2: number | null;
}

const MAX_COMPARE = 4;

export function StonesExplorer({
  items,
  rawStoneMap,
  canManage,
  fleetMeanRate,
  fleetMeanWirePerM2,
}: StonesExplorerProps) {
  const { locale } = useLocale();
  const l = createL(locale);

  const [filters, setFilters] = useState<StoneFilters>(DEFAULT_STONE_FILTERS);
  const [viewMode, setViewMode] = useState<StoneViewMode>("cards");
  const [groupBy, setGroupBy] = useState<StoneGroupBy>("none");
  const [collapsedGroups, setCollapsedGroups] = useState<Record<string, boolean>>({});
  const [inspectedId, setInspectedId] = useState<number | null>(null);
  const [compareIds, setCompareIds] = useState<number[]>([]);
  const [compareOpen, setCompareOpen] = useState(false);

  const searchRef = useRef<HTMLInputElement>(null);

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

  const tierCounts = useMemo(() => {
    const base = filterAndSortStones(items, { ...filters, hardnessTier: "ALL" });
    return {
      all: base.length,
      hard: base.filter((s) => getHardnessTier(s.hardness) === "hard").length,
      medium: base.filter((s) => getHardnessTier(s.hardness) === "medium").length,
      soft: base.filter((s) => getHardnessTier(s.hardness) === "soft").length,
      unrated: base.filter((s) => getHardnessTier(s.hardness) === "unrated").length,
    };
  }, [items, filters]);

  const filtered = useMemo(() => filterAndSortStones(items, filters), [items, filters]);

  const groups = useMemo(
    () =>
      groupStones(filtered, groupBy, {
        hard: l("Hard Stones (Mohs ≥ 8)", "أحجار عالية الصلابة (≥ 8)"),
        medium: l("Medium Hardness (Mohs 6–7)", "أحجار متوسطة الصلابة (6–7)"),
        soft: l("Soft / Standard Marble (Mohs ≤ 5)", "رخام قياسي / متوسط النعومة (≤ 5)"),
        unrated: l("Unrated Hardness", "صلابة غير محددة"),
        active: l("Active in Production", "نشطة في الإنتاج"),
        noOps: l("Registered (0 Operations)", "مسجلة بدون عمليات"),
      }),
    [filtered, groupBy, l]
  );

  const inspectedIndex = useMemo(
    () => (inspectedId !== null ? filtered.findIndex((s) => s.id === inspectedId) : -1),
    [filtered, inspectedId]
  );
  const inspectedItem = inspectedIndex >= 0 ? filtered[inspectedIndex] : null;

  useEffect(() => {
    if (!inspectedItem) return;
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const tag = target?.tagName?.toLowerCase();
      if (tag === "input" || tag === "select" || tag === "textarea" || target?.isContentEditable) {
        if (e.key === "Escape") setInspectedId(null);
        return;
      }
      if (e.key === "Escape") {
        e.preventDefault();
        setInspectedId(null);
      } else if ((e.key === "ArrowUp" || e.key === "k") && inspectedIndex > 0) {
        e.preventDefault();
        setInspectedId(filtered[inspectedIndex - 1].id);
      } else if ((e.key === "ArrowDown" || e.key === "j") && inspectedIndex < filtered.length - 1) {
        e.preventDefault();
        setInspectedId(filtered[inspectedIndex + 1].id);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [inspectedItem, inspectedIndex, filtered]);

  useEffect(() => {
    if (!compareOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setCompareOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [compareOpen]);

  const compareItems = useMemo(() => {
    const map = new Map(items.map((s) => [s.id, s]));
    return compareIds
      .map((id) => map.get(id))
      .filter((x): x is StoneExplorerItem => Boolean(x));
  }, [items, compareIds]);

  const highlights = useMemo(
    () => computeStoneComparisonHighlights(compareItems),
    [compareItems]
  );

  const toggleCompare = (id: number) => {
    setCompareIds((prev) => {
      if (prev.includes(id)) return prev.filter((x) => x !== id);
      if (prev.length >= MAX_COMPARE) return prev;
      return [...prev, id];
    });
  };

  const compareGroup = (groupItems: StoneExplorerItem[]) => {
    const ids = groupItems.slice(0, MAX_COMPARE).map((s) => s.id);
    setCompareIds(ids);
    if (ids.length >= 2) setCompareOpen(true);
  };

  const hardnessStyle = (h: number | null) => {
    if (h === null) {
      return {
        accent: "bg-outline-variant",
        borderS: "border-s-outline-variant",
        badge: "text-outline bg-surface-container border-outline-variant",
      };
    }
    if (h >= 8) {
      return {
        accent: "bg-error",
        borderS: "border-s-error",
        badge: "text-error bg-error/12 border-error/30",
      };
    }
    if (h >= 6) {
      return {
        accent: "bg-warning",
        borderS: "border-s-warning",
        badge: "text-warning bg-warning/12 border-warning/30",
      };
    }
    return {
      accent: "bg-tertiary",
      borderS: "border-s-tertiary",
      badge: "text-tertiary bg-tertiary/12 border-tertiary/30",
    };
  };

  const renderStoneItem = (item: StoneExplorerItem) => {
    const { kpi } = item;
    const hs = hardnessStyle(item.hardness);
    const isComparing = compareIds.includes(item.id);
    const isSelected = inspectedId === item.id;
    const speedDeltaPct =
      kpi?.speed_m2_h && fleetMeanRate && fleetMeanRate > 0
        ? ((kpi.speed_m2_h - fleetMeanRate) / fleetMeanRate) * 100
        : null;

    if (viewMode === "feed") {
      return (
        <article
          key={item.id}
          role="button"
          tabIndex={0}
          onClick={() => setInspectedId(item.id)}
          onKeyDown={(e) => {
            if (e.key === "Enter" || e.key === " ") {
              e.preventDefault();
              setInspectedId(item.id);
            }
          }}
          className={`flex flex-col lg:flex-row lg:items-center justify-between gap-3 px-4 py-3 rounded-xl border border-s-4 ${hs.borderS} bg-surface-container-lowest transition-all cursor-pointer ${
            isSelected
              ? "border-secondary ring-2 ring-secondary/30"
              : "border-outline-variant/70 hover:border-secondary/60"
          }`}
        >
          <div className="flex flex-wrap items-center gap-3 min-w-0 flex-1">
            <span className="text-sm font-bold text-on-surface">{item.name}</span>
            <span className={`px-2 py-0.5 rounded-full text-[10px] font-mono font-bold border ${hs.badge}`}>
              H:{item.hardness ?? "—"}
            </span>
            {item.aliases.length > 0 && (
              <span className="text-[11px] text-outline truncate max-w-xs">
                {item.aliases.join(", ")}
              </span>
            )}
          </div>

          <div className="flex flex-wrap items-center justify-between lg:justify-end gap-4 shrink-0">
            <div className="flex items-center gap-4 font-mono text-xs tabular-nums" dir="ltr">
              <div className="text-end">
                <div className="text-[10px] text-outline font-sans">{l("Area", "المساحة")}</div>
                <div className="font-bold text-secondary">{fmt(kpi?.total_area_m2, 1)} m²</div>
              </div>
              <div className="text-end">
                <div className="text-[10px] text-outline font-sans">{l("Speed", "السرعة")}</div>
                <div className="font-bold text-on-surface">{fmt(kpi?.speed_m2_h, 2)} m²/h</div>
              </div>
              <div className="text-end hidden sm:block">
                <div className="text-[10px] text-outline font-sans">{l("Wire", "السلك")}</div>
                <div className="font-bold text-tertiary">{fmt(kpi?.line_per_m2, 2)} m/m²</div>
              </div>
              <div className="text-end hidden md:block">
                <div className="text-[10px] text-outline font-sans">{l("Ops", "عمليات")}</div>
                <div className="text-on-surface-variant">{fmtInt(kpi?.operations_count ?? 0)}</div>
              </div>
            </div>

            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                toggleCompare(item.id);
              }}
              disabled={!isComparing && compareIds.length >= MAX_COMPARE}
              className={`h-7 px-2.5 rounded-lg text-[11px] font-medium flex items-center gap-1 border cursor-pointer disabled:opacity-40 ${
                isComparing
                  ? "bg-secondary text-on-secondary border-secondary font-semibold"
                  : "bg-surface-container text-outline border-outline-variant/70 hover:border-secondary hover:text-on-surface"
              }`}
            >
              <span className="material-symbols-outlined text-[14px]">
                {isComparing ? "check_box" : "compare_arrows"}
              </span>
              {isComparing ? l("Added", "مُختار") : l("Compare", "قارن")}
            </button>
          </div>
        </article>
      );
    }

    return (
      <article
        key={item.id}
        role="button"
        tabIndex={0}
        onClick={() => setInspectedId(item.id)}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            setInspectedId(item.id);
          }
        }}
        className={`group flex flex-col justify-between rounded-xl border bg-surface-container-lowest overflow-hidden transition-all cursor-pointer ${
          isSelected
            ? "border-secondary ring-2 ring-secondary/35 shadow-md"
            : isComparing
              ? "border-secondary/70 bg-secondary/[0.03] shadow-sm"
              : "border-outline-variant/70 hover:border-secondary/60 hover:shadow-md hover:-translate-y-0.5"
        }`}
      >
        <div className={`h-1 w-full ${hs.accent}`} />
        <div className="p-3.5 space-y-3 flex-1 flex flex-col justify-between">
          <div className="space-y-2">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <h3 className="text-sm font-bold text-on-surface truncate">{item.name}</h3>
                  <span className={`px-1.5 py-0.5 rounded text-[10px] font-mono font-bold border ${hs.badge}`}>
                    H:{item.hardness ?? "—"}
                  </span>
                </div>
                {item.aliases.length > 0 && (
                  <p className="mt-0.5 text-[11px] text-outline truncate" title={item.aliases.join(", ")}>
                    {item.aliases.join(" · ")}
                  </p>
                )}
              </div>

              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  toggleCompare(item.id);
                }}
                disabled={!isComparing && compareIds.length >= MAX_COMPARE}
                className={`shrink-0 h-7 px-2 rounded-lg text-[11px] font-medium flex items-center gap-1 border cursor-pointer disabled:opacity-40 ${
                  isComparing
                    ? "bg-secondary text-on-secondary border-secondary font-semibold"
                    : "bg-surface-container text-outline border-outline-variant/70 hover:border-secondary hover:text-on-surface"
                }`}
              >
                <span className="material-symbols-outlined text-[14px]">
                  {isComparing ? "check_box" : "compare_arrows"}
                </span>
                {isComparing ? l("Added", "مُختار") : l("Compare", "قارن")}
              </button>
            </div>
          </div>

          {/* 4-Metric Mini Grid */}
          <div className="grid grid-cols-2 gap-1.5 bg-surface-container/75 rounded-lg p-2 border border-outline-variant/40">
            <div className="px-1.5 py-1">
              <div className="text-[10px] text-outline uppercase">{l("Total Area", "المساحة")}</div>
              <div className="font-mono text-sm font-bold text-secondary tabular-nums" dir="ltr">
                {fmt(kpi?.total_area_m2, 1)} <span className="text-[10px] font-normal text-outline">m²</span>
              </div>
            </div>
            <div className="px-1.5 py-1">
              <div className="flex items-center justify-between gap-1">
                <span className="text-[10px] text-outline uppercase">{l("Avg Speed", "السرعة")}</span>
                {speedDeltaPct !== null && Math.abs(speedDeltaPct) >= 2 && (
                  <span
                    className={`text-[9px] font-mono font-bold ${
                      speedDeltaPct >= 0 ? "text-tertiary" : "text-error"
                    }`}
                    dir="ltr"
                  >
                    {speedDeltaPct > 0 ? "+" : ""}
                    {Math.round(speedDeltaPct)}%
                  </span>
                )}
              </div>
              <div className="font-mono text-sm font-bold text-on-surface tabular-nums" dir="ltr">
                {fmt(kpi?.speed_m2_h, 2)} <span className="text-[10px] font-normal text-outline">m²/h</span>
              </div>
            </div>
            <div className="px-1.5 py-1 border-t border-outline-variant/30">
              <div className="text-[10px] text-outline uppercase">{l("Wire Wear", "السلك")}</div>
              <div className="font-mono text-xs font-bold text-tertiary tabular-nums" dir="ltr">
                {fmt(kpi?.line_per_m2, 2)} <span className="text-[10px] font-normal text-outline">m/m²</span>
              </div>
            </div>
            <div className="px-1.5 py-1 border-t border-outline-variant/30">
              <div className="text-[10px] text-outline uppercase">{l("Ops / Slabs", "العمليات")}</div>
              <div className="font-mono text-xs font-semibold text-on-surface tabular-nums" dir="ltr">
                {fmtInt(kpi?.operations_count ?? 0)} • {fmtInt(kpi?.total_slabs ?? 0)}
              </div>
            </div>
          </div>

          <div className="flex items-center justify-between text-[10px] font-mono text-outline pt-1 border-t border-outline-variant/40">
            <span>{l("Allocated Hours:", "الساعات:")} {fmt(kpi?.allocated_hours, 1, "h")}</span>
            <span dir="ltr">{fmt(kpi?.power_per_m2_kwh, 1, "kWh/m²")}</span>
          </div>
        </div>
      </article>
    );
  };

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
              onChange={(e) => setFilters((f) => ({ ...f, q: e.target.value }))}
              placeholder={l("Search stone name or alias... (Press /)", "بحث باسم الحجر أو المسمى البديل... (اضغط /)")}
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
                  { id: "hardness", label: l("By Hardness", "بالصلابة"), icon: "diamond" },
                  { id: "activity", label: l("By Activity", "بالنشاط"), icon: "bolt" },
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
                onClick={() => setViewMode("cards")}
                className={`h-8 px-2.5 rounded-lg text-xs font-semibold flex items-center gap-1 cursor-pointer ${
                  viewMode === "cards" ? "bg-secondary text-on-secondary" : "text-outline hover:text-on-surface"
                }`}
              >
                <span className="material-symbols-outlined text-[16px]">grid_view</span>
                <span className="hidden sm:inline">{l("Cards", "كروت")}</span>
              </button>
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
            </div>

            <select
              value={filters.sort}
              onChange={(e) => setFilters((f) => ({ ...f, sort: e.target.value as StoneSort }))}
              aria-label={l("Sort stones", "ترتيب الأحجار")}
              className="h-10 px-3 rounded-xl bg-surface-container-lowest border border-outline-variant text-on-surface text-xs"
            >
              <option value="area_desc">{l("Sort: Highest Area (m²)", "ترتيب: الأعلى مساحة")}</option>
              <option value="speed_desc">{l("Sort: Fastest Speed (m²/h)", "ترتيب: الأسرع نشراً (m²/h)")}</option>
              <option value="wear_asc">{l("Sort: Lowest Wire Wear (m/m²)", "ترتيب: الأوفر في السلك (m/m²)")}</option>
              <option value="hardness_desc">{l("Sort: Hardest First (Mohs)", "ترتيب: الأعلى صلابة")}</option>
              <option value="ops_desc">{l("Sort: Most Operations", "ترتيب: الأكثر عمليات")}</option>
              <option value="name_asc">{l("Sort: Name A–Z", "ترتيب: أبجدي")}</option>
            </select>
          </div>
        </div>

        {/* Hardness Quick Pills */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                { id: "ALL", label: l("All Stones", "كل الأحجار"), count: tierCounts.all },
                { id: "hard", label: l("Hard (≥8)", "صلب (≥8)"), count: tierCounts.hard },
                { id: "medium", label: l("Medium (6–7)", "متوسط (6–7)"), count: tierCounts.medium },
                { id: "soft", label: l("Soft (≤5)", "ناعم (≤5)"), count: tierCounts.soft },
                { id: "unrated", label: l("Unrated", "غير مصنّف"), count: tierCounts.unrated },
              ] as Array<{ id: "ALL" | HardnessTier; label: string; count: number }>
            ).map((pill) => {
              const active = filters.hardnessTier === pill.id;
              return (
                <button
                  key={pill.id}
                  type="button"
                  onClick={() => setFilters((f) => ({ ...f, hardnessTier: pill.id }))}
                  className={`h-8 px-3 rounded-full text-xs font-semibold flex items-center gap-1.5 border cursor-pointer ${
                    active
                      ? "bg-secondary text-on-secondary border-secondary"
                      : "bg-surface-container-lowest text-on-surface-variant border-outline-variant/70 hover:border-secondary"
                  }`}
                >
                  <span>{pill.label}</span>
                  <span
                    className={`font-mono text-[10px] px-1.5 rounded-full ${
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
              onClick={() => setFilters((f) => ({ ...f, activeOnly: !f.activeOnly }))}
              className={`h-8 px-3 rounded-full text-xs font-semibold border cursor-pointer ${
                filters.activeOnly
                  ? "bg-tertiary/15 text-tertiary border-tertiary/50"
                  : "bg-surface-container-lowest text-outline border-outline-variant/70 hover:text-on-surface"
              }`}
            >
              {l("With Operations Only", "ذات عمليات فقط")}
            </button>
          </div>
          <span className="text-xs text-outline">
            {l(
              "Click any stone to inspect best/worst cuts (↑/↓) or select 2–4 to compare",
              "اضغط على أي حجر لمعاينة أفضل وأسوأ عملية (↑/↓) أو اختر 2–4 للمقارنة"
            )}
          </span>
        </div>
      </div>

      {/* Cards / Feed / Groups */}
      {filtered.length === 0 ? (
        <div className="rounded-2xl bg-surface-container border border-outline-variant/60 py-14 text-center text-sm text-outline">
          {l("No stone varieties match your filter criteria.", "لا توجد أنواع أحجار مطابقة للبحث.")}
        </div>
      ) : groupBy === "none" ? (
        <div
          className={
            viewMode === "cards"
              ? "grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3.5"
              : "space-y-2.5"
          }
        >
          {filtered.map(renderStoneItem)}
        </div>
      ) : (
        <div className="space-y-4">
          {groups.map((group) => {
            const collapsed = Boolean(collapsedGroups[group.key]);
            return (
              <div
                key={group.key}
                className="rounded-2xl bg-surface-container/60 border border-outline-variant/70 overflow-hidden"
              >
                <div className="px-4 py-3 bg-surface-container border-b border-outline-variant/50 flex flex-wrap items-center justify-between gap-3">
                  <button
                    type="button"
                    onClick={() =>
                      setCollapsedGroups((p) => ({ ...p, [group.key]: !p[group.key] }))
                    }
                    className="flex items-center gap-2 text-start cursor-pointer"
                  >
                    <span className="material-symbols-outlined text-[20px] text-secondary">
                      {collapsed ? "chevron_right" : "expand_more"}
                    </span>
                    <h3 className="text-sm font-bold text-on-surface">{group.label}</h3>
                    <span className="px-2 py-0.5 rounded-full bg-secondary/15 text-secondary font-mono text-[11px] font-bold">
                      {group.items.length}
                    </span>
                  </button>

                  <div className="flex flex-wrap items-center gap-3 text-xs">
                    <div className="flex items-center gap-3 font-mono text-[11px] text-outline" dir="ltr">
                      <span>
                        Σ <strong className="text-secondary">{fmt(group.totalAreaM2, 1)} m²</strong>
                      </span>
                      <span>
                        avg <strong className="text-tertiary">{fmt(group.weightedSpeedM2H, 2)} m²/h</strong>
                      </span>
                    </div>
                    {group.items.length >= 2 && (
                      <button
                        type="button"
                        onClick={() => compareGroup(group.items)}
                        className="h-7 px-2.5 rounded-lg bg-surface-container-lowest border border-outline-variant hover:border-secondary text-[11px] font-semibold text-secondary flex items-center gap-1 cursor-pointer"
                      >
                        <span className="material-symbols-outlined text-[14px]">compare_arrows</span>
                        {l(
                          `Compare (${Math.min(group.items.length, MAX_COMPARE)})`,
                          `قارن (${Math.min(group.items.length, MAX_COMPARE)})`
                        )}
                      </button>
                    )}
                  </div>
                </div>

                {!collapsed && (
                  <div className="p-3.5">
                    <div
                      className={
                        viewMode === "cards"
                          ? "grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3.5"
                          : "space-y-2.5"
                      }
                    >
                      {group.items.map(renderStoneItem)}
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Floating Compare Dock */}
      {compareItems.length > 0 && (
        <div className="fixed bottom-4 inset-x-4 z-40 flex justify-center pointer-events-none">
          <div className="pointer-events-auto max-w-3xl w-full rounded-2xl bg-surface-container-lowest border-2 border-secondary shadow-2xl px-4 py-3 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-bold text-on-surface flex items-center gap-1.5">
                <span className="material-symbols-outlined text-[18px] text-secondary">
                  compare_arrows
                </span>
                {l(`Compare Stones (${compareItems.length}/${MAX_COMPARE})`, `مقارنة الأحجار (${compareItems.length}/${MAX_COMPARE})`)}
              </span>
              {compareItems.map((s) => (
                <span
                  key={s.id}
                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-secondary/15 text-secondary text-xs font-semibold"
                >
                  {s.name}
                  <button
                    type="button"
                    onClick={() => toggleCompare(s.id)}
                    className="hover:text-error cursor-pointer"
                  >
                    ×
                  </button>
                </span>
              ))}
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setCompareIds([])}
                className="h-8 px-3 rounded-lg border border-outline-variant text-xs text-outline hover:text-error cursor-pointer"
              >
                {l("Clear", "مسح")}
              </button>
              <button
                type="button"
                onClick={() => setCompareOpen(true)}
                disabled={compareItems.length < 2}
                className="h-8 px-4 rounded-lg bg-secondary text-on-secondary text-xs font-bold disabled:opacity-45 cursor-pointer"
              >
                {compareItems.length < 2
                  ? l("Select 1 more", "اختر حجراً آخر")
                  : l("Compare Side-by-Side", "مقارنة جنباً إلى جنب")}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Quick-Inspect Drawer */}
      {inspectedItem && (
        <div className="fixed inset-0 z-50 flex justify-end" role="dialog" aria-modal="true">
          <div
            className="fixed inset-0 bg-black/45 backdrop-blur-[2px]"
            onClick={() => setInspectedId(null)}
            aria-hidden="true"
          />
          <aside className="relative z-10 w-full max-w-lg bg-surface-container-lowest border-s border-outline-variant shadow-2xl flex flex-col h-full overflow-hidden">
            <div className="px-5 py-4 border-b border-outline-variant bg-surface-container flex items-center justify-between gap-2 shrink-0">
              <div className="flex items-center gap-2.5 min-w-0">
                <h2 className="text-lg font-bold text-on-surface truncate">{inspectedItem.name}</h2>
                <span
                  className={`px-2 py-0.5 rounded-full text-[10px] font-mono font-bold border ${
                    hardnessStyle(inspectedItem.hardness).badge
                  }`}
                >
                  H:{inspectedItem.hardness ?? "—"}
                </span>
                <span className="text-[11px] font-mono text-outline" dir="ltr">
                  {inspectedIndex + 1} / {filtered.length}
                </span>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  disabled={inspectedIndex <= 0}
                  onClick={() => setInspectedId(filtered[inspectedIndex - 1].id)}
                  className="size-8 rounded-lg bg-surface-container-lowest border border-outline-variant flex items-center justify-center disabled:opacity-35 cursor-pointer"
                >
                  <span className="material-symbols-outlined text-[18px]">keyboard_arrow_up</span>
                </button>
                <button
                  type="button"
                  disabled={inspectedIndex >= filtered.length - 1}
                  onClick={() => setInspectedId(filtered[inspectedIndex + 1].id)}
                  className="size-8 rounded-lg bg-surface-container-lowest border border-outline-variant flex items-center justify-center disabled:opacity-35 cursor-pointer"
                >
                  <span className="material-symbols-outlined text-[18px]">keyboard_arrow_down</span>
                </button>
                <button
                  type="button"
                  onClick={() => setInspectedId(null)}
                  className="size-8 rounded-lg bg-surface-container-lowest border border-outline-variant flex items-center justify-center cursor-pointer ms-1"
                >
                  <span className="material-symbols-outlined text-[18px]">close</span>
                </button>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto p-5 space-y-5">
              {/* Aliases */}
              {inspectedItem.aliases.length > 0 && (
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-[11px] text-outline">{l("Aliases:", "المسميات:")}</span>
                  {inspectedItem.aliases.map((al) => (
                    <span
                      key={al}
                      className="px-2 py-0.5 rounded-full bg-surface-container border border-outline-variant/60 text-[11px] text-on-surface-variant"
                    >
                      {al}
                    </span>
                  ))}
                </div>
              )}

              {/* 4 KPI Tiles */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                <div className="rounded-xl bg-surface-container p-3 border border-outline-variant/60">
                  <div className="text-[10px] text-outline uppercase">{l("Area", "المساحة")}</div>
                  <div className="mt-1 font-mono text-base font-bold text-secondary" dir="ltr">
                    {fmt(inspectedItem.kpi?.total_area_m2, 1)}
                  </div>
                  <div className="text-[10px] text-outline font-mono">m²</div>
                </div>
                <div className="rounded-xl bg-surface-container p-3 border border-outline-variant/60">
                  <div className="text-[10px] text-outline uppercase">{l("Speed", "السرعة")}</div>
                  <div className="mt-1 font-mono text-base font-bold text-on-surface" dir="ltr">
                    {fmt(inspectedItem.kpi?.speed_m2_h, 2)}
                  </div>
                  <div className="text-[10px] text-outline font-mono">m²/h</div>
                </div>
                <div className="rounded-xl bg-surface-container p-3 border border-outline-variant/60">
                  <div className="text-[10px] text-outline uppercase">{l("Wire", "السلك")}</div>
                  <div className="mt-1 font-mono text-base font-bold text-tertiary" dir="ltr">
                    {fmt(inspectedItem.kpi?.line_per_m2, 2)}
                  </div>
                  <div className="text-[10px] text-outline font-mono">m/m²</div>
                </div>
                <div className="rounded-xl bg-surface-container p-3 border border-outline-variant/60">
                  <div className="text-[10px] text-outline uppercase">{l("Energy", "الكهرباء")}</div>
                  <div className="mt-1 font-mono text-base font-bold text-on-surface" dir="ltr">
                    {fmt(inspectedItem.kpi?.power_per_m2_kwh, 1)}
                  </div>
                  <div className="text-[10px] text-outline font-mono">kWh/m²</div>
                </div>
              </div>

              {/* Fleet Benchmark */}
              <div className="rounded-xl border border-outline-variant/60 bg-surface-container/50 p-3.5 space-y-2 text-xs">
                <div className="font-bold text-on-surface flex items-center gap-1.5">
                  <span className="material-symbols-outlined text-[16px] text-secondary">
                    analytics
                  </span>
                  {l("Benchmark vs. Plant Average", "مقارنة بمتوسط المصنع")}
                </div>
                <div className="grid grid-cols-2 gap-2 font-mono" dir="ltr">
                  <div className="p-2 rounded-lg bg-surface-container-lowest border border-outline-variant/40">
                    <div className="text-[10px] text-outline font-sans">
                      {l("Speed (m²/h)", "السرعة (m²/h)")}
                    </div>
                    <div className="font-bold text-on-surface mt-0.5">
                      {fmt(inspectedItem.kpi?.speed_m2_h, 2)}{" "}
                      <span className="text-[10px] text-outline font-normal">
                        (avg {fmt(fleetMeanRate, 2)})
                      </span>
                    </div>
                  </div>
                  <div className="p-2 rounded-lg bg-surface-container-lowest border border-outline-variant/40">
                    <div className="text-[10px] text-outline font-sans">
                      {l("Wire Wear (m/m²)", "استهلاك السلك")}
                    </div>
                    <div className="font-bold text-on-surface mt-0.5">
                      {fmt(inspectedItem.kpi?.line_per_m2, 2)}{" "}
                      <span className="text-[10px] text-outline font-normal">
                        (avg {fmt(fleetMeanWirePerM2, 2)})
                      </span>
                    </div>
                  </div>
                </div>
              </div>

              {/* Best vs. Worst Operation */}
              {(inspectedItem.bestOp || inspectedItem.worstOp) && (
                <div className="space-y-2">
                  <div className="text-xs font-bold text-on-surface uppercase tracking-wide">
                    {l("Best vs. Worst Cutting Run", "أفضل وأسوأ عملية نشر لهذا الحجر")}
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
                    {inspectedItem.bestOp && (
                      <Link
                        href={`/dashboard/operations/${inspectedItem.bestOp.operationId}`}
                        className="rounded-xl p-3 border border-tertiary/40 bg-tertiary/10 hover:bg-tertiary/15 transition-colors space-y-1"
                      >
                        <div className="flex items-center justify-between">
                          <span className="text-[10px] font-bold uppercase text-tertiary">
                            {l("Fastest Run", "الأسرع")}
                          </span>
                          <span className="font-mono font-bold text-secondary" dir="ltr">
                            #{inspectedItem.bestOp.operationId}
                          </span>
                        </div>
                        <div className="font-mono text-base font-bold text-tertiary" dir="ltr">
                          {fmt(inspectedItem.bestOp.rateM2H, 2, "m²/h")}
                        </div>
                        <div className="text-[10px] font-mono text-outline" dir="ltr">
                          {fmt(inspectedItem.bestOp.areaM2, 1, "m²")} •{" "}
                          {inspectedItem.bestOp.wireSerial || "—"} •{" "}
                          {fmtDate(inspectedItem.bestOp.startedAt)}
                        </div>
                      </Link>
                    )}

                    {inspectedItem.worstOp &&
                      inspectedItem.worstOp.operationId !== inspectedItem.bestOp?.operationId && (
                        <Link
                          href={`/dashboard/operations/${inspectedItem.worstOp.operationId}`}
                          className="rounded-xl p-3 border border-error/35 bg-error/8 hover:bg-error/12 transition-colors space-y-1"
                        >
                          <div className="flex items-center justify-between">
                            <span className="text-[10px] font-bold uppercase text-error">
                              {l("Slowest Run", "الأبطأ")}
                            </span>
                            <span className="font-mono font-bold text-secondary" dir="ltr">
                              #{inspectedItem.worstOp.operationId}
                            </span>
                          </div>
                          <div className="font-mono text-base font-bold text-error" dir="ltr">
                            {fmt(inspectedItem.worstOp.rateM2H, 2, "m²/h")}
                          </div>
                          <div className="text-[10px] font-mono text-outline" dir="ltr">
                            {fmt(inspectedItem.worstOp.areaM2, 1, "m²")} •{" "}
                            {inspectedItem.worstOp.wireSerial || "—"} •{" "}
                            {fmtDate(inspectedItem.worstOp.startedAt)}
                          </div>
                        </Link>
                      )}
                  </div>
                </div>
              )}

              {/* Totals */}
              <div className="rounded-xl border border-outline-variant/60 divide-y divide-outline-variant/40 bg-surface-container/40 text-xs">
                <div className="px-3.5 py-2.5 flex justify-between">
                  <span className="text-outline">{l("Operations Count", "عدد العمليات")}</span>
                  <span className="font-mono font-bold text-on-surface">
                    {fmtInt(inspectedItem.kpi?.operations_count ?? 0)}
                  </span>
                </div>
                <div className="px-3.5 py-2.5 flex justify-between">
                  <span className="text-outline">{l("Total Slabs Cut", "إجمالي الألواح")}</span>
                  <span className="font-mono text-on-surface">
                    {fmtInt(inspectedItem.kpi?.total_slabs ?? 0)}
                  </span>
                </div>
                <div className="px-3.5 py-2.5 flex justify-between">
                  <span className="text-outline">{l("Allocated Cutting Hours", "ساعات النشر المخصصة")}</span>
                  <span className="font-mono text-on-surface" dir="ltr">
                    {fmt(inspectedItem.kpi?.allocated_hours, 2, "h")}
                  </span>
                </div>
              </div>

              {/* Admin Inline Actions */}
              {canManage && rawStoneMap[inspectedItem.id] && (
                <div className="rounded-xl border border-outline-variant/60 bg-surface-container p-3.5 space-y-2">
                  <div className="text-xs font-bold text-on-surface">
                    {l("Manage Stone Variety", "إدارة بيانات الحجر")}
                  </div>
                  <StoneRowActions
                    stone={rawStoneMap[inspectedItem.id]}
                    operationsCount={inspectedItem.kpi?.operations_count ?? 0}
                  />
                </div>
              )}
            </div>

            <div className="px-5 py-3.5 border-t border-outline-variant bg-surface-container flex flex-wrap items-center justify-between gap-2 shrink-0">
              <Link
                href={`/dashboard/operations?stone=${encodeURIComponent(inspectedItem.name)}`}
                className="h-9 px-3 rounded-lg bg-surface-container-lowest border border-outline-variant hover:border-secondary text-xs font-semibold text-on-surface flex items-center gap-1.5"
              >
                <span className="material-symbols-outlined text-[16px]">filter_alt</span>
                {l("All Stone Ops", "عمليات الحجر")}
              </Link>
              <Link
                href={`/dashboard/stones/${inspectedItem.id}`}
                className="h-9 px-4 rounded-lg bg-secondary text-on-secondary text-xs font-semibold flex items-center gap-1.5"
              >
                <span>{l("Full Stone Profile", "صفحة الحجر الكاملة")}</span>
                <span className="material-symbols-outlined text-[16px] rtl:rotate-180">
                  arrow_forward
                </span>
              </Link>
            </div>
          </aside>
        </div>
      )}

      {/* Side-by-Side Stone Comparison Modal */}
      {compareOpen && compareItems.length > 0 && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4" role="dialog" aria-modal="true">
          <div
            className="fixed inset-0 bg-black/55 backdrop-blur-[2px]"
            onClick={() => setCompareOpen(false)}
            aria-hidden="true"
          />
          <div className="relative z-10 w-full max-w-6xl max-h-[90vh] rounded-2xl bg-surface-container-lowest border border-outline-variant shadow-2xl flex flex-col overflow-hidden">
            <div className="px-5 py-4 border-b border-outline-variant bg-surface-container flex items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-bold text-on-surface">
                  {l("Side-by-Side Stone Variety Comparison", "مقارنة أنواع الأحجار جنباً إلى جنب")}
                </h2>
                <p className="text-xs text-outline">
                  {l(
                    "Highlights fastest cutting speed, lowest wire wear, highest total area, and lowest energy consumption.",
                    "يميز تلقائياً الأسرع نشراً، الأقل استهلاكاً للسلك، الأعلى مساحة، والأقل استهلاكاً للكهرباء."
                  )}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setCompareOpen(false)}
                className="size-8 rounded-lg bg-surface-container-lowest border border-outline-variant flex items-center justify-center cursor-pointer"
              >
                <span className="material-symbols-outlined text-[18px]">close</span>
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-5">
              <div
                className={`grid gap-4 ${
                  compareItems.length === 2
                    ? "grid-cols-1 md:grid-cols-2"
                    : compareItems.length === 3
                      ? "grid-cols-1 md:grid-cols-3"
                      : "grid-cols-1 sm:grid-cols-2 xl:grid-cols-4"
                }`}
              >
                {compareItems.map((s) => {
                  const isFastest = compareItems.length > 1 && highlights.fastestSpeedId === s.id;
                  const isLowestWear = compareItems.length > 1 && highlights.lowestWearId === s.id;
                  const isHighestArea = compareItems.length > 1 && highlights.highestAreaId === s.id;
                  const isLowestEnergy = compareItems.length > 1 && highlights.lowestEnergyId === s.id;

                  return (
                    <div
                      key={s.id}
                      className="rounded-xl border border-outline-variant bg-surface-container/60 flex flex-col overflow-hidden"
                    >
                      <div className="p-3.5 bg-surface-container border-b border-outline-variant/60 flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="text-base font-bold text-on-surface truncate">{s.name}</div>
                          <div className="text-[11px] font-mono text-outline">
                            Mohs H:{s.hardness ?? "—"} • {fmtInt(s.kpi?.operations_count ?? 0)}{" "}
                            {l("ops", "عملية")}
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => toggleCompare(s.id)}
                          className="size-7 rounded-lg hover:bg-error/15 text-outline hover:text-error flex items-center justify-center cursor-pointer shrink-0"
                        >
                          <span className="material-symbols-outlined text-[16px]">close</span>
                        </button>
                      </div>

                      <div className="p-3.5 space-y-2.5 flex-1 text-xs">
                        <div
                          className={`rounded-lg p-2.5 border ${
                            isFastest ? "bg-tertiary/12 border-tertiary/45" : "bg-surface-container-lowest border-outline-variant/50"
                          }`}
                        >
                          <div className="flex justify-between items-center">
                            <span className="text-[10px] text-outline uppercase">{l("Avg Speed", "متوسط السرعة")}</span>
                            {isFastest && (
                              <span className="px-1.5 py-0.5 rounded bg-tertiary text-on-tertiary text-[9px] font-bold">
                                {l("Fastest", "الأسرع")}
                              </span>
                            )}
                          </div>
                          <div className="mt-0.5 font-mono text-base font-bold text-tertiary" dir="ltr">
                            {fmt(s.kpi?.speed_m2_h, 2, "m²/h")}
                          </div>
                        </div>

                        <div
                          className={`rounded-lg p-2.5 border ${
                            isLowestWear ? "bg-tertiary/12 border-tertiary/45" : "bg-surface-container-lowest border-outline-variant/50"
                          }`}
                        >
                          <div className="flex justify-between items-center">
                            <span className="text-[10px] text-outline uppercase">{l("Wire Wear", "استهلاك السلك")}</span>
                            {isLowestWear && (
                              <span className="px-1.5 py-0.5 rounded bg-tertiary text-on-tertiary text-[9px] font-bold">
                                {l("Lowest", "الأوفر")}
                              </span>
                            )}
                          </div>
                          <div className="mt-0.5 font-mono text-base font-bold text-on-surface" dir="ltr">
                            {fmt(s.kpi?.line_per_m2, 2, "m/m²")}
                          </div>
                        </div>

                        <div
                          className={`rounded-lg p-2.5 border ${
                            isHighestArea ? "bg-secondary/12 border-secondary/45" : "bg-surface-container-lowest border-outline-variant/50"
                          }`}
                        >
                          <div className="flex justify-between items-center">
                            <span className="text-[10px] text-outline uppercase">{l("Total Area", "إجمالي المساحة")}</span>
                            {isHighestArea && (
                              <span className="px-1.5 py-0.5 rounded bg-secondary text-on-secondary text-[9px] font-bold">
                                {l("Highest", "الأعلى")}
                              </span>
                            )}
                          </div>
                          <div className="mt-0.5 font-mono text-base font-bold text-secondary" dir="ltr">
                            {fmt(s.kpi?.total_area_m2, 1, "m²")}
                          </div>
                        </div>

                        <div
                          className={`rounded-lg p-2.5 border ${
                            isLowestEnergy ? "bg-tertiary/12 border-tertiary/45" : "bg-surface-container-lowest border-outline-variant/50"
                          }`}
                        >
                          <div className="flex justify-between items-center">
                            <span className="text-[10px] text-outline uppercase">{l("Energy", "الكهرباء")}</span>
                            {isLowestEnergy && (
                              <span className="px-1.5 py-0.5 rounded bg-tertiary text-on-tertiary text-[9px] font-bold">
                                {l("Lowest", "الأقل")}
                              </span>
                            )}
                          </div>
                          <div className="mt-0.5 font-mono text-sm font-bold text-on-surface" dir="ltr">
                            {fmt(s.kpi?.power_per_m2_kwh, 2, "kWh/m²")}
                          </div>
                        </div>

                        <div className="pt-2 border-t border-outline-variant/40 space-y-1 text-[11px] font-mono">
                          <div className="flex justify-between">
                            <span className="text-outline font-sans">{l("Slabs", "الألواح")}</span>
                            <span>{fmtInt(s.kpi?.total_slabs ?? 0)}</span>
                          </div>
                          <div className="flex justify-between">
                            <span className="text-outline font-sans">{l("Hours", "الساعات")}</span>
                            <span>{fmt(s.kpi?.allocated_hours, 1, "h")}</span>
                          </div>
                        </div>
                      </div>

                      <div className="px-3.5 py-2.5 border-t border-outline-variant/50 bg-surface-container">
                        <Link
                          href={`/dashboard/stones/${s.id}`}
                          className="w-full h-8 rounded-lg bg-surface-container-lowest border border-outline-variant hover:border-secondary text-xs font-semibold text-secondary flex items-center justify-center gap-1"
                        >
                          {l("Open Profile", "فتح الصفحة")}
                        </Link>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
