export type Locale = "en" | "ar";

export const LOCALE_COOKIE = "wirecut_locale";

export function isLocale(value: unknown): value is Locale {
  return value === "en" || value === "ar";
}

export function resolveLocale(
  cookieValue: unknown,
  plantDefault?: unknown
): Locale {
  if (isLocale(cookieValue)) return cookieValue;
  if (isLocale(plantDefault)) return plantDefault;
  return "en";
}

export function getDir(locale: Locale): "ltr" | "rtl" {
  return locale === "ar" ? "rtl" : "ltr";
}
