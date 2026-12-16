"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import type { UserProfile } from "@/lib/auth";
import { signOutAction } from "@/app/login/actions";
import MaadiLogo from "@/app/components/MaadiLogo";
import ThemeToggle from "@/app/components/ThemeToggle";
import ReadabilityToggle from "@/app/components/ReadabilityToggle";
import LanguageSwitcher from "@/app/components/LanguageSwitcher";
import { useLocale } from "@/app/components/LocaleProvider";
import { usePlatformConfig } from "@/app/components/PlatformConfigProvider";
import { ROUTES_WITHOUT_GLOBAL_FILTERS } from "@/lib/filters";
import { translateRole, type TranslationKey } from "@/lib/i18n";

const ROUTE_META: Record<
  string,
  { sectionKey: TranslationKey; titleKey: TranslationKey }
> = {
  "/dashboard": { sectionKey: "nav.section.production", titleKey: "nav.title.dashboard" },
  "/dashboard/operations": { sectionKey: "nav.section.production", titleKey: "nav.title.operations" },
  "/dashboard/live-jobs": { sectionKey: "nav.section.production", titleKey: "nav.title.liveJobs" },
  "/dashboard/wire-guard": { sectionKey: "nav.section.production", titleKey: "nav.title.wireGuard" },
  "/dashboard/wires": { sectionKey: "nav.section.production", titleKey: "nav.title.wires" },
  "/dashboard/grooves": { sectionKey: "nav.section.production", titleKey: "nav.title.grooves" },
  "/dashboard/stones": { sectionKey: "nav.section.production", titleKey: "nav.title.stones" },
  "/dashboard/operators": { sectionKey: "nav.section.production", titleKey: "nav.title.operators" },
  "/dashboard/operator-log": { sectionKey: "nav.section.production", titleKey: "nav.title.operatorLog" },
  "/dashboard/groove-sheet": { sectionKey: "nav.section.production", titleKey: "nav.title.grooveSheet" },
  "/dashboard/floor-terminal": { sectionKey: "nav.section.production", titleKey: "nav.title.floorTerminal" },
  "/dashboard/kpi-scorecard": { sectionKey: "nav.section.analytics", titleKey: "nav.title.kpiScorecard" },
  "/dashboard/intelligence": { sectionKey: "nav.section.analytics", titleKey: "nav.title.intelligence" },
  "/dashboard/ai-agent": { sectionKey: "nav.section.analytics", titleKey: "nav.title.aiAgent" },
  "/dashboard/reports": { sectionKey: "nav.section.analytics", titleKey: "nav.title.reports" },
  "/dashboard/benchmarking": { sectionKey: "nav.section.analytics", titleKey: "nav.title.benchmarking" },
  "/dashboard/wallboard": { sectionKey: "nav.section.analytics", titleKey: "nav.title.wallboard" },
  "/dashboard/machine-health": { sectionKey: "nav.section.analytics", titleKey: "nav.title.machineHealth" },
  "/dashboard/energy": { sectionKey: "nav.section.analytics", titleKey: "nav.title.energy" },
  "/dashboard/downtime": { sectionKey: "nav.section.analytics", titleKey: "nav.title.downtime" },
  "/dashboard/lean": { sectionKey: "nav.section.optimization", titleKey: "nav.title.lean" },
  "/dashboard/optimization": { sectionKey: "nav.section.optimization", titleKey: "nav.title.optimization" },
  "/dashboard/block-yard": { sectionKey: "nav.section.erp", titleKey: "nav.title.blockYard" },
  "/dashboard/slabs": { sectionKey: "nav.section.erp", titleKey: "nav.title.slabs" },
  "/dashboard/upload": { sectionKey: "nav.section.data", titleKey: "nav.title.upload" },
  "/dashboard/import-history": { sectionKey: "nav.section.data", titleKey: "nav.title.importHistory" },
  "/dashboard/data-quality": { sectionKey: "nav.section.data", titleKey: "nav.title.dataQuality" },
  "/dashboard/inventory": { sectionKey: "nav.section.erp", titleKey: "nav.title.inventory" },
  "/dashboard/maintenance": { sectionKey: "nav.section.erp", titleKey: "nav.title.maintenance" },
  "/dashboard/costing": { sectionKey: "nav.section.erp", titleKey: "nav.title.costing" },
  "/dashboard/orders": { sectionKey: "nav.section.erp", titleKey: "nav.title.orders" },
  "/dashboard/users": { sectionKey: "nav.section.admin", titleKey: "nav.title.users" },
  "/dashboard/audit-log": { sectionKey: "nav.section.admin", titleKey: "nav.title.auditLog" },
  "/dashboard/settings": { sectionKey: "nav.section.admin", titleKey: "nav.title.settings" },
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
  const { locale, t } = useLocale();

  const rawSearch = useSyncExternalStore(
    subscribeToSearch,
    getSearchSnapshot,
    getServerSearchSnapshot
  );

  const searchParams = new URLSearchParams(rawSearch);
  const [localRange, setLocalRange] = useState<string | null>(null);
  const [localMachine, setLocalMachine] = useState<string | null>(null);
  const [query, setQuery] = useState(() => searchParams.get("q") ?? "");
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);

  const currentRange = localRange ?? searchParams.get("range") ?? "all";
  const currentMachine = localMachine ?? searchParams.get("machine") ?? "all";
  const hasActiveFilters =
    currentRange !== "all" ||
    currentMachine !== "all" ||
    Boolean(searchParams.get("q"));

  const metaEntry = ROUTE_META[pathname];
  const currentSection = metaEntry
    ? t(metaEntry.sectionKey)
    : t("nav.section.production");
  const opIdMatch = pathname.match(/^\/dashboard\/operations\/([^/]+)/);
  const wireSerialMatch = pathname.match(/^\/dashboard\/wires\/([^/]+)/);
  const operatorMatch = pathname.match(/^\/dashboard\/operators\/([^/]+)/);
  const stoneMatch = pathname.match(/^\/dashboard\/stones\/([^/]+)/);
  const currentTitle = metaEntry
    ? t(metaEntry.titleKey)
    : opIdMatch
      ? t("nav.operationHash", { id: decodeURIComponent(opIdMatch[1]) })
      : wireSerialMatch
        ? `${locale === "ar" ? "السلك" : "Wire"} ${decodeURIComponent(wireSerialMatch[1])}`
        : operatorMatch
          ? decodeURIComponent(operatorMatch[1])
          : stoneMatch
            ? `${locale === "ar" ? "الحجر" : "Stone"} #${decodeURIComponent(stoneMatch[1])}`
            : t("nav.title.dashboard");

  useEffect(() => {
    if (typeof document !== "undefined") {
      document.title = `${currentTitle} | ${config.company_name}`;
    }
  }, [currentTitle, config.company_name]);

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
  const alertsLabel =
    openAlerts > 0
      ? t("nav.header.alertsTitleCount", { count: openAlerts })
      : t("nav.header.alertsTitle");

  return (
    <header
      className={`no-print print:hidden fixed top-0 inset-x-0 bg-surface-container-low/95 backdrop-blur-md border-b border-outline-variant z-40 transition-all duration-200 ease-out shadow-xs pt-[env(safe-area-inset-top)] ${
        desktopSidebarOpen ? "lg:start-[252px]" : "lg:start-0"
      }`}
    >
      {/* Main Top Bar */}
      <div className="h-14 sm:h-16 px-3 sm:px-space-md lg:px-space-lg flex items-center justify-between gap-2 sm:gap-3 min-w-0 overflow-hidden">
        {/* Start: Sidebar Toggle, Brand Mark, Breadcrumb & Wide-Screen Search */}
        <div className="flex items-center gap-2 min-w-0 flex-1 overflow-hidden">
          <button
            type="button"
            aria-label={t("nav.header.toggleSidebar")}
            aria-expanded={desktopSidebarOpen || mobileSidebarOpen}
            title={t("nav.header.toggleSidebar")}
            onClick={onToggleSidebar}
            className="w-9 h-9 rounded-lg bg-surface-container-lowest border border-outline-variant hover:border-secondary/60 hover:bg-surface-container-high flex items-center justify-center text-on-surface shrink-0 transition-colors cursor-pointer"
          >
            <span className="material-symbols-outlined text-[20px] rtl:scale-x-[-1]" aria-hidden="true">
              {desktopSidebarOpen ? "menu_open" : "menu"}
            </span>
          </button>

          <Link
            href="/dashboard"
            className={`shrink-0 ${desktopSidebarOpen ? "lg:hidden" : "inline-flex"}`}
            aria-label={t("nav.title.dashboard")}
          >
            <MaadiLogo size="xs" />
          </Link>

          <div className="flex items-center gap-1.5 min-w-0 flex-1 overflow-hidden">
            <span className="hidden xl:inline text-[11px] font-semibold uppercase tracking-wider text-outline shrink-0">
              {currentSection}
            </span>
            <span className="hidden xl:inline text-outline text-xs shrink-0" aria-hidden="true">/</span>
            <span className="font-headline-sm text-sm sm:text-headline-sm font-semibold text-on-surface truncate block min-w-0">
              {currentTitle}
            </span>
          </div>

          <form
            onSubmit={handleSearchSubmit}
            role="search"
            className="hidden 2xl:block relative w-56 shrink-0"
          >
            <span className="material-symbols-outlined absolute start-2.5 top-1/2 -translate-y-1/2 text-outline text-[16px]" aria-hidden="true">
              search
            </span>
            <input
              ref={searchInputRef}
              type="text"
              aria-label={t("nav.header.searchAria")}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={t("nav.header.searchPlaceholder")}
              className="w-full h-9 ps-8 pe-14 rounded-lg bg-surface-container-lowest border border-outline-variant text-on-surface font-body-sm text-body-sm placeholder:text-outline focus:border-secondary transition-colors"
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery("")}
                aria-label={t("nav.header.clearSearch")}
                className="absolute end-9 top-1/2 -translate-y-1/2 text-outline hover:text-on-surface flex items-center justify-center"
              >
                <span className="material-symbols-outlined text-[14px]">close</span>
              </button>
            )}
            <button
              type="submit"
              className="absolute end-1.5 top-1/2 -translate-y-1/2 font-data-metric text-[10px] text-outline bg-surface-container border border-outline-variant px-1.5 py-0.5 rounded hover:text-on-surface cursor-pointer"
            >
              {t("common.go")}
            </button>
          </form>
        </div>

        {/* End: Filters, Actions, Theme/Lang, Alerts & Sign Out */}
        <div className="flex items-center gap-1.5 shrink-0">
          {/* Mobile / Tablet Filter & Search Drawer Toggle */}
          <button
            type="button"
            onClick={() => setMobileFiltersOpen((v) => !v)}
            aria-label={locale === "ar" ? "البحث والفلاتر" : "Search & Filters"}
            aria-expanded={mobileFiltersOpen}
            className={`lg:hidden relative w-9 h-9 rounded-lg border flex items-center justify-center transition-colors cursor-pointer shrink-0 ${
              mobileFiltersOpen || hasActiveFilters
                ? "bg-secondary/15 border-secondary text-secondary"
                : "bg-surface-container-lowest border-outline-variant text-on-surface-variant hover:text-on-surface"
            }`}
          >
            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
              {mobileFiltersOpen ? "close" : "tune"}
            </span>
            {hasActiveFilters && !mobileFiltersOpen && (
              <span className="absolute -top-0.5 -end-0.5 w-2.5 h-2.5 rounded-full bg-secondary" />
            )}
          </button>

          {/* Desktop Global Filters (lg+) */}
          {showGlobalFilters && (
            <div className="hidden lg:flex items-center gap-1.5 shrink-0">
              {hasActiveFilters && (
                <button
                  type="button"
                  onClick={handleResetFilters}
                  title={t("nav.header.resetFiltersTitle")}
                  className="h-9 px-2 rounded-lg bg-secondary/10 border border-secondary/30 text-secondary text-[11px] font-medium inline-flex items-center gap-1 hover:bg-secondary/20 transition-colors cursor-pointer shrink-0"
                >
                  <span className="material-symbols-outlined text-[15px]">filter_alt_off</span>
                  <span className="hidden 2xl:inline">{t("common.reset")}</span>
                </button>
              )}

              <select
                aria-label={t("nav.header.dateRangeAria")}
                value={currentRange}
                onChange={(e) => updateUrlParam("range", e.target.value)}
                className="bg-surface-container-lowest border border-outline-variant rounded-lg px-2 h-9 max-w-[120px] text-on-surface text-xs focus:border-secondary cursor-pointer"
              >
                <option value="all">{t("common.allDates")}</option>
                <option value="7d">{t("common.last7Days")}</option>
                <option value="30d">{t("common.last30Days")}</option>
                <option value="90d">{t("common.last90Days")}</option>
                <option value="365d">{t("common.last12Months")}</option>
              </select>

              <select
                aria-label={t("nav.header.machineFilterAria")}
                value={currentMachine}
                onChange={(e) => updateUrlParam("machine", e.target.value)}
                className="bg-surface-container-lowest border border-outline-variant rounded-lg px-2 h-9 max-w-[120px] text-on-surface text-xs focus:border-secondary cursor-pointer"
              >
                <option value="all">{t("common.allSaws")}</option>
                {machines.map((m) => (
                  <option key={m} value={m}>
                    {m}
                  </option>
                ))}
              </select>
            </div>
          )}

          {canUpload && (
            <Link
              href="/dashboard/upload"
              title={t("nav.header.importLog")}
              className="hidden sm:inline-flex h-9 px-2.5 2xl:px-3 bg-secondary text-on-secondary rounded-lg text-xs items-center gap-1.5 hover:bg-secondary-fixed transition-colors font-semibold shadow-xs shrink-0"
            >
              <span className="material-symbols-outlined text-[17px]" aria-hidden="true">cloud_upload</span>
              <span className="hidden 2xl:inline">{t("nav.header.importLog")}</span>
            </Link>
          )}

          {onOpenCommandPalette && (
            <button
              type="button"
              onClick={onOpenCommandPalette}
              title={t("nav.header.quickJumpTitle")}
              aria-label={t("nav.header.quickJumpAria")}
              className="hidden md:inline-flex h-9 px-2 rounded-lg bg-surface-container-lowest border border-outline-variant hover:border-secondary/60 hover:bg-surface-container-high text-on-surface-variant hover:text-on-surface items-center gap-1 text-xs font-medium transition-colors cursor-pointer shrink-0"
            >
              <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                bolt
              </span>
              <kbd className="hidden xl:inline font-mono text-[10px] text-outline" dir="ltr">Ctrl+K</kbd>
            </button>
          )}

          {/* Language Switcher (EN / عربي) */}
          <LanguageSwitcher variant="header" />

          {/* Text Size / Readability Scale (md+) */}
          <div className="hidden md:inline-flex shrink-0">
            <ReadabilityToggle />
          </div>

          {/* Light / Dark Mode Toggle */}
          <ThemeToggle />

          {/* Smart Alert Center Drawer Trigger */}
          <button
            type="button"
            onClick={onOpenAlerts}
            title={alertsLabel}
            aria-label={alertsLabel}
            className="relative w-9 h-9 rounded-lg bg-surface-container-lowest border border-outline-variant flex items-center justify-center text-on-surface-variant hover:text-on-surface hover:border-secondary/60 transition-colors cursor-pointer shrink-0"
          >
            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
              {criticalAlerts > 0 ? "notifications_active" : "notifications"}
            </span>
            {openAlerts > 0 && (
              <span
                className={`absolute -top-1 -end-1 min-w-4 h-4 px-1 rounded-full text-[9.5px] font-bold font-data-metric flex items-center justify-center ${
                  criticalAlerts > 0
                    ? "bg-error text-on-error"
                    : "bg-warning text-on-warning"
                }`}
              >
                {openAlerts > 99 ? "99+" : openAlerts}
              </span>
            )}
          </button>

          <div className="hidden sm:block h-5 w-px bg-outline-variant mx-0.5 shrink-0" />

          <div className="flex items-center gap-2 shrink-0">
            <div className="text-end hidden 2xl:block">
              <div className="font-headline-sm text-[12px] leading-tight text-on-surface max-w-[140px] truncate">
                {profile.full_name || profile.email}
              </div>
              <div className="font-label-sm text-[10px] uppercase text-secondary">
                {translateRole(profile.role, locale)}
              </div>
            </div>
            <form action={signOutAction}>
              <button
                type="submit"
                title={t("common.signOut")}
                aria-label={t("common.signOut")}
                className="h-9 px-2 2xl:px-2.5 rounded-lg bg-surface-container-lowest border border-outline-variant flex items-center gap-1 text-on-surface-variant hover:text-error hover:border-error transition-colors font-label-sm text-[10px] uppercase cursor-pointer shrink-0"
              >
                <span className="material-symbols-outlined text-[16px] rtl:rotate-180">logout</span>
                <span className="hidden 2xl:inline">{t("common.signOut")}</span>
              </button>
            </form>
          </div>
        </div>
      </div>

      {/* Collapsible Mobile / Tablet Filter & Search Bar (< lg) */}
      {mobileFiltersOpen && (
        <div className="lg:hidden border-t border-outline-variant/60 bg-surface-container px-3 py-2.5 space-y-2 shadow-md">
          <form
            onSubmit={(e) => {
              handleSearchSubmit(e);
              setMobileFiltersOpen(false);
            }}
            role="search"
            className="relative"
          >
            <span className="material-symbols-outlined absolute start-2.5 top-1/2 -translate-y-1/2 text-outline text-[16px]" aria-hidden="true">
              search
            </span>
            <input
              type="text"
              aria-label={t("nav.header.searchAria")}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={t("nav.header.searchPlaceholder")}
              className="w-full h-9 ps-8 pe-14 rounded-lg bg-surface-container-lowest border border-outline-variant text-on-surface text-xs placeholder:text-outline focus:border-secondary"
            />
            <button
              type="submit"
              className="absolute end-1.5 top-1/2 -translate-y-1/2 text-[11px] font-semibold bg-secondary text-on-secondary px-2 py-0.5 rounded cursor-pointer"
            >
              {t("common.go")}
            </button>
          </form>

          {showGlobalFilters && (
            <div className="grid grid-cols-2 gap-2">
              <select
                aria-label={t("nav.header.dateRangeAria")}
                value={currentRange}
                onChange={(e) => updateUrlParam("range", e.target.value)}
                className="w-full bg-surface-container-lowest border border-outline-variant rounded-lg px-2.5 h-9 text-on-surface text-xs"
              >
                <option value="all">{t("common.allDates")}</option>
                <option value="7d">{t("common.last7Days")}</option>
                <option value="30d">{t("common.last30Days")}</option>
                <option value="90d">{t("common.last90Days")}</option>
                <option value="365d">{t("common.last12Months")}</option>
              </select>

              <select
                aria-label={t("nav.header.machineFilterAria")}
                value={currentMachine}
                onChange={(e) => updateUrlParam("machine", e.target.value)}
                className="w-full bg-surface-container-lowest border border-outline-variant rounded-lg px-2.5 h-9 text-on-surface text-xs"
              >
                <option value="all">{t("common.allSaws")}</option>
                {machines.map((m) => (
                  <option key={m} value={m}>
                    {m}
                  </option>
                ))}
              </select>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
            <div className="flex items-center gap-2">
              {canUpload && (
                <Link
                  href="/dashboard/upload"
                  onClick={() => setMobileFiltersOpen(false)}
                  className="h-8 px-3 bg-secondary text-on-secondary rounded-lg text-xs inline-flex items-center gap-1.5 font-semibold"
                >
                  <span className="material-symbols-outlined text-[15px]" aria-hidden="true">cloud_upload</span>
                  <span>{t("nav.header.importLog")}</span>
                </Link>
              )}
              <ReadabilityToggle />
            </div>

            {hasActiveFilters && (
              <button
                type="button"
                onClick={() => {
                  handleResetFilters();
                  setMobileFiltersOpen(false);
                }}
                className="h-8 px-2.5 rounded-lg bg-secondary/10 border border-secondary/30 text-secondary text-xs font-medium inline-flex items-center gap-1 cursor-pointer"
              >
                <span className="material-symbols-outlined text-[14px]">filter_alt_off</span>
                <span>{t("common.reset")}</span>
              </button>
            )}
          </div>
        </div>
      )}
    </header>
  );
}
