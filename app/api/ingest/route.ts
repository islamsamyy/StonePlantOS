import { NextResponse, type NextRequest } from "next/server";
import { gunzipSync } from "node:zlib";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireRole } from "@/lib/auth";
import { handleApiError } from "@/lib/api-error";
import { createServiceRoleClient } from "@/lib/db";
import {
  detectCsvKind,
  parseOperationsCsv,
  parseStepsCsv,
} from "@/lib/ingest";
import {
  cleanMachineLogCsv,
  parseMachineLogCsv,
  normalizeCleanedCsvFilename,
  buildMachineLogDetailsUpsert,
  type InOperationStopEvent,
  type RecipeComparisonSummary,
} from "@/lib/machine-log";
import { isXlsxBuffer, xlsxBufferToCsv } from "@/lib/xlsx-reader";
import { buildOperationTelemetrySummary } from "@/lib/telemetry-summary";
import {
  kpiConfigSchema,
  resolveWireGuardThresholds,
  type WireGuardThresholds,
} from "@/lib/platform-config";
import type { Json } from "@/lib/database.types";

const MAX_FILE_SIZE_BYTES = 25 * 1024 * 1024; // 25 MB per file
const MAX_DECOMPRESSED_BYTES = 100 * 1024 * 1024; // 100 MB gunzip cap
const MAX_ROW_COUNT = 200_000;
const TELEMETRY_BATCH_SIZE = 500;

async function checkRateLimit(actorId: string): Promise<boolean> {
  try {
    const adminDb = createServiceRoleClient();
    const oneMinuteAgo = new Date(Date.now() - 60_000).toISOString();
    const { count, error } = await adminDb
      .from("upload_batches")
      .select("id", { count: "exact", head: true })
      .eq("uploaded_by", actorId)
      .gte("created_at", oneMinuteAgo);

    if (error) return true;
    return (count ?? 0) < 20;
  } catch {
    return true;
  }
}

function isBinaryOrGarbage(text: string): boolean {
  if (!text || text.trim().length === 0) return true;
  // Reject files containing null bytes or excessive control characters
  let controlCount = 0;
  const sampleLen = Math.min(text.length, 4096);
  for (let i = 0; i < sampleLen; i++) {
    const code = text.charCodeAt(i);
    if (code === 0) return true;
    if (code < 9 || (code > 13 && code < 32)) {
      controlCount++;
    }
  }
  return controlCount / sampleLen > 0.05;
}

const ingestOptionsSchema = z.object({
  cuttingDate: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "Cutting date must be YYYY-MM-DD")
    .optional(),
  operationId: z.coerce.number().int().positive().optional(),
  swapNoteDateLabels: z.coerce.boolean().optional(),
  dimensionsInCm: z.coerce.boolean().optional(),
});

export interface FileIngestReport {
  filename: string;
  kind: string;
  batch_id: string;
  storage_path: string | null;
  operation_id: number | null;
  operation_ids: number[];
  rows_read: number;
  rows_accepted: number;
  rows_rejected: number;
  operations_upserted: number;
  stones_inserted: number;
  steps_upserted: number;
  telemetry_points: number;
  checks_raised: number;
  cleaned_csv?: string | null;
  active_cutting_minutes?: number;
  in_operation_stop_minutes?: number;
  retraction_minutes?: number;
  in_operation_stops?: InOperationStopEvent[];
  recipe_comparison?: RecipeComparisonSummary;
  issues: Array<{
    operation_id: number | null;
    severity: string;
    field: string;
    value: string | null;
    message: string;
  }>;
}

