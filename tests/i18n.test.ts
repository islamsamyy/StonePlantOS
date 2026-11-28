import { describe, expect, it } from "vitest";
import {
  LOCALE_COOKIE,
  getDir,
  isLocale,
  resolveLocale,
} from "../lib/i18n/types";
import {
  DICTIONARIES,
  createTranslator,
  translateCondition,
  translateDayOfWeek,
  translateDowntimeCategory,
  translateInventoryCategory,
  translateRole,
  translateStatus,
} from "../lib/i18n";

describe("i18n: locale types and precedence", () => {
  it("validates supported locales strictly", () => {
    expect(LOCALE_COOKIE).toBe("wirecut_locale");
    expect(isLocale("en")).toBe(true);
    expect(isLocale("ar")).toBe(true);
    expect(isLocale("fr")).toBe(false);
    expect(isLocale("")).toBe(false);
    expect(isLocale(null)).toBe(false);
    expect(isLocale(undefined)).toBe(false);
  });

  it("resolves locale with cookie > plantDefault > en precedence", () => {
    expect(resolveLocale("ar", "en")).toBe("ar");
    expect(resolveLocale("en", "ar")).toBe("en");
    expect(resolveLocale(undefined, "ar")).toBe("ar");
    expect(resolveLocale("invalid", "ar")).toBe("ar");
    expect(resolveLocale("", "invalid")).toBe("en");
    expect(resolveLocale(null, null)).toBe("en");
  });

  it("maps locale to HTML dir attribute", () => {
    expect(getDir("en")).toBe("ltr");
    expect(getDir("ar")).toBe("rtl");
  });
});

describe("i18n: dictionary parity and interpolation", () => {
  it("maintains 100% EN <-> AR key parity with non-empty strings", () => {
    const enKeys = Object.keys(DICTIONARIES.en).sort();
    const arKeys = Object.keys(DICTIONARIES.ar).sort();
    expect(arKeys).toEqual(enKeys);
    expect(enKeys.length).toBeGreaterThan(20);

    for (const key of enKeys) {
      const k = key as keyof typeof DICTIONARIES.en;
      expect(DICTIONARIES.en[k].trim().length, `empty en key: ${key}`).toBeGreaterThan(0);
      expect(DICTIONARIES.ar[k].trim().length, `empty ar key: ${key}`).toBeGreaterThan(0);
    }
  });

  it("preserves identical {placeholder} tokens across EN and AR entries", () => {
    const extractVars = (str: string) =>
      Array.from(str.matchAll(/\{([a-zA-Z0-9_]+)\}/g))
        .map((m) => m[1])
        .sort();

    for (const key of Object.keys(DICTIONARIES.en)) {
      const k = key as keyof typeof DICTIONARIES.en;
      expect(
        extractVars(DICTIONARIES.ar[k]),
        `placeholder mismatch for key: ${key}`
      ).toEqual(extractVars(DICTIONARIES.en[k]));
    }
  });

  it("interpolates variables cleanly in both locales", () => {
    const tEn = createTranslator("en");
    const tAr = createTranslator("ar");
    expect(tEn("nav.operationHash", { id: 104 })).toContain("104");
    expect(tAr("nav.operationHash", { id: 104 })).toContain("104");
    expect(tAr("nav.operationHash", { id: 104 })).not.toBe(
      tEn("nav.operationHash", { id: 104 })
    );
  });
});

describe("i18n: domain enum & lookup display helpers", () => {
  it("translates roles, statuses, categories, conditions, and weekdays into Arabic while preserving unknowns", () => {
    expect(translateRole("admin", "ar")).not.toBe("admin");
    expect(translateRole("operator", "ar")).not.toBe("operator");
    expect(translateRole("custom_role", "ar")).toBe("custom_role");

    expect(translateStatus("in_progress", "ar")).not.toBe("in_progress");
    expect(translateStatus("completed", "ar")).not.toBe("completed");
    expect(translateStatus("aborted", "ar")).not.toBe("aborted");
    expect(translateStatus("Fixed", "ar")).not.toBe("Fixed");
    expect(translateStatus("fulfilled", "ar")).not.toBe("fulfilled");
    expect(translateStatus("in_yard", "ar")).not.toBe("in_yard");
    expect(translateStatus("on_saw", "ar")).not.toBe("on_saw");
    expect(translateStatus("in_stock", "ar")).not.toBe("in_stock");
    expect(translateStatus("shipped", "ar")).not.toBe("shipped");
    expect(translateStatus("worn", "ar")).not.toBe("worn");
    expect(translateStatus("re-grooving", "ar")).not.toBe("re-grooving");
    expect(translateStatus("INSPECTION", "ar")).not.toBe("INSPECTION");

    expect(translateDowntimeCategory("Block Loading", "ar")).not.toBe("Block Loading");
    expect(translateDowntimeCategory("Custom Stop", "ar")).toBe("Custom Stop");

    expect(translateInventoryCategory("diamond_wire", "ar")).not.toBe("diamond_wire");
    expect(translateCondition("Good", "ar")).not.toBe("Good");
    expect(translateDayOfWeek(5, "ar")).toBe("الجمعة");
    expect(translateDayOfWeek(5, "en")).toBe("Friday");
  });
});
