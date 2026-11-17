"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import type { UserRole } from "@/lib/auth";
import MaadiLogo from "@/app/components/MaadiLogo";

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
    ],
  },
  {
    section: "ANALYTICS",
    items: [
      { label: "Machine Health & Predictive", href: "/dashboard/machine-health", icon: "monitoring" },
      { label: "Energy", href: "/dashboard/energy", icon: "bolt" },
      { label: "Downtime", href: "/dashboard/downtime", icon: "warning" },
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
      { label: "Inventory", href: "/dashboard/inventory", icon: "inventory_2" },
      { label: "Maintenance", href: "/dashboard/maintenance", icon: "build" },
      {
        label: "Costing",
        href: "/dashboard/costing",
        icon: "request_quote",
        roles: ["admin", "accountant", "supervisor", "viewer"],
      },
      { label: "Orders & Customers", href: "/dashboard/orders", icon: "receipt_long" },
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
}: {
  userRole?: UserRole;
  machineCount?: number;
  totalOperations?: number;
  dqScorePct?: number | null;
}) {
  const pathname = usePathname();
  const [mobileOpen, setMobileOpen] = useState(false);

  useEffect(() => {
    const handler = () => setMobileOpen((prev) => !prev);
    window.addEventListener("wirecut:toggle-sidebar", handler);
    return () => window.removeEventListener("wirecut:toggle-sidebar", handler);
  }, []);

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
          className="fixed inset-0 bg-black/60 z-40 lg:hidden"
          onClick={() => setMobileOpen(false)}
          aria-hidden="true"
        />
      )}
      <aside
        className={`fixed left-0 top-0 h-screen w-[248px] bg-surface-container-low border-r border-outline-variant z-50 flex flex-col justify-between select-none transition-transform duration-200 ${
          mobileOpen ? "translate-x-0" : "-translate-x-full lg:translate-x-0"
        }`}
      >
      {/* Top Header & Plant Badge */}
      <div className="flex flex-col shrink-0">
        <div className="h-16 px-space-md flex items-center justify-between gap-space-sm border-b border-outline-variant">
          <Link href="/dashboard" className="flex items-center gap-2.5 min-w-0">
            <MaadiLogo size="sm" />
            <div className="flex flex-col min-w-0">
              <span className="font-headline-sm text-[15px] font-semibold text-primary tracking-tight truncate leading-none">
                WireCut OS
              </span>
              <span className="font-label-sm text-[10px] tracking-wider uppercase text-outline leading-tight truncate mt-0.5">
                MULTI-WIRE ERP
              </span>
            </div>
          </Link>
        </div>

        <div className="px-space-md py-1.5 bg-surface-container-lowest/60 border-b border-outline-variant/60 flex items-center justify-between">
          <div className="flex items-center gap-1.5 min-w-0">
            <span className="w-1.5 h-1.5 rounded-full bg-tertiary animate-pulse shrink-0" />
            <span className="font-label-sm text-[10px] uppercase text-on-surface-variant truncate">
              Marbelila Plant
            </span>
          </div>
          <span className="font-label-sm text-[10px] uppercase text-secondary font-data-metric">
            {userRole}
          </span>
        </div>
      </div>

      {/* Nav List */}
      <div className="flex-1 overflow-y-auto px-space-sm py-space-sm space-y-space-md">
        {NAV_SECTIONS.map((group) => {
          const visibleItems = group.items.filter(
            (item) => !item.roles || item.roles.includes(userRole)
          );
          if (visibleItems.length === 0) return null;

          return (
            <div key={group.section} className="space-y-0.5">
              <div className="px-space-xs py-1 font-label-sm text-label-sm uppercase text-outline">
                {group.section}
              </div>
              <nav className="space-y-0.5">
                {visibleItems.map((item) => {
                  const active = isItemActive(item.href);
                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      aria-current={active ? "page" : undefined}
                      className={`flex items-center gap-2.5 px-space-sm py-2 rounded-lg transition-colors text-[13.5px] ${
                        active
                          ? "bg-primary-container text-on-primary-container font-semibold shadow-sm"
                          : "text-on-surface-variant hover:bg-surface-container-high hover:text-on-surface"
                      }`}
                    >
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

      {/* Bottom Live DB Status */}
      <div className="p-space-sm border-t border-outline-variant bg-surface-container-lowest/80 space-y-1.5 shrink-0">
        <div className="flex items-center justify-between px-1.5 py-1 rounded bg-tertiary-container/10 border border-tertiary/30">
          <div className="flex items-center gap-1.5">
            <span className="w-1.5 h-1.5 rounded-full bg-tertiary" />
            <span className="font-label-sm text-[10px] text-tertiary uppercase">
              SUPABASE LIVE
            </span>
          </div>
          <span className="font-label-sm text-[10px] text-on-surface-variant font-data-metric">
            {machineCount} {machineCount === 1 ? "SAW" : "SAWS"}
          </span>
        </div>
        <div className="flex items-center justify-between px-1.5 font-label-sm text-[10px] text-outline">
          <span className="flex items-center gap-1">
            <span className="material-symbols-outlined text-[12px]">database</span>
            {totalOperations} OPS
          </span>
          <span className="font-data-metric text-on-surface-variant">
            DQ: {dqScorePct !== null ? `${dqScorePct.toFixed(1)}%` : "—"}
          </span>
        </div>
      </div>
      </aside>
    </>
  );
}
