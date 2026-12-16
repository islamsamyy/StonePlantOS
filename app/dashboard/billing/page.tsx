import { redirect } from "next/navigation";
import { requireTenantRole } from "@/lib/auth";
import { createServiceRoleClient } from "@/lib/db";
import { checkTenantQuota } from "../../../lib/quotas";
import { getPlanDefinition } from "../../../lib/plans";
import BillingClient from "./BillingClient";

export const dynamic = "force-dynamic";

export default async function BillingPage({
  searchParams,
}: {
  searchParams: Promise<{ checkout?: string }>;
}) {
  const actor = await requireTenantRole(["admin", "supervisor"]);
  if (!actor.tenant_id) {
    redirect("/onboarding");
  }

  const params = await searchParams;
  const adminDb = createServiceRoleClient();

  const [{ data: tenant }, machinesQuota, usersQuota] = await Promise.all([
    adminDb
      .from("tenants")
      .select("id, name, slug, plan, subscription_status, stripe_customer_id")
      .eq("id", actor.tenant_id)
      .single(),
    checkTenantQuota(adminDb, actor.tenant_id, "machines"),
    checkTenantQuota(adminDb, actor.tenant_id, "users"),
  ]);

  const currentPlan = getPlanDefinition(tenant?.plan);

  return (
    <BillingClient
      tenantName={tenant?.name ?? actor.tenant_name ?? "Factory"}
      tenantSlug={tenant?.slug ?? actor.tenant_slug ?? ""}
      currentPlanId={currentPlan.id}
      subscriptionStatus={tenant?.subscription_status ?? null}
      machinesQuota={machinesQuota}
      usersQuota={usersQuota}
      checkoutStatus={params.checkout ?? null}
      canManageBilling={actor.role === "admin"}
    />
  );
}
