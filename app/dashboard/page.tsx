import type { Metadata } from "next";
import Link from "next/link";
import ProductionKPIGrid from "./components/ProductionKPIGrid";
import ActiveSawCards from "./components/ActiveSawCards";
import DowntimeChart from "./components/DowntimeChart";
import OperationsTable from "./components/OperationsTable";
import { createUserServerClient } from "@/lib/supabase/server";
import {
  computeRangeStartIso,
  summarizeOperations,
  type PlanVsActualRow,
} from "@/lib/kpi";

export const metadata: Metadata = {
  title: "Multi-Wire Production Dashboard",
};

export default async function DashboardPage({
  searchParams,
}: {
  searchParams: Promise<{ range?: string; machine?: string; q?: string }>;
}) {
  const params = await searchParams;
  const supabase = await createUserServerClient();

  const [
    opsRes,
    wiresRes,
    dailyRes,
    gapsRes,
    dqRes,
    planRes,
    batchesRes,
    stonesRes,
  ] = await Promise.all([
    supabase
      .from("operation_kpis")
      .select("*")
      .order("operation_id", { ascending: false }),
    supabase
      .from("wire_kpis")
      .select("*")
      .order("total_area_m2", { ascending: false }),
    supabase
      .from("daily_kpis")
      .select("*")
      .order("cut_date", { ascending: false }),
    supabase
      .from("downtime_gaps")
      .select("*")
      .order("operation_id", { ascending: false }),
    supabase.from("data_quality_score").select("*").maybeSingle(),
    supabase.from("plan_vs_actual").select("*"),
    supabase
      .from("upload_batches")
      .select("filename, kind, rows_read, checks_raised, created_at")
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle(),
    supabase.from("stones").select("name").order("name", { ascending: true }),
  ]);

  const allOps = opsRes.data ?? [];
  const latestStartIso = allOps[0]?.started_at ?? null;
  const cutoffDate = computeRangeStartIso(params.range, latestStartIso);

  const filteredOps = allOps.filter((op) => {
    if (
      params.machine &&
      params.machine !== "all" &&
      op.machine_code !== params.machine
    ) {
      return false;
    }
    if (cutoffDate && op.started_at && op.started_at.slice(0, 10) < cutoffDate) {
      return false;
    }
    if (params.q) {
      const q = params.q.toLowerCase();
      const match =
        String(op.operation_id ?? "").includes(q) ||
        (op.wire_serial ?? "").toLowerCase().includes(q) ||
        (op.stone_names ?? "").toLowerCase().includes(q) ||
        (op.block_nos ?? "").toLowerCase().includes(q);
      if (!match) return false;
    }
    return true;
  });

  const wires = wiresRes.data ?? [];
  const summary = summarizeOperations(filteredOps, wires);

  const planMap: Record<number, PlanVsActualRow> = {};
  for (const p of planRes.data ?? []) {
    if (p.operation_id !== null) {
      planMap[p.operation_id] = p;
    }
  }

  const latestBatch = batchesRes.data;
  const stoneNames = (stonesRes.data ?? []).map((s) => s.name);

  return (
    <main className="relative bg-surface min-h-[calc(100vh-3.5rem)]">
      <div className="w-full max-w-[1440px] mx-auto p-margin-lg">
        <div className="flex flex-col w-full space-y-space-md">
          {/* TOP STATUS BANNER: Real Upload Batch & Database Status */}
          <div className="w-full bg-surface-container-low rounded-lg p-space-sm flex flex-wrap items-center justify-between gap-space-sm border border-outline-variant/60">
            <div className="flex items-center gap-space-md min-w-0">
              <div className="flex items-center gap-2">
                <span className="relative flex h-2 w-2">
                  <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-tertiary opacity-75" />
                  <span className="relative inline-flex rounded-full h-2 w-2 bg-tertiary" />
                </span>
                <span className="font-label-sm text-label-sm uppercase text-tertiary tracking-wider font-semibold font-mono">
                  SUPABASE POSTGRES CONNECTED
                </span>
              </div>
              <div className="h-3 w-px bg-outline-variant hidden sm:block" />
              <div className="flex items-center gap-1.5 min-w-0">
                <span className="material-symbols-outlined text-[15px] text-secondary">
                  database
                </span>
                <span className="font-body-sm text-body-sm text-on-surface-variant truncate">
                  Latest Batch:{" "}
                  <span className="font-data-metric text-on-surface font-mono">
                    {latestBatch?.filename ?? "—"}
                  </span>{" "}
                  ({latestBatch?.rows_read ?? 0} rows read,{" "}
                  {latestBatch?.checks_raised ?? 0} checks raised)
                </span>
              </div>
            </div>
            <div className="flex items-center gap-space-xs font-label-sm text-label-sm text-outline font-mono">
              <span>
                OPERATIONS:{" "}
                <span className="font-data-metric text-on-surface">
                  {filteredOps.length}
                </span>
              </span>
              <span className="mx-1">•</span>
              <span>
                DQ SCORE:{" "}
                <span className="font-data-metric text-secondary">
                  {dqRes.data?.score_pct !== null &&
                  dqRes.data?.score_pct !== undefined
                    ? `${dqRes.data.score_pct.toFixed(1)}%`
                    : "—"}
                </span>
              </span>
            </div>
          </div>

          {/* 1. TOP KPI STATS ROW (12 Authoritative SQL View KPIs) */}
          <ProductionKPIGrid
            summary={summary}
            dqScore={dqRes.data ?? null}
            wireCount={wires.length}
          />

          {/* 2. ACTIVE & LATEST SAW RUNS */}
          <ActiveSawCards operations={filteredOps} planMap={planMap} />

          {/* 3. DAILY PRODUCTION & DOWNTIME ANALYTICS */}
          <DowntimeChart
            dailyKpis={dailyRes.data ?? []}
            downtimeGaps={gapsRes.data ?? []}
          />

          {/* 4. OPERATIONS MASTER LOG TABLE */}
          <OperationsTable operations={filteredOps} stones={stoneNames} />

          {/* 5. QUICK CSV LOG INGEST BANNER */}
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
                      Multi-Format Machine Log Ingestor
                    </span>
                    <span className="px-1.5 py-0.5 rounded bg-tertiary/10 text-tertiary font-label-sm text-[10px] font-semibold border border-tertiary/20 font-mono">
                      ATOMIC RPC
                    </span>
                  </div>
                  <p className="font-body-sm text-body-sm text-on-surface-variant">
                    Supports Native Machine Logs (`log.CSV`), Flat Operations Logs,
                    and Recipe Steps Logs with automatic Storage archival and
                    validation checks.
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-space-md self-end md:self-center shrink-0">
                <Link
                  href="/dashboard/upload"
                  className="h-9 px-space-md bg-surface-container-high border border-outline-variant text-on-surface hover:border-secondary rounded font-label-sm text-label-sm uppercase flex items-center gap-2 transition-colors font-semibold"
                >
                  <span className="material-symbols-outlined text-[16px] text-secondary">
                    upload_file
                  </span>
                  <span>UPLOAD LOG FILES</span>
                </Link>
              </div>
            </div>
          </section>
        </div>
      </div>
    </main>
  );
}
