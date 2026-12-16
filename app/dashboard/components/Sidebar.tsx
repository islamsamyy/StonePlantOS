"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { UserRole } from "@/lib/auth";
import MaadiLogo from "@/app/components/MaadiLogo";
import ThemeToggle from "@/app/components/ThemeToggle";
import { useLocale } from "@/app/components/LocaleProvider";
import { usePlatformConfig } from "@/app/components/PlatformConfigProvider";
import { isModuleEnabled } from "@/lib/platform-config";
import { translateRole, type TranslationKey } from "@/lib/i18n";

interface NavItem {
  labelKey: TranslationKey;
  href: string;
  icon: string;
  roles?: UserRole[];
}

interface NavSection {
  sectionKey: TranslationKey;
  items: NavItem[];
}

const NAV_SECTIONS: NavSection[] = [
  {
    sectionKey: "nav.section.production",
    items: [
      { labelKey: "nav.item.dashboard", href: "/dashboard", icon: "dashboard" },
      { labelKey: "nav.item.operations", href: "/dashboard/operations", icon: "precision_manufacturing" },
      { labelKey: "nav.item.liveJobs", href: "/dashboard/live-jobs", icon: "timelapse" },
      { labelKey: "nav.item.wireGuard", href: "/dashboard/wire-guard", icon: "gpp_maybe" },
      { labelKey: "nav.item.wires", href: "/dashboard/wires", icon: "line_weight" },
      { labelKey: "nav.item.grooves", href: "/dashboard/grooves", icon: "donut_large" },
      { labelKey: "nav.item.stones", href: "/dashboard/stones", icon: "view_in_ar" },
      { labelKey: "nav.item.operators", href: "/dashboard/operators", icon: "badge" },
      { labelKey: "nav.item.operatorLog", href: "/dashboard/operator-log", icon: "assignment_ind" },
      { labelKey: "nav.item.grooveSheet", href: "/dashboard/groove-sheet", icon: "grid_on" },
      {
        labelKey: "nav.item.floorTerminal",
        href: "/dashboard/floor-terminal",
        icon: "tablet_mac",
        roles: ["admin", "supervisor", "operator"],
      },
    ],
  },
  {
    sectionKey: "nav.section.analytics",
    items: [
      {
        labelKey: "nav.item.aiAgent",
        href: "/dashboard/ai-agent",
        icon: "smart_toy",
        roles: ["admin", "supervisor", "accountant"],
      },
      { labelKey: "nav.item.reports", href: "/dashboard/reports", icon: "print" },
      { labelKey: "nav.item.intelligence", href: "/dashboard/intelligence", icon: "insights" },
      { labelKey: "nav.item.kpiScorecard", href: "/dashboard/kpi-scorecard", icon: "analytics" },
      { labelKey: "nav.item.benchmarking", href: "/dashboard/benchmarking", icon: "leaderboard" },
      { labelKey: "nav.item.wallboard", href: "/dashboard/wallboard", icon: "tv" },
      { labelKey: "nav.item.machineHealth", href: "/dashboard/machine-health", icon: "monitoring" },
      { labelKey: "nav.item.energy", href: "/dashboard/energy", icon: "bolt" },
      { labelKey: "nav.item.downtime", href: "/dashboard/downtime", icon: "warning" },
    ],
  },
  {
    sectionKey: "nav.section.optimization",
    items: [
      { labelKey: "nav.item.lean", href: "/dashboard/lean", icon: "factory" },
      { labelKey: "nav.item.optimization", href: "/dashboard/optimization", icon: "hub" },
    ],
  },
  {
    sectionKey: "nav.section.data",
    items: [
      {
        labelKey: "nav.item.upload",
        href: "/dashboard/upload",
        icon: "upload_file",
        roles: ["admin", "supervisor", "operator"],
      },
      { labelKey: "nav.item.importHistory", href: "/dashboard/import-history", icon: "history" },
      { labelKey: "nav.item.dataQuality", href: "/dashboard/data-quality", icon: "rule" },
    ],
  },
  {
    sectionKey: "nav.section.erp",
    items: [
      { labelKey: "nav.item.blockYard", href: "/dashboard/block-yard", icon: "warehouse" },
      { labelKey: "nav.item.slabs", href: "/dashboard/slabs", icon: "qr_code_2" },
      { labelKey: "nav.item.inventory", href: "/dashboard/inventory", icon: "inventory_2" },
      { labelKey: "nav.item.maintenance", href: "/dashboard/maintenance", icon: "build" },
      {
        labelKey: "nav.item.costing",
        href: "/dashboard/costing",
        icon: "request_quote",
        roles: ["admin", "accountant", "supervisor"],
      },
      {
        labelKey: "nav.item.orders",
        href: "/dashboard/orders",
        icon: "receipt_long",
        roles: ["admin", "accountant", "supervisor"],
      },
    ],
  },
  {
    sectionKey: "nav.section.admin",
    items: [
      {
        labelKey: "nav.item.users",
        href: "/dashboard/users",
        icon: "manage_accounts",
        roles: ["admin", "supervisor"],
      },
      {
        labelKey: "nav.item.auditLog",
        href: "/dashboard/audit-log",
        icon: "policy",
        roles: ["admin", "supervisor"],
      },
      {
        labelKey: "nav.item.settings",
        href: "/dashboard/settings",
        icon: "settings",
        roles: ["admin", "supervisor"],
      },
      {
        labelKey: "nav.item.billing",
        href: "/dashboard/billing",
        icon: "credit_card",
        roles: ["admin", "supervisor"],
      },
    ],
  },
];

