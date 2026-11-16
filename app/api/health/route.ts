import { NextResponse } from "next/server";
import { createServiceRoleClient } from "@/lib/db";

export const dynamic = "force-dynamic";

export async function GET() {
  const started = Date.now();
  try {
    const db = createServiceRoleClient();
    const { error } = await db
      .from("settings")
      .select("id")
      .eq("id", 1)
      .maybeSingle();

    const latencyMs = Date.now() - started;

    if (error) {
      return NextResponse.json(
        {
          ok: false,
          status: "degraded",
          error: error.message,
          db_latency_ms: latencyMs,
          timestamp: new Date().toISOString(),
        },
        { status: 503 }
      );
    }

    return NextResponse.json({
      ok: true,
      status: "healthy",
      db_latency_ms: latencyMs,
      timestamp: new Date().toISOString(),
    });
  } catch (err) {
    return NextResponse.json(
      {
        ok: false,
        status: "unhealthy",
        error: err instanceof Error ? err.message : "Health check failed",
        db_latency_ms: Date.now() - started,
        timestamp: new Date().toISOString(),
      },
      { status: 503 }
    );
  }
}
