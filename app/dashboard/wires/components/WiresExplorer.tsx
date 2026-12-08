"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { fmt, fmtDate, fmtInt } from "@/lib/kpi";
import { formatMoney, type LocalizationConfig } from "@/lib/platform-config";
import {
  computeWireComparisonHighlights,
  DEFAULT_WIRE_FILTERS,
  filterAndSortWires,
  groupWires,
  type WireExplorerItem,
  type WireFilters,
  type WireGroupBy,
  type WireSort,
  type WireViewMode,
} from "@/lib/wires-explorer";
import { useLocale } from "@/app/components/LocaleProvider";
import { createL, translateStatus } from "@/lib/i18n";
import { WireInlineEditForm, type RawWireRecord } from "../WireManagerPanel";

interface WiresExplorerProps {
  items: WireExplorerItem[];
  rawWireMap: Record<string, RawWireRecord>;
  canManage: boolean;
  fleetAvgLinePerM2: number | null;
  avgAreaPerWire: number | null;
  loc: LocalizationConfig;
  initialQuery?: string;
  initialStatus?: string;
}

const MAX_COMPARE = 4;

export function WiresExplorer({
  items,
  rawWireMap,
  canManage,
  fleetAvgLinePerM2,
  avgAreaPerWire,
  loc,
  initialQuery = "",
  initialStatus = "ALL",
}: WiresExplorerProps) {
  const { locale } = useLocale();
  const l = createL(locale);

  const [filters, setFilters] = useState<WireFilters>({
    ...DEFAULT_WIRE_FILTERS,
    q: initialQuery,
    status: initialStatus || "ALL",
  });
  const [viewMode, setViewMode] = useState<WireViewMode>("cards");
  const [groupBy, setGroupBy] = useState<WireGroupBy>("none");
  const [collapsedGroups, setCollapsedGroups] = useState<Record<string, boolean>>({});
  const [inspectedSerial, setInspectedSerial] = useState<string | null>(null);
  const [compareSerials, setCompareSerials] = useState<string[]>([]);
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

  const statusCounts = useMemo(() => {
    const q = filters.q.trim().toLowerCase();
    const base = q ? items.filter((w) => w.serial.toLowerCase().includes(q)) : items;
    return {
      all: base.length,
      active: base.filter((w) => w.status === "ACTIVE").length,
      inspection: base.filter((w) => w.status === "INSPECTION").length,
      retired: base.filter((w) => w.status === "RETIRED").length,
    };
  }, [items, filters.q]);

  const filtered = useMemo(() => filterAndSortWires(items, filters), [items, filters]);

  const groups = useMemo(
    () =>
      groupWires(filtered, groupBy, {
        active: l("Active Wires", "أسلاك نشطة"),
        inspection: l("Needs Inspection", "تحتاج فحص"),
        retired: l("Retired Wires", "أسلاك متقاعدة"),
        healthy: l("Healthy Life (≥ 60%)", "عمر ممتاز (≥ 60%)"),
        mid: l("Mid Life (30% – 59%)", "عمر متوسط (30% – 59%)"),
        critical: l("Critical / Retired (< 30%)", "حرج / متقاعد (< 30%)"),
        other: l("Other", "أخرى"),
      }),
    [filtered, groupBy, l]
  );

  const inspectedIndex = useMemo(
    () => (inspectedSerial ? filtered.findIndex((w) => w.serial === inspectedSerial) : -1),
    [filtered, inspectedSerial]
  );
  const inspectedItem = inspectedIndex >= 0 ? filtered[inspectedIndex] : null;

  // Drawer keyboard navigation
  useEffect(() => {
    if (!inspectedItem) return;
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const tag = target?.tagName?.toLowerCase();
      if (tag === "input" || tag === "select" || tag === "textarea" || target?.isContentEditable) {
        if (e.key === "Escape") setInspectedSerial(null);
        return;
      }
      if (e.key === "Escape") {
        e.preventDefault();
        setInspectedSerial(null);
      } else if ((e.key === "ArrowUp" || e.key === "k") && inspectedIndex > 0) {
        e.preventDefault();
        setInspectedSerial(filtered[inspectedIndex - 1].serial);
      } else if ((e.key === "ArrowDown" || e.key === "j") && inspectedIndex < filtered.length - 1) {
        e.preventDefault();
        setInspectedSerial(filtered[inspectedIndex + 1].serial);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [inspectedItem, inspectedIndex, filtered]);

  // Modal Escape key
  useEffect(() => {
    if (!compareOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setCompareOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [compareOpen]);

  const compareItems = useMemo(() => {
    const map = new Map(items.map((i) => [i.serial, i]));
    return compareSerials
      .map((s) => map.get(s))
      .filter((x): x is WireExplorerItem => Boolean(x));
  }, [items, compareSerials]);

  const highlights = useMemo(
    () => computeWireComparisonHighlights(compareItems),
    [compareItems]
  );

  const toggleCompare = (serial: string) => {
    setCompareSerials((prev) => {
      if (prev.includes(serial)) return prev.filter((s) => s !== serial);
      if (prev.length >= MAX_COMPARE) return prev;
      return [...prev, serial];
    });
  };

  const compareGroup = (groupItems: WireExplorerItem[]) => {
    const serials = groupItems.slice(0, MAX_COMPARE).map((w) => w.serial);
    setCompareSerials(serials);
    if (serials.length >= 2) setCompareOpen(true);
  };

  const renderWireItem = (item: WireExplorerItem) => {
    const { kpi, prediction, serial, status, costPerM2 } = item;
    const isComparing = compareSerials.includes(serial);
    const isSelected = inspectedSerial === serial;
    const lifePct = Math.max(0, Math.min(100, prediction.lifeRemainingPct ?? 0));

    const isCritical = status === "RETIRED" || prediction.urgency === "retire";
    const isWarn = !isCritical && (status === "INSPECTION" || prediction.urgency === "inspect");
    const accentBg = isCritical ? "bg-error" : isWarn ? "bg-warning" : "bg-tertiary";
    const statusBadge = isCritical
      ? "text-error bg-error/12 border-error/30"
      : isWarn
        ? "text-warning bg-warning/12 border-warning/30"
        : "text-tertiary bg-tertiary/12 border-tertiary/30";

    const wearDeltaPct =
      kpi.line_per_m2 && kpi.line_per_m2 > 0 && fleetAvgLinePerM2 && fleetAvgLinePerM2 > 0
        ? ((kpi.line_per_m2 - fleetAvgLinePerM2) / fleetAvgLinePerM2) * 100
        : null;

    if (viewMode === "feed") {
      return (
        <article
          key={serial}
          role="button"
          tabIndex={0}
          onClick={() => setInspectedSerial(serial)}
          onKeyDown={(e) => {
            if (e.key === "Enter" || e.key === " ") {
              e.preventDefault();
              setInspectedSerial(serial);
            }
          }}
          className={`flex flex-col lg:flex-row lg:items-center justify-between gap-3 px-4 py-3 rounded-xl border border-s-4 ${
            isCritical ? "border-s-error" : isWarn ? "border-s-warning" : "border-s-tertiary"
          } bg-surface-container-lowest transition-all cursor-pointer ${
            isSelected
              ? "border-secondary ring-2 ring-secondary/30"
              : "border-outline-variant/70 hover:border-secondary/60"
          }`}
        >
          <div className="flex flex-wrap items-center gap-3 min-w-0 flex-1">
            <span className="font-mono text-sm font-bold text-secondary" dir="ltr">
              {serial}
            </span>
            <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${statusBadge}`}>
              {translateStatus(status, locale)}
            </span>
            <div className="flex items-center gap-2 min-w-[140px]">
              <div className="w-20 h-1.5 rounded-full bg-surface-container overflow-hidden">
                <div className={`h-full rounded-full ${accentBg}`} style={{ width: `${lifePct}%` }} />
              </div>
              <span className="font-mono text-[11px] text-outline" dir="ltr">
                {fmt(prediction.lifeRemainingPct, 0)}% • Ø{fmt(kpi.estimated_bead_diameter_mm, 2)}
              </span>
            </div>
            <span className="text-[11px] font-mono text-outline hidden md:inline" dir="ltr">
              {fmtDate(kpi.last_use_at)}
            </span>
          </div>

          <div className="flex flex-wrap items-center justify-between lg:justify-end gap-4 shrink-0">
            <div className="flex items-center gap-4 font-mono text-xs tabular-nums" dir="ltr">
              <div className="text-end">
                <div className="text-[10px] text-outline font-sans">{l("Area", "المساحة")}</div>
                <div className="font-bold text-secondary">{fmt(kpi.total_area_m2, 1)} m²</div>
              </div>
              <div className="text-end">
                <div className="text-[10px] text-outline font-sans">{l("Wear", "التآكل")}</div>
                <div className="font-bold text-tertiary">{fmt(kpi.line_per_m2, 2)} m/m²</div>
              </div>
              <div className="text-end hidden sm:block">
                <div className="text-[10px] text-outline font-sans">{l("Cost/m²", "التكلفة/m²")}</div>
                <div className="font-semibold text-on-surface">
                  {costPerM2 !== null ? formatMoney(costPerM2, loc, { decimals: 2 }) : "—"}
                </div>
              </div>
              <div className="text-end hidden md:block">
                <div className="text-[10px] text-outline font-sans">{l("Ops", "عمليات")}</div>
                <div className="text-on-surface-variant">{fmtInt(kpi.operations_count)}</div>
              </div>
            </div>

            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                toggleCompare(serial);
              }}
              disabled={!isComparing && compareSerials.length >= MAX_COMPARE}
              className={`h-7 px-2.5 rounded-lg text-[11px] font-medium flex items-center gap-1 border cursor-pointer disabled:opacity-40 ${
                isComparing
                  ? "bg-secondary text-on-secondary border-secondary font-semibold"
                  : "bg-surface-container text-outline border-outline-variant/70 hover:border-secondary hover:text-on-surface"
              }`}
            >
              <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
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
        key={serial}
        role="button"
        tabIndex={0}
        onClick={() => setInspectedSerial(serial)}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            setInspectedSerial(serial);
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
        <div className={`h-1 w-full ${accentBg}`} />
        <div className="p-3.5 space-y-3 flex-1 flex flex-col justify-between">
          {/* Header */}
          <div className="space-y-2.5">
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0 flex-wrap">
                <span className="font-mono text-base font-bold text-secondary" dir="ltr">
                  {serial}
                </span>
                <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${statusBadge}`}>
                  {translateStatus(status, locale)}
                </span>
                {item.breakCount > 0 && (
                  <span
                    title={l("Logged wire break / splice stops", "عدد الانقطاعات / الوصلات المسجلة")}
                    className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-full bg-error/15 text-error text-[10px] font-bold border border-error/30"
                  >
                    <span className="material-symbols-outlined text-[11px]">bolt</span>
                    {item.breakCount}
                  </span>
                )}
              </div>

              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  toggleCompare(serial);
                }}
                disabled={!isComparing && compareSerials.length >= MAX_COMPARE}
                className={`shrink-0 h-7 px-2 rounded-lg text-[11px] font-medium flex items-center gap-1 border transition-colors cursor-pointer disabled:opacity-40 ${
                  isComparing
                    ? "bg-secondary text-on-secondary border-secondary font-semibold"
                    : "bg-surface-container text-outline border-outline-variant/70 hover:border-secondary hover:text-on-surface"
                }`}
              >
                <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
                  {isComparing ? "check_box" : "compare_arrows"}
                </span>
                {isComparing ? l("Added", "مُختار") : l("Compare", "قارن")}
              </button>
            </div>

            {/* Bead Life Progress Bar */}
            <div className="space-y-1">
              <div className="flex items-center justify-between text-[11px] font-mono" dir="ltr">
                <span className="text-on-surface font-semibold">
                  Ø {fmt(kpi.estimated_bead_diameter_mm, 2, "mm")}
                </span>
                <span className="text-outline">
                  {fmt(prediction.lifeRemainingPct, 0)}%{" "}
                  {prediction.estimatedRemainingM2 !== null
                    ? `(~${fmt(prediction.estimatedRemainingM2, 0)} m²)`
                    : ""}
                </span>
              </div>
              <div className="w-full h-1.5 rounded-full bg-surface-container overflow-hidden">
                <div className={`h-full rounded-full ${accentBg}`} style={{ width: `${lifePct}%` }} />
              </div>
            </div>
          </div>

          {/* 4-Metric Mini Grid */}
          <div className="grid grid-cols-2 gap-1.5 bg-surface-container/75 rounded-lg p-2 border border-outline-variant/40">
            <div className="px-1.5 py-1">
              <div className="text-[10px] text-outline uppercase">{l("Total Area", "المساحة")}</div>
              <div className="font-mono text-sm font-bold text-secondary tabular-nums" dir="ltr">
                {fmt(kpi.total_area_m2, 1)} <span className="text-[10px] font-normal text-outline">m²</span>
              </div>
            </div>
            <div className="px-1.5 py-1">
              <div className="flex items-center justify-between gap-1">
                <span className="text-[10px] text-outline uppercase">{l("Wear", "التآكل")}</span>
                {wearDeltaPct !== null && Math.abs(wearDeltaPct) >= 2 && (
                  <span
                    className={`text-[9px] font-mono font-bold ${
                      wearDeltaPct <= 0 ? "text-tertiary" : "text-error"
                    }`}
                    dir="ltr"
                  >
                    {wearDeltaPct > 0 ? "+" : ""}
                    {Math.round(wearDeltaPct)}%
                  </span>
                )}
              </div>
              <div className="font-mono text-sm font-bold text-tertiary tabular-nums" dir="ltr">
                {fmt(kpi.line_per_m2, 2)} <span className="text-[10px] font-normal text-outline">m/m²</span>
              </div>
            </div>
            <div className="px-1.5 py-1 border-t border-outline-variant/30">
              <div className="text-[10px] text-outline uppercase">{l("Cost / m²", "التكلفة / m²")}</div>
              <div className="font-mono text-xs font-semibold text-on-surface tabular-nums" dir="ltr">
                {costPerM2 !== null ? formatMoney(costPerM2, loc, { decimals: 2 }) : "—"}
              </div>
            </div>
            <div className="px-1.5 py-1 border-t border-outline-variant/30">
              <div className="text-[10px] text-outline uppercase">{l("Ops / Hours", "العمليات")}</div>
              <div className="font-mono text-xs font-semibold text-on-surface tabular-nums" dir="ltr">
                {fmtInt(kpi.operations_count)} • {fmt(kpi.total_hours, 0)}h
              </div>
            </div>
          </div>

          {/* Footer */}
          <div className="flex items-center justify-between text-[10px] font-mono text-outline pt-1 border-t border-outline-variant/40">
            <span>{l("Last use:", "آخر استخدام:")}</span>
            <span dir="ltr">{fmtDate(kpi.last_use_at)}</span>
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
              placeholder={l("Search wire serial... (Press /)", "بحث برقم السلك... (اضغط /)")}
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
                  { id: "status", label: l("By Status", "بالحالة"), icon: "flag" },
                  { id: "life_stage", label: l("By Bead Life", "بعمر الخرز"), icon: "battery_charging_full" },
                  { id: "spec", label: l("By Spec", "بالمواصفة"), icon: "straighten" },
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
              onChange={(e) => setFilters((f) => ({ ...f, sort: e.target.value as WireSort }))}
              aria-label={l("Sort wires", "ترتيب الأسلاك")}
              className="h-10 px-3 rounded-xl bg-surface-container-lowest border border-outline-variant text-on-surface text-xs"
            >
              <option value="area_desc">{l("Sort: Highest Area (m²)", "ترتيب: الأعلى مساحة")}</option>
              <option value="wear_asc">{l("Sort: Lowest Wear (m/m²)", "ترتيب: الأوفر في التآكل (m/m²)")}</option>
              <option value="life_desc">{l("Sort: Most Life Remaining", "ترتيب: الأعلى عمراً متبقياً")}</option>
              <option value="ops_desc">{l("Sort: Most Operations", "ترتيب: الأكثر عمليات")}</option>
              <option value="last_use_desc">{l("Sort: Most Recently Used", "ترتيب: الأحدث استخداماً")}</option>
              <option value="serial_asc">{l("Sort: Serial A–Z", "ترتيب: الرقم التسلسلي")}</option>
            </select>
          </div>
        </div>

        {/* Status Quick Pills */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                { id: "ALL", label: l("All Wires", "كل الأسلاك"), count: statusCounts.all },
                { id: "ACTIVE", label: l("Active", "نشط"), count: statusCounts.active },
                { id: "INSPECTION", label: l("Inspection", "فحص"), count: statusCounts.inspection },
                { id: "RETIRED", label: l("Retired", "متقاعد"), count: statusCounts.retired },
              ] as const
            ).map((pill) => {
              const active = filters.status === pill.id;
              return (
                <button
                  key={pill.id}
                  type="button"
                  onClick={() => setFilters((f) => ({ ...f, status: pill.id }))}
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
          </div>
          <span className="text-xs text-outline">
            {l(
              "Click any wire to inspect (↑/↓ to step through) or select 2–4 to compare",
              "اضغط على أي سلك للمعاينة السريعة (↑/↓ للتنقل) أو اختر 2–4 أسلاك للمقارنة"
            )}
          </span>
        </div>
      </div>

      {/* Cards / Feed / Groups */}
      {filtered.length === 0 ? (
        <div className="rounded-2xl bg-surface-container border border-outline-variant/60 py-14 text-center text-sm text-outline">
          {l("No diamond wires match your filter criteria.", "لا توجد أسلاك ماسية مطابقة لمعايير البحث.")}
        </div>
      ) : groupBy === "none" ? (
        <div
          className={
            viewMode === "cards"
              ? "grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3.5"
              : "space-y-2.5"
          }
        >
          {filtered.map(renderWireItem)}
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
                        avg <strong className="text-tertiary">{fmt(group.avgWearPerM2, 2)} m/m²</strong>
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
                      {group.items.map(renderWireItem)}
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
                {l(`Compare Wires (${compareItems.length}/${MAX_COMPARE})`, `مقارنة الأسلاك (${compareItems.length}/${MAX_COMPARE})`)}
              </span>
              {compareItems.map((w) => (
                <span
                  key={w.serial}
                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-secondary/15 text-secondary font-mono text-xs font-semibold"
                  dir="ltr"
                >
                  {w.serial}
                  <button
                    type="button"
                    onClick={() => toggleCompare(w.serial)}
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
                onClick={() => setCompareSerials([])}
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
                  ? l("Select 1 more", "اختر سلكاً آخر")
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
            onClick={() => setInspectedSerial(null)}
            aria-hidden="true"
          />
          <aside className="relative z-10 w-full max-w-lg bg-surface-container-lowest border-s border-outline-variant shadow-2xl flex flex-col h-full overflow-hidden">
            <div className="px-5 py-4 border-b border-outline-variant bg-surface-container flex items-center justify-between gap-2 shrink-0">
              <div className="flex items-center gap-2.5 min-w-0">
                <span className="font-mono text-xl font-bold text-secondary truncate" dir="ltr">
                  {inspectedItem.serial}
                </span>
                <span className="px-2 py-0.5 rounded-full text-[10px] font-bold uppercase border border-outline-variant bg-surface-container-lowest">
                  {translateStatus(inspectedItem.status, locale)}
                </span>
                <span className="text-[11px] font-mono text-outline" dir="ltr">
                  {inspectedIndex + 1} / {filtered.length}
                </span>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  disabled={inspectedIndex <= 0}
                  onClick={() => setInspectedSerial(filtered[inspectedIndex - 1].serial)}
                  className="size-8 rounded-lg bg-surface-container-lowest border border-outline-variant flex items-center justify-center disabled:opacity-35 cursor-pointer"
                >
                  <span className="material-symbols-outlined text-[18px]">keyboard_arrow_up</span>
                </button>
                <button
                  type="button"
                  disabled={inspectedIndex >= filtered.length - 1}
                  onClick={() => setInspectedSerial(filtered[inspectedIndex + 1].serial)}
                  className="size-8 rounded-lg bg-surface-container-lowest border border-outline-variant flex items-center justify-center disabled:opacity-35 cursor-pointer"
                >
                  <span className="material-symbols-outlined text-[18px]">keyboard_arrow_down</span>
                </button>
                <button
                  type="button"
                  onClick={() => setInspectedSerial(null)}
                  className="size-8 rounded-lg bg-surface-container-lowest border border-outline-variant flex items-center justify-center cursor-pointer ms-1"
                >
                  <span className="material-symbols-outlined text-[18px]">close</span>
                </button>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto p-5 space-y-5">
              {/* Bead Life Card */}
              <div className="rounded-xl bg-surface-container p-4 border border-outline-variant/60 space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-bold text-on-surface">
                    {l("Diamond Bead Lifecycle", "عمر الخرز الماسي")}
                  </span>
                  <span className="font-mono font-bold text-secondary" dir="ltr">
                    Ø {fmt(inspectedItem.kpi.estimated_bead_diameter_mm, 2, "mm")} (
                    {fmt(inspectedItem.prediction.lifeRemainingPct, 0)}%)
                  </span>
                </div>
                <div className="w-full h-2.5 rounded-full bg-surface-container-lowest overflow-hidden">
                  <div
                    className={`h-full rounded-full ${
                      inspectedItem.prediction.urgency === "retire"
                        ? "bg-error"
                        : inspectedItem.prediction.urgency === "inspect"
                          ? "bg-warning"
                          : "bg-tertiary"
                    }`}
                    style={{
                      width: `${Math.max(0, Math.min(100, inspectedItem.prediction.lifeRemainingPct ?? 0))}%`,
                    }}
                  />
                </div>
                <div className="flex items-center justify-between text-[11px] text-outline font-mono">
                  <span>
                    {inspectedItem.prediction.estimatedRemainingM2 !== null
                      ? l(
                          `Est. ~${fmt(inspectedItem.prediction.estimatedRemainingM2, 0)} m² remaining`,
                          `المتبقي المقدر: ~${fmt(inspectedItem.prediction.estimatedRemainingM2, 0)} m²`
                        )
                      : l("Insufficient wear data", "بيانات تآكل غير كافية")}
                  </span>
                  <span dir="ltr">
                    {fmt(inspectedItem.kpi.bead_diameter_initial_mm, 2)} →{" "}
                    {fmt(inspectedItem.kpi.bead_diameter_min_mm, 2)} mm
                  </span>
                </div>
              </div>

              {/* 4 KPI Tiles */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                <div className="rounded-xl bg-surface-container p-3 border border-outline-variant/60">
                  <div className="text-[10px] text-outline uppercase">{l("Area", "المساحة")}</div>
                  <div className="mt-1 font-mono text-base font-bold text-secondary" dir="ltr">
                    {fmt(inspectedItem.kpi.total_area_m2, 1)}
                  </div>
                  <div className="text-[10px] text-outline font-mono">m²</div>
                </div>
                <div className="rounded-xl bg-surface-container p-3 border border-outline-variant/60">
                  <div className="text-[10px] text-outline uppercase">{l("Wear", "التآكل")}</div>
                  <div className="mt-1 font-mono text-base font-bold text-tertiary" dir="ltr">
                    {fmt(inspectedItem.kpi.line_per_m2, 2)}
                  </div>
                  <div className="text-[10px] text-outline font-mono">m/m²</div>
                </div>
                <div className="rounded-xl bg-surface-container p-3 border border-outline-variant/60">
                  <div className="text-[10px] text-outline uppercase">{l("Cost/m²", "التكلفة")}</div>
                  <div className="mt-1 font-mono text-base font-bold text-on-surface" dir="ltr">
                    {inspectedItem.costPerM2 !== null
                      ? formatMoney(inspectedItem.costPerM2, loc, { decimals: 2 })
                      : "—"}
                  </div>
                  <div className="text-[10px] text-outline font-mono">/ m²</div>
                </div>
                <div className="rounded-xl bg-surface-container p-3 border border-outline-variant/60">
                  <div className="text-[10px] text-outline uppercase">{l("Avg Rate", "المعدل")}</div>
                  <div className="mt-1 font-mono text-base font-bold text-on-surface" dir="ltr">
                    {fmt(inspectedItem.avgRateM2H, 2)}
                  </div>
                  <div className="text-[10px] text-outline font-mono">m²/h</div>
                </div>
              </div>

              {/* Fleet Benchmark */}
              <div className="rounded-xl border border-outline-variant/60 bg-surface-container/50 p-3.5 space-y-2 text-xs">
                <div className="font-bold text-on-surface flex items-center gap-1.5">
                  <span className="material-symbols-outlined text-[16px] text-secondary">
                    analytics
                  </span>
                  {l("Benchmark vs. Fleet Average", "مقارنة بمتوسط أسطول الأسلاك")}
                </div>
                <div className="grid grid-cols-2 gap-2 font-mono" dir="ltr">
                  <div className="p-2 rounded-lg bg-surface-container-lowest border border-outline-variant/40">
                    <div className="text-[10px] text-outline font-sans">
                      {l("Wear (m/m²) vs Fleet", "التآكل مقابل المتوسط")}
                    </div>
                    <div className="font-bold text-on-surface mt-0.5">
                      {fmt(inspectedItem.kpi.line_per_m2, 2)}{" "}
                      <span className="text-[10px] text-outline font-normal">
                        (avg {fmt(fleetAvgLinePerM2, 2)})
                      </span>
                    </div>
                  </div>
                  <div className="p-2 rounded-lg bg-surface-container-lowest border border-outline-variant/40">
                    <div className="text-[10px] text-outline font-sans">
                      {l("Output (m²) vs Fleet", "الإنتاج مقابل المتوسط")}
                    </div>
                    <div className="font-bold text-on-surface mt-0.5">
                      {fmt(inspectedItem.kpi.total_area_m2, 0)}{" "}
                      <span className="text-[10px] text-outline font-normal">
                        (avg {fmt(avgAreaPerWire, 0)})
                      </span>
                    </div>
                  </div>
                </div>
              </div>

              {/* Metadata */}
              <div className="rounded-xl border border-outline-variant/60 divide-y divide-outline-variant/40 bg-surface-container/40 text-xs">
                <div className="px-3.5 py-2.5 flex justify-between">
                  <span className="text-outline">{l("Specification", "المواصفة")}</span>
                  <span className="font-mono font-semibold text-on-surface" dir="ltr">
                    {inspectedItem.specLabel}
                  </span>
                </div>
                <div className="px-3.5 py-2.5 flex justify-between">
                  <span className="text-outline">{l("Wire Breaks / Splices", "عدد الانقطاعات")}</span>
                  <span
                    className={`font-mono font-bold ${
                      inspectedItem.breakCount > 0 ? "text-error" : "text-tertiary"
                    }`}
                  >
                    {fmtInt(inspectedItem.breakCount)}
                  </span>
                </div>
                <div className="px-3.5 py-2.5 flex justify-between">
                  <span className="text-outline">{l("Operations Count", "عدد العمليات")}</span>
                  <span className="font-mono font-bold text-on-surface">
                    {fmtInt(inspectedItem.kpi.operations_count)}
                  </span>
                </div>
                <div className="px-3.5 py-2.5 flex justify-between">
                  <span className="text-outline">{l("Cutting Hours", "ساعات النشر")}</span>
                  <span className="font-mono text-on-surface" dir="ltr">
                    {fmt(inspectedItem.kpi.total_hours, 2, "h")}
                  </span>
                </div>
                <div className="px-3.5 py-2.5 flex justify-between">
                  <span className="text-outline">{l("Total Line Used", "إجمالي السلك المستهلك")}</span>
                  <span className="font-mono text-on-surface" dir="ltr">
                    {fmt(inspectedItem.kpi.total_line_used_m, 1, "m")}
                  </span>
                </div>
                <div className="px-3.5 py-2.5 flex justify-between">
                  <span className="text-outline">{l("First → Last Use", "أول ← آخر استخدام")}</span>
                  <span className="font-mono text-outline" dir="ltr">
                    {fmtDate(inspectedItem.kpi.first_use_at)} → {fmtDate(inspectedItem.kpi.last_use_at)}
                  </span>
                </div>
              </div>

              {/* Mini Wear Curve (m/m² across recent operations) */}
              {inspectedItem.wearCurve.length >= 2 && (() => {
                const pts = inspectedItem.wearCurve;
                const vals = pts.map((p) => p.linePerM2);
                const minV = Math.min(...vals);
                const maxV = Math.max(...vals);
                const span = Math.max(0.05, maxV - minV);
                const svgW = 360;
                const svgH = 76;
                const pad = 8;
                const coords = pts
                  .map((p, idx) => {
                    const x = pad + (idx / Math.max(1, pts.length - 1)) * (svgW - pad * 2);
                    const y = svgH - pad - ((p.linePerM2 - minV) / span) * (svgH - pad * 2);
                    return `${x.toFixed(1)},${y.toFixed(1)}`;
                  })
                  .join(" ");

                return (
                  <div className="rounded-xl border border-outline-variant/60 bg-surface-container/50 p-3.5 space-y-2">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-bold text-on-surface flex items-center gap-1.5">
                        <span className="material-symbols-outlined text-[16px] text-tertiary">
                          show_chart
                        </span>
                        {l("Wear Curve (m/m² per Cut)", "منحنى التآكل (m/m² عبر العمليات)")}
                      </span>
                      <span className="font-mono text-[10px] text-outline" dir="ltr">
                        {fmt(minV, 2)} – {fmt(maxV, 2)} m/m²
                      </span>
                    </div>
                    <svg
                      viewBox={`0 0 ${svgW} ${svgH}`}
                      className="w-full h-20 rounded-lg bg-surface-container-lowest border border-outline-variant/40"
                      role="img"
                      aria-label={l("Wire wear trend chart", "منحنى تآكل السلك")}
                    >
                      <polyline
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2.2"
                        className="text-tertiary"
                        points={coords}
                      />
                      {pts.map((p, idx) => {
                        const x = pad + (idx / Math.max(1, pts.length - 1)) * (svgW - pad * 2);
                        const y = svgH - pad - ((p.linePerM2 - minV) / span) * (svgH - pad * 2);
                        return (
                          <circle
                            key={p.operationId}
                            cx={x}
                            cy={y}
                            r="3"
                            className="fill-secondary"
                          >
                            <title>
                              #{p.operationId}: {fmt(p.linePerM2, 2, "m/m²")}
                            </title>
                          </circle>
                        );
                      })}
                    </svg>
                  </div>
                );
              })()}

              {/* Recent Operations */}
              {inspectedItem.recentOps.length > 0 && (
                <div className="space-y-2">
                  <div className="text-xs font-bold text-on-surface uppercase tracking-wide flex items-center gap-1.5">
                    <span className="material-symbols-outlined text-[16px] text-secondary">
                      history
                    </span>
                    {l(
                      `Recent Operations (${inspectedItem.recentOps.length})`,
                      `آخر العمليات (${inspectedItem.recentOps.length})`
                    )}
                  </div>
                  <div className="space-y-1.5">
                    {inspectedItem.recentOps.map((op) => (
                      <Link
                        key={op.operationId}
                        href={`/dashboard/operations/${op.operationId}`}
                        className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-surface-container border border-outline-variant/60 hover:border-secondary transition-colors text-xs"
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <span className="font-mono font-bold text-secondary" dir="ltr">
                              #{op.operationId}
                            </span>
                            <span className="font-semibold text-on-surface truncate">
                              {op.stoneNames || "—"}
                            </span>
                          </div>
                          <div className="text-[10px] font-mono text-outline" dir="ltr">
                            {fmtDate(op.startedAt)}
                          </div>
                        </div>
                        <div className="text-end font-mono shrink-0" dir="ltr">
                          <div className="font-bold text-on-surface">{fmt(op.areaM2, 1, "m²")}</div>
                          <div className="text-[10px] text-tertiary">
                            {fmt(op.linePerM2, 2, "m/m²")}
                          </div>
                        </div>
                      </Link>
                    ))}
                  </div>
                </div>
              )}

              {/* Admin Inline Edit */}
              {canManage && rawWireMap[inspectedItem.serial] && (
                <div className="rounded-xl border border-outline-variant/60 bg-surface-container p-3.5 space-y-2">
                  <div className="text-xs font-bold text-on-surface">
                    {l("Manage Wire Record", "إدارة بيانات السلك")}
                  </div>
                  <WireInlineEditForm
                    wire={rawWireMap[inspectedItem.serial]}
                    operationsCount={inspectedItem.kpi.operations_count ?? 0}
                  />
                </div>
              )}
            </div>

            <div className="px-5 py-3.5 border-t border-outline-variant bg-surface-container flex flex-wrap items-center justify-between gap-2 shrink-0">
              <Link
                href={`/dashboard/operations?wire=${encodeURIComponent(inspectedItem.serial)}`}
                className="h-9 px-3 rounded-lg bg-surface-container-lowest border border-outline-variant hover:border-secondary text-xs font-semibold text-on-surface flex items-center gap-1.5"
              >
                <span className="material-symbols-outlined text-[16px]">filter_alt</span>
                {l("All Wire Ops", "عمليات السلك")}
              </Link>
              <Link
                href={`/dashboard/wires/${encodeURIComponent(inspectedItem.serial)}`}
                className="h-9 px-4 rounded-lg bg-secondary text-on-secondary text-xs font-semibold flex items-center gap-1.5"
              >
                <span>{l("Full Wire Profile", "صفحة السلك الكاملة")}</span>
                <span className="material-symbols-outlined text-[16px] rtl:rotate-180">
                  arrow_forward
                </span>
              </Link>
            </div>
          </aside>
        </div>
      )}

      {/* Side-by-Side Wire Comparison Modal */}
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
                  {l("Side-by-Side Diamond Wire Comparison", "مقارنة الأسلاك الماسية جنباً إلى جنب")}
                </h2>
                <p className="text-xs text-outline">
                  {l(
                    "Highlights lowest wear (m/m²), lowest cost/m², highest cumulative area, and most remaining bead life.",
                    "يميز تلقائياً الأقل تآكلاً (m/m²)، الأقل تكلفة لكل متر، الأعلى مساحة منشورة، والأطول عمراً متبقياً."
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
                {compareItems.map((w) => {
                  const isBestWear = compareItems.length > 1 && highlights.lowestWearSerial === w.serial;
                  const isBestCost = compareItems.length > 1 && highlights.lowestCostSerial === w.serial;
                  const isBestArea = compareItems.length > 1 && highlights.highestAreaSerial === w.serial;
                  const isBestLife = compareItems.length > 1 && highlights.highestLifeSerial === w.serial;

                  return (
                    <div
                      key={w.serial}
                      className="rounded-xl border border-outline-variant bg-surface-container/60 flex flex-col overflow-hidden"
                    >
                      <div className="p-3.5 bg-surface-container border-b border-outline-variant/60 flex items-center justify-between gap-2">
                        <div>
                          <div className="font-mono text-lg font-bold text-secondary" dir="ltr">
                            {w.serial}
                          </div>
                          <div className="text-[11px] text-outline">
                            {translateStatus(w.status, locale)} • {fmtInt(w.kpi.operations_count)}{" "}
                            {l("ops", "عملية")}
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => toggleCompare(w.serial)}
                          className="size-7 rounded-lg hover:bg-error/15 text-outline hover:text-error flex items-center justify-center cursor-pointer"
                        >
                          <span className="material-symbols-outlined text-[16px]">close</span>
                        </button>
                      </div>

                      <div className="p-3.5 space-y-2.5 flex-1 text-xs">
                        <div
                          className={`rounded-lg p-2.5 border ${
                            isBestWear ? "bg-tertiary/12 border-tertiary/45" : "bg-surface-container-lowest border-outline-variant/50"
                          }`}
                        >
                          <div className="flex justify-between items-center">
                            <span className="text-[10px] text-outline uppercase">{l("Wear Rate", "معدل التآكل")}</span>
                            {isBestWear && (
                              <span className="px-1.5 py-0.5 rounded bg-tertiary text-on-tertiary text-[9px] font-bold">
                                {l("Lowest", "الأوفر")}
                              </span>
                            )}
                          </div>
                          <div className="mt-0.5 font-mono text-base font-bold text-tertiary" dir="ltr">
                            {fmt(w.kpi.line_per_m2, 2, "m/m²")}
                          </div>
                        </div>

                        <div
                          className={`rounded-lg p-2.5 border ${
                            isBestCost ? "bg-tertiary/12 border-tertiary/45" : "bg-surface-container-lowest border-outline-variant/50"
                          }`}
                        >
                          <div className="flex justify-between items-center">
                            <span className="text-[10px] text-outline uppercase">{l("Est. Cost / m²", "التكلفة / m²")}</span>
                            {isBestCost && (
                              <span className="px-1.5 py-0.5 rounded bg-tertiary text-on-tertiary text-[9px] font-bold">
                                {l("Cheapest", "الأرخص")}
                              </span>
                            )}
                          </div>
                          <div className="mt-0.5 font-mono text-base font-bold text-on-surface" dir="ltr">
                            {w.costPerM2 !== null ? formatMoney(w.costPerM2, loc, { decimals: 2 }) : "—"}
                          </div>
                        </div>

                        <div
                          className={`rounded-lg p-2.5 border ${
                            isBestArea ? "bg-secondary/12 border-secondary/45" : "bg-surface-container-lowest border-outline-variant/50"
                          }`}
                        >
                          <div className="flex justify-between items-center">
                            <span className="text-[10px] text-outline uppercase">{l("Total Area", "المساحة الكلية")}</span>
                            {isBestArea && (
                              <span className="px-1.5 py-0.5 rounded bg-secondary text-on-secondary text-[9px] font-bold">
                                {l("Highest", "الأعلى")}
                              </span>
                            )}
                          </div>
                          <div className="mt-0.5 font-mono text-base font-bold text-secondary" dir="ltr">
                            {fmt(w.kpi.total_area_m2, 1, "m²")}
                          </div>
                        </div>

                        <div
                          className={`rounded-lg p-2.5 border ${
                            isBestLife ? "bg-tertiary/12 border-tertiary/45" : "bg-surface-container-lowest border-outline-variant/50"
                          }`}
                        >
                          <div className="flex justify-between items-center">
                            <span className="text-[10px] text-outline uppercase">{l("Bead Life Left", "العمر المتبقي")}</span>
                            {isBestLife && (
                              <span className="px-1.5 py-0.5 rounded bg-tertiary text-on-tertiary text-[9px] font-bold">
                                {l("Best", "الأطول")}
                              </span>
                            )}
                          </div>
                          <div className="mt-0.5 font-mono text-base font-bold text-on-surface" dir="ltr">
                            {fmt(w.prediction.lifeRemainingPct, 0)}% · Ø{fmt(w.kpi.estimated_bead_diameter_mm, 2, "mm")}
                          </div>
                        </div>

                        <div className="pt-2 border-t border-outline-variant/40 space-y-1 text-[11px] font-mono">
                          <div className="flex justify-between">
                            <span className="text-outline font-sans">{l("Breaks", "الانقطاعات")}</span>
                            <span className={w.breakCount > 0 ? "text-error font-bold" : "text-tertiary"}>
                              {fmtInt(w.breakCount)}
                            </span>
                          </div>
                          <div className="flex justify-between">
                            <span className="text-outline font-sans">{l("Spec", "المواصفة")}</span>
                            <span dir="ltr">{w.specLabel}</span>
                          </div>
                          <div className="flex justify-between">
                            <span className="text-outline font-sans">{l("Hours", "الساعات")}</span>
                            <span>{fmt(w.kpi.total_hours, 1, "h")}</span>
                          </div>
                          <div className="flex justify-between">
                            <span className="text-outline font-sans">{l("Avg Rate", "المعدل")}</span>
                            <span>{fmt(w.avgRateM2H, 2, "m²/h")}</span>
                          </div>
                          <div className="flex justify-between">
                            <span className="text-outline font-sans">{l("Line Used", "السلك المستهلك")}</span>
                            <span>{fmt(w.kpi.total_line_used_m, 1, "m")}</span>
                          </div>
                        </div>
                      </div>

                      <div className="px-3.5 py-2.5 border-t border-outline-variant/50 bg-surface-container">
                        <Link
                          href={`/dashboard/wires/${encodeURIComponent(w.serial)}`}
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
