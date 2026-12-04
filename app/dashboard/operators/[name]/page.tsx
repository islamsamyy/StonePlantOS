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
  type OperatorKpiRow,
} from "@/lib/kpi";
import {
  DEFAULT_WORK_SHIFTS,
  type OperationOperatorShiftRow,
  type OperatorDirectoryRow,
  type WorkShiftConfig,
} from "@/lib/operator-shifts";
import { getDashboardLocale } from "@/lib/i18n/server";
import { createL, translateStatus } from "@/lib/i18n";
import { PageHeroBanner } from "../../components/PageHeroBanner";
import { OperatorProfileEditor } from "../OperatorsDirectoryPanel";

export const dynamic = "force-dynamic";

interface OperatorDetailPageProps {
  params: Promise<{ name: string }>;
}

export async function generateMetadata({
  params,
}: OperatorDetailPageProps): Promise<Metadata> {
  const { name: rawName } = await params;
  const operatorName = decodeURIComponent(rawName).trim();
  return {
    title: `${operatorName} — Operator Operations | WireCut OS`,
    description: `All cutting operations, production output, worked hours, and shift handover logs for operator ${operatorName}`,
  };
}

export default async function OperatorDetailPage({
  params,
}: OperatorDetailPageProps) {
  const { name: rawName } = await params;
  const decodedName = decodeURIComponent(rawName).trim();
  if (!decodedName) notFound();

  const isUnassigned = decodedName.toLowerCase() === "unassigned";

  const [profile, supabase, locale] = await Promise.all([
    getCurrentProfile(),
    createUserServerClient(),
    getDashboardLocale(),
  ]);
  const l = createL(locale);
  const canManage =
    profile?.role === "admin" || profile?.role === "supervisor";

  const [directoryRes, kpiRes, shiftsConfigRes, shiftLogsRes] =
    await Promise.all([
      isUnassigned
        ? Promise.resolve({ data: null })
        : supabase
            .from("operators")
            .select(
              "id, name, default_shift_code, employee_code, phone, is_active, notes"
            )
            .ilike("name", decodedName)
            .maybeSingle(),
      supabase
        .from("operator_kpis")
        .select("*")
        .eq("operator_name", isUnassigned ? "Unassigned" : decodedName)
        .maybeSingle(),
      supabase
        .from("work_shifts")
        .select("code, name, start_time, end_time, sort_order, is_active")
        .eq("is_active", true)
        .order("sort_order", { ascending: true }),
      isUnassigned
        ? Promise.resolve({ data: [] as OperationOperatorShiftRow[] })
        : supabase
            .from("operation_operator_shifts")
            .select("*")
            .ilike("operator_name", decodedName)
            .order("started_at", { ascending: false }),
    ]);

  const directoryRow = (directoryRes.data ?? null) as
    | (OperatorDirectoryRow & { id: number })
    | null;
  const canonicalName = directoryRow?.name ?? (isUnassigned ? "Unassigned" : decodedName);

  // If canonical name casing differed from URL, also check operator_kpis by canonicalName
  let operatorKpi = (kpiRes.data ?? null) as OperatorKpiRow | null;
  if (!operatorKpi && !isUnassigned && canonicalName !== decodedName) {
    const { data: altKpi } = await supabase
      .from("operator_kpis")
      .select("*")
      .eq("operator_name", canonicalName)
      .maybeSingle();
    operatorKpi = (altKpi ?? null) as OperatorKpiRow | null;
  }

  const workShifts: WorkShiftConfig[] =
    shiftsConfigRes.data && shiftsConfigRes.data.length > 0
      ? shiftsConfigRes.data
      : DEFAULT_WORK_SHIFTS;
  const shiftByCode = new Map(workShifts.map((s) => [s.code, s]));

  const shiftLogs = (shiftLogsRes.data ?? []) as OperationOperatorShiftRow[];
  const shiftOpIds = Array.from(
    new Set(
      shiftLogs
        .map((s) => s.operation_id)
        .filter((id): id is number => Number.isFinite(id))
    )
  );

  // Load all operations associated with this operator (by shift logs, operator_start, or operator_end)
  const opsById = new Map<number, OperationKpiRow>();

  if (isUnassigned) {
    const { data: unassignedOps } = await supabase
      .from("operation_kpis")
      .select("*")
      .is("operator_start", null)
      .order("started_at", { ascending: false })
      .order("operation_id", { ascending: false });

    for (const row of (unassignedOps ?? []) as OperationKpiRow[]) {
      if (row.operation_id !== null) {
        opsById.set(row.operation_id, row);
      }
    }
  } else {
    const [startOpsRes, endOpsRes, shiftOpsRes] = await Promise.all([
      supabase
        .from("operation_kpis")
        .select("*")
        .ilike("operator_start", canonicalName)
        .order("started_at", { ascending: false }),
      supabase
        .from("operation_kpis")
        .select("*")
        .ilike("operator_end", canonicalName)
        .order("started_at", { ascending: false }),
      shiftOpIds.length > 0
        ? supabase
            .from("operation_kpis")
            .select("*")
            .in("operation_id", shiftOpIds)
            .order("started_at", { ascending: false })
        : Promise.resolve({ data: [] as OperationKpiRow[] }),
    ]);

    for (const list of [
      startOpsRes.data ?? [],
      endOpsRes.data ?? [],
      shiftOpsRes.data ?? [],
    ]) {
      for (const row of list as OperationKpiRow[]) {
        if (row.operation_id !== null) {
          opsById.set(row.operation_id, row);
        }
      }
    }
  }

  const operations = Array.from(opsById.values()).sort((a, b) => {
    const aTime = a.started_at ?? "";
    const bTime = b.started_at ?? "";
    if (aTime !== bTime) return bTime.localeCompare(aTime);
    return (b.operation_id ?? 0) - (a.operation_id ?? 0);
  });

  if (
    !directoryRow &&
    !operatorKpi &&
    shiftLogs.length === 0 &&
    operations.length === 0
  ) {
    notFound();
  }

  // Group shift logs by operation_id for per-row display
  const shiftsByOpId = new Map<
    number,
    { count: number; hours: number; shiftCodes: Set<string> }
  >();
  for (const s of shiftLogs) {
    const cur = shiftsByOpId.get(s.operation_id) ?? {
      count: 0,
      hours: 0,
      shiftCodes: new Set<string>(),
    };
    cur.count += 1;
    cur.hours += Number(s.hours_worked ?? 0);
    if (s.shift_code) cur.shiftCodes.add(s.shift_code);
    shiftsByOpId.set(s.operation_id, cur);
  }

  // Compute summary metrics (preferring shift-weighted operator_kpis when available, falling back to direct totals)
  const completedOps = operations.filter((o) => o.status === "completed");
  const totalOpsCount = operations.length;
  const completedCount = operatorKpi?.operations_count ?? completedOps.length;
  const totalAreaM2 =
    operatorKpi?.total_area_m2 ??
    completedOps.reduce((acc, o) => acc + Number(o.area_m2 ?? 0), 0);
  const totalSlabs =
    operatorKpi?.total_slabs ??
    completedOps.reduce((acc, o) => acc + Number(o.slabs ?? 0), 0);
  const totalHours =
    operatorKpi?.total_hours ??
    completedOps.reduce((acc, o) => acc + Number(o.hours ?? 0), 0);
  const avgRate =
    operatorKpi?.avg_rate_m2_h ??
    (totalHours > 0 ? totalAreaM2 / totalHours : null);
  const avgDowntime = operatorKpi?.avg_downtime_before_h ?? null;
  const loggedShiftsCount =
    operatorKpi?.logged_shifts_count ?? shiftLogs.length;
  const loopMismatches = operatorKpi?.loop_mismatch_count ?? 0;

  // Footer totals across all listed operations
  const tableTotalSlabs = operations.reduce(
    (acc, o) => acc + Number(o.slabs ?? 0),
    0
  );
  const tableTotalArea = operations.reduce(
    (acc, o) => acc + Number(o.area_m2 ?? 0),
    0
  );
  const tableTotalHours = operations.reduce(
    (acc, o) => acc + Number(o.hours ?? 0),
    0
  );
  const tableMeanRate =
    tableTotalHours > 0 ? tableTotalArea / tableTotalHours : null;

  const usualShift = directoryRow?.default_shift_code
    ? shiftByCode.get(directoryRow.default_shift_code)
    : null;

  const displayName = isUnassigned
    ? l("Unassigned", "غير معيّن")
    : canonicalName;

  return (
    <div className="p-space-lg space-y-space-lg max-w-[1720px] mx-auto w-full">
      {/* Hero Banner */}
      <PageHeroBanner
        icon="person"
        sectionTag={l("OPERATOR PROFILE & OPERATIONS", "ملف المشغل والعمليات")}
        title={displayName}
        badge={
          directoryRow ? (
            <span
              className={`px-2 py-0.5 rounded-full font-label-sm text-[10px] tracking-wider uppercase font-bold flex items-center gap-1.5 ${
                directoryRow.is_active !== false
                  ? "bg-tertiary/15 text-tertiary"
                  : "bg-outline/20 text-outline"
              }`}
            >
              <span
                className={`w-1.5 h-1.5 rounded-full ${
                  directoryRow.is_active !== false
                    ? "bg-tertiary"
                    : "bg-outline"
                }`}
              />
              {directoryRow.is_active !== false
                ? l("ACTIVE OPERATOR", "مشغل نشط")
                : l("INACTIVE OPERATOR", "مشغل غير نشط")}
            </span>
          ) : (
            <span className="px-2 py-0.5 rounded-full bg-secondary/15 text-secondary font-label-sm text-[10px] tracking-wider uppercase font-bold">
              {l("HISTORICAL KPI RECORD", "سجل أداء تاريخي")}
            </span>
          )
        }
        description={
          isUnassigned
            ? l(
                "Historical operations imported without an assigned operator name.",
                "العمليات التاريخية المستوردة بدون اسم مشغل معيّن."
              )
            : l(
                `${fmtInt(totalOpsCount)} total operations · ${fmtInt(loggedShiftsCount)} logged shift handovers${directoryRow?.employee_code ? ` · Code ${directoryRow.employee_code}` : ""}`,
                `${fmtInt(totalOpsCount)} إجمالي العمليات · ${fmtInt(loggedShiftsCount)} تسليم وردية مسجل${directoryRow?.employee_code ? ` · كود ${directoryRow.employee_code}` : ""}`
              )
        }
        actions={
          <>
            <Link
              href="/dashboard/operators"
              className="px-space-sm py-1.5 rounded-lg bg-surface-container hover:bg-surface-container-high text-on-surface font-label-sm text-label-sm uppercase flex items-center gap-1.5 border border-outline-variant/60 transition-colors"
            >
              <span className="material-symbols-outlined text-[15px]">
                arrow_back
              </span>
              {l("All Operators", "كل المشغلين")}
            </Link>
            {!isUnassigned && (
              <Link
                href="/dashboard/operator-log"
                className="px-space-sm py-1.5 rounded-lg bg-tertiary text-on-tertiary font-label-sm text-label-sm uppercase font-semibold flex items-center gap-1.5 hover:opacity-90 transition-opacity"
              >
                <span className="material-symbols-outlined text-[15px]">
                  assignment_ind
                </span>
                {l("Log Shift Handover", "تسجيل وردية")}
              </Link>
            )}
          </>
        }
      />

      {/* Directory Metadata Strip */}
      {directoryRow && (
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-space-sm font-mono text-xs">
          <div className="bg-surface-container rounded-lg p-3 border border-outline-variant/60">
            <span className="text-[10px] font-sans uppercase text-outline block">
              {l("Usual Shift", "الوردية المعتادة")}
            </span>
            <div className="text-on-surface font-sans font-semibold mt-1">
              {usualShift ? usualShift.name : l("Flexible / Rotating", "مرن / متغير")}
            </div>
          </div>
          <div className="bg-surface-container rounded-lg p-3 border border-outline-variant/60">
            <span className="text-[10px] font-sans uppercase text-outline block">
              {l("Employee Code", "كود الموظف")}
            </span>
            <div className="text-on-surface font-semibold mt-1">
              {directoryRow.employee_code || "—"}
            </div>
          </div>
          <div className="bg-surface-container rounded-lg p-3 border border-outline-variant/60">
            <span className="text-[10px] font-sans uppercase text-outline block">
              {l("Phone", "الهاتف")}
            </span>
            <div className="text-on-surface font-semibold mt-1" dir="ltr">
              {directoryRow.phone || "—"}
            </div>
          </div>
          <div className="bg-surface-container rounded-lg p-3 border border-outline-variant/60">
            <span className="text-[10px] font-sans uppercase text-outline block">
              {l("Notes", "ملاحظات")}
            </span>
            <div className="text-on-surface font-sans mt-1 truncate">
              {directoryRow.notes || "—"}
            </div>
          </div>
        </div>
      )}

      {/* Edit / Activate / Delete Operator Controls */}
      {canManage && directoryRow && (
        <OperatorProfileEditor operator={directoryRow} workShifts={workShifts} />
      )}

      {/* KPI Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-space-sm font-mono">
        <div className="bg-surface-container rounded-lg p-space-sm border border-outline-variant/60">
          <span className="font-label-sm text-[10px] font-sans uppercase text-outline">
            {l("Operations", "العمليات")}
          </span>
          <div className="font-data-display text-data-display text-on-surface font-bold mt-1">
            {fmtInt(totalOpsCount)}
          </div>
          <span className="text-[11px] font-sans text-outline">
            {l(
              `${fmtInt(completedCount)} completed · ${fmtInt(loggedShiftsCount)} logged shifts`,
              `${fmtInt(completedCount)} مكتملة · ${fmtInt(loggedShiftsCount)} وردية مسجلة`
            )}
          </span>
        </div>

        <div className="bg-surface-container rounded-lg p-space-sm border border-outline-variant/60">
          <span className="font-label-sm text-[10px] font-sans uppercase text-outline">
            {l("Total Sawn Area", "إجمالي المساحة المنشورة")}
          </span>
          <div
            className="font-data-display text-data-display text-secondary font-bold mt-1"
            dir="ltr"
          >
            {fmt(totalAreaM2, 1, "m²")}
          </div>
          <span className="text-[11px] font-sans text-outline">
            {fmtInt(totalSlabs)} {l("slabs produced", "لوح منتَج")}
          </span>
        </div>

        <div className="bg-surface-container rounded-lg p-space-sm border border-outline-variant/60">
          <span className="font-label-sm text-[10px] font-sans uppercase text-outline">
            {l("Avg Cutting Speed", "متوسط سرعة النشر")}
          </span>
          <div
            className="font-data-display text-data-display text-tertiary font-bold mt-1"
            dir="ltr"
          >
            {fmt(avgRate, 2, "m²/h")}
          </div>
          <span className="text-[11px] font-sans text-tertiary">
            {fmt(totalHours, 1, "h")} {l("attributed runtime", "ساعات تشغيل منسوبة")}
          </span>
        </div>

        <div className="bg-surface-container rounded-lg p-space-sm border border-outline-variant/60">
          <span className="font-label-sm text-[10px] font-sans uppercase text-outline">
            {l("Avg Changeover & Loops", "متوسط التبديل وتطابق اللفات")}
          </span>
          <div
            className="font-data-display text-data-display text-on-surface font-bold mt-1"
            dir="ltr"
          >
            {fmt(avgDowntime, 2, "h")}
          </div>
          <span className="text-[11px] font-sans text-outline">
            {fmtInt(loopMismatches)} {l("loop mismatches", "فارق لفات")}
          </span>
        </div>
      </div>

      {/* Operations Table */}
      <div className="bg-surface-container rounded-xl p-space-md border border-outline-variant/60 space-y-space-md">
        <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-outline-variant/40">
          <div>
            <h2 className="font-headline-sm text-headline-sm text-on-surface font-semibold">
              {l("Operator Operations", "عمليات المشغل")}
            </h2>
            <p className="font-mono text-[11px] text-outline">
              {l(
                "All cutting operations where this operator started, finished, or logged a shift handover.",
                "جميع عمليات النشر التي بدأها هذا المشغل أو أنهاها أو سجل وردية عليها."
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
                <th className="px-3 py-2 text-start">
                  {l("Started → Ended", "البداية ← النهاية")}
                </th>
                <th className="px-3 py-2 text-start">
                  {l("Saw / Wire", "المنشار / السلك")}
                </th>
                <th className="px-3 py-2 text-start">
                  {l("Stone / Blocks", "الحجر / الكتل")}
                </th>
                <th className="px-3 py-2 text-start">
                  {l("Role / Shifts", "الدور / الورديات")}
                </th>
                <th className="px-3 py-2 text-end">{l("Slabs", "الألواح")}</th>
                <th className="px-3 py-2 text-end">
                  {l("Area (m²)", "المساحة (m²)")}
                </th>
                <th className="px-3 py-2 text-end">
                  {l("Op Hours", "ساعات العملية")}
                </th>
                <th className="px-3 py-2 text-end">
                  {l("Rate (m²/h)", "المعدل (m²/h)")}
                </th>
                <th className="px-3 py-2 text-center">
                  {l("Status", "الحالة")}
                </th>
                <th className="px-3 py-2 text-end">
                  {l("Actions", "إجراءات")}
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-surface-container-high/40 font-mono text-[12px]">
              {operations.length === 0 ? (
                <tr>
                  <td
                    colSpan={11}
                    className="px-4 py-8 text-center text-outline font-sans"
                  >
                    {l(
                      "No cutting operations recorded for this operator yet.",
                      "لا توجد عمليات نشر مسجلة لهذا المشغل حتى الآن."
                    )}
                  </td>
                </tr>
              ) : (
                operations.map((op) => {
                  const opId = op.operation_id!;
                  const shiftInfo = shiftsByOpId.get(opId);
                  const isStart =
                    !isUnassigned &&
                    op.operator_start?.trim().toLowerCase() ===
                      canonicalName.toLowerCase();
                  const isEnd =
                    !isUnassigned &&
                    op.operator_end?.trim().toLowerCase() ===
                      canonicalName.toLowerCase();

                  const opStatusClass =
                    op.status === "completed"
                      ? "text-tertiary bg-tertiary/10 border-tertiary/30"
                      : op.status === "running"
                        ? "text-warning bg-warning/10 border-warning/30"
                        : "text-error bg-error/10 border-error/30";

                  const opRate =
                    op.hours && op.hours > 0 && op.area_m2 !== null
                      ? op.area_m2 / op.hours
                      : null;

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
                      <td
                        className="px-3 py-2.5 text-start text-[11px] text-outline"
                        dir="ltr"
                      >
                        <div className="text-on-surface">
                          {fmtDate(op.started_at)}
                        </div>
                        <div>{fmtDate(op.ended_at)}</div>
                      </td>
                      <td className="px-3 py-2.5 text-start" dir="ltr">
                        <div className="font-semibold text-on-surface">
                          {op.machine_code ?? "—"}
                        </div>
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
                      <td className="px-3 py-2.5 text-start font-sans max-w-[220px]">
                        <div className="font-semibold text-on-surface truncate">
                          {op.stone_names ?? "—"}
                        </div>
                        {op.block_nos && (
                          <div
                            className="text-[10px] font-mono text-outline truncate"
                            dir="ltr"
                          >
                            {op.block_nos}
                          </div>
                        )}
                      </td>
                      <td className="px-3 py-2.5 text-start font-sans">
                        <div className="flex flex-wrap gap-1">
                          {shiftInfo && (
                            <span className="px-1.5 py-0.5 rounded bg-tertiary/15 text-tertiary text-[10px] font-semibold">
                              {fmtInt(shiftInfo.count)}{" "}
                              {l("shift", "وردية")} ·{" "}
                              <span dir="ltr">{fmt(shiftInfo.hours, 1, "h")}</span>
                            </span>
                          )}
                          {isStart && (
                            <span className="px-1.5 py-0.5 rounded bg-secondary/15 text-secondary text-[10px] font-semibold">
                              {l("Start", "بداية")}
                            </span>
                          )}
                          {isEnd && (
                            <span className="px-1.5 py-0.5 rounded bg-primary/15 text-primary text-[10px] font-semibold">
                              {l("End", "نهاية")}
                            </span>
                          )}
                          {!shiftInfo && !isStart && !isEnd && (
                            <span className="text-outline text-[10px]">—</span>
                          )}
                        </div>
                      </td>
                      <td className="px-3 py-2.5 text-end text-on-surface">
                        {fmtInt(op.slabs)}
                      </td>
                      <td
                        className="px-3 py-2.5 text-end font-bold text-secondary"
                        dir="ltr"
                      >
                        {fmt(op.area_m2, 2)}
                      </td>
                      <td
                        className="px-3 py-2.5 text-end text-on-surface font-semibold"
                        dir="ltr"
                      >
                        {fmt(op.hours, 2, "h")}
                      </td>
                      <td
                        className="px-3 py-2.5 text-end text-tertiary font-semibold"
                        dir="ltr"
                      >
                        {fmt(opRate, 2)}
                      </td>
                      <td className="px-3 py-2.5 text-center font-sans">
                        <span
                          className={`px-2 py-0.5 rounded text-[10px] font-bold border ${opStatusClass}`}
                        >
                          {translateStatus(op.status ?? "", locale)}
                        </span>
                      </td>
                      <td className="px-3 py-2.5 text-end">
                        <div className="inline-flex items-center gap-1 justify-end font-sans">
                          <Link
                            href={`/dashboard/operations/${opId}`}
                            className="inline-flex items-center gap-1 px-2 py-1 rounded bg-surface-container hover:bg-surface-container-high border border-outline-variant/60 text-[11px] text-on-surface"
                          >
                            {l("View", "عرض")}
                          </Link>
                          <Link
                            href={`/dashboard/operations/${opId}/print`}
                            title={l("Print Job Sheet", "طباعة تذكرة العملية")}
                            className="inline-flex items-center gap-1 px-2 py-1 rounded bg-surface-container hover:bg-surface-container-high border border-outline-variant/60 text-[11px] text-on-surface"
                          >
                            <span className="material-symbols-outlined text-[14px]">
                              print
                            </span>
                          </Link>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
            {operations.length > 0 && (
              <tfoot>
                <tr className="bg-surface-container-low border-t-2 border-outline-variant font-mono text-[12px] font-bold text-on-surface">
                  <td
                    colSpan={5}
                    className="px-3 py-3 text-start font-sans uppercase text-xs"
                  >
                    {l(
                      `Total (${operations.length} Operations)`,
                      `الإجمالي (${operations.length} عملية)`
                    )}
                  </td>
                  <td className="px-3 py-3 text-end">
                    {fmtInt(tableTotalSlabs)}
                  </td>
                  <td className="px-3 py-3 text-end text-secondary" dir="ltr">
                    {fmt(tableTotalArea, 2, "m²")}
                  </td>
                  <td className="px-3 py-3 text-end" dir="ltr">
                    {fmt(tableTotalHours, 2, "h")}
                  </td>
                  <td className="px-3 py-3 text-end text-tertiary" dir="ltr">
                    {fmt(tableMeanRate, 2, "m²/h")}
                  </td>
                  <td colSpan={2} />
                </tr>
              </tfoot>
            )}
          </table>
        </div>
      </div>

      {/* Logged Shift Handovers Table */}
      {shiftLogs.length > 0 && (
        <div className="bg-surface-container rounded-xl p-space-md border border-outline-variant/60 space-y-space-md">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-outline-variant/40">
            <div>
              <h2 className="font-headline-sm text-headline-sm text-on-surface font-semibold">
                {l("Logged Shift Handovers", "سجل تسليم الورديات")}
              </h2>
              <p className="font-mono text-[11px] text-outline">
                {l(
                  "Verified shift entries submitted by or for this operator.",
                  "سجلات الورديات الموثقة المقدمة من هذا المشغل أو باسمه."
                )}
              </p>
            </div>
            <span className="px-2.5 py-1 rounded-full bg-tertiary/15 text-tertiary font-mono text-[11px] font-semibold">
              {fmtInt(shiftLogs.length)} {l("shifts", "وردية")}
            </span>
          </div>

          <div className="overflow-x-auto rounded-lg bg-surface-container-lowest">
            <table className="w-full text-start border-collapse text-body-sm">
              <thead>
                <tr className="bg-surface-container-low text-outline font-label-sm text-[11px] uppercase tracking-wider h-9">
                  <th className="px-3 py-2 text-start">{l("Op #", "العملية")}</th>
                  <th className="px-3 py-2 text-start">{l("Shift", "الوردية")}</th>
                  <th className="px-3 py-2 text-start">
                    {l("Started → Ended", "البداية ← النهاية")}
                  </th>
                  <th className="px-3 py-2 text-end">{l("Hours", "الساعات")}</th>
                  <th className="px-3 py-2 text-end">
                    {l("Power (kWh)", "الكهرباء (kWh)")}
                  </th>
                  <th className="px-3 py-2 text-end">
                    {l("Cut Depth", "عمق القطع")}
                  </th>
                  <th className="px-3 py-2 text-start">
                    {l("Condition & Notes", "الحالة والملاحظات")}
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-surface-container-high/40 font-mono text-[12px]">
                {shiftLogs.map((s) => {
                  const sh = s.shift_code ? shiftByCode.get(s.shift_code) : null;
                  return (
                    <tr
                      key={s.id}
                      className="hover:bg-surface-container-high/40 transition-colors"
                    >
                      <td className="px-3 py-2.5 text-start font-bold">
                        <Link
                          href={`/dashboard/operations/${s.operation_id}`}
                          className="text-secondary hover:underline"
                          dir="ltr"
                        >
                          #{s.operation_id}
                        </Link>
                      </td>
                      <td className="px-3 py-2.5 text-start font-sans text-[11px]">
                        <span className="px-2 py-0.5 rounded-full bg-secondary/15 text-secondary font-semibold">
                          {sh?.name ?? s.shift_code ?? "—"}
                        </span>
                      </td>
                      <td
                        className="px-3 py-2.5 text-start text-[11px] text-outline"
                        dir="ltr"
                      >
                        <div className="text-on-surface">
                          {fmtDate(s.started_at)}
                        </div>
                        <div>{fmtDate(s.ended_at)}</div>
                      </td>
                      <td
                        className="px-3 py-2.5 text-end font-semibold text-tertiary"
                        dir="ltr"
                      >
                        {fmt(s.hours_worked, 2, "h")}
                      </td>
                      <td className="px-3 py-2.5 text-end text-outline" dir="ltr">
                        {s.power_reading_start !== null ||
                        s.power_reading_end !== null
                          ? `${fmt(s.power_reading_start, 1)} → ${fmt(s.power_reading_end, 1)}`
                          : "—"}
                      </td>
                      <td className="px-3 py-2.5 text-end text-on-surface" dir="ltr">
                        {fmt(s.cut_depth_mm, 0, "mm")}
                      </td>
                      <td className="px-3 py-2.5 text-start font-sans text-[11px] max-w-[280px]">
                        {s.machine_condition && (
                          <div className="text-on-surface font-semibold">
                            {s.machine_condition}
                          </div>
                        )}
                        {s.stone_condition && (
                          <div className="text-outline">{s.stone_condition}</div>
                        )}
                        {s.handover_notes && (
                          <div className="text-outline italic truncate">
                            {s.handover_notes}
                          </div>
                        )}
                        {!s.machine_condition &&
                          !s.stone_condition &&
                          !s.handover_notes && (
                            <span className="text-outline">—</span>
                          )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
