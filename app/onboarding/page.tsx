import { redirect } from "next/navigation";
import { createUserServerClient } from "@/lib/supabase/server";
import { createServiceRoleClient } from "@/lib/db";
import OnboardingWizard, {
  type OnboardingMachine,
  type OnboardingTenant,
} from "./OnboardingWizard";

export const dynamic = "force-dynamic";

export default async function OnboardingPage() {
  const supabase = await createUserServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login");
  }

  const adminDb = createServiceRoleClient();
  const { data: membership } = await adminDb
    .from("memberships")
    .select("tenant_id, role, tenants!inner(id, slug, name, plan)")
    .eq("user_id", user.id)
    .eq("is_active", true)
    .limit(1)
    .maybeSingle();

  let initialTenant: OnboardingTenant | null = null;
  let initialMachines: OnboardingMachine[] = [];

  if (membership?.tenant_id) {
    const t = membership.tenants as unknown as {
      id: string;
      slug: string;
      name: string;
      plan: string;
    };
    const [{ data: settings }, { data: machines }] = await Promise.all([
      adminDb
        .from("settings")
        .select("company_name, plant_name, logo_url")
        .eq("tenant_id", t.id)
        .maybeSingle(),
      adminDb
        .from("machines")
        .select("code, name, model, wire_count, groove_sets_count")
        .eq("tenant_id", t.id)
        .order("code", { ascending: true }),
    ]);

    initialTenant = {
      id: t.id,
      slug: t.slug,
      name: settings?.company_name ?? t.name,
      plantName: settings?.plant_name ?? "Main Plant",
      logoUrl: settings?.logo_url ?? "/stoneplant-logo.png",
      plan: t.plan,
    };

    initialMachines = (machines ?? []).map((m) => ({
      code: m.code,
      name: m.name,
      model: m.model,
      wireCount: m.wire_count,
      grooveSetsCount: m.groove_sets_count,
    }));
  }

  return (
    <OnboardingWizard
      userEmail={user.email ?? ""}
      initialTenant={initialTenant}
      initialMachines={initialMachines}
    />
  );
}
