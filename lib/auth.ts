import { createUserServerClient } from "@/lib/supabase/server";

export type UserRole = "admin" | "supervisor" | "operator" | "accountant" | "viewer";

export interface UserProfile {
  id: string;
  email: string;
  full_name: string | null;
  role: UserRole;
  is_active: boolean;
}

export async function getCurrentProfile(): Promise<UserProfile | null> {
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
    return {
      id: user.id,
      email: user.email ?? "user@wirecut.local",
      full_name: (user.user_metadata?.full_name as string | undefined) ?? null,
      role: "viewer",
      is_active: true,
    };
  }

  return {
    id: profile.id,
    email: profile.email,
    full_name: profile.full_name,
    role: (profile.role as UserRole) || "viewer",
    is_active: profile.is_active,
  };
}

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

