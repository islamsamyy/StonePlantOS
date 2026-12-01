import { NextRequest, NextResponse } from "next/server";
import { AuthError, ForbiddenError, requireRole } from "../../../../../lib/auth";
import { createUserServerClient } from "../../../../../lib/supabase/server";
import { MANAGER_AI_ROLES } from "../../../../../lib/ai-agent/types";
import { isMissingRelationError } from "../../../../../lib/ai-agent/tools";

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    await requireRole([...MANAGER_AI_ROLES]);
    const { id } = await context.params;
    const supabase = await createUserServerClient();

    const [convRes, msgsRes] = await Promise.all([
      supabase.from("ai_conversations").select("*").eq("id", id).single(),
      supabase
        .from("ai_messages")
        .select("*")
        .eq("conversation_id", id)
        .order("created_at", { ascending: true })
        .limit(200),
    ]);

    if (convRes.error) {
      if (isMissingRelationError(convRes.error)) {
        return NextResponse.json(
          { error: "AI memory tables not initialized yet." },
          { status: 503 }
        );
      }
      return NextResponse.json(
        { error: "Conversation not found." },
        { status: 404 }
      );
    }

    return NextResponse.json({
      conversation: convRes.data,
      messages: msgsRes.data ?? [],
    });
  } catch (err) {
    if (err instanceof AuthError) {
      return NextResponse.json({ error: err.message }, { status: 401 });
    }
    if (err instanceof ForbiddenError) {
      return NextResponse.json({ error: err.message }, { status: 403 });
    }
    const msg = err instanceof Error ? err.message : "Failed to load conversation";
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
    const supabase = await createUserServerClient();

    const { data, error } = await supabase
      .from("ai_conversations")
      .delete()
      .eq("id", id)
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
        { error: "Conversation not found or not permitted." },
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
    const msg = err instanceof Error ? err.message : "Failed to delete conversation";
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
