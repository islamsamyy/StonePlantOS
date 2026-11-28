"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  useTransition,
  type ReactNode,
} from "react";
import { useRouter } from "next/navigation";
import {
  LOCALE_COOKIE,
  createL,
  createTranslator,
  getDir,
  isLocale,
  type BilingualPicker,
  type Locale,
  type Translator,
} from "@/lib/i18n";

interface LocaleContextValue {
  locale: Locale;
  dir: "ltr" | "rtl";
  isRtl: boolean;
  isPending: boolean;
  setLocale: (next: Locale) => void;
  toggleLocale: () => void;
  syncPlantDefault: (plantLocale: Locale) => void;
  t: Translator;
  l: BilingualPicker;
}

const defaultTranslator = createTranslator("en");
const defaultPicker = createL("en");

const LocaleContext = createContext<LocaleContextValue>({
  locale: "en",
  dir: "ltr",
  isRtl: false,
  isPending: false,
  setLocale: () => {},
  toggleLocale: () => {},
  syncPlantDefault: () => {},
  t: defaultTranslator,
  l: defaultPicker,
});

function readCookieLocale(): Locale | null {
  if (typeof document === "undefined") return null;
  const parts = document.cookie.split(";");
  for (const part of parts) {
    const [rawKey, ...rest] = part.trim().split("=");
    if (rawKey === LOCALE_COOKIE) {
      const val = decodeURIComponent(rest.join("=")).trim();
      if (isLocale(val)) return val;
    }
  }
  return null;
}

function writeCookieLocale(locale: Locale) {
  if (typeof document === "undefined") return;
  document.cookie = `${LOCALE_COOKIE}=${locale}; path=/; max-age=31536000; samesite=lax`;
}

function applyLocaleToDocument(locale: Locale) {
  if (typeof document === "undefined") return;
  const root = document.documentElement;
  root.lang = locale;
  root.dir = getDir(locale);
}

export function LocaleProvider({
  initialLocale = "en",
  children,
}: {
  initialLocale?: Locale;
  children: ReactNode;
}) {
  const router = useRouter();
  const [locale, setLocaleState] = useState<Locale>(initialLocale);
  const [isPending, startTransition] = useTransition();

  useEffect(() => {
    applyLocaleToDocument(locale);
  }, [locale]);

  const setLocale = useCallback(
    (next: Locale) => {
      writeCookieLocale(next);
      applyLocaleToDocument(next);
      setLocaleState(next);
      startTransition(() => {
        router.refresh();
      });
    },
    [router]
  );

  const toggleLocale = useCallback(() => {
    const next: Locale = locale === "ar" ? "en" : "ar";
    setLocale(next);
  }, [locale, setLocale]);

  const syncPlantDefault = useCallback((plantLocale: Locale) => {
    const existingCookie = readCookieLocale();
    if (existingCookie) return;
    applyLocaleToDocument(plantLocale);
    setLocaleState((prev) => (prev === plantLocale ? prev : plantLocale));
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.altKey && e.key.toLowerCase() === "l") {
        e.preventDefault();
        toggleLocale();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [toggleLocale]);

  const t = useMemo(() => createTranslator(locale), [locale]);
  const l = useMemo(() => createL(locale), [locale]);
  const dir = getDir(locale);

  const value = useMemo<LocaleContextValue>(
    () => ({
      locale,
      dir,
      isRtl: locale === "ar",
      isPending,
      setLocale,
      toggleLocale,
      syncPlantDefault,
      t,
      l,
    }),
    [locale, dir, isPending, setLocale, toggleLocale, syncPlantDefault, t, l]
  );

  return (
    <LocaleContext.Provider value={value}>{children}</LocaleContext.Provider>
  );
}

/**
 * Rendered inside DashboardLayout so that when a user has no explicit cookie,
 * the client context mirrors the plant-wide DB locale resolved on the server.
 */
export function DashboardLocaleSync({ locale }: { locale: Locale }) {
  const { syncPlantDefault } = useLocale();
  useEffect(() => {
    syncPlantDefault(locale);
  }, [locale, syncPlantDefault]);
  return null;
}

export function useLocale() {
  return useContext(LocaleContext);
}
