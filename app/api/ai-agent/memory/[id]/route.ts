import { NextRequest, NextResponse } from "next/server";
import { AuthError, ForbiddenError, requireRole } from "../../../../../lib/auth";
import { createUserServerClient } from "../../../../../lib/supabase/server";
import {
  MANAGER_AI_ROLES,
  updateMemoryNoteSchema,
} from "../../../../../lib/ai-agent/types";
import { isMissingRelationError } from "../../../../../lib/ai-agent/tools";

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    await requireRole([...MANAGER_AI_ROLES]);
    const { id } = await context.params;
    const numericId = Number(id);
    if (!Number.isInteger(numericId) || numericId <= 0) {
      return NextResponse.json({ error: "Invalid note ID." }, { status: 400 });
    }

    let rawBody: unknown;
    try {
      rawBody = await req.json();
    } catch {
      return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
    }

    const parsed = updateMemoryNoteSchema.safeParse(rawBody);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid update payload." },
        { status: 400 }
      );
    }

    const supabase = await createUserServerClient();
    const { data, error } = await supabase
      .from("ai_memory_notes")
      .update({
        ...parsed.data,
        updated_at: new Date().toISOString(),
      })
      .eq("id", numericId)
      .select("*")
      .maybeSingle();

    if (error) {
      if (isMissingRelationError(error)) {
        return NextResponse.json(
          { error: "AI memory tables not initialized yet." },
          { status: 503 }
        );
      }
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    if (!data) {
      return NextResponse.json(
        { error: "Memory note not found or not permitted." },
        { status: 404 }
      );
    }

    return NextResponse.json({ note: data });
  } catch (err) {
    if (err instanceof AuthError) {
      return NextResponse.json({ error: err.message }, { status: 401 });
    }
    if (err instanceof ForbiddenError) {
      return NextResponse.json({ error: err.message }, { status: 403 });
    }
    const msg = err instanceof Error ? err.message : "Failed to update memory note";
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}

export async function DELETE(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    await requireRole([...MANAGER_AI_ROLES]);
    const { id } = await context.params;
    const numericId = Number(id);
    if (!Number.isInteger(numericId) || numericId <= 0) {
      return NextResponse.json({ error: "Invalid note ID." }, { status: 400 });
    }

    const supabase = await createUserServerClient();
    const { data, error } = await supabase
      .from("ai_memory_notes")
      .delete()
      .eq("id", numericId)
      .select("id");

    if (error) {
      if (isMissingRelationError(error)) {
        return NextResponse.json(
          { error: "AI memory tables not initialized yet." },
          { status: 503 }
        );
      }
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    if (!data || data.length === 0) {
      return NextResponse.json(
        { error: "Memory note not found or not permitted." },
        { status: 404 }
      );
    }

    return NextResponse.json({ deleted: true });
  } catch (err) {
    if (err instanceof AuthError) {
      return NextResponse.json({ error: err.message }, { status: 401 });
    }
    if (err instanceof ForbiddenError) {
      return NextResponse.json({ error: err.message }, { status: 403 });
    }
    const msg = err instanceof Error ? err.message : "Failed to delete memory note";
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
