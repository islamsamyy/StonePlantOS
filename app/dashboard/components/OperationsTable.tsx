"use client";

import { useState } from "react";
import Link from "next/link";
import type { OperationKpiRow } from "@/lib/kpi";
import { fmt, fmtDate } from "@/lib/kpi";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { SectionHeader } from "./PageHeroBanner";
import { useLocale } from "@/app/components/LocaleProvider";
import { translateStatus } from "@/lib/i18n";

export default function OperationsTable({
  operations,
  stones,
}: {
  operations: OperationKpiRow[];
  stones: string[];
}) {
  const { locale, t } = useLocale();
  const [searchQuery, setSearchQuery] = useState("");
  const [stoneFilter, setStoneFilter] = useState("ALL");
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [currentPage, setCurrentPage] = useState(1);
  const pageSize = 15;

  const filteredRows = operations.filter((row) => {
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      const match =
        String(row.operation_id ?? "").includes(q) ||
        (row.wire_serial ?? "").toLowerCase().includes(q) ||
        (row.stone_names ?? "").toLowerCase().includes(q) ||
        (row.block_nos ?? "").toLowerCase().includes(q) ||
        (row.operator_start ?? "").toLowerCase().includes(q);
      if (!match) return false;
    }

    if (stoneFilter !== "ALL") {
      if (!(row.stone_names ?? "").toLowerCase().includes(stoneFilter.toLowerCase())) {
        return false;
      }
    }

    if (statusFilter === "RUNNING" && row.status !== "running") return false;
    if (statusFilter === "COMPLETED" && row.status !== "completed") return false;
    if (statusFilter === "ABORTED" && row.status !== "aborted") return false;

    return true;
  });

  const totalPages = Math.max(1, Math.ceil(filteredRows.length / pageSize));
  const safePage = Math.min(currentPage, totalPages);
  const pageRows = filteredRows.slice(
    (safePage - 1) * pageSize,
    safePage * pageSize
  );

  const from = (safePage - 1) * pageSize + (pageRows.length > 0 ? 1 : 0);
  const to = (safePage - 1) * pageSize + pageRows.length;

  return (
    <Card className="p-5 space-y-space-md">
      <SectionHeader
        icon="table_chart"
        title={t("dash.table.title")}
        brandTag={t("dash.table.brandTag")}
      />
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-space-sm">
        <div className="flex flex-wrap items-center gap-space-sm flex-1 min-w-0">
          <div className="relative w-full sm:w-80">
            <span className="material-symbols-outlined absolute start-2.5 top-1/2 -translate-y-1/2 text-outline text-[17px]" aria-hidden="true">
              filter_alt
            </span>
            <Input
              type="text"
              aria-label={t("dash.table.filterAria")}
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                setCurrentPage(1);
              }}
              placeholder={t("dash.table.filterPlaceholder")}
              className="ps-9"
            />
          </div>

          <select
            aria-label={t("dash.table.stoneAll", { count: stones.length })}
            value={stoneFilter}
            onChange={(e) => {
              setStoneFilter(e.target.value);
              setCurrentPage(1);
            }}
            className="h-9 px-3 rounded-lg bg-surface-container-lowest border border-outline-variant text-on-surface font-label-md text-label-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-secondary"
          >
            <option value="ALL">{t("dash.table.stoneAll", { count: stones.length })}</option>
            {stones.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>

          <select
            aria-label={t("dash.table.statusAll", { count: operations.length })}
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value);
              setCurrentPage(1);
            }}
            className="h-9 px-3 rounded-lg bg-surface-container-lowest border border-outline-variant text-on-surface font-label-md text-label-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-secondary"
          >
            <option value="ALL">{t("dash.table.statusAll", { count: operations.length })}</option>
            <option value="RUNNING">{t("dash.table.statusRunning")}</option>
            <option value="COMPLETED">{t("dash.table.statusCompleted")}</option>
            <option value="ABORTED">{t("dash.table.statusAborted")}</option>
          </select>
        </div>

        <div className="flex items-center gap-space-xs shrink-0">
          <Button variant="outline" size="sm" asChild>
            <a href="/api/export?dataset=operations">
              <span className="material-symbols-outlined text-[16px]" aria-hidden="true">download</span>
              <span>{t("dash.table.exportCsv")}</span>
            </a>
          </Button>
          <Button variant="default" size="sm" asChild>
            <Link href="/dashboard/operations">
              <span>{t("dash.table.allOperations")}</span>
            </Link>
          </Button>
        </div>
      </div>

      <div className="overflow-x-auto rounded-lg border border-outline-variant">
        <table className="w-full text-start border-collapse">
          <thead>
            <tr className="bg-surface-container-low border-b border-outline-variant h-11 text-[11px] font-semibold uppercase text-outline tracking-wider">
              <th className="px-3 py-2 text-start">{t("dash.table.colOp")}</th>
              <th className="px-3 py-2 text-start">{t("dash.table.colStatus")}</th>
              <th className="px-3 py-2 text-start">{t("dash.table.colStartedEnded")}</th>
              <th className="px-3 py-2 text-start">{t("dash.table.colStonesBlocks")}</th>
              <th className="px-3 py-2 text-start">{t("dash.table.colWire")}</th>
              <th className="px-3 py-2 text-end">{t("dash.table.colHours")}</th>
              <th className="px-3 py-2 text-end">{t("dash.table.colArea")}</th>
              <th className="px-3 py-2 text-end">{t("dash.table.colRate")}</th>
              <th className="px-3 py-2 text-end">{t("dash.table.colWirePerM2")}</th>
              <th className="px-3 py-2 text-end">{t("dash.table.colDowntime")}</th>
              <th className="px-3 py-2 text-center">{t("dash.table.colActions")}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-surface-container-high/60 font-mono text-[13px] text-on-surface">
            {pageRows.length === 0 ? (
              <tr>
                <td colSpan={11} className="px-4 py-8 text-center text-outline font-sans">
                  {t("dash.table.empty")}
                </td>
              </tr>
            ) : (
              pageRows.map((row) => {
                const opId = row.operation_id ?? 0;
                const isRunning = row.status === "running";
                const isAborted = row.status === "aborted";
                return (
                  <tr
                    key={opId}
                    className="hover:bg-surface-container-high/70 transition-colors"
                  >
                    <td className="px-3 py-2 text-secondary font-bold text-start">
                      <Link href={`/dashboard/operations/${opId}`} className="hover:underline">
                        #{opId}
                      </Link>
                    </td>
                    <td className="px-3 py-2 font-sans text-start">
                      {isRunning ? (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-warning-container text-warning text-[10px] font-bold border border-warning/35 uppercase">
                          {translateStatus("running", locale)}
                        </span>
                      ) : isAborted ? (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-error/15 text-error text-[10px] font-bold border border-error/35 uppercase">
                          {translateStatus("aborted", locale)}
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-tertiary/10 text-tertiary text-[10px] font-bold border border-tertiary/30 uppercase">
                          {translateStatus("completed", locale)}
                        </span>
                      )}
                    </td>
                    <td className="px-3 py-2 text-on-surface-variant text-start">
                      <span dir="ltr" className="inline-block">
                        <div>{fmtDate(row.started_at)}</div>
                        <div className="text-[10px] text-outline">
                          → {fmtDate(row.ended_at)}
                        </div>
                      </span>
                    </td>
                    <td className="px-3 py-2 font-sans text-start">
                      <div className="text-on-surface font-medium">
                        {row.stone_names || "—"}
                      </div>
                      <div className="text-[11px] font-mono text-outline">
                        {t("dash.table.blockSlabs", {
                          blocks: row.block_nos || "—",
                          slabs: row.slabs ?? "—",
                        })}
                      </div>
                    </td>
                    <td className="px-3 py-2 text-on-surface text-start">
                      <span dir="ltr">{row.wire_serial ?? "—"}</span>
                    </td>
                    <td className="px-3 py-2 text-end">{fmt(row.hours, 2)}</td>
                    <td className="px-3 py-2 text-end text-secondary font-semibold">
                      {fmt(row.area_m2, 2)}
                    </td>
                    <td className="px-3 py-2 text-end text-tertiary">
                      {fmt(row.rate_m2_h, 2)}
                    </td>
                    <td className="px-3 py-2 text-end">
                      {fmt(row.line_per_m2, 2)}
                    </td>
                    <td className="px-3 py-2 text-end text-outline">
                      {fmt(row.downtime_before_h, 2)}
                    </td>
                    <td className="px-3 py-2 text-center">
                      <Link
                        href={`/dashboard/operations/${opId}`}
                        className="inline-flex items-center justify-center px-2 py-1 rounded bg-surface-container-highest hover:bg-secondary hover:text-on-secondary text-xs font-sans transition-colors"
                      >
                        {t("dash.table.detail")}
                      </Link>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      <div className="flex flex-col sm:flex-row items-center justify-between gap-space-sm pt-1 text-[13px] text-outline">
        <div className="font-mono tabular-nums">
          {t("dash.table.showing", { from, to, total: filteredRows.length })}
        </div>
        <div className="flex items-center gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={safePage <= 1}
            onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
          >
            {t("dash.table.prev")}
          </Button>
          <span className="px-2 text-on-surface font-medium">
            {t("dash.table.page", { current: safePage, total: totalPages })}
          </span>
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={safePage >= totalPages}
            onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
          >
            {t("dash.table.next")}
          </Button>
        </div>
      </div>
    </Card>
  );
}
