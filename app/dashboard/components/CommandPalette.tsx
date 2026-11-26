"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import type { UserRole } from "@/lib/auth";
import { usePlatformConfig } from "@/app/components/PlatformConfigProvider";
import { isModuleEnabled } from "@/lib/platform-config";

interface CommandItem {
  id: string;
  label: string;
  section: string;
  href: string;
  icon: string;
  keywords: string;
  roles?: UserRole[];
}

const COMMAND_ITEMS: CommandItem[] = [
  { id: "dash", label: "Multi-Wire Production Dashboard", section: "Production", href: "/dashboard", icon: "dashboard", keywords: "home overview kpi summary" },
  { id: "ops", label: "Operations & Cut Tracking", section: "Production", href: "/dashboard/operations", icon: "precision_manufacturing", keywords: "cuts slabs blocks jobs" },
  { id: "live", label: "Live Jobs Telemetry", section: "Production", href: "/dashboard/live-jobs", icon: "timelapse", keywords: "realtime active running saw" },
  { id: "wires", label: "Wires & Diamond Wear", section: "Production", href: "/dashboard/wires", icon: "line_weight", keywords: "beads consumption life predictor" },
  { id: "stones", label: "Stones & Block Performance", section: "Production", href: "/dashboard/stones", icon: "view_in_ar", keywords: "marble granite hardness speed" },
  { id: "operators", label: "Machine Operators", section: "Production", href: "/dashboard/operators", icon: "badge", keywords: "staff shifts crew" },
  { id: "oplog", label: "Operator Shift Handover Log", section: "Production", href: "/dashboard/operator-log", icon: "assignment_ind", keywords: "handover notes shift" },
  { id: "scorecard", label: "Executive KPI Scorecard & SPC", section: "Analytics", href: "/dashboard/kpi-scorecard", icon: "analytics", keywords: "oee mtbf mttr cpk spc otd kerf" },
  { id: "health", label: "Machine Health & Predictive", section: "Analytics", href: "/dashboard/machine-health", icon: "monitoring", keywords: "current vibration motor wear" },
  { id: "energy", label: "Energy & Power Analytics", section: "Analytics", href: "/dashboard/energy", icon: "bolt", keywords: "kwh electricity power factor" },
  { id: "downtime", label: "Downtime & Stoppage Analysis", section: "Analytics", href: "/dashboard/downtime", icon: "warning", keywords: "stops idle gaps failures" },
  { id: "or", label: "OR Suite & Scheduler", section: "Optimization", href: "/dashboard/optimization", icon: "hub", keywords: "operations research yield knapsack gantt quote eoq forecast monte carlo" },
  { id: "yard", label: "Block Yard & Slab Stock", section: "ERP", href: "/dashboard/block-yard", icon: "warehouse", keywords: "quarry raw blocks bundles finished goods" },
  { id: "inv", label: "Inventory & Spares", section: "ERP", href: "/dashboard/inventory", icon: "inventory_2", keywords: "stock warehouse locations movements" },
  { id: "maint", label: "Preventive Maintenance & PM", section: "ERP", href: "/dashboard/maintenance", icon: "build", keywords: "pm tasks overdue work orders" },
  { id: "cost", label: "Wire Cutting Cost Analysis", section: "ERP", href: "/dashboard/costing", icon: "request_quote", keywords: "margin profit usd egp cost per m2", roles: ["admin", "accountant", "supervisor"] },
  { id: "orders", label: "Customer Orders & Print Sheets", section: "ERP", href: "/dashboard/orders", icon: "receipt_long", keywords: "sales dispatch qc print", roles: ["admin", "accountant", "supervisor"] },
  { id: "upload", label: "Upload Log & CSV ETL", section: "Data", href: "/dashboard/upload", icon: "upload_file", keywords: "import ingest file", roles: ["admin", "supervisor", "operator"] },
  { id: "imports", label: "Import History", section: "Data", href: "/dashboard/import-history", icon: "history", keywords: "batches uploads" },
  { id: "dq", label: "Data Quality & Anomalies", section: "Data", href: "/dashboard/data-quality", icon: "rule", keywords: "checks alerts validation" },
  { id: "users", label: "Users & Roles", section: "Admin", href: "/dashboard/users", icon: "manage_accounts", keywords: "permissions access", roles: ["admin", "supervisor"] },
  { id: "audit", label: "Security & Audit Log", section: "Admin", href: "/dashboard/audit-log", icon: "policy", keywords: "diff history changes", roles: ["admin", "supervisor"] },
  { id: "settings", label: "Platform Settings Control Center", section: "Admin", href: "/dashboard/settings", icon: "settings", keywords: "branding theme currency shifts machines", roles: ["admin", "supervisor"] },
];

