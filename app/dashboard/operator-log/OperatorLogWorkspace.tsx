"use client";

import { useState } from "react";
import Link from "next/link";
import { fmt, fmtDate } from "@/lib/kpi";
import {
  formatShiftTimeShort,
  type OperationOperatorShiftRow,
  type OperatorDirectoryRow,
  type WorkShiftConfig,
} from "@/lib/operator-shifts";
import OperatorShiftForm, { type OperationChoice } from "./OperatorShiftForm";
import { deleteOperatorShiftAction } from "./actions";

export interface EnrichedShiftLog extends OperationOperatorShiftRow {
  stone_names?: string | null;
  block_nos?: string | null;
}

export default function OperatorLogWorkspace({
  canEdit,
  operations,
  operators,
  workShifts,
  recentLogs,
  initialOperationId,
}: {
  canEdit: boolean;
  operations: OperationChoice[];
  operators: OperatorDirectoryRow[];
  workShifts: WorkShiftConfig[];
  recentLogs: EnrichedShiftLog[];
  initialOperationId?: number;
}) {
  const [editingShift, setEditingShift] = useState<OperationOperatorShiftRow | null>(
    null
  );
  const [filterOpId, setFilterOpId] = useState<string>(
    initialOperationId ? String(initialOperationId) : "all"
  );
  const [filterOperator, setFilterOperator] = useState<string>("all");

  const shiftByCode = new Map(workShifts.map((s) => [s.code, s]));

  const filteredLogs = recentLogs.filter((row) => {
    if (filterOpId !== "all" && String(row.operation_id) !== filterOpId) {
      return false;
    }
    if (
      filterOperator !== "all" &&
      row.operator_name.toLowerCase() !== filterOperator.toLowerCase()
    ) {
      return false;
    }
    return true;
  });

  const activeLogs = recentLogs.filter((r) => !r.ended_at);

  const uniqueOperatorsInLogs = Array.from(
    new Set(recentLogs.map((r) => r.operator_name))
  ).sort();

  return (
    <div className="space-y-space-lg">
      {/* Active Open Shifts Quick Banner */}
      {activeLogs.length > 0 && (
        <div className="bg-amber-500/10 border border-amber-500/40 rounded-xl p-space-md space-y-2.5">
          <div className="flex items-center gap-2 text-amber-400 font-mono text-xs font-bold uppercase">
            <span className="w-2 h-2 rounded-full bg-amber-400 animate-pulse" />
            Active In-Progress Shifts ({activeLogs.length}) — ورديات مفتوحة حاليًا
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-2.5">
            {activeLogs.map((log) => (
              <div
                key={log.id}
                className="bg-surface-container rounded-lg p-3 border border-outline-variant/50 flex items-center justify-between gap-3"
              >
                <div className="min-w-0">
                  <div className="text-sm font-semibold text-on-surface truncate">
                    {log.operator_name} ·{" "}
                    <Link
                      href={`/dashboard/operations/${log.operation_id}`}
                      className="text-secondary hover:underline font-mono"
                    >
                      Op #{log.operation_id}
                    </Link>
                  </div>
                  <div className="text-[11px] font-mono text-outline truncate">
                    Started: {fmtDate(log.started_at)}
                    {log.stone_names ? ` · ${log.stone_names}` : ""}
                  </div>
                </div>
                {canEdit && (
                  <button
                    type="button"
                    onClick={() => {
                      setEditingShift(log);
                      window.scrollTo({ top: 0, behavior: "smooth" });
                    }}
                    className="shrink-0 px-2.5 py-1.5 rounded bg-secondary text-on-secondary text-[11px] font-mono font-bold hover:bg-secondary-fixed"
                  >
                    End Shift (إنهاء)
                  </button>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Main Entry Form */}
      {canEdit ? (
        <OperatorShiftForm
          key={editingShift ? `edit-${editingShift.id}` : `new-${initialOperationId ?? 0}`}
          operations={operations}
          operators={operators}
          workShifts={workShifts}
          initialOperationId={initialOperationId}
          editingShift={editingShift}
          onClearEdit={() => setEditingShift(null)}
        />
      ) : (
        <div className="bg-surface-container rounded-xl p-4 border border-outline-variant/60 text-xs font-mono text-outline">
          Read-only view: Only Admin, Supervisor, or Operator roles can record shift handovers.
        </div>
      )}

      {/* Logged Shifts History Table */}
      <div className="bg-surface-container rounded-xl p-space-md border border-outline-variant/60 space-y-space-md">
        <div className="flex flex-wrap items-center justify-between gap-3 pb-2 border-b border-outline-variant/40">
          <div>
            <h2 className="font-headline-sm text-headline-sm text-on-surface font-semibold">
              Shift Handover Ledger (سجل ورديات العمال والاستلام والتسليم)
            </h2>
            <p className="text-[11px] font-mono text-outline">
              Showing {filteredLogs.length} of {recentLogs.length} shift record(s)
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 font-mono text-xs">
            <select
              value={filterOpId}
              onChange={(e) => setFilterOpId(e.target.value)}
              className="h-8 px-2.5 rounded bg-surface-container-lowest border border-outline-variant text-on-surface"
            >
              <option value="all">All Operations</option>
              {operations.slice(0, 60).map((o) => (
                <option key={o.operation_id} value={String(o.operation_id)}>
                  Op #{o.operation_id} · {o.stone_names || "—"}
                </option>
              ))}
            </select>

            <select
              value={filterOperator}
              onChange={(e) => setFilterOperator(e.target.value)}
              className="h-8 px-2.5 rounded bg-surface-container-lowest border border-outline-variant text-on-surface"
            >
              <option value="all">All Operators</option>
              {uniqueOperatorsInLogs.map((name) => (
                <option key={name} value={name}>
                  {name}
                </option>
              ))}
            </select>
          </div>
        </div>

        {filteredLogs.length === 0 ? (
          <div className="py-10 text-center space-y-1.5">
            <span className="material-symbols-outlined text-outline text-[32px]">
              schedule
            </span>
            <div className="text-sm font-semibold text-on-surface">
              No operator shift logs recorded yet
            </div>
            <p className="text-xs text-outline">
              Use the form above to record operator start/end times and shift handover details.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto rounded-lg bg-surface-container-lowest">
            <table className="w-full text-left border-collapse text-body-sm">
              <thead>
                <tr className="bg-surface-container-low text-outline font-label-sm text-[10px] uppercase tracking-wider h-9">
                  <th className="px-3 py-2">Operation / Stone</th>
                  <th className="px-3 py-2">Operator</th>
                  <th className="px-3 py-2">Shift</th>
                  <th className="px-3 py-2">Start → End</th>
                  <th className="px-3 py-2 text-right">Hours</th>
                  <th className="px-3 py-2">Power (kWh)</th>
                  <th className="px-3 py-2">Wire A1 / A2 &amp; Depth</th>
                  <th className="px-3 py-2">Machine / Stone &amp; Notes</th>
                  {canEdit && <th className="px-3 py-2 text-right">Actions</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-surface-container-high/40 font-mono text-[11px]">
                {filteredLogs.map((row) => {
                  const shift = row.shift_code ? shiftByCode.get(row.shift_code) : null;
                  const powerDelta =
                    row.power_reading_start != null && row.power_reading_end != null
                      ? row.power_reading_end - row.power_reading_start
                      : null;

                  return (
                    <tr
                      key={row.id}
                      className="hover:bg-surface-container-high/40 transition-colors align-top"
                    >
                      <td className="px-3 py-2.5">
                        <Link
                          href={`/dashboard/operations/${row.operation_id}`}
                          className="text-secondary font-bold hover:underline block"
                        >
                          Op #{row.operation_id}
                        </Link>
                        {row.stone_names && (
                          <span className="text-[10px] text-outline font-sans block max-w-[150px] truncate">
                            {row.stone_names}
                            {row.block_nos ? ` (${row.block_nos})` : ""}
                          </span>
                        )}
                      </td>
                      <td className="px-3 py-2.5 font-sans font-semibold text-on-surface">
                        {row.operator_name}
                      </td>
                      <td className="px-3 py-2.5">
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-bold inline-block ${
                            row.shift_code === "day"
                              ? "bg-amber-500/15 text-amber-400"
                              : "bg-indigo-500/15 text-indigo-300"
                          }`}
                        >
                          {shift ? shift.name : row.shift_code || "—"}
                        </span>
                        {shift && (
                          <span className="block text-[9px] text-outline mt-0.5">
                            {formatShiftTimeShort(shift.start_time)}–
                            {formatShiftTimeShort(shift.end_time)}
                          </span>
                        )}
                      </td>
                      <td className="px-3 py-2.5 whitespace-nowrap text-on-surface">
                        <div>{fmtDate(row.started_at)}</div>
                        <div className="text-outline">
                          → {row.ended_at ? fmtDate(row.ended_at) : "Active"}
                        </div>
                      </td>
                      <td className="px-3 py-2.5 text-right whitespace-nowrap">
                        {row.hours_worked != null ? (
                          <span className="text-tertiary font-bold">
                            {fmt(row.hours_worked, 2, "h")}
                          </span>
                        ) : (
                          <span className="px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-400 text-[10px]">
                            Active
                          </span>
                        )}
                      </td>
                      <td className="px-3 py-2.5 whitespace-nowrap">
                        {row.power_reading_start != null || row.power_reading_end != null ? (
                          <div>
                            <span>
                              {fmt(row.power_reading_start, 1)} →{" "}
                              {fmt(row.power_reading_end, 1)}
                            </span>
                            {powerDelta !== null && (
                              <span className="block text-[10px] text-secondary font-bold">
                                Δ {fmt(powerDelta, 1, "kWh")}
                              </span>
                            )}
                          </div>
                        ) : (
                          <span className="text-outline">—</span>
                        )}
                      </td>
                      <td className="px-3 py-2.5 whitespace-nowrap">
                        {row.wire_a1_end_m != null || row.wire_a2_end_m != null ? (
                          <div>
                            A1: {fmt(row.wire_a1_end_m, 1, "m")} · A2:{" "}
                            {fmt(row.wire_a2_end_m, 1, "m")}
                          </div>
                        ) : (
                          <div className="text-outline">Wire: —</div>
                        )}
                        {row.cut_depth_mm != null && (
                          <div className="text-[10px] text-tertiary">
                            Depth: {fmt(row.cut_depth_mm, 1, "mm")}
                          </div>
                        )}
                      </td>
                      <td className="px-3 py-2.5 font-sans max-w-[240px]">
                        {row.machine_condition && (
                          <div className="text-[11px] text-on-surface">
                            <span className="text-outline">Machine:</span>{" "}
                            {row.machine_condition}
                          </div>
                        )}
                        {row.stone_condition && (
                          <div className="text-[11px] text-on-surface">
                            <span className="text-outline">Stone:</span>{" "}
                            {row.stone_condition}
                          </div>
                        )}
                        {row.handover_notes && (
                          <div className="text-[11px] text-secondary mt-0.5 break-words">
                            “{row.handover_notes}”
                          </div>
                        )}
                        {!row.machine_condition &&
                          !row.stone_condition &&
                          !row.handover_notes && (
                            <span className="text-outline">—</span>
                          )}
                      </td>
                      {canEdit && (
                        <td className="px-3 py-2.5 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => {
                                setEditingShift(row);
                                window.scrollTo({ top: 0, behavior: "smooth" });
                              }}
                              className="px-2 py-1 rounded bg-surface-container-high border border-outline-variant text-[10px] text-on-surface hover:border-secondary"
                            >
                              {row.ended_at ? "Edit" : "End"}
                            </button>
                            <form action={deleteOperatorShiftAction}>
                              <input type="hidden" name="shift_id" value={row.id} />
                              <input
                                type="hidden"
                                name="operation_id"
                                value={row.operation_id}
                              />
                              <button
                                type="submit"
                                title="Delete shift log"
                                className="px-2 py-1 rounded bg-error/15 text-error text-[10px] font-bold hover:bg-error/25"
                              >
                                ×
                              </button>
                            </form>
                          </div>
                        </td>
                      )}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
