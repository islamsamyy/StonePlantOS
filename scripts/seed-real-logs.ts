import fs from "node:fs";
import path from "node:path";

// Load .env.local
const envPath = path.join(process.cwd(), ".env.local");
if (fs.existsSync(envPath)) {
  const lines = fs.readFileSync(envPath, "utf8").split(/\r?\n/);
  for (const line of lines) {
    const m = line.match(/^([A-Z0-9_]+)=(.+)$/);
    if (m) process.env[m[1]] = m[2].trim();
  }
}

import { processSingleCsvText } from "../app/api/ingest/route";
import { createServiceRoleClient } from "../lib/db";

async function main() {
  console.log("=== Importing Real Factory Logs into Supabase ===");

  const opsCsv = fs.readFileSync(
    path.join(process.cwd(), "samples", "sample-operations-log.csv"),
    "utf8"
  );
  const stepsCsv = fs.readFileSync(
    path.join(process.cwd(), "samples", "sample-steps-log.csv"),
    "utf8"
  );
  const machineCsv = fs.readFileSync(
    path.join(process.cwd(), "samples", "log.CSV"),
    "utf8"
  );

  const opsReport = await processSingleCsvText({
    filename: "sample-operations-log.csv",
    csvText: opsCsv,
  });
  console.log("1. Operations Log Imported:", {
    batch_id: opsReport.batch_id,
    operations_upserted: opsReport.operations_upserted,
    stones_inserted: opsReport.stones_inserted,
    checks_raised: opsReport.checks_raised,
  });

  const stepsReport = await processSingleCsvText({
    filename: "sample-steps-log.csv",
    csvText: stepsCsv,
  });
  console.log("2. Steps Log Imported:", {
    batch_id: stepsReport.batch_id,
    steps_upserted: stepsReport.steps_upserted,
    checks_raised: stepsReport.checks_raised,
  });

  const machineReport = await processSingleCsvText({
    filename: "log.CSV",
    csvText: machineCsv,
    cuttingDate: "2026-10-15",
    operationId: 111,
  });
  console.log("3. Native Machine Log Imported (Op #111):", {
    batch_id: machineReport.batch_id,
    operations_upserted: machineReport.operations_upserted,
    steps_upserted: machineReport.steps_upserted,
    telemetry_points: machineReport.telemetry_points,
    checks_raised: machineReport.checks_raised,
  });

  // Verify SQL views directly in Supabase
  const db = createServiceRoleClient();
  const [opsKpiRes, wiresKpiRes, stonesKpiRes, dqRes, planRes] = await Promise.all([
    db.from("operation_kpis").select("operation_id, status, area_m2, hours, rate_m2_h, line_m"),
    db.from("wire_kpis").select("wire_serial, operations_count, total_area_m2"),
    db.from("stone_kpis").select("stone_name, operations_count, total_area_m2, speed_m2_h"),
    db.from("data_quality_score").select("*").single(),
    db.from("plan_vs_actual").select("*").eq("operation_id", 111).single(),
  ]);

  console.log("\n=== Live Supabase View Counts ===");
  console.log("operation_kpis rows:", opsKpiRes.data?.length);
  console.log("wire_kpis rows:", wiresKpiRes.data?.length);
  console.log("stone_kpis rows:", stonesKpiRes.data?.length);
  console.log("data_quality_score:", dqRes.data);
  console.log("plan_vs_actual (Op #111):", planRes.data);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});

