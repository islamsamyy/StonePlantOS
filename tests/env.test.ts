import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { getPublicEnv, getServerEnv } from "../lib/env";

describe("env.ts — Environment Variable Validation", () => {
  const originalEnv = { ...process.env };

  beforeEach(() => {
    process.env.NEXT_PUBLIC_SUPABASE_URL = "https://example.supabase.co";
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = "anon-key-1234567890";
    process.env.SUPABASE_SERVICE_ROLE_KEY = "service-role-key-1234567890";
  });

  afterEach(() => {
    process.env = { ...originalEnv };
  });

  it("validates valid public and server environment variables", () => {
    const pub = getPublicEnv();
    expect(pub.NEXT_PUBLIC_SUPABASE_URL).toBe("https://example.supabase.co");
    const srv = getServerEnv();
    expect(srv.SUPABASE_SERVICE_ROLE_KEY).toBe("service-role-key-1234567890");
  });

  it("throws a clear error when NEXT_PUBLIC_SUPABASE_URL is invalid", () => {
    process.env.NEXT_PUBLIC_SUPABASE_URL = "not-a-url";
    expect(() => getPublicEnv()).toThrow(/Invalid public environment variables/);
  });

  it("throws a clear error when SUPABASE_SERVICE_ROLE_KEY is missing", () => {
    delete process.env.SUPABASE_SERVICE_ROLE_KEY;
    expect(() => getServerEnv()).toThrow(/Invalid server environment variables/);
  });
});
