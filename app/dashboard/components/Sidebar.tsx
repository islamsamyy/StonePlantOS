"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

interface NavItem {
  label: string;
  href: string;
  icon: string;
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
      { label: "Upload Log & CSV ETL", href: "/dashboard/upload", icon: "upload_file" },
      { label: "Import History", href: "/dashboard/import-history", icon: "history" },
      { label: "Data Quality", href: "/dashboard/data-quality", icon: "rule" },
    ],
  },
  {
    section: "ERP",
    items: [
      { label: "Inventory", href: "/dashboard/inventory", icon: "inventory_2" },
      { label: "Maintenance", href: "/dashboard/maintenance", icon: "build" },
      { label: "Costing", href: "/dashboard/costing", icon: "request_quote" },
      { label: "Orders & Customers", href: "/dashboard/orders", icon: "receipt_long" },
    ],
  },
  {
    section: "ADMIN",
    items: [
      { label: "Users & Roles", href: "/dashboard/users", icon: "manage_accounts" },
      { label: "Settings", href: "/dashboard/settings", icon: "settings" },
    ],
  },
];

export default function Sidebar() {
  const pathname = usePathname();

  const isItemActive = (href: string) => {
    if (href === "/dashboard") {
      return pathname === "/dashboard";
    }
    return pathname.startsWith(href);
  };

  return (
    <aside className="fixed left-0 top-0 h-screen w-[224px] bg-surface-container-low border-r border-outline-variant z-50 flex flex-col justify-between select-none">
      {/* Top Header & Plant Badge */}
      <div className="flex flex-col shrink-0">
        <div className="h-14 px-space-md flex items-center gap-space-sm border-b border-outline-variant">
          <div className="w-8 h-8 rounded bg-gradient-to-br from-primary to-secondary flex items-center justify-center text-on-primary font-bold shadow-sm shrink-0">
            <span className="material-symbols-outlined text-[18px]">diamond</span>
          </div>
          <div className="flex flex-col min-w-0">
            <div className="flex items-center gap-1.5">
              <span className="font-headline-sm text-headline-sm text-primary tracking-tight truncate leading-none">
                WireCut OS
              </span>
            </div>
            <span className="font-label-sm text-[10px] tracking-wider uppercase text-outline leading-tight truncate">
              MULTI-WIRE SAW ERP
            </span>
          </div>
        </div>

        <div className="px-space-md py-1.5 bg-surface-container-lowest/60 border-b border-outline-variant/60 flex items-center justify-between">
          <div className="flex items-center gap-1.5 min-w-0">
            <span className="w-1.5 h-1.5 rounded-full bg-tertiary animate-pulse shrink-0" />
            <span className="font-label-sm text-[10px] uppercase text-on-surface-variant truncate">
              Plant 01 - Cairo Helwan
            </span>
          </div>
          <span className="material-symbols-outlined text-[14px] text-outline shrink-0">
            swap_horiz
          </span>
        </div>
      </div>

      {/* Nav List */}
      <div className="flex-1 overflow-y-auto px-space-sm py-space-sm space-y-space-md">
        {NAV_SECTIONS.map((group) => (
          <div key={group.section} className="space-y-0.5">
            <div className="px-space-xs py-1 font-label-sm text-label-sm uppercase text-outline">
              {group.section}
            </div>
            <nav className="space-y-0.5">
              {group.items.map((item) => {
                const active = isItemActive(item.href);
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    aria-current={active ? "page" : undefined}
                    className={`flex items-center gap-2 px-space-sm py-1.5 rounded transition-colors ${
                      active
                        ? "bg-primary-container text-on-primary-container font-medium"
                        : "text-on-surface-variant hover:bg-surface-container-high hover:text-on-surface font-body-sm text-body-sm"
                    }`}
                  >
                    <span className="material-symbols-outlined text-[16px] shrink-0">
                      {item.icon}
                    </span>
                    <span className="truncate">{item.label}</span>
                  </Link>
                );
              })}
            </nav>
          </div>
        ))}
      </div>

      {/* Bottom Telemetry Status */}
      <div className="p-space-sm border-t border-outline-variant bg-surface-container-lowest/80 space-y-1.5 shrink-0">
        <div className="flex items-center justify-between px-1.5 py-1 rounded bg-tertiary-container/10 border border-tertiary/30">
          <div className="flex items-center gap-1.5">
            <span className="w-1.5 h-1.5 rounded-full bg-tertiary" />
            <span className="font-label-sm text-[10px] text-tertiary uppercase">
              MQTT ONLINE
            </span>
          </div>
          <span className="font-label-sm text-[10px] text-on-surface-variant font-data-metric">
            4 SAWS
          </span>
        </div>
        <div className="flex items-center justify-between px-1.5 font-label-sm text-[10px] text-outline">
          <span className="flex items-center gap-1">
            <span className="material-symbols-outlined text-[12px]">sync</span>
            SYNC OK
          </span>
          <span className="font-data-metric text-on-surface-variant">
            99.8% (2.4 GB)
          </span>
        </div>
      </div>
    </aside>
  );
}
