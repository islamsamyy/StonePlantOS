"use client";

import { useState } from "react";
import type { DashboardSummary, DataQualityScoreRow } from "@/lib/kpi";
import { fmt, fmtInt } from "@/lib/kpi";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { SectionHeader } from "./PageHeroBanner";
import { useLocale } from "@/app/components/LocaleProvider";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";

interface KPICardProps {
  id: string;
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
  const { t } = useLocale();
  const [showAllKPIs, setShowAllKPIs] = useState(false);

  const primaryKpis: KPICardProps[] = [
    {
      id: "totalArea",
      label: t("dash.kpi.totalArea.label"),
      icon: "layers",
      formulaHint: t("dash.kpi.totalArea.hint"),
      value: fmt(summary.totalAreaM2, 2),
      unit: summary.totalAreaM2 !== null ? "m²" : undefined,
      badgeText: t("dash.kpi.totalArea.badge", { count: summary.completedOperations }),
      badgeVariant: "secondary",
      subLabelLeft: t("dash.kpi.totalArea.sub"),
      subValueRight: `${fmt(summary.avgAreaPerOpM2, 2)} m²`,
      footerLeft: (
        <span>
          {t("dash.kpi.totalArea.footL")}{" "}
          <strong className="text-tertiary font-mono tabular-nums">
            {summary.runningOperations}
          </strong>
        </span>
      ),
      footerRight: <span>{t("dash.kpi.totalArea.footR", { count: fmtInt(summary.totalSlabs) })}</span>,
    },
    {
      id: "outputRate",
      label: t("dash.kpi.rate.label"),
      icon: "speed",
      formulaHint: t("dash.kpi.rate.hint"),
      value: fmt(summary.outputRateM2H, 2),
      unit: summary.outputRateM2H !== null ? "m²/h" : undefined,
      badgeText:
        summary.netActiveOutputRateM2H !== null
          ? t("dash.kpi.rate.badgeNet", { val: fmt(summary.netActiveOutputRateM2H, 1) })
          : t("dash.kpi.rate.badgeLive"),
      badgeVariant: "success",
      subLabelLeft: t("dash.kpi.rate.sub"),
      subValueRight: `${fmt(summary.activeCuttingHours ?? summary.totalHours, 1)} / ${fmt(summary.totalHours, 1)} h`,
      footerLeft: (
        <span>
          {t("dash.kpi.rate.footL")}{" "}
          <strong className="text-warning font-mono tabular-nums">
            {fmt(summary.inOpStopHours, 1)} h
          </strong>
        </span>
      ),
      footerRight: <span>{t("dash.kpi.rate.footR", { count: summary.inOpStopCount })}</span>,
    },
    {
      id: "wireConsumption",
      label: t("dash.kpi.wire.label"),
      icon: "cable",
      formulaHint: t("dash.kpi.wire.hint"),
      value: fmt(summary.wirePerM2, 2),
      unit: summary.wirePerM2 !== null ? "m/m²" : undefined,
      badgeText:
        summary.wirePerM2 !== null
          ? t("dash.kpi.wire.badgeCount", { count: wireCount })
          : t("dash.kpi.wire.badgeNeeds"),
      badgeVariant: summary.wirePerM2 !== null ? "success" : "neutral",
      subLabelLeft: t("dash.kpi.wire.sub"),
      subValueRight: `${fmt(summary.totalWireUsedM, 0)} m`,
      footerLeft: (
        <span>
          {t("dash.kpi.wire.footL")}{" "}
          <strong className="text-tertiary font-mono tabular-nums">
            {fmt(summary.avgAreaPerWireM2, 1)} m²
          </strong>
        </span>
      ),
      footerRight: <span>{t("dash.kpi.wire.footR")}</span>,
    },
    {
      id: "utilization",
      label: t("dash.kpi.util.label"),
      icon: "schedule",
      formulaHint: t("dash.kpi.util.hint"),
      value: fmt(summary.workingUtilizationPct ?? summary.utilizationPct, 1),
      unit:
        (summary.workingUtilizationPct ?? summary.utilizationPct) !== null
          ? "%"
          : undefined,
      badgeText:
        summary.utilizationPct !== null
          ? t("dash.kpi.util.badgeCal", { val: fmt(summary.utilizationPct, 1) })
          : t("dash.kpi.util.badgeUp"),
      badgeVariant: "secondary",
      subLabelLeft: t("dash.kpi.util.sub"),
      subValueRight: `${fmt(summary.avgMachineRestH, 1)} h (${summary.machineRestGapCount})`,
      progressPercent:
        summary.workingUtilizationPct ?? summary.utilizationPct ?? 0,
      progressColor: "bg-secondary",
      footerLeft: (
        <span>
          {t("dash.kpi.util.footL")}{" "}
          <strong className="text-on-surface font-mono tabular-nums">
            {fmt(summary.machineRestDowntimeH, 1)} h
          </strong>
        </span>
      ),
      footerRight: (
        <span>
          {t("dash.kpi.util.footR", {
            val: fmt(summary.holidayDowntimeH, 1),
            count: summary.holidayGapCount,
          })}
        </span>
      ),
    },
  ];

