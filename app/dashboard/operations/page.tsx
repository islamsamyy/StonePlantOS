"use client";

import { useState } from "react";
import CuttingTelemetryBar from "./components/CuttingTelemetryBar";
import ActiveCutsGrid from "./components/ActiveCutsGrid";
import OperationsTable from "./components/OperationsTable";

interface ToastState {
  show: boolean;
  message: string;
  icon: string;
  isError: boolean;
}

export default function OperationsPage() {
  const [toast, setToast] = useState<ToastState>({
    show: false,
    message: "",
    icon: "check_circle",
    isError: false,
  });

  const showToast = (message: string, icon = "check_circle", isError = false) => {
    setToast({ show: true, message, icon, isError });
    setTimeout(() => {
      setToast((prev) => ({ ...prev, show: false }));
    }, 4000);
  };

  return (
    <main className="relative bg-surface min-h-[calc(100vh-3.5rem)]">
      <div className="flex flex-col w-full px-space-lg py-space-md space-y-space-lg text-on-surface max-w-[1720px] mx-auto">
        {/* 1. Global Machine Telemetry Ticker & Top KPI Strip (Requirement 2 & 5) */}
        <CuttingTelemetryBar onNotify={showToast} />

        {/* 2. Live Active Cuts Telemetry Bento Grid (Requirement 3) */}
        <ActiveCutsGrid onNotify={showToast} />

        {/* 3. Comprehensive Operations History & Queue Table (Requirement 4) */}
        <OperationsTable onNotify={showToast} />
      </div>

      {/* FLOATING SYSTEM TOAST */}
      {toast.show && (
        <div className="fixed bottom-6 right-6 z-50 animate-in fade-in slide-in-from-bottom-4 duration-200">
          <div
            className={`flex items-center gap-2.5 px-4 py-2.5 rounded-lg shadow-xl border text-body-sm font-mono ${
              toast.isError
                ? "bg-surface-container-high border-error/50 text-error"
                : "bg-surface-container-high border-tertiary/40 text-on-surface"
            }`}
          >
            <span
              className={`material-symbols-outlined text-[18px] ${
                toast.isError ? "text-error" : "text-tertiary"
              }`}
            >
              {toast.icon}
            </span>
            <span>{toast.message}</span>
            <button
              type="button"
              onClick={() => setToast((prev) => ({ ...prev, show: false }))}
              className="ml-2 text-outline hover:text-on-surface"
            >
              <span className="material-symbols-outlined text-[14px]">close</span>
            </button>
          </div>
        </div>
      )}
    </main>
  );
}

