"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { safeAction } from "@/lib/safe-action";
import { assertTenantQuota } from "../../../lib/quotas";
import { createUserServerClient } from "@/lib/supabase/server";
import type { Database, Json } from "@/lib/database.types";
import {
  DEFAULT_PLATFORM_CONFIG,
  MODULE_KEYS,
  appearanceConfigSchema,
  companyMetaSchema,
  erpConfigSchema,
  featureFlagsSchema,
  integrationsConfigSchema,
  kpiConfigSchema,
  localizationConfigSchema,
  lookupsConfigSchema,
  scheduleConfigSchema,
  type ActionResult,
  type ModuleKey,
} from "@/lib/platform-config";
import {
  INPUT_MODES,
  MACHINE_TYPES,
  STAGE_TYPES,
} from "@/lib/stoneplant";

function revalidateAllDashboard() {
  revalidatePath("/", "layout");
  revalidatePath("/dashboard");
  revalidatePath("/dashboard/settings");
  revalidatePath("/dashboard/costing");
  revalidatePath("/dashboard/downtime");
  revalidatePath("/dashboard/energy");
  revalidatePath("/dashboard/inventory");
  revalidatePath("/dashboard/maintenance");
  revalidatePath("/dashboard/machine-health");
  revalidatePath("/dashboard/stones");
  revalidatePath("/dashboard/wires");
  revalidatePath("/dashboard/orders");
  revalidatePath("/dashboard/operators");
  revalidatePath("/dashboard/operations");
}

function formatZodError(err: z.ZodError): ActionResult {
  const fieldErrors: Record<string, string> = {};
  for (const issue of err.issues) {
    const path = issue.path.join(".") || "form";
    if (!fieldErrors[path]) fieldErrors[path] = issue.message;
  }
  return {
    ok: false,
    message: err.issues[0]?.message ?? "Please check the highlighted fields.",
    fieldErrors,
  };
}

// -----------------------------------------------------------------------------
// 1. Company & Plant Identity (admin only)
// -----------------------------------------------------------------------------
const companyBrandingSchema = z.object({
  company_name: z.string().trim().min(1, "Company name is required").max(120),
  plant_name: z.string().trim().min(1, "Plant name is required").max(120),
  platform_title: z.string().trim().min(1, "Platform title is required").max(80),
  platform_subtitle: z.string().trim().max(120).default("Multi-Wire Saw ERP"),
  logo_url: z.string().trim().min(1).max(500).default("/stoneplant-logo.png"),
  favicon_url: z.string().trim().max(500).optional(),
  company_meta: companyMetaSchema,
});

export async function updateCompanyBrandingAction(
  _prev: ActionResult | null,
  formData: FormData
): Promise<ActionResult> {
  return safeAction(["admin"], async (userId) => {
    const parsed = companyBrandingSchema.safeParse({
      company_name: formData.get("company_name"),
      plant_name: formData.get("plant_name"),
      platform_title: formData.get("platform_title"),
      platform_subtitle: formData.get("platform_subtitle") ?? "",
      logo_url: formData.get("logo_url") || "/stoneplant-logo.png",
      favicon_url: formData.get("favicon_url") || undefined,
      company_meta: {
        address: formData.get("address") ?? "",
        phone: formData.get("phone") ?? "",
        email: formData.get("email") ?? "",
        website: formData.get("website") ?? "",
        tax_id: formData.get("tax_id") ?? "",
        commercial_reg_no: formData.get("commercial_reg_no") ?? "",
        footer_note: formData.get("footer_note") ?? "",
      },
    });
    if (!parsed.success) return formatZodError(parsed.error);

    const supabase = await createUserServerClient();
    const { error } = await supabase
      .from("settings")
      .update({
        company_name: parsed.data.company_name,
        plant_name: parsed.data.plant_name,
        platform_title: parsed.data.platform_title,
        platform_subtitle: parsed.data.platform_subtitle,
        logo_url: parsed.data.logo_url,
        favicon_url: parsed.data.favicon_url || null,
        company_meta: parsed.data.company_meta as unknown as Json,
        updated_by: userId,
        updated_at: new Date().toISOString(),
      })
      .eq("id", 1);

    if (error) return { ok: false, message: error.message };
    revalidateAllDashboard();
    return { ok: true, message: "Company identity and branding saved." };
  });
}

// -----------------------------------------------------------------------------
// 2. Appearance & Theme (admin only)
// -----------------------------------------------------------------------------
export async function updateAppearanceAction(
  _prev: ActionResult | null,
  formData: FormData
): Promise<ActionResult> {
  return safeAction(["admin"], async (userId) => {
    const parsed = appearanceConfigSchema.safeParse({
      default_theme: formData.get("default_theme") || "dark",
      brand_primary: String(formData.get("brand_primary") ?? "").trim(),
      brand_secondary: String(formData.get("brand_secondary") ?? "").trim(),
      brand_tertiary: String(formData.get("brand_tertiary") ?? "").trim(),
      compact_tables: formData.get("compact_tables") === "on",
      show_watermark: formData.get("show_watermark") === "on",
      sidebar_default_collapsed: formData.get("sidebar_default_collapsed") === "on",
    });
    if (!parsed.success) return formatZodError(parsed.error);

    const supabase = await createUserServerClient();
    const { error } = await supabase
      .from("settings")
      .update({
        appearance_config: parsed.data as unknown as Json,
        updated_by: userId,
        updated_at: new Date().toISOString(),
      })
      .eq("id", 1);

    if (error) return { ok: false, message: error.message };
    revalidateAllDashboard();
    return { ok: true, message: "Appearance and brand theme updated." };
  });
}

