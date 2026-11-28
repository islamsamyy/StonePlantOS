import Link from "next/link";
import { notFound } from "next/navigation";
import { createUserServerClient } from "@/lib/supabase/server";
import { getCurrentProfile } from "@/lib/auth";
import {
  classifyInterOpGap,
  fmt,
  fmtDate,
  fmtInt,
  resolveInterOpGapMetrics,
} from "@/lib/kpi";
import {
  analyzeTelemetryStops,
  comparePlannedVsActualRecipe,
  extractFinalSpoolsAtRecipeSpeed,
} from "@/lib/machine-log";
import { updateCheckStatusAction } from "@/app/dashboard/data-quality/actions";
import { analyzeCuttingDirection, computeWireUsedAcrossDirections } from "@/lib/cutting-direction";
import { computeMotorPeaks } from "@/lib/advanced-kpis";
import CuttingDirectionChart from "@/app/dashboard/components/CuttingDirectionChart";
import {
  addOperationStopAction,
  deleteOperationStopAction,
  saveOperationStopReasonAction,
  toggleOperationStatusAction,
} from "../actions";
import {
  IN_OP_STOP_CATEGORIES,
  mergeOperationStops,
  type PersistedOperationStop,
} from "@/lib/operation-stops";
import {
  DEFAULT_WORK_SHIFTS,
  computeOperationOperatorBreakdown,
  formatShiftTimeShort,
  type OperationOperatorShiftRow,
  type OperatorDirectoryRow,
  type WorkShiftConfig,
} from "@/lib/operator-shifts";
import { deleteOperatorShiftAction } from "@/app/dashboard/operator-log/actions";
import OperationDataForm, {
  type OperationFormInitialData,
} from "../OperationDataForm";
import {
  RecipeAdherenceChart,
  StepComparisonChart,
} from "@/app/dashboard/components/AnalyticsCharts";
import TelemetryZoomChart, {
  type TelemetryBucketClient,
} from "./TelemetryZoomChart";
import { getDashboardLocale } from "@/lib/i18n/server";
import {
  createL,
  translateCondition,
  translateDowntimeCategory,
  translateStatus,
} from "@/lib/i18n";

interface OperationDetailProps {
  params: Promise<{ id: string }>;
}

export async function generateMetadata({ params }: OperationDetailProps) {
  const { id } = await params;
  return {
    title: `Operation #${id} Details | WireCut OS`,
    description: `Live Supabase KPIs, stone lines, recipe step comparison, plan-vs-actual, and telemetry for Operation #${id}`,
  };
}

