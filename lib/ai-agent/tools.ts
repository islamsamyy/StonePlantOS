import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "../database.types";
import type { PlatformConfig } from "../platform-config";
import { formatMoney } from "../platform-config";
import type {
  AiMemoryNoteRow,
  EvidenceBlock,
  MemoryCategory,
  MemoryScope,
} from "./types";

export interface AiToolContext {
  supabase: SupabaseClient<Database>;
  userId: string;
  locale: "en" | "ar";
  machineCode?: string | null;
  days: number;
  config: PlatformConfig;
}

export interface ToolExecutionResult {
  toolName: string;
  summary: Record<string, unknown>;
  evidence: EvidenceBlock[];
  memoryWarning?: string;
}

export function isMissingRelationError(err: unknown): boolean {
  if (!err || typeof err !== "object") return false;
  const e = err as { code?: string; message?: string };
  if (e.code === "42P01" || e.code === "PGRST205") return true;
  if (
    typeof e.message === "string" &&
    (e.message.includes("does not exist") || e.message.includes("schema cache"))
  ) {
    return true;
  }
  return false;
}

function safeNum(v: number | null | undefined): number {
  return typeof v === "number" && Number.isFinite(v) ? v : 0;
}

function fmtNum(v: number, decimals = 1): string {
  if (!Number.isFinite(v)) return "0";
  return v.toLocaleString("en-US", {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });
}

function sinceIso(days: number): string | null {
  if (!Number.isFinite(days) || days >= 3000) return null;
  const d = new Date(Date.now() - days * 24 * 60 * 60 * 1000);
  return d.toISOString();
}

function sinceDateOnly(days: number): string | null {
  const iso = sinceIso(days);
  return iso ? iso.slice(0, 10) : null;
}

function lbl(locale: "en" | "ar", en: string, ar: string): string {
  return locale === "ar" ? ar : en;
}

// -----------------------------------------------------------------------------
// 1. Executive Overview
// -----------------------------------------------------------------------------
export async function getExecutiveOverview(
  ctx: AiToolContext
): Promise<ToolExecutionResult> {
  const cutoff = sinceIso(ctx.days);

  let opQuery = ctx.supabase
    .from("operation_kpis")
    .select(
      "operation_id, machine_code, started_at, status, area_m2, slabs, hours, rate_m2_h, line_m, line_per_m2, power_used_kwh, power_per_m2_kwh, downtime_before_h"
    )
    .order("started_at", { ascending: false })
    .limit(500);

  if (cutoff) opQuery = opQuery.gte("started_at", cutoff);
  if (ctx.machineCode) opQuery = opQuery.eq("machine_code", ctx.machineCode);

  const [opsRes, dqRes, alertFeed] = await Promise.all([
    opQuery,
    ctx.supabase
      .from("data_quality_score")
      .select("score_pct, open_errors, open_checks, total_operations")
      .maybeSingle(),
    import("../alert-center-server")
      .then((m) => m.getSmartAlertFeed(ctx.supabase, ctx.locale))
      .catch(() => ({
        alerts: [],
        counts: { total: 0, critical: 0, warning: 0, info: 0 },
      })),
  ]);

  const ops = opsRes.data ?? [];
  const totalArea = ops.reduce((s, r) => s + safeNum(r.area_m2), 0);
  const totalSlabs = ops.reduce((s, r) => s + safeNum(r.slabs), 0);
  const totalHours = ops.reduce((s, r) => s + safeNum(r.hours), 0);
  const totalWireM = ops.reduce((s, r) => s + safeNum(r.line_m), 0);
  const totalKwh = ops.reduce((s, r) => s + safeNum(r.power_used_kwh), 0);
  const totalDowntimeH = ops.reduce(
    (s, r) => s + Math.max(0, safeNum(r.downtime_before_h)),
    0
  );

  const avgRate = totalHours > 0 ? totalArea / totalHours : 0;
  const avgWirePerM2 = totalArea > 0 ? totalWireM / totalArea : 0;
  const avgKwhPerM2 = totalArea > 0 ? totalKwh / totalArea : 0;
  const utilPct =
    totalHours + totalDowntimeH > 0
      ? (totalHours / (totalHours + totalDowntimeH)) * 100
      : 0;

  const dqScore = safeNum(dqRes.data?.score_pct);
  const criticalAlerts = alertFeed.counts.critical;
  const totalAlerts = alertFeed.counts.total;

  const evidence: EvidenceBlock[] = [
    {
      kind: "metrics",
      title: lbl(
        ctx.locale,
        `Executive Production Snapshot (${ctx.days >= 3000 ? "All Time" : `Last ${ctx.days}d`})`,
        `ملخص الإنتاج التنفيذي (${ctx.days >= 3000 ? "كل الفترات" : `آخر ${ctx.days} يوم`})`
      ),
      items: [
        {
          label: lbl(ctx.locale, "Operations", "العمليات"),
          value: String(ops.length),
          sublabel: `${fmtNum(totalSlabs, 0)} ${lbl(ctx.locale, "slabs", "لوح")}`,
        },
        {
          label: lbl(ctx.locale, "Total Area", "إجمالي المساحة"),
          value: `${fmtNum(totalArea, 1)} m²`,
          sublabel: `${fmtNum(avgRate, 2)} m²/h`,
          tone:
            avgRate >= ctx.config.kpi_config.target_rate_m2_h
              ? "good"
              : ops.length > 0
                ? "warn"
                : "default",
        },
        {
          label: lbl(ctx.locale, "Utilization", "نسبة التشغيل"),
          value: `${fmtNum(utilPct, 1)}%`,
          sublabel: `${fmtNum(totalDowntimeH, 1)}h ${lbl(ctx.locale, "idle", "توقف")}`,
          tone:
            utilPct >= ctx.config.kpi_config.utilization_target_pct
              ? "good"
              : ops.length > 0
                ? "warn"
                : "default",
        },
        {
          label: lbl(ctx.locale, "Wire Wear", "استهلاك السلك"),
          value: `${fmtNum(avgWirePerM2, 2)} m/m²`,
          sublabel: `${fmtNum(avgKwhPerM2, 2)} kWh/m²`,
          tone:
            avgWirePerM2 > ctx.config.kpi_config.max_wire_per_m2
              ? "critical"
              : "default",
        },
        {
          label: lbl(ctx.locale, "Smart Alerts", "التنبيهات النشطة"),
          value: String(totalAlerts),
          sublabel: `${criticalAlerts} ${lbl(ctx.locale, "critical", "حرج")}`,
          tone: criticalAlerts > 0 ? "critical" : totalAlerts > 0 ? "warn" : "good",
        },
        {
          label: lbl(ctx.locale, "Data Quality", "جودة البيانات"),
          value: `${fmtNum(dqScore, 1)}%`,
          sublabel: `${safeNum(dqRes.data?.open_errors)} ${lbl(ctx.locale, "errors", "أخطاء")}`,
        },
      ],
    },
  ];

  if (alertFeed.alerts.length > 0) {
    evidence.push({
      kind: "table",
      title: lbl(ctx.locale, "Top Active Alerts", "أهم التنبيهات النشطة"),
      columns: [
        lbl(ctx.locale, "Severity", "الخطورة"),
        lbl(ctx.locale, "Module", "القسم"),
        lbl(ctx.locale, "Alert", "التنبيه"),
      ],
      rows: alertFeed.alerts.slice(0, 5).map((a) => [
        a.severity.toUpperCase(),
        a.category,
        a.title,
      ]),
    });
  }

  return {
    toolName: "get_executive_overview",
    summary: {
      days: ctx.days,
      machineCode: ctx.machineCode ?? "ALL",
      operationsCount: ops.length,
      totalAreaM2: Number(totalArea.toFixed(2)),
      totalSlabs: Math.round(totalSlabs),
      totalHours: Number(totalHours.toFixed(2)),
      totalDowntimeHours: Number(totalDowntimeH.toFixed(2)),
      utilizationPct: Number(utilPct.toFixed(1)),
      avgRateM2H: Number(avgRate.toFixed(2)),
      avgWirePerM2: Number(avgWirePerM2.toFixed(2)),
      avgKwhPerM2: Number(avgKwhPerM2.toFixed(2)),
      dataQualityScorePct: Number(dqScore.toFixed(1)),
      totalAlerts,
      criticalAlerts,
      topAlerts: alertFeed.alerts.slice(0, 5).map((a) => ({
        severity: a.severity,
        category: a.category,
        title: a.title,
      })),
    },
    evidence,
  };
}