export default function Sidebar({
  userRole = "viewer",
  machineCount = 1,
  totalOperations = 0,
  dqScorePct = null,
  desktopOpen = true,
  mobileOpen = false,
  onCloseMobile,
  onCollapse,
}: {
  userRole?: UserRole;
  machineCount?: number;
  totalOperations?: number;
  dqScorePct?: number | null;
  desktopOpen?: boolean;
  mobileOpen?: boolean;
  onCloseMobile?: () => void;
  onCollapse?: () => void;
}) {
  const pathname = usePathname();
  const { config } = usePlatformConfig();
  const { locale, isRtl, t } = useLocale();

  const isItemActive = (href: string) => {
    if (href === "/dashboard") {
      return pathname === "/dashboard";
    }
    return pathname.startsWith(href);
  };

  return (
    <>
      {mobileOpen && (
        <div
          className="fixed inset-0 bg-black/55 backdrop-blur-xs z-40 lg:hidden"
          onClick={onCloseMobile}
          aria-hidden="true"
        />
      )}
      <aside
        aria-label={t("nav.header.primaryNav")}
        className={`fixed start-0 top-0 h-screen w-[252px] bg-surface-container-low border-e border-outline-variant z-50 flex flex-col justify-between select-none transition-transform duration-200 ease-out shadow-sm ${
          mobileOpen
            ? "translate-x-0"
            : isRtl
              ? "translate-x-full"
              : "-translate-x-full"
        } ${
          desktopOpen
            ? "lg:translate-x-0"
            : isRtl
              ? "lg:translate-x-full"
              : "lg:-translate-x-full"
        }`}
      >
      {/* Top Header & Plant Badge */}
      <div className="flex flex-col shrink-0">
        <div className="h-16 px-space-md flex items-center justify-between gap-space-sm border-b border-outline-variant">
          <Link
            href="/dashboard"
            onClick={onCloseMobile}
            className="flex items-center gap-3 min-w-0"
          >
            <MaadiLogo size="sm" className="shrink-0" />
            <div className="flex flex-col min-w-0">
              <span className="font-headline-sm text-[15px] font-semibold text-primary tracking-tight truncate leading-none">
                {config.platform_title}
              </span>
              <span className="text-[11px] font-medium text-outline leading-tight truncate mt-0.5">
                {locale === "ar" && config.platform_subtitle === "Multi-Wire Saw ERP"
                  ? t("common.appSubtitle")
                  : config.platform_subtitle}
              </span>
            </div>
          </Link>

          <button
            type="button"
            onClick={onCollapse}
            aria-label={t("nav.header.closeSidebar")}
            title={t("nav.header.closeSidebar")}
            className="w-8 h-8 rounded-lg bg-surface-container/70 hover:bg-surface-container-high border border-outline-variant/60 text-on-surface-variant hover:text-on-surface flex items-center justify-center transition-colors shrink-0 cursor-pointer"
          >
            <span className="material-symbols-outlined text-[18px] rtl:rotate-180" aria-hidden="true">
              chevron_left
            </span>
          </button>
        </div>

        <div className="px-space-md py-1.5 bg-surface-container-lowest/70 border-b border-outline-variant/60 flex items-center justify-between">
          <div className="flex items-center gap-1.5 min-w-0">
            <span className="w-1.5 h-1.5 rounded-full bg-tertiary animate-pulse shrink-0" />
            <span className="font-label-sm text-[10px] uppercase text-on-surface-variant truncate">
              {config.plant_name}
            </span>
          </div>
          <span className="font-label-sm text-[10px] uppercase text-secondary font-data-metric font-semibold">
            {translateRole(userRole, locale)}
          </span>
        </div>
      </div>

      {/* Nav List */}
      <div className="flex-1 overflow-y-auto px-space-sm py-space-sm space-y-space-md">
        {NAV_SECTIONS.map((group) => {
          const visibleItems = group.items.filter(
            (item) =>
              (!item.roles || item.roles.includes(userRole)) &&
              isModuleEnabled(item.href, config.feature_flags) &&
              (item.href !== "/dashboard/operator-log" ||
                config.feature_flags.enable_operator_shift_logs) &&
              (item.href !== "/dashboard/floor-terminal" ||
                config.feature_flags.modules.stage_resin ||
                config.feature_flags.modules.stage_polishing ||
                config.feature_flags.modules.stage_cut_to_size) &&
              (item.href !== "/dashboard/slabs" ||
                config.feature_flags.modules.slab_qr_registry)
          );
          if (visibleItems.length === 0) return null;

          return (
            <div key={group.sectionKey} className="space-y-1">
              <div className="px-2.5 pt-1.5 pb-0.5 text-[11px] font-bold uppercase tracking-[0.08em] text-outline">
                {t(group.sectionKey)}
              </div>
              <nav className="space-y-0.5">
                {visibleItems.map((item) => {
                  const active = isItemActive(item.href);
                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      onClick={onCloseMobile}
                      aria-current={active ? "page" : undefined}
                      className={`relative flex items-center gap-2.5 px-3 py-2 rounded-lg transition-all text-[13.5px] leading-snug ${
                        active
                          ? "bg-[var(--nav-active-bg)] text-[var(--nav-active-fg)] font-semibold shadow-sm"
                          : "text-on-surface-variant font-medium hover:bg-surface-container-high hover:text-on-surface"
                      }`}
                    >
                      {active && (
                        <span
                          aria-hidden="true"
                          className="absolute start-0 top-1.5 bottom-1.5 w-1 rounded-e-full bg-current opacity-80"
                        />
                      )}
                      <span className="material-symbols-outlined text-[18px] shrink-0" aria-hidden="true">
                        {item.icon}
                      </span>
                      <span className="truncate">{t(item.labelKey)}</span>
                    </Link>
                  );
                })}
              </nav>
            </div>
          );
        })}
      </div>

      {/* Bottom Live Plant Status & Theme Switcher */}
      <div className="p-space-sm border-t border-outline-variant bg-surface-container-lowest/80 space-y-2 shrink-0">
        <div className="flex items-center justify-between px-2.5 py-1.5 rounded-lg bg-tertiary-container/15 border border-tertiary/30">
          <div className="flex items-center gap-1.5">
            <span className="w-1.5 h-1.5 rounded-full bg-tertiary" aria-hidden="true" />
            <span className="text-[11px] font-medium text-tertiary">
              {t("common.systemOnline")}
            </span>
          </div>
          <span className="font-mono text-[11px] text-on-surface-variant">
            {machineCount} {machineCount === 1 ? t("common.saw") : t("common.saws")}
          </span>
        </div>
        <div className="flex items-center justify-between px-2 text-[11px] text-outline">
          <span className="flex items-center gap-1">
            <span className="material-symbols-outlined text-[13px]" aria-hidden="true">precision_manufacturing</span>
            {totalOperations} {t("common.opsShort")}
          </span>
          <span className="font-mono text-on-surface-variant">
            {t("common.quality")}: {dqScorePct !== null ? `${dqScorePct.toFixed(1)}%` : "—"}
          </span>
        </div>
        <ThemeToggle variant="pill" className="w-full justify-center" />
      </div>
      </aside>
    </>
  );
}