// -----------------------------------------------------------------------------
// 3. Localization & Currency (admin only)
// -----------------------------------------------------------------------------
export async function updateLocalizationAction(
  _prev: ActionResult | null,
  formData: FormData
): Promise<ActionResult> {
  return safeAction(["admin"], async (userId) => {
    const parsed = localizationConfigSchema.safeParse({
      locale: formData.get("locale") || "en",
      timezone: formData.get("timezone") || "Africa/Cairo",
      currency_code: String(formData.get("currency_code") || "USD").toUpperCase(),
      currency_symbol: formData.get("currency_symbol") || "$",
      currency_position: formData.get("currency_position") || "prefix",
      exchange_rate_usd: Number(formData.get("exchange_rate_usd") || 1),
      date_format: formData.get("date_format") || "YYYY-MM-DD HH:mm",
      number_decimals: Number(formData.get("number_decimals") ?? 2),
      dimension_unit: formData.get("dimension_unit") || "mm",
    });
    if (!parsed.success) return formatZodError(parsed.error);

    const supabase = await createUserServerClient();
    const { error } = await supabase
      .from("settings")
      .update({
        localization_config: parsed.data as unknown as Json,
        updated_by: userId,
        updated_at: new Date().toISOString(),
      })
      .eq("id", 1);

    if (error) return { ok: false, message: error.message };
    revalidateAllDashboard();
    return {
      ok: true,
      message: `Localization & currency (${parsed.data.currency_code}) saved.`,
    };
  });
}

// -----------------------------------------------------------------------------
// 4. Production & KPI Calibration (admin + supervisor)
// -----------------------------------------------------------------------------
const calibrationPayloadSchema = z.object({
  slabFactor: z.coerce.number().min(0.1).max(200),
  reversalOverheadMin: z.coerce.number().min(0).max(10),
  telemetrySamplingSec: z.coerce.number().int().min(5).max(600),
  kpi_config: kpiConfigSchema,
});

export async function updateKpiCalibrationAction(
  _prev: ActionResult | null,
  formData: FormData
): Promise<ActionResult> {
  return safeAction(["admin", "supervisor"], async (userId) => {
    const parsed = calibrationPayloadSchema.safeParse({
      slabFactor: formData.get("slabFactor"),
      reversalOverheadMin: formData.get("reversalOverheadMin"),
      telemetrySamplingSec: formData.get("telemetrySamplingSec"),
      kpi_config: {
        adherence_target_pct: Number(formData.get("adherence_target_pct") ?? 90),
        utilization_target_pct: Number(formData.get("utilization_target_pct") ?? 75),
        target_rate_m2_h: Number(formData.get("target_rate_m2_h") ?? 18),
        max_wire_per_m2: Number(formData.get("max_wire_per_m2") ?? 20),
        max_kwh_per_m2: Number(formData.get("max_kwh_per_m2") ?? 15),
        default_bead_initial_mm: Number(formData.get("default_bead_initial_mm") ?? 7.3),
        default_bead_min_mm: Number(formData.get("default_bead_min_mm") ?? 6.1),
        stop_vel_threshold: Number(formData.get("stop_vel_threshold") ?? 0.05),
        stop_min_minutes: Number(formData.get("stop_min_minutes") ?? 2),
        oee_target_pct: Number(formData.get("oee_target_pct") ?? 70),
        max_cost_per_m2: Number(formData.get("max_cost_per_m2") ?? 45),
        otd_target_pct: Number(formData.get("otd_target_pct") ?? 92),
        min_mtbf_hours: Number(formData.get("min_mtbf_hours") ?? 40),
        max_mttr_hours: Number(formData.get("max_mttr_hours") ?? 4),
        monthly_area_target_m2: Number(formData.get("monthly_area_target_m2") ?? 3500),
        min_line_speed_ratio_pct: Number(formData.get("min_line_speed_ratio_pct") ?? 80),
        wire_overuse_warn_pct: Number(formData.get("wire_overuse_warn_pct") ?? 15),
        motor_temp_warn_c: Number(formData.get("motor_temp_warn_c") ?? 70),
        motor_temp_crit_c: Number(formData.get("motor_temp_crit_c") ?? 85),
        motor_torque_warn_pct: Number(formData.get("motor_torque_warn_pct") ?? 80),
        motor_torque_crit_pct: Number(formData.get("motor_torque_crit_pct") ?? 95),
        wbg_dancer_warn: Number(formData.get("wbg_dancer_warn") ?? 2.0),
        wbg_dancer_crit: Number(formData.get("wbg_dancer_crit") ?? 3.5),
        wbg_tension_drift_warn_n: Number(formData.get("wbg_tension_drift_warn_n") ?? 12),
        wbg_tension_drift_crit_n: Number(formData.get("wbg_tension_drift_crit_n") ?? 22),
        wbg_tension_imbalance_warn_n: Number(formData.get("wbg_tension_imbalance_warn_n") ?? 10),
        wbg_tension_imbalance_crit_n: Number(formData.get("wbg_tension_imbalance_crit_n") ?? 18),
        wbg_steady_torque_warn_pct: Number(formData.get("wbg_steady_torque_warn_pct") ?? 72),
        wbg_steady_torque_crit_pct: Number(formData.get("wbg_steady_torque_crit_pct") ?? 85),
        wbg_torque_imbalance_warn_pct: Number(formData.get("wbg_torque_imbalance_warn_pct") ?? 12),
        wbg_torque_imbalance_crit_pct: Number(formData.get("wbg_torque_imbalance_crit_pct") ?? 20),
        wbg_torque_feed_ratio_warn: Number(formData.get("wbg_torque_feed_ratio_warn") ?? 50),
        wbg_torque_feed_ratio_crit: Number(formData.get("wbg_torque_feed_ratio_crit") ?? 65),
        wbg_sustain_windows: Number(formData.get("wbg_sustain_windows") ?? 3),
        wbg_alert_cooldown_min: Number(formData.get("wbg_alert_cooldown_min") ?? 5),
      },
    });
    if (!parsed.success) return formatZodError(parsed.error);

    const supabase = await createUserServerClient();
    const { error } = await supabase
      .from("settings")
      .update({
        slab_factor: parsed.data.slabFactor,
        reversal_overhead_min: parsed.data.reversalOverheadMin,
        telemetry_sampling_sec: parsed.data.telemetrySamplingSec,
        kpi_config: parsed.data.kpi_config as unknown as Json,
        updated_by: userId,
        updated_at: new Date().toISOString(),
      })
      .eq("id", 1);

    if (error) return { ok: false, message: error.message };
    revalidateAllDashboard();
    return {
      ok: true,
      message: "KPI math constants and target thresholds calibrated.",
    };
  });
}

