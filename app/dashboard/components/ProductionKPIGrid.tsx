"use client";

import { useState } from "react";
import type { DashboardSummary, DataQualityScoreRow } from "@/lib/kpi";
import { fmt, fmtInt } from "@/lib/kpi";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { SectionHeader } from "./PageHeroBanner";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";

interface KPICardProps {
  label: string;
  icon: string;
  formulaHint: string;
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
  const [showAllKPIs, setShowAllKPIs] = useState(false);

  const primaryKpis: KPICardProps[] = [
    {
      label: "Total Sawn Area",
      icon: "layers",
      formulaHint: "Sum of sawn marble area across completed and active cuts: L(m) × W(m) × H(m) × 52",
      value: fmt(summary.totalAreaM2, 2),
      unit: summary.totalAreaM2 !== null ? "m²" : undefined,
      badgeText: `${summary.completedOperations} Completed`,
      badgeVariant: "secondary",
      subLabelLeft: "Avg area per cut",
      subValueRight: `${fmt(summary.avgAreaPerOpM2, 2)} m²`,
      footerLeft: (
        <span>
          Active runs:{" "}
          <strong className="text-tertiary font-mono tabular-nums">
            {summary.runningOperations}
          </strong>
        </span>
      ),
      footerRight: <span>{fmtInt(summary.totalSlabs)} total slabs</span>,
    },
    {
      label: "Cutting Output Rate",
      icon: "speed",
      formulaHint:
        "Total sawn area divided by cutting hours (Net active speed excludes in-operation 0-velocity pauses)",
      value: fmt(summary.outputRateM2H, 2),
      unit: summary.outputRateM2H !== null ? "m²/h" : undefined,
      badgeText:
        summary.netActiveOutputRateM2H !== null
          ? `Net ${fmt(summary.netActiveOutputRateM2H, 1)} m²/h`
          : "Live Speed",
      badgeVariant: "success",
      subLabelLeft: "Active cutting / Elapsed",
      subValueRight: `${fmt(summary.activeCuttingHours ?? summary.totalHours, 1)} / ${fmt(summary.totalHours, 1)} h`,
      footerLeft: (
        <span>
          In-op stops:{" "}
          <strong className="text-warning font-mono tabular-nums">
            {fmt(summary.inOpStopHours, 1)} h
          </strong>
        </span>
      ),
      footerRight: <span>{summary.inOpStopCount} pauses in cuts</span>,
    },
    {
      label: "Wire Consumption",
      icon: "cable",
      formulaHint: "Total diamond wire meters consumed divided by sawn area (m/m²)",
      value: fmt(summary.wirePerM2, 2),
      unit: summary.wirePerM2 !== null ? "m/m²" : undefined,
      badgeText: summary.wirePerM2 !== null ? `${wireCount} Wires` : "Needs Steps",
      badgeVariant: summary.wirePerM2 !== null ? "success" : "neutral",
      subLabelLeft: "Total wire used",
      subValueRight: `${fmt(summary.totalWireUsedM, 0)} m`,
      footerLeft: (
        <span>
          Avg spool yield:{" "}
          <strong className="text-tertiary font-mono tabular-nums">
            {fmt(summary.avgAreaPerWireM2, 1)} m²
          </strong>
        </span>
      ),
      footerRight: <span>Diamond wire wear</span>,
    },
    {
      label: "Machine Utilization",
      icon: "schedule",
      formulaHint:
        "Working utilization excludes multi-day holiday gaps (≥24h), separating machine rest/setup (<24h) from off-shift holidays",
      value: fmt(summary.workingUtilizationPct ?? summary.utilizationPct, 1),
      unit:
        (summary.workingUtilizationPct ?? summary.utilizationPct) !== null
          ? "%"
          : undefined,
      badgeText:
        summary.utilizationPct !== null
          ? `Calendar ${fmt(summary.utilizationPct, 1)}%`
          : "Uptime",
      badgeVariant: "secondary",
      subLabelLeft: "Machine rest (avg)",
      subValueRight: `${fmt(summary.avgMachineRestH, 1)} h (${summary.machineRestGapCount})`,
      progressPercent:
        summary.workingUtilizationPct ?? summary.utilizationPct ?? 0,
      progressColor: "bg-secondary",
      footerLeft: (
        <span>
          Rest:{" "}
          <strong className="text-on-surface font-mono tabular-nums">
            {fmt(summary.machineRestDowntimeH, 1)} h
          </strong>
        </span>
      ),
      footerRight: (
        <span>
          Fri / Holidays: {fmt(summary.holidayDowntimeH, 1)} h ({summary.holidayGapCount})
        </span>
      ),
    },
  ];

