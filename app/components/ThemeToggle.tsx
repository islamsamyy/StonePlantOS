"use client";

import { useTheme } from "./ThemeProvider";

interface ThemeToggleProps {
  variant?: "icon" | "pill";
  className?: string;
}

export default function ThemeToggle({
  variant = "icon",
  className = "",
}: ThemeToggleProps) {
  const { theme, toggleTheme } = useTheme();
  const isLight = theme === "light";

  if (variant === "pill") {
    return (
      <button
        type="button"
        onClick={toggleTheme}
        aria-label={`Switch to ${isLight ? "Dark" : "Light"} Mode (Alt+T)`}
        title={`Switch to ${isLight ? "Dark" : "Light"} Mode (Alt+T)`}
        className={`inline-flex items-center gap-2 px-2.5 py-1.5 rounded-lg bg-surface-container border border-outline-variant hover:border-secondary/60 hover:bg-surface-container-high text-on-surface text-xs font-medium transition-colors cursor-pointer shadow-xs ${className}`}
      >
        <span
          className="material-symbols-outlined text-[16px] text-secondary"
          aria-hidden="true"
        >
          {isLight ? "dark_mode" : "light_mode"}
        </span>
        <span>{isLight ? "Dark Mode" : "Light Mode"}</span>
      </button>
    );
  }

  return (
    <button
      type="button"
      onClick={toggleTheme}
      aria-label={`Switch to ${isLight ? "Dark" : "Light"} Mode (Alt+T)`}
      title={`Switch to ${isLight ? "Dark" : "Light"} Mode (Alt+T)`}
      className={`w-9 h-9 rounded-lg bg-surface-container-lowest border border-outline-variant hover:border-secondary/60 hover:bg-surface-container-high flex items-center justify-center text-on-surface-variant hover:text-secondary transition-colors cursor-pointer shrink-0 ${className}`}
    >
      <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
        {isLight ? "dark_mode" : "light_mode"}
      </span>
    </button>
  );
}