// -----------------------------------------------------------------------------
// 5. Weekend Schedule Config (admin + supervisor)
// -----------------------------------------------------------------------------
export async function updateScheduleConfigAction(
  _prev: ActionResult | null,
  formData: FormData
): Promise<ActionResult> {
  return safeAction(["admin", "supervisor"], async (userId) => {
    const parsed = scheduleConfigSchema.safeParse({
      weekend_enabled: formData.get("weekend_enabled") === "on",
      weekend_start_dow: Number(formData.get("weekend_start_dow") ?? 5),
      weekend_start_hour: Number(formData.get("weekend_start_hour") ?? 0),
      weekend_duration_hours: Number(formData.get("weekend_duration_hours") ?? 32),
    });
    if (!parsed.success) return formatZodError(parsed.error);

    const supabase = await createUserServerClient();
    const { error } = await supabase
      .from("settings")
      .update({
        schedule_config: parsed.data as unknown as Json,
        updated_by: userId,
        updated_at: new Date().toISOString(),
      })
      .eq("id", 1);

    if (error) return { ok: false, message: error.message };
    revalidateAllDashboard();
    return { ok: true, message: "Weekly off-shift window updated." };
  });
}

// -----------------------------------------------------------------------------
// 6. ERP Rules & Defaults (admin + supervisor)
// -----------------------------------------------------------------------------
export async function updateErpConfigAction(
  _prev: ActionResult | null,
  formData: FormData
): Promise<ActionResult> {
  return safeAction(["admin", "supervisor"], async (userId) => {
    const parsed = erpConfigSchema.safeParse({
      default_machine_code: formData.get("default_machine_code") || "MWS-01",
      order_prefix: formData.get("order_prefix") || "ORD-",
      work_order_prefix: formData.get("work_order_prefix") || "WO-",
      default_slab_thickness_mm: Number(formData.get("default_slab_thickness_mm") ?? 20),
      auto_deduct_wire_inventory: formData.get("auto_deduct_wire_inventory") === "on",
      require_qc_before_fulfill: formData.get("require_qc_before_fulfill") === "on",
      csv_max_upload_mb: Number(formData.get("csv_max_upload_mb") ?? 25),
      live_poll_interval_sec: Number(formData.get("live_poll_interval_sec") ?? 30),
      default_wire_price_per_m: Number(formData.get("default_wire_price_per_m") ?? 18.5),
      default_electricity_price_per_kwh: Number(formData.get("default_electricity_price_per_kwh") ?? 0.14),
      default_labour_rate_per_h: Number(formData.get("default_labour_rate_per_h") ?? 32),
      default_depreciation_per_h: Number(formData.get("default_depreciation_per_h") ?? 45),
      default_selling_price_per_m2: Number(formData.get("default_selling_price_per_m2") ?? 68),
    });
    if (!parsed.success) return formatZodError(parsed.error);

    const supabase = await createUserServerClient();
    const { error } = await supabase
      .from("settings")
      .update({
        erp_config: parsed.data as unknown as Json,
        updated_by: userId,
        updated_at: new Date().toISOString(),
      })
      .eq("id", 1);

    if (error) return { ok: false, message: error.message };
    revalidateAllDashboard();
    return { ok: true, message: "ERP operational rules and defaults saved." };
  });
}

// -----------------------------------------------------------------------------
// 7. Controlled Lookups / Dropdown Dictionaries (admin + supervisor)
// -----------------------------------------------------------------------------
function parseLineList(raw: FormDataEntryValue | null): string[] {
  return String(raw ?? "")
    .split(/\r?\n|,/)
    .map((s) => s.trim())
    .filter((s, idx, arr) => s.length > 0 && arr.indexOf(s) === idx);
}

export async function updateLookupsConfigAction(
  _prev: ActionResult | null,
  formData: FormData
): Promise<ActionResult> {
  return safeAction(["admin", "supervisor"], async (userId) => {
    const parsed = lookupsConfigSchema.safeParse({
      downtime_categories: parseLineList(formData.get("downtime_categories")),
      in_op_stop_categories: parseLineList(formData.get("in_op_stop_categories")),
      inventory_categories: parseLineList(formData.get("inventory_categories")),
      inventory_units: parseLineList(formData.get("inventory_units")),
      condition_options: parseLineList(formData.get("condition_options")),
    });
    if (!parsed.success) return formatZodError(parsed.error);

    const supabase = await createUserServerClient();
    const { error } = await supabase
      .from("settings")
      .update({
        lookups_config: parsed.data as unknown as Json,
        updated_by: userId,
        updated_at: new Date().toISOString(),
      })
      .eq("id", 1);

    if (error) return { ok: false, message: error.message };
    revalidateAllDashboard();
    return { ok: true, message: "Dropdown dictionaries and categories saved." };
  });
}

