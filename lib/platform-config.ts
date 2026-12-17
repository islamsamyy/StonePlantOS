import { z } from "zod";
import { IN_OP_STOP_CATEGORIES } from "./operation-stops";
import type { InputMode, MachineType, StageType } from "./stoneplant";

// =============================================================================
// Platform Settings Schemas & Types (Client + Server Shared, Zero Server Imports)
// =============================================================================

export const HEX_COLOR_RE = /^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/;

export const companyMetaSchema = z.object({
  address: z.string().trim().max(300).default(""),
  phone: z.string().trim().max(60).default(""),
  email: z.string().trim().max(120).default(""),
  website: z.string().trim().max(160).default(""),
  tax_id: z.string().trim().max(80).default(""),
  commercial_reg_no: z.string().trim().max(80).default(""),
  footer_note: z.string().trim().max(240).default(""),
});

export const appearanceConfigSchema = z.object({
  default_theme: z.enum(["dark", "light", "system"]).default("dark"),
  brand_primary: z.string().regex(HEX_COLOR_RE).optional().or(z.literal("")),
  brand_secondary: z.string().regex(HEX_COLOR_RE).optional().or(z.literal("")),
  brand_tertiary: z.string().regex(HEX_COLOR_RE).optional().or(z.literal("")),
  compact_tables: z.boolean().default(false),
  show_watermark: z.boolean().default(true),
  sidebar_default_collapsed: z.boolean().default(false),
});

export const localizationConfigSchema = z.object({
  locale: z.enum(["en", "ar"]).default("en"),
  timezone: z.string().trim().min(2).max(64).default("Africa/Cairo"),
  currency_code: z.string().trim().min(2).max(8).default("USD"),
  currency_symbol: z.string().trim().min(1).max(8).default("$"),
  currency_position: z.enum(["prefix", "suffix"]).default("prefix"),
  exchange_rate_usd: z.number().positive().max(100000).default(1),
  date_format: z
    .enum(["YYYY-MM-DD HH:mm", "DD/MM/YYYY HH:mm", "MM/DD/YYYY HH:mm"])
    .default("YYYY-MM-DD HH:mm"),
  number_decimals: z.number().int().min(0).max(4).default(2),
  dimension_unit: z.enum(["mm", "cm"]).default("mm"),
});

export const kpiConfigSchema = z.object({
  adherence_target_pct: z.number().min(50).max(100).default(90),
  utilization_target_pct: z.number().min(10).max(100).default(75),
  target_rate_m2_h: z.number().min(0.1).max(500).default(18),
  max_wire_per_m2: z.number().min(0.1).max(500).default(20),
  max_kwh_per_m2: z.number().min(0.1).max(500).default(15),
  default_bead_initial_mm: z.number().min(3).max(20).default(7.3),
  default_bead_min_mm: z.number().min(2).max(15).default(6.1),
  stop_vel_threshold: z.number().min(0).max(10).default(0.05),
  stop_min_minutes: z.number().min(0.5).max(120).default(2),
  // Extended Target Management & Anomaly Thresholds
  oee_target_pct: z.number().min(10).max(100).default(70),
  max_cost_per_m2: z.number().min(1).max(10000).default(45),
  otd_target_pct: z.number().min(10).max(100).default(92),
  min_mtbf_hours: z.number().min(1).max(10000).default(40),
  max_mttr_hours: z.number().min(0.1).max(500).default(4),
  monthly_area_target_m2: z.number().min(10).max(1000000).default(3500),
  min_line_speed_ratio_pct: z.number().min(30).max(100).default(80),
  wire_overuse_warn_pct: z.number().min(1).max(200).default(15),
  motor_temp_warn_c: z.number().min(30).max(150).default(70),
  motor_temp_crit_c: z.number().min(40).max(180).default(85),
  motor_torque_warn_pct: z.number().min(20).max(200).default(80),
  motor_torque_crit_pct: z.number().min(30).max(250).default(95),
  // Wire Break Guard Physics Thresholds (Plant Defaults)
  wbg_dancer_warn: z.number().min(0.2).max(20).default(2.0),
  wbg_dancer_crit: z.number().min(0.5).max(30).default(3.5),
  wbg_tension_drift_warn_n: z.number().min(1).max(100).default(12),
  wbg_tension_drift_crit_n: z.number().min(2).max(150).default(22),
  wbg_tension_imbalance_warn_n: z.number().min(1).max(100).default(10),
  wbg_tension_imbalance_crit_n: z.number().min(2).max(150).default(18),
  wbg_steady_torque_warn_pct: z.number().min(20).max(150).default(72),
  wbg_steady_torque_crit_pct: z.number().min(30).max(180).default(85),
  wbg_torque_imbalance_warn_pct: z.number().min(2).max(100).default(12),
  wbg_torque_imbalance_crit_pct: z.number().min(4).max(120).default(20),
  wbg_torque_feed_ratio_warn: z.number().min(10).max(250).default(50),
  wbg_torque_feed_ratio_crit: z.number().min(15).max(300).default(65),
  wbg_sustain_windows: z.number().int().min(1).max(20).default(3),
  wbg_alert_cooldown_min: z.number().min(1).max(120).default(5),
});

