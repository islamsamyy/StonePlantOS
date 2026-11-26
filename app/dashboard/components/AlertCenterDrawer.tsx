"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import type { AlertCategory, SmartAlert } from "@/lib/alert-center";

const SNOOZE_KEY = "wirecut:snoozed-alerts-v1";
const SNOOZE_TTL_MS = 12 * 3600 * 1000; // 12-hour shift snooze

type SnoozeMap = Record<string, number>;

const CATEGORY_META: Record<
  AlertCategory,
  { label: string; icon: string }
> = {
  maintenance: { label: "PM", icon: "build" },
  wire: { label: "Wires", icon: "line_weight" },
  orders: { label: "Orders", icon: "receipt_long" },
  inventory: { label: "Stock", icon: "inventory_2" },
  data_quality: { label: "Data", icon: "rule" },
};

function readSnoozedMap(): SnoozeMap {
  if (typeof window === "undefined") return {};
  try {
    const raw = window.localStorage.getItem(SNOOZE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as SnoozeMap;
    const now = Date.now();
    const cleaned: SnoozeMap = {};
    for (const [id, expiresAt] of Object.entries(parsed)) {
      if (typeof expiresAt === "number" && expiresAt > now) {
        cleaned[id] = expiresAt;
      }
    }
    return cleaned;
  } catch {
    return {};
  }
}

function writeSnoozedMap(map: SnoozeMap) {
  try {
    window.localStorage.setItem(SNOOZE_KEY, JSON.stringify(map));
  } catch {
    // Ignore storage quota errors
  }
}

function snoozeAlertInMap(current: SnoozeMap, id: string): SnoozeMap {
  const next = { ...current, [id]: Date.now() + SNOOZE_TTL_MS };
  writeSnoozedMap(next);
  return next;
}

export default function AlertCenterDrawer({
  open,
  onClose,
  alerts,
}: {
  open: boolean;
  onClose: () => void;
  alerts: SmartAlert[];
}) {
  const [activeCategory, setActiveCategory] = useState<AlertCategory | "all">(
    "all"
  );
  const [showSnoozed, setShowSnoozed] = useState(false);
  const [snoozedMap, setSnoozedMap] = useState<SnoozeMap>({});

  useEffect(() => {
    if (open) {
      queueMicrotask(() => setSnoozedMap(readSnoozedMap()));
    }
  }, [open]);

  const activeAlerts = useMemo(() => {
    return alerts.filter((a) => !snoozedMap[a.id]);
  }, [alerts, snoozedMap]);

  const snoozedCount = alerts.length - activeAlerts.length;

  const displayedAlerts = useMemo(() => {
    const base = showSnoozed ? alerts : activeAlerts;
    if (activeCategory === "all") return base;
    return base.filter((a) => a.category === activeCategory);
  }, [alerts, activeAlerts, showSnoozed, activeCategory]);

  const categoryCounts = useMemo(() => {
    const counts: Record<AlertCategory, number> = {
      maintenance: 0,
      wire: 0,
      orders: 0,
      inventory: 0,
      data_quality: 0,
    };
    const base = showSnoozed ? alerts : activeAlerts;
    for (const a of base) {
      counts[a.category] += 1;
    }
    return counts;
  }, [alerts, activeAlerts, showSnoozed]);

  const criticalCount = activeAlerts.filter(
    (a) => a.severity === "critical"
  ).length;
  const warningCount = activeAlerts.filter(
    (a) => a.severity === "warning"
  ).length;

  const handleSnooze = (id: string) => {
    setSnoozedMap((prev) => snoozeAlertInMap(prev, id));
  };

  const handleRestoreAll = () => {
    setSnoozedMap({});
    writeSnoozedMap({});
  };

  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Smart Alert Center"
      className="fixed inset-0 z-[70] flex justify-end bg-black/55 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md h-full bg-surface-container border-l border-outline-variant shadow-2xl flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-5 py-4 border-b border-outline-variant bg-surface-container-low flex items-center justify-between gap-3 shrink-0">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span
                className="material-symbols-outlined text-secondary text-[20px]"
                aria-hidden="true"
              >
                notifications_active
              </span>
              <h2 className="font-headline-sm text-base font-bold text-on-surface truncate">
                Smart Alert Center
              </h2>
            </div>
            <p className="text-xs text-outline mt-0.5">
              Unified plant inbox: PM, Wires, Stock, Orders &amp; Data Quality
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Alert Center"
            className="w-8 h-8 rounded-lg bg-surface-container border border-outline-variant hover:border-secondary text-on-surface-variant hover:text-on-surface flex items-center justify-center cursor-pointer"
          >
            <span className="material-symbols-outlined text-[18px]">close</span>
          </button>
        </div>

        {/* Severity Summary Strip */}
        <div className="px-5 py-2.5 border-b border-outline-variant/60 bg-surface-container-lowest/60 flex items-center justify-between gap-2 text-xs shrink-0">
          <div className="flex items-center gap-2">
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-error/15 text-error font-semibold font-mono">
              <span className="w-1.5 h-1.5 rounded-full bg-error" />
              {criticalCount} Critical
            </span>
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-warning-container text-warning font-semibold font-mono">
              <span className="w-1.5 h-1.5 rounded-full bg-warning" />
              {warningCount} Warning
            </span>
          </div>
          {snoozedCount > 0 && (
            <button
              type="button"
              onClick={() => setShowSnoozed((prev) => !prev)}
              className="text-[11px] font-medium text-secondary hover:underline cursor-pointer"
            >
              {showSnoozed ? "Hide snoozed" : `Show ${snoozedCount} snoozed`}
            </button>
          )}
        </div>

        {/* Category Filter Pills */}
        <div className="px-4 py-2.5 border-b border-outline-variant/60 flex items-center gap-1.5 overflow-x-auto shrink-0">
          <button
            type="button"
            onClick={() => setActiveCategory("all")}
            className={`px-2.5 py-1 rounded-lg text-xs font-semibold whitespace-nowrap transition-colors cursor-pointer ${
              activeCategory === "all"
                ? "bg-secondary text-on-secondary"
                : "bg-surface-container-low text-on-surface-variant hover:bg-surface-container-high"
            }`}
          >
            All ({showSnoozed ? alerts.length : activeAlerts.length})
          </button>
          {(Object.keys(CATEGORY_META) as AlertCategory[]).map((cat) => {
            const meta = CATEGORY_META[cat];
            const count = categoryCounts[cat];
            const isSelected = activeCategory === cat;
            return (
              <button
                key={cat}
                type="button"
                onClick={() => setActiveCategory(cat)}
                className={`px-2.5 py-1 rounded-lg text-xs font-semibold whitespace-nowrap flex items-center gap-1 transition-colors cursor-pointer ${
                  isSelected
                    ? "bg-secondary text-on-secondary"
                    : "bg-surface-container-low text-on-surface-variant hover:bg-surface-container-high"
                }`}
              >
                <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
                  {meta.icon}
                </span>
                <span>{meta.label}</span>
                {count > 0 && (
                  <span className="font-mono text-[10.5px] opacity-85">
                    ({count})
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {/* Alert Feed */}
        <div className="flex-1 overflow-y-auto p-4 space-y-2.5">
          {displayedAlerts.length === 0 ? (
            <div className="py-12 px-4 text-center space-y-2">
              <span
                className="material-symbols-outlined text-tertiary text-[36px]"
                aria-hidden="true"
              >
                verified
              </span>
              <div className="text-sm font-semibold text-on-surface">
                All Clear in This View
              </div>
              <p className="text-xs text-outline">
                No active alerts match the selected category.
              </p>
            </div>
          ) : (
            displayedAlerts.map((alert) => {
              const isSnoozed = Boolean(snoozedMap[alert.id]);
              const catMeta = CATEGORY_META[alert.category];
              const sevStyle =
                alert.severity === "critical"
                  ? "border-error/45 bg-error/8"
                  : alert.severity === "warning"
                    ? "border-warning/40 bg-warning-container"
                    : "border-secondary/35 bg-secondary/8";
              const dotColor =
                alert.severity === "critical"
                  ? "text-error"
                  : alert.severity === "warning"
                    ? "text-warning"
                    : "text-secondary";

              return (
                <div
                  key={alert.id}
                  className={`rounded-xl border p-3.5 transition-colors ${sevStyle} ${
                    isSnoozed ? "opacity-55" : ""
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-start gap-2.5 min-w-0">
                      <span
                        className={`material-symbols-outlined text-[18px] mt-0.5 shrink-0 ${dotColor}`}
                        aria-hidden="true"
                      >
                        {catMeta.icon}
                      </span>
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="text-[13px] font-semibold text-on-surface leading-snug">
                            {alert.title}
                          </span>
                          {alert.badge && (
                            <span className="px-1.5 py-0.5 rounded bg-surface-container-lowest/80 border border-outline-variant/60 font-mono text-[10px] text-on-surface-variant">
                              {alert.badge}
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-on-surface-variant mt-1 leading-relaxed">
                          {alert.detail}
                        </p>
                      </div>
                    </div>
                  </div>

                  <div className="mt-2.5 pt-2 border-t border-outline-variant/30 flex items-center justify-between gap-2">
                    <Link
                      href={alert.href}
                      onClick={onClose}
                      className="inline-flex items-center gap-1 text-xs font-semibold text-secondary hover:underline"
                    >
                      <span>Inspect &amp; Resolve</span>
                      <span className="material-symbols-outlined text-[14px]">
                        arrow_forward
                      </span>
                    </Link>
                    {!isSnoozed && (
                      <button
                        type="button"
                        onClick={() => handleSnooze(alert.id)}
                        title="Snooze for this 12h shift"
                        className="text-[11px] font-medium text-outline hover:text-on-surface flex items-center gap-1 cursor-pointer"
                      >
                        <span className="material-symbols-outlined text-[14px]">
                          snooze
                        </span>
                        <span>Snooze 12h</span>
                      </button>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* Footer */}
        <div className="px-4 py-3 border-t border-outline-variant bg-surface-container-low flex items-center justify-between gap-2 text-xs shrink-0">
          <div className="flex items-center gap-3">
            <Link
              href="/dashboard/data-quality"
              onClick={onClose}
              className="text-on-surface-variant hover:text-secondary font-medium"
            >
              Data Quality
            </Link>
            <Link
              href="/dashboard/maintenance"
              onClick={onClose}
              className="text-on-surface-variant hover:text-secondary font-medium"
            >
              PM Schedule
            </Link>
          </div>
          {snoozedCount > 0 && (
            <button
              type="button"
              onClick={handleRestoreAll}
              className="text-outline hover:text-on-surface font-medium cursor-pointer"
            >
              Clear snoozed
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
