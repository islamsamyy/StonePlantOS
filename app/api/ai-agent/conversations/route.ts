import { NextResponse } from "next/server";
import { requireRole } from "../../../../lib/auth";
import { handleApiError } from "../../../../lib/api-error";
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
    return handleApiError(err, "Failed to load conversations");
  }
}