export const wireGuardThresholdsSchema = z.object({
  wbg_dancer_warn: kpiConfigSchema.shape.wbg_dancer_warn,
  wbg_dancer_crit: kpiConfigSchema.shape.wbg_dancer_crit,
  wbg_tension_drift_warn_n: kpiConfigSchema.shape.wbg_tension_drift_warn_n,
  wbg_tension_drift_crit_n: kpiConfigSchema.shape.wbg_tension_drift_crit_n,
  wbg_tension_imbalance_warn_n: kpiConfigSchema.shape.wbg_tension_imbalance_warn_n,
  wbg_tension_imbalance_crit_n: kpiConfigSchema.shape.wbg_tension_imbalance_crit_n,
  wbg_steady_torque_warn_pct: kpiConfigSchema.shape.wbg_steady_torque_warn_pct,
  wbg_steady_torque_crit_pct: kpiConfigSchema.shape.wbg_steady_torque_crit_pct,
  wbg_torque_imbalance_warn_pct: kpiConfigSchema.shape.wbg_torque_imbalance_warn_pct,
  wbg_torque_imbalance_crit_pct: kpiConfigSchema.shape.wbg_torque_imbalance_crit_pct,
  wbg_torque_feed_ratio_warn: kpiConfigSchema.shape.wbg_torque_feed_ratio_warn,
  wbg_torque_feed_ratio_crit: kpiConfigSchema.shape.wbg_torque_feed_ratio_crit,
  wbg_sustain_windows: kpiConfigSchema.shape.wbg_sustain_windows,
  wbg_alert_cooldown_min: kpiConfigSchema.shape.wbg_alert_cooldown_min,
});

export type WireGuardThresholds = z.infer<typeof wireGuardThresholdsSchema>;

export const wireGuardConfigOverrideSchema = wireGuardThresholdsSchema
  .partial()
  .strict();

export type WireGuardConfigOverride = z.infer<typeof wireGuardConfigOverrideSchema>;

export function resolveWireGuardThresholds(
  kpiConfig: Partial<WireGuardThresholds> | null | undefined,
  machineOverride?: Partial<WireGuardThresholds> | null
): WireGuardThresholds {
  const base = wireGuardThresholdsSchema.parse(kpiConfig ?? {});
  if (!machineOverride || typeof machineOverride !== "object") {
    return base;
  }
  const parsed = wireGuardConfigOverrideSchema.safeParse(machineOverride);
  if (!parsed.success) {
    // Merge only individually valid numeric keys
    const merged: Record<string, number> = { ...base };
    for (const key of Object.keys(base) as Array<keyof WireGuardThresholds>) {
      const val = machineOverride[key];
      if (typeof val === "number" && Number.isFinite(val)) {
        merged[key] = val;
      }
    }
    const retry = wireGuardThresholdsSchema.safeParse(merged);
    return retry.success ? retry.data : base;
  }
  return { ...base, ...parsed.data };
}

