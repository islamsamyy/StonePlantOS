import { describe, expect, it } from "vitest";
import {
  DEFAULT_PLATFORM_CONFIG,
  buildBrandStyleOverrides,
  formatMoney,
  isModuleEnabled,
  mergePlatformConfig,
  type PlantHolidayRecord,
} from "../lib/platform-config";
import { calculateFridayWeekendExcludedHours } from "../lib/kpi";

describe("platform-config: mergePlatformConfig", () => {
  it("returns safe defaults when DB row is null or pre-migration 014", () => {
    const empty = mergePlatformConfig(null);
    expect(empty.company_name).toBe("Maadi Marble");
    expect(empty.slab_factor).toBe(52);
    expect(empty.localization_config.currency_code).toBe("USD");
    expect(empty.feature_flags.modules.costing).toBe(true);

    // Pre-migration 014 row with only 3 legacy columns
    const legacy = mergePlatformConfig({
      id: 1,
      slab_factor: 53,
      reversal_overhead_min: 0.25,
      telemetry_sampling_sec: 30,
    });
    expect(legacy.slab_factor).toBe(53);
    expect(legacy.reversal_overhead_min).toBe(0.25);
    expect(legacy.telemetry_sampling_sec).toBe(30);
    expect(legacy.company_name).toBe("Maadi Marble");
    expect(legacy.lookups_config.downtime_categories.length).toBeGreaterThan(3);
  });

  it("deep-merges partial JSONB sections without losing sibling defaults", () => {
    const merged = mergePlatformConfig({
      company_name: "Al-Maadi Stone Works",
      localization_config: {
        currency_code: "EGP",
        currency_symbol: "EGP",
        currency_position: "suffix",
      },
      feature_flags: {
        modules: {
          energy: false,
        },
      },
    });

    expect(merged.company_name).toBe("Al-Maadi Stone Works");
    expect(merged.localization_config.currency_code).toBe("EGP");
    expect(merged.localization_config.currency_position).toBe("suffix");
    expect(merged.localization_config.timezone).toBe("Africa/Cairo");
    expect(merged.feature_flags.modules.energy).toBe(false);
    expect(merged.feature_flags.modules.costing).toBe(true);
    expect(merged.feature_flags.show_advanced_kpis).toBe(true);
  });
});

describe("platform-config: formatMoney", () => {
  it("always renders em-dash for null/undefined/NaN (Hard Rule 1)", () => {
    expect(formatMoney(null)).toBe("—");
    expect(formatMoney(undefined)).toBe("—");
    expect(formatMoney(Number.NaN)).toBe("—");
  });

  it("formats prefix and suffix currencies with custom decimals and FX", () => {
    expect(
      formatMoney(1250.5, {
        currency_symbol: "$",
        currency_position: "prefix",
        number_decimals: 2,
        exchange_rate_usd: 1,
      })
    ).toBe("$1,250.50");

    expect(
      formatMoney(100, {
        currency_symbol: "EGP",
        currency_position: "suffix",
        number_decimals: 2,
        exchange_rate_usd: 50,
      }, { convertFromUsd: true })
    ).toBe("5,000.00 EGP");
  });
});

describe("platform-config: module flags & brand style overrides", () => {
  it("checks both route hrefs and module keys cleanly", () => {
    const flags = {
      ...DEFAULT_PLATFORM_CONFIG.feature_flags,
      modules: {
        ...DEFAULT_PLATFORM_CONFIG.feature_flags.modules,
        orders: false,
      },
    };
    expect(isModuleEnabled("/dashboard/orders", flags)).toBe(false);
    expect(isModuleEnabled("orders", flags)).toBe(false);
    expect(isModuleEnabled("/dashboard/costing", flags)).toBe(true);
    expect(isModuleEnabled("/dashboard/settings", flags)).toBe(true);
  });

  it("emits valid hex CSS variable overrides and ignores empty/invalid values", () => {
    const vars = buildBrandStyleOverrides({
      ...DEFAULT_PLATFORM_CONFIG.appearance_config,
      brand_secondary: "#f59e0b",
      brand_primary: "not-a-color",
      brand_tertiary: "",
    });
    expect(vars["--secondary"]).toBe("#f59e0b");
    expect(vars["--primary-container"]).toBe("#f59e0b");
    expect(vars["--primary"]).toBeUndefined();
    expect(vars["--tertiary"]).toBeUndefined();
  });
});

describe("kpi: configurable off-shift window + plant holidays", () => {
  it("excludes active plant holidays and merges overlaps with weekend window without double-counting", () => {
    const holidays: PlantHolidayRecord[] = [
      {
        id: 1,
        name: "Eid Holiday",
        start_date: "2026-03-20", // Friday
        end_date: "2026-03-21", // Saturday (through 2026-03-22 00:00)
        machine_code: null,
        is_active: true,
        notes: null,
      },
    ];

    // Thu 2026-03-19 20:00 -> Sun 2026-03-22 08:00 (60h total)
    // Holiday covers Fri 00:00 -> Sun 00:00 (48h) which fully subsumes Fri 00:00 -> Sat 08:00 (32h)
    const excluded = calculateFridayWeekendExcludedHours(
      "2026-03-19T20:00:00",
      "2026-03-22T08:00:00",
      DEFAULT_PLATFORM_CONFIG.schedule_config,
      holidays
    );
    expect(excluded).toBeCloseTo(48, 5);
  });

  it("respects custom weekend schedule (e.g., Sunday off-shift)", () => {
    // Sat 2026-03-21 22:00 -> Mon 2026-03-23 06:00
    // Sunday 00:00 + 24h = 24h excluded
    const excluded = calculateFridayWeekendExcludedHours(
      "2026-03-21T22:00:00",
      "2026-03-23T06:00:00",
      {
        weekend_enabled: true,
        weekend_start_dow: 0, // Sunday
        weekend_start_hour: 0,
        weekend_duration_hours: 24,
      }
    );
    expect(excluded).toBeCloseTo(24, 5);
  });
});