// -----------------------------------------------------------------------------
// 8. Module Feature Flags & Integrations/Webhooks (admin only)
// -----------------------------------------------------------------------------
export async function updateModulesAndIntegrationsAction(
  _prev: ActionResult | null,
  formData: FormData
): Promise<ActionResult> {
  return safeAction(["admin"], async (userId) => {
    const modules = Object.fromEntries(
      MODULE_KEYS.map((key) => {
        const raw = formData.get(`mod_${key}`);
        return [key, raw === "on" || raw === "true"];
      })
    ) as Record<ModuleKey, boolean>;

    const flagsParsed = featureFlagsSchema.safeParse({
      modules,
      allow_csv_paste: formData.get("allow_csv_paste") === "on",
      allow_manual_op_id_edit: formData.get("allow_manual_op_id_edit") === "on",
      show_advanced_kpis: formData.get("show_advanced_kpis") === "on",
      enable_operator_shift_logs: formData.get("enable_operator_shift_logs") === "on",
    });
    if (!flagsParsed.success) return formatZodError(flagsParsed.error);

    const integParsed = integrationsConfigSchema.safeParse({
      webhook_enabled: formData.get("webhook_enabled") === "on",
      webhook_url: String(formData.get("webhook_url") ?? "").trim(),
      webhook_secret_header: String(formData.get("webhook_secret_header") ?? "").trim(),
      alert_on_critical_health: formData.get("alert_on_critical_health") === "on",
      alert_on_low_stock: formData.get("alert_on_low_stock") === "on",
      alert_on_dq_error: formData.get("alert_on_dq_error") === "on",
      audit_retention_days: Number(formData.get("audit_retention_days") ?? 365),
    });
    if (!integParsed.success) return formatZodError(integParsed.error);

    if (integParsed.data.webhook_enabled && integParsed.data.webhook_url) {
      if (!isSafePublicWebhookUrl(integParsed.data.webhook_url)) {
        return {
          ok: false,
          message: "Webhook URL must be a valid public HTTPS endpoint.",
          fieldErrors: { webhook_url: "Must start with https:// and target a public host." },
        };
      }
    }

    const supabase = await createUserServerClient();
    const { error } = await supabase
      .from("settings")
      .update({
        feature_flags: flagsParsed.data as unknown as Json,
        integrations_config: integParsed.data as unknown as Json,
        updated_by: userId,
        updated_at: new Date().toISOString(),
      })
      .eq("id", 1);

    if (error) return { ok: false, message: error.message };
    revalidateAllDashboard();
    return { ok: true, message: "Module toggles and notification integrations saved." };
  });
}

function isSafePublicWebhookUrl(rawUrl: string): boolean {
  try {
    const url = new URL(rawUrl);
    if (url.protocol !== "https:") return false;
    const host = url.hostname.toLowerCase();
    if (
      host === "localhost" ||
      host.endsWith(".local") ||
      host === "0.0.0.0" ||
      /^127\./.test(host) ||
      /^10\./.test(host) ||
      /^192\.168\./.test(host) ||
      /^169\.254\./.test(host) ||
      /^172\.(1[6-9]|2\d|3[01])\./.test(host) ||
      host === "[::1]"
    ) {
      return false;
    }
    return true;
  } catch {
    return false;
  }
}

export async function testWebhookAction(
  _prev: ActionResult | null,
  formData: FormData
): Promise<ActionResult> {
  return safeAction(["admin"], async () => {
    const rawUrl = String(formData.get("webhook_url") ?? "").trim();
    const secret = String(formData.get("webhook_secret_header") ?? "").trim();
    if (!rawUrl || !isSafePublicWebhookUrl(rawUrl)) {
      return { ok: false, message: "Enter a valid public https:// webhook URL first." };
    }

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 5000);
    try {
      const headers: Record<string, string> = {
        "Content-Type": "application/json",
        "User-Agent": "WireCut-OS-Webhook/1.0",
      };
      if (secret) headers["X-WireCut-Secret"] = secret;

      const res = await fetch(rawUrl, {
        method: "POST",
        headers,
        signal: controller.signal,
        body: JSON.stringify({
          event: "wirecut.test",
          timestamp: new Date().toISOString(),
          message: "Test notification from WireCut OS Platform Settings",
        }),
      });
      clearTimeout(timeout);
      if (!res.ok) {
        return { ok: false, message: `Webhook responded with HTTP ${res.status}.` };
      }
      return { ok: true, message: `Test webhook delivered (HTTP ${res.status}).` };
    } catch (err) {
      clearTimeout(timeout);
      return {
        ok: false,
        message: err instanceof Error ? `Webhook failed: ${err.message}` : "Webhook request failed.",
      };
    }
  });
}

// -----------------------------------------------------------------------------
// 9. Multi-Wire Saw Fleet Registry CRUD (`public.machines`)
// -----------------------------------------------------------------------------
const machineSchema = z.object({
  code: z
    .string()
    .trim()
    .min(2, "Machine code is required (e.g. MWS-02)")
    .max(32)
    .transform((v) => v.toUpperCase()),
  name: z.string().trim().min(2, "Machine name is required").max(120),
  model: z.string().trim().max(120).optional(),
  manufacturer: z.string().trim().max(120).optional(),
  wire_count: z.coerce.number().int().min(1).max(200).optional(),
  max_block_l_mm: z.coerce.number().positive().max(10000).optional(),
  max_block_w_mm: z.coerce.number().positive().max(10000).optional(),
  max_block_h_mm: z.coerce.number().positive().max(10000).optional(),
  power_rating_kw: z.coerce.number().positive().max(5000).optional(),
  groove_sets_count: z.coerce.number().int().min(1).max(24).default(6),
  status: z.enum(["active", "maintenance", "retired"]).default("active"),
  is_default: z.boolean().default(false),
  notes: z.string().trim().max(300).optional(),
  machine_type: z.enum(MACHINE_TYPES).default("multi_wire"),
  stage_type: z.enum(STAGE_TYPES).default("sawing"),
  input_mode: z.enum(INPUT_MODES).default("plc_csv"),
  depreciation_per_h: z.coerce.number().min(0).max(100000).nullable().optional(),
  labour_rate_per_h: z.coerce.number().min(0).max(100000).nullable().optional(),
});

