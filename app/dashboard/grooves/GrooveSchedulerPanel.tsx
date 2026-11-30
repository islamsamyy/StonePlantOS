import Link from "next/link";
import type { MachineGrooveRecommendation } from "@/lib/analytics/groove-intelligence";
import { fmt } from "@/lib/kpi";
import { createL, type Locale } from "@/lib/i18n";

export function GrooveSchedulerPanel({
  recommendations,
  selectedThickness,
  availableThicknesses,
  locale,
}: {
  recommendations: MachineGrooveRecommendation[];
  selectedThickness: number | null;
  availableThicknesses: number[];
  locale: Locale;
}) {
  const l = createL(locale);

  return (
    <section className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-headline-sm text-headline-sm font-semibold text-on-surface">
            {l(
              "Cross-Machine Next-Groove Scheduler",
              "مُجدوِل مجموعة الأخاديد التالية عبر الماكينات"
            )}
          </h2>
          <p className="text-xs text-outline">
            {l(
              "Ranks eligible active & standby groove sets per machine by remaining life, breakage stability, pitch match, and coating health",
              "يرتب المجموعات الجاهزة لكل ماكينة حسب العمر المتبقي واستقرار الأسلاك ومطابقة السماكة وحالة البولي يوريثان"
            )}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 font-mono text-xs">
          <span className="text-outline text-[11px]">
            {l("Target Slab:", "سماكة اللوح:")}
          </span>
          <Link
            href="/dashboard/grooves"
            className={`px-2.5 py-1 rounded-md border transition ${
              selectedThickness === null
                ? "bg-primary text-on-primary border-primary font-semibold"
                : "bg-surface-container border-outline-variant text-on-surface-variant hover:border-secondary"
            }`}
          >
            {l("All", "الكل")}
          </Link>
          {availableThicknesses.map((th) => (
            <Link
              key={th}
              href={`/dashboard/grooves?thickness=${th}`}
              className={`px-2.5 py-1 rounded-md border transition ${
                selectedThickness === th
                  ? "bg-primary text-on-primary border-primary font-semibold"
                  : "bg-surface-container border-outline-variant text-on-surface-variant hover:border-secondary"
              }`}
            >
              {th} mm
            </Link>
          ))}
        </div>
      </div>

      {recommendations.length === 0 ? (
        <div className="bg-surface-container rounded-xl border border-outline-variant/60 p-space-md text-xs text-outline">
          {l(
            "No mounted roller drums found. Mount a roller drum onto a machine below to activate next-groove recommendations.",
            "لا توجد أسطوانات رولر مُركّبة حالياً. قم بتركيب أسطوانة على ماكينة بالأسفل لتفعيل التوصيات."
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 xl:grid-cols-3 gap-space-md">
          {recommendations.map((rec) => {
            const coatingPct = rec.drumHealth.coatingLifePct;
            const coatingColor =
              coatingPct <= 15
                ? "bg-error"
                : coatingPct <= 30
                ? "bg-amber-400"
                : "bg-emerald-500";

            return (
              <div
                key={rec.machineCode}
                className="bg-surface-container rounded-xl border border-outline-variant/60 p-space-md space-y-3 flex flex-col justify-between"
              >
                <div className="space-y-3">
                  {/* Machine + Mounted Drum Header */}
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <span className="font-mono text-[11px] uppercase px-2 py-0.5 rounded bg-secondary/15 text-secondary font-semibold">
                        {rec.machineCode}
                      </span>
                      <div className="mt-1">
                        <Link
                          href={`/dashboard/grooves/${encodeURIComponent(rec.drumSerial)}`}
                          className="font-mono text-xs font-semibold text-on-surface hover:text-secondary hover:underline"
                        >
                          {rec.drumSerial}
                        </Link>
                      </div>
                    </div>
                    <div className="text-right font-mono text-[11px]">
                      <div className="text-on-surface font-semibold">
                        {fmt(coatingPct, 0)}% {l("Coating", "التلبيس")}
                      </div>
                      <div className="text-outline">
                        {fmt(rec.drumHealth.coatingRemainingMm, 1)} mm ·{" "}
                        {rec.drumHealth.estimatedRegroovesLeft}{" "}
                        {l("regrooves left", "تخديد متبقي")}
                      </div>
                    </div>
                  </div>

                  {/* Coating Health Bar */}
                  <div className="h-1.5 w-full bg-surface-container-lowest rounded-full overflow-hidden">
                    <div
                      className={`h-full rounded-full ${coatingColor}`}
                      style={{ width: `${Math.min(100, Math.max(0, coatingPct))}%` }}
                    />
                  </div>

                  {/* Top Pick */}
                  {rec.recommended ? (
                    <div className="bg-surface-container-lowest rounded-lg p-3 border border-emerald-500/30 space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="text-[10px] uppercase font-mono text-emerald-400 font-semibold">
                          {l("Recommended Next Set", "المجموعة الموصى بها تالياً")}
                        </span>
                        <span className="font-mono text-xs font-bold text-emerald-400">
                          {l("Score", "التقييم")} {rec.recommended.score}/100
                        </span>
                      </div>
                      <div className="flex items-baseline justify-between">
                        <div className="font-headline-sm text-lg font-bold text-on-surface">
                          {l(`Groove Set #${rec.recommended.grooveSet}`, `مجموعة #${rec.recommended.grooveSet}`)}
                        </div>
                        <div className="font-mono text-xs text-on-surface-variant">
                          {rec.recommended.targetSlabThicknessMm} mm {l("slab", "لوح")} ·{" "}
                          {rec.recommended.pitchMm} mm {l("pitch", "خطوة")}
                        </div>
                      </div>
                      <div className="flex items-center justify-between font-mono text-[11px] text-outline">
                        <span>
                          {l("Uses", "الاستخدام")}: {rec.recommended.currentUses}/
                          {rec.recommended.maxUses}
                        </span>
                        <span className="text-emerald-400 font-semibold">
                          {rec.recommended.remainingUses} {l("left", "متبقي")}
                        </span>
                      </div>
                      <div className="flex flex-wrap gap-1 pt-1">
                        {rec.recommended.reasons.map((r, idx) => (
                          <span
                            key={idx}
                            className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-surface-container text-on-surface-variant border border-outline-variant/40"
                          >
                            {r}
                          </span>
                        ))}
                      </div>
                    </div>
                  ) : (
                    <div className="bg-error/10 border border-error/30 rounded-lg p-3 text-xs text-error font-mono">
                      {l("No eligible active/standby groove set available.", "لا توجد مجموعة أخاديد جاهزة.")}
                    </div>
                  )}

                  {/* Backup Pick */}
                  {rec.backup && (
                    <div className="flex items-center justify-between text-xs font-mono px-2.5 py-1.5 rounded bg-surface-container-low border border-outline-variant/40">
                      <span className="text-outline">
                        {l("Backup:", "البديل:")}{" "}
                        <strong className="text-on-surface">
                          #{rec.backup.grooveSet}
                        </strong>{" "}
                        ({rec.backup.targetSlabThicknessMm}mm)
                      </span>
                      <span className="text-on-surface-variant">
                        {rec.backup.remainingUses} {l("left", "متبقي")} · {rec.backup.score}/100
                      </span>
                    </div>
                  )}
                </div>

                {/* Alerts */}
                {rec.alerts.length > 0 && (
                  <div className="space-y-1 pt-1 border-t border-outline-variant/40">
                    {rec.alerts.slice(0, 3).map((al, i) => (
                      <div
                        key={i}
                        className={`text-[11px] font-mono px-2 py-1 rounded ${
                          al.severity === "critical"
                            ? "bg-error/10 text-error"
                            : "bg-amber-500/10 text-amber-400"
                        }`}
                      >
                        {locale === "ar" ? al.messageAr : al.messageEn}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