  const secondaryKpis: KPICardProps[] = [
    {
      label: "Average Cycle Time",
      icon: "timer",
      formulaHint: "Mean cutting duration per operation (Σ Hours ÷ Operations)",
      value: fmt(summary.avgCycleTimeH, 2),
      unit: summary.avgCycleTimeH !== null ? "h" : undefined,
      badgeText: `${summary.completedOperations} Runs`,
      badgeVariant: "secondary",
      subLabelLeft: "Total runtime",
      subValueRight: `${fmt(summary.totalHours, 1)} h`,
      footerLeft: <span>Per cut average</span>,
      footerRight: <span>Completed runs</span>,
    },
    {
      label: "Total Slabs Produced",
      icon: "view_module",
      formulaHint: "Total marble slabs cut across all operations (Slab factor: 52)",
      value: fmtInt(summary.totalSlabs),
      unit: summary.totalSlabs !== null ? "slabs" : undefined,
      badgeText: "Production",
      badgeVariant: "success",
      subLabelLeft: "Loop mismatches",
      subValueRight: String(summary.loopMismatchCount),
      footerLeft: <span>Slab factor: 52</span>,
      footerRight: (
        <span className={summary.loopMismatchCount > 0 ? "text-warning" : "text-tertiary"}>
          {summary.loopMismatchCount} note mismatches
        </span>
      ),
    },
    {
      label: "Avg Area per Cut",
      icon: "crop_square",
      formulaHint: "Mean sawn marble area per operation",
      value: fmt(summary.avgAreaPerOpM2, 2),
      unit: summary.avgAreaPerOpM2 !== null ? "m²" : undefined,
      badgeText: "Block Yield",
      badgeVariant: "secondary",
      subLabelLeft: "Total area",
      subValueRight: `${fmt(summary.totalAreaM2, 1)} m²`,
      footerLeft: <span>Standardized mm scale</span>,
      footerRight: <span>Per operation</span>,
    },
    {
      label: "Avg Wire Life Yield",
      icon: "donut_large",
      formulaHint: "Average cumulative area sawn per diamond wire spool",
      value: fmt(summary.avgAreaPerWireM2, 2),
      unit: summary.avgAreaPerWireM2 !== null ? "m²/wire" : undefined,
      badgeText: `${wireCount} Spools`,
      badgeVariant: "success",
      subLabelLeft: "Tracked spools",
      subValueRight: String(wireCount),
      footerLeft: <span>Mean spool yield</span>,
      footerRight: <span>Lifetime output</span>,
    },
    {
      label: "Total Wire Consumed",
      icon: "straighten",
      formulaHint: "Cumulative diamond wire meters consumed across all cutting steps",
      value: fmt(summary.totalWireUsedM, 1),
      unit: summary.totalWireUsedM !== null ? "m" : undefined,
      badgeText: "Step Log",
      badgeVariant: "neutral",
      subLabelLeft: "Reversal overhead",
      subValueRight: "0.2 min",
      footerLeft: <span>Integrated step usage</span>,
      footerRight: <span>All operations</span>,
    },
    {
      label: "Energy Intensity",
      icon: "bolt",
      formulaHint: "Electricity consumed per square meter cut: (Next Meter − Current Meter) ÷ Area",
      value: fmt(summary.energyPerM2Kwh, 2),
      unit: summary.energyPerM2Kwh !== null ? "kWh/m²" : undefined,
      badgeText: summary.energyPerM2Kwh !== null ? "Metered" : "No Meter Diff",
      badgeVariant: summary.energyPerM2Kwh !== null ? "success" : "neutral",
      subLabelLeft: "Measurement",
      subValueRight: "Positive meter deltas",
      footerLeft: <span>Per m² sawn</span>,
      footerRight: <span>Resets excluded</span>,
    },
    {
      label: "In-Operation Stops (Speed = 0)",
      icon: "motion_photos_paused",
      formulaHint:
        "Stoppages inside active operations when machine sheet velocity drops to 0 (توقف أثناء العملية)",
      value: fmt(summary.inOpStopHours, 2),
      unit: summary.inOpStopHours !== null ? "h" : undefined,
      badgeText: `${summary.inOpStopCount} Stops`,
      badgeVariant: summary.inOpStopCount > 0 ? "warning" : "success",
      subLabelLeft: "Active cutting efficiency",
      subValueRight: `${fmt(summary.inOpCuttingEfficiencyPct, 1)}%`,
      footerLeft: (
        <span>
          Active cut: <strong>{fmt(summary.activeCuttingHours, 1)} h</strong>
        </span>
      ),
      footerRight: <span>During operation</span>,
    },
    {
      label: "Machine Rest & Downtime",
      icon: "pause_circle",
      formulaHint:
        "Countable inter-operation downtime (block loading, setup, stops), excluding Friday 00:00 → Saturday 08:00 AM off-shift and tagged holidays (راحة وتوقفات المكنة)",
      value: fmt(summary.machineRestDowntimeH, 1),
      unit: summary.machineRestDowntimeH !== null ? "h" : undefined,
      badgeText: `Avg ${fmt(summary.avgMachineRestH, 1)}h`,
      badgeVariant: "secondary",
      subLabelLeft: "Friday & holidays excluded",
      subValueRight: `${fmt(summary.holidayDowntimeH, 1)} h (${summary.holidayGapCount})`,
      footerLeft: <span>{summary.machineRestGapCount} countable gaps</span>,
      footerRight: <span>Fri → Sat 08:00 off</span>,
    },
    {
      label: "Data Quality Score",
      icon: "verified",
      formulaHint: "Validation pass rate: 1 − (3 × Open Errors + Open Checks) ÷ (3 × Operations)",
      value: fmt(dqScore?.score_pct, 1),
      unit: dqScore?.score_pct !== null && dqScore?.score_pct !== undefined ? "%" : undefined,
      badgeText: `${dqScore?.open_checks ?? 0} Open`,
      badgeVariant: (dqScore?.open_errors ?? 0) > 0 ? "warning" : "secondary",
      subLabelLeft: "Open errors / checks",
      subValueRight: `${dqScore?.open_errors ?? 0} Err · ${dqScore?.open_checks ?? 0} Chk`,
      progressPercent: dqScore?.score_pct ?? 0,
      progressColor: "bg-secondary",
      footerLeft: <span>Automated log checks</span>,
      footerRight: <span>{dqScore?.open_infos ?? 0} info notices</span>,
    },
  ];

