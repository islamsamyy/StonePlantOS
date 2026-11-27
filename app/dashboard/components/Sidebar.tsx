"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { UserRole } from "@/lib/auth";
import MaadiLogo from "@/app/components/MaadiLogo";
import ThemeToggle from "@/app/components/ThemeToggle";
import { usePlatformConfig } from "@/app/components/PlatformConfigProvider";
import { isModuleEnabled } from "@/lib/platform-config";

interface NavItem {
  label: string;
  href: string;
  icon: string;
  roles?: UserRole[];
}

interface NavSection {
  section: string;
  items: NavItem[];
}

const NAV_SECTIONS: NavSection[] = [
  {
    section: "PRODUCTION",
    items: [
      { label: "Dashboard", href: "/dashboard", icon: "dashboard" },
      { label: "Operations & Cut Tracking", href: "/dashboard/operations", icon: "precision_manufacturing" },
      { label: "Live Jobs", href: "/dashboard/live-jobs", icon: "timelapse" },
      { label: "Wires & Diamond Wear", href: "/dashboard/wires", icon: "line_weight" },
      { label: "Stones & Blocks", href: "/dashboard/stones", icon: "view_in_ar" },
      { label: "Operators", href: "/dashboard/operators", icon: "badge" },
      { label: "Operator Shift Log", href: "/dashboard/operator-log", icon: "assignment_ind" },
    ],
  },
  {
    section: "ANALYTICS",
    items: [
      { label: "KPI Scorecard & SPC", href: "/dashboard/kpi-scorecard", icon: "analytics" },
      { label: "Machine Health & Predictive", href: "/dashboard/machine-health", icon: "monitoring" },
      { label: "Energy", href: "/dashboard/energy", icon: "bolt" },
      { label: "Downtime", href: "/dashboard/downtime", icon: "warning" },
    ],
  },
  {
    section: "OPTIMIZATION",
    items: [
      { label: "OR Suite & Scheduler", href: "/dashboard/optimization", icon: "hub" },
    ],
  },
  {
    section: "DATA",
    items: [
      {
        label: "Upload Log & CSV ETL",
        href: "/dashboard/upload",
        icon: "upload_file",
        roles: ["admin", "supervisor", "operator"],
      },
      { label: "Import History", href: "/dashboard/import-history", icon: "history" },
      { label: "Data Quality", href: "/dashboard/data-quality", icon: "rule" },
    ],
  },
  {
    section: "ERP",
    items: [
      { label: "Block Yard & Slab Stock", href: "/dashboard/block-yard", icon: "warehouse" },
      { label: "Inventory", href: "/dashboard/inventory", icon: "inventory_2" },
      { label: "Maintenance", href: "/dashboard/maintenance", icon: "build" },
      {
        label: "Costing",
        href: "/dashboard/costing",
        icon: "request_quote",
        roles: ["admin", "accountant", "supervisor"],
      },
      {
        label: "Orders & Customers",
        href: "/dashboard/orders",
        icon: "receipt_long",
        roles: ["admin", "accountant", "supervisor"],
      },
    ],
  },
  {
    section: "ADMIN",
    items: [
      {
        label: "Users & Roles",
        href: "/dashboard/users",
        icon: "manage_accounts",
        roles: ["admin", "supervisor"],
      },
      {
        label: "Audit Log",
        href: "/dashboard/audit-log",
        icon: "policy",
        roles: ["admin", "supervisor"],
      },
      {
        label: "Settings",
        href: "/dashboard/settings",
        icon: "settings",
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
        aria-label="Primary Navigation"
        className={`fixed left-0 top-0 h-screen w-[252px] bg-surface-container-low border-r border-outline-variant z-50 flex flex-col justify-between select-none transition-transform duration-200 ease-out shadow-sm ${
          mobileOpen ? "translate-x-0" : "-translate-x-full"
        } ${desktopOpen ? "lg:translate-x-0" : "lg:-translate-x-full"}`}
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
                {config.platform_subtitle}
              </span>
            </div>
          </Link>

          <button
            type="button"
            onClick={onCollapse}
            aria-label="Close side menu"
            title="Close side menu (Ctrl+B)"
            className="w-8 h-8 rounded-lg bg-surface-container/70 hover:bg-surface-container-high border border-outline-variant/60 text-on-surface-variant hover:text-on-surface flex items-center justify-center transition-colors shrink-0 cursor-pointer"
          >
            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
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
            {userRole}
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
                config.feature_flags.enable_operator_shift_logs)
          );
          if (visibleItems.length === 0) return null;

          return (
            <div key={group.section} className="space-y-1">
              <div className="px-2.5 pt-1.5 pb-0.5 text-[11px] font-bold uppercase tracking-[0.08em] text-outline">
                {group.section}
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
                          className="absolute left-0 top-1.5 bottom-1.5 w-1 rounded-r-full bg-current opacity-80"
                        />
                      )}
                      <span className="material-symbols-outlined text-[18px] shrink-0" aria-hidden="true">
                        {item.icon}
                      </span>
                      <span className="truncate">{item.label}</span>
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
              System Online
            </span>
          </div>
          <span className="font-mono text-[11px] text-on-surface-variant">
            {machineCount} {machineCount === 1 ? "Saw" : "Saws"}
          </span>
        </div>
        <div className="flex items-center justify-between px-2 text-[11px] text-outline">
          <span className="flex items-center gap-1">
            <span className="material-symbols-outlined text-[13px]" aria-hidden="true">precision_manufacturing</span>
            {totalOperations} Ops
          </span>
          <span className="font-mono text-on-surface-variant">
            Quality: {dqScorePct !== null ? `${dqScorePct.toFixed(1)}%` : "—"}
          </span>
        </div>
        <ThemeToggle variant="pill" className="w-full justify-center" />
      </div>
      </aside>
    </>
  );
}
