import { describe, it, expect } from "vitest";
import {
  normalizeArabicDigits,
  cleanText,
  cleanNumber,
  cleanInteger,
  cleanWireSerial,
  cleanWireState,
  cleanDirection,
  cleanStoneName,
  cleanDate,
  cleanTime,
  addDays,
} from "../lib/clean";

describe("clean.ts — normalization & cleaning rules (AGENTS22.md §4)", () => {
  it("normalizes Arabic-Indic digits and separators", () => {
    expect(normalizeArabicDigits("١٢٣٫٤٥")).toBe("123.45");
    expect(normalizeArabicDigits("١٬٢٥٠")).toBe("1250");
  });

  it("cleans text and converts null markers to null", () => {
    expect(cleanText("  Sunny   Menia  ")).toBe("Sunny Menia");
    expect(cleanText("N/A")).toBeNull();
    expect(cleanText("null")).toBeNull();
    expect(cleanText("-")).toBeNull();
    expect(cleanText("—")).toBeNull();
    expect(cleanText("   ")).toBeNull();
  });

  it("strips unit suffixes and parses decimal commas in cleanNumber", () => {
    expect(cleanNumber("2500mm")).toBe(2500);
    expect(cleanNumber("12647.17m")).toBeCloseTo(12647.17, 2);
    expect(cleanNumber("3.921603m/m2")).toBeCloseTo(3.921603, 5);
    expect(cleanNumber("21h")).toBe(21);
    expect(cleanNumber("272,5")).toBeCloseTo(272.5, 2);
    expect(cleanNumber("١٢٥٫٥ mm")).toBeCloseTo(125.5, 2);
    expect(cleanNumber("N/A")).toBeNull();
  });

  it("cleans integers with rounding", () => {
    expect(cleanInteger("75")).toBe(75);
    expect(cleanInteger("75.2")).toBe(75);
  });

  it("normalizes wire serials to uppercase without spaces", () => {
    expect(cleanWireSerial(" k 3150 ")).toBe("K3150");
    expect(cleanWireSerial("a")).toBeNull();
  });

  it("normalizes wire state and cutting direction", () => {
    expect(cleanWireState("1st use")).toBe("First use");
    expect(cleanWireState("Second Use")).toBe("Second use");
    expect(cleanDirection("from a1 to a2")).toBe("From A1 to A2");
    expect(cleanDirection("A2 -> A1")).toBe("From A2 to A1");
  });

  it("resolves canonical stone aliases per AGENTS22.md §4", () => {
    expect(cleanStoneName("Dyno")).toEqual({
      canonical: "Daino",
      wasUnknown: false,
    });
    expect(cleanStoneName("Volakas")).toEqual({
      canonical: "Volax",
      wasUnknown: false,
    });
    expect(cleanStoneName("Volaks")).toEqual({
      canonical: "Volax",
      wasUnknown: false,
    });
    expect(cleanStoneName("Volks")).toEqual({
      canonical: "Volax",
      wasUnknown: false,
    });
    expect(cleanStoneName("Bottocino")).toEqual({
      canonical: "Botticino",
      wasUnknown: false,
    });
    expect(cleanStoneName("Turkish Piatra Grey")).toEqual({
      canonical: "Turkish Piatra Gray",
      wasUnknown: false,
    });
    expect(cleanStoneName("New Mystery Marble")).toEqual({
      canonical: "New Mystery Marble",
      wasUnknown: true,
    });
    expect(
      cleanStoneName("Custom Quarry X", { "custom quarry x": "Volax" })
    ).toEqual({
      canonical: "Volax",
      wasUnknown: false,
    });
  });

  it("parses dates in DD/MM/YYYY, ISO, and Excel serial numbers", () => {
    expect(cleanDate("14/11/2025")).toBe("2025-11-14");
    expect(cleanDate("2025-07-09")).toBe("2025-07-09");
    expect(cleanDate(45847)).toBe("2025-07-09");
    expect(addDays("2025-07-31", 1)).toBe("2025-08-01");
  });

  it("parses times in 24h, AM/PM, and Excel day fractions", () => {
    expect(cleanTime("13:20:36")).toBe("13:20:36");
    expect(cleanTime("02:15 PM")).toBe("14:15:00");
    expect(cleanTime(0.5)).toBe("12:00:00");
  });
});