export default function CommandPalette({
  open,
  onClose,
  userRole = "viewer",
}: {
  open: boolean;
  onClose: () => void;
  userRole?: UserRole;
}) {
  const router = useRouter();
  const { config } = usePlatformConfig();
  const [query, setQuery] = useState("");
  const [activeIndex, setActiveIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  const visibleItems = useMemo(() => {
    const allowed = COMMAND_ITEMS.filter(
      (item) =>
        (!item.roles || item.roles.includes(userRole)) &&
        isModuleEnabled(item.href, config.feature_flags) &&
        (item.href !== "/dashboard/operator-log" ||
          config.feature_flags.enable_operator_shift_logs)
    );
    const q = query.trim().toLowerCase();
    if (!q) return allowed;
    return allowed.filter(
      (item) =>
        item.label.toLowerCase().includes(q) ||
        item.section.toLowerCase().includes(q) ||
        item.keywords.toLowerCase().includes(q)
    );
  }, [query, userRole, config.feature_flags]);

  useEffect(() => {
    if (open) {
      queueMicrotask(() => {
        setQuery("");
        setActiveIndex(0);
        inputRef.current?.focus();
      });
    }
  }, [open]);

  if (!open) return null;

  const safeIndex = Math.min(activeIndex, Math.max(0, visibleItems.length - 1));

  const handleSelect = (href: string) => {
    onClose();
    router.push(href);
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setActiveIndex((prev) => (prev + 1) % Math.max(1, visibleItems.length));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActiveIndex((prev) =>
        prev - 1 < 0 ? Math.max(0, visibleItems.length - 1) : prev - 1
      );
    } else if (e.key === "Enter" && visibleItems[safeIndex]) {
      e.preventDefault();
      handleSelect(visibleItems[safeIndex].href);
    } else if (e.key === "Escape") {
      e.preventDefault();
      onClose();
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Quick Jump Command Palette"
      className="fixed inset-0 z-[70] flex items-start justify-center pt-[12vh] px-4 bg-black/60 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        className="w-full max-w-xl rounded-2xl bg-surface-container border border-outline-variant shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
        onKeyDown={handleKeyDown}
      >
        <div className="flex items-center gap-3 px-4 py-3 border-b border-outline-variant bg-surface-container-low">
          <span className="material-symbols-outlined text-secondary text-[20px]" aria-hidden="true">
            search
          </span>
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setActiveIndex(0);
            }}
            placeholder="Jump to module, KPI, OR tool, or setting..."
            className="flex-1 bg-transparent text-on-surface text-[15px] placeholder:text-outline focus:outline-none"
          />
          <kbd className="px-1.5 py-0.5 rounded bg-surface-container-high border border-outline-variant text-[11px] font-mono text-outline">
            ESC
          </kbd>
        </div>

        <div className="max-h-[55vh] overflow-y-auto p-2 space-y-0.5">
          {visibleItems.length === 0 ? (
            <div className="py-8 text-center text-sm text-outline">
              No matching modules for &ldquo;{query}&rdquo;
            </div>
          ) : (
            visibleItems.map((item, idx) => {
              const selected = idx === safeIndex;
              return (
                <button
                  key={item.id}
                  type="button"
                  onMouseEnter={() => setActiveIndex(idx)}
                  onClick={() => handleSelect(item.href)}
                  className={`w-full flex items-center justify-between gap-3 px-3 py-2.5 rounded-xl text-left transition-colors cursor-pointer ${
                    selected
                      ? "bg-primary-container/20 text-on-surface border border-secondary/40"
                      : "text-on-surface-variant hover:bg-surface-container-high border border-transparent"
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span
                      className={`material-symbols-outlined text-[19px] shrink-0 ${
                        selected ? "text-secondary" : "text-outline"
                      }`}
                      aria-hidden="true"
                    >
                      {item.icon}
                    </span>
                    <span className="text-[14px] font-medium truncate">
                      {item.label}
                    </span>
                  </div>
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-outline shrink-0">
                    {item.section}
                  </span>
                </button>
              );
            })
          )}
        </div>

        <div className="px-4 py-2 border-t border-outline-variant bg-surface-container-low/80 flex items-center justify-between text-[11px] text-outline">
          <div className="flex items-center gap-3">
            <span>↑↓ Navigate</span>
            <span>↵ Open</span>
          </div>
          <span className="font-mono">Ctrl+K</span>
        </div>
      </div>
    </div>
  );
}
