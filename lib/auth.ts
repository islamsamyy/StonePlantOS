import { cache } from "react";
import { cookies, headers } from "next/headers";
import { createUserServerClient } from "@/lib/supabase/server";

export type UserRole = "admin" | "supervisor" | "operator" | "accountant" | "viewer";

export const ACTIVE_TENANT_COOKIE = "active_tenant_id";
export const TENANT_SLUG_HEADER = "x-tenant-slug";

export interface TenantMembership {
  tenantId: string;
  tenantSlug: string;
  tenantName: string;
  role: UserRole;
  plan: string;
}

export interface UserProfile {
  id: string;
  email: string;
  full_name: string | null;
  role: UserRole;
  is_active: boolean;
  tenant_id: string | null;
  tenant_slug: string | null;
  tenant_name: string | null;
  memberships?: TenantMembership[];
}

interface RawMembershipRow {
  tenant_id: string;
  role: string;
  is_active: boolean;
  tenants: {
    id: string;
    slug: string;
    name: string;
    plan: string;
    is_active: boolean;
  } | null;
}

async function readTenantHints(): Promise<{
  cookieTenantId: string | null;
  headerTenantSlug: string | null;
}> {
  let cookieTenantId: string | null = null;
  let headerTenantSlug: string | null = null;

  try {
    const cookieStore = await cookies();
    cookieTenantId = cookieStore.get(ACTIVE_TENANT_COOKIE)?.value ?? null;
  } catch {
    // Outside Next.js request context (e.g. unit tests)
  }

  try {
    const headerStore = await headers();
    headerTenantSlug = headerStore.get(TENANT_SLUG_HEADER) ?? null;
  } catch {
    // Outside Next.js request context (e.g. unit tests)
  }

  return { cookieTenantId, headerTenantSlug };
}

export const getCurrentProfile = cache(async (): Promise<UserProfile | null> => {
  const supabase = await createUserServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return null;
  }

  const { data: profile } = await supabase
    .from("profiles")
    .select("id, email, full_name, role, is_active")
    .eq("id", user.id)
    .single();

  if (!profile) {
    return null;
  }

  const { cookieTenantId, headerTenantSlug } = await readTenantHints();
  const appMetaTenantId =
    typeof user.app_metadata?.tenant_id === "string" ? user.app_metadata.tenant_id : null;

  // Resolve tenant-scoped role via memberships (falls back cleanly in unit tests that mock profiles only)
  const { data: rawMemberships, error: memError } = await supabase
    .from("memberships")
    .select("tenant_id, role, is_active, tenants!inner(id, slug, name, plan, is_active)")
    .eq("user_id", user.id)
    .eq("is_active", true);

  if (!memError && Array.isArray(rawMemberships)) {
    const memberships: TenantMembership[] = (rawMemberships as unknown as RawMembershipRow[])
      .filter((m) => m.is_active && m.tenants && m.tenants.is_active)
      .map((m) => ({
        tenantId: m.tenant_id,
        tenantSlug: m.tenants!.slug,
        tenantName: m.tenants!.name,
        role: (m.role as UserRole) || "viewer",
        plan: m.tenants!.plan,
      }));

    if (memberships.length === 0) {
      return {
        id: profile.id,
        email: profile.email,
        full_name: profile.full_name,
        role: "viewer",
        is_active: false,
        tenant_id: null,
        tenant_slug: null,
        tenant_name: null,
        memberships: [],
      };
    }

    let active: TenantMembership | undefined;

    if (headerTenantSlug) {
      active = memberships.find((m) => m.tenantSlug === headerTenantSlug);
      if (!active) {
        // User is not a member of the requested subdomain/custom-domain tenant
        return null;
      }
    } else if (cookieTenantId) {
      active = memberships.find((m) => m.tenantId === cookieTenantId);
      if (!active) {
        active = memberships.find((m) => m.tenantId === appMetaTenantId) ?? memberships[0];
      }
    } else if (appMetaTenantId) {
      active = memberships.find((m) => m.tenantId === appMetaTenantId) ?? memberships[0];
    } else {
      active = memberships[0];
    }

    return {
      id: profile.id,
      email: profile.email,
      full_name: profile.full_name,
      role: active.role,
      is_active: profile.is_active,
      tenant_id: active.tenantId,
      tenant_slug: active.tenantSlug,
      tenant_name: active.tenantName,
      memberships,
    };
  }

  return {
    id: profile.id,
    email: profile.email,
    full_name: profile.full_name,
    role: (profile.role as UserRole) || "viewer",
    is_active: profile.is_active,
    tenant_id: appMetaTenantId,
    tenant_slug: null,
    tenant_name: null,
  };
});

export class AuthError extends Error {
  status = 401;
  constructor(message = "Authentication required or account deactivated.") {
    super(message);
    this.name = "AuthError";
  }
}

export class ForbiddenError extends Error {
  status = 403;
  constructor(message = "Permission denied.") {
    super(message);
    this.name = "ForbiddenError";
  }
}

export async function requireRole(allowedRoles: UserRole[]): Promise<UserProfile> {
  const profile = await getCurrentProfile();
  if (!profile || !profile.is_active) {
    throw new AuthError("Authentication required or account deactivated.");
  }
  if (!allowedRoles.includes(profile.role)) {
    throw new ForbiddenError(
      `Permission denied: role "${profile.role}" is not in [${allowedRoles.join(", ")}].`
    );
  }
  return profile;
}

export async function requireTenantRole(
  allowedRoles: UserRole[]
): Promise<UserProfile & { tenant_id: string }> {
  const profile = await requireRole(allowedRoles);
  if (!profile.tenant_id) {
    throw new ForbiddenError("No active tenant membership found.");
  }
  return profile as UserProfile & { tenant_id: string };
}
