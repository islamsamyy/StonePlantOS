"use server";

import { cookies } from "next/headers";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { ACTIVE_TENANT_COOKIE } from "@/lib/auth";
import { createServiceRoleClient } from "@/lib/db";
import { createUserServerClient } from "@/lib/supabase/server";
import { assertTenantQuota } from "../../lib/quotas";

const factorySchema = z.object({
  companyName: z.string().min(2, "Company name must be at least 2 characters").max(100),
  plantName: z.string().min(2, "Plant name must be at least 2 characters").max(100),
  slug: z
    .string()
    .min(2, "Workspace URL must be at least 2 characters")
    .max(48)
    .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, "Use lowercase letters, numbers, and hyphens only"),
  currency: z.enum(["EGP", "USD", "EUR", "SAR", "AED"]).default("EGP"),
  locale: z.enum(["en", "ar"]).default("en"),
});

const machineSchema = z.object({
  tenantId: z.string().uuid(),
  code: z
    .string()
    .min(2, "Machine code is required")
    .max(32)
    .transform((v) => v.trim().toUpperCase()),
  name: z.string().min(2, "Machine name is required").max(100),
  model: z.string().max(100).optional(),
  wireCount: z.coerce.number().int().positive().max(200).optional(),
  grooveSetsCount: z.coerce.number().int().min(1).max(24).default(6),
  powerRatingKw: z.coerce.number().positive().max(1000).optional(),
});

const inviteSchema = z.object({
  tenantId: z.string().uuid(),
  fullName: z.string().min(2, "Full name is required").max(100),
  email: z.string().email("Invalid email address"),
  password: z.string().min(6, "Temporary password must be at least 6 characters"),
  role: z.enum(["supervisor", "operator", "accountant", "viewer"]).default("supervisor"),
});

const MAX_LOGO_BYTES = 2 * 1024 * 1024; // 2 MB
const ALLOWED_LOGO_TYPES = new Set(["image/png", "image/jpeg", "image/webp", "image/svg+xml"]);

