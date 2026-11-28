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
import { useLocale } from "@/app/components/LocaleProvider";
import { translateCondition } from "@/lib/i18n";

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
  const { locale, l } = useLocale();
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
            {l(`Active In-Progress Shifts (${activeLogs.length})`, `ورديات مفتوحة حالياً (${activeLogs.length})`)}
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
                      {l("Op", "عملية")} #{log.operation_id}
                    </Link>
                  </div>
                  <div className="text-[11px] font-mono text-outline truncate">
                    {l("Started:", "بدأت:")} <span dir="ltr">{fmtDate(log.started_at)}</span>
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
                    className="shrink-0 px-2.5 py-1.5 rounded bg-secondary text-on-secondary text-[11px] font-mono font-bold hover:bg-secondary-fixed cursor-pointer"
                  >
                    {l("End Shift", "إنهاء الوردية")}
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
          {l(
            "Read-only view: Only Admin, Supervisor, or Operator roles can record shift handovers.",
            "عرض للقراءة فقط: يمكن لمدير النظام أو المشرف أو المشغل فقط تسجيل تسليمات الورديات."
          )}
        </div>
      )}

      {/* Logged Shifts History Table */}
      <div className="bg-surface-container rounded-xl p-space-md border border-outline-variant/60 space-y-space-md">
        <div className="flex flex-wrap items-center justify-between gap-3 pb-2 border-b border-outline-variant/40">
          <div>
            <h2 className="font-headline-sm text-headline-sm text-on-surface font-semibold">
              {l("Shift Handover Ledger", "سجل ورديات العمال والاستلام والتسليم")}
            </h2>
            <p className="text-[11px] font-mono text-outline">
              {l(
                `Showing ${filteredLogs.length} of ${recentLogs.length} shift record(s)`,
                `عرض ${filteredLogs.length} من أصل ${recentLogs.length} سجل وردية`
              )}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 font-mono text-xs">
            <select
              value={filterOpId}
              onChange={(e) => setFilterOpId(e.target.value)}
              className="h-8 px-2.5 rounded bg-surface-container-lowest border border-outline-variant text-on-surface"
            >
              <option value="all">{l("All Operations", "جميع العمليات")}</option>
              {operations.slice(0, 60).map((o) => (
                <option key={o.operation_id} value={String(o.operation_id)}>
                  {l("Op", "عملية")} #{o.operation_id} · {o.stone_names || "—"}
                </option>
              ))}
            </select>

            <select
              value={filterOperator}
              onChange={(e) => setFilterOperator(e.target.value)}
              className="h-8 px-2.5 rounded bg-surface-container-lowest border border-outline-variant text-on-surface"
            >
              <option value="all">{l("All Operators", "جميع المشغلين")}</option>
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
              {l("No operator shift logs recorded yet", "لا توجد سجلات ورديات مشغلين بعد")}
            </div>
            <p className="text-xs text-outline">
              {l(
                "Use the form above to record operator start/end times and shift handover details.",
                "استخدم النموذج أعلاه لتسجيل أوقات بداية ونهاية الوردية وتفاصيل التسليم."
              )}
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto rounded-lg bg-surface-container-lowest">
            <table className="w-full text-start border-collapse text-body-sm">
              <thead>
                <tr className="bg-surface-container-low text-outline font-label-sm text-[10px] uppercase tracking-wider h-9">
                  <th className="px-3 py-2 text-start">{l("Operation / Stone", "العملية / الحجر")}</th>
                  <th className="px-3 py-2 text-start">{l("Operator", "المشغل")}</th>
                  <th className="px-3 py-2 text-start">{l("Shift", "الوردية")}</th>
                  <th className="px-3 py-2 text-start">{l("Start → End", "البداية ← النهاية")}</th>
                  <th className="px-3 py-2 text-end">{l("Hours", "الساعات")}</th>
                  <th className="px-3 py-2 text-start">{l("Power (kWh)", "الكهرباء (kWh)")}</th>
                  <th className="px-3 py-2 text-start">{l("Wire A1 / A2 & Depth", "السلك A1/A2 والعمق")}</th>
                  <th className="px-3 py-2 text-start">{l("Machine / Stone & Notes", "حالة الماكينة / الحجر والملاحظات")}</th>
                  {canEdit && <th className="px-3 py-2 text-end">{l("Actions", "الإجراءات")}</th>}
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
                      <td className="px-3 py-2.5 text-start">
                        <Link
                          href={`/dashboard/operations/${row.operation_id}`}
                          className="text-secondary font-bold hover:underline block"
                        >
                          {l("Op", "عملية")} #{row.operation_id}
                        </Link>
                        {row.stone_names && (
                          <span className="text-[10px] text-outline font-sans block max-w-[150px] truncate">
                            {row.stone_names}
                            {row.block_nos ? ` (${row.block_nos})` : ""}
                          </span>
                        )}
                      </td>
                      <td className="px-3 py-2.5 font-sans font-semibold text-on-surface text-start">
                        {row.operator_name}
                      </td>
                      <td className="px-3 py-2.5 text-start">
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
                          <span className="block text-[9px] text-outline mt-0.5" dir="ltr">
                            {formatShiftTimeShort(shift.start_time)}–
                            {formatShiftTimeShort(shift.end_time)}
                          </span>
                        )}
                      </td>
                      <td className="px-3 py-2.5 whitespace-nowrap text-on-surface text-start">
                        <span dir="ltr" className="inline-block">
                          <div>{fmtDate(row.started_at)}</div>
                          <div className="text-outline">
                            → {row.ended_at ? fmtDate(row.ended_at) : l("Active", "جارية")}
                          </div>
                        </span>
                      </td>
                      <td className="px-3 py-2.5 text-end whitespace-nowrap">
                        {row.hours_worked != null ? (
                          <span className="text-tertiary font-bold">
                            {fmt(row.hours_worked, 2, "h")}
                          </span>
                        ) : (
                          <span className="px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-400 text-[10px] font-sans">
                            {l("Active", "نشطة")}
                          </span>
                        )}
                      </td>
                      <td className="px-3 py-2.5 whitespace-nowrap text-start">
                        {row.power_reading_start != null || row.power_reading_end != null ? (
                          <span dir="ltr" className="inline-block">
                            <span>
                              {fmt(row.power_reading_start, 1)} →{" "}
                              {fmt(row.power_reading_end, 1)}
                            </span>
                            {powerDelta !== null && (
                              <span className="block text-[10px] text-secondary font-bold">
                                Δ {fmt(powerDelta, 1, "kWh")}
                              </span>
                            )}
                          </span>
                        ) : (
                          <span className="text-outline">—</span>
                        )}
                      </td>
                      <td className="px-3 py-2.5 whitespace-nowrap text-start">
                        {row.wire_a1_end_m != null || row.wire_a2_end_m != null ? (
                          <div dir="ltr" className="inline-block">
                            A1: {fmt(row.wire_a1_end_m, 1, "m")} · A2:{" "}
                            {fmt(row.wire_a2_end_m, 1, "m")}
                          </div>
                        ) : (
                          <div className="text-outline">{l("Wire:", "السلك:")} —</div>
                        )}
                        {row.cut_depth_mm != null && (
                          <div className="text-[10px] text-tertiary">
                            {l("Depth:", "العمق:")} <span dir="ltr">{fmt(row.cut_depth_mm, 1, "mm")}</span>
                          </div>
                        )}
                      </td>
                      <td className="px-3 py-2.5 font-sans max-w-[240px] text-start">
                        {row.machine_condition && (
                          <div className="text-[11px] text-on-surface">
                            <span className="text-outline">{l("Machine:", "الماكينة:")}</span>{" "}
                            {translateCondition(row.machine_condition, locale)}
                          </div>
                        )}
                        {row.stone_condition && (
                          <div className="text-[11px] text-on-surface">
                            <span className="text-outline">{l("Stone:", "الحجر:")}</span>{" "}
                            {translateCondition(row.stone_condition, locale)}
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
                        <td className="px-3 py-2.5 text-end whitespace-nowrap">
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => {
                                setEditingShift(row);
                                window.scrollTo({ top: 0, behavior: "smooth" });
                              }}
                              className="px-2 py-1 rounded bg-surface-container-high border border-outline-variant text-[10px] text-on-surface hover:border-secondary cursor-pointer font-sans"
                            >
                              {row.ended_at ? l("Edit", "تعديل") : l("End", "إنهاء")}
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
                                title={l("Delete shift log", "حذف سجل الوردية")}
                                className="px-2 py-1 rounded bg-error/15 text-error text-[10px] font-bold hover:bg-error/25 cursor-pointer"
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
