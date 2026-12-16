import { cache } from "react";
import { headers } from "next/headers";
import { getCurrentProfile } from "./auth";
import { createServiceRoleClient } from "./db";
import { createUserServerClient } from "./supabase/server";
import {
  DEFAULT_PLATFORM_CONFIG,
  mergePlatformConfig,
  type MachineRecord,
  type PlantHolidayRecord,
  type PlatformConfig,
  type WorkShiftRecord,
} from "./platform-config";
import {
  INPUT_MODES,
  MACHINE_TYPES,
  STAGE_TYPES,
  type InputMode,
  type MachineType,
  type StageType,
} from "./stoneplant";

function asEnumValue<T extends string>(
  raw: unknown,
  allowed: readonly T[],
  fallback: T
): T {
  return typeof raw === "string" && (allowed as readonly string[]).includes(raw)
    ? (raw as T)
    : fallback;
}

async function resolvePublicTenantIdFromHeaders(): Promise<string | null> {
  try {
    const headerStore = await headers();
    const slug = headerStore.get("x-tenant-slug");
    const customDomain = headerStore.get("x-tenant-host");
    if (!slug && !customDomain) return null;

    const adminDb = createServiceRoleClient();
    const query = adminDb
      .from("tenants")
      .select("id")
      .eq("is_active", true);

    const { data } = slug
      ? await query.eq("slug", slug).maybeSingle()
      : await query.eq("custom_domain", customDomain!).maybeSingle();

    return data?.id ?? null;
  } catch {
    return null;
  }
}

/**
 * Request-cached loader for the active tenant's platform settings row (`public.settings`).
 * Safely degrades to `DEFAULT_PLATFORM_CONFIG` if no tenant row or columns are present.
 */
export const getPlatformConfig = cache(async (): Promise<PlatformConfig> => {
  try {
    const profile = await getCurrentProfile();
    if (profile?.tenant_id) {
      const supabase = await createUserServerClient();
      const { data, error } = await supabase
        .from("settings")
        .select("*")
        .eq("tenant_id", profile.tenant_id)
        .maybeSingle();

      if (!error && data) {
        return mergePlatformConfig(data as unknown as Record<string, unknown>);
      }
    }

    const hostTenantId = await resolvePublicTenantIdFromHeaders();
    if (hostTenantId) {
      const adminDb = createServiceRoleClient();
      const { data, error } = await adminDb
        .from("settings")
        .select(
          "company_name, plant_name, platform_title, platform_subtitle, logo_url, favicon_url, appearance_config, localization_config"
        )
        .eq("tenant_id", hostTenantId)
        .maybeSingle();

      if (!error && data) {
        return mergePlatformConfig(data as unknown as Record<string, unknown>);
      }
    }

    const supabase = await createUserServerClient();
    const { data, error } = await supabase
      .from("settings")
      .select("*")
      .limit(1)
      .maybeSingle();

    if (error || !data) {
      return { ...DEFAULT_PLATFORM_CONFIG };
    }
    return mergePlatformConfig(data as unknown as Record<string, unknown>);
  } catch {
    return { ...DEFAULT_PLATFORM_CONFIG };
  }
});

/**
 * Request-cached loader for `public.machines`, gracefully falling back to distinct
 * `operations.machine_code` values if migration 014 has not been applied yet.
 */
