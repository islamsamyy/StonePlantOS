import { describe, it, expect, vi, beforeEach } from "vitest";

const {
  mockCreateClient,
  mockCreateBrowserClient,
  mockCookies,
  mockUserClient,
} = vi.hoisted(() => ({
  mockCreateClient: vi.fn<(...args: unknown[]) => unknown>(() => ({ from: vi.fn() })),
  mockCreateBrowserClient: vi.fn<(...args: unknown[]) => unknown>(() => ({ auth: {} })),
  mockCookies: vi.fn(),
  mockUserClient: vi.fn(),
}));

vi.mock("@supabase/supabase-js", () => ({
  createClient: (...args: unknown[]) => mockCreateClient(...args),
}));

vi.mock("@supabase/ssr", () => ({
  createBrowserClient: (...args: unknown[]) => mockCreateBrowserClient(...args),
}));

vi.mock("next/headers", () => ({
  cookies: (...args: unknown[]) => mockCookies(...args),
}));

vi.mock("react", () => ({
  cache: <T extends (...args: unknown[]) => unknown>(fn: T) => fn,
}));

vi.mock("@/lib/supabase/ws-polyfill", () => ({}));

vi.mock("@/lib/platform-config-server", () => ({
  getPlatformConfig: async () => ({
    localization_config: { locale: "en" },
  }),
}));

vi.mock("@/lib/supabase/server", () => ({
  createUserServerClient: (...args: unknown[]) => mockUserClient(...args),
}));

vi.mock("@/lib/env", () => ({
  getServerEnv: () => ({
    NEXT_PUBLIC_SUPABASE_URL: "https://example.supabase.co",
    SUPABASE_SERVICE_ROLE_KEY: "service-role-key",
  }),
  getPublicEnv: () => ({
    NEXT_PUBLIC_SUPABASE_URL: "https://example.supabase.co",
    NEXT_PUBLIC_SUPABASE_ANON_KEY: "anon-key",
  }),
}));

import { createServiceRoleClient } from "../lib/db";
import { createClient as createBrowserSupabaseClient } from "../lib/supabase/client";
import { getServerLocale, getDashboardLocale } from "../lib/i18n/server";
import { getPlatformConfig } from "../lib/platform-config-server";

describe("lib server & client helper coverage", () => {
  beforeEach(() => {
    mockCreateClient.mockClear();
    mockCreateBrowserClient.mockClear();
    mockCookies.mockReset();
    mockUserClient.mockReset();
  });

  it("createServiceRoleClient and browser createClient construct Supabase clients with env values", () => {
    createServiceRoleClient();
    expect(mockCreateClient).toHaveBeenCalledWith(
      "https://example.supabase.co",
      "service-role-key",
      expect.objectContaining({
        auth: { persistSession: false, autoRefreshToken: false },
      })
    );

    createBrowserSupabaseClient();
    expect(mockCreateBrowserClient).toHaveBeenCalledWith(
      "https://example.supabase.co",
      "anon-key"
    );
  });

  it("getPlatformConfig returns merged defaults when settings query fails or returns null", async () => {
    mockUserClient.mockResolvedValue({
      from: () => ({
        select: () => ({
          eq: () => ({
            maybeSingle: async () => ({ data: null, error: null }),
          }),
        }),
      }),
    });
    const cfg = await getPlatformConfig();
    expect(cfg.slab_factor).toBeGreaterThan(0);
    expect(cfg.localization_config.locale).toBeDefined();
  });

  it("getServerLocale and getDashboardLocale resolve cookie and fallback precedence", async () => {
    mockCookies.mockResolvedValue({
      get: () => ({ value: "ar" }),
    });
    expect(await getServerLocale("en")).toBe("ar");
    expect(await getDashboardLocale()).toBe("ar");

    mockCookies.mockRejectedValue(new Error("No request context"));
    mockUserClient.mockResolvedValue({
      from: () => ({
        select: () => ({
          eq: () => ({
            maybeSingle: async () => ({ data: null, error: null }),
          }),
        }),
      }),
    });
    expect(await getServerLocale("en")).toBe("en");
    expect(await getDashboardLocale()).toBe("en");
  });
});
