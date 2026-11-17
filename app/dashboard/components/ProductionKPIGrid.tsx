"use client";

import { useState } from "react";
import type { DashboardSummary, DataQualityScoreRow } from "@/lib/kpi";
import { fmt, fmtInt } from "@/lib/kpi";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";

interface KPICardProps {
  label: string;
  value: string;
  unit?: string;
  badgeText: string;
  badgeVariant?: "success" | "secondary" | "neutral" | "warning";
  subLabelLeft: string;
  subValueRight: string;
  progressPercent?: number;
  progressColor?: string;
  footerLeft: React.ReactNode;
  footerRight: React.ReactNode;
}

export default function ProductionKPIGrid({
  summary,
  dqScore,
  wireCount,
}: {
  summary: DashboardSummary;
  dqScore: DataQualityScoreRow | null;
  wireCount: number;
}) {
  const [showAllKPIs, setShowAllKPIs] = useState(true);

  const primaryKpis: KPICardProps[] = [
    {
      label: "TOTAL SAWN AREA (COMPLETED)",
      value: fmt(summary.totalAreaM2, 2),
      unit: summary.totalAreaM2 !== null ? "m²" : undefined,
      badgeText: `${summary.completedOperations} OPS`,
      badgeVariant: "secondary",
      subLabelLeft: "Avg Area per Operation",
      subValueRight: `${fmt(summary.avgAreaPerOpM2, 2)} m²`,
      progressPercent: summary.utilizationPct ?? 0,
      progressColor: "bg-secondary",
      footerLeft: (
        <span>
          Completed:{" "}
          <strong className="text-on-surface font-data-metric">
            {summary.completedOperations}
          </strong>
        </span>
      ),
      footerRight: (
        <span>
          Running:{" "}
          <strong className="text-tertiary font-data-metric">
            {summary.runningOperations}
          </strong>
        </span>
      ),
    },
    {
      label: "OUTPUT CUTTING RATE",
      value: fmt(summary.outputRateM2H, 2),
      unit: summary.outputRateM2H !== null ? "m²/h" : undefined,
      badgeText: "AREA ÷ HOURS",
      badgeVariant: "success",
      subLabelLeft: "Total Cutting Hours",
      subValueRight: `${fmt(summary.totalHours, 1)} h`,
      progressPercent:
        summary.outputRateM2H !== null
          ? Math.min(100, (summary.outputRateM2H / 25) * 100)
          : 0,
      progressColor: "bg-tertiary",
      footerLeft: (
        <span>
          Avg Cycle:{" "}
          <strong className="text-on-surface font-data-metric">
            {fmt(summary.avgCycleTimeH, 1)} h
          </strong>
        </span>
      ),
      footerRight: <span>Formula: Σ Area ÷ Σ H</span>,
    },
    {
      label: "WIRE CONSUMPTION RATE",
      value: fmt(summary.wirePerM2, 2),
      unit: summary.wirePerM2 !== null ? "m/m²" : undefined,
      badgeText: summary.wirePerM2 !== null ? "STEPS LOG" : "NEEDS STEPS",
      badgeVariant: summary.wirePerM2 !== null ? "success" : "neutral",
      subLabelLeft: "Total Wire Consumed",
      subValueRight: `${fmt(summary.totalWireUsedM, 0)} m`,
      progressPercent:
        summary.wirePerM2 !== null
          ? Math.min(100, (summary.wirePerM2 / 15) * 100)
          : 0,
      progressColor: "bg-primary",
      footerLeft: (
        <span>
          Avg Wire Yield:{" "}
          <strong className="text-tertiary font-data-metric">
            {fmt(summary.avgAreaPerWireM2, 1)} m²
          </strong>
        </span>
      ),
      footerRight: <span>{wireCount} Wires Tracked</span>,
    },
    {
      label: "CALENDAR UTILIZATION",
      value: fmt(summary.utilizationPct, 1),
      unit: summary.utilizationPct !== null ? "%" : undefined,
      badgeText: "Σ H ÷ SPAN",
      badgeVariant: "secondary",
      subLabelLeft: "Avg Downtime Gap",
      subValueRight: `${fmt(summary.avgDowntimeH, 1)} h`,
      progressPercent: summary.utilizationPct ?? 0,
      progressColor: "bg-secondary",
      footerLeft: (
        <span>
          Total Downtime:{" "}
          <strong className="text-on-surface font-data-metric">
            {fmt(summary.totalDowntimeH, 1)} h
          </strong>
        </span>
      ),
      footerRight: <span>Non-negative gaps</span>,
    },
  ];

  const secondaryKpis: KPICardProps[] = [
    {
      label: "AVERAGE CYCLE TIME",
      value: fmt(summary.avgCycleTimeH, 2),
      unit: summary.avgCycleTimeH !== null ? "h" : undefined,
      badgeText: "Σ H ÷ OPS",
      badgeVariant: "secondary",
      subLabelLeft: "Total Runtime",
      subValueRight: `${fmt(summary.totalHours, 1)} h`,
      progressPercent:
        summary.avgCycleTimeH !== null
          ? Math.min(100, (summary.avgCycleTimeH / 30) * 100)
          : 0,
      progressColor: "bg-tertiary",
      footerLeft: <span>Completed Ops Only</span>,
      footerRight: <span>{summary.completedOperations} Runs</span>,
    },
    {
      label: "TOTAL SLABS PRODUCED",
      value: fmtInt(summary.totalSlabs),
      unit: summary.totalSlabs !== null ? "slabs" : undefined,
      badgeText: "Σ SLABS",
      badgeVariant: "success",
      subLabelLeft: "Loop Mismatch Ops",
      subValueRight: String(summary.loopMismatchCount),
      progressPercent: 100,
      progressColor: "bg-secondary",
      footerLeft: <span>Factor: 53 (Settings)</span>,
      footerRight: (
        <span className={summary.loopMismatchCount > 0 ? "text-amber-300" : "text-tertiary"}>
          {summary.loopMismatchCount} Note Mismatches
        </span>
      ),
    },
    {
      label: "AVG AREA PER OPERATION",
      value: fmt(summary.avgAreaPerOpM2, 2),
      unit: summary.avgAreaPerOpM2 !== null ? "m²" : undefined,
      badgeText: "AREA ÷ OPS",
      badgeVariant: "secondary",
      subLabelLeft: "Total Area",
      subValueRight: `${fmt(summary.totalAreaM2, 1)} m²`,
      progressPercent: 85,
      progressColor: "bg-primary",
      footerLeft: <span>L×W×H×53 / 10⁹</span>,
      footerRight: <span>True mm scale</span>,
    },
    {
      label: "AVG WIRE LIFE YIELD",
      value: fmt(summary.avgAreaPerWireM2, 2),
      unit: summary.avgAreaPerWireM2 !== null ? "m²/wire" : undefined,
      badgeText: `${wireCount} WIRES`,
      badgeVariant: "success",
      subLabelLeft: "Active Diamond Wires",
      subValueRight: String(wireCount),
      progressPercent: 80,
      progressColor: "bg-tertiary",
      footerLeft: <span>Mean of wire yields</span>,
      footerRight: <span>SQL view: wire_kpis</span>,
    },
    {
      label: "TOTAL WIRE CONSUMED",
      value: fmt(summary.totalWireUsedM, 1),
      unit: summary.totalWireUsedM !== null ? "m" : undefined,
      badgeText: "Σ COSTLINE",
      badgeVariant: "neutral",
      subLabelLeft: "Reversal Overhead",
      subValueRight: "0.2 min (12s)",
      progressPercent: 75,
      progressColor: "bg-secondary",
      footerLeft: <span>CostTime × AvgLine</span>,
      footerRight: <span>SQL view: operation_steps_calc</span>,
    },
    {
      label: "ENERGY INTENSITY",
      value: fmt(summary.energyPerM2Kwh, 2),
      unit: summary.energyPerM2Kwh !== null ? "kWh/m²" : undefined,
      badgeText: summary.energyPerM2Kwh !== null ? "METER DELTA" : "NO METER DIFF",
      badgeVariant: summary.energyPerM2Kwh !== null ? "success" : "neutral",
      subLabelLeft: "Formula",
      subValueRight: "(Next − Curr) ÷ Area",
      progressPercent:
        summary.energyPerM2Kwh !== null
          ? Math.min(100, (summary.energyPerM2Kwh / 15) * 100)
          : 0,
      progressColor: "bg-tertiary",
      footerLeft: <span>Positive deltas only</span>,
      footerRight: <span>Meter resets flagged</span>,
    },
    {
      label: "TOTAL DOWNTIME GAPS",
      value: fmt(summary.totalDowntimeH, 1),
      unit: summary.totalDowntimeH !== null ? "h" : undefined,
      badgeText: `AVG ${fmt(summary.avgDowntimeH, 1)}h`,
      badgeVariant: "warning",
      subLabelLeft: "Mean Gap Between Ops",
      subValueRight: `${fmt(summary.avgDowntimeH, 2)} h`,
      progressPercent: 60,
      progressColor: "bg-amber-400",
      footerLeft: <span>start − prev_end</span>,
      footerRight: <span>SQL view: downtime_gaps</span>,
    },
    {
      label: "DATA QUALITY SCORE",
      value: fmt(dqScore?.score_pct, 1),
      unit: dqScore?.score_pct !== null && dqScore?.score_pct !== undefined ? "%" : undefined,
      badgeText: `${dqScore?.open_checks ?? 0} OPEN CHECKS`,
      badgeVariant:
        (dqScore?.open_errors ?? 0) > 0
          ? "warning"
          : "secondary",
      subLabelLeft: "Open Errors / Checks",
      subValueRight: `${dqScore?.open_errors ?? 0} Err / ${dqScore?.open_checks ?? 0} Chk`,
      progressPercent: dqScore?.score_pct ?? 0,
      progressColor: "bg-secondary",
      footerLeft: <span>1 − (3E + C)/(3×Ops)</span>,
      footerRight: <span>{dqScore?.open_infos ?? 0} Info Notices</span>,
    },
  ];

  return (
    <TooltipProvider delayDuration={250}>
      <div className="space-y-space-md">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <span className="material-symbols-outlined text-[20px] text-secondary" aria-hidden="true">
              speed
            </span>
            <h2 className="font-headline-sm text-headline-sm font-semibold text-on-surface tracking-tight uppercase">
              Authoritative Production KPIs (Live SQL Views)
            </h2>
            <Badge variant="outline">
              {showAllKPIs ? "12 METRICS ACTIVE" : "4 PRIMARY METRICS"}
            </Badge>
          </div>

          <Button
            type="button"
            variant="secondary"
            size="sm"
            onClick={() => setShowAllKPIs((prev) => !prev)}
            aria-expanded={showAllKPIs}
          >
            <span className="material-symbols-outlined text-[15px] text-secondary" aria-hidden="true">
              {showAllKPIs ? "compress" : "expand"}
            </span>
            <span>{showAllKPIs ? "SHOW 4 PRIMARY" : "EXPAND ALL 12 KPIS"}</span>
          </Button>
        </div>

        <section
          aria-label="Primary Production KPIs"
          className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-space-md"
        >
          {primaryKpis.map((kpi, idx) => (
            <KPICard key={kpi.label + idx} card={kpi} isPrimary />
          ))}
        </section>

        {showAllKPIs && (
          <section
            aria-label="Secondary Production KPIs"
            className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-space-md pt-1"
          >
            {secondaryKpis.map((kpi, idx) => (
              <KPICard key={kpi.label + idx} card={kpi} isPrimary={false} />
            ))}
          </section>
        )}
      </div>
    </TooltipProvider>
  );
}

