"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { createServiceRoleClient } from "@/lib/db";
import { createUserServerClient } from "@/lib/supabase/server";

const authSchema = z.object({
  email: z.string().email("Please enter a valid email address"),
  password: z.string().min(6, "Password must be at least 6 characters"),
  fullName: z.string().optional(),
});

export async function signInAction(formData: FormData) {
  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  const password = String(formData.get("password") ?? "").trim();
  const nextPath = String(formData.get("next") ?? "/dashboard");

  const parsed = authSchema.safeParse({ email, password });
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Invalid input" };
  }

  const supabase = await createUserServerClient();
  const { data: signInData, error } = await supabase.auth.signInWithPassword({
    email: parsed.data.email,
    password: parsed.data.password,
  });

  if (error) {
    return { error: error.message };
  }

  revalidatePath("/", "layout");

  // If the signed-in user has no factory membership yet, guide them to SaaS onboarding
  if (signInData.user) {
    const adminDb = createServiceRoleClient();
    const { count } = await adminDb
      .from("memberships")
      .select("id", { count: "exact", head: true })
      .eq("user_id", signInData.user.id)
      .eq("is_active", true);

    if ((count ?? 0) === 0) {
      redirect("/onboarding");
    }
  }

  const safeNext =
    nextPath.startsWith("/") && !nextPath.startsWith("//")
      ? nextPath
      : "/dashboard";
  redirect(safeNext);
}

export async function signUpAction(formData: FormData) {
  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  const password = String(formData.get("password") ?? "").trim();
  const fullName = String(formData.get("fullName") ?? "").trim();

  const parsed = authSchema.safeParse({ email, password, fullName });
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Invalid input" };
  }

  const displayName = parsed.data.fullName || parsed.data.email.split("@")[0];
  const adminDb = createServiceRoleClient();

  const { data: created, error: createErr } = await adminDb.auth.admin.createUser({
    email: parsed.data.email,
    password: parsed.data.password,
    email_confirm: true,
    user_metadata: {
      full_name: displayName,
    },
    app_metadata: {
      role: "admin",
    },
  });

  if (createErr) {
    return { error: createErr.message };
  }

  if (created.user) {
    await adminDb.from("profiles").upsert({
      id: created.user.id,
      email: parsed.data.email,
      full_name: displayName,
      role: "admin",
      is_active: true,
    });
  }

  const supabase = await createUserServerClient();
  const { error: signInErr } = await supabase.auth.signInWithPassword({
    email: parsed.data.email,
    password: parsed.data.password,
  });

  if (signInErr) {
    return {
      message: "Account created. Please sign in to set up your factory.",
    };
  }

  revalidatePath("/", "layout");
  redirect("/onboarding");
}

export async function resetPasswordAction(formData: FormData) {
  const email = String(formData.get("email") ?? "").trim();
  if (!z.string().email().safeParse(email).success) {
    return { error: "Please enter a valid email address" };
  }

  const supabase = await createUserServerClient();
  const { error } = await supabase.auth.resetPasswordForEmail(email);

  if (error) {
    return { error: error.message };
  }

  return { message: "Password reset instructions sent to your email." };
}

export async function signOutAction() {
  const supabase = await createUserServerClient();
  await supabase.auth.signOut();
  revalidatePath("/", "layout");
  redirect("/login");
}

