"use server";

import { headers } from "next/headers";
import { requireTenantRole } from "@/lib/auth";
import { createServiceRoleClient } from "@/lib/db";
import { SAAS_PLANS, type PlanId } from "../../../lib/plans";

export async function createCheckoutSessionAction(planId: PlanId) {
  try {
    const actor = await requireTenantRole(["admin"]);
    const plan = SAAS_PLANS[planId];
    if (!plan || planId === "starter") {
      return { ok: false as const, error: "Select a paid plan (Pro or Enterprise) to upgrade." };
    }

    const stripeSecret = process.env.STRIPE_SECRET_KEY ?? "";
    const priceId = plan.stripePriceEnvKey ? process.env[plan.stripePriceEnvKey] ?? "" : "";

    if (!stripeSecret || !priceId) {
      return {
        ok: false as const,
        error: `Stripe checkout is not configured yet (set STRIPE_SECRET_KEY and ${plan.stripePriceEnvKey}).`,
      };
    }

    const adminDb = createServiceRoleClient();
    const { data: tenant } = await adminDb
      .from("tenants")
      .select("id, name, stripe_customer_id")
      .eq("id", actor.tenant_id)
      .single();

    const headerStore = await headers();
    const host = headerStore.get("host") ?? "localhost:3000";
    const proto = host.startsWith("localhost") || host.startsWith("127.") ? "http" : "https";
    const baseUrl = `${proto}://${host}`;

    const body = new URLSearchParams({
      mode: "subscription",
      "line_items[0][price]": priceId,
      "line_items[0][quantity]": "1",
      success_url: `${baseUrl}/dashboard/billing?checkout=success`,
      cancel_url: `${baseUrl}/dashboard/billing?checkout=canceled`,
      "metadata[tenant_id]": actor.tenant_id,
      "metadata[plan]": plan.id,
      "subscription_data[metadata][tenant_id]": actor.tenant_id,
      "subscription_data[metadata][plan]": plan.id,
    });

    if (tenant?.stripe_customer_id) {
      body.set("customer", tenant.stripe_customer_id);
    } else {
      body.set("customer_email", actor.email);
    }

    const res = await fetch("https://api.stripe.com/v1/checkout/sessions", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${stripeSecret}`,
        "Content-Type": "application/x-www-form-urlencoded",
      },
      body: body.toString(),
    });

    const data = (await res.json()) as { url?: string; error?: { message?: string } };
    if (!res.ok || !data.url) {
      return {
        ok: false as const,
        error: data.error?.message ?? "Failed to create Stripe checkout session.",
      };
    }

    return { ok: true as const, url: data.url };
  } catch (err) {
    return {
      ok: false as const,
      error: err instanceof Error ? err.message : "Failed to initiate checkout.",
    };
  }
}
