"use client";

import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { fmt, fmtInt } from "@/lib/kpi";
import type { AdvancedKpiSummary } from "@/lib/advanced-kpis";
import { SectionHeader } from "./PageHeroBanner";
import Link from "next/link";

interface Tile {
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
  const tiles: Tile[] = [
    {
      label: "Active Wire Speed",
      icon: "speed",
      value: fmt(data.avgLineSpeedM_S, 1),
      unit: "m/s",
      sub:
        data.avgRecipeLineSpeedM_S !== null
          ? `Recipe ${fmt(data.avgRecipeLineSpeedM_S, 1)} m/s · ${fmt(data.lineSpeedRatioPct, 0)}% of plan`
          : "Excludes stops & reversals",
      tone:
        data.lineSpeedRatioPct !== null && data.lineSpeedRatioPct < 85
          ? "warn"
          : "ok",
    },
    {
      label: "Actual Wire (Spool A1/A2)",
      icon: "cable",
      value: fmt(data.spoolWirePerM2, 3),
      unit: "m/m²",
      sub: `${fmt(data.spoolWireUsedM, 0)} m used${
        data.plannedWirePerM2 !== null
          ? ` · Plan ${fmt(data.plannedWirePerM2, 3)} m/m²`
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
      label: "Recipe Adherence",
      icon: "fact_check",
      value: fmt(data.avgAdherencePct, 0),
      unit: "%",
      sub: `${data.opsFullyAdherent} on-recipe · ${data.opsDeviated} deviated`,
      tone: data.opsDeviated > 0 ? "warn" : "ok",
    },
    {
      label: "Stops per Operation",
      icon: "motion_photos_paused",
      value: fmt(data.avgStopsPerOp, 1),
      sub: `${fmtInt(data.totalStops)} stops · ${fmt(data.totalStopHours, 1)} h total`,
      tone: (data.avgStopsPerOp ?? 0) > 5 ? "warn" : "neutral",
    },
    {
      label: "Avg Stop Duration",
      icon: "hourglass_bottom",
      value: fmt(data.avgStopDurationMin, 1),
      unit: "min",
      sub: `Longest ${fmt(data.longestStopMin, 0)} min${
        data.longestStopOpId ? ` (OP #${data.longestStopOpId})` : ""
      }`,
      tone: (data.longestStopMin ?? 0) > 60 ? "warn" : "neutral",
    },
    {
      label: "Mean Time Between Stops",
      icon: "update",
      value: fmt(data.mtbsHours, 2),
      unit: "h",
      sub: "Active cutting hours ÷ stops",
      tone: "neutral",
    },
    {
      label: "Wire Retraction Time",
      icon: "undo",
      value: fmt(data.retractionHours, 1),
      unit: "h",
      sub: "Negative feed velocity (rewind)",
      tone: "neutral",
    },
    {
      label: "Top Stop Cause",
      icon: "report",
      value: data.topStopCategory ?? "—",
      sub: data.categories[0]
        ? `${data.categories[0].count} stops · ${fmt(data.categories[0].pct, 0)}% of stop time`
        : "No stops recorded",
      tone: "neutral",
    },
  ];

  const maxCatMin = Math.max(1, ...data.categories.map((c) => c.minutes));

  return (
    <section className="space-y-4" aria-label="Advanced Analytics">
      <SectionHeader
        icon="query_stats"
        title="Advanced Analytics"
        brandTag="DEEP KPIs"
        badge={
          <Badge variant="outline" className="text-[11px] font-medium">
            {data.opsAnalyzed} operations
          </Badge>
        }
      />

      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        {tiles.map((t) => (
          <Card
            key={t.label}
            className={`p-5 min-h-[130px] flex flex-col justify-between border-outline-variant/60 ${
              t.tone === "warn" ? "border-t-2 border-t-warning/70" : ""
            }`}
          >
            <div className="flex items-center gap-2 text-[13px] text-on-surface-variant">
              <span className="material-symbols-outlined text-[16px] text-secondary">
                {t.icon}
              </span>
              {t.label}
            </div>
            <div className="flex items-baseline gap-2 my-2">
              <span className="font-mono font-bold tabular-nums text-secondary text-[26px] leading-none truncate">
                {t.value}
              </span>
              {t.unit && (
                <span className="text-sm text-on-surface-variant">{t.unit}</span>
              )}
            </div>
            <div className="text-[12px] text-outline">{t.sub}</div>
          </Card>
        ))}
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
        <Card className="p-5 border-outline-variant/60">
          <h3 className="text-sm font-semibold text-on-surface mb-3">
            In-Operation Stops by Cause
          </h3>
          {data.categories.length === 0 ? (
            <p className="text-xs text-outline">No in-operation stops recorded.</p>
          ) : (
            <ul className="space-y-2.5">
              {data.categories.map((c) => (
                <li key={c.category} className="text-xs">
                  <div className="flex justify-between mb-1 text-on-surface-variant">
                    <span>{c.category}</span>
                    <span className="font-mono tabular-nums">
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
            Operations with Most Stop Time
          </h3>
          {data.worstOps.length === 0 ? (
            <p className="text-xs text-outline">No stops to rank.</p>
          ) : (
            <table className="w-full text-xs font-mono">
              <thead className="text-outline text-[10px] uppercase">
                <tr>
                  <th className="text-left py-1">OP</th>
                  <th className="text-right">Stops</th>
                  <th className="text-right">Stop min</th>
                  <th className="text-right">Longest</th>
                  <th className="text-right">Line m/s</th>
                  <th className="text-right">Wire m/m²</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-outline-variant/30">
                {data.worstOps.map((r) => (
                  <tr key={r.operation_id}>
                    <td className="py-1.5">
                      <Link
                        href={`/dashboard/operations/${r.operation_id}`}
                        className="text-primary hover:underline"
                      >
                        #{r.operation_id}
                      </Link>
                    </td>
                    <td className="text-right">{r.stop_count}</td>
                    <td className="text-right text-warning">
                      {fmt(r.stop_minutes, 0)}
                    </td>
                    <td className="text-right">{fmt(r.longest_stop_min, 0)}</td>
                    <td className="text-right">{fmt(r.avg_line_speed_m_s, 1)}</td>
                    <td className="text-right">{fmt(r.spool_wire_per_m2, 3)}</td>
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
              Motor Peak Temperature &amp; Peak Torque (أعلى حرارة وعزم لكل موتور)
            </h3>
            <span className="text-[11px] font-mono text-outline">
              Peak magnitude |Torque| (N·m) &amp; max Temp (°C) across filtered operations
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
                    <span>{m.motor}</span>
                    {(hot || highTq) && (
                      <span className="text-[10px] text-warning font-mono">HIGH</span>
                    )}
                  </div>
                  <div>
                    <span className="text-[10px] uppercase text-outline block">
                      Max Temp
                    </span>
                    <div className="font-mono text-sm font-bold text-secondary flex items-baseline justify-between gap-1">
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
                        Peak Torque
                      </span>
                      <div className="font-mono text-sm font-bold flex items-baseline justify-between gap-1">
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
                          Avg: {fmt(m.avgTorquePct, 1)} N·m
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