export const scheduleConfigSchema = z.object({
  weekend_enabled: z.boolean().default(true),
  weekend_start_dow: z.number().int().min(0).max(6).default(5), // 5 = Friday
  weekend_start_hour: z.number().min(0).max(23.99).default(0), // 00:00
  weekend_duration_hours: z.number().min(0).max(168).default(32), // -> Saturday 08:00
});

export const erpConfigSchema = z.object({
  default_machine_code: z.string().trim().min(1).max(40).default("MWS-01"),
  order_prefix: z.string().trim().min(1).max(16).default("ORD-"),
  work_order_prefix: z.string().trim().min(1).max(16).default("WO-"),
  default_slab_thickness_mm: z.number().min(5).max(200).default(20),
  auto_deduct_wire_inventory: z.boolean().default(false),
  require_qc_before_fulfill: z.boolean().default(false),
  csv_max_upload_mb: z.number().int().min(1).max(100).default(25),
  live_poll_interval_sec: z.number().int().min(5).max(300).default(30),
  default_wire_price_per_m: z.number().nonnegative().default(18.5),
  default_electricity_price_per_kwh: z.number().nonnegative().default(0.14),
  default_labour_rate_per_h: z.number().nonnegative().default(32),
  default_depreciation_per_h: z.number().nonnegative().default(45),
  default_selling_price_per_m2: z.number().nonnegative().default(68),
});

export const DEFAULT_DOWNTIME_CATEGORIES = [
  "Block Loading",
  "Wire Dressing / Splice",
  "Roller Groove Change",
  "Preventive Maintenance",
  "Power Outage",
  "Shift Handover",
  "Holiday / Off-Shift",
  "Unclassified",
];

export const DEFAULT_INVENTORY_CATEGORIES = [
  "diamond_wire",
  "guide_rollers",
  "diamond_beads",
  "coolant",
  "spares",
  "resin_epoxy",
  "fiber_mesh",
  "polishing_abrasives",
  "cutting_blades",
];

export const DEFAULT_INVENTORY_UNITS = ["m", "pcs", "L", "kg", "set", "box"];

export const DEFAULT_CONDITION_OPTIONS = [
  "Good",
  "Needs Inspection",
  "Worn / Attention",
  "Critical / Fault",
];

export const lookupsConfigSchema = z.object({
  downtime_categories: z.array(z.string().trim().min(1).max(80)).min(1).default(DEFAULT_DOWNTIME_CATEGORIES),
  in_op_stop_categories: z.array(z.string().trim().min(1).max(80)).min(1).default([...IN_OP_STOP_CATEGORIES]),
  inventory_categories: z.array(z.string().trim().min(1).max(60)).min(1).default(DEFAULT_INVENTORY_CATEGORIES),
  inventory_units: z.array(z.string().trim().min(1).max(20)).min(1).default(DEFAULT_INVENTORY_UNITS),
  condition_options: z.array(z.string().trim().min(1).max(60)).min(1).default(DEFAULT_CONDITION_OPTIONS),
});

export const MODULE_KEYS = [
  "live_jobs",
  "wires",
  "grooves",
  "stones",
  "operators",
  "machine_health",
  "energy",
  "downtime",
  "benchmarking",
  "reports",
  "ai_agent",
  "wallboard",
  "upload",
  "import_history",
  "data_quality",
  "inventory",
  "maintenance",
  "costing",
  "orders",
  "audit_log",
  "wire_guard",
  "stage_resin",
  "stage_polishing",
  "stage_cut_to_size",
  "slab_qr_registry",
] as const;

export type ModuleKey = (typeof MODULE_KEYS)[number];

