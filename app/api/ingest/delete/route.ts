import { NextResponse, type NextRequest } from "next/server";
import { revalidatePath } from "next/cache";
import { AuthError, ForbiddenError, requireRole } from "@/lib/auth";
import { createServiceRoleClient } from "@/lib/db";

export async function DELETE(request: NextRequest) {
  try {
    await requireRole(["admin", "supervisor"]);
    const batchId = request.nextUrl.searchParams.get("batchId");
    if (!batchId) {
      return NextResponse.json({ error: "Missing batchId parameter" }, { status: 400 });
    }

    const adminDb = createServiceRoleClient();
    const { data: batch, error: batchErr } = await adminDb
      .from("upload_batches")
      .select("id, storage_path")
      .eq("id", batchId)
      .single();

    if (batchErr || !batch) {
      return NextResponse.json({ error: "Batch not found." }, { status: 404 });
    }

    if (batch.storage_path) {
      await adminDb.storage.from("raw-logs").remove([batch.storage_path]);
    }

    await adminDb.from("data_checks").delete().eq("batch_id", batchId);
    await adminDb.from("operations").delete().eq("created_batch_id", batchId);

    const { error: delErr } = await adminDb
      .from("upload_batches")
      .delete()
      .eq("id", batchId);

    if (delErr) {
      return NextResponse.json({ error: delErr.message }, { status: 500 });
    }

    revalidatePath("/dashboard", "layout");

    return NextResponse.json({ ok: true });
  } catch (err) {
    if (err instanceof AuthError) {
      return NextResponse.json({ error: err.message }, { status: 401 });
    }
    if (err instanceof ForbiddenError) {
      return NextResponse.json({ error: err.message }, { status: 403 });
    }
    const message = err instanceof Error ? err.message : "Delete failed";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
