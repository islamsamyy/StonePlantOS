import { NextResponse, type NextRequest } from "next/server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireRole } from "@/lib/auth";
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
    await requireRole(["admin", "supervisor", "operator"]);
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

    const csvText = await blob.text();
    const report = await processSingleCsvText({
      filename: batch.filename,
      csvText,
      cuttingDate: parsed.data.cuttingDate ?? new Date().toISOString().slice(0, 10),
      operationId: parsed.data.operationId,
      existingStoragePath: batch.storage_path,
    });

    revalidatePath("/dashboard", "layout");

    return NextResponse.json({
      ok: true,
      report,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Re-import failed";
    console.error("[/api/ingest/reimport] Failure:", { message });
    return NextResponse.json({ error: message }, { status: 400 });
  }
}

