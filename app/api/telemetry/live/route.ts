import { NextResponse, type NextRequest } from "next/server";
import { requireRole } from "@/lib/auth";
import { handleApiError } from "@/lib/api-error";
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

    const adminDb = createServiceRoleClient();

    if (hasBearer) {
      const token = authHeader!.replace(/^Bearer\s+/i, "").trim();
      let authorized = verifyLiveIngestBearer(
        authHeader,
        process.env.WIRECUT_LIVE_INGEST_KEY
      );
      if (!authorized && token) {
        const { data: tenantMatch } = await adminDb
          .from("tenants")
          .select("id")
          .eq("ingest_api_key", token)
          .eq("is_active", true)
          .maybeSingle();
        authorized = Boolean(tenantMatch?.id);
      }
      if (!authorized) {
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

    const store = createSupabaseLiveTelemetryStore(adminDb);
    const result = await processLiveTelemetryBatch(store, parsed.data);

    return NextResponse.json(result.body, { status: result.httpStatus });
  } catch (err) {
    console.error("[api/telemetry/live] Error:", err);
    return handleApiError(err, "Internal server error");
  }
}
