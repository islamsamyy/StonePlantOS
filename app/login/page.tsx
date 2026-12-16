import { getPlatformConfig } from "@/lib/platform-config-server";
import LoginForm from "./LoginForm";

export const dynamic = "force-dynamic";

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string }>;
}) {
  const [params, config] = await Promise.all([searchParams, getPlatformConfig()]);
  const nextPath = params.next || "/dashboard";
  return (
    <LoginForm
      nextPath={nextPath}
      branding={{
        logoUrl: config.logo_url,
        companyName: config.company_name,
        platformTitle: config.platform_title,
        platformSubtitle: config.platform_subtitle,
      }}
    />
  );
}
