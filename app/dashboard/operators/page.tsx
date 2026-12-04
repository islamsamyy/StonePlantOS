import Link from "next/link";
import { getCurrentProfile } from "@/lib/auth";
import { createUserServerClient } from "@/lib/supabase/server";
import { fmt, fmtInt, type OperatorKpiRow } from "@/lib/kpi";
import {
  DEFAULT_WORK_SHIFTS,
  formatShiftTimeShort,
  type OperatorDirectoryRow,
  type WorkShiftConfig,
} from "@/lib/operator-shifts";
import { OperatorsDirectoryPanel } from "./OperatorsDirectoryPanel";
import { PageHeroBanner } from "../components/PageHeroBanner";
import { getDashboardLocale } from "@/lib/i18n/server";
import { createL } from "@/lib/i18n";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Operators & Shift Analytics | WireCut OS",
  description:
    "Shift supervisor and machine operator performance, fixed shift schedule, operator directory, sawn volume per operator, and handover logs",
};

export default async function OperatorsPage() {
  const [profile, supabase, locale] = await Promise.all([
    getCurrentProfile(),
    createUserServerClient(),
    getDashboardLocale(),
  ]);
  const l = createL(locale);

  const canManage =
    profile?.role === "admin" || profile?.role === "supervisor";

  const [kpiRes, shiftsRes, directoryRes] = await Promise.all([
    supabase
      .from("operator_kpis")
      .select("*")
      .order("total_area_m2", { ascending: false }),
    supabase
      .from("work_shifts")
      .select("code, name, start_time, end_time, sort_order, is_active")
      .eq("is_active", true)
      .order("sort_order", { ascending: true }),
    supabase
      .from("operators")
      .select("id, name, default_shift_code, employee_code, phone, is_active, notes")
      .order("name", { ascending: true }),
  ]);

  const operators = (kpiRes.data ?? []) as OperatorKpiRow[];
  const workShifts: WorkShiftConfig[] =
    shiftsRes.data && shiftsRes.data.length > 0
      ? shiftsRes.data
      : DEFAULT_WORK_SHIFTS;
  const directory: OperatorDirectoryRow[] = directoryRes.data ?? [];

  const totalArea = operators.reduce(
    (acc, o) => acc + (o.total_area_m2 ?? 0),
    0
  );
  const totalHours = operators.reduce(
    (acc, o) => acc + (o.total_hours ?? 0),
    0
  );
  const totalJobs = operators.reduce(
    (acc, o) => acc + (o.operations_count ?? 0),
    0
  );
  const totalLoggedShifts = operators.reduce(
    (acc, o) => acc + (o.logged_shifts_count ?? 0),
    0
  );

  return (
    <div className="p-space-lg space-y-space-lg max-w-[1720px] mx-auto w-full">
      {/* Header Banner */}
      <PageHeroBanner
        icon="badge"
        sectionTag={l("PRODUCTION", "الإنتاج")}
        title={l("Operators & Shift Performance", "أداء المشغلين والورديات")}
        badge={
          <span className="px-2 py-0.5 rounded-full bg-tertiary/15 text-tertiary font-label-sm text-[10px] tracking-wider uppercase font-bold flex items-center gap-1.5">
            <span className="w-1.5 h-1.5 rounded-full bg-tertiary" />
            {l(
              `${directory.length} REGISTERED · ${operators.length} IN KPI LOGS`,
              `${directory.length} مسجل · ${operators.length} في سجلات الأداء`
            )}
          </span>
        }
        description={l(
          "Shift-weighted production output (hours, proportional sawn area & slabs across logged shifts) plus operator directory and fixed 2-shift schedule.",
          "إنتاجية المشغلين الموزونة حسب الورديات (الساعات، المساحة المنشورة النسبية، والألواح) مع دليل المشغلين وجدول الورديتين الثابت."
        )}
        actions={
          <>
            <Link
              href="/dashboard/operator-log"
              className="px-space-sm py-1.5 rounded-lg bg-tertiary text-on-tertiary font-label-sm text-label-sm uppercase font-semibold flex items-center gap-1.5 hover:opacity-90 transition-opacity"
            >
              <span className="material-symbols-outlined text-[15px]">
                assignment_ind
              </span>
              {l("Operator Shift Form", "نموذج وردية المشغل")}
            </Link>
            <a
              href="/api/export?dataset=operators"
              className="px-space-sm py-1.5 rounded-lg bg-surface-container hover:bg-surface-container-high text-on-surface font-label-sm text-label-sm uppercase flex items-center gap-1.5 border border-outline-variant/60 transition-colors"
            >
              <span className="material-symbols-outlined text-[15px]">
                file_download
              </span>
              {l("Export Operators CSV", "تصدير المشغلين CSV")}
            </a>
            <Link
              href="/dashboard/settings"
              className="px-space-sm py-1.5 rounded-lg bg-secondary text-on-secondary font-label-sm text-label-sm uppercase font-semibold flex items-center gap-1 hover:bg-secondary-fixed transition-colors"
            >
              <span className="material-symbols-outlined text-[15px]">
                schedule
              </span>
              {l("Shift Times", "أوقات الورديات")}
            </Link>
          </>
        }
      />

      {/* Fixed Work Shifts Schedule Banner */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-space-sm">
        {workShifts.map((sh) => (
          <div
            key={sh.code}
            className="bg-surface-container rounded-lg p-3.5 border border-outline-variant/60 flex items-center justify-between gap-3"
          >
            <div className="flex items-center gap-2.5">
              <div
                className={`w-9 h-9 rounded-lg flex items-center justify-center ${
                  sh.code === "day"
                    ? "bg-amber-500/15 text-amber-400"
                    : "bg-indigo-500/15 text-indigo-300"
                }`}
              >
                <span className="material-symbols-outlined text-[20px]">
                  {sh.code === "day" ? "wb_sunny" : "dark_mode"}
                </span>
              </div>
              <div>
                <div className="text-sm font-semibold text-on-surface">
                  {sh.name}
                </div>
                <div className="text-[11px] font-mono text-outline">
                  {l("Fixed shift hours · Flexible operator rotation", "ساعات وردية ثابتة · تناوب مرن للمشغلين")}
                </div>
              </div>
            </div>
            <div className="font-mono text-sm font-bold text-secondary whitespace-nowrap" dir="ltr">
              {formatShiftTimeShort(sh.start_time)} →{" "}
              {formatShiftTimeShort(sh.end_time)}
            </div>
          </div>
        ))}
      </div>

      {/* Summary Banner */}
      <div className="grid grid-cols-1 sm:grid-cols-4 gap-space-sm font-mono">
        <div className="bg-surface-container rounded-lg p-space-sm border border-outline-variant/60">
          <span className="font-label-sm text-[10px] font-sans uppercase text-outline">
            {l("Operator-Op Assignments", "إسنادات المشغلين للعمليات")}
          </span>
          <div className="font-data-display text-data-display text-on-surface font-bold mt-1">
            {fmtInt(totalJobs)}
          </div>
          <span className="text-[11px] font-sans text-outline">
            {l(
              'Historical flat logs without operator name are grouped under "Unassigned"',
              'السجلات القديمة بدون اسم مشغل تُجمع تحت "غير معيّن"'
            )}
          </span>
        </div>
        <div className="bg-surface-container rounded-lg p-space-sm border border-outline-variant/60">
          <span className="font-label-sm text-[10px] font-sans uppercase text-outline">
            {l("Logged Shift Handovers", "تسليمات الورديات المسجلة")}
          </span>
          <div className="font-data-display text-data-display text-primary font-bold mt-1">
            {fmtInt(totalLoggedShifts)}
          </div>
          <span className="text-[11px] font-sans text-outline">
            {l("Verified entries in shift log", "سجلات موثقة في جدول الورديات")}
          </span>
        </div>
        <div className="bg-surface-container rounded-lg p-space-sm border border-outline-variant/60">
          <span className="font-label-sm text-[10px] font-sans uppercase text-outline">
            {l("Total Verified Sawn Area", "إجمالي المساحة المنشورة الموثقة")}
          </span>
          <div className="font-data-display text-data-display text-secondary font-bold mt-1" dir="ltr">
            {fmt(totalArea, 1, "m²")}
          </div>
          <span className="text-[11px] font-sans text-tertiary">
            {l(`Across ${fmt(totalHours, 1, "h")} attributed runtime`, `عبر ${fmt(totalHours, 1, "h")} ساعات تشغيل منسوبة`)}
          </span>
        </div>
        <div className="bg-surface-container rounded-lg p-space-sm border border-outline-variant/60">
          <span className="font-label-sm text-[10px] font-sans uppercase text-outline">
            {l("Mean Cutting Output Rate", "متوسط معدل إنتاج النشر")}
          </span>
          <div className="font-data-display text-data-display text-tertiary font-bold mt-1" dir="ltr">
            {fmt(totalHours > 0 ? totalArea / totalHours : null, 2, "m²/h")}
          </div>
          <span className="text-[11px] font-sans text-outline">
            {l("Shift-weighted in SQL view", "موزون حسب الورديات")}
          </span>
        </div>
      </div>

      {/* Operators Directory Management */}
      <OperatorsDirectoryPanel
        directory={directory}
        workShifts={workShifts}
        canManage={canManage}
      />

      {/* Operators Cards Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-space-md">
        {operators.map((op) => {
          const rawName = op.operator_name ?? "Unassigned";
          const isUnassigned = !op.operator_name || op.operator_name === "Unassigned";
          const mismatches = op.loop_mismatch_count ?? 0;
          const totalJobsForOp = op.operations_count ?? 0;
          const compliancePct =
            totalJobsForOp > 0
              ? ((totalJobsForOp - mismatches) / totalJobsForOp) * 100
              : null;
          const operatorHref = `/dashboard/operators/${encodeURIComponent(rawName)}`;

          return (
            <Link
              key={rawName}
              href={operatorHref}
              className="bg-surface-container rounded-xl p-space-md border border-outline-variant/60 space-y-space-md flex flex-col justify-between hover:bg-surface-container-high hover:border-secondary/50 transition-colors group"
            >
              <div>
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2.5">
                    <div className="w-10 h-10 rounded-full bg-surface-container-highest border border-outline-variant flex items-center justify-center text-primary font-bold">
                      <span className="material-symbols-outlined text-[20px]">
                        person
                      </span>
                    </div>
                    <div>
                      <h3 className="font-headline-sm text-body-lg text-on-surface group-hover:text-secondary transition-colors font-semibold leading-tight">
                        {isUnassigned ? l("Unassigned", "غير معيّن") : rawName}
                      </h3>
                      <span className="font-label-sm text-[10px] text-outline uppercase block mt-0.5 font-mono">
                        {isUnassigned
                          ? l("Historical Log (Operator Blank in CSV)", "سجل تاريخي (المشغل غير مدون في CSV)")
                          : (op.logged_shifts_count ?? 0) > 0
                            ? l(
                                `${fmtInt(op.logged_shifts_count)} Logged Shift Handovers`,
                                `${fmtInt(op.logged_shifts_count)} تسليم وردية مسجل`
                              )
                            : l("Assigned Machine Operator", "مشغل ماكينة معيّن")}
                      </span>
                    </div>
                  </div>
                  <span className="px-2 py-0.5 rounded bg-secondary/10 text-secondary text-[10px] font-sans font-semibold inline-flex items-center gap-1 shrink-0">
                    {l("Operations", "العمليات")}
                    <span className="material-symbols-outlined text-[13px]">
                      open_in_new
                    </span>
                  </span>
                </div>

                <div className="mt-4 grid grid-cols-2 gap-2 font-mono text-[11px]">
                  <div className="bg-surface-container-lowest p-2.5 rounded">
                    <span className="text-[10px] font-sans text-outline block">
                      {l("OUTPUT AREA", "المساحة المنشورة")}
                    </span>
                    <span className="text-secondary font-bold text-body-md mt-0.5 block" dir="ltr">
                      {fmt(op.total_area_m2, 1, "m²")}
                    </span>
                    <span className="text-outline text-[10px] font-sans">
                      {fmtInt(op.operations_count)} {l("jobs", "عملية")} ·{" "}
                      {fmtInt(op.total_slabs)} {l("slabs", "لوح")}
                    </span>
                  </div>
                  <div className="bg-surface-container-lowest p-2.5 rounded">
                    <span className="text-[10px] font-sans text-outline block">
                      {l("AVG CUTTING SPEED", "متوسط سرعة النشر")}
                    </span>
                    <span className="text-on-surface font-bold text-body-md mt-0.5 block" dir="ltr">
                      {fmt(op.avg_rate_m2_h, 2, "m²/h")}
                    </span>
                    <span className="text-tertiary text-[10px] font-sans">
                      {fmt(op.total_hours, 1, "h")} {l("worked hours", "ساعات عمل")}
                    </span>
                  </div>
                </div>
              </div>

              <div className="pt-2 border-t border-outline-variant/40 flex items-center justify-between text-[11px] font-mono text-outline">
                <span>
                  {l("Avg Changeover:", "متوسط التبديل:")}{" "}
                  <strong className="text-on-surface" dir="ltr">
                    {fmt(op.avg_downtime_before_h, 2, "h")}
                  </strong>
                </span>
                <span>
                  {l("Loop Match:", "تطابق اللفات:")}{" "}
                  <strong className="text-tertiary">
                    {fmt(compliancePct, 1)}% ({mismatches} {l("diff", "فارق")})
                  </strong>
                </span>
              </div>
            </Link>
          );
        })}
      </div>

      {/* Detailed Table */}
      <div className="bg-surface-container rounded-xl p-space-md border border-outline-variant/60 space-y-space-md">
        <h2 className="font-headline-sm text-headline-sm text-on-surface font-semibold">
          {l("Operator Performance Ledger", "سجل أداء المشغلين")}
        </h2>
        <div className="overflow-x-auto rounded-lg bg-surface-container-lowest">
          <table className="w-full text-start border-collapse text-body-sm">
            <thead>
              <tr className="bg-surface-container-low text-outline font-label-sm text-[11px] uppercase tracking-wider h-9">
                <th className="px-4 py-2 text-start">{l("Operator Name", "اسم المشغل")}</th>
                <th className="px-4 py-2 text-center">{l("Completed Ops", "العمليات المكتملة")}</th>
                <th className="px-4 py-2 text-center">{l("Logged Shifts", "الورديات المسجلة")}</th>
                <th className="px-4 py-2 text-end">{l("Total Slabs", "إجمالي الألواح")}</th>
                <th className="px-4 py-2 text-end">{l("Total Area (m²)", "إجمالي المساحة (m²)")}</th>
                <th className="px-4 py-2 text-end">{l("Worked Hours", "ساعات العمل")}</th>
                <th className="px-4 py-2 text-end">{l("Avg Speed (m²/h)", "متوسط السرعة (m²/h)")}</th>
                <th className="px-4 py-2 text-end">{l("Avg Downtime (h)", "متوسط التوقف (h)")}</th>
                <th className="px-4 py-2 text-end">{l("Loop Mismatches", "تفاوت اللفات")}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-surface-container-high/40 font-mono text-[12px]">
              {operators.map((op) => (
                <tr
                  key={op.operator_name}
                  className="hover:bg-surface-container-high/40 transition-colors"
                >
                  <td className="px-4 py-2.5 text-on-surface font-sans font-semibold text-start">
                    <Link
                      href={`/dashboard/operators/${encodeURIComponent(op.operator_name ?? "Unassigned")}`}
                      className="text-on-surface hover:text-secondary hover:underline inline-flex items-center gap-1"
                    >
                      {op.operator_name === "Unassigned"
                        ? l("Unassigned", "غير معيّن")
                        : op.operator_name}
                    </Link>
                  </td>
                  <td className="px-4 py-2.5 text-center text-on-surface font-semibold">
                    {fmtInt(op.operations_count)}
                  </td>
                  <td className="px-4 py-2.5 text-center text-secondary font-semibold">
                    {fmtInt(op.logged_shifts_count)}
                  </td>
                  <td className="px-4 py-2.5 text-end text-on-surface">
                    {fmtInt(op.total_slabs)}
                  </td>
                  <td className="px-4 py-2.5 text-end text-secondary font-bold">
                    {fmt(op.total_area_m2, 2)}
                  </td>
                  <td className="px-4 py-2.5 text-end text-on-surface">
                    {fmt(op.total_hours, 2, "h")}
                  </td>
                  <td className="px-4 py-2.5 text-end text-tertiary font-bold">
                    {fmt(op.avg_rate_m2_h, 2)}
                  </td>
                  <td className="px-4 py-2.5 text-end text-outline">
                    {fmt(op.avg_downtime_before_h, 2, "h")}
                  </td>
                  <td className="px-4 py-2.5 text-end text-warning font-bold">
                    {fmtInt(op.loop_mismatch_count)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
