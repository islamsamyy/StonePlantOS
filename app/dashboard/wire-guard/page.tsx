import { createUserServerClient } from "@/lib/supabase/server";
import { getCurrentProfile } from "@/lib/auth";
import { getMachinesRegistry, getPlatformConfig } from "@/lib/platform-config-server";
import { resolveWireGuardThresholds } from "@/lib/platform-config";
import { getDashboardLocale } from "@/lib/i18n/server";
import { createL } from "@/lib/i18n";
import { PageHeroBanner } from "../components/PageHeroBanner";
import { predictWireRemainingLife } from "@/lib/wire-life";
import { computeGrooveSetHealth } from "@/lib/analytics/groove-intelligence";
import {
  computeWireBreakCalibration,
  isConfirmedWireBreakStop,
  type CalibrationOperationTelemetry,
} from "@/lib/analytics/wire-break-calibration";
import type { WireGuardRiskLevel, WireStabilitySummary } from "@/lib/wire-break-guard";
import WireGuardHubClient, {
  type LiveMachineGuardCard,
  type NearMissOpItem,
  type PreCutGrooveOption,
  type PreCutStoneOption,
  type PreCutWireOption,
  type WireGuardEventItem,
} from "./WireGuardHubClient";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Wire Break Guard & Early Warning | WireCut OS",
  description:
    "Physics-based wire-break early warning, live saw telemetry stability monitoring, pre-cut risk checker, and historical pre-break calibration",
};

