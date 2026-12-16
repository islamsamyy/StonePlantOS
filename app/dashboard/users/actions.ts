"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireTenantRole } from "@/lib/auth";
import { createServiceRoleClient } from "@/lib/db";
import { assertTenantQuota } from "../../../lib/quotas";

const updateRoleSchema = z.object({
  userId: z.string().uuid(),
  role: z.enum(["admin", "supervisor", "operator", "accountant", "viewer"]),
});

const toggleActiveSchema = z.object({
  userId: z.string().uuid(),
  isActive: z.boolean(),
});

const inviteUserSchema = z.object({
  email: z.string().email("Invalid email address"),
  fullName: z.string().min(2, "Full name is required"),
  password: z.string().min(6, "Temporary password must be at least 6 characters"),
  role: z.enum(["admin", "supervisor", "operator", "accountant", "viewer"]),
});

export async function updateUserRoleAction(formData: FormData) {
  const actor = await requireTenantRole(["admin"]);

  const parsed = updateRoleSchema.safeParse({
    userId: formData.get("userId"),
    role: formData.get("role"),
  });

  if (!parsed.success) {
    throw new Error(parsed.error.issues[0]?.message ?? "Invalid role update input");
  }

  const adminDb = createServiceRoleClient();
  const { error } = await adminDb
    .from("memberships")
    .update({ role: parsed.data.role, updated_at: new Date().toISOString() })
    .eq("user_id", parsed.data.userId)
    .eq("tenant_id", actor.tenant_id);

  if (error) {
    throw new Error(error.message);
  }

  revalidatePath("/dashboard/users");
}

export async function toggleUserActiveAction(formData: FormData) {
  const actor = await requireTenantRole(["admin"]);

  const parsed = toggleActiveSchema.safeParse({
    userId: formData.get("userId"),
    isActive: formData.get("isActive") === "true",
  });

  if (!parsed.success) {
    throw new Error("Invalid user toggle parameters");
  }

  if (parsed.data.userId === actor.id && !parsed.data.isActive) {
    throw new Error("You cannot deactivate your own admin account.");
  }

  const adminDb = createServiceRoleClient();
  const { error } = await adminDb
    .from("memberships")
    .update({
      is_active: parsed.data.isActive,
      updated_at: new Date().toISOString(),
    })
    .eq("user_id", parsed.data.userId)
    .eq("tenant_id", actor.tenant_id);

  if (error) {
    throw new Error(error.message);
  }

  revalidatePath("/dashboard/users");
}

export async function createOrInviteUserAction(formData: FormData) {
  const actor = await requireTenantRole(["admin"]);

  const parsed = inviteUserSchema.safeParse({
    email: String(formData.get("email") ?? "").trim(),
    fullName: String(formData.get("fullName") ?? "").trim(),
    password: String(formData.get("password") ?? ""),
    role: String(formData.get("role") ?? "viewer"),
  });

  if (!parsed.success) {
    throw new Error(parsed.error.issues[0]?.message ?? "Invalid user creation input");
  }

  const adminDb = createServiceRoleClient();
  await assertTenantQuota(adminDb, actor.tenant_id, "users");

  const { data, error } = await adminDb.auth.admin.createUser({
    email: parsed.data.email,
    password: parsed.data.password,
    email_confirm: true,
    user_metadata: {
      full_name: parsed.data.fullName,
    },
    app_metadata: {
      role: parsed.data.role,
      tenant_id: actor.tenant_id,
    },
  });

  if (error) {
    throw new Error(error.message);
  }

  if (data.user) {
    await adminDb.from("profiles").upsert({
      id: data.user.id,
      email: parsed.data.email,
      full_name: parsed.data.fullName,
      role: parsed.data.role,
      is_active: true,
    });

    await adminDb.from("memberships").upsert(
      {
        user_id: data.user.id,
        tenant_id: actor.tenant_id,
        role: parsed.data.role,
        is_active: true,
      },
      { onConflict: "user_id,tenant_id" }
    );
  }

  revalidatePath("/dashboard/users");
}

