/**
 * Pure normalization & cleaning helpers for WireCut OS CSV Ingestion
 * Source of Truth: AGENTS22.md §4
 *
 * Rules:
 * - Trim + collapse spaces
 * - Arabic-Indic digits (٠-٩) and separators (٫ ٬) -> Latin
 * - null, N/A, -, empty -> null
 * - Decimal comma 272,5 -> 272.5
 * - Strip unit suffixes (2500mm, 12647.17m, 3.921603m/m2, 21h)
 * - Dates: day/month/year, ISO, Excel serials
 * - Times: HH:MM[:SS], AM/PM, Excel fractions
 * - Wire serial -> UPPERCASE without spaces
 * - Direction -> "From A1 to A2" | "From A2 to A1"
 * - Wire state -> "First use" | "Second use"
 * - Stone names resolved through canonical alias map
 */

const ARABIC_INDIC_MAP: Record<string, string> = {
  "٠": "0",
  "١": "1",
  "٢": "2",
  "٣": "3",
  "٤": "4",
  "٥": "5",
  "٦": "6",
  "٧": "7",
  "٨": "8",
  "٩": "9",
  "٫": ".",
  "٬": "",
};

export function normalizeArabicDigits(input: string): string {
  return input.replace(/[٠-٩٫٬]/g, (ch) => ARABIC_INDIC_MAP[ch] ?? ch);
}

export function cleanText(raw: unknown): string | null {
  if (raw === null || raw === undefined) return null;
  const s = normalizeArabicDigits(String(raw))
    .replace(/\s+/g, " ")
    .trim();
  if (!s) return null;
  const lower = s.toLowerCase();
  if (
    lower === "null" ||
    lower === "n/a" ||
    lower === "na" ||
    lower === "none" ||
    lower === "-" ||
    lower === "--" ||
    lower === "—"
  ) {
    return null;
  }
  return s;
}

/**
 * Strips unit suffixes (`2500mm`, `12647.17m`, `3.921603m/m2`, `21h`, `5s`)
 * and converts decimal comma (`272,5` -> `272.5`) to a finite number or null.
 */
export function cleanNumber(raw: unknown): number | null {
  if (typeof raw === "number") {
    return Number.isFinite(raw) ? raw : null;
  }
  const text = cleanText(raw);
  if (!text) return null;

  // Handle decimal comma when there is no dot (e.g., "272,5" -> "272.5")
  // or thousands comma when both exist ("12,647.17" -> "12647.17")
  let normalized = text;
  if (normalized.includes(",") && normalized.includes(".")) {
    normalized = normalized.replace(/,/g, "");
  } else if (normalized.includes(",")) {
    // Check if comma is decimal separator (e.g. 272,5 or 3,921603)
    const parts = normalized.split(",");
    if (parts.length === 2 && parts[1] && !/^\d{3}(\D|$)/.test(parts[1])) {
      normalized = `${parts[0]}.${parts[1]}`;
    } else {
      normalized = normalized.replace(",", ".");
    }
  }

  // Extract leading signed numeric value (stripping units like mm, m/m2, m/s, h, m, s)
  const match = normalized.match(/^[-+]?\d+(?:\.\d+)?(?:e[-+]?\d+)?/i);
  if (!match) return null;

  const val = Number(match[0]);
  return Number.isFinite(val) ? val : null;
}

export function cleanInteger(raw: unknown): number | null {
  const num = cleanNumber(raw);
  if (num === null) return null;
  return Math.round(num);
}

/**
 * Normalizes wire serials: UPPERCASE without spaces or dashes
 */
export function cleanWireSerial(raw: unknown): string | null {
  const text = cleanText(raw);
  if (!text) return null;
  const cleaned = text.replace(/\s+/g, "").toUpperCase();
  return cleaned.length >= 2 ? cleaned : null;
}

/**
 * Normalizes operator names to canonical Title Case (e.g. "WANG" / "wang" -> "Wang")
 * so operator KPIs do not split the same operator across case variants.
 */
export function cleanOperatorName(raw: unknown): string | null {
  const text = cleanText(raw);
  if (!text) return null;
  return text
    .split(" ")
    .map((w) => (w ? w[0].toUpperCase() + w.slice(1).toLowerCase() : ""))
    .join(" ");
}

