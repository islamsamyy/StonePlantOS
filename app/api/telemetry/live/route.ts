import { NextResponse, type NextRequest } from "next/server";
import { AuthError, ForbiddenError, requireRole } from "@/lib/auth";
import { createServiceRoleClient } from "@/lib/db";
import {
  createSupabaseLiveTelemetryStore,
  liveTelemetryPayloadSchema,
  processLiveTelemetryBatch,
  verifyLiveIngestBearer,
} from "@/lib/live-telemetry-ingest";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  try {
    const authHeader = request.headers.get("authorization");
    const hasBearer = Boolean(authHeader && /^Bearer\s+/i.test(authHeader));

    if (hasBearer) {
      const ok = verifyLiveIngestBearer(
        authHeader,
        process.env.WIRECUT_LIVE_INGEST_KEY
      );
      if (!ok) {
        return NextResponse.json(
          { error: "Invalid or unconfigured live ingest bearer key." },
          { status: 401 }
        );
      }
    } else {
      await requireRole(["admin", "supervisor"]);
    }

    const rawBody = await request.json().catch(() => null);
    const parsed = liveTelemetryPayloadSchema.safeParse(rawBody);
    if (!parsed.success) {
      return NextResponse.json(
        {
          error: "Invalid live telemetry payload.",
          details: parsed.error.issues.map((i) => ({
            path: i.path.join("."),
            message: i.message,
          })),
        },
        { status: 400 }
      );
    }

    const adminDb = createServiceRoleClient();
    const store = createSupabaseLiveTelemetryStore(adminDb);
    const result = await processLiveTelemetryBatch(store, parsed.data);

    return NextResponse.json(result.body, { status: result.httpStatus });
  } catch (err) {
    if (err instanceof AuthError) {
      return NextResponse.json({ error: err.message }, { status: 401 });
    }
    if (err instanceof ForbiddenError) {
      return NextResponse.json({ error: err.message }, { status: 403 });
    }
    console.error("[api/telemetry/live] Error:", err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Internal server error" },
      { status: 500 }
    );
  }
}
