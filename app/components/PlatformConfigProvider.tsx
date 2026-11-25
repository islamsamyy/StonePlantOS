"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  type ReactNode,
} from "react";
import {
  DEFAULT_PLATFORM_CONFIG,
  buildBrandStyleOverrides,
  formatMoney,
  type MachineRecord,
  type PlatformConfig,
} from "@/lib/platform-config";

interface PlatformConfigContextValue {
  config: PlatformConfig;
  machines: MachineRecord[];
  formatCurrency: (
    value: number | null | undefined,
    options?: { decimals?: number; convertFromUsd?: boolean; suffix?: string }
  ) => string;
}

const PlatformConfigContext = createContext<PlatformConfigContextValue>({
  config: DEFAULT_PLATFORM_CONFIG,
  machines: [],
  formatCurrency: (val, opts) =>
    formatMoney(val, DEFAULT_PLATFORM_CONFIG.localization_config, opts),
});

export function PlatformConfigProvider({
  config,
  machines = [],
  children,
}: {
  config: PlatformConfig;
  machines?: MachineRecord[];
  children: ReactNode;
}) {
  // Apply custom brand CSS variables & locale dir dynamically when settings change
  useEffect(() => {
    if (typeof document === "undefined") return;
    const root = document.documentElement;
    const overrides = buildBrandStyleOverrides(config.appearance_config);
    const managedKeys = [
      "--primary",
      "--secondary",
      "--primary-container",
      "--surface-tint",
      "--tertiary",
    ];
    for (const key of managedKeys) {
      if (overrides[key]) {
        root.style.setProperty(key, overrides[key]);
      } else {
        root.style.removeProperty(key);
      }
    }

    root.setAttribute(
      "data-density",
      config.appearance_config.compact_tables ? "compact" : "comfortable"
    );
    root.lang = config.localization_config.locale;
    root.dir = config.localization_config.locale === "ar" ? "rtl" : "ltr";
  }, [config.appearance_config, config.localization_config.locale]);

  const formatCurrency = useCallback(
    (
      value: number | null | undefined,
      options?: { decimals?: number; convertFromUsd?: boolean; suffix?: string }
    ) => formatMoney(value, config.localization_config, options),
    [config.localization_config]
  );

  return (
    <PlatformConfigContext.Provider
      value={{ config, machines, formatCurrency }}
    >
      {children}
    </PlatformConfigContext.Provider>
  );
}

export function usePlatformConfig() {
  return useContext(PlatformConfigContext);
}