/**
 * Normalizes wire state -> "First use" | "Second use" | null
 */
export function cleanWireState(raw: unknown): "First use" | "Second use" | null {
  const text = cleanText(raw);
  if (!text) return null;
  const lower = text.toLowerCase();
  if (lower.includes("first") || lower.includes("1st") || lower === "1" || lower.includes("new")) {
    return "First use";
  }
  if (lower.includes("second") || lower.includes("2nd") || lower === "2" || lower.includes("used")) {
    return "Second use";
  }
  return null;
}

/**
 * Normalizes cutting direction -> "From A1 to A2" | "From A2 to A1" | null
 */
export function cleanDirection(
  raw: unknown
): "From A1 to A2" | "From A2 to A1" | null {
  const text = cleanText(raw);
  if (!text) return null;
  const upper = text.toUpperCase().replace(/\s+/g, " ");
  if (upper.includes("A1") && upper.includes("A2")) {
    const idx1 = upper.indexOf("A1");
    const idx2 = upper.indexOf("A2");
    return idx1 < idx2 ? "From A1 to A2" : "From A2 to A1";
  }
  if (upper === "A1" || upper.startsWith("FROM A1")) return "From A1 to A2";
  if (upper === "A2" || upper.startsWith("FROM A2")) return "From A2 to A1";
  return null;
}

/**
 * Canonical stone alias resolution (AGENTS22.md §4):
 * Dyno=Daino; Volakas/Volaks/Volks=Volax; Bottocino=Botticino; Turkish Piatra Grey=Turkish Piatra Gray
 */
const STONE_ALIAS_LOOKUP: Record<string, string> = {
  "beige powder": "Beige Powder",
  biancko: "Biancko",
  "black spanish": "Black Spanish",
  bottocino: "Botticino",
  botticino: "Botticino",
  calimera: "Calimera",
  "crema marfil": "Crema Marfil",
  dyno: "Daino",
  daino: "Daino",
  "daino reale": "Daino",
  "italian carrara": "Italian Carrara",
  carrara: "Italian Carrara",
  "spanish emprador": "Spanish Emprador",
  "emperador dark": "Spanish Emprador",
  travertine: "Travertine",
  tundra: "Tundra",
  "turkish piatra grey": "Turkish Piatra Gray",
  "turkish piatra gray": "Turkish Piatra Gray",
  "pietra grey": "Turkish Piatra Gray",
  "piatra gray": "Turkish Piatra Gray",
  "piatra grey": "Turkish Piatra Gray",
  volakas: "Volax",
  volaks: "Volax",
  volks: "Volax",
  volax: "Volax",
  "iranian piatra": "Iranian Piatra",
  "berscia aurora": "Berscia Aurora",
  "brescia aurora": "Berscia Aurora",
  brescia: "Berscia Aurora",
  liliac: "Liliac",
  lilac: "Liliac",
  "sunny menia": "Sunny Menia",
  sunny: "Sunny Menia",
  silvia: "Silvia",
  galala: "Galala",
  "sinai pearl": "Sinai Pearl",
};

export function cleanStoneName(
  raw: unknown,
  extraAliases?: Record<string, string>
): {
  canonical: string | null;
  wasUnknown: boolean;
} {
  const text = cleanText(raw);
  if (!text) return { canonical: null, wasUnknown: false };
  const key = text.toLowerCase();
  const mapped = extraAliases?.[key] ?? STONE_ALIAS_LOOKUP[key];
  if (mapped) {
    return { canonical: mapped, wasUnknown: false };
  }
  // Title-case unknown stone name
  const titled = text
    .split(" ")
    .map((w) => (w ? w[0].toUpperCase() + w.slice(1).toLowerCase() : ""))
    .join(" ");
  return { canonical: titled, wasUnknown: true };
}

/**
 * Parses a date string (day/month/year default, ISO YYYY-MM-DD, or Excel serial number)
 * into YYYY-MM-DD string.
 */
