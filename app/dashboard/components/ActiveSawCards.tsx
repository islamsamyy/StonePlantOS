"use client";

import { useState } from "react";
import Link from "next/link";
import type { OperationKpiRow, PlanVsActualRow } from "@/lib/kpi";
import { fmt, fmtDate } from "@/lib/kpi";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { SectionHeader } from "./PageHeroBanner";
import { useLocale } from "@/app/components/LocaleProvider";
import { translateStatus } from "@/lib/i18n";

export default function ActiveSawCards({
  operations,
  planMap,
}: {
  operations: OperationKpiRow[];
  planMap: Record<number, PlanVsActualRow>;
}) {
  const { locale, t } = useLocale();
  const [filter, setFilter] = useState<"ALL" | "RUNNING" | "COMPLETED" | "ABORTED">("ALL");

  const sorted = [...operations]
    .sort((a, b) => {
      if (a.status === "running" && b.status !== "running") return -1;
      if (a.status !== "running" && b.status === "running") return 1;
      return (b.operation_id ?? 0) - (a.operation_id ?? 0);
    })
    .slice(0, 8);

  const filtered = sorted.filter((op) => {
    if (filter === "RUNNING") return op.status === "running";
    if (filter === "COMPLETED") return op.status === "completed";
    if (filter === "ABORTED") return op.status === "aborted";
    return true;
  });

  const runningCount = sorted.filter((o) => o.status === "running").length;
  const completedCount = sorted.filter((o) => o.status === "completed").length;
  const abortedCount = sorted.filter((o) => o.status === "aborted").length;

  return (
    <section aria-label={t("dash.saws.title")} className="space-y-space-md">
      <SectionHeader
        icon="precision_manufacturing"
        title={t("dash.saws.title")}
        brandTag={t("dash.saws.brandTag")}
        badge={
          <Badge variant="outline" className="text-[11px] font-medium">
            {t("dash.saws.shown", { count: filtered.length })}
          </Badge>
        }
        rightSlot={
          <Tabs
            value={filter}
            onValueChange={(v) => setFilter(v as "ALL" | "RUNNING" | "COMPLETED" | "ABORTED")}
          >
            <TabsList aria-label={t("dash.saws.title")}>
              <TabsTrigger value="ALL">
                {t("dash.saws.filterAll", { count: sorted.length })}
              </TabsTrigger>
              <TabsTrigger
                value="RUNNING"
                className="data-[state=active]:bg-amber-500 data-[state=active]:text-white"
              >
                <span className="w-1.5 h-1.5 rounded-full bg-amber-500 data-[state=active]:bg-white" aria-hidden="true" />
                {t("dash.saws.filterRunning", { count: runningCount })}
              </TabsTrigger>
              <TabsTrigger
                value="COMPLETED"
                className="data-[state=active]:bg-tertiary data-[state=active]:text-on-tertiary"
              >
                <span className="w-1.5 h-1.5 rounded-full bg-tertiary" aria-hidden="true" />
                {t("dash.saws.filterCompleted", { count: completedCount })}
              </TabsTrigger>
              {abortedCount > 0 && (
                <TabsTrigger
                  value="ABORTED"
                  className="data-[state=active]:bg-error data-[state=active]:text-on-error"
                >
                  <span className="w-1.5 h-1.5 rounded-full bg-error" aria-hidden="true" />
                  {t("dash.saws.filterAborted", { count: abortedCount })}
                </TabsTrigger>
              )}
            </TabsList>
          </Tabs>
        }
      />

      {filtered.length === 0 ? (
        <Card className="p-8 text-center text-on-surface-variant font-body-md">
          {t("dash.saws.empty")}
        </Card>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-space-md">
          {filtered.map((op) => {
            const opId = op.operation_id ?? 0;
            const isRunning = op.status === "running";
            const isAborted = op.status === "aborted";
            const plan = planMap[opId];
            const progressPct = isRunning
              ? Math.min(99, Math.max(5, Math.round(plan?.time_pct ?? 15)))
              : isAborted
                ? Math.min(95, Math.max(10, Math.round(plan?.time_pct ?? 50)))
                : 100;

            return (
              <div
                key={opId}
                className={`bg-surface-container rounded-xl p-5 flex flex-col justify-between space-y-space-md relative transition-all duration-200 shadow-md hover:shadow-xl hover:shadow-primary/5 hover:-translate-y-0.5 hover:border-secondary/60 ${
                  isRunning
                    ? "border border-amber-400/50 ring-1 ring-amber-400/15"
                    : isAborted
                      ? "border border-error/50 ring-1 ring-error/15"
                      : "border border-outline-variant/70"
                }`}
              >
                <div className="flex items-start justify-between border-b border-outline-variant/60 pb-space-sm">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-headline-md text-headline-md text-on-surface font-mono" dir="ltr">
                        OP #{opId}
                      </span>
                      <span className="font-label-sm text-label-sm text-outline font-data-metric" dir="ltr">
                        {op.machine_code ?? "MWS-01"}
                      </span>
                    </div>
                    <p className="font-body-sm text-body-sm text-on-surface-variant mt-0.5 truncate font-mono" dir="ltr">
                      {fmtDate(op.started_at)}
                    </p>
                  </div>

                  {isRunning ? (
                    <span className="px-2 py-0.5 rounded bg-warning-container text-warning font-label-sm text-label-sm flex items-center gap-1.5 border border-warning/35 font-semibold">
                      <span className="w-1.5 h-1.5 rounded-full bg-amber-500 animate-pulse" />
                      {translateStatus("running", locale)}
                    </span>
                  ) : isAborted ? (
                    <span className="px-2 py-0.5 rounded bg-error/15 text-error font-label-sm text-label-sm flex items-center gap-1.5 border border-error/35 font-semibold">
                      <span className="w-1.5 h-1.5 rounded-full bg-error" />
                      {translateStatus("aborted", locale)}
                    </span>
                  ) : (
                    <span className="px-2 py-0.5 rounded bg-tertiary/15 text-tertiary font-label-sm text-label-sm flex items-center gap-1.5 font-semibold border border-tertiary/30">
                      <span className="w-1.5 h-1.5 rounded-full bg-tertiary" />
                      {translateStatus("completed", locale)}
                    </span>
                  )}
                </div>

                <div className="bg-surface-container-lowest/80 rounded p-space-sm space-y-1.5 border border-outline-variant/40">
                  <div className="flex items-center justify-between font-label-sm text-label-sm">
                    <span className="text-secondary font-semibold truncate">
                      {op.stone_names || (plan ? t("dash.saws.nativeJob") : "—")}
                    </span>
                    <span className="font-data-metric text-on-surface font-mono">
                      {t("dash.saws.block")} {op.block_nos || (plan?.cutting_number ?? "—")}
                    </span>
                  </div>

                  <div className="font-data-metric text-body-sm text-on-surface-variant flex items-center justify-between font-mono">
                    <span>
                      {t("dash.saws.area")}{" "}
                      <strong className="text-secondary" dir="ltr">
                        {fmt(op.area_m2 ?? plan?.planned_area_m2, 2, "m²")}
                      </strong>
                    </span>
                    <span>
                      {t("dash.saws.slabs")}{" "}
                      <strong className="text-on-surface">
                        {op.slabs ?? plan?.max_slices ?? "—"}
                      </strong>
                    </span>
                  </div>
                </div>

                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-medium text-outline">
                      {isRunning ? t("dash.saws.planProgress") : t("dash.saws.cutDuration")}
                    </span>
                    <span className="text-base font-semibold font-mono tabular-nums text-secondary">
                      {isRunning ? (
                        <>
                          <span dir="ltr">{fmt(plan?.planned_hours, 1)} h</span>{" "}
                          <span className="font-sans text-xs font-medium text-outline">
                            {t("dash.saws.hPlan").replace(/^h\s*/i, "")}
                          </span>
                        </>
                      ) : (
                        <span dir="ltr">{fmt(op.hours, 2, "h")}</span>
                      )}
                    </span>
                  </div>

                  <div className="w-full h-2 bg-surface-container-lowest rounded-full overflow-hidden">
                    <div
                      className={`h-full ${
                        isRunning ? "bg-amber-400" : isAborted ? "bg-error" : "bg-tertiary"
                      }`}
                      style={{ width: `${progressPct}%` }}
                    />
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-1 bg-surface-container-low rounded-lg p-2.5 text-center border border-outline-variant/40 font-mono">
                  <div>
                    <span className="font-sans text-[11px] text-outline block">
                      {t("dash.saws.rate")}
                    </span>
                    <span className="text-sm font-semibold tabular-nums text-on-surface">
                      {fmt(op.rate_m2_h, 2)}
                    </span>
                    <span className="text-[10px] text-outline block">m²/h</span>
                  </div>
                  <div className="border-x border-outline-variant/40 px-1">
                    <span className="font-sans text-[11px] text-outline block">
                      {t("dash.saws.wireUse")}
                    </span>
                    <span className="text-sm font-semibold tabular-nums text-tertiary">
                      {fmt(op.line_m, 0)}
                    </span>
                    <span className="text-[10px] text-outline block">m</span>
                  </div>
                  <div>
                    <span className="font-sans text-[11px] text-outline block">
                      {t("dash.saws.wear")}
                    </span>
                    <span className="text-sm font-semibold tabular-nums text-secondary">
                      {fmt(
                        op.line_per_m2 ??
                          (plan?.planned_line_cost_m && op.area_m2 && op.area_m2 > 0
                            ? plan.planned_line_cost_m / op.area_m2
                            : plan?.planned_line_cost_avg_m_m2),
                        2
                      )}
                    </span>
                    <span className="text-[10px] text-outline block">m/m²</span>
                  </div>
                </div>

                <div className="pt-2 border-t border-outline-variant/40 flex items-center justify-between font-label-sm text-[11px]">
                  <span className="font-mono text-outline truncate max-w-[140px]">
                    {t("dash.saws.wire")} {op.wire_serial ?? "—"}
                  </span>
                  <Link
                    href={`/dashboard/operations/${opId}`}
                    className="px-2.5 py-1 rounded bg-surface-container-high hover:bg-surface-variant text-secondary font-semibold flex items-center gap-1 transition-colors"
                  >
                    <span>{t("dash.saws.inspect")}</span>
                    <span className="material-symbols-outlined text-[13px] rtl:rotate-180">
                      arrow_forward
                    </span>
                  </Link>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
