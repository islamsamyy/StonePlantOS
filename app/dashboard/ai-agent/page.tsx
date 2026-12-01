import type { Metadata } from "next";
import { getCurrentProfile } from "@/lib/auth";
import { createUserServerClient } from "@/lib/supabase/server";
import { getMachinesRegistry } from "@/lib/platform-config-server";
import { getDashboardLocale } from "@/lib/i18n/server";
import { createTranslator } from "@/lib/i18n";
import { resolveAiProvider } from "@/lib/ai-agent/provider";
import { isMissingRelationError } from "@/lib/ai-agent/tools";
import {
  MANAGER_AI_ROLES,
  type AiConversationRow,
  type AiMemoryNoteRow,
} from "@/lib/ai-agent/types";
import AiAgentWorkspace from "./components/AiAgentWorkspace";

export const metadata: Metadata = {
  title: "AI Data Agent",
};

export default async function AiAgentPage() {
  const [profile, locale] = await Promise.all([
    getCurrentProfile(),
    getDashboardLocale(),
  ]);
  const t = createTranslator(locale);

  if (!profile || !MANAGER_AI_ROLES.includes(profile.role)) {
    return (
      <div className="mx-auto max-w-xl py-16">
        <div className="rounded-2xl border border-outline-variant bg-surface-container p-6 text-center space-y-3">
          <span className="material-symbols-outlined text-amber-400 text-[36px]">
            lock
          </span>
          <h1 className="text-lg font-semibold text-on-surface">
            {t("aiAgent.accessDenied.title")}
          </h1>
          <p className="text-sm text-outline">
            {t("aiAgent.accessDenied.body")}
          </p>
        </div>
      </div>
    );
  }

  const supabase = await createUserServerClient();
  const [machines, convRes, memRes] = await Promise.all([
    getMachinesRegistry(),
    supabase
      .from("ai_conversations")
      .select("*")
      .order("updated_at", { ascending: false })
      .limit(30),
    supabase
      .from("ai_memory_notes")
      .select("*")
      .eq("is_active", true)
      .order("is_pinned", { ascending: false })
      .order("updated_at", { ascending: false })
      .limit(100),
  ]);

  const missingTables =
    isMissingRelationError(convRes.error) || isMissingRelationError(memRes.error);

  const activeMachines = machines
    .filter((m) => m.status !== "retired")
    .map((m) => m.code);

  return (
    <AiAgentWorkspace
      initialConversations={
        missingTables ? [] : ((convRes.data ?? []) as AiConversationRow[])
      }
      initialMemoryNotes={
        missingTables ? [] : ((memRes.data ?? []) as AiMemoryNoteRow[])
      }
      initialPersistenceAvailable={!missingTables}
      providerStatus={resolveAiProvider()}
      machines={activeMachines.length > 0 ? activeMachines : machines.map((m) => m.code)}
    />
  );
}
