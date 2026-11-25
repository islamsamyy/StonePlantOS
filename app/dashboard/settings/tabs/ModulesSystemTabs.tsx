"use client";

import { useState } from "react";
import Link from "next/link";
import {
  MODULE_KEYS,
  type ModuleKey,
  type PlatformConfig,
} from "@/lib/platform-config";
import { fmtDate } from "@/lib/kpi";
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

const MODULE_LABELS: Record<ModuleKey, { label: string; group: string }> = {
  live_jobs: { label: "Live Jobs Telemetry", group: "PRODUCTION" },
  wires: { label: "Wires & Diamond Wear", group: "PRODUCTION" },
  stones: { label: "Stones & Blocks", group: "PRODUCTION" },
  operators: { label: "Operators & Shifts", group: "PRODUCTION" },
  machine_health: { label: "Machine Health", group: "ANALYTICS" },
  energy: { label: "Energy & Power", group: "ANALYTICS" },
  downtime: { label: "Downtime Analysis", group: "ANALYTICS" },
  upload: { label: "Upload Log & CSV ETL", group: "DATA" },
  import_history: { label: "Import History", group: "DATA" },
  data_quality: { label: "Data Quality", group: "DATA" },
  inventory: { label: "Inventory & Spares", group: "ERP" },
  maintenance: { label: "Maintenance & WOs", group: "ERP" },
  costing: { label: "Costing & Margins", group: "ERP" },
  orders: { label: "Orders & Customers", group: "ERP" },
  audit_log: { label: "Audit Log", group: "ADMIN" },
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
          key: {rule.metric_key}
        </span>
      </div>
      <div className="md:col-span-2">
        <input
          type="text"
          name="unit"
          defaultValue={rule.unit ?? ""}
          placeholder="unit"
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
          className={`${INPUT_CLS} text-right`}
        />
      </div>
      <div className="md:col-span-2">
        <input
          type="number"
          step="0.1"
          name="crit_threshold"
          defaultValue={rule.crit_threshold}
          disabled={!canManage}
          className={`${INPUT_CLS} text-right`}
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
          On
        </label>
        {canManage && (
          <button
            type="submit"
            disabled={isPending}
            className="px-2.5 py-1 rounded bg-secondary text-on-secondary text-[10px] font-bold uppercase cursor-pointer"
          >
            {isPending ? "..." : "Save"}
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
          title="Module Feature Flags & Platform Capabilities"
          subtitle="Enable or hide optional ERP and analytics modules from the Sidebar without deleting data. Core Dashboard, Operations, Users, and Settings always remain accessible."
          rightSlot={
            isAdmin && (
              <SaveButton
                pending={modAction.isPending}
                label="Save Modules & Webhooks"
              />
            )
          }
        >
          <ActionStatusBanner state={modAction.state} />

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
            {MODULE_KEYS.map((key) => {
              const meta = MODULE_LABELS[key];
              return (
                <label
                  key={key}
                  className="flex items-center justify-between gap-2 p-2.5 rounded-lg bg-surface-container-lowest border border-outline-variant/60 cursor-pointer hover:border-secondary/60"
                >
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-on-surface truncate">
                      {meta.label}
                    </div>
                    <div className="text-[10px] font-mono text-outline">
                      {meta.group}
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
              <span>Show Advanced Telemetry KPIs</span>
            </label>
            <label className="flex items-center gap-2 p-2.5 rounded-lg bg-surface-container-lowest border border-outline-variant/60 text-xs cursor-pointer">
              <input
                type="checkbox"
                name="allow_csv_paste"
                defaultChecked={config.feature_flags.allow_csv_paste}
                disabled={!isAdmin}
                className="accent-secondary"
              />
              <span>Allow Direct CSV Paste</span>
            </label>
            <label className="flex items-center gap-2 p-2.5 rounded-lg bg-surface-container-lowest border border-outline-variant/60 text-xs cursor-pointer">
              <input
                type="checkbox"
                name="allow_manual_op_id_edit"
                defaultChecked={config.feature_flags.allow_manual_op_id_edit}
                disabled={!isAdmin}
                className="accent-secondary"
              />
              <span>Allow Editing Operation ID</span>
            </label>
            <label className="flex items-center gap-2 p-2.5 rounded-lg bg-surface-container-lowest border border-outline-variant/60 text-xs cursor-pointer">
              <input
                type="checkbox"
                name="enable_operator_shift_logs"
                defaultChecked={config.feature_flags.enable_operator_shift_logs}
                disabled={!isAdmin}
                className="accent-secondary"
              />
              <span>Enable Shift Handover Logs</span>
            </label>
          </div>

          {/* Webhook & Alert Triggers */}
          <div className="pt-3 border-t border-outline-variant/40 space-y-3">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-secondary">
              Notifications, Webhooks &amp; Audit Retention
            </h3>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              <div className="md:col-span-2">
                <label className={LABEL_CLS}>
                  Webhook Endpoint URL (Slack / Teams / WhatsApp Gateway — HTTPS)
                </label>
                <input
                  type="url"
                  name="webhook_url"
                  value={webhookUrl}
                  onChange={(e) => setWebhookUrl(e.target.value)}
                  placeholder="https://hooks.example.com/wirecut-alerts"
                  disabled={!isAdmin}
                  className={`${INPUT_CLS} font-mono`}
                />
              </div>
              <div>
                <label className={LABEL_CLS}>Webhook Secret Header</label>
                <input
                  type="password"
                  name="webhook_secret_header"
                  value={webhookSecret}
                  onChange={(e) => setWebhookSecret(e.target.value)}
                  placeholder="Optional X-WireCut-Secret"
                  disabled={!isAdmin}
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
                <span>Webhook Enabled</span>
              </label>
              <label className="flex items-center gap-2 text-xs cursor-pointer">
                <input
                  type="checkbox"
                  name="alert_on_critical_health"
                  defaultChecked={config.integrations_config.alert_on_critical_health}
                  disabled={!isAdmin}
                  className="accent-secondary"
                />
                <span>Critical Health Alerts</span>
              </label>
              <label className="flex items-center gap-2 text-xs cursor-pointer">
                <input
                  type="checkbox"
                  name="alert_on_low_stock"
                  defaultChecked={config.integrations_config.alert_on_low_stock}
                  disabled={!isAdmin}
                  className="accent-secondary"
                />
                <span>Low Stock Alerts</span>
              </label>
              <label className="flex items-center gap-2 text-xs cursor-pointer">
                <input
                  type="checkbox"
                  name="alert_on_dq_error"
                  defaultChecked={config.integrations_config.alert_on_dq_error}
                  disabled={!isAdmin}
                  className="accent-secondary"
                />
                <span>Data Quality Errors</span>
              </label>
              <div>
                <label className={LABEL_CLS}>Audit Retention (Days)</label>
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
            Verify external webhook delivery with a signed test JSON payload:
          </span>
          <SaveButton
            pending={webhookTest.isPending}
            label="Send Test Webhook"
            icon="send"
          />
        </form>
      )}

      {/* Machine Alert Rules */}
      <SettingsSectionCard
        icon="notifications_active"
        title="Machine Telemetry Alert Rules (machine_alert_rules)"
        subtitle="Configure warning and critical sensor thresholds evaluated on Machine Health."
      >
        <div className="rounded-lg bg-surface-container-lowest border border-outline-variant/40 divide-y divide-surface-container-high/40">
          <div className="hidden md:grid grid-cols-12 gap-2 px-3 py-2 bg-surface-container-low text-outline text-[10px] font-mono uppercase">
            <div className="col-span-4">Label / Metric Key</div>
            <div className="col-span-2">Unit</div>
            <div className="col-span-2 text-right">Warn Threshold</div>
            <div className="col-span-2 text-right">Crit Threshold</div>
            <div className="col-span-2 text-right">State / Save</div>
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
              <label className={LABEL_CLS}>Metric Key *</label>
              <input
                type="text"
                name="metric_key"
                required
                placeholder="e.g. main1_torque"
                className={INPUT_CLS}
              />
            </div>
            <div>
              <label className={LABEL_CLS}>Display Label *</label>
              <input
                type="text"
                name="label"
                required
                placeholder="Main 1 Motor Torque"
                className={`${INPUT_CLS} font-sans`}
              />
            </div>
            <div>
              <label className={LABEL_CLS}>Unit</label>
              <input type="text" name="unit" placeholder="% / °C / N" className={INPUT_CLS} />
            </div>
            <div>
              <label className={LABEL_CLS}>Warn *</label>
              <input type="number" step="0.1" name="warn_threshold" required placeholder="75" className={INPUT_CLS} />
            </div>
            <div>
              <label className={LABEL_CLS}>Critical *</label>
              <input type="number" step="0.1" name="crit_threshold" required placeholder="90" className={INPUT_CLS} />
            </div>
            <div className="flex items-center justify-between gap-2">
              <input type="hidden" name="enabled" value="on" />
              <SaveButton pending={newRuleAction.isPending} label="Add Rule" icon="add" />
            </div>
          </form>
        )}
      </SettingsSectionCard>
    </div>
  );
}

function ResetSectionButton({ section, label }: { section: string; label: string }) {
  const { formAction, isPending } = useSettingsAction(resetSettingsSectionAction);
  return (
    <form action={formAction}>
      <input type="hidden" name="section" value={section} />
      <button
        type="submit"
        disabled={isPending}
        className="px-3 py-1.5 rounded-lg border border-outline-variant hover:border-warning hover:text-warning text-xs font-mono text-on-surface-variant transition-colors cursor-pointer disabled:opacity-50"
      >
        {isPending ? "Resetting..." : `Reset ${label}`}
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
        title="Platform Configuration Snapshot, Backup & Restore"
        subtitle="Export the complete platform configuration as validated JSON for disaster recovery or cloning across plants."
        rightSlot={
          <button
            type="button"
            onClick={handleDownloadJson}
            className="px-3.5 py-1.5 rounded-lg bg-secondary text-on-secondary text-xs font-bold uppercase inline-flex items-center gap-1.5 hover:bg-secondary-fixed cursor-pointer"
          >
            <span className="material-symbols-outlined text-[15px]">download</span>
            Export Config JSON
          </button>
        }
      >
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 font-mono text-xs">
          <div className="p-3 rounded-lg bg-surface-container-lowest border border-outline-variant/60">
            <span className="text-[10px] uppercase text-outline block">Last Settings Update</span>
            <span className="text-on-surface font-semibold mt-1 block">
              {fmtDate(config.updated_at)}
            </span>
          </div>
          <div className="p-3 rounded-lg bg-surface-container-lowest border border-outline-variant/60">
            <span className="text-[10px] uppercase text-outline block">Registered Saws</span>
            <span className="text-secondary font-bold text-base mt-0.5 block">{machineCount}</span>
          </div>
          <div className="p-3 rounded-lg bg-surface-container-lowest border border-outline-variant/60">
            <span className="text-[10px] uppercase text-outline block">Configured Shifts</span>
            <span className="text-tertiary font-bold text-base mt-0.5 block">{shiftCount}</span>
          </div>
          <div className="p-3 rounded-lg bg-surface-container-lowest border border-outline-variant/60">
            <span className="text-[10px] uppercase text-outline block">Plant Holidays</span>
            <span className="text-on-surface font-bold text-base mt-0.5 block">{holidayCount}</span>
          </div>
        </div>

        {isAdmin && (
          <form action={importAction.formAction} className="space-y-2.5 pt-2 border-t border-outline-variant/40">
            <ActionStatusBanner state={importAction.state} />
            <label className={LABEL_CLS}>
              Restore / Import Configuration JSON (Zod-validated before commit)
            </label>
            <textarea
              name="config_json"
              rows={5}
              value={importText}
              onChange={(e) => setImportText(e.target.value)}
              placeholder='Paste exported JSON snapshot here (e.g. {"company_name": "...", "localization_config": {...}})'
              className={`${INPUT_CLS} font-mono`}
            />
            <div className="flex justify-end">
              <SaveButton
                pending={importAction.isPending}
                label="Validate & Import JSON"
                icon="upload"
              />
            </div>
          </form>
        )}

        {isAdmin && (
          <div className="pt-3 border-t border-outline-variant/40 space-y-2">
            <div className="text-[11px] font-semibold uppercase tracking-wider text-outline">
              Reset Individual Sections to Factory Defaults
            </div>
            <div className="flex flex-wrap gap-2">
              <ResetSectionButton section="branding" label="Branding" />
              <ResetSectionButton section="appearance" label="Theme" />
              <ResetSectionButton section="localization" label="Currency/Locale" />
              <ResetSectionButton section="kpi" label="KPI Calibration" />
              <ResetSectionButton section="schedule" label="Weekend Window" />
              <ResetSectionButton section="erp" label="ERP Rules" />
              <ResetSectionButton section="lookups" label="Dropdowns" />
              <ResetSectionButton section="modules" label="Modules & Flags" />
            </div>
          </div>
        )}
      </SettingsSectionCard>

      {/* Recent Settings Audit Trail */}
      <SettingsSectionCard
        icon="policy"
        title="Recent Configuration Audit Trail"
        subtitle="Every configuration mutation is captured automatically by PostgreSQL audit triggers."
        rightSlot={
          <Link
            href="/dashboard/audit-log?table=settings"
            className="px-3 py-1.5 rounded-lg bg-surface-container-lowest border border-outline-variant hover:border-secondary text-xs text-on-surface font-medium"
          >
            Open Full Audit Log
          </Link>
        }
      >
        <div className="overflow-x-auto rounded-lg bg-surface-container-lowest border border-outline-variant/40">
          <table className="w-full text-left border-collapse text-xs font-mono">
            <thead>
              <tr className="bg-surface-container-low text-outline text-[10px] uppercase tracking-wider h-9">
                <th className="px-3 py-2">Timestamp</th>
                <th className="px-3 py-2">Table</th>
                <th className="px-3 py-2">Action</th>
                <th className="px-3 py-2">Row ID</th>
                <th className="px-3 py-2">Actor Role</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-surface-container-high/40">
              {auditEvents.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-3 py-4 text-center text-outline">
                    No configuration audit events logged yet.
                  </td>
                </tr>
              ) : (
                auditEvents.map((ev) => (
                  <tr key={ev.id}>
                    <td className="px-3 py-2 text-outline">{fmtDate(ev.created_at)}</td>
                    <td className="px-3 py-2 text-secondary font-semibold">{ev.table_name}</td>
                    <td className="px-3 py-2">{ev.action}</td>
                    <td className="px-3 py-2 text-outline">{ev.row_id ?? "—"}</td>
                    <td className="px-3 py-2 uppercase">{ev.actor_role ?? "system"}</td>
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
