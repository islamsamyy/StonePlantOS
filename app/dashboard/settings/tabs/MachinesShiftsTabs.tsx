"use client";

import {
  DAY_OF_WEEK_OPTIONS,
  type MachineRecord,
  type PlantHolidayRecord,
  type PlatformConfig,
  type WorkShiftRecord,
} from "@/lib/platform-config";
import { fmt, fmtDate, fmtInt, type RollerGrooveKpiRow } from "@/lib/kpi";
import {
  createPlantHolidayAction,
  deleteMachineAction,
  deletePlantHolidayAction,
  deleteWorkShiftAction,
  updateRollerGrooveAction,
  updateScheduleConfigAction,
  upsertMachineAction,
  upsertWorkShiftAction,
} from "../actions";
import {
  ActionStatusBanner,
  INPUT_CLS,
  LABEL_CLS,
  SaveButton,
  SettingsSectionCard,
  useSettingsAction,
} from "../components/SettingsFormFeedback";

function GrooveRowForm({
  groove,
  canManage,
}: {
  groove: RollerGrooveKpiRow;
  canManage: boolean;
}) {
  const { formAction, isPending } = useSettingsAction(updateRollerGrooveAction);
  if (!canManage) {
    return (
      <span>
        {groove.status} — {groove.notes ?? "—"}
      </span>
    );
  }
  return (
    <form action={formAction} className="flex flex-wrap items-center gap-1.5">
      <input type="hidden" name="grooveSet" value={groove.groove_set ?? 1} />
      <select
        name="status"
        defaultValue={groove.status ?? "active"}
        className="bg-surface-container border border-outline-variant rounded px-2 py-1 text-[11px] text-on-surface"
      >
        <option value="active">active</option>
        <option value="worn">worn</option>
        <option value="re-grooving">re-grooving</option>
      </select>
      <input
        type="number"
        name="maxUses"
        defaultValue={groove.max_uses ?? 50}
        className="w-16 bg-surface-container border border-outline-variant rounded px-1.5 py-1 text-[11px] text-right"
      />
      <input
        type="text"
        name="notes"
        defaultValue={groove.notes ?? ""}
        placeholder="Notes..."
        className="flex-1 min-w-[130px] bg-surface-container border border-outline-variant rounded px-2 py-1 text-[11px] font-sans"
      />
      <button
        type="submit"
        disabled={isPending}
        className="px-2.5 py-1 rounded bg-secondary text-on-secondary text-[10px] font-bold uppercase disabled:opacity-50 cursor-pointer"
      >
        {isPending ? "..." : "Update"}
      </button>
    </form>
  );
}

function DeleteMachineButton({ code }: { code: string }) {
  const { formAction, isPending } = useSettingsAction(deleteMachineAction);
  return (
    <form action={formAction}>
      <input type="hidden" name="code" value={code} />
      <button
        type="submit"
        disabled={isPending}
        title={`Remove ${code}`}
        className="px-2 py-1 rounded border border-error/40 text-error hover:bg-error/10 text-[10px] font-bold uppercase disabled:opacity-50 cursor-pointer"
      >
        {isPending ? "..." : "Remove"}
      </button>
    </form>
  );
}