const emptyToUndef = (v: FormDataEntryValue | null) => {
  const s = String(v ?? "").trim();
  return s === "" ? undefined : s;
};

export async function upsertMachineAction(
  _prev: ActionResult | null,
  formData: FormData
): Promise<ActionResult> {
  return safeAction(["admin", "supervisor"], async (_userId, profile) => {
    const parsed = machineSchema.safeParse({
      code: formData.get("code"),
      name: formData.get("name"),
      model: emptyToUndef(formData.get("model")),
      manufacturer: emptyToUndef(formData.get("manufacturer")),
      wire_count: emptyToUndef(formData.get("wire_count")),
      max_block_l_mm: emptyToUndef(formData.get("max_block_l_mm")),
      max_block_w_mm: emptyToUndef(formData.get("max_block_w_mm")),
      max_block_h_mm: emptyToUndef(formData.get("max_block_h_mm")),
      power_rating_kw: emptyToUndef(formData.get("power_rating_kw")),
      groove_sets_count: formData.get("groove_sets_count") || 6,
      status: formData.get("status") || "active",
      is_default: formData.get("is_default") === "on",
      notes: emptyToUndef(formData.get("notes")),
      machine_type: emptyToUndef(formData.get("machine_type")) ?? "multi_wire",
      stage_type: emptyToUndef(formData.get("stage_type")) ?? "sawing",
      input_mode: emptyToUndef(formData.get("input_mode")) ?? "plc_csv",
      depreciation_per_h: emptyToUndef(formData.get("depreciation_per_h")) ?? null,
      labour_rate_per_h: emptyToUndef(formData.get("labour_rate_per_h")) ?? null,
    });
    if (!parsed.success) return formatZodError(parsed.error);

    const supabase = await createUserServerClient();
    if (profile.tenant_id) {
      const { data: existingMachine } = await supabase
        .from("machines")
        .select("code")
        .eq("code", parsed.data.code)
        .eq("tenant_id", profile.tenant_id)
        .maybeSingle();

      if (!existingMachine) {
        await assertTenantQuota(supabase, profile.tenant_id, "machines");
      }
    }

    if (parsed.data.is_default) {
      await supabase
        .from("machines")
        .update({ is_default: false })
        .neq("code", parsed.data.code);
    }

    const { error } = await supabase.from("machines").upsert(
      {
        ...(profile.tenant_id ? { tenant_id: profile.tenant_id } : {}),
        code: parsed.data.code,
        name: parsed.data.name,
        model: parsed.data.model ?? null,
        manufacturer: parsed.data.manufacturer ?? null,
        wire_count: parsed.data.wire_count ?? null,
        max_block_l_mm: parsed.data.max_block_l_mm ?? null,
        max_block_w_mm: parsed.data.max_block_w_mm ?? null,
        max_block_h_mm: parsed.data.max_block_h_mm ?? null,
        power_rating_kw: parsed.data.power_rating_kw ?? null,
        groove_sets_count: parsed.data.groove_sets_count,
        status: parsed.data.status,
        is_default: parsed.data.is_default,
        notes: parsed.data.notes ?? null,
        machine_type: parsed.data.machine_type,
        stage_type: parsed.data.stage_type,
        input_mode: parsed.data.input_mode,
        depreciation_per_h: parsed.data.depreciation_per_h ?? null,
        labour_rate_per_h: parsed.data.labour_rate_per_h ?? null,
        updated_at: new Date().toISOString(),
      } as unknown as Database["public"]["Tables"]["machines"]["Insert"],
      { onConflict: profile.tenant_id ? "tenant_id,code" : "code" }
    );

    if (error) return { ok: false, message: error.message };
    revalidateAllDashboard();
    return { ok: true, message: `Machine ${parsed.data.code} saved.` };
  });
}

export async function deleteMachineAction(
  _prev: ActionResult | null,
  formData: FormData
): Promise<ActionResult> {
  return safeAction(["admin"], async () => {
    const code = String(formData.get("code") ?? "").trim().toUpperCase();
    if (!code) return { ok: false, message: "Missing machine code." };

    const supabase = await createUserServerClient();
    const { count } = await supabase
      .from("operations")
      .select("id", { count: "exact", head: true })
      .eq("machine_code", code);

    if ((count ?? 0) > 0) {
      return {
        ok: false,
        message: `Cannot delete ${code} because ${count} operation(s) reference it. Set status to "retired" instead.`,
      };
    }

    const { error } = await supabase.from("machines").delete().eq("code", code);
    if (error) return { ok: false, message: error.message };
    revalidateAllDashboard();
    return { ok: true, message: `Machine ${code} removed.` };
  });
}

// -----------------------------------------------------------------------------
// 10. Work Shifts CRUD (`public.work_shifts`)
// -----------------------------------------------------------------------------
const shiftSchema = z.object({
  code: z
    .string()
    .trim()
    .min(1, "Shift code required")
    .max(32)
    .regex(/^[a-z0-9_-]+$/i, "Use letters, numbers, dashes or underscores")
    .transform((v) => v.toLowerCase()),
  name: z.string().trim().min(2, "Shift name required").max(80),
  start_time: z.string().regex(/^\d{2}:\d{2}(:\d{2})?$/, "Invalid start time"),
  end_time: z.string().regex(/^\d{2}:\d{2}(:\d{2})?$/, "Invalid end time"),
  sort_order: z.coerce.number().int().min(1).max(20).default(1),
  is_active: z.boolean().default(true),
});

