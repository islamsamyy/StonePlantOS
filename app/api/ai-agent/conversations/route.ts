import { NextResponse } from "next/server";
import { AuthError, ForbiddenError, requireRole } from "../../../../lib/auth";
import { createUserServerClient } from "../../../../lib/supabase/server";
import { MANAGER_AI_ROLES } from "../../../../lib/ai-agent/types";
import { isMissingRelationError } from "../../../../lib/ai-agent/tools";

export async function GET() {
  try {
    await requireRole([...MANAGER_AI_ROLES]);
    const supabase = await createUserServerClient();

    const { data, error } = await supabase
      .from("ai_conversations")
      .select("*")
      .order("updated_at", { ascending: false })
      .limit(50);

    if (error) {
      if (isMissingRelationError(error)) {
        return NextResponse.json({
          conversations: [],
          persistenceAvailable: false,
        });
      }
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json({
      conversations: data ?? [],
      persistenceAvailable: true,
    });
  } catch (err) {
    if (err instanceof AuthError) {
      return NextResponse.json({ error: err.message }, { status: 401 });
    }
    if (err instanceof ForbiddenError) {
      return NextResponse.json({ error: err.message }, { status: 403 });
    }
    const msg = err instanceof Error ? err.message : "Failed to load conversations";
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
