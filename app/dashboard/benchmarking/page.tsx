import Link from "next/link";
import { createUserServerClient } from "@/lib/supabase/server";
import { getMachinesRegistry, getPlatformConfig } from "@/lib/platform-config-server";
import {
  filterRowsByGlobalParams,
  parseGlobalFilters,
  type GlobalFilterParams,
} from "@/lib/filters";
import { computeBenchmarkingSuite } from "@/lib/analytics/benchmarking";
import { computePlantForecasts } from "@/lib/analytics/forecasts";
import { DEFAULT_WORK_SHIFTS } from "@/lib/operator-shifts";
import { PageHeroBanner } from "../components/PageHeroBanner";
import BenchmarkingWorkbench from "./BenchmarkingWorkbench";
import { getDashboardLocale } from "@/lib/i18n/server";
import { createL } from "@/lib/i18n";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Benchmarking & Operational Forecasts | WireCut OS",
  description:
    "Machine, hardness-normalized operator, shift, and best-practice recipe benchmarking plus wire stock, order ETA, and monthly output forecasts",
};

export default async function BenchmarkingPage({
  searchParams,
}: {
  searchParams: Promise<GlobalFilterParams>;
}) {
  const [rawParams, supabase, config, machines, locale] = await Promise.all([
    searchParams,
    createUserServerClient(),
    getPlatformConfig(),
    getMachinesRegistry(),
    getDashboardLocale(),
  ]);
  const l = createL(locale);
  const filters = parseGlobalFilters(rawParams);

  const [
    opsRes,
    costsRes,
    sumRes,
    shiftLogsRes,
    workShiftsRes,
    stonesRes,
    invRes,
    ordersRes,
    orderLinesRes,
    allocsRes,
    customersRes,
  ] = await Promise.all([
    supabase
      .from("operation_kpis")
      .select(
        "operation_id, machine_code, status, started_at, area_m2, hours, slabs, line_m, power_used_kwh, stone_names, operator_start, operator_end"
      )
      .order("operation_id", { ascending: false })
      .limit(2000),
    supabase.from("operation_cost_kpis").select("operation_id, total_cost").limit(2000),
    supabase
      .from("operation_telemetry_summary")
      .select(
        "operation_id, avg_line_speed_m_s, recipe_line_speed_m_s, adherence_pct, stop_count, in_operation_stop_minutes"
      )
      .limit(2000),
    supabase
      .from("operation_operator_shifts")
      .select("operation_id, operator_name, shift_code, hours_worked, started_at")
      .limit(3000),
    supabase
      .from("work_shifts")
      .select("code, name, start_time, end_time")
      .eq("is_active", true)
      .order("sort_order", { ascending: true }),
    supabase.from("stones").select("name, aliases, hardness"),
    supabase
      .from("inventory_items")
      .select("category, qty_on_hand, min_level, unit")
      .limit(300),
    supabase
      .from("orders")
      .select("id, order_number, customer_id, status, due_date")
      .not("status", "in", "(fulfilled,dispatched,cancelled)")
      .limit(200),
    supabase.from("order_lines").select("id, order_id, required_area_m2").limit(1000),
    supabase.from("order_allocations").select("order_line_id, allocated_area_m2").limit(2000),
    supabase.from("customers").select("id, name").limit(500),
  ]);

  const { filtered: ops } = filterRowsByGlobalParams(opsRes.data ?? [], filters, {
    getDate: (o) => o.started_at,
    getMachine: (o) => o.machine_code,
  });
  const opIds = new Set(
    ops.map((o) => o.operation_id).filter((id): id is number => id !== null)
  );

  const stoneHardnessByName = new Map<string, number>();
  for (const s of stonesRes.data ?? []) {
    if (s.hardness !== null) {
      stoneHardnessByName.set(s.name.toLowerCase(), s.hardness);
      for (const al of s.aliases ?? []) {
        stoneHardnessByName.set(al.toLowerCase(), s.hardness);
      }
    }
  }

  const workShifts =
    workShiftsRes.data && workShiftsRes.data.length > 0
      ? workShiftsRes.data
      : DEFAULT_WORK_SHIFTS;

  const bench = computeBenchmarkingSuite({
    ops,
    costs: (costsRes.data ?? []).filter(
      (c) => !filters.hasActiveFilter || (c.operation_id !== null && opIds.has(c.operation_id))
    ),
    summaries: (sumRes.data ?? []).filter(
      (s) => !filters.hasActiveFilter || opIds.has(s.operation_id)
    ),
    shiftLogs: (shiftLogsRes.data ?? []).filter(
      (sl) => !filters.hasActiveFilter || opIds.has(sl.operation_id)
    ),
    workShifts,
    stoneHardnessByName,
  });

  // Open orders remaining area
  const customerMap = new Map((customersRes.data ?? []).map((c) => [c.id, c.name]));
  const allocByLine = new Map<number, number>();
  for (const a of allocsRes.data ?? []) {
    allocByLine.set(
      a.order_line_id,
      (allocByLine.get(a.order_line_id) ?? 0) + (a.allocated_area_m2 ?? 0)
    );
  }
  const remAreaByOrder = new Map<number, number>();
  for (const line of orderLinesRes.data ?? []) {
    const rem = Math.max(0, (line.required_area_m2 ?? 0) - (allocByLine.get(line.id) ?? 0));
    remAreaByOrder.set(line.order_id, (remAreaByOrder.get(line.order_id) ?? 0) + rem);
  }

  const openOrdersForForecast = (ordersRes.data ?? []).map((o) => ({
    id: o.id,
    order_number: o.order_number,
    customer_name: customerMap.get(o.customer_id) ?? l("Customer", "العميل"),
    status: o.status,
    due_date: o.due_date,
    remaining_area_m2: remAreaByOrder.get(o.id) ?? 0,
  }));

  const activeMachinesCount = Math.max(
    1,
    machines.filter((m) => m.status === "active").length
  );

  const forecasts = computePlantForecasts({
    ops: opsRes.data ?? [],
    wireInventory: invRes.data ?? [],
    openOrders: openOrdersForForecast,
    targetRateM2H: config.kpi_config.target_rate_m2_h,
    monthlyTargetM2: config.kpi_config.monthly_area_target_m2,
    activeMachineCount: activeMachinesCount,
  });

  return (
    <div className="p-space-lg space-y-space-lg max-w-[1720px] mx-auto w-full">
      <PageHeroBanner
        icon="leaderboard"
        sectionTag={l("ANALYTICS & FORECASTING", "التحليلات والتنبؤات")}
        title={l(
          "Benchmarking, Best-Practice Recipes & Operational Forecasts",
          "المقارنات المعيارية وأفضل الوصفات والتنبؤات التشغيلية"
        )}
        badge={
          <span className="px-2.5 py-0.5 rounded-full bg-secondary/15 text-secondary font-label-sm text-[10px] tracking-wider uppercase font-bold">
            {bench.machines.length} {l("SAWS", "منشار")} · {bench.operators.length}{" "}
            {l("OPERATORS", "مشغل")} · {forecasts.orderEtas.length} {l("OPEN ORDERS", "طلبات مفتوحة")}
          </span>
        }
        description={l(
          "Compare performance across machines, hardness-normalized operators, shifts, and recipes to lock in best-practice settings — plus wire stock runway, order ETA predictions, and monthly output forecasts.",
          "قارن الأداء بين الماكينات والمشغلين (معاير بصلابة الرخام) والورديات والوصفات لتحديد أفضل إعدادات التشغيل — مع توقعات نفاد السلك ومواعيد تسليم الطلبات والإنتاج الشهري."
        )}
        actions={
          <Link
            href="/dashboard/reports/operator-benchmark/print"
            className="px-space-sm py-1.5 rounded-lg bg-secondary text-on-secondary font-label-sm text-label-sm uppercase font-semibold flex items-center gap-1.5 hover:bg-secondary-fixed transition-colors"
          >
            <span className="material-symbols-outlined text-[16px]">print</span>
            {l("Print Benchmark Report", "طباعة تقرير المقارنة")}
          </Link>
        }
      />

      <BenchmarkingWorkbench
        bench={bench}
        forecasts={forecasts}
        loc={config.localization_config}
      />
    </div>
  );
}