export function MachinesGroovesTab({
  machines,
  grooves,
  canManage,
  isAdmin,
}: {
  machines: MachineRecord[];
  grooves: RollerGrooveKpiRow[];
  canManage: boolean;
  isAdmin: boolean;
}) {
  const { state, formAction, isPending } = useSettingsAction(upsertMachineAction);

  return (
    <div className="space-y-space-md">
      <SettingsSectionCard
        icon="precision_manufacturing"
        title="Multi-Wire Saw Fleet Registry (public.machines)"
        subtitle="Register and configure every cutting machine across the plant. Machines added here automatically populate header filters, operations, and maintenance dropdowns."
        badge={
          <span className="px-2 py-0.5 rounded-full bg-secondary/15 text-secondary text-[10px] font-mono font-bold uppercase">
            {machines.length} {machines.length === 1 ? "SAW" : "SAWS"}
          </span>
        }
      >
        <ActionStatusBanner state={state} />

        <div className="overflow-x-auto rounded-lg bg-surface-container-lowest border border-outline-variant/40">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-surface-container-low text-outline text-[10px] uppercase tracking-wider h-9 font-mono">
                <th className="px-3 py-2">Code</th>
                <th className="px-3 py-2">Machine Name / Model</th>
                <th className="px-3 py-2 text-center">Wires</th>
                <th className="px-3 py-2 text-center">Max Block (mm)</th>
                <th className="px-3 py-2 text-center">Power</th>
                <th className="px-3 py-2 text-center">Status</th>
                {isAdmin && <th className="px-3 py-2 text-right">Actions</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-surface-container-high/40 font-mono">
              {machines.map((m) => (
                <tr key={m.code} className="hover:bg-surface-container-high/30">
                  <td className="px-3 py-2.5 font-bold text-secondary">
                    {m.code}
                    {m.is_default && (
                      <span className="ml-1.5 px-1.5 py-0.5 rounded bg-tertiary/15 text-tertiary text-[9px] uppercase">
                        DEFAULT
                      </span>
                    )}
                  </td>
                  <td className="px-3 py-2.5 font-sans">
                    <div className="font-semibold text-on-surface">{m.name}</div>
                    {(m.manufacturer || m.model) && (
                      <div className="text-[11px] text-outline">
                        {[m.manufacturer, m.model].filter(Boolean).join(" · ")}
                      </div>
                    )}
                  </td>
                  <td className="px-3 py-2.5 text-center">
                    {m.wire_count ? `${m.wire_count}w` : "—"}
                  </td>
                  <td className="px-3 py-2.5 text-center text-outline">
                    {m.max_block_l_mm || m.max_block_w_mm || m.max_block_h_mm
                      ? `${m.max_block_l_mm ?? "—"}×${m.max_block_w_mm ?? "—"}×${m.max_block_h_mm ?? "—"}`
                      : "—"}
                  </td>
                  <td className="px-3 py-2.5 text-center">
                    {m.power_rating_kw ? `${m.power_rating_kw} kW` : "—"}
                  </td>
                  <td className="px-3 py-2.5 text-center">
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] uppercase font-bold ${
                        m.status === "active"
                          ? "bg-tertiary/15 text-tertiary"
                          : m.status === "maintenance"
                          ? "bg-warning-container text-warning"
                          : "bg-surface-container-high text-outline"
                      }`}
                    >
                      {m.status}
                    </span>
                  </td>
                  {isAdmin && (
                    <td className="px-3 py-2.5 text-right">
                      <DeleteMachineButton code={m.code} />
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {canManage && (
          <form
            action={formAction}
            className="p-4 rounded-xl bg-surface-container-lowest border border-outline-variant/60 space-y-3"
          >
            <div className="flex items-center justify-between flex-wrap gap-2">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-on-surface">
                Add or Update Saw (enter existing code to update)
              </h3>
              <SaveButton pending={isPending} label="Save Machine" icon="add_circle" />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              <div>
                <label className={LABEL_CLS}>Machine Code *</label>
                <input
                  type="text"
                  name="code"
                  required
                  placeholder="e.g. MWS-02"
                  className={`${INPUT_CLS} font-mono uppercase`}
                />
              </div>
              <div>
                <label className={LABEL_CLS}>Display Name *</label>
                <input
                  type="text"
                  name="name"
                  required
                  placeholder="Multi-Wire Saw #02"
                  className={INPUT_CLS}
                />
              </div>
              <div>
                <label className={LABEL_CLS}>Manufacturer</label>
                <input
                  type="text"
                  name="manufacturer"
                  placeholder="e.g. Pedrini / Breton"
                  className={INPUT_CLS}
                />
              </div>
              <div>
                <label className={LABEL_CLS}>Model</label>
                <input
                  type="text"
                  name="model"
                  placeholder="e.g. MWS-72"
                  className={INPUT_CLS}
                />
              </div>
              <div>
                <label className={LABEL_CLS}>Wire Count</label>
                <input
                  type="number"
                  name="wire_count"
                  placeholder="e.g. 60"
                  className={`${INPUT_CLS} font-mono`}
                />
              </div>
              <div>
                <label className={LABEL_CLS}>Power Rating (kW)</label>
                <input
                  type="number"
                  step="0.5"
                  name="power_rating_kw"
                  placeholder="e.g. 160"
                  className={`${INPUT_CLS} font-mono`}
                />
              </div>
              <div>
                <label className={LABEL_CLS}>Status</label>
                <select name="status" defaultValue="active" className={INPUT_CLS}>
                  <option value="active">active</option>
                  <option value="maintenance">maintenance</option>
                  <option value="retired">retired</option>
                </select>
              </div>
              <div className="flex items-end pb-1">
                <label className="flex items-center gap-2 text-xs text-on-surface cursor-pointer">
                  <input type="checkbox" name="is_default" className="accent-secondary" />
                  Set as Default Plant Saw
                </label>
              </div>
            </div>
          </form>
        )}
      </SettingsSectionCard>

      {/* Roller Groove Sets */}
      <SettingsSectionCard
        icon="tire_repair"
        title="Guide Roller Groove Sets 1–6 (roller_groove_kpis)"
        subtitle="Track cumulative sawn area, cutting hours, wear status, and max-use replacement thresholds per guide roller groove set."
      >
        <div className="overflow-x-auto rounded-lg bg-surface-container-lowest border border-outline-variant/40">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-surface-container-low text-outline text-[10px] uppercase tracking-wider h-9 font-mono">
                <th className="px-3 py-2">Groove Set</th>
                <th className="px-3 py-2 text-center">Ops Used</th>
                <th className="px-3 py-2 text-right">Total Area (m²)</th>
                <th className="px-3 py-2 text-right">Cutting Hours</th>
                <th className="px-3 py-2">Last Used At</th>
                <th className="px-3 py-2 text-right">Current / Max</th>
                <th className="px-3 py-2">Status, Max Uses &amp; Notes</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-surface-container-high/40 font-mono">
              {grooves.map((g) => (
                <tr key={g.groove_set} className="hover:bg-surface-container-high/30">
                  <td className="px-3 py-2.5 text-secondary font-bold">
                    Set #{g.groove_set}
                  </td>
                  <td className="px-3 py-2.5 text-center font-semibold">
                    {fmtInt(g.logged_operations)}
                  </td>
                  <td className="px-3 py-2.5 text-right text-secondary font-bold">
                    {fmt(g.total_area_m2, 1)}
                  </td>
                  <td className="px-3 py-2.5 text-right">
                    {fmt(g.total_hours, 1, "h")}
                  </td>
                  <td className="px-3 py-2.5 text-outline text-[11px]">
                    {fmtDate(g.last_used_at)}
                  </td>
                  <td className="px-3 py-2.5 text-right text-outline">
                    {fmtInt(g.current_uses)} / {fmtInt(g.max_uses)}
                  </td>
                  <td className="px-3 py-2">
                    <GrooveRowForm groove={g} canManage={canManage} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </SettingsSectionCard>
    </div>
  );
}

function DeleteShiftButton({ id }: { id: number }) {
  const { formAction, isPending } = useSettingsAction(deleteWorkShiftAction);
  return (
    <form action={formAction}>
      <input type="hidden" name="id" value={id} />
      <button
        type="submit"
        disabled={isPending}
        className="px-2 py-1 rounded border border-error/40 text-error hover:bg-error/10 text-[10px] font-bold uppercase cursor-pointer"
      >
        {isPending ? "..." : "Delete"}
      </button>
    </form>
  );
}

function DeleteHolidayButton({ id }: { id: number }) {
  const { formAction, isPending } = useSettingsAction(deletePlantHolidayAction);
  return (
    <form action={formAction}>
      <input type="hidden" name="id" value={id} />
      <button
        type="submit"
        disabled={isPending}
        className="px-2 py-1 rounded border border-error/40 text-error hover:bg-error/10 text-[10px] font-bold uppercase cursor-pointer"
      >
        {isPending ? "..." : "Delete"}
      </button>
    </form>
  );
}

export function ShiftsHolidaysTab({
  config,
  shifts,
  holidays,
  machines,
  canManage,
}: {
  config: PlatformConfig;
  shifts: WorkShiftRecord[];
  holidays: PlantHolidayRecord[];
  machines: MachineRecord[];
  canManage: boolean;
}) {
  const schedAction = useSettingsAction(updateScheduleConfigAction);
  const shiftAction = useSettingsAction(upsertWorkShiftAction);
  const holidayAction = useSettingsAction(createPlantHolidayAction);

  const sched = config.schedule_config;

  return (
    <div className="space-y-space-md">
      {/* Weekly Off-Shift Window */}
      <form action={schedAction.formAction}>
        <SettingsSectionCard
          icon="weekend"
          title="Weekly Off-Shift / Weekend Downtime Exclusion"
          subtitle="Inter-operation gaps overlapping this recurring weekly window are excluded from countable machine downtime in both SQL views and dashboard utilization."
          rightSlot={
            canManage && (
              <SaveButton pending={schedAction.isPending} label="Save Weekend Rule" />
            )
          }
        >
          <ActionStatusBanner state={schedAction.state} />

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 items-end">
            <label className="flex items-center gap-2.5 p-2.5 rounded-lg bg-surface-container-lowest border border-outline-variant/60 cursor-pointer h-10">
              <input
                type="checkbox"
                name="weekend_enabled"
                defaultChecked={sched.weekend_enabled}
                disabled={!canManage}
                className="accent-secondary"
              />
              <span className="text-xs font-semibold text-on-surface">
                Exclude Weekly Off-Shift
              </span>
            </label>

            <div>
              <label className={LABEL_CLS}>Start Day of Week</label>
              <select
                name="weekend_start_dow"
                defaultValue={String(sched.weekend_start_dow)}
                disabled={!canManage}
                className={INPUT_CLS}
              >
                {DAY_OF_WEEK_OPTIONS.map((d) => (
                  <option key={d.value} value={d.value}>
                    {d.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className={LABEL_CLS}>Start Hour (0–23)</label>
              <input
                type="number"
                min={0}
                max={23}
                step="0.5"
                name="weekend_start_hour"
                defaultValue={sched.weekend_start_hour}
                disabled={!canManage}
                className={`${INPUT_CLS} font-mono`}
              />
            </div>

            <div>
              <label className={LABEL_CLS}>Duration (Hours)</label>
              <input
                type="number"
                min={0}
                max={168}
                step="1"
                name="weekend_duration_hours"
                defaultValue={sched.weekend_duration_hours}
                disabled={!canManage}
                className={`${INPUT_CLS} font-mono`}
              />
            </div>
          </div>
          <p className="text-[11px] font-mono text-outline">
            Default Maadi Marble schedule: Friday @ 00:00 for 32 hours (until Saturday 08:00 AM).
          </p>
        </SettingsSectionCard>
      </form>

      {/* Work Shifts */}
      <SettingsSectionCard
        icon="schedule"
        title="Plant Work Shifts (public.work_shifts)"
        subtitle="Define fixed factory shifts (e.g., 2×12h Day/Night or 3×8h shifts) used by operator shift logs and shift KPI attribution."
      >
        <ActionStatusBanner state={shiftAction.state} />

        <div className="overflow-x-auto rounded-lg bg-surface-container-lowest border border-outline-variant/40">
          <table className="w-full text-left border-collapse text-xs font-mono">
            <thead>
              <tr className="bg-surface-container-low text-outline text-[10px] uppercase tracking-wider h-9">
                <th className="px-3 py-2">Code</th>
                <th className="px-3 py-2">Shift Name</th>
                <th className="px-3 py-2">Start</th>
                <th className="px-3 py-2">End</th>
                <th className="px-3 py-2 text-center">Order</th>
                <th className="px-3 py-2 text-center">Active</th>
                {canManage && <th className="px-3 py-2 text-right">Action</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-surface-container-high/40">
              {shifts.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-3 py-4 text-center text-outline">
                    No shifts configured yet. Add Day and Night shifts below.
                  </td>
                </tr>
              ) : (
                shifts.map((s) => (
                  <tr key={s.id}>
                    <td className="px-3 py-2.5 text-secondary font-bold">{s.code}</td>
                    <td className="px-3 py-2.5 font-sans font-medium text-on-surface">
                      {s.name}
                    </td>
                    <td className="px-3 py-2.5">{s.start_time.slice(0, 5)}</td>
                    <td className="px-3 py-2.5">{s.end_time.slice(0, 5)}</td>
                    <td className="px-3 py-2.5 text-center">{s.sort_order}</td>
                    <td className="px-3 py-2.5 text-center">
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${
                          s.is_active
                            ? "bg-tertiary/15 text-tertiary"
                            : "bg-surface-container-high text-outline"
                        }`}
                      >
                        {s.is_active ? "Active" : "Disabled"}
                      </span>
                    </td>
                    {canManage && (
                      <td className="px-3 py-2.5 text-right">
                        <DeleteShiftButton id={s.id} />
                      </td>
                    )}
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {canManage && (
          <form
            action={shiftAction.formAction}
            className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3 p-3.5 rounded-xl bg-surface-container-lowest border border-outline-variant/60 items-end"
          >
            <div>
              <label className={LABEL_CLS}>Code *</label>
              <input
                type="text"
                name="code"
                required
                placeholder="day / night"
                className={`${INPUT_CLS} font-mono`}
              />
            </div>
            <div className="lg:col-span-2">
              <label className={LABEL_CLS}>Shift Name *</label>
              <input
                type="text"
                name="name"
                required
                placeholder="Day Shift (صباحي)"
                className={INPUT_CLS}
              />
            </div>
            <div>
              <label className={LABEL_CLS}>Start Time *</label>
              <input
                type="time"
                name="start_time"
                required
                defaultValue="08:00"
                className={`${INPUT_CLS} font-mono`}
              />
            </div>
            <div>
              <label className={LABEL_CLS}>End Time *</label>
              <input
                type="time"
                name="end_time"
                required
                defaultValue="20:00"
                className={`${INPUT_CLS} font-mono`}
              />
            </div>
            <div className="flex items-center justify-between gap-2">
              <input type="hidden" name="sort_order" value={shifts.length + 1} />
              <label className="flex items-center gap-1.5 text-xs cursor-pointer">
                <input type="checkbox" name="is_active" defaultChecked className="accent-secondary" />
                Active
              </label>
              <SaveButton pending={shiftAction.isPending} label="Save" icon="add" />
            </div>
          </form>
        )}
      </SettingsSectionCard>

      {/* Plant Holidays */}
      <SettingsSectionCard
        icon="event_busy"
        title="Plant Holidays & Planned Shutdowns (public.plant_holidays)"
        subtitle="Public holidays (e.g., Eid, National Day) or planned plant shutdowns automatically excluded from downtime calculations."
      >
        <ActionStatusBanner state={holidayAction.state} />

        <div className="overflow-x-auto rounded-lg bg-surface-container-lowest border border-outline-variant/40">
          <table className="w-full text-left border-collapse text-xs font-mono">
            <thead>
              <tr className="bg-surface-container-low text-outline text-[10px] uppercase tracking-wider h-9">
                <th className="px-3 py-2">Holiday / Shutdown</th>
                <th className="px-3 py-2">Start Date</th>
                <th className="px-3 py-2">End Date</th>
                <th className="px-3 py-2">Scope</th>
                <th className="px-3 py-2">Notes</th>
                {canManage && <th className="px-3 py-2 text-right">Action</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-surface-container-high/40">
              {holidays.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-3 py-4 text-center text-outline">
                    No holidays registered. Add upcoming holidays below to exclude them automatically.
                  </td>
                </tr>
              ) : (
                holidays.map((h) => (
                  <tr key={h.id}>
                    <td className="px-3 py-2.5 font-sans font-semibold text-on-surface">
                      {h.name}
                    </td>
                    <td className="px-3 py-2.5 text-secondary">{h.start_date}</td>
                    <td className="px-3 py-2.5 text-secondary">{h.end_date}</td>
                    <td className="px-3 py-2.5">
                      {h.machine_code ?? "All Saws"}
                    </td>
                    <td className="px-3 py-2.5 font-sans text-outline">
                      {h.notes ?? "—"}
                    </td>
                    {canManage && (
                      <td className="px-3 py-2.5 text-right">
                        <DeleteHolidayButton id={h.id} />
                      </td>
                    )}
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {canManage && (
          <form
            action={holidayAction.formAction}
            className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3 p-3.5 rounded-xl bg-surface-container-lowest border border-outline-variant/60 items-end"
          >
            <div className="lg:col-span-2">
              <label className={LABEL_CLS}>Holiday / Shutdown Name *</label>
              <input
                type="text"
                name="name"
                required
                placeholder="e.g. Eid Al-Fitr Holiday"
                className={INPUT_CLS}
              />
            </div>
            <div>
              <label className={LABEL_CLS}>Start Date *</label>
              <input type="date" name="start_date" required className={`${INPUT_CLS} font-mono`} />
            </div>
            <div>
              <label className={LABEL_CLS}>End Date *</label>
              <input type="date" name="end_date" required className={`${INPUT_CLS} font-mono`} />
            </div>
            <div>
              <label className={LABEL_CLS}>Machine Scope</label>
              <select name="machine_code" defaultValue="" className={INPUT_CLS}>
                <option value="">All Saws (Plant-wide)</option>
                {machines.map((m) => (
                  <option key={m.code} value={m.code}>
                    {m.code} — {m.name}
                  </option>
                ))}
              </select>
            </div>
            <div className="flex justify-end">
              <SaveButton pending={holidayAction.isPending} label="Add Holiday" icon="event" />
            </div>
          </form>
        )}
      </SettingsSectionCard>
    </div>
  );
}