// -----------------------------------------------------------------------------
// 2. Costing & Gross Margins
// -----------------------------------------------------------------------------
export async function getCostingAndMargins(
  ctx: AiToolContext
): Promise<ToolExecutionResult> {
  const cutoff = sinceIso(ctx.days);
  let q = ctx.supabase
    .from("operation_cost_kpis")
    .select(
      "operation_id, started_at, stone_names, wire_serial, area_m2, wire_cost, power_cost, labour_cost, depreciation_cost, total_cost, cost_per_m2, estimated_revenue"
    )
    .order("started_at", { ascending: false })
    .limit(300);

  if (cutoff) q = q.gte("started_at", cutoff);
  const { data } = await q;
  const rows = data ?? [];

  const totalCost = rows.reduce((s, r) => s + safeNum(r.total_cost), 0);
  const totalRevenue = rows.reduce((s, r) => s + safeNum(r.estimated_revenue), 0);
  const totalArea = rows.reduce((s, r) => s + safeNum(r.area_m2), 0);
  const totalWireCost = rows.reduce((s, r) => s + safeNum(r.wire_cost), 0);
  const totalPowerCost = rows.reduce((s, r) => s + safeNum(r.power_cost), 0);
  const grossMargin = totalRevenue - totalCost;
  const marginPct = totalRevenue > 0 ? (grossMargin / totalRevenue) * 100 : 0;
  const avgCostPerM2 = totalArea > 0 ? totalCost / totalArea : 0;

  const topCostly = [...rows]
    .filter((r) => safeNum(r.cost_per_m2) > 0)
    .sort((a, b) => safeNum(b.cost_per_m2) - safeNum(a.cost_per_m2))
    .slice(0, 5);

  const money = (v: number) => formatMoney(v, ctx.config.localization_config);

  const evidence: EvidenceBlock[] = [
    {
      kind: "metrics",
      title: lbl(ctx.locale, "Costing & Gross Margin", "التكاليف وهامش الربح"),
      items: [
        {
          label: lbl(ctx.locale, "Avg Cost / m²", "متوسط التكلفة / م²"),
          value: money(avgCostPerM2),
          tone:
            avgCostPerM2 > ctx.config.kpi_config.max_cost_per_m2
              ? "critical"
              : rows.length > 0
                ? "good"
                : "default",
        },
        {
          label: lbl(ctx.locale, "Total Cost", "إجمالي التكلفة"),
          value: money(totalCost),
          sublabel: `${lbl(ctx.locale, "Wire", "سلك")}: ${money(totalWireCost)}`,
        },
        {
          label: lbl(ctx.locale, "Est. Revenue", "الإيراد التقديري"),
          value: money(totalRevenue),
          sublabel: `${lbl(ctx.locale, "Power", "كهرباء")}: ${money(totalPowerCost)}`,
        },
        {
          label: lbl(ctx.locale, "Gross Margin", "هامش الربح"),
          value: `${fmtNum(marginPct, 1)}%`,
          sublabel: money(grossMargin),
          tone: grossMargin >= 0 ? "good" : "critical",
        },
      ],
    },
  ];

  if (topCostly.length > 0) {
    evidence.push({
      kind: "table",
      title: lbl(ctx.locale, "Highest Unit-Cost Operations", "أعلى العمليات تكلفة للمتر"),
      columns: [
        lbl(ctx.locale, "Op #", "عملية #"),
        lbl(ctx.locale, "Stone", "الحجر"),
        lbl(ctx.locale, "Area m²", "المساحة م²"),
        lbl(ctx.locale, "Cost / m²", "التكلفة / م²"),
      ],
      rows: topCostly.map((r) => [
        `#${r.operation_id ?? "-"}`,
        r.stone_names ?? "-",
        fmtNum(safeNum(r.area_m2), 1),
        money(safeNum(r.cost_per_m2)),
      ]),
    });
  }

  return {
    toolName: "get_costing_and_margins",
    summary: {
      operationsCount: rows.length,
      totalCost: Number(totalCost.toFixed(2)),
      totalRevenue: Number(totalRevenue.toFixed(2)),
      grossMargin: Number(grossMargin.toFixed(2)),
      marginPct: Number(marginPct.toFixed(1)),
      avgCostPerM2: Number(avgCostPerM2.toFixed(2)),
      wireCostSharePct: totalCost > 0 ? Number(((totalWireCost / totalCost) * 100).toFixed(1)) : 0,
      powerCostSharePct: totalCost > 0 ? Number(((totalPowerCost / totalCost) * 100).toFixed(1)) : 0,
      highestUnitCostOps: topCostly.map((r) => ({
        operation_id: r.operation_id,
        stone: r.stone_names,
        cost_per_m2: safeNum(r.cost_per_m2),
      })),
    },
    evidence,
  };
}

