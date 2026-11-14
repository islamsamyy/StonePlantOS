"use client";

import { useState } from "react";
import Link from "next/link";
import type { OperationKpiRow } from "@/lib/kpi";
import { fmt, fmtDate } from "@/lib/kpi";

export default function OperationsTable({
  operations,
  stones,
}: {
  operations: OperationKpiRow[];
  stones: string[];
}) {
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

    return true;
  });

  const totalPages = Math.max(1, Math.ceil(filteredRows.length / pageSize));
  const safePage = Math.min(currentPage, totalPages);
  const pageRows = filteredRows.slice(
    (safePage - 1) * pageSize,
    safePage * pageSize
  );

  return (
    <section className="bg-surface-container rounded-lg p-space-md space-y-space-md border border-outline-variant/60">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-space-sm">
        <div className="flex flex-wrap items-center gap-space-sm flex-1 min-w-0">
          <div className="relative w-full sm:w-80">
            <span className="material-symbols-outlined absolute left-2.5 top-1/2 -translate-y-1/2 text-outline text-[16px]">
              filter_alt
            </span>
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                setCurrentPage(1);
              }}
              placeholder="Filter Op #, Wire Serial, Stone, Block..."
              className="w-full h-8 pl-8 pr-3 rounded bg-surface-container-lowest border border-outline-variant text-on-surface font-body-sm text-body-sm placeholder:text-outline focus:outline-none focus:border-secondary transition-colors"
            />
          </div>

          <select
            aria-label="Filter by stone"
            value={stoneFilter}
            onChange={(e) => {
              setStoneFilter(e.target.value);
              setCurrentPage(1);
            }}
            className="h-8 px-2 rounded bg-surface-container-lowest border border-outline-variant text-on-surface font-label-md text-label-md"
          >
            <option value="ALL">Stone: All Types ({stones.length})</option>
            {stones.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter by status"
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value);
              setCurrentPage(1);
            }}
            className="h-8 px-2 rounded bg-surface-container-lowest border border-outline-variant text-on-surface font-label-md text-label-md"
          >
            <option value="ALL">Status: All ({operations.length})</option>
            <option value="RUNNING">Running</option>
            <option value="COMPLETED">Completed</option>
          </select>
        </div>

        <div className="flex items-center gap-space-xs shrink-0">
          <a
            href="/api/export?dataset=operations"
            className="h-8 px-2.5 rounded bg-surface-container-lowest border border-outline-variant text-on-surface-variant hover:text-on-surface hover:border-secondary font-label-sm text-label-sm flex items-center gap-1 transition-colors"
          >
            <span className="material-symbols-outlined text-[15px]">download</span>
            <span>EXPORT CSV</span>
          </a>
          <Link
            href="/dashboard/operations"
            className="h-8 px-3 rounded bg-secondary-container text-on-secondary font-label-sm text-label-sm uppercase font-semibold flex items-center gap-1 hover:bg-secondary transition-colors"
          >
            <span>FULL OPERATIONS VIEW</span>
          </Link>
        </div>
      </div>

      <div className="overflow-x-auto rounded border border-outline-variant">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="bg-surface-container-low border-b border-outline-variant h-8 font-label-sm text-label-sm uppercase text-outline tracking-wider">
              <th className="px-3 py-1">OP ID</th>
              <th className="px-3 py-1">STATUS</th>
              <th className="px-3 py-1">STARTED / ENDED</th>
              <th className="px-3 py-1">STONE(S) / BLOCK(S)</th>
              <th className="px-3 py-1">WIRE SERIAL</th>
              <th className="px-3 py-1 text-right">HOURS</th>
              <th className="px-3 py-1 text-right">AREA (M²)</th>
              <th className="px-3 py-1 text-right">RATE (M²/H)</th>
              <th className="px-3 py-1 text-right">WIRE (M/M²)</th>
              <th className="px-3 py-1 text-right">DOWNTIME (H)</th>
              <th className="px-3 py-1 text-center">INSPECT</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-surface-container-high/60 font-mono text-[12px] text-on-surface">
            {pageRows.length === 0 ? (
              <tr>
                <td colSpan={11} className="px-4 py-8 text-center text-outline font-sans">
                  No operations found matching filter criteria.
                </td>
              </tr>
            ) : (
              pageRows.map((row) => {
                const opId = row.operation_id ?? 0;
                const isRunning = row.status === "running";
                return (
                  <tr
                    key={opId}
                    className="hover:bg-surface-container-high/70 transition-colors"
                  >
                    <td className="px-3 py-2 text-secondary font-bold">
                      <Link href={`/dashboard/operations/${opId}`} className="hover:underline">
                        #{opId}
                      </Link>
                    </td>
                    <td className="px-3 py-2 font-sans">
                      {isRunning ? (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-amber-400/10 text-amber-300 text-[10px] font-bold border border-amber-400/30 uppercase">
                          RUNNING
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-tertiary/10 text-tertiary text-[10px] font-bold border border-tertiary/30 uppercase">
                          COMPLETED
                        </span>
                      )}
                    </td>
                    <td className="px-3 py-2 text-on-surface-variant">
                      <div>{fmtDate(row.started_at)}</div>
                      <div className="text-[10px] text-outline">
                        → {fmtDate(row.ended_at)}
                      </div>
                    </td>
                    <td className="px-3 py-2 font-sans">
                      <div className="text-on-surface font-medium">
                        {row.stone_names || "—"}
                      </div>
                      <div className="text-[11px] font-mono text-outline">
                        Block: {row.block_nos || "—"} ({row.slabs ?? "—"} slabs)
                      </div>
                    </td>
                    <td className="px-3 py-2 text-on-surface">
                      {row.wire_serial ?? "—"}
                    </td>
                    <td className="px-3 py-2 text-right">{fmt(row.hours, 2)}</td>
                    <td className="px-3 py-2 text-right text-secondary font-semibold">
                      {fmt(row.area_m2, 2)}
                    </td>
                    <td className="px-3 py-2 text-right text-tertiary">
                      {fmt(row.rate_m2_h, 2)}
                    </td>
                    <td className="px-3 py-2 text-right">
                      {fmt(row.line_per_m2, 2)}
                    </td>
                    <td className="px-3 py-2 text-right text-outline">
                      {fmt(row.downtime_before_h, 2)}
                    </td>
                    <td className="px-3 py-2 text-center">
                      <Link
                        href={`/dashboard/operations/${opId}`}
                        className="inline-flex items-center justify-center px-2 py-1 rounded bg-surface-container-highest hover:bg-secondary hover:text-on-secondary text-xs font-sans transition-colors"
                      >
                        Detail
                      </Link>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      <div className="flex flex-col sm:flex-row items-center justify-between gap-space-sm pt-1 font-mono text-xs text-outline">
        <div>
          SHOWING {(safePage - 1) * pageSize + (pageRows.length > 0 ? 1 : 0)} -{" "}
          {(safePage - 1) * pageSize + pageRows.length} OF {filteredRows.length} OPERATIONS
        </div>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            disabled={safePage <= 1}
            onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
            className="px-2.5 py-1 rounded bg-surface-container-lowest border border-outline-variant text-on-surface disabled:opacity-40"
          >
            Prev
          </button>
          <span className="px-2 text-on-surface">
            Page {safePage} / {totalPages}
          </span>
          <button
            type="button"
            disabled={safePage >= totalPages}
            onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
            className="px-2.5 py-1 rounded bg-surface-container-lowest border border-outline-variant text-on-surface disabled:opacity-40"
          >
            Next
          </button>
        </div>
      </div>
    </section>
  );
}
