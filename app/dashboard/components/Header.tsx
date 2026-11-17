"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import type { UserProfile } from "@/lib/auth";
import { signOutAction } from "@/app/login/actions";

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
  "/dashboard/inventory": { section: "ERP", title: "Diamond Wire & Spares Inventory" },
  "/dashboard/maintenance": { section: "ERP", title: "Preventive Maintenance & Work Orders" },
  "/dashboard/costing": { section: "ERP", title: "Wire Cutting Cost Analysis" },
  "/dashboard/orders": { section: "ERP", title: "Customer Orders & Slab Allocations" },
  "/dashboard/users": { section: "ADMIN", title: "User Access & Shift Roles" },
  "/dashboard/settings": { section: "ADMIN", title: "Plant & Saw Configuration" },
};

function subscribeToSearch(callback: () => void) {
  window.addEventListener("popstate", callback);
  return () => window.removeEventListener("popstate", callback);
}

function getSearchSnapshot(): string {
  return window.location.search;
}

function getServerSearchSnapshot(): string {
  return "";
}

export default function Header({
  profile,
  openAlerts = 0,
  machines = [],
}: {
  profile: UserProfile;
  openAlerts?: number;
  machines?: string[];
}) {
  const pathname = usePathname();
  const router = useRouter();

  // Read URL search via useSyncExternalStore to avoid Next.js dev-mode
  // NavigationPromisesContext from conditionally suspending with use()
  const rawSearch = useSyncExternalStore(
    subscribeToSearch,
    getSearchSnapshot,
    getServerSearchSnapshot
  );

  const searchParams = new URLSearchParams(rawSearch);
  const [localRange, setLocalRange] = useState<string | null>(null);
  const [localMachine, setLocalMachine] = useState<string | null>(null);
  const [query, setQuery] = useState(() => searchParams.get("q") ?? "");

  const currentRange = localRange ?? searchParams.get("range") ?? "all";
  const currentMachine = localMachine ?? searchParams.get("machine") ?? "all";

  const currentMeta = ROUTE_META[pathname] || {
    section: "PRODUCTION",
    title: pathname.startsWith("/dashboard/operations/")
      ? `Operation #${pathname.split("/").pop()}`
      : "Multi-Wire Production Dashboard",
  };

  useEffect(() => {
    if (typeof document !== "undefined") {
      document.title = `${currentMeta.title} | Maadi Marble`;
    }
  }, [currentMeta.title]);

  const updateUrlParam = (key: string, value: string) => {
    const params = new URLSearchParams(
      typeof window !== "undefined" ? window.location.search : ""
    );
    if (!value || value === "all") {
      params.delete(key);
    } else {
      params.set(key, value);
    }
    if (key === "range") setLocalRange(value);
    if (key === "machine") setLocalMachine(value);
    router.push(`${pathname}?${params.toString()}`);
  };

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = query.trim();
    const params = new URLSearchParams(
      typeof window !== "undefined" ? window.location.search : ""
    );
    if (trimmed) {
      params.set("q", trimmed);
    } else {
      params.delete("q");
    }
    const targetPath =
      pathname === "/dashboard" ? "/dashboard/operations" : pathname;
    router.push(`${targetPath}?${params.toString()}`);
  };

  const canUpload = ["admin", "supervisor", "operator"].includes(profile.role);

  return (
    <header className="fixed top-0 left-0 lg:left-[248px] right-0 h-16 bg-surface-container-low/95 backdrop-blur-md border-b border-outline-variant z-40 px-space-md lg:px-space-lg flex items-center justify-between gap-space-sm lg:gap-space-md">
      {/* Breadcrumb & Global Search */}
      <div className="flex items-center gap-space-sm lg:gap-space-md min-w-0">
        <button
          type="button"
          aria-label="Toggle navigation menu"
          onClick={() => window.dispatchEvent(new CustomEvent("wirecut:toggle-sidebar"))}
          className="lg:hidden w-8 h-8 rounded bg-surface-container-lowest border border-outline-variant flex items-center justify-center text-on-surface shrink-0"
        >
          <span className="material-symbols-outlined text-[20px]">menu</span>
        </button>
        <div className="flex items-center gap-2 shrink-0">
          <span className="font-label-sm text-label-sm uppercase text-outline">
            {currentMeta.section}
          </span>
          <span className="text-outline text-xs">/</span>
          <span className="font-headline-sm text-headline-sm text-on-surface truncate">
            {currentMeta.title}
          </span>
        </div>

        <form onSubmit={handleSearchSubmit} className="relative w-64 lg:w-80">
          <span className="material-symbols-outlined absolute left-2.5 top-1/2 -translate-y-1/2 text-outline text-[16px]">
            search
          </span>
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search Op ID, Wire Serial, Stone..."
            className="w-full h-8 pl-8 pr-12 rounded bg-surface-container-lowest border border-outline-variant text-on-surface font-body-sm text-body-sm placeholder:text-outline focus:outline-none focus:border-secondary transition-colors"
          />
          <button
            type="submit"
            className="absolute right-2 top-1/2 -translate-y-1/2 font-data-metric text-[10px] text-outline bg-surface-container border border-outline-variant px-1.5 py-0.5 rounded hover:text-on-surface"
          >
            GO
          </button>
        </form>
      </div>

      {/* Action Controls & User Profile */}
      <div className="flex items-center gap-space-sm shrink-0">
        {/* Date Range Filter (URL-driven) */}
        <select
          aria-label="Date range filter"
          value={currentRange}
          onChange={(e) => updateUrlParam("range", e.target.value)}
          className="bg-surface-container-lowest border border-outline-variant rounded px-2 h-8 text-on-surface font-label-md text-label-md focus:outline-none focus:border-secondary"
        >
          <option value="all">All Dates</option>
          <option value="7d">Last 7 Days</option>
          <option value="30d">Last 30 Days</option>
          <option value="90d">Last 90 Days</option>
          <option value="365d">Last 12 Months</option>
        </select>

        {/* Machine Filter (URL-driven) */}
        <select
          aria-label="Machine filter"
          value={currentMachine}
          onChange={(e) => updateUrlParam("machine", e.target.value)}
          className="bg-surface-container-lowest border border-outline-variant rounded px-2 h-8 text-on-surface font-label-md text-label-md focus:outline-none focus:border-secondary"
        >
          <option value="all">All Saws</option>
          {machines.map((m) => (
            <option key={m} value={m}>
              {m}
            </option>
          ))}
        </select>

        {/* CTA Button (role-gated) */}
        {canUpload && (
          <Link
            href="/dashboard/upload"
            className="h-8 px-space-sm bg-secondary text-on-secondary rounded font-label-sm text-label-sm uppercase tracking-wider flex items-center gap-1.5 hover:bg-secondary-fixed transition-colors font-semibold"
          >
            <span className="material-symbols-outlined text-[16px]">cloud_upload</span>
            <span className="hidden xl:inline">IMPORT MACHINE LOG</span>
          </Link>
        )}

        {/* Data Quality Notifications Link */}
        <Link
          href="/dashboard/data-quality"
          aria-label="Open Data Quality Checks"
          className="relative w-8 h-8 rounded bg-surface-container-lowest border border-outline-variant flex items-center justify-center text-on-surface-variant hover:text-on-surface transition-colors"
        >
          <span className="material-symbols-outlined text-[18px]">notifications</span>
          {openAlerts > 0 && (
            <span className="absolute -top-1 -right-1 min-w-4 h-4 px-1 bg-error text-on-error rounded-full text-[9px] font-bold font-data-metric flex items-center justify-center">
              {openAlerts > 99 ? "99+" : openAlerts}
            </span>
          )}
        </Link>

        {/* Separator */}
        <div className="h-6 w-px bg-outline-variant mx-space-xs" />

        {/* Real User Profile + Logout */}
        <div className="flex items-center gap-space-sm pl-space-xs">
          <div className="text-right hidden 2xl:block">
            <div className="font-headline-sm text-[12px] leading-tight text-on-surface">
              {profile.full_name || profile.email}
            </div>
            <div className="font-label-sm text-[10px] uppercase text-secondary">
              {profile.role}
            </div>
          </div>
          <form action={signOutAction}>
            <button
              type="submit"
              title="Sign Out"
              className="h-8 px-2 rounded bg-surface-container-lowest border border-outline-variant flex items-center gap-1 text-on-surface-variant hover:text-error hover:border-error transition-colors font-label-sm text-[10px] uppercase"
            >
              <span className="material-symbols-outlined text-[16px]">logout</span>
              <span className="hidden xl:inline">Sign Out</span>
            </button>
          </form>
        </div>
      </div>
    </header>
  );
}