  return (
    <TooltipProvider delayDuration={200}>
      <div className="space-y-4">
        <SectionHeader
          icon="analytics"
          title="Production Overview"
          brandTag="PLANT TELEMETRY"
          badge={
            <Badge variant="outline" className="text-[11px] font-medium">
              {showAllKPIs ? "12 metrics" : "4 key metrics"}
            </Badge>
          }
          rightSlot={
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={() => setShowAllKPIs((prev) => !prev)}
              aria-expanded={showAllKPIs}
              className="h-9 px-3.5 text-xs font-medium"
            >
              <span
                className="material-symbols-outlined text-[16px] text-secondary"
                aria-hidden="true"
              >
                {showAllKPIs ? "unfold_less" : "unfold_more"}
              </span>
              <span>{showAllKPIs ? "Hide Extra Metrics" : "Show 8 More Metrics"}</span>
            </Button>
          }
        />

        <section
          aria-label="Primary Production KPIs"
          className="grid grid-cols-1 md:grid-cols-2 2xl:grid-cols-4 gap-5"
        >
          {primaryKpis.map((kpi) => (
            <KPICard key={kpi.label} card={kpi} isPrimary />
          ))}
        </section>

        {showAllKPIs && (
          <section
            aria-label="Additional Production KPIs"
            className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4 pt-1"
          >
            {secondaryKpis.map((kpi) => (
              <KPICard key={kpi.label} card={kpi} isPrimary={false} />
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
      className={`flex flex-col justify-between relative overflow-hidden transition-all duration-200 hover:bg-surface-container-high hover:border-secondary/50 hover:-translate-y-0.5 hover:shadow-lg hover:shadow-primary/5 ${
        isPrimary
          ? "p-6 min-h-[178px] border-t-2 border-t-secondary/70"
          : "p-5 min-h-[148px] border-outline-variant/60"
      }`}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-2 min-w-0">
          <div
            className={`rounded-lg bg-surface-container-high/80 border border-outline-variant/50 flex items-center justify-center shrink-0 text-secondary ${
              isPrimary ? "w-8 h-8" : "w-7 h-7"
            }`}
          >
            <span
              className={`material-symbols-outlined ${isPrimary ? "text-[18px]" : "text-[16px]"}`}
              aria-hidden="true"
            >
              {card.icon}
            </span>
          </div>
          <span className="text-[13px] font-medium text-on-surface-variant leading-snug">
            {card.label}
          </span>
          <Tooltip>
            <TooltipTrigger asChild>
              <button
                type="button"
                aria-label={`Formula for ${card.label}`}
                className="text-outline/70 hover:text-secondary transition-colors shrink-0"
              >
                <span className="material-symbols-outlined text-[15px]">info</span>
              </button>
            </TooltipTrigger>
            <TooltipContent className="max-w-xs text-xs leading-relaxed">
              {card.formulaHint}
            </TooltipContent>
          </Tooltip>
        </div>

        <Badge variant={badgeVariant} className="shrink-0 text-[11px] font-medium">
          {card.badgeText}
        </Badge>
      </div>

      <div className="my-3">
        <div className="flex items-baseline gap-2">
          <span
            className={`font-mono font-bold tabular-nums tracking-tight text-secondary leading-none ${
              isPrimary ? "text-[38px] sm:text-[42px]" : "text-[28px] sm:text-[32px]"
            }`}
          >
            {card.value}
          </span>
          {card.unit && (
            <span
              className={`font-sans text-on-surface-variant font-medium ${
                isPrimary ? "text-base" : "text-sm"
              }`}
            >
              {card.unit}
            </span>
          )}
        </div>
      </div>

      <div className="space-y-2.5">
        <div className="flex items-center justify-between text-[13px] text-on-surface-variant">
          <span>{card.subLabelLeft}</span>
          <span className="font-mono tabular-nums text-on-surface font-medium ml-2">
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

        <div className="pt-2.5 border-t border-outline-variant/40 flex items-center justify-between text-[12px] text-outline">
          <span className="truncate">{card.footerLeft}</span>
          <span className="shrink-0 ml-2">{card.footerRight}</span>
        </div>
      </div>
    </Card>
  );
}