  const secondaryKpis: KPICardProps[] = [
    {
      id: "cycleTime",
      label: t("dash.kpi.cycle.label"),
      icon: "timer",
      formulaHint: t("dash.kpi.cycle.hint"),
      value: fmt(summary.avgCycleTimeH, 2),
      unit: summary.avgCycleTimeH !== null ? "h" : undefined,
      badgeText: t("dash.kpi.cycle.badge", { count: summary.completedOperations }),
      badgeVariant: "secondary",
      subLabelLeft: t("dash.kpi.cycle.sub"),
      subValueRight: `${fmt(summary.totalHours, 1)} h`,
      footerLeft: <span>{t("dash.kpi.cycle.footL")}</span>,
      footerRight: <span>{t("dash.kpi.cycle.footR")}</span>,
    },
    {
      id: "totalSlabs",
      label: t("dash.kpi.slabs.label"),
      icon: "view_module",
      formulaHint: t("dash.kpi.slabs.hint"),
      value: fmtInt(summary.totalSlabs),
      unit: summary.totalSlabs !== null ? t("dash.kpi.slabs.unit") : undefined,
      badgeText: t("dash.kpi.slabs.badge"),
      badgeVariant: "success",
      subLabelLeft: t("dash.kpi.slabs.sub"),
      subValueRight: String(summary.loopMismatchCount),
      footerLeft: <span>{t("dash.kpi.slabs.footL")}</span>,
      footerRight: (
        <span className={summary.loopMismatchCount > 0 ? "text-warning" : "text-tertiary"}>
          {t("dash.kpi.slabs.footR", { count: summary.loopMismatchCount })}
        </span>
      ),
    },
    {
      id: "avgArea",
      label: t("dash.kpi.avgArea.label"),
      icon: "crop_square",
      formulaHint: t("dash.kpi.avgArea.hint"),
      value: fmt(summary.avgAreaPerOpM2, 2),
      unit: summary.avgAreaPerOpM2 !== null ? "m²" : undefined,
      badgeText: t("dash.kpi.avgArea.badge"),
      badgeVariant: "secondary",
      subLabelLeft: t("dash.kpi.avgArea.sub"),
      subValueRight: `${fmt(summary.totalAreaM2, 1)} m²`,
      footerLeft: <span>{t("dash.kpi.avgArea.footL")}</span>,
      footerRight: <span>{t("dash.kpi.avgArea.footR")}</span>,
    },
    {
      id: "wireYield",
      label: t("dash.kpi.wireYield.label"),
      icon: "donut_large",
      formulaHint: t("dash.kpi.wireYield.hint"),
      value: fmt(summary.avgAreaPerWireM2, 2),
      unit: summary.avgAreaPerWireM2 !== null ? t("dash.kpi.wireYield.unit") : undefined,
      badgeText: t("dash.kpi.wireYield.badge", { count: wireCount }),
      badgeVariant: "success",
      subLabelLeft: t("dash.kpi.wireYield.sub"),
      subValueRight: String(wireCount),
      footerLeft: <span>{t("dash.kpi.wireYield.footL")}</span>,
      footerRight: <span>{t("dash.kpi.wireYield.footR")}</span>,
    },
    {
      id: "wireTotal",
      label: t("dash.kpi.wireTotal.label"),
      icon: "straighten",
      formulaHint: t("dash.kpi.wireTotal.hint"),
      value: fmt(summary.totalWireUsedM, 1),
      unit: summary.totalWireUsedM !== null ? "m" : undefined,
      badgeText: t("dash.kpi.wireTotal.badge"),
      badgeVariant: "neutral",
      subLabelLeft: t("dash.kpi.wireTotal.sub"),
      subValueRight: "0.2 min",
      footerLeft: <span>{t("dash.kpi.wireTotal.footL")}</span>,
      footerRight: <span>{t("dash.kpi.wireTotal.footR")}</span>,
    },
    {
      id: "energy",
      label: t("dash.kpi.energy.label"),
      icon: "bolt",
      formulaHint: t("dash.kpi.energy.hint"),
      value: fmt(summary.energyPerM2Kwh, 2),
      unit: summary.energyPerM2Kwh !== null ? "kWh/m²" : undefined,
      badgeText:
        summary.energyPerM2Kwh !== null
          ? t("dash.kpi.energy.badgeMetered")
          : t("dash.kpi.energy.badgeNoDiff"),
      badgeVariant: summary.energyPerM2Kwh !== null ? "success" : "neutral",
      subLabelLeft: t("dash.kpi.energy.sub"),
      subValueRight: t("dash.kpi.energy.subVal"),
      footerLeft: <span>{t("dash.kpi.energy.footL")}</span>,
      footerRight: <span>{t("dash.kpi.energy.footR")}</span>,
    },
    {
      id: "inOpStops",
      label: t("dash.kpi.inOpStops.label"),
      icon: "motion_photos_paused",
      formulaHint: t("dash.kpi.inOpStops.hint"),
      value: fmt(summary.inOpStopHours, 2),
      unit: summary.inOpStopHours !== null ? "h" : undefined,
      badgeText: t("dash.kpi.inOpStops.badge", { count: summary.inOpStopCount }),
      badgeVariant: summary.inOpStopCount > 0 ? "warning" : "success",
      subLabelLeft: t("dash.kpi.inOpStops.sub"),
      subValueRight: `${fmt(summary.inOpCuttingEfficiencyPct, 1)}%`,
      footerLeft: (
        <span>
          {t("dash.kpi.inOpStops.footL")} <strong>{fmt(summary.activeCuttingHours, 1)} h</strong>
        </span>
      ),
      footerRight: <span>{t("dash.kpi.inOpStops.footR")}</span>,
    },
    {
      id: "machineRest",
      label: t("dash.kpi.rest.label"),
      icon: "pause_circle",
      formulaHint: t("dash.kpi.rest.hint"),
      value: fmt(summary.machineRestDowntimeH, 1),
      unit: summary.machineRestDowntimeH !== null ? "h" : undefined,
      badgeText: t("dash.kpi.rest.badge", { val: fmt(summary.avgMachineRestH, 1) }),
      badgeVariant: "secondary",
      subLabelLeft: t("dash.kpi.rest.sub"),
      subValueRight: `${fmt(summary.holidayDowntimeH, 1)} h (${summary.holidayGapCount})`,
      footerLeft: <span>{t("dash.kpi.rest.footL", { count: summary.machineRestGapCount })}</span>,
      footerRight: <span>{t("dash.kpi.rest.footR")}</span>,
    },
    {
      id: "dataQuality",
      label: t("dash.kpi.dq.label"),
      icon: "verified",
      formulaHint: t("dash.kpi.dq.hint"),
      value: fmt(dqScore?.score_pct, 1),
      unit: dqScore?.score_pct !== null && dqScore?.score_pct !== undefined ? "%" : undefined,
      badgeText: t("dash.kpi.dq.badge", { count: dqScore?.open_checks ?? 0 }),
      badgeVariant: (dqScore?.open_errors ?? 0) > 0 ? "warning" : "secondary",
      subLabelLeft: t("dash.kpi.dq.sub"),
      subValueRight: t("dash.kpi.dq.subVal", {
        errors: dqScore?.open_errors ?? 0,
        checks: dqScore?.open_checks ?? 0,
      }),
      progressPercent: dqScore?.score_pct ?? 0,
      progressColor: "bg-secondary",
      footerLeft: <span>{t("dash.kpi.dq.footL")}</span>,
      footerRight: <span>{t("dash.kpi.dq.footR", { count: dqScore?.open_infos ?? 0 })}</span>,
    },
  ];

