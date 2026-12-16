import type { Metadata } from "next";
import { getPlatformConfig } from "@/lib/platform-config-server";
import { createUserServerClient } from "@/lib/supabase/server";
import HomeClient from "./home/HomeClient";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "StonePlant OS — End-to-End 5-Station Stone Factory Costing, PLC MES & ERP",
  description:
    "Bilingual (EN/AR) operating system for complete marble & stone factories: 5-station cumulative costing with auto breakage redistribution, dual-mode bundle & QR slabs, offline camera floor terminal, 28-channel PLC telemetry, Operations Research, and AI analytics.",
};

async function checkIsAuthenticated(): Promise<boolean> {
  try {
    const supabase = await createUserServerClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    return Boolean(user);
  } catch {
    return false;
  }
}

export default async function HomePage() {
  const [isAuthenticated, config] = await Promise.all([
    checkIsAuthenticated(),
    getPlatformConfig(),
  ]);

  return (
    <HomeClient
      isAuthenticated={isAuthenticated}
      branding={{
        logoUrl: config.logo_url,
        companyName: config.company_name,
        platformTitle: config.platform_title,
        platformSubtitle: config.platform_subtitle,
      }}
    />
  );
}
