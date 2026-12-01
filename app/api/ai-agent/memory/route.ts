import { NextRequest, NextResponse } from "next/server";
import { AuthError, ForbiddenError, requireRole } from "../../../../lib/auth";
import { createUserServerClient } from "../../../../lib/supabase/server";
import {
  createMemoryNoteSchema,
  MANAGER_AI_ROLES,
} from "../../../../lib/ai-agent/types";
import { isMissingRelationError } from "../../../../lib/ai-agent/tools";

export async function GET() {
  try {
    await requireRole([...MANAGER_AI_ROLES]);
    const supabase = await createUserServerClient();

    const { data, error } = await supabase
      .from("ai_memory_notes")
      .select("*")
      .eq("is_active", true)
      .order("is_pinned", { ascending: false })
      .order("updated_at", { ascending: false })
      .limit(100);

    if (error) {
      if (isMissingRelationError(error)) {
        return NextResponse.json({ notes: [], persistenceAvailable: false });
      }
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json({
      notes: data ?? [],
      persistenceAvailable: true,
    });
  } catch (err) {
    if (err instanceof AuthError) {
      return NextResponse.json({ error: err.message }, { status: 401 });
    }
    if (err instanceof ForbiddenError) {
      return NextResponse.json({ error: err.message }, { status: 403 });
    }
    const msg = err instanceof Error ? err.message : "Failed to load memory notes";
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const profile = await requireRole([...MANAGER_AI_ROLES]);

    let rawBody: unknown;
    try {
      rawBody = await req.json();
    } catch {
      return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
    }

    const parsed = createMemoryNoteSchema.safeParse(rawBody);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid memory note." },
        { status: 400 }
      );
    }

    const supabase = await createUserServerClient();
    const { data, error } = await supabase
      .from("ai_memory_notes")
      .insert({
        created_by: profile.id,
        title: parsed.data.title,
        content: parsed.data.content,
        category: parsed.data.category,
        scope: parsed.data.scope,
        machine_code: parsed.data.machine_code ?? null,
        source_conversation_id: parsed.data.source_conversation_id ?? null,
        is_pinned: parsed.data.is_pinned,
      })
      .select("*")
      .single();

    if (error) {
      if (isMissingRelationError(error)) {
        return NextResponse.json(
          {
            error:
              "Apply migration supabase/migrations/019_ai_agent_memory.sql to enable memory storage.",
          },
          { status: 503 }
        );
      }
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json({ note: data }, { status: 201 });
  } catch (err) {
    if (err instanceof AuthError) {
      return NextResponse.json({ error: err.message }, { status: 401 });
    }
    if (err instanceof ForbiddenError) {
      return NextResponse.json({ error: err.message }, { status: 403 });
    }
    const msg = err instanceof Error ? err.message : "Failed to create memory note";
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
