import { createUserServerClient } from "@/lib/supabase/server";
import { getCurrentProfile } from "@/lib/auth";
import { getMachinesRegistry } from "@/lib/platform-config-server";
import {
  computeFiveSSummary,
  computeSmedSummary,
  computeValueStreamMap,
  type FiveSAuditRow,
  type SmedLogRow,
} from "@/lib/lean";
import LeanHubClient from "./LeanHubClient";
import type {
  AndonCallRow,
  KaizenActionRow,
  KanbanOperation,
  KanbanRawBlock,
  KanbanSlabBundle,
} from "./types";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Lean Manufacturing Hub | WireCut OS",
  description:
    "Andon escalation, SMED changeover stopwatch, Pull Kanban board, Kaizen 5-Whys / PDCA tracker, 5S audits, and live Value Stream Map (VSM)",
};

function isMissingTableError(err: { code?: string; message?: string } | null): boolean {
  if (!err) return false;
  return (
    err.code === "42P01" ||
    (err.message?.includes("does not exist") ?? false) ||
    (err.message?.includes("Could not find the table") ?? false)
  );
}

export default async function LeanHubPage({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string }>;
}) {
  const [{ tab }, supabase, profile, machines] = await Promise.all([
    searchParams,
    createUserServerClient(),
    getCurrentProfile(),
    getMachinesRegistry(),
  ]);

  const [
    andonRes,
    smedRes,
    kaizenRes,
    fiveSRes,
    rawBlocksRes,
    slabBundlesRes,
    opsRes,
    telemRes,
    gapsRes,
    qcRes,
    operatorsRes,
  ] = await Promise.all([
    supabase
      .from("andon_calls")
      .select("*")
      .order("created_at", { ascending: false })
      .limit(100),
    supabase
      .from("smed_changeovers")
      .select("*")
      .order("created_at", { ascending: false })
      .limit(100),
    supabase
      .from("kaizen_actions")
      .select("*")
      .order("created_at", { ascending: false })
      .limit(100),
    supabase
      .from("five_s_audits")
      .select("*")
      .order("created_at", { ascending: false })
      .limit(100),
    supabase
      .from("raw_blocks")
      .select(
        "id, block_code, stone_name, length_mm, width_mm, height_mm, volume_m3, location, status, received_at"
      )
      .order("received_at", { ascending: false })
      .limit(120),
    supabase
      .from("slab_bundles")
      .select(
        "id, bundle_code, stone_name, thickness_mm, grade, slab_count, area_m2, location, status, produced_at"
      )
      .order("produced_at", { ascending: false })
      .limit(120),
    supabase
      .from("operation_kpis")
      .select(
        "operation_id, machine_code, stone_names, status, area_m2, started_at, ended_at, hours, calc_time_min"
      )
      .order("operation_id", { ascending: false })
      .limit(200),
    supabase
      .from("operation_telemetry_summary")
      .select("operation_id, active_cutting_minutes, in_operation_stop_minutes")
      .order("operation_id", { ascending: false })
      .limit(200),
    supabase
      .from("downtime_gaps")
      .select("gap_hours, category")
      .limit(200),
    supabase
      .from("quality_records")
      .select("operation_id, created_at")
      .limit(300),
    supabase.from("operators").select("name").order("name", { ascending: true }),
  ]);

  const migrationMissing =
    isMissingTableError(andonRes.error) ||
    isMissingTableError(smedRes.error) ||
    isMissingTableError(kaizenRes.error) ||
    isMissingTableError(fiveSRes.error);

  const andonCalls = (andonRes.error ? [] : andonRes.data ?? []) as AndonCallRow[];
  const smedLogs = (smedRes.error ? [] : smedRes.data ?? []) as SmedLogRow[];
  const kaizenActions = (
    kaizenRes.error ? [] : kaizenRes.data ?? []
  ) as KaizenActionRow[];
  const fiveSAudits = (
    fiveSRes.error ? [] : fiveSRes.data ?? []
  ) as FiveSAuditRow[];

  const rawBlocks = (rawBlocksRes.data ?? []) as KanbanRawBlock[];
  const slabBundles = (slabBundlesRes.data ?? []) as KanbanSlabBundle[];
  const qcOpIds = new Set((qcRes.data ?? []).map((q) => q.operation_id));

  const opsRows = opsRes.data ?? [];
  const kanbanOperations: KanbanOperation[] = opsRows
    .filter((o) => o.operation_id !== null)
    .map((o) => ({
      operation_id: o.operation_id!,
      machine_code: o.machine_code || "MWS-01",
      stone_names: o.stone_names,
      status: o.status || "completed",
      area_m2: o.area_m2,
      started_at: o.started_at,
      ended_at: o.ended_at,
      hasQc: qcOpIds.has(o.operation_id!),
    }));

  const activeOperations = kanbanOperations
    .filter((o) => o.status === "in_progress" || o.status === "running")
    .slice(0, 15)
    .map((o) => ({
      operation_id: o.operation_id,
      machine_code: o.machine_code,
      stone_names: o.stone_names,
    }));

  // Compute real Value Stream Map (VSM) stage durations from live production data
  const smedSummary = computeSmedSummary(smedLogs);
  const fiveSSummary = computeFiveSSummary(fiveSAudits);

  // 1. Yard wait (average age of waiting raw_blocks in hours, capped reasonably at 168h)
  const nowMs = Date.now();
  const waitingBlocks = rawBlocks.filter((b) => b.status === "in_yard");
  const yardWaitHoursList = waitingBlocks
    .map((b) => {
      const ms = Date.parse(b.received_at);
      return Number.isFinite(ms)
        ? Math.min(168, Math.max(0.5, (nowMs - ms) / 3600000))
        : null;
    })
    .filter((v): v is number => v !== null);
  const avgYardWaitH =
    yardWaitHoursList.length > 0
      ? yardWaitHoursList.reduce((a, b) => a + b, 0) / yardWaitHoursList.length
      : 12;

  // 2. Setup / Changeover (prefer logged SMED internal avg; fallback to Block Loading downtime gaps)
  const blockLoadingGaps = (gapsRes.data ?? [])
    .filter(
      (g) =>
        (g.category ?? "").toLowerCase().includes("block") &&
        (g.gap_hours ?? 0) > 0 &&
        (g.gap_hours ?? 0) <= 24
    )
    .map((g) => Number(g.gap_hours));
  const avgChangeoverH =
    smedSummary.avgInternalMin !== null
      ? smedSummary.avgInternalMin / 60
      : blockLoadingGaps.length > 0
        ? blockLoadingGaps.reduce((a, b) => a + b, 0) / blockLoadingGaps.length
        : 1.25;

  // 3 & 4. Active Cutting (VA) vs In-Op Stops (NVA) from PLC telemetry (fallback to operation_kpis)
  const telemRows = telemRes.data ?? [];
  const completedOps = opsRows.filter((o) => (o.hours ?? 0) > 0);
  const avgActiveCuttingH =
    telemRows.length > 0
      ? telemRows.reduce((a, t) => a + Number(t.active_cutting_minutes ?? 0), 0) /
        telemRows.length /
        60
      : completedOps.length > 0
        ? completedOps.reduce(
            (a, o) => a + Number(o.calc_time_min ?? (o.hours ?? 0) * 60) / 60,
            0
          ) / completedOps.length
        : 16;
  const avgInOpStopsH =
    telemRows.length > 0
      ? telemRows.reduce(
          (a, t) => a + Number(t.in_operation_stop_minutes ?? 0),
          0
        ) /
        telemRows.length /
        60
      : completedOps.length > 0
        ? completedOps.reduce(
            (a, o) =>
              a +
              Math.max(
                0,
                Number(o.hours ?? 0) - Number(o.calc_time_min ?? 0) / 60
              ),
            0
          ) / completedOps.length
        : 3.5;

  // 5. Post-Cut QC & Dispatch wait (from in_stock slab bundles age, capped at 72h)
  const inStockBundles = slabBundles.filter((b) => b.status === "in_stock");
  const stockWaitList = inStockBundles
    .map((b) => {
      const ms = Date.parse(b.produced_at);
      return Number.isFinite(ms)
        ? Math.min(72, Math.max(0.5, (nowMs - ms) / 3600000))
        : null;
    })
    .filter((v): v is number => v !== null);
  const avgPostCutQcWaitH =
    stockWaitList.length > 0
      ? stockWaitList.reduce((a, b) => a + b, 0) / stockWaitList.length
      : 6;

  const vsmSummary = computeValueStreamMap({
    avgYardWaitH,
    avgChangeoverH,
    avgActiveCuttingH,
    avgInOpStopsH,
    avgPostCutQcWaitH,
  });

  const role = profile?.role ?? "viewer";
  const canWrite = ["admin", "supervisor", "operator"].includes(role);
  const canDelete = ["admin", "supervisor"].includes(role);
  const activeMachines = machines.filter((m) => m.status !== "retired");

  return (
    <LeanHubClient
      migrationMissing={migrationMissing}
      canWrite={canWrite}
      canDelete={canDelete}
      machines={activeMachines.map((m) => ({
        code: m.code,
        name: m.name,
        status: m.status,
      }))}
      operators={(operatorsRes.data ?? []).map((o) => o.name)}
      activeOperations={activeOperations}
      andonCalls={andonCalls}
      smedLogs={smedLogs}
      smedSummary={smedSummary}
      kaizenActions={kaizenActions}
      fiveSAudits={fiveSAudits}
      fiveSSummary={fiveSSummary}
      vsmSummary={vsmSummary}
      vsmSampleInfo={{
        opsCount: completedOps.length,
        smedCount: smedLogs.length,
        blocksCount: rawBlocks.length,
      }}
      kanban={{
        rawBlocks,
        operations: kanbanOperations,
        slabBundles,
        activeSawCount: Math.max(
          1,
          activeMachines.filter((m) => m.status === "active").length
        ),
      }}
      initialTab={tab}
    />
  );
}
