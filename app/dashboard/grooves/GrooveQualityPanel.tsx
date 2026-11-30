import type { GrooveCorrelationReport } from "@/lib/analytics/groove-intelligence";
import { fmt, fmtInt } from "@/lib/kpi";
import { createL, type Locale } from "@/lib/i18n";

export function GrooveQualityPanel({
  report,
  locale,
}: {
  report: GrooveCorrelationReport;
  locale: Locale;
}) {
  const l = createL(locale);
  const baseline = report.plantBaselineBreakagesPer100M2;

  return (
    <section className="space-y-space-md">
      <div>
        <h2 className="font-headline-sm text-headline-sm font-semibold text-on-surface">
          {l(
            "Groove Wear vs. Slab Quality & Wire Breakages",
            "تأثير تآكل الأخاديد على جودة الألواح وانقطاع الأسلاك"
          )}
        </h2>
        <p className="text-xs text-outline">
          {l(
            "Correlates groove wear stage against wire breakage frequency, slab thickness tolerance spread, bow deflection, and rejected slabs",
            "يربط مرحلة تآكل الأخاديد بمعدل انقطاع الأسلاك وتفاوت سماكة الألواح والتقوس والألواح المرفوضة"
          )}
        </p>
      </div>

      {/* Wear-Stage Comparison */}
      <div className="bg-surface-container rounded-xl border border-outline-variant/60 overflow-x-auto">
        <table className="w-full text-left font-mono text-xs">
          <thead>
            <tr className="border-b border-outline-variant/60 text-[10px] uppercase text-outline bg-surface-container-low">
              <th className="px-4 py-2.5">{l("Wear Stage", "مرحلة التآكل")}</th>
              <th className="px-4 py-2.5">{l("Operations", "العمليات")}</th>
              <th className="px-4 py-2.5">{l("Area (m²)", "المساحة (م²)")}</th>
              <th className="px-4 py-2.5">{l("Wire Breakages", "انقطاعات السلك")}</th>
              <th className="px-4 py-2.5">{l("Breakages / 100 m²", "انقطاع / 100 م²")}</th>
              <th className="px-4 py-2.5">{l("Avg Thickness Spread (mm)", "تفاوت السماكة (مم)")}</th>
              <th className="px-4 py-2.5">{l("Avg Bow (mm)", "متوسط التقوس (مم)")}</th>
              <th className="px-4 py-2.5">{l("Rejected Slabs", "الألواح المرفوضة")}</th>
              <th className="px-4 py-2.5">{l("Avg Speed (m²/h)", "السرعة (م²/س)")}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-outline-variant/40">
            {report.wearStages.map((st) => {
              const highRisk =
                st.stageKey === "late" || st.stageKey === "overdue";
              return (
                <tr key={st.stageKey} className="hover:bg-surface-container-high/40">
                  <td className="px-4 py-2.5 font-sans font-semibold text-on-surface">
                    <span
                      className={`inline-block w-2 h-2 rounded-full me-2 ${
                        st.stageKey === "overdue"
                          ? "bg-error"
                          : st.stageKey === "late"
                          ? "bg-amber-400"
                          : st.stageKey === "mid"
                          ? "bg-secondary"
                          : "bg-emerald-500"
                      }`}
                    />
                    {locale === "ar" ? st.labelAr : st.labelEn}
                  </td>
                  <td className="px-4 py-2.5 text-on-surface">{fmtInt(st.operationsCount)}</td>
                  <td className="px-4 py-2.5 text-on-surface-variant">{fmt(st.totalAreaM2, 1)}</td>
                  <td
                    className={`px-4 py-2.5 font-semibold ${
                      st.breakageStopsCount > 0 && highRisk ? "text-error" : "text-on-surface"
                    }`}
                  >
                    {fmtInt(st.breakageStopsCount)}
                  </td>
                  <td
                    className={`px-4 py-2.5 ${
                      st.breakagesPer100M2 !== null &&
                      baseline !== null &&
                      st.breakagesPer100M2 > baseline * 1.5
                        ? "text-error font-bold"
                        : "text-on-surface"
                    }`}
                  >
                    {fmt(st.breakagesPer100M2, 2)}
                  </td>
                  <td className="px-4 py-2.5 text-on-surface">
                    {fmt(st.avgThicknessSpreadMm, 2)}
                  </td>
                  <td className="px-4 py-2.5 text-on-surface">
                    {fmt(st.avgBowDeflectionMm, 2)}
                  </td>
                  <td
                    className={`px-4 py-2.5 ${
                      st.rejectedSlabs > 0 ? "text-amber-400 font-semibold" : "text-outline"
                    }`}
                  >
                    {fmtInt(st.rejectedSlabs)}
                  </td>
                  <td className="px-4 py-2.5 text-on-surface-variant">
                    {fmt(st.avgSpeedM2H, 2)}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* Per-Groove-Set Diagnostic Risk Table */}
      {report.bySet.some((s) => s.operationsCount > 0) && (
        <div className="bg-surface-container rounded-xl border border-outline-variant/60 overflow-x-auto">
          <div className="px-4 py-2.5 border-b border-outline-variant/60 flex items-center justify-between">
            <span className="font-sans text-xs font-semibold text-on-surface">
              {l("Per-Groove-Set Quality & Breakage Diagnostics", "تشخيص الجودة والانقطاعات لكل مجموعة أخاديد")}
            </span>
            <span className="font-mono text-[11px] text-outline">
              {l("Plant Baseline:", "المتوسط المرجعي:")}{" "}
              {fmt(baseline, 2)} {l("breakages / 100 m²", "انقطاع / 100 م²")}
            </span>
          </div>
          <table className="w-full text-left font-mono text-xs">
            <thead>
              <tr className="border-b border-outline-variant/60 text-[10px] uppercase text-outline bg-surface-container-low">
                <th className="px-4 py-2">{l("Drum / Machine", "الرولر / الماكينة")}</th>
                <th className="px-4 py-2">{l("Set #", "المجموعة")}</th>
                <th className="px-4 py-2">{l("Ops", "العمليات")}</th>
                <th className="px-4 py-2">{l("Breakages", "انقطاعات")}</th>
                <th className="px-4 py-2">{l("Break / 100 m²", "انقطاع / 100 م²")}</th>
                <th className="px-4 py-2">{l("Thickness Spread", "تفاوت السماكة")}</th>
                <th className="px-4 py-2">{l("Rejected Slabs", "المرفوض")}</th>
                <th className="px-4 py-2">{l("QC Pass %", "نسبة القبول")}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-outline-variant/40">
              {report.bySet
                .filter((s) => s.operationsCount > 0)
                .sort(
                  (a, b) =>
                    (b.breakagesPer100M2 ?? -1) - (a.breakagesPer100M2 ?? -1) ||
                    b.rejectedSlabs - a.rejectedSlabs
                )
                .slice(0, 12)
                .map((s) => {
                  const elevated =
                    s.breakagesPer100M2 !== null &&
                    baseline !== null &&
                    baseline > 0 &&
                    s.breakagesPer100M2 > baseline * 1.5;
                  return (
                    <tr key={s.grooveSetId} className="hover:bg-surface-container-high/40">
                      <td className="px-4 py-2 text-on-surface">
                        {s.drumSerial}{" "}
                        {s.machineCode && (
                          <span className="text-secondary">({s.machineCode})</span>
                        )}
                      </td>
                      <td className="px-4 py-2 font-semibold text-on-surface">
                        #{s.grooveSet}
                      </td>
                      <td className="px-4 py-2 text-on-surface-variant">
                        {fmtInt(s.operationsCount)}
                      </td>
                      <td className="px-4 py-2 text-on-surface">
                        {fmtInt(s.breakageStopsCount)}
                      </td>
                      <td
                        className={`px-4 py-2 ${
                          elevated ? "text-error font-bold" : "text-on-surface"
                        }`}
                      >
                        {fmt(s.breakagesPer100M2, 2)}
                      </td>
                      <td className="px-4 py-2 text-on-surface">
                        {fmt(s.avgThicknessSpreadMm, 2, "mm")}
                      </td>
                      <td
                        className={`px-4 py-2 ${
                          s.rejectedSlabs > 0 ? "text-amber-400 font-semibold" : "text-outline"
                        }`}
                      >
                        {fmtInt(s.rejectedSlabs)}
                      </td>
                      <td className="px-4 py-2 text-on-surface">
                        {s.qualityPassRatePct !== null
                          ? `${fmt(s.qualityPassRatePct, 0)}%`
                          : "—"}
                      </td>
                    </tr>
                  );
                })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
