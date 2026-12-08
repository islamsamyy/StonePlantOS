"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { fmt, fmtDate, fmtInt } from "@/lib/kpi";
import { formatMoney, type LocalizationConfig } from "@/lib/platform-config";
import {
  computeOrderComparisonHighlights,
  computeOrderUrgency,
  DEFAULT_ORDER_FILTERS,
  filterAndSortOrders,
  groupOrders,
  type OrderFilters,
  type OrderGroupBy,
  type OrderLineExplorerItem,
  type OrderSort,
  type OrderUrgency,
  type OrderViewMode,
} from "@/lib/orders-explorer";
import { useLocale } from "@/app/components/LocaleProvider";
import { createL, translateStatus } from "@/lib/i18n";
import {
  DeleteOrderLineButton,
  OrderLineEditAndDeleteControls,
  OrderStatusControl,
  type OrderLineRecord,
} from "../OrderWorkbenchPanels";

interface OrdersExplorerProps {
  items: OrderLineExplorerItem[];
  rawLineMap: Record<number, OrderLineRecord>;
  stones: Array<{ id: number; name: string }>;
  canManageOrders: boolean;
  loc: LocalizationConfig;
  referenceDateIso: string;
}

const MAX_COMPARE = 4;

export function OrdersExplorer({
  items,
  rawLineMap,
  stones,
  canManageOrders,
  loc,
  referenceDateIso,
}: OrdersExplorerProps) {
  const { locale } = useLocale();
  const l = createL(locale);

  const [filters, setFilters] = useState<OrderFilters>(DEFAULT_ORDER_FILTERS);
  const [viewMode, setViewMode] = useState<OrderViewMode>("cards");
  const [groupBy, setGroupBy] = useState<OrderGroupBy>("none");
  const [collapsedGroups, setCollapsedGroups] = useState<Record<string, boolean>>({});
  const [inspectedLineId, setInspectedLineId] = useState<number | null>(null);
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

  const urgencyCounts = useMemo(() => {
    const base = filterAndSortOrders(
      items,
      { ...filters, urgency: "ALL" },
      referenceDateIso
    );
    const counts = { all: base.length, overdue: 0, due_soon: 0, on_track: 0, fulfilled: 0, no_date: 0 };
    for (const item of base) {
      const { urgency } = computeOrderUrgency(item, referenceDateIso);
      counts[urgency] += 1;
    }
    return counts;
  }, [items, filters, referenceDateIso]);

  const filtered = useMemo(
    () => filterAndSortOrders(items, filters, referenceDateIso),
    [items, filters, referenceDateIso]
  );

  const groups = useMemo(
    () =>
      groupOrders(filtered, groupBy, {
        noDueDate: l("No Due Date", "بدون موعد تسليم"),
        unknownCustomer: l("Unknown Customer", "عميل غير محدد"),
        statusLabel: (s) => translateStatus(s, locale),
      }),
    [filtered, groupBy, l, locale]
  );

  const inspectedIndex = useMemo(
    () => (inspectedLineId !== null ? filtered.findIndex((o) => o.lineId === inspectedLineId) : -1),
    [filtered, inspectedLineId]
  );
  const inspectedItem = inspectedIndex >= 0 ? filtered[inspectedIndex] : null;

  useEffect(() => {
    if (!inspectedItem) return;
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const tag = target?.tagName?.toLowerCase();
      if (tag === "input" || tag === "select" || tag === "textarea" || target?.isContentEditable) {
        if (e.key === "Escape") setInspectedLineId(null);
        return;
      }
      if (e.key === "Escape") {
        e.preventDefault();
        setInspectedLineId(null);
      } else if ((e.key === "ArrowUp" || e.key === "k") && inspectedIndex > 0) {
        e.preventDefault();
        setInspectedLineId(filtered[inspectedIndex - 1].lineId);
      } else if ((e.key === "ArrowDown" || e.key === "j") && inspectedIndex < filtered.length - 1) {
        e.preventDefault();
        setInspectedLineId(filtered[inspectedIndex + 1].lineId);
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
    const map = new Map(items.map((i) => [i.lineId, i]));
    return compareIds
      .map((id) => map.get(id))
      .filter((x): x is OrderLineExplorerItem => Boolean(x));
  }, [items, compareIds]);

  const highlights = useMemo(
    () => computeOrderComparisonHighlights(compareItems),
    [compareItems]
  );

  const toggleCompare = (lineId: number) => {
    setCompareIds((prev) => {
      if (prev.includes(lineId)) return prev.filter((x) => x !== lineId);
      if (prev.length >= MAX_COMPARE) return prev;
      return [...prev, lineId];
    });
  };

  const compareGroup = (groupItems: OrderLineExplorerItem[]) => {
    const ids = groupItems.slice(0, MAX_COMPARE).map((o) => o.lineId);
    setCompareIds(ids);
    if (ids.length >= 2) setCompareOpen(true);
  };

  const urgencyStyle = (u: OrderUrgency) => {
    switch (u) {
      case "overdue":
        return {
          accent: "bg-error",
          borderS: "border-s-error",
          badge: "bg-error/15 text-error border-error/35",
          bar: "bg-error",
        };
      case "due_soon":
        return {
          accent: "bg-warning",
          borderS: "border-s-warning",
          badge: "bg-warning-container text-warning border-warning/35",
          bar: "bg-warning",
        };
      case "fulfilled":
        return {
          accent: "bg-tertiary",
          borderS: "border-s-tertiary",
          badge: "bg-tertiary/15 text-tertiary border-tertiary/35",
          bar: "bg-tertiary",
        };
      default:
        return {
          accent: "bg-secondary",
          borderS: "border-s-secondary",
          badge: "bg-secondary/15 text-secondary border-secondary/35",
          bar: "bg-secondary",
        };
    }
  };

  const renderOrderItem = (item: OrderLineExplorerItem) => {
    const { urgency, daysUntilDue } = computeOrderUrgency(item, referenceDateIso);
    const us = urgencyStyle(urgency);
    const isSelected = inspectedLineId === item.lineId;
    const isComparing = compareIds.includes(item.lineId);

    const dueLabel =
      urgency === "fulfilled"
        ? l("Fulfilled", "مكتمل")
        : urgency === "overdue" && daysUntilDue !== null
          ? l(`Overdue ${Math.abs(daysUntilDue)}d`, `متأخر ${Math.abs(daysUntilDue)} يوم`)
          : urgency === "due_soon" && daysUntilDue !== null
            ? l(`Due in ${daysUntilDue}d`, `متبقي ${daysUntilDue} يوم`)
            : item.dueDate ?? l("No due date", "بدون موعد");

    if (viewMode === "feed") {
      return (
        <article
          key={item.lineId}
          role="button"
          tabIndex={0}
          onClick={() => setInspectedLineId(item.lineId)}
          onKeyDown={(e) => {
            if (e.key === "Enter" || e.key === " ") {
              e.preventDefault();
              setInspectedLineId(item.lineId);
            }
          }}
          className={`flex flex-col lg:flex-row lg:items-center justify-between gap-3 px-4 py-3 rounded-xl border border-s-4 ${us.borderS} bg-surface-container-lowest transition-all cursor-pointer ${
            isSelected
              ? "border-secondary ring-2 ring-secondary/30"
              : "border-outline-variant/70 hover:border-secondary/60"
          }`}
        >
          <div className="flex flex-wrap items-center gap-3 min-w-0 flex-1">
            <span className="font-mono text-sm font-bold text-secondary" dir="ltr">
              {item.orderNumber}
            </span>
            <span className="text-sm font-bold text-on-surface">{item.customerName}</span>
            <span className="text-xs text-outline">
              {item.stoneName} ({item.thicknessMm}mm)
            </span>
            <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${us.badge}`}>
              {dueLabel}
            </span>
          </div>

          <div className="flex flex-wrap items-center justify-between lg:justify-end gap-4 shrink-0">
            <div className="flex items-center gap-3 font-mono text-xs tabular-nums" dir="ltr">
              <div className="w-24">
                <div className="flex justify-between text-[10px]">
                  <span className="text-secondary font-bold">{fmt(item.allocatedAreaM2, 0)}</span>
                  <span className="text-outline">/ {fmt(item.requiredAreaM2, 0)} m²</span>
                </div>
                <div className="w-full h-1.5 rounded-full bg-surface-container mt-0.5 overflow-hidden">
                  <div className={`h-full rounded-full ${us.bar}`} style={{ width: `${item.fulfillmentPct}%` }} />
                </div>
              </div>
              <div className="text-end hidden sm:block">
                <div className="text-[10px] text-outline font-sans">{l("Value", "القيمة")}</div>
                <div className="font-bold text-on-surface">
                  {formatMoney(item.lineValue, loc, { decimals: 0 })}
                </div>
              </div>
            </div>

            <div className="flex items-center gap-1.5">
              <Link
                href={`/dashboard/orders/${item.orderId}/print`}
                onClick={(e) => e.stopPropagation()}
                title={l("Print PDF", "طباعة PDF")}
                className="h-7 px-2 rounded-lg bg-surface-container border border-outline-variant hover:border-secondary text-[11px] font-bold flex items-center gap-1"
              >
                <span className="material-symbols-outlined text-[14px]">print</span>
                PDF
              </Link>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  toggleCompare(item.lineId);
                }}
                disabled={!isComparing && compareIds.length >= MAX_COMPARE}
                className={`h-7 px-2 rounded-lg text-[11px] font-medium flex items-center gap-1 border cursor-pointer disabled:opacity-40 ${
                  isComparing
                    ? "bg-secondary text-on-secondary border-secondary font-semibold"
                    : "bg-surface-container text-outline border-outline-variant/70 hover:border-secondary hover:text-on-surface"
                }`}
              >
                <span className="material-symbols-outlined text-[14px]">
                  {isComparing ? "check_box" : "compare_arrows"}
                </span>
              </button>
            </div>
          </div>
        </article>
      );
    }

    return (
      <article
        key={item.lineId}
        role="button"
        tabIndex={0}
        onClick={() => setInspectedLineId(item.lineId)}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            setInspectedLineId(item.lineId);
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
        <div className={`h-1 w-full ${us.accent}`} />
        <div className="p-3.5 space-y-3 flex-1 flex flex-col justify-between">
          <div className="space-y-2">
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-2 flex-wrap min-w-0">
                <span className="font-mono text-sm font-bold text-secondary" dir="ltr">
                  {item.orderNumber}
                </span>
                <span className="px-2 py-0.5 rounded-full text-[10px] font-bold uppercase bg-surface-container border border-outline-variant/70 text-on-surface-variant">
                  {translateStatus(item.orderStatus, locale)}
                </span>
              </div>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  toggleCompare(item.lineId);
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

            <div>
              <h3 className="text-sm font-bold text-on-surface truncate">{item.customerName}</h3>
              <p className="text-xs text-outline truncate mt-0.5">
                {item.stoneName} · <span className="font-mono">{item.thicknessMm} mm</span>
              </p>
            </div>
          </div>

          {/* Fulfillment Progress */}
          <div className="space-y-1.5 bg-surface-container/75 rounded-lg p-2.5 border border-outline-variant/40">
            <div className="flex items-center justify-between text-xs font-mono" dir="ltr">
              <span className="font-bold text-secondary">
                {fmt(item.allocatedAreaM2, 1)} / {fmt(item.requiredAreaM2, 1)} m²
              </span>
              <span className="font-bold text-tertiary">{fmt(item.fulfillmentPct, 0)}%</span>
            </div>
            <div className="w-full h-2 rounded-full bg-surface-container-lowest overflow-hidden">
              <div
                className={`h-full rounded-full transition-all ${us.bar}`}
                style={{ width: `${Math.min(100, item.fulfillmentPct)}%` }}
              />
            </div>
            <div className="flex items-center justify-between text-[10px] text-outline font-mono">
              <span>
                {l("Value:", "القيمة:")}{" "}
                <strong className="text-on-surface">
                  {formatMoney(item.lineValue, loc, { decimals: 0 })}
                </strong>
              </span>
              <span>
                {item.allocations.length} {l("ops linked", "عملية مرتبطة")}
              </span>
            </div>
          </div>

          {/* Footer: Due Badge & Quick Print */}
          <div className="flex items-center justify-between gap-2 pt-1 border-t border-outline-variant/40">
            <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${us.badge}`}>
              {dueLabel}
            </span>
            <Link
              href={`/dashboard/orders/${item.orderId}/print`}
              onClick={(e) => e.stopPropagation()}
              className="inline-flex items-center gap-1 text-[11px] font-bold text-secondary hover:underline"
            >
              <span className="material-symbols-outlined text-[14px]">print</span>
              {l("Print PDF", "طباعة")}
            </Link>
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
              placeholder={l(
                "Search order #, customer, or stone... (Press /)",
                "بحث برقم الطلب أو العميل أو الحجر... (اضغط /)"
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
            <div className="inline-flex items-center rounded-xl bg-surface-container-lowest border border-outline-variant p-1">
              {(
                [
                  { id: "none", label: l("Flat", "مباشر"), icon: "apps" },
                  { id: "status", label: l("By Status", "بالحالة"), icon: "flag" },
                  { id: "customer", label: l("By Customer", "بالعميل"), icon: "business" },
                  { id: "due_week", label: l("By Due Week", "بأسبوع التسليم"), icon: "event" },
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
              onChange={(e) => setFilters((f) => ({ ...f, sort: e.target.value as OrderSort }))}
              aria-label={l("Sort orders", "ترتيب الطلبات")}
              className="h-10 px-3 rounded-xl bg-surface-container-lowest border border-outline-variant text-on-surface text-xs"
            >
              <option value="due_asc">{l("Sort: Earliest Due Date", "ترتيب: أقرب موعد تسليم")}</option>
              <option value="fulfillment_asc">{l("Sort: Lowest Fulfillment %", "ترتيب: الأقل إنجازاً")}</option>
              <option value="value_desc">{l("Sort: Highest Value", "ترتيب: الأعلى قيمة")}</option>
              <option value="target_desc">{l("Sort: Largest Target m²", "ترتيب: الأكبر مساحة")}</option>
              <option value="newest">{l("Sort: Newest First", "ترتيب: الأحدث أولاً")}</option>
            </select>
          </div>
        </div>

        {/* Urgency Quick Pills */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                { id: "ALL", label: l("All Lines", "كل البنود"), count: urgencyCounts.all },
                { id: "overdue", label: l("Overdue", "متأخرة"), count: urgencyCounts.overdue },
                { id: "due_soon", label: l("Due ≤ 7d", "خلال 7 أيام"), count: urgencyCounts.due_soon },
                { id: "on_track", label: l("On Track", "في الموعد"), count: urgencyCounts.on_track },
                { id: "fulfilled", label: l("Fulfilled", "مكتملة"), count: urgencyCounts.fulfilled },
              ] as Array<{ id: "ALL" | OrderUrgency; label: string; count: number }>
            ).map((pill) => {
              const active = filters.urgency === pill.id;
              return (
                <button
                  key={pill.id}
                  type="button"
                  onClick={() => setFilters((f) => ({ ...f, urgency: pill.id }))}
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
              "Click any order to view linked cut operations & print PDF (↑/↓ to navigate)",
              "اضغط على أي طلب لمعاينة العمليات المرتبطة وطباعة PDF (↑/↓ للتنقل)"
            )}
          </span>
        </div>
      </div>

      {/* Content */}
      {filtered.length === 0 ? (
        <div className="rounded-2xl bg-surface-container border border-outline-variant/60 py-14 text-center text-sm text-outline">
          {l(
            "No order lines match your current filter.",
            "لا توجد بنود طلبات مطابقة للبحث الحالي."
          )}
        </div>
      ) : groupBy === "none" ? (
        <div
          className={
            viewMode === "cards"
              ? "grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3.5"
              : "space-y-2.5"
          }
        >
          {filtered.map(renderOrderItem)}
        </div>
      ) : (
        <div className="space-y-4">
          {groups.map((group) => {
            const collapsed = Boolean(collapsedGroups[group.key]);
            const groupPct =
              group.totalTargetM2 > 0
                ? Math.min(100, (group.totalAllocatedM2 / group.totalTargetM2) * 100)
                : 0;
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
                        <strong className="text-secondary">{fmt(group.totalAllocatedM2, 0)}</strong> /{" "}
                        {fmt(group.totalTargetM2, 0)} m² ({fmt(groupPct, 0)}%)
                      </span>
                      <span className="hidden sm:inline font-bold text-on-surface">
                        {formatMoney(group.totalValue, loc, { decimals: 0 })}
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
                      {group.items.map(renderOrderItem)}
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
                {l(`Compare Orders (${compareItems.length}/${MAX_COMPARE})`, `مقارنة الطلبات (${compareItems.length}/${MAX_COMPARE})`)}
              </span>
              {compareItems.map((o) => (
                <span
                  key={o.lineId}
                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-secondary/15 text-secondary font-mono text-xs font-semibold"
                  dir="ltr"
                >
                  {o.orderNumber}
                  <button
                    type="button"
                    onClick={() => toggleCompare(o.lineId)}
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
                  ? l("Select 1 more", "اختر طلباً آخر")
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
            onClick={() => setInspectedLineId(null)}
            aria-hidden="true"
          />
          <aside className="relative z-10 w-full max-w-lg bg-surface-container-lowest border-s border-outline-variant shadow-2xl flex flex-col h-full overflow-hidden">
            <div className="px-5 py-4 border-b border-outline-variant bg-surface-container flex items-center justify-between gap-2 shrink-0">
              <div className="flex items-center gap-2.5 min-w-0">
                <span className="font-mono text-lg font-bold text-secondary" dir="ltr">
                  {inspectedItem.orderNumber}
                </span>
                <span className="px-2 py-0.5 rounded-full text-[10px] font-bold uppercase bg-surface-container-lowest border border-outline-variant">
                  {translateStatus(inspectedItem.orderStatus, locale)}
                </span>
                <span className="text-[11px] font-mono text-outline" dir="ltr">
                  {inspectedIndex + 1} / {filtered.length}
                </span>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  disabled={inspectedIndex <= 0}
                  onClick={() => setInspectedLineId(filtered[inspectedIndex - 1].lineId)}
                  className="size-8 rounded-lg bg-surface-container-lowest border border-outline-variant flex items-center justify-center disabled:opacity-35 cursor-pointer"
                >
                  <span className="material-symbols-outlined text-[18px]">keyboard_arrow_up</span>
                </button>
                <button
                  type="button"
                  disabled={inspectedIndex >= filtered.length - 1}
                  onClick={() => setInspectedLineId(filtered[inspectedIndex + 1].lineId)}
                  className="size-8 rounded-lg bg-surface-container-lowest border border-outline-variant flex items-center justify-center disabled:opacity-35 cursor-pointer"
                >
                  <span className="material-symbols-outlined text-[18px]">keyboard_arrow_down</span>
                </button>
                <button
                  type="button"
                  onClick={() => setInspectedLineId(null)}
                  className="size-8 rounded-lg bg-surface-container-lowest border border-outline-variant flex items-center justify-center cursor-pointer ms-1"
                >
                  <span className="material-symbols-outlined text-[18px]">close</span>
                </button>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto p-5 space-y-5">
              <div>
                <h2 className="text-lg font-bold text-on-surface">{inspectedItem.customerName}</h2>
                <p className="text-xs text-outline mt-0.5">
                  {inspectedItem.stoneName} · {inspectedItem.thicknessMm} mm ·{" "}
                  {l("Due:", "التسليم:")} <span className="font-mono">{inspectedItem.dueDate ?? "—"}</span>
                </p>
              </div>

              {/* Progress Card */}
              <div className="rounded-xl bg-surface-container p-4 border border-outline-variant/60 space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-bold text-on-surface">
                    {l("Fulfillment Progress", "نسبة الإنجاز والتغطية")}
                  </span>
                  <span className="font-mono font-bold text-tertiary" dir="ltr">
                    {fmt(inspectedItem.fulfillmentPct, 1)}%
                  </span>
                </div>
                <div className="w-full h-2.5 rounded-full bg-surface-container-lowest overflow-hidden">
                  <div
                    className="h-full rounded-full bg-tertiary"
                    style={{ width: `${Math.min(100, inspectedItem.fulfillmentPct)}%` }}
                  />
                </div>
                <div className="grid grid-cols-3 gap-2 pt-1 font-mono text-xs" dir="ltr">
                  <div>
                    <div className="text-[10px] text-outline font-sans">{l("Target", "المطلوب")}</div>
                    <div className="font-bold text-on-surface">{fmt(inspectedItem.requiredAreaM2, 1)} m²</div>
                  </div>
                  <div>
                    <div className="text-[10px] text-outline font-sans">{l("Allocated", "المخصص")}</div>
                    <div className="font-bold text-secondary">{fmt(inspectedItem.allocatedAreaM2, 1)} m²</div>
                  </div>
                  <div>
                    <div className="text-[10px] text-outline font-sans">{l("Remaining", "المتبقي")}</div>
                    <div className="font-bold text-warning">{fmt(inspectedItem.remainingAreaM2, 1)} m²</div>
                  </div>
                </div>
              </div>

              {/* Financial */}
              <div className="rounded-xl border border-outline-variant/60 divide-y divide-outline-variant/40 bg-surface-container/40 text-xs">
                <div className="px-3.5 py-2.5 flex justify-between">
                  <span className="text-outline">{l("Line Value", "قيمة البند")}</span>
                  <span className="font-mono font-bold text-on-surface" dir="ltr">
                    {formatMoney(inspectedItem.lineValue, loc, { decimals: 0 })}
                  </span>
                </div>
                <div className="px-3.5 py-2.5 flex justify-between">
                  <span className="text-outline">{l("Unit Price / m²", "سعر المتر")}</span>
                  <span className="font-mono text-on-surface" dir="ltr">
                    {formatMoney(inspectedItem.unitPricePerM2, loc, { decimals: 2 })}
                  </span>
                </div>
              </div>

              {/* Linked Cut Operations */}
              <div className="space-y-2">
                <div className="text-xs font-bold text-on-surface uppercase tracking-wide flex items-center gap-1.5">
                  <span className="material-symbols-outlined text-[16px] text-secondary">
                    precision_manufacturing
                  </span>
                  {l(
                    `Linked Cut Operations (${inspectedItem.allocations.length})`,
                    `عمليات النشر المرتبطة (${inspectedItem.allocations.length})`
                  )}
                </div>
                {inspectedItem.allocations.length === 0 ? (
                  <div className="rounded-xl border border-outline-variant/50 bg-surface-container/40 p-3 text-xs text-outline">
                    {l(
                      "No operations allocated to this order line yet.",
                      "لم يتم تخصيص عمليات نشر لهذا البند بعد."
                    )}
                  </div>
                ) : (
                  <div className="space-y-2">
                    {inspectedItem.allocations.map((al) => (
                      <Link
                        key={al.id}
                        href={`/dashboard/operations/${al.operationId}`}
                        className="flex items-center justify-between gap-2 p-3 rounded-xl bg-surface-container border border-outline-variant/60 hover:border-secondary transition-colors text-xs"
                      >
                        <div>
                          <div className="font-mono font-bold text-secondary" dir="ltr">
                            {l(`OP #${al.operationId}`, `عملية #${al.operationId}`)}
                          </div>
                          <div className="text-[10px] font-mono text-outline" dir="ltr">
                            {fmtDate(al.allocatedAt)}
                          </div>
                        </div>
                        <div className="text-end font-mono" dir="ltr">
                          <div className="font-bold text-on-surface">
                            {fmt(al.allocatedAreaM2, 1, "m²")}
                          </div>
                          {al.allocatedSlabs !== null && (
                            <div className="text-[10px] text-outline">
                              {fmtInt(al.allocatedSlabs)} {l("slabs", "لوح")}
                            </div>
                          )}
                        </div>
                      </Link>
                    ))}
                  </div>
                )}
              </div>

              {/* Admin Controls */}
              {canManageOrders && rawLineMap[inspectedItem.lineId] && (
                <div className="rounded-xl border border-outline-variant/60 bg-surface-container p-3.5 space-y-3">
                  <div className="text-xs font-bold text-on-surface">
                    {l("Order Status & Line Management", "تحديث حالة الطلب وإدارة البند")}
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <OrderStatusControl
                      orderId={inspectedItem.orderId}
                      currentStatus={inspectedItem.orderStatus}
                    />
                    <OrderLineEditAndDeleteControls
                      line={rawLineMap[inspectedItem.lineId]}
                      orderNumber={inspectedItem.orderNumber}
                      dueDate={inspectedItem.dueDate}
                      stones={stones}
                      currencySymbol={loc.currency_symbol}
                      canDeleteOrder={inspectedItem.allocatedAreaM2 === 0}
                    />
                    {inspectedItem.allocatedAreaM2 === 0 && (
                      <DeleteOrderLineButton lineId={inspectedItem.lineId} />
                    )}
                  </div>
                </div>
              )}
            </div>

            <div className="px-5 py-3.5 border-t border-outline-variant bg-surface-container flex flex-wrap items-center justify-between gap-2 shrink-0">
              <Link
                href={`/dashboard/operations?stone=${encodeURIComponent(inspectedItem.stoneName)}`}
                className="h-9 px-3 rounded-lg bg-surface-container-lowest border border-outline-variant hover:border-secondary text-xs font-semibold text-on-surface flex items-center gap-1.5"
              >
                <span className="material-symbols-outlined text-[16px]">filter_alt</span>
                {l("Matching Stone Ops", "عمليات هذا الحجر")}
              </Link>
              <Link
                href={`/dashboard/orders/${inspectedItem.orderId}/print`}
                className="h-9 px-4 rounded-lg bg-secondary text-on-secondary text-xs font-semibold flex items-center gap-1.5"
              >
                <span className="material-symbols-outlined text-[16px]">print</span>
                {l("Print Proforma & Packing PDF", "طباعة الفاتورة وقائمة التعبئة")}
              </Link>
            </div>
          </aside>
        </div>
      )}

      {/* Compare Modal */}
      {compareOpen && compareItems.length > 0 && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4" role="dialog" aria-modal="true">
          <div
            className="fixed inset-0 bg-black/55 backdrop-blur-[2px]"
            onClick={() => setCompareOpen(false)}
            aria-hidden="true"
          />
          <div className="relative z-10 w-full max-w-6xl max-h-[90vh] rounded-2xl bg-surface-container-lowest border border-outline-variant shadow-2xl flex flex-col overflow-hidden">
            <div className="px-5 py-4 border-b border-outline-variant bg-surface-container flex items-center justify-between gap-3">
              <h2 className="text-base font-bold text-on-surface">
                {l("Side-by-Side Order Line Comparison", "مقارنة بنود الطلبات جنباً إلى جنب")}
              </h2>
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
                {compareItems.map((o) => {
                  const isTopVal = compareItems.length > 1 && highlights.highestValueLineId === o.lineId;
                  const isTopFul = compareItems.length > 1 && highlights.highestFulfillmentLineId === o.lineId;
                  const isTopTarget = compareItems.length > 1 && highlights.largestTargetLineId === o.lineId;
                  const isEarliest = compareItems.length > 1 && highlights.earliestDueLineId === o.lineId;
                  return (
                    <div
                      key={o.lineId}
                      className="rounded-xl border border-outline-variant bg-surface-container/60 flex flex-col overflow-hidden"
                    >
                      <div className="p-3.5 bg-surface-container border-b border-outline-variant/60 flex justify-between gap-2">
                        <div className="min-w-0">
                          <div className="font-mono text-base font-bold text-secondary" dir="ltr">
                            {o.orderNumber}
                          </div>
                          <div className="text-sm font-bold text-on-surface truncate">{o.customerName}</div>
                          <div className="text-[11px] text-outline">{o.stoneName} ({o.thicknessMm}mm)</div>
                        </div>
                        <button
                          type="button"
                          onClick={() => toggleCompare(o.lineId)}
                          className="size-7 rounded-lg hover:bg-error/15 text-outline hover:text-error flex items-center justify-center cursor-pointer shrink-0"
                        >
                          <span className="material-symbols-outlined text-[16px]">close</span>
                        </button>
                      </div>
                      <div className="p-3.5 space-y-2.5 flex-1 text-xs">
                        <div className={`rounded-lg p-2.5 border ${isTopFul ? "bg-tertiary/12 border-tertiary/45" : "bg-surface-container-lowest border-outline-variant/50"}`}>
                          <div className="flex justify-between">
                            <span className="text-[10px] text-outline uppercase">{l("Fulfillment", "الإنجاز")}</span>
                            {isTopFul && <span className="px-1.5 py-0.5 rounded bg-tertiary text-on-tertiary text-[9px] font-bold">{l("Highest", "الأعلى")}</span>}
                          </div>
                          <div className="font-mono text-base font-bold text-tertiary" dir="ltr">{fmt(o.fulfillmentPct, 1)}%</div>
                          <div className="font-mono text-[10px] text-outline" dir="ltr">{fmt(o.allocatedAreaM2, 1)} / {fmt(o.requiredAreaM2, 1)} m²</div>
                        </div>

                        <div className={`rounded-lg p-2.5 border ${isTopVal ? "bg-secondary/12 border-secondary/45" : "bg-surface-container-lowest border-outline-variant/50"}`}>
                          <div className="flex justify-between">
                            <span className="text-[10px] text-outline uppercase">{l("Line Value", "القيمة")}</span>
                            {isTopVal && <span className="px-1.5 py-0.5 rounded bg-secondary text-on-secondary text-[9px] font-bold">{l("Highest", "الأعلى")}</span>}
                          </div>
                          <div className="font-mono text-base font-bold text-on-surface" dir="ltr">{formatMoney(o.lineValue, loc, { decimals: 0 })}</div>
                        </div>

                        <div className={`rounded-lg p-2.5 border ${isTopTarget ? "bg-secondary/10 border-secondary/35" : "bg-surface-container-lowest border-outline-variant/50"}`}>
                          <div className="flex justify-between">
                            <span className="text-[10px] text-outline uppercase">{l("Target Area", "المساحة المطلوبة")}</span>
                            {isTopTarget && <span className="px-1.5 py-0.5 rounded bg-secondary/20 text-secondary text-[9px] font-bold">{l("Largest", "الأكبر")}</span>}
                          </div>
                          <div className="font-mono text-sm font-bold text-secondary" dir="ltr">{fmt(o.requiredAreaM2, 1, "m²")}</div>
                        </div>

                        <div className={`rounded-lg p-2.5 border ${isEarliest ? "bg-warning-container/60 border-warning/40" : "bg-surface-container-lowest border-outline-variant/50"}`}>
                          <div className="flex justify-between">
                            <span className="text-[10px] text-outline uppercase">{l("Due Date", "موعد التسليم")}</span>
                            {isEarliest && <span className="px-1.5 py-0.5 rounded bg-warning text-on-warning text-[9px] font-bold">{l("Earliest", "الأقرب")}</span>}
                          </div>
                          <div className="font-mono text-sm font-bold text-on-surface" dir="ltr">{o.dueDate ?? "—"}</div>
                        </div>
                      </div>
                      <div className="px-3.5 py-2.5 border-t border-outline-variant/50 bg-surface-container">
                        <Link
                          href={`/dashboard/orders/${o.orderId}/print`}
                          className="w-full h-8 rounded-lg bg-surface-container-lowest border border-outline-variant hover:border-secondary text-xs font-semibold text-secondary flex items-center justify-center gap-1"
                        >
                          <span className="material-symbols-outlined text-[14px]">print</span>
                          {l("Print PDF", "طباعة PDF")}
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