export async function createFactoryAction(formData: FormData) {
  try {
    const supabase = await createUserServerClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return { ok: false as const, error: "Please sign in first." };
    }

    const parsed = factorySchema.safeParse({
      companyName: String(formData.get("companyName") ?? "").trim(),
      plantName: String(formData.get("plantName") ?? "").trim(),
      slug: String(formData.get("slug") ?? "").trim().toLowerCase(),
      currency: String(formData.get("currency") ?? "EGP"),
      locale: String(formData.get("locale") ?? "en"),
    });

    if (!parsed.success) {
      return {
        ok: false as const,
        error: parsed.error.issues[0]?.message ?? "Invalid factory details.",
      };
    }

    const adminDb = createServiceRoleClient();

    // Ensure profile exists
    await adminDb.from("profiles").upsert({
      id: user.id,
      email: user.email ?? "owner@wirecut.local",
      full_name:
        (user.user_metadata?.full_name as string | undefined) ??
        (user.email ? user.email.split("@")[0] : "Factory Owner"),
      role: "admin",
      is_active: true,
    });

    // Create tenant
    const { data: tenant, error: tenantErr } = await adminDb
      .from("tenants")
      .insert({
        slug: parsed.data.slug,
        name: parsed.data.companyName,
        plan: "starter",
        limits: { max_machines: 2, max_users: 5 },
        is_active: true,
      })
      .select("id, slug, name, plan")
      .single();

    if (tenantErr || !tenant) {
      if (tenantErr?.code === "23505") {
        return {
          ok: false as const,
          error: "That workspace URL is already taken. Please choose another slug.",
        };
      }
      return {
        ok: false as const,
        error: tenantErr?.message ?? "Failed to create factory workspace.",
      };
    }

    // Create admin membership
    const { error: memErr } = await adminDb.from("memberships").insert({
      user_id: user.id,
      tenant_id: tenant.id,
      role: "admin",
      is_active: true,
    });

    if (memErr) {
      await adminDb.from("tenants").delete().eq("id", tenant.id);
      return { ok: false as const, error: memErr.message };
    }

    // Optional logo upload to brand-assets bucket
    let logoUrl = "/stoneplant-logo.png";
    const logoFile = formData.get("logo");
    if (logoFile instanceof File && logoFile.size > 0) {
      if (logoFile.size > MAX_LOGO_BYTES) {
        return { ok: false as const, error: "Logo file must be under 2 MB." };
      }
      if (!ALLOWED_LOGO_TYPES.has(logoFile.type)) {
        return {
          ok: false as const,
          error: "Logo must be PNG, JPG, WebP, or SVG.",
        };
      }
      const ext = logoFile.name.split(".").pop()?.toLowerCase() || "png";
      const storagePath = `${tenant.id}/logo-${Date.now()}.${ext}`;
      const bytes = new Uint8Array(await logoFile.arrayBuffer());
      const { error: uploadErr } = await adminDb.storage
        .from("brand-assets")
        .upload(storagePath, bytes, {
          contentType: logoFile.type,
          upsert: true,
        });

      if (!uploadErr) {
        const { data: pub } = adminDb.storage
          .from("brand-assets")
          .getPublicUrl(storagePath);
        if (pub?.publicUrl) {
          logoUrl = pub.publicUrl;
        }
      }
    }

    // Create tenant settings row
    const { error: settingsErr } = await adminDb.from("settings").insert({
      tenant_id: tenant.id,
      company_name: parsed.data.companyName,
      plant_name: parsed.data.plantName,
      logo_url: logoUrl,
      localization_config: {
        currency: parsed.data.currency,
        default_locale: parsed.data.locale,
      },
      updated_by: user.id,
    });

    if (settingsErr) {
      await adminDb.from("tenants").delete().eq("id", tenant.id);
      return { ok: false as const, error: settingsErr.message };
    }

    // Bind tenant_id to user's app_metadata so Postgres RLS immediately recognizes it
    await adminDb.auth.admin.updateUserById(user.id, {
      app_metadata: {
        ...(user.app_metadata ?? {}),
        role: "admin",
        tenant_id: tenant.id,
      },
    });

    // Refresh session so JWT carries the new tenant_id claim
    await supabase.auth.refreshSession();

    const cookieStore = await cookies();
    cookieStore.set(ACTIVE_TENANT_COOKIE, tenant.id, {
      httpOnly: true,
      sameSite: "lax",
      path: "/",
      maxAge: 60 * 60 * 24 * 30,
    });

    revalidatePath("/", "layout");

    return {
      ok: true as const,
      tenant: {
        id: tenant.id,
        slug: tenant.slug,
        name: tenant.name,
        plantName: parsed.data.plantName,
        logoUrl,
        plan: tenant.plan,
      },
    };
  } catch (err) {
    return {
      ok: false as const,
      error: err instanceof Error ? err.message : "Failed to create factory.",
    };
  }
}

