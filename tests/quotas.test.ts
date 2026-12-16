import { describe, it, expect } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/database.types";
import {
  assertTenantQuota,
  checkTenantQuota,
  parseTenantLimits,
  QuotaExceededError,
} from "../lib/quotas";

function createMockDb(opts: {
  plan?: string;
  limits?: unknown;
  machineCount?: number;
  userCount?: number;
}) {
  return {
    from: (table: string) => {
      if (table === "tenants") {
        return {
          select: () => ({
            eq: () => ({
              maybeSingle: async () => ({
                data: {
                  plan: opts.plan ?? "starter",
                  limits: opts.limits ?? { max_machines: 2, max_users: 5 },
                },
                error: null,
              }),
            }),
          }),
        };
      }
      const count = table === "machines" ? (opts.machineCount ?? 0) : (opts.userCount ?? 0);
      const chain: Record<string, unknown> = {
        eq: () => chain,
        then: (resolve: (v: { count: number; error: null }) => void) =>
          resolve({ count, error: null }),
      };
      return {
        select: () => chain,
      };
    },
  } as unknown as SupabaseClient<Database>;
}

describe("Tenant Quotas (lib/quotas)", () => {
  it("parseTenantLimits falls back to defaults for invalid input", () => {
    expect(parseTenantLimits(null)).toEqual({ max_machines: 2, max_users: 5 });
    expect(parseTenantLimits({ max_machines: -1, max_users: "bad" })).toEqual({
      max_machines: 2,
      max_users: 5,
    });
    expect(parseTenantLimits({ max_machines: 10, max_users: 25 })).toEqual({
      max_machines: 10,
      max_users: 25,
    });
  });

  it("allows adding machines/users when below plan limit", async () => {
    const db = createMockDb({
      plan: "starter",
      limits: { max_machines: 2, max_users: 5 },
      machineCount: 1,
      userCount: 4,
    });

    const m = await checkTenantQuota(db, "t1", "machines");
    expect(m).toEqual({
      allowed: true,
      current: 1,
      limit: 2,
      plan: "starter",
      resource: "machines",
    });

    await expect(assertTenantQuota(db, "t1", "users")).resolves.toMatchObject({
      allowed: true,
      current: 4,
      limit: 5,
    });
  });

  it("throws QuotaExceededError when machine or user limit is reached", async () => {
    const db = createMockDb({
      plan: "starter",
      limits: { max_machines: 2, max_users: 5 },
      machineCount: 2,
      userCount: 5,
    });

    await expect(assertTenantQuota(db, "t1", "machines")).rejects.toBeInstanceOf(
      QuotaExceededError
    );
    await expect(assertTenantQuota(db, "t1", "users")).rejects.toThrow(
      /Plan limit reached \(starter\): maximum 5 active users allowed/
    );
  });
});