// -----------------------------------------------------------------------------
// 3. Wire Performance & Diamond Wear
// -----------------------------------------------------------------------------
export async function getWirePerformance(
  ctx: AiToolContext
): Promise<ToolExecutionResult> {
  const { data } = await ctx.supabase
    .from("wire_kpis")
    .select(
      "wire_serial, wire_status, operations_count, total_area_m2, total_line_used_m, line_per_m2, estimated_bead_diameter_mm, bead_diameter_min_mm"
    )
    .order("line_per_m2", { ascending: false, nullsFirst: false })
    .limit(50);

  const wires = data ?? [];
  const activeWires = wires.filter((w) => w.wire_status !== "retired");
  const totalArea = wires.reduce((s, w) => s + safeNum(w.total_area_m2), 0);
  const totalLine = wires.reduce((s, w) => s + safeNum(w.total_line_used_m), 0);
  const avgWear = totalArea > 0 ? totalLine / totalArea : 0;
  const nearEndOfLife = activeWires.filter((w) => {
    const est = safeNum(w.estimated_bead_diameter_mm);
    const min = safeNum(w.bead_diameter_min_mm);
    return est > 0 && min > 0 && est - min <= 0.3;
  });

  const evidence: EvidenceBlock[] = [
    {
      kind: "metrics",
      title: lbl(ctx.locale, "Diamond Wire Fleet", "أداء أسلاك الماس"),
      items: [
        {
          label: lbl(ctx.locale, "Tracked Wires", "الأسلاك المسجلة"),
          value: String(wires.length),
          sublabel: `${activeWires.length} ${lbl(ctx.locale, "active", "نشط")}`,
        },
        {
          label: lbl(ctx.locale, "Fleet Avg Wear", "متوسط الاستهلاك"),
          value: `${fmtNum(avgWear, 2)} m/m²`,
          tone:
            avgWear > ctx.config.kpi_config.max_wire_per_m2 ? "critical" : "good",
        },
        {
          label: lbl(ctx.locale, "Near Min Bead", "قارب على انتهاء العمر"),
          value: String(nearEndOfLife.length),
          tone: nearEndOfLife.length > 0 ? "warn" : "good",
        },
      ],
    },
  ];

  if (wires.length > 0) {
    evidence.push({
      kind: "table",
      title: lbl(ctx.locale, "Highest Wear Wire Spools", "أعلى الأسلاك استهلاكاً"),
      columns: [
        lbl(ctx.locale, "Serial", "السيريال"),
        lbl(ctx.locale, "Status", "الحالة"),
        lbl(ctx.locale, "Area m²", "المساحة م²"),
        lbl(ctx.locale, "m / m²", "م / م²"),
        lbl(ctx.locale, "Est. Bead", "قطر الخرزة"),
      ],
      rows: wires.slice(0, 6).map((w) => [
        w.wire_serial ?? "-",
        w.wire_status ?? "-",
        fmtNum(safeNum(w.total_area_m2), 1),
        fmtNum(safeNum(w.line_per_m2), 2),
        w.estimated_bead_diameter_mm
          ? `${fmtNum(w.estimated_bead_diameter_mm, 2)} mm`
          : "-",
      ]),
    });
  }

  return {
    toolName: "get_wire_performance",
    summary: {
      totalWires: wires.length,
      activeWires: activeWires.length,
      avgWearMPerM2: Number(avgWear.toFixed(2)),
      nearEndOfLifeCount: nearEndOfLife.length,
      worstWires: wires.slice(0, 5).map((w) => ({
        serial: w.wire_serial,
        status: w.wire_status,
        line_per_m2: safeNum(w.line_per_m2),
        area_m2: safeNum(w.total_area_m2),
      })),
    },
    evidence,
  };
}

