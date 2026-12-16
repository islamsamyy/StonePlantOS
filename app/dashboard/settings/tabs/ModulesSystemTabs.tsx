"use client";

import { useState } from "react";
import Link from "next/link";
import {
  MODULE_KEYS,
  type ModuleKey,
  type PlatformConfig,
} from "@/lib/platform-config";
import { fmtDate } from "@/lib/kpi";
import { useLocale } from "@/app/components/LocaleProvider";
import { translateRole } from "@/lib/i18n";
import {
  importPlatformConfigJsonAction,
  resetSettingsSectionAction,
  testWebhookAction,
  updateModulesAndIntegrationsAction,
  upsertAlertRuleFromSettingsAction,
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

export interface AlertRuleRow {
  id: number;
  metric_key: string;
  label: string;
  unit: string;
  warn_threshold: number;
  crit_threshold: number;
  enabled: boolean;
}

export interface AuditEventRow {
  id: number;
  actor_role: string | null;
  action: string;
  table_name: string;
  row_id: string | null;
  created_at: string;
}

const MODULE_LABELS: Record<
  ModuleKey,
  { labelEn: string; labelAr: string; groupEn: string; groupAr: string }
> = {
  live_jobs: { labelEn: "Live Jobs Telemetry", labelAr: "التشغيل المباشر والقياسات", groupEn: "PRODUCTION", groupAr: "الإنتاج" },
  wire_guard: { labelEn: "Wire Break Guard", labelAr: "حماية انقطاع السلك", groupEn: "PRODUCTION", groupAr: "الإنتاج" },
  wires: { labelEn: "Wires & Diamond Wear", labelAr: "الأسلاك وتآكل الماس", groupEn: "PRODUCTION", groupAr: "الإنتاج" },
  grooves: { labelEn: "Roller Grooves & Drums", labelAr: "أخاديد الرولر والأسطوانات", groupEn: "PRODUCTION", groupAr: "الإنتاج" },
  stones: { labelEn: "Stones & Blocks", labelAr: "الأحجار والبلوكات", groupEn: "PRODUCTION", groupAr: "الإنتاج" },
  operators: { labelEn: "Operators & Shifts", labelAr: "المشغلون والورديات", groupEn: "PRODUCTION", groupAr: "الإنتاج" },
  machine_health: { labelEn: "Machine Health", labelAr: "صحة الماكينة", groupEn: "ANALYTICS", groupAr: "التحليلات" },
  energy: { labelEn: "Energy & Power", labelAr: "الطاقة والقدرة", groupEn: "ANALYTICS", groupAr: "التحليلات" },
  downtime: { labelEn: "Downtime Analysis", labelAr: "تحليل التوقفات", groupEn: "ANALYTICS", groupAr: "التحليلات" },
  benchmarking: { labelEn: "Benchmarking & Forecasts", labelAr: "المقارنات والتنبؤات", groupEn: "ANALYTICS", groupAr: "التحليلات" },
  reports: { labelEn: "Reports Center (Print/PDF)", labelAr: "مركز التقارير والطباعة", groupEn: "ANALYTICS", groupAr: "التحليلات" },
  ai_agent: { labelEn: "AI Data Agent & Memory", labelAr: "المساعد الذكي للبيانات والذاكرة", groupEn: "ANALYTICS", groupAr: "التحليلات" },
  wallboard: { labelEn: "Executive Wallboard TV", labelAr: "الشاشة التنفيذية (TV)", groupEn: "ANALYTICS", groupAr: "التحليلات" },
  upload: { labelEn: "Upload Log & CSV ETL", labelAr: "رفع السجلات وملفات CSV", groupEn: "DATA", groupAr: "البيانات" },
  import_history: { labelEn: "Import History", labelAr: "سجل الاستيراد", groupEn: "DATA", groupAr: "البيانات" },
  data_quality: { labelEn: "Data Quality", labelAr: "جودة البيانات", groupEn: "DATA", groupAr: "البيانات" },
  inventory: { labelEn: "Inventory & Spares", labelAr: "المخزون وقطع الغيار", groupEn: "ERP", groupAr: "نظام ERP" },
  maintenance: { labelEn: "Maintenance & WOs", labelAr: "الصيانة وأوامر العمل", groupEn: "ERP", groupAr: "نظام ERP" },
  costing: { labelEn: "Costing & Margins", labelAr: "التكاليف والهوامش", groupEn: "ERP", groupAr: "نظام ERP" },
  orders: { labelEn: "Orders & Customers", labelAr: "الطلبات والعملاء", groupEn: "ERP", groupAr: "نظام ERP" },
  audit_log: { labelEn: "Audit Log", labelAr: "سجل التدقيق", groupEn: "ADMIN", groupAr: "الإدارة" },
  stage_resin: { labelEn: "Resin & Epoxy Line", labelAr: "خط المعالجة والريزن", groupEn: "PRODUCTION", groupAr: "الإنتاج" },
  stage_polishing: { labelEn: "Polishing & Surface Finish", labelAr: "الجلي وتشطيب السطح", groupEn: "PRODUCTION", groupAr: "الإنتاج" },
  stage_cut_to_size: { labelEn: "Cut-to-Size & Bridge Saw", labelAr: "التفصيل والفريزة", groupEn: "PRODUCTION", groupAr: "الإنتاج" },
  slab_qr_registry: { labelEn: "Individual Slab QR Registry", labelAr: "سجل الألواح الفردي (QR)", groupEn: "PRODUCTION", groupAr: "الإنتاج" },
};

function AlertRuleRowForm({
  rule,
  canManage,
}: {
  rule: AlertRuleRow;
  canManage: boolean;
}) {
  const { formAction, isPending } = useSettingsAction(
    upsertAlertRuleFromSettingsAction
  );
  const { l } = useLocale();

  return (
    <form
      action={formAction}
      className="grid grid-cols-1 md:grid-cols-12 gap-2 items-center py-2 px-3 hover:bg-surface-container-high/30 font-mono text-xs"
    >
      <input type="hidden" name="id" value={rule.id} />
      <input type="hidden" name="metric_key" value={rule.metric_key} />
      <div className="md:col-span-4">
        <input
          type="text"
          name="label"
          defaultValue={rule.label}
          disabled={!canManage}
          className={`${INPUT_CLS} font-sans`}
        />
        <span className="text-[10px] text-outline block mt-0.5">
          {l("key:", "المفتاح:")} {rule.metric_key}
        </span>
      </div>
      <div className="md:col-span-2">
        <input
          type="text"
          name="unit"
          defaultValue={rule.unit ?? ""}
          placeholder={l("unit", "الوحدة")}
          disabled={!canManage}
          className={INPUT_CLS}
        />
      </div>
      <div className="md:col-span-2">
        <input
          type="number"
          step="0.1"
          name="warn_threshold"
          defaultValue={rule.warn_threshold}
          disabled={!canManage}
          className={`${INPUT_CLS} text-end`}
        />
      </div>
      <div className="md:col-span-2">
        <input
          type="number"
          step="0.1"
          name="crit_threshold"
          defaultValue={rule.crit_threshold}
          disabled={!canManage}
          className={`${INPUT_CLS} text-end`}
        />
      </div>
      <div className="md:col-span-2 flex items-center justify-end gap-2">
        <label className="flex items-center gap-1 text-[11px] cursor-pointer">
          <input
            type="checkbox"
            name="enabled"
            defaultChecked={rule.enabled}
            disabled={!canManage}
            className="accent-secondary"
          />
          {l("On", "مفعل")}
        </label>
        {canManage && (
          <button
            type="submit"
            disabled={isPending}
            className="px-2.5 py-1 rounded bg-secondary text-on-secondary text-[10px] font-bold uppercase cursor-pointer"
          >
            {isPending ? "..." : l("Save", "حفظ")}
          </button>
        )}
      </div>
    </form>
  );
}

export function ModulesAlertsTab({
  config,
  alertRules,
  isAdmin,
  canManageAlerts,
}: {
  config: PlatformConfig;
  alertRules: AlertRuleRow[];
  isAdmin: boolean;
  canManageAlerts: boolean;
}) {
  const modAction = useSettingsAction(updateModulesAndIntegrationsAction);
  const webhookTest = useSettingsAction(testWebhookAction);
  const newRuleAction = useSettingsAction(upsertAlertRuleFromSettingsAction);
  const { l } = useLocale();

  const [webhookUrl, setWebhookUrl] = useState(
    config.integrations_config.webhook_url
  );
  const [webhookSecret, setWebhookSecret] = useState(
    config.integrations_config.webhook_secret_header
  );

  return (
    <div className="space-y-space-md">
      <AdminOnlyNotice visible={!isAdmin} />

      {/* Feature Flags & Webhooks */}
      <form action={modAction.formAction} className="space-y-space-md">
        <SettingsSectionCard
          icon="apps"
          title={l("Module Feature Flags & Platform Capabilities", "تفعيل الوحدات وقدرات المنصة")}
          subtitle={l(
            "Enable or hide optional ERP and analytics modules from the Sidebar without deleting data. Core Dashboard, Operations, Users, and Settings always remain accessible.",
            "فعّل أو أخفِ وحدات ERP والتحليلات الاختيارية من الشريط الجانبي دون حذف أي بيانات. تظل لوحة التحكم والعمليات والمستخدمون والإعدادات متاحة دائماً."
          )}
          rightSlot={
            isAdmin && (
              <SaveButton
                pending={modAction.isPending}
                label={l("Save Modules & Webhooks", "حفظ الوحدات والربط")}
              />
            )
          }
        >
          <ActionStatusBanner state={modAction.state} />

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
            {MODULE_KEYS.map((key) => {
              const meta = MODULE_LABELS[key];
              if (!meta) return null;
              return (
                <label
                  key={key}
                  className="flex items-center justify-between gap-2 p-2.5 rounded-lg bg-surface-container-lowest border border-outline-variant/60 cursor-pointer hover:border-secondary/60"
                >
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-on-surface truncate">
                      {l(meta.labelEn, meta.labelAr)}
                    </div>
                    <div className="text-[10px] font-mono text-outline">
                      {l(meta.groupEn, meta.groupAr)}
                    </div>
                  </div>
                  <input
                    type="checkbox"
                    name={`mod_${key}`}
                    defaultChecked={config.feature_flags.modules[key]}
                    disabled={!isAdmin}
                    className="accent-secondary w-4 h-4"
                  />
                </label>
              );
            })}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 pt-3 border-t border-outline-variant/40">
            <label className="flex items-center gap-2 p-2.5 rounded-lg bg-surface-container-lowest border border-outline-variant/60 text-xs cursor-pointer">
              <input
                type="checkbox"
                name="show_advanced_kpis"
                defaultChecked={config.feature_flags.show_advanced_kpis}
                disabled={!isAdmin}
                className="accent-secondary"
              />
              <span>{l("Show Advanced Telemetry KPIs", "إظهار مؤشرات القياسات المتقدمة")}</span>
            </label>
            <label className="flex items-center gap-2 p-2.5 rounded-lg bg-surface-container-lowest border border-outline-variant/60 text-xs cursor-pointer">
              <input
                type="checkbox"
                name="allow_csv_paste"
                defaultChecked={config.feature_flags.allow_csv_paste}
                disabled={!isAdmin}
                className="accent-secondary"
              />
              <span>{l("Allow Direct CSV Paste", "السماح بلصق CSV مباشرة")}</span>
            </label>
            <label className="flex items-center gap-2 p-2.5 rounded-lg bg-surface-container-lowest border border-outline-variant/60 text-xs cursor-pointer">
              <input
                type="checkbox"
                name="allow_manual_op_id_edit"
                defaultChecked={config.feature_flags.allow_manual_op_id_edit}
                disabled={!isAdmin}
                className="accent-secondary"
              />
              <span>{l("Allow Editing Operation ID", "السماح بتعديل رقم العملية")}</span>
            </label>
            <label className="flex items-center gap-2 p-2.5 rounded-lg bg-surface-container-lowest border border-outline-variant/60 text-xs cursor-pointer">
              <input
                type="checkbox"
                name="enable_operator_shift_logs"
                defaultChecked={config.feature_flags.enable_operator_shift_logs}
                disabled={!isAdmin}
                className="accent-secondary"
              />
              <span>{l("Enable Shift Handover Logs", "تفعيل سجلات تسليم الورديات")}</span>
            </label>
          </div>

          {/* Webhook & Alert Triggers */}
          <div className="pt-3 border-t border-outline-variant/40 space-y-3">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-secondary">
              {l("Notifications, Webhooks & Audit Retention", "الإشعارات والـ Webhooks والاحتفاظ بسجلات التدقيق")}
            </h3>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              <div className="md:col-span-2">
                <label className={LABEL_CLS}>
                  {l(
                    "Webhook Endpoint URL (Slack / Teams / WhatsApp Gateway — HTTPS)",
                    "رابط Webhook للإشعارات (بوابة Slack / Teams / WhatsApp — HTTPS)"
                  )}
                </label>
                <input
                  type="url"
                  name="webhook_url"
                  value={webhookUrl}
                  onChange={(e) => setWebhookUrl(e.target.value)}
                  placeholder="https://hooks.example.com/wirecut-alerts"
                  disabled={!isAdmin}
                  dir="ltr"
                  className={`${INPUT_CLS} font-mono`}
                />
              </div>
              <div>
                <label className={LABEL_CLS}>{l("Webhook Secret Header", "ترويسة سر الـ Webhook")}</label>
                <input
                  type="password"
                  name="webhook_secret_header"
                  value={webhookSecret}
                  onChange={(e) => setWebhookSecret(e.target.value)}
                  placeholder={l("Optional X-WireCut-Secret", "اختياري X-WireCut-Secret")}
                  disabled={!isAdmin}
                  dir="ltr"
                  className={`${INPUT_CLS} font-mono`}
                />
              </div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5 items-center">
              <label className="flex items-center gap-2 text-xs cursor-pointer">
                <input
                  type="checkbox"
                  name="webhook_enabled"
                  defaultChecked={config.integrations_config.webhook_enabled}
                  disabled={!isAdmin}
                  className="accent-secondary"
                />
                <span>{l("Webhook Enabled", "تفعيل الـ Webhook")}</span>
              </label>
              <label className="flex items-center gap-2 text-xs cursor-pointer">
                <input
                  type="checkbox"
                  name="alert_on_critical_health"
                  defaultChecked={config.integrations_config.alert_on_critical_health}
                  disabled={!isAdmin}
                  className="accent-secondary"
                />
                <span>{l("Critical Health Alerts", "تنبيهات الصحة الحرجة")}</span>
              </label>
              <label className="flex items-center gap-2 text-xs cursor-pointer">
                <input
                  type="checkbox"
                  name="alert_on_low_stock"
                  defaultChecked={config.integrations_config.alert_on_low_stock}
                  disabled={!isAdmin}
                  className="accent-secondary"
                />
                <span>{l("Low Stock Alerts", "تنبيهات انخفاض المخزون")}</span>
              </label>
              <label className="flex items-center gap-2 text-xs cursor-pointer">
                <input
                  type="checkbox"
                  name="alert_on_dq_error"
                  defaultChecked={config.integrations_config.alert_on_dq_error}
                  disabled={!isAdmin}
                  className="accent-secondary"
                />
                <span>{l("Data Quality Errors", "أخطاء جودة البيانات")}</span>
              </label>
              <div>
                <label className={LABEL_CLS}>{l("Audit Retention (Days)", "مدة حفظ التدقيق (أيام)")}</label>
                <input
                  type="number"
                  min={30}
                  max={3650}
                  name="audit_retention_days"
                  defaultValue={config.integrations_config.audit_retention_days}
                  disabled={!isAdmin}
                  className={`${INPUT_CLS} font-mono`}
                />
              </div>
            </div>
          </div>
        </SettingsSectionCard>
      </form>

      {/* Separate form for Test Webhook */}
      {isAdmin && (
        <form
          action={webhookTest.formAction}
          className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 rounded-xl bg-surface-container border border-outline-variant/60"
        >
          <input type="hidden" name="webhook_url" value={webhookUrl} />
          <input type="hidden" name="webhook_secret_header" value={webhookSecret} />
          <span className="text-xs text-on-surface-variant">
            {l(
              "Verify external webhook delivery with a signed test JSON payload:",
              "تحقق من وصول الـ Webhook الخارجي بإرسال حمولة JSON تجريبية موقّعة:"
            )}
          </span>
          <SaveButton
            pending={webhookTest.isPending}
            label={l("Send Test Webhook", "إرسال Webhook تجريبي")}
            icon="send"
          />
        </form>
      )}

      {/* Machine Alert Rules */}
      <SettingsSectionCard
        icon="notifications_active"
        title={l("Machine Telemetry Alert Rules (machine_alert_rules)", "قواعد تنبيهات قياسات الماكينة (machine_alert_rules)")}
        subtitle={l(
          "Configure warning and critical sensor thresholds evaluated on Machine Health.",
          "اضبط عتبات التحذير والحالة الحرجة للمستشعرات المُقيّمة في صفحة صحة الماكينة."
        )}
      >
        <div className="rounded-lg bg-surface-container-lowest border border-outline-variant/40 divide-y divide-surface-container-high/40">
          <div className="hidden md:grid grid-cols-12 gap-2 px-3 py-2 bg-surface-container-low text-outline text-[10px] font-mono uppercase">
            <div className="col-span-4">{l("Label / Metric Key", "التسمية / مفتاح المؤشر")}</div>
            <div className="col-span-2">{l("Unit", "الوحدة")}</div>
            <div className="col-span-2 text-end">{l("Warn Threshold", "عتبة التحذير")}</div>
            <div className="col-span-2 text-end">{l("Crit Threshold", "العتبة الحرجة")}</div>
            <div className="col-span-2 text-end">{l("State / Save", "الحالة / حفظ")}</div>
          </div>
          {alertRules.map((rule) => (
            <AlertRuleRowForm
              key={rule.id}
              rule={rule}
              canManage={canManageAlerts}
            />
          ))}
        </div>

        {canManageAlerts && (
          <form
            action={newRuleAction.formAction}
            className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-2.5 p-3.5 rounded-xl bg-surface-container-lowest border border-outline-variant/60 items-end font-mono"
          >
            <div>
              <label className={LABEL_CLS}>{l("Metric Key *", "مفتاح المؤشر *")}</label>
              <input
                type="text"
                name="metric_key"
                required
                placeholder={l("e.g. main1_torque", "مثال: main1_torque")}
                dir="ltr"
                className={INPUT_CLS}
              />
            </div>
            <div>
              <label className={LABEL_CLS}>{l("Display Label *", "تسمية العرض *")}</label>
              <input
                type="text"
                name="label"
                required
                placeholder={l("Main 1 Motor Torque", "عزم المحرك الرئيسي 1")}
                className={`${INPUT_CLS} font-sans`}
              />
            </div>
            <div>
              <label className={LABEL_CLS}>{l("Unit", "الوحدة")}</label>
              <input type="text" name="unit" placeholder="% / °C / N" className={INPUT_CLS} />
            </div>
            <div>
              <label className={LABEL_CLS}>{l("Warn *", "تحذير *")}</label>
              <input type="number" step="0.1" name="warn_threshold" required placeholder="75" className={INPUT_CLS} />
            </div>
            <div>
              <label className={LABEL_CLS}>{l("Critical *", "حرج *")}</label>
              <input type="number" step="0.1" name="crit_threshold" required placeholder="90" className={INPUT_CLS} />
            </div>
            <div className="flex items-center justify-between gap-2">
              <input type="hidden" name="enabled" value="on" />
              <SaveButton pending={newRuleAction.isPending} label={l("Add Rule", "إضافة قاعدة")} icon="add" />
            </div>
          </form>
        )}
      </SettingsSectionCard>
    </div>
  );
}

function ResetSectionButton({ section, label }: { section: string; label: string }) {
  const { formAction, isPending } = useSettingsAction(resetSettingsSectionAction);
  const { l } = useLocale();
  return (
    <form action={formAction}>
      <input type="hidden" name="section" value={section} />
      <button
        type="submit"
        disabled={isPending}
        className="px-3 py-1.5 rounded-lg border border-outline-variant hover:border-warning hover:text-warning text-xs font-mono text-on-surface-variant transition-colors cursor-pointer disabled:opacity-50"
      >
        {isPending ? l("Resetting...", "جارٍ إعادة التعيين...") : l(`Reset ${label}`, `إعادة تعيين ${label}`)}
      </button>
    </form>
  );
}

export function SystemBackupTab({
  config,
  auditEvents,
  isAdmin,
  machineCount,
  shiftCount,
  holidayCount,
}: {
  config: PlatformConfig;
  auditEvents: AuditEventRow[];
  isAdmin: boolean;
  machineCount: number;
  shiftCount: number;
  holidayCount: number;
}) {
  const importAction = useSettingsAction(importPlatformConfigJsonAction);
  const { locale, l } = useLocale();
  const [importText, setImportText] = useState("");

  const handleDownloadJson = () => {
    const blob = new Blob([JSON.stringify(config, null, 2)], {
      type: "application/json",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `wirecut-platform-config-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-space-md">
      <AdminOnlyNotice visible={!isAdmin} />

      {/* Live Snapshot Stats & Export */}
      <SettingsSectionCard
        icon="cloud_sync"
        title={l("Platform Configuration Snapshot, Backup & Restore", "نسخة إعدادات المنصة والنسخ الاحتياطي والاستعادة")}
        subtitle={l(
          "Export the complete platform configuration as validated JSON for disaster recovery or cloning across plants.",
          "صدّر كامل إعدادات المنصة بصيغة JSON مُتحقق منها للنسخ الاحتياطي أو الاستنساخ بين المصانع."
        )}
        rightSlot={
          <button
            type="button"
            onClick={handleDownloadJson}
            className="px-3.5 py-1.5 rounded-lg bg-secondary text-on-secondary text-xs font-bold uppercase inline-flex items-center gap-1.5 hover:bg-secondary-fixed cursor-pointer"
          >
            <span className="material-symbols-outlined text-[15px]">download</span>
            {l("Export Config JSON", "تصدير الإعدادات JSON")}
          </button>
        }
      >
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 font-mono text-xs">
          <div className="p-3 rounded-lg bg-surface-container-lowest border border-outline-variant/60">
            <span className="text-[10px] uppercase text-outline block">{l("Last Settings Update", "آخر تحديث للإعدادات")}</span>
            <span className="text-on-surface font-semibold mt-1 block">
              {fmtDate(config.updated_at)}
            </span>
          </div>
          <div className="p-3 rounded-lg bg-surface-container-lowest border border-outline-variant/60">
            <span className="text-[10px] uppercase text-outline block">{l("Registered Saws", "المناشير المسجلة")}</span>
            <span className="text-secondary font-bold text-base mt-0.5 block">{machineCount}</span>
          </div>
          <div className="p-3 rounded-lg bg-surface-container-lowest border border-outline-variant/60">
            <span className="text-[10px] uppercase text-outline block">{l("Configured Shifts", "الورديات المضبوطة")}</span>
            <span className="text-tertiary font-bold text-base mt-0.5 block">{shiftCount}</span>
          </div>
          <div className="p-3 rounded-lg bg-surface-container-lowest border border-outline-variant/60">
            <span className="text-[10px] uppercase text-outline block">{l("Plant Holidays", "إجازات المصنع")}</span>
            <span className="text-on-surface font-bold text-base mt-0.5 block">{holidayCount}</span>
          </div>
        </div>

        {isAdmin && (
          <form action={importAction.formAction} className="space-y-2.5 pt-2 border-t border-outline-variant/40">
            <ActionStatusBanner state={importAction.state} />
            <label className={LABEL_CLS}>
              {l(
                "Restore / Import Configuration JSON (Zod-validated before commit)",
                "استعادة / استيراد إعدادات JSON (يُتحقق عبر Zod قبل الحفظ)"
              )}
            </label>
            <textarea
              name="config_json"
              rows={5}
              value={importText}
              onChange={(e) => setImportText(e.target.value)}
              placeholder={l(
                'Paste exported JSON snapshot here (e.g. {"company_name": "...", "localization_config": {...}})',
                'الصق نسخة JSON المُصدَّرة هنا (مثال: {"company_name": "...", "localization_config": {...}})'
              )}
              dir="ltr"
              className={`${INPUT_CLS} font-mono`}
            />
            <div className="flex justify-end">
              <SaveButton
                pending={importAction.isPending}
                label={l("Validate & Import JSON", "تحقق واستورد JSON")}
                icon="upload"
              />
            </div>
          </form>
        )}

        {isAdmin && (
          <div className="pt-3 border-t border-outline-variant/40 space-y-2">
            <div className="text-[11px] font-semibold uppercase tracking-wider text-outline">
              {l("Reset Individual Sections to Factory Defaults", "إعادة تعيين الأقسام الفردية لإعدادات المصنع")}
            </div>
            <div className="flex flex-wrap gap-2">
              <ResetSectionButton section="branding" label={l("Branding", "الهوية")} />
              <ResetSectionButton section="appearance" label={l("Theme", "المظهر")} />
              <ResetSectionButton section="localization" label={l("Currency/Locale", "العملة واللغة")} />
              <ResetSectionButton section="kpi" label={l("KPI Calibration", "معايرة KPI")} />
              <ResetSectionButton section="schedule" label={l("Weekend Window", "العطلة الأسبوعية")} />
              <ResetSectionButton section="erp" label={l("ERP Rules", "قواعد ERP")} />
              <ResetSectionButton section="lookups" label={l("Dropdowns", "القوائم")} />
              <ResetSectionButton section="modules" label={l("Modules & Flags", "الوحدات")} />
            </div>
          </div>
        )}
      </SettingsSectionCard>

      {/* Recent Settings Audit Trail */}
      <SettingsSectionCard
        icon="policy"
        title={l("Recent Configuration Audit Trail", "سجل تدقيق الإعدادات الأخير")}
        subtitle={l(
          "Every configuration mutation is captured automatically by PostgreSQL audit triggers.",
          "يُوثّق كل تعديل على الإعدادات تلقائياً بواسطة مشغلات التدقيق في PostgreSQL."
        )}
        rightSlot={
          <Link
            href="/dashboard/audit-log?table=settings"
            className="px-3 py-1.5 rounded-lg bg-surface-container-lowest border border-outline-variant hover:border-secondary text-xs text-on-surface font-medium"
          >
            {l("Open Full Audit Log", "فتح سجل التدقيق الكامل")}
          </Link>
        }
      >
        <div className="overflow-x-auto rounded-lg bg-surface-container-lowest border border-outline-variant/40">
          <table className="w-full text-start border-collapse text-xs font-mono">
            <thead>
              <tr className="bg-surface-container-low text-outline text-[10px] uppercase tracking-wider h-9">
                <th className="px-3 py-2">{l("Timestamp", "الطابع الزمني")}</th>
                <th className="px-3 py-2">{l("Table", "الجدول")}</th>
                <th className="px-3 py-2">{l("Action", "الإجراء")}</th>
                <th className="px-3 py-2">{l("Row ID", "معرف الصف")}</th>
                <th className="px-3 py-2">{l("Actor Role", "دور المنفذ")}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-surface-container-high/40">
              {auditEvents.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-3 py-4 text-center text-outline">
                    {l("No configuration audit events logged yet.", "لم تُسجّل أحداث تدقيق للإعدادات بعد.")}
                  </td>
                </tr>
              ) : (
                auditEvents.map((ev) => (
                  <tr key={ev.id}>
                    <td className="px-3 py-2 text-outline">{fmtDate(ev.created_at)}</td>
                    <td className="px-3 py-2 text-secondary font-semibold">{ev.table_name}</td>
                    <td className="px-3 py-2">{ev.action}</td>
                    <td className="px-3 py-2 text-outline">{ev.row_id ?? "—"}</td>
                    <td className="px-3 py-2 uppercase">
                      {ev.actor_role ? translateRole(ev.actor_role, locale) : l("system", "النظام")}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </SettingsSectionCard>
    </div>
  );
}