export default async function OperationDetailPage({
  params,
}: OperationDetailProps) {
  const { id } = await params;
  const opId = Number(id);
  if (!Number.isFinite(opId) || opId <= 0) {
    notFound();
  }

  const [profile, supabase, locale] = await Promise.all([
    getCurrentProfile(),
    createUserServerClient(),
    getDashboardLocale(),
  ]);
  const l = createL(locale);
  const canResolveChecks =
    profile?.role === "admin" || profile?.role === "supervisor";
  const canEditOperation =
    profile?.role === "admin" ||
    profile?.role === "supervisor" ||
    profile?.role === "operator";

  const [
    kpiRes,
    stonesRes,
    stepsRes,
    planRes,
    telemRes,
    checksRes,
    stoneOptsRes,
    wireOptsRes,
    detailsRes,
    machineJobRes,
    dbStopsRes,
    workShiftsRes,
    operatorDirRes,
    opShiftLogsRes,
    opMetaRes,
  ] = await Promise.all([
    supabase
      .from("operation_kpis")
      .select("*")
      .eq("operation_id", opId)
      .maybeSingle(),
    supabase
      .from("operation_stones")
      .select("*")
      .eq("operation_id", opId)
      .order("id", { ascending: true }),
    supabase
      .from("operation_steps_calc")
      .select("*")
      .eq("operation_id", opId)
      .order("step_no", { ascending: true }),
    supabase
      .from("plan_vs_actual")
      .select("*")
      .eq("operation_id", opId)
      .maybeSingle(),
    supabase
      .from("telemetry")
      .select("ts, channels")
      .eq("operation_id", opId)
      .order("ts", { ascending: true }),
    supabase
      .from("data_checks")
      .select("*")
      .eq("operation_id", opId)
      .order("id", { ascending: true }),
    supabase.from("stones").select("name").order("name", { ascending: true }),
    supabase.from("wires").select("serial").order("serial", { ascending: true }),
    supabase
      .from("operation_details")
      .select("a1_length_end_m, a2_length_end_m")
      .eq("operation_id", opId)
      .maybeSingle(),
    supabase
      .from("machine_jobs")
      .select("start_pos_mm, end_pos_mm")
      .eq("operation_id", opId)
      .maybeSingle(),
    supabase
      .from("operation_stops")
      .select("*")
      .eq("operation_id", opId)
      .order("stop_no", { ascending: true }),
    supabase
      .from("work_shifts")
      .select("code, name, start_time, end_time, sort_order, is_active")
      .eq("is_active", true)
      .order("sort_order", { ascending: true }),
    supabase
      .from("operators")
      .select("id, name, default_shift_code, is_active"),
    supabase
      .from("operation_operator_shifts")
      .select("*")
      .eq("operation_id", opId)
      .order("started_at", { ascending: true }),
    supabase
      .from("operations")
      .select("abort_reason, created_batch_id")
      .eq("id", opId)
      .maybeSingle(),
  ]);

  const op = kpiRes.data;
  if (!op) {
    notFound();
  }

  const candidateBatchIds = Array.from(
    new Set(
      [op.batch_id, opMetaRes?.data?.created_batch_id].filter(
        (v): v is string => Boolean(v)
      )
    )
  );
  const batchesRes =
    candidateBatchIds.length > 0
      ? await supabase
          .from("upload_batches")
          .select("id, filename, storage_path, kind")
          .in("id", candidateBatchIds)
      : { data: [] };
  const batchCandidates = batchesRes.data ?? [];
  const batchRes = {
    data:
      batchCandidates.find((b) => Boolean(b.storage_path)) ??
      batchCandidates[0] ??
      null,
  };

  const stones = stonesRes.data ?? [];
  const steps = stepsRes.data ?? [];
  const plan = planRes.data;
  const checks = checksRes.data ?? [];
  const detailsEnd = detailsRes.data;
  const machineJob = machineJobRes.data;
  const batchInfo = batchRes.data;
  const workShifts: WorkShiftConfig[] =
    workShiftsRes.data && workShiftsRes.data.length > 0
      ? workShiftsRes.data
      : DEFAULT_WORK_SHIFTS;
  const operatorDirectory: OperatorDirectoryRow[] = operatorDirRes.data ?? [];
  const opShiftLogs: OperationOperatorShiftRow[] = opShiftLogsRes.data ?? [];

  const operatorBreakdown = computeOperationOperatorBreakdown({
    startedAt: op.started_at,
    endedAt: op.ended_at,
    operatorStart: op.operator_start,
    operatorEnd: op.operator_end,
    shiftLogs: opShiftLogs,
    workShifts,
    operators: operatorDirectory,
  });

  const telemetryBuckets: TelemetryBucketClient[] = (telemRes.data ?? []).map(
    (t) => ({
      ts: t.ts,
      channels: (t.channels ?? {}) as Record<string, number>,
    })
  );

  const startPosMm = machineJob?.start_pos_mm ?? steps[0]?.feed_pos_mm ?? 0;
  const endPosMm =
    machineJob?.end_pos_mm ?? steps[steps.length - 1]?.feed_pos_mm ?? null;
  const initA1 = op.a1_length_m ?? plan?.line_length_a1_m ?? null;
  const initA2 = op.a2_length_m ?? plan?.line_length_a2_m ?? null;

  // Capture A1 & A2 at the last telemetry row where Line Velocity matched the planned recipe speed
  const finalSpoolSnap = extractFinalSpoolsAtRecipeSpeed(
    telemetryBuckets,
    steps
  );
  const cuttingDirection = analyzeCuttingDirection(telemetryBuckets, {
    strokeLengthM: steps.find((s) => (s.for_length_m ?? 0) > 0)?.for_length_m ?? null,
  });
  const motorPeaks = computeMotorPeaks(
    [{ operation_id: opId }],
    new Map([[opId, telemetryBuckets]])
  );
  const endA1 = finalSpoolSnap.a1_end_m ?? detailsEnd?.a1_length_end_m ?? null;
  const endA2 = finalSpoolSnap.a2_end_m ?? detailsEnd?.a2_length_end_m ?? null;
  // Wire used accumulates per direction segment (a reversal never "un-uses" wire)
  const wireUsedAcross = computeWireUsedAcrossDirections(
    cuttingDirection,
    { a1: initA1, a2: initA2 },
    { a1: endA1, a2: endA2 }
  );
  const netSpoolDeltaM =
    initA1 !== null && endA1 !== null
      ? Math.abs(initA1 - endA1)
      : initA2 !== null && endA2 !== null
      ? Math.abs(endA2 - initA2)
      : null;
  const spoolWireDeltaM =
    cuttingDirection.direction_changed && wireUsedAcross.total_m !== null
      ? wireUsedAcross.total_m
      : netSpoolDeltaM;
  const actualWirePerM2 =
    spoolWireDeltaM !== null && op.area_m2 !== null && op.area_m2 > 0
      ? spoolWireDeltaM / op.area_m2
      : null;
  const effectiveWireM = spoolWireDeltaM ?? op.line_m ?? null;
  const effectiveWirePerM2 = actualWirePerM2 ?? op.line_per_m2 ?? null;
  const plannedWirePerM2 =
    plan?.planned_line_cost_m !== null &&
    plan?.planned_line_cost_m !== undefined &&
    op.area_m2 !== null &&
    op.area_m2 > 0
      ? plan.planned_line_cost_m / op.area_m2
      : plan?.planned_line_cost_avg_m_m2 ?? null;
  const wireVsPlanPct =
    effectiveWirePerM2 !== null &&
    plannedWirePerM2 !== null &&
    plannedWirePerM2 > 0
      ? ((effectiveWirePerM2 - plannedWirePerM2) / plannedWirePerM2) * 100
      : null;

  const stopAnalysis = analyzeTelemetryStops(telemetryBuckets);
  const dbStops: PersistedOperationStop[] = (dbStopsRes.data ?? []).map((s) => ({
    id: s.id,
    operation_id: s.operation_id,
    stop_no: s.stop_no,
    stopped_at: s.stopped_at,
    resumed_at: s.resumed_at,
    duration_min: Number(s.duration_min ?? 0),
    feed_pos_mm: s.feed_pos_mm !== null ? Number(s.feed_pos_mm) : null,
    category: s.category || "Unclassified",
    reason: s.reason ?? null,
    source: s.source === "telemetry" ? "telemetry" : "manual",
  }));
  const mergedStops = mergeOperationStops(
    opId,
    dbStops,
    stopAnalysis.in_operation_stops
  );
  const totalMergedStopMin = mergedStops.reduce(
    (acc, s) => acc + s.duration_min,
    0
  );
  const effectiveInOpStopMin =
    mergedStops.length > 0
      ? totalMergedStopMin
      : stopAnalysis.in_operation_stop_minutes;
  const elapsedOpMin =
    telemetryBuckets.length > 0
      ? stopAnalysis.elapsed_minutes
      : op.hours !== null && op.hours > 0
        ? op.hours * 60
        : null;
  const effectiveActiveCutMin =
    telemetryBuckets.length > 0
      ? stopAnalysis.active_cutting_minutes
      : elapsedOpMin !== null
        ? Math.max(0, elapsedOpMin - effectiveInOpStopMin)
        : op.calc_time_min ?? null;
  const effectiveActiveEffPct =
    elapsedOpMin !== null && elapsedOpMin > 0 && effectiveActiveCutMin !== null
      ? Math.min(100, (effectiveActiveCutMin / elapsedOpMin) * 100)
      : stopAnalysis.active_cutting_efficiency_pct;
  const recipeComparison = comparePlannedVsActualRecipe(steps, telemetryBuckets);
  const resolvedBeforeGap = resolveInterOpGapMetrics(
    op.downtime_before_h,
    op.prev_ended_at,
    op.started_at,
    op.raw_gap_before_h,
    op.weekend_excluded_h
  );
  const interOpGapKind = classifyInterOpGap(
    resolvedBeforeGap.netDowntimeH,
    null,
    resolvedBeforeGap.weekendExcludedH
  );
  const interOpGapLabel =
    interOpGapKind === "holiday"
      ? l("Friday / Off-Shift Before Cut", "الجمعة / خارج الوردية قبل القص")
      : interOpGapKind === "machine_rest"
        ? l("Downtime Before Cut", "توقف قبل القص")
        : interOpGapKind === "overlap"
          ? l("Overlap Before Cut", "تداخل قبل القص")
          : l("Gap Before Cut", "فاصل قبل القص");

  const sumCalcTime = steps.reduce((a, s) => a + (s.cost_time_min ?? 0), 0);
  const sumCalcLine = steps.reduce((a, s) => a + (s.cost_line_m ?? 0), 0);

  const formInitialData: OperationFormInitialData = {
    operation_id: opId,
    machine_code: op.machine_code ?? "MWS-01",
    started_at: op.started_at ?? "",
    ended_at: op.ended_at ?? "",
    status:
      op.status === "running"
        ? "running"
        : op.status === "aborted"
          ? "aborted"
          : "completed",
    abort_reason: opMetaRes?.data?.abort_reason ?? "",
    wire_serial: op.wire_serial ?? "",
    operator_start: op.operator_start ?? "",
    operator_end: op.operator_end ?? "",
    groove_set: op.groove_set != null ? String(op.groove_set) : "",
    groove_use_no: op.groove_use_no != null ? String(op.groove_use_no) : "",
    wire_state:
      op.wire_state === "First use" || op.wire_state === "Second use"
        ? op.wire_state
        : "",
    cutting_direction:
      op.cutting_direction === "From A1 to A2" ||
      op.cutting_direction === "From A2 to A1"
        ? op.cutting_direction
        : "",
    a1_length_m: op.a1_length_m != null ? String(op.a1_length_m) : "",
    a2_length_m: op.a2_length_m != null ? String(op.a2_length_m) : "",
    wire_on_spools_m:
      op.wire_on_spools_m != null ? String(op.wire_on_spools_m) : "",
    power_before: op.power_before != null ? String(op.power_before) : "",
    total_loops: op.total_loops != null ? String(op.total_loops) : "",
    stones: stones.map((s) => ({
      stone_name: s.stone_name,
      block_no: s.block_no ?? "",
      length_cm: s.length_mm != null ? String(s.length_mm / 10) : "",
      width_cm: s.width_mm != null ? String(s.width_mm / 10) : "",
      height_cm: s.height_mm != null ? String(s.height_mm / 10) : "",
      slabs: s.slabs != null ? String(s.slabs) : "",
    })),
    steps: steps.map((st) => ({
      step_no: String(st.step_no ?? ""),
      feed_pos_mm: String(st.feed_pos_mm ?? 0),
      feed_vel_mm_min: String(st.feed_vel_mm_min ?? 0),
      line_vel_m_s: String(st.line_vel_m_s ?? 0),
      for_length_m: String(st.for_length_m ?? 0),
      back_length_m: String(st.back_length_m ?? 0),
      a1_tension_n: st.a1_tension_n != null ? String(st.a1_tension_n) : "",
      a2_tension_n: st.a2_tension_n != null ? String(st.a2_tension_n) : "",
      recorded_cost_time_min:
        st.recorded_cost_time_min != null
          ? String(st.recorded_cost_time_min)
          : "",
      recorded_cost_line_m:
        st.recorded_cost_line_m != null
          ? String(st.recorded_cost_line_m)
          : "",
      recorded_avg_line_m:
        st.recorded_avg_line_m != null ? String(st.recorded_avg_line_m) : "",
    })),
  };

  const stoneOptions = (stoneOptsRes.data ?? []).map((s) => s.name);
  const wireOptions = (wireOptsRes.data ?? []).map((w) => w.serial);

  return (
    <div className="p-space-lg space-y-space-lg max-w-[1720px] mx-auto w-full">
      {/* Breadcrumb & Navigation */}
      <div className="flex flex-wrap items-center justify-between gap-space-sm pb-1">
        <div className="flex items-center gap-space-sm text-body-sm">
          <Link
            href="/dashboard/operations"
            className="text-secondary hover:underline flex items-center gap-1 font-medium"
          >
            <span className="material-symbols-outlined text-[16px] rtl:rotate-180">
              arrow_back
            </span>
            {l("Operations Tracking", "متابعة العمليات")}
          </Link>
          <span className="text-outline">/</span>
          <span className="text-on-surface font-mono font-semibold">
            {l(`OP #${opId}`, `عملية #${opId}`)}
          </span>
          <span
            className={`px-2 py-0.5 rounded-full font-label-sm text-[10px] uppercase font-bold flex items-center gap-1 ${
              op.status === "running"
                ? "bg-warning-container text-warning border border-warning/30"
                : op.status === "aborted"
                  ? "bg-error/15 text-error border border-error/40"
                  : "bg-tertiary/15 text-tertiary"
            }`}
          >
            <span className="w-1.5 h-1.5 rounded-full bg-current" />
            {translateStatus(op.status ?? "", locale)}
          </span>
        </div>

        <div className="flex items-center gap-space-xs flex-wrap">
          {batchInfo?.storage_path && (
            <a
              href={`/api/ingest/download?batchId=${batchInfo.id}`}
              className="px-space-sm py-1.5 rounded bg-secondary text-on-secondary hover:opacity-90 font-label-sm text-label-sm uppercase font-semibold inline-flex items-center gap-1"
            >
              <span className="material-symbols-outlined text-[15px]">download</span>
              {l("Download Cleaned CSV", "تحميل CSV المنقّح")}
            </a>
          )}
          <Link
            href={`/dashboard/operations/${opId}/print`}
            className="px-space-sm py-1.5 rounded bg-surface-container hover:bg-surface-container-high text-on-surface border border-outline-variant/60 font-label-sm text-label-sm uppercase inline-flex items-center gap-1"
          >
            <span className="material-symbols-outlined text-[15px]">print</span>
            {l("Print Job Sheet", "طباعة بطاقة التشغيل")}
          </Link>
          {canEditOperation && (
            <>
              <form action={toggleOperationStatusAction}>
                <input type="hidden" name="operation_id" value={opId} />
                <input
                  type="hidden"
                  name="next_status"
                  value={op.status === "completed" ? "running" : "completed"}
                />
                <button
                  type="submit"
                  className="px-space-sm py-1.5 rounded bg-secondary/15 hover:bg-secondary/25 text-secondary border border-secondary/30 font-label-sm text-label-sm uppercase font-semibold cursor-pointer"
                >
                  {op.status === "completed"
                    ? l("Reopen as Running", "إعادة فتح كقيد التشغيل")
                    : l("Mark Completed", "تحديد كمكتملة")}
                </button>
              </form>
              {op.status !== "aborted" && (
                <form
                  action={toggleOperationStatusAction}
                  className="inline-flex items-center gap-1"
                >
                  <input type="hidden" name="operation_id" value={opId} />
                  <input type="hidden" name="next_status" value="aborted" />
                  <select
                    name="abort_reason"
                    aria-label={l("Abort reason", "سبب الإلغاء")}
                    defaultValue="خروج الحجر / Stone exited"
                    className="h-8 px-2 rounded bg-surface-container-lowest border border-error/40 text-on-surface text-[11px]"
                  >
                    <option value="خروج الحجر / Stone exited">{l("Stone Exited", "خروج الحجر")}</option>
                    <option value="كسر البلوك / Block cracked">{l("Block Cracked", "كسر البلوك")}</option>
                    <option value="قطع السلك / Wire break">{l("Wire Break", "قطع السلك")}</option>
                    <option value="عطل ماكينة / Machine fault">{l("Machine Fault", "عطل ماكينة")}</option>
                    <option value="انقطاع كهرباء / Power outage">{l("Power Outage", "انقطاع كهرباء")}</option>
                  </select>
                  <button
                    type="submit"
                    className="px-space-sm py-1.5 rounded bg-error/15 hover:bg-error/25 text-error border border-error/40 font-label-sm text-label-sm uppercase font-semibold cursor-pointer"
                  >
                    {l("Mark Aborted", "تحديد كملغاة")}
                  </button>
                </form>
              )}
            </>
          )}
          <Link
            href={`/dashboard/operations/${Math.max(1, opId - 1)}`}
            className="px-space-sm py-1.5 rounded bg-surface-container hover:bg-surface-container-high text-on-surface font-label-sm text-label-sm uppercase"
          >
            {l("← Prev Op", "→ العملية السابقة")}
          </Link>
          <Link
            href={`/dashboard/operations/${opId + 1}`}
            className="px-space-sm py-1.5 rounded bg-surface-container hover:bg-surface-container-high text-on-surface font-label-sm text-label-sm uppercase"
          >
            {l("Next Op →", "العملية التالية ←")}
          </Link>
        </div>
      </div>

      {op.status === "aborted" && (
        <div className="rounded-xl p-3.5 bg-error/12 border border-error/45 flex items-center justify-between gap-3 text-sm">
          <div className="flex items-center gap-2.5">
            <span className="material-symbols-outlined text-error text-[20px]">
              report_problem
            </span>
            <div>
              <span className="font-semibold text-error">
                {l("Aborted / Incomplete Operation:", "عملية ملغاة / غير مكتملة:")}{" "}
              </span>
              <span className="text-on-surface">
                {opMetaRes?.data?.abort_reason ||
                  l("Stone exited or cut stopped before completion.", "خروج الحجر أو توقف القص قبل الاكتمال.")}
              </span>
            </div>
          </div>
          <span className="text-[11px] font-mono text-outline shrink-0">
            {l("Excluded from Completed KPI averages", "مستبعدة من متوسطات مؤشرات العمليات المكتملة")}
          </span>
        </div>
      )}

      {/* Top Summary Bar from operation_kpis & plan_vs_actual */}
      <div className="bg-surface-container rounded-xl p-space-md grid grid-cols-2 lg:grid-cols-6 gap-space-md text-body-sm border border-outline-variant/60">
        <div>
          <span className="font-label-sm text-[10px] uppercase text-outline block">
            {l("Machine & Groove", "الماكينة والأخدود")}
          </span>
          <div className="font-data-metric text-on-surface font-semibold mt-0.5">
            {op.machine_code ?? "MWS-01"}
          </div>
          <span className="font-label-sm text-[10px] text-outline">
            {l("Groove Set:", "مجموعة الأخاديد:")}{" "}
            {op.groove_set
              ? l(
                  `#${op.groove_set} (Use #${op.groove_use_no ?? "—"})`,
                  `#${op.groove_set} (استخدام #${op.groove_use_no ?? "—"})`
                )
              : "—"}
          </span>
        </div>

        <div>
          <span className="font-label-sm text-[10px] uppercase text-outline block">
            {l("Wire Serial", "رقم السلك")}
          </span>
          <div className="font-data-metric text-secondary font-mono font-semibold mt-0.5">
            {op.wire_serial ? (
              <Link
                href={`/dashboard/wires/${encodeURIComponent(op.wire_serial)}`}
                className="hover:underline"
                dir="ltr"
              >
                {op.wire_serial}
              </Link>
            ) : (
              "—"
            )}
          </div>
          <span className="font-label-sm text-[10px] text-tertiary">
            {op.wire_state === "First use"
              ? l("First use", "استخدام أول")
              : op.wire_state === "Second use"
                ? l("Second use", "استخدام ثانٍ")
                : op.wire_state ?? "—"}{" "}
            •{" "}
            {op.cutting_direction === "From A1 to A2"
              ? l("From A1 to A2", "من A1 إلى A2")
              : op.cutting_direction === "From A2 to A1"
                ? l("From A2 to A1", "من A2 إلى A1")
                : op.cutting_direction ?? "—"}
          </span>
        </div>

        <div>
          <span className="font-label-sm text-[10px] uppercase text-outline block">
            {l("Duration & Window", "المدة والنافذة الزمنية")}
          </span>
          <div className="font-data-metric text-on-surface font-semibold mt-0.5 font-mono">
            {fmt(op.hours, 2, "h")}
            {plan?.planned_hours ? (
              <span className="text-outline text-[11px]">
                {" "}
                / {fmt(plan.planned_hours, 2, l("h plan", "h مخطط"))}
              </span>
            ) : null}
          </div>
          <span className="font-label-sm text-[10px] text-outline font-mono">
            {fmtDate(op.started_at)} → {fmtDate(op.ended_at)}
          </span>
        </div>

        <div>
          <span className="font-label-sm text-[10px] uppercase text-outline block">
            {l("Wire Consumed", "استهلاك السلك")}
          </span>
          <div className="font-data-metric text-on-surface font-semibold mt-0.5 font-mono">
            {fmt(effectiveWireM, 2, "m")}{" "}
            <span className="text-tertiary text-[11px]">
              ({fmt(effectiveWirePerM2, 3, "m/m²")})
            </span>
          </div>
          <span className="font-label-sm text-[10px] text-outline font-mono">
            {l("Spool A1:", "بكرة A1:")} {fmt(initA1, 1, "m")} → {fmt(endA1, 1, "m")} | A2:{" "}
            {fmt(initA2, 1, "m")} → {fmt(endA2, 1, "m")}
          </span>
        </div>

        <div>
          <span className="font-label-sm text-[10px] uppercase text-outline block">
            {l("Sawn Area & Rate", "المساحة والمعدل")}
          </span>
          <div className="font-data-display text-[20px] leading-tight text-secondary font-bold mt-0.5 font-mono">
            {fmt(op.area_m2, 2, "m²")}
          </div>
          <span className="font-label-sm text-[10px] text-tertiary font-mono">
            {l("Rate:", "المعدل:")} {fmt(op.rate_m2_h, 2, "m²/h")} • {fmtInt(op.slabs, l("slabs", "لوح"))}
          </span>
        </div>

        <div>
          <div className="flex items-center justify-between gap-2">
            <span className="font-label-sm text-[10px] uppercase text-outline block">
              {l("Operators, Stops & Energy", "المشغلون والتوقفات والطاقة")}
            </span>
            {canEditOperation && (
              <Link
                href={`/dashboard/operator-log?operationId=${opId}`}
                className="font-mono text-[10px] text-secondary hover:underline font-semibold"
              >
                {l("+ Log Shift", "+ تسجيل وردية")}
              </Link>
            )}
          </div>
          {operatorBreakdown.operators.length > 0 ? (
            <div className="mt-1 space-y-1">
              <div className="flex flex-wrap items-center gap-1.5">
                {operatorBreakdown.operators.map((entry) => (
                  <span
                    key={entry.operatorName}
                    className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md font-mono text-[11px] border ${
                      entry.isPlaceholder
                        ? "bg-surface-container-low text-outline border-outline-variant/50 border-dashed"
                        : "bg-secondary/10 text-on-surface border-secondary/30"
                    }`}
                  >
                    <span className="font-sans font-semibold">
                      {entry.operatorName}
                    </span>
                    <span className="text-secondary font-bold">
                      {entry.hasActiveShift && entry.totalHours === 0
                        ? l("Active", "نشط")
                        : fmt(entry.totalHours, 1, "h")}
                    </span>
                    <span className="text-[9px] text-outline">
                      ({entry.shiftCount}{l("sh", "و")})
                    </span>
                  </span>
                ))}
              </div>
              <span className="font-mono text-[9px] text-outline block">
                {operatorBreakdown.mode === "logged"
                  ? l(
                      `Logged shifts (${operatorBreakdown.shiftCount} shifts · ${fmt(operatorBreakdown.totalHours, 1, "h")})`,
                      `ورديات مسجلة (${operatorBreakdown.shiftCount} وردية · ${fmt(operatorBreakdown.totalHours, 1, "h")})`
                    )
                  : l(
                      `Est. across ${operatorBreakdown.shiftCount} shift${operatorBreakdown.shiftCount === 1 ? "" : "s"} (${workShifts.map((s) => `${formatShiftTimeShort(s.start_time)}–${formatShiftTimeShort(s.end_time)}`).join(" / ")})`,
                      `تقديري عبر ${operatorBreakdown.shiftCount} وردية (${workShifts.map((s) => `${formatShiftTimeShort(s.start_time)}–${formatShiftTimeShort(s.end_time)}`).join(" / ")})`
                    )}
              </span>
            </div>
          ) : (
            <div className="font-body-sm text-on-surface font-semibold mt-0.5">
              {op.operator_start || "—"} → {op.operator_end || "—"}
            </div>
          )}
          <span className="font-label-sm text-[10px] text-outline font-mono block mt-1">
            {l("Energy:", "الطاقة:")} {fmt(op.power_per_m2_kwh, 2, "kWh/m²")} • {interOpGapLabel}:{" "}
            {fmt(resolvedBeforeGap.netDowntimeH, 1, "h")}
            {resolvedBeforeGap.weekendExcludedH > 0
              ? l(
                  ` (Fri off: ${fmt(resolvedBeforeGap.weekendExcludedH, 1, "h")})`,
                  ` (عطلة الجمعة: ${fmt(resolvedBeforeGap.weekendExcludedH, 1, "h")})`
                )
              : ""}
          </span>
          {telemetryBuckets.length > 0 && (
            <span className="font-label-sm text-[10px] text-warning font-mono block">
              {l("In-Op Stops (Speed=0):", "توقفات أثناء القص (سرعة=0):")} {fmt(stopAnalysis.in_operation_stop_minutes, 0, "min")} (
              {stopAnalysis.in_operation_stops.length} {l("stops", "توقفات")})
            </span>
          )}
        </div>
      </div>

      {/* Operator Shifts & Handover Breakdown Card */}
      <div className="bg-surface-container rounded-xl p-space-md border border-outline-variant/60 space-y-space-sm">
        <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-outline-variant/40">
          <div className="flex items-center gap-2">
            <span className="material-symbols-outlined text-secondary text-[19px]">
              schedule
            </span>
            <div>
              <h3 className="font-headline-sm text-headline-sm text-on-surface font-semibold">
                {l("Operator Shift Hours & Handover Log", "ساعات ورديات المشغلين وسجل الاستلام والتسليم")}
              </h3>
              <p className="font-mono text-[11px] text-outline">
                {operatorBreakdown.mode === "logged"
                  ? l(
                      `Showing ${operatorBreakdown.shiftCount} verified operator shift log(s) totaling ${fmt(operatorBreakdown.totalHours, 2, "h")}.`,
                      `عرض ${operatorBreakdown.shiftCount} سجل وردية موثّق بإجمالي ${fmt(operatorBreakdown.totalHours, 2, "h")}.`
                    )
                  : operatorBreakdown.mode === "estimated"
                    ? l(
                        `Auto-estimated across ${operatorBreakdown.shiftCount} fixed shift window(s). Record actual shift handovers for exact power/wire readings.`,
                        `تقدير تلقائي عبر ${operatorBreakdown.shiftCount} نافذة وردية ثابتة. سجّل استلامات الورديات الفعلية للحصول على قراءات دقيقة للطاقة والسلك.`
                      )
                    : l(
                        "No operator shift logs recorded for this operation yet.",
                        "لم تُسجل ورديات مشغلين لهذه العملية بعد."
                      )}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <span
              className={`px-2 py-0.5 rounded-full font-mono text-[10px] font-bold uppercase ${
                operatorBreakdown.mode === "logged"
                  ? "bg-tertiary/15 text-tertiary"
                  : "bg-amber-500/15 text-amber-400"
              }`}
            >
              {operatorBreakdown.mode === "logged"
                ? l("Verified Shift Logs", "سجلات ورديات موثّقة")
                : l("Shift Schedule Estimate", "تقدير جدول الورديات")}
            </span>
            {canEditOperation && (
              <Link
                href={`/dashboard/operator-log?operationId=${opId}`}
                className="px-3 py-1.5 rounded-lg bg-secondary text-on-secondary font-label-sm text-[11px] uppercase font-bold flex items-center gap-1 hover:bg-secondary-fixed transition-colors"
              >
                <span className="material-symbols-outlined text-[15px]">
                  assignment_ind
                </span>
                {l("Log / Edit Operator Shift", "تسجيل / تعديل وردية مشغل")}
              </Link>
            )}
          </div>
        </div>

        {/* Per-Operator Aggregated Hours Strip */}
        {operatorBreakdown.operators.length > 0 && (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 font-mono">
            {operatorBreakdown.operators.map((entry) => (
              <div
                key={entry.operatorName}
                className={`rounded-lg p-3 border ${
                  entry.isPlaceholder
                    ? "bg-surface-container-low/60 border-outline-variant/50 border-dashed"
                    : "bg-surface-container-low border-outline-variant/60"
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-sans font-semibold text-sm text-on-surface truncate">
                    {entry.operatorName}
                  </span>
                  <span className="text-[10px] text-outline">
                    {l(
                      `${entry.shiftCount} shift${entry.shiftCount === 1 ? "" : "s"}`,
                      `${entry.shiftCount} وردية`
                    )}
                  </span>
                </div>
                <div className="mt-1 flex items-baseline justify-between gap-2">
                  <span className="text-lg font-bold text-secondary">
                    {entry.hasActiveShift && entry.totalHours === 0
                      ? l("Active", "نشط")
                      : fmt(entry.totalHours, 2, "h")}
                  </span>
                  <span className="text-[11px] text-tertiary font-semibold">
                    {fmt(entry.pctOfTotal, 1)}% {l("of cut", "من القص")}
                  </span>
                </div>
                <div className="mt-1.5 h-1.5 rounded-full bg-surface-container-highest overflow-hidden">
                  <div
                    className="h-full bg-secondary rounded-full"
                    style={{ width: `${Math.min(100, Math.max(0, entry.pctOfTotal))}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        )}

        {/* Shift-by-Shift Timeline Table */}
        {operatorBreakdown.segments.length > 0 && (
          <div className="overflow-x-auto rounded-lg bg-surface-container-lowest border border-outline-variant/40">
            <table className="w-full text-start border-collapse font-mono text-[11px]">
              <thead>
                <tr className="bg-surface-container-low text-outline uppercase text-[10px]">
                  <th className="px-3 py-2">#</th>
                  <th className="px-3 py-2">{l("Shift", "الوردية")}</th>
                  <th className="px-3 py-2">{l("Operator", "المشغل")}</th>
                  <th className="px-3 py-2">{l("Start → End", "البدء ← الانتهاء")}</th>
                  <th className="px-3 py-2 text-end">{l("Hours", "الساعات")}</th>
                  {operatorBreakdown.mode === "logged" && (
                    <>
                      <th className="px-3 py-2">{l("Power (kWh)", "الكهرباء (kWh)")}</th>
                      <th className="px-3 py-2">{l("Wire A1/A2 & Depth", "السلك A1/A2 والعمق")}</th>
                      <th className="px-3 py-2">{l("Condition & Notes", "الحالة والملاحظات")}</th>
                      {canEditOperation && <th className="px-3 py-2 text-end">{l("Del", "حذف")}</th>}
                    </>
                  )}
                </tr>
              </thead>
              <tbody className="divide-y divide-surface-container-high/40">
                {operatorBreakdown.segments.map((seg, idx) => {
                  const pDelta =
                    seg.powerReadingStart != null && seg.powerReadingEnd != null
                      ? seg.powerReadingEnd - seg.powerReadingStart
                      : null;
                  return (
                    <tr
                      key={seg.id ?? `${seg.shiftCode}-${idx}`}
                      className="hover:bg-surface-container-high/30 align-top"
                    >
                      <td className="px-3 py-2 text-outline font-bold">
                        #{idx + 1}
                      </td>
                      <td className="px-3 py-2 whitespace-nowrap">
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                            seg.shiftCode === "day"
                              ? "bg-amber-500/15 text-amber-400"
                              : "bg-indigo-500/15 text-indigo-300"
                          }`}
                        >
                          {seg.shiftName}
                        </span>
                      </td>
                      <td className="px-3 py-2 font-sans font-semibold text-on-surface">
                        <span className={seg.isPlaceholder ? "text-outline italic font-normal" : ""}>
                          {seg.operatorName}
                        </span>
                      </td>
                      <td className="px-3 py-2 whitespace-nowrap text-on-surface">
                        {fmtDate(seg.startedAt)} →{" "}
                        {seg.endedAt ? fmtDate(seg.endedAt) : l("Active", "نشطة")}
                      </td>
                      <td className="px-3 py-2 text-end font-bold text-tertiary whitespace-nowrap">
                        {seg.isActive ? l("Active", "نشطة") : fmt(seg.hours, 2, "h")}
                      </td>
                      {operatorBreakdown.mode === "logged" && (
                        <>
                          <td className="px-3 py-2 whitespace-nowrap">
                            {seg.powerReadingStart != null || seg.powerReadingEnd != null ? (
                              <>
                                {fmt(seg.powerReadingStart, 1)} → {fmt(seg.powerReadingEnd, 1)}
                                {pDelta !== null && (
                                  <span className="block text-[10px] text-secondary font-bold">
                                    Δ {fmt(pDelta, 1, "kWh")}
                                  </span>
                                )}
                              </>
                            ) : (
                              <span className="text-outline">—</span>
                            )}
                          </td>
                          <td className="px-3 py-2 whitespace-nowrap">
                            {seg.wireA1EndM != null || seg.wireA2EndM != null ? (
                              <div>
                                A1: {fmt(seg.wireA1EndM, 1, "m")} · A2:{" "}
                                {fmt(seg.wireA2EndM, 1, "m")}
                              </div>
                            ) : (
                              <span className="text-outline">—</span>
                            )}
                            {seg.cutDepthMm != null && (
                              <div className="text-[10px] text-tertiary">
                                {l("Depth:", "العمق:")} {fmt(seg.cutDepthMm, 1, "mm")}
                              </div>
                            )}
                          </td>
                          <td className="px-3 py-2 font-sans max-w-[260px]">
                            {seg.machineCondition && (
                              <div className="text-[11px] text-on-surface">
                                <span className="text-outline">{l("M:", "الماكينة:")}</span>{" "}
                                {translateCondition(seg.machineCondition, locale)}
                              </div>
                            )}
                            {seg.stoneCondition && (
                              <div className="text-[11px] text-on-surface">
                                <span className="text-outline">{l("S:", "الحجر:")}</span>{" "}
                                {translateCondition(seg.stoneCondition, locale)}
                              </div>
                            )}
                            {seg.handoverNotes && (
                              <div className="text-[11px] text-secondary mt-0.5 break-words">
                                “{seg.handoverNotes}”
                              </div>
                            )}
                            {!seg.machineCondition &&
                              !seg.stoneCondition &&
                              !seg.handoverNotes && <span className="text-outline">—</span>}
                          </td>
                          {canEditOperation && (
                            <td className="px-3 py-2 text-end">
                              {seg.id && (
                                <form action={deleteOperatorShiftAction}>
                                  <input type="hidden" name="shift_id" value={seg.id} />
                                  <input type="hidden" name="operation_id" value={opId} />
                                  <button
                                    type="submit"
                                    title={l("Delete shift log", "حذف سجل الوردية")}
                                    className="px-1.5 py-0.5 rounded bg-error/15 text-error text-[10px] font-bold hover:bg-error/25"
                                  >
                                    ×
                                  </button>
                                </form>
                              )}
                            </td>
                          )}
                        </>
                      )}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Native Machine Log Plan-vs-Actual Card (if present in machine_jobs) */}
      {plan && (
        <div className="bg-surface-container rounded-xl p-space-md border border-secondary/40 space-y-space-sm">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-outline-variant/40 pb-2">
            <div className="flex items-center gap-2">
              <span className="material-symbols-outlined text-secondary text-[18px]">
                compare_arrows
              </span>
              <h3 className="font-headline-sm text-headline-sm text-on-surface font-semibold">
                {l("Native Machine Log Plan vs Actual", "المخطط مقابل الفعلي من سجل الماكينة")} (`plan_vs_actual`)
              </h3>
            </div>
            <div className="flex items-center gap-3">
              <span className="font-mono text-xs text-secondary">
                {l("Cutting Start:", "بدء القص:")} {plan.cutting_start_time ?? "—"} •{" "}
                {l("Cut Window:", "نافذة القص:")} {startPosMm} → {endPosMm ?? "—"} mm
              </span>
              {batchInfo?.storage_path && (
                <a
                  href={`/api/ingest/download?batchId=${batchInfo.id}`}
                  className="px-2.5 py-1 rounded bg-secondary text-on-secondary font-mono text-[11px] font-bold uppercase hover:opacity-90"
                >
                  {l("Download Cleaned CSV", "تحميل CSV المنقّح")}
                </a>
              )}
            </div>
          </div>

          <div className="grid grid-cols-2 md:grid-cols-4 xl:grid-cols-8 gap-space-sm font-mono text-xs">
            <div className="bg-surface-container-low p-2.5 rounded">
              <span className="text-outline text-[10px] block uppercase">
                {l("Cut Depth Window", "نطاق عمق القص")}
              </span>
              <span className="text-on-surface font-bold">
                {startPosMm} → {endPosMm ?? "—"} mm
              </span>
            </div>
            <div className="bg-surface-container-low p-2.5 rounded">
              <span className="text-outline text-[10px] block uppercase">
                {l("Initial Spools (A1 / A2)", "البكرات المبدئية (A1 / A2)")}
              </span>
              <span className="text-secondary font-bold">
                {fmt(initA1, 1, "m")} / {fmt(initA2, 1, "m")}
              </span>
            </div>
            <div className="bg-surface-container-low p-2.5 rounded">
              <span className="text-outline text-[10px] block uppercase">
                {l("Final Spools (A1 / A2)", "البكرات النهائية (A1 / A2)")}
              </span>
              <span className="text-on-surface font-bold block">
                {fmt(endA1, 1, "m")} / {fmt(endA2, 1, "m")}
              </span>
              {finalSpoolSnap.captured_at && (
                <span className="text-[10px] text-secondary block mt-0.5">
                  @{finalSpoolSnap.captured_at} ({fmt(finalSpoolSnap.line_vel_m_s, 1)} m/s)
                </span>
              )}
            </div>
            <div className="bg-surface-container-low p-2.5 rounded">
              <span className="text-outline text-[10px] block uppercase">
                {l("Actual Wire Used (A1/A2)", "استهلاك السلك الفعلي (A1/A2)")}
              </span>
              <span className="text-tertiary font-bold block">
                {fmt(spoolWireDeltaM, 2, "m")}
              </span>
              {actualWirePerM2 !== null && (
                <span className="text-[10px] text-secondary font-bold block mt-0.5">
                  {fmt(actualWirePerM2, 3, "m/m²")}
                  {wireVsPlanPct !== null && (
                    <span className={wireVsPlanPct > 10 ? "text-warning" : "text-tertiary"}>
                      {" "}({wireVsPlanPct > 0 ? "+" : ""}{fmt(wireVsPlanPct, 1)}% {l("vs plan", "مقارنة بالمخطط")})
                    </span>
                  )}
                </span>
              )}
              {cuttingDirection.direction_changed && (
                <span className="text-[10px] text-warning block mt-0.5">
                  {l(
                    `Summed across ${wireUsedAcross.segments.length} direction segments (net A1 Δ ${fmt(netSpoolDeltaM, 1, "m")})`,
                    `مجموع عبر ${wireUsedAcross.segments.length} مقاطع اتجاه (صافي تغير A1: ${fmt(netSpoolDeltaM, 1, "m")})`
                  )}
                </span>
              )}
            </div>
            <div className="bg-surface-container-low p-2.5 rounded">
              <span className="text-outline text-[10px] block uppercase">
                {l("Planned Time Need", "الوقت المخطط المطلوب")}
              </span>
              <span className="text-on-surface font-bold">
                {fmt(plan.planned_minutes, 0, "min")} ({fmt(plan.planned_hours, 2, "h")})
              </span>
            </div>
            <div className="bg-surface-container-low p-2.5 rounded">
              <span className="text-outline text-[10px] block uppercase">
                {l("Planned Wire Cost", "تكلفة السلك المخططة")}
              </span>
              <span className="text-tertiary font-bold block">
                {fmt(plan.planned_line_cost_m, 2, "m")} ({fmt(plannedWirePerM2, 3, "m/m²")})
              </span>
              {op.area_m2 !== null && op.area_m2 > 0 && plan.planned_line_cost_avg_m_m2 !== null && (
                <span className="text-[10px] text-outline block mt-0.5">
                  {l("On true", "على المساحة الفعلية")} {fmt(op.area_m2, 1)} m² (PLC: {fmt(plan.planned_line_cost_avg_m_m2, 3)})
                </span>
              )}
            </div>
            <div className="bg-surface-container-low p-2.5 rounded">
              <span className="text-outline text-[10px] block uppercase">
                {l("Spool Wire Coverage", "تغطية السلك على البكرة")}
              </span>
              <span className="text-on-surface font-bold">
                {fmt(plan.wire_coverage_pct, 1, "%")}
              </span>
            </div>
            <div className="bg-surface-container-low p-2.5 rounded">
              <span className="text-outline text-[10px] block uppercase">
                {l("Reversal (Plan / Actual)", "عكس الاتجاه (مخطط / فعلي)")}
              </span>
              <span
                className={
                  plan.reversal_needed
                    ? "text-warning font-bold block"
                    : "text-tertiary font-bold block"
                }
              >
                {l("Plan:", "المخطط:")} {plan.reversal_needed ? l("YES (2nd Pass)", "نعم (شوط ثانٍ)") : l("NO", "لا")}
              </span>
              <span
                className={
                  cuttingDirection.direction_changed
                    ? "text-[10px] text-warning font-bold block mt-0.5"
                    : "text-[10px] text-outline block mt-0.5"
                }
              >
                {l("Actual:", "الفعلي:")}{" "}
                {cuttingDirection.direction_changed
                  ? l(
                      `YES — Reversed (${cuttingDirection.segments.length} segments)`,
                      `نعم — تم العكس (${cuttingDirection.segments.length} مقاطع)`
                    )
                  : cuttingDirection.dominant
                    ? `${l("NO", "لا")} (${cuttingDirection.dominant})`
                    : "—"}
              </span>
            </div>
          </div>
        </div>
      )}

      {/* Per-Operation Data Entry / Edit Form (role-gated) */}
      {canEditOperation && (
        <details className="bg-surface-container-low rounded-xl border border-outline-variant/60">
          <summary className="cursor-pointer px-space-md py-3 font-headline-sm text-sm font-semibold text-secondary flex items-center justify-between select-none">
            <span className="flex items-center gap-2">
              <span className="material-symbols-outlined text-[18px]">
                edit_note
              </span>
              {l(
                `Feed / Update Data for Operation #${opId} (Metadata, Stone Blocks & Recipe Steps Form)`,
                `تغذية / تحديث بيانات العملية #${opId} (البيانات الأساسية وبلوكات الرخام وخطوات الوصفة)`
              )}
            </span>
            <span className="font-mono text-[11px] text-outline uppercase">
              {l("Click to expand", "انقر للتوسيع")}
            </span>
          </summary>
          <div className="p-space-md pt-0">
            <OperationDataForm
              initialData={formInitialData}
              stoneOptions={stoneOptions}
              wireOptions={wireOptions}
              lockedOperationId
            />
          </div>
        </details>
      )}

      {/* Two Column Layout: Stone Lines + Steps vs Telemetry + Data Checks */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-space-lg">
        {/* Left Column (7 cols) */}
        <div className="xl:col-span-7 space-y-space-md">
          {/* Stone Lines Card */}
          <div className="bg-surface-container rounded-xl p-space-md border border-outline-variant/60">
            <div className="flex items-center justify-between pb-2 border-b border-outline-variant/40">
              <div className="flex items-center gap-2">
                <span className="material-symbols-outlined text-secondary text-[18px]">
                  view_in_ar
                </span>
                <h3 className="font-headline-sm text-headline-sm text-on-surface font-semibold">
                  {l("Raw Marble Blocks Sawn", "بلوكات الرخام الخام المقصوصة")} (`operation_stones`)
                </h3>
              </div>
              <span className="font-label-sm text-[10px] uppercase text-outline bg-surface-container-high px-2 py-0.5 rounded font-mono">
                {stones.length} {l("STONE LINES • CM SCALE", "صفوف بلوكات • مقياس cm")}
              </span>
            </div>

            <div className="overflow-x-auto mt-2">
              <table className="w-full text-start border-collapse text-body-sm">
                <thead>
                  <tr className="bg-surface-container-low text-outline font-label-sm text-[10px] uppercase tracking-wider h-8">
                    <th className="px-3 py-1">{l("Block #", "رقم البلوك")}</th>
                    <th className="px-3 py-1">{l("Stone Type", "نوع الحجر")}</th>
                    <th className="px-3 py-1">{l("Dimensions (L × W × H cm)", "الأبعاد (طول × عرض × ارتفاع cm)")}</th>
                    <th className="px-3 py-1 text-center">{l("Slabs", "الألواح")}</th>
                    <th className="px-3 py-1 text-center">{l("Factor", "المعامل")}</th>
                    <th className="px-3 py-1 text-end">{l("Generated Area (m²)", "المساحة الناتجة (m²)")}</th>
                    <th className="px-3 py-1 text-end">{l("Wire (m/m²)", "السلك (m/m²)")}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-surface-container-high/40 font-mono text-xs">
                  {stones.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="px-3 py-6 text-center text-outline font-sans">
                        {l(
                          "No stone lines logged (native machine logs do not create operation_stones until operator note is entered).",
                          "لم تُسجل بلوكات رخام (سجلات الماكينة لا تنشئ operation_stones حتى يُدخل المشغل بيانات البلوكات)."
                        )}
                      </td>
                    </tr>
                  ) : (
                    stones.map((st) => {
                      const blockWireM =
                        effectiveWirePerM2 !== null && st.area_m2 !== null
                          ? effectiveWirePerM2 * st.area_m2
                          : null;
                      return (
                      <tr key={st.id} className="hover:bg-surface-container-high/30">
                        <td className="px-3 py-2 text-primary font-bold">
                          {st.block_no || "—"}
                        </td>
                        <td className="px-3 py-2 text-on-surface font-sans font-semibold">
                          {st.stone_name}
                        </td>
                        <td className="px-3 py-2 text-on-surface-variant font-mono">
                          {st.length_mm != null ? fmt(st.length_mm / 10, 0) : "—"} ×{" "}
                          {st.width_mm != null ? fmt(st.width_mm / 10, 0) : "—"} ×{" "}
                          {st.height_mm != null ? fmt(st.height_mm / 10, 0) : "—"} cm
                        </td>
                        <td className="px-3 py-2 text-center text-on-surface font-semibold">
                          {fmtInt(st.slabs)}
                        </td>
                        <td className="px-3 py-2 text-center text-outline">
                          {fmtInt(st.slab_factor)}
                        </td>
                        <td className="px-3 py-2 text-end text-secondary font-bold">
                          {fmt(st.area_m2, 2, "m²")}
                        </td>
                        <td className="px-3 py-2 text-end text-tertiary font-bold">
                          {fmt(effectiveWirePerM2, 3, "m/m²")}
                          {blockWireM !== null && (
                            <span className="block text-[10px] text-outline font-normal">
                              ({fmt(blockWireM, 1, "m")})
                            </span>
                          )}
                        </td>
                      </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>

            <div className="mt-2.5 pt-2 border-t border-outline-variant/30 flex items-center justify-between text-[11px] text-outline font-sans">
              <span>{l("Formula: L(m) × W(m) × H(m) × 52 = Area (m²)", "المعادلة: الطول(m) × العرض(m) × الارتفاع(m) × 52 = المساحة (m²)")}</span>
              <span className="font-mono">{l("Block dimensions measured in cm", "أبعاد البلوكات مقاسة بالسنتيمتر cm")}</span>
            </div>
          </div>

          {/* Planned vs. Actual Recipe Execution Table & Chart */}
          <div className="bg-surface-container rounded-xl p-space-md border border-secondary/40 space-y-space-sm">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-outline-variant/40">
              <div className="flex items-center gap-2">
                <span className="material-symbols-outlined text-secondary text-[18px]">
                  fact_check
                </span>
                <div>
                  <h3 className="font-headline-sm text-headline-sm text-on-surface font-semibold">
                    {l("Planned vs. Actual Recipe Execution", "مقارنة وصفة القص المخططة بالتنفيذ الفعلي")}
                  </h3>
                  <span className="font-mono text-[10px] text-outline block">
                    {l(
                      "Matched by Feed Position mm, Feed Velocity mm/min, Feed Cutting Position & Feed abs Position",
                      "المطابقة حسب موضع النزول mm وسرعة النزول mm/min وموضع القص والموضع المطلق"
                    )}
                  </span>
                </div>
              </div>
              <div className="flex items-center gap-2 font-mono text-xs">
                {recipeComparison.adherence_pct !== null && (
                  <span
                    className={`px-2.5 py-0.5 rounded font-bold text-[11px] ${
                      recipeComparison.steps_deviated === 0
                        ? "bg-tertiary/15 text-tertiary"
                        : "bg-warning-container text-warning"
                    }`}
                  >
                    {l("ADHERENCE:", "الالتزام:")} {fmt(recipeComparison.adherence_pct, 1, "%")} (
                    {recipeComparison.steps_matched}/
                    {recipeComparison.active_steps_planned} {l("MATCHED", "مطابق")})
                  </span>
                )}
              </div>
            </div>

            {steps.length === 0 ? (
              <div className="py-6 text-center text-outline text-body-sm">
                {l(
                  "Upload a native machine log or recipe steps to compare Planned vs. Actual execution.",
                  "ارفع سجل الماكينة أو خطوات الوصفة لمقارنة المخطط بالتنفيذ الفعلي."
                )}
              </div>
            ) : (
              <>
                {/* Summary KPI Strip */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 font-mono text-xs">
                  <div className="bg-surface-container-low p-2.5 rounded">
                    <span className="text-outline text-[10px] block uppercase">
                      {l("Steps Reached / Planned", "الخطوات المنجزة / المخططة")}
                    </span>
                    <span className="text-secondary font-bold">
                      {recipeComparison.steps_reached} /{" "}
                      {recipeComparison.active_steps_planned} {l("active steps", "خطوة نشطة")}
                    </span>
                    <span className="text-[10px] text-outline block">
                      {recipeComparison.steps_matched} {l("matched", "مطابقة")} •{" "}
                      {recipeComparison.steps_deviated} {l("deviated", "منحرفة")}
                    </span>
                  </div>
                  <div className="bg-surface-container-low p-2.5 rounded">
                    <span className="text-outline text-[10px] block uppercase">
                      {l("Feed Cutting Position", "موضع قص النزول")}
                    </span>
                    <span className="text-on-surface font-bold">
                      0 → {fmt(recipeComparison.actual_max_cut_pos_mm, 1, "mm")}
                    </span>
                    <span className="text-[10px] text-outline block">
                      {l("Planned End:", "النهاية المخططة:")} {fmt(recipeComparison.planned_end_pos_mm, 0, "mm")}
                    </span>
                  </div>
                  <div className="bg-surface-container-low p-2.5 rounded">
                    <span className="text-outline text-[10px] block uppercase">
                      {l("Feed abs Position Window", "نطاق الموضع المطلق")}
                    </span>
                    <span className="text-tertiary font-bold">
                      {fmt(recipeComparison.actual_start_abs_pos_mm, 1)} →{" "}
                      {fmt(recipeComparison.actual_end_abs_pos_mm, 1, "mm")}
                    </span>
                    <span className="text-[10px] text-outline block">
                      Δ Abs:{" "}
                      {recipeComparison.actual_start_abs_pos_mm !== null &&
                      recipeComparison.actual_end_abs_pos_mm !== null
                        ? fmt(
                            Math.abs(
                              recipeComparison.actual_end_abs_pos_mm -
                                recipeComparison.actual_start_abs_pos_mm
                            ),
                            1,
                            "mm"
                          )
                        : "—"}
                    </span>
                  </div>
                  <div className="bg-surface-container-low p-2.5 rounded">
                    <span className="text-outline text-[10px] block uppercase">
                      {l("Planned vs Actual Active Time", "الوقت النشط المخطط مقابل الفعلي")}
                    </span>
                    <span className="text-on-surface font-bold">
                      {fmt(recipeComparison.planned_total_time_min, 0, "m")} {l("vs", "مقابل")}{" "}
                      {fmt(recipeComparison.actual_active_time_min, 0, "m")}
                    </span>
                    <span className="text-[10px] text-warning block">
                      + {fmt(recipeComparison.actual_stop_time_min, 0, "m")} {l("in-step stops", "توقفات ضمن الخطوات")}
                    </span>
                  </div>
                </div>

                {/* Step-by-Step Planned vs Actual Comparison Table */}
                <div className="overflow-x-auto mt-2 rounded bg-surface-container-lowest border border-outline-variant/40">
                  <table className="w-full text-start border-collapse text-body-sm">
                    <thead>
                      <tr className="bg-surface-container-low text-outline font-label-sm text-[10px] uppercase tracking-wider h-8">
                        <th className="px-2 py-1">{l("Step", "الخطوة")}</th>
                        <th className="px-2 py-1">{l("Planned Depth (mm)", "العمق المخطط (mm)")}</th>
                        <th className="px-2 py-1">{l("Actual Cut Pos (mm)", "موضع القص الفعلي (mm)")}</th>
                        <th className="px-2 py-1">{l("Actual Abs Pos (mm)", "الموضع المطلق (mm)")}</th>
                        <th className="px-2 py-1">{l("Plan vs Actual Feed Vel", "سرعة النزول (مخطط/فعلي)")}</th>
                        <th className="px-2 py-1">{l("Line m/s", "سرعة السلك m/s")}</th>
                        <th className="px-2 py-1">{l("For / Back (m)", "أمامي / خلفي (m)")}</th>
                        <th className="px-2 py-1 text-end">{l("Plan vs Actual Time", "الوقت (مخطط/فعلي)")}</th>
                        <th className="px-2 py-1">{l("Verdict", "التقييم")}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-surface-container-high/40 font-mono text-[11px]">
                      {recipeComparison.steps.map((rs) => {
                        const badgeClass =
                          rs.status === "matched"
                            ? "bg-tertiary/15 text-tertiary"
                            : rs.status === "deviated"
                              ? "bg-warning-container text-warning"
                              : rs.status === "partial"
                                ? "bg-secondary/15 text-secondary"
                                : rs.status === "baseline"
                                  ? "bg-surface-container-high text-outline"
                                  : "bg-surface-container-high text-outline/60";
                        const badgeLabel =
                          rs.status === "matched"
                            ? l("MATCHED", "مطابق")
                            : rs.status === "deviated"
                              ? l("DEVIATED", "اختلاف")
                              : rs.status === "partial"
                                ? `${l("PARTIAL", "جزئي")} (${fmt(rs.completion_pct, 0)}%)`
                                : rs.status === "baseline"
                                  ? l("START (0 mm)", "البداية (0 mm)")
                                  : l("NOT REACHED", "لم يُصل إليه");

                        return (
                          <tr
                            key={rs.step_no}
                            className="hover:bg-surface-container-high/40"
                          >
                            <td className="px-2 py-1.5 text-secondary font-bold">
                              #{rs.step_no}
                            </td>
                            <td className="px-2 py-1.5 text-on-surface">
                              {rs.status === "baseline"
                                ? `${fmt(rs.planned_end_pos_mm, 0, "mm")}`
                                : `${fmt(rs.planned_start_pos_mm, 0)} → ${fmt(
                                    rs.planned_end_pos_mm,
                                    0,
                                    "mm"
                                  )}`}
                            </td>
                            <td className="px-2 py-1.5 text-on-surface-variant">
                              {rs.actual_cut_start_mm !== null &&
                              rs.actual_cut_end_mm !== null
                                ? rs.status === "baseline"
                                  ? `${fmt(rs.actual_cut_start_mm, 1, "mm")}`
                                  : `${fmt(rs.actual_cut_start_mm, 1)} → ${fmt(
                                      rs.actual_cut_end_mm,
                                      1,
                                      "mm"
                                    )}`
                                : "—"}
                            </td>
                            <td className="px-2 py-1.5 text-outline">
                              {rs.actual_abs_start_mm !== null &&
                              rs.actual_abs_end_mm !== null
                                ? rs.status === "baseline"
                                  ? `${fmt(rs.actual_abs_start_mm, 1, "mm")}`
                                  : `${fmt(rs.actual_abs_start_mm, 1)} → ${fmt(
                                      rs.actual_abs_end_mm,
                                      1
                                    )}`
                                : "—"}
                            </td>
                            <td className="px-2 py-1.5">
                              <span className="text-on-surface">
                                {fmt(rs.planned_feed_vel_mm_min, 2)}
                              </span>{" "}
                              <span className="text-outline">→</span>{" "}
                              <span
                                className={
                                  rs.status === "deviated"
                                    ? "text-warning font-bold"
                                    : "text-tertiary font-bold"
                                }
                              >
                                {fmt(rs.actual_feed_vel_mm_min, 2)}
                              </span>
                              {rs.feed_vel_diff_pct !== null &&
                                rs.feed_vel_diff_pct !== 0 && (
                                  <span className="ms-1 text-[10px] text-warning">
                                    ({rs.feed_vel_diff_pct > 0 ? "+" : ""}
                                    {fmt(rs.feed_vel_diff_pct, 1)}%)
                                  </span>
                                )}
                            </td>
                            <td className="px-2 py-1.5 text-on-surface-variant">
                              {fmt(rs.planned_line_vel_m_s, 0)} →{" "}
                              {fmt(rs.actual_line_vel_m_s, 1)}
                            </td>
                            <td className="px-2 py-1.5 text-outline">
                              {fmt(rs.planned_for_length_m, 0)}/
                              {fmt(rs.planned_back_length_m, 0)} →{" "}
                              {rs.actual_for_length_m !== null
                                ? `${fmt(rs.actual_for_length_m, 0)}/${fmt(
                                    rs.actual_back_length_m,
                                    0
                                  )}`
                                : "—"}
                            </td>
                            <td className="px-2 py-1.5 text-end">
                              <span className="text-on-surface">
                                {fmt(rs.planned_time_min, 1, "m")}
                              </span>{" "}
                              <span className="text-outline">→</span>{" "}
                              <span className="text-tertiary font-semibold">
                                {fmt(rs.actual_active_time_min, 1, "m")}
                              </span>
                              {(rs.actual_stop_time_min ?? 0) > 0 && (
                                <span className="block text-[10px] text-warning">
                                  +{fmt(rs.actual_stop_time_min, 1, l("m stop", "m توقف"))}
                                </span>
                              )}
                            </td>
                            <td className="px-2 py-1.5">
                              <span
                                className={`px-1.5 py-0.5 rounded text-[10px] font-bold uppercase inline-block ${badgeClass}`}
                              >
                                {badgeLabel}
                              </span>
                              {rs.deviation_notes.length > 0 &&
                                rs.status === "deviated" && (
                                  <span className="block text-[10px] text-warning font-sans mt-0.5">
                                    {rs.deviation_notes.join(" • ")}
                                  </span>
                                )}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </>
            )}
          </div>

          {/* Planned vs Actual Feed Velocity & Step Duration Visual Chart */}
          {telemetryBuckets.length > 0 &&
            recipeComparison.steps.filter((s) => s.status !== "baseline")
              .length > 0 && (
              <RecipeAdherenceChart
                data={recipeComparison.steps
                  .filter((s) => s.status !== "baseline")
                  .map((s) => ({
                    step: `S${s.step_no} (${s.planned_end_pos_mm}mm)`,
                    planned_feed_vel: s.planned_feed_vel_mm_min,
                    actual_feed_vel: s.actual_feed_vel_mm_min ?? 0,
                    planned_time_min: s.planned_time_min,
                    actual_active_min: s.actual_active_time_min ?? 0,
                    actual_stop_min: s.actual_stop_time_min ?? 0,
                  }))}
              />
            )}

          {/* Step-by-Step Calc vs Recorded Chart */}
          {steps.length > 0 && (
            <StepComparisonChart
              data={steps.map((s) => ({
                step: `S${s.step_no}`,
                calc_avg: Number((s.avg_line_m ?? 0).toFixed(2)),
                recorded_avg: Number(
                  (s.recorded_avg_line_m ?? s.machine_avg_line_m_min ?? 0).toFixed(2)
                ),
              }))}
            />
          )}

          {/* Recipe Steps Table (operation_steps_calc) */}
          <div className="bg-surface-container rounded-xl p-space-md border border-outline-variant/60">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-outline-variant/40">
              <div className="flex items-center gap-2">
                <span className="material-symbols-outlined text-secondary text-[18px]">
                  format_list_numbered
                </span>
                <h3 className="font-headline-sm text-headline-sm text-on-surface font-semibold">
                  {l("Recipe Steps: Calculated vs Machine/Recorded", "خطوات الوصفة: المحسوب مقابل الماكينة/المسجل")} (`operation_steps_calc`)
                </h3>
              </div>
              <span className="font-label-sm text-[10px] text-tertiary bg-tertiary/10 px-2 py-0.5 rounded uppercase font-mono">
                {l("Σ Calc Line:", "مجموع السلك المحسوب:")} {fmt(sumCalcLine, 2, "m")} • {l("Σ Calc Time:", "مجموع الوقت المحسوب:")}{" "}
                {fmt(sumCalcTime, 1, "min")}
              </span>
            </div>

            <div className="overflow-x-auto mt-2">
              <table className="w-full text-start border-collapse text-body-sm">
                <thead>
                  <tr className="bg-surface-container-low text-outline font-label-sm text-[10px] uppercase tracking-wider h-8">
                    <th className="px-2 py-1">{l("Step", "الخطوة")}</th>
                    <th className="px-2 py-1">{l("Feed Pos", "موضع النزول")}</th>
                    <th className="px-2 py-1">{l("Feed Vel", "سرعة النزول")}</th>
                    <th className="px-2 py-1">{l("Line m/s", "سرعة السلك")}</th>
                    <th className="px-2 py-1">{l("For / Back (m)", "أمامي / خلفي (m)")}</th>
                    <th className="px-2 py-1 text-end">{l("Calc Time", "الوقت المحسوب")}</th>
                    <th className="px-2 py-1 text-end">{l("Calc AvgLine", "متوسط السلك")}</th>
                    <th className="px-2 py-1 text-end">{l("Calc CostLine", "السلك المحسوب")}</th>
                    <th className="px-2 py-1 text-end">{l("Machine/Rec Line", "سلك الماكينة/المسجل")}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-surface-container-high/40 font-mono text-[11px]">
                  {steps.length === 0 ? (
                    <tr>
                      <td colSpan={9} className="px-3 py-6 text-center text-outline font-sans">
                        {l("No recipe steps uploaded for this operation yet.", "لم تُرفع خطوات وصفة لهذه العملية بعد.")}
                      </td>
                    </tr>
                  ) : (
                    steps.map((s) => (
                      <tr key={s.id} className="hover:bg-surface-container-high/40">
                        <td className="px-2 py-1.5 text-secondary font-bold">
                          #{s.step_no}
                        </td>
                        <td className="px-2 py-1.5 text-on-surface">
                          {fmt(s.feed_pos_mm, 0, "mm")}
                        </td>
                        <td className="px-2 py-1.5 text-on-surface-variant">
                          {fmt(s.feed_vel_mm_min, 2)}
                        </td>
                        <td className="px-2 py-1.5 text-on-surface-variant">
                          {fmt(s.line_vel_m_s, 1)}
                        </td>
                        <td className="px-2 py-1.5 text-outline">
                          {fmt(s.for_length_m, 0)} / {fmt(s.back_length_m, 0)}
                        </td>
                        <td className="px-2 py-1.5 text-end text-on-surface">
                          {fmt(s.cost_time_min, 2, "m")}
                        </td>
                        <td className="px-2 py-1.5 text-end text-outline">
                          {fmt(s.avg_line_m, 2)}
                        </td>
                        <td className="px-2 py-1.5 text-end text-tertiary font-semibold">
                          {fmt(s.cost_line_m, 2, "m")}
                        </td>
                        <td className="px-2 py-1.5 text-end text-secondary">
                          {fmt(
                            s.machine_cost_line_m ?? s.recorded_cost_line_m,
                            2,
                            "m"
                          )}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>

        {/* Right Column (5 cols): Telemetry Stream with Zoom & Data Checks */}
        <div className="xl:col-span-5 space-y-space-md">
          {motorPeaks.some((m) => m.maxTempC !== null || m.maxTorquePct !== null) && (
            <div className="bg-surface-container rounded-xl p-space-md border border-outline-variant/60 space-y-2.5">
              <div className="flex items-center justify-between pb-2 border-b border-outline-variant/40">
                <div className="flex items-center gap-2">
                  <span className="material-symbols-outlined text-secondary text-[18px]">
                    thermostat
                  </span>
                  <h3 className="font-headline-sm text-sm font-semibold text-on-surface">
                    {l(`Motor Peak Temp & Torque (OP #${opId})`, `ذروة حرارة وعزم المحركات (عملية #${opId})`)}
                  </h3>
                </div>
                <span className="font-mono text-[10px] uppercase text-outline">
                  {l("Max °C · Peak |N·m|", "أقصى °C · ذروة |N·m|")}
                </span>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {motorPeaks.map((m) => {
                  const hot = m.maxTempC !== null && m.maxTempC >= 65;
                  const highTq = m.maxTorquePct !== null && m.maxTorquePct >= 140;
                  return (
                    <div
                      key={m.motor}
                      className={`p-2 rounded bg-surface-container-low border ${
                        hot || highTq ? "border-warning/60" : "border-outline-variant/40"
                      } font-mono text-[11px]`}
                    >
                      <div className="font-sans font-semibold text-on-surface text-xs mb-1">
                        {m.motor}
                      </div>
                      <div className="flex items-center justify-between">
                        <span className="text-[10px] text-outline">{l("Temp", "الحرارة")}</span>
                        <span className={`font-bold ${hot ? "text-warning" : "text-secondary"}`}>
                          {m.maxTempC !== null ? `${fmt(m.maxTempC, 1)} °C` : "—"}
                        </span>
                      </div>
                      {m.maxTorquePct !== null && (
                        <>
                          <div className="flex items-center justify-between mt-0.5">
                            <span className="text-[10px] text-outline">{l("Peak Tq", "أقصى عزم")}</span>
                            <span className={`font-bold ${highTq ? "text-warning" : "text-tertiary"}`}>
                              {fmt(m.maxTorquePct, 1)} N·m
                            </span>
                          </div>
                          {m.avgTorquePct !== null && (
                            <div className="flex items-center justify-between text-[10px] text-outline">
                              <span>{l("Avg", "متوسط")}</span>
                              <span>{fmt(m.avgTorquePct, 1)} N·m</span>
                            </div>
                          )}
                        </>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Telemetry Stream Card */}
          <div className="bg-surface-container rounded-xl p-space-md border border-outline-variant/60 space-y-space-sm">
            <div className="flex items-center justify-between pb-2 border-b border-outline-variant/40">
              <div>
                <span className="font-label-sm text-[10px] uppercase text-outline">
                  {l("TELEMETRY STREAM (60s MEAN BUCKETS)", "تدفق القياسات (متوسط كل 60 ثانية)")}
                </span>
                <h3 className="font-headline-sm text-headline-sm text-on-surface font-semibold">
                  {l("Interactive Telemetry & Zoom", "القياسات التفاعلية والتكبير")} (`public.telemetry`)
                </h3>
              </div>
              <span className="px-2 py-0.5 rounded bg-surface-container-high text-secondary font-mono text-[10px]">
                {telemetryBuckets.length} {l("BUCKETS", "نقطة")}
              </span>
            </div>

            <TelemetryZoomChart buckets={telemetryBuckets} />
          </div>

          <CuttingDirectionChart analysis={cuttingDirection} />

          {/* In-Operation Stops (Velocity = 0 During Cut) vs Inter-Operation Rest / Holiday Card */}
          <div className="bg-surface-container rounded-xl p-space-md border border-outline-variant/60 space-y-space-sm">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-outline-variant/40">
              <div className="flex items-center gap-2">
                <span className="material-symbols-outlined text-warning text-[18px]">
                  pause_circle
                </span>
                <div>
                  <h3 className="font-headline-sm text-headline-sm text-on-surface font-semibold">
                    {l("In-Operation Stops vs Machine Rest / Holiday", "التوقفات أثناء العملية مقابل راحة الماكينة / الإجازة")}
                  </h3>
                  <span className="font-mono text-[10px] text-outline block">
                    {l(
                      "In-cut pauses (stopped/resumed timestamps + stop reason) vs inter-operation machine rest or Friday holiday",
                      "توقفات أثناء العملية (أوقات التوقف والاستئناف + سبب التوقف) مقابل راحة الماكينة أو إجازة الجمعة"
                    )}
                  </span>
                </div>
              </div>
              <span className="px-2 py-0.5 rounded bg-warning-container text-warning font-mono text-[10px] font-bold">
                {mergedStops.length} {l("IN-OP STOPS", "توقفات")} • {fmt(effectiveInOpStopMin, 1, "min")}
              </span>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 font-mono text-xs">
              <div className="bg-surface-container-low p-2.5 rounded">
                <span className="text-outline text-[10px] block uppercase">
                  {l("Active Cutting Time", "زمن القص النشط")}
                </span>
                <span className="text-tertiary font-bold">
                  {effectiveActiveCutMin !== null
                    ? `${fmt(effectiveActiveCutMin, 0, "min")} (${fmt(
                        effectiveActiveCutMin / 60,
                        2,
                        "h"
                      )})`
                    : "—"}
                </span>
              </div>
              <div className="bg-surface-container-low p-2.5 rounded">
                <span className="text-outline text-[10px] block uppercase">
                  {l("In-Op Stop (Speed = 0)", "توقف أثناء القص (سرعة = 0)")}
                </span>
                <span className="text-warning font-bold">
                  {mergedStops.length > 0 || telemetryBuckets.length > 0
                    ? `${fmt(effectiveInOpStopMin, 0, "min")} (${fmt(
                        effectiveInOpStopMin / 60,
                        2,
                        "h"
                      )})`
                    : "0 min"}
                </span>
              </div>
              <div className="bg-surface-container-low p-2.5 rounded">
                <span className="text-outline text-[10px] block uppercase">
                  {l("Active Efficiency", "كفاءة التشغيل النشط")}
                </span>
                <span className="text-secondary font-bold">
                  {fmt(effectiveActiveEffPct, 1, "%")}
                </span>
              </div>
              <div className="bg-surface-container-low p-2.5 rounded">
                <span className="text-outline text-[10px] block uppercase">
                  {interOpGapKind === "holiday"
                    ? l("Holiday / Off-Shift", "إجازة / خارج الوردية")
                    : l("Machine Rest Before Cut", "راحة الماكينة قبل القص")}
                </span>
                <span
                  className={
                    interOpGapKind === "holiday"
                      ? "text-primary font-bold"
                      : "text-on-surface font-bold"
                  }
                >
                  {fmt(op.downtime_before_h, 2, "h")}
                </span>
              </div>
            </div>

            {mergedStops.length === 0 ? (
              <div className="py-4 text-center text-outline text-xs font-mono">
                {l(
                  `No in-operation stops recorded for OP #${opId} yet. Use the form below to log any stop during this operation.`,
                  `لم تُسجل توقفات أثناء العملية للعملية #${opId} بعد. استخدم النموذج أدناه لتسجيل أي توقف أثناء القص.`
                )}
              </div>
            ) : (
              <div className="overflow-x-auto rounded bg-surface-container-lowest border border-outline-variant/40">
                <table className="w-full text-start border-collapse font-mono text-[11px]">
                  <thead>
                    <tr className="bg-surface-container-low text-outline uppercase text-[10px]">
                      <th className="px-2 py-1.5">{l("Stop #", "توقف #")}</th>
                      <th className="px-2 py-1.5">{l("Stopped → Resumed", "توقف ← استئناف")}</th>
                      <th className="px-2 py-1.5 text-end">{l("Duration", "المدة")}</th>
                      <th className="px-2 py-1.5 text-end">{l("Depth", "العمق")}</th>
                      <th className="px-2 py-1.5">{l("Category & Reason", "الفئة وسبب التوقف")}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-surface-container-high/40">
                    {mergedStops.map((st) => (
                      <tr
                        key={st.stop_no}
                        className="hover:bg-surface-container-high/30 align-top"
                      >
                        <td className="px-2 py-2 text-secondary font-bold whitespace-nowrap">
                          #{st.stop_no}
                          <span className="block text-[9px] text-outline uppercase font-normal">
                            {st.source === "telemetry"
                              ? l("telemetry", "قياسات")
                              : l("manual", "يدوي")}
                          </span>
                        </td>
                        <td className="px-2 py-2 whitespace-nowrap">
                          <span className="text-warning font-semibold">
                            {st.stopped_at}
                          </span>
                          <span className="text-outline mx-1">→</span>
                          <span className="text-tertiary font-semibold">
                            {st.resumed_at}
                          </span>
                        </td>
                        <td className="px-2 py-2 text-end text-on-surface font-bold whitespace-nowrap">
                          {fmt(st.duration_min, 1, "min")}
                        </td>
                        <td className="px-2 py-2 text-end text-outline whitespace-nowrap">
                          {st.feed_pos_mm !== null
                            ? `${fmt(st.feed_pos_mm, 1)} mm`
                            : "—"}
                        </td>
                        <td className="px-2 py-1.5">
                          {canEditOperation ? (
                            <div className="flex flex-wrap items-center gap-1">
                              <form
                                action={saveOperationStopReasonAction}
                                className="flex flex-wrap items-center gap-1 flex-1"
                              >
                                <input type="hidden" name="operation_id" value={opId} />
                                <input type="hidden" name="stop_no" value={st.stop_no} />
                                <input type="hidden" name="stopped_at" value={st.stopped_at} />
                                <input type="hidden" name="resumed_at" value={st.resumed_at} />
                                <input type="hidden" name="duration_min" value={st.duration_min} />
                                <input
                                  type="hidden"
                                  name="feed_pos_mm"
                                  value={st.feed_pos_mm ?? ""}
                                />
                                <input type="hidden" name="source" value={st.source} />
                                <select
                                  name="category"
                                  defaultValue={st.category || "Unclassified"}
                                  className="bg-surface-container border border-outline-variant rounded px-1.5 py-0.5 text-[10px] text-on-surface"
                                >
                                  {IN_OP_STOP_CATEGORIES.map((c) => (
                                    <option key={c} value={c}>
                                      {translateDowntimeCategory(c, locale)}
                                    </option>
                                  ))}
                                </select>
                                <input
                                  type="text"
                                  name="reason"
                                  defaultValue={st.reason ?? ""}
                                  placeholder={l("Stop reason...", "سبب التوقف...")}
                                  className="flex-1 min-w-[90px] bg-surface-container border border-outline-variant rounded px-1.5 py-0.5 text-[10px] text-on-surface font-sans"
                                />
                                <button
                                  type="submit"
                                  className="px-2 py-0.5 rounded bg-secondary text-on-secondary text-[9px] font-bold uppercase hover:opacity-90"
                                >
                                  {l("Save", "حفظ")}
                                </button>
                              </form>
                              {st.source === "manual" && (
                                <form action={deleteOperationStopAction}>
                                  <input type="hidden" name="operation_id" value={opId} />
                                  <input type="hidden" name="stop_no" value={st.stop_no} />
                                  <button
                                    type="submit"
                                    title={l("Delete manual stop", "حذف التوقف اليدوي")}
                                    className="px-1.5 py-0.5 rounded bg-error/15 text-error text-[9px] font-bold uppercase hover:bg-error/25"
                                  >
                                    ×
                                  </button>
                                </form>
                              )}
                            </div>
                          ) : (
                            <span className="font-sans text-[11px] text-on-surface">
                              {translateDowntimeCategory(st.category, locale)}
                              {st.reason ? ` — ${st.reason}` : ""}
                            </span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            {/* Add / Record New In-Operation Stop Form for ANY Operation */}
            {canEditOperation && (
              <form
                action={addOperationStopAction}
                className="bg-surface-container-low rounded-lg p-3 border border-outline-variant/50 space-y-2 font-mono text-xs"
              >
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-bold text-secondary uppercase">
                    {l(
                      `+ Record In-Operation Stop (OP #${opId})`,
                      `+ تسجيل توقف أثناء العملية (#${opId})`
                    )}
                  </span>
                  <span className="text-[10px] text-outline">
                    {l("Duration auto-calculated if left blank", "تُحسب المدة تلقائيًا إذا تُركت فارغة")}
                  </span>
                </div>
                <input type="hidden" name="operation_id" value={opId} />
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  <div>
                    <label className="block text-[9px] uppercase text-outline mb-0.5">
                      {l("Stopped At *", "وقت التوقف *")}
                    </label>
                    <input
                      type="time"
                      step="1"
                      name="stopped_at"
                      required
                      className="w-full bg-surface-container-lowest border border-outline-variant rounded px-2 py-1 text-[11px] text-on-surface"
                    />
                  </div>
                  <div>
                    <label className="block text-[9px] uppercase text-outline mb-0.5">
                      {l("Resumed At *", "وقت الاستئناف *")}
                    </label>
                    <input
                      type="time"
                      step="1"
                      name="resumed_at"
                      required
                      className="w-full bg-surface-container-lowest border border-outline-variant rounded px-2 py-1 text-[11px] text-on-surface"
                    />
                  </div>
                  <div>
                    <label className="block text-[9px] uppercase text-outline mb-0.5">
                      {l("Duration (min)", "المدة (min)")}
                    </label>
                    <input
                      type="number"
                      step="0.1"
                      min="0"
                      name="duration_min"
                      placeholder={l("Auto", "تلقائي")}
                      className="w-full bg-surface-container-lowest border border-outline-variant rounded px-2 py-1 text-[11px] text-on-surface"
                    />
                  </div>
                  <div>
                    <label className="block text-[9px] uppercase text-outline mb-0.5">
                      {l("Cut Depth (mm)", "عمق القص (mm)")}
                    </label>
                    <input
                      type="number"
                      step="0.1"
                      min="0"
                      name="feed_pos_mm"
                      placeholder={l("Optional", "اختياري")}
                      className="w-full bg-surface-container-lowest border border-outline-variant rounded px-2 py-1 text-[11px] text-on-surface"
                    />
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <select
                    name="category"
                    defaultValue="Wire Break / Splice"
                    className="bg-surface-container-lowest border border-outline-variant rounded px-2 py-1 text-[11px] text-on-surface"
                  >
                    {IN_OP_STOP_CATEGORIES.map((c) => (
                      <option key={c} value={c}>
                        {translateDowntimeCategory(c, locale)}
                      </option>
                    ))}
                  </select>
                  <input
                    type="text"
                    name="reason"
                    placeholder={l("Reason / operator note...", "سبب التوقف / ملاحظة المشغل...")}
                    className="flex-1 min-w-[160px] bg-surface-container-lowest border border-outline-variant rounded px-2 py-1 text-[11px] text-on-surface font-sans"
                  />
                  <button
                    type="submit"
                    className="px-3 py-1 rounded bg-warning text-on-primary font-bold text-[10px] uppercase hover:opacity-90"
                  >
                    {l("+ Save Stop", "+ حفظ التوقف")}
                  </button>
                </div>
              </form>
            )}
          </div>

          {/* Data Checks Card with Confirm / Fix / Ignore Actions */}
          <div className="bg-surface-container rounded-xl p-space-md border border-outline-variant/60">
            <div className="flex items-center justify-between pb-2 border-b border-outline-variant/40">
              <div className="flex items-center gap-2">
                <span className="material-symbols-outlined text-amber-400 text-[18px]">
                  rule
                </span>
                <h3 className="font-headline-sm text-headline-sm text-on-surface font-semibold">
                  {l("Data Quality Checks", "فحوصات جودة البيانات")} (`data_checks`)
                </h3>
              </div>
              <span className="font-label-sm text-[10px] text-secondary bg-secondary/10 px-2 py-0.5 rounded font-mono">
                {checks.length} {l("CHECKS", "فحص")}
              </span>
            </div>

            <div className="space-y-2.5 mt-3">
              {checks.length === 0 ? (
                <div className="py-6 text-center text-outline text-body-sm">
                  {l(
                    `0 validation issues raised for Operation #${opId}.`,
                    `لا توجد ملاحظات تدقيق مسجلة للعملية #${opId}.`
                  )}
                </div>
              ) : (
                checks.map((chk) => (
                  <div
                    key={chk.id}
                    className="bg-surface-container-low p-3 rounded border-s-2 border-s-secondary text-body-sm space-y-1.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-label-sm text-[11px] font-bold text-secondary font-mono">
                        [{chk.severity.toUpperCase()}] {chk.field}
                      </span>
                      <span className="px-1.5 py-0.5 rounded bg-surface-container-highest text-on-surface font-mono text-[10px]">
                        {translateStatus(chk.status, locale)}
                      </span>
                    </div>
                    <p className="text-[12px] text-on-surface-variant">
                      {chk.message}
                    </p>
                    {chk.value && (
                      <div className="font-mono text-[11px] text-outline">
                        {l("Logged value:", "القيمة المسجلة:")} <code className="text-on-surface">{chk.value}</code>
                      </div>
                    )}

                    {canResolveChecks && (
                      <div className="flex items-center gap-1.5 pt-1">
                        {(["Confirmed", "Fixed", "Ignored", "Open"] as const).map(
                          (st) => (
                            <form key={st} action={updateCheckStatusAction}>
                              <input type="hidden" name="checkId" value={chk.id} />
                              <input
                                type="hidden"
                                name="operationId"
                                value={opId}
                              />
                              <input type="hidden" name="status" value={st} />
                              <button
                                type="submit"
                                disabled={chk.status === st}
                                className="px-2 py-0.5 rounded bg-surface-container-highest hover:bg-secondary hover:text-on-secondary text-[10px] font-mono uppercase disabled:opacity-40 transition-colors"
                              >
                                {translateStatus(st, locale)}
                              </button>
                            </form>
                          )
                        )}
                      </div>
                    )}
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
