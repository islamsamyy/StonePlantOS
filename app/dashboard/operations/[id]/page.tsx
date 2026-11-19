import Link from "next/link";
import { notFound } from "next/navigation";
import { createUserServerClient } from "@/lib/supabase/server";
import { getCurrentProfile } from "@/lib/auth";
import { fmt, fmtDate, fmtInt } from "@/lib/kpi";
import { updateCheckStatusAction } from "@/app/dashboard/data-quality/actions";
import { toggleOperationStatusAction } from "../actions";
import OperationDataForm, {
  type OperationFormInitialData,
} from "../OperationDataForm";
import { StepComparisonChart } from "@/app/dashboard/components/AnalyticsCharts";
import TelemetryZoomChart, {
  type TelemetryBucketClient,
} from "./TelemetryZoomChart";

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

  const [profile, supabase] = await Promise.all([
    getCurrentProfile(),
    createUserServerClient(),
  ]);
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
  ]);

  const op = kpiRes.data;
  if (!op) {
    notFound();
  }

  const batchRes = op.batch_id
    ? await supabase
        .from("upload_batches")
        .select("id, filename, storage_path, kind")
        .eq("id", op.batch_id)
        .maybeSingle()
    : { data: null };

  const stones = stonesRes.data ?? [];
  const steps = stepsRes.data ?? [];
  const plan = planRes.data;
  const checks = checksRes.data ?? [];
  const detailsEnd = detailsRes.data;
  const machineJob = machineJobRes.data;
  const batchInfo = batchRes.data;

  const startPosMm = machineJob?.start_pos_mm ?? steps[0]?.feed_pos_mm ?? 0;
  const endPosMm =
    machineJob?.end_pos_mm ?? steps[steps.length - 1]?.feed_pos_mm ?? null;
  const initA1 = op.a1_length_m ?? plan?.line_length_a1_m ?? null;
  const initA2 = op.a2_length_m ?? plan?.line_length_a2_m ?? null;
  const endA1 = detailsEnd?.a1_length_end_m ?? null;
  const endA2 = detailsEnd?.a2_length_end_m ?? null;
  const spoolWireDeltaM =
    initA1 !== null && endA1 !== null
      ? Math.abs(initA1 - endA1)
      : initA2 !== null && endA2 !== null
      ? Math.abs(endA2 - initA2)
      : null;

  const telemetryBuckets: TelemetryBucketClient[] = (telemRes.data ?? []).map(
    (t) => ({
      ts: t.ts,
      channels: (t.channels ?? {}) as Record<string, number>,
    })
  );

  const sumCalcTime = steps.reduce((a, s) => a + (s.cost_time_min ?? 0), 0);
  const sumCalcLine = steps.reduce((a, s) => a + (s.cost_line_m ?? 0), 0);

  const formInitialData: OperationFormInitialData = {
    operation_id: opId,
    machine_code: op.machine_code ?? "MWS-01",
    started_at: op.started_at ?? "",
    ended_at: op.ended_at ?? "",
    status: op.status === "running" ? "running" : "completed",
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
            <span className="material-symbols-outlined text-[16px]">
              arrow_back
            </span>
            Operations Tracking
          </Link>
          <span className="text-outline">/</span>
          <span className="text-on-surface font-mono font-semibold">
            OP #{opId}
          </span>
          <span
            className={`px-2 py-0.5 rounded-full font-label-sm text-[10px] uppercase font-bold flex items-center gap-1 ${
              op.status === "running"
                ? "bg-warning-container text-warning border border-warning/30"
                : "bg-tertiary/15 text-tertiary"
            }`}
          >
            <span className="w-1.5 h-1.5 rounded-full bg-current" />
            {op.status?.toUpperCase()}
          </span>
        </div>

        <div className="flex items-center gap-space-xs">
          {canEditOperation && (
            <form action={toggleOperationStatusAction}>
              <input type="hidden" name="operation_id" value={opId} />
              <input
                type="hidden"
                name="next_status"
                value={op.status === "running" ? "completed" : "running"}
              />
              <button
                type="submit"
                className="px-space-sm py-1.5 rounded bg-secondary/15 hover:bg-secondary/25 text-secondary border border-secondary/30 font-label-sm text-label-sm uppercase font-semibold"
              >
                {op.status === "running" ? "Mark Completed" : "Reopen as Running"}
              </button>
            </form>
          )}
          <Link
            href={`/dashboard/operations/${Math.max(1, opId - 1)}`}
            className="px-space-sm py-1.5 rounded bg-surface-container hover:bg-surface-container-high text-on-surface font-label-sm text-label-sm uppercase"
          >
            ← Prev Op
          </Link>
          <Link
            href={`/dashboard/operations/${opId + 1}`}
            className="px-space-sm py-1.5 rounded bg-surface-container hover:bg-surface-container-high text-on-surface font-label-sm text-label-sm uppercase"
          >
            Next Op →
          </Link>
        </div>
      </div>

      {/* Top Summary Bar from operation_kpis & plan_vs_actual */}
      <div className="bg-surface-container rounded-xl p-space-md grid grid-cols-2 lg:grid-cols-6 gap-space-md text-body-sm border border-outline-variant/60">
        <div>
          <span className="font-label-sm text-[10px] uppercase text-outline block">
            Machine &amp; Groove
          </span>
          <div className="font-data-metric text-on-surface font-semibold mt-0.5">
            {op.machine_code ?? "MWS-01"}
          </div>
          <span className="font-label-sm text-[10px] text-outline">
            Groove Set: {op.groove_set ? `#${op.groove_set} (Use #${op.groove_use_no ?? "—"})` : "—"}
          </span>
        </div>

        <div>
          <span className="font-label-sm text-[10px] uppercase text-outline block">
            Wire Serial
          </span>
          <div className="font-data-metric text-secondary font-mono font-semibold mt-0.5">
            {op.wire_serial ?? "—"}
          </div>
          <span className="font-label-sm text-[10px] text-tertiary">
            {op.wire_state ?? "—"} • {op.cutting_direction ?? "—"}
          </span>
        </div>

        <div>
          <span className="font-label-sm text-[10px] uppercase text-outline block">
            Duration &amp; Window
          </span>
          <div className="font-data-metric text-on-surface font-semibold mt-0.5 font-mono">
            {fmt(op.hours, 2, "h")}
            {plan?.planned_hours ? (
              <span className="text-outline text-[11px]">
                {" "}
                / {fmt(plan.planned_hours, 2, "h plan")}
              </span>
            ) : null}
          </div>
          <span className="font-label-sm text-[10px] text-outline font-mono">
            {fmtDate(op.started_at)} → {fmtDate(op.ended_at)}
          </span>
        </div>

        <div>
          <span className="font-label-sm text-[10px] uppercase text-outline block">
            Wire Consumed
          </span>
          <div className="font-data-metric text-on-surface font-semibold mt-0.5 font-mono">
            {fmt(op.line_m, 2, "m")}{" "}
            <span className="text-outline text-[11px]">
              ({fmt(op.line_per_m2, 2, "m/m²")})
            </span>
          </div>
          <span className="font-label-sm text-[10px] text-outline font-mono">
            Spool A1: {fmt(op.a1_length_m ?? plan?.line_length_a1_m, 1, "m")} | A2:{" "}
            {fmt(op.a2_length_m ?? plan?.line_length_a2_m, 1, "m")}
          </span>
        </div>

        <div>
          <span className="font-label-sm text-[10px] uppercase text-outline block">
            Sawn Area &amp; Rate
          </span>
          <div className="font-data-display text-[20px] leading-tight text-secondary font-bold mt-0.5 font-mono">
            {fmt(op.area_m2, 2, "m²")}
          </div>
          <span className="font-label-sm text-[10px] text-tertiary font-mono">
            Rate: {fmt(op.rate_m2_h, 2, "m²/h")} • {fmtInt(op.slabs, "slabs")}
          </span>
        </div>

        <div>
          <span className="font-label-sm text-[10px] uppercase text-outline block">
            Operators &amp; Energy
          </span>
          <div className="font-body-sm text-on-surface font-semibold mt-0.5">
            {op.operator_start || "—"} → {op.operator_end || "—"}
          </div>
          <span className="font-label-sm text-[10px] text-outline font-mono">
            Energy: {fmt(op.power_per_m2_kwh, 2, "kWh/m²")} (Downtime:{" "}
            {fmt(op.downtime_before_h, 1, "h")})
          </span>
        </div>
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
                Native Machine Log Plan vs Actual (`plan_vs_actual`)
              </h3>
            </div>
            <div className="flex items-center gap-3">
              <span className="font-mono text-xs text-secondary">
                Cutting Start: {plan.cutting_start_time ?? "—"} • Cut Window:{" "}
                {startPosMm} → {endPosMm ?? "—"} mm
              </span>
              {batchInfo?.storage_path && (
                <a
                  href={`/api/ingest/download?batchId=${batchInfo.id}`}
                  className="px-2.5 py-1 rounded bg-secondary text-on-secondary font-mono text-[11px] font-bold uppercase hover:opacity-90"
                >
                  Download Cleaned CSV
                </a>
              )}
            </div>
          </div>

          <div className="grid grid-cols-2 md:grid-cols-4 xl:grid-cols-8 gap-space-sm font-mono text-xs">
            <div className="bg-surface-container-low p-2.5 rounded">
              <span className="text-outline text-[10px] block uppercase">
                Cut Depth Window
              </span>
              <span className="text-on-surface font-bold">
                {startPosMm} → {endPosMm ?? "—"} mm
              </span>
            </div>
            <div className="bg-surface-container-low p-2.5 rounded">
              <span className="text-outline text-[10px] block uppercase">
                Initial Spools (A1 / A2)
              </span>
              <span className="text-secondary font-bold">
                {fmt(initA1, 1, "m")} / {fmt(initA2, 1, "m")}
              </span>
            </div>
            <div className="bg-surface-container-low p-2.5 rounded">
              <span className="text-outline text-[10px] block uppercase">
                Final Spools (A1 / A2)
              </span>
              <span className="text-on-surface font-bold">
                {fmt(endA1, 1, "m")} / {fmt(endA2, 1, "m")}
              </span>
            </div>
            <div className="bg-surface-container-low p-2.5 rounded">
              <span className="text-outline text-[10px] block uppercase">
                Spool Wire Delta
              </span>
              <span className="text-tertiary font-bold">
                {fmt(spoolWireDeltaM, 2, "m")}
              </span>
            </div>
            <div className="bg-surface-container-low p-2.5 rounded">
              <span className="text-outline text-[10px] block uppercase">
                Planned Time Need
              </span>
              <span className="text-on-surface font-bold">
                {fmt(plan.planned_minutes, 0, "min")} ({fmt(plan.planned_hours, 2, "h")})
              </span>
            </div>
            <div className="bg-surface-container-low p-2.5 rounded">
              <span className="text-outline text-[10px] block uppercase">
                Planned Wire Cost
              </span>
              <span className="text-tertiary font-bold">
                {fmt(plan.planned_line_cost_m, 2, "m")} ({fmt(plan.planned_line_cost_avg_m_m2, 3, "m/m²")})
              </span>
            </div>
            <div className="bg-surface-container-low p-2.5 rounded">
              <span className="text-outline text-[10px] block uppercase">
                Spool Wire Coverage
              </span>
              <span className="text-on-surface font-bold">
                {fmt(plan.wire_coverage_pct, 1, "%")}
              </span>
            </div>
            <div className="bg-surface-container-low p-2.5 rounded">
              <span className="text-outline text-[10px] block uppercase">
                Reversal Needed
              </span>
              <span
                className={
                  plan.reversal_needed
                    ? "text-warning font-bold"
                    : "text-tertiary font-bold"
                }
              >
                {plan.reversal_needed ? "YES (2nd Pass)" : "NO"}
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
              Feed / Update Data for Operation #{opId} (Metadata, Stone Blocks &amp; Recipe Steps Form)
            </span>
            <span className="font-mono text-[11px] text-outline uppercase">
              Click to expand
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
                  Raw Marble Blocks Sawn (`operation_stones`)
                </h3>
              </div>
              <span className="font-label-sm text-[10px] uppercase text-outline bg-surface-container-high px-2 py-0.5 rounded font-mono">
                {stones.length} STONE LINES • CM SCALE
              </span>
            </div>

            <div className="overflow-x-auto mt-2">
              <table className="w-full text-left border-collapse text-body-sm">
                <thead>
                  <tr className="bg-surface-container-low text-outline font-label-sm text-[10px] uppercase tracking-wider h-8">
                    <th className="px-3 py-1">Block #</th>
                    <th className="px-3 py-1">Stone Type</th>
                    <th className="px-3 py-1">Dimensions (L × W × H cm)</th>
                    <th className="px-3 py-1 text-center">Slabs</th>
                    <th className="px-3 py-1 text-center">Factor</th>
                    <th className="px-3 py-1 text-right">Generated Area (m²)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-surface-container-high/40 font-mono text-xs">
                  {stones.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="px-3 py-6 text-center text-outline font-sans">
                        No stone lines logged (native machine logs do not create operation_stones until operator note is entered).
                      </td>
                    </tr>
                  ) : (
                    stones.map((st) => (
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
                        <td className="px-3 py-2 text-right text-secondary font-bold">
                          {fmt(st.area_m2, 2, "m²")}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>

            <div className="mt-2.5 pt-2 border-t border-outline-variant/30 flex items-center justify-between text-[11px] text-outline font-sans">
              <span>Formula: L(m) × W(m) × H(m) × 52 = Area (m²)</span>
              <span className="font-mono">Block dimensions measured in cm</span>
            </div>
          </div>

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
                  Recipe Steps: Calculated vs Machine/Recorded (`operation_steps_calc`)
                </h3>
              </div>
              <span className="font-label-sm text-[10px] text-tertiary bg-tertiary/10 px-2 py-0.5 rounded uppercase font-mono">
                Σ Calc Line: {fmt(sumCalcLine, 2, "m")} • Σ Calc Time:{" "}
                {fmt(sumCalcTime, 1, "min")}
              </span>
            </div>

            <div className="overflow-x-auto mt-2">
              <table className="w-full text-left border-collapse text-body-sm">
                <thead>
                  <tr className="bg-surface-container-low text-outline font-label-sm text-[10px] uppercase tracking-wider h-8">
                    <th className="px-2 py-1">Step</th>
                    <th className="px-2 py-1">Feed Pos</th>
                    <th className="px-2 py-1">Feed Vel</th>
                    <th className="px-2 py-1">Line m/s</th>
                    <th className="px-2 py-1">For / Back (m)</th>
                    <th className="px-2 py-1 text-right">Calc Time</th>
                    <th className="px-2 py-1 text-right">Calc AvgLine</th>
                    <th className="px-2 py-1 text-right">Calc CostLine</th>
                    <th className="px-2 py-1 text-right">Machine/Rec Line</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-surface-container-high/40 font-mono text-[11px]">
                  {steps.length === 0 ? (
                    <tr>
                      <td colSpan={9} className="px-3 py-6 text-center text-outline font-sans">
                        No recipe steps uploaded for this operation yet.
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
                        <td className="px-2 py-1.5 text-right text-on-surface">
                          {fmt(s.cost_time_min, 2, "m")}
                        </td>
                        <td className="px-2 py-1.5 text-right text-outline">
                          {fmt(s.avg_line_m, 2)}
                        </td>
                        <td className="px-2 py-1.5 text-right text-tertiary font-semibold">
                          {fmt(s.cost_line_m, 2, "m")}
                        </td>
                        <td className="px-2 py-1.5 text-right text-secondary">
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
          {/* Telemetry Stream Card */}
          <div className="bg-surface-container rounded-xl p-space-md border border-outline-variant/60 space-y-space-sm">
            <div className="flex items-center justify-between pb-2 border-b border-outline-variant/40">
              <div>
                <span className="font-label-sm text-[10px] uppercase text-outline">
                  TELEMETRY STREAM (60s MEAN BUCKETS)
                </span>
                <h3 className="font-headline-sm text-headline-sm text-on-surface font-semibold">
                  Interactive Telemetry &amp; Zoom (`public.telemetry`)
                </h3>
              </div>
              <span className="px-2 py-0.5 rounded bg-surface-container-high text-secondary font-mono text-[10px]">
                {telemetryBuckets.length} BUCKETS
              </span>
            </div>

            <TelemetryZoomChart buckets={telemetryBuckets} />
          </div>

          {/* Data Checks Card with Confirm / Fix / Ignore Actions */}
          <div className="bg-surface-container rounded-xl p-space-md border border-outline-variant/60">
            <div className="flex items-center justify-between pb-2 border-b border-outline-variant/40">
              <div className="flex items-center gap-2">
                <span className="material-symbols-outlined text-amber-400 text-[18px]">
                  rule
                </span>
                <h3 className="font-headline-sm text-headline-sm text-on-surface font-semibold">
                  Data Quality Checks (`data_checks`)
                </h3>
              </div>
              <span className="font-label-sm text-[10px] text-secondary bg-secondary/10 px-2 py-0.5 rounded font-mono">
                {checks.length} CHECKS
              </span>
            </div>

            <div className="space-y-2.5 mt-3">
              {checks.length === 0 ? (
                <div className="py-6 text-center text-outline text-body-sm">
                  0 validation issues raised for Operation #{opId}.
                </div>
              ) : (
                checks.map((chk) => (
                  <div
                    key={chk.id}
                    className="bg-surface-container-low p-3 rounded border-l-2 border-l-secondary text-body-sm space-y-1.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-label-sm text-[11px] font-bold text-secondary font-mono">
                        [{chk.severity.toUpperCase()}] {chk.field}
                      </span>
                      <span className="px-1.5 py-0.5 rounded bg-surface-container-highest text-on-surface font-mono text-[10px]">
                        {chk.status}
                      </span>
                    </div>
                    <p className="text-[12px] text-on-surface-variant">
                      {chk.message}
                    </p>
                    {chk.value && (
                      <div className="font-mono text-[11px] text-outline">
                        Logged value: <code className="text-on-surface">{chk.value}</code>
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
                                {st}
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
