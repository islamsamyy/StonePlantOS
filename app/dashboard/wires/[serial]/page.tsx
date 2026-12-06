import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getCurrentProfile } from "@/lib/auth";
import { createUserServerClient } from "@/lib/supabase/server";
import {
  fmt,
  fmtDate,
  fmtInt,
  type OperationInOpStopSummary,
  type OperationKpiRow,
  type WireKpiRow,
} from "@/lib/kpi";
import { analyzeTelemetryStops } from "@/lib/machine-log";
import { getPlatformConfig } from "@/lib/platform-config-server";
import { predictWireRemainingLife } from "@/lib/wire-life";
import { computeWireDetailMetrics } from "@/lib/wire-metrics";
import { getDashboardLocale } from "@/lib/i18n/server";
import { createL, translateStatus } from "@/lib/i18n";
import { PageHeroBanner } from "../../components/PageHeroBanner";
import { WireInlineEditForm, type RawWireRecord } from "../WireManagerPanel";

export const dynamic = "force-dynamic";

interface WireDetailPageProps {
  params: Promise<{ serial: string }>;
}

export async function generateMetadata({
  params,
}: WireDetailPageProps): Promise<Metadata> {
  const { serial: rawSerial } = await params;
  const serial = decodeURIComponent(rawSerial);
  return {
    title: `Wire ${serial} | WireCut OS`,
    description: `Operations, total production, total operating hours with stops, and net operating hours without stops for diamond wire ${serial}`,
  };
}

