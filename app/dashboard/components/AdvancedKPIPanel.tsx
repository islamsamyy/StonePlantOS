"use client";

import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { fmt, fmtInt } from "@/lib/kpi";
import type { AdvancedKpiSummary } from "@/lib/advanced-kpis";
import { SectionHeader } from "./PageHeroBanner";
import { useLocale } from "@/app/components/LocaleProvider";
import { translateDowntimeCategory } from "@/lib/i18n";
import Link from "next/link";

interface Tile {
  id: string;
  label: string;
  icon: string;
  value: string;
  unit?: string;
  sub: string;
  tone?: "ok" | "warn" | "neutral";
}

export default function AdvancedKPIPanel({
  data,
}: {
  data: AdvancedKpiSummary;
}) {
  const { locale, t } = useLocale();

  const tiles: Tile[] = [
    {
      id: "wireSpeed",
      label: t("dash.adv.wireSpeed"),
      icon: "speed",
      value: fmt(data.avgLineSpeedM_S, 1),
      unit: "m/s",
      sub:
        data.avgRecipeLineSpeedM_S !== null
          ? t("dash.adv.wireSpeedSubRecipe", {
              recipe: fmt(data.avgRecipeLineSpeedM_S, 1),
              pct: fmt(data.lineSpeedRatioPct, 0),
            })
          : t("dash.adv.wireSpeedSubDefault"),
      tone:
        data.lineSpeedRatioPct !== null && data.lineSpeedRatioPct < 85
          ? "warn"
          : "ok",
    },
    {
      id: "spoolWire",
      label: t("dash.adv.spoolWire"),
      icon: "cable",
      value: fmt(data.spoolWirePerM2, 3),
      unit: "m/m²",
      sub: `${t("dash.adv.spoolUsed", { used: fmt(data.spoolWireUsedM, 0) })}${
        data.plannedWirePerM2 !== null
          ? t("dash.adv.spoolPlan", { plan: fmt(data.plannedWirePerM2, 3) })
          : ""
      }${
        data.spoolVsPlanDeltaPct !== null
          ? ` (${data.spoolVsPlanDeltaPct > 0 ? "+" : ""}${fmt(data.spoolVsPlanDeltaPct, 1)}%)`
          : ""
      }`,
      tone:
        data.spoolVsPlanDeltaPct !== null && data.spoolVsPlanDeltaPct > 10
          ? "warn"
          : "ok",
    },
    {
      id: "adherence",
      label: t("dash.adv.adherence"),
      icon: "fact_check",
      value: fmt(data.avgAdherencePct, 0),
      unit: "%",
      sub: t("dash.adv.adherenceSub", {
        on: data.opsFullyAdherent,
        dev: data.opsDeviated,
      }),
      tone: data.opsDeviated > 0 ? "warn" : "ok",
    },
    {
      id: "stopsPerOp",
      label: t("dash.adv.stopsPerOp"),
      icon: "motion_photos_paused",
      value: fmt(data.avgStopsPerOp, 1),
      sub: t("dash.adv.stopsPerOpSub", {
        stops: fmtInt(data.totalStops),
        hours: fmt(data.totalStopHours, 1),
      }),
      tone: (data.avgStopsPerOp ?? 0) > 5 ? "warn" : "neutral",
    },
    {
      id: "avgStopDur",
      label: t("dash.adv.avgStopDur"),
      icon: "hourglass_bottom",
      value: fmt(data.avgStopDurationMin, 1),
      unit: "min",
      sub: `${t("dash.adv.longestStop", { min: fmt(data.longestStopMin, 0) })}${
        data.longestStopOpId ? ` (OP #${data.longestStopOpId})` : ""
      }`,
      tone: (data.longestStopMin ?? 0) > 60 ? "warn" : "neutral",
    },
    {
      id: "mtbs",
      label: t("dash.adv.mtbs"),
      icon: "update",
      value: fmt(data.mtbsHours, 2),
      unit: "h",
      sub: t("dash.adv.mtbsSub"),
      tone: "neutral",
    },
    {
      id: "retraction",
      label: t("dash.adv.retraction"),
      icon: "undo",
      value: fmt(data.retractionHours, 1),
      unit: "h",
      sub: t("dash.adv.retractionSub"),
      tone: "neutral",
    },
    {
      id: "topCause",
      label: t("dash.adv.topCause"),
      icon: "report",
      value: data.topStopCategory
        ? translateDowntimeCategory(data.topStopCategory, locale)
        : "—",
      sub: data.categories[0]
        ? t("dash.adv.topCauseSub", {
            count: data.categories[0].count,
            pct: fmt(data.categories[0].pct, 0),
          })
        : t("dash.adv.noStops"),
      tone: "neutral",
    },
  ];

  const maxCatMin = Math.max(1, ...data.categories.map((c) => c.minutes));

  return (
    <section className="space-y-4" aria-label={t("dash.adv.title")}>
      <SectionHeader
        icon="query_stats"
        title={t("dash.adv.title")}
        brandTag={t("dash.adv.brandTag")}
        badge={
          <Badge variant="outline" className="text-[11px] font-medium">
            {t("dash.adv.opsCount", { count: data.opsAnalyzed })}
          </Badge>
        }
      />

      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        {tiles.map((tile) => (
          <Card
            key={tile.id}
            className={`p-5 min-h-[130px] flex flex-col justify-between border-outline-variant/60 ${
              tile.tone === "warn" ? "border-t-2 border-t-warning/70" : ""
            }`}
          >
            <div className="flex items-center gap-2 text-[13px] text-on-surface-variant">
              <span className="material-symbols-outlined text-[16px] text-secondary">
                {tile.icon}
              </span>
              {tile.label}
            </div>
            <div className="flex items-baseline gap-2 my-2">
              <span className="font-mono font-bold tabular-nums text-secondary text-[24px] leading-none truncate">
                {tile.value}
              </span>
              {tile.unit && (
                <span className="text-sm text-on-surface-variant">{tile.unit}</span>
              )}
            </div>
            <div className="text-[12px] text-outline">{tile.sub}</div>
          </Card>
        ))}
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
        <Card className="p-5 border-outline-variant/60">
          <h3 className="text-sm font-semibold text-on-surface mb-3">
            {t("dash.adv.stopsByCause")}
          </h3>
          {data.categories.length === 0 ? (
            <p className="text-xs text-outline">{t("dash.adv.noInOpStops")}</p>
          ) : (
            <ul className="space-y-2.5">
              {data.categories.map((c) => (
                <li key={c.category} className="text-xs">
                  <div className="flex justify-between mb-1 text-on-surface-variant">
                    <span>{translateDowntimeCategory(c.category, locale)}</span>
                    <span className="font-mono tabular-nums" dir="ltr">
                      {c.count} × · {fmt(c.minutes, 0)} min · {fmt(c.pct, 0)}%
                    </span>
                  </div>
                  <div className="h-2 bg-surface-container-lowest rounded-full overflow-hidden">
                    <div
                      className="h-full bg-warning rounded-full"
                      style={{ width: `${(c.minutes / maxCatMin) * 100}%` }}
                    />
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card className="p-5 border-outline-variant/60">
          <h3 className="text-sm font-semibold text-on-surface mb-3">
            {t("dash.adv.worstOps")}
          </h3>
          {data.worstOps.length === 0 ? (
            <p className="text-xs text-outline">{t("dash.adv.noStopsRank")}</p>
          ) : (
            <table className="w-full text-xs font-mono">
              <thead className="text-outline text-[10px] uppercase">
                <tr>
                  <th className="text-start py-1">{t("dash.adv.colOp")}</th>
                  <th className="text-end">{t("dash.adv.colStops")}</th>
                  <th className="text-end">{t("dash.adv.colStopMin")}</th>
                  <th className="text-end">{t("dash.adv.colLongest")}</th>
                  <th className="text-end">{t("dash.adv.colLine")}</th>
                  <th className="text-end">{t("dash.adv.colWire")}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-outline-variant/30">
                {data.worstOps.map((r) => (
                  <tr key={r.operation_id}>
                    <td className="py-1.5 text-start">
                      <Link
                        href={`/dashboard/operations/${r.operation_id}`}
                        className="text-primary hover:underline"
                      >
                        #{r.operation_id}
                      </Link>
                    </td>
                    <td className="text-end">{r.stop_count}</td>
                    <td className="text-end text-warning">
                      {fmt(r.stop_minutes, 0)}
                    </td>
                    <td className="text-end">{fmt(r.longest_stop_min, 0)}</td>
                    <td className="text-end">{fmt(r.avg_line_speed_m_s, 1)}</td>
                    <td className="text-end">{fmt(r.spool_wire_per_m2, 3)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </Card>
      </div>

      {data.motorPeaks.some((m) => m.maxTempC !== null || m.maxTorquePct !== null) && (
        <Card className="p-5 border-outline-variant/60">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
            <h3 className="text-sm font-semibold text-on-surface flex items-center gap-2">
              <span className="material-symbols-outlined text-[18px] text-secondary">
                thermostat
              </span>
              {t("dash.adv.motorTitle")}
            </h3>
            <span className="text-[11px] font-mono text-outline">
              {t("dash.adv.motorSub")}
            </span>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 xl:grid-cols-8 gap-3">
            {data.motorPeaks.map((m) => {
              const hot = m.maxTempC !== null && m.maxTempC >= 65;
              const highTq = m.maxTorquePct !== null && m.maxTorquePct >= 140;
              return (
                <div
                  key={m.motor}
                  className={`p-3 rounded-lg bg-surface-container-low border ${
                    hot || highTq ? "border-warning/60" : "border-outline-variant/50"
                  } space-y-1.5`}
                >
                  <div className="text-xs font-semibold text-on-surface flex items-center justify-between">
                    <span dir="ltr">{m.motor}</span>
                    {(hot || highTq) && (
                      <span className="text-[10px] text-warning font-mono">{t("dash.adv.high")}</span>
                    )}
                  </div>
                  <div>
                    <span className="text-[10px] uppercase text-outline block">
                      {t("dash.adv.maxTemp")}
                    </span>
                    <div className="font-mono text-sm font-bold text-secondary flex items-baseline justify-between gap-1" dir="ltr">
                      <span className={hot ? "text-warning" : "text-secondary"}>
                        {m.maxTempC !== null ? `${fmt(m.maxTempC, 1)} °C` : "—"}
                      </span>
                      {m.maxTempOpId !== null && (
                        <Link
                          href={`/dashboard/operations/${m.maxTempOpId}`}
                          className="text-[10px] text-primary hover:underline font-normal"
                        >
                          #{m.maxTempOpId}
                        </Link>
                      )}
                    </div>
                  </div>
                  {m.maxTorquePct !== null && (
                    <div className="pt-1 border-t border-outline-variant/30">
                      <span className="text-[10px] uppercase text-outline block">
                        {t("dash.adv.peakTorque")}
                      </span>
                      <div className="font-mono text-sm font-bold flex items-baseline justify-between gap-1" dir="ltr">
                        <span className={highTq ? "text-warning" : "text-tertiary"}>
                          {fmt(m.maxTorquePct, 1)} N·m
                        </span>
                        {m.maxTorqueOpId !== null && (
                          <Link
                            href={`/dashboard/operations/${m.maxTorqueOpId}`}
                            className="text-[10px] text-primary hover:underline font-normal"
                          >
                            #{m.maxTorqueOpId}
                          </Link>
                        )}
                      </div>
                      {m.avgTorquePct !== null && (
                        <span className="text-[10px] font-mono text-outline block">
                          {t("dash.adv.avgTorque", { val: fmt(m.avgTorquePct, 1) })}
                        </span>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </Card>
      )}
    </section>
  );
}
