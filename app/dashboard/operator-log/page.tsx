import Link from "next/link";
import { getCurrentProfile } from "@/lib/auth";
import { createUserServerClient } from "@/lib/supabase/server";
import {
  DEFAULT_WORK_SHIFTS,
  formatShiftTimeShort,
  type OperationOperatorShiftRow,
  type OperatorDirectoryRow,
  type WorkShiftConfig,
} from "@/lib/operator-shifts";
import { PageHeroBanner } from "../components/PageHeroBanner";
import OperatorLogWorkspace, {
  type EnrichedShiftLog,
} from "./OperatorLogWorkspace";
import type { OperationChoice } from "./OperatorShiftForm";
import { getDashboardLocale } from "@/lib/i18n/server";
import { createL } from "@/lib/i18n";
import { predictWireRemainingLife } from "@/lib/wire-life";
import { isConfirmedWireBreakStop } from "@/lib/analytics/wire-break-calibration";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Operator Shift Log & Handover | WireCut OS",
  description:
    "Dedicated operator portal to record shift start/end times, power meter & wire spool handover readings, machine & stone condition, and handover notes",
};

interface OperatorLogPageProps {
  searchParams: Promise<{ operationId?: string }>;
}

export default async function OperatorLogPage({
  searchParams,
}: OperatorLogPageProps) {
  const sp = await searchParams;
  const initialOpIdNum = sp.operationId ? Number(sp.operationId) : undefined;
  const initialOperationId =
    initialOpIdNum && Number.isFinite(initialOpIdNum) && initialOpIdNum > 0
      ? initialOpIdNum
      : undefined;

  const [profile, supabase, locale] = await Promise.all([
    getCurrentProfile(),
    createUserServerClient(),
    getDashboardLocale(),
  ]);
  const l = createL(locale);

  const canEdit =
    profile?.role === "admin" ||
    profile?.role === "supervisor" ||
    profile?.role === "operator";

  const [shiftsRes, operatorsRes, opsRes, logsRes] = await Promise.all([
    supabase
      .from("work_shifts")
      .select("code, name, start_time, end_time, sort_order, is_active")
      .eq("is_active", true)
      .order("sort_order", { ascending: true }),
    supabase
      .from("operators")
      .select("id, name, default_shift_code, employee_code, phone, is_active, notes")
      .order("name", { ascending: true }),
    supabase
      .from("operation_kpis")
      .select(
        "operation_id, machine_code, status, started_at, ended_at, stone_names, block_nos, wire_serial"
      )
      .order("operation_id", { ascending: false })
      .limit(120),
    supabase
      .from("operation_operator_shifts")
      .select("*")
      .order("started_at", { ascending: false })
      .limit(150),
  ]);

  const [wiresMetaRes, wireKpisRes, breakStopsRes] = await Promise.all([
    supabase
      .from("wires")
      .select("serial, status, bead_diameter_initial_mm, bead_diameter_min_mm")
      .limit(120),
    supabase
      .from("wire_kpis")
      .select("wire_serial, estimated_bead_diameter_mm, total_area_m2")
      .limit(120),
    supabase
      .from("operation_stops")
      .select("operation_id, category")
      .limit(500),
  ]);

  const wireLifeBySerial = new Map<string, number>();
  const wireKpiBySerial = new Map(
    (wireKpisRes.data ?? [])
      .filter((w) => w.wire_serial)
      .map((w) => [w.wire_serial!, w])
  );
  for (const w of wiresMetaRes.data ?? []) {
    if (!w.serial) continue;
    const kpi = wireKpiBySerial.get(w.serial);
    const pred = predictWireRemainingLife({
      initialBeadMm: w.bead_diameter_initial_mm,
      minBeadMm: w.bead_diameter_min_mm,
      currentBeadMm: kpi?.estimated_bead_diameter_mm ?? w.bead_diameter_initial_mm,
      totalAreaM2: kpi?.total_area_m2 ?? 0,
      dbStatus: w.status,
    });
    wireLifeBySerial.set(w.serial, pred.lifeRemainingPct);
  }

  const wireByOpId = new Map(
    (opsRes.data ?? [])
      .filter((o) => o.operation_id !== null && o.wire_serial)
      .map((o) => [o.operation_id!, o.wire_serial!])
  );
  const breaksByWireSerial = new Map<string, number>();
  for (const st of breakStopsRes.data ?? []) {
    if (!isConfirmedWireBreakStop(st.category)) continue;
    const serial = wireByOpId.get(st.operation_id);
    if (serial) {
      breaksByWireSerial.set(serial, (breaksByWireSerial.get(serial) ?? 0) + 1);
    }
  }

  const workShifts: WorkShiftConfig[] =
    shiftsRes.data && shiftsRes.data.length > 0
      ? shiftsRes.data
      : DEFAULT_WORK_SHIFTS;

  const operators: OperatorDirectoryRow[] = operatorsRes.data ?? [];

  const operations: OperationChoice[] = (opsRes.data ?? [])
    .filter((o): o is typeof o & { operation_id: number } => o.operation_id !== null)
    .map((o) => ({
      operation_id: o.operation_id,
      machine_code: o.machine_code ?? "MWS-01",
      status: o.status ?? "completed",
      started_at: o.started_at,
      ended_at: o.ended_at,
      stone_names: o.stone_names,
      block_nos: o.block_nos,
      wire_serial: o.wire_serial,
      wire_life_pct: o.wire_serial ? (wireLifeBySerial.get(o.wire_serial) ?? null) : null,
      wire_prior_breaks: o.wire_serial ? (breaksByWireSerial.get(o.wire_serial) ?? 0) : 0,
    }))
    .sort((a, b) => {
      if (a.status === "running" && b.status !== "running") return -1;
      if (a.status !== "running" && b.status === "running") return 1;
      return b.operation_id - a.operation_id;
    });

  const opById = new Map(operations.map((o) => [o.operation_id, o]));
  const recentLogs: EnrichedShiftLog[] = (
    (logsRes.data ?? []) as OperationOperatorShiftRow[]
  ).map((log) => {
    const op = opById.get(log.operation_id);
    return {
      ...log,
      stone_names: op?.stone_names ?? null,
      block_nos: op?.block_nos ?? null,
    };
  });

  return (
    <div className="p-space-lg space-y-space-lg max-w-[1720px] mx-auto w-full">
      <PageHeroBanner
        icon="assignment_ind"
        sectionTag={l("OPERATOR PORTAL", "بوابة المشغل")}
        title={l("Operator Shift & Handover Log", "سجل الورديات وتسليم المشغلين")}
        badge={
          <span className="px-2 py-0.5 rounded-full bg-secondary/15 text-secondary font-label-sm text-[10px] tracking-wider uppercase font-bold flex items-center gap-1.5">
            <span className="w-1.5 h-1.5 rounded-full bg-secondary" />
            {l(
              `${workShifts.length} FIXED SHIFTS · ${operators.filter((o) => o.is_active !== false).length} OPERATORS`,
              `${workShifts.length} وردية ثابتة · ${operators.filter((o) => o.is_active !== false).length} مشغل`
            )}
          </span>
        }
        description={l(
          "Dedicated floor entry form for machine operators to log shift start/end times, electricity meter & wire spool handover readings, machine & stone condition, and shift handover notes.",
          "نموذج ميداني مخصص لمشغلي الماكينات لتسجيل أوقات بداية ونهاية الوردية، قراءات عداد الكهرباء وبكرات السلك عند التسليم، حالة الماكينة والحجر، وملاحظات التسليم."
        )}
        actions={
          <>
            <Link
              href="/dashboard/groove-sheet"
              className="px-space-sm py-1.5 rounded-lg bg-primary text-on-primary hover:opacity-90 font-label-sm text-label-sm uppercase flex items-center gap-1.5 transition-opacity"
            >
              <span className="material-symbols-outlined text-[15px]">grid_on</span>
              {l("Groove Sheet", "ورقة الجروف")}
            </Link>
            <Link
              href="/dashboard/operators"
              className="px-space-sm py-1.5 rounded-lg bg-surface-container hover:bg-surface-container-high text-on-surface font-label-sm text-label-sm uppercase flex items-center gap-1.5 border border-outline-variant/60 transition-colors"
            >
              <span className="material-symbols-outlined text-[15px]">badge</span>
              {l("Operators Analytics", "تحليلات المشغلين")}
            </Link>
            <Link
              href="/dashboard/operations"
              className="px-space-sm py-1.5 rounded-lg bg-surface-container hover:bg-surface-container-high text-on-surface font-label-sm text-label-sm uppercase flex items-center gap-1.5 border border-outline-variant/60 transition-colors"
            >
              <span className="material-symbols-outlined text-[15px]">
                precision_manufacturing
              </span>
              {l("Operations Log", "سجل العمليات")}
            </Link>
          </>
        }
      />

      {/* Fixed Shifts Schedule Reference Strip */}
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
                  {l("Fixed shift schedule · Any operator may cover this shift", "جدول وردية ثابت · يمكن لأي مشغل تغطية هذه الوردية")}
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

      <OperatorLogWorkspace
        canEdit={canEdit}
        operations={operations}
        operators={operators}
        workShifts={workShifts}
        recentLogs={recentLogs}
        initialOperationId={initialOperationId}
      />
    </div>
  );
}
