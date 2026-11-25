import { getCurrentProfile } from "@/lib/auth";
import { createUserServerClient } from "@/lib/supabase/server";
import { fmt, fmtInt, fmtDate, type RollerGrooveKpiRow } from "@/lib/kpi";
import {
  updateFactorySettingsAction,
  updateRollerGrooveAction,
} from "./actions";
import { updateWorkShiftAction } from "../operator-log/actions";
import {
  DEFAULT_WORK_SHIFTS,
  formatShiftTimeShort,
  type WorkShiftConfig,
} from "@/lib/operator-shifts";
import { PageHeroBanner } from "../components/PageHeroBanner";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Factory Settings & Algorithm Calibration | WireCut OS",
  description:
    "Reversal overhead factors, slab slicing constants, telemetry down-sampling intervals, and roller groove sets",
};

export default async function SettingsPage() {
  const [profile, supabase] = await Promise.all([
    getCurrentProfile(),
    createUserServerClient(),
  ]);

  const canManage =
    profile?.role === "admin" || profile?.role === "supervisor";

  const [settingsRes, groovesRes, shiftsRes] = await Promise.all([
    supabase.from("settings").select("*").maybeSingle(),
    supabase
      .from("roller_groove_kpis")
      .select("*")
      .order("groove_set", { ascending: true }),
    supabase
      .from("work_shifts")
      .select("code, name, start_time, end_time, sort_order, is_active")
      .order("sort_order", { ascending: true }),
  ]);

  const slabFactor = settingsRes.data?.slab_factor ?? 52;
  const reversalOverheadMin = settingsRes.data?.reversal_overhead_min ?? 0.2;
  const telemetrySamplingSec = settingsRes.data?.telemetry_sampling_sec ?? 60;

  const grooves = (groovesRes.data ?? []) as RollerGrooveKpiRow[];
  const workShifts: WorkShiftConfig[] =
    shiftsRes.data && shiftsRes.data.length > 0
      ? shiftsRes.data
      : DEFAULT_WORK_SHIFTS;

  return (
    <div className="p-space-lg space-y-space-lg max-w-[1720px] mx-auto w-full">
      {/* Header Banner */}
      <PageHeroBanner
        icon="settings"
        sectionTag="ADMIN CONFIG"
        title="Factory Settings & KPI Calibration"
        badge={
          <span className="px-2 py-0.5 rounded-full bg-surface-container-high text-outline font-label-sm text-[10px] tracking-wider uppercase font-bold">
            SYSTEM CONFIG (settings &amp; roller_grooves)
          </span>
        }
        description={
          <>
            Authoritative parameters from AGENTS22.md §5: <code className="font-mono">slab_factor</code>, <code className="font-mono">reversal_overhead_min</code>, <code className="font-mono">telemetry_sampling_sec</code>, and guide roller groove usage sets 1–6.
          </>
        }
      />

      {/* Settings Form */}
      <form
        action={updateFactorySettingsAction}
        className="bg-surface-container rounded-xl p-space-md border border-outline-variant/60 space-y-space-md"
      >
        <div className="flex items-center justify-between pb-2 border-b border-outline-variant/40 flex-wrap gap-2">
          <div className="flex items-center gap-2">
            <span className="material-symbols-outlined text-secondary text-[20px]">
              calculate
            </span>
            <h2 className="font-headline-sm text-headline-sm text-on-surface font-semibold">
              KPI Mathematical Constants (public.settings)
            </h2>
          </div>
          {canManage && (
            <button
              type="submit"
              className="px-4 py-1.5 rounded bg-secondary text-on-secondary font-label-sm text-label-sm uppercase font-bold flex items-center gap-1 hover:bg-secondary-fixed transition-colors"
            >
              <span className="material-symbols-outlined text-[15px]">
                save
              </span>
              Save Calibration
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-space-md text-body-sm">
          <div>
            <label className="font-label-sm text-[11px] uppercase text-outline block mb-1 font-mono">
              Slab Factor (slab_factor)
            </label>
            <input
              type="number"
              name="slabFactor"
              defaultValue={slabFactor}
              disabled={!canManage}
              className="w-full bg-surface-container-lowest border border-outline-variant rounded px-3 py-1.5 font-mono text-on-surface text-body-sm focus:border-secondary focus:outline-none"
            />
            <span className="text-[11px] text-outline block mt-1">
              Slices per metre of block width (Area = L×W×H × factor / 10⁹)
            </span>
          </div>

          <div>
            <label className="font-label-sm text-[11px] uppercase text-outline block mb-1 font-mono">
              Reversal Overhead (reversal_overhead_min)
            </label>
            <input
              type="number"
              step="0.05"
              name="reversalOverheadMin"
              defaultValue={reversalOverheadMin}
              disabled={!canManage}
              className="w-full bg-surface-container-lowest border border-outline-variant rounded px-3 py-1.5 font-mono text-on-surface text-body-sm focus:border-secondary focus:outline-none"
            />
            <span className="text-[11px] text-outline block mt-1">
              Minutes added per cycle in <code className="font-mono">operation_steps_calc</code>
            </span>
          </div>

          <div>
            <label className="font-label-sm text-[11px] uppercase text-outline block mb-1 font-mono">
              Telemetry Down-Sample Interval (sec)
            </label>
            <select
              name="telemetrySamplingSec"
              defaultValue={String(telemetrySamplingSec)}
              disabled={!canManage}
              className="w-full bg-surface-container-lowest border border-outline-variant rounded px-3 py-1.5 font-mono text-on-surface text-body-sm focus:border-secondary focus:outline-none"
            >
              <option value="20">20 seconds (Raw Machine Log)</option>
              <option value="30">30 seconds</option>
              <option value="60">60 seconds (Default 1-Min Mean)</option>
              <option value="120">120 seconds</option>
            </select>
            <span className="text-[11px] text-outline block mt-1">
              Bucket interval for telemetry ingestion downsampling
            </span>
          </div>
        </div>
      </form>

      {/* Fixed Work Shifts Schedule (`public.work_shifts`) */}
      <div className="bg-surface-container rounded-xl p-space-md border border-outline-variant/60 space-y-space-md">
        <div className="flex items-center justify-between pb-2 border-b border-outline-variant/40 flex-wrap gap-2">
          <div className="flex items-center gap-2">
            <span className="material-symbols-outlined text-secondary text-[20px]">
              schedule
            </span>
            <div>
              <h2 className="font-headline-sm text-headline-sm text-on-surface font-semibold">
                Fixed Work Shifts Schedule (مواعيد الورديات الثابتة — public.work_shifts)
              </h2>
              <p className="font-mono text-[11px] text-outline">
                Two fixed daily shifts used for operator shift logging and multi-shift operation hour splits.
              </p>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-space-md">
          {workShifts.map((sh) => (
            <form
              key={sh.code}
              action={updateWorkShiftAction}
              className="bg-surface-container-low rounded-lg p-4 border border-outline-variant/50 space-y-3 font-mono text-xs"
            >
              <input type="hidden" name="code" value={sh.code} />
              <div className="flex items-center justify-between">
                <span className="text-[11px] uppercase font-bold text-secondary">
                  Shift Code: {sh.code}
                </span>
                <span className="text-[11px] text-outline">
                  {formatShiftTimeShort(sh.start_time)} →{" "}
                  {formatShiftTimeShort(sh.end_time)}
                </span>
              </div>
              <div>
                <label className="block text-[10px] uppercase text-outline mb-1">
                  Shift Name
                </label>
                <input
                  type="text"
                  name="name"
                  defaultValue={sh.name}
                  disabled={!canManage}
                  required
                  className="w-full h-9 px-2.5 rounded bg-surface-container-lowest border border-outline-variant text-on-surface font-sans"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[10px] uppercase text-outline mb-1">
                    Start Time (بداية الوردية)
                  </label>
                  <input
                    type="time"
                    name="start_time"
                    defaultValue={formatShiftTimeShort(sh.start_time)}
                    disabled={!canManage}
                    required
                    className="w-full h-9 px-2.5 rounded bg-surface-container-lowest border border-outline-variant text-on-surface"
                  />
                </div>
                <div>
                  <label className="block text-[10px] uppercase text-outline mb-1">
                    End Time (نهاية الوردية)
                  </label>
                  <input
                    type="time"
                    name="end_time"
                    defaultValue={formatShiftTimeShort(sh.end_time)}
                    disabled={!canManage}
                    required
                    className="w-full h-9 px-2.5 rounded bg-surface-container-lowest border border-outline-variant text-on-surface"
                  />
                </div>
              </div>
              {canManage && (
                <div className="flex justify-end">
                  <button
                    type="submit"
                    className="px-3 py-1.5 rounded bg-secondary text-on-secondary text-[11px] font-bold uppercase hover:bg-secondary-fixed transition-colors"
                  >
                    Save Shift
                  </button>
                </div>
              )}
            </form>
          ))}
        </div>
      </div>

      {/* Guide Roller Groove Sets (roller_groove_kpis) */}
      <div className="bg-surface-container rounded-xl p-space-md border border-outline-variant/60 space-y-space-md">
        <div className="flex items-center justify-between pb-1 flex-wrap gap-2">
          <div>
            <h2 className="font-headline-sm text-headline-sm text-on-surface font-semibold">
              Guide Roller Groove Sets 1–6 Usage (roller_groove_kpis SQL View)
            </h2>
            <p className="font-mono text-[11px] text-outline">
              Aggregated from <code className="text-secondary">operation_details.groove_use_no</code> across all completed operations
            </p>
          </div>
        </div>

        <div className="overflow-x-auto rounded-lg bg-surface-container-lowest">
          <table className="w-full text-left border-collapse text-body-sm">
            <thead>
              <tr className="bg-surface-container-low text-outline font-label-sm text-[11px] uppercase tracking-wider h-9">
                <th className="px-3 py-2">Groove Set</th>
                <th className="px-3 py-2 text-center">Ops Used</th>
                <th className="px-3 py-2 text-right">Total Area (m²)</th>
                <th className="px-3 py-2 text-right">Cutting Hours</th>
                <th className="px-3 py-2">Last Used At</th>
                <th className="px-3 py-2 text-right">Current / Max Uses</th>
                <th className="px-3 py-2">Status &amp; Notes</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-surface-container-high/40 font-mono text-[12px]">
              {grooves.map((g) => (
                <tr
                  key={g.groove_set}
                  className="hover:bg-surface-container-high/40 transition-colors"
                >
                  <td className="px-3 py-2.5 text-secondary font-bold">
                    Set #{g.groove_set}
                  </td>
                  <td className="px-3 py-2.5 text-center text-on-surface font-semibold">
                    {fmtInt(g.logged_operations)}
                  </td>
                  <td className="px-3 py-2.5 text-right text-secondary font-bold">
                    {fmt(g.total_area_m2, 1)}
                  </td>
                  <td className="px-3 py-2.5 text-right text-on-surface">
                    {fmt(g.total_hours, 1, "h")}
                  </td>
                  <td className="px-3 py-2.5 text-outline text-[11px]">
                    {fmtDate(g.last_used_at)}
                  </td>
                  <td className="px-3 py-2.5 text-right text-outline">
                    {fmtInt(g.current_uses)} / {fmtInt(g.max_uses)}
                  </td>
                  <td className="px-3 py-2">
                    {canManage ? (
                      <form
                        action={updateRollerGrooveAction}
                        className="flex flex-wrap items-center gap-1.5"
                      >
                        <input
                          type="hidden"
                          name="grooveSet"
                          value={g.groove_set ?? 1}
                        />
                        <select
                          name="status"
                          defaultValue={g.status ?? "active"}
                          className="bg-surface-container border border-outline-variant rounded px-2 py-0.5 text-[11px] text-on-surface"
                        >
                          <option value="active">active</option>
                          <option value="worn">worn</option>
                          <option value="re-grooving">re-grooving</option>
                        </select>
                        <input
                          type="number"
                          name="maxUses"
                          defaultValue={g.max_uses ?? 50}
                          className="w-16 bg-surface-container border border-outline-variant rounded px-1.5 py-0.5 text-[11px] text-right"
                        />
                        <input
                          type="text"
                          name="notes"
                          defaultValue={g.notes ?? ""}
                          placeholder="Notes..."
                          className="flex-1 min-w-[140px] bg-surface-container border border-outline-variant rounded px-2 py-0.5 text-[11px] font-sans"
                        />
                        <button
                          type="submit"
                          className="px-2 py-0.5 rounded bg-secondary text-on-secondary text-[10px] font-bold uppercase"
                        >
                          Update
                        </button>
                      </form>
                    ) : (
                      <span>
                        {g.status} — {g.notes ?? "—"}
                      </span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
