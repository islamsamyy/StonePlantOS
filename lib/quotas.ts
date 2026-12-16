import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/database.types";

export type QuotaResource = "machines" | "users";

export interface TenantLimits {
  max_machines: number;
  max_users: number;
}

export interface QuotaCheckResult {
  allowed: boolean;
  current: number;
  limit: number;
  plan: string;
  resource: QuotaResource;
}

export const DEFAULT_TENANT_LIMITS: TenantLimits = {
  max_machines: 2,
  max_users: 5,
};

export class QuotaExceededError extends Error {
  status = 402;
  resource: QuotaResource;
  current: number;
  limit: number;
  plan: string;

  constructor(result: QuotaCheckResult) {
    const label = result.resource === "machines" ? "machines" : "active users";
    super(
      `Plan limit reached (${result.plan}): maximum ${result.limit} ${label} allowed (currently ${result.current}). Please upgrade your plan.`
    );
    this.name = "QuotaExceededError";
    this.resource = result.resource;
    this.current = result.current;
    this.limit = result.limit;
    this.plan = result.plan;
  }
}

export function parseTenantLimits(raw: unknown): TenantLimits {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    return { ...DEFAULT_TENANT_LIMITS };
  }
  const obj = raw as Record<string, unknown>;
  const maxMachines =
    typeof obj.max_machines === "number" && Number.isFinite(obj.max_machines) && obj.max_machines > 0
      ? Math.floor(obj.max_machines)
      : DEFAULT_TENANT_LIMITS.max_machines;
  const maxUsers =
    typeof obj.max_users === "number" && Number.isFinite(obj.max_users) && obj.max_users > 0
      ? Math.floor(obj.max_users)
      : DEFAULT_TENANT_LIMITS.max_users;

  return { max_machines: maxMachines, max_users: maxUsers };
}

export async function checkTenantQuota(
  db: SupabaseClient<Database>,
  tenantId: string,
  resource: QuotaResource
): Promise<QuotaCheckResult> {
  const { data: tenant, error: tenantErr } = await db
    .from("tenants")
    .select("plan, limits")
    .eq("id", tenantId)
    .maybeSingle();

  if (tenantErr || !tenant) {
    throw new Error(tenantErr?.message ?? "Tenant not found.");
  }

  const limits = parseTenantLimits(tenant.limits);
  const limit = resource === "machines" ? limits.max_machines : limits.max_users;

  let current = 0;
  if (resource === "machines") {
    const { count, error } = await db
      .from("machines")
      .select("code", { count: "exact", head: true })
      .eq("tenant_id", tenantId);
    if (error) throw new Error(error.message);
    current = count ?? 0;
  } else {
    const { count, error } = await db
      .from("memberships")
      .select("id", { count: "exact", head: true })
      .eq("tenant_id", tenantId)
      .eq("is_active", true);
    if (error) throw new Error(error.message);
    current = count ?? 0;
  }

  return {
    allowed: current < limit,
    current,
    limit,
    plan: tenant.plan,
    resource,
  };
}

export async function assertTenantQuota(
  db: SupabaseClient<Database>,
  tenantId: string,
  resource: QuotaResource
): Promise<QuotaCheckResult> {
  const result = await checkTenantQuota(db, tenantId, resource);
  if (!result.allowed) {
    throw new QuotaExceededError(result);
  }
  return result;
}