export async function processSingleCsvText(params: {
  filename: string;
  csvText: string;
  cuttingDate?: string;
  operationId?: number;
  swapNoteDateLabels?: boolean;
  dimensionsInCm?: boolean;
  existingStoragePath?: string | null;
  actorId?: string | null;
  actorRole?: string | null;
  tenantId?: string | null;
}): Promise<FileIngestReport> {
  const { filename, csvText } = params;

  if (isBinaryOrGarbage(csvText)) {
    throw new Error(
      `File "${filename}" appears to be binary, empty, or corrupted text.`
    );
  }

  const lineCount = csvText.split(/\r?\n/).length;
  if (lineCount > MAX_ROW_COUNT) {
    throw new Error(
      `File "${filename}" has ${lineCount} lines, exceeding limit of ${MAX_ROW_COUNT}.`
    );
  }

  const kind = detectCsvKind(csvText);
  if (kind === "unknown") {
    throw new Error(
      `Could not recognize CSV format for "${filename}". Expected native machine log (Cutting Number), operations log (Operation ID, Start Date...), or steps log (Operation ID, Steps, FeedPos...).`
    );
  }

  const adminDb = createServiceRoleClient();
  const textToStore =
    kind === "machine_log" ? cleanMachineLogCsv(csvText) : csvText;

  // Save cleaned file to private Storage bucket "raw-logs" unless re-running from existing path
  const normalizedFilename = normalizeCleanedCsvFilename(filename);
  let storagePath = params.existingStoragePath ?? null;
  if (!storagePath) {
    storagePath = `${new Date().toISOString().slice(0, 10)}/${Date.now()}_${normalizedFilename}`;
    const { error: uploadError } = await adminDb.storage
      .from("raw-logs")
      .upload(storagePath, Buffer.from(textToStore, "utf8"), {
        contentType: "text/csv",
        upsert: true,
      });

    if (uploadError) {
      console.error("[ingest] Storage upload warning:", uploadError.message);
      storagePath = null;
    }
  }

  // Get telemetry sampling interval from settings
  const { data: settingsRow } = await adminDb
    .from("settings")
    .select("telemetry_sampling_sec")
    .eq("id", 1)
    .maybeSingle();
  const bucketSeconds = settingsRow?.telemetry_sampling_sec ?? 60;

  if (kind === "operations") {
    const { data: dbStones } = await adminDb
      .from("stones")
      .select("name, aliases");
    const extraAliases: Record<string, string> = {};
    for (const st of dbStones ?? []) {
      extraAliases[st.name.toLowerCase()] = st.name;
      for (const al of st.aliases ?? []) {
        extraAliases[al.toLowerCase()] = st.name;
      }
    }

    const parsed = parseOperationsCsv(csvText, {
      swapNoteDateLabels: params.swapNoteDateLabels,
      dimensionsInCm: params.dimensionsInCm,
      extraAliases,
    });

    // Cross-batch validation: check block_no against existing operations in Postgres
    const uploadedBlocks = Array.from(
      new Set(
        parsed.operations.flatMap((op) =>
          op.stones.map((s) => s.block_no).filter((b): b is string => Boolean(b))
        )
      )
    );
    if (uploadedBlocks.length > 0) {
      const { data: existingBlocks } = await adminDb
        .from("operation_stones")
        .select("block_no, operation_id")
        .in("block_no", uploadedBlocks);

      const existingMap = new Map<string, number>();
      for (const eb of existingBlocks ?? []) {
        if (eb.block_no && !existingMap.has(eb.block_no)) {
          existingMap.set(eb.block_no, eb.operation_id);
        }
      }
      for (const op of parsed.operations) {
        for (const st of op.stones) {
          if (st.block_no) {
            const prevOpId = existingMap.get(st.block_no);
            if (prevOpId && prevOpId !== op.id) {
              parsed.checks.push({
                operation_id: op.id,
                severity: "Check",
                field: "block_no",
                value: st.block_no,
                message: `Cross-batch duplicate: Block ${st.block_no} already exists on operation #${prevOpId}.`,
              });
            }
          }
        }
      }
    }

    const payload = {
      kind: "operations",
      filename,
      storage_path: storagePath,
      tenant_id: params.tenantId ?? null,
      actor_id: params.actorId ?? null,
      actor_role: params.actorRole ?? null,
      rows_read: parsed.rows_read,
      rows_accepted: parsed.rows_accepted,
      rows_rejected: parsed.rows_rejected,
      operations: parsed.operations,
      steps: [],
      telemetry: [],
      checks: parsed.checks,
    };

    const { data: rpcRes, error: rpcErr } = await adminDb.rpc(
      "import_log_payload",
      { p_payload: payload as unknown as Json }
    );

    if (rpcErr) {
      throw new Error(`Database RPC import failed: ${rpcErr.message}`);
    }

    const resObj = (rpcRes ?? {}) as Record<string, unknown>;
    const opIds = parsed.operations.map((o) => o.id);
    return {
      filename,
      kind: "operations",
      batch_id: String(resObj.batch_id ?? ""),
      storage_path: storagePath,
      operation_id: opIds[0] ?? null,
      operation_ids: opIds,
      rows_read: parsed.rows_read,
      rows_accepted: parsed.rows_accepted,
      rows_rejected: parsed.rows_rejected,
      operations_upserted: Number(resObj.operations_upserted ?? parsed.operations.length),
      stones_inserted: Number(resObj.stones_inserted ?? 0),
      steps_upserted: 0,
      telemetry_points: 0,
      checks_raised: Number(resObj.checks_raised ?? parsed.checks.length),
      issues: parsed.checks,
    };
  }

  if (kind === "steps") {
    const parsed = parseStepsCsv(csvText);

    const payload = {
      kind: "steps",
      filename,
      storage_path: storagePath,
      tenant_id: params.tenantId ?? null,
      actor_id: params.actorId ?? null,
      actor_role: params.actorRole ?? null,
      rows_read: parsed.rows_read,
      rows_accepted: parsed.rows_accepted,
      rows_rejected: parsed.rows_rejected,
      operations: [],
      steps: parsed.steps,
      telemetry: [],
      checks: parsed.checks,
    };

    const { data: rpcRes, error: rpcErr } = await adminDb.rpc(
      "import_log_payload",
      { p_payload: payload as unknown as Json }
    );

    if (rpcErr) {
      throw new Error(`Database RPC import failed: ${rpcErr.message}`);
    }

    const resObj = (rpcRes ?? {}) as Record<string, unknown>;
    const stepOpIds = Array.from(new Set(parsed.steps.map((s) => s.operation_id)));
    return {
      filename,
      kind: "steps",
      batch_id: String(resObj.batch_id ?? ""),
      storage_path: storagePath,
      operation_id: stepOpIds[0] ?? null,
      operation_ids: stepOpIds,
      rows_read: parsed.rows_read,
      rows_accepted: parsed.rows_accepted,
      rows_rejected: parsed.rows_rejected,
      operations_upserted: 0,
      stones_inserted: 0,
      steps_upserted: Number(resObj.steps_upserted ?? parsed.steps.length),
      telemetry_points: 0,
      checks_raised: Number(resObj.checks_raised ?? parsed.checks.length),
      issues: parsed.checks,
    };
  }

  // Native machine log (`log.CSV`)
  const cuttingDate = params.cuttingDate;
  if (!cuttingDate || !/^\d{4}-\d{2}-\d{2}$/.test(cuttingDate)) {
    throw new Error(
      `Native machine log "${filename}" has no calendar date; please provide a Cutting Date (YYYY-MM-DD).`
    );
  }

  let targetOpId = params.operationId;
  if (!targetOpId) {
    const { data: nextIdData, error: nextIdErr } = await adminDb.rpc(
      "next_operation_id"
    );
    if (!nextIdErr && typeof nextIdData === "number" && nextIdData > 0) {
      targetOpId = nextIdData;
    } else {
      const { data: maxOpRow } = await adminDb
        .from("operations")
        .select("id")
        .order("id", { ascending: false })
        .limit(1)
        .maybeSingle();
      targetOpId = (maxOpRow?.id ?? 0) + 1;
    }
  }

  const parsed = parseMachineLogCsv(csvText, {
    operationId: targetOpId,
    cuttingDate,
    bucketSeconds,
  });

  // First import operation, machine_job, steps, and checks via atomic RPC
  // (Telemetry is chunked in batches of 500 per AGENTS22.md §8)
  const firstBatchTelemetry = parsed.telemetry.slice(0, TELEMETRY_BATCH_SIZE);
  const remainingTelemetry = parsed.telemetry.slice(TELEMETRY_BATCH_SIZE);

  const payload = {
    kind: "machine_log",
    filename,
    storage_path: storagePath,
    tenant_id: params.tenantId ?? null,
    actor_id: params.actorId ?? null,
    actor_role: params.actorRole ?? null,
    rows_read: parsed.rows_read,
    rows_accepted: parsed.rows_accepted,
    rows_rejected: parsed.rows_rejected,
    operations: [
      {
        id: parsed.operation_id,
        machine_code: "MWS-01",
        started_at: parsed.started_at,
        ended_at: parsed.ended_at ?? "",
        status: parsed.status,
        machine_job: parsed.header,
      },
    ],
    steps: parsed.steps,
    telemetry: firstBatchTelemetry,
    checks: parsed.checks,
  };

  const { data: rpcRes, error: rpcErr } = await adminDb.rpc(
    "import_log_payload",
    { p_payload: payload as unknown as Json }
  );

  if (rpcErr) {
    throw new Error(`Database RPC import failed: ${rpcErr.message}`);
  }

  // Chunk remaining telemetry rows in batches of 500
  for (let i = 0; i < remainingTelemetry.length; i += TELEMETRY_BATCH_SIZE) {
    const chunk = remainingTelemetry.slice(i, i + TELEMETRY_BATCH_SIZE).map((t) => ({
      ...(params.tenantId ? { tenant_id: params.tenantId } : {}),
      operation_id: t.operation_id,
      ts: t.ts,
      channels: t.channels as unknown as Json,
    }));
    const { error: chunkErr } = await adminDb
      .from("telemetry")
      .upsert(chunk, { onConflict: "operation_id,ts" });
    if (chunkErr) {
      throw new Error(`Telemetry batch insert failed: ${chunkErr.message}`);
    }
  }

  if (
    parsed.header.line_length_a1_m !== null ||
    parsed.header.line_length_a2_m !== null ||
    parsed.header.line_length_a1_end_m !== null ||
    parsed.header.line_length_a2_end_m !== null
  ) {
    const detailsUpsert = buildMachineLogDetailsUpsert(
      parsed.operation_id,
      parsed.header
    );
    const { error: detailsErr } = await adminDb
      .from("operation_details")
      .upsert(detailsUpsert, { onConflict: "operation_id" });
    if (detailsErr) {
      console.error("[ingest] operation_details upsert error:", detailsErr.message);
    }
  }

  // Persist precomputed telemetry summary (migration 015 + 024 wire_stability) so dashboard & downtime skip 10k-row scans
  if (parsed.telemetry.length > 0) {
    try {
      // Load plant defaults + optional per-machine wire guard threshold overrides
      let wbgThresholds = kpiConfigSchema.parse({});
      let opMachineCode = "MWS-01";
      try {
        const opQuery = adminDb
          .from("operations")
          .select("machine_code, tenant_id")
          .eq("id", parsed.operation_id);
        const settingsQuery = params.tenantId
          ? adminDb
              .from("settings")
              .select("kpi_config")
              .eq("tenant_id", params.tenantId)
              .maybeSingle()
          : adminDb.from("settings").select("kpi_config").eq("id", 1).maybeSingle();

        const [{ data: opRow }, { data: kpiSettings }] = await Promise.all([
          opQuery.maybeSingle(),
          settingsQuery,
        ]);
        opMachineCode = opRow?.machine_code || "MWS-01";
        const effectiveTenantId = params.tenantId ?? opRow?.tenant_id ?? null;
        let machQuery = adminDb
          .from("machines")
          .select("wire_guard_config")
          .eq("code", opMachineCode);
        if (effectiveTenantId) {
          machQuery = machQuery.eq("tenant_id", effectiveTenantId);
        }
        const { data: machRow } = await machQuery.maybeSingle();
        wbgThresholds = resolveWireGuardThresholds(
          (kpiSettings?.kpi_config ?? {}) as Partial<WireGuardThresholds>,
          (machRow?.wire_guard_config ?? null) as Partial<WireGuardThresholds> | null
        ) as typeof wbgThresholds;
      } catch {
        // Fallback to default thresholds if migration 024 not yet applied
      }

      const summaryRow = buildOperationTelemetrySummary({
        operationId: parsed.operation_id,
        points: parsed.telemetry.map((t) => ({ ts: t.ts, channels: t.channels })),
        steps: parsed.steps.map((s) => ({
          step_no: s.step_no,
          feed_pos_mm: s.feed_pos_mm,
          feed_vel_mm_min: s.feed_vel_mm_min,
          line_vel_m_s: s.line_vel_m_s,
          for_length_m: s.for_length_m,
          back_length_m: s.back_length_m,
          a1_tension_n: s.a1_tension_n,
          a2_tension_n: s.a2_tension_n,
          machine_cost_time_min: s.machine_cost_time_min,
          machine_cost_line_m: s.machine_cost_line_m,
        })),
        startA1M: parsed.header.line_length_a1_m,
        startA2M: parsed.header.line_length_a2_m,
        fallbackEndA1M: parsed.header.line_length_a1_end_m,
        fallbackEndA2M: parsed.header.line_length_a2_end_m,
        wireGuardThresholds: wbgThresholds,
      });
      await adminDb.from("operation_telemetry_summary").upsert(
        {
          ...summaryRow,
          motor_peaks: summaryRow.motor_peaks as unknown as Json,
          in_op_stops: summaryRow.in_op_stops as unknown as Json,
          wire_stability: (summaryRow.wire_stability ?? {}) as unknown as Json,
        },
        { onConflict: "operation_id" }
      );

      // Persist detected CSV Near-Miss events into wire_guard_events (graceful if migration 024 not applied)
      const nearMisses = summaryRow.wire_stability?.near_miss_events ?? [];
      if (nearMisses.length > 0) {
        try {
          await adminDb
            .from("wire_guard_events")
            .delete()
            .eq("operation_id", parsed.operation_id)
            .eq("source", "csv_ingest");
          await adminDb.from("wire_guard_events").insert(
            nearMisses.map((ev) => ({
              operation_id: parsed.operation_id,
              machine_code: opMachineCode,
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
        } catch (wbgErr) {
          console.warn("[ingest] wire_guard_events insert skipped:", wbgErr);
        }
      }
    } catch (sumErr) {
      console.error("[ingest] telemetry summary upsert warning:", sumErr);
    }
  }

  // Persist detected in-operation stops into public.operation_stops (graceful if migration 011 not yet applied)
  if (parsed.in_operation_stops.length > 0) {
    const stopRows = parsed.in_operation_stops.map((st) => ({
      operation_id: parsed.operation_id,
      stop_no: st.stop_no,
      stopped_at: st.stopped_at,
      resumed_at: st.resumed_at,
      duration_min: st.duration_min,
      feed_pos_mm: st.feed_pos_mm,
      category: "Unclassified",
      source: "telemetry",
      created_by: params.actorId ?? null,
    }));
    const { error: stopsErr } = await adminDb
      .from("operation_stops")
      .upsert(stopRows, { onConflict: "operation_id,stop_no" });
    if (stopsErr) {
      console.warn("[ingest] operation_stops upsert skipped:", stopsErr.message);
    }
  }

  const resObj = (rpcRes ?? {}) as Record<string, unknown>;
  return {
    filename,
    kind: "machine_log",
    batch_id: String(resObj.batch_id ?? ""),
    storage_path: storagePath,
    operation_id: parsed.operation_id,
    operation_ids: [parsed.operation_id],
    rows_read: parsed.rows_read,
    rows_accepted: parsed.rows_accepted,
    rows_rejected: parsed.rows_rejected,
    operations_upserted: 1,
    stones_inserted: 0, // Do NOT create operation_stones from native log (AGENTS22.md §8)
    steps_upserted: parsed.steps.length,
    telemetry_points: parsed.telemetry.length,
    checks_raised: parsed.checks.length,
    cleaned_csv: parsed.cleaned_csv,
    active_cutting_minutes: parsed.active_cutting_minutes,
    in_operation_stop_minutes: parsed.in_operation_stop_minutes,
    retraction_minutes: parsed.retraction_minutes,
    in_operation_stops: parsed.in_operation_stops,
    recipe_comparison: parsed.recipe_comparison,
    issues: parsed.checks,
  };
}

export async function POST(request: NextRequest) {
  try {
    const actor = await requireRole(["admin", "supervisor", "operator"]);

    if (!(await checkRateLimit(actor.id))) {
      return NextResponse.json(
        { error: "Rate limit exceeded (max 20 uploads per minute). Please wait." },
        { status: 429 }
      );
    }

    const contentType = request.headers.get("content-type") ?? "";
    const reports: FileIngestReport[] = [];

    if (contentType.includes("application/json")) {
      const jsonBody = await request.json();
      const pastedCsv =
        typeof jsonBody?.pastedCsv === "string" ? jsonBody.pastedCsv : "";
      if (!pastedCsv.trim()) {
        return NextResponse.json(
          { error: "No pasted CSV text provided." },
          { status: 400 }
        );
      }
      if (Buffer.byteLength(pastedCsv, "utf8") > MAX_FILE_SIZE_BYTES) {
        return NextResponse.json(
          { error: "Pasted CSV text exceeds max allowed size of 25 MB." },
          { status: 400 }
        );
      }
      const optionsParsed = ingestOptionsSchema.safeParse({
        cuttingDate: jsonBody?.cuttingDate || undefined,
        operationId: jsonBody?.operationId || undefined,
        swapNoteDateLabels: Boolean(jsonBody?.swapNoteDateLabels),
        dimensionsInCm: Boolean(jsonBody?.dimensionsInCm),
      });
      if (!optionsParsed.success) {
        return NextResponse.json(
          {
            error:
              optionsParsed.error.issues[0]?.message ?? "Invalid upload options.",
          },
          { status: 400 }
        );
      }
      const filename =
        typeof jsonBody?.filename === "string" && jsonBody.filename.trim()
          ? jsonBody.filename.trim()
          : `pasted-log-${new Date().toISOString().slice(0, 10)}.csv`;
      const report = await processSingleCsvText({
        filename,
        csvText: pastedCsv,
        cuttingDate: optionsParsed.data.cuttingDate,
        operationId: optionsParsed.data.operationId,
        swapNoteDateLabels: optionsParsed.data.swapNoteDateLabels,
        dimensionsInCm: optionsParsed.data.dimensionsInCm,
        actorId: actor.id,
        actorRole: actor.role,
        tenantId: actor.tenant_id,
      });
      reports.push(report);
    } else if (contentType.includes("multipart/form-data")) {
      const formData = await request.formData();
      const files = formData.getAll("files") as File[];
      const singleFile = formData.get("file") as File | null;
      const allFiles = files.length > 0 ? files : singleFile ? [singleFile] : [];
      const pastedCsv = formData.get("pastedCsv");

      const optionsParsed = ingestOptionsSchema.safeParse({
        cuttingDate: formData.get("cuttingDate") || undefined,
        operationId: formData.get("operationId") || undefined,
        swapNoteDateLabels: formData.get("swapNoteDateLabels") === "true",
        dimensionsInCm: formData.get("dimensionsInCm") === "true",
      });

      if (!optionsParsed.success) {
        return NextResponse.json(
          {
            error:
              optionsParsed.error.issues[0]?.message ?? "Invalid upload options.",
          },
          { status: 400 }
        );
      }

      if (allFiles.length === 0 && (typeof pastedCsv !== "string" || !pastedCsv.trim())) {
        return NextResponse.json(
          { error: "No CSV files or pasted CSV text provided in upload request." },
          { status: 400 }
        );
      }

      for (const file of allFiles) {
        if (file.size > MAX_FILE_SIZE_BYTES) {
          return NextResponse.json(
            {
              error: `File "${file.name}" (${(file.size / 1048576).toFixed(1)} MB) exceeds max allowed size of 25 MB.`,
            },
            { status: 400 }
          );
        }

        let fileName = file.name;
        let rawBuf: Buffer;
        if (fileName.toLowerCase().endsWith(".gz")) {
          fileName = fileName.slice(0, -3);
          rawBuf = gunzipSync(Buffer.from(await file.arrayBuffer()), {
            maxOutputLength: MAX_DECOMPRESSED_BYTES,
          });
        } else {
          rawBuf = Buffer.from(await file.arrayBuffer());
        }
        const rawBytes = new Uint8Array(rawBuf);
        const csvText = isXlsxBuffer(rawBytes)
          ? xlsxBufferToCsv(rawBytes)
          : rawBuf.toString("utf-8");
        const report = await processSingleCsvText({
          filename: fileName,
          csvText,
          cuttingDate: optionsParsed.data.cuttingDate,
          operationId: optionsParsed.data.operationId,
          swapNoteDateLabels: optionsParsed.data.swapNoteDateLabels,
          dimensionsInCm: optionsParsed.data.dimensionsInCm,
          actorId: actor.id,
          actorRole: actor.role,
        });
        reports.push(report);
      }

      if (typeof pastedCsv === "string" && pastedCsv.trim()) {
        const pastedFilename =
          typeof formData.get("pastedFilename") === "string" &&
          String(formData.get("pastedFilename")).trim()
            ? String(formData.get("pastedFilename")).trim()
            : `pasted-log-${new Date().toISOString().slice(0, 10)}.csv`;
        const report = await processSingleCsvText({
          filename: pastedFilename,
          csvText: pastedCsv,
          cuttingDate: optionsParsed.data.cuttingDate,
          operationId: optionsParsed.data.operationId,
          swapNoteDateLabels: optionsParsed.data.swapNoteDateLabels,
          dimensionsInCm: optionsParsed.data.dimensionsInCm,
          actorId: actor.id,
          actorRole: actor.role,
        });
        reports.push(report);
      }
    } else {
      return NextResponse.json(
        { error: "Expected multipart/form-data or application/json request." },
        { status: 400 }
      );
    }

    revalidatePath("/dashboard", "layout");

    return NextResponse.json({
      ok: true,
      reports,
    });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Unexpected ingestion error";
    console.error("[/api/ingest] Ingestion failure:", { message });
    return handleApiError(err, "Unexpected ingestion error");
  }
}

