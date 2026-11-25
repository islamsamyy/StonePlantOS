"use client";

import { useState } from "react";
import {
  CURRENCY_PRESETS,
  formatMoney,
  type PlatformConfig,
} from "@/lib/platform-config";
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
          title="Localization, Currency & Units"
          subtitle="Controls currency symbol and formatting across Costing, Energy, Inventory, Wires, and Orders, plus timezone, locale direction, and block dimension defaults."
          rightSlot={
            isAdmin && <SaveButton pending={isPending} label="Save Localization" />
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
              Live Format:{" "}
              <span className="text-secondary font-bold text-sm">
                {previewSample}
              </span>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
            <div>
              <label className={LABEL_CLS}>Currency Code (ISO)</label>
              <input
                type="text"
                name="currency_code"
                value={currencyCode}
                onChange={(e) => setCurrencyCode(e.target.value.toUpperCase())}
                maxLength={8}
                disabled={!isAdmin}
                className={`${INPUT_CLS} font-mono uppercase`}
              />
            </div>

            <div>
              <label className={LABEL_CLS}>Currency Symbol</label>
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
              <label className={LABEL_CLS}>Symbol Placement</label>
              <select
                name="currency_position"
                value={currencyPosition}
                onChange={(e) =>
                  setCurrencyPosition(e.target.value as "prefix" | "suffix")
                }
                disabled={!isAdmin}
                className={INPUT_CLS}
              >
                <option value="prefix">Prefix ($1,250.00)</option>
                <option value="suffix">Suffix (1,250.00 EGP)</option>
              </select>
            </div>

            <div>
              <label className={LABEL_CLS}>Exchange Rate (per 1 USD)</label>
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
              <label className={LABEL_CLS}>Interface Locale / Direction</label>
              <select
                name="locale"
                defaultValue={loc.locale}
                disabled={!isAdmin}
                className={INPUT_CLS}
              >
                <option value="en">English (LTR)</option>
                <option value="ar">Arabic — العربية (RTL)</option>
              </select>
            </div>

            <div>
              <label className={LABEL_CLS}>Plant Timezone</label>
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
              <label className={LABEL_CLS}>Date &amp; Time Format</label>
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
              <label className={LABEL_CLS}>Monetary Decimal Precision</label>
              <select
                name="number_decimals"
                value={decimals}
                onChange={(e) => setDecimals(Number(e.target.value))}
                disabled={!isAdmin}
                className={`${INPUT_CLS} font-mono`}
              >
                <option value={0}>0 decimals (1,250)</option>
                <option value={2}>2 decimals (1,250.00)</option>
                <option value={3}>3 decimals (1,250.000)</option>
              </select>
            </div>

            <div>
              <label className={LABEL_CLS}>Default Block Entry Unit</label>
              <select
                name="dimension_unit"
                defaultValue={loc.dimension_unit}
                disabled={!isAdmin}
                className={`${INPUT_CLS} font-mono`}
              >
                <option value="mm">Millimeters (mm)</option>
                <option value="cm">Centimeters (cm)</option>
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

  const kpi = config.kpi_config;

  return (
    <form action={formAction} className="space-y-space-md">
      <SettingsSectionCard
        icon="calculate"
        title="SQL Mathematical Constants & KPI Targets"
        subtitle="Authoritative cutting area formula constants, telemetry downsampling interval, diamond bead defaults, and plant SLA benchmark targets."
        rightSlot={
          canManage && <SaveButton pending={isPending} label="Save Calibration" />
        }
      >
        <ActionStatusBanner state={state} />

        <div className="flex items-start gap-2.5 p-3 rounded-lg bg-warning-container border border-warning/40 text-xs text-on-surface">
          <span className="material-symbols-outlined text-warning text-[18px] mt-0.5">
            info
          </span>
          <span>
            Updating <code className="font-mono font-semibold">slab_factor</code> fires{" "}
            <code className="font-mono">trg_sync_slab_factor</code> in PostgreSQL, automatically recalculating{" "}
            <code className="font-mono">operation_stones.area_m2</code> across historical records.
          </span>
        </div>

        {/* Core SQL Constants */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="p-3.5 rounded-lg bg-surface-container-lowest border border-outline-variant/60">
            <label className={LABEL_CLS}>Slab Factor (slab_factor)</label>
            <input
              type="number"
              step="0.1"
              name="slabFactor"
              defaultValue={config.slab_factor}
              disabled={!canManage}
              className={`${INPUT_CLS} font-mono`}
            />
            <span className="text-[11px] text-outline block mt-1.5">
              Slices per meter of width: Area = L × W × H × factor / 10⁹
            </span>
          </div>

          <div className="p-3.5 rounded-lg bg-surface-container-lowest border border-outline-variant/60">
            <label className={LABEL_CLS}>Reversal Overhead (min)</label>
            <input
              type="number"
              step="0.05"
              name="reversalOverheadMin"
              defaultValue={config.reversal_overhead_min}
              disabled={!canManage}
              className={`${INPUT_CLS} font-mono`}
            />
            <span className="text-[11px] text-outline block mt-1.5">
              Minutes added per cycle in <code className="font-mono">operation_steps_calc</code>
            </span>
          </div>

          <div className="p-3.5 rounded-lg bg-surface-container-lowest border border-outline-variant/60">
            <label className={LABEL_CLS}>Telemetry Down-Sample Interval (sec)</label>
            <select
              name="telemetrySamplingSec"
              defaultValue={String(config.telemetry_sampling_sec)}
              disabled={!canManage}
              className={`${INPUT_CLS} font-mono`}
            >
              <option value="20">20 seconds (High-Res PLC)</option>
              <option value="30">30 seconds</option>
              <option value="60">60 seconds (Default 1-Min Mean)</option>
              <option value="120">120 seconds</option>
            </select>
            <span className="text-[11px] text-outline block mt-1.5">
              Bucket interval for Block C CSV telemetry ingestion
            </span>
          </div>
        </div>

        {/* Plant KPI SLA Targets & Wire Defaults */}
        <div className="pt-3 border-t border-outline-variant/40">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-secondary mb-3">
            Target Benchmarks, Wire Bead Defaults &amp; Stop Detection
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            <div>
              <label className={LABEL_CLS}>Recipe Adherence Target (%)</label>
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
              <label className={LABEL_CLS}>Working Utilization Target (%)</label>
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
              <label className={LABEL_CLS}>Target Output Rate (m²/h)</label>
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
              <label className={LABEL_CLS}>Max Wire Consumption Warning (m/m²)</label>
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
              <label className={LABEL_CLS}>Max Energy Intensity Warning (kWh/m²)</label>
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
              <label className={LABEL_CLS}>New Wire Bead Diameter (mm)</label>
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
              <label className={LABEL_CLS}>Wire Retirement Bead Diameter (mm)</label>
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
              <label className={LABEL_CLS}>In-Op Stop Velocity Threshold (m/s)</label>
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
              <label className={LABEL_CLS}>Min Stop Duration to Log (min)</label>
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
      </SettingsSectionCard>
    </form>
  );
}
