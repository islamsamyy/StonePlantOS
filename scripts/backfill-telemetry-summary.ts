import dns from "node:dns";
import fs from "node:fs";
import path from "node:path";
import { createServiceRoleClient } from "../lib/db";
import { buildOperationTelemetrySummary } from "../lib/telemetry-summary";
import type { RecipeStepInputRow } from "../lib/machine-log";
import type { Json } from "../lib/database.types";

dns.setDefaultResultOrder("ipv4first");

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
    if (!process.env[k]) process.env[k] = v;
  }
}

loadEnvLocal();

async function main() {
  const db = createServiceRoleClient();
  const { data: ops, error: opsErr } = await db
    .from("operations")
    .select("id")
    .order("id", { ascending: true });

  if (opsErr) throw opsErr;
  const opIds = (ops ?? []).map((o) => o.id);
  console.log(`Scanning ${opIds.length} operations for telemetry summary backfill...`);

  let updated = 0;
  for (const opId of opIds) {
    const [telemRes, stepsRes, detailsRes] = await Promise.all([
      db
        .from("telemetry")
        .select("ts, channels")
        .eq("operation_id", opId)
        .order("ts", { ascending: true })
        .limit(5000),
      db
        .from("operation_steps")
        .select(
          "step_no, feed_pos_mm, feed_vel_mm_min, line_vel_m_s, for_length_m, back_length_m, a1_tension_n, a2_tension_n, machine_cost_time_min, machine_cost_line_m"
        )
        .eq("operation_id", opId)
        .order("step_no", { ascending: true }),
      db
        .from("operation_details")
        .select("a1_length_m, a2_length_m, a1_length_end_m, a2_length_end_m")
        .eq("operation_id", opId)
        .maybeSingle(),
    ]);

    const points = (telemRes.data ?? []).map((t) => ({
      ts: t.ts,
      channels: (t.channels ?? {}) as Record<string, number>,
    }));
    if (points.length === 0) continue;

    const summary = buildOperationTelemetrySummary({
      operationId: opId,
      points,
      steps: (stepsRes.data ?? []) as RecipeStepInputRow[],
      startA1M: detailsRes.data?.a1_length_m,
      startA2M: detailsRes.data?.a2_length_m,
      fallbackEndA1M: detailsRes.data?.a1_length_end_m,
      fallbackEndA2M: detailsRes.data?.a2_length_end_m,
    });

    const { error: upErr } = await db
      .from("operation_telemetry_summary")
      .upsert(
        {
          ...summary,
          motor_peaks: summary.motor_peaks as unknown as Json,
          in_op_stops: summary.in_op_stops as unknown as Json,
        },
        { onConflict: "operation_id" }
      );

    if (upErr) {
      console.error(`Failed OP #${opId}:`, upErr.message);
    } else {
      updated++;
    }
  }

  console.log(`✅ Backfilled ${updated} operation_telemetry_summary rows.`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