// -----------------------------------------------------------------------------
// 4. Roller Drums & Groove Status
// -----------------------------------------------------------------------------
export async function getRollerGrooveStatus(
  ctx: AiToolContext
): Promise<ToolExecutionResult> {
  const [drumsRes, setsRes] = await Promise.all([
    ctx.supabase
      .from("roller_drum_kpis")
      .select(
        "serial, name, status, mounted_machine_code, coating_life_pct, estimated_regrooves_left, worn_sets_count, total_area_m2"
      )
      .order("coating_life_pct", { ascending: true })
      .limit(20),
    ctx.supabase
      .from("roller_groove_set_kpis")
      .select(
        "drum_serial, groove_set, status, current_uses, max_uses, pitch_mm, target_slab_thickness_mm"
      )
      .order("current_uses", { ascending: false })
      .limit(30),
  ]);

  const drums = drumsRes.data ?? [];
  const sets = setsRes.data ?? [];
  const mounted = drums.filter((d) => d.status === "mounted");
  const wornSets = sets.filter(
    (s) =>
      s.status === "worn" ||
      (safeNum(s.max_uses) > 0 && safeNum(s.current_uses) / safeNum(s.max_uses) >= 0.85)
  );

  const evidence: EvidenceBlock[] = [
    {
      kind: "metrics",
      title: lbl(ctx.locale, "Roller Drums & Grooves", "الأسطوانات وأخاديد الرولر"),
      items: [
        {
          label: lbl(ctx.locale, "Total Drums", "إجمالي الأسطوانات"),
          value: String(drums.length),
          sublabel: `${mounted.length} ${lbl(ctx.locale, "mounted", "مركبة")}`,
        },
        {
          label: lbl(ctx.locale, "Groove Sets >= 85%", "مجموعات أخاديد >= 85%"),
          value: String(wornSets.length),
          tone: wornSets.length > 0 ? "warn" : "good",
        },
      ],
    },
  ];

  if (drums.length > 0) {
    evidence.push({
      kind: "table",
      title: lbl(ctx.locale, "Roller Drum Coating Health", "حالة طلاء الأسطوانات"),
      columns: [
        lbl(ctx.locale, "Serial", "السيريال"),
        lbl(ctx.locale, "Status", "الحالة"),
        lbl(ctx.locale, "Coating Life", "عمر الطلاء"),
        lbl(ctx.locale, "Regrooves Left", "تخديدات متبقية"),
      ],
      rows: drums.slice(0, 6).map((d) => [
        d.serial ?? "-",
        d.status ?? "-",
        `${fmtNum(safeNum(d.coating_life_pct), 1)}%`,
        String(safeNum(d.estimated_regrooves_left)),
      ]),
    });
  }

  return {
    toolName: "get_roller_groove_status",
    summary: {
      totalDrums: drums.length,
      mountedDrums: mounted.length,
      wornOrNearLimitSets: wornSets.length,
      drums: drums.slice(0, 5).map((d) => ({
        serial: d.serial,
        status: d.status,
        coating_life_pct: safeNum(d.coating_life_pct),
        regrooves_left: safeNum(d.estimated_regrooves_left),
      })),
    },
    evidence,
  };
}

