"use server";

import { revalidatePath } from "next/cache";
import { requireRole } from "@/lib/auth";
import { createServiceRoleClient } from "@/lib/db";
import {
  kpiConfigSchema,
  resolveWireGuardThresholds,
  wireGuardConfigOverrideSchema,
  type ActionResult,
  type WireGuardThresholds,
} from "@/lib/platform-config";
import { parseMachineLogCsv } from "@/lib/machine-log";
import { buildOperationTelemetrySummary } from "@/lib/telemetry-summary";
import type { Json } from "@/lib/database.types";

/**
 * Applies calibrated Wire Break Guard thresholds to either Plant Defaults
 * (`settings.kpi_config`) or a specific machine (`machines.wire_guard_config`).
 */
export async function applyCalibratedThresholdsAction(input: {
  scope: "plant" | string;
  thresholds: Partial<WireGuardThresholds>;
}): Promise<ActionResult> {
  try {
    await requireRole(["admin", "supervisor"]);
    const parsed = wireGuardConfigOverrideSchema.safeParse(input.thresholds);
    if (!parsed.success) {
      return {
        ok: false,
        message: parsed.error.issues[0]?.message ?? "Invalid threshold values.",
      };
    }

    const db = createServiceRoleClient();
    const scope = input.scope?.trim() || "plant";

    if (scope === "plant") {
      const { data: settingsRow } = await db
        .from("settings")
        .select("kpi_config")
        .eq("id", 1)
        .maybeSingle();

      const merged = kpiConfigSchema.parse({
        ...((settingsRow?.kpi_config ?? {}) as Record<string, unknown>),
        ...parsed.data,
      });

      const { error } = await db
        .from("settings")
        .update({
          kpi_config: merged as unknown as Json,
          updated_at: new Date().toISOString().slice(0, 19).replace("T", " "),
        })
        .eq("id", 1);

      if (error) return { ok: false, message: error.message };
    } else {
      const { data: machRow } = await db
        .from("machines")
        .select("wire_guard_config")
        .eq("code", scope)
        .maybeSingle();

      const mergedOverride = wireGuardConfigOverrideSchema.parse({
        ...((machRow?.wire_guard_config ?? {}) as Record<string, unknown>),
        ...parsed.data,
      });

      const { data: updatedMach, error } = await db
        .from("machines")
        .update({
          wire_guard_config: mergedOverride as unknown as Json,
          updated_at: new Date().toISOString().slice(0, 19).replace("T", " "),
        })
        .eq("code", scope)
        .select("code");

      if (error) return { ok: false, message: error.message };
      if (!updatedMach || updatedMach.length === 0) {
        return { ok: false, message: `Machine "${scope}" was not found.` };
      }
    }

    revalidatePath("/dashboard/wire-guard");
    revalidatePath("/dashboard/settings");
    revalidatePath("/dashboard/live-jobs");

    return {
      ok: true,
      message:
        scope === "plant"
          ? "Calibrated Wire Break Guard thresholds applied to Plant Defaults."
          : `Calibrated Wire Break Guard thresholds applied to machine ${scope}.`,
    };
  } catch (err) {
    return {
      ok: false,
      message: err instanceof Error ? err.message : "Failed to apply thresholds.",
    };
  }
}

/**
 * Re-parses archived raw machine CSVs from Supabase Storage (`raw-logs`) for historical
 * operations (prioritizing operations with confirmed Wire Break stops) so `legacy_1m`
 * buckets are upgraded to high-resolution 5s stability channels (`Dancer A1 Peak`,
 * `Steady Torque Avg`, `Torque Imbalance`, etc.).
 */
