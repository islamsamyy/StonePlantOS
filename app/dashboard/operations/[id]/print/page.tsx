import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { createUserServerClient } from "@/lib/supabase/server";
import { fmt, fmtDate, fmtInt } from "@/lib/kpi";
import { getPlatformConfig } from "@/lib/platform-config-server";
import { computeMotorPeaks } from "@/lib/advanced-kpis";
import {
  analyzeTelemetryStops,
  comparePlannedVsActualRecipe,
  extractFinalSpoolsAtRecipeSpeed,
} from "@/lib/machine-log";
import {
  mergeOperationStops,
  type PersistedOperationStop,
} from "@/lib/operation-stops";
import PrintToolbar from "@/app/components/PrintToolbar";
import { getDashboardLocale } from "@/lib/i18n/server";
import { createL, translateDowntimeCategory, translateStatus } from "@/lib/i18n";

export const dynamic = "force-dynamic";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ id: string }>;
}): Promise<Metadata> {
  const { id } = await params;
  const config = await getPlatformConfig();
  return {
    title: `Operation #${id} | ${config.company_name}`,
  };
}

const DEFAULT_WIRE_DIAMETER_MM = 0.55;

export default async function OperationPrintPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const opId = Number(id);
  if (!Number.isFinite(opId) || opId <= 0) notFound();

  const [supabase, config, locale] = await Promise.all([
    createUserServerClient(),
    getPlatformConfig(),
    getDashboardLocale(),
  ]);
  const l = createL(locale);

  const [kpiRes, detailsRes, stonesRes, stepsRes, stopsRes, shiftsRes, telemRes, opMetaRes] =
    await Promise.all([
      supabase
        .from("operation_kpis")
        .select("*")
        .eq("operation_id", opId)
        .maybeSingle(),
      supabase
        .from("operation_details")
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
        .from("operation_stops")
        .select("*")
        .eq("operation_id", opId)
        .order("stop_no", { ascending: true }),
      supabase
        .from("operation_operator_shifts")
        .select("*")
        .eq("operation_id", opId)
        .order("started_at", { ascending: true }),
      supabase
        .from("telemetry")
        .select("ts, channels")
        .eq("operation_id", opId)
        .order("ts", { ascending: true }),
      supabase
        .from("operations")
        .select("abort_reason")
        .eq("id", opId)
        .maybeSingle(),
    ]);

  const kpi = kpiRes.data;
  if (!kpi) notFound();

  const details = detailsRes.data;
  const stones = stonesRes.data ?? [];
  const steps = stepsRes.data ?? [];
  const shifts = shiftsRes.data ?? [];
  const meta = config.company_meta;
  const abortReason = opMetaRes.data?.abort_reason ?? null;

  const telemetryBuckets = (telemRes.data ?? []).map((t) => ({
    ts: t.ts,
    channels: (t.channels ?? {}) as Record<string, number>,
  }));

  // Motor Peak Temperatures (°C) & Torques (N·m)
  const motorPeaks = computeMotorPeaks(
    [{ operation_id: opId }],
    new Map([[opId, telemetryBuckets]])
  );
  const hasMotorPeaks = motorPeaks.some(
    (m) => m.maxTempC !== null || m.maxTorquePct !== null
  );

  // Planned vs Actual Recipe Execution
  const recipeComparison = comparePlannedVsActualRecipe(steps, telemetryBuckets);
  const hasActualRecipe =
    telemetryBuckets.length > 0 && recipeComparison.steps.length > 0;
  const matchedStepsCount = recipeComparison.steps.filter(
    (s) => s.status === "matched"
  ).length;
  const activeRecipeStepsCount = recipeComparison.steps.filter(
    (s) => s.status === "matched" || s.status === "deviated"
  ).length;

  // Merged In-Operation Stops (DB saved reasons + telemetry detected stops)
  const stopAnalysis = analyzeTelemetryStops(telemetryBuckets);
  const dbStops: PersistedOperationStop[] = (stopsRes.data ?? []).map((s) => ({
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

  // Spool & Wire Diameter (defaults to 0.55 mm unless a different diameter is recorded)
  const finalSpoolSnap = extractFinalSpoolsAtRecipeSpeed(telemetryBuckets, steps);
  const effectiveWireDiameterMm =
    details?.wire_diameter_mm && details.wire_diameter_mm > 0
      ? details.wire_diameter_mm
      : DEFAULT_WIRE_DIAMETER_MM;
  const a1Start = details?.a1_length_m ?? kpi.a1_length_m ?? null;
  const a1End = details?.a1_length_end_m ?? finalSpoolSnap.a1_end_m ?? null;
  const a2Start = details?.a2_length_m ?? kpi.a2_length_m ?? null;
  const a2End = details?.a2_length_end_m ?? finalSpoolSnap.a2_end_m ?? null;

  return (
    <div className="min-h-screen bg-slate-100 text-slate-900 print:bg-white">
      <PrintToolbar
        backHref={`/dashboard/operations/${opId}`}
        backLabel={l(`Back to OP #${opId}`, `العودة إلى العملية #${opId}`)}
        documentTitle={l("Print Factory Job Sheet", "طباعة تذكرة التشغيل")}
      />

      <article className="max-w-[920px] mx-auto my-6 print:my-0 bg-white p-8 shadow-md print:shadow-none border border-slate-200 print:border-0 space-y-5">
        {/* Letterhead */}
        <header className="flex items-start justify-between gap-4 pb-4 border-b-2 border-slate-900">
          <div className="flex items-center gap-3.5">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={config.logo_url || "/stoneplant-logo.png"}
              alt={config.company_name}
              className="h-12 w-auto object-contain"
            />
            <div>
              <h1 className="text-lg font-bold text-slate-950">
                {config.company_name} — {config.plant_name}
              </h1>
              <p className="text-xs text-slate-600">
                {l("Multi-Wire Saw Single-Cut Production Ticket", "تذكرة إنتاج ونشر منشار السلك الماسي المتعدد")}
              </p>
            </div>
          </div>

          <div className="text-end font-mono">
            <div className="text-2xl font-bold text-slate-950" dir="ltr">OP #{opId}</div>
            <div className="text-xs text-slate-600">
              {l("Saw:", "المنشار:")} <strong>{kpi.machine_code}</strong> · {l("Status:", "الحالة:")}{" "}
              <strong className="uppercase">
                {translateStatus(kpi.status ?? "", locale)}
              </strong>
            </div>
            {kpi.status === "aborted" && abortReason && (
              <div className="text-[11px] text-red-700 font-sans font-semibold mt-0.5">
                {l("Reason:", "السبب:")} {abortReason}
              </div>
            )}
          </div>
        </header>

        {/* Key Metrics Grid */}
        <section className="grid grid-cols-2 sm:grid-cols-4 gap-3 font-mono text-xs">
          <div className="p-3 bg-slate-50 rounded border border-slate-200">
            <div className="text-[10px] font-sans uppercase text-slate-500">{l("Started → Ended", "البداية ← النهاية")}</div>
            <div className="font-semibold text-slate-900 mt-0.5" dir="ltr">
              {fmtDate(kpi.started_at)}
            </div>
            <div className="text-slate-600" dir="ltr">{fmtDate(kpi.ended_at)}</div>
          </div>
          <div className="p-3 bg-slate-50 rounded border border-slate-200">
            <div className="text-[10px] font-sans uppercase text-slate-500">{l("Output Yield", "الإنتاجية")}</div>
            <div className="text-base font-bold text-slate-950 mt-0.5" dir="ltr">
              {fmt(kpi.area_m2, 2, "m²")}
            </div>
            <div className="text-slate-600">
              {fmtInt(kpi.slabs)} {l("slabs", "لوح")} · <span dir="ltr">{fmt(kpi.rate_m2_h, 2, "m²/h")}</span>
            </div>
          </div>
          <div className="p-3 bg-slate-50 rounded border border-slate-200">
            <div className="text-[10px] font-sans uppercase text-slate-500">{l("Diamond Wire & Groove", "السلك الماسي والمجاري")}</div>
            <div className="font-bold text-slate-950 mt-0.5">
              <span dir="ltr">{kpi.wire_serial ?? "—"}</span>{" "}
              (
              {kpi.wire_state === "First use"
                ? l("First use", "أول استخدام")
                : kpi.wire_state === "Second use"
                ? l("Second use", "الاستخدام الثاني")
                : kpi.wire_state ?? "—"}
              )
            </div>
            <div className="text-slate-600">
              {l("Groove Set", "مجموعة مجاري")} #{kpi.groove_set ?? "—"} · <span dir="ltr">{fmt(kpi.line_per_m2, 2, "m/m²")}</span>
            </div>
          </div>
          <div className="p-3 bg-slate-50 rounded border border-slate-200">
            <div className="text-[10px] font-sans uppercase text-slate-500">{l("Power & Duration", "الطاقة والمدة")}</div>
            <div className="font-bold text-slate-950 mt-0.5" dir="ltr">
              {fmt(kpi.hours, 2, "h")} · {fmt(kpi.power_used_kwh, 1, "kWh")}
            </div>
            <div className="text-slate-600">
              {l("Meter:", "العداد:")} <span dir="ltr">{fmt(kpi.power_before, 1)} → {fmt(details?.power_after ?? kpi.next_power_before, 1)}</span>
            </div>
          </div>
        </section>

        {/* Stone Blocks Table */}
        <section>
          <h2 className="text-xs font-bold uppercase tracking-wider text-slate-700 mb-1.5">
            {l(`Cut Stone Blocks (${stones.length})`, `كتل الحجر المنشورة (${stones.length})`)}
          </h2>
          <table className="w-full text-start border-collapse text-xs font-mono border border-slate-300">
            <thead>
              <tr className="bg-slate-900 text-white text-[10px] uppercase font-sans">
                <th className="px-2.5 py-1.5 text-start">{l("Stone Variety", "نوع الحجر")}</th>
                <th className="px-2.5 py-1.5 text-start">{l("Block #", "رقم الكتلة")}</th>
                <th className="px-2.5 py-1.5 text-start">{l("Owner", "المالك")}</th>
                <th className="px-2.5 py-1.5 text-end">{l("L × W × H (mm)", "الطول × العرض × الارتفاع (mm)")}</th>
                <th className="px-2.5 py-1.5 text-end">{l("Slabs", "الألواح")}</th>
                <th className="px-2.5 py-1.5 text-end">{l("Area (m²)", "المساحة (m²)")}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {stones.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-3 py-3 text-center text-slate-500 font-sans">
                    {l("No manual stone blocks recorded (native PLC job).", "لا توجد كتل حجرية مدخلة يدوياً (عملية PLC مباشرة).")}
                  </td>
                </tr>
              ) : (
                stones.map((st) => (
                  <tr key={st.id}>
                    <td className="px-2.5 py-1.5 font-sans font-semibold text-start">{st.stone_name}</td>
                    <td className="px-2.5 py-1.5 text-start">{st.block_no ?? "—"}</td>
                    <td className="px-2.5 py-1.5 font-sans text-start">{st.block_owner ?? "—"}</td>
                    <td className="px-2.5 py-1.5 text-end">
                      <span dir="ltr">
                        {fmtInt(st.length_mm)} × {fmtInt(st.width_mm)} × {fmtInt(st.height_mm)}
                      </span>
                    </td>
                    <td className="px-2.5 py-1.5 text-end">{fmtInt(st.slabs)}</td>
                    <td className="px-2.5 py-1.5 text-end font-bold">{fmt(st.area_m2, 2)}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </section>

        {/* Mechanical Condition & Spool Snapshot */}
        <section className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs border border-slate-200 rounded p-3 bg-slate-50 font-mono">
          <div>
            <span className="text-slate-500 block text-[10px] font-sans">{l("WIRE Ø / ROLLER Ø", "قطر السلك Ø / البكرة Ø")}</span>
            <span className="font-semibold text-slate-900" dir="ltr">
              {fmt(effectiveWireDiameterMm, 2, "mm")} / {fmt(details?.roller_diameter_mm, 1, "mm")}
            </span>
          </div>
          <div>
            <span className="text-slate-500 block text-[10px] font-sans">{l("A1 START → END", "بكرة A1 البداية ← النهاية")}</span>
            <span dir="ltr">{fmt(a1Start, 0)} → {fmt(a1End, 0)} m</span>
          </div>
          <div>
            <span className="text-slate-500 block text-[10px] font-sans">{l("A2 START → END", "بكرة A2 البداية ← النهاية")}</span>
            <span dir="ltr">{fmt(a2Start, 0)} → {fmt(a2End, 0)} m</span>
          </div>
          <div>
            <span className="text-slate-500 block text-[10px] font-sans">{l("CUT STRAIGHTNESS", "استقامة النشر")}</span>
            <span className="font-sans">
              {details?.cut_straightness === "سليمة"
                ? l("Healthy / Straight", "سليمة")
                : details?.cut_straightness === "ملاحظة"
                ? l("Needs Check", "ملاحظة")
                : details?.cut_straightness ?? "—"}
            </span>
          </div>
        </section>

        {/* Motor Peak Temperatures & Torques */}
        {hasMotorPeaks && (
          <section>
            <div className="flex items-center justify-between mb-1.5">
              <h2 className="text-xs font-bold uppercase tracking-wider text-slate-700">
                {l("Motor Peak Temperatures & Torques", "أعلى درجات حرارة وعزوم المحركات")}
              </h2>
              <span className="text-[10px] font-mono text-slate-500 uppercase" dir="ltr">
                Max °C · Peak &amp; Avg |N·m|
              </span>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-6 gap-2 font-mono text-[11px]">
              {motorPeaks.map((m) => (
                <div
                  key={m.motor}
                  className="p-2 rounded border border-slate-300 bg-slate-50 space-y-0.5"
                >
                  <div className="font-sans font-bold text-slate-900 text-[11px] border-b border-slate-200 pb-0.5 mb-1" dir="ltr">
                    {m.motor}
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] font-sans text-slate-500">{l("Temp", "الحرارة")}</span>
                    <span className="font-bold text-slate-900" dir="ltr">
                      {m.maxTempC !== null ? `${fmt(m.maxTempC, 1)} °C` : "—"}
                    </span>
                  </div>
                  {m.maxTorquePct !== null && (
                    <>
                      <div className="flex items-center justify-between">
                        <span className="text-[10px] font-sans text-slate-500">{l("Peak", "الذروة")}</span>
                        <span className="font-bold text-slate-900" dir="ltr">
                          {fmt(m.maxTorquePct, 1)} N·m
                        </span>
                      </div>
                      {m.avgTorquePct !== null && (
                        <div className="flex items-center justify-between text-[10px] text-slate-600">
                          <span className="font-sans">{l("Avg", "المتوسط")}</span>
                          <span dir="ltr">{fmt(m.avgTorquePct, 1)} N·m</span>
                        </div>
                      )}
                    </>
                  )}
                </div>
              ))}
            </div>
          </section>
        )}

        {/* Operator Shift Handover Logs */}
        {shifts.length > 0 && (
          <section>
            <h2 className="text-xs font-bold uppercase tracking-wider text-slate-700 mb-1.5">
              {l(`Operator Shift Handovers (${shifts.length})`, `تسليمات ورديات المشغلين (${shifts.length})`)}
            </h2>
            <table className="w-full text-start border-collapse text-xs font-mono border border-slate-300">
              <thead>
                <tr className="bg-slate-100 text-slate-700 text-[10px] uppercase font-sans border-b border-slate-300">
                  <th className="px-2.5 py-1.5 text-start">{l("Operator", "المشغل")}</th>
                  <th className="px-2.5 py-1.5 text-start">{l("Shift", "الوردية")}</th>
                  <th className="px-2.5 py-1.5 text-start">{l("Start → End", "البداية ← النهاية")}</th>
                  <th className="px-2.5 py-1.5 text-end">{l("Hours", "الساعات")}</th>
                  <th className="px-2.5 py-1.5 text-start">{l("Handover Notes", "ملاحظات التسليم")}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {shifts.map((s) => (
                  <tr key={s.id}>
                    <td className="px-2.5 py-1.5 font-sans font-semibold text-start">{s.operator_name}</td>
                    <td className="px-2.5 py-1.5 uppercase text-start">{s.shift_code ?? "—"}</td>
                    <td className="px-2.5 py-1.5 text-start" dir="ltr">
                      {fmtDate(s.started_at)} → {fmtDate(s.ended_at)}
                    </td>
                    <td className="px-2.5 py-1.5 text-end font-bold">{fmt(s.hours_worked, 2, "h")}</td>
                    <td className="px-2.5 py-1.5 font-sans text-start">{s.handover_notes ?? "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
        )}

        {/* Planned vs. Actual Recipe Execution */}
        <section>
          <div className="flex items-center justify-between mb-1.5">
            <h2 className="text-xs font-bold uppercase tracking-wider text-slate-700">
              {hasActualRecipe
                ? l(
                    `Planned vs. Actual Recipe Execution (${recipeComparison.steps.length} Steps)`,
                    `تنفيذ وصفة النشر: المخطط مقابل الفعلي (${recipeComparison.steps.length} خطوة)`
                  )
                : l(`Cutting Recipe Steps (${steps.length})`, `خطوات وصفة النشر (${steps.length})`)}
            </h2>
            {hasActualRecipe && recipeComparison.adherence_pct !== null && (
              <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded bg-slate-100 border border-slate-300 text-slate-800">
                {l("Adherence:", "الالتزام:")} {fmt(recipeComparison.adherence_pct, 1)}% ({matchedStepsCount}/{activeRecipeStepsCount} {l("matched", "مطابق")})
              </span>
            )}
          </div>

          {hasActualRecipe ? (
            <table className="w-full text-start border-collapse text-[11px] font-mono border border-slate-300">
              <thead>
                <tr className="bg-slate-100 text-slate-700 text-[10px] uppercase font-sans border-b border-slate-300">
                  <th className="px-2 py-1 text-start">#</th>
                  <th className="px-2 py-1 text-start">{l("Planned Depth", "العمق المخطط")}</th>
                  <th className="px-2 py-1 text-start">{l("Actual Cut Pos", "العمق الفعلي")}</th>
                  <th className="px-2 py-1 text-start">{l("Plan → Actual Feed", "التغذية مخطط ← فعلي")}</th>
                  <th className="px-2 py-1 text-start">{l("Line (m/s)", "السلك (m/s)")}</th>
                  <th className="px-2 py-1 text-end">{l("Plan → Actual Time", "الزمن مخطط ← فعلي")}</th>
                  <th className="px-2 py-1 text-center">{l("Verdict", "التقييم")}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {recipeComparison.steps.map((rs) => (
                  <tr key={rs.step_no}>
                    <td className="px-2 py-1 font-bold text-start">#{rs.step_no}</td>
                    <td className="px-2 py-1 text-start" dir="ltr">
                      {rs.status === "baseline"
                        ? `${fmt(rs.planned_end_pos_mm, 0)} mm`
                        : `${fmt(rs.planned_start_pos_mm, 0)} → ${fmt(rs.planned_end_pos_mm, 0)} mm`}
                    </td>
                    <td className="px-2 py-1 text-start" dir="ltr">
                      {rs.actual_cut_start_mm !== null && rs.actual_cut_end_mm !== null
                        ? rs.status === "baseline"
                          ? `${fmt(rs.actual_cut_start_mm, 1)} mm`
                          : `${fmt(rs.actual_cut_start_mm, 1)} → ${fmt(rs.actual_cut_end_mm, 1)} mm`
                        : "—"}
                    </td>
                    <td className="px-2 py-1 text-start" dir="ltr">
                      {fmt(rs.planned_feed_vel_mm_min, 2)} →{" "}
                      <strong>{fmt(rs.actual_feed_vel_mm_min, 2)}</strong>
                    </td>
                    <td className="px-2 py-1 text-start" dir="ltr">
                      {fmt(rs.planned_line_vel_m_s, 0)} → {fmt(rs.actual_line_vel_m_s, 1)}
                    </td>
                    <td className="px-2 py-1 text-end" dir="ltr">
                      {fmt(rs.planned_time_min, 1)} →{" "}
                      <strong>{fmt(rs.actual_active_time_min, 1)} m</strong>
                      {(rs.actual_stop_time_min ?? 0) > 0 && (
                        <span className="text-[10px] text-slate-500 ms-1">
                          (+{fmt(rs.actual_stop_time_min, 0)}m {l("stop", "توقف")})
                        </span>
                      )}
                    </td>
                    <td className="px-2 py-1 text-center uppercase text-[10px] font-bold font-sans">
                      {rs.status === "matched"
                        ? l("matched", "مطابق")
                        : rs.status === "deviated"
                          ? l("deviated", "منحرف")
                          : rs.status === "baseline"
                            ? l("baseline", "مرجعي")
                            : rs.status === "not_reached"
                              ? l("not reached", "لم يُصل إليه")
                              : rs.status}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <table className="w-full text-start border-collapse text-[11px] font-mono border border-slate-300">
              <thead>
                <tr className="bg-slate-100 text-slate-700 text-[10px] uppercase font-sans border-b border-slate-300">
                  <th className="px-2 py-1 text-start">#</th>
                  <th className="px-2 py-1 text-end">{l("Pos mm", "العمق mm")}</th>
                  <th className="px-2 py-1 text-end">{l("Feed (mm/min)", "التغذية (mm/min)")}</th>
                  <th className="px-2 py-1 text-end">{l("Line m/s", "السلك m/s")}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {steps.slice(0, 15).map((st) => (
                  <tr key={st.step_no}>
                    <td className="px-2 py-1 text-start">{st.step_no}</td>
                    <td className="px-2 py-1 text-end">{fmt(st.feed_pos_mm, 0)}</td>
                    <td className="px-2 py-1 text-end">{fmt(st.feed_vel_mm_min, 2)}</td>
                    <td className="px-2 py-1 text-end">{fmt(st.line_vel_m_s, 1)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </section>

        {/* In-Operation Stops */}
        <section>
          <div className="flex items-center justify-between mb-1.5">
            <h2 className="text-xs font-bold uppercase tracking-wider text-slate-700">
              {l(`In-Operation Stops (${mergedStops.length})`, `التوقفات أثناء العملية (${mergedStops.length})`)}
            </h2>
            {mergedStops.length > 0 && (
              <span className="text-[10px] font-mono text-slate-600">
                {l("Total Stop Time:", "إجمالي وقت التوقف:")}{" "}
                <strong dir="ltr">
                  {fmt(
                    mergedStops.reduce((acc, s) => acc + s.duration_min, 0),
                    1,
                    "min"
                  )}
                </strong>
              </span>
            )}
          </div>
          <table className="w-full text-start border-collapse text-[11px] font-mono border border-slate-300">
            <thead>
              <tr className="bg-slate-100 text-slate-700 text-[10px] uppercase font-sans border-b border-slate-300">
                <th className="px-2 py-1 text-start">#</th>
                <th className="px-2 py-1 text-start">{l("Stopped → Resumed", "التوقف ← الاستئناف")}</th>
                <th className="px-2 py-1 text-end">{l("Duration", "المدة")}</th>
                <th className="px-2 py-1 text-end">{l("Depth", "العمق")}</th>
                <th className="px-2 py-1 text-start">{l("Category / Reason", "الفئة / السبب")}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {mergedStops.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-2 py-3 text-center text-slate-500 font-sans">
                    {l("Zero logged mid-cut stoppages.", "لا توجد توقفات مسجلة أثناء النشر.")}
                  </td>
                </tr>
              ) : (
                mergedStops.map((sp) => (
                  <tr key={`${sp.stop_no}-${sp.stopped_at}`}>
                    <td className="px-2 py-1 text-start">#{sp.stop_no}</td>
                    <td className="px-2 py-1 text-start" dir="ltr">
                      {sp.stopped_at} → {sp.resumed_at}
                    </td>
                    <td className="px-2 py-1 text-end font-bold" dir="ltr">
                      {fmt(sp.duration_min, 1, "min")}
                    </td>
                    <td className="px-2 py-1 text-end" dir="ltr">
                      {sp.feed_pos_mm !== null ? `${fmt(sp.feed_pos_mm, 1)} mm` : "—"}
                    </td>
                    <td className="px-2 py-1 font-sans text-start">
                      <strong>{translateDowntimeCategory(sp.category, locale)}</strong>
                      {sp.reason ? ` — ${sp.reason}` : ""}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </section>

        {/* Sign-off Footer */}
        <footer className="pt-6 grid grid-cols-3 gap-6 text-xs text-slate-600 border-t border-slate-200">
          <div>
            <div className="border-b border-slate-400 h-7 mb-1" />
            <div className="font-semibold text-slate-800">{l("Machine Operator", "مشغل الماكينة")}</div>
          </div>
          <div>
            <div className="border-b border-slate-400 h-7 mb-1" />
            <div className="font-semibold text-slate-800">{l("Shift Supervisor", "مشرف الوردية")}</div>
          </div>
          <div>
            <div className="border-b border-slate-400 h-7 mb-1" />
            <div className="font-semibold text-slate-800">{l("Plant Manager", "مدير المصنع")}</div>
          </div>
          <div className="col-span-3 text-center text-[10px] text-slate-400">
            {meta.footer_note ||
              `${config.platform_title} · ${config.company_name} · ${l("Printed", "تاريخ الطباعة")} ${new Date().toISOString().slice(0, 16).replace("T", " ")}`}
          </div>
        </footer>
      </article>
    </div>
  );
}