export function cleanDate(raw: unknown): string | null {
  if (raw === null || raw === undefined) return null;

  if (typeof raw === "number" && raw > 20000 && raw < 80000) {
    // Excel serial date (days since 1899-12-30)
    const utcDays = Math.floor(raw - 25569);
    const d = new Date(utcDays * 86400 * 1000);
    if (!Number.isNaN(d.getTime())) {
      return d.toISOString().slice(0, 10);
    }
  }

  const text = cleanText(raw);
  if (!text) return null;

  // Check if numeric string is an Excel serial
  if (/^\d{5}(?:\.\d+)?$/.test(text)) {
    const serial = Number(text);
    const utcDays = Math.floor(serial - 25569);
    const d = new Date(utcDays * 86400 * 1000);
    if (!Number.isNaN(d.getTime())) {
      return d.toISOString().slice(0, 10);
    }
  }

  // ISO format YYYY-MM-DD or YYYY/MM/DD
  const isoMatch = text.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})/);
  if (isoMatch) {
    const y = Number(isoMatch[1]);
    const m = Number(isoMatch[2]);
    const d = Number(isoMatch[3]);
    if (m >= 1 && m <= 12 && d >= 1 && d <= 31) {
      return `${String(y).padStart(4, "0")}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
    }
  }

  // Day-first format DD/MM/YYYY or DD-MM-YYYY (with fallback if M/D/YYYY when 2nd token > 12)
  const dmyMatch = text.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{2,4})/);
  if (dmyMatch) {
    const p1 = Number(dmyMatch[1]);
    const p2 = Number(dmyMatch[2]);
    let y = Number(dmyMatch[3]);
    if (y < 100) y += 2000;

    let day = p1;
    let month = p2;
    if (p1 <= 12 && p2 > 12) {
      // M/D/YYYY fallback
      month = p1;
      day = p2;
    }
    if (month >= 1 && month <= 12 && day >= 1 && day <= 31) {
      return `${String(y).padStart(4, "0")}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
    }
  }

  return null;
}

/**
 * Parses time string (`HH:MM[:SS]`, AM/PM, or Excel fraction `0.556`) into `HH:MM:SS`.
 */
export function cleanTime(raw: unknown): string | null {
  if (raw === null || raw === undefined) return null;

  if (typeof raw === "number" && raw >= 0 && raw < 1) {
    const totalSec = Math.round(raw * 86400);
    const hh = Math.floor(totalSec / 3600) % 24;
    const mm = Math.floor((totalSec % 3600) / 60);
    const ss = totalSec % 60;
    return `${String(hh).padStart(2, "0")}:${String(mm).padStart(2, "0")}:${String(ss).padStart(2, "0")}`;
  }

  const text = cleanText(raw);
  if (!text) return null;

  // Excel fraction as string "0", "0.556", or scientific notation "5.787037037037037E-5"
  if (/^(?:0|0?\.\d+|\d+(?:\.\d+)?e-\d+)$/i.test(text)) {
    const frac = Number(text);
    if (Number.isFinite(frac) && frac >= 0 && frac < 1) {
      const totalSec = Math.round(frac * 86400);
      const hh = Math.floor(totalSec / 3600) % 24;
      const mm = Math.floor((totalSec % 3600) / 60);
      const ss = totalSec % 60;
      return `${String(hh).padStart(2, "0")}:${String(mm).padStart(2, "0")}:${String(ss).padStart(2, "0")}`;
    }
  }

  const timeMatch = text.match(
    /(\d{1,2}):(\d{1,2})(?::(\d{1,2}))?\s*(AM|PM|am|pm|ص|م)?/
  );
  if (!timeMatch) return null;

  let hh = Number(timeMatch[1]);
  const mm = Number(timeMatch[2]);
  const ss = timeMatch[3] ? Number(timeMatch[3]) : 0;
  const mer = timeMatch[4]?.toUpperCase();

  if (mer === "PM" || mer === "م") {
    if (hh < 12) hh += 12;
  } else if (mer === "AM" || mer === "ص") {
    if (hh === 12) hh = 0;
  }

  if (hh < 0 || hh > 23 || mm < 0 || mm > 59 || ss < 0 || ss > 59) {
    return null;
  }

  return `${String(hh).padStart(2, "0")}:${String(mm).padStart(2, "0")}:${String(ss).padStart(2, "0")}`;
}

/**
 * Adds `days` to a `YYYY-MM-DD` date string.
 */
export function addDays(dateStr: string, days: number): string {
  const [y, m, d] = dateStr.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + days));
  return dt.toISOString().slice(0, 10);
}