export async function upgradeArchivedWireLogsAction(input?: {
  limit?: number;
}): Promise<ActionResult<{ upgradedCount: number; skippedCount: number }>> {
  try {
    await requireRole(["admin", "supervisor"]);
    const limit = Math.min(15, Math.max(1, Number(input?.limit ?? 10)));
    const db = createServiceRoleClient();

    const [{ data: settingsRow }, { data: batches, error: batchErr }] =
      await Promise.all([
        db
          .from("settings")
          .select("telemetry_sampling_sec, kpi_config")
          .eq("id", 1)
          .maybeSingle(),
        db
          .from("upload_batches")
          .select("id, storage_path")
          .eq("kind", "machine_log")
          .not("storage_path", "is", null)
          .order("created_at", { ascending: false })
          .limit(60),
      ]);

    if (batchErr) return { ok: false, message: batchErr.message };

    const samplingSec = settingsRow?.telemetry_sampling_sec ?? 60;
    const plantThresholds = resolveWireGuardThresholds(
      (settingsRow?.kpi_config ?? kpiConfigSchema.parse({})) as Partial<WireGuardThresholds>
    );

    // Prioritize operations that have confirmed Wire Break stops so Calibration gets 5s data first
    const { data: breakStops } = await db
      .from("operation_stops")
      .select("operation_id, category")
      .limit(500);
    const breakOpIdSet = new Set(
      (breakStops ?? [])
        .filter((s) =>
          /wire\s*break|wire\s*snap|قطع\s*سلك|انقطاع\s*سلك/i.test(s.category ?? "")
        )
        .map((s) => s.operation_id)
    );

    const batchIds = (batches ?? []).map((b) => b.id);
    const { data: linkedOps } =
      batchIds.length > 0
        ? await db
            .from("operations")
            .select("id, machine_code, started_at, batch_id")
            .in("batch_id", batchIds)
        : { data: [] };

    const opByBatchId = new Map(
      (linkedOps ?? [])
        .filter((o) => o.batch_id)
        .map((o) => [o.batch_id!, o])
    );

    const candidateOpIds = Array.from(
      new Set((linkedOps ?? []).map((o) => o.id))
    );
    const { data: existingSums } =
      candidateOpIds.length > 0
        ? await db
            .from("operation_telemetry_summary")
            .select("operation_id, wire_stability")
            .in("operation_id", candidateOpIds)
        : { data: [] };

    const alreadyHighRes = new Set<number>();
    for (const row of existingSums ?? []) {
      const ws = row.wire_stability as { resolution?: string } | null;
      if (ws?.resolution === "high_res_5s") {
        alreadyHighRes.add(row.operation_id);
      }
    }

    // Sort batches so confirmed wire-break operations are upgraded first
    const orderedBatches = [...(batches ?? [])].sort((a, b) => {
      const opA = opByBatchId.get(a.id);
      const opB = opByBatchId.get(b.id);
      const aBreak = opA && breakOpIdSet.has(opA.id) ? 1 : 0;
      const bBreak = opB && breakOpIdSet.has(opB.id) ? 1 : 0;
      return bBreak - aBreak;
    });

    let upgradedCount = 0;
    let skippedCount = 0;
    const seenOps = new Set<number>();

    for (const batch of orderedBatches) {
      if (upgradedCount >= limit) break;
      const opRow = opByBatchId.get(batch.id);
      if (!opRow || seenOps.has(opRow.id) || alreadyHighRes.has(opRow.id) || !batch.storage_path) {
        continue;
      }
      const opId = opRow.id;
      seenOps.add(opId);

      const { data: blob, error: dlErr } = await db.storage
        .from("raw-logs")
        .download(batch.storage_path);
      if (dlErr || !blob) {
        skippedCount++;
        continue;
      }

      const csvText = await blob.text();
      const cuttingDate =
        opRow.started_at?.slice(0, 10) || new Date().toISOString().slice(0, 10);
      const parsed = parseMachineLogCsv(csvText, {
        operationId: opId,
        cuttingDate,
        bucketSeconds: samplingSec,
      });

      if (parsed.telemetry.length === 0) {
        skippedCount++;
        continue;
      }

      for (let i = 0; i < parsed.telemetry.length; i += 500) {
        const slice = parsed.telemetry.slice(i, i + 500).map((t) => ({
          operation_id: opId,
          ts: t.ts,
          channels: t.channels as unknown as Json,
        }));
        const { error: tErr } = await db
          .from("telemetry")
          .upsert(slice, { onConflict: "operation_id,ts" });
        if (tErr) return { ok: false, message: `Telemetry upgrade failed on OP #${opId}: ${tErr.message}` };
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

      const { error: sumErr } = await db.from("operation_telemetry_summary").upsert(
        {
          ...summary,
          motor_peaks: summary.motor_peaks as unknown as Json,
          in_op_stops: summary.in_op_stops as unknown as Json,
          wire_stability: (summary.wire_stability ?? {}) as unknown as Json,
        },
        { onConflict: "operation_id" }
      );
      if (sumErr) return { ok: false, message: `Summary upgrade failed on OP #${opId}: ${sumErr.message}` };

      // Refresh csv_ingest Near-Miss wire_guard_events for upgraded operation
      const nearMisses = summary.wire_stability?.near_miss_events ?? [];
      await db
        .from("wire_guard_events")
        .delete()
        .eq("operation_id", opId)
        .eq("source", "csv_ingest");
      if (nearMisses.length > 0) {
        await db.from("wire_guard_events").insert(
          nearMisses.map((ev) => ({
            operation_id: opId,
            machine_code: opRow.machine_code || "MWS-01",
            source: "csv_ingest" as const,
            risk_score: ev.risk_score,
            risk_level: ev.risk_level,
            depth_mm: ev.depth_mm,
            signals_json: ev.signals as unknown as Json,
            reasons_en: ev.reasons_en,
            reasons_ar: ev.reasons_ar,
            recommended_action_en: ev.recommended_action_en,
            recommended_action_ar: ev.recommended_action_ar,
            triggered_at: ev.ts.replace("T", " "),
          }))
        );
      }

      upgradedCount++;
    }

    revalidatePath("/dashboard/wire-guard");
    revalidatePath("/dashboard/operations");

    return {
      ok: true,
      message:
        upgradedCount > 0
          ? `Upgraded ${upgradedCount} archived operation(s) to high-resolution 5s wire stability telemetry.`
          : "All archived machine logs are already upgraded to high-resolution stability metrics.",
      data: { upgradedCount, skippedCount },
    };
  } catch (err) {
    return {
      ok: false,
      message: err instanceof Error ? err.message : "Failed to upgrade archived logs.",
    };
  }
}
