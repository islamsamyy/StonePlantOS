import Link from "next/link";
import { createUserServerClient } from "@/lib/supabase/server";
import {
  fmt,
  fmtInt,
  fmtDate,
  type OperationKpiRow,
  type PlanVsActualRow,
  type OperationStepCalcRow,
} from "@/lib/kpi";
import { PageHeroBanner } from "../components/PageHeroBanner";
import LiveJobsRealtimeBar from "./LiveJobsRealtimeBar";
import { parseGlobalFilters, type GlobalFilterParams } from "@/lib/filters";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Live Saw Operations & Real-Time Jobs | WireCut OS",
  description:
    "Real-time gang execution, live telemetry streams, active step tracking, and alert triggers",
};

export default async function LiveJobsPage({
  searchParams,
}: {
  searchParams: Promise<GlobalFilterParams>;
}) {
  const [rawParams, supabase] = await Promise.all([
    searchParams,
    createUserServerClient(),
  ]);
  const filters = parseGlobalFilters(rawParams);

  let runningQuery = supabase
    .from("operation_kpis")
    .select("*")
    .eq("status", "running")
    .order("operation_id", { ascending: false });
  if (filters.machine !== "all") {
    runningQuery = runningQuery.eq("machine_code", filters.machine);
  }

  const [runningRes, pvaRes, checksRes, latestCompletedRes] = await Promise.all([
    runningQuery,
    supabase.from("plan_vs_actual").select("*"),
    supabase
      .from("data_checks")
      .select("*")
      .eq("status", "Open")
      .order("created_at", { ascending: false })
      .limit(50),
    supabase
      .from("operation_kpis")
      .select("*")
      .eq("status", "completed")
      .order("operation_id", { ascending: false })
      .limit(6),
  ]);

  const runningJobs = (runningRes.data ?? []) as OperationKpiRow[];
  const pvaList = (pvaRes.data ?? []) as PlanVsActualRow[];
  const pvaByOp = new Map<number, PlanVsActualRow>();
  for (const p of pvaList) {
    if (p.operation_id !== null) pvaByOp.set(p.operation_id, p);
  }

  const runningIds = runningJobs
    .map((j) => j.operation_id)
    .filter((id): id is number => id !== null);

  const [telemetryRes, stepsRes] =
    runningIds.length > 0
      ? await Promise.all([
          supabase
            .from("telemetry")
            .select("operation_id, ts, channels")
            .in("operation_id", runningIds)
            .order("ts", { ascending: false })
            .limit(100),
          supabase
            .from("operation_steps_calc")
            .select("*")
            .in("operation_id", runningIds)
            .order("step_no", { ascending: true }),
        ])
      : [{ data: [] }, { data: [] }];

  const latestTelemetryByOp = new Map<number, Record<string, number>>();
  for (const t of telemetryRes.data ?? []) {
    if (!latestTelemetryByOp.has(t.operation_id)) {
      latestTelemetryByOp.set(
        t.operation_id,
        (t.channels ?? {}) as Record<string, number>
      );
    }
  }

  const stepsByOp = new Map<number, OperationStepCalcRow[]>();
  for (const s of (stepsRes.data ?? []) as OperationStepCalcRow[]) {
    if (s.operation_id === null) continue;
    const arr = stepsByOp.get(s.operation_id) ?? [];
    arr.push(s);
    stepsByOp.set(s.operation_id, arr);
  }

  const openChecksByOp = new Map<number, number>();
  for (const c of checksRes.data ?? []) {
    if (c.operation_id !== null) {
      openChecksByOp.set(
        c.operation_id,
        (openChecksByOp.get(c.operation_id) ?? 0) + 1
      );
    }
  }

  const latestCompleted = (latestCompletedRes.data ?? []) as OperationKpiRow[];

  return (
    <div className="p-space-lg space-y-space-lg max-w-[1720px] mx-auto w-full">
      {/* Ribbon Header */}
      <PageHeroBanner
        icon="timelapse"
        sectionTag="PRODUCTION"
        title="Live Saw Operations & Running Jobs"
        badge={
          <span className="px-2 py-0.5 rounded-full bg-tertiary/15 text-tertiary font-label-sm text-[10px] tracking-wider uppercase font-bold flex items-center gap-1.5">
            <span className="w-1.5 h-1.5 rounded-full bg-tertiary animate-pulse" />
            {runningJobs.length} ACTIVE CUT{runningJobs.length === 1 ? "" : "S"} IN PROGRESS
          </span>
        }
        description="Real-time multi-wire diamond saw feed positions, downfeed telemetry, recipe step execution, and live cut supervision."
        actions={
          <>
            <Link
              href="/dashboard/upload"
              className="px-space-sm py-1.5 rounded-lg bg-surface-container hover:bg-surface-container-high font-mono text-[11px] text-on-surface-variant flex items-center gap-1.5 border border-outline-variant/60 transition-colors"
            >
              <span className="material-symbols-outlined text-secondary text-[16px]">
                upload_file
              </span>
              <span>Upload Native Log.CSV</span>
            </Link>
            <Link
              href="/dashboard/operations"
              className="px-space-sm py-1.5 rounded-lg bg-secondary text-on-secondary font-label-sm text-label-sm uppercase font-semibold flex items-center gap-1.5 hover:bg-secondary-fixed transition-colors"
            >
              <span className="material-symbols-outlined text-[16px]">view_timeline</span>
              Operations History
            </Link>
          </>
        }
      />

      {/* Live Realtime & Auto-Refresh Stream Bar */}
      <LiveJobsRealtimeBar />

      {/* Active Jobs Grid */}
      {runningJobs.length === 0 ? (
        <div className="bg-surface-container rounded-xl p-8 border border-outline-variant/60 text-center space-y-2">
          <span className="material-symbols-outlined text-outline text-[32px]">
            hourglass_empty
          </span>
          <div className="font-headline-sm text-on-surface font-semibold">
            No Running Operations Currently Active
          </div>
          <p className="text-body-sm text-outline max-w-md mx-auto">
            Upload a native machine <code className="font-mono">log.CSV</code> without an end time to monitor a live multi-wire cut in real time.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 xl:grid-cols-2 gap-space-md">
          {runningJobs.map((job) => {
            const opId = job.operation_id ?? 0;
            const pva = pvaByOp.get(opId);
            const ch = latestTelemetryByOp.get(opId) ?? {};
            const steps = (stepsByOp.get(opId) ?? []).filter(
              (s) => (s.feed_pos_mm ?? 0) > 0 || (s.feed_vel_mm_min ?? 0) > 0
            );
            const anomalyCount = openChecksByOp.get(opId) ?? 0;

            const plannedMin = pva?.planned_minutes ?? null;
            const currentPosMm =
              ch["Feed Cutting Position"] ?? ch["Current_Position"] ?? null;
            const stepMaxFeedPos =
              steps.length > 0
                ? steps[steps.length - 1]?.feed_pos_mm ?? null
                : null;
            const targetHeightMm = pva?.marble_height_mm ?? stepMaxFeedPos;

            const progressPct =
              pva?.time_pct ??
              (currentPosMm !== null && targetHeightMm && targetHeightMm > 0
                ? (currentPosMm / targetHeightMm) * 100
                : 5);

            const activeStep =
              steps.find(
                (s) =>
                  currentPosMm !== null && (s.feed_pos_mm ?? 0) >= currentPosMm
              ) ?? steps[0];

            return (
              <div
                key={opId}
                className="bg-surface-container rounded-xl p-space-md border border-outline-variant/60 flex flex-col justify-between space-y-space-md hover:bg-surface-container-high transition-colors"
              >
                {/* Header */}
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-headline-sm text-headline-sm text-secondary font-mono font-bold">
                          OP #{opId}
                        </span>
                        <span className="px-2 py-0.5 rounded font-label-sm text-[10px] uppercase font-bold flex items-center gap-1 text-tertiary bg-tertiary/10">
                          <span className="w-1.5 h-1.5 rounded-full bg-current animate-pulse" />
                          RUNNING
                        </span>
                        {anomalyCount > 0 && (
                          <span className="px-2 py-0.5 rounded font-label-sm text-[10px] uppercase font-bold text-warning bg-warning/15 border border-warning/30">
                            {anomalyCount} OPEN CHECK{anomalyCount === 1 ? "" : "S"}
                          </span>
                        )}
                      </div>
                      <div className="font-body-sm text-on-surface-variant mt-0.5 font-mono text-[12px]">
                        Cut Start {pva?.cutting_start_time ?? "—"} • Started{" "}
                        {fmtDate(job.started_at)}
                      </div>
                    </div>
                    <div className="text-right font-mono text-primary font-bold text-body-sm">
                      {fmtInt(plannedMin, "min planned")}
                    </div>
                  </div>

                  {/* Progress Bar */}
                  <div className="mt-3 space-y-1">
                    <div className="flex justify-between font-mono text-[11px] text-outline">
                      <span>
                        Z-POSITION: {fmt(currentPosMm, 2, "mm")} /{" "}
                        {fmtInt(targetHeightMm, "mm")}
                      </span>
                      <span className="text-secondary font-bold">
                        {pva?.planned_area_m2 != null
                          ? `PLANNED AREA: ${fmt(pva.planned_area_m2, 2, "m²")}`
                          : `PLANNED WIRE: ${fmt(pva?.planned_line_cost_m, 1, "m")}`}
                      </span>
                    </div>
                    <div className="w-full bg-surface-container-lowest h-2 rounded-full overflow-hidden">
                      <div
                        className="bg-secondary h-full rounded-full transition-all duration-500 relative"
                        style={{
                          width: `${Math.min(100, Math.max(2, progressPct))}%`,
                        }}
                      >
                        <div className="absolute right-0 top-0 bottom-0 w-2 bg-white/40 animate-pulse" />
                      </div>
                    </div>
                  </div>

                  {/* Block Details */}
                  <div className="mt-3 bg-surface-container-low rounded p-2.5 flex items-center justify-between text-body-sm flex-wrap gap-2">
                    <div className="flex items-center gap-2 min-w-0 font-mono text-[12px]">
                      <span className="material-symbols-outlined text-outline text-[16px]">
                        view_in_ar
                      </span>
                      <span className="font-bold text-on-surface">
                        {pva?.marble_length_mm != null
                          ? `${fmtInt(pva.marble_length_mm)}×${fmtInt(pva.marble_width_mm)}×${fmtInt(targetHeightMm)} mm`
                          : `Cut Window: 0 → ${fmtInt(targetHeightMm, "mm")}`}
                      </span>
                      <span className="text-outline truncate">
                        ({job.stone_names || "Stone Unassigned in Native Log"})
                      </span>
                    </div>
                    <div className="flex items-center gap-2 shrink-0 font-mono text-[11px]">
                      <span className="px-1.5 py-0.5 rounded bg-surface-container-highest text-secondary font-bold">
                        Spools: {fmt(pva?.line_length_a1_m, 0, "m")} /{" "}
                        {fmt(pva?.line_length_a2_m, 0, "m")}
                      </span>
                      <span className="text-tertiary font-bold">
                        {activeStep
                          ? `Step ${activeStep.step_no} of ${steps.length}`
                          : `${steps.length} Recipe Steps`}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Live Telemetry Matrix */}
                <div>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 text-center bg-surface-container-lowest p-2.5 rounded font-mono text-[11px]">
                    <div className="flex flex-col">
                      <span className="text-[10px] text-outline uppercase">
                        Downfeed Speed
                      </span>
                      <span className="text-secondary font-bold mt-0.5">
                        {fmt(
                          ch["Down_Feed_Speed"] ?? activeStep?.feed_vel_mm_min,
                          2,
                          "mm/min"
                        )}
                      </span>
                    </div>
                    <div className="flex flex-col">
                      <span className="text-[10px] text-outline uppercase">
                        Tension A1 / A2
                      </span>
                      <span className="text-on-surface font-bold mt-0.5">
                        {fmt(ch["Tension_Display_A1"], 1)} /{" "}
                        {fmt(ch["Tension_Display_A2"], 1)} N
                      </span>
                    </div>
                    <div className="flex flex-col">
                      <span className="text-[10px] text-outline uppercase">
                        Main1 Torque
                      </span>
                      <span className="text-tertiary font-bold mt-0.5">
                        {fmt(ch["Main1_Actual_Torque"], 2, " N·m")}
                      </span>
                    </div>
                    <div className="flex flex-col">
                      <span className="text-[10px] text-outline uppercase">
                        Max Bearing Temp
                      </span>
                      <span className="text-on-surface font-bold mt-0.5">
                        {fmt(ch["Max_Bearing_Temp"], 1, "°C")}
                      </span>
                    </div>
                  </div>

                  {/* Actions */}
                  <div className="mt-3 flex items-center justify-between pt-2 border-t border-outline-variant/40">
                    <div className="font-mono text-[11px] text-outline truncate">
                      Wire:{" "}
                      <strong className="text-on-surface">
                        {job.wire_serial ?? "—"}
                      </strong>{" "}
                      • Spools A1/A2:{" "}
                      <span className="text-on-surface">
                        {fmt(pva?.line_length_a1_m, 0)}m /{" "}
                        {fmt(pva?.line_length_a2_m, 0)}m
                      </span>
                    </div>
                    <Link
                      href={`/dashboard/operations/${opId}`}
                      className="px-2.5 py-1 rounded bg-surface-container-high hover:bg-surface-container-highest text-secondary font-label-sm text-[11px] uppercase font-semibold flex items-center gap-1 transition-colors"
                    >
                      <span className="material-symbols-outlined text-[14px]">
                        tune
                      </span>
                      Deep Diagnostics
                    </Link>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Most Recent Completed Operations */}
      <div className="bg-surface-container rounded-xl p-space-md border border-outline-variant/60 space-y-space-md">
        <div className="flex items-center justify-between">
          <h2 className="font-headline-sm text-headline-sm text-on-surface font-semibold">
            Recently Completed Operations (operation_kpis)
          </h2>
          <Link
            href="/dashboard/operations"
            className="font-mono text-[11px] text-secondary hover:underline"
          >
            View All Operations →
          </Link>
        </div>

        <div className="overflow-x-auto rounded-lg bg-surface-container-lowest">
          <table className="w-full text-left border-collapse text-body-sm">
            <thead>
              <tr className="bg-surface-container-low text-outline font-label-sm text-[11px] uppercase tracking-wider h-9">
                <th className="px-4 py-2">Op #</th>
                <th className="px-4 py-2">Start → End</th>
                <th className="px-4 py-2">Stone Variety</th>
                <th className="px-4 py-2">Wire Serial</th>
                <th className="px-4 py-2 text-right">Duration</th>
                <th className="px-4 py-2 text-right">Area Sawn</th>
                <th className="px-4 py-2 text-right">Rate (m²/h)</th>
                <th className="px-4 py-2 text-right">Wire Wear (m/m²)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-surface-container-high/40 font-mono text-[12px]">
              {latestCompleted.map((op) => (
                <tr
                  key={op.operation_id}
                  className="hover:bg-surface-container-high/40 transition-colors"
                >
                  <td className="px-4 py-2.5 text-secondary font-bold">
                    <Link
                      href={`/dashboard/operations/${op.operation_id}`}
                      className="hover:underline"
                    >
                      OP #{op.operation_id}
                    </Link>
                  </td>
                  <td className="px-4 py-2.5 text-outline text-[11px]">
                    {fmtDate(op.started_at)} → {fmtDate(op.ended_at)}
                  </td>
                  <td className="px-4 py-2.5 text-on-surface font-sans font-medium">
                    {op.stone_names || "—"}
                  </td>
                  <td className="px-4 py-2.5 text-on-surface-variant">
                    {op.wire_serial || "—"}
                  </td>
                  <td className="px-4 py-2.5 text-right text-on-surface">
                    {fmt(op.hours, 2, "h")}
                  </td>
                  <td className="px-4 py-2.5 text-right text-secondary font-bold">
                    {fmt(op.area_m2, 2, "m²")}
                  </td>
                  <td className="px-4 py-2.5 text-right text-tertiary font-bold">
                    {fmt(op.rate_m2_h, 2)}
                  </td>
                  <td className="px-4 py-2.5 text-right text-on-surface">
                    {fmt(op.line_per_m2, 2)}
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