export const featureFlagsSchema = z.object({
  modules: z
    .object({
      live_jobs: z.boolean().default(true),
      wire_guard: z.boolean().default(true),
      wires: z.boolean().default(true),
      grooves: z.boolean().default(true),
      stones: z.boolean().default(true),
      operators: z.boolean().default(true),
      machine_health: z.boolean().default(true),
      energy: z.boolean().default(true),
      downtime: z.boolean().default(true),
      benchmarking: z.boolean().default(true),
      reports: z.boolean().default(true),
      ai_agent: z.boolean().default(true),
      wallboard: z.boolean().default(true),
      upload: z.boolean().default(true),
      import_history: z.boolean().default(true),
      data_quality: z.boolean().default(true),
      inventory: z.boolean().default(true),
      maintenance: z.boolean().default(true),
      costing: z.boolean().default(true),
      orders: z.boolean().default(true),
      audit_log: z.boolean().default(true),
      stage_resin: z.boolean().default(true),
      stage_polishing: z.boolean().default(true),
      stage_cut_to_size: z.boolean().default(true),
      slab_qr_registry: z.boolean().default(true),
    })
    .default({
      live_jobs: true,
      wire_guard: true,
      wires: true,
      grooves: true,
      stones: true,
      operators: true,
      machine_health: true,
      energy: true,
      downtime: true,
      benchmarking: true,
      reports: true,
      ai_agent: true,
      wallboard: true,
      upload: true,
      import_history: true,
      data_quality: true,
      inventory: true,
      maintenance: true,
      costing: true,
      orders: true,
      audit_log: true,
      stage_resin: true,
      stage_polishing: true,
      stage_cut_to_size: true,
      slab_qr_registry: true,
    }),
  allow_csv_paste: z.boolean().default(true),
  allow_manual_op_id_edit: z.boolean().default(true),
  show_advanced_kpis: z.boolean().default(true),
  enable_operator_shift_logs: z.boolean().default(true),
});

export const integrationsConfigSchema = z.object({
  webhook_enabled: z.boolean().default(false),
  webhook_url: z.string().trim().max(500).default(""),
  webhook_secret_header: z.string().trim().max(120).default(""),
  alert_on_critical_health: z.boolean().default(true),
  alert_on_low_stock: z.boolean().default(true),
  alert_on_dq_error: z.boolean().default(false),
  audit_retention_days: z.number().int().min(30).max(3650).default(365),
});

export type CompanyMeta = z.infer<typeof companyMetaSchema>;
export type AppearanceConfig = z.infer<typeof appearanceConfigSchema>;
export type LocalizationConfig = z.infer<typeof localizationConfigSchema>;
export type KpiConfig = z.infer<typeof kpiConfigSchema>;
export type ScheduleConfig = z.infer<typeof scheduleConfigSchema>;
export type ErpConfig = z.infer<typeof erpConfigSchema>;
export type LookupsConfig = z.infer<typeof lookupsConfigSchema>;
export type FeatureFlags = z.infer<typeof featureFlagsSchema>;
export type IntegrationsConfig = z.infer<typeof integrationsConfigSchema>;

export interface PlatformConfig {
  company_name: string;
  plant_name: string;
  platform_title: string;
  platform_subtitle: string;
  logo_url: string;
  favicon_url: string | null;
  slab_factor: number;
  reversal_overhead_min: number;
  telemetry_sampling_sec: number;
  company_meta: CompanyMeta;
  appearance_config: AppearanceConfig;
  localization_config: LocalizationConfig;
  kpi_config: KpiConfig;
  schedule_config: ScheduleConfig;
  erp_config: ErpConfig;
  lookups_config: LookupsConfig;
  feature_flags: FeatureFlags;
  integrations_config: IntegrationsConfig;
  updated_at: string | null;
}

