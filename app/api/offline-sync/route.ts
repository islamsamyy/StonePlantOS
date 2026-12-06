import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { AuthError, ForbiddenError, requireRole } from "@/lib/auth";
import { saveOperatorShiftAction } from "@/app/dashboard/operator-log/actions";
import { saveDowntimeReasonResultAction } from "@/app/dashboard/downtime/actions";
import { quickAddCutRowAction } from "@/app/dashboard/groove-sheet/actions";

const syncEnvelopeSchema = z.object({
  clientId: z.string().min(1).max(120),
  type: z.enum(["operator_shift", "downtime_reason", "groove_cut_row"]),
  payload: z.record(z.string(), z.unknown()),
});

export async function POST(request: NextRequest) {
  try {
    await requireRole(["admin", "supervisor", "operator"]);

    const body = await request.json().catch(() => null);
    const parsed = syncEnvelopeSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        {
          ok: false,
          error:
            parsed.error.issues[0]?.message ?? "Invalid offline sync payload.",
        },
        { status: 400 }
      );
    }

    const { type, payload } = parsed.data;

    if (type === "operator_shift") {
      const res = await saveOperatorShiftAction(
        payload as unknown as Parameters<typeof saveOperatorShiftAction>[0]
      );
      if (!res.ok) {
        return NextResponse.json(
          { ok: false, error: res.error },
          { status: 422 }
        );
      }
      return NextResponse.json({ ok: true, id: res.id });
    }

    if (type === "downtime_reason") {
      const fd = new FormData();
      fd.set("operationId", String(payload.operationId ?? ""));
      fd.set("category", String(payload.category ?? ""));
      if (payload.reason !== undefined && payload.reason !== null) {
        fd.set("reason", String(payload.reason));
      }
      const res = await saveDowntimeReasonResultAction(fd);
      if (!res.ok) {
        return NextResponse.json(
          { ok: false, error: res.message },
          { status: 422 }
        );
      }
      return NextResponse.json({ ok: true });
    }

    if (type === "groove_cut_row") {
      const fd = new FormData();
      fd.set("operationId", String(payload.operationId ?? ""));
      fd.set("machineCode", String(payload.machineCode ?? ""));
      if (payload.grooveSet !== null && payload.grooveSet !== undefined) {
        fd.set("grooveSet", String(payload.grooveSet));
      }
      fd.set("slabsInput", String(payload.slabsInput ?? ""));
      fd.set("stonesInput", String(payload.stonesInput ?? ""));
      if (payload.notes !== undefined && payload.notes !== null) {
        fd.set("notes", String(payload.notes));
      }
      const res = await quickAddCutRowAction(null, fd);
      if (!res.ok) {
        return NextResponse.json(
          { ok: false, error: res.message },
          { status: 422 }
        );
      }
      return NextResponse.json({ ok: true });
    }

    return NextResponse.json(
      { ok: false, error: "Unsupported mutation type." },
      { status: 400 }
    );
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Offline sync failed.";
    const status =
      err instanceof AuthError || err instanceof ForbiddenError
        ? err.status
        : 500;
    return NextResponse.json({ ok: false, error: msg }, { status });
  }
}
