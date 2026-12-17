import { NextResponse, type NextRequest } from "next/server";
import { createServiceRoleClient } from "@/lib/db";
import type { Json } from "@/lib/database.types";
import {
  getPlanDefinition,
  type PlanId,
} from "../../../../lib/plans";
import { verifyStripeWebhookSignature } from "../../../../lib/stripe-webhook";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

interface StripeEventPayload {
  id?: string;
  type?: string;
  data?: {
    object?: {
      id?: string;
      customer?: string;
      status?: string;
      metadata?: Record<string, string>;
    };
  };
}

export async function POST(request: NextRequest) {
  const webhookSecret = process.env.STRIPE_WEBHOOK_SECRET ?? "";
  if (!webhookSecret) {
    return NextResponse.json(
      { error: "STRIPE_WEBHOOK_SECRET is not configured." },
      { status: 503 }
    );
  }

  const rawBody = await request.text();
  const signature = request.headers.get("stripe-signature");

  if (!verifyStripeWebhookSignature(rawBody, signature, webhookSecret)) {
    return NextResponse.json(
      { error: "Invalid Stripe webhook signature." },
      { status: 400 }
    );
  }

  let event: StripeEventPayload;
  try {
    event = JSON.parse(rawBody) as StripeEventPayload;
  } catch {
    return NextResponse.json({ error: "Invalid JSON payload." }, { status: 400 });
  }

  const obj = event.data?.object;
  if (!obj) {
    return NextResponse.json({ received: true });
  }

  const adminDb = createServiceRoleClient();
  const tenantId = obj.metadata?.tenant_id;
  const planMeta = obj.metadata?.plan as PlanId | undefined;
  const customerId = typeof obj.customer === "string" ? obj.customer : undefined;

  if (event.type === "checkout.session.completed" && tenantId) {
    const planDef = getPlanDefinition(planMeta ?? "pro");
    const { error } = await adminDb
      .from("tenants")
      .update({
        plan: planDef.id,
        limits: planDef.limits as unknown as Json,
        stripe_customer_id: customerId ?? null,
        subscription_status: "active",
        updated_at: new Date().toISOString(),
      })
      .eq("id", tenantId);

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }
  } else if (
    (event.type === "customer.subscription.updated" ||
      event.type === "customer.subscription.deleted") &&
    (tenantId || customerId)
  ) {
    const isDeleted =
      event.type === "customer.subscription.deleted" || obj.status === "canceled";
    const planDef = isDeleted
      ? getPlanDefinition("starter")
      : getPlanDefinition(planMeta);

    const updatePayload: {
      subscription_status: string;
      updated_at: string;
      plan?: string;
      limits?: Json;
    } = {
      subscription_status: obj.status ?? (isDeleted ? "canceled" : "active"),
      updated_at: new Date().toISOString(),
    };

    if (isDeleted || planMeta) {
      updatePayload.plan = planDef.id;
      updatePayload.limits = planDef.limits as unknown as Json;
    }

    const query = adminDb.from("tenants").update(updatePayload);
    const { error } = tenantId
      ? await query.eq("id", tenantId)
      : await query.eq("stripe_customer_id", customerId!);

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }
  }

  return NextResponse.json({ received: true });
}