  return (
    <TooltipProvider delayDuration={200}>
      <div className="space-y-4">
        <SectionHeader
          icon="analytics"
          title={t("dash.kpi.title")}
          brandTag={t("dash.kpi.brandTag")}
          badge={
            <Badge variant="outline" className="text-[11px] font-medium">
              {showAllKPIs ? t("dash.kpi.metrics12") : t("dash.kpi.metrics4")}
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
              <span>
                {showAllKPIs ? t("dash.kpi.hideExtra") : t("dash.kpi.showExtra")}
              </span>
            </Button>
          }
        />

        <section
          aria-label={t("dash.kpi.primaryAria")}
          className="grid grid-cols-1 md:grid-cols-2 2xl:grid-cols-4 gap-5"
        >
          {primaryKpis.map((kpi) => (
            <KPICard key={kpi.id} card={kpi} isPrimary formulaAria={t("dash.kpi.formulaAria", { label: kpi.label })} />
          ))}
        </section>

        {showAllKPIs && (
          <section
            aria-label={t("dash.kpi.additionalAria")}
            className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4 pt-1"
          >
            {secondaryKpis.map((kpi) => (
              <KPICard key={kpi.id} card={kpi} isPrimary={false} formulaAria={t("dash.kpi.formulaAria", { label: kpi.label })} />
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
  formulaAria,
}: {
  card: KPICardProps;
  isPrimary: boolean;
  formulaAria: string;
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
                aria-label={formulaAria}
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
        <div className="flex items-baseline gap-2" dir="ltr">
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
          <span className="font-mono tabular-nums text-on-surface font-medium ms-2" dir="ltr">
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
          <span className="shrink-0 ms-2">{card.footerRight}</span>
        </div>
      </div>
    </Card>
  );
}
