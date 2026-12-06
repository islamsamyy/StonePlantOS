"use client";

import { useState } from "react";
import {
  CURRENCY_PRESETS,
  formatMoney,
  type PlatformConfig,
} from "@/lib/platform-config";
import { useLocale } from "@/app/components/LocaleProvider";
import {
  updateKpiCalibrationAction,
  updateLocalizationAction,
} from "../actions";
import {
  ActionStatusBanner,
  AdminOnlyNotice,
  INPUT_CLS,
  LABEL_CLS,
  SaveButton,
  SettingsSectionCard,
  useSettingsAction,
} from "../components/SettingsFormFeedback";

export function LocalizationTab({
  config,
  isAdmin,
}: {
  config: PlatformConfig;
  isAdmin: boolean;
}) {
  const { state, formAction, isPending } = useSettingsAction(
    updateLocalizationAction
  );
  const { l } = useLocale();

  const loc = config.localization_config;
  const [currencyCode, setCurrencyCode] = useState(loc.currency_code);
  const [currencySymbol, setCurrencySymbol] = useState(loc.currency_symbol);
  const [currencyPosition, setCurrencyPosition] = useState<"prefix" | "suffix">(
    loc.currency_position
  );
  const [exchangeRate, setExchangeRate] = useState(loc.exchange_rate_usd);
  const [decimals, setDecimals] = useState(loc.number_decimals);

  const previewSample = formatMoney(12450.75, {
    currency_symbol: currencySymbol,
    currency_position: currencyPosition,
    number_decimals: decimals,
    exchange_rate_usd: exchangeRate,
  });

  return (
    <div className="space-y-space-md">
      <AdminOnlyNotice visible={!isAdmin} />
      <form action={formAction} className="space-y-space-md">
        <SettingsSectionCard
          icon="language"
          title={l("Localization, Currency & Units", "التوطين والعملة والوحدات")}
          subtitle={l(
            "Controls currency symbol and formatting across Costing, Energy, Inventory, Wires, and Orders, plus timezone, plant-default locale, and block dimension defaults.",
            "يتحكم في رمز العملة وتنسيقها في التكاليف والطاقة والمخزون والأسلاك والطلبات، بالإضافة إلى المنطقة الزمنية ولغة المصنع الافتراضية ووحدات قياس البلوكات."
          )}
          rightSlot={
            isAdmin && <SaveButton pending={isPending} label={l("Save Localization", "حفظ التوطين")} />
          }
        >
          <ActionStatusBanner state={state} />

          {/* Quick Currency Presets */}
          <div className="flex flex-wrap items-center justify-between gap-3 p-3.5 rounded-xl bg-surface-container-lowest border border-outline-variant/60">
            <div className="flex flex-wrap gap-1.5">
              {CURRENCY_PRESETS.map((p) => (
                <button
                  key={p.code}
                  type="button"
                  disabled={!isAdmin}
                  onClick={() => {
                    setCurrencyCode(p.code);
                    setCurrencySymbol(p.symbol);
                    setCurrencyPosition(p.position);
                    setExchangeRate(p.suggestedRateToUsd);
                  }}
                  className={`px-2.5 py-1.5 rounded-lg text-xs font-mono border transition-colors cursor-pointer disabled:opacity-50 ${
                    currencyCode === p.code
                      ? "bg-secondary text-on-secondary border-secondary font-bold"
                      : "bg-surface-container border-outline-variant text-on-surface hover:border-secondary"
                  }`}
                >
                  {p.label}
                </button>
              ))}
            </div>
            <div className="font-mono text-xs text-outline">
              {l("Live Format:", "التنسيق المباشر:")}{" "}
              <span className="text-secondary font-bold text-sm" dir="ltr">
                {previewSample}
              </span>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
            <div>
              <label className={LABEL_CLS}>{l("Currency Code (ISO)", "رمز العملة (ISO)")}</label>
              <input
                type="text"
                name="currency_code"
                value={currencyCode}
                onChange={(e) => setCurrencyCode(e.target.value.toUpperCase())}
                maxLength={8}
                disabled={!isAdmin}
                dir="ltr"
                className={`${INPUT_CLS} font-mono uppercase`}
              />
            </div>

            <div>
              <label className={LABEL_CLS}>{l("Currency Symbol", "علامة العملة")}</label>
              <input
                type="text"
                name="currency_symbol"
                value={currencySymbol}
                onChange={(e) => setCurrencySymbol(e.target.value)}
                maxLength={8}
                disabled={!isAdmin}
                className={`${INPUT_CLS} font-mono`}
              />
            </div>

            <div>
              <label className={LABEL_CLS}>{l("Symbol Placement", "موضع علامة العملة")}</label>
              <select
                name="currency_position"
                value={currencyPosition}
                onChange={(e) =>
                  setCurrencyPosition(e.target.value as "prefix" | "suffix")
                }
                disabled={!isAdmin}
                className={INPUT_CLS}
              >
                <option value="prefix">{l("Prefix ($1,250.00)", "بادئة ($1,250.00)")}</option>
                <option value="suffix">{l("Suffix (1,250.00 EGP)", "لاحقة (1,250.00 EGP)")}</option>
              </select>
            </div>

            <div>
              <label className={LABEL_CLS}>{l("Exchange Rate (per 1 USD)", "سعر الصرف (لكل 1 USD)")}</label>
              <input
                type="number"
                step="0.0001"
                name="exchange_rate_usd"
                value={exchangeRate}
                onChange={(e) => setExchangeRate(Number(e.target.value) || 1)}
                disabled={!isAdmin}
                className={`${INPUT_CLS} font-mono`}
              />
            </div>

            <div>
              <label className={LABEL_CLS}>
                {l("Plant Default Locale / Direction", "لغة واتجاه المصنع الافتراضي")}
              </label>
              <select
                name="locale"
                defaultValue={loc.locale}
                disabled={!isAdmin}
                className={INPUT_CLS}
              >
                <option value="en">English (LTR)</option>
                <option value="ar">Arabic — العربية (RTL)</option>
              </select>
              <span className="text-[10px] text-outline block mt-1">
                {l(
                  "Users can override anytime via the EN / عربي header switcher.",
                  "يمكن لكل مستخدم التبديل في أي وقت عبر زر EN / عربي في الشريط العلوي."
                )}
              </span>
            </div>

            <div>
              <label className={LABEL_CLS}>{l("Plant Timezone", "المنطقة الزمنية للمصنع")}</label>
              <select
                name="timezone"
                defaultValue={loc.timezone}
                disabled={!isAdmin}
                className={`${INPUT_CLS} font-mono`}
              >
                <option value="Africa/Cairo">Africa/Cairo (UTC+2/+3)</option>
                <option value="Asia/Riyadh">Asia/Riyadh (UTC+3)</option>
                <option value="Asia/Dubai">Asia/Dubai (UTC+4)</option>
                <option value="Europe/Rome">Europe/Rome (UTC+1/+2)</option>
                <option value="UTC">UTC</option>
              </select>
            </div>

            <div>
              <label className={LABEL_CLS}>{l("Date & Time Format", "تنسيق التاريخ والوقت")}</label>
              <select
                name="date_format"
                defaultValue={loc.date_format}
                disabled={!isAdmin}
                className={`${INPUT_CLS} font-mono`}
              >
                <option value="YYYY-MM-DD HH:mm">YYYY-MM-DD HH:mm</option>
                <option value="DD/MM/YYYY HH:mm">DD/MM/YYYY HH:mm</option>
                <option value="MM/DD/YYYY HH:mm">MM/DD/YYYY HH:mm</option>
              </select>
            </div>

            <div>
              <label className={LABEL_CLS}>{l("Monetary Decimal Precision", "دقة المنازل العشرية للعملة")}</label>
              <select
                name="number_decimals"
                value={decimals}
                onChange={(e) => setDecimals(Number(e.target.value))}
                disabled={!isAdmin}
                className={`${INPUT_CLS} font-mono`}
              >
                <option value={0}>{l("0 decimals (1,250)", "0 منازل عشرية (1,250)")}</option>
                <option value={2}>{l("2 decimals (1,250.00)", "منزلتان عشريتان (1,250.00)")}</option>
                <option value={3}>{l("3 decimals (1,250.000)", "3 منازل عشرية (1,250.000)")}</option>
              </select>
            </div>

            <div>
              <label className={LABEL_CLS}>{l("Default Block Entry Unit", "وحدة إدخال أبعاد البلوك الافتراضية")}</label>
              <select
                name="dimension_unit"
                defaultValue={loc.dimension_unit}
                disabled={!isAdmin}
                className={`${INPUT_CLS} font-mono`}
              >
                <option value="mm">{l("Millimeters (mm)", "ملليمتر (mm)")}</option>
                <option value="cm">{l("Centimeters (cm)", "سنتيمتر (cm)")}</option>
              </select>
            </div>
          </div>
        </SettingsSectionCard>
      </form>
    </div>
  );
}

