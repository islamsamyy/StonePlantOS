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
import { getDashboardLocale } from "@/lib/i18n/server";
import { createL, translateStatus } from "@/lib/i18n";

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
  const [rawParams, supabase, locale] = await Promise.all([
    searchParams,
    createUserServerClient(),
    getDashboardLocale(),
  ]);
  const l = createL(locale);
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

  const [telemetryRes, stepsRes, wireGuardRes] =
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
          supabase
            .from("wire_guard_live_state")
            .select("operation_id, last_risk_score, last_risk_level, last_signals_json")
            .in("operation_id", runningIds),
        ])
      : [{ data: [] }, { data: [] }, { data: [] }];

  const wireGuardByOp = new Map(
    (wireGuardRes.data ?? []).map((w) => [w.operation_id, w])
  );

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
        sectionTag={l("PRODUCTION", "الإنتاج")}
        title={l("Live Saw Operations & Running Jobs", "الوظائف الحية وعمليات النشر الجارية")}
        badge={
          <span className="px-2 py-0.5 rounded-full bg-tertiary/15 text-tertiary font-label-sm text-[10px] tracking-wider uppercase font-bold flex items-center gap-1.5">
            <span className="w-1.5 h-1.5 rounded-full bg-tertiary animate-pulse" />
            {l(
              `${runningJobs.length} ACTIVE CUT${runningJobs.length === 1 ? "" : "S"} IN PROGRESS`,
              `${runningJobs.length} عملية نشر نشطة حالياً`
            )}
          </span>
        }
        description={l(
          "Real-time multi-wire diamond saw feed positions, downfeed telemetry, recipe step execution, and live cut supervision.",
          "متابعة حية لموضع التغذية وقياسات النزول وتنفيذ خطوات الوصفة والإشراف المباشر على مناشير السلك الماسي."
        )}
        actions={
          <>
            <Link
              href="/dashboard/upload"
              className="px-space-sm py-1.5 rounded-lg bg-surface-container hover:bg-surface-container-high font-mono text-[11px] text-on-surface-variant flex items-center gap-1.5 border border-outline-variant/60 transition-colors"
            >
              <span className="material-symbols-outlined text-secondary text-[16px]">
                upload_file
              </span>
              <span>{l("Upload Native Log.CSV", "رفع سجل الماكينة Log.CSV")}</span>
            </Link>
            <Link
              href="/dashboard/operations"
              className="px-space-sm py-1.5 rounded-lg bg-secondary text-on-secondary font-label-sm text-label-sm uppercase font-semibold flex items-center gap-1.5 hover:bg-secondary-fixed transition-colors"
            >
              <span className="material-symbols-outlined text-[16px]">view_timeline</span>
              {l("Operations History", "سجل العمليات")}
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
            {l("No Running Operations Currently Active", "لا توجد عمليات نشر جارية حالياً")}
          </div>
          <p className="text-body-sm text-outline max-w-md mx-auto">
            {l(
              "Upload a native machine log.CSV without an end time to monitor a live multi-wire cut in real time.",
              "ارفع ملف سجل الماكينة الأصلي (log.CSV) بدون وقت انتهاء لمتابعة عملية النشر الحية مباشرة."
            )}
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
            const wgState = wireGuardByOp.get(opId);
            const wgLevel = wgState?.last_risk_level ?? "safe";
            const wgScore = Number(wgState?.last_risk_score ?? 0);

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
                        <span className="font-headline-sm text-headline-sm text-secondary font-mono font-bold" dir="ltr">
                          OP #{opId}
                        </span>
                        <span className="px-2 py-0.5 rounded font-label-sm text-[10px] uppercase font-bold flex items-center gap-1 text-tertiary bg-tertiary/10">
                          <span className="w-1.5 h-1.5 rounded-full bg-current animate-pulse" />
                          {translateStatus("running", locale)}
                        </span>
                        {anomalyCount > 0 && (
                          <span className="px-2 py-0.5 rounded font-label-sm text-[10px] uppercase font-bold text-warning bg-warning/15 border border-warning/30">
                            {l(
                              `${anomalyCount} OPEN CHECK${anomalyCount === 1 ? "" : "S"}`,
                              `${anomalyCount} فحص مفتوح`
                            )}
                          </span>
                        )}
                        <Link
                          href="/dashboard/wire-guard"
                          className={`px-2 py-0.5 rounded font-mono text-[10px] uppercase font-bold border inline-flex items-center gap-1 ${
                            wgLevel === "critical"
                              ? "text-error bg-error/15 border-error/45 animate-pulse"
                              : wgLevel === "warning"
                                ? "text-warning bg-warning/15 border-warning/40"
                                : wgLevel === "watch"
                                  ? "text-secondary bg-secondary/15 border-secondary/35"
                                  : "text-tertiary bg-tertiary/10 border-tertiary/30"
                          }`}
                        >
                          <span className="material-symbols-outlined text-[12px]">
                            gpp_maybe
                          </span>
                          {l(
                            `WIRE GUARD: ${wgLevel.toUpperCase()} (${Math.round(wgScore)})`,
                            `حماية السلك: ${Math.round(wgScore)}%`
                          )}
                        </Link>
                      </div>
                      <div className="font-body-sm text-on-surface-variant mt-0.5 font-mono text-[12px]">
                        {l("Cut Start", "بدء النشر")} {pva?.cutting_start_time ?? "—"} • {l("Started", "البداية")}{" "}
                        <span dir="ltr">{fmtDate(job.started_at)}</span>
                      </div>
                    </div>
                    <div className="text-end font-mono text-primary font-bold text-body-sm">
                      {fmtInt(plannedMin, l("min planned", "دقيقة مخططة"))}
                    </div>
                  </div>

                  {/* Progress Bar */}
                  <div className="mt-3 space-y-1">
                    <div className="flex justify-between font-mono text-[11px] text-outline">
                      <span>
                        {l("Z-POSITION:", "عمق النشر Z:")}{" "}
                        <span dir="ltr">{fmt(currentPosMm, 2, "mm")} / {fmtInt(targetHeightMm, "mm")}</span>
                      </span>
                      <span className="text-secondary font-bold">
                        {pva?.planned_area_m2 != null
                          ? `${l("PLANNED AREA:", "المساحة المخططة:")} ${fmt(pva.planned_area_m2, 2, "m²")}`
                          : `${l("PLANNED WIRE:", "السلك المخطط:")} ${fmt(pva?.planned_line_cost_m, 1, "m")}`}
                      </span>
                    </div>
                    <div className="w-full bg-surface-container-lowest h-2 rounded-full overflow-hidden">
                      <div
                        className="bg-secondary h-full rounded-full transition-all duration-500 relative"
                        style={{
                          width: `${Math.min(100, Math.max(2, progressPct))}%`,
                        }}
                      >
                        <div className="absolute end-0 top-0 bottom-0 w-2 bg-white/40 animate-pulse" />
                      </div>
                    </div>
                  </div>

                  {/* Block Details */}
                  <div className="mt-3 bg-surface-container-low rounded p-2.5 flex items-center justify-between text-body-sm flex-wrap gap-2">
                    <div className="flex items-center gap-2 min-w-0 font-mono text-[12px]">
                      <span className="material-symbols-outlined text-outline text-[16px]">
                        view_in_ar
                      </span>
                      <span className="font-bold text-on-surface" dir="ltr">
                        {pva?.marble_length_mm != null
                          ? `${fmtInt(pva.marble_length_mm)}×${fmtInt(pva.marble_width_mm)}×${fmtInt(targetHeightMm)} mm`
                          : `${l("Cut Window:", "نطاق النشر:")} 0 → ${fmtInt(targetHeightMm, "mm")}`}
                      </span>
                      <span className="text-outline truncate font-sans">
                        ({job.stone_names || l("Stone Unassigned in Native Log", "الحجر غير محدد في سجل الماكينة")})
                      </span>
                    </div>
                    <div className="flex items-center gap-2 shrink-0 font-mono text-[11px]">
                      <span className="px-1.5 py-0.5 rounded bg-surface-container-highest text-secondary font-bold">
                        {l("Spools:", "البكرات:")} {fmt(pva?.line_length_a1_m, 0, "m")} /{" "}
                        {fmt(pva?.line_length_a2_m, 0, "m")}
                      </span>
                      <span className="text-tertiary font-bold">
                        {activeStep
                          ? l(`Step ${activeStep.step_no} of ${steps.length}`, `الخطوة ${activeStep.step_no} من ${steps.length}`)
                          : l(`${steps.length} Recipe Steps`, `${steps.length} خطوة وصفة`)}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Live Telemetry Matrix */}
                <div>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 text-center bg-surface-container-lowest p-2.5 rounded font-mono text-[11px]">
                    <div className="flex flex-col">
                      <span className="text-[10px] font-sans text-outline uppercase">
                        {l("Downfeed Speed", "سرعة النزول")}
                      </span>
                      <span className="text-secondary font-bold mt-0.5" dir="ltr">
                        {fmt(
                          ch["Down_Feed_Speed"] ?? activeStep?.feed_vel_mm_min,
                          2,
                          "mm/min"
                        )}
                      </span>
                    </div>
                    <div className="flex flex-col">
                      <span className="text-[10px] font-sans text-outline uppercase">
                        {l("Tension A1 / A2", "شد السلك A1 / A2")}
                      </span>
                      <span className="text-on-surface font-bold mt-0.5" dir="ltr">
                        {fmt(ch["Tension_Display_A1"], 1)} /{" "}
                        {fmt(ch["Tension_Display_A2"], 1)} N
                      </span>
                    </div>
                    <div className="flex flex-col">
                      <span className="text-[10px] font-sans text-outline uppercase">
                        {l("Main1 Torque", "عزم المحرك Main1")}
                      </span>
                      <span className="text-tertiary font-bold mt-0.5" dir="ltr">
                        {fmt(ch["Main1_Actual_Torque"], 2, " N·m")}
                      </span>
                    </div>
                    <div className="flex flex-col">
                      <span className="text-[10px] font-sans text-outline uppercase">
                        {l("Max Bearing Temp", "أعلى حرارة رولمان")}
                      </span>
                      <span className="text-on-surface font-bold mt-0.5" dir="ltr">
                        {fmt(ch["Max_Bearing_Temp"], 1, "°C")}
                      </span>
                    </div>
                  </div>

                  {/* Actions */}
                  <div className="mt-3 flex items-center justify-between pt-2 border-t border-outline-variant/40">
                    <div className="font-mono text-[11px] text-outline truncate">
                      {l("Wire:", "السلك:")}{" "}
                      <strong className="text-on-surface" dir="ltr">
                        {job.wire_serial ?? "—"}
                      </strong>{" "}
                      • {l("Spools A1/A2:", "بكرات A1/A2:")}{" "}
                      <span className="text-on-surface" dir="ltr">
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
                      {l("Deep Diagnostics", "تشخيص تفصيلي")}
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
            {l("Recently Completed Operations", "أحدث العمليات المكتملة")}
          </h2>
          <Link
            href="/dashboard/operations"
            className="font-mono text-[11px] text-secondary hover:underline"
          >
            {l("View All Operations →", "عرض جميع العمليات ←")}
          </Link>
        </div>

        <div className="overflow-x-auto rounded-lg bg-surface-container-lowest">
          <table className="w-full text-start border-collapse text-body-sm">
            <thead>
              <tr className="bg-surface-container-low text-outline font-label-sm text-[11px] uppercase tracking-wider h-9">
                <th className="px-4 py-2 text-start">{l("Op #", "العملية #")}</th>
                <th className="px-4 py-2 text-start">{l("Start → End", "البداية ← النهاية")}</th>
                <th className="px-4 py-2 text-start">{l("Stone Variety", "نوع الحجر")}</th>
                <th className="px-4 py-2 text-start">{l("Wire Serial", "رقم السلك")}</th>
                <th className="px-4 py-2 text-end">{l("Duration", "المدة")}</th>
                <th className="px-4 py-2 text-end">{l("Area Sawn", "المساحة")}</th>
                <th className="px-4 py-2 text-end">{l("Rate (m²/h)", "المعدل (m²/h)")}</th>
                <th className="px-4 py-2 text-end">{l("Wire Wear (m/m²)", "استهلاك السلك (m/m²)")}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-surface-container-high/40 font-mono text-[12px]">
              {latestCompleted.map((op) => (
                <tr
                  key={op.operation_id}
                  className="hover:bg-surface-container-high/40 transition-colors"
                >
                  <td className="px-4 py-2.5 text-secondary font-bold text-start">
                    <Link
                      href={`/dashboard/operations/${op.operation_id}`}
                      className="hover:underline"
                    >
                      OP #{op.operation_id}
                    </Link>
                  </td>
                  <td className="px-4 py-2.5 text-outline text-[11px] text-start">
                    <span dir="ltr">
                      {fmtDate(op.started_at)} → {fmtDate(op.ended_at)}
                    </span>
                  </td>
                  <td className="px-4 py-2.5 text-on-surface font-sans font-medium text-start">
                    {op.stone_names || "—"}
                  </td>
                  <td className="px-4 py-2.5 text-on-surface-variant text-start">
                    <span dir="ltr">{op.wire_serial || "—"}</span>
                  </td>
                  <td className="px-4 py-2.5 text-end text-on-surface">
                    {fmt(op.hours, 2, "h")}
                  </td>
                  <td className="px-4 py-2.5 text-end text-secondary font-bold">
                    {fmt(op.area_m2, 2, "m²")}
                  </td>
                  <td className="px-4 py-2.5 text-end text-tertiary font-bold">
                    {fmt(op.rate_m2_h, 2)}
                  </td>
                  <td className="px-4 py-2.5 text-end text-on-surface">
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