// -----------------------------------------------------------------------------
// 5. Downtime & In-Operation Stops
// -----------------------------------------------------------------------------
export async function getDowntimeAndStops(
  ctx: AiToolContext
): Promise<ToolExecutionResult> {
  const cutoff = sinceIso(ctx.days);
  let gapQ = ctx.supabase
    .from("downtime_gaps")
    .select("operation_id, gap_start, gap_hours, is_overlap, category, reason")
    .neq("is_overlap", true)
    .order("gap_hours", { ascending: false, nullsFirst: false })
    .limit(200);
  if (cutoff) gapQ = gapQ.gte("gap_start", cutoff);

  // operation_stops.stopped_at is HH:MM wall-clock text, so filter stops via matching operation_ids
  let opIds: number[] | null = null;
  if (cutoff || ctx.machineCode) {
    let opQ = ctx.supabase
      .from("operation_kpis")
      .select("operation_id")
      .order("started_at", { ascending: false })
      .limit(500);
    if (cutoff) opQ = opQ.gte("started_at", cutoff);
    if (ctx.machineCode) opQ = opQ.eq("machine_code", ctx.machineCode);
    const { data: opRows } = await opQ;
    opIds = (opRows ?? [])
      .map((r) => r.operation_id)
      .filter((id): id is number => typeof id === "number");
  }

  let stopPromise: PromiseLike<{
    data: Array<{
      operation_id: number;
      category: string;
      duration_min: number;
      reason: string | null;
      stopped_at: string;
    }> | null;
  }>;
  if (opIds !== null && opIds.length === 0) {
    stopPromise = Promise.resolve({ data: [] });
  } else {
    let stopQ = ctx.supabase
      .from("operation_stops")
      .select("operation_id, category, duration_min, reason, stopped_at")
      .order("duration_min", { ascending: false })
      .limit(200);
    if (opIds !== null) stopQ = stopQ.in("operation_id", opIds);
    stopPromise = stopQ;
  }

  const [gapsRes, stopsRes] = await Promise.all([gapQ, stopPromise]);
  const gaps = (gapsRes.data ?? []).filter(
    (g) => g.is_overlap !== true && safeNum(g.gap_hours) >= 0
  );
  const stops = stopsRes.data ?? [];

  const totalGapHours = gaps.reduce((s, g) => s + Math.max(0, safeNum(g.gap_hours)), 0);
  const totalInOpHours =
    stops.reduce((s, st) => s + safeNum(st.duration_min), 0) / 60;

  const byCat = new Map<string, number>();
  for (const g of gaps) {
    const cat = g.category || "Unclassified";
    byCat.set(cat, (byCat.get(cat) ?? 0) + safeNum(g.gap_hours));
  }
  for (const st of stops) {
    const cat = st.category || "In-Op Stop";
    byCat.set(cat, (byCat.get(cat) ?? 0) + safeNum(st.duration_min) / 60);
  }
  const topCategories = [...byCat.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 6);

  const evidence: EvidenceBlock[] = [
    {
      kind: "metrics",
      title: lbl(ctx.locale, "Downtime & Stops Summary", "ملخص الأعطال والتوقفات"),
      items: [
        {
          label: lbl(ctx.locale, "Inter-Cut Idle", "توقف بين العمليات"),
          value: `${fmtNum(totalGapHours, 1)} h`,
          sublabel: `${gaps.length} ${lbl(ctx.locale, "gaps", "فواصل")}`,
        },
        {
          label: lbl(ctx.locale, "In-Operation Stops", "توقفات أثناء النشر"),
          value: `${fmtNum(totalInOpHours, 1)} h`,
          sublabel: `${stops.length} ${lbl(ctx.locale, "stops", "توقف")}`,
        },
        {
          label: lbl(ctx.locale, "Total Downtime", "إجمالي التوقف"),
          value: `${fmtNum(totalGapHours + totalInOpHours, 1)} h`,
          tone: totalGapHours + totalInOpHours > 24 ? "warn" : "default",
        },
      ],
    },
  ];

  if (topCategories.length > 0) {
    evidence.push({
      kind: "table",
      title: lbl(ctx.locale, "Top Downtime Causes", "أبرز أسباب التوقف"),
      columns: [
        lbl(ctx.locale, "Category", "السبب / الفئة"),
        lbl(ctx.locale, "Hours", "الساعات"),
      ],
      rows: topCategories.map(([cat, hrs]) => [cat, `${fmtNum(hrs, 2)} h`]),
    });
  }

  return {
    toolName: "get_downtime_and_stops",
    summary: {
      interCutGapHours: Number(totalGapHours.toFixed(2)),
      inOpStopHours: Number(totalInOpHours.toFixed(2)),
      totalDowntimeHours: Number((totalGapHours + totalInOpHours).toFixed(2)),
      topCategories: topCategories.map(([category, hours]) => ({
        category,
        hours: Number(hours.toFixed(2)),
      })),
    },
    evidence,
  };
}