export function CalibrationTab({
  config,
  canManage,
}: {
  config: PlatformConfig;
  canManage: boolean;
}) {
  const { state, formAction, isPending } = useSettingsAction(
    updateKpiCalibrationAction
  );
  const { l } = useLocale();

  const kpi = config.kpi_config;

  return (
    <form action={formAction} className="space-y-space-md">
      <SettingsSectionCard
        icon="calculate"
        title={l("SQL Mathematical Constants & KPI Targets", "ثوابت المعادلات (SQL) وأهداف مؤشرات الأداء (KPI)")}
        subtitle={l(
          "Authoritative cutting area formula constants, telemetry downsampling interval, diamond bead defaults, and plant SLA benchmark targets.",
          "ثوابت معادلة حساب مساحة النشر، وفاصل تجميع القياسات اللحظية، وافتراضيات خرز السلك الماسي، وأهداف أداء المصنع."
        )}
        rightSlot={
          canManage && <SaveButton pending={isPending} label={l("Save Calibration", "حفظ المعايرة")} />
        }
      >
        <ActionStatusBanner state={state} />

        <div className="flex items-start gap-2.5 p-3 rounded-lg bg-warning-container border border-warning/40 text-xs text-on-surface">
          <span className="material-symbols-outlined text-warning text-[18px] mt-0.5">
            info
          </span>
          <span>
            {l(
              "Updating slab_factor fires trg_sync_slab_factor in PostgreSQL, automatically recalculating operation_stones.area_m2 across historical records.",
              "تحديث معامل الألواح (slab_factor) يُفعّل المُشغّل trg_sync_slab_factor في PostgreSQL، ما يعيد تلقائياً حساب operation_stones.area_m2 لجميع السجلات التاريخية."
            )}
          </span>
        </div>

        {/* Core SQL Constants */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="p-3.5 rounded-lg bg-surface-container-lowest border border-outline-variant/60">
            <label className={LABEL_CLS}>{l("Slab Factor (slab_factor)", "معامل الألواح (slab_factor)")}</label>
            <input
              type="number"
              step="0.1"
              name="slabFactor"
              defaultValue={config.slab_factor}
              disabled={!canManage}
              className={`${INPUT_CLS} font-mono`}
            />
            <span className="text-[11px] text-outline block mt-1.5">
              {l(
                "Slices per meter of width: Area = L × W × H × factor / 10⁹",
                "عدد الشرائح لكل متر عرض: المساحة = الطول × العرض × الارتفاع × المعامل / 10⁹"
              )}
            </span>
          </div>

          <div className="p-3.5 rounded-lg bg-surface-container-lowest border border-outline-variant/60">
            <label className={LABEL_CLS}>{l("Reversal Overhead (min)", "زمن الانعكاس الإضافي (دقيقة)")}</label>
            <input
              type="number"
              step="0.05"
              name="reversalOverheadMin"
              defaultValue={config.reversal_overhead_min}
              disabled={!canManage}
              className={`${INPUT_CLS} font-mono`}
            />
            <span className="text-[11px] text-outline block mt-1.5">
              {l(
                "Minutes added per cycle in operation_steps_calc",
                "الدقائق المضافة لكل دورة في حسابات خطوات العملية (operation_steps_calc)"
              )}
            </span>
          </div>

          <div className="p-3.5 rounded-lg bg-surface-container-lowest border border-outline-variant/60">
            <label className={LABEL_CLS}>{l("Telemetry Down-Sample Interval (sec)", "فاصل تجميع القياسات اللحظية (ثانية)")}</label>
            <select
              name="telemetrySamplingSec"
              defaultValue={String(config.telemetry_sampling_sec)}
              disabled={!canManage}
              className={`${INPUT_CLS} font-mono`}
            >
              <option value="20">{l("20 seconds (High-Res PLC)", "20 ثانية (دقة PLC عالية)")}</option>
              <option value="30">{l("30 seconds", "30 ثانية")}</option>
              <option value="60">{l("60 seconds (Default 1-Min Mean)", "60 ثانية (متوسط دقيقة افتراضي)")}</option>
              <option value="120">{l("120 seconds", "120 ثانية")}</option>
            </select>
            <span className="text-[11px] text-outline block mt-1.5">
              {l(
                "Bucket interval for Block C CSV telemetry ingestion",
                "فاصل التجميع الزمني لاستيعاب قياسات ملفات CSV (Block C)"
              )}
            </span>
          </div>
        </div>

        {/* Plant KPI SLA Targets & Wire Defaults */}
        <div className="pt-3 border-t border-outline-variant/40">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-secondary mb-3">
            {l("Target Benchmarks, Wire Bead Defaults & Stop Detection", "المعايير المستهدفة وافتراضيات خرز السلك وكشف التوقفات")}
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            <div>
              <label className={LABEL_CLS}>{l("Recipe Adherence Target (%)", "هدف الالتزام بالوصفة (%)")}</label>
              <input
                type="number"
                step="1"
                name="adherence_target_pct"
                defaultValue={kpi.adherence_target_pct}
                disabled={!canManage}
                className={`${INPUT_CLS} font-mono`}
              />
            </div>
            <div>
              <label className={LABEL_CLS}>{l("Working Utilization Target (%)", "هدف نسبة استغلال التشغيل (%)")}</label>
              <input
                type="number"
                step="1"
                name="utilization_target_pct"
                defaultValue={kpi.utilization_target_pct}
                disabled={!canManage}
                className={`${INPUT_CLS} font-mono`}
              />
            </div>
            <div>
              <label className={LABEL_CLS}>{l("Target Output Rate (m²/h)", "معدل الإنتاج المستهدف (m²/h)")}</label>
              <input
                type="number"
                step="0.5"
                name="target_rate_m2_h"
                defaultValue={kpi.target_rate_m2_h}
                disabled={!canManage}
                className={`${INPUT_CLS} font-mono`}
              />
            </div>
            <div>
              <label className={LABEL_CLS}>{l("Max Wire Consumption Warning (m/m²)", "حد تحذير استهلاك السلك (m/m²)")}</label>
              <input
                type="number"
                step="0.5"
                name="max_wire_per_m2"
                defaultValue={kpi.max_wire_per_m2}
                disabled={!canManage}
                className={`${INPUT_CLS} font-mono`}
              />
            </div>
            <div>
              <label className={LABEL_CLS}>{l("Max Energy Intensity Warning (kWh/m²)", "حد تحذير كثافة الطاقة (kWh/m²)")}</label>
              <input
                type="number"
                step="0.5"
                name="max_kwh_per_m2"
                defaultValue={kpi.max_kwh_per_m2}
                disabled={!canManage}
                className={`${INPUT_CLS} font-mono`}
              />
            </div>
            <div>
              <label className={LABEL_CLS}>{l("New Wire Bead Diameter (mm)", "قطر خرز السلك الجديد (mm)")}</label>
              <input
                type="number"
                step="0.1"
                name="default_bead_initial_mm"
                defaultValue={kpi.default_bead_initial_mm}
                disabled={!canManage}
                className={`${INPUT_CLS} font-mono`}
              />
            </div>
            <div>
              <label className={LABEL_CLS}>{l("Wire Retirement Bead Diameter (mm)", "قطر خرز إيقاف السلك (mm)")}</label>
              <input
                type="number"
                step="0.1"
                name="default_bead_min_mm"
                defaultValue={kpi.default_bead_min_mm}
                disabled={!canManage}
                className={`${INPUT_CLS} font-mono`}
              />
            </div>
            <div>
              <label className={LABEL_CLS}>{l("In-Op Stop Velocity Threshold (m/s)", "عتبة سرعة التوقف أثناء العملية (m/s)")}</label>
              <input
                type="number"
                step="0.01"
                name="stop_vel_threshold"
                defaultValue={kpi.stop_vel_threshold}
                disabled={!canManage}
                className={`${INPUT_CLS} font-mono`}
              />
            </div>
            <div>
              <label className={LABEL_CLS}>{l("Min Stop Duration to Log (min)", "الحد الأدنى لمدة التوقف للتسجيل (دقيقة)")}</label>
              <input
                type="number"
                step="0.5"
                name="stop_min_minutes"
                defaultValue={kpi.stop_min_minutes}
                disabled={!canManage}
                className={`${INPUT_CLS} font-mono`}
              />
            </div>
          </div>
        </div>

        {/* Executive Target Management & Anomaly Thresholds */}
        <div className="pt-3 border-t border-outline-variant/40">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-tertiary mb-1">
            {l("Executive KPI Targets & Anomaly Detection Thresholds", "إدارة أهداف مؤشرات الأداء وحدود كشف الشذوذ")}
          </h3>
          <p className="text-[11px] text-outline mb-3">
            {l(
              "Drives Green/Amber/Red status badges across the KPI Scorecard, Executive Wallboard, Reports Center, and Smart Alert Center anomaly checks.",
              "تتحكم في شارات الحالة (أخضر/كهرماني/أحمر) في بطاقة الأداء ولوحة الإدارة الشاملة ومركز التقارير وفحوصات الشذوذ في مركز التنبيهات."
            )}
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div>
              <label className={LABEL_CLS}>{l("OEE Target (%)", "هدف الفعالية الكلية OEE (%)")}</label>
              <input type="number" step="1" name="oee_target_pct" defaultValue={kpi.oee_target_pct} disabled={!canManage} className={`${INPUT_CLS} font-mono`} />
            </div>
            <div>
              <label className={LABEL_CLS}>{l("Max Full Cost / m²", "الحد الأقصى للتكلفة / m²")}</label>
              <input type="number" step="0.5" name="max_cost_per_m2" defaultValue={kpi.max_cost_per_m2} disabled={!canManage} className={`${INPUT_CLS} font-mono`} />
            </div>
            <div>
              <label className={LABEL_CLS}>{l("On-Time Delivery Target (%)", "هدف التسليم في الموعد (%)")}</label>
              <input type="number" step="1" name="otd_target_pct" defaultValue={kpi.otd_target_pct} disabled={!canManage} className={`${INPUT_CLS} font-mono`} />
            </div>
            <div>
              <label className={LABEL_CLS}>{l("Monthly Output Target (m²)", "هدف الإنتاج الشهري (m²)")}</label>
              <input type="number" step="50" name="monthly_area_target_m2" defaultValue={kpi.monthly_area_target_m2} disabled={!canManage} className={`${INPUT_CLS} font-mono`} />
            </div>
            <div>
              <label className={LABEL_CLS}>{l("Min MTBF Target (hours)", "الحد الأدنى لمتوسط الزمن بين الأعطال (h)")}</label>
              <input type="number" step="1" name="min_mtbf_hours" defaultValue={kpi.min_mtbf_hours} disabled={!canManage} className={`${INPUT_CLS} font-mono`} />
            </div>
            <div>
              <label className={LABEL_CLS}>{l("Max MTTR Target (hours)", "الحد الأقصى لمتوسط زمن الإصلاح (h)")}</label>
              <input type="number" step="0.5" name="max_mttr_hours" defaultValue={kpi.max_mttr_hours} disabled={!canManage} className={`${INPUT_CLS} font-mono`} />
            </div>
            <div>
              <label className={LABEL_CLS}>{l("Line Speed Drop Alert (< % of Recipe)", "تنبيه انخفاض سرعة السلك (< % من الوصفة)")}</label>
              <input type="number" step="1" name="min_line_speed_ratio_pct" defaultValue={kpi.min_line_speed_ratio_pct} disabled={!canManage} className={`${INPUT_CLS} font-mono`} />
            </div>
            <div>
              <label className={LABEL_CLS}>{l("Wire Overuse Alert (> +% vs Plan)", "تنبيه تجاوز استهلاك السلك (> +% عن المخطط)")}</label>
              <input type="number" step="1" name="wire_overuse_warn_pct" defaultValue={kpi.wire_overuse_warn_pct} disabled={!canManage} className={`${INPUT_CLS} font-mono`} />
            </div>
            <div>
              <label className={LABEL_CLS}>{l("Motor Temp Warning (°C)", "تحذير حرارة المحرك (°C)")}</label>
              <input type="number" step="1" name="motor_temp_warn_c" defaultValue={kpi.motor_temp_warn_c} disabled={!canManage} className={`${INPUT_CLS} font-mono`} />
            </div>
            <div>
              <label className={LABEL_CLS}>{l("Motor Temp Critical (°C)", "الحد الحرج لحرارة المحرك (°C)")}</label>
              <input type="number" step="1" name="motor_temp_crit_c" defaultValue={kpi.motor_temp_crit_c} disabled={!canManage} className={`${INPUT_CLS} font-mono`} />
            </div>
            <div>
              <label className={LABEL_CLS}>{l("Motor Torque Warning (%)", "تحذير عزم المحرك (%)")}</label>
              <input type="number" step="1" name="motor_torque_warn_pct" defaultValue={kpi.motor_torque_warn_pct} disabled={!canManage} className={`${INPUT_CLS} font-mono`} />
            </div>
            <div>
              <label className={LABEL_CLS}>{l("Motor Torque Critical (%)", "الحد الحرج لعزم المحرك (%)")}</label>
              <input type="number" step="1" name="motor_torque_crit_pct" defaultValue={kpi.motor_torque_crit_pct} disabled={!canManage} className={`${INPUT_CLS} font-mono`} />
            </div>
          </div>
        </div>

        <div className="border-t border-outline-variant/40 pt-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h4 className="font-mono text-[11px] uppercase tracking-wider text-secondary font-bold">
                {l(
                  "Wire Break Guard Physics Thresholds (Plant Defaults)",
                  "عتبات حماية انقطاع السلك الفيزيائية (إعدادات المصنع)"
                )}
              </h4>
              <p className="text-[11px] text-outline mt-0.5">
                {l(
                  "Controls live 5s stop alerts, debounce persistence, and CSV Near-Miss detection. Per-machine overrides can also be calibrated automatically.",
                  "تتحكم في إنذارات إيقاف الماكينة اللحظية وكشف الإنذارات القريبة. يمكن معايرة كل ماكينة تلقائياً من صفحة حماية السلك."
                )}
              </p>
            </div>
            <a
              href="/dashboard/wire-guard?tab=calibration"
              className="text-xs font-semibold text-secondary hover:underline"
            >
              {l("Open Calibration & Per-Machine Overrides →", "فتح المعايرة وتخصيص الماكينات ←")}
            </a>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3">
            <div>
              <label className={LABEL_CLS}>{l("Dancer Peak Warn", "تحذير ذروة الدانسر")}</label>
              <input type="number" step="0.1" name="wbg_dancer_warn" defaultValue={kpi.wbg_dancer_warn} disabled={!canManage} className={`${INPUT_CLS} font-mono`} />
            </div>
            <div>
              <label className={LABEL_CLS}>{l("Dancer Peak Critical", "حرج ذروة الدانسر")}</label>
              <input type="number" step="0.1" name="wbg_dancer_crit" defaultValue={kpi.wbg_dancer_crit} disabled={!canManage} className={`${INPUT_CLS} font-mono`} />
            </div>
            <div>
              <label className={LABEL_CLS}>{l("Tension Drift Warn (N)", "تحذير انحراف الشد (N)")}</label>
              <input type="number" step="1" name="wbg_tension_drift_warn_n" defaultValue={kpi.wbg_tension_drift_warn_n} disabled={!canManage} className={`${INPUT_CLS} font-mono`} />
            </div>
            <div>
              <label className={LABEL_CLS}>{l("Tension Drift Crit (N)", "حرج انحراف الشد (N)")}</label>
              <input type="number" step="1" name="wbg_tension_drift_crit_n" defaultValue={kpi.wbg_tension_drift_crit_n} disabled={!canManage} className={`${INPUT_CLS} font-mono`} />
            </div>
            <div>
              <label className={LABEL_CLS}>{l("A1/A2 Imbalance Warn (N)", "تحذير فرق الشد A1/A2 (N)")}</label>
              <input type="number" step="1" name="wbg_tension_imbalance_warn_n" defaultValue={kpi.wbg_tension_imbalance_warn_n} disabled={!canManage} className={`${INPUT_CLS} font-mono`} />
            </div>
            <div>
              <label className={LABEL_CLS}>{l("A1/A2 Imbalance Crit (N)", "حرج فرق الشد A1/A2 (N)")}</label>
              <input type="number" step="1" name="wbg_tension_imbalance_crit_n" defaultValue={kpi.wbg_tension_imbalance_crit_n} disabled={!canManage} className={`${INPUT_CLS} font-mono`} />
            </div>
            <div>
              <label className={LABEL_CLS}>{l("Steady Torque Warn (%)", "تحذير العزم الثابت (%)")}</label>
              <input type="number" step="1" name="wbg_steady_torque_warn_pct" defaultValue={kpi.wbg_steady_torque_warn_pct} disabled={!canManage} className={`${INPUT_CLS} font-mono`} />
            </div>
            <div>
              <label className={LABEL_CLS}>{l("Steady Torque Crit (%)", "حرج العزم الثابت (%)")}</label>
              <input type="number" step="1" name="wbg_steady_torque_crit_pct" defaultValue={kpi.wbg_steady_torque_crit_pct} disabled={!canManage} className={`${INPUT_CLS} font-mono`} />
            </div>
            <div>
              <label className={LABEL_CLS}>{l("Motor Spread Warn (%)", "تحذير تفاوت المواتير (%)")}</label>
              <input type="number" step="1" name="wbg_torque_imbalance_warn_pct" defaultValue={kpi.wbg_torque_imbalance_warn_pct} disabled={!canManage} className={`${INPUT_CLS} font-mono`} />
            </div>
            <div>
              <label className={LABEL_CLS}>{l("Motor Spread Crit (%)", "حرج تفاوت المواتير (%)")}</label>
              <input type="number" step="1" name="wbg_torque_imbalance_crit_pct" defaultValue={kpi.wbg_torque_imbalance_crit_pct} disabled={!canManage} className={`${INPUT_CLS} font-mono`} />
            </div>
            <div>
              <label className={LABEL_CLS}>{l("Torque/Feed Ratio Warn", "تحذير العزم/النزول")}</label>
              <input type="number" step="1" name="wbg_torque_feed_ratio_warn" defaultValue={kpi.wbg_torque_feed_ratio_warn} disabled={!canManage} className={`${INPUT_CLS} font-mono`} />
            </div>
            <div>
              <label className={LABEL_CLS}>{l("Torque/Feed Ratio Crit", "حرج العزم/النزول")}</label>
              <input type="number" step="1" name="wbg_torque_feed_ratio_crit" defaultValue={kpi.wbg_torque_feed_ratio_crit} disabled={!canManage} className={`${INPUT_CLS} font-mono`} />
            </div>
            <div>
              <label className={LABEL_CLS}>{l("Sustain Windows (Debounce)", "عدد القراءات المتتالية للتأكيد")}</label>
              <input type="number" step="1" min="1" max="20" name="wbg_sustain_windows" defaultValue={kpi.wbg_sustain_windows} disabled={!canManage} className={`${INPUT_CLS} font-mono`} />
            </div>
            <div>
              <label className={LABEL_CLS}>{l("Auto-Andon Cooldown (min)", "فترة التهدئة بين الإنذارات (دقيقة)")}</label>
              <input type="number" step="1" min="1" max="120" name="wbg_alert_cooldown_min" defaultValue={kpi.wbg_alert_cooldown_min} disabled={!canManage} className={`${INPUT_CLS} font-mono`} />
            </div>
          </div>
        </div>
      </SettingsSectionCard>
    </form>
  );
}