function KPICard({
  card,
  isPrimary,
}: {
  card: KPICardProps;
  isPrimary: boolean;
}) {
  const badgeVariant =
    card.badgeVariant === "success"
      ? "success"
      : card.badgeVariant === "secondary"
      ? "secondary"
      : card.badgeVariant === "warning"
      ? "warning"
      : "outline";

  return (
    <Card
      className={`p-5 flex flex-col justify-between relative overflow-hidden group hover:bg-surface-container-high hover:border-secondary/50 hover:-translate-y-0.5 hover:shadow-lg hover:shadow-primary/5 ${
        isPrimary
          ? "border-t-2 border-t-secondary/60"
          : "border-outline-variant/60"
      }`}
    >
      <div className="flex items-start justify-between gap-space-sm mb-3">
        <div className="min-w-0">
          <Tooltip>
            <TooltipTrigger asChild>
              <span className="font-label-sm text-label-sm uppercase text-outline tracking-wider block truncate cursor-help">
                {card.label}
              </span>
            </TooltipTrigger>
            <TooltipContent>{card.label}</TooltipContent>
          </Tooltip>
          <div className="font-data-display text-data-display text-on-surface mt-1.5 tracking-tight truncate">
            <span className="font-mono font-semibold text-secondary">{card.value}</span>
            {card.unit && (
              <span className="font-headline-sm text-headline-sm text-outline font-normal ml-1.5">
                {card.unit}
              </span>
            )}
          </div>
        </div>

        <Badge variant={badgeVariant} className="font-data-metric shrink-0">
          {card.badgeText}
        </Badge>
      </div>

      <div className="space-y-2 mt-2">
        <div className="flex items-center justify-between font-label-sm text-label-sm text-on-surface-variant">
          <span className="truncate">{card.subLabelLeft}</span>
          <span className="font-data-metric text-on-surface font-medium shrink-0 ml-1">
            {card.subValueRight}
          </span>
        </div>

        {card.progressPercent !== undefined && (
          <div
            role="progressbar"
            aria-valuenow={Math.round(Math.max(0, Math.min(100, card.progressPercent)))}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-label={card.label}
            className="w-full h-2 bg-surface-container-lowest rounded-full overflow-hidden flex"
          >
            <div
              className={`h-full ${card.progressColor || "bg-secondary"} transition-all duration-300 rounded-full`}
              style={{ width: `${Math.max(0, Math.min(100, card.progressPercent))}%` }}
            />
          </div>
        )}
      </div>

      <div className="mt-3 pt-2.5 border-t border-outline-variant/50 flex items-center justify-between font-label-sm text-[11px] text-outline">
        <span className="truncate">{card.footerLeft}</span>
        <span className="shrink-0 ml-1">{card.footerRight}</span>
      </div>
    </Card>
  );
}
