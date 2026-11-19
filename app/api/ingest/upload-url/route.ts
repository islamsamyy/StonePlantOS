import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { AuthError, ForbiddenError, requireRole } from "@/lib/auth";
import { createServiceRoleClient } from "@/lib/db";
import { normalizeCleanedCsvFilename } from "@/lib/machine-log";

const reqSchema = z.object({
  filename: z.string().trim().min(1).max(255),
});

export async function POST(request: NextRequest) {
  try {
    await requireRole(["admin", "supervisor", "operator"]);
    const body = await request.json();
    const parsed = reqSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid filename." },
        { status: 400 }
      );
    }

    const safeName = normalizeCleanedCsvFilename(parsed.data.filename);
    const storagePath = `${new Date().toISOString().slice(0, 10)}/${Date.now()}_${safeName}`;

    const adminDb = createServiceRoleClient();
    const { data, error } = await adminDb.storage
      .from("raw-logs")
      .createSignedUploadUrl(storagePath);

    if (error || !data) {
      return NextResponse.json(
        { error: error?.message ?? "Failed to create signed upload URL." },
        { status: 500 }
      );
    }

    return NextResponse.json({
      ok: true,
      storagePath,
      signedUrl: data.signedUrl,
      token: data.token,
    });
  } catch (err) {
    if (err instanceof AuthError) {
      return NextResponse.json({ error: err.message }, { status: 401 });
    }
    if (err instanceof ForbiddenError) {
      return NextResponse.json({ error: err.message }, { status: 403 });
    }
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to create upload URL." },
      { status: 400 }
    );
  }
}
