import { redirect } from "next/navigation";
import { getCurrentProfile } from "@/lib/auth";
import { createUserServerClient } from "@/lib/supabase/server";
import type { RollerGrooveKpiRow } from "@/lib/kpi";
import {
  getMachinesRegistry,
  getPlantHolidays,
  getPlatformConfig,
  getWorkShifts,
} from "@/lib/platform-config-server";
import { PageHeroBanner } from "../components/PageHeroBanner";
import SettingsWorkbench from "./SettingsWorkbench";
import type { CostInputRow, StoneOption } from "./tabs/ErpLookupsTabs";
import type { AlertRuleRow, AuditEventRow } from "./tabs/ModulesSystemTabs";
import { getDashboardLocale } from "@/lib/i18n/server";
import { createL } from "@/lib/i18n";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Platform Settings & ERP Control Center | WireCut OS",
  description:
    "Edit company branding, theme, currency, multi-wire saw fleet, shifts, holidays, KPI constants, costing rates, dropdowns, module flags, and backups",
};

export default async function SettingsPage({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string }>;
}) {
  const [params, profile, supabase, locale] = await Promise.all([
    searchParams,
    getCurrentProfile(),
    createUserServerClient(),
    getDashboardLocale(),
  ]);
  const l = createL(locale);

  if (!profile || !["admin", "supervisor"].includes(profile.role)) {
    redirect("/dashboard");
  }

  const [
    config,
    machines,
    shifts,
    holidays,
    groovesRes,
    costInputsRes,
    stonesRes,
    alertRulesRes,
    auditRes,
  ] = await Promise.all([
    getPlatformConfig(),
    getMachinesRegistry(),
    getWorkShifts(),
    getPlantHolidays(),
    supabase
      .from("roller_groove_kpis")
      .select("*")
      .order("groove_set", { ascending: true }),
    supabase
      .from("cost_inputs")
      .select(
        "id, stone_id, wire_price_per_m, electricity_price_per_kwh, labour_rate_per_h, depreciation_per_h, selling_price_per_m2"
      )
      .order("stone_id", { ascending: true, nullsFirst: true }),
    supabase
      .from("stones")
      .select("id, name")
      .order("name", { ascending: true }),
    supabase
      .from("machine_alert_rules")
      .select("id, metric_key, label, unit, warn_threshold, crit_threshold, enabled")
      .order("id", { ascending: true }),
    supabase
      .from("audit_log")
      .select("id, actor_role, action, table_name, row_id, created_at")
      .in("table_name", [
        "settings",
        "machines",
        "work_shifts",
        "plant_holidays",
        "roller_grooves",
        "cost_inputs",
        "machine_alert_rules",
      ])
      .order("created_at", { ascending: false })
      .limit(25),
  ]);

  const grooves = (groovesRes.data ?? []) as RollerGrooveKpiRow[];
  const costInputs = (costInputsRes.data ?? []) as CostInputRow[];
  const stones = (stonesRes.data ?? []) as StoneOption[];
  const alertRules = (alertRulesRes.data ?? []) as AlertRuleRow[];
  const auditEvents = (auditRes.data ?? []) as AuditEventRow[];

  return (
    <div className="p-space-lg space-y-space-lg max-w-[1720px] mx-auto w-full">
      <PageHeroBanner
        icon="settings"
        sectionTag={l("PLATFORM CONTROL CENTER", "مركز التحكم بالمنصة")}
        title={l("Platform Settings & ERP Administration", "إعدادات المنصة وإدارة النظام")}
        badge={
          <span className="px-2.5 py-0.5 rounded-full bg-secondary/15 text-secondary font-label-sm text-[10px] tracking-wider uppercase font-bold">
            {config.localization_config.currency_code} · {machines.length}{" "}
            {l(machines.length === 1 ? "SAW" : "SAWS", "منشار")} · {l("SLAB FACTOR", "معامل الألواح")}{" "}
            {config.slab_factor}
          </span>
        }
        description={l(
          "Centralized enterprise administration for company identity, branding, currency, saw fleet, shifts & holidays, KPI calibration, costing overrides, dropdown dictionaries, module flags, alerts, and JSON config backups.",
          "إدارة مركزية لهوية الشركة والعلامة التجارية والعملة وأسطول المناشير والورديات والعطلات ومعايرة مؤشرات KPI والتكاليف والقوائم المنسدلة وتفعيل الوحدات والتنبيهات والنسخ الاحتياطي."
        )}
      />

      <SettingsWorkbench
        userRole={profile.role}
        config={config}
        machines={machines}
        shifts={shifts}
        holidays={holidays}
        grooves={grooves}
        costInputs={costInputs}
        stones={stones}
        alertRules={alertRules}
        auditEvents={auditEvents}
        initialTab={params.tab}
      />
    </div>
  );
}