export default async function WireGuardPage() {
  const [supabase, profile, config, machines, locale] = await Promise.all([
    createUserServerClient(),
    getCurrentProfile(),
    getPlatformConfig(),
    getMachinesRegistry(),
    getDashboardLocale(),
  ]);
  const l = createL(locale);

  const [
    runningOpsRes,
    liveStateRes,
    eventsRes,
    summaryRes,
    opsMetaRes,
  ] = await Promise.all([
    supabase
      .from("operation_kpis")
      .select("operation_id, machine_code, wire_serial, stone_names")
      .eq("status", "running")
      .order("operation_id", { ascending: false }),
    supabase
      .from("wire_guard_live_state")
      .select("*")
      .order("updated_at", { ascending: false }),
    supabase
      .from("wire_guard_events")
      .select("*")
      .order("triggered_at", { ascending: false })
      .limit(30),
    supabase
      .from("operation_telemetry_summary")
      .select("operation_id, wire_stability, computed_at")
      .order("operation_id", { ascending: false })
      .limit(40),
    supabase
      .from("operation_kpis")
      .select("operation_id, machine_code, started_at, wire_serial, stone_names, status")
      .order("operation_id", { ascending: false })
      .limit(200),
  ]);

  const [
    wiresRes,
    wireKpisRes,
    grooveSetsRes,
    stoneKpisRes,
    stopsRes,
  ] = await Promise.all([
    supabase
      .from("wires")
      .select("id, serial, status, bead_diameter_initial_mm, bead_diameter_min_mm")
      .neq("status", "retired")
      .limit(100),
    supabase
      .from("wire_kpis")
      .select("wire_serial, estimated_bead_diameter_mm, total_area_m2")
      .limit(100),
    supabase
      .from("roller_groove_set_kpis")
      .select("*")
      .eq("status", "active")
      .limit(100),
    supabase
      .from("stone_kpis")
      .select("stone_name, speed_m2_h")
      .limit(100),
    supabase
      .from("operation_stops")
      .select("operation_id, stopped_at, feed_pos_mm, category, duration_min, reason")
      .order("operation_id", { ascending: false })
      .limit(500),
  ]);

  const activeMachines = machines.filter((m) => m.status !== "retired");
  const machineList =
    activeMachines.length > 0
      ? activeMachines
      : [{ code: "MWS-01", name: "Multi-Wire Saw #01", wire_guard_config: null }];

  // Build Live Machine Guard Cards
  const runningByMachine = new Map<
    string,
    { operation_id: number; wire_serial: string | null; stone_names: string | null }
  >();
  for (const r of runningOpsRes.data ?? []) {
    if (r.operation_id && r.machine_code && !runningByMachine.has(r.machine_code)) {
      runningByMachine.set(r.machine_code, {
        operation_id: r.operation_id,
        wire_serial: r.wire_serial,
        stone_names: r.stone_names,
      });
    }
  }

  const liveStateByOp = new Map(
    (liveStateRes.error ? [] : (liveStateRes.data ?? [])).map((s) => [
      s.operation_id,
      s,
    ])
  );

  const liveCards: LiveMachineGuardCard[] = machineList.map((m) => {
    const run = runningByMachine.get(m.code) ?? null;
    const state = run ? liveStateByOp.get(run.operation_id) : null;
    const lvl = state?.last_risk_level;
    const riskLevel: WireGuardRiskLevel =
      lvl === "critical" || lvl === "warning" || lvl === "watch" ? lvl : "safe";
    return {
      machineCode: m.code,
      machineName: m.name,
      runningOpId: run?.operation_id ?? null,
      wireSerial: run?.wire_serial ?? null,
      stoneName: run?.stone_names ?? null,
      lastSampleTs: state?.last_sample_ts ?? null,
      riskScore: Number(state?.last_risk_score ?? 0),
      riskLevel,
      signals: (state?.last_signals_json ?? {}) as LiveMachineGuardCard["signals"],
    };
  });

  // Recent Wire Guard Events
  const recentEvents: WireGuardEventItem[] = (
    eventsRes.error ? [] : (eventsRes.data ?? [])
  ).map((e) => ({
    id: e.id,
    operation_id: e.operation_id,
    machine_code: e.machine_code,
    source: e.source,
    risk_score: Number(e.risk_score ?? 0),
    risk_level: e.risk_level,
    depth_mm: e.depth_mm,
    reasons_en: e.reasons_en ?? [],
    reasons_ar: e.reasons_ar ?? [],
    recommended_action_en: e.recommended_action_en,
    recommended_action_ar: e.recommended_action_ar,
    andon_call_id: e.andon_call_id,
    triggered_at: e.triggered_at,
  }));

  // Operations metadata lookup
  const opMetaById = new Map(
    (opsMetaRes.data ?? [])
      .filter((o) => o.operation_id !== null)
      .map((o) => [o.operation_id!, o])
  );

  // Near-Miss Operations list from operation_telemetry_summary.wire_stability
  const nearMissOps: NearMissOpItem[] = [];
  for (const row of summaryRes.error ? [] : (summaryRes.data ?? [])) {
    const ws = row.wire_stability as unknown as WireStabilitySummary | null;
    if (!ws || typeof ws !== "object" || !ws.resolution) continue;
    const meta = opMetaById.get(row.operation_id);
    nearMissOps.push({
      operationId: row.operation_id,
      machineCode: meta?.machine_code ?? "MWS-01",
      startedAt: meta?.started_at ?? null,
      wireSerial: meta?.wire_serial ?? null,
      stoneName: meta?.stone_names ?? null,
      resolution: ws.resolution,
      peakRiskScore: Number(ws.peak_risk_score ?? 0),
      peakRiskLevel: ws.peak_risk_level ?? "safe",
      peakRiskDepthMm: ws.peak_risk_depth_mm ?? null,
      maxDancerPeak: ws.max_dancer_peak ?? null,
      steadyTorquePeakPct: ws.steady_torque_peak_pct ?? null,
      maxTensionDriftN: ws.max_tension_drift_n ?? null,
      nearMissCount: Number(ws.near_miss_count ?? 0),
    });
  }

  // Confirmed wire break counts per wire serial & historical calibration dataset
  const confirmedBreakStops = (stopsRes.data ?? []).filter((s) =>
    isConfirmedWireBreakStop(s.category)
  );
  const breaksByWireSerial = new Map<string, number>();
  for (const br of confirmedBreakStops) {
    const meta = opMetaById.get(br.operation_id);
    if (meta?.wire_serial) {
      breaksByWireSerial.set(
        meta.wire_serial,
        (breaksByWireSerial.get(meta.wire_serial) ?? 0) + 1
      );
    }
  }

  // Pre-Cut options: Wires, Grooves, Stones
  const wireKpiBySerial = new Map(
    (wireKpisRes.data ?? [])
      .filter((w) => w.wire_serial)
      .map((w) => [w.wire_serial!, w])
  );
  const wireOptions: PreCutWireOption[] = (wiresRes.data ?? [])
    .filter((w) => w.serial)
    .map((w) => {
      const kpi = wireKpiBySerial.get(w.serial!);
      const pred = predictWireRemainingLife({
        initialBeadMm: w.bead_diameter_initial_mm,
        minBeadMm: w.bead_diameter_min_mm,
        currentBeadMm: kpi?.estimated_bead_diameter_mm ?? w.bead_diameter_initial_mm,
        totalAreaM2: kpi?.total_area_m2 ?? 0,
        dbStatus: w.status,
      });
      return {
        serial: w.serial!,
        lifeRemainingPct: pred.lifeRemainingPct,
        priorBreaks: breaksByWireSerial.get(w.serial!) ?? 0,
        urgency: pred.urgency,
      };
    });

  const grooveOptions: PreCutGrooveOption[] = (
    grooveSetsRes.error ? [] : (grooveSetsRes.data ?? [])
  )
    .filter((g) => g.groove_set_id !== null && g.drum_id !== null)
    .map((g) => {
      const health = computeGrooveSetHealth(g);
      const wearStage: "early" | "mid" | "late" | "overdue" =
        health.useWearPct >= 100
          ? "overdue"
          : health.useWearPct >= 80
            ? "late"
            : health.useWearPct >= 45
              ? "mid"
              : "early";
      return {
        id: g.groove_set_id!,
        machineCode: g.machine_code ?? "MWS-01",
        label: `${g.machine_code ?? "MWS-01"} · ${g.drum_serial ?? "Drum"} · Groove #${g.groove_set ?? 1}`,
        wearStage,
        useWearPct: health.useWearPct,
      };
    });

  const [stonesTableRes, healthyStepsRes] = await Promise.all([
    supabase.from("stones").select("name, hardness").limit(150),
    supabase
      .from("operation_steps")
      .select("operation_id, feed_vel_mm_min, a1_tension_n")
      .gt("feed_vel_mm_min", 0)
      .limit(1000),
  ]);

  const hardnessByStone = new Map<string, number>();
  for (const s of stonesTableRes.data ?? []) {
    if (s.name && s.hardness !== null) {
      hardnessByStone.set(s.name.toLowerCase(), Number(s.hardness));
    }
  }

  // Load telemetry PER OPERATION (avoids multi-op 1000/8000-row truncation on long 20h cuts)
  const breakOpIds = Array.from(
    new Set(confirmedBreakStops.map((b) => b.operation_id))
  ).slice(0, 12);
  const breakOpSet = new Set(breakOpIds);

  // Derive break-free stone feed & tension benchmarks from completed non-break operations
  const feedSumByStone = new Map<string, { sum: number; count: number; tensionSum: number; tensionCount: number }>();
  for (const st of healthyStepsRes.data ?? []) {
    if (breakOpSet.has(st.operation_id)) continue;
    const meta = opMetaById.get(st.operation_id);
    const stoneKey = meta?.stone_names?.split(/[,/]/)[0]?.trim().toLowerCase();
    if (!stoneKey) continue;
    const cur = feedSumByStone.get(stoneKey) ?? { sum: 0, count: 0, tensionSum: 0, tensionCount: 0 };
    if (st.feed_vel_mm_min && st.feed_vel_mm_min > 0.2) {
      cur.sum += Number(st.feed_vel_mm_min);
      cur.count += 1;
    }
    if (st.a1_tension_n && st.a1_tension_n > 20) {
      cur.tensionSum += Number(st.a1_tension_n);
      cur.tensionCount += 1;
    }
    feedSumByStone.set(stoneKey, cur);
  }

  const stoneOptions: PreCutStoneOption[] = (stoneKpisRes.data ?? [])
    .filter((s) => s.stone_name)
    .map((s) => {
      const key = s.stone_name!.toLowerCase();
      const bench = feedSumByStone.get(key);
      return {
        name: s.stone_name!,
        hardness: hardnessByStone.get(key) ?? null,
        benchmarkFeedMmMin:
          bench && bench.count > 0
            ? Math.round((bench.sum / bench.count) * 100) / 100
            : 1.65,
        benchmarkTensionN:
          bench && bench.tensionCount > 0
            ? Math.round(bench.tensionSum / bench.tensionCount)
            : 180,
      };
    });

  const healthyOpIds = (opsMetaRes.data ?? [])
    .filter(
      (o) =>
        o.operation_id !== null &&
        o.status === "completed" &&
        !breakOpSet.has(o.operation_id)
    )
    .map((o) => o.operation_id!)
    .slice(0, 8);

  const calOpIds = [...breakOpIds, ...healthyOpIds];
  const telemetryByOp = new Map<number, CalibrationOperationTelemetry>();

  if (calOpIds.length > 0) {
    const [calStepsRes, ...perOpTelemResults] = await Promise.all([
      supabase
        .from("operation_steps")
        .select("operation_id, a1_tension_n, a2_tension_n")
        .in("operation_id", calOpIds)
        .limit(500),
      ...calOpIds.map((opId) =>
        supabase
          .from("telemetry")
          .select("operation_id, ts, channels")
          .eq("operation_id", opId)
          .order("ts", { ascending: false })
          .limit(breakOpSet.has(opId) ? 600 : 120)
      ),
    ]);

    const tensionByOp = new Map<number, number>();
    for (const st of calStepsRes.data ?? []) {
      if (!tensionByOp.has(st.operation_id) && (st.a1_tension_n ?? 0) > 20) {
        tensionByOp.set(st.operation_id, Number(st.a1_tension_n));
      }
    }

    for (const res of perOpTelemResults) {
      const rows = [...(res.data ?? [])].reverse();
      for (const row of rows) {
        let bucket = telemetryByOp.get(row.operation_id);
        if (!bucket) {
          const meta = opMetaById.get(row.operation_id);
          bucket = {
            operationId: row.operation_id,
            machineCode: meta?.machine_code ?? "MWS-01",
            wireSerial: meta?.wire_serial ?? null,
            stoneName: meta?.stone_names ?? null,
            plannedTensionN: tensionByOp.get(row.operation_id) ?? 180,
            points: [],
          };
          telemetryByOp.set(row.operation_id, bucket);
        }
        bucket.points.push({
          ts: String(row.ts).replace(" ", "T").slice(0, 19),
          channels: (row.channels ?? {}) as Record<string, number>,
        });
      }
    }
  }

  const calibration = computeWireBreakCalibration({
    breakStops: confirmedBreakStops.map((s) => ({
      operation_id: s.operation_id,
      stopped_at: s.stopped_at,
      feed_pos_mm: s.feed_pos_mm,
      category: s.category,
      duration_min: s.duration_min,
      reason: s.reason,
    })),
    telemetryByOp,
    currentThresholds: resolveWireGuardThresholds(config.kpi_config),
  });

  return (
    <div className="p-space-lg space-y-space-lg max-w-[1720px] mx-auto w-full">
      <PageHeroBanner
        icon="gpp_maybe"
        sectionTag={l("PRODUCTION SAFETY", "حماية الإنتاج")}
        title={l(
          "Wire Break Guard & Early Warning",
          "حماية انقطاع السلك والإنذار المبكر"
        )}
        description={l(
          "Physics-based wire stability monitoring, live 5-second stop alerts, pre-cut recipe risk checks, and historical pre-break threshold calibration.",
          "مراقبة استقرار السلك الماسي، إنذارات إيقاف لحظية قبل الانقطاع، فحص خطورة ما قبل القصة، ومعايرة العتبات من تاريخ الانقطاعات السابقة."
        )}
      />

      <WireGuardHubClient
        userRole={profile?.role ?? "viewer"}
        machines={machineList.map((m) => ({ code: m.code, name: m.name }))}
        liveCards={liveCards}
        recentEvents={recentEvents}
        nearMissOps={nearMissOps}
        wireOptions={wireOptions}
        grooveOptions={grooveOptions}
        stoneOptions={stoneOptions}
        calibration={calibration}
      />
    </div>
  );
}
