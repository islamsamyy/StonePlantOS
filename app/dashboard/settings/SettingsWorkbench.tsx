"use client";

import { useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import type { UserRole } from "@/lib/auth";
import type {
  MachineRecord,
  PlantHolidayRecord,
  PlatformConfig,
  WorkShiftRecord,
} from "@/lib/platform-config";
import type { RollerGrooveKpiRow } from "@/lib/kpi";
import { AppearanceTab, CompanyIdentityTab } from "./tabs/CompanyAppearanceTabs";
import {
  CalibrationTab,
  LocalizationTab,
} from "./tabs/LocalizationCalibrationTabs";
import {
  MachinesGroovesTab,
  ShiftsHolidaysTab,
} from "./tabs/MachinesShiftsTabs";
import {
  ErpCostingTab,
  LookupsTab,
  type CostInputRow,
  type StoneOption,
} from "./tabs/ErpLookupsTabs";
import {
  ModulesAlertsTab,
  SystemBackupTab,
  type AlertRuleRow,
  type AuditEventRow,
} from "./tabs/ModulesSystemTabs";
import { useLocale } from "@/app/components/LocaleProvider";
import { translateRole } from "@/lib/i18n";

type TabId =
  | "company"
  | "appearance"
  | "localization"
  | "machines"
  | "shifts"
  | "calibration"
  | "erp"
  | "lookups"
  | "modules"
  | "system";

const TABS: Array<{
  id: TabId;
  label: string;
  shortDesc: string;
  icon: string;
  adminOnly?: boolean;
}> = [
  { id: "company", label: "Company & Identity", shortDesc: "Brand, logo, legal info", icon: "apartment", adminOnly: true },
  { id: "appearance", label: "Branding & Theme", shortDesc: "Colors, density, mode", icon: "palette", adminOnly: true },
  { id: "localization", label: "Currency & Locale", shortDesc: "EGP/USD, timezone, RTL", icon: "language", adminOnly: true },
  { id: "machines", label: "Machines & Grooves", shortDesc: "Saw fleet & sets 1–6", icon: "precision_manufacturing" },
  { id: "shifts", label: "Shifts & Holidays", shortDesc: "Work shifts & weekend", icon: "schedule" },
  { id: "calibration", label: "KPI Calibration", shortDesc: "Slab factor & SLA targets", icon: "calculate" },
  { id: "erp", label: "Costing & ERP Rules", shortDesc: "Rates, stone prices, rules", icon: "request_quote" },
  { id: "lookups", label: "Dropdowns & Lists", shortDesc: "Categories & units", icon: "list_alt" },
  { id: "modules", label: "Modules & Alerts", shortDesc: "Flags, rules, webhooks", icon: "apps", adminOnly: true },
  { id: "system", label: "System & Backup", shortDesc: "JSON export/import, audit", icon: "cloud_sync", adminOnly: true },
];

export default function SettingsWorkbench({
  userRole,
  config,
  machines,
  shifts,
  holidays,
  grooves,
  costInputs,
  stones,
  alertRules,
  auditEvents,
  initialTab,
}: {
  userRole: UserRole;
  config: PlatformConfig;
  machines: MachineRecord[];
  shifts: WorkShiftRecord[];
  holidays: PlantHolidayRecord[];
  grooves: RollerGrooveKpiRow[];
  costInputs: CostInputRow[];
  stones: StoneOption[];
  alertRules: AlertRuleRow[];
  auditEvents: AuditEventRow[];
  initialTab?: string;
}) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { locale, l } = useLocale();

  const localizedTabs: Array<{
    id: TabId;
    label: string;
    shortDesc: string;
    icon: string;
    adminOnly?: boolean;
  }> = [
    { id: "company", label: l("Company & Identity", "الشركة والهوية"), shortDesc: l("Brand, logo, legal info", "العلامة، الشعار، البيانات القانونية"), icon: "apartment", adminOnly: true },
    { id: "appearance", label: l("Branding & Theme", "المظهر والألوان"), shortDesc: l("Colors, density, mode", "الألوان، الكثافة، الوضع"), icon: "palette", adminOnly: true },
    { id: "localization", label: l("Currency & Locale", "العملة واللغة"), shortDesc: l("EGP/USD, timezone, RTL", "العملة، المنطقة الزمنية، RTL"), icon: "language", adminOnly: true },
    { id: "machines", label: l("Machines & Grooves", "الماكينات والأخاديد"), shortDesc: l("Saw fleet & sets 1–6", "أسطول المناشير والمجموعات 1–6"), icon: "precision_manufacturing" },
    { id: "shifts", label: l("Shifts & Holidays", "الورديات والعطلات"), shortDesc: l("Work shifts & weekend", "الورديات وعطلة الأسبوع"), icon: "schedule" },
    { id: "calibration", label: l("KPI Calibration", "معايرة مؤشرات KPI"), shortDesc: l("Slab factor & SLA targets", "معامل الألواح والمستهدفات"), icon: "calculate" },
    { id: "erp", label: l("Costing & ERP Rules", "التكاليف وقواعد ERP"), shortDesc: l("Rates, stone prices, rules", "الأسعار، تكاليف الحجر، القواعد"), icon: "request_quote" },
    { id: "lookups", label: l("Dropdowns & Lists", "القوائم المنسدلة"), shortDesc: l("Categories & units", "الفئات ووحدات القياس"), icon: "list_alt" },
    { id: "modules", label: l("Modules & Alerts", "الوحدات والتنبيهات"), shortDesc: l("Flags, rules, webhooks", "تفعيل الوحدات والقواعد"), icon: "apps", adminOnly: true },
    { id: "system", label: l("System & Backup", "النظام والنسخ الاحتياطي"), shortDesc: l("JSON export/import, audit", "تصدير/استيراد JSON والتدقيق"), icon: "cloud_sync", adminOnly: true },
  ];

  const isAdmin = userRole === "admin";
  const canManageOps = userRole === "admin" || userRole === "supervisor";
  const canManageCosting =
    userRole === "admin" || userRole === "supervisor" || userRole === "accountant";

  const validTabIds = new Set<string>(TABS.map((t) => t.id));
  const paramTab = searchParams.get("tab") ?? initialTab ?? "company";
  const resolvedInitial: TabId = validTabIds.has(paramTab)
    ? (paramTab as TabId)
    : "company";

  const [activeTab, setActiveTab] = useState<TabId>(resolvedInitial);
  const [filterQuery, setFilterQuery] = useState("");

  const selectTab = (id: TabId) => {
    setActiveTab(id);
    const sp = new URLSearchParams(searchParams.toString());
    sp.set("tab", id);
    router.replace(`/dashboard/settings?${sp.toString()}`, { scroll: false });
  };

  const filteredTabs = filterQuery.trim()
    ? localizedTabs.filter(
        (t) =>
          t.label.toLowerCase().includes(filterQuery.toLowerCase()) ||
          t.shortDesc.toLowerCase().includes(filterQuery.toLowerCase())
      )
    : localizedTabs;

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-space-md items-start">
      {/* Navigation Rail (Desktop) / Scrollable Pills (Mobile) */}
      <aside className="lg:col-span-3 xl:col-span-3 bg-surface-container rounded-xl border border-outline-variant/60 p-3 space-y-2.5 lg:sticky lg:top-20">
        <div className="relative">
          <span className="material-symbols-outlined text-outline text-[16px] absolute start-2.5 top-1/2 -translate-y-1/2">
            search
          </span>
          <input
            type="text"
            value={filterQuery}
            onChange={(e) => setFilterQuery(e.target.value)}
            placeholder={l("Filter settings...", "تصفية الإعدادات...")}
            className="w-full h-8 ps-8 pe-2.5 rounded-lg bg-surface-container-lowest border border-outline-variant text-xs text-on-surface placeholder:text-outline focus:border-secondary focus:outline-none"
          />
        </div>

        <nav
          aria-label={l("Platform settings sections", "أقسام إعدادات المنصة")}
          className="flex lg:flex-col gap-1 overflow-x-auto lg:overflow-x-visible pb-1 lg:pb-0"
        >
          {filteredTabs.map((tab) => {
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => selectTab(tab.id)}
                className={`flex items-center gap-2.5 px-3 py-2 rounded-lg text-start transition-colors shrink-0 lg:w-full cursor-pointer ${
                  active
                    ? "bg-primary-container text-on-primary-container font-semibold shadow-xs"
                    : "text-on-surface-variant hover:bg-surface-container-high hover:text-on-surface"
                }`}
              >
                <span className="material-symbols-outlined text-[18px] shrink-0">
                  {tab.icon}
                </span>
                <div className="min-w-0 flex-1">
                  <div className="text-xs leading-tight truncate flex items-center gap-1.5">
                    <span>{tab.label}</span>
                    {tab.adminOnly && !isAdmin && (
                      <span
                        className="material-symbols-outlined text-[12px] opacity-70"
                        title={l("Admin write access", "يتطلب صلاحية مدير")}
                      >
                        lock
                      </span>
                    )}
                  </div>
                  <div
                    className={`hidden lg:block text-[10px] truncate mt-0.5 ${
                      active ? "opacity-80" : "text-outline"
                    }`}
                  >
                    {tab.shortDesc}
                  </div>
                </div>
              </button>
            );
          })}
        </nav>

        <div className="hidden lg:flex items-center justify-between pt-2 border-t border-outline-variant/40 text-[10px] font-mono text-outline px-1">
          <span>{l("Access Level", "مستوى الصلاحية")}</span>
          <span className="uppercase text-secondary font-bold">
            {translateRole(userRole, locale)}
          </span>
        </div>
      </aside>

      {/* Active Tab Content */}
      <div className="lg:col-span-9 xl:col-span-9 min-w-0">
        {activeTab === "company" && (
          <CompanyIdentityTab config={config} isAdmin={isAdmin} />
        )}
        {activeTab === "appearance" && (
          <AppearanceTab config={config} isAdmin={isAdmin} />
        )}
        {activeTab === "localization" && (
          <LocalizationTab config={config} isAdmin={isAdmin} />
        )}
        {activeTab === "machines" && (
          <MachinesGroovesTab
            machines={machines}
            grooves={grooves}
            canManage={canManageOps}
            isAdmin={isAdmin}
          />
        )}
        {activeTab === "shifts" && (
          <ShiftsHolidaysTab
            config={config}
            shifts={shifts}
            holidays={holidays}
            machines={machines}
            canManage={canManageOps}
          />
        )}
        {activeTab === "calibration" && (
          <CalibrationTab config={config} canManage={canManageOps} />
        )}
        {activeTab === "erp" && (
          <ErpCostingTab
            config={config}
            machines={machines}
            costInputs={costInputs}
            stones={stones}
            canManageErp={canManageOps}
            canManageCosting={canManageCosting}
          />
        )}
        {activeTab === "lookups" && (
          <LookupsTab config={config} canManage={canManageOps} />
        )}
        {activeTab === "modules" && (
          <ModulesAlertsTab
            config={config}
            alertRules={alertRules}
            isAdmin={isAdmin}
            canManageAlerts={canManageOps}
          />
        )}
        {activeTab === "system" && (
          <SystemBackupTab
            config={config}
            auditEvents={auditEvents}
            isAdmin={isAdmin}
            machineCount={machines.length}
            shiftCount={shifts.length}
            holidayCount={holidays.length}
          />
        )}
      </div>
    </div>
  );
}
