"use client";

import { useSyncExternalStore } from "react";
import { useLocale } from "./LocaleProvider";

export type TextScale = "compact" | "default" | "large";

const STORAGE_KEY = "wirecut:text-scale";
const ORDER: TextScale[] = ["compact", "default", "large"];

const BADGES: Record<TextScale, string> = {
  compact: "A-",
  default: "A",
  large: "A+",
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
  const { t } = useLocale();

  const cycleScale = () => {
    const idx = ORDER.indexOf(scale);
    const next = ORDER[(idx + 1) % ORDER.length];
    setTextScale(next);
  };

  const title =
    scale === "compact"
      ? t("common.textScaleCompact")
      : scale === "large"
        ? t("common.textScaleLarge")
        : t("common.textScaleDefault");

  return (
    <button
      type="button"
      onClick={cycleScale}
      title={title}
      aria-label={title}
      dir="ltr"
      className="h-9 min-w-9 px-2 rounded-lg bg-surface-container-lowest border border-outline-variant hover:border-secondary/60 hover:bg-surface-container-high text-on-surface-variant hover:text-on-surface flex items-center justify-center font-headline-sm text-xs font-bold tracking-tight transition-colors cursor-pointer shrink-0"
    >
      {BADGES[scale]}
    </button>
  );
}