// -----------------------------------------------------------------------------
// 6. Stone & Block Yard Analytics
// -----------------------------------------------------------------------------
export async function getStoneAndBlockAnalytics(
  ctx: AiToolContext
): Promise<ToolExecutionResult> {
  const [stonesRes, blocksRes, bundlesRes] = await Promise.all([
    ctx.supabase
      .from("stone_kpis")
      .select(
        "stone_name, operations_count, total_area_m2, speed_m2_h, line_per_m2, power_per_m2_kwh"
      )
      .order("total_area_m2", { ascending: false, nullsFirst: false })
      .limit(15),
    ctx.supabase.from("raw_blocks").select("status, volume_m3").limit(500),
    ctx.supabase.from("slab_bundles").select("status, area_m2").limit(500),
  ]);

  const stones = stonesRes.data ?? [];
  const blocks = blocksRes.data ?? [];
  const bundles = bundlesRes.data ?? [];
  const inYardBlocks = blocks.filter((b) => b.status === "in_yard").length;
  const availableSlabsM2 = bundles
    .filter((b) => b.status === "in_stock")
    .reduce((s, b) => s + safeNum(b.area_m2), 0);

  const evidence: EvidenceBlock[] = [
    {
      kind: "metrics",
      title: lbl(ctx.locale, "Stones & Block Yard", "الأحجار وساحة الكتل"),
      items: [
        {
          label: lbl(ctx.locale, "Stone Types Cut", "أنواع الأحجار المنشورة"),
          value: String(stones.length),
        },
        {
          label: lbl(ctx.locale, "Raw Blocks in Yard", "كتل خام في الساحة"),
          value: String(inYardBlocks),
        },
        {
          label: lbl(ctx.locale, "Available Slab Stock", "مخزون الألواح المتاح"),
          value: `${fmtNum(availableSlabsM2, 1)} m²`,
        },
      ],
    },
  ];

  if (stones.length > 0) {
    evidence.push({
      kind: "table",
      title: lbl(ctx.locale, "Top Stones by Volume", "أكثر الأحجار إنتاجاً"),
      columns: [
        lbl(ctx.locale, "Stone", "الحجر"),
        lbl(ctx.locale, "Area m²", "المساحة م²"),
        lbl(ctx.locale, "Speed m²/h", "السرعة م²/س"),
        lbl(ctx.locale, "Wire m/m²", "السلك م/م²"),
      ],
      rows: stones.slice(0, 6).map((st) => [
        st.stone_name ?? "-",
        fmtNum(safeNum(st.total_area_m2), 1),
        fmtNum(safeNum(st.speed_m2_h), 2),
        fmtNum(safeNum(st.line_per_m2), 2),
      ]),
    });
  }

  return {
    toolName: "get_stone_and_block_analytics",
    summary: {
      stoneTypesCount: stones.length,
      rawBlocksInYard: inYardBlocks,
      availableSlabsM2: Number(availableSlabsM2.toFixed(1)),
      topStones: stones.slice(0, 5).map((st) => ({
        name: st.stone_name,
        area_m2: safeNum(st.total_area_m2),
        speed_m2_h: safeNum(st.speed_m2_h),
        line_per_m2: safeNum(st.line_per_m2),
      })),
    },
    evidence,
  };
}

// -----------------------------------------------------------------------------
// 7. Orders & Inventory
// -----------------------------------------------------------------------------
export async function getOrdersAndInventory(
  ctx: AiToolContext
): Promise<ToolExecutionResult> {
  const [ordersRes, invRes] = await Promise.all([
    ctx.supabase
      .from("orders")
      .select("order_number, status, due_date")
      .order("due_date", { ascending: true })
      .limit(100),
    ctx.supabase
      .from("inventory_items")
      .select("sku, name, qty_on_hand, min_level, unit")
      .limit(200),
  ]);

  const orders = ordersRes.data ?? [];
  const items = invRes.data ?? [];
  const today = new Date().toISOString().slice(0, 10);
  const openOrders = orders.filter(
    (o) =>
      !["fulfilled", "delivered", "dispatched", "cancelled", "completed"].includes(
        o.status ?? ""
      )
  );
  const overdueOrders = openOrders.filter(
    (o) => typeof o.due_date === "string" && o.due_date < today
  );
  const lowStock = items.filter(
    (i) => safeNum(i.qty_on_hand) <= safeNum(i.min_level)
  );

  const evidence: EvidenceBlock[] = [
    {
      kind: "metrics",
      title: lbl(ctx.locale, "Orders & Consumables Stock", "الطلبات ومخزون المستلزمات"),
      items: [
        {
          label: lbl(ctx.locale, "Open Orders", "طلبات مفتوحة"),
          value: String(openOrders.length),
          sublabel: `${overdueOrders.length} ${lbl(ctx.locale, "overdue", "متأخرة")}`,
          tone: overdueOrders.length > 0 ? "critical" : "good",
        },
        {
          label: lbl(ctx.locale, "Low-Stock Items", "أصناف منخفضة المخزون"),
          value: String(lowStock.length),
          sublabel: `${items.length} ${lbl(ctx.locale, "tracked", "صنف مسجل")}`,
          tone: lowStock.length > 0 ? "warn" : "good",
        },
      ],
    },
  ];

  if (lowStock.length > 0) {
    evidence.push({
      kind: "table",
      title: lbl(ctx.locale, "Low-Stock Inventory Items", "أصناف تحتاج إعادة طلب"),
      columns: [
        lbl(ctx.locale, "SKU", "الكود"),
        lbl(ctx.locale, "Item", "الصنف"),
        lbl(ctx.locale, "On Hand", "المتاح"),
        lbl(ctx.locale, "Reorder At", "حد الطلب"),
      ],
      rows: lowStock.slice(0, 6).map((i) => [
        i.sku ?? "-",
        i.name ?? "-",
        `${fmtNum(safeNum(i.qty_on_hand), 1)} ${i.unit ?? ""}`.trim(),
        fmtNum(safeNum(i.min_level), 1),
      ]),
    });
  }

  return {
    toolName: "get_orders_and_inventory",
    summary: {
      totalOrders: orders.length,
      openOrders: openOrders.length,
      overdueOrders: overdueOrders.length,
      lowStockCount: lowStock.length,
      lowStockItems: lowStock.slice(0, 5).map((i) => ({
        sku: i.sku,
        name: i.name,
        qty_on_hand: safeNum(i.qty_on_hand),
        min_level: safeNum(i.min_level),
      })),
    },
    evidence,
  };
}

