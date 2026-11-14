import type { Metadata } from "next";
import Link from "next/link";
import ProductionKPIGrid from "./components/ProductionKPIGrid";
import ActiveSawCards from "./components/ActiveSawCards";
import DowntimeChart from "./components/DowntimeChart";
import OperationsTable from "./components/OperationsTable";

export const metadata: Metadata = {
  title: "Multi-Wire Production Dashboard",
};

export default function DashboardPage() {
  return (
    <main className="relative bg-surface min-h-[calc(100vh-3.5rem)]">
      <div className="w-full max-w-[1440px] mx-auto p-margin-lg">
        <div className="flex flex-col w-full space-y-space-md">
          {/* TOP STATUS BANNER: Telemetry Synced & Quick Log State */}
          <div className="w-full bg-surface-container-low rounded-lg p-space-sm flex flex-wrap items-center justify-between gap-space-sm border border-outline-variant/60">
            <div className="flex items-center gap-space-md min-w-0">
              <div className="flex items-center gap-2">
                <span className="relative flex h-2 w-2">
                  <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-tertiary opacity-75" />
                  <span className="relative inline-flex rounded-full h-2 w-2 bg-tertiary" />
                </span>
                <span className="font-label-sm text-label-sm uppercase text-tertiary tracking-wider font-semibold font-mono">
                  LIVE TELEMETRY STREAM
                </span>
              </div>
              <div className="h-3 w-px bg-outline-variant hidden sm:block" />
              <div className="flex items-center gap-1.5 min-w-0">
                <span className="material-symbols-outlined text-[15px] text-secondary">
                  database
                </span>
                <span className="font-body-sm text-body-sm text-on-surface-variant truncate">
                  Active Ingest:{" "}
                  <span className="font-data-metric text-on-surface font-mono">
                    df2000_shift2_oct31.csv
                  </span>{" "}
                  (1,440 rows parsed, 0 schema errors)
                </span>
              </div>
            </div>
            <div className="flex items-center gap-space-xs font-label-sm text-label-sm text-outline font-mono">
              <span className="material-symbols-outlined text-[14px]">
                update
              </span>
              <span>
                CYCLE SYNC:{" "}
                <span className="font-data-metric text-on-surface">0.8s</span>
              </span>
              <span className="mx-1">•</span>
              <span>
                PACKETS:{" "}
                <span className="font-data-metric text-secondary">
                  42,910 OK
                </span>
              </span>
            </div>
          </div>

          {/* 1. TOP KPI STATS ROW (12 Fleet KPIs, 4 Primary + 8 Secondary expandable) */}
          <ProductionKPIGrid />

          {/* 2. REAL-TIME MACHINE EXECUTION GANG */}
          <ActiveSawCards />

          {/* 3. DOWNTIME & CUTTING RATE ANALYTICS */}
          <DowntimeChart />

          {/* 4. OPERATIONS MASTER LOG TABLE */}
          <OperationsTable />

          {/* 5. QUICK CSV LOG INGEST DRAWER / BANNER */}
          <section className="bg-surface-container-lowest rounded-lg border border-outline-variant/60 p-space-md">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-space-md">
              <div className="flex items-start gap-space-md">
                <div className="w-10 h-10 rounded bg-primary/10 border border-primary/30 flex items-center justify-center shrink-0">
                  <span className="material-symbols-outlined text-secondary text-[22px]">
                    terminal
                  </span>
                </div>
                <div className="space-y-0.5">
                  <div className="flex items-center gap-2">
                    <span className="font-headline-sm text-headline-sm text-on-surface">
                      Automated Machine Log Ingestor (ETL V4.2)
                    </span>
                    <span className="px-1.5 py-0.5 rounded bg-tertiary/10 text-tertiary font-label-sm text-[10px] font-semibold border border-tertiary/20 font-mono">
                      MQTT ACTIVE
                    </span>
                  </div>
                  <p className="font-body-sm text-body-sm text-on-surface-variant">
                    Parses wire downfeed velocity (mm/min), continuous hydraulic
                    tension (kg), slab thickness calibration, and diamond wear
                    per operation cycle.
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-space-md self-end md:self-center shrink-0">
                <div className="text-right hidden sm:block">
                  <div className="font-label-sm text-[10px] uppercase text-outline">
                    DIAMOND RETROFIT CYCLE
                  </div>
                  <div className="font-data-metric text-data-metric text-on-surface font-mono">
                    ISO-6821 COMPLIANT
                  </div>
                </div>
                <Link
                  href="/dashboard/upload"
                  className="h-9 px-space-md bg-surface-container-high border border-outline-variant text-on-surface hover:border-secondary rounded font-label-sm text-label-sm uppercase flex items-center gap-2 transition-colors font-semibold"
                >
                  <span className="material-symbols-outlined text-[16px] text-secondary">
                    history
                  </span>
                  <span>INGEST LOG ARCHIVE</span>
                </Link>
              </div>
            </div>
          </section>
        </div>
      </div>
    </main>
  );
}
