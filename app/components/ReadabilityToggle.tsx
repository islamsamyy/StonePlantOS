"use client";

import { useSyncExternalStore } from "react";

export type TextScale = "compact" | "default" | "large";

const STORAGE_KEY = "wirecut:text-scale";
const ORDER: TextScale[] = ["compact", "default", "large"];

const LABELS: Record<TextScale, { badge: string; title: string }> = {
  compact: { badge: "A-", title: "Text size: Compact (click to switch to Standard)" },
  default: { badge: "A", title: "Text size: Standard (click to switch to Large)" },
  large: { badge: "A+", title: "Text size: Large / High Readability (click to switch to Compact)" },
};

const listeners = new Set<() => void>();

function subscribe(cb: () => void) {
  listeners.add(cb);
  return () => listeners.delete(cb);
}

function getSnapshot(): TextScale {
  if (typeof document === "undefined") return "default";
  const attr = document.documentElement.getAttribute("data-text-scale");
  if (attr === "compact" || attr === "default" || attr === "large") return attr;
  return "default";
}

function getServerSnapshot(): TextScale {
  return "default";
}

export function setTextScale(next: TextScale) {
  if (typeof document !== "undefined") {
    document.documentElement.setAttribute("data-text-scale", next);
  }
  try {
    window.localStorage.setItem(STORAGE_KEY, next);
  } catch {
    // Ignore storage quota errors
  }
  for (const cb of listeners) cb();
}

export default function ReadabilityToggle() {
  const scale = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);

  const cycleScale = () => {
    const idx = ORDER.indexOf(scale);
    const next = ORDER[(idx + 1) % ORDER.length];
    setTextScale(next);
  };

  const meta = LABELS[scale];

  return (
    <button
      type="button"
      onClick={cycleScale}
      title={meta.title}
      aria-label={meta.title}
      className="h-9 min-w-9 px-2 rounded-lg bg-surface-container-lowest border border-outline-variant hover:border-secondary/60 hover:bg-surface-container-high text-on-surface-variant hover:text-on-surface flex items-center justify-center font-headline-sm text-xs font-bold tracking-tight transition-colors cursor-pointer shrink-0"
    >
      {meta.badge}
    </button>
  );
}
