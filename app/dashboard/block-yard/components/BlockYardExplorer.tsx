"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { fmt, fmtDate, fmtInt } from "@/lib/kpi";
import { formatMoney, type LocalizationConfig } from "@/lib/platform-config";
import {
  computeBlockComparisonHighlights,
  DEFAULT_BLOCK_FILTERS,
  filterAndSortBlocks,
  groupBlocks,
  type BlockFilters,
  type BlockGroupBy,
  type BlockSort,
  type BundleGroupBy,
  type RawBlockExplorerItem,
  type SlabBundleExplorerItem,
  type YardViewMode,
} from "@/lib/block-yard-explorer";
import { useLocale } from "@/app/components/LocaleProvider";
import { createL, translateStatus } from "@/lib/i18n";
import {
  RawBlockRowActions,
  SlabBundleRowActions,
  type RawBlockRecord,
  type SlabBundleRecord,
} from "../BlockYardPanels";

interface BlockYardExplorerProps {
  blocks: RawBlockExplorerItem[];
  rawBlockMap: Record<number, RawBlockRecord>;
  bundles: SlabBundleExplorerItem[];
  rawBundleMap: Record<number, SlabBundleRecord>;
  stones: Array<{ id: number; name: string }>;
  recentOps: Array<{ operation_id: number | null; stone_names: string | null }>;
  canManageBlocks: boolean;
  canManageBundles: boolean;
  defaultThicknessMm: number;
  loc: LocalizationConfig;
}

const MAX_COMPARE = 4;

