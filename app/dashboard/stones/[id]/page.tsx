import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getCurrentProfile } from "@/lib/auth";
import { createUserServerClient } from "@/lib/supabase/server";
import {
  fmt,
  fmtDate,
  fmtInt,
  type OperationKpiRow,
  type StoneKpiRow,
} from "@/lib/kpi";
import { getDashboardLocale } from "@/lib/i18n/server";
import { createL, translateStatus } from "@/lib/i18n";
import { PageHeroBanner } from "../../components/PageHeroBanner";
import { StoneRowActions, type RawStoneRecord } from "../StonesManagerPanel";

export const dynamic = "force-dynamic";

interface StoneDetailPageProps {
  params: Promise<{ id: string }>;
}

export async function generateMetadata({
  params,
}: StoneDetailPageProps): Promise<Metadata> {
  const { id } = await params;
  return {
    title: `Stone #${id} — Operations & Wear | WireCut OS`,
    description: "Cutting operations, production yield, speed, and diamond wire wear for stone variety",
  };
}

export default async function StoneDetailPage({ params }: StoneDetailPageProps) {
  const { id: rawId } = await params;
  const stoneId = Number(rawId);
  if (!Number.isFinite(stoneId) || stoneId <= 0) notFound();

  const [profile, supabase, locale] = await Promise.all([
    getCurrentProfile(),
    createUserServerClient(),
    getDashboardLocale(),
  ]);
  const l = createL(locale);
  const canManage =
    profile?.role === "admin" || profile?.role === "supervisor";

  const [stoneRes, kpiRes, opStonesRes] = await Promise.all([
    supabase
      .from("stones")
      .select("id, name, aliases, hardness")
      .eq("id", stoneId)
      .maybeSingle(),
    supabase
      .from("stone_kpis")
      .select("*")
      .eq("stone_id", stoneId)
      .maybeSingle(),
    supabase
      .from("operation_stones")
      .select("id, operation_id, block_no, length_mm, width_mm, height_mm, slabs, area_m2")
      .eq("stone_id", stoneId)
      .order("operation_id", { ascending: false }),
  ]);

  const stone = (stoneRes.data ?? null) as RawStoneRecord | null;
  if (!stone) notFound();

  const stoneKpi = (kpiRes.data ?? null) as StoneKpiRow | null;
  const stoneBlocks = opStonesRes.data ?? [];
  const opIds = Array.from(
    new Set(
      stoneBlocks
        .map((b) => b.operation_id)
        .filter((id): id is number => Number.isFinite(id))
    )
  );

  let operations: OperationKpiRow[] = [];
  if (opIds.length > 0) {
    const { data } = await supabase
      .from("operation_kpis")
      .select("*")
      .in("operation_id", opIds)
      .order("started_at", { ascending: false })
      .order("operation_id", { ascending: false });
    operations = (data ?? []) as OperationKpiRow[];
  }

  // Group blocks for this stone per operation
  const blocksByOp = new Map<
    number,
    { count: number; slabs: number; areaM2: number; blockNos: string[] }
  >();
  for (const b of stoneBlocks) {
    const cur = blocksByOp.get(b.operation_id) ?? {
      count: 0,
      slabs: 0,
      areaM2: 0,
      blockNos: [],
    };
    cur.count += 1;
    cur.slabs += Number(b.slabs ?? 0);
    cur.areaM2 += Number(b.area_m2 ?? 0);
    if (b.block_no) cur.blockNos.push(b.block_no);
    blocksByOp.set(b.operation_id, cur);
  }

  const h = stone.hardness ?? 5;
  const totalStoneSlabs = stoneBlocks.reduce((acc, b) => acc + Number(b.slabs ?? 0), 0);
  const totalStoneArea = stoneBlocks.reduce((acc, b) => acc + Number(b.area_m2 ?? 0), 0);

  return (
    <div className="p-space-lg space-y-space-lg max-w-[1720px] mx-auto w-full">
      <PageHeroBanner
        icon="view_in_ar"
        sectionTag={l("STONE VARIETY PROFILE", "ملف نوع الحجر")}
        title={stone.name}
        badge={
          <span
            className={`px-2 py-0.5 rounded-full font-mono text-[10px] font-bold uppercase ${
              h >= 8
                ? "text-error bg-error/15"
                : h >= 6
                  ? "text-warning bg-warning/15"
                  : "text-tertiary bg-tertiary/15"
            }`}
          >
            {l(`MOHS HARDNESS ${stone.hardness ?? "—"}`, `الصلابة ${stone.hardness ?? "—"}`)}
          </span>
        }
        description={l(
          `${fmtInt(operations.length)} operations · ${fmtInt(stoneBlocks.length)} blocks cut · Aliases: ${(stone.aliases ?? []).join(", ") || "—"}`,
          `${fmtInt(operations.length)} عملية · ${fmtInt(stoneBlocks.length)} كتلة منشورة · المسميات البديلة: ${(stone.aliases ?? []).join(", ") || "—"}`
        )}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Link
              href="/dashboard/stones"
              className="px-space-sm py-1.5 rounded-lg bg-surface-container hover:bg-surface-container-high text-on-surface font-label-sm text-label-sm uppercase flex items-center gap-1.5 border border-outline-variant/60 transition-colors"
            >
              <span className="material-symbols-outlined text-[15px]">
                arrow_back
              </span>
              {l("All Stones", "كل الأحجار")}
            </Link>
            {canManage && (
              <StoneRowActions
                stone={stone}
                operationsCount={operations.length}
                redirectOnDelete
              />
            )}
          </div>
        }
      />

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-space-sm font-mono">
        <div className="bg-surface-container rounded-lg p-space-sm border border-outline-variant/60">
          <span className="font-label-sm text-[10px] font-sans uppercase text-outline">
            {l("Total Sawn Area", "إجمالي المساحة المنشورة")}
          </span>
          <div className="font-data-display text-data-display text-secondary font-bold mt-1" dir="ltr">
            {fmt(stoneKpi?.total_area_m2 ?? totalStoneArea, 1, "m²")}
          </div>
          <span className="text-[11px] font-sans text-outline">
            {fmtInt(stoneKpi?.total_slabs ?? totalStoneSlabs)} {l("slabs", "لوح")} · {fmtInt(stoneBlocks.length)} {l("blocks", "كتلة")}
          </span>
        </div>

        <div className="bg-surface-container rounded-lg p-space-sm border border-outline-variant/60">
          <span className="font-label-sm text-[10px] font-sans uppercase text-outline">
            {l("Avg Cutting Speed", "متوسط سرعة النشر")}
          </span>
          <div className="font-data-display text-data-display text-on-surface font-bold mt-1" dir="ltr">
            {fmt(stoneKpi?.speed_m2_h, 2, "m²/h")}
          </div>
          <span className="text-[11px] font-sans text-outline">
            {fmt(stoneKpi?.allocated_hours, 1, "h")} {l("allocated runtime", "ساعات مخصصة")}
          </span>
        </div>

        <div className="bg-surface-container rounded-lg p-space-sm border border-outline-variant/60">
          <span className="font-label-sm text-[10px] font-sans uppercase text-outline">
            {l("Diamond Wire Wear", "استهلاك السلك الماسي")}
          </span>
          <div className="font-data-display text-data-display text-tertiary font-bold mt-1" dir="ltr">
            {fmt(stoneKpi?.line_per_m2, 2, "m/m²")}
          </div>
          <span className="text-[11px] font-sans text-outline">
            {l("Pro-rata recipe wear index", "مؤشر التآكل النسبي")}
          </span>
        </div>

        <div className="bg-surface-container rounded-lg p-space-sm border border-outline-variant/60">
          <span className="font-label-sm text-[10px] font-sans uppercase text-outline">
            {l("Cutting Operations", "عمليات النشر")}
          </span>
          <div className="font-data-display text-data-display text-primary font-bold mt-1">
            {fmtInt(operations.length)}
          </div>
          <span className="text-[11px] font-sans text-outline">
            {l(`${(stone.aliases ?? []).length} recognized alias(es)`, `${(stone.aliases ?? []).length} مسمى بديل`)}
          </span>
        </div>
      </div>

      {/* Operations Table */}
      <div className="bg-surface-container rounded-xl p-space-md border border-outline-variant/60 space-y-space-md">
        <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-outline-variant/40">
          <div>
            <h2 className="font-headline-sm text-headline-sm text-on-surface font-semibold">
              {l(`Operations Cutting ${stone.name}`, `عمليات نشر ${stone.name}`)}
            </h2>
            <p className="font-mono text-[11px] text-outline">
              {l(
                "All saw runs containing blocks of this stone variety.",
                "جميع عمليات النشر التي تضمنت كتلاً من هذا النوع."
              )}
            </p>
          </div>
          <span className="px-2.5 py-1 rounded-full bg-surface-container-low border border-outline-variant/60 font-mono text-[11px] text-on-surface font-semibold">
            {fmtInt(operations.length)} {l("operations", "عملية")}
          </span>
        </div>

        <div className="overflow-x-auto rounded-lg bg-surface-container-lowest">
          <table className="w-full text-start border-collapse text-body-sm">
            <thead>
              <tr className="bg-surface-container-low text-outline font-label-sm text-[11px] uppercase tracking-wider h-10">
                <th className="px-3 py-2 text-start">{l("Op #", "العملية")}</th>
                <th className="px-3 py-2 text-start">{l("Started → Ended", "البداية ← النهاية")}</th>
                <th className="px-3 py-2 text-start">{l("Saw / Wire", "المنشار / السلك")}</th>
                <th className="px-3 py-2 text-start">{l("Operator", "المشغل")}</th>
                <th className="px-3 py-2 text-start">{l("Blocks", "الكتل")}</th>
                <th className="px-3 py-2 text-end">{l("Stone Slabs", "ألواح الحجر")}</th>
                <th className="px-3 py-2 text-end">{l("Stone Area (m²)", "مساحة الحجر (m²)")}</th>
                <th className="px-3 py-2 text-end">{l("Op Hours", "ساعات العملية")}</th>
                <th className="px-3 py-2 text-center">{l("Status", "الحالة")}</th>
                <th className="px-3 py-2 text-end">{l("Actions", "إجراءات")}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-surface-container-high/40 font-mono text-[12px]">
              {operations.length === 0 ? (
                <tr>
                  <td colSpan={10} className="px-4 py-8 text-center text-outline font-sans">
                    {l(
                      "No cutting operations recorded for this stone variety yet.",
                      "لا توجد عمليات نشر مسجلة لهذا النوع من الأحجار حتى الآن."
                    )}
                  </td>
                </tr>
              ) : (
                operations.map((op) => {
                  const opId = op.operation_id!;
                  const blk = blocksByOp.get(opId);
                  const opStatusClass =
                    op.status === "completed"
                      ? "text-tertiary bg-tertiary/10 border-tertiary/30"
                      : op.status === "running"
                        ? "text-warning bg-warning/10 border-warning/30"
                        : "text-error bg-error/10 border-error/30";

                  return (
                    <tr
                      key={opId}
                      className="hover:bg-surface-container-high/40 transition-colors"
                    >
                      <td className="px-3 py-2.5 text-start font-bold">
                        <Link
                          href={`/dashboard/operations/${opId}`}
                          className="text-secondary hover:underline"
                          dir="ltr"
                        >
                          #{opId}
                        </Link>
                      </td>
                      <td className="px-3 py-2.5 text-start text-[11px] text-outline" dir="ltr">
                        <div className="text-on-surface">{fmtDate(op.started_at)}</div>
                        <div>{fmtDate(op.ended_at)}</div>
                      </td>
                      <td className="px-3 py-2.5 text-start" dir="ltr">
                        <div className="font-semibold text-on-surface">{op.machine_code ?? "—"}</div>
                        {op.wire_serial ? (
                          <Link
                            href={`/dashboard/wires/${encodeURIComponent(op.wire_serial)}`}
                            className="text-[10px] text-secondary hover:underline"
                          >
                            {op.wire_serial}
                          </Link>
                        ) : (
                          <div className="text-[10px] text-outline">—</div>
                        )}
                      </td>
                      <td className="px-3 py-2.5 text-start font-sans">
                        {op.operator_start ? (
                          <Link
                            href={`/dashboard/operators/${encodeURIComponent(op.operator_start)}`}
                            className="text-on-surface hover:text-secondary hover:underline"
                          >
                            {op.operator_start}
                          </Link>
                        ) : (
                          <span className="text-outline">—</span>
                        )}
                      </td>
                      <td className="px-3 py-2.5 text-start text-[11px] text-outline" dir="ltr">
                        {blk && blk.blockNos.length > 0
                          ? blk.blockNos.join(", ")
                          : `${blk?.count ?? 1}×`}
                      </td>
                      <td className="px-3 py-2.5 text-end text-on-surface">
                        {fmtInt(blk?.slabs ?? op.slabs)}
                      </td>
                      <td className="px-3 py-2.5 text-end font-bold text-secondary" dir="ltr">
                        {fmt(blk?.areaM2 ?? op.area_m2, 2)}
                      </td>
                      <td className="px-3 py-2.5 text-end text-on-surface" dir="ltr">
                        {fmt(op.hours, 2, "h")}
                      </td>
                      <td className="px-3 py-2.5 text-center font-sans">
                        <span className={`px-2 py-0.5 rounded text-[10px] font-bold border ${opStatusClass}`}>
                          {translateStatus(op.status ?? "", locale)}
                        </span>
                      </td>
                      <td className="px-3 py-2.5 text-end font-sans">
                        <Link
                          href={`/dashboard/operations/${opId}`}
                          className="inline-flex items-center gap-1 px-2 py-1 rounded bg-surface-container hover:bg-surface-container-high border border-outline-variant/60 text-[11px] text-on-surface"
                        >
                          {l("View", "عرض")}
                        </Link>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