export interface MachineRecord {
  code: string;
  name: string;
  model: string | null;
  manufacturer: string | null;
  wire_count: number | null;
  max_block_l_mm: number | null;
  max_block_w_mm: number | null;
  max_block_h_mm: number | null;
  power_rating_kw: number | null;
  groove_sets_count: number;
  status: "active" | "maintenance" | "retired";
  is_default: boolean;
  notes: string | null;
  wire_guard_config?: WireGuardConfigOverride | null;
  machine_type?: MachineType;
  stage_type?: StageType;
  input_mode?: InputMode;
  depreciation_per_h?: number | null;
  labour_rate_per_h?: number | null;
}

export interface WorkShiftRecord {
  id: number;
  code: string;
  name: string;
  start_time: string;
  end_time: string;
  sort_order: number;
  is_active: boolean;
}

export interface PlantHolidayRecord {
  id: number;
  name: string;
  start_date: string;
  end_date: string;
  machine_code: string | null;
  is_active: boolean;
  notes: string | null;
}

export interface ActionResult<T = undefined> {
  ok: boolean;
  message: string;
  fieldErrors?: Record<string, string>;
  data?: T;
}

export const CURRENCY_PRESETS: Array<{
  code: string;
  symbol: string;
  position: "prefix" | "suffix";
  label: string;
  suggestedRateToUsd: number;
}> = [
  { code: "USD", symbol: "$", position: "prefix", label: "US Dollar ($)", suggestedRateToUsd: 1 },
  { code: "EGP", symbol: "EGP", position: "suffix", label: "Egyptian Pound (EGP)", suggestedRateToUsd: 50 },
  { code: "EUR", symbol: "€", position: "prefix", label: "Euro (€)", suggestedRateToUsd: 0.92 },
  { code: "SAR", symbol: "SAR", position: "suffix", label: "Saudi Riyal (SAR)", suggestedRateToUsd: 3.75 },
  { code: "AED", symbol: "AED", position: "suffix", label: "UAE Dirham (AED)", suggestedRateToUsd: 3.67 },
];

export const DAY_OF_WEEK_OPTIONS = [
  { value: 0, label: "Sunday" },
  { value: 1, label: "Monday" },
  { value: 2, label: "Tuesday" },
  { value: 3, label: "Wednesday" },
  { value: 4, label: "Thursday" },
  { value: 5, label: "Friday" },
  { value: 6, label: "Saturday" },
];

export const DEFAULT_PLATFORM_CONFIG: PlatformConfig = {
  company_name: "Maadi Marble",
  plant_name: "Marble Plant",
  platform_title: "WireCut OS",
  platform_subtitle: "Multi-Wire Saw ERP",
  logo_url: "/stoneplant-logo.png",
  favicon_url: null,
  slab_factor: 52,
  reversal_overhead_min: 0.2,
  telemetry_sampling_sec: 60,
  company_meta: companyMetaSchema.parse({}),
  appearance_config: appearanceConfigSchema.parse({}),
  localization_config: localizationConfigSchema.parse({}),
  kpi_config: kpiConfigSchema.parse({}),
  schedule_config: scheduleConfigSchema.parse({}),
  erp_config: erpConfigSchema.parse({}),
  lookups_config: lookupsConfigSchema.parse({}),
  feature_flags: featureFlagsSchema.parse({}),
  integrations_config: integrationsConfigSchema.parse({}),
  updated_at: null,
};

function safeParseSection<T>(schema: z.ZodType<T>, raw: unknown, fallback: T): T {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    return fallback;
  }
  const result = schema.safeParse(raw);
  if (result.success) return result.data;

  // Partial recovery: merge raw keys over fallback and re-validate field by field
  const merged = { ...(fallback as Record<string, unknown>), ...(raw as Record<string, unknown>) };
  const retry = schema.safeParse(merged);
  return retry.success ? retry.data : fallback;
}

/**
 * Safely merges a raw `public.settings` database row (including pre-migration 014 rows
 * or partial JSONB blobs) into a complete, strictly typed `PlatformConfig`.
 */
