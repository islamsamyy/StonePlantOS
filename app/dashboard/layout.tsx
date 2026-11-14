import { Suspense, type ReactNode } from "react";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import Sidebar from "./components/Sidebar";
import Header from "./components/Header";
import { getCurrentProfile } from "@/lib/auth";
import { createUserServerClient } from "@/lib/supabase/server";

export const metadata: Metadata = {
  title: {
    template: "%s | WireCut OS",
    default: "Multi-Wire Production Dashboard | WireCut OS",
  },
  description: "Real-time Operations & Multi-Wire Production ERP System",
};

export default async function DashboardLayout({
  children,
}: {
  children: ReactNode;
}) {
  const profile = await getCurrentProfile();
  if (!profile) {
    redirect("/login");
  }

  const supabase = await createUserServerClient();
  const [dqRes, opsRes] = await Promise.all([
    supabase.from("data_quality_score").select("open_errors, open_checks, total_operations, score_pct").maybeSingle(),
    supabase.from("operations").select("machine_code"),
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
    <div className="min-h-screen bg-surface text-on-surface">
      <Suspense fallback={<aside className="fixed left-0 top-0 h-screen w-[224px] bg-surface-container-low" />}>
        <Sidebar
          userRole={profile.role}
          machineCount={machineCount}
          totalOperations={totalOperations}
          dqScorePct={dqScorePct}
        />
      </Suspense>
      <Suspense fallback={<header className="fixed top-0 left-[224px] right-0 h-14 bg-surface-container-low" />}>
        <Header
          profile={profile}
          openAlerts={openAlerts}
          machines={Array.from(uniqueMachines)}
        />
      </Suspense>
      <div className="pl-[224px] pt-14 min-h-screen bg-surface">
        {children}
      </div>
    </div>
  );
}
