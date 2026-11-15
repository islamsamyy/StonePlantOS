"use client";

import { useState } from "react";
import Link from "next/link";
import type { OperationKpiRow, PlanVsActualRow } from "@/lib/kpi";
import { fmt, fmtDate } from "@/lib/kpi";

export default function ActiveSawCards({
  operations,
  planMap,
}: {
  operations: OperationKpiRow[];
  planMap: Record<number, PlanVsActualRow>;
}) {
  const [filter, setFilter] = useState<"ALL" | "RUNNING" | "COMPLETED">("ALL");

  // Show running operations first, then most recent completed operations (up to 8 cards)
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
    return true;
  });

  const runningCount = sorted.filter((o) => o.status === "running").length;
  const completedCount = sorted.filter((o) => o.status === "completed").length;

  return (
    <section className="space-y-space-sm">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-space-xs">
        <div className="flex items-center gap-2">
          <span className="material-symbols-outlined text-[18px] text-secondary">
            precision_manufacturing
          </span>
          <h2 className="font-headline-sm text-headline-sm text-on-surface tracking-tight uppercase">
            Latest &amp; Active Saw Runs (`operation_kpis`)
          </h2>
          <span className="font-label-sm text-label-sm bg-surface-container-high px-2 py-0.5 rounded text-outline font-data-metric">
            {filtered.length} RUNS DISPLAYED
          </span>
        </div>

        <div className="flex items-center gap-1.5 bg-surface-container-low p-1 rounded border border-outline-variant/60 font-label-sm text-label-sm">
          <button
            type="button"
            onClick={() => setFilter("ALL")}
            className={`px-2 py-0.5 rounded transition-colors ${
              filter === "ALL"
                ? "bg-secondary text-on-secondary font-semibold"
                : "text-on-surface-variant hover:text-on-surface"
            }`}
          >
            All ({sorted.length})
          </button>
          <button
            type="button"
            onClick={() => setFilter("RUNNING")}
            className={`flex items-center gap-1 px-2 py-0.5 rounded transition-colors ${
              filter === "RUNNING"
                ? "bg-amber-400 text-black font-semibold"
                : "text-on-surface-variant hover:text-on-surface"
            }`}
          >
            <span className="w-1.5 h-1.5 rounded-full bg-amber-400" />
            Running ({runningCount})
          </button>
          <button
            type="button"
            onClick={() => setFilter("COMPLETED")}
            className={`flex items-center gap-1 px-2 py-0.5 rounded transition-colors ${
              filter === "COMPLETED"
                ? "bg-tertiary text-black font-semibold"
                : "text-on-surface-variant hover:text-on-surface"
            }`}
          >
            <span className="w-1.5 h-1.5 rounded-full bg-tertiary" />
            Completed ({completedCount})
          </button>
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="bg-surface-container rounded-lg p-6 text-center text-outline border border-outline-variant/60">
          No operations match the selected status filter.
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-space-md">
          {filtered.map((op) => {
            const opId = op.operation_id ?? 0;
            const isRunning = op.status === "running";
            const plan = planMap[opId];
            const progressPct = isRunning
              ? Math.min(99, Math.max(5, Math.round(plan?.time_pct ?? 15)))
              : 100;

            return (
              <div
                key={opId}
                className={`bg-surface-container rounded-xl p-5 flex flex-col justify-between space-y-space-md relative transition-all duration-200 shadow-md hover:shadow-xl hover:shadow-primary/5 hover:-translate-y-0.5 hover:border-secondary/60 ${
                  isRunning
                    ? "border border-amber-400/50 ring-1 ring-amber-400/15"
                    : "border border-outline-variant/70"
                }`}
              >
                <div className="flex items-start justify-between border-b border-outline-variant/60 pb-space-sm">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-headline-md text-headline-md text-on-surface font-mono">
                        OP #{opId}
                      </span>
                      <span className="font-label-sm text-label-sm text-outline font-data-metric">
                        {op.machine_code ?? "MWS-01"}
                      </span>
                    </div>
                    <p className="font-body-sm text-body-sm text-on-surface-variant mt-0.5 truncate font-mono">
                      {fmtDate(op.started_at)}
                    </p>
                  </div>

                  {isRunning ? (
                    <span className="px-2 py-0.5 rounded bg-amber-400/10 text-amber-300 font-label-sm text-label-sm flex items-center gap-1.5 border border-amber-400/30">
                      <span className="w-1.5 h-1.5 rounded-full bg-amber-400 animate-pulse" />
                      RUNNING
                    </span>
                  ) : (
                    <span className="px-2 py-0.5 rounded bg-tertiary/15 text-tertiary font-label-sm text-label-sm flex items-center gap-1.5 font-semibold border border-tertiary/30">
                      <span className="w-1.5 h-1.5 rounded-full bg-tertiary" />
                      COMPLETED
                    </span>
                  )}
                </div>

                <div className="bg-surface-container-lowest/80 rounded p-space-sm space-y-1.5 border border-outline-variant/40">
                  <div className="flex items-center justify-between font-label-sm text-label-sm">
                    <span className="text-secondary font-semibold truncate">
                      {op.stone_names || (plan ? "Native Machine Job" : "—")}
                    </span>
                    <span className="font-data-metric text-on-surface font-mono">
                      Block: {op.block_nos || (plan?.cutting_number ?? "—")}
                    </span>
                  </div>

                  <div className="font-data-metric text-body-sm text-on-surface-variant flex items-center justify-between font-mono">
                    <span>
                      Area:{" "}
                      <strong className="text-secondary">
                        {fmt(op.area_m2 ?? plan?.planned_area_m2, 2, "m²")}
                      </strong>
                    </span>
                    <span>
                      Slabs:{" "}
                      <strong className="text-on-surface">
                        {op.slabs ?? plan?.max_slices ?? "—"}
                      </strong>
                    </span>
                  </div>
                </div>

                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <span className="font-label-sm text-label-sm text-outline uppercase">
                      {isRunning ? "PLAN PROGRESS" : "CUT DURATION"}
                    </span>
                    <span className="font-data-metric text-headline-sm font-mono text-secondary">
                      {isRunning
                        ? `${fmt(plan?.planned_hours, 1, "h plan")}`
                        : fmt(op.hours, 2, "h")}
                    </span>
                  </div>

                  <div className="w-full h-2 bg-surface-container-lowest rounded-full overflow-hidden">
                    <div
                      className={`h-full ${
                        isRunning ? "bg-amber-400" : "bg-tertiary"
                      }`}
                      style={{ width: `${progressPct}%` }}
                    />
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-1 bg-surface-container-low rounded p-2 text-center border border-outline-variant/40 font-mono">
                  <div>
                    <span className="font-label-sm text-[10px] text-outline uppercase block">
                      RATE
                    </span>
                    <span className="text-data-metric text-on-surface">
                      {fmt(op.rate_m2_h, 2)}
                    </span>
                    <span className="text-[10px] text-outline block">m²/h</span>
                  </div>
                  <div className="border-x border-outline-variant/40 px-1">
                    <span className="font-label-sm text-[10px] text-outline uppercase block">
                      WIRE USE
                    </span>
                    <span className="text-data-metric text-tertiary">
                      {fmt(op.line_m, 0)}
                    </span>
                    <span className="text-[10px] text-outline block">m</span>
                  </div>
                  <div>
                    <span className="font-label-sm text-[10px] text-outline uppercase block">
                      CONSUMPTION
                    </span>
                    <span className="text-data-metric text-secondary">
                      {fmt(op.line_per_m2 ?? plan?.planned_line_cost_avg_m_m2, 2)}
                    </span>
                    <span className="text-[10px] text-outline block">m/m²</span>
                  </div>
                </div>

                <div className="pt-2 border-t border-outline-variant/40 flex items-center justify-between font-label-sm text-[11px]">
                  <span className="font-mono text-outline truncate max-w-[140px]">
                    Wire: {op.wire_serial ?? "—"}
                  </span>
                  <Link
                    href={`/dashboard/operations/${opId}`}
                    className="px-2.5 py-1 rounded bg-surface-container-high hover:bg-surface-variant text-secondary font-semibold flex items-center gap-1 transition-colors"
                  >
                    <span>Inspect</span>
                    <span className="material-symbols-outlined text-[13px]">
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
