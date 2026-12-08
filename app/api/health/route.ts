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
      console.error("[/api/health] Database probe failed:", error.message);
      return NextResponse.json(
        {
          ok: false,
          status: "degraded",
          error: "Database unavailable",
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
    console.error(
      "[/api/health] Health check exception:",
      err instanceof Error ? err.message : err
    );
    return NextResponse.json(
      {
        ok: false,
        status: "unhealthy",
        error: "Health check failed",
        db_latency_ms: Date.now() - started,
        timestamp: new Date().toISOString(),
      },
      { status: 503 }
    );
  }
}