export async function upsertWorkShiftAction(
  _prev: ActionResult | null,
  formData: FormData
): Promise<ActionResult> {
  return safeAction(["admin", "supervisor"], async () => {
    const parsed = shiftSchema.safeParse({
      code: formData.get("code"),
      name: formData.get("name"),
      start_time: formData.get("start_time"),
      end_time: formData.get("end_time"),
      sort_order: formData.get("sort_order") || 1,
      is_active: formData.get("is_active") === "on",
    });
    if (!parsed.success) return formatZodError(parsed.error);

    const supabase = await createUserServerClient();
    const { error } = await supabase.from("work_shifts").upsert(
      {
        code: parsed.data.code,
        name: parsed.data.name,
        start_time: parsed.data.start_time.length === 5 ? `${parsed.data.start_time}:00` : parsed.data.start_time,
        end_time: parsed.data.end_time.length === 5 ? `${parsed.data.end_time}:00` : parsed.data.end_time,
        sort_order: parsed.data.sort_order,
        is_active: parsed.data.is_active,
        updated_at: new Date().toISOString(),
      },
      { onConflict: "code" }
    );

    if (error) return { ok: false, message: error.message };
    revalidateAllDashboard();
    return { ok: true, message: `Shift "${parsed.data.name}" saved.` };
  });
}

export async function deleteWorkShiftAction(
  _prev: ActionResult | null,
  formData: FormData
): Promise<ActionResult> {
  return safeAction(["admin", "supervisor"], async () => {
    const id = Number(formData.get("id"));
    if (!Number.isFinite(id) || id <= 0) return { ok: false, message: "Invalid shift ID." };

    const supabase = await createUserServerClient();
    const { error } = await supabase.from("work_shifts").delete().eq("id", id);
    if (error) return { ok: false, message: error.message };
    revalidateAllDashboard();
    return { ok: true, message: "Work shift removed." };
  });
}

// -----------------------------------------------------------------------------
// 11. Plant Holidays CRUD (`public.plant_holidays`)
// -----------------------------------------------------------------------------
const holidaySchema = z
  .object({
    name: z.string().trim().min(2, "Holiday name required").max(120),
    start_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Start date required"),
    end_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "End date required"),
    machine_code: z.string().trim().max(32).optional(),
    notes: z.string().trim().max(240).optional(),
  })
  .refine((d) => d.end_date >= d.start_date, {
    message: "End date must be on or after start date",
    path: ["end_date"],
  });

export async function createPlantHolidayAction(
  _prev: ActionResult | null,
  formData: FormData
): Promise<ActionResult> {
  return safeAction(["admin", "supervisor"], async () => {
    const parsed = holidaySchema.safeParse({
      name: formData.get("name"),
      start_date: formData.get("start_date"),
      end_date: formData.get("end_date") || formData.get("start_date"),
      machine_code: emptyToUndef(formData.get("machine_code")),
      notes: emptyToUndef(formData.get("notes")),
    });
    if (!parsed.success) return formatZodError(parsed.error);

    const supabase = await createUserServerClient();
    const { error } = await supabase.from("plant_holidays").insert({
      name: parsed.data.name,
      start_date: parsed.data.start_date,
      end_date: parsed.data.end_date,
      machine_code: parsed.data.machine_code ?? null,
      notes: parsed.data.notes ?? null,
      is_active: true,
    });

    if (error) return { ok: false, message: error.message };
    revalidateAllDashboard();
    return { ok: true, message: `Holiday "${parsed.data.name}" added.` };
  });
}

export async function deletePlantHolidayAction(
  _prev: ActionResult | null,
  formData: FormData
): Promise<ActionResult> {
  return safeAction(["admin", "supervisor"], async () => {
    const id = Number(formData.get("id"));
    if (!Number.isFinite(id) || id <= 0) return { ok: false, message: "Invalid holiday ID." };

    const supabase = await createUserServerClient();
    const { error } = await supabase.from("plant_holidays").delete().eq("id", id);
    if (error) return { ok: false, message: error.message };
    revalidateAllDashboard();
    return { ok: true, message: "Holiday removed from plant calendar." };
  });
}

// -----------------------------------------------------------------------------
// 12. Roller Grooves Update (`public.roller_grooves`)
// -----------------------------------------------------------------------------
const updateGrooveSchema = z.object({
  grooveSet: z.coerce.number().int().min(1).max(24),
  status: z.enum(["active", "worn", "re-grooving"]),
  maxUses: z.coerce.number().int().min(1).max(500),
  notes: z.string().trim().max(200).optional(),
});

export async function updateRollerGrooveAction(
  _prev: ActionResult | null,
  formData: FormData
): Promise<ActionResult> {
  return safeAction(["admin", "supervisor"], async () => {
    const parsed = updateGrooveSchema.safeParse({
      grooveSet: formData.get("grooveSet"),
      status: formData.get("status"),
      maxUses: formData.get("maxUses"),
      notes: formData.get("notes") || undefined,
    });
    if (!parsed.success) return formatZodError(parsed.error);

    const supabase = await createUserServerClient();
    const { error } = await supabase
      .from("roller_grooves")
      .update({
        status: parsed.data.status,
        max_uses: parsed.data.maxUses,
        notes: parsed.data.notes ?? null,
      })
      .eq("groove_set", parsed.data.grooveSet);

    if (error) return { ok: false, message: error.message };
    revalidateAllDashboard();
    return { ok: true, message: `Roller groove set #${parsed.data.grooveSet} updated.` };
  });
}

// -----------------------------------------------------------------------------
// 13. Per-Stone & Global Cost Inputs (`public.cost_inputs`)
// -----------------------------------------------------------------------------
const costOverrideSchema = z.object({
  stone_id: z.coerce.number().int().positive().nullable(),
  wire_price_per_m: z.coerce.number().nonnegative(),
  electricity_price_per_kwh: z.coerce.number().nonnegative(),
  labour_rate_per_h: z.coerce.number().nonnegative(),
  depreciation_per_h: z.coerce.number().nonnegative(),
  selling_price_per_m2: z.coerce.number().nonnegative(),
});

