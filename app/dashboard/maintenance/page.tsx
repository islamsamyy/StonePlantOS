import Link from "next/link";
import { getCurrentProfile } from "@/lib/auth";
import { createUserServerClient } from "@/lib/supabase/server";
import { fmt, fmtInt, fmtDate } from "@/lib/kpi";
import { getMachinesRegistry } from "@/lib/platform-config-server";
import {
  evaluatePmTask,
  type MachineCumulativeUsage,
} from "@/lib/maintenance-engine";
import { parseGlobalFilters, type GlobalFilterParams } from "@/lib/filters";
import {
  createMaintenanceTaskAction,
  createWorkOrderAction,
  updateWorkOrderStatusAction,
} from "./actions";
import PmScheduleTable from "./PmSchedulePanel";
import { PageHeroBanner } from "../components/PageHeroBanner";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Preventive Maintenance & Work Orders | WireCut OS",
  description:
    "Operating hours & m² cut maintenance schedules, overhaul backlog, and component replacement tracking",
};

export default async function MaintenancePage({
  searchParams,
}: {
  searchParams: Promise<GlobalFilterParams>;
}) {
  const [rawParams, profile, supabase] = await Promise.all([
    searchParams,
    getCurrentProfile(),
    createUserServerClient(),
  ]);
  const filters = parseGlobalFilters(rawParams);

  const canManage =
    profile?.role === "admin" || profile?.role === "supervisor";
  const canUpdateStatus =
    canManage || profile?.role === "operator";

  const [workOrdersRes, tasksRes, opsRes, machines] = await Promise.all([
    supabase
      .from("work_orders")
      .select("*")
      .order("created_at", { ascending: false }),
    supabase
      .from("maintenance_tasks")
      .select("*")
      .order("id", { ascending: false }),
    supabase
      .from("operation_kpis")
      .select("machine_code, hours, area_m2")
      .eq("status", "completed"),
    getMachinesRegistry(),
  ]);

  const defaultMachineCode =
    machines.find((m) => m.is_default)?.code ?? machines[0]?.code ?? "MWS-01";

  const workOrders = (workOrdersRes.data ?? []).filter(
    (w) => filters.machine === "all" || w.machine_code === filters.machine
  );
  const tasks = (tasksRes.data ?? []).filter(
    (t) => filters.machine === "all" || t.machine_code === filters.machine
  );
  const ops = (opsRes.data ?? []).filter(
    (o) => filters.machine === "all" || o.machine_code === filters.machine
  );

  const totalRunHours = ops.reduce((acc, o) => acc + (o.hours ?? 0), 0);
  const totalRunArea = ops.reduce((acc, o) => acc + (o.area_m2 ?? 0), 0);

  const usageByMachine = new Map<string, MachineCumulativeUsage>();
  for (const o of ops) {
    const code = o.machine_code ?? defaultMachineCode;
    const cur = usageByMachine.get(code) ?? { totalHours: 0, totalAreaM2: 0 };
    cur.totalHours += o.hours ?? 0;
    cur.totalAreaM2 += o.area_m2 ?? 0;
    usageByMachine.set(code, cur);
  }

  const evaluatedTasks = tasks.map((t) => {
    const usage = usageByMachine.get(t.machine_code) ?? {
      totalHours: totalRunHours,
      totalAreaM2: totalRunArea,
    };
    return evaluatePmTask(t, usage);
  });
  const overdueCount = evaluatedTasks.filter((t) => t.dueState === "overdue").length;
  const dueSoonCount = evaluatedTasks.filter((t) => t.dueState === "due_soon").length;

  const openOrders = workOrders.filter(
    (w) => w.status === "open" || w.status === "in_progress"
  );
  const completedOrders = workOrders.filter((w) => w.status === "completed");

  return (
    <div className="p-space-lg space-y-space-lg max-w-[1720px] mx-auto w-full">
      {/* Header Banner */}
      <PageHeroBanner
        icon="build"
        sectionTag="ERP MAINTENANCE"
        title="Preventive Maintenance & Work Orders"
        badge={
          <span className="px-2 py-0.5 rounded-full bg-surface-container-high text-on-surface font-label-sm text-[10px] tracking-wider uppercase font-bold">
            {openOrders.length} OPEN WORK ORDERS • {tasks.length} SCHEDULES
          </span>
        }
        description={
          <>
            Preventive schedules (<code className="font-mono">maintenance_tasks</code>) and active repair backlog (<code className="font-mono">work_orders</code>) linked to telemetry alert rules.
          </>
        }
        actions={
          <>
            <a
              href="/api/export?dataset=work_orders"
              className="px-space-sm py-1.5 rounded-lg bg-surface-container hover:bg-surface-container-high text-on-surface font-label-sm text-label-sm uppercase flex items-center gap-1.5 border border-outline-variant/60 transition-colors"
            >
              <span className="material-symbols-outlined text-[15px]">
                file_download
              </span>
              Export Work Orders CSV
            </a>
            <Link
              href="/dashboard/machine-health"
              className="px-space-sm py-1.5 rounded-lg bg-secondary text-on-secondary font-label-sm text-label-sm uppercase font-semibold flex items-center gap-1.5 hover:bg-secondary-fixed transition-colors"
            >
              <span className="material-symbols-outlined text-[15px]">
                monitor_heart
              </span>
              Telemetry Alert Rules
            </Link>
          </>
        }
      />

      {/* KPI Blocks */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-space-sm font-mono">
        <div className="bg-surface-container rounded-lg p-space-sm border border-outline-variant/60">
          <span className="font-label-sm text-[10px] uppercase text-outline">
            Open / In-Progress Work Orders
          </span>
          <div className="font-data-display text-data-display text-on-surface font-bold mt-1">
            {fmtInt(openOrders.length)}
          </div>
          <span className="text-[11px] text-tertiary mt-1 block">
            {fmtInt(completedOrders.length)} completed historically
          </span>
        </div>

        <div className="bg-surface-container rounded-lg p-space-sm border border-outline-variant/60">
          <span className="font-label-sm text-[10px] uppercase text-outline">
            Preventive Maintenance Schedules
          </span>
          <div className="font-data-display text-data-display text-secondary font-bold mt-1">
            {fmtInt(tasks.length)}
          </div>
          <span className="text-[11px] text-outline mt-1 block">
            <span className={overdueCount > 0 ? "text-error font-bold" : ""}>
              {overdueCount} Overdue
            </span>{" "}
            ·{" "}
            <span className={dueSoonCount > 0 ? "text-warning font-bold" : ""}>
              {dueSoonCount} Due Soon
            </span>
          </span>
        </div>

        <div className="bg-surface-container rounded-lg p-space-sm border border-outline-variant/60">
          <span className="font-label-sm text-[10px] uppercase text-outline">
            Cumulative Machine Runtime
          </span>
          <div className="font-data-display text-data-display text-tertiary font-bold mt-1">
            {fmt(totalRunHours, 1, "h")}
          </div>
          <span className="text-[11px] text-outline mt-1 block">
            Across {fmtInt(ops.length)} completed cuts
          </span>
        </div>

        <div className="bg-surface-container rounded-lg p-space-sm border border-outline-variant/60">
          <span className="font-label-sm text-[10px] uppercase text-outline">
            Cumulative Sawn Area
          </span>
          <div className="font-data-display text-data-display text-primary font-bold mt-1">
            {fmt(totalRunArea, 0, "m²")}
          </div>
          <span className="text-[11px] text-outline mt-1 block">
            Used for area-based PM intervals
          </span>
        </div>
      </div>

      {/* Forms: Create Work Order & Create PM Schedule */}
      {canManage && (
        <div className="grid grid-cols-1 xl:grid-cols-2 gap-space-md">
          <form
            action={createWorkOrderAction}
            className="bg-surface-container rounded-xl p-space-md border border-outline-variant/60 space-y-3 font-mono text-xs"
          >
            <div className="flex items-center justify-between">
              <h2 className="font-headline-sm text-headline-sm text-on-surface font-semibold font-sans">
                Create Maintenance Work Order
              </h2>
              <span className="text-[10px] uppercase text-secondary bg-secondary/10 px-2 py-0.5 rounded">
                work_orders
              </span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <select
                name="machineName"
                defaultValue={defaultMachineCode}
                required
                className="bg-surface-container-lowest border border-outline-variant rounded px-2.5 py-1.5 text-on-surface"
              >
                {machines.map((m) => (
                  <option key={m.code} value={m.code}>
                    {m.code} — {m.name}
                  </option>
                ))}
              </select>
              <input
                type="text"
                name="title"
                required
                placeholder="Work Order Task Title"
                className="sm:col-span-2 bg-surface-container-lowest border border-outline-variant rounded px-2.5 py-1.5 text-on-surface"
              />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-4 gap-2">
              <select
                name="priority"
                defaultValue="high"
                className="bg-surface-container-lowest border border-outline-variant rounded px-2 py-1.5 text-on-surface"
              >
                <option value="low">low</option>
                <option value="normal">normal</option>
                <option value="high">high</option>
                <option value="critical">critical</option>
              </select>
              <input
                type="text"
                name="assignedTo"
                placeholder="Assigned Tech"
                className="bg-surface-container-lowest border border-outline-variant rounded px-2.5 py-1.5 text-on-surface"
              />
              <input
                type="text"
                name="description"
                placeholder="Notes / Description"
                className="bg-surface-container-lowest border border-outline-variant rounded px-2.5 py-1.5 text-on-surface"
              />
              <button
                type="submit"
                className="bg-secondary text-on-secondary rounded px-3 py-1.5 font-bold uppercase hover:bg-secondary-fixed transition-colors"
              >
                Dispatch WO
              </button>
            </div>
          </form>

          <form
            action={createMaintenanceTaskAction}
            className="bg-surface-container rounded-xl p-space-md border border-outline-variant/60 space-y-3 font-mono text-xs"
          >
            <div className="flex items-center justify-between">
              <h2 className="font-headline-sm text-headline-sm text-on-surface font-semibold font-sans">
                Add Preventive Maintenance Schedule
              </h2>
              <span className="text-[10px] uppercase text-tertiary bg-tertiary/10 px-2 py-0.5 rounded">
                maintenance_tasks
              </span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <select
                name="machineName"
                defaultValue={defaultMachineCode}
                required
                className="bg-surface-container-lowest border border-outline-variant rounded px-2.5 py-1.5 text-on-surface"
              >
                {machines.map((m) => (
                  <option key={m.code} value={m.code}>
                    {m.code} — {m.name}
                  </option>
                ))}
              </select>
              <input
                type="text"
                name="title"
                required
                placeholder="Preventive Task (e.g. Spindle Bearing Greasing)"
                className="sm:col-span-2 bg-surface-container-lowest border border-outline-variant rounded px-2.5 py-1.5 text-on-surface"
              />
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              <select
                name="triggerType"
                defaultValue="hours"
                className="bg-surface-container-lowest border border-outline-variant rounded px-2 py-1.5 text-on-surface"
              >
                <option value="hours">hours</option>
                <option value="area_m2">area_m2</option>
                <option value="calendar_days">calendar_days</option>
              </select>
              <input
                type="number"
                step="1"
                name="triggerInterval"
                defaultValue={500}
                required
                placeholder="Interval"
                className="bg-surface-container-lowest border border-outline-variant rounded px-2.5 py-1.5 text-on-surface"
              />
              <button
                type="submit"
                className="bg-primary text-on-primary rounded px-3 py-1.5 font-bold uppercase hover:bg-primary-fixed transition-colors"
              >
                Add Schedule
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Work Orders Table */}
      <div className="bg-surface-container rounded-xl p-space-md border border-outline-variant/60 space-y-space-md">
        <div className="flex items-center justify-between pb-1">
          <h2 className="font-headline-sm text-headline-sm text-on-surface font-semibold">
            Work Orders Ledger (work_orders Table)
          </h2>
          <span className="font-mono text-[11px] text-outline">
            Showing {workOrders.length} work orders
          </span>
        </div>

        <div className="overflow-x-auto rounded-lg bg-surface-container-lowest">
          <table className="w-full text-left border-collapse text-body-sm">
            <thead>
              <tr className="bg-surface-container-low text-outline font-label-sm text-[11px] uppercase tracking-wider h-9">
                <th className="px-3 py-2">WO #</th>
                <th className="px-3 py-2">Machine</th>
                <th className="px-3 py-2">Title &amp; Description</th>
                <th className="px-3 py-2 text-center">Priority</th>
                <th className="px-3 py-2">Assigned Tech</th>
                <th className="px-3 py-2">Created / Completed</th>
                <th className="px-3 py-2 text-center">Status</th>
                {canUpdateStatus && (
                  <th className="px-3 py-2 text-right">Update</th>
                )}
              </tr>
            </thead>
            <tbody className="divide-y divide-surface-container-high/40 font-mono text-[12px]">
              {workOrders.length === 0 ? (
                <tr>
                  <td
                    colSpan={canUpdateStatus ? 8 : 7}
                    className="px-4 py-8 text-center text-outline"
                  >
                    No work orders created yet. Use the form above or dispatch one from Machine Health.
                  </td>
                </tr>
              ) : (
                workOrders.map((wo) => (
                  <tr
                    key={wo.id}
                    className="hover:bg-surface-container-high/40 transition-colors"
                  >
                    <td className="px-3 py-2.5 text-secondary font-bold">
                      {wo.wo_number}
                    </td>
                    <td className="px-3 py-2.5 text-on-surface font-sans font-semibold">
                      {wo.machine_code}
                    </td>
                    <td className="px-3 py-2.5 font-sans">
                      <div className="text-on-surface font-semibold">
                        {wo.title}
                      </div>
                      {wo.description && (
                        <div className="text-[11px] text-outline">
                          {wo.description}
                        </div>
                      )}
                    </td>
                    <td className="px-3 py-2.5 text-center uppercase font-bold">
                      <span
                        className={`px-2 py-0.5 rounded text-[10px] ${
                          wo.priority === "critical"
                            ? "text-error bg-error/15"
                            : wo.priority === "high"
                            ? "text-warning bg-warning/15"
                            : "text-secondary bg-secondary/15"
                        }`}
                      >
                        {wo.priority}
                      </span>
                    </td>
                    <td className="px-3 py-2.5 text-on-surface-variant font-sans">
                      {wo.assigned_to ?? "—"}
                    </td>
                    <td className="px-3 py-2.5 text-outline text-[11px]">
                      {fmtDate(wo.created_at)}
                      {wo.completed_at ? ` → ${fmtDate(wo.completed_at)}` : ""}
                    </td>
                    <td className="px-3 py-2.5 text-center uppercase font-bold text-tertiary">
                      {wo.status}
                    </td>
                    {canUpdateStatus && (
                      <td className="px-3 py-2.5 text-right">
                        <form
                          action={updateWorkOrderStatusAction}
                          className="inline-flex items-center gap-1"
                        >
                          <input
                            type="hidden"
                            name="workOrderId"
                            value={wo.id}
                          />
                          <select
                            name="status"
                            defaultValue={wo.status}
                            className="bg-surface-container border border-outline-variant rounded px-2 py-0.5 text-[11px]"
                          >
                            <option value="open">open</option>
                            <option value="in_progress">in_progress</option>
                            <option value="completed">completed</option>
                            <option value="cancelled">cancelled</option>
                          </select>
                          <button
                            type="submit"
                            className="px-2 py-0.5 rounded bg-secondary text-on-secondary text-[10px] font-bold uppercase"
                          >
                            Save
                          </button>
                        </form>
                      </td>
                    )}
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Preventive Schedules Table with Live Due / Overdue Engine */}
      <div className="bg-surface-container rounded-xl p-space-md border border-outline-variant/60 space-y-3">
        <div className="flex items-center justify-between flex-wrap gap-2">
          <div>
            <h2 className="font-headline-sm text-headline-sm text-on-surface font-semibold">
              Preventive Maintenance Schedules &amp; Due Engine (maintenance_tasks)
            </h2>
            <p className="font-mono text-[11px] text-outline">
              Live progress against each machine&apos;s cumulative runtime hours, sawn m², and calendar days. Completing a linked WO resets the counter automatically.
            </p>
          </div>
          {(overdueCount > 0 || dueSoonCount > 0) && (
            <span className="px-2.5 py-1 rounded-full bg-error/15 text-error font-mono text-[10px] font-bold uppercase">
              {overdueCount} OVERDUE · {dueSoonCount} DUE SOON
            </span>
          )}
        </div>
        <PmScheduleTable tasks={evaluatedTasks} canManage={canManage} />
      </div>
    </div>
  );
}