// -----------------------------------------------------------------------------
// 8. Machine Health, Energy & Maintenance
// -----------------------------------------------------------------------------
export async function getMachineHealthAndEnergy(
  ctx: AiToolContext
): Promise<ToolExecutionResult> {
  const cutoff = sinceIso(ctx.days);
  const cutoffDate = sinceDateOnly(ctx.days);

  let healthQ = ctx.supabase
    .from("machine_health_kpis")
    .select(
      "operation_id, machine_code, max_motor_temp_c, max_bearing_temp_c, mean_main1_torque, started_at"
    )
    .order("started_at", { ascending: false })
    .limit(100);
  if (cutoff) healthQ = healthQ.gte("started_at", cutoff);
  if (ctx.machineCode) healthQ = healthQ.eq("machine_code", ctx.machineCode);

  let dailyQ = ctx.supabase
    .from("daily_kpis")
    .select("cut_date, power_used_kwh, total_area_m2")
    .order("cut_date", { ascending: false })
    .limit(90);
  if (cutoffDate) dailyQ = dailyQ.gte("cut_date", cutoffDate);

  const [healthRes, dailyRes, woRes] = await Promise.all([
    healthQ,
    dailyQ,
    ctx.supabase
      .from("work_orders")
      .select("id, title, status, priority")
      .limit(100),
  ]);

  const health = healthRes.data ?? [];
  const daily = dailyRes.data ?? [];
  const wos = woRes.data ?? [];

  const maxMotorTemp = health.reduce(
    (m, r) => Math.max(m, safeNum(r.max_motor_temp_c)),
    0
  );
  const maxBearingTemp = health.reduce(
    (m, r) => Math.max(m, safeNum(r.max_bearing_temp_c)),
    0
  );
  const totalKwh = daily.reduce((s, d) => s + safeNum(d.power_used_kwh), 0);
  const totalArea = daily.reduce((s, d) => s + safeNum(d.total_area_m2), 0);
  const kwhPerM2 = totalArea > 0 ? totalKwh / totalArea : 0;
  const openWos = wos.filter((w) => !["completed", "closed", "cancelled"].includes(w.status ?? ""));

  const evidence: EvidenceBlock[] = [
    {
      kind: "metrics",
      title: lbl(ctx.locale, "Machine Health & Energy", "صحة الماكينة والطاقة"),
      items: [
        {
          label: lbl(ctx.locale, "Peak Motor Temp", "أقصى حرارة محرك"),
          value: maxMotorTemp > 0 ? `${fmtNum(maxMotorTemp, 1)} °C` : "-",
          tone:
            maxMotorTemp >= ctx.config.kpi_config.motor_temp_crit_c
              ? "critical"
              : maxMotorTemp >= ctx.config.kpi_config.motor_temp_warn_c
                ? "warn"
                : "good",
        },
        {
          label: lbl(ctx.locale, "Peak Bearing Temp", "أقصى حرارة رومان بلي"),
          value: maxBearingTemp > 0 ? `${fmtNum(maxBearingTemp, 1)} °C` : "-",
        },
        {
          label: lbl(ctx.locale, "Energy Intensity", "كثافة الطاقة"),
          value: `${fmtNum(kwhPerM2, 2)} kWh/m²`,
          sublabel: `${fmtNum(totalKwh, 0)} kWh`,
          tone:
            kwhPerM2 > ctx.config.kpi_config.max_kwh_per_m2 ? "warn" : "good",
        },
        {
          label: lbl(ctx.locale, "Open Work Orders", "أوامر صيانة مفتوحة"),
          value: String(openWos.length),
          tone: openWos.length > 0 ? "warn" : "good",
        },
      ],
    },
  ];

  return {
    toolName: "get_machine_health_and_energy",
    summary: {
      telemetrySamples: health.length,
      peakMotorTempC: Number(maxMotorTemp.toFixed(1)),
      peakBearingTempC: Number(maxBearingTemp.toFixed(1)),
      totalKwh: Number(totalKwh.toFixed(1)),
      kwhPerM2: Number(kwhPerM2.toFixed(2)),
      openWorkOrders: openWos.length,
    },
    evidence,
  };
}

// -----------------------------------------------------------------------------
// 9. Operator Performance
// -----------------------------------------------------------------------------
export async function getOperatorPerformance(
  ctx: AiToolContext
): Promise<ToolExecutionResult> {
  const { data } = await ctx.supabase
    .from("operator_kpis")
    .select(
      "operator_name, operations_count, total_area_m2, avg_rate_m2_h, total_downtime_before_h, loop_mismatch_count"
    )
    .order("total_area_m2", { ascending: false, nullsFirst: false })
    .limit(15);

  const ops = data ?? [];
  const evidence: EvidenceBlock[] = [];
  if (ops.length > 0) {
    evidence.push({
      kind: "table",
      title: lbl(ctx.locale, "Operator Productivity Ranking", "ترتيب إنتاجية المشغلين"),
      columns: [
        lbl(ctx.locale, "Operator", "المشغل"),
        lbl(ctx.locale, "Ops", "العمليات"),
        lbl(ctx.locale, "Area m²", "المساحة م²"),
        lbl(ctx.locale, "Avg m²/h", "م²/ساعة"),
        lbl(ctx.locale, "Idle h", "توقف س"),
      ],
      rows: ops.slice(0, 8).map((o) => [
        o.operator_name ?? "-",
        String(safeNum(o.operations_count)),
        fmtNum(safeNum(o.total_area_m2), 1),
        fmtNum(safeNum(o.avg_rate_m2_h), 2),
        fmtNum(safeNum(o.total_downtime_before_h), 1),
      ]),
    });
  }

  return {
    toolName: "get_operator_performance",
    summary: {
      operatorsCount: ops.length,
      topOperators: ops.slice(0, 6).map((o) => ({
        name: o.operator_name,
        ops: safeNum(o.operations_count),
        area_m2: safeNum(o.total_area_m2),
        avg_rate_m2_h: safeNum(o.avg_rate_m2_h),
      })),
    },
    evidence,
  };
}

