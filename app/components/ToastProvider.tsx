"use client";

import {
  createContext,
  useCallback,
  useContext,
  useState,
  type ReactNode,
} from "react";
import { useLocale } from "./LocaleProvider";

export type ToastVariant = "success" | "error" | "warning" | "info";

interface ToastItem {
  id: string;
  title: string;
  variant: ToastVariant;
}

interface ToastContextValue {
  pushToast: (title: string, variant?: ToastVariant) => void;
}

const ToastContext = createContext<ToastContextValue>({
  pushToast: () => {},
});

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const { l } = useLocale();

  const dismiss = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const pushToast = useCallback(
    (title: string, variant: ToastVariant = "info") => {
      const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      setToasts((prev) => [...prev.slice(-4), { id, title, variant }]);
      window.setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, 4500);
    },
    []
  );

  const variantClasses: Record<ToastVariant, string> = {
    success: "bg-surface-container border-tertiary/60 text-on-surface",
    error: "bg-error-container border-error/70 text-on-error-container",
    warning: "bg-surface-container border-warning/70 text-on-surface",
    info: "bg-surface-container border-secondary/60 text-on-surface",
  };

  const variantIcon: Record<ToastVariant, { icon: string; color: string }> = {
    success: { icon: "check_circle", color: "text-tertiary" },
    error: { icon: "error", color: "text-error" },
    warning: { icon: "warning", color: "text-warning" },
    info: { icon: "info", color: "text-secondary" },
  };

  return (
    <ToastContext.Provider value={{ pushToast }}>
      {children}
      {toasts.length > 0 && (
        <div
          aria-live="polite"
          className="fixed bottom-4 end-4 z-[80] flex flex-col gap-2 max-w-md w-[calc(100vw-2rem)] sm:w-auto pointer-events-none"
        >
          {toasts.map((t) => (
            <div
              key={t.id}
              role="status"
              className={`pointer-events-auto flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl border shadow-lg backdrop-blur-md text-xs font-medium ${variantClasses[t.variant]}`}
            >
              <span
                className={`material-symbols-outlined text-[18px] shrink-0 ${variantIcon[t.variant].color}`}
                aria-hidden="true"
              >
                {variantIcon[t.variant].icon}
              </span>
              <span className="flex-1 leading-snug">{t.title}</span>
              <button
                type="button"
                onClick={() => dismiss(t.id)}
                aria-label={l("Dismiss notification", "إغلاق الإشعار")}
                className="text-outline hover:text-on-surface cursor-pointer shrink-0"
              >
                <span className="material-symbols-outlined text-[15px]">close</span>
              </button>
            </div>
          ))}
        </div>
      )}
    </ToastContext.Provider>
  );
}

export function useToast() {
  return useContext(ToastContext);
}
