"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireRole } from "@/lib/auth";
import { createServiceRoleClient } from "@/lib/db";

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
  await requireRole(["admin"]);

  const parsed = updateRoleSchema.safeParse({
    userId: formData.get("userId"),
    role: formData.get("role"),
  });

  if (!parsed.success) {
    throw new Error(parsed.error.issues[0]?.message ?? "Invalid role update input");
  }

  const adminDb = createServiceRoleClient();
  const { error } = await adminDb
    .from("profiles")
    .update({ role: parsed.data.role, updated_at: new Date().toISOString() })
    .eq("id", parsed.data.userId);

  if (error) {
    throw new Error(error.message);
  }

  revalidatePath("/dashboard/users");
}

export async function toggleUserActiveAction(formData: FormData) {
  const actor = await requireRole(["admin"]);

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
    .from("profiles")
    .update({
      is_active: parsed.data.isActive,
      updated_at: new Date().toISOString(),
    })
    .eq("id", parsed.data.userId);

  if (error) {
    throw new Error(error.message);
  }

  const { error: banErr } = await adminDb.auth.admin.updateUserById(
    parsed.data.userId,
    { ban_duration: parsed.data.isActive ? "none" : "876000h" }
  );
  if (banErr) {
    throw new Error(banErr.message);
  }

  revalidatePath("/dashboard/users");
}

export async function createOrInviteUserAction(formData: FormData) {
  await requireRole(["admin"]);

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
  const { data, error } = await adminDb.auth.admin.createUser({
    email: parsed.data.email,
    password: parsed.data.password,
    email_confirm: true,
    user_metadata: {
      full_name: parsed.data.fullName,
    },
    app_metadata: {
      role: parsed.data.role,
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
  }

  revalidatePath("/dashboard/users");
}

