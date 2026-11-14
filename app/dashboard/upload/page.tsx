"use client";

import { useState } from "react";
import DropzoneArea from "./components/DropzoneArea";
import SchemaMappingTable from "./components/SchemaMappingTable";
import StagedTelemetryTable from "./components/StagedTelemetryTable";
import AuditHistoryTable from "./components/AuditHistoryTable";

interface ToastState {
  show: boolean;
  message: string;
  icon: string;
  isError: boolean;
}

export default function UploadPage() {
  const [toast, setToast] = useState<ToastState>({
    show: false,
    message: "",
    icon: "check_circle",
    isError: false,
  });

  const [isConfigOpen, setIsConfigOpen] = useState(false);
  const [activeFileName, setActiveFileName] = useState("df2000_shift2_oct31.csv");
  const [activeFileSize, setActiveFileSize] = useState("4.12 MB");
  const [activeJobId, setActiveJobId] = useState("ETL-8841");

  const showToast = (message: string, icon = "check_circle", isError = false) => {
    setToast({ show: true, message, icon, isError });
    setTimeout(() => {
      setToast((prev) => ({ ...prev, show: false }));
    }, 3600);
  };

  const handleFileSelect = (file: { name: string; size: string; preset: string }) => {
    setActiveFileName(file.name);
    setActiveFileSize(file.size);
    setActiveJobId(`ETL-${Math.floor(1000 + Math.random() * 9000)}`);
  };

  return (
    <main className="relative bg-surface min-h-[calc(100vh-3.5rem)]">
      <div className="flex flex-col w-full">
        <div className="p-space-lg space-y-space-lg max-w-[1720px] mx-auto w-full">
          {/* Top Action Breadcrumb & Pipeline Bar */}
          <div className="bg-surface-container-low rounded-xl p-space-md flex flex-wrap items-center justify-between gap-space-md border border-outline-variant/40 shadow-sm">
            <div className="flex items-center gap-space-md min-w-0">
              <div className="w-10 h-10 rounded-lg bg-surface-container-highest flex items-center justify-center shrink-0 text-secondary border border-outline-variant/40">
                <span className="material-symbols-outlined text-[24px]">
                  terminal
                </span>
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-space-sm flex-wrap">
                  <span className="font-headline-md text-headline-md text-on-surface tracking-tight">
                    ETL Pipeline &amp; Log Staging
                  </span>
                  <span className="px-2 py-0.5 rounded-full bg-tertiary/10 text-tertiary font-label-sm text-label-sm tracking-wider uppercase flex items-center gap-1.5 font-mono border border-tertiary/20">
                    <span className="w-1.5 h-1.5 rounded-full bg-tertiary animate-pulse" />
                    ENGINE ONLINE v4.2.8
                  </span>
                  <span className="px-2 py-0.5 rounded-full bg-surface-container-highest text-on-surface-variant font-label-sm text-label-sm tracking-wide font-mono border border-outline-variant/30">
                    HEAVY SLAB TELEMETRY CLUSTER
                  </span>
                </div>
                <p className="font-body-sm text-body-sm text-outline mt-0.5">
                  Parse, calibrate schema offsets, resolve hydraulic spikes, and
                  commit CNC telemetry chunks into WireCut Core ERP.
                </p>
              </div>
            </div>

            <div className="flex items-center gap-space-sm flex-wrap">
              <div className="px-space-sm py-1 rounded bg-surface-container font-label-sm text-label-sm text-on-surface-variant flex items-center gap-2 font-mono border border-outline-variant/30">
                <span className="material-symbols-outlined text-secondary text-[16px]">
                  memory
                </span>
                <span>
                  PARSER BUFFER:{" "}
                  <strong className="text-on-surface font-data-metric tabular-nums">
                    64.0 MB ALLOCATED
                  </strong>
                </span>
              </div>
              <button
                type="button"
                id="toggleEngineConfig"
                onClick={() => setIsConfigOpen(true)}
                className="px-space-sm py-1.5 rounded bg-surface-container-high hover:bg-surface-container-highest text-on-surface text-label-sm font-label-sm uppercase flex items-center gap-1.5 transition-colors font-mono font-medium border border-outline-variant/40"
              >
                <span className="material-symbols-outlined text-[16px] text-outline">
                  tune
                </span>
                <span>Config Rules</span>
              </button>
            </div>
          </div>

          {/* Main Ingestion Bento: Dropzone + Active Pipeline Inspector */}
          <div className="grid grid-cols-1 xl:grid-cols-12 gap-space-lg">
            {/* Upload Dropzone (5 cols) */}
            <DropzoneArea
              onFileSelect={handleFileSelect}
              onToast={showToast}
            />

            {/* Live Job Metadata & Sanity Inspector (7 cols) */}
            <div className="xl:col-span-7 bg-surface-container rounded-xl p-space-lg flex flex-col justify-between border border-outline-variant/40">
              <div>
                {/* Header Banner of Active Staged Artifact */}
                <div className="flex flex-wrap items-center justify-between gap-space-sm pb-space-sm border-b border-outline-variant/30">
                  <div className="flex items-center gap-space-sm min-w-0">
                    <span className="px-2 py-1 rounded bg-secondary/15 text-secondary font-label-sm text-label-sm uppercase font-data-metric font-mono border border-secondary/30">
                      STAGED JOB #{activeJobId}
                    </span>
                    <span className="font-headline-sm text-headline-sm text-on-surface font-data-metric font-mono truncate">
                      {activeFileName}
                    </span>
                    <span className="text-outline text-body-sm font-mono">
                      · {activeFileSize}
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="px-2 py-0.5 rounded bg-tertiary/10 text-tertiary text-label-sm font-label-sm uppercase flex items-center gap-1 font-mono border border-tertiary/20 font-semibold">
                      <span className="material-symbols-outlined text-[14px]">
                        check_circle
                      </span>
                      PARSED CLEAN
                    </span>
                  </div>
                </div>

                {/* Machine Fingerprint Strip */}
                <div className="mt-space-sm bg-surface-container-lowest rounded-lg p-space-md grid grid-cols-2 md:grid-cols-4 gap-space-md text-body-sm border border-outline-variant/40">
                  <div>
                    <div className="font-label-sm text-[10px] uppercase text-outline font-mono">
                      Detected Unit
                    </div>
                    <div className="font-data-metric text-data-metric text-on-surface flex items-center gap-1.5 mt-0.5 font-mono font-medium">
                      <span className="material-symbols-outlined text-secondary text-[16px]">
                        precision_manufacturing
                      </span>
                      Saw #01 (DF2000)
                    </div>
                  </div>
                  <div>
                    <div className="font-label-sm text-[10px] uppercase text-outline font-mono">
                      Logging Period
                    </div>
                    <div className="font-data-metric text-data-metric text-on-surface mt-0.5 font-mono tabular-nums">
                      2024-10-31 06:00 → 14:00
                    </div>
                  </div>
                  <div>
                    <div className="font-label-sm text-[10px] uppercase text-outline font-mono">
                      Cycle Identifier
                    </div>
                    <div className="font-data-metric text-data-metric text-secondary mt-0.5 font-mono font-medium">
                      CYC-20241031-S1
                    </div>
                  </div>
                  <div>
                    <div className="font-label-sm text-[10px] uppercase text-outline font-mono">
                      Sampling Frequency
                    </div>
                    <div className="font-data-metric text-data-metric text-on-surface mt-0.5 font-mono tabular-nums">
                      1 Hz (20s Aggregated)
                    </div>
                  </div>
                </div>

                {/* 4 Core Metric KPI Blocks */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-space-sm mt-space-md">
                  {/* KPI 1: Valid Telemetry */}
                  <div className="bg-surface-container-high rounded-lg p-space-sm flex flex-col justify-between border border-outline-variant/30">
                    <div className="flex items-center justify-between">
                      <span className="font-label-sm text-[10px] uppercase text-outline font-mono">
                        Valid Telemetry
                      </span>
                      <span className="material-symbols-outlined text-tertiary text-[16px]">
                        done_all
                      </span>
                    </div>
                    <div className="mt-2">
                      <div className="font-data-display text-data-display text-tertiary font-mono font-bold tabular-nums">
                        1,438
                      </div>
                      <div className="font-label-sm text-[11px] text-tertiary/80 mt-0.5 font-mono">
                        99.86% Integrity
                      </div>
                    </div>
                  </div>

                  {/* KPI 2: Outlier Clamped */}
                  <div className="bg-surface-container-high rounded-lg p-space-sm flex flex-col justify-between border border-outline-variant/30">
                    <div className="flex items-center justify-between">
                      <span className="font-label-sm text-[10px] uppercase text-outline font-mono">
                        Outlier Clamped
                      </span>
                      <span className="material-symbols-outlined text-error text-[16px]">
                        warning
                      </span>
                    </div>
                    <div className="mt-2">
                      <div className="font-data-display text-data-display text-error font-mono font-bold tabular-nums">
                        2
                      </div>
                      <div className="font-label-sm text-[11px] text-error/80 mt-0.5 font-mono">
                        &gt;310kg Hyd. Spikes
                      </div>
                    </div>
                  </div>

                  {/* KPI 3: Deduplicated */}
                  <div className="bg-surface-container-high rounded-lg p-space-sm flex flex-col justify-between border border-outline-variant/30">
                    <div className="flex items-center justify-between">
                      <span className="font-label-sm text-[10px] uppercase text-outline font-mono">
                        Deduplicated
                      </span>
                      <span className="material-symbols-outlined text-secondary text-[16px]">
                        filter_alt_off
                      </span>
                    </div>
                    <div className="mt-2">
                      <div className="font-data-display text-data-display text-on-surface font-mono font-bold tabular-nums">
                        0
                      </div>
                      <div className="font-label-sm text-[11px] text-outline mt-0.5 font-mono">
                        Zero Collisions
                      </div>
                    </div>
                  </div>

                  {/* KPI 4: Sawn Area Delta */}
                  <div className="bg-surface-container-high rounded-lg p-space-sm flex flex-col justify-between border border-outline-variant/30">
                    <div className="flex items-center justify-between">
                      <span className="font-label-sm text-[10px] uppercase text-outline font-mono">
                        Sawn Area Delta
                      </span>
                      <span className="material-symbols-outlined text-secondary text-[16px]">
                        square_foot
                      </span>
                    </div>
                    <div className="mt-2">
                      <div className="font-data-display text-data-display text-secondary font-mono font-bold tabular-nums">
                        3,225
                        <span className="text-body-sm font-normal text-on-surface-variant font-mono">
                          .4 m²
                        </span>
                      </div>
                      <div className="font-label-sm text-[11px] text-outline mt-0.5 font-mono">
                        Across 68 Wires
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              {/* Inline Visual Health Sparkline */}
              <div className="mt-space-md pt-space-sm bg-surface-container-lowest/60 rounded-lg p-space-sm border border-outline-variant/30">
                <div className="flex items-center justify-between mb-1 flex-wrap gap-1 font-mono">
                  <span className="font-label-sm text-[10px] uppercase text-outline">
                    DOWNFEED VELOCITY DRIFT OVER 1,440 CHUNKS (MM/MIN)
                  </span>
                  <span className="font-data-metric text-[11px] text-secondary tabular-nums font-semibold">
                    MEAN: 3.18 mm/min · NOMINAL
                  </span>
                </div>
                {/* SVG sparkline curve */}
                <svg
                  className="w-full h-10 text-secondary"
                  fill="none"
                  preserveAspectRatio="none"
                  viewBox="0 0 600 40"
                >
                  <path
                    d="M0,28 L30,26 L60,27 L90,24 L120,25 L150,22 L180,24 L210,18 L240,22 L270,23 L300,10 L310,38 L320,18 L350,19 L380,20 L410,21 L440,19 L470,20 L500,19 L530,22 L560,20 L600,19"
                    stroke="currentColor"
                    strokeLinecap="round"
                    strokeWidth="2"
                    vectorEffect="non-scaling-stroke"
                  />
                  <path
                    d="M0,28 L30,26 L60,27 L90,24 L120,25 L150,22 L180,24 L210,18 L240,22 L270,23 L300,10 L310,38 L320,18 L350,19 L380,20 L410,21 L440,19 L470,20 L500,19 L530,22 L560,20 L600,19 L600,40 L0,40 Z"
                    fill="currentColor"
                    fillOpacity="0.08"
                  />
                </svg>
              </div>
            </div>
          </div>

          {/* Section 2: Visual Schema Reconciliation & Field Mapping */}
          <SchemaMappingTable onToast={showToast} />

          {/* Section 3: Staging Table & Row Level Inspector */}
          <StagedTelemetryTable onToast={showToast} />

          {/* Section 4: Ingestion History & Audit Log */}
          <AuditHistoryTable />
        </div>
      </div>

      {/* Engine Configuration Modal */}
      {isConfigOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4">
          <div className="bg-surface-container border border-outline-variant rounded-xl max-w-lg w-full p-space-lg space-y-space-md shadow-2xl">
            <div className="flex items-center justify-between pb-space-xs border-b border-outline-variant/40">
              <div className="flex items-center gap-2">
                <span className="material-symbols-outlined text-secondary text-[20px]">
                  tune
                </span>
                <h3 className="font-headline-sm text-headline-sm text-on-surface">
                  ETL Ingestor Calibration Rules
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setIsConfigOpen(false)}
                className="text-outline hover:text-on-surface transition-colors"
              >
                <span className="material-symbols-outlined text-[20px]">
                  close
                </span>
              </button>
            </div>

            <div className="space-y-3 font-mono text-xs">
              <div className="p-3 bg-surface-container-low rounded-lg border border-outline-variant/30 space-y-1">
                <div className="flex items-center justify-between text-on-surface font-semibold">
                  <span>HYDRAULIC CLAMP CEILING</span>
                  <span className="text-secondary">300.0 kg/wire</span>
                </div>
                <p className="text-outline text-[11px]">
                  Spikes above this threshold are automatically clamped to nominal
                  ceiling and logged to outlier register.
                </p>
              </div>

              <div className="p-3 bg-surface-container-low rounded-lg border border-outline-variant/30 space-y-1">
                <div className="flex items-center justify-between text-on-surface font-semibold">
                  <span>DOWNFEED VELOCITY DRIFT LIMIT</span>
                  <span className="text-secondary">±1.25 mm/min</span>
                </div>
                <p className="text-outline text-[11px]">
                  Flag telemetries with sudden acceleration beyond marble grain resistance boundaries.
                </p>
              </div>

              <div className="p-3 bg-surface-container-low rounded-lg border border-outline-variant/30 space-y-1">
                <div className="flex items-center justify-between text-on-surface font-semibold">
                  <span>TIMESTAMP COLLISION DEDUPLICATION</span>
                  <span className="text-tertiary">ENABLED (20s WINDOW)</span>
                </div>
                <p className="text-outline text-[11px]">
                  Drop redundant sensor telemetry packets with identical machine timestamps.
                </p>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-space-xs">
              <button
                type="button"
                onClick={() => setIsConfigOpen(false)}
                className="px-space-md py-1.5 rounded bg-surface-container-high text-on-surface hover:bg-surface-container-highest transition-colors font-mono text-xs uppercase"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  setIsConfigOpen(false);
                  showToast("ETL calibration rules saved and applied to ingest cluster.", "tune", false);
                }}
                className="px-space-md py-1.5 rounded bg-secondary text-on-secondary hover:bg-secondary-fixed transition-colors font-mono text-xs uppercase font-semibold"
              >
                Save Rules
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Notification Toast */}
      <div
        id="toastNotification"
        className={`fixed bottom-6 right-6 z-50 transition-all duration-300 pointer-events-none ${
          toast.show
            ? "transform translate-y-0 opacity-100"
            : "transform translate-y-24 opacity-0"
        }`}
      >
        <div className="bg-surface-container-highest border border-secondary/40 text-on-surface px-space-md py-space-sm rounded-lg shadow-xl flex items-center gap-space-sm font-mono text-sm">
          <span
            id="toastIcon"
            className={`material-symbols-outlined text-[20px] ${
              toast.isError ? "text-error" : "text-tertiary"
            }`}
          >
            {toast.icon}
          </span>
          <span id="toastMessage" className="font-body-md text-body-md">
            {toast.message}
          </span>
        </div>
      </div>
    </main>
  );
}