export default async function WireDetailPage({ params }: WireDetailPageProps) {
  const { serial: rawSerial } = await params;
  const serial = decodeURIComponent(rawSerial).trim();
  if (!serial) notFound();

  const [profile, supabase, locale, platformConfig] = await Promise.all([
    getCurrentProfile(),
    createUserServerClient(),
    getDashboardLocale(),
    getPlatformConfig(),
  ]);
  const l = createL(locale);
  const canManage =
    profile?.role === "admin" || profile?.role === "supervisor";

  const [wireKpiRes, rawWireRes, opsRes] = await Promise.all([
    supabase
      .from("wire_kpis")
      .select("*")
      .eq("wire_serial", serial)
      .maybeSingle(),
    supabase
      .from("wires")
      .select(
        "id, serial, bead_diameter_initial_mm, bead_diameter_min_mm, initial_length_m, status"
      )
      .eq("serial", serial)
      .maybeSingle(),
    supabase
      .from("operation_kpis")
      .select("*")
      .eq("wire_serial", serial)
      .order("started_at", { ascending: false })
      .order("operation_id", { ascending: false }),
  ]);

  const wireKpi = (wireKpiRes.data ?? null) as WireKpiRow | null;
  const rawWire = (rawWireRes.data ?? null) as RawWireRecord | null;
  const ops = (opsRes.data ?? []) as OperationKpiRow[];

  if (!wireKpi && !rawWire && ops.length === 0) {
    notFound();
  }

  const opIds = ops
    .map((o) => o.operation_id)
    .filter((id): id is number => id !== null && Number.isFinite(id));

  const inOpStopsByOp: Record<number, OperationInOpStopSummary> = {};

  if (opIds.length > 0) {
    const [summaryRes, dbStopsRes] = await Promise.all([
      supabase
        .from("operation_telemetry_summary")
        .select(
          "operation_id, in_operation_stop_minutes, active_cutting_minutes, stop_count"
        )
        .in("operation_id", opIds),
      supabase
        .from("operation_stops")
        .select("operation_id, duration_min")
        .in("operation_id", opIds),
    ]);

    const coveredBySummary = new Set<number>();
    for (const row of summaryRes.data ?? []) {
      coveredBySummary.add(row.operation_id);
      inOpStopsByOp[row.operation_id] = {
        in_operation_stop_minutes: Number(row.in_operation_stop_minutes ?? 0),
        active_cutting_minutes: Number(row.active_cutting_minutes ?? 0),
        stop_count: Number(row.stop_count ?? 0),
      };
    }

    const dbStopsByOp = new Map<number, { totalMin: number; count: number }>();
    for (const row of dbStopsRes.data ?? []) {
      const cur = dbStopsByOp.get(row.operation_id) ?? { totalMin: 0, count: 0 };
      cur.totalMin += Number(row.duration_min ?? 0);
      cur.count += 1;
      dbStopsByOp.set(row.operation_id, cur);
    }

    // Fallback to raw telemetry only for ops missing precomputed summaries
    const missingSummaryIds = opIds.filter((id) => !coveredBySummary.has(id));
    if (missingSummaryIds.length > 0) {
      const telemRes = await supabase
        .from("telemetry")
        .select("operation_id, ts, channels")
        .in("operation_id", missingSummaryIds)
        .order("operation_id", { ascending: true })
        .order("ts", { ascending: true })
        .limit(10000);

      const telemByOp = new Map<
        number,
        Array<{ ts: string; channels: Record<string, number> }>
      >();
      for (const row of telemRes.data ?? []) {
        const list = telemByOp.get(row.operation_id) ?? [];
        list.push({
          ts: row.ts,
          channels: (row.channels ?? {}) as Record<string, number>,
        });
        telemByOp.set(row.operation_id, list);
      }

      for (const [opId, pts] of telemByOp.entries()) {
        const analysis = analyzeTelemetryStops(pts);
        inOpStopsByOp[opId] = {
          in_operation_stop_minutes: analysis.in_operation_stop_minutes,
          active_cutting_minutes: analysis.active_cutting_minutes,
          stop_count: analysis.in_operation_stops.length,
        };
      }
    }

    // Merge persisted operation_stops (manual + edited stops take precedence when larger)
    for (const [opId, agg] of dbStopsByOp.entries()) {
      const existing = inOpStopsByOp[opId];
      if (!existing) {
        inOpStopsByOp[opId] = {
          in_operation_stop_minutes: agg.totalMin,
          active_cutting_minutes: 0,
          stop_count: agg.count,
        };
      } else if (
        agg.count > existing.stop_count ||
        agg.totalMin > existing.in_operation_stop_minutes
      ) {
        inOpStopsByOp[opId] = {
          ...existing,
          in_operation_stop_minutes: Math.max(
            existing.in_operation_stop_minutes,
            agg.totalMin
          ),
          stop_count: Math.max(existing.stop_count, agg.count),
        };
      }
    }
  }

  const metrics = computeWireDetailMetrics(ops, inOpStopsByOp);
  const kpiCfg = platformConfig.kpi_config;
  const wireStatus = rawWire?.status ?? wireKpi?.wire_status ?? "ACTIVE";

  const pred = predictWireRemainingLife(
    {
      initialBeadMm: rawWire?.bead_diameter_initial_mm,
      minBeadMm: rawWire?.bead_diameter_min_mm,
      currentBeadMm: wireKpi?.estimated_bead_diameter_mm,
      totalAreaM2: metrics.totalProductionM2 || wireKpi?.total_area_m2,
      dbStatus: wireStatus,
    },
    {
      initialBeadMm: kpiCfg.default_bead_initial_mm,
      minBeadMm: kpiCfg.default_bead_min_mm,
    }
  );

  const statusBadgeClass =
    wireStatus === "RETIRED" || pred.urgency === "retire"
      ? "text-error bg-error/10 border-error/30"
      : wireStatus === "INSPECTION" || pred.urgency === "inspect"
        ? "text-warning bg-warning/10 border-warning/30"
        : "text-tertiary bg-tertiary/10 border-tertiary/30";

  return (
    <main className="relative bg-surface min-h-[calc(100vh-3.5rem)]">
      <div className="flex flex-col w-full p-space-lg space-y-space-md max-w-[1720px] mx-auto text-on-surface">
        {/* Hero Banner */}
        <PageHeroBanner
          icon="cable"
          sectionTag={l("DIAMOND WIRE PROFILE", "ملف السلك الماسي")}
          title={serial}
          badge={
            <div className="flex items-center gap-2">
              <span
                className={`px-2 py-0.5 rounded-full text-[10px] tracking-wider uppercase font-bold border ${statusBadgeClass}`}
              >
                {translateStatus(wireStatus, locale)}
              </span>
              <span className="px-2 py-0.5 rounded-full bg-secondary/15 text-secondary font-label-sm text-[10px] tracking-wider uppercase font-bold">
                {l(
                  `${metrics.operationsCount} OPERATIONS`,
                  `${metrics.operationsCount} عملية`
                )}
              </span>
            </div>
          }
          description={l(
            "Complete wire performance ledger: all cutting operations, total production yield, total operating hours (with stops), and net active cutting hours (without stops).",
            "السجل الكامل لأداء السلك الماسي: جميع عمليات النشر، إجمالي الإنتاج، إجمالي ساعات التشغيل بالتوقفات، وساعات التشغيل الصافية بدون توقفات."
          )}
          actions={
            <>
              <Link
                href="/dashboard/wires"
                className="px-space-sm py-1.5 rounded-lg bg-surface-container hover:bg-surface-container-high text-on-surface font-label-sm text-label-sm uppercase flex items-center gap-1.5 border border-outline-variant/60 transition-colors"
              >
                <span className="material-symbols-outlined text-[15px] rtl:rotate-180">
                  arrow_back
                </span>
                {l("All Wires", "كل الأسلاك")}
              </Link>
              <Link
                href={`/dashboard/reports/wire-operations/print?wire=${encodeURIComponent(serial)}&range=all&lang=bilingual&orientation=landscape`}
                className="px-space-sm py-1.5 rounded-lg bg-tertiary text-on-tertiary font-label-sm text-label-sm uppercase font-semibold flex items-center gap-1.5 hover:opacity-90 transition-opacity"
              >
                <span className="material-symbols-outlined text-[15px]">
                  print
                </span>
                {l("Print Wire Report", "طباعة تقرير السلك")}
              </Link>
              <Link
                href={`/dashboard/operations?wire=${encodeURIComponent(serial)}`}
                className="px-space-sm py-1.5 rounded-lg bg-secondary text-on-secondary font-label-sm text-label-sm uppercase font-semibold flex items-center gap-1.5 hover:bg-secondary-fixed transition-colors"
              >
                <span className="material-symbols-outlined text-[15px]">
                  filter_list
                </span>
                {l("Filter in Operations", "تصفية في العمليات")}
              </Link>
            </>
          }
        />

        {/* PRIMARY 4 KPI CARDS */}
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-space-sm font-mono">
          {/* Card 1: Total Production */}
          <div className="bg-surface-container rounded p-space-md flex flex-col justify-between border border-outline-variant/30">
            <div className="flex items-center justify-between">
              <span className="font-label-sm text-label-sm uppercase text-outline font-sans">
                {l("Total Production", "إجمالي الإنتاج")}
              </span>
              <span className="material-symbols-outlined text-[18px] text-secondary">
                square_foot
              </span>
            </div>
            <div className="my-space-xs flex items-baseline gap-2" dir="ltr">
              <span className="font-data-display text-data-display text-on-surface font-bold tabular-nums">
                {fmt(metrics.totalProductionM2, 2)}
              </span>
              <span className="font-label-md text-label-md text-outline">
                m²
              </span>
            </div>
            <div className="flex items-center justify-between font-label-sm text-label-sm">
              <span className="text-on-surface-variant font-data-metric">
                {fmtInt(metrics.totalSlabs)} {l("slabs", "لوح")} ·{" "}
                {fmtInt(metrics.operationsCount)} {l("ops", "عملية")}
              </span>
              <span className="text-secondary font-data-metric font-semibold" dir="ltr">
                {fmt(metrics.avgProductionPerOpM2, 1)} m²/{l("op", "عملية")}
              </span>
            </div>
          </div>

          {/* Card 2: Total Operating Hours (Including Stops) */}
          <div className="bg-surface-container rounded p-space-md flex flex-col justify-between border border-outline-variant/30">
            <div className="flex items-center justify-between">
              <span className="font-label-sm text-label-sm uppercase text-outline font-sans">
                {l(
                  "Total Hours (With Stops)",
                  "إجمالي ساعات التشغيل (بالتوقفات)"
                )}
              </span>
              <span className="material-symbols-outlined text-[18px] text-primary">
                schedule
              </span>
            </div>
            <div className="my-space-xs flex items-baseline gap-2" dir="ltr">
              <span className="font-data-display text-data-display text-on-surface font-bold tabular-nums">
                {fmt(metrics.totalHoursWithStops, 2)}
              </span>
              <span className="font-label-md text-label-md text-outline">
                {l("hrs", "ساعة")}
              </span>
            </div>
            <div className="flex items-center justify-between font-label-sm text-label-sm">
              <span className="text-outline font-data-metric">
                {l("Gross Rate:", "المعدل الإجمالي:")}{" "}
                <span dir="ltr" className="text-on-surface font-semibold">
                  {fmt(metrics.grossRateM2H, 2, "m²/h")}
                </span>
              </span>
              <span className="text-outline font-data-metric" dir="ltr">
                {metrics.operationsCount > 0
                  ? `${fmt(
                      metrics.totalHoursWithStops / metrics.operationsCount,
                      1
                    )} h/${l("op", "عملية")}`
                  : "—"}
              </span>
            </div>
          </div>

          {/* Card 3: Net Operating Hours (Without Stops) */}
          <div className="bg-surface-container rounded p-space-md flex flex-col justify-between border border-tertiary/40">
            <div className="flex items-center justify-between">
              <span className="font-label-sm text-label-sm uppercase text-tertiary font-sans font-semibold">
                {l(
                  "Net Hours (Without Stops)",
                  "ساعات التشغيل (بدون توقفات)"
                )}
              </span>
              <span className="material-symbols-outlined text-[18px] text-tertiary">
                play_circle
              </span>
            </div>
            <div className="my-space-xs flex items-baseline gap-2" dir="ltr">
              <span className="font-data-display text-data-display text-tertiary font-bold tabular-nums">
                {fmt(metrics.netHoursWithoutStops, 2)}
              </span>
              <span className="font-label-md text-label-md text-outline">
                {l("hrs", "ساعة")}
              </span>
            </div>
            <div className="flex items-center justify-between font-label-sm text-label-sm">
              <span className="text-outline font-data-metric">
                {l("Net Rate:", "المعدل الصافي:")}{" "}
                <span dir="ltr" className="text-on-surface font-semibold">
                  {fmt(metrics.netRateM2H, 2, "m²/h")}
                </span>
              </span>
              <span className="text-tertiary font-data-metric bg-tertiary-container/15 px-1.5 py-0.5 rounded font-semibold" dir="ltr">
                {fmt(metrics.cuttingEfficiencyPct, 1)}% {l("active", "فعلي")}
              </span>
            </div>
          </div>

          {/* Card 4: Total In-Operation Stops */}
          <div className="bg-surface-container rounded p-space-md flex flex-col justify-between border border-warning/30">
            <div className="flex items-center justify-between">
              <span className="font-label-sm text-label-sm uppercase text-warning font-sans">
                {l("In-Operation Stops", "إجمالي التوقفات أثناء التشغيل")}
              </span>
              <span className="material-symbols-outlined text-[18px] text-warning">
                pause_circle
              </span>
            </div>
            <div className="my-space-xs flex items-baseline gap-2" dir="ltr">
              <span className="font-data-display text-data-display text-warning font-bold tabular-nums">
                {fmt(metrics.totalStopHours, 2)}
              </span>
              <span className="font-label-md text-label-md text-outline">
                {l("hrs", "ساعة")}
              </span>
            </div>
            <div className="flex items-center justify-between font-label-sm text-label-sm">
              <span className="text-outline font-data-metric" dir="ltr">
                {fmt(metrics.totalStopMinutes, 0)} {l("min", "دقيقة")}
              </span>
              <span className="text-warning font-data-metric font-semibold">
                {fmtInt(metrics.totalStopCount)} {l("stops", "توقف")}
              </span>
            </div>
          </div>
        </div>

        {/* SECONDARY WIRE SPECS & LIFECYCLE STRIP */}
        <div className="bg-surface-container rounded-xl p-space-md border border-outline-variant/60">
          <div className="grid grid-cols-2 md:grid-cols-5 gap-4 font-mono text-xs">
            <div>
              <div className="text-[10px] font-sans uppercase text-outline">
                {l("Est. Bead Diameter", "قطر الخرز المقدر")}
              </div>
              <div className="text-sm font-bold text-on-surface mt-0.5" dir="ltr">
                Ø {fmt(wireKpi?.estimated_bead_diameter_mm ?? pred.currentBeadMm, 2, "mm")}
              </div>
              <div className="text-[11px] text-outline" dir="ltr">
                {fmt(pred.initialBeadMm, 2)} → {fmt(pred.minBeadMm, 2)} mm
              </div>
            </div>

            <div>
              <div className="text-[10px] font-sans uppercase text-outline">
                {l("Est. Remaining Life", "العمر المتبقي المقدر")}
              </div>
              <div className="text-sm font-bold text-tertiary mt-0.5" dir="ltr">
                {fmt(pred.lifeRemainingPct, 0)}%
              </div>
              <div className="text-[11px] text-outline font-sans">
                {pred.estimatedRemainingM2 !== null
                  ? l(
                      `~${fmt(pred.estimatedRemainingM2, 0)} m² left`,
                      `~${fmt(pred.estimatedRemainingM2, 0)} m² متبقي`
                    )
                  : l("Insufficient wear data", "بيانات تآكل غير كافية")}
              </div>
            </div>

            <div>
              <div className="text-[10px] font-sans uppercase text-outline">
                {l("Wire Line Consumed", "السلك المستهلك")}
              </div>
              <div className="text-sm font-bold text-on-surface mt-0.5" dir="ltr">
                {fmt(metrics.totalLineUsedM ?? wireKpi?.total_line_used_m, 1, "m")}
              </div>
              <div className="text-[11px] text-outline" dir="ltr">
                {fmt(metrics.linePerM2 ?? wireKpi?.line_per_m2, 2, "m/m²")}
              </div>
            </div>

            <div>
              <div className="text-[10px] font-sans uppercase text-outline">
                {l("Energy Consumed", "الطاقة المستهلكة")}
              </div>
              <div className="text-sm font-bold text-on-surface mt-0.5" dir="ltr">
                {fmt(metrics.totalPowerKwh, 1, "kWh")}
              </div>
              <div className="text-[11px] text-outline" dir="ltr">
                {fmt(metrics.powerPerM2Kwh, 2, "kWh/m²")}
              </div>
            </div>

            <div>
              <div className="text-[10px] font-sans uppercase text-outline">
                {l("First → Last Use", "أول ← آخر استخدام")}
              </div>
              <div className="text-xs font-semibold text-on-surface mt-0.5" dir="ltr">
                {fmtDate(metrics.firstUseAt ?? wireKpi?.first_use_at)}
              </div>
              <div className="text-[11px] text-outline" dir="ltr">
                → {fmtDate(metrics.lastUseAt ?? wireKpi?.last_use_at)}
              </div>
            </div>
          </div>

          {canManage && rawWire && (
            <div className="mt-4 pt-3 border-t border-outline-variant/40 flex flex-wrap items-center justify-between gap-3">
              <span className="text-xs font-sans text-outline">
                {l(
                  "Manage Wire Bead Spec & Status:",
                  "تعديل مواصفات وحالة السلك:"
                )}
              </span>
              <WireInlineEditForm
                wire={rawWire}
                operationsCount={ops.length}
                redirectOnChange
              />
            </div>
          )}
        </div>

        {/* OPERATIONS TABLE FOR THIS WIRE */}
        <div className="bg-surface-container rounded-xl p-space-md border border-outline-variant/60 space-y-space-md">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="font-headline-sm text-headline-sm text-on-surface font-semibold">
                {l(
                  `Wire Operations Ledger (${metrics.operationsCount})`,
                  `سجل عمليات السلك (${metrics.operationsCount})`
                )}
              </h2>
              <p className="font-mono text-[11px] text-outline">
                {l(
                  `${metrics.completedCount} Completed · ${metrics.runningCount} Running · ${metrics.abortedCount} Aborted`,
                  `${metrics.completedCount} مكتملة · ${metrics.runningCount} جارية · ${metrics.abortedCount} ملغاة`
                )}
              </p>
            </div>
          </div>

          <div className="overflow-x-auto rounded-lg bg-surface-container-lowest">
            <table className="w-full text-start border-collapse text-body-sm">
              <thead>
                <tr className="bg-surface-container-low text-outline font-label-sm text-[11px] uppercase tracking-wider h-10">
                  <th className="px-3 py-2 text-start">{l("Op #", "العملية")}</th>
                  <th className="px-3 py-2 text-start">{l("Started → Ended", "البداية ← النهاية")}</th>
                  <th className="px-3 py-2 text-start">{l("Saw / Groove", "المنشار / المجاري")}</th>
                  <th className="px-3 py-2 text-start">{l("Stone / Blocks", "الحجر / الكتل")}</th>
                  <th className="px-3 py-2 text-end">{l("Slabs", "الألواح")}</th>
                  <th className="px-3 py-2 text-end">{l("Production (m²)", "الإنتاج (m²)")}</th>
                  <th className="px-3 py-2 text-end">
                    {l("Total Hours (w/ Stops)", "إجمالي الساعات (بالتوقفات)")}
                  </th>
                  <th className="px-3 py-2 text-end">
                    {l("Stops", "التوقفات")}
                  </th>
                  <th className="px-3 py-2 text-end">
                    {l("Net Hours (No Stops)", "التشغيل الصافي (بدون توقفات)")}
                  </th>
                  <th className="px-3 py-2 text-end">{l("Net Rate", "المعدل الصافي")}</th>
                  <th className="px-3 py-2 text-center">{l("Status", "الحالة")}</th>
                  <th className="px-3 py-2 text-end">{l("Actions", "إجراءات")}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-surface-container-high/40 font-mono text-[12px]">
                {metrics.rows.length === 0 ? (
                  <tr>
                    <td
                      colSpan={12}
                      className="px-4 py-8 text-center text-outline font-sans"
                    >
                      {l(
                        "No cutting operations recorded for this diamond wire yet.",
                        "لا توجد عمليات نشر مسجلة لهذا السلك الماسي حتى الآن."
                      )}
                    </td>
                  </tr>
                ) : (
                  metrics.rows.map((row) => {
                    const { op } = row;
                    const opStatusClass =
                      op.status === "completed"
                        ? "text-tertiary bg-tertiary/10 border-tertiary/30"
                        : op.status === "running"
                          ? "text-warning bg-warning/10 border-warning/30"
                          : "text-error bg-error/10 border-error/30";

                    return (
                      <tr
                        key={op.operation_id}
                        className="hover:bg-surface-container-high/40 transition-colors"
                      >
                        <td className="px-3 py-2.5 text-start font-bold">
                          <Link
                            href={`/dashboard/operations/${op.operation_id}`}
                            className="text-secondary hover:underline"
                            dir="ltr"
                          >
                            #{op.operation_id}
                          </Link>
                        </td>
                        <td className="px-3 py-2.5 text-start text-[11px] text-outline" dir="ltr">
                          <div className="text-on-surface">{fmtDate(op.started_at)}</div>
                          <div>{fmtDate(op.ended_at)}</div>
                        </td>
                        <td className="px-3 py-2.5 text-start" dir="ltr">
                          <div className="font-semibold text-on-surface">
                            {op.machine_code ?? "—"}
                          </div>
                          <div className="text-[10px] text-outline">
                            {op.groove_set !== null ? `G#${op.groove_set}` : "—"}
                          </div>
                        </td>
                        <td className="px-3 py-2.5 text-start font-sans max-w-[220px]">
                          <div className="font-semibold text-on-surface truncate">
                            {op.stone_names ?? "—"}
                          </div>
                          {op.block_nos && (
                            <div className="text-[10px] font-mono text-outline truncate" dir="ltr">
                              {op.block_nos}
                            </div>
                          )}
                        </td>
                        <td className="px-3 py-2.5 text-end text-on-surface">
                          {fmtInt(op.slabs)}
                        </td>
                        <td className="px-3 py-2.5 text-end font-bold text-secondary" dir="ltr">
                          {fmt(op.area_m2, 2)}
                        </td>
                        <td className="px-3 py-2.5 text-end text-on-surface font-semibold" dir="ltr">
                          {fmt(row.totalHoursWithStops, 2, "h")}
                        </td>
                        <td className="px-3 py-2.5 text-end" dir="ltr">
                          {row.stopHours > 0 ? (
                            <div>
                              <span className="text-warning font-semibold">
                                {fmt(row.stopHours, 2, "h")}
                              </span>
                              <div className="text-[10px] text-outline">
                                {fmt(row.stopMinutes, 0)}m · {row.stopCount}×
                              </div>
                            </div>
                          ) : (
                            <span className="text-outline">0.00 h</span>
                          )}
                        </td>
                        <td className="px-3 py-2.5 text-end font-bold text-tertiary" dir="ltr">
                          {fmt(row.netHoursWithoutStops, 2, "h")}
                        </td>
                        <td className="px-3 py-2.5 text-end text-on-surface" dir="ltr">
                          {fmt(row.netRateM2H, 2, "m²/h")}
                        </td>
                        <td className="px-3 py-2.5 text-center font-sans">
                          <span
                            className={`px-2 py-0.5 rounded text-[10px] font-bold border ${opStatusClass}`}
                          >
                            {translateStatus(op.status ?? "", locale)}
                          </span>
                        </td>
                        <td className="px-3 py-2.5 text-end">
                          <Link
                            href={`/dashboard/operations/${op.operation_id}/print`}
                            title={l("Print Job Sheet", "طباعة تذكرة العملية")}
                            className="inline-flex items-center gap-1 px-2 py-1 rounded bg-surface-container hover:bg-surface-container-high border border-outline-variant/60 text-[11px] font-sans text-on-surface"
                          >
                            <span className="material-symbols-outlined text-[14px]">
                              print
                            </span>
                            {l("Print", "طباعة")}
                          </Link>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
              {metrics.rows.length > 0 && (
                <tfoot>
                  <tr className="bg-surface-container-low border-t-2 border-outline-variant font-mono text-[12px] font-bold text-on-surface">
                    <td colSpan={4} className="px-3 py-3 text-start font-sans uppercase text-xs">
                      {l(
                        `Total (${metrics.operationsCount} Operations)`,
                        `الإجمالي (${metrics.operationsCount} عملية)`
                      )}
                    </td>
                    <td className="px-3 py-3 text-end">
                      {fmtInt(metrics.totalSlabs)}
                    </td>
                    <td className="px-3 py-3 text-end text-secondary" dir="ltr">
                      {fmt(metrics.totalProductionM2, 2, "m²")}
                    </td>
                    <td className="px-3 py-3 text-end" dir="ltr">
                      {fmt(metrics.totalHoursWithStops, 2, "h")}
                    </td>
                    <td className="px-3 py-3 text-end text-warning" dir="ltr">
                      {fmt(metrics.totalStopHours, 2, "h")} ({fmtInt(metrics.totalStopCount)}×)
                    </td>
                    <td className="px-3 py-3 text-end text-tertiary" dir="ltr">
                      {fmt(metrics.netHoursWithoutStops, 2, "h")}
                    </td>
                    <td className="px-3 py-3 text-end" dir="ltr">
                      {fmt(metrics.netRateM2H, 2, "m²/h")}
                    </td>
                    <td colSpan={2} />
                  </tr>
                </tfoot>
              )}
            </table>
          </div>
        </div>
      </div>
    </main>
  );
}
