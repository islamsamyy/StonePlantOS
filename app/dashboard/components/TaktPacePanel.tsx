"use client";

import Link from "next/link";
import { useLocale } from "@/app/components/LocaleProvider";
import { fmt, fmtInt } from "@/lib/kpi";
import type { TaktPaceSummary } from "@/lib/lean";

export default function TaktPacePanel({
  takt,
  unclassifiedStopsCount,
  unclassifiedStopsPct,
}: {
  takt: TaktPaceSummary;
  unclassifiedStopsCount: number;
  unclassifiedStopsPct: number;
}) {
  const { l } = useLocale();

  const statusMeta =
    takt.status === "ahead"
      ? {
          label: l("AHEAD OF TAKT", "متقدم عن معدل التاكت"),
          cls: "bg-tertiary/15 text-tertiary border-tertiary/35",
          barCls: "bg-tertiary",
        }
      : takt.status === "on_takt"
        ? {
            label: l("ON TAKT", "على معدل التاكت"),
            cls: "bg-secondary/15 text-secondary border-secondary/35",
            barCls: "bg-secondary",
          }
        : takt.status === "behind"
          ? {
              label: l("BEHIND TAKT", "متأخر عن معدل التاكت"),
              cls: "bg-error/15 text-error border-error/35",
              barCls: "bg-error",
            }
          : {
              label: l("NO PACE DATA", "لا توجد بيانات سرعة"),
              cls: "bg-outline/15 text-outline border-outline/30",
              barCls: "bg-outline",
            };

  const progressPct =
    takt.paceRatioPct !== null ? Math.min(100, Math.max(0, takt.paceRatioPct)) : 0;

  return (
    <section className="bg-surface-container rounded-xl p-space-md border border-outline-variant/60 space-y-3 shadow-xs">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-9 h-9 rounded-lg bg-secondary/10 border border-secondary/30 text-secondary flex items-center justify-center shrink-0">
            <span className="material-symbols-outlined text-[20px]">
              av_timer
            </span>
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <h2 className="font-headline-sm text-headline-sm text-on-surface font-semibold">
                {l(
                  "Lean Takt Time vs. Actual Cutting Pace",
                  "مؤشر التاكت (Takt Time) مقابل سرعة النشر الفعلية"
                )}
              </h2>
              <span
                className={`px-2 py-0.5 rounded-full text-[10px] font-mono font-bold border uppercase ${statusMeta.cls}`}
              >
                {statusMeta.label}
              </span>
              <span className="px-2 py-0.5 rounded bg-surface-container-low border border-outline-variant/60 text-[10px] font-mono text-outline">
                {takt.mode === "order_demand"
                  ? l(
                      `ORDER DEMAND (${takt.openOrdersCount} OPEN)`,
                      `طلب عملاء (${takt.openOrdersCount} مفتوح)`
                    )
                  : l("PLANT TARGET MODE", "وضع الهدف القياسي للمصنع")}
              </span>
            </div>
            <p className="text-xs text-outline mt-0.5">
              {takt.mode === "order_demand"
                ? l(
                    `Backlog: ${fmt(takt.backlogAreaM2, 1, "m²")} over ${takt.workingDaysHorizon} working days (${fmt(takt.availableSawHours, 0, "h")} available)`,
                    `الطلبات المفتوحة: ${fmt(takt.backlogAreaM2, 1, "m²")} خلال ${takt.workingDaysHorizon} يوم عمل (${fmt(takt.availableSawHours, 0, "h")} متاحة)`
                  )
                : l(
                    "Comparing live plant cutting speed against your configured target rate (add open sales orders to switch to customer Takt).",
                    "مقارنة سرعة النشر الفعلية بالمعدل المستهدف في الإعدادات (أضف طلبات عملاء مفتوحة للتبديل تلقائياً لحساب التاكت من الطلب)."
                  )}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {unclassifiedStopsCount > 0 && (
            <Link
              href="/dashboard/downtime"
              className="px-2.5 py-1 rounded-lg bg-warning/15 border border-warning/40 text-warning text-xs font-semibold hover:bg-warning/25 transition-colors inline-flex items-center gap-1.5"
            >
              <span className="material-symbols-outlined text-[15px]">
                touch_app
              </span>
              <span>
                {l(
                  `${fmtInt(unclassifiedStopsCount)} Unclassified Stops (${fmt(unclassifiedStopsPct, 0)}%)`,
                  `${fmtInt(unclassifiedStopsCount)} توقف غير مصنّف (${fmt(unclassifiedStopsPct, 0)}%)`
                )}
              </span>
            </Link>
          )}
          <Link
            href="/dashboard/orders"
            className="px-2.5 py-1 rounded-lg bg-surface-container-low border border-outline-variant/60 text-xs text-on-surface hover:border-secondary transition-colors font-medium"
          >
            {l("Orders & Demand →", "الطلبات والكميات ←")}
          </Link>
        </div>
      </div>

      {/* 4 Lean Pace Metrics */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 font-mono">
        <div className="bg-surface-container-lowest rounded-lg p-3 border border-outline-variant/40">
          <span className="text-[10px] font-sans uppercase text-outline block">
            {l("Required Takt Pace", "معدل التاكت المطلوب")}
          </span>
          <div className="text-lg font-bold text-secondary mt-0.5" dir="ltr">
            {fmt(takt.requiredTaktRateM2H, 2, "m²/h")}
          </div>
          <span className="text-[10px] text-outline" dir="ltr">
            {fmt(takt.requiredM2PerDay, 0, "m²/day")}
          </span>
        </div>

        <div className="bg-surface-container-lowest rounded-lg p-3 border border-outline-variant/40">
          <span className="text-[10px] font-sans uppercase text-outline block">
            {l("Actual Plant Pace", "سرعة المصنع الفعلية")}
          </span>
          <div className="text-lg font-bold text-on-surface mt-0.5" dir="ltr">
            {fmt(takt.actualRateM2H, 2, "m²/h")}
          </div>
          <span
            className={`text-[10px] font-semibold ${
              (takt.varianceM2H ?? 0) >= 0 ? "text-tertiary" : "text-error"
            }`}
            dir="ltr"
          >
            {takt.varianceM2H !== null
              ? `${takt.varianceM2H >= 0 ? "+" : ""}${fmt(takt.varianceM2H, 2, "m²/h")} vs Takt`
              : "—"}
          </span>
        </div>

        <div className="bg-surface-container-lowest rounded-lg p-3 border border-outline-variant/40">
          <span className="text-[10px] font-sans uppercase text-outline block">
            {l("Takt Time / Slab", "زمن التاكت لكل لوح")}
          </span>
          <div className="text-lg font-bold text-on-surface mt-0.5" dir="ltr">
            {fmt(takt.taktMinutesPerSlab, 1, "min")}
          </div>
          <span className="text-[10px] font-sans text-outline">
            {l("Target rhythm per finished slab", "الإيقاع المطلوب لإنتاج كل لوح")}
          </span>
        </div>

        <div className="bg-surface-container-lowest rounded-lg p-3 border border-outline-variant/40">
          <span className="text-[10px] font-sans uppercase text-outline block">
            {takt.mode === "order_demand"
              ? l("Est. Backlog Clearance", "الزمن المتوقع لإنهاء الطلبات")
              : l("Pace Achievement", "نسبة تحقيق السرعة المستهدفة")}
          </span>
          <div className="text-lg font-bold text-tertiary mt-0.5" dir="ltr">
            {takt.mode === "order_demand" && takt.projectedClearDays !== null
              ? `${fmt(takt.projectedClearDays, 1)} ${l("days", "يوم")}`
              : `${fmt(takt.paceRatioPct, 1)}%`}
          </div>
          <span className="text-[10px] font-sans text-outline">
            {takt.mode === "order_demand"
              ? l(
                  `Horizon: ${takt.workingDaysHorizon} working days`,
                  `الموعد المتاح: ${takt.workingDaysHorizon} يوم عمل`
                )
              : l("Actual ÷ Target cutting rate", "السرعة الفعلية ÷ المستهدفة")}
          </span>
        </div>
      </div>

      {/* Pace Gauge Bar */}
      <div className="space-y-1">
        <div className="flex items-center justify-between text-[11px] font-mono">
          <span className="text-outline font-sans">
            {l("Actual vs. Required Takt Ratio", "نسبة الأداء الفعلي مقابل التاكت المطلوب")}
          </span>
          <span className="font-bold text-on-surface" dir="ltr">
            {fmt(takt.paceRatioPct, 1)}%
          </span>
        </div>
        <div className="w-full h-2 rounded-full bg-surface-container-lowest overflow-hidden border border-outline-variant/40">
          <div
            className={`h-full rounded-full transition-all duration-300 ${statusMeta.barCls}`}
            style={{ width: `${progressPct}%` }}
          />
        </div>
      </div>
    </section>
  );
}
