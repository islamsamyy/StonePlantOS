import { NextResponse, type NextRequest } from "next/server";
import { revalidatePath } from "next/cache";
import { requireTenantRole } from "@/lib/auth";
import { handleApiError } from "@/lib/api-error";
import { createServiceRoleClient } from "@/lib/db";

export async function DELETE(request: NextRequest) {
  try {
    const actor = await requireTenantRole(["admin", "supervisor"]);
    const batchId = request.nextUrl.searchParams.get("batchId");
    if (!batchId) {
      return NextResponse.json({ error: "Missing batchId parameter" }, { status: 400 });
    }

    const adminDb = createServiceRoleClient();
    const { data: batch, error: batchErr } = await adminDb
      .from("upload_batches")
      .select("id, storage_path")
      .eq("id", batchId)
      .eq("tenant_id", actor.tenant_id)
      .single();

    if (batchErr || !batch) {
      return NextResponse.json({ error: "Batch not found." }, { status: 404 });
    }

    if (batch.storage_path) {
      await adminDb.storage.from("raw-logs").remove([batch.storage_path]);
    }

    await adminDb
      .from("data_checks")
      .delete()
      .eq("batch_id", batchId)
      .eq("tenant_id", actor.tenant_id);
    await adminDb
      .from("operations")
      .delete()
      .eq("created_batch_id", batchId)
      .eq("tenant_id", actor.tenant_id);

    const { error: delErr } = await adminDb
      .from("upload_batches")
      .delete()
      .eq("id", batchId)
      .eq("tenant_id", actor.tenant_id);

    if (delErr) {
      return NextResponse.json({ error: delErr.message }, { status: 500 });
    }

    revalidatePath("/dashboard", "layout");

    return NextResponse.json({ ok: true });
  } catch (err) {
    return handleApiError(err, "Delete failed");
  }
}
