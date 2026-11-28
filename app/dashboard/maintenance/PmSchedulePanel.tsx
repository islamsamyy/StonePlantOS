"use client";

import { useActionState, useEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import { useToast } from "@/app/components/ToastProvider";
import { useLocale } from "@/app/components/LocaleProvider";
import type { ActionResult } from "@/lib/platform-config";
import type { EvaluatedPmTask } from "@/lib/maintenance-engine";
import { fmt } from "@/lib/kpi";
import {
  deleteMaintenanceTaskAction,
  dispatchWorkOrderFromPmAction,
} from "./actions";

function usePmToast(
  action: (prev: ActionResult | null, formData: FormData) => Promise<ActionResult>
) {
  const { pushToast } = useToast();
  const router = useRouter();
  const [state, formAction, isPending] = useActionState(action, null);
  const lastRef = useRef<ActionResult | null>(null);

  useEffect(() => {
    if (!state || state === lastRef.current) return;
    lastRef.current = state;
    pushToast(state.message, state.ok ? "success" : "error");
    if (state.ok) router.refresh();
  }, [state, pushToast, router]);

  return { formAction, isPending };
}

function PmRowActions({ task }: { task: EvaluatedPmTask }) {
  const dispatch = usePmToast(dispatchWorkOrderFromPmAction);
  const del = usePmToast(deleteMaintenanceTaskAction);
  const { l } = useLocale();

  return (
    <div className="inline-flex items-center gap-1.5 justify-end">
      <form action={dispatch.formAction}>
        <input type="hidden" name="taskId" value={task.id} />
        <button
          type="submit"
          disabled={dispatch.isPending}
          className={`px-2.5 py-1 rounded text-[10px] font-bold uppercase cursor-pointer disabled:opacity-50 ${
            task.dueState === "overdue"
              ? "bg-error text-on-error"
              : "bg-secondary text-on-secondary hover:bg-secondary-fixed"
          }`}
        >
          {dispatch.isPending ? "..." : l("Dispatch WO", "إصدار أمر عمل")}
        </button>
      </form>
      <form action={del.formAction}>
        <input type="hidden" name="taskId" value={task.id} />
        <button
          type="submit"
          disabled={del.isPending}
          title={l("Delete PM schedule", "حذف جدول الصيانة الوقائية")}
          className="px-1.5 py-1 rounded border border-error/40 text-error hover:bg-error/10 text-[10px] font-bold uppercase cursor-pointer disabled:opacity-50"
        >
          ×
        </button>
      </form>
    </div>
  );
}

export default function PmScheduleTable({
  tasks,
  canManage,
}: {
  tasks: EvaluatedPmTask[];
  canManage: boolean;
}) {
  const { l } = useLocale();
  return (
    <div className="overflow-x-auto rounded-lg bg-surface-container-lowest">
      <table className="w-full text-start border-collapse text-body-sm">
        <thead>
          <tr className="bg-surface-container-low text-outline font-label-sm text-[11px] uppercase tracking-wider h-9">
            <th className="px-3 py-2">{l("Code", "الكود")}</th>
            <th className="px-3 py-2">{l("Machine", "الماكينة")}</th>
            <th className="px-3 py-2">{l("Schedule Title", "عنوان الصيانة")}</th>
            <th className="px-3 py-2">{l("Progress vs Interval", "التقدم مقابل الفاصل")}</th>
            <th className="px-3 py-2 text-end">{l("Remaining", "المتبقي")}</th>
            <th className="px-3 py-2 text-center">{l("Due State", "حالة الاستحقاق")}</th>
            {canManage && <th className="px-3 py-2 text-end">{l("Action", "إجراء")}</th>}
          </tr>
        </thead>
        <tbody className="divide-y divide-surface-container-high/40 font-mono text-[12px]">
          {tasks.length === 0 ? (
            <tr>
              <td
                colSpan={canManage ? 7 : 6}
                className="px-4 py-6 text-center text-outline"
              >
                {l("No preventive maintenance schedules configured yet.", "لم تُعد جداول صيانة وقائية بعد.")}
              </td>
            </tr>
          ) : (
            tasks.map((t) => {
              const barColor =
                t.dueState === "overdue"
                  ? "bg-error"
                  : t.dueState === "due_soon"
                  ? "bg-warning"
                  : "bg-tertiary";
              const badgeCls =
                t.dueState === "overdue"
                  ? "bg-error/15 text-error border-error/40"
                  : t.dueState === "due_soon"
                  ? "bg-warning-container text-warning border-warning/40"
                  : "bg-tertiary/15 text-tertiary border-tertiary/40";
              return (
                <tr key={t.id} className="hover:bg-surface-container-high/30">
                  <td className="px-3 py-2.5 text-secondary font-bold">
                    {t.code}
                  </td>
                  <td className="px-3 py-2.5 text-on-surface font-sans">
                    {t.machine_code}
                  </td>
                  <td className="px-3 py-2.5 text-on-surface font-sans font-semibold">
                    {t.title}
                    <span className="block text-[10px] font-mono text-outline">
                      {l("Trigger:", "المحفّز:")} {t.trigger_type} · {l("every", "كل")} {fmt(t.interval_value, 0)}{" "}
                      {t.unitLabel}
                    </span>
                  </td>
                  <td className="px-3 py-2.5 min-w-[180px]">
                    <div className="flex justify-between text-[10px] mb-1">
                      <span>
                        {fmt(t.elapsedValue, 1)} / {fmt(t.interval_value, 0)}{" "}
                        {t.unitLabel}
                      </span>
                      <span className="font-bold">
                        {fmt(Math.min(999, t.progressPct), 0)}%
                      </span>
                    </div>
                    <div className="w-full h-1.5 rounded-full bg-surface-container-high overflow-hidden">
                      <div
                        className={`h-full rounded-full ${barColor}`}
                        style={{ width: `${Math.min(100, Math.round(t.progressPct))}%` }}
                      />
                    </div>
                  </td>
                  <td className="px-3 py-2.5 text-end font-semibold">
                    {t.dueState === "overdue"
                      ? l("0 (Due Now)", "0 (مستحق الآن)")
                      : `${fmt(t.remainingValue, 1)} ${t.unitLabel}`}
                  </td>
                  <td className="px-3 py-2.5 text-center">
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase border ${badgeCls}`}
                    >
                      {t.dueState === "overdue"
                        ? l("OVERDUE", "متأخر")
                        : t.dueState === "due_soon"
                        ? l("DUE SOON", "مستحق قريبًا")
                        : l("ON TRACK", "منتظم")}
                    </span>
                  </td>
                  {canManage && (
                    <td className="px-3 py-2.5 text-end">
                      <PmRowActions task={t} />
                    </td>
                  )}
                </tr>
              );
            })
          )}
        </tbody>
      </table>
    </div>
  );
}
