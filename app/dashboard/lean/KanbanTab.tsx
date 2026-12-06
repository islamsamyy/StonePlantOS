"use client";

import { useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useLocale } from "@/app/components/LocaleProvider";
import {
  updateRawBlockStatusAction,
  updateSlabBundleStatusAction,
} from "@/app/dashboard/block-yard/actions";
import type {
  KanbanOperation,
  KanbanRawBlock,
  KanbanSlabBundle,
} from "./types";

export default function KanbanTab({
  rawBlocks,
  operations,
  slabBundles,
  activeSawCount,
  canWrite,
  onFeedback,
}: {
  rawBlocks: KanbanRawBlock[];
  operations: KanbanOperation[];
  slabBundles: KanbanSlabBundle[];
  activeSawCount: number;
  canWrite: boolean;
  onFeedback: (ok: boolean, message: string) => void;
}) {
  const { l } = useLocale();
  const router = useRouter();
  const [isPending, startTransition] = useTransition();

  const yardBlocks = rawBlocks.filter((b) => b.status === "in_yard");
  const onSawBlocks = rawBlocks.filter((b) => b.status === "on_saw");
  const runningOps = operations.filter(
    (o) => o.status === "in_progress" || o.status === "running"
  );
  const awaitingQcOps = operations
    .filter((o) => o.status === "completed" && !o.hasQc)
    .slice(0, 12);
  const inStockBundles = slabBundles.filter((b) => b.status === "in_stock");
  const reservedOrShippedBundles = slabBundles
    .filter((b) => b.status === "reserved" || b.status === "shipped")
    .slice(0, 15);

  const moveBlock = (id: number, status: "in_yard" | "on_saw" | "consumed") => {
    startTransition(async () => {
      const fd = new FormData();
      fd.set("id", String(id));
      fd.set("status", status);
      const res = await updateRawBlockStatusAction(null, fd);
      onFeedback(res.ok, res.message);
      if (res.ok) router.refresh();
    });
  };

  const moveBundle = (id: number, status: "in_stock" | "reserved" | "shipped") => {
    startTransition(async () => {
      const fd = new FormData();
      fd.set("id", String(id));
      fd.set("status", status);
      const res = await updateSlabBundleStatusAction(null, fd);
      onFeedback(res.ok, res.message);
      if (res.ok) router.refresh();
    });
  };

  const wipHeader = (
    title: string,
    icon: string,
    count: number,
    limit: number | null,
    accent: string
  ) => {
    const over = limit !== null && count > limit;
    return (
      <div
        className={`px-3 py-2.5 border-b flex items-center justify-between gap-2 ${
          over
            ? "bg-error/15 border-error/40"
            : "bg-surface-container border-outline-variant/50"
        }`}
      >
        <div className="flex items-center gap-1.5 min-w-0">
          <span className={`material-symbols-outlined text-[17px] ${accent}`}>
            {icon}
          </span>
          <span className="text-xs font-bold text-on-surface truncate">
            {title}
          </span>
        </div>
        <span
          className={`px-2 py-0.5 rounded-full text-[10px] font-mono font-bold shrink-0 ${
            over
              ? "bg-error text-white"
              : "bg-surface-container-highest text-on-surface-variant"
          }`}
          dir="ltr"
        >
          {limit !== null ? `${count} / ${limit}` : count}
        </span>
      </div>
    );
  };

  const onSawCount = onSawBlocks.length + runningOps.length;
  const sawWipLimit = Math.max(1, activeSawCount);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 bg-surface-container-low border border-outline-variant/70 rounded-xl px-4 py-3 text-xs">
        <div className="flex items-center gap-2 text-on-surface-variant">
          <span className="material-symbols-outlined text-[18px] text-secondary">
            view_kanban
          </span>
          <span>
            {l(
              "Pull-based Kanban flow with live WIP limits. Red headers indicate a WIP bottleneck.",
              "لوحة كانبان لتدفق الإنتاج بحدود عمل جاري (WIP). العناوين الحمراء تشير إلى اختناق يجب معالجته."
            )}
          </span>
        </div>
        <div className="flex items-center gap-2">
          <Link
            href="/dashboard/block-yard"
            className="text-secondary hover:underline font-semibold"
          >
            {l("Block Yard →", "ساحة الكتل ←")}
          </Link>
          <span className="text-outline-variant">|</span>
          <Link
            href="/dashboard/orders"
            className="text-secondary hover:underline font-semibold"
          >
            {l("QC & Orders →", "الجودة والطلبات ←")}
          </Link>
        </div>
      </div>

      {/* 5-Column Kanban Board */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-5 gap-3 items-start">
        {/* Col 1: Raw Blocks in Yard */}
        <div className="rounded-xl bg-surface-container-low border border-outline-variant/70 overflow-hidden">
          {wipHeader(
            l("1. Raw Yard", "1. الساحة الخام"),
            "warehouse",
            yardBlocks.length,
            15,
            "text-on-surface-variant"
          )}
          <div className="p-2.5 space-y-2 max-h-[520px] overflow-y-auto">
            {yardBlocks.length === 0 ? (
              <p className="text-[11px] text-on-surface-variant text-center py-6">
                {l("No blocks waiting in yard.", "لا توجد كتل بانتظار النشر.")}
              </p>
            ) : (
              yardBlocks.map((b) => (
                <div
                  key={b.id}
                  className="rounded-lg bg-surface-container border border-outline-variant/60 p-2.5 space-y-1.5"
                >
                  <div className="flex items-center justify-between gap-1">
                    <span className="font-mono text-xs font-bold text-on-surface">
                      {b.block_code}
                    </span>
                    <span className="text-[10px] font-mono text-on-surface-variant" dir="ltr">
                      {b.volume_m3 ? `${Number(b.volume_m3).toFixed(1)} m³` : ""}
                    </span>
                  </div>
                  <div className="text-[11px] text-on-surface-variant truncate">
                    {b.stone_name}
                  </div>
                  <div className="text-[10px] font-mono text-on-surface-variant" dir="ltr">
                    {b.length_mm}×{b.width_mm}×{b.height_mm} mm
                  </div>
                  {canWrite && (
                    <button
                      type="button"
                      disabled={isPending}
                      onClick={() => moveBlock(b.id, "on_saw")}
                      className="w-full mt-1 py-1 rounded bg-secondary/15 hover:bg-secondary/25 text-secondary text-[11px] font-bold cursor-pointer disabled:opacity-50"
                    >
                      {l("Move to Saw →", "تحميل على المنشار ←")}
                    </button>
                  )}
                </div>
              ))
            )}
          </div>
        </div>

        {/* Col 2: On Saw / Cutting */}
        <div className="rounded-xl bg-surface-container-low border border-outline-variant/70 overflow-hidden">
          {wipHeader(
            l("2. On Saw / Cutting", "2. على المنشار"),
            "precision_manufacturing",
            onSawCount,
            sawWipLimit,
            "text-secondary"
          )}
          <div className="p-2.5 space-y-2 max-h-[520px] overflow-y-auto">
            {runningOps.map((op) => (
              <Link
                key={`op-${op.operation_id}`}
                href={`/dashboard/operations/${op.operation_id}`}
                className="block rounded-lg bg-secondary/10 border border-secondary/40 p-2.5 space-y-1 hover:bg-secondary/15"
              >
                <div className="flex items-center justify-between">
                  <span className="font-mono text-xs font-bold text-secondary">
                    OP #{op.operation_id}
                  </span>
                  <span className="px-1.5 py-0.5 rounded bg-tertiary/20 text-tertiary text-[9px] font-bold uppercase">
                    {l("LIVE", "مباشر")}
                  </span>
                </div>
                <div className="text-[11px] font-medium text-on-surface truncate">
                  {op.stone_names || op.machine_code}
                </div>
                <div className="text-[10px] font-mono text-on-surface-variant">
                  {op.machine_code}
                </div>
              </Link>
            ))}

            {onSawBlocks.map((b) => (
              <div
                key={`blk-${b.id}`}
                className="rounded-lg bg-surface-container border border-secondary/35 p-2.5 space-y-1.5"
              >
                <div className="flex items-center justify-between">
                  <span className="font-mono text-xs font-bold text-on-surface">
                    {b.block_code}
                  </span>
                  <span className="text-[10px] text-secondary font-semibold">
                    {l("On Saw", "على المنشار")}
                  </span>
                </div>
                <div className="text-[11px] text-on-surface-variant truncate">
                  {b.stone_name}
                </div>
                {canWrite && (
                  <div className="flex gap-1.5 pt-1">
                    <button
                      type="button"
                      disabled={isPending}
                      onClick={() => moveBlock(b.id, "in_yard")}
                      className="flex-1 py-1 rounded bg-surface-container-highest text-on-surface-variant text-[10px] font-semibold cursor-pointer"
                    >
                      {l("← Yard", "ساحة")}
                    </button>
                    <button
                      type="button"
                      disabled={isPending}
                      onClick={() => moveBlock(b.id, "consumed")}
                      className="flex-1 py-1 rounded bg-tertiary/15 hover:bg-tertiary/25 text-tertiary text-[10px] font-bold cursor-pointer"
                    >
                      {l("Finish Cut ✓", "تم النشر ✓")}
                    </button>
                  </div>
                )}
              </div>
            ))}

            {onSawCount === 0 && (
              <p className="text-[11px] text-on-surface-variant text-center py-6">
                {l("No blocks currently on saws.", "لا توجد كتل محمّلة حالياً.")}
              </p>
            )}
          </div>
        </div>

        {/* Col 3: Awaiting QC */}
        <div className="rounded-xl bg-surface-container-low border border-outline-variant/70 overflow-hidden">
          {wipHeader(
            l("3. Awaiting QC", "3. انتظار الجودة"),
            "verified",
            awaitingQcOps.length,
            3,
            "text-warning"
          )}
          <div className="p-2.5 space-y-2 max-h-[520px] overflow-y-auto">
            {awaitingQcOps.length === 0 ? (
              <p className="text-[11px] text-tertiary text-center py-6">
                ✓ {l("All recent cuts QC-inspected.", "كل العمليات الحديثة مفحوصة.")}
              </p>
            ) : (
              awaitingQcOps.map((op) => (
                <div
                  key={op.operation_id}
                  className="rounded-lg bg-surface-container border border-warning/35 p-2.5 space-y-1.5"
                >
                  <div className="flex items-center justify-between">
                    <Link
                      href={`/dashboard/operations/${op.operation_id}`}
                      className="font-mono text-xs font-bold text-on-surface hover:text-secondary"
                    >
                      OP #{op.operation_id}
                    </Link>
                    <span className="font-mono text-[10px] text-on-surface-variant" dir="ltr">
                      {op.area_m2 ? `${op.area_m2.toFixed(0)} m²` : "—"}
                    </span>
                  </div>
                  <div className="text-[11px] text-on-surface-variant truncate">
                    {op.stone_names || op.machine_code}
                  </div>
                  <Link
                    href="/dashboard/orders"
                    className="block text-center py-1 rounded bg-warning/15 hover:bg-warning/25 text-warning text-[11px] font-bold"
                  >
                    {l("Log QC Check →", "تسجيل فحص الجودة ←")}
                  </Link>
                </div>
              ))
            )}
          </div>
        </div>

        {/* Col 4: Finished Stock */}
        <div className="rounded-xl bg-surface-container-low border border-outline-variant/70 overflow-hidden">
          {wipHeader(
            l("4. Finished Stock", "4. مخزون تام"),
            "inventory_2",
            inStockBundles.length,
            10,
            "text-tertiary"
          )}
          <div className="p-2.5 space-y-2 max-h-[520px] overflow-y-auto">
            {inStockBundles.length === 0 ? (
              <p className="text-[11px] text-on-surface-variant text-center py-6">
                {l("No slab bundles in stock.", "لا توجد ربطات ألواح بالمخزون.")}
              </p>
            ) : (
              inStockBundles.map((b) => (
                <div
                  key={b.id}
                  className="rounded-lg bg-surface-container border border-outline-variant/60 p-2.5 space-y-1.5"
                >
                  <div className="flex items-center justify-between gap-1">
                    <span className="font-mono text-xs font-bold text-on-surface">
                      {b.bundle_code}
                    </span>
                    <span className="px-1.5 py-0.5 rounded bg-tertiary/15 text-tertiary text-[10px] font-bold">
                      {l("Grade", "درجة")} {b.grade}
                    </span>
                  </div>
                  <div className="text-[11px] text-on-surface-variant truncate">
                    {b.stone_name} · {b.thickness_mm}mm
                  </div>
                  <div className="text-[10px] font-mono text-on-surface-variant" dir="ltr">
                    {b.slab_count} slabs · {Number(b.area_m2).toFixed(1)} m²
                  </div>
                  {canWrite && (
                    <button
                      type="button"
                      disabled={isPending}
                      onClick={() => moveBundle(b.id, "reserved")}
                      className="w-full mt-1 py-1 rounded bg-primary/15 hover:bg-primary/25 text-primary text-[11px] font-bold cursor-pointer disabled:opacity-50"
                    >
                      {l("Reserve for Order →", "حجز لطلب عميل ←")}
                    </button>
                  )}
                </div>
              ))
            )}
          </div>
        </div>

        {/* Col 5: Reserved / Shipped */}
        <div className="rounded-xl bg-surface-container-low border border-outline-variant/70 overflow-hidden">
          {wipHeader(
            l("5. Reserved / Shipped", "5. محجوز / مشحون"),
            "local_shipping",
            reservedOrShippedBundles.length,
            null,
            "text-primary"
          )}
          <div className="p-2.5 space-y-2 max-h-[520px] overflow-y-auto">
            {reservedOrShippedBundles.length === 0 ? (
              <p className="text-[11px] text-on-surface-variant text-center py-6">
                {l("No reserved or shipped bundles.", "لا توجد ربطات محجوزة أو مشحونة.")}
              </p>
            ) : (
              reservedOrShippedBundles.map((b) => (
                <div
                  key={b.id}
                  className="rounded-lg bg-surface-container border border-outline-variant/60 p-2.5 space-y-1.5"
                >
                  <div className="flex items-center justify-between gap-1">
                    <span className="font-mono text-xs font-bold text-on-surface">
                      {b.bundle_code}
                    </span>
                    <span
                      className={`px-1.5 py-0.5 rounded text-[10px] font-bold uppercase ${
                        b.status === "shipped"
                          ? "bg-tertiary/15 text-tertiary"
                          : "bg-primary/15 text-primary"
                      }`}
                    >
                      {b.status === "shipped"
                        ? l("Shipped", "تم الشحن")
                        : l("Reserved", "محجوز")}
                    </span>
                  </div>
                  <div className="text-[11px] text-on-surface-variant truncate">
                    {b.stone_name} · {Number(b.area_m2).toFixed(1)} m²
                  </div>
                  {canWrite && b.status === "reserved" && (
                    <button
                      type="button"
                      disabled={isPending}
                      onClick={() => moveBundle(b.id, "shipped")}
                      className="w-full mt-1 py-1 rounded bg-tertiary/15 hover:bg-tertiary/25 text-tertiary text-[11px] font-bold cursor-pointer disabled:opacity-50"
                    >
                      {l("Mark Shipped ✓", "تأكيد الشحن ✓")}
                    </button>
                  )}
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
