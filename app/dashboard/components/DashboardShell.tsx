"use client";

import { useEffect, useState, type ReactNode } from "react";
import { usePathname } from "next/navigation";
import type { UserProfile } from "@/lib/auth";
import type { SmartAlert } from "@/lib/alert-center";
import Sidebar from "./Sidebar";
import Header from "./Header";
import CommandPalette from "./CommandPalette";
import AlertCenterDrawer from "./AlertCenterDrawer";
import WireBreakRealtimeBanner from "./WireBreakRealtimeBanner";
import PwaOfflineManager from "@/app/components/PwaOfflineManager";
import { useLocale } from "@/app/components/LocaleProvider";

const STORAGE_KEY = "wirecut:sidebar-open";

export default function DashboardShell({
  profile,
  openAlerts,
  criticalAlerts = 0,
  smartAlerts = [],
  machines,
  machineCount,
  totalOperations,
  dqScorePct,
  children,
}: {
  profile: UserProfile;
  openAlerts: number;
  criticalAlerts?: number;
  smartAlerts?: SmartAlert[];
  machines: string[];
  machineCount: number;
  totalOperations: number;
  dqScorePct: number | null;
  children: ReactNode;
}) {
  const pathname = usePathname();
  const { t } = useLocale();
  const isChromelessMode =
    pathname === "/dashboard/wallboard" ||
    pathname.endsWith("/print") ||
    pathname.includes("/reports/") && pathname.includes("/print");
  const [desktopOpen, setDesktopOpen] = useState(true);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [alertsOpen, setAlertsOpen] = useState(false);

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(STORAGE_KEY);
      if (saved === "false") {
        // Defer state sync after mount to avoid hydration mismatch
        queueMicrotask(() => setDesktopOpen(false));
      }
    } catch {
      // Ignore storage errors
    }

    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setPaletteOpen((prev) => !prev);
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "b") {
        e.preventDefault();
        if (window.innerWidth < 1024) {
          setMobileOpen((prev) => !prev);
        } else {
          setDesktopOpen((prev) => {
            const next = !prev;
            try {
              window.localStorage.setItem(STORAGE_KEY, String(next));
            } catch {
              // Ignore
            }
            return next;
          });
        }
      } else if (e.key === "Escape") {
        setMobileOpen(false);
        setPaletteOpen(false);
        setAlertsOpen(false);
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  const handleToggleSidebar = () => {
    if (typeof window !== "undefined" && window.innerWidth < 1024) {
      setMobileOpen((prev) => !prev);
      return;
    }
    setDesktopOpen((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem(STORAGE_KEY, String(next));
      } catch {
        // Ignore
      }
      return next;
    });
  };

  const handleCloseSidebar = () => {
    if (typeof window !== "undefined" && window.innerWidth < 1024) {
      setMobileOpen(false);
      return;
    }
    setDesktopOpen(false);
    try {
      window.localStorage.setItem(STORAGE_KEY, "false");
    } catch {
      // Ignore
    }
  };

  const isPrintRoute =
    pathname.endsWith("/print") ||
    (pathname.includes("/reports/") && pathname.includes("/print"));

  if (isChromelessMode) {
    return (
      <div className="min-h-screen bg-surface text-on-surface">
        {!isPrintRoute && <WireBreakRealtimeBanner userRole={profile.role} />}
        <div id="main-content" tabIndex={-1} className="min-h-screen focus:outline-none">
          {children}
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-surface text-on-surface">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:start-3 focus:z-[60] focus:px-4 focus:py-2 focus:rounded-lg focus:bg-secondary focus:text-on-secondary focus:font-semibold focus:shadow-lg"
      >
        {t("common.skipToMain")}
      </a>

      <Sidebar
        userRole={profile.role}
        machineCount={machineCount}
        totalOperations={totalOperations}
        dqScorePct={dqScorePct}
        desktopOpen={desktopOpen}
        mobileOpen={mobileOpen}
        onCloseMobile={() => setMobileOpen(false)}
        onCollapse={handleCloseSidebar}
      />

      <Header
        profile={profile}
        openAlerts={openAlerts}
        criticalAlerts={criticalAlerts}
        machines={machines}
        desktopSidebarOpen={desktopOpen}
        mobileSidebarOpen={mobileOpen}
        onToggleSidebar={handleToggleSidebar}
        onOpenCommandPalette={() => setPaletteOpen(true)}
        onOpenAlerts={() => setAlertsOpen(true)}
      />

      <CommandPalette
        open={paletteOpen}
        onClose={() => setPaletteOpen(false)}
        userRole={profile.role}
      />

      <AlertCenterDrawer
        open={alertsOpen}
        onClose={() => setAlertsOpen(false)}
        alerts={smartAlerts}
      />

      <div
        id="main-content"
        tabIndex={-1}
        className={`pt-[calc(3.5rem+env(safe-area-inset-top))] sm:pt-[calc(4rem+env(safe-area-inset-top))] min-h-screen bg-surface focus:outline-none transition-[padding] duration-200 ease-out overflow-x-clip ${
          desktopOpen ? "lg:ps-[252px]" : "lg:ps-0"
        }`}
      >
        <PwaOfflineManager />
        <WireBreakRealtimeBanner userRole={profile.role} />
        {children}
      </div>
    </div>
  );
}
