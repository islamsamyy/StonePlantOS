"use client";

import { useLocale } from "@/app/components/LocaleProvider";
import type { VsmSummary } from "@/lib/lean";

export default function VsmTab({
  vsm,
  sampleInfo,
}: {
  vsm: VsmSummary;
  sampleInfo: {
    opsCount: number;
    smedCount: number;
    blocksCount: number;
  };
}) {
  const { l } = useLocale();
  const biggest = vsm.biggestWasteStage;

  return (
    <div className="space-y-5">
      {/* VSM Summary KPIs */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="rounded-xl bg-surface-container-low border border-outline-variant/70 p-4">
          <div className="text-[11px] text-on-surface-variant">
            {l("Total Lead Time (Yard → Ship)", "إجمالي زمن التدفق (من الساحة للشحن)")}
          </div>
          <div className="font-mono text-2xl font-extrabold text-on-surface mt-1" dir="ltr">
            {vsm.totalLeadTimeH.toFixed(1)} h
          </div>
        </div>
        <div className="rounded-xl bg-surface-container-low border border-tertiary/40 p-4">
          <div className="text-[11px] text-tertiary font-medium">
            {l("Value-Added Time (Active Cut)", "الوقت ذو القيمة المضافة (النشر الفعلي)")}
          </div>
          <div className="font-mono text-2xl font-extrabold text-tertiary mt-1" dir="ltr">
            {vsm.valueAddedH.toFixed(1)} h
          </div>
        </div>
        <div className="rounded-xl bg-surface-container-low border border-warning/40 p-4">
          <div className="text-[11px] text-warning font-medium">
            {l("Non-Value-Added Waste (NVA)", "وقت الهدر غير المضيف للقيمة")}
          </div>
          <div className="font-mono text-2xl font-extrabold text-warning mt-1" dir="ltr">
            {vsm.nonValueAddedH.toFixed(1)} h
          </div>
        </div>
        <div className="rounded-xl bg-surface-container-low border border-secondary/40 p-4">
          <div className="text-[11px] text-secondary font-medium">
            {l("Process Cycle Efficiency (PCE)", "كفاءة دورة العملية (PCE)")}
          </div>
          <div className="font-mono text-2xl font-extrabold text-secondary mt-1" dir="ltr">
            {vsm.pcePct.toFixed(1)}%
          </div>
        </div>
      </div>

      {/* Horizontal 5-Stage Value Stream Flow */}
      <section className="rounded-xl bg-surface-container-low border border-outline-variant/70 p-4 sm:p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-semibold text-on-surface flex items-center gap-2">
              <span className="material-symbols-outlined text-[18px] text-secondary">
                conversion_path
              </span>
              {l(
                "Value Stream Map (VSM) — Marble Block to Shipped Slabs",
                "خريطة تدفق القيمة (VSM) — من بلوك الرخام حتى شحن الألواح"
              )}
            </h3>
            <p className="text-xs text-on-surface-variant">
              {l(
                `Calculated live from ${sampleInfo.opsCount} operations, ${sampleInfo.blocksCount} yard blocks & ${sampleInfo.smedCount} SMED logs.`,
                `محسوبة تلقائياً من ${sampleInfo.opsCount} عملية نشر و ${sampleInfo.blocksCount} بلوك بالساحة و ${sampleInfo.smedCount} سجل تبديل SMED.`
              )}
            </p>
          </div>
          <div className="flex items-center gap-3 text-[11px]">
            <span className="inline-flex items-center gap-1.5 text-tertiary font-semibold">
              <span className="w-2.5 h-2.5 rounded-full bg-tertiary" />
              {l("Value-Added (VA)", "قيمة مضافة (VA)")}
            </span>
            <span className="inline-flex items-center gap-1.5 text-warning font-semibold">
              <span className="w-2.5 h-2.5 rounded-full bg-warning" />
              {l("Non-Value-Added (NVA)", "هدر / انتظار (NVA)")}
            </span>
          </div>
        </div>

        {/* Stacked Lead-Time Ratio Bar */}
        <div className="space-y-1.5">
          <div className="h-4 w-full rounded-full bg-surface-container-highest overflow-hidden flex">
            {vsm.stages.map((st) => (
              <div
                key={st.id}
                title={`${l(st.labelEn, st.labelAr)}: ${st.avgHours}h (${st.sharePct}%)`}
                className={`h-full border-e border-surface-container-low transition-all ${
                  st.kind === "va"
                    ? "bg-tertiary"
                    : biggest?.id === st.id
                      ? "bg-error"
                      : "bg-warning/80"
                }`}
                style={{ width: `${Math.max(st.sharePct, st.avgHours > 0 ? 3 : 0)}%` }}
              />
            ))}
          </div>
          <div className="flex justify-between text-[11px] font-mono text-on-surface-variant" dir="ltr">
            <span>VA: {vsm.pcePct.toFixed(1)}%</span>
            <span>NVA: {(100 - vsm.pcePct).toFixed(1)}%</span>
          </div>
        </div>

        {/* 5 Connected Stage Cards */}
        <div className="grid grid-cols-1 md:grid-cols-5 gap-3">
          {vsm.stages.map((st, idx) => {
            const isVa = st.kind === "va";
            const isBiggestWaste = biggest?.id === st.id;
            return (
              <div
                key={st.id}
                className={`relative rounded-xl border p-3.5 flex flex-col justify-between gap-2 ${
                  isVa
                    ? "bg-tertiary/10 border-tertiary/45"
                    : isBiggestWaste
                      ? "bg-error/10 border-error/45"
                      : "bg-surface-container border-outline-variant/60"
                }`}
              >
                <div className="flex items-center justify-between gap-1">
                  <span
                    className={`material-symbols-outlined text-[20px] ${
                      isVa
                        ? "text-tertiary"
                        : isBiggestWaste
                          ? "text-error"
                          : "text-warning"
                    }`}
                  >
                    {st.icon}
                  </span>
                  <span
                    className={`px-1.5 py-0.5 rounded text-[9px] font-mono font-bold uppercase ${
                      isVa
                        ? "bg-tertiary text-on-tertiary"
                        : isBiggestWaste
                          ? "bg-error text-white"
                          : "bg-warning/20 text-warning"
                    }`}
                  >
                    {isVa
                      ? "VA"
                      : isBiggestWaste
                        ? l("TOP WASTE", "أكبر هدر")
                        : "NVA"}
                  </span>
                </div>

                <div>
                  <div className="text-[10px] font-mono text-on-surface-variant">
                    {l(`Step ${idx + 1}`, `المرحلة ${idx + 1}`)}
                  </div>
                  <div className="text-xs font-bold text-on-surface mt-0.5 leading-snug">
                    {l(st.labelEn, st.labelAr)}
                  </div>
                </div>

                <div className="pt-2 border-t border-outline-variant/40 flex items-baseline justify-between font-mono" dir="ltr">
                  <span className="text-lg font-extrabold text-on-surface">
                    {st.avgHours.toFixed(1)}h
                  </span>
                  <span className="text-[11px] text-on-surface-variant">
                    {st.sharePct.toFixed(1)}%
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Automated Lean Insight Banner */}
      {biggest && (
        <div className="rounded-xl bg-error/10 border border-error/35 p-4 flex items-start gap-3">
          <span className="material-symbols-outlined text-error text-[22px] shrink-0 mt-0.5">
            lightbulb
          </span>
          <div className="space-y-1 text-xs">
            <div className="font-bold text-on-surface">
              {l(
                `Primary Bottleneck Identified: ${biggest.labelEn} (${biggest.avgHours.toFixed(1)}h · ${biggest.sharePct.toFixed(1)}% of Lead Time)`,
                `الاختناق الأكبر المكتشف: ${biggest.labelAr} (${biggest.avgHours.toFixed(1)} ساعة · ${biggest.sharePct.toFixed(1)}% من إجمالي زمن التدفق)`
              )}
            </div>
            <p className="text-on-surface-variant">
              {l(
                "Target this stage with a Kaizen 5-Whys action or tighter Kanban WIP limits to boost Process Cycle Efficiency (PCE) without adding capital equipment.",
                "استهدف هذه المرحلة بمبادرة كايزن (5-Whys) أو بتقليل حدود العمل الجاري (Kanban WIP) لرفع كفاءة دورة العملية (PCE) دون أي استثمارات رأسمالية إضافية."
              )}
            </p>
          </div>
        </div>
      )}
    </div>
  );
}
