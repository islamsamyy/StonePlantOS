import { cookies } from "next/headers";
import { getPlatformConfig } from "@/lib/platform-config-server";
import { LOCALE_COOKIE, isLocale, resolveLocale, type Locale } from "./types";

/**
 * Reads the per-user locale cookie on the server, falling back to `fallback` (default "en").
 */
export async function getServerLocale(fallback: Locale = "en"): Promise<Locale> {
  try {
    const cookieStore = await cookies();
    const raw = cookieStore.get(LOCALE_COOKIE)?.value;
    return resolveLocale(raw, fallback);
  } catch {
    return fallback;
  }
}

/**
 * Resolves the active dashboard locale with strict precedence:
 * per-user `wirecut_locale` cookie > plant default `settings.localization_config.locale` > "en".
 */
export async function getDashboardLocale(): Promise<Locale> {
  try {
    const cookieStore = await cookies();
    const raw = cookieStore.get(LOCALE_COOKIE)?.value;
    if (isLocale(raw)) return raw;
  } catch {
    // Fall through to plant config default
  }
  const config = await getPlatformConfig();
  return resolveLocale(undefined, config.localization_config.locale);
}