export async function upsertCostInputAction(
  _prev: ActionResult | null,
  formData: FormData
): Promise<ActionResult> {
  return safeAction(["admin", "supervisor", "accountant"], async (userId) => {
    const rawStone = String(formData.get("stone_id") ?? "").trim();
    const parsed = costOverrideSchema.safeParse({
      stone_id: rawStone ? Number(rawStone) : null,
      wire_price_per_m: formData.get("wire_price_per_m"),
      electricity_price_per_kwh: formData.get("electricity_price_per_kwh"),
      labour_rate_per_h: formData.get("labour_rate_per_h"),
      depreciation_per_h: formData.get("depreciation_per_h"),
      selling_price_per_m2: formData.get("selling_price_per_m2"),
    });
    if (!parsed.success) return formatZodError(parsed.error);

    const supabase = await createUserServerClient();
    let existingQuery = supabase.from("cost_inputs").select("id");
    existingQuery =
      parsed.data.stone_id === null
        ? existingQuery.is("stone_id", null)
        : existingQuery.eq("stone_id", parsed.data.stone_id);

    const { data: existing } = await existingQuery.maybeSingle();

    const payload = {
      stone_id: parsed.data.stone_id,
      wire_price_per_m: parsed.data.wire_price_per_m,
      electricity_price_per_kwh: parsed.data.electricity_price_per_kwh,
      labour_rate_per_h: parsed.data.labour_rate_per_h,
      depreciation_per_h: parsed.data.depreciation_per_h,
      selling_price_per_m2: parsed.data.selling_price_per_m2,
      updated_by: userId,
      updated_at: new Date().toISOString(),
    };

    const { error } = existing?.id
      ? await supabase.from("cost_inputs").update(payload).eq("id", existing.id)
      : await supabase.from("cost_inputs").insert(payload);

    if (error) return { ok: false, message: error.message };
    revalidateAllDashboard();
    return {
      ok: true,
      message:
        parsed.data.stone_id === null
          ? "Global costing rates saved."
          : "Per-stone costing override saved.",
    };
  });
}

export async function deleteStoneCostInputAction(
  _prev: ActionResult | null,
  formData: FormData
): Promise<ActionResult> {
  return safeAction(["admin", "supervisor", "accountant"], async () => {
    const id = Number(formData.get("id"));
    if (!Number.isFinite(id) || id <= 0) return { ok: false, message: "Invalid cost override ID." };

    const supabase = await createUserServerClient();
    const { error } = await supabase
      .from("cost_inputs")
      .delete()
      .eq("id", id)
      .not("stone_id", "is", null);

    if (error) return { ok: false, message: error.message };
    revalidateAllDashboard();
    return { ok: true, message: "Per-stone cost override removed (reverted to global defaults)." };
  });
}

// -----------------------------------------------------------------------------
// 14. Machine Alert Rules CRUD (`public.machine_alert_rules`)
// -----------------------------------------------------------------------------
const alertRuleSchema = z.object({
  id: z.coerce.number().int().positive().optional(),
  metric_key: z.string().trim().min(2).max(80),
  label: z.string().trim().min(2).max(120),
  unit: z.string().trim().max(24).default(""),
  warn_threshold: z.coerce.number().nonnegative(),
  crit_threshold: z.coerce.number().nonnegative(),
  enabled: z.boolean().default(true),
});

export async function upsertAlertRuleFromSettingsAction(
  _prev: ActionResult | null,
  formData: FormData
): Promise<ActionResult> {
  return safeAction(["admin", "supervisor"], async () => {
    const parsed = alertRuleSchema.safeParse({
      id: emptyToUndef(formData.get("id")),
      metric_key: formData.get("metric_key"),
      label: formData.get("label"),
      unit: String(formData.get("unit") ?? "").trim(),
      warn_threshold: formData.get("warn_threshold"),
      crit_threshold: formData.get("crit_threshold"),
      enabled: formData.get("enabled") === "on",
    });
    if (!parsed.success) return formatZodError(parsed.error);

    const supabase = await createUserServerClient();
    const { error } = parsed.data.id
      ? await supabase
          .from("machine_alert_rules")
          .update({
            label: parsed.data.label,
            unit: parsed.data.unit,
            warn_threshold: parsed.data.warn_threshold,
            crit_threshold: parsed.data.crit_threshold,
            enabled: parsed.data.enabled,
            updated_at: new Date().toISOString(),
          })
          .eq("id", parsed.data.id)
      : await supabase.from("machine_alert_rules").insert({
          metric_key: parsed.data.metric_key,
          label: parsed.data.label,
          unit: parsed.data.unit,
          warn_threshold: parsed.data.warn_threshold,
          crit_threshold: parsed.data.crit_threshold,
          enabled: parsed.data.enabled,
        });

    if (error) return { ok: false, message: error.message };
    revalidateAllDashboard();
    return { ok: true, message: `Alert rule "${parsed.data.label}" saved.` };
  });
}

// -----------------------------------------------------------------------------
// 15. Config JSON Import & Section Reset (admin only)
// -----------------------------------------------------------------------------
const configImportSchema = z.object({
  company_name: z.string().trim().min(1).max(120).optional(),
  plant_name: z.string().trim().min(1).max(120).optional(),
  platform_title: z.string().trim().min(1).max(80).optional(),
  platform_subtitle: z.string().trim().max(120).optional(),
  logo_url: z.string().trim().min(1).max(500).optional(),
  slab_factor: z.number().min(0.1).max(200).optional(),
  reversal_overhead_min: z.number().min(0).max(10).optional(),
  telemetry_sampling_sec: z.number().int().min(5).max(600).optional(),
  company_meta: companyMetaSchema.optional(),
  appearance_config: appearanceConfigSchema.optional(),
  localization_config: localizationConfigSchema.optional(),
  kpi_config: kpiConfigSchema.optional(),
  schedule_config: scheduleConfigSchema.optional(),
  erp_config: erpConfigSchema.optional(),
  lookups_config: lookupsConfigSchema.optional(),
  feature_flags: featureFlagsSchema.optional(),
  integrations_config: integrationsConfigSchema.optional(),
});

