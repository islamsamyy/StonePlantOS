"use client";

import { useEffect } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";

const ROUTE_META: Record<string, { section: string; title: string }> = {
  "/dashboard": { section: "PRODUCTION", title: "Multi-Wire Production Dashboard" },
  "/dashboard/operations": { section: "PRODUCTION", title: "Operations & Cut Tracking" },
  "/dashboard/live-jobs": { section: "PRODUCTION", title: "Live Jobs Telemetry" },
  "/dashboard/wires": { section: "PRODUCTION", title: "Wire Management & Diamond Wear" },
  "/dashboard/stones": { section: "PRODUCTION", title: "Stones & Block Inventory" },
  "/dashboard/operators": { section: "PRODUCTION", title: "Machine Operators" },
  "/dashboard/machine-health": { section: "ANALYTICS", title: "Machine Health & Predictive Maintenance" },
  "/dashboard/energy": { section: "ANALYTICS", title: "Energy & Power Analytics" },
  "/dashboard/downtime": { section: "ANALYTICS", title: "Downtime & Stoppage Analysis" },
  "/dashboard/upload": { section: "DATA", title: "Upload Log & CSV ETL Ingestor" },
  "/dashboard/import-history": { section: "DATA", title: "Import History" },
  "/dashboard/data-quality": { section: "DATA", title: "Data Quality & Anomaly Rules" },
  "/dashboard/inventory": { section: "ERP", title: "Diamond Wire Inventory" },
  "/dashboard/maintenance": { section: "ERP", title: "Preventive Maintenance Schedule" },
  "/dashboard/costing": { section: "ERP", title: "Wire Cutting Cost Analysis" },
  "/dashboard/orders": { section: "ERP", title: "Customer Orders & Cutting Plans" },
  "/dashboard/users": { section: "ADMIN", title: "User Access & Shift Roles" },
  "/dashboard/settings": { section: "ADMIN", title: "Plant & Saw Configuration" },
};

export default function Header() {
  const pathname = usePathname();
  const currentMeta = ROUTE_META[pathname] || {
    section: "PRODUCTION",
    title: "Multi-Wire Production Dashboard",
  };

  useEffect(() => {
    if (typeof document !== "undefined") {
      document.title = `${currentMeta.title} | WireCut OS`;
    }
  }, [currentMeta.title]);

  return (
    <header className="fixed top-0 left-[224px] right-0 h-14 bg-surface-container-low/90 backdrop-blur-md border-b border-outline-variant z-40 px-space-lg flex items-center justify-between gap-space-md">
      {/* Breadcrumb & Global Search */}
      <div className="flex items-center gap-space-md min-w-0">
        <div className="flex items-center gap-2 shrink-0">
          <span className="font-label-sm text-label-sm uppercase text-outline">
            {currentMeta.section}
          </span>
          <span className="text-outline text-xs">/</span>
          <span className="font-headline-sm text-headline-sm text-on-surface truncate">
            {currentMeta.title}
          </span>
        </div>

        <div className="relative w-72 lg:w-96">
          <span className="material-symbols-outlined absolute left-2.5 top-1/2 -translate-y-1/2 text-outline text-[16px]">
            search
          </span>
          <input
            type="text"
            placeholder="Search Operation ID, Wire Serial (e.g. BL60LF...), Stone..."
            className="w-full h-8 pl-8 pr-12 rounded bg-surface-container-lowest border border-outline-variant text-on-surface font-body-sm text-body-sm placeholder:text-outline focus:outline-none focus:border-secondary transition-colors"
          />
          <kbd className="absolute right-2 top-1/2 -translate-y-1/2 font-data-metric text-[10px] text-outline bg-surface-container border border-outline-variant px-1 rounded">
            ⌘K
          </kbd>
        </div>
      </div>

      {/* Action Controls & User Profile */}
      <div className="flex items-center gap-space-sm shrink-0">
        {/* Date Range Selector */}
        <button
          type="button"
          className="flex items-center gap-space-xs bg-surface-container-lowest border border-outline-variant rounded px-2 h-8 text-on-surface font-label-md text-label-md hover:border-outline transition-colors"
        >
          <span className="material-symbols-outlined text-[15px] text-outline">
            calendar_today
          </span>
          <span>Last 30 Days (Oct 1 - Oct 31)</span>
          <span className="material-symbols-outlined text-[14px] text-outline">
            expand_more
          </span>
        </button>

        {/* Machine Filter Selector */}
        <button
          type="button"
          className="flex items-center gap-space-xs bg-surface-container-lowest border border-outline-variant rounded px-2 h-8 text-on-surface font-label-md text-label-md hover:border-outline transition-colors"
        >
          <span className="material-symbols-outlined text-[15px] text-secondary">
            precision_manufacturing
          </span>
          <span>All Multi-Wire Saws (Saw #01 - #06)</span>
          <span className="material-symbols-outlined text-[14px] text-outline">
            expand_more
          </span>
        </button>

        {/* CTA Button */}
        <Link
          href="/dashboard/upload"
          className="h-8 px-space-sm bg-secondary text-on-secondary rounded font-label-sm text-label-sm uppercase tracking-wider flex items-center gap-1.5 hover:bg-secondary-fixed transition-colors font-semibold"
        >
          <span className="material-symbols-outlined text-[16px]">cloud_upload</span>
          <span className="hidden xl:inline">IMPORT MACHINE LOG</span>
        </Link>

        {/* Notifications */}
        <button
          type="button"
          aria-label="Notifications"
          className="relative w-8 h-8 rounded bg-surface-container-lowest border border-outline-variant flex items-center justify-center text-on-surface-variant hover:text-on-surface transition-colors"
        >
          <span className="material-symbols-outlined text-[18px]">notifications</span>
          <span className="absolute -top-1 -right-1 w-4 h-4 bg-error text-on-error rounded-full text-[9px] font-bold font-data-metric flex items-center justify-center animate-pulse">
            2
          </span>
        </button>

        {/* Separator */}
        <div className="h-6 w-px bg-outline-variant mx-space-xs" />

        {/* User Profile */}
        <div className="flex items-center gap-space-sm pl-space-xs">
          <div className="text-right hidden 2xl:block">
            <div className="font-headline-sm text-[12px] leading-tight text-on-surface">
              Ahmed Mostafa
            </div>
            <div className="font-label-sm text-[10px] uppercase text-outline">
              Shift Supervisor / Plant Mgr
            </div>
          </div>
          <div className="w-8 h-8 rounded-full bg-primary flex items-center justify-center shrink-0">
            <span className="material-symbols-outlined text-on-primary text-[18px]">
              person
            </span>
          </div>
        </div>
      </div>
    </header>
  );
}

