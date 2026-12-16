import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { AuthError, ForbiddenError, requireRole } from "@/lib/auth";
import { createUserServerClient } from "@/lib/supabase/server";
import type { Json } from "@/lib/database.types";
import { saveOperatorShiftAction } from "@/app/dashboard/operator-log/actions";
import { saveDowntimeReasonResultAction } from "@/app/dashboard/downtime/actions";
import { quickAddCutRowAction } from "@/app/dashboard/groove-sheet/actions";
import { completeStageRunAction } from "../../dashboard/floor-terminal/actions";

const syncEnvelopeSchema = z.object({
  clientId: z.string().trim().min(1).max(120),
  type: z.enum([
    "operator_shift",
    "downtime_reason",
    "groove_cut_row",
    "stage_run_complete",
  ]),
  payload: z.record(z.string(), z.unknown()),
});

export async function POST(request: NextRequest) {
  try {
    const actor = await requireRole(["admin", "supervisor", "operator"]);

    const body = await request.json().catch(() => null);
    const parsed = syncEnvelopeSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        {
          ok: false,
          error:
            parsed.error.issues[0]?.message ?? "Invalid offline sync payload.",
        },
        { status: 400 }
      );
    }

    const { clientId, type, payload } = parsed.data;
    const supabase = await createUserServerClient();

    // 1. Idempotency check: if this clientId was already processed, return cached receipt
    const { data: existingReceipt, error: receiptLookupErr } = await supabase
      .from("offline_sync_receipts")
      .select("client_id, result_json")
      .eq("client_id", clientId)
      .maybeSingle();

    if (!receiptLookupErr && existingReceipt) {
      const cached =
        existingReceipt.result_json &&
        typeof existingReceipt.result_json === "object" &&
        !Array.isArray(existingReceipt.result_json)
          ? (existingReceipt.result_json as Record<string, unknown>)
          : {};
      return NextResponse.json({ ok: true, deduplicated: true, ...cached });
    }

    // 2. Execute the mutation
    let resultData: Record<string, Json> = {};

    if (type === "operator_shift") {
      const res = await saveOperatorShiftAction(
        payload as unknown as Parameters<typeof saveOperatorShiftAction>[0]
      );
      if (!res.ok) {
        return NextResponse.json(
          { ok: false, error: res.error },
          { status: 422 }
        );
      }
      resultData = { id: res.id, operation_id: res.operation_id };
    } else if (type === "downtime_reason") {
      const fd = new FormData();
      fd.set("operationId", String(payload.operationId ?? ""));
      fd.set("category", String(payload.category ?? ""));
      if (payload.reason !== undefined && payload.reason !== null) {
        fd.set("reason", String(payload.reason));
      }
      const res = await saveDowntimeReasonResultAction(fd);
      if (!res.ok) {
        return NextResponse.json(
          { ok: false, error: res.message },
          { status: 422 }
        );
      }
      resultData = { operationId: Number(payload.operationId ?? 0) };
    } else if (type === "groove_cut_row") {
      const fd = new FormData();
      fd.set("operationId", String(payload.operationId ?? ""));
      fd.set("machineCode", String(payload.machineCode ?? ""));
      if (payload.grooveSet !== null && payload.grooveSet !== undefined) {
        fd.set("grooveSet", String(payload.grooveSet));
      }
      fd.set("slabsInput", String(payload.slabsInput ?? ""));
      fd.set("stonesInput", String(payload.stonesInput ?? ""));
      if (payload.notes !== undefined && payload.notes !== null) {
        fd.set("notes", String(payload.notes));
      }
      const res = await quickAddCutRowAction(null, fd);
      if (!res.ok) {
        return NextResponse.json(
          { ok: false, error: res.message },
          { status: 422 }
        );
      }
      resultData = { operationId: Number(payload.operationId ?? 0) };
    } else if (type === "stage_run_complete") {
      const res = await completeStageRunAction(
        payload as unknown as Parameters<typeof completeStageRunAction>[0]
      );
      if (!res.ok) {
        return NextResponse.json(
          { ok: false, error: res.error },
          { status: 422 }
        );
      }
      resultData = { runId: res.runId, runCode: res.runCode };
    } else {
      return NextResponse.json(
        { ok: false, error: "Unsupported mutation type." },
        { status: 400 }
      );
    }

    // 3. Persist idempotency receipt (ignore if table not yet migrated)
    if (!receiptLookupErr) {
      const { error: receiptUpsertErr } = await supabase
        .from("offline_sync_receipts")
        .upsert(
          {
            client_id: clientId,
            mutation_type: type,
            user_id: actor.id,
            result_json: resultData,
          },
          { onConflict: "client_id", ignoreDuplicates: true }
        );

      if (receiptUpsertErr) {
        console.error(
          "[offline-sync] failed to persist idempotency receipt:",
          receiptUpsertErr.message
        );
        return NextResponse.json(
          {
            ok: false,
            error: `Failed to persist sync receipt: ${receiptUpsertErr.message}`,
          },
          { status: 500 }
        );
      }
    }

    return NextResponse.json({ ok: true, deduplicated: false, ...resultData });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Offline sync failed.";
    const status =
      err instanceof AuthError || err instanceof ForbiddenError
        ? err.status
        : 500;
    return NextResponse.json({ ok: false, error: msg }, { status });
  }
}