export async function importPlatformConfigJsonAction(
  _prev: ActionResult | null,
  formData: FormData
): Promise<ActionResult> {
  return safeAction(["admin"], async (userId) => {
    const rawJson = String(formData.get("config_json") ?? "").trim();
    if (!rawJson) return { ok: false, message: "Paste a valid JSON snapshot first." };

    let parsedJson: unknown;
    try {
      parsedJson = JSON.parse(rawJson);
    } catch {
      return { ok: false, message: "Invalid JSON syntax." };
    }

    const parsed = configImportSchema.safeParse(parsedJson);
    if (!parsed.success) return formatZodError(parsed.error);

    const supabase = await createUserServerClient();
    const d = parsed.data;
    const updatePayload: Database["public"]["Tables"]["settings"]["Update"] = {
      updated_by: userId,
      updated_at: new Date().toISOString(),
      ...(d.company_name !== undefined ? { company_name: d.company_name } : {}),
      ...(d.plant_name !== undefined ? { plant_name: d.plant_name } : {}),
      ...(d.platform_title !== undefined ? { platform_title: d.platform_title } : {}),
      ...(d.platform_subtitle !== undefined ? { platform_subtitle: d.platform_subtitle } : {}),
      ...(d.logo_url !== undefined ? { logo_url: d.logo_url } : {}),
      ...(d.slab_factor !== undefined ? { slab_factor: d.slab_factor } : {}),
      ...(d.reversal_overhead_min !== undefined ? { reversal_overhead_min: d.reversal_overhead_min } : {}),
      ...(d.telemetry_sampling_sec !== undefined ? { telemetry_sampling_sec: d.telemetry_sampling_sec } : {}),
      ...(d.company_meta !== undefined ? { company_meta: d.company_meta as unknown as Json } : {}),
      ...(d.appearance_config !== undefined ? { appearance_config: d.appearance_config as unknown as Json } : {}),
      ...(d.localization_config !== undefined ? { localization_config: d.localization_config as unknown as Json } : {}),
      ...(d.kpi_config !== undefined ? { kpi_config: d.kpi_config as unknown as Json } : {}),
      ...(d.schedule_config !== undefined ? { schedule_config: d.schedule_config as unknown as Json } : {}),
      ...(d.erp_config !== undefined ? { erp_config: d.erp_config as unknown as Json } : {}),
      ...(d.lookups_config !== undefined ? { lookups_config: d.lookups_config as unknown as Json } : {}),
      ...(d.feature_flags !== undefined ? { feature_flags: d.feature_flags as unknown as Json } : {}),
      ...(d.integrations_config !== undefined ? { integrations_config: d.integrations_config as unknown as Json } : {}),
    };

    const { error } = await supabase
      .from("settings")
      .update(updatePayload)
      .eq("id", 1);

    if (error) return { ok: false, message: error.message };
    revalidateAllDashboard();
    return { ok: true, message: "Platform configuration snapshot imported and applied." };
  });
}

export async function resetSettingsSectionAction(
  _prev: ActionResult | null,
  formData: FormData
): Promise<ActionResult> {
  return safeAction(["admin"], async (userId) => {
    const section = String(formData.get("section") ?? "");
    const allowed: Record<string, Database["public"]["Tables"]["settings"]["Update"]> = {
      branding: {
        company_name: DEFAULT_PLATFORM_CONFIG.company_name,
        plant_name: DEFAULT_PLATFORM_CONFIG.plant_name,
        platform_title: DEFAULT_PLATFORM_CONFIG.platform_title,
        platform_subtitle: DEFAULT_PLATFORM_CONFIG.platform_subtitle,
        logo_url: DEFAULT_PLATFORM_CONFIG.logo_url,
        favicon_url: null,
        company_meta: DEFAULT_PLATFORM_CONFIG.company_meta as unknown as Json,
      },
      appearance: { appearance_config: DEFAULT_PLATFORM_CONFIG.appearance_config as unknown as Json },
      localization: { localization_config: DEFAULT_PLATFORM_CONFIG.localization_config as unknown as Json },
      kpi: {
        slab_factor: DEFAULT_PLATFORM_CONFIG.slab_factor,
        reversal_overhead_min: DEFAULT_PLATFORM_CONFIG.reversal_overhead_min,
        telemetry_sampling_sec: DEFAULT_PLATFORM_CONFIG.telemetry_sampling_sec,
        kpi_config: DEFAULT_PLATFORM_CONFIG.kpi_config as unknown as Json,
      },
      schedule: { schedule_config: DEFAULT_PLATFORM_CONFIG.schedule_config as unknown as Json },
      erp: { erp_config: DEFAULT_PLATFORM_CONFIG.erp_config as unknown as Json },
      lookups: { lookups_config: DEFAULT_PLATFORM_CONFIG.lookups_config as unknown as Json },
      modules: {
        feature_flags: DEFAULT_PLATFORM_CONFIG.feature_flags as unknown as Json,
        integrations_config: DEFAULT_PLATFORM_CONFIG.integrations_config as unknown as Json,
      },
    };

    const patch = allowed[section];
    if (!patch) return { ok: false, message: "Unknown settings section." };

    const supabase = await createUserServerClient();
    const { error } = await supabase
      .from("settings")
      .update({
        ...patch,
        updated_by: userId,
        updated_at: new Date().toISOString(),
      })
      .eq("id", 1);

    if (error) return { ok: false, message: error.message };
    revalidateAllDashboard();
    return { ok: true, message: `Section "${section}" reset to factory defaults.` };
  });
}