export const getMachinesRegistry = cache(async (): Promise<MachineRecord[]> => {
  try {
    const supabase = await createUserServerClient();
    const { data, error } = await supabase
      .from("machines")
      .select("*")
      .order("is_default", { ascending: false })
      .order("code", { ascending: true });

    if (!error && data && data.length > 0) {
      return data.map((m) => {
        const ext = m as typeof m & Record<string, unknown>;
        return {
          code: m.code,
          name: m.name,
          model: m.model,
          manufacturer: m.manufacturer,
          wire_count: m.wire_count,
          max_block_l_mm: m.max_block_l_mm,
          max_block_w_mm: m.max_block_w_mm,
          max_block_h_mm: m.max_block_h_mm,
          power_rating_kw: m.power_rating_kw,
          groove_sets_count: m.groove_sets_count ?? 6,
          status:
            m.status === "maintenance" || m.status === "retired"
              ? m.status
              : "active",
          is_default: Boolean(m.is_default),
          notes: m.notes,
          wire_guard_config:
            m.wire_guard_config &&
            typeof m.wire_guard_config === "object" &&
            !Array.isArray(m.wire_guard_config)
              ? (m.wire_guard_config as MachineRecord["wire_guard_config"])
              : null,
          machine_type: asEnumValue<MachineType>(
            ext.machine_type,
            MACHINE_TYPES,
            "multi_wire"
          ),
          stage_type: asEnumValue<StageType>(
            ext.stage_type,
            STAGE_TYPES,
            "sawing"
          ),
          input_mode: asEnumValue<InputMode>(
            ext.input_mode,
            INPUT_MODES,
            "plc_csv"
          ),
          depreciation_per_h:
            ext.depreciation_per_h != null &&
            Number.isFinite(Number(ext.depreciation_per_h))
              ? Number(ext.depreciation_per_h)
              : null,
          labour_rate_per_h:
            ext.labour_rate_per_h != null &&
            Number.isFinite(Number(ext.labour_rate_per_h))
              ? Number(ext.labour_rate_per_h)
              : null,
        };
      });
    }

    // Fallback: derive from operations table
    const { data: ops } = await supabase
      .from("operations")
      .select("machine_code")
      .order("id", { ascending: false })
      .limit(500);

    const codes = Array.from(
      new Set((ops ?? []).map((r) => r.machine_code).filter(Boolean))
    );
    if (codes.length === 0) codes.push("MWS-01");

    return codes.map((code, idx) => ({
      code,
      name: idx === 0 ? "Multi-Wire Saw #01" : `Multi-Wire Saw (${code})`,
      model: null,
      manufacturer: null,
      wire_count: null,
      max_block_l_mm: null,
      max_block_w_mm: null,
      max_block_h_mm: null,
      power_rating_kw: null,
      groove_sets_count: 6,
      status: "active",
      is_default: idx === 0,
      notes: null,
      machine_type: "multi_wire",
      stage_type: "sawing",
      input_mode: "plc_csv",
      depreciation_per_h: null,
      labour_rate_per_h: null,
    }));
  } catch {
    return [
      {
        code: "MWS-01",
        name: "Multi-Wire Saw #01",
        model: null,
        manufacturer: null,
        wire_count: null,
        max_block_l_mm: null,
        max_block_w_mm: null,
        max_block_h_mm: null,
        power_rating_kw: null,
        groove_sets_count: 6,
        status: "active",
        is_default: true,
        notes: null,
        machine_type: "multi_wire",
        stage_type: "sawing",
        input_mode: "plc_csv",
        depreciation_per_h: null,
        labour_rate_per_h: null,
      },
    ];
  }
});

export const getWorkShifts = cache(async (): Promise<WorkShiftRecord[]> => {
  try {
    const supabase = await createUserServerClient();
    const { data, error } = await supabase
      .from("work_shifts")
      .select("*")
      .order("sort_order", { ascending: true })
      .order("id", { ascending: true });

    if (error || !data) return [];
    return data.map((s) => ({
      id: s.id,
      code: s.code,
      name: s.name,
      start_time: s.start_time,
      end_time: s.end_time,
      sort_order: s.sort_order,
      is_active: s.is_active,
    }));
  } catch {
    return [];
  }
});

export const getPlantHolidays = cache(async (): Promise<PlantHolidayRecord[]> => {
  try {
    const supabase = await createUserServerClient();
    const { data, error } = await supabase
      .from("plant_holidays")
      .select("*")
      .order("start_date", { ascending: false });

    if (error || !data) return [];
    return data.map((h) => ({
      id: h.id,
      name: h.name,
      start_date: h.start_date,
      end_date: h.end_date,
      machine_code: h.machine_code,
      is_active: h.is_active,
      notes: h.notes,
    }));
  } catch {
    return [];
  }
});
