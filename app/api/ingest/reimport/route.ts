import { NextResponse, type NextRequest } from "next/server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { AuthError, ForbiddenError, requireRole } from "@/lib/auth";
import { createServiceRoleClient } from "@/lib/db";
import { processSingleCsvText } from "../route";

const reimportSchema = z.object({
  batchId: z.string().uuid("Valid batchId UUID is required"),
  cuttingDate: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .optional(),
  operationId: z.coerce.number().int().positive().optional(),
});

export async function POST(request: NextRequest) {
  try {
    const actor = await requireRole(["admin", "supervisor", "operator"]);
    const body = await request.json();
    const parsed = reimportSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid batchId" },
        { status: 400 }
      );
    }

    const adminDb = createServiceRoleClient();
    const { data: batch, error: batchErr } = await adminDb
      .from("upload_batches")
      .select("id, filename, kind, storage_path")
      .eq("id", parsed.data.batchId)
      .single();

    if (batchErr || !batch) {
      return NextResponse.json(
        { error: "Upload batch not found." },
        { status: 404 }
      );
    }

    if (!batch.storage_path) {
      return NextResponse.json(
        { error: "This batch does not have an archived file in Storage." },
        { status: 400 }
      );
    }

    const { data: blob, error: dlErr } = await adminDb.storage
      .from("raw-logs")
      .download(batch.storage_path);

    if (dlErr || !blob) {
      return NextResponse.json(
        { error: `Failed to download original file from Storage: ${dlErr?.message ?? "Unknown"}` },
        { status: 400 }
      );
    }

    let inferredCuttingDate = parsed.data.cuttingDate;
    if (!inferredCuttingDate && batch.kind === "machine_log") {
      const { data: existingOp } = await adminDb
        .from("operations")
        .select("started_at")
        .eq("batch_id", batch.id)
        .order("id", { ascending: true })
        .limit(1)
        .maybeSingle();
      if (existingOp?.started_at) {
        inferredCuttingDate = existingOp.started_at.slice(0, 10);
      } else {
        inferredCuttingDate = new Date().toISOString().slice(0, 10);
      }
    }

    const csvText = await blob.text();
    const report = await processSingleCsvText({
      filename: batch.filename,
      csvText,
      cuttingDate: inferredCuttingDate,
      operationId: parsed.data.operationId,
      existingStoragePath: batch.storage_path,
      actorId: actor.id,
      actorRole: actor.role,
    });

    revalidatePath("/dashboard", "layout");

    return NextResponse.json({
      ok: true,
      report,
    });
  } catch (err) {
    if (err instanceof AuthError) {
      return NextResponse.json({ error: err.message }, { status: 401 });
    }
    if (err instanceof ForbiddenError) {
      return NextResponse.json({ error: err.message }, { status: 403 });
    }
    const message = err instanceof Error ? err.message : "Re-import failed";
    console.error("[/api/ingest/reimport] Failure:", { message });
    return NextResponse.json({ error: message }, { status: 400 });
  }
}