// -----------------------------------------------------------------------------
// 10. Search Persistent Factory Memory (Supabase `ai_memory_notes`)
// -----------------------------------------------------------------------------
export async function searchFactoryMemory(
  ctx: AiToolContext,
  query?: string
): Promise<ToolExecutionResult> {
  const { data, error } = await ctx.supabase
    .from("ai_memory_notes")
    .select("*")
    .eq("is_active", true)
    .order("is_pinned", { ascending: false })
    .order("updated_at", { ascending: false })
    .limit(40);

  if (error) {
    if (isMissingRelationError(error)) {
      return {
        toolName: "search_factory_memory",
        summary: { notes: [], count: 0 },
        evidence: [],
        memoryWarning:
          "Apply migration supabase/migrations/019_ai_agent_memory.sql to enable persistent Supabase memory.",
      };
    }
    return {
      toolName: "search_factory_memory",
      summary: { notes: [], count: 0, error: error.message },
      evidence: [],
    };
  }

  const allNotes = (data ?? []) as AiMemoryNoteRow[];
  const STOPWORDS = new Set([
    "show",
    "me",
    "the",
    "factory",
    "memory",
    "memories",
    "note",
    "notes",
    "about",
    "for",
    "what",
    "do",
    "you",
    "remember",
    "saved",
    "pinned",
    "list",
    "all",
    "اعرض",
    "الذاكرة",
    "ذاكرة",
    "الملاحظات",
    "ملاحظات",
    "المحفوظة",
    "عن",
    "في",
    "من",
  ]);
  const tokens = (query ?? "")
    .trim()
    .toLowerCase()
    .split(/[\s,.:;!?؟،]+/)
    .filter((tok) => tok.length >= 2 && !STOPWORDS.has(tok));

  const filtered =
    tokens.length > 0
      ? allNotes.filter((n) => {
          if (n.is_pinned) return true;
          const haystack = `${n.title} ${n.content} ${n.category}`.toLowerCase();
          return tokens.some((tok) => haystack.includes(tok));
        })
      : allNotes;

  const topNotes = filtered.slice(0, 10);
  const evidence: EvidenceBlock[] =
    topNotes.length > 0
      ? [
          {
            kind: "table",
            title: lbl(ctx.locale, "Supabase Factory Memory", "ذاكرة المصنع المحفوظة"),
            columns: [
              lbl(ctx.locale, "Category", "الفئة"),
              lbl(ctx.locale, "Title", "العنوان"),
              lbl(ctx.locale, "Note", "الملاحظة"),
            ],
            rows: topNotes.map((n) => [
              `${n.is_pinned ? "★ " : ""}${n.category}`,
              n.title,
              n.content.slice(0, 120),
            ]),
          },
        ]
      : [];

  return {
    toolName: "search_factory_memory",
    summary: {
      count: topNotes.length,
      notes: topNotes.map((n) => ({
        id: n.id,
        title: n.title,
        content: n.content,
        category: n.category,
        scope: n.scope,
        is_pinned: n.is_pinned,
      })),
    },
    evidence,
  };
}

// -----------------------------------------------------------------------------
// 11. Save Persistent Factory Memory (Supabase `ai_memory_notes`)
// -----------------------------------------------------------------------------
export async function saveFactoryMemory(
  ctx: AiToolContext,
  input: {
    title: string;
    content: string;
    category?: MemoryCategory;
    scope?: MemoryScope;
    isPinned?: boolean;
    sourceConversationId?: string | null;
  }
): Promise<ToolExecutionResult> {
  const { data, error } = await ctx.supabase
    .from("ai_memory_notes")
    .insert({
      created_by: ctx.userId,
      title: input.title.trim().slice(0, 160),
      content: input.content.trim().slice(0, 2000),
      category: input.category ?? "general",
      scope: input.scope ?? "plant",
      machine_code: ctx.machineCode ?? null,
      source_conversation_id: input.sourceConversationId ?? null,
      is_pinned: input.isPinned ?? true,
    })
    .select("*")
    .single();

  if (error) {
    if (isMissingRelationError(error)) {
      return {
        toolName: "save_factory_memory",
        summary: { saved: false },
        evidence: [],
        memoryWarning:
          "Apply migration supabase/migrations/019_ai_agent_memory.sql to save memory notes.",
      };
    }
    return {
      toolName: "save_factory_memory",
      summary: { saved: false, error: error.message },
      evidence: [],
    };
  }

  return {
    toolName: "save_factory_memory",
    summary: { saved: true, note: data },
    evidence: [
      {
        kind: "alert",
        severity: "info",
        title: lbl(ctx.locale, "Saved to Supabase Memory", "تم الحفظ في ذاكرة Supabase"),
        message: `${input.title}: ${input.content}`,
      },
    ],
  };
}
