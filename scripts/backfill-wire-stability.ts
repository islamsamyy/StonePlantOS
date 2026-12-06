/**
 * Backfill / Upgrade Historical Wire Stability Telemetry
 *
 * Downloads archived native machine CSVs from Supabase Storage (`raw-logs`) for
 * historical operations whose telemetry lacks derived 5s stability keys (`Dancer A1 Peak`,
 * `Steady Torque Avg`, etc.), re-aggregates 1-minute buckets cleanly, updates `telemetry`,
 * and refreshes `operation_telemetry_summary.wire_stability`.
 *
 * Usage: npx tsx scripts/backfill-wire-stability.ts [--limit 50]
 */
import "dotenv/config";
import { createServiceRoleClient } from "../lib/db";
import { parseMachineLogCsv } from "../lib/machine-log";
import { buildOperationTelemetrySummary } from "../lib/telemetry-summary";
import { kpiConfigSchema, resolveWireGuardThresholds, type WireGuardThresholds } from "../lib/platform-config";
import type { Json } from "../lib/database.types";

async function main() {
  const limitArgIdx = process.argv.indexOf("--limit");
  const limit =
    limitArgIdx !== -1 && process.argv[limitArgIdx + 1]
      ? Math.max(1, Number(process.argv[limitArgIdx + 1]) || 50)
      : 50;

  const db = createServiceRoleClient();
  const { data: settingsRow } = await db
    .from("settings")
    .select("telemetry_sampling_sec, kpi_config")
    .eq("id", 1)
    .maybeSingle();

  const samplingSec = settingsRow?.telemetry_sampling_sec ?? 60;
  const plantThresholds = resolveWireGuardThresholds(
    (settingsRow?.kpi_config ?? kpiConfigSchema.parse({})) as Partial<WireGuardThresholds>
  );

  const { data: batches, error } = await db
    .from("upload_batches")
    .select("id, filename, storage_path, log_kind, operation_ids")
    .eq("log_kind", "machine_log")
    .not("storage_path", "is", null)
    .order("created_at", { ascending: false })
    .limit(limit);

  if (error) {
    console.error("Failed to list upload_batches:", error.message);
    process.exit(1);
  }

  let upgraded = 0;
  let skipped = 0;
  const processedOps = new Set<number>();

  for (const b of batches ?? []) {
    const opIds = Array.isArray(b.operation_ids) ? (b.operation_ids as number[]) : [];
    const opId = opIds[0];
    if (!opId || processedOps.has(opId) || !b.storage_path) {
      skipped++;
      continue;
    }
    processedOps.add(opId);

    const { data: opRow } = await db
      .from("operations")
      .select("id, machine_code, started_at")
      .eq("id", opId)
      .maybeSingle();
    if (!opRow) {
      skipped++;
      continue;
    }

    const { data: fileBlob, error: dlErr } = await db.storage
      .from("raw-logs")
      .download(b.storage_path);
    if (dlErr || !fileBlob) {
      console.warn(`[OP #${opId}] Could not download ${b.storage_path}: ${dlErr?.message}`);
      skipped++;
      continue;
    }

    const csvText = await fileBlob.text();
    const cuttingDate = opRow.started_at ? opRow.started_at.slice(0, 10) : undefined;
    const parsed = parseMachineLogCsv(csvText, {
      operationId: opId,
      cuttingDate,
      samplingSec,
    });

    if (parsed.telemetry.length === 0) {
      skipped++;
      continue;
    }

    // Batch upsert telemetry with derived stability channels
    for (let i = 0; i < parsed.telemetry.length; i += 500) {
      const slice = parsed.telemetry.slice(i, i + 500).map((t) => ({
        operation_id: opId,
        ts: t.ts,
        channels: t.channels as unknown as Json,
      }));
      await db.from("telemetry").upsert(slice, { onConflict: "operation_id,ts" });
    }

    const summary = buildOperationTelemetrySummary({
      operationId: opId,
      points: parsed.telemetry.map((t) => ({ ts: t.ts, channels: t.channels })),
      steps: parsed.steps,
      startA1M: parsed.header.line_length_a1_m,
      startA2M: parsed.header.line_length_a2_m,
      fallbackEndA1M: parsed.header.line_length_a1_end_m,
      fallbackEndA2M: parsed.header.line_length_a2_end_m,
      wireGuardThresholds: plantThresholds,
    });

    await db.from("operation_telemetry_summary").upsert(
      {
        ...summary,
        motor_peaks: summary.motor_peaks as unknown as Json,
        in_op_stops: summary.in_op_stops as unknown as Json,
        wire_stability: (summary.wire_stability ?? {}) as unknown as Json,
      },
      { onConflict: "operation_id" }
    );

    console.log(
      `[OP #${opId}] Upgraded (${parsed.telemetry.length} buckets, peak risk ${summary.wire_stability?.peak_risk_score ?? 0}, near misses ${summary.wire_stability?.near_miss_count ?? 0})`
    );
    upgraded++;
  }

  console.log(`Done. Upgraded ${upgraded} operations, skipped ${skipped}.`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
