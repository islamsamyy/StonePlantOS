"use client";

import Link from "next/link";
import { fmt, fmtInt } from "@/lib/kpi";
import { formatMoney, type LocalizationConfig } from "@/lib/platform-config";
import type {
  computeBlockComparisonHighlights,
  RawBlockExplorerItem,
  SlabBundleExplorerItem,
} from "@/lib/block-yard-explorer";
import { createL, translateStatus, type Locale } from "@/lib/i18n";
import {
  RawBlockRowActions,
  SlabBundleRowActions,
  type RawBlockRecord,
  type SlabBundleRecord,
} from "../BlockYardPanels";

interface BlockInspectorDrawerProps {
  block: RawBlockExplorerItem;
  index: number;
  totalCount: number;
  defaultThicknessMm: number;
  loc: LocalizationConfig;
  locale: Locale;
  canManageBlocks: boolean;
  rawBlock?: RawBlockRecord;
  stones: Array<{ id: number; name: string }>;
  isInCompare: boolean;
  onPrev: () => void;
  onNext: () => void;
  onClose: () => void;
  onToggleCompare: (id: number) => void;
}

export function BlockInspectorDrawer({
  block,
  index,
  totalCount,
  defaultThicknessMm,
  loc,
  locale,
  canManageBlocks,
  rawBlock,
  stones,
  isInCompare,
  onPrev,
  onNext,
  onClose,
  onToggleCompare,
}: BlockInspectorDrawerProps) {
  const l = createL(locale);

  return (
    <div className="fixed inset-0 z-50 flex justify-end" role="dialog" aria-modal="true">
      <div
        className="fixed inset-0 bg-black/45 backdrop-blur-[2px]"
        onClick={onClose}
        aria-hidden="true"
      />
      <aside className="relative z-10 w-full max-w-lg bg-surface-container-lowest border-s border-outline-variant shadow-2xl flex flex-col h-full overflow-hidden">
        <div className="px-5 py-4 border-b border-outline-variant bg-surface-container flex items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="font-mono text-xl font-bold text-secondary" dir="ltr">
              {block.blockCode}
            </span>
            <span className="px-2 py-0.5 rounded-full text-[10px] font-bold uppercase bg-surface-container-lowest border border-outline-variant">
              {translateStatus(block.status, locale)}
            </span>
            <span className="text-[11px] font-mono text-outline" dir="ltr">
              {index + 1} / {totalCount}
            </span>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              disabled={index <= 0}
              onClick={onPrev}
              className="size-8 rounded-lg bg-surface-container-lowest border border-outline-variant flex items-center justify-center disabled:opacity-35 cursor-pointer"
            >
              <span className="material-symbols-outlined text-[18px]">keyboard_arrow_up</span>
            </button>
            <button
              type="button"
              disabled={index >= totalCount - 1}
              onClick={onNext}
              className="size-8 rounded-lg bg-surface-container-lowest border border-outline-variant flex items-center justify-center disabled:opacity-35 cursor-pointer"
            >
              <span className="material-symbols-outlined text-[18px]">keyboard_arrow_down</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="size-8 rounded-lg bg-surface-container-lowest border border-outline-variant flex items-center justify-center cursor-pointer ms-1"
            >
              <span className="material-symbols-outlined text-[18px]">close</span>
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-5">
          <div>
            <h2 className="text-lg font-bold text-on-surface">{block.stoneName}</h2>
            <p className="text-xs text-outline mt-0.5">
              {[block.quarry, block.supplier].filter(Boolean).join(" · ") || "—"}
            </p>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            <div className="rounded-xl bg-surface-container p-3 border border-outline-variant/60">
              <div className="text-[10px] text-outline uppercase">{l("Est. Yield", "العائد")}</div>
              <div className="mt-1 font-mono text-base font-bold text-tertiary" dir="ltr">
                {fmt(block.estYieldAreaM2, 1)}
              </div>
              <div className="text-[10px] text-outline font-mono">m² ({defaultThicknessMm}mm)</div>
            </div>
            <div className="rounded-xl bg-surface-container p-3 border border-outline-variant/60">
              <div className="text-[10px] text-outline uppercase">{l("Est. Slabs", "الألواح")}</div>
              <div className="mt-1 font-mono text-base font-bold text-on-surface" dir="ltr">
                {fmtInt(block.estYieldSlabs)}
              </div>
              <div className="text-[10px] text-outline">{l("slabs", "لوح")}</div>
            </div>
            <div className="rounded-xl bg-surface-container p-3 border border-outline-variant/60">
              <div className="text-[10px] text-outline uppercase">{l("Volume", "الحجم")}</div>
              <div className="mt-1 font-mono text-base font-bold text-on-surface" dir="ltr">
                {fmt(block.volumeM3, 2)}
              </div>
              <div className="text-[10px] text-outline font-mono">m³</div>
            </div>
            <div className="rounded-xl bg-surface-container p-3 border border-outline-variant/60">
              <div className="text-[10px] text-outline uppercase">{l("Cost / m²", "التكلفة/m²")}</div>
              <div className="mt-1 font-mono text-base font-bold text-secondary" dir="ltr">
                {block.costPerYieldM2 !== null
                  ? formatMoney(block.costPerYieldM2, loc, { decimals: 1 })
                  : "—"}
              </div>
              <div className="text-[10px] text-outline font-mono">/ m²</div>
            </div>
          </div>

          <div className="rounded-xl border border-outline-variant/60 divide-y divide-outline-variant/40 bg-surface-container/40 text-xs">
            <div className="px-3.5 py-2.5 flex justify-between">
              <span className="text-outline">{l("Dimensions (L × W × H)", "الأبعاد (طول × عرض × ارتفاع)")}</span>
              <span className="font-mono font-bold text-on-surface" dir="ltr">
                {fmtInt(block.lengthMm)} × {fmtInt(block.widthMm)} × {fmtInt(block.heightMm)} mm
              </span>
            </div>
            <div className="px-3.5 py-2.5 flex justify-between">
              <span className="text-outline">{l("Purchase Cost", "تكلفة الشراء")}</span>
              <span className="font-mono font-bold text-secondary" dir="ltr">
                {formatMoney(block.purchaseCost, loc, { decimals: 0 })}
              </span>
            </div>
            <div className="px-3.5 py-2.5 flex justify-between">
              <span className="text-outline">{l("Cost / m³", "التكلفة / m³")}</span>
              <span className="font-mono text-on-surface" dir="ltr">
                {block.costPerM3 !== null
                  ? formatMoney(block.costPerM3, loc, { decimals: 0 })
                  : "—"}
              </span>
            </div>
            <div className="px-3.5 py-2.5 flex justify-between">
              <span className="text-outline">{l("Yard Location", "الموقع في الساحة")}</span>
              <span className="font-semibold text-on-surface">{block.location || "—"}</span>
            </div>
          </div>

          {canManageBlocks && rawBlock && (
            <div className="rounded-xl border border-outline-variant/60 bg-surface-container p-3.5 space-y-2">
              <div className="text-xs font-bold text-on-surface">
                {l("Update Status / Edit Block", "تحديث الحالة / تعديل البلوك")}
              </div>
              <RawBlockRowActions
                block={rawBlock}
                stones={stones}
                currencySymbol={loc.currency_symbol}
              />
            </div>
          )}
        </div>

        <div className="px-5 py-3.5 border-t border-outline-variant bg-surface-container flex items-center justify-between gap-2 shrink-0">
          <button
            type="button"
            onClick={() => onToggleCompare(block.id)}
            className="h-9 px-3.5 rounded-lg border border-outline-variant bg-surface-container-lowest hover:border-secondary text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
          >
            <span className="material-symbols-outlined text-[16px]">compare_arrows</span>
            {isInCompare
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
  );
}

interface BundleInspectorDrawerProps {
  bundle: SlabBundleExplorerItem;
  index: number;
  totalCount: number;
  locale: Locale;
  canManageBundles: boolean;
  canDelete: boolean;
  rawBundle?: SlabBundleRecord;
  stones: Array<{ id: number; name: string }>;
  recentOps: Array<{ operation_id: number | null; stone_names: string | null }>;
  rawBlocks?: Array<{ id: number; block_code: string; stone_name: string }>;
  onClose: () => void;
}

export function BundleInspectorDrawer({
  bundle,
  index,
  totalCount,
  locale,
  canManageBundles,
  canDelete,
  rawBundle,
  stones,
  recentOps,
  rawBlocks = [],
  onClose,
}: BundleInspectorDrawerProps) {
  const l = createL(locale);

  return (
    <div className="fixed inset-0 z-50 flex justify-end" role="dialog" aria-modal="true">
      <div
        className="fixed inset-0 bg-black/45 backdrop-blur-[2px]"
        onClick={onClose}
        aria-hidden="true"
      />
      <aside className="relative z-10 w-full max-w-md bg-surface-container-lowest border-s border-outline-variant shadow-2xl flex flex-col h-full overflow-hidden">
        <div className="px-5 py-4 border-b border-outline-variant bg-surface-container flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="font-mono text-lg font-bold text-tertiary" dir="ltr">
              {bundle.bundleCode}
            </span>
            <span className="text-[11px] font-mono text-outline" dir="ltr">
              {index + 1} / {totalCount}
            </span>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="size-8 rounded-lg bg-surface-container-lowest border border-outline-variant flex items-center justify-center cursor-pointer"
          >
            <span className="material-symbols-outlined text-[18px]">close</span>
          </button>
        </div>
        <div className="flex-1 overflow-y-auto p-5 space-y-4 text-xs">
          <div>
            <h2 className="text-lg font-bold text-on-surface">{bundle.stoneName}</h2>
            <p className="text-outline">
              {bundle.thicknessMm} mm · {l(`Grade ${bundle.grade}`, `درجة ${bundle.grade}`)} ·{" "}
              {translateStatus(bundle.status, locale)}
            </p>
          </div>
          <div className="grid grid-cols-2 gap-2.5">
            <div className="rounded-xl bg-surface-container p-3 border border-outline-variant/60">
              <div className="text-[10px] text-outline uppercase">{l("Area", "المساحة")}</div>
              <div className="font-mono text-base font-bold text-secondary" dir="ltr">
                {fmt(bundle.areaM2, 1, "m²")}
              </div>
            </div>
            <div className="rounded-xl bg-surface-container p-3 border border-outline-variant/60">
              <div className="text-[10px] text-outline uppercase">{l("Slabs", "الألواح")}</div>
              <div className="font-mono text-base font-bold text-on-surface" dir="ltr">
                {fmtInt(bundle.slabCount)}
              </div>
            </div>
          </div>
          {bundle.operationId && (
            <Link
              href={`/dashboard/operations/${bundle.operationId}`}
              className="flex items-center justify-between p-3 rounded-xl bg-surface-container border border-outline-variant hover:border-secondary"
            >
              <span className="text-outline">{l("Source Operation", "العملية المصدر")}</span>
              <span className="font-mono font-bold text-secondary" dir="ltr">
                OP #{bundle.operationId} →
              </span>
            </Link>
          )}
          {canManageBundles && rawBundle && (
            <div className="rounded-xl border border-outline-variant/60 bg-surface-container p-3.5 space-y-2">
              <div className="font-bold text-on-surface">
                {l("Manage Slab Bundle", "إدارة حزمة الألواح")}
              </div>
              <SlabBundleRowActions
                bundle={rawBundle}
                stones={stones}
                recentOps={recentOps}
                rawBlocks={rawBlocks}
                canDelete={canDelete}
              />
            </div>
          )}
        </div>
      </aside>
    </div>
  );
}

interface BlockCompareModalProps {
  items: RawBlockExplorerItem[];
  highlights: ReturnType<typeof computeBlockComparisonHighlights>;
  defaultThicknessMm: number;
  loc: LocalizationConfig;
  locale: Locale;
  onToggleCompare: (id: number) => void;
  onClose: () => void;
}

export function BlockCompareModal({
  items,
  highlights,
  defaultThicknessMm,
  loc,
  locale,
  onToggleCompare,
  onClose,
}: BlockCompareModalProps) {
  const l = createL(locale);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4" role="dialog" aria-modal="true">
      <div
        className="fixed inset-0 bg-black/55 backdrop-blur-[2px]"
        onClick={onClose}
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
            onClick={onClose}
            className="size-8 rounded-lg bg-surface-container-lowest border border-outline-variant flex items-center justify-center cursor-pointer"
          >
            <span className="material-symbols-outlined text-[18px]">close</span>
          </button>
        </div>
        <div className="flex-1 overflow-y-auto p-5">
          <div
            className={`grid gap-4 ${
              items.length === 2
                ? "grid-cols-1 md:grid-cols-2"
                : items.length === 3
                  ? "grid-cols-1 md:grid-cols-3"
                  : "grid-cols-1 sm:grid-cols-2 xl:grid-cols-4"
            }`}
          >
            {items.map((b) => {
              const isBestYield = items.length > 1 && highlights.highestYieldId === b.id;
              const isBestCostM2 = items.length > 1 && highlights.lowestCostPerM2Id === b.id;
              const isBestVol = items.length > 1 && highlights.largestVolumeId === b.id;
              const isBestPrice = items.length > 1 && highlights.lowestPurchaseCostId === b.id;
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
                      onClick={() => onToggleCompare(b.id)}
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
  );
}
