import { NextRequest, NextResponse } from "next/server";
import { AuthError, ForbiddenError, requireRole } from "../../../../lib/auth";
import { createUserServerClient } from "../../../../lib/supabase/server";
import { getPlatformConfig } from "../../../../lib/platform-config-server";
import {
  chatRequestSchema,
  MANAGER_AI_ROLES,
  type AiConversationRow,
  type AiMessageRow,
} from "../../../../lib/ai-agent/types";
import { resolveAiProvider } from "../../../../lib/ai-agent/provider";
import { runAiAgentTurn } from "../../../../lib/ai-agent/engine";
import { isMissingRelationError } from "../../../../lib/ai-agent/tools";
import type { Json } from "../../../../lib/database.types";

function buildTitleFromMessage(message: string): string {
  const clean = message.replace(/\s+/g, " ").trim();
  return clean.length > 60 ? `${clean.slice(0, 57)}...` : clean || "New Analysis";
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

    const parsed = chatRequestSchema.safeParse(rawBody);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid request." },
        { status: 400 }
      );
    }

    const {
      conversationId,
      message,
      locale = "en",
      machineCode = null,
      days = 30,
      preferOffline = false,
    } = parsed.data;

    const [supabase, config] = await Promise.all([
      createUserServerClient(),
      getPlatformConfig(),
    ]);

    let persistenceAvailable = true;
    let activeConversation: AiConversationRow | null = null;
    let history: Array<{ role: "user" | "assistant"; content: string }> = [];

    if (conversationId) {
      const { data: existing, error: convErr } = await supabase
        .from("ai_conversations")
        .select("*")
        .eq("id", conversationId)
        .single();

      if (convErr) {
        if (isMissingRelationError(convErr)) {
          persistenceAvailable = false;
        } else {
          return NextResponse.json(
            { error: "Conversation not found." },
            { status: 404 }
          );
        }
      } else {
        activeConversation = existing as AiConversationRow;
        const { data: prevMsgs } = await supabase
          .from("ai_messages")
          .select("role, content")
          .eq("conversation_id", conversationId)
          .order("created_at", { ascending: false })
          .limit(20);
        history = [...(prevMsgs ?? [])].reverse().map((m) => ({
          role: m.role === "assistant" ? "assistant" : "user",
          content: m.content,
        }));
      }
    } else {
      const { data: created, error: createErr } = await supabase
        .from("ai_conversations")
        .insert({
          user_id: profile.id,
          title: buildTitleFromMessage(message),
          locale,
          machine_code: machineCode || null,
        })
        .select("*")
        .single();

      if (createErr) {
        if (isMissingRelationError(createErr)) {
          persistenceAvailable = false;
        } else {
          return NextResponse.json(
            { error: createErr.message },
            { status: 500 }
          );
        }
      } else {
        activeConversation = created as AiConversationRow;
      }
    }

    const nowIso = new Date().toISOString();
    let savedUserMessage: AiMessageRow = {
      id: Date.now(),
      conversation_id: activeConversation?.id ?? "ephemeral",
      role: "user",
      content: message,
      mode: "deterministic",
      provider: null,
      tool_calls: [],
      evidence: [],
      created_at: nowIso,
    };

    if (persistenceAvailable && activeConversation) {
      const { data: insertedUser, error: uErr } = await supabase
        .from("ai_messages")
        .insert({
          conversation_id: activeConversation.id,
          role: "user",
          content: message,
          mode: "deterministic",
          provider: null,
        })
        .select("*")
        .single();

      if (uErr && isMissingRelationError(uErr)) {
        persistenceAvailable = false;
      } else if (insertedUser) {
        savedUserMessage = {
          ...(insertedUser as unknown as AiMessageRow),
          tool_calls: [],
          evidence: [],
        };
      }
    }

    const turn = await runAiAgentTurn({
      ctx: {
        supabase,
        userId: profile.id,
        locale,
        machineCode: machineCode || null,
        days,
        config,
      },
      message,
      history,
      conversationId: activeConversation?.id ?? null,
      preferOffline,
    });

    let savedAssistantMessage: AiMessageRow = {
      id: Date.now() + 1,
      conversation_id: activeConversation?.id ?? "ephemeral",
      role: "assistant",
      content: turn.content,
      mode: turn.mode,
      provider: turn.provider,
      tool_calls: turn.toolCalls,
      evidence: turn.evidence,
      created_at: new Date().toISOString(),
    };

    if (persistenceAvailable && activeConversation) {
      const { data: insertedAsst } = await supabase
        .from("ai_messages")
        .insert({
          conversation_id: activeConversation.id,
          role: "assistant",
          content: turn.content,
          mode: turn.mode,
          provider: turn.provider,
          tool_calls: turn.toolCalls as unknown as Json,
          evidence: turn.evidence as unknown as Json,
        })
        .select("*")
        .single();

      if (insertedAsst) {
        savedAssistantMessage = {
          ...(insertedAsst as unknown as AiMessageRow),
          tool_calls: turn.toolCalls,
          evidence: turn.evidence,
        };
      }

      await supabase
        .from("ai_conversations")
        .update({ updated_at: new Date().toISOString() })
        .eq("id", activeConversation.id);
    }

    return NextResponse.json({
      conversation: activeConversation,
      userMessage: savedUserMessage,
      assistantMessage: savedAssistantMessage,
      suggestedFollowUps: turn.suggestedFollowUps,
      fallbackNotice: turn.fallbackNotice ?? null,
      providerStatus: resolveAiProvider(),
      persistenceAvailable,
    });
  } catch (err) {
    if (err instanceof AuthError) {
      return NextResponse.json({ error: err.message }, { status: 401 });
    }
    if (err instanceof ForbiddenError) {
      return NextResponse.json({ error: err.message }, { status: 403 });
    }
    const msg = err instanceof Error ? err.message : "Unexpected AI Agent error";
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
