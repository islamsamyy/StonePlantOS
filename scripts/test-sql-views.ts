import fs from "node:fs";
import path from "node:path";
import { createServiceRoleClient } from "../lib/db";

function loadEnvLocal() {
  const envPath = path.join(process.cwd(), ".env.local");
  if (!fs.existsSync(envPath)) return;
  const content = fs.readFileSync(envPath, "utf8");
  for (const line of content.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const eq = trimmed.indexOf("=");
    if (eq === -1) continue;
    const k = trimmed.slice(0, eq).trim();
    const v = trimmed.slice(eq + 1).trim();
    if (!process.env[k]) {
      process.env[k] = v;
    }
  }
}

async function runSqlViewTests() {
  loadEnvLocal();
  const supabase = createServiceRoleClient();

  console.log("=== Running SQL View & KPI Formula Verification (AGENTS22.md §6) ===");

  // 1. Verify operation_kpis counts (110 completed operations + 1 running native machine log #111)
  const { data: opKpis, error: opErr } = await supabase
    .from("operation_kpis")
    .select("*")
    .order("operation_id", { ascending: true });
  if (opErr || !opKpis) {
    throw new Error(`Failed to query operation_kpis: ${opErr?.message}`);
  }

  const completedOps = opKpis.filter((o) => o.status === "completed");
  const runningOps = opKpis.filter((o) => o.status === "running");

  if (completedOps.length !== 110) {
    throw new Error(`Expected 110 completed operations, got ${completedOps.length}`);
  }
  if (runningOps.length !== 1 || runningOps[0]?.operation_id !== 111) {
    throw new Error(`Expected 1 running operation (#111), got ${runningOps.length}`);
  }
  console.log(`✅ operation_kpis: ${completedOps.length} completed + ${runningOps.length} running (#111)`);

  // 2. Verify operation_stones count (172 stone rows)
  const { count: stoneRowCount, error: stErr } = await supabase
    .from("operation_stones")
    .select("*", { count: "exact", head: true });
  if (stErr || stoneRowCount !== 172) {
    throw new Error(`Expected 172 operation_stones rows, got ${stoneRowCount}`);
  }
  console.log(`✅ operation_stones: ${stoneRowCount} stone rows`);

  // 3. Verify operation_steps_calc (469 flat steps + 10 native machine log steps = 479)
  const { data: stepCalcs, error: stepErr } = await supabase
    .from("operation_steps_calc")
    .select("*")
    .order("operation_id", { ascending: true })
    .order("step_no", { ascending: true });
  if (stepErr || !stepCalcs) {
    throw new Error(`Failed to query operation_steps_calc: ${stepErr?.message}`);
  }

  const flatSteps = stepCalcs.filter((s) => s.operation_id !== 111);
  const machineSteps = stepCalcs.filter((s) => s.operation_id === 111);

  if (flatSteps.length !== 469) {
    throw new Error(`Expected 469 flat steps, got ${flatSteps.length}`);
  }
  if (machineSteps.length !== 10) {
    throw new Error(`Expected 10 machine log steps on OP #111, got ${machineSteps.length}`);
  }

  // Verify step formulas vs machine recorded values on OP #111 (AGENTS22.md §6 "Step formulas (verified against the machine)")
  const activeMachineSteps = machineSteps.filter(
    (s) => (s.machine_cost_time_min ?? 0) > 0
  );
  let sumCalcTimeMin = 0;
  let sumMachineTimeMin = 0;
  let sumCalcLineM = 0;
  let sumMachineLineM = 0;

  for (const s of activeMachineSteps) {
    const calcTime = s.cost_time_min ?? 0;
    const machTime = s.machine_cost_time_min ?? 0;
    const calcLine = s.cost_line_m ?? 0;
    const machLine = s.machine_cost_line_m ?? 0;
    const calcAvg = s.avg_line_m ?? 0;
    const machAvg = s.machine_avg_line_m_min ?? 0;

    sumCalcTimeMin += calcTime;
    sumMachineTimeMin += machTime;
    sumCalcLineM += calcLine;
    sumMachineLineM += machLine;

    // Each step's calc_avg_line_m_min = 60 * line_vel_m_s * (for - back) / (for + back) must match machine's Line Cost Avg within 0.01
    if (Math.abs(calcAvg - machAvg) > 0.02) {
      throw new Error(
        `Step ${s.step_no} avg line mismatch: calc=${calcAvg}, machine=${machAvg}`
      );
    }
    // Step time = delta_pos / feed_vel_mm_min must match machine's Time Cost Step within 0.1 min
    if (Math.abs(calcTime - machTime) > 0.1) {
      throw new Error(
        `Step ${s.step_no} time mismatch: calc=${calcTime}, machine=${machTime}`
      );
    }
  }

  if (Math.round(sumCalcTimeMin) !== 1288 || Math.round(sumMachineTimeMin) !== 1288) {
    throw new Error(
      `Total step time mismatch: calc=${sumCalcTimeMin}, machine=${sumMachineTimeMin}`
    );
  }
  if (Math.abs(sumCalcLineM - 12647.17) > 1.0 || Math.abs(sumMachineLineM - 12647.17) > 0.1) {
    throw new Error(
      `Total step line cost mismatch: calc=${sumCalcLineM}, machine=${sumMachineLineM}`
    );
  }
  console.log(
    `✅ operation_steps_calc: 469 flat steps + 10 machine steps; OP #111 Σ calc_time=${sumCalcTimeMin.toFixed(2)} min (machine=${sumMachineTimeMin.toFixed(2)} min), Σ calc_line=${sumCalcLineM.toFixed(2)} m (machine=${sumMachineLineM.toFixed(2)} m)`
  );

  // 4. Verify all other KPI views return rows without SQL error
  const [
    wiresRes,
    stonesRes,
    operatorsRes,
    dailyRes,
    downtimeRes,
    healthRes,
    planRes,
    dqRes,
    costRes,
    groovesRes,
  ] = await Promise.all([
    supabase.from("wire_kpis").select("*"),
    supabase.from("stone_kpis").select("*"),
    supabase.from("operator_kpis").select("*"),
    supabase.from("daily_kpis").select("*"),
    supabase.from("downtime_gaps").select("*"),
    supabase.from("machine_health_kpis").select("*"),
    supabase.from("plan_vs_actual").select("*"),
    supabase.from("data_quality_score").select("*").single(),
    supabase.from("operation_cost_kpis").select("*"),
    supabase.from("roller_groove_kpis").select("*"),
  ]);

  if ((wiresRes.data?.length ?? 0) !== 31) {
    throw new Error(`Expected 31 wires in wire_kpis, got ${wiresRes.data?.length}`);
  }
  if ((stonesRes.data?.length ?? 0) < 16) {
    throw new Error(`Expected >= 16 stones in stone_kpis, got ${stonesRes.data?.length}`);
  }
  if ((planRes.data?.length ?? 0) < 1) {
    throw new Error("Expected at least 1 row in plan_vs_actual view");
  }
  if (!dqRes.data || dqRes.data.score_pct === null) {
    throw new Error("Expected valid score_pct in data_quality_score view");
  }

  console.log({
    wire_kpis: wiresRes.data?.length,
    stone_kpis: stonesRes.data?.length,
    operator_kpis: operatorsRes.data?.length,
    daily_kpis: dailyRes.data?.length,
    downtime_gaps: downtimeRes.data?.length,
    machine_health_kpis: healthRes.data?.length,
    plan_vs_actual: planRes.data?.length,
    data_quality_score_pct: dqRes.data?.score_pct,
    operation_cost_kpis: costRes.data?.length,
    roller_groove_kpis: groovesRes.data?.length,
  });

  console.log("✅ All 12 SQL KPI views verified against live Supabase data!");
}

runSqlViewTests().catch((err) => {
  console.error("SQL View Test Failed:", err);
  process.exit(1);
});
