import { type ReactNode } from "react";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import DashboardShell from "./components/DashboardShell";
import { getCurrentProfile } from "@/lib/auth";
import { createUserServerClient } from "@/lib/supabase/server";
import {
  getMachinesRegistry,
  getPlatformConfig,
} from "@/lib/platform-config-server";
import { getSmartAlertFeed } from "@/lib/alert-center-server";
import { PlatformConfigProvider } from "@/app/components/PlatformConfigProvider";
import { ToastProvider } from "@/app/components/ToastProvider";
import { DashboardLocaleSync } from "@/app/components/LocaleProvider";
import { getDashboardLocale } from "@/lib/i18n/server";

export async function generateMetadata(): Promise<Metadata> {
  const config = await getPlatformConfig();
  return {
    title: {
      template: `%s | ${config.company_name} - ${config.platform_title}`,
      default: `${config.platform_title} | ${config.company_name}`,
    },
    description: `${config.company_name} — ${config.platform_subtitle}`,
  };
}

export default async function DashboardLayout({
  children,
}: {
  children: ReactNode;
}) {
  const profile = await getCurrentProfile();
  if (!profile) {
    redirect("/login");
  }
  if (!profile.tenant_id) {
    redirect("/onboarding");
  }
  if (!profile.is_active) {
    redirect("/login");
  }

  const supabase = await createUserServerClient();
  const locale = await getDashboardLocale();
  const [dqRes, platformConfig, machines, alertFeed] = await Promise.all([
    supabase
      .from("data_quality_score")
      .select("open_errors, open_checks, total_operations, score_pct")
      .maybeSingle(),
    getPlatformConfig(),
    getMachinesRegistry(),
    getSmartAlertFeed(supabase, locale),
  ]);

  const openAlerts = alertFeed.counts.total;
  const criticalAlerts = alertFeed.counts.critical;
  const totalOperations = dqRes.data?.total_operations ?? 0;
  const dqScorePct = dqRes.data?.score_pct ?? null;

  const activeMachineCodes = machines
    .filter((m) => m.status !== "retired")
    .map((m) => m.code);
  const machineCodes =
    activeMachineCodes.length > 0
      ? activeMachineCodes
      : machines.map((m) => m.code);
  const machineCount = Math.max(machineCodes.length, 1);

  return (
    <ToastProvider>
      <DashboardLocaleSync locale={locale} />
      <PlatformConfigProvider config={platformConfig} machines={machines}>
        <DashboardShell
          profile={profile}
          openAlerts={openAlerts}
          criticalAlerts={criticalAlerts}
          smartAlerts={alertFeed.alerts}
          machines={machineCodes}
          machineCount={machineCount}
          totalOperations={totalOperations}
          dqScorePct={dqScorePct}
        >
          {children}
        </DashboardShell>
      </PlatformConfigProvider>
    </ToastProvider>
  );
}