export function mergePlatformConfig(row: Record<string, unknown> | null | undefined): PlatformConfig {
  if (!row) return { ...DEFAULT_PLATFORM_CONFIG };

  const asStr = (val: unknown, fallback: string) =>
    typeof val === "string" && val.trim().length > 0 ? val.trim() : fallback;
  const asNum = (val: unknown, fallback: number) => {
    const n = Number(val);
    return Number.isFinite(n) ? n : fallback;
  };

  // Handle nested modules object inside feature_flags gracefully
  const rawFlags =
    row.feature_flags && typeof row.feature_flags === "object" && !Array.isArray(row.feature_flags)
      ? (row.feature_flags as Record<string, unknown>)
      : {};
  const mergedFlagsInput = {
    ...DEFAULT_PLATFORM_CONFIG.feature_flags,
    ...rawFlags,
    modules: {
      ...DEFAULT_PLATFORM_CONFIG.feature_flags.modules,
      ...(rawFlags.modules && typeof rawFlags.modules === "object" && !Array.isArray(rawFlags.modules)
        ? (rawFlags.modules as Record<string, unknown>)
        : {}),
    },
  };

  return {
    company_name: asStr(row.company_name, DEFAULT_PLATFORM_CONFIG.company_name),
    plant_name: asStr(row.plant_name, DEFAULT_PLATFORM_CONFIG.plant_name),
    platform_title: asStr(row.platform_title, DEFAULT_PLATFORM_CONFIG.platform_title),
    platform_subtitle: asStr(row.platform_subtitle, DEFAULT_PLATFORM_CONFIG.platform_subtitle),
    logo_url: asStr(row.logo_url, DEFAULT_PLATFORM_CONFIG.logo_url),
    favicon_url: typeof row.favicon_url === "string" && row.favicon_url.trim() ? row.favicon_url.trim() : null,
    slab_factor: asNum(row.slab_factor, DEFAULT_PLATFORM_CONFIG.slab_factor),
    reversal_overhead_min: asNum(row.reversal_overhead_min, DEFAULT_PLATFORM_CONFIG.reversal_overhead_min),
    telemetry_sampling_sec: asNum(row.telemetry_sampling_sec, DEFAULT_PLATFORM_CONFIG.telemetry_sampling_sec),
    company_meta: safeParseSection(companyMetaSchema, row.company_meta, DEFAULT_PLATFORM_CONFIG.company_meta),
    appearance_config: safeParseSection(
      appearanceConfigSchema,
      row.appearance_config,
      DEFAULT_PLATFORM_CONFIG.appearance_config
    ),
    localization_config: safeParseSection(
      localizationConfigSchema,
      row.localization_config,
      DEFAULT_PLATFORM_CONFIG.localization_config
    ),
    kpi_config: safeParseSection(kpiConfigSchema, row.kpi_config, DEFAULT_PLATFORM_CONFIG.kpi_config),
    schedule_config: safeParseSection(
      scheduleConfigSchema,
      row.schedule_config,
      DEFAULT_PLATFORM_CONFIG.schedule_config
    ),
    erp_config: safeParseSection(erpConfigSchema, row.erp_config, DEFAULT_PLATFORM_CONFIG.erp_config),
    lookups_config: safeParseSection(
      lookupsConfigSchema,
      row.lookups_config,
      DEFAULT_PLATFORM_CONFIG.lookups_config
    ),
    feature_flags: safeParseSection(
      featureFlagsSchema,
      mergedFlagsInput,
      DEFAULT_PLATFORM_CONFIG.feature_flags
    ),
    integrations_config: safeParseSection(
      integrationsConfigSchema,
      row.integrations_config,
      DEFAULT_PLATFORM_CONFIG.integrations_config
    ),
    updated_at: typeof row.updated_at === "string" ? row.updated_at : null,
  };
}

/**
 * Formats a monetary value according to the plant's active localization & currency settings.
 * Preserves HARD RULE 1: null/undefined/NaN always renders "—".
 */