export function BlockYardExplorer({
  blocks,
  rawBlockMap,
  bundles,
  rawBundleMap,
  stones,
  recentOps,
  canManageBlocks,
  canManageBundles,
  defaultThicknessMm,
  loc,
}: BlockYardExplorerProps) {
  const { locale } = useLocale();
  const l = createL(locale);

  const [activeTab, setActiveTab] = useState<"blocks" | "bundles">("blocks");
  const [blockFilters, setBlockFilters] = useState<BlockFilters>(DEFAULT_BLOCK_FILTERS);
  const [blockGroupBy, setBlockGroupBy] = useState<BlockGroupBy>("none");
  const [viewMode, setViewMode] = useState<YardViewMode>("cards");
  const [collapsedGroups, setCollapsedGroups] = useState<Record<string, boolean>>({});
  const [inspectedBlockId, setInspectedBlockId] = useState<number | null>(null);
  const [compareIds, setCompareIds] = useState<number[]>([]);
  const [compareOpen, setCompareOpen] = useState(false);

  // Bundles tab state
  const [bundleQuery, setBundleQuery] = useState("");
  const [bundleGrade, setBundleGrade] = useState("ALL");
  const [bundleStatus, setBundleStatus] = useState("ALL");
  const [bundleGroupBy, setBundleGroupBy] = useState<BundleGroupBy>("none");
  const [inspectedBundleId, setInspectedBundleId] = useState<number | null>(null);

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

  // Raw blocks computed
  const uniqueBlockStones = useMemo(
    () => Array.from(new Set(blocks.map((b) => b.stoneName))).sort(),
    [blocks]
  );

  const blockStatusCounts = useMemo(() => {
    const base = filterAndSortBlocks(blocks, { ...blockFilters, status: "ALL" });
    const statuses = new Map<string, number>();
    for (const b of base) {
      statuses.set(b.status, (statuses.get(b.status) ?? 0) + 1);
    }
    return { all: base.length, map: statuses };
  }, [blocks, blockFilters]);

  const filteredBlocks = useMemo(
    () => filterAndSortBlocks(blocks, blockFilters),
    [blocks, blockFilters]
  );

  const blockGroups = useMemo(
    () =>
      groupBlocks(filteredBlocks, blockGroupBy, {
        unspecifiedLocation: l("Unassigned Location", "موقع غير محدد"),
        statusLabel: (s) => translateStatus(s, locale),
      }),
    [filteredBlocks, blockGroupBy, l, locale]
  );

  const inspectedBlockIndex = useMemo(
    () => (inspectedBlockId !== null ? filteredBlocks.findIndex((b) => b.id === inspectedBlockId) : -1),
    [filteredBlocks, inspectedBlockId]
  );
  const inspectedBlock = inspectedBlockIndex >= 0 ? filteredBlocks[inspectedBlockIndex] : null;

  // Filtered bundles
  const filteredBundles = useMemo(() => {
    const q = bundleQuery.trim().toLowerCase();
    return bundles.filter((bn) => {
      if (bundleGrade !== "ALL" && bn.grade !== bundleGrade) return false;
      if (bundleStatus !== "ALL" && bn.status !== bundleStatus) return false;
      if (q) {
        const match =
          bn.bundleCode.toLowerCase().includes(q) ||
          bn.stoneName.toLowerCase().includes(q) ||
          String(bn.operationId ?? "").includes(q);
        if (!match) return false;
      }
      return true;
    });
  }, [bundles, bundleQuery, bundleGrade, bundleStatus]);

  const groupedBundles = useMemo(() => {
    if (bundleGroupBy === "none") return [];
    const map = new Map<string, { label: string; items: SlabBundleExplorerItem[] }>();
    for (const bn of filteredBundles) {
      const key =
        bundleGroupBy === "stone"
          ? bn.stoneName.toLowerCase()
          : bundleGroupBy === "grade"
            ? bn.grade
            : bn.status;
      const label =
        bundleGroupBy === "stone"
          ? bn.stoneName
          : bundleGroupBy === "grade"
            ? l(`Grade ${bn.grade}`, `درجة ${bn.grade}`)
            : translateStatus(bn.status, locale);
      const existing = map.get(key);
      if (existing) existing.items.push(bn);
      else map.set(key, { label, items: [bn] });
    }
    return Array.from(map.entries()).map(([key, bucket]) => ({
      key,
      label: bucket.label,
      items: bucket.items,
      totalAreaM2: bucket.items.reduce((a, x) => a + x.areaM2, 0),
      totalSlabs: bucket.items.reduce((a, x) => a + x.slabCount, 0),
    }));
  }, [filteredBundles, bundleGroupBy, l, locale]);

  const inspectedBundleIndex = useMemo(
    () =>
      inspectedBundleId !== null ? filteredBundles.findIndex((b) => b.id === inspectedBundleId) : -1,
    [filteredBundles, inspectedBundleId]
  );
  const inspectedBundle = inspectedBundleIndex >= 0 ? filteredBundles[inspectedBundleIndex] : null;

  // Keyboard navigation for block & bundle drawers
  useEffect(() => {
    if (!inspectedBlock && !inspectedBundle) return;
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const tag = target?.tagName?.toLowerCase();
      if (tag === "input" || tag === "select" || tag === "textarea" || target?.isContentEditable) {
        if (e.key === "Escape") {
          setInspectedBlockId(null);
          setInspectedBundleId(null);
        }
        return;
      }
      if (e.key === "Escape") {
        e.preventDefault();
        setInspectedBlockId(null);
        setInspectedBundleId(null);
      } else if (inspectedBlock) {
        if ((e.key === "ArrowUp" || e.key === "k") && inspectedBlockIndex > 0) {
          e.preventDefault();
          setInspectedBlockId(filteredBlocks[inspectedBlockIndex - 1].id);
        } else if (
          (e.key === "ArrowDown" || e.key === "j") &&
          inspectedBlockIndex < filteredBlocks.length - 1
        ) {
          e.preventDefault();
          setInspectedBlockId(filteredBlocks[inspectedBlockIndex + 1].id);
        }
      } else if (inspectedBundle) {
        if ((e.key === "ArrowUp" || e.key === "k") && inspectedBundleIndex > 0) {
          e.preventDefault();
          setInspectedBundleId(filteredBundles[inspectedBundleIndex - 1].id);
        } else if (
          (e.key === "ArrowDown" || e.key === "j") &&
          inspectedBundleIndex < filteredBundles.length - 1
        ) {
          e.preventDefault();
          setInspectedBundleId(filteredBundles[inspectedBundleIndex + 1].id);
        }
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [
    inspectedBlock,
    inspectedBlockIndex,
    filteredBlocks,
    inspectedBundle,
    inspectedBundleIndex,
    filteredBundles,
  ]);

  useEffect(() => {
    if (!compareOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setCompareOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [compareOpen]);

  const compareItems = useMemo(() => {
    const map = new Map(blocks.map((b) => [b.id, b]));
    return compareIds
      .map((id) => map.get(id))
      .filter((x): x is RawBlockExplorerItem => Boolean(x));
  }, [blocks, compareIds]);

  const highlights = useMemo(
    () => computeBlockComparisonHighlights(compareItems),
    [compareItems]
  );

  const toggleCompare = (id: number) => {
    setCompareIds((prev) => {
      if (prev.includes(id)) return prev.filter((x) => x !== id);
      if (prev.length >= MAX_COMPARE) return prev;
      return [...prev, id];
    });
  };

  const compareGroup = (groupItems: RawBlockExplorerItem[]) => {
    const ids = groupItems.slice(0, MAX_COMPARE).map((b) => b.id);
    setCompareIds(ids);
    if (ids.length >= 2) setCompareOpen(true);
  };

  const blockStatusStyle = (status: string) => {
    if (status === "in_yard") {
      return {
        accent: "bg-tertiary",
        borderS: "border-s-tertiary",
        badge: "bg-tertiary/15 text-tertiary border-tertiary/35",
      };
    }
    if (status === "reserved" || status === "cutting") {
      return {
        accent: "bg-warning",
        borderS: "border-s-warning",
        badge: "bg-warning-container text-warning border-warning/35",
      };
    }
    return {
      accent: "bg-outline-variant",
      borderS: "border-s-outline-variant",
      badge: "bg-surface-container text-outline border-outline-variant",
    };
  };

  const renderBlockItem = (b: RawBlockExplorerItem) => {
    const st = blockStatusStyle(b.status);
    const isSelected = inspectedBlockId === b.id;
    const isComparing = compareIds.includes(b.id);

    if (viewMode === "feed") {
      return (
        <article
          key={b.id}
          role="button"
          tabIndex={0}
          onClick={() => setInspectedBlockId(b.id)}
          onKeyDown={(e) => {
            if (e.key === "Enter" || e.key === " ") {
              e.preventDefault();
              setInspectedBlockId(b.id);
            }
          }}
          className={`flex flex-col lg:flex-row lg:items-center justify-between gap-3 px-4 py-3 rounded-xl border border-s-4 ${st.borderS} bg-surface-container-lowest transition-all cursor-pointer ${
            isSelected
              ? "border-secondary ring-2 ring-secondary/30"
              : "border-outline-variant/70 hover:border-secondary/60"
          }`}
        >
          <div className="flex flex-wrap items-center gap-3 min-w-0 flex-1">
            <span className="font-mono text-sm font-bold text-secondary" dir="ltr">
              {b.blockCode}
            </span>
            <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${st.badge}`}>
              {translateStatus(b.status, locale)}
            </span>
            <span className="text-sm font-bold text-on-surface">{b.stoneName}</span>
            <span className="text-xs font-mono text-outline" dir="ltr">
              {fmtInt(b.lengthMm)}×{fmtInt(b.widthMm)}×{fmtInt(b.heightMm)} mm
            </span>
            {b.location && (
              <span className="px-2 py-0.5 rounded bg-surface-container text-[11px] text-outline">
                {b.location}
              </span>
            )}
          </div>

          <div className="flex flex-wrap items-center justify-between lg:justify-end gap-4 shrink-0">
            <div className="flex items-center gap-4 font-mono text-xs tabular-nums" dir="ltr">
              <div className="text-end">
                <div className="text-[10px] text-outline font-sans">{l("Vol", "الحجم")}</div>
                <div className="font-bold text-on-surface">{fmt(b.volumeM3, 2)} m³</div>
              </div>
              <div className="text-end">
                <div className="text-[10px] text-outline font-sans">{l("Yield", "العائد")}</div>
                <div className="font-bold text-tertiary">{fmt(b.estYieldAreaM2, 1)} m²</div>
              </div>
              <div className="text-end hidden sm:block">
                <div className="text-[10px] text-outline font-sans">{l("Cost", "التكلفة")}</div>
                <div className="font-bold text-secondary">
                  {formatMoney(b.purchaseCost, loc, { decimals: 0 })}
                </div>
              </div>
            </div>

            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                toggleCompare(b.id);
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
        key={b.id}
        role="button"
        tabIndex={0}
        onClick={() => setInspectedBlockId(b.id)}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            setInspectedBlockId(b.id);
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
        <div className={`h-1 w-full ${st.accent}`} />
        <div className="p-3.5 space-y-3 flex-1 flex flex-col justify-between">
          <div className="space-y-2">
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-2 flex-wrap min-w-0">
                <span className="font-mono text-sm font-bold text-secondary" dir="ltr">
                  {b.blockCode}
                </span>
                <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${st.badge}`}>
                  {translateStatus(b.status, locale)}
                </span>
              </div>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  toggleCompare(b.id);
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
              <h3 className="text-sm font-bold text-on-surface truncate">{b.stoneName}</h3>
              <p className="text-[11px] text-outline truncate mt-0.5">
                {[b.quarry, b.supplier].filter(Boolean).join(" · ") || l("Quarry unspecified", "المحجر غير محدد")}
              </p>
            </div>

            {/* Dimensions Pill */}
            <div
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-surface-container border border-outline-variant/50 font-mono text-[11px] text-on-surface"
              dir="ltr"
            >
              <span className="material-symbols-outlined text-[14px] text-secondary">view_in_ar</span>
              <span>
                {fmtInt(b.lengthMm)} × {fmtInt(b.widthMm)} × {fmtInt(b.heightMm)} mm
              </span>
            </div>
          </div>

          {/* 4-Metric Mini Grid */}
          <div className="grid grid-cols-2 gap-1.5 bg-surface-container/75 rounded-lg p-2 border border-outline-variant/40">
            <div className="px-1.5 py-1">
              <div className="text-[10px] text-outline uppercase">
                {l(`Yield (${defaultThicknessMm}mm)`, `العائد (${defaultThicknessMm}mm)`)}
              </div>
              <div className="font-mono text-sm font-bold text-tertiary tabular-nums" dir="ltr">
                {fmt(b.estYieldAreaM2, 1)} <span className="text-[10px] font-normal text-outline">m²</span>
              </div>
            </div>
            <div className="px-1.5 py-1">
              <div className="text-[10px] text-outline uppercase">{l("Volume", "الحجم")}</div>
              <div className="font-mono text-sm font-bold text-on-surface tabular-nums" dir="ltr">
                {fmt(b.volumeM3, 2)} <span className="text-[10px] font-normal text-outline">m³</span>
              </div>
            </div>
            <div className="px-1.5 py-1 border-t border-outline-variant/30">
              <div className="text-[10px] text-outline uppercase">{l("Cost", "التكلفة")}</div>
              <div className="font-mono text-xs font-bold text-secondary tabular-nums" dir="ltr">
                {formatMoney(b.purchaseCost, loc, { decimals: 0 })}
              </div>
            </div>
            <div className="px-1.5 py-1 border-t border-outline-variant/30">
              <div className="text-[10px] text-outline uppercase">{l("Cost / m²", "التكلفة/m²")}</div>
              <div className="font-mono text-xs font-semibold text-on-surface tabular-nums" dir="ltr">
                {b.costPerYieldM2 !== null ? formatMoney(b.costPerYieldM2, loc, { decimals: 1 }) : "—"}
              </div>
            </div>
          </div>

          {/* Footer: Location & Slabs */}
          <div className="flex items-center justify-between text-[11px] text-outline pt-1 border-t border-outline-variant/40">
            <span className="inline-flex items-center gap-1 truncate">
              <span className="material-symbols-outlined text-[14px] text-secondary">location_on</span>
              {b.location || l("No zone", "بدون موقع")}
            </span>
            <span className="font-mono shrink-0">
              ~{fmtInt(b.estYieldSlabs)} {l("slabs", "لوح")}
            </span>
          </div>
        </div>
      </article>
    );
  };

  const renderBundleItem = (bn: SlabBundleExplorerItem) => {
    const gradeTone =
      bn.grade === "A"
        ? "bg-tertiary/15 text-tertiary border-tertiary/35"
        : bn.grade === "B"
          ? "bg-warning-container text-warning border-warning/35"
          : "bg-error/15 text-error border-error/35";

    return (
      <article
        key={bn.id}
        role="button"
        tabIndex={0}
        onClick={() => setInspectedBundleId(bn.id)}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            setInspectedBundleId(bn.id);
          }
        }}
        className={`rounded-xl border bg-surface-container-lowest p-3.5 space-y-2.5 transition-all cursor-pointer ${
          inspectedBundleId === bn.id
            ? "border-secondary ring-2 ring-secondary/35 shadow-md"
            : "border-outline-variant/70 hover:border-secondary/60 hover:shadow-md"
        }`}
      >
        <div className="flex items-center justify-between gap-2">
          <span className="font-mono text-sm font-bold text-tertiary" dir="ltr">
            {bn.bundleCode}
          </span>
          <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${gradeTone}`}>
            {l(`Grade ${bn.grade}`, `درجة ${bn.grade}`)}
          </span>
        </div>
        <div>
          <div className="text-sm font-bold text-on-surface truncate">{bn.stoneName}</div>
          <div className="text-[11px] font-mono text-outline">
            {bn.thicknessMm} mm • {translateStatus(bn.status, locale)}
          </div>
        </div>
        <div className="grid grid-cols-2 gap-2 bg-surface-container/75 rounded-lg p-2 font-mono text-xs" dir="ltr">
          <div>
            <div className="text-[10px] text-outline font-sans">{l("Area", "المساحة")}</div>
            <div className="font-bold text-secondary">{fmt(bn.areaM2, 1)} m²</div>
          </div>
          <div>
            <div className="text-[10px] text-outline font-sans">{l("Slabs", "الألواح")}</div>
            <div className="font-bold text-on-surface">{fmtInt(bn.slabCount)}</div>
          </div>
        </div>
        <div className="flex items-center justify-between text-[10px] font-mono text-outline pt-1 border-t border-outline-variant/40">
          {bn.operationId ? (
            <Link
              href={`/dashboard/operations/${bn.operationId}`}
              onClick={(e) => e.stopPropagation()}
              className="text-secondary font-bold hover:underline"
            >
              {l(`OP #${bn.operationId}`, `عملية #${bn.operationId}`)}
            </Link>
          ) : (
            <span>—</span>
          )}
          <span dir="ltr">{fmtDate(bn.producedAt)}</span>
        </div>
      </article>
    );
  };

  return (
    <section className="space-y-4 pb-16">
      {/* Top Mode Switcher: Raw Blocks vs Finished Slab Bundles */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex items-center rounded-xl bg-surface-container border border-outline-variant p-1">
          <button
            type="button"
            onClick={() => setActiveTab("blocks")}
            className={`h-9 px-4 rounded-lg text-xs font-bold flex items-center gap-2 cursor-pointer ${
              activeTab === "blocks" ? "bg-secondary text-on-secondary" : "text-outline hover:text-on-surface"
            }`}
          >
            <span className="material-symbols-outlined text-[17px]">view_in_ar</span>
            <span>{l(`Raw Block Yard (${blocks.length})`, `ساحة البلوكات الخام (${blocks.length})`)}</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("bundles")}
            className={`h-9 px-4 rounded-lg text-xs font-bold flex items-center gap-2 cursor-pointer ${
              activeTab === "bundles" ? "bg-secondary text-on-secondary" : "text-outline hover:text-on-surface"
            }`}
          >
            <span className="material-symbols-outlined text-[17px]">layers</span>
            <span>{l(`Finished Slab Bundles (${bundles.length})`, `حزم الألواح الجاهزة (${bundles.length})`)}</span>
          </button>
        </div>

        <div className="inline-flex items-center rounded-xl bg-surface-container border border-outline-variant p-1">
          <button
            type="button"
            onClick={() => setViewMode("cards")}
            className={`h-8 px-2.5 rounded-lg text-xs font-semibold flex items-center gap-1 cursor-pointer ${
              viewMode === "cards" ? "bg-secondary text-on-secondary" : "text-outline hover:text-on-surface"
            }`}
          >
            <span className="material-symbols-outlined text-[16px]">grid_view</span>
            <span>{l("Cards", "كروت")}</span>
          </button>
          <button
            type="button"
            onClick={() => setViewMode("feed")}
            className={`h-8 px-2.5 rounded-lg text-xs font-semibold flex items-center gap-1 cursor-pointer ${
              viewMode === "feed" ? "bg-secondary text-on-secondary" : "text-outline hover:text-on-surface"
            }`}
          >
            <span className="material-symbols-outlined text-[16px]">view_agenda</span>
            <span>{l("Feed", "مدمجة")}</span>
          </button>
        </div>
      </div>

      {activeTab === "blocks" ? (
        <>
          {/* Raw Blocks Toolbar */}
          <div className="rounded-2xl bg-surface-container border border-outline-variant/70 p-4 space-y-3">
            <div className="flex flex-col xl:flex-row xl:items-center gap-3">
              <div className="relative flex-1 min-w-0">
                <span className="material-symbols-outlined absolute start-3 top-1/2 -translate-y-1/2 text-outline text-[18px]">
                  search
                </span>
                <input
                  ref={searchRef}
                  type="text"
                  value={blockFilters.q}
                  onChange={(e) => setBlockFilters((f) => ({ ...f, q: e.target.value }))}
                  placeholder={l(
                    "Search block code, stone, quarry, supplier, or zone... (Press /)",
                    "بحث بكود البلوك أو الحجر أو المحجر أو الموقع... (اضغط /)"
                  )}
                  className="w-full h-10 ps-10 pe-9 rounded-xl bg-surface-container-lowest border border-outline-variant text-on-surface text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-secondary"
                />
                {blockFilters.q && (
                  <button
                    type="button"
                    onClick={() => setBlockFilters((f) => ({ ...f, q: "" }))}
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
                      { id: "stone", label: l("By Stone", "بالحجر"), icon: "layers" },
                      { id: "location", label: l("By Zone", "بالموقع"), icon: "location_on" },
                      { id: "status", label: l("By Status", "بالحالة"), icon: "flag" },
                    ] as const
                  ).map((g) => (
                    <button
                      key={g.id}
                      type="button"
                      onClick={() => setBlockGroupBy(g.id)}
                      className={`h-8 px-2.5 rounded-lg text-xs font-semibold flex items-center gap-1 cursor-pointer ${
                        blockGroupBy === g.id ? "bg-secondary text-on-secondary" : "text-outline hover:text-on-surface"
                      }`}
                    >
                      <span className="material-symbols-outlined text-[15px]">{g.icon}</span>
                      <span>{g.label}</span>
                    </button>
                  ))}
                </div>

                <select
                  value={blockFilters.stone}
                  onChange={(e) => setBlockFilters((f) => ({ ...f, stone: e.target.value }))}
                  className="h-10 px-3 rounded-xl bg-surface-container-lowest border border-outline-variant text-on-surface text-xs"
                >
                  <option value="ALL">{l("All Stones", "كل الأحجار")}</option>
                  {uniqueBlockStones.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>

                <select
                  value={blockFilters.sort}
                  onChange={(e) => setBlockFilters((f) => ({ ...f, sort: e.target.value as BlockSort }))}
                  className="h-10 px-3 rounded-xl bg-surface-container-lowest border border-outline-variant text-on-surface text-xs"
                >
                  <option value="yield_desc">{l("Sort: Highest Yield (m²)", "ترتيب: الأعلى عائداً (m²)")}</option>
                  <option value="cost_per_m2_asc">{l("Sort: Lowest Cost / m²", "ترتيب: الأقل تكلفة/m²")}</option>
                  <option value="volume_desc">{l("Sort: Largest Volume (m³)", "ترتيب: الأكبر حجماً (m³)")}</option>
                  <option value="cost_asc">{l("Sort: Lowest Purchase Cost", "ترتيب: الأقل سعراً")}</option>
                  <option value="newest">{l("Sort: Newest Received", "ترتيب: الأحدث استلاماً")}</option>
                </select>
              </div>
            </div>

            {/* Status Pills */}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-1.5">
                {["ALL", "in_yard", "reserved", "cutting", "consumed"].map((st) => {
                  const count = st === "ALL" ? blockStatusCounts.all : blockStatusCounts.map.get(st) ?? 0;
                  if (st !== "ALL" && count === 0) return null;
                  const active = blockFilters.status === st;
                  return (
                    <button
                      key={st}
                      type="button"
                      onClick={() => setBlockFilters((f) => ({ ...f, status: st }))}
                      className={`h-8 px-3 rounded-full text-xs font-semibold flex items-center gap-1.5 border cursor-pointer ${
                        active
                          ? "bg-secondary text-on-secondary border-secondary"
                          : "bg-surface-container-lowest text-on-surface-variant border-outline-variant/70 hover:border-secondary"
                      }`}
                    >
                      <span>{st === "ALL" ? l("All Blocks", "كل البلوكات") : translateStatus(st, locale)}</span>
                      <span
                        className={`font-mono text-[10px] px-1.5 rounded-full ${
                          active ? "bg-black/15 text-on-secondary" : "bg-surface-container text-outline"
                        }`}
                      >
                        {count}
                      </span>
                    </button>
                  );
                })}
              </div>
              <span className="text-xs text-outline">
                {l(
                  "Click any block to inspect (↑/↓) or select 2–4 candidate blocks to compare",
                  "اضغط على أي بلوك للمعاينة (↑/↓) أو اختر 2–4 بلوكات مرشحة للمقارنة"
                )}
              </span>
            </div>
          </div>

          {/* Raw Blocks Grid / Groups */}
          {filteredBlocks.length === 0 ? (
            <div className="rounded-2xl bg-surface-container border border-outline-variant/60 py-14 text-center text-sm text-outline">
              {l("No raw blocks match your filters.", "لا توجد بلوكات مطابقة للبحث.")}
            </div>
          ) : blockGroupBy === "none" ? (
            <div
              className={
                viewMode === "cards"
                  ? "grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3.5"
                  : "space-y-2.5"
              }
            >
              {filteredBlocks.map(renderBlockItem)}
            </div>
          ) : (
            <div className="space-y-4">
              {blockGroups.map((group) => {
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
                            Σ <strong className="text-tertiary">{fmt(group.totalYieldM2, 0)} m²</strong>
                          </span>
                          <span>
                            {fmt(group.totalVolumeM3, 1)} m³
                          </span>
                          <span className="hidden sm:inline font-bold text-on-surface">
                            {formatMoney(group.totalCost, loc, { decimals: 0 })}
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
                          {group.items.map(renderBlockItem)}
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </>
      ) : (
        <>
          {/* Finished Slab Bundles Toolbar */}
          <div className="rounded-2xl bg-surface-container border border-outline-variant/70 p-4 flex flex-wrap items-center gap-3">
            <div className="relative flex-1 min-w-[220px]">
              <span className="material-symbols-outlined absolute start-3 top-1/2 -translate-y-1/2 text-outline text-[18px]">
                search
              </span>
              <input
                ref={searchRef}
                type="text"
                value={bundleQuery}
                onChange={(e) => setBundleQuery(e.target.value)}
                placeholder={l("Search bundle #, stone, or OP #...", "بحث برقم الحزمة أو الحجر أو العملية...")}
                className="w-full h-10 ps-10 pe-3 rounded-xl bg-surface-container-lowest border border-outline-variant text-on-surface text-sm"
              />
            </div>

            <div className="inline-flex items-center rounded-xl bg-surface-container-lowest border border-outline-variant p-1">
              {(["ALL", "A", "B", "C"] as const).map((g) => (
                <button
                  key={g}
                  type="button"
                  onClick={() => setBundleGrade(g)}
                  className={`h-8 px-2.5 rounded-lg text-xs font-semibold cursor-pointer ${
                    bundleGrade === g ? "bg-secondary text-on-secondary" : "text-outline hover:text-on-surface"
                  }`}
                >
                  {g === "ALL" ? l("All Grades", "كل الدرجات") : l(`Grade ${g}`, `درجة ${g}`)}
                </button>
              ))}
            </div>

            <select
              value={bundleStatus}
              onChange={(e) => setBundleStatus(e.target.value)}
              className="h-10 px-3 rounded-xl bg-surface-container-lowest border border-outline-variant text-on-surface text-xs"
            >
              <option value="ALL">{l("All Statuses", "كل الحالات")}</option>
              <option value="in_stock">{translateStatus("in_stock", locale)}</option>
              <option value="reserved">{translateStatus("reserved", locale)}</option>
              <option value="sold">{translateStatus("sold", locale)}</option>
            </select>

            <div className="inline-flex items-center rounded-xl bg-surface-container-lowest border border-outline-variant p-1">
              {(
                [
                  { id: "none", label: l("Flat", "مباشر") },
                  { id: "stone", label: l("By Stone", "بالحجر") },
                  { id: "grade", label: l("By Grade", "بالدرجة") },
                  { id: "status", label: l("By Status", "بالحالة") },
                ] as const
              ).map((g) => (
                <button
                  key={g.id}
                  type="button"
                  onClick={() => setBundleGroupBy(g.id)}
                  className={`h-8 px-2.5 rounded-lg text-xs font-semibold cursor-pointer ${
                    bundleGroupBy === g.id ? "bg-secondary text-on-secondary" : "text-outline hover:text-on-surface"
                  }`}
                >
                  {g.label}
                </button>
              ))}
            </div>
          </div>

          {filteredBundles.length === 0 ? (
            <div className="rounded-2xl bg-surface-container border border-outline-variant/60 py-14 text-center text-sm text-outline">
              {l("No finished slab bundles match your filters.", "لا توجد حزم ألواح مطابقة للبحث.")}
            </div>
          ) : bundleGroupBy === "none" ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3.5">
              {filteredBundles.map(renderBundleItem)}
            </div>
          ) : (
            <div className="space-y-4">
              {groupedBundles.map((grp) => (
                <div
                  key={grp.key}
                  className="rounded-2xl bg-surface-container/60 border border-outline-variant/70 overflow-hidden"
                >
                  <div className="px-4 py-3 bg-surface-container border-b border-outline-variant/50 flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <h3 className="text-sm font-bold text-on-surface">{grp.label}</h3>
                      <span className="px-2 py-0.5 rounded-full bg-secondary/15 text-secondary font-mono text-[11px] font-bold">
                        {grp.items.length}
                      </span>
                    </div>
                    <div className="font-mono text-xs text-outline" dir="ltr">
                      <strong className="text-secondary">{fmt(grp.totalAreaM2, 1)} m²</strong> •{" "}
                      {fmtInt(grp.totalSlabs)} {l("slabs", "لوح")}
                    </div>
                  </div>
                  <div className="p-3.5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3.5">
                    {grp.items.map(renderBundleItem)}
                  </div>
                </div>
              ))}
            </div>
          )}
        </>
      )}

      {/* Floating Compare Dock (Blocks) */}
      {compareItems.length > 0 && (
        <div className="fixed bottom-4 inset-x-4 z-40 flex justify-center pointer-events-none">
          <div className="pointer-events-auto max-w-3xl w-full rounded-2xl bg-surface-container-lowest border-2 border-secondary shadow-2xl px-4 py-3 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-bold text-on-surface flex items-center gap-1.5">
                <span className="material-symbols-outlined text-[18px] text-secondary">
                  compare_arrows
                </span>
                {l(`Compare Blocks (${compareItems.length}/${MAX_COMPARE})`, `مقارنة البلوكات (${compareItems.length}/${MAX_COMPARE})`)}
              </span>
              {compareItems.map((b) => (
                <span
                  key={b.id}
                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-secondary/15 text-secondary font-mono text-xs font-semibold"
                  dir="ltr"
                >
                  {b.blockCode}
                  <button
                    type="button"
                    onClick={() => toggleCompare(b.id)}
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
                  ? l("Select 1 more", "اختر بلوكاً آخر")
                  : l("Compare Candidate Blocks", "مقارنة البلوكات المرشحة")}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Raw Block Quick-Inspect Drawer */}
      {inspectedBlock && (
        <div className="fixed inset-0 z-50 flex justify-end" role="dialog" aria-modal="true">
          <div
            className="fixed inset-0 bg-black/45 backdrop-blur-[2px]"
            onClick={() => setInspectedBlockId(null)}
            aria-hidden="true"
          />
          <aside className="relative z-10 w-full max-w-lg bg-surface-container-lowest border-s border-outline-variant shadow-2xl flex flex-col h-full overflow-hidden">
            <div className="px-5 py-4 border-b border-outline-variant bg-surface-container flex items-center justify-between gap-2 shrink-0">
              <div className="flex items-center gap-2.5 min-w-0">
                <span className="font-mono text-xl font-bold text-secondary" dir="ltr">
                  {inspectedBlock.blockCode}
                </span>
                <span className="px-2 py-0.5 rounded-full text-[10px] font-bold uppercase bg-surface-container-lowest border border-outline-variant">
                  {translateStatus(inspectedBlock.status, locale)}
                </span>
                <span className="text-[11px] font-mono text-outline" dir="ltr">
                  {inspectedBlockIndex + 1} / {filteredBlocks.length}
                </span>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  disabled={inspectedBlockIndex <= 0}
                  onClick={() => setInspectedBlockId(filteredBlocks[inspectedBlockIndex - 1].id)}
                  className="size-8 rounded-lg bg-surface-container-lowest border border-outline-variant flex items-center justify-center disabled:opacity-35 cursor-pointer"
                >
                  <span className="material-symbols-outlined text-[18px]">keyboard_arrow_up</span>
                </button>
                <button
                  type="button"
                  disabled={inspectedBlockIndex >= filteredBlocks.length - 1}
                  onClick={() => setInspectedBlockId(filteredBlocks[inspectedBlockIndex + 1].id)}
                  className="size-8 rounded-lg bg-surface-container-lowest border border-outline-variant flex items-center justify-center disabled:opacity-35 cursor-pointer"
                >
                  <span className="material-symbols-outlined text-[18px]">keyboard_arrow_down</span>
                </button>
                <button
                  type="button"
                  onClick={() => setInspectedBlockId(null)}
                  className="size-8 rounded-lg bg-surface-container-lowest border border-outline-variant flex items-center justify-center cursor-pointer ms-1"
                >
                  <span className="material-symbols-outlined text-[18px]">close</span>
                </button>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto p-5 space-y-5">
              <div>
                <h2 className="text-lg font-bold text-on-surface">{inspectedBlock.stoneName}</h2>
                <p className="text-xs text-outline mt-0.5">
                  {[inspectedBlock.quarry, inspectedBlock.supplier].filter(Boolean).join(" · ") || "—"}
                </p>
              </div>

              {/* Dimensions & Yield */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                <div className="rounded-xl bg-surface-container p-3 border border-outline-variant/60">
                  <div className="text-[10px] text-outline uppercase">{l("Est. Yield", "العائد")}</div>
                  <div className="mt-1 font-mono text-base font-bold text-tertiary" dir="ltr">
                    {fmt(inspectedBlock.estYieldAreaM2, 1)}
                  </div>
                  <div className="text-[10px] text-outline font-mono">m² ({defaultThicknessMm}mm)</div>
                </div>
                <div className="rounded-xl bg-surface-container p-3 border border-outline-variant/60">
                  <div className="text-[10px] text-outline uppercase">{l("Est. Slabs", "الألواح")}</div>
                  <div className="mt-1 font-mono text-base font-bold text-on-surface" dir="ltr">
                    {fmtInt(inspectedBlock.estYieldSlabs)}
                  </div>
                  <div className="text-[10px] text-outline">{l("slabs", "لوح")}</div>
                </div>
                <div className="rounded-xl bg-surface-container p-3 border border-outline-variant/60">
                  <div className="text-[10px] text-outline uppercase">{l("Volume", "الحجم")}</div>
                  <div className="mt-1 font-mono text-base font-bold text-on-surface" dir="ltr">
                    {fmt(inspectedBlock.volumeM3, 2)}
                  </div>
                  <div className="text-[10px] text-outline font-mono">m³</div>
                </div>
                <div className="rounded-xl bg-surface-container p-3 border border-outline-variant/60">
                  <div className="text-[10px] text-outline uppercase">{l("Cost / m²", "التكلفة/m²")}</div>
                  <div className="mt-1 font-mono text-base font-bold text-secondary" dir="ltr">
                    {inspectedBlock.costPerYieldM2 !== null
                      ? formatMoney(inspectedBlock.costPerYieldM2, loc, { decimals: 1 })
                      : "—"}
                  </div>
                  <div className="text-[10px] text-outline font-mono">/ m²</div>
                </div>
              </div>

              <div className="rounded-xl border border-outline-variant/60 divide-y divide-outline-variant/40 bg-surface-container/40 text-xs">
                <div className="px-3.5 py-2.5 flex justify-between">
                  <span className="text-outline">{l("Dimensions (L × W × H)", "الأبعاد (طول × عرض × ارتفاع)")}</span>
                  <span className="font-mono font-bold text-on-surface" dir="ltr">
                    {fmtInt(inspectedBlock.lengthMm)} × {fmtInt(inspectedBlock.widthMm)} ×{" "}
                    {fmtInt(inspectedBlock.heightMm)} mm
                  </span>
                </div>
                <div className="px-3.5 py-2.5 flex justify-between">
                  <span className="text-outline">{l("Purchase Cost", "تكلفة الشراء")}</span>
                  <span className="font-mono font-bold text-secondary" dir="ltr">
                    {formatMoney(inspectedBlock.purchaseCost, loc, { decimals: 0 })}
                  </span>
                </div>
                <div className="px-3.5 py-2.5 flex justify-between">
                  <span className="text-outline">{l("Cost / m³", "التكلفة / m³")}</span>
                  <span className="font-mono text-on-surface" dir="ltr">
                    {inspectedBlock.costPerM3 !== null
                      ? formatMoney(inspectedBlock.costPerM3, loc, { decimals: 0 })
                      : "—"}
                  </span>
                </div>
                <div className="px-3.5 py-2.5 flex justify-between">
                  <span className="text-outline">{l("Yard Location", "الموقع في الساحة")}</span>
                  <span className="font-semibold text-on-surface">{inspectedBlock.location || "—"}</span>
                </div>
              </div>

              {canManageBlocks && rawBlockMap[inspectedBlock.id] && (
                <div className="rounded-xl border border-outline-variant/60 bg-surface-container p-3.5 space-y-2">
                  <div className="text-xs font-bold text-on-surface">
                    {l("Update Status / Edit Block", "تحديث الحالة / تعديل البلوك")}
                  </div>
                  <RawBlockRowActions
                    block={rawBlockMap[inspectedBlock.id]}
                    stones={stones}
                    currencySymbol={loc.currency_symbol}
                  />
                </div>
              )}
            </div>

            <div className="px-5 py-3.5 border-t border-outline-variant bg-surface-container flex items-center justify-between gap-2 shrink-0">
              <button
                type="button"
                onClick={() => toggleCompare(inspectedBlock.id)}
                className="h-9 px-3.5 rounded-lg border border-outline-variant bg-surface-container-lowest hover:border-secondary text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
              >
                <span className="material-symbols-outlined text-[16px]">compare_arrows</span>
                {compareIds.includes(inspectedBlock.id)
                  ? l("In Comparison", "في المقارنة")
                  : l("Add to Compare", "إضافة للمقارنة")}
              </button>
              <Link
                href="/dashboard/optimization"
                className="h-9 px-4 rounded-lg bg-secondary text-on-secondary text-xs font-semibold flex items-center gap-1.5"
              >
                <span className="material-symbols-outlined text-[16px]">hub</span>
                {l("OR Block Allocation", "التخصيص الأمثل")}
              </Link>
            </div>
          </aside>
        </div>
      )}

      {/* Slab Bundle Quick-Inspect Drawer */}
      {inspectedBundle && (
        <div className="fixed inset-0 z-50 flex justify-end" role="dialog" aria-modal="true">
          <div
            className="fixed inset-0 bg-black/45 backdrop-blur-[2px]"
            onClick={() => setInspectedBundleId(null)}
            aria-hidden="true"
          />
          <aside className="relative z-10 w-full max-w-md bg-surface-container-lowest border-s border-outline-variant shadow-2xl flex flex-col h-full overflow-hidden">
            <div className="px-5 py-4 border-b border-outline-variant bg-surface-container flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="font-mono text-lg font-bold text-tertiary" dir="ltr">
                  {inspectedBundle.bundleCode}
                </span>
                <span className="text-[11px] font-mono text-outline" dir="ltr">
                  {inspectedBundleIndex + 1} / {filteredBundles.length}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setInspectedBundleId(null)}
                className="size-8 rounded-lg bg-surface-container-lowest border border-outline-variant flex items-center justify-center cursor-pointer"
              >
                <span className="material-symbols-outlined text-[18px]">close</span>
              </button>
            </div>
            <div className="flex-1 overflow-y-auto p-5 space-y-4 text-xs">
              <div>
                <h2 className="text-lg font-bold text-on-surface">{inspectedBundle.stoneName}</h2>
                <p className="text-outline">
                  {inspectedBundle.thicknessMm} mm · {l(`Grade ${inspectedBundle.grade}`, `درجة ${inspectedBundle.grade}`)} ·{" "}
                  {translateStatus(inspectedBundle.status, locale)}
                </p>
              </div>
              <div className="grid grid-cols-2 gap-2.5">
                <div className="rounded-xl bg-surface-container p-3 border border-outline-variant/60">
                  <div className="text-[10px] text-outline uppercase">{l("Area", "المساحة")}</div>
                  <div className="font-mono text-base font-bold text-secondary" dir="ltr">
                    {fmt(inspectedBundle.areaM2, 1, "m²")}
                  </div>
                </div>
                <div className="rounded-xl bg-surface-container p-3 border border-outline-variant/60">
                  <div className="text-[10px] text-outline uppercase">{l("Slabs", "الألواح")}</div>
                  <div className="font-mono text-base font-bold text-on-surface" dir="ltr">
                    {fmtInt(inspectedBundle.slabCount)}
                  </div>
                </div>
              </div>
              {inspectedBundle.operationId && (
                <Link
                  href={`/dashboard/operations/${inspectedBundle.operationId}`}
                  className="flex items-center justify-between p-3 rounded-xl bg-surface-container border border-outline-variant hover:border-secondary"
                >
                  <span className="text-outline">{l("Source Operation", "العملية المصدر")}</span>
                  <span className="font-mono font-bold text-secondary" dir="ltr">
                    OP #{inspectedBundle.operationId} →
                  </span>
                </Link>
              )}
              {canManageBundles && rawBundleMap[inspectedBundle.id] && (
                <div className="rounded-xl border border-outline-variant/60 bg-surface-container p-3.5 space-y-2">
                  <div className="font-bold text-on-surface">
                    {l("Manage Slab Bundle", "إدارة حزمة الألواح")}
                  </div>
                  <SlabBundleRowActions
                    bundle={rawBundleMap[inspectedBundle.id]}
                    stones={stones}
                    recentOps={recentOps}
                    canDelete={canManageBlocks}
                  />
                </div>
              )}
            </div>
          </aside>
        </div>
      )}

      {/* Candidate Block Comparison Modal */}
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
                  {l("Side-by-Side Candidate Block Comparison", "مقارنة البلوكات المرشحة جنباً إلى جنب")}
                </h2>
                <p className="text-xs text-outline">
                  {l(
                    "Highlights highest theoretical yield (m²), lowest cost per yield m², largest volume (m³), and lowest purchase cost.",
                    "يميز تلقائياً الأعلى عائداً (m²)، الأقل تكلفة لكل متر مربع، الأكبر حجماً (m³)، والأقل تكلفة شراء."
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
                {compareItems.map((b) => {
                  const isBestYield = compareItems.length > 1 && highlights.highestYieldId === b.id;
                  const isBestCostM2 = compareItems.length > 1 && highlights.lowestCostPerM2Id === b.id;
                  const isBestVol = compareItems.length > 1 && highlights.largestVolumeId === b.id;
                  const isBestPrice = compareItems.length > 1 && highlights.lowestPurchaseCostId === b.id;
                  return (
                    <div
                      key={b.id}
                      className="rounded-xl border border-outline-variant bg-surface-container/60 flex flex-col overflow-hidden"
                    >
                      <div className="p-3.5 bg-surface-container border-b border-outline-variant/60 flex justify-between gap-2">
                        <div className="min-w-0">
                          <div className="font-mono text-base font-bold text-secondary" dir="ltr">
                            {b.blockCode}
                          </div>
                          <div className="text-sm font-bold text-on-surface truncate">{b.stoneName}</div>
                          <div className="text-[11px] font-mono text-outline" dir="ltr">
                            {fmtInt(b.lengthMm)}×{fmtInt(b.widthMm)}×{fmtInt(b.heightMm)} mm
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => toggleCompare(b.id)}
                          className="size-7 rounded-lg hover:bg-error/15 text-outline hover:text-error flex items-center justify-center cursor-pointer shrink-0"
                        >
                          <span className="material-symbols-outlined text-[16px]">close</span>
                        </button>
                      </div>
                      <div className="p-3.5 space-y-2.5 flex-1 text-xs">
                        <div className={`rounded-lg p-2.5 border ${isBestYield ? "bg-tertiary/12 border-tertiary/45" : "bg-surface-container-lowest border-outline-variant/50"}`}>
                          <div className="flex justify-between">
                            <span className="text-[10px] text-outline uppercase">{l(`Est. Yield (${defaultThicknessMm}mm)`, `العائد (${defaultThicknessMm}mm)`)}</span>
                            {isBestYield && <span className="px-1.5 py-0.5 rounded bg-tertiary text-on-tertiary text-[9px] font-bold">{l("Highest", "الأعلى")}</span>}
                          </div>
                          <div className="font-mono text-base font-bold text-tertiary" dir="ltr">
                            {fmt(b.estYieldAreaM2, 1, "m²")} ({fmtInt(b.estYieldSlabs)} {l("sl", "لوح")})
                          </div>
                        </div>

                        <div className={`rounded-lg p-2.5 border ${isBestCostM2 ? "bg-tertiary/12 border-tertiary/45" : "bg-surface-container-lowest border-outline-variant/50"}`}>
                          <div className="flex justify-between">
                            <span className="text-[10px] text-outline uppercase">{l("Cost / Yield m²", "التكلفة / m²")}</span>
                            {isBestCostM2 && <span className="px-1.5 py-0.5 rounded bg-tertiary text-on-tertiary text-[9px] font-bold">{l("Best Value", "الأوفر")}</span>}
                          </div>
                          <div className="font-mono text-base font-bold text-on-surface" dir="ltr">
                            {b.costPerYieldM2 !== null ? formatMoney(b.costPerYieldM2, loc, { decimals: 1 }) : "—"}
                          </div>
                        </div>

                        <div className={`rounded-lg p-2.5 border ${isBestVol ? "bg-secondary/12 border-secondary/45" : "bg-surface-container-lowest border-outline-variant/50"}`}>
                          <div className="flex justify-between">
                            <span className="text-[10px] text-outline uppercase">{l("Volume", "الحجم")}</span>
                            {isBestVol && <span className="px-1.5 py-0.5 rounded bg-secondary text-on-secondary text-[9px] font-bold">{l("Largest", "الأكبر")}</span>}
                          </div>
                          <div className="font-mono text-sm font-bold text-secondary" dir="ltr">{fmt(b.volumeM3, 2, "m³")}</div>
                        </div>

                        <div className={`rounded-lg p-2.5 border ${isBestPrice ? "bg-tertiary/10 border-tertiary/35" : "bg-surface-container-lowest border-outline-variant/50"}`}>
                          <div className="flex justify-between">
                            <span className="text-[10px] text-outline uppercase">{l("Purchase Cost", "سعر الشراء")}</span>
                            {isBestPrice && <span className="px-1.5 py-0.5 rounded bg-tertiary/20 text-tertiary text-[9px] font-bold">{l("Lowest", "الأقل")}</span>}
                          </div>
                          <div className="font-mono text-sm font-bold text-on-surface" dir="ltr">{formatMoney(b.purchaseCost, loc, { decimals: 0 })}</div>
                        </div>

                        <div className="pt-2 border-t border-outline-variant/40 space-y-1 text-[11px]">
                          <div className="flex justify-between">
                            <span className="text-outline">{l("Zone", "الموقع")}</span>
                            <span className="text-on-surface">{b.location || "—"}</span>
                          </div>
                          <div className="flex justify-between">
                            <span className="text-outline">{l("Status", "الحالة")}</span>
                            <span className="text-on-surface">{translateStatus(b.status, locale)}</span>
                          </div>
                        </div>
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
