import { NextResponse, type NextRequest } from "next/server";
import { requireTenantRole } from "@/lib/auth";
import { handleApiError } from "@/lib/api-error";
import { createServiceRoleClient } from "@/lib/db";
import { normalizeCleanedCsvFilename } from "@/lib/machine-log";

export async function GET(request: NextRequest) {
  try {
    const actor = await requireTenantRole(["admin", "supervisor", "operator", "accountant", "viewer"]);
    const batchId = request.nextUrl.searchParams.get("batchId");
    if (!batchId) {
      return NextResponse.json({ error: "Missing batchId parameter" }, { status: 400 });
    }

    const adminDb = createServiceRoleClient();
    const { data: batch, error: batchErr } = await adminDb
      .from("upload_batches")
      .select("filename, storage_path")
      .eq("id", batchId)
      .eq("tenant_id", actor.tenant_id)
      .single();

    if (batchErr || !batch || !batch.storage_path) {
      return NextResponse.json(
        { error: "Original file not found in raw-logs storage." },
        { status: 404 }
      );
    }

    const { data: blob, error: dlErr } = await adminDb.storage
      .from("raw-logs")
      .download(batch.storage_path);

    if (dlErr || !blob) {
      return NextResponse.json(
        { error: "Could not read file from storage." },
        { status: 404 }
      );
    }

    const text = await blob.text();
    const safeFilename = normalizeCleanedCsvFilename(
      batch.filename || "download.csv"
    );
    return new NextResponse(text, {
      status: 200,
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="${safeFilename}"`,
      },
    });
  } catch (err) {
    return handleApiError(err, "Download failed");
  }
}

