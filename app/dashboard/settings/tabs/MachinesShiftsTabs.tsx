"use client";

import Link from "next/link";
import {
  DAY_OF_WEEK_OPTIONS,
  type MachineRecord,
  type PlantHolidayRecord,
  type PlatformConfig,
  type WorkShiftRecord,
} from "@/lib/platform-config";
import {
  INPUT_MODES,
  MACHINE_TYPES,
  STAGE_TYPES,
  getStageLabel,
} from "@/lib/stoneplant";
import { fmt, fmtDate, fmtInt, type RollerGrooveKpiRow } from "@/lib/kpi";
import { useLocale } from "@/app/components/LocaleProvider";
import { translateDayOfWeek, translateStatus } from "@/lib/i18n";
import {
  createPlantHolidayAction,
  deleteMachineAction,
  deletePlantHolidayAction,
  deleteWorkShiftAction,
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

function DeleteMachineButton({ code }: { code: string }) {
  const { formAction, isPending } = useSettingsAction(deleteMachineAction);
  const { l } = useLocale();
  return (
    <form action={formAction}>
      <input type="hidden" name="code" value={code} />
      <button
        type="submit"
        disabled={isPending}
        title={l(`Remove ${code}`, `إزالة ${code}`)}
        className="px-2 py-1 rounded border border-error/40 text-error hover:bg-error/10 text-[10px] font-bold uppercase disabled:opacity-50 cursor-pointer"
      >
        {isPending ? "..." : l("Remove", "إزالة")}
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
  const { locale, l } = useLocale();

  return (
    <div className="space-y-space-md">
      <SettingsSectionCard
        icon="precision_manufacturing"
        title={l("Multi-Wire Saw Fleet Registry (public.machines)", "سجل أسطول مناشير السلك المتعدد (public.machines)")}
        subtitle={l(
          "Register and configure every cutting machine across the plant. Machines added here automatically populate header filters, operations, and maintenance dropdowns.",
          "سجّل واضبط جميع ماكينات النشر في المصنع. الماكينات المضافة هنا تظهر تلقائياً في مرشحات الشريط العلوي والعمليات وقوائم الصيانة."
        )}
        badge={
          <span className="px-2 py-0.5 rounded-full bg-secondary/15 text-secondary text-[10px] font-mono font-bold uppercase">
            {machines.length} {machines.length === 1 ? l("SAW", "منشار") : l("SAWS", "مناشير")}
          </span>
        }
      >
        <ActionStatusBanner state={state} />

        <div className="overflow-x-auto rounded-lg bg-surface-container-lowest border border-outline-variant/40">
          <table className="w-full text-start border-collapse text-xs">
            <thead>
              <tr className="bg-surface-container-low text-outline text-[10px] uppercase tracking-wider h-9 font-mono">
                <th className="px-3 py-2">{l("Code", "الرمز")}</th>
                <th className="px-3 py-2">{l("Machine Name / Model", "اسم الماكينة / الموديل")}</th>
                <th className="px-3 py-2 text-center">{l("Wires", "الأسلاك")}</th>
                <th className="px-3 py-2 text-center">{l("Max Block (mm)", "أقصى بلوك (mm)")}</th>
                <th className="px-3 py-2 text-center">{l("Power", "القدرة")}</th>
                <th className="px-3 py-2 text-center">{l("Status", "الحالة")}</th>
                {isAdmin && <th className="px-3 py-2 text-end">{l("Actions", "الإجراءات")}</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-surface-container-high/40 font-mono">
              {machines.map((m) => (
                <tr key={m.code} className="hover:bg-surface-container-high/30">
                  <td className="px-3 py-2.5 font-bold text-secondary">
                    {m.code}
                    {m.is_default && (
                      <span className="ms-1.5 px-1.5 py-0.5 rounded bg-tertiary/15 text-tertiary text-[9px] uppercase">
                        {l("DEFAULT", "افتراضي")}
                      </span>
                    )}
                  </td>
                  <td className="px-3 py-2.5 font-sans">
                    <div className="font-semibold text-on-surface">{m.name}</div>
                    {(m.manufacturer || m.model || m.stage_type) && (
                      <div className="text-[11px] text-outline">
                        {[
                          m.stage_type ? getStageLabel(m.stage_type, locale) : null,
                          m.machine_type,
                          m.manufacturer,
                          m.model,
                        ]
                          .filter(Boolean)
                          .join(" · ")}
                      </div>
                    )}
                  </td>
                  <td className="px-3 py-2.5 text-center">
                    {m.wire_count ? `${m.wire_count}w` : "—"}
                  </td>
                  <td className="px-3 py-2.5 text-center text-outline" dir="ltr">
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
                      {translateStatus(m.status, locale)}
                    </span>
                  </td>
                  {isAdmin && (
                    <td className="px-3 py-2.5 text-end">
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
                {l("Add or Update Saw (enter existing code to update)", "إضافة أو تحديث منشار (أدخل رمزاً قائماً للتحديث)")}
              </h3>
              <SaveButton pending={isPending} label={l("Save Machine", "حفظ الماكينة")} icon="add_circle" />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              <div>
                <label className={LABEL_CLS}>{l("Machine Code *", "رمز الماكينة *")}</label>
                <input
                  type="text"
                  name="code"
                  required
                  placeholder={l("e.g. MWS-02", "مثال: MWS-02")}
                  className={`${INPUT_CLS} font-mono uppercase`}
                />
              </div>
              <div>
                <label className={LABEL_CLS}>{l("Display Name *", "اسم العرض *")}</label>
                <input
                  type="text"
                  name="name"
                  required
                  placeholder={l("Multi-Wire Saw #02", "منشار سلك متعدد #02")}
                  className={INPUT_CLS}
                />
              </div>
              <div>
                <label className={LABEL_CLS}>{l("Manufacturer", "الشركة المصنعة")}</label>
                <input
                  type="text"
                  name="manufacturer"
                  placeholder={l("e.g. Pedrini / Breton", "مثال: Pedrini / Breton")}
                  className={INPUT_CLS}
                />
              </div>
              <div>
                <label className={LABEL_CLS}>{l("Model", "الموديل")}</label>
                <input
                  type="text"
                  name="model"
                  placeholder={l("e.g. MWS-72", "مثال: MWS-72")}
                  className={INPUT_CLS}
                />
              </div>
              <div>
                <label className={LABEL_CLS}>{l("Wire Count", "عدد الأسلاك")}</label>
                <input
                  type="number"
                  name="wire_count"
                  placeholder={l("e.g. 60", "مثال: 60")}
                  className={`${INPUT_CLS} font-mono`}
                />
              </div>
              <div>
                <label className={LABEL_CLS}>{l("Power Rating (kW)", "القدرة المقننة (kW)")}</label>
                <input
                  type="number"
                  step="0.5"
                  name="power_rating_kw"
                  placeholder={l("e.g. 160", "مثال: 160")}
                  className={`${INPUT_CLS} font-mono`}
                />
              </div>
              <div>
                <label className={LABEL_CLS}>{l("Status", "الحالة")}</label>
                <select name="status" defaultValue="active" className={INPUT_CLS}>
                  <option value="active">{translateStatus("active", locale)}</option>
                  <option value="maintenance">{translateStatus("maintenance", locale)}</option>
                  <option value="retired">{translateStatus("retired", locale)}</option>
                </select>
              </div>
              <div>
                <label className={LABEL_CLS}>{l("Machine Type", "نوع الماكينة")}</label>
                <select name="machine_type" defaultValue="multi_wire" className={`${INPUT_CLS} font-mono`}>
                  {MACHINE_TYPES.map((mt) => (
                    <option key={mt} value={mt}>
                      {mt}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className={LABEL_CLS}>{l("Production Stage", "مرحلة الإنتاج")}</label>
                <select name="stage_type" defaultValue="sawing" className={INPUT_CLS}>
                  {STAGE_TYPES.map((st) => (
                    <option key={st} value={st}>
                      {getStageLabel(st, locale)}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className={LABEL_CLS}>{l("Input Mode", "نمط الإدخال")}</label>
                <select name="input_mode" defaultValue="plc_csv" className={`${INPUT_CLS} font-mono`}>
                  {INPUT_MODES.map((im) => (
                    <option key={im} value={im}>
                      {im}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className={LABEL_CLS}>{l("Depreciation / h", "الإهلاك / ساعة")}</label>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  name="depreciation_per_h"
                  placeholder={l("Optional override", "اختياري")}
                  className={`${INPUT_CLS} font-mono`}
                />
              </div>
              <div>
                <label className={LABEL_CLS}>{l("Labour Rate / h", "تكلفة العمالة / ساعة")}</label>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  name="labour_rate_per_h"
                  placeholder={l("Optional override", "اختياري")}
                  className={`${INPUT_CLS} font-mono`}
                />
              </div>
              <div className="flex items-end pb-1">
                <label className="flex items-center gap-2 text-xs text-on-surface cursor-pointer">
                  <input type="checkbox" name="is_default" className="accent-secondary" />
                  {l("Set as Default Plant Saw", "تعيين كمنشار المصنع الافتراضي")}
                </label>
              </div>
            </div>
          </form>
        )}
      </SettingsSectionCard>

      {/* Roller Groove Sets */}
      <SettingsSectionCard
        icon="tire_repair"
        title={l("Mounted Guide Roller Groove Sets", "مجموعات أخاديد البكرات التوجيهية المُركّبة")}
        subtitle={l(
          "Live summary of currently mounted roller groove sets. Manage serialized drums, regrooving, recoating, and scheduling in the dedicated Roller & Groove module.",
          "ملخص حي لمجموعات الأخاديد المُركّبة حالياً. لإدارة الأسطوانات وإعادة التخديد والتلبيس والجدولة، افتح وحدة الرولر والأخاديد المتخصصة."
        )}
      >
        <div className="flex justify-end mb-3">
          <Link
            href="/dashboard/grooves"
            className="px-3 py-1.5 rounded-lg bg-secondary/15 text-secondary border border-secondary/30 font-mono text-xs font-semibold hover:bg-secondary/25 transition"
          >
            {l("Open Roller & Groove Module →", "فتح وحدة الرولر والأخاديد ←")}
          </Link>
        </div>
        <div className="overflow-x-auto rounded-lg bg-surface-container-lowest border border-outline-variant/40">
          <table className="w-full text-start border-collapse text-xs">
            <thead>
              <tr className="bg-surface-container-low text-outline text-[10px] uppercase tracking-wider h-9 font-mono">
                <th className="px-3 py-2">{l("Machine / Drum", "الماكينة / الرولر")}</th>
                <th className="px-3 py-2">{l("Groove Set", "مجموعة المجاري")}</th>
                <th className="px-3 py-2 text-center">{l("Ops Used", "العمليات")}</th>
                <th className="px-3 py-2 text-end">{l("Total Area (m²)", "إجمالي المساحة (m²)")}</th>
                <th className="px-3 py-2 text-end">{l("Cutting Hours", "ساعات النشر")}</th>
                <th className="px-3 py-2">{l("Last Used At", "آخر استخدام")}</th>
                <th className="px-3 py-2 text-end">{l("Current / Max", "الحالي / الأقصى")}</th>
                <th className="px-3 py-2">{l("Status", "الحالة")}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-surface-container-high/40 font-mono">
              {grooves.map((g) => (
                <tr
                  key={g.groove_set_id ?? `${g.machine_code ?? "m"}-${g.groove_set}`}
                  className="hover:bg-surface-container-high/30"
                >
                  <td className="px-3 py-2.5 text-on-surface-variant text-[11px]">
                    {g.machine_code ?? "—"} {g.drum_serial ? `(${g.drum_serial})` : ""}
                  </td>
                  <td className="px-3 py-2.5 text-secondary font-bold">
                    {l(`Set #${g.groove_set}`, `مجموعة #${g.groove_set}`)}
                  </td>
                  <td className="px-3 py-2.5 text-center font-semibold">
                    {fmtInt(g.logged_operations)}
                  </td>
                  <td className="px-3 py-2.5 text-end text-secondary font-bold">
                    {fmt(g.total_area_m2, 1)}
                  </td>
                  <td className="px-3 py-2.5 text-end">
                    {fmt(g.total_hours, 1, "h")}
                  </td>
                  <td className="px-3 py-2.5 text-outline text-[11px]">
                    {fmtDate(g.last_used_at)}
                  </td>
                  <td className="px-3 py-2.5 text-end text-outline">
                    {fmtInt(g.current_uses)} / {fmtInt(g.max_uses)}
                  </td>
                  <td className="px-3 py-2">
                    <span className="px-2 py-0.5 rounded bg-surface-container-high text-on-surface text-[10px] uppercase">
                      {translateStatus(g.status ?? "active", locale)}
                    </span>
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
  const { l } = useLocale();
  return (
    <form action={formAction}>
      <input type="hidden" name="id" value={id} />
      <button
        type="submit"
        disabled={isPending}
        className="px-2 py-1 rounded border border-error/40 text-error hover:bg-error/10 text-[10px] font-bold uppercase cursor-pointer"
      >
        {isPending ? "..." : l("Delete", "حذف")}
      </button>
    </form>
  );
}

function DeleteHolidayButton({ id }: { id: number }) {
  const { formAction, isPending } = useSettingsAction(deletePlantHolidayAction);
  const { l } = useLocale();
  return (
    <form action={formAction}>
      <input type="hidden" name="id" value={id} />
      <button
        type="submit"
        disabled={isPending}
        className="px-2 py-1 rounded border border-error/40 text-error hover:bg-error/10 text-[10px] font-bold uppercase cursor-pointer"
      >
        {isPending ? "..." : l("Delete", "حذف")}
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
  const { locale, l } = useLocale();

  const sched = config.schedule_config;

  return (
    <div className="space-y-space-md">
      {/* Weekly Off-Shift Window */}
      <form action={schedAction.formAction}>
        <SettingsSectionCard
          icon="weekend"
          title={l("Weekly Off-Shift / Weekend Downtime Exclusion", "استبعاد عطلة نهاية الأسبوع / خارج الوردية من التوقفات")}
          subtitle={l(
            "Inter-operation gaps overlapping this recurring weekly window are excluded from countable machine downtime in both SQL views and dashboard utilization.",
            "الفجوات بين العمليات المتداخلة مع هذه الفترة الأسبوعية المتكررة تُستبعد تلقائياً من التوقفات المحتسبة في عروض SQL ونسب الاستغلال."
          )}
          rightSlot={
            canManage && (
              <SaveButton pending={schedAction.isPending} label={l("Save Weekend Rule", "حفظ قاعدة العطلة")} />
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
                {l("Exclude Weekly Off-Shift", "استبعاد العطلة الأسبوعية")}
              </span>
            </label>

            <div>
              <label className={LABEL_CLS}>{l("Start Day of Week", "يوم بداية العطلة")}</label>
              <select
                name="weekend_start_dow"
                defaultValue={String(sched.weekend_start_dow)}
                disabled={!canManage}
                className={INPUT_CLS}
              >
                {DAY_OF_WEEK_OPTIONS.map((d) => (
                  <option key={d.value} value={d.value}>
                    {translateDayOfWeek(d.value, locale)}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className={LABEL_CLS}>{l("Start Hour (0–23)", "ساعة البداية (0–23)")}</label>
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
              <label className={LABEL_CLS}>{l("Duration (Hours)", "المدة (ساعات)")}</label>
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
            {l(
              "Default Maadi Marble schedule: Friday @ 00:00 for 32 hours (until Saturday 08:00 AM).",
              "الجدول الافتراضي لمصنع المعادي للرخام: الجمعة الساعة 00:00 لمدة 32 ساعة (حتى السبت 08:00 صباحاً)."
            )}
          </p>
        </SettingsSectionCard>
      </form>

      {/* Work Shifts */}
      <SettingsSectionCard
        icon="schedule"
        title={l("Plant Work Shifts (public.work_shifts)", "ورديات عمل المصنع (public.work_shifts)")}
        subtitle={l(
          "Define fixed factory shifts (e.g., 2×12h Day/Night or 3×8h shifts) used by operator shift logs and shift KPI attribution.",
          "عرّف ورديات المصنع الثابتة (مثل ورديتين × 12 ساعة صباحي/ليلي أو 3 ورديات × 8 ساعات) المستخدمة في سجلات المشغلين ومؤشرات الورديات."
        )}
      >
        <ActionStatusBanner state={shiftAction.state} />

        <div className="overflow-x-auto rounded-lg bg-surface-container-lowest border border-outline-variant/40">
          <table className="w-full text-start border-collapse text-xs font-mono">
            <thead>
              <tr className="bg-surface-container-low text-outline text-[10px] uppercase tracking-wider h-9">
                <th className="px-3 py-2">{l("Code", "الرمز")}</th>
                <th className="px-3 py-2">{l("Shift Name", "اسم الوردية")}</th>
                <th className="px-3 py-2">{l("Start", "البداية")}</th>
                <th className="px-3 py-2">{l("End", "النهاية")}</th>
                <th className="px-3 py-2 text-center">{l("Order", "الترتيب")}</th>
                <th className="px-3 py-2 text-center">{l("Active", "نشط")}</th>
                {canManage && <th className="px-3 py-2 text-end">{l("Action", "إجراء")}</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-surface-container-high/40">
              {shifts.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-3 py-4 text-center text-outline">
                    {l(
                      "No shifts configured yet. Add Day and Night shifts below.",
                      "لم تُضبط أي ورديات بعد. أضف الوردية الصباحية والليلية أدناه."
                    )}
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
                        {s.is_active ? l("Active", "نشط") : l("Disabled", "معطل")}
                      </span>
                    </td>
                    {canManage && (
                      <td className="px-3 py-2.5 text-end">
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
              <label className={LABEL_CLS}>{l("Code *", "الرمز *")}</label>
              <input
                type="text"
                name="code"
                required
                placeholder="day / night"
                className={`${INPUT_CLS} font-mono`}
              />
            </div>
            <div className="lg:col-span-2">
              <label className={LABEL_CLS}>{l("Shift Name *", "اسم الوردية *")}</label>
              <input
                type="text"
                name="name"
                required
                placeholder={l("Day Shift (صباحي)", "الوردية الصباحية (Day Shift)")}
                className={INPUT_CLS}
              />
            </div>
            <div>
              <label className={LABEL_CLS}>{l("Start Time *", "وقت البداية *")}</label>
              <input
                type="time"
                name="start_time"
                required
                defaultValue="08:00"
                className={`${INPUT_CLS} font-mono`}
              />
            </div>
            <div>
              <label className={LABEL_CLS}>{l("End Time *", "وقت النهاية *")}</label>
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
                {l("Active", "نشط")}
              </label>
              <SaveButton pending={shiftAction.isPending} label={l("Save", "حفظ")} icon="add" />
            </div>
          </form>
        )}
      </SettingsSectionCard>

      {/* Plant Holidays */}
      <SettingsSectionCard
        icon="event_busy"
        title={l("Plant Holidays & Planned Shutdowns (public.plant_holidays)", "إجازات المصنع والتوقفات المخططة (public.plant_holidays)")}
        subtitle={l(
          "Public holidays (e.g., Eid, National Day) or planned plant shutdowns automatically excluded from downtime calculations.",
          "الإجازات الرسمية (مثل الأعياد) أو التوقفات المخططة للمصنع تُستبعد تلقائياً من حسابات التوقف."
        )}
      >
        <ActionStatusBanner state={holidayAction.state} />

        <div className="overflow-x-auto rounded-lg bg-surface-container-lowest border border-outline-variant/40">
          <table className="w-full text-start border-collapse text-xs font-mono">
            <thead>
              <tr className="bg-surface-container-low text-outline text-[10px] uppercase tracking-wider h-9">
                <th className="px-3 py-2">{l("Holiday / Shutdown", "الإجازة / التوقف")}</th>
                <th className="px-3 py-2">{l("Start Date", "تاريخ البداية")}</th>
                <th className="px-3 py-2">{l("End Date", "تاريخ النهاية")}</th>
                <th className="px-3 py-2">{l("Scope", "النطاق")}</th>
                <th className="px-3 py-2">{l("Notes", "ملاحظات")}</th>
                {canManage && <th className="px-3 py-2 text-end">{l("Action", "إجراء")}</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-surface-container-high/40">
              {holidays.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-3 py-4 text-center text-outline">
                    {l(
                      "No holidays registered. Add upcoming holidays below to exclude them automatically.",
                      "لا توجد إجازات مسجلة. أضف الإجازات القادمة أدناه لاستبعادها تلقائياً."
                    )}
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
                      {h.machine_code ?? l("All Saws", "جميع المناشير")}
                    </td>
                    <td className="px-3 py-2.5 font-sans text-outline">
                      {h.notes ?? "—"}
                    </td>
                    {canManage && (
                      <td className="px-3 py-2.5 text-end">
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
              <label className={LABEL_CLS}>{l("Holiday / Shutdown Name *", "اسم الإجازة / التوقف *")}</label>
              <input
                type="text"
                name="name"
                required
                placeholder={l("e.g. Eid Al-Fitr Holiday", "مثال: إجازة عيد الفطر")}
                className={INPUT_CLS}
              />
            </div>
            <div>
              <label className={LABEL_CLS}>{l("Start Date *", "تاريخ البداية *")}</label>
              <input type="date" name="start_date" required className={`${INPUT_CLS} font-mono`} />
            </div>
            <div>
              <label className={LABEL_CLS}>{l("End Date *", "تاريخ النهاية *")}</label>
              <input type="date" name="end_date" required className={`${INPUT_CLS} font-mono`} />
            </div>
            <div>
              <label className={LABEL_CLS}>{l("Machine Scope", "نطاق الماكينة")}</label>
              <select name="machine_code" defaultValue="" className={INPUT_CLS}>
                <option value="">{l("All Saws (Plant-wide)", "جميع المناشير (كامل المصنع)")}</option>
                {machines.map((m) => (
                  <option key={m.code} value={m.code}>
                    {m.code} — {m.name}
                  </option>
                ))}
              </select>
            </div>
            <div className="flex justify-end">
              <SaveButton pending={holidayAction.isPending} label={l("Add Holiday", "إضافة إجازة")} icon="event" />
            </div>
          </form>
        )}
      </SettingsSectionCard>
    </div>
  );
}
