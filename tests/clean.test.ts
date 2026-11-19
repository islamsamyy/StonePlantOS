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
import { isXlsxBuffer, xlsxBufferToCsv } from "../lib/xlsx-reader";
import { deflateRawSync } from "node:zlib";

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
    expect(cleanTime("0.88534722222222217")).toBe("21:14:54");
    expect(cleanTime("0.96944444444444444")).toBe("23:16:00");
    expect(cleanTime("5.787037037037037E-5")).toBe("00:00:05");
    expect(cleanTime("3.3689999999978702E-2")).toBe("00:48:31");
    expect(cleanTime("0")).toBe("00:00:00");
  });

  it("converts .xlsx ZIP buffer with sharedStrings and sparse cell refs into CSV", () => {
    function buildMinimalZip(entries: Array<{ name: string; data: Buffer }>): Buffer {
      const localParts: Buffer[] = [];
      const centralParts: Buffer[] = [];
      let offset = 0;

      for (const entry of entries) {
        const nameBuf = Buffer.from(entry.name, "utf8");
        const compressed = deflateRawSync(entry.data);
        const localHeader = Buffer.alloc(30);
        localHeader.writeUInt32LE(0x04034b50, 0);
        localHeader.writeUInt16LE(20, 4);
        localHeader.writeUInt16LE(0, 6);
        localHeader.writeUInt16LE(8, 8); // deflate
        localHeader.writeUInt32LE(0, 14);
        localHeader.writeUInt32LE(compressed.length, 18);
        localHeader.writeUInt32LE(entry.data.length, 22);
        localHeader.writeUInt16LE(nameBuf.length, 26);
        localHeader.writeUInt16LE(0, 28);

        localParts.push(localHeader, nameBuf, compressed);

        const centralHeader = Buffer.alloc(46);
        centralHeader.writeUInt32LE(0x02014b50, 0);
        centralHeader.writeUInt16LE(20, 4);
        centralHeader.writeUInt16LE(20, 6);
        centralHeader.writeUInt16LE(0, 8);
        centralHeader.writeUInt16LE(8, 10);
        centralHeader.writeUInt32LE(0, 16);
        centralHeader.writeUInt32LE(compressed.length, 20);
        centralHeader.writeUInt32LE(entry.data.length, 24);
        centralHeader.writeUInt16LE(nameBuf.length, 28);
        centralHeader.writeUInt32LE(offset, 42);
        centralParts.push(centralHeader, nameBuf);

        offset += localHeader.length + nameBuf.length + compressed.length;
      }

      const centralDir = Buffer.concat(centralParts);
      const eocd = Buffer.alloc(22);
      eocd.writeUInt32LE(0x06054b50, 0);
      eocd.writeUInt16LE(entries.length, 8);
      eocd.writeUInt16LE(entries.length, 10);
      eocd.writeUInt32LE(centralDir.length, 12);
      eocd.writeUInt32LE(offset, 16);

      return Buffer.concat([...localParts, centralDir, eocd]);
    }

    const sharedStringsXml = `<?xml version="1.0" encoding="UTF-8"?>
<sst xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
  <si><t>Cutting Start Time</t></si>
  <si><t>21:14:54</t></si>
  <si><t>right info</t></si>
</sst>`;
    const sheetXml = `<?xml version="1.0" encoding="UTF-8"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
  <sheetData>
    <row r="1">
      <c r="A1" t="s"><v>0</v></c>
      <c r="B1" t="s"><v>1</v></c>
      <c r="E1" t="s"><v>2</v></c>
    </row>
  </sheetData>
</worksheet>`;

    const zipBuf = buildMinimalZip([
      { name: "xl/sharedStrings.xml", data: Buffer.from(sharedStringsXml, "utf8") },
      { name: "xl/worksheets/sheet1.xml", data: Buffer.from(sheetXml, "utf8") },
    ]);

    expect(isXlsxBuffer(new Uint8Array(zipBuf))).toBe(true);
    expect(isXlsxBuffer(new Uint8Array(Buffer.from("Cutting Start Time,21:14:54")))).toBe(false);
    const csv = xlsxBufferToCsv(new Uint8Array(zipBuf));
    expect(csv.trim()).toBe("Cutting Start Time,21:14:54,,,right info");
  });
});