export async function addOnboardingMachineAction(formData: FormData) {
  try {
    const supabase = await createUserServerClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) {
      return { ok: false as const, error: "Authentication required." };
    }

    const parsed = machineSchema.safeParse({
      tenantId: String(formData.get("tenantId") ?? ""),
      code: String(formData.get("code") ?? ""),
      name: String(formData.get("name") ?? "").trim(),
      model: String(formData.get("model") ?? "").trim() || undefined,
      wireCount: formData.get("wireCount") || undefined,
      grooveSetsCount: formData.get("grooveSetsCount") || 6,
      powerRatingKw: formData.get("powerRatingKw") || undefined,
    });

    if (!parsed.success) {
      return {
        ok: false as const,
        error: parsed.error.issues[0]?.message ?? "Invalid machine details.",
      };
    }

    const adminDb = createServiceRoleClient();

    // Verify user is an active admin of this tenant
    const { data: membership } = await adminDb
      .from("memberships")
      .select("role")
      .eq("user_id", user.id)
      .eq("tenant_id", parsed.data.tenantId)
      .eq("is_active", true)
      .maybeSingle();

    if (!membership || membership.role !== "admin") {
      return { ok: false as const, error: "Permission denied." };
    }

    // Enforce plan quota (max_machines)
    await assertTenantQuota(adminDb, parsed.data.tenantId, "machines");

    const { count: existingCount } = await adminDb
      .from("machines")
      .select("code", { count: "exact", head: true })
      .eq("tenant_id", parsed.data.tenantId);

    const { error: insertErr } = await adminDb.from("machines").insert({
      tenant_id: parsed.data.tenantId,
      code: parsed.data.code,
      name: parsed.data.name,
      model: parsed.data.model ?? null,
      wire_count: parsed.data.wireCount ?? null,
      groove_sets_count: parsed.data.grooveSetsCount,
      power_rating_kw: parsed.data.powerRatingKw ?? null,
      status: "active",
      is_default: (existingCount ?? 0) === 0,
    });

    if (insertErr) {
      if (insertErr.code === "23505") {
        return {
          ok: false as const,
          error: `Machine code "${parsed.data.code}" already exists. Try a different code (e.g. MWS-02).`,
        };
      }
      return { ok: false as const, error: insertErr.message };
    }

    revalidatePath("/dashboard", "layout");
    return {
      ok: true as const,
      machine: {
        code: parsed.data.code,
        name: parsed.data.name,
        model: parsed.data.model ?? null,
        wireCount: parsed.data.wireCount ?? null,
        grooveSetsCount: parsed.data.grooveSetsCount,
      },
    };
  } catch (err) {
    return {
      ok: false as const,
      error: err instanceof Error ? err.message : "Failed to add machine.",
    };
  }
}

export async function inviteOnboardingMemberAction(formData: FormData) {
  try {
    const supabase = await createUserServerClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) {
      return { ok: false as const, error: "Authentication required." };
    }

    const parsed = inviteSchema.safeParse({
      tenantId: String(formData.get("tenantId") ?? ""),
      fullName: String(formData.get("fullName") ?? "").trim(),
      email: String(formData.get("email") ?? "").trim().toLowerCase(),
      password: String(formData.get("password") ?? ""),
      role: String(formData.get("role") ?? "supervisor"),
    });

    if (!parsed.success) {
      return {
        ok: false as const,
        error: parsed.error.issues[0]?.message ?? "Invalid team member details.",
      };
    }

    const adminDb = createServiceRoleClient();

    const { data: membership } = await adminDb
      .from("memberships")
      .select("role")
      .eq("user_id", user.id)
      .eq("tenant_id", parsed.data.tenantId)
      .eq("is_active", true)
      .maybeSingle();

    if (!membership || membership.role !== "admin") {
      return { ok: false as const, error: "Permission denied." };
    }

    // Enforce plan quota (max_users)
    await assertTenantQuota(adminDb, parsed.data.tenantId, "users");

    const { data: created, error: createErr } = await adminDb.auth.admin.createUser({
      email: parsed.data.email,
      password: parsed.data.password,
      email_confirm: true,
      user_metadata: { full_name: parsed.data.fullName },
      app_metadata: {
        role: parsed.data.role,
        tenant_id: parsed.data.tenantId,
      },
    });

    if (createErr || !created.user) {
      return {
        ok: false as const,
        error: createErr?.message ?? "Failed to create team member.",
      };
    }

    await adminDb.from("profiles").upsert({
      id: created.user.id,
      email: parsed.data.email,
      full_name: parsed.data.fullName,
      role: parsed.data.role,
      is_active: true,
    });

    await adminDb.from("memberships").upsert(
      {
        user_id: created.user.id,
        tenant_id: parsed.data.tenantId,
        role: parsed.data.role,
        is_active: true,
      },
      { onConflict: "user_id,tenant_id" }
    );

    return {
      ok: true as const,
      member: {
        email: parsed.data.email,
        fullName: parsed.data.fullName,
        role: parsed.data.role,
      },
    };
  } catch (err) {
    return {
      ok: false as const,
      error: err instanceof Error ? err.message : "Failed to invite member.",
    };
  }
}
