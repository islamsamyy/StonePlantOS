import { type ReactNode } from "react";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import DashboardShell from "./components/DashboardShell";
import { getCurrentProfile } from "@/lib/auth";
import { createUserServerClient } from "@/lib/supabase/server";

export const metadata: Metadata = {
  title: {
    template: "%s | Maadi Marble - WireCut OS",
    default: "Multi-Wire Production Dashboard | Maadi Marble",
  },
  description: "Maadi Marble Real-time Operations & Multi-Wire Production ERP System",
};

export default async function DashboardLayout({
  children,
}: {
  children: ReactNode;
}) {
  const profile = await getCurrentProfile();
  if (!profile || !profile.is_active) {
    redirect("/login");
  }

  const supabase = await createUserServerClient();
  const [dqRes, opsRes] = await Promise.all([
    supabase.from("data_quality_score").select("open_errors, open_checks, total_operations, score_pct").maybeSingle(),
    supabase.from("operations").select("machine_code").order("id", { ascending: false }).limit(500),
  ]);

  const openAlerts =
    (dqRes.data?.open_errors ?? 0) + (dqRes.data?.open_checks ?? 0);
  const totalOperations = dqRes.data?.total_operations ?? 0;
  const dqScorePct = dqRes.data?.score_pct ?? null;

  const uniqueMachines = new Set(
    (opsRes.data ?? []).map((r) => r.machine_code).filter(Boolean)
  );
  const machineCount = Math.max(uniqueMachines.size, 1);

  return (
    <DashboardShell
      profile={profile}
      openAlerts={openAlerts}
      machines={Array.from(uniqueMachines)}
      machineCount={machineCount}
      totalOperations={totalOperations}
      dqScorePct={dqScorePct}
    >
      {children}
    </DashboardShell>
  );
}
