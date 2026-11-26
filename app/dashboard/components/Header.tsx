"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import type { UserProfile } from "@/lib/auth";
import { signOutAction } from "@/app/login/actions";
import MaadiLogo from "@/app/components/MaadiLogo";
import ThemeToggle from "@/app/components/ThemeToggle";
import ReadabilityToggle from "@/app/components/ReadabilityToggle";
import { usePlatformConfig } from "@/app/components/PlatformConfigProvider";
import { ROUTES_WITHOUT_GLOBAL_FILTERS } from "@/lib/filters";

const ROUTE_META: Record<string, { section: string; title: string }> = {
  "/dashboard": { section: "PRODUCTION", title: "Multi-Wire Production Dashboard" },
  "/dashboard/operations": { section: "PRODUCTION", title: "Operations & Cut Tracking" },
  "/dashboard/live-jobs": { section: "PRODUCTION", title: "Live Jobs Telemetry" },
  "/dashboard/wires": { section: "PRODUCTION", title: "Wire Management & Diamond Wear" },
  "/dashboard/stones": { section: "PRODUCTION", title: "Stones & Block Inventory" },
  "/dashboard/operators": { section: "PRODUCTION", title: "Machine Operators" },
  "/dashboard/operator-log": { section: "PRODUCTION", title: "Operator Shift & Handover Log" },
  "/dashboard/kpi-scorecard": { section: "ANALYTICS", title: "Executive KPI Scorecard & SPC" },
  "/dashboard/machine-health": { section: "ANALYTICS", title: "Machine Health & Predictive Maintenance" },
  "/dashboard/energy": { section: "ANALYTICS", title: "Energy & Power Analytics" },
  "/dashboard/downtime": { section: "ANALYTICS", title: "Downtime & Stoppage Analysis" },
  "/dashboard/optimization": { section: "OPTIMIZATION", title: "Operations Research & Optimization Hub" },
  "/dashboard/block-yard": { section: "ERP", title: "Raw Block Yard & Finished Slab Stock" },
  "/dashboard/upload": { section: "DATA", title: "Upload Log & CSV ETL Ingestor" },
  "/dashboard/import-history": { section: "DATA", title: "Import History" },
  "/dashboard/data-quality": { section: "DATA", title: "Data Quality & Anomaly Rules" },
  "/dashboard/inventory": { section: "ERP", title: "Diamond Wire & Spares Inventory" },
  "/dashboard/maintenance": { section: "ERP", title: "Preventive Maintenance & Work Orders" },
  "/dashboard/costing": { section: "ERP", title: "Wire Cutting Cost Analysis" },
  "/dashboard/orders": { section: "ERP", title: "Customer Orders & Slab Allocations" },
  "/dashboard/users": { section: "ADMIN", title: "User Access & Shift Roles" },
  "/dashboard/audit-log": { section: "ADMIN", title: "Security & Audit Log" },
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
  criticalAlerts = 0,
  machines = [],
  desktopSidebarOpen = true,
  mobileSidebarOpen = false,
  onToggleSidebar,
  onOpenCommandPalette,
  onOpenAlerts,
}: {
  profile: UserProfile;
  openAlerts?: number;
  criticalAlerts?: number;
  machines?: string[];
  desktopSidebarOpen?: boolean;
  mobileSidebarOpen?: boolean;
  onToggleSidebar?: () => void;
  onOpenCommandPalette?: () => void;
  onOpenAlerts?: () => void;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const searchInputRef = useRef<HTMLInputElement>(null);
  const { config } = usePlatformConfig();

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
  const hasActiveFilters =
    currentRange !== "all" ||
    currentMachine !== "all" ||
    Boolean(searchParams.get("q"));

  const currentMeta = ROUTE_META[pathname] || {
    section: "PRODUCTION",
    title: pathname.startsWith("/dashboard/operations/")
      ? `Operation #${pathname.split("/").pop()}`
      : "Multi-Wire Production Dashboard",
  };

  useEffect(() => {
    if (typeof document !== "undefined") {
      document.title = `${currentMeta.title} | ${config.company_name}`;
    }
  }, [currentMeta.title, config.company_name]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (
        e.key === "/" &&
        !e.ctrlKey &&
        !e.metaKey &&
        !e.altKey &&
        !(e.target instanceof HTMLInputElement) &&
        !(e.target instanceof HTMLTextAreaElement) &&
        !(e.target instanceof HTMLSelectElement)
      ) {
        e.preventDefault();
        searchInputRef.current?.focus();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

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

  const handleResetFilters = () => {
    setLocalRange("all");
    setLocalMachine("all");
    setQuery("");
    router.push(pathname);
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
  const showGlobalFilters = !ROUTES_WITHOUT_GLOBAL_FILTERS.has(pathname);

  return (
    <header
      className={`fixed top-0 left-0 right-0 h-16 bg-surface-container-low/95 backdrop-blur-md border-b border-outline-variant z-40 px-space-md lg:px-space-lg flex items-center justify-between gap-space-sm lg:gap-space-md transition-[left] duration-200 ease-out shadow-xs ${
        desktopSidebarOpen ? "lg:left-[252px]" : "lg:left-0"
      }`}
    >
      {/* Sidebar Toggle, Brand Mark (when collapsed/mobile), Breadcrumb & Global Search */}
      <div className="flex items-center gap-space-sm lg:gap-space-md min-w-0">
        <button
          type="button"
          aria-label="Toggle side menu"
          aria-expanded={desktopSidebarOpen || mobileSidebarOpen}
          title="Toggle side menu (Ctrl+B)"
          onClick={onToggleSidebar}
          className="w-9 h-9 rounded-lg bg-surface-container-lowest border border-outline-variant hover:border-secondary/60 hover:bg-surface-container-high flex items-center justify-center text-on-surface shrink-0 transition-colors cursor-pointer"
        >
          <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
            {desktopSidebarOpen ? "menu_open" : "menu"}
          </span>
        </button>

        <Link
          href="/dashboard"
          className={`shrink-0 ${desktopSidebarOpen ? "lg:hidden" : "inline-flex"}`}
          aria-label="Maadi Marble Dashboard Home"
        >
          <MaadiLogo size="xs" />
        </Link>

        <div className="flex items-center gap-2 shrink-0 min-w-0">
          <span className="hidden sm:inline text-[11px] font-semibold uppercase tracking-wider text-outline">
            {currentMeta.section}
          </span>
          <span className="hidden sm:inline text-outline text-xs" aria-hidden="true">/</span>
          <span className="font-headline-sm text-headline-sm font-semibold text-on-surface truncate">
            {currentMeta.title}
          </span>
        </div>

        <form onSubmit={handleSearchSubmit} role="search" className="hidden md:block relative w-56 xl:w-72">
          <span className="material-symbols-outlined absolute left-2.5 top-1/2 -translate-y-1/2 text-outline text-[16px]" aria-hidden="true">
            search
          </span>
          <input
            ref={searchInputRef}
            type="text"
            aria-label="Search operations by ID, wire serial, or stone"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search Op ID, Wire, Stone... (/)"
            className="w-full h-9 pl-8 pr-16 rounded-lg bg-surface-container-lowest border border-outline-variant text-on-surface font-body-sm text-body-sm placeholder:text-outline focus:border-secondary transition-colors"
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery("")}
              aria-label="Clear search"
              className="absolute right-10 top-1/2 -translate-y-1/2 text-outline hover:text-on-surface flex items-center justify-center"
            >
              <span className="material-symbols-outlined text-[14px]">close</span>
            </button>
          )}
          <button
            type="submit"
            className="absolute right-2 top-1/2 -translate-y-1/2 font-data-metric text-[10px] text-outline bg-surface-container border border-outline-variant px-1.5 py-0.5 rounded hover:text-on-surface cursor-pointer"
          >
            GO
          </button>
        </form>
      </div>

      {/* Action Controls, Theme Toggle & User Profile */}
      <div className="flex items-center gap-space-sm shrink-0">
        {hasActiveFilters && (
          <button
            type="button"
            onClick={handleResetFilters}
            title="Clear active URL filters"
            className="hidden xl:inline-flex h-8 px-2.5 rounded-lg bg-secondary/10 border border-secondary/30 text-secondary text-[11px] font-medium items-center gap-1 hover:bg-secondary/20 transition-colors cursor-pointer"
          >
            <span className="material-symbols-outlined text-[14px]">filter_alt_off</span>
            <span>Reset</span>
          </button>
        )}

        {showGlobalFilters && (
          <>
            {/* Date Range Filter (URL-driven) */}
            <select
              aria-label="Date range filter"
              value={currentRange}
              onChange={(e) => updateUrlParam("range", e.target.value)}
              className="bg-surface-container-lowest border border-outline-variant rounded-lg px-2.5 h-9 text-on-surface text-xs focus:border-secondary cursor-pointer"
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
              className="bg-surface-container-lowest border border-outline-variant rounded-lg px-2.5 h-9 text-on-surface text-xs focus:border-secondary cursor-pointer"
            >
              <option value="all">All Saws</option>
              {machines.map((m) => (
                <option key={m} value={m}>
                  {m}
                </option>
              ))}
            </select>
          </>
        )}

        {/* CTA Button (role-gated) */}
        {canUpload && (
          <Link
            href="/dashboard/upload"
            className="h-9 px-3 bg-secondary text-on-secondary rounded-lg text-xs flex items-center gap-1.5 hover:bg-secondary-fixed transition-colors font-semibold shadow-xs"
          >
            <span className="material-symbols-outlined text-[16px]" aria-hidden="true">cloud_upload</span>
            <span className="hidden xl:inline">Import Log</span>
          </Link>
        )}

        {/* Quick Jump Command Palette (Ctrl+K) */}
        {onOpenCommandPalette && (
          <button
            type="button"
            onClick={onOpenCommandPalette}
            title="Quick Jump to any module (Ctrl+K)"
            aria-label="Open quick jump command palette"
            className="hidden sm:inline-flex h-9 px-2.5 rounded-lg bg-surface-container-lowest border border-outline-variant hover:border-secondary/60 hover:bg-surface-container-high text-on-surface-variant hover:text-on-surface items-center gap-1.5 text-xs font-medium transition-colors cursor-pointer shrink-0"
          >
            <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
              bolt
            </span>
            <kbd className="font-mono text-[10.5px] text-outline">Ctrl+K</kbd>
          </button>
        )}

        {/* Text Size / Readability Scale */}
        <ReadabilityToggle />

        {/* Light / Dark Mode Toggle */}
        <ThemeToggle />

        {/* Smart Alert Center Drawer Trigger */}
        <button
          type="button"
          onClick={onOpenAlerts}
          title={`Open Smart Alert Center${openAlerts > 0 ? ` (${openAlerts} active)` : ""}`}
          aria-label={`Open Smart Alert Center${openAlerts > 0 ? ` (${openAlerts} active)` : ""}`}
          className="relative w-9 h-9 rounded-lg bg-surface-container-lowest border border-outline-variant flex items-center justify-center text-on-surface-variant hover:text-on-surface hover:border-secondary/60 transition-colors cursor-pointer"
        >
          <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
            {criticalAlerts > 0 ? "notifications_active" : "notifications"}
          </span>
          {openAlerts > 0 && (
            <span
              className={`absolute -top-1 -right-1 min-w-4 h-4 px-1 rounded-full text-[9.5px] font-bold font-data-metric flex items-center justify-center ${
                criticalAlerts > 0
                  ? "bg-error text-on-error"
                  : "bg-warning text-on-warning"
              }`}
            >
              {openAlerts > 99 ? "99+" : openAlerts}
            </span>
          )}
        </button>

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
              className="h-9 px-2.5 rounded-lg bg-surface-container-lowest border border-outline-variant flex items-center gap-1 text-on-surface-variant hover:text-error hover:border-error transition-colors font-label-sm text-[10px] uppercase cursor-pointer"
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
