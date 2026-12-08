import { NextResponse, type NextRequest } from "next/server";
import { saveOperationDataAction } from "@/app/dashboard/operations/actions";

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const res = await saveOperationDataAction(body);
    if (!res.ok) {
      return NextResponse.json(
        { ok: false, error: res.error },
        { status: "status" in res && typeof res.status === "number" ? res.status : 400 }
      );
    }
    return NextResponse.json(res);
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Failed to save operation data.";
    return NextResponse.json({ ok: false, error: message }, { status: 400 });
  }
}