export function formatMoney(
  value: number | null | undefined,
  localization: Pick<
    LocalizationConfig,
    "currency_symbol" | "currency_position" | "number_decimals" | "exchange_rate_usd"
  > = DEFAULT_PLATFORM_CONFIG.localization_config,
  options?: {
    decimals?: number;
    convertFromUsd?: boolean;
    suffix?: string;
  }
): string {
  if (value === null || value === undefined || !Number.isFinite(value)) {
    return "—";
  }

  const rate = options?.convertFromUsd ? localization.exchange_rate_usd || 1 : 1;
  const converted = value * rate;
  const decimals = options?.decimals ?? localization.number_decimals ?? 2;

  const formattedNum = converted.toLocaleString("en-US", {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });

  const sym = localization.currency_symbol || "$";
  const base =
    localization.currency_position === "suffix"
      ? `${formattedNum} ${sym}`
      : `${sym}${formattedNum}`;

  return options?.suffix ? `${base}${options.suffix}` : base;
}

/**
 * Maps a dashboard route path to its feature-flag module key (returns null for always-on core routes).
 */
export const ROUTE_TO_MODULE_KEY: Record<string, ModuleKey> = {
  "/dashboard/live-jobs": "live_jobs",
  "/dashboard/wire-guard": "wire_guard",
  "/dashboard/wires": "wires",
  "/dashboard/grooves": "grooves",
  "/dashboard/groove-sheet": "grooves",
  "/dashboard/stones": "stones",
  "/dashboard/operators": "operators",
  "/dashboard/floor-terminal": "stage_resin",
  "/dashboard/machine-health": "machine_health",
  "/dashboard/energy": "energy",
  "/dashboard/downtime": "downtime",
  "/dashboard/benchmarking": "benchmarking",
  "/dashboard/reports": "reports",
  "/dashboard/ai-agent": "ai_agent",
  "/dashboard/wallboard": "wallboard",
  "/dashboard/upload": "upload",
  "/dashboard/import-history": "import_history",
  "/dashboard/data-quality": "data_quality",
  "/dashboard/slabs": "slab_qr_registry",
  "/dashboard/inventory": "inventory",
  "/dashboard/maintenance": "maintenance",
  "/dashboard/costing": "costing",
  "/dashboard/orders": "orders",
  "/dashboard/audit-log": "audit_log",
};

export function isModuleEnabled(
  hrefOrKey: string,
  flags: FeatureFlags = DEFAULT_PLATFORM_CONFIG.feature_flags
): boolean {
  if (hrefOrKey === "/dashboard/floor-terminal") {
    return (
      flags.modules.stage_resin !== false ||
      flags.modules.stage_polishing !== false ||
      flags.modules.stage_cut_to_size !== false
    );
  }
  const key = (ROUTE_TO_MODULE_KEY[hrefOrKey] ?? hrefOrKey) as ModuleKey;
  if (!(key in flags.modules)) return true;
  return flags.modules[key] !== false;
}

/**
 * Computes inline CSS custom property overrides from `appearance_config` for live brand theming.
 */
export function buildBrandStyleOverrides(
  appearance: AppearanceConfig
): Record<string, string> {
  const style: Record<string, string> = {};
  if (appearance.brand_primary && HEX_COLOR_RE.test(appearance.brand_primary)) {
    style["--primary"] = appearance.brand_primary;
  }
  if (appearance.brand_secondary && HEX_COLOR_RE.test(appearance.brand_secondary)) {
    style["--secondary"] = appearance.brand_secondary;
    style["--primary-container"] = appearance.brand_secondary;
    style["--surface-tint"] = appearance.brand_secondary;
  }
  if (appearance.brand_tertiary && HEX_COLOR_RE.test(appearance.brand_tertiary)) {
    style["--tertiary"] = appearance.brand_tertiary;
  }
  return style;
}
