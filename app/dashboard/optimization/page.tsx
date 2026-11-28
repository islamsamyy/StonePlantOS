import { createUserServerClient } from "@/lib/supabase/server";
import {
  getMachinesRegistry,
  getPlatformConfig,
} from "@/lib/platform-config-server";
import { optimizeBlockAllocation } from "@/lib/or/allocation-quote";
import {
  computeInventoryPolicy,
  forecastExponentialSmoothing,
} from "@/lib/or/reliability-inventory";
import type { SchedulableJob } from "@/lib/or/scheduler";
import { PageHeroBanner } from "../components/PageHeroBanner";
import OptimizationWorkbench, {
  type StoneRateBenchmark,
} from "./OptimizationWorkbench";
import { getDashboardLocale } from "@/lib/i18n/server";
import { createL } from "@/lib/i18n";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Operations Research & Optimization Hub | WireCut OS",
  description:
    "Cutting yield & thickness mix DP, parallel-machine saw scheduler & Gantt, block allocation, commercial quote & Monte Carlo delivery promise, EOQ/ABC inventory, and capacity what-if",
};

export default async function OptimizationPage() {
  const [supabase, config, machines, locale] = await Promise.all([
    createUserServerClient(),
    getPlatformConfig(),
    getMachinesRegistry(),
    getDashboardLocale(),
  ]);
  const l = createL(locale);

  const [
    ordersRes,
    linesRes,
    allocsRes,
    customersRes,
    stoneKpisRes,
    costInputRes,
    opsRes,
    gapsRes,
    dailyRes,
    invItemsRes,
    invMovesRes,
    rawBlocksRes,
  ] = await Promise.all([
    supabase.from("orders").select("*"),
    supabase.from("order_lines").select("*"),
    supabase.from("order_allocations").select("*"),
    supabase.from("customers").select("id, name"),
    supabase.from("stone_kpis").select("*"),
    supabase.from("cost_inputs").select("*").is("stone_id", null).maybeSingle(),
    supabase
      .from("operation_kpis")
      .select("rate_m2_h, power_per_m2_kwh")
      .eq("status", "completed")
      .limit(200),
    supabase.from("downtime_gaps").select("gap_hours").limit(200),
    supabase
      .from("daily_kpis")
      .select("cut_date, total_area_m2")
      .order("cut_date", { ascending: true })
      .limit(365),
    supabase.from("inventory_items").select("*"),
    supabase
      .from("inventory_movements")
      .select("item_id, movement_type, qty")
      .eq("movement_type", "issue")
      .limit(1000),
    supabase.from("raw_blocks").select("*").eq("status", "in_yard"),
  ]);

  const activeMachines = machines
    .filter((m) => m.status !== "retired")
    .map((m) => m.code);
  const machineCodes = activeMachines.length > 0 ? activeMachines : ["MWS-01"];

  // Stone benchmarks for Quote & Scheduler
  const stoneRateMap = new Map<string, number>();
  const stoneBenchmarks: StoneRateBenchmark[] = (stoneKpisRes.data ?? [])
    .filter((s) => s.stone_name)
    .map((s) => {
      const rate = s.speed_m2_h && s.speed_m2_h > 0 ? s.speed_m2_h : config.kpi_config.target_rate_m2_h;
      stoneRateMap.set((s.stone_name ?? "").toLowerCase(), rate);
      return {
        name: s.stone_name ?? "Marble",
        avgRateM2H: rate,
        wirePerM2: s.line_per_m2 && s.line_per_m2 > 0 ? s.line_per_m2 : 12,
        kwhPerM2: s.power_per_m2_kwh && s.power_per_m2_kwh > 0 ? s.power_per_m2_kwh : 8,
      };
    });
  if (stoneBenchmarks.length === 0) {
    stoneBenchmarks.push({
      name: "Standard Marble",
      avgRateM2H: config.kpi_config.target_rate_m2_h,
      wirePerM2: 12,
      kwhPerM2: 8,
    });
  }

  // Open order lines -> Schedulable jobs & Allocation inputs
  const customerMap = new Map((customersRes.data ?? []).map((c) => [c.id, c.name]));
  const orderMap = new Map((ordersRes.data ?? []).map((o) => [o.id, o]));
  const allocByLine = new Map<number, number>();
  for (const a of allocsRes.data ?? []) {
    allocByLine.set(
      a.order_line_id,
      (allocByLine.get(a.order_line_id) ?? 0) + (a.allocated_area_m2 ?? 0)
    );
  }

  const schedulableJobs: SchedulableJob[] = [];
  const openLinesForAlloc = [];
  let openBacklogAreaM2 = 0;

  for (const l of linesRes.data ?? []) {
    const ord = orderMap.get(l.order_id);
    if (!ord || ord.status === "fulfilled" || ord.status === "cancelled") continue;
    const remaining = Math.max(0, (l.required_area_m2 ?? 0) - (allocByLine.get(l.id) ?? 0));
    if (remaining <= 0.1) continue;
    openBacklogAreaM2 += remaining;
    const rate =
      stoneRateMap.get((l.stone_name ?? "").toLowerCase()) ??
      config.kpi_config.target_rate_m2_h;
    schedulableJobs.push({
      id: String(l.id),
      orderNumber: ord.order_number,
      customerName: customerMap.get(ord.customer_id) ?? "Customer",
      stoneName: l.stone_name,
      remainingAreaM2: remaining,
      processingHours: remaining / Math.max(1, rate),
      dueDateIso: ord.due_date,
      valueAmount: remaining * (l.unit_price_per_m2 ?? config.erp_config.default_selling_price_per_m2),
    });
    openLinesForAlloc.push({
      lineId: l.id,
      orderNumber: ord.order_number,
      stoneName: l.stone_name,
      thicknessMm: l.thickness_mm,
      remainingAreaM2: remaining,
      unitPricePerM2: l.unit_price_per_m2 ?? config.erp_config.default_selling_price_per_m2,
      dueDate: ord.due_date,
    });
  }

  const yardBlocks = (rawBlocksRes.data ?? []).map((b) => ({
    id: b.id,
    blockCode: b.block_code,
    stoneName: b.stone_name,
    lengthMm: Number(b.length_mm),
    widthMm: Number(b.width_mm),
    heightMm: Number(b.height_mm),
    purchaseCost: Number(b.purchase_cost ?? 0),
  }));

  const allocation = optimizeBlockAllocation({
    blocks: yardBlocks,
    orderLines: openLinesForAlloc,
    kerfMm: config.kpi_config.default_bead_initial_mm,
  });

  // Historical samples for Monte Carlo
  const historicalRatesM2H = (opsRes.data ?? [])
    .map((o) => o.rate_m2_h)
    .filter((r): r is number => typeof r === "number" && r > 0.5);
  const historicalGapHours = (gapsRes.data ?? [])
    .map((g) => g.gap_hours)
    .filter((h): h is number => typeof h === "number" && h >= 0 && h <= 48);

  // Monthly area series for Holt forecast
  const monthlyMap = new Map<string, number>();
  for (const d of dailyRes.data ?? []) {
    if (!d.cut_date) continue;
    const ym = d.cut_date.slice(0, 7);
    monthlyMap.set(ym, (monthlyMap.get(ym) ?? 0) + (d.total_area_m2 ?? 0));
  }
  const monthlySeries = Array.from(monthlyMap.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([period, value]) => ({ period, value }));
  const demandForecast = forecastExponentialSmoothing(monthlySeries, 3);

  // Inventory EOQ / ROP / ABC
  const issuedByItem = new Map<number, number>();
  for (const m of invMovesRes.data ?? []) {
    issuedByItem.set(m.item_id, (issuedByItem.get(m.item_id) ?? 0) + (m.qty ?? 0));
  }
  const inventoryPolicies = computeInventoryPolicy(
    (invItemsRes.data ?? []).map((it) => ({
      id: it.id,
      sku: it.sku,
      name: it.name,
      qtyOnHand: it.qty_on_hand,
      unitCost: it.unit_cost,
      annualDemandQty: Math.max(issuedByItem.get(it.id) ?? 0, it.min_level * 4),
      leadTimeDays: 7,
    }))
  );

  const avgBlockCostPerM3 =
    yardBlocks.length > 0
      ? yardBlocks.reduce((a, b) => a + b.purchaseCost, 0) /
        Math.max(
          0.1,
          yardBlocks.reduce(
            (a, b) => a + (b.lengthMm * b.widthMm * b.heightMm) / 1e9,
            0
          )
        )
      : 350;

  const avgRate =
    historicalRatesM2H.length > 0
      ? historicalRatesM2H.reduce((a, b) => a + b, 0) / historicalRatesM2H.length
      : config.kpi_config.target_rate_m2_h;

  return (
    <div className="p-space-lg space-y-space-lg max-w-[1720px] mx-auto w-full">
      <PageHeroBanner
        icon="hub"
        sectionTag={l("OPERATIONS RESEARCH SUITE", "منظومة بحوث العمليات")}
        title={l(
          "Optimization, Scheduling, Quoting & Simulation Hub",
          "مركز التحسين والجدولة والتسعير والمحاكاة"
        )}
        badge={
          <span className="px-2.5 py-0.5 rounded-full bg-secondary/15 text-secondary font-label-sm text-[10px] tracking-wider uppercase font-bold">
            {schedulableJobs.length} {l("OPEN JOBS", "أمر مفتوح")} · {yardBlocks.length}{" "}
            {l("YARD BLOCKS", "بلوك بالساحة")} · {machineCodes.length}{" "}
            {l(`SAW${machineCodes.length === 1 ? "" : "S"}`, "منشار")}
          </span>
        }
        description={l(
          "Deterministic Operations Research engines powered by live plant data: Cutting Yield DP (OR-1), Block Allocation (OR-2), Parallel-Saw Scheduler & Gantt (OR-3), Commercial Quote & Monte Carlo Delivery Promise (OR-4/10), Inventory EOQ/ABC & Holt Forecast (OR-8/9), and Capacity What-If (OR-11).",
          "محركات بحوث عمليات مبنية على بيانات المصنع الفعلية: تحسين عائد القص (OR-1)، تخصيص البلوكات (OR-2)، جدولة المناشير ومخطط جانت (OR-3)، التسعير التجاري ومحاكاة مونت كارلو لمواعيد التسليم (OR-4/10)، سياسات المخزون EOQ/ABC وتوقعات الطلب (OR-8/9)، ومحاكاة الطاقة الإنتاجية (OR-11)."
        )}
      />

      <OptimizationWorkbench
        localization={config.localization_config}
        defaultKerfMm={config.kpi_config.default_bead_initial_mm}
        defaultThicknessMm={config.erp_config.default_slab_thickness_mm}
        machineCodes={machineCodes}
        schedulableJobs={schedulableJobs}
        allocationMatches={allocation.matches}
        unfulfilledAreaM2={allocation.unfulfilledAreaM2}
        stoneBenchmarks={stoneBenchmarks}
        costRates={{
          wirePricePerM:
            costInputRes.data?.wire_price_per_m ??
            config.erp_config.default_wire_price_per_m,
          electricityPricePerKwh:
            costInputRes.data?.electricity_price_per_kwh ??
            config.erp_config.default_electricity_price_per_kwh,
          labourRatePerH:
            costInputRes.data?.labour_rate_per_h ??
            config.erp_config.default_labour_rate_per_h,
          depreciationPerH:
            costInputRes.data?.depreciation_per_h ??
            config.erp_config.default_depreciation_per_h,
          sellingPricePerM2:
            costInputRes.data?.selling_price_per_m2 ??
            config.erp_config.default_selling_price_per_m2,
          avgBlockCostPerM3,
        }}
        historicalRatesM2H={historicalRatesM2H}
        historicalGapHours={historicalGapHours}
        inventoryPolicies={inventoryPolicies}
        demandForecast={demandForecast}
        baselineCapacity={{
          sawCount: machineCodes.length,
          avgRateM2H: avgRate,
          utilizationPct: config.kpi_config.utilization_target_pct,
          openBacklogAreaM2,
          contributionPerM2: Math.max(
            10,
            (costInputRes.data?.selling_price_per_m2 ??
              config.erp_config.default_selling_price_per_m2) - 25
          ),
        }}
      />
    </div>
  );
}
