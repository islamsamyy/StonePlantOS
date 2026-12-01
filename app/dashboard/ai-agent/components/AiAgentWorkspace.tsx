"use client";

import { useEffect, useRef, useState } from "react";
import type {
  AiConversationRow,
  AiMemoryNoteRow,
  AiMessageRow,
  AiProviderStatus,
} from "@/lib/ai-agent/types";
import { useLocale } from "@/app/components/LocaleProvider";
import EvidenceCard from "./EvidenceCard";
import MemoryDrawer from "./MemoryDrawer";

function renderFormattedText(text: string) {
  const paragraphs = text.split(/\n{2,}/);
  return paragraphs.map((p, i) => {
    const parts = p.split(/(\*\*[^*]+\*\*)/g);
    return (
      <p key={i} className="leading-relaxed whitespace-pre-wrap">
        {parts.map((part, j) =>
          part.startsWith("**") && part.endsWith("**") ? (
            <strong key={j} className="font-semibold text-on-surface">
              {part.slice(2, -2)}
            </strong>
          ) : (
            <span key={j}>{part}</span>
          )
        )}
      </p>
    );
  });
}

export default function AiAgentWorkspace({
  initialConversations,
  initialMemoryNotes,
  initialPersistenceAvailable,
  providerStatus,
  machines,
}: {
  initialConversations: AiConversationRow[];
  initialMemoryNotes: AiMemoryNoteRow[];
  initialPersistenceAvailable: boolean;
  providerStatus: AiProviderStatus;
  machines: string[];
}) {
  const { locale, t } = useLocale();
  const [conversations, setConversations] =
    useState<AiConversationRow[]>(initialConversations);
  const [activeConvId, setActiveConvId] = useState<string | null>(null);
  const [messages, setMessages] = useState<AiMessageRow[]>([]);
  const [memoryNotes, setMemoryNotes] =
    useState<AiMemoryNoteRow[]>(initialMemoryNotes);
  const [persistenceAvailable, setPersistenceAvailable] = useState(
    initialPersistenceAvailable
  );
  const [memoryOpen, setMemoryOpen] = useState(false);
  const [input, setInput] = useState("");
  const [days, setDays] = useState<number>(30);
  const [machineCode, setMachineCode] = useState<string>("");
  const [preferOffline, setPreferOffline] = useState<boolean>(false);
  const [loading, setLoading] = useState(false);
  const [loadingConv, setLoadingConv] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fallbackNotice, setFallbackNotice] = useState<string | null>(null);
  const [suggestedFollowUps, setSuggestedFollowUps] = useState<string[]>([]);
  const [pinnedIds, setPinnedIds] = useState<Record<number, boolean>>({});
  const optimisticIdRef = useRef(-1);
  const bottomRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, loading]);

  const starterPrompts = [
    t("aiAgent.prompt.overview"),
    t("aiAgent.prompt.costing"),
    t("aiAgent.prompt.wires"),
    t("aiAgent.prompt.downtime"),
    t("aiAgent.prompt.grooves"),
    t("aiAgent.prompt.orders"),
  ];

  const handleSelectConversation = async (convId: string) => {
    setLoadingConv(true);
    setError(null);
    setFallbackNotice(null);
    try {
      const res = await fetch(`/api/ai-agent/conversations/${convId}`);
      if (!res.ok) return;
      const data = await res.json();
      setActiveConvId(convId);
      setMessages((data.messages ?? []) as AiMessageRow[]);
      setSuggestedFollowUps([]);
    } finally {
      setLoadingConv(false);
    }
  };

  const handleNewChat = () => {
    setActiveConvId(null);
    setMessages([]);
    setSuggestedFollowUps([]);
    setError(null);
    setFallbackNotice(null);
  };

  const handleDeleteConversation = async (convId: string) => {
    try {
      const res = await fetch(`/api/ai-agent/conversations/${convId}`, {
        method: "DELETE",
      });
      if (!res.ok) return;
      setConversations((prev) => prev.filter((c) => c.id !== convId));
      if (activeConvId === convId) {
        handleNewChat();
      }
    } catch {
      // ignore
    }
  };

  const handleSend = async (promptText?: string) => {
    const text = (promptText ?? input).trim();
    if (!text || loading) return;

    setInput("");
    setError(null);
    setFallbackNotice(null);
    setLoading(true);

    optimisticIdRef.current -= 1;
    const optimisticUser: AiMessageRow = {
      id: optimisticIdRef.current,
      conversation_id: activeConvId ?? "pending",
      role: "user",
      content: text,
      mode: "deterministic",
      provider: null,
      tool_calls: [],
      evidence: [],
      created_at: new Date().toISOString(),
    };
    setMessages((prev) => [...prev, optimisticUser]);

    try {
      const res = await fetch("/api/ai-agent/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          conversationId: activeConvId,
          message: text,
          locale,
          machineCode: machineCode || null,
          days,
          preferOffline,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? "Failed to analyze request.");
        setMessages((prev) => prev.filter((m) => m.id !== optimisticUser.id));
        return;
      }

      if (typeof data.persistenceAvailable === "boolean") {
        setPersistenceAvailable(data.persistenceAvailable);
      }

      const conv = data.conversation as AiConversationRow | null;
      if (conv) {
        setActiveConvId(conv.id);
        setConversations((prev) => {
          const rest = prev.filter((c) => c.id !== conv.id);
          return [conv, ...rest];
        });
      }

      const persistedUser = data.userMessage as AiMessageRow;
      const persistedAssistant = data.assistantMessage as AiMessageRow;
      setMessages((prev) => [
        ...prev.filter((m) => m.id !== optimisticUser.id),
        persistedUser,
        persistedAssistant,
      ]);
      setSuggestedFollowUps((data.suggestedFollowUps ?? []) as string[]);
      if (data.fallbackNotice) {
        setFallbackNotice(data.fallbackNotice as string);
      }

      // Refresh memory list if save_factory_memory tool was invoked
      if (
        persistedAssistant.tool_calls?.some(
          (tc) => tc.name === "save_factory_memory"
        )
      ) {
        const memRes = await fetch("/api/ai-agent/memory");
        if (memRes.ok) {
          const memData = await memRes.json();
          setMemoryNotes((memData.notes ?? []) as AiMemoryNoteRow[]);
        }
      }
    } catch {
      setError("Network error while contacting AI Agent.");
      setMessages((prev) => prev.filter((m) => m.id !== optimisticUser.id));
    } finally {
      setLoading(false);
    }
  };

  const handlePinAnswer = async (msg: AiMessageRow) => {
    if (!persistenceAvailable || pinnedIds[msg.id]) return;
    const cleanTitle =
      msg.content.replace(/\*\*/g, "").split("\n")[0]?.slice(0, 80) ||
      "Manager Insight";
    try {
      const res = await fetch("/api/ai-agent/memory", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: cleanTitle,
          content: msg.content.replace(/\*\*/g, "").slice(0, 1800),
          category: "general",
          scope: "plant",
          machine_code: machineCode || null,
          source_conversation_id: activeConvId,
          is_pinned: true,
        }),
      });
      if (!res.ok) return;
      const data = await res.json();
      setMemoryNotes((prev) => [data.note as AiMemoryNoteRow, ...prev]);
      setPinnedIds((prev) => ({ ...prev, [msg.id]: true }));
    } catch {
      // ignore
    }
  };

  const activeModeLabel =
    providerStatus.mode === "llm" && !preferOffline
      ? t("aiAgent.badge.llm", {
          provider: `${providerStatus.provider.toUpperCase()}${
            providerStatus.model ? ` · ${providerStatus.model}` : ""
          }`,
        })
      : t("aiAgent.badge.local");

  return (
    <div className="flex flex-col gap-3 h-[calc(100vh-7.5rem)] min-h-[580px]">
      {/* Top Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-outline-variant bg-surface-container px-4 py-3">
        <div className="flex items-center gap-3 min-w-0">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-primary/15 text-secondary">
            <span className="material-symbols-outlined text-[22px]">
              smart_toy
            </span>
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-sm font-semibold text-on-surface">
                {t("nav.item.aiAgent")}
              </span>
              <span
                className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-medium border ${
                  providerStatus.mode === "llm" && !preferOffline
                    ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-800 dark:text-emerald-300"
                    : "border-sky-500/30 bg-sky-500/10 text-sky-800 dark:text-sky-300"
                }`}
              >
                <span className="h-1.5 w-1.5 rounded-full bg-current" />
                {activeModeLabel}
              </span>
            </div>
            <p className="text-xs text-outline truncate">
              {t("aiAgent.header.subtitle")}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={days}
            onChange={(e) => setDays(Number(e.target.value))}
            className="rounded-lg border border-outline-variant bg-surface-container-low px-2.5 py-1.5 text-xs text-on-surface"
          >
            <option value={7}>{t("aiAgent.filter.days7")}</option>
            <option value={30}>{t("aiAgent.filter.days30")}</option>
            <option value={90}>{t("aiAgent.filter.days90")}</option>
            <option value={3650}>{t("aiAgent.filter.all")}</option>
          </select>

          <select
            value={machineCode}
            onChange={(e) => setMachineCode(e.target.value)}
            className="rounded-lg border border-outline-variant bg-surface-container-low px-2.5 py-1.5 text-xs text-on-surface"
          >
            <option value="">{t("aiAgent.filter.allMachines")}</option>
            {machines.map((m) => (
              <option key={m} value={m}>
                {m}
              </option>
            ))}
          </select>

          {providerStatus.mode === "llm" ? (
            <label className="inline-flex items-center gap-1.5 rounded-lg border border-outline-variant bg-surface-container-low px-2.5 py-1.5 text-xs text-on-surface cursor-pointer">
              <input
                type="checkbox"
                checked={preferOffline}
                onChange={(e) => setPreferOffline(e.target.checked)}
                className="accent-primary"
              />
              {t("aiAgent.badge.offlineToggle")}
            </label>
          ) : null}

          <button
            type="button"
            onClick={() => setMemoryOpen((v) => !v)}
            className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors ${
              memoryOpen
                ? "border-secondary bg-secondary/15 text-secondary"
                : "border-outline-variant bg-surface-container-low text-on-surface hover:bg-surface-container-high"
            }`}
          >
            <span className="material-symbols-outlined text-[16px]">
              neurology
            </span>
            {t("aiAgent.memory.button", { count: memoryNotes.length })}
          </button>
        </div>
      </div>

      {!persistenceAvailable ? (
        <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 px-4 py-2.5 text-xs text-amber-900 dark:text-amber-200 flex items-center gap-2">
          <span className="material-symbols-outlined text-[18px]">info</span>
          <span>{t("aiAgent.banner.migration")}</span>
        </div>
      ) : null}

      {/* Main 3-Pane Workspace */}
      <div className="flex-1 min-h-0 flex flex-col lg:flex-row gap-3">
        {/* Left Rail: Conversations */}
        <aside className="hidden lg:flex lg:w-64 shrink-0 flex-col rounded-2xl border border-outline-variant bg-surface-container overflow-hidden">
          <div className="flex items-center justify-between border-b border-outline-variant px-3 py-2.5 bg-surface-container-low">
            <span className="text-xs font-semibold uppercase tracking-wider text-outline">
              {t("aiAgent.conversations.title")}
            </span>
            <button
              type="button"
              onClick={handleNewChat}
              className="inline-flex items-center gap-1 rounded-lg bg-primary px-2.5 py-1 text-xs font-medium text-on-primary"
            >
              <span className="material-symbols-outlined text-[15px]">add</span>
              {t("aiAgent.conversations.new")}
            </button>
          </div>
          <div className="flex-1 overflow-y-auto p-2 space-y-1">
            {conversations.length === 0 ? (
              <p className="py-8 text-center text-xs text-outline">
                {t("aiAgent.conversations.empty")}
              </p>
            ) : (
              conversations.map((conv) => (
                <div
                  key={conv.id}
                  className={`group flex items-center gap-1 rounded-xl px-2.5 py-2 text-xs transition-colors ${
                    activeConvId === conv.id
                      ? "bg-secondary/15 text-on-surface border border-secondary/30"
                      : "text-on-surface/80 hover:bg-surface-container-high"
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => handleSelectConversation(conv.id)}
                    className="flex-1 text-start truncate"
                  >
                    {conv.title}
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDeleteConversation(conv.id)}
                    title={t("aiAgent.conversations.delete")}
                    className="opacity-0 group-hover:opacity-100 text-outline hover:text-rose-400 p-0.5"
                  >
                    <span className="material-symbols-outlined text-[15px]">
                      delete
                    </span>
                  </button>
                </div>
              ))
            )}
          </div>
        </aside>

        {/* Center Pane: Chat Canvas */}
        <section className="flex-1 min-w-0 flex flex-col rounded-2xl border border-outline-variant bg-surface-container overflow-hidden">
          <div className="flex-1 overflow-y-auto p-4 space-y-4">
            {loadingConv ? (
              <div className="py-12 text-center text-xs text-outline">
                {t("aiAgent.chat.thinking")}
              </div>
            ) : messages.length === 0 ? (
              <div className="mx-auto max-w-2xl py-6 text-center space-y-5">
                <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-primary/15 text-secondary">
                  <span className="material-symbols-outlined text-[28px]">
                    smart_toy
                  </span>
                </div>
                <div className="space-y-1.5">
                  <h1 className="text-lg font-semibold text-on-surface">
                    {t("aiAgent.chat.emptyTitle")}
                  </h1>
                  <p className="text-xs text-outline max-w-xl mx-auto">
                    {t("aiAgent.chat.emptySubtitle")}
                  </p>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-start">
                  {starterPrompts.map((prompt) => (
                    <button
                      key={prompt}
                      type="button"
                      onClick={() => handleSend(prompt)}
                      className="rounded-xl border border-outline-variant bg-surface-container-low px-3.5 py-2.5 text-xs text-on-surface hover:border-secondary/60 hover:bg-surface-container-high transition-colors"
                    >
                      {prompt}
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              messages.map((msg) => (
                <div
                  key={msg.id}
                  className={`flex flex-col gap-2 ${
                    msg.role === "user" ? "items-end" : "items-start"
                  }`}
                >
                  <div
                    className={`max-w-3xl rounded-2xl px-4 py-3 text-sm space-y-2 ${
                      msg.role === "user"
                        ? "bg-primary text-on-primary"
                        : "w-full border border-outline-variant bg-surface-container-low text-on-surface"
                    }`}
                  >
                    {msg.role === "user" ? (
                      <p className="whitespace-pre-wrap">{msg.content}</p>
                    ) : (
                      <>
                        <div className="space-y-2 text-[13px]">
                          {renderFormattedText(msg.content)}
                        </div>

                        {Array.isArray(msg.evidence) &&
                        msg.evidence.length > 0 ? (
                          <div className="pt-2 space-y-2.5">
                            {msg.evidence.map((block, bIdx) => (
                              <EvidenceCard key={bIdx} block={block} />
                            ))}
                          </div>
                        ) : null}

                        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-outline-variant/50 text-[11px] text-outline">
                          <div className="flex flex-wrap items-center gap-1.5">
                            {Array.isArray(msg.tool_calls) &&
                            msg.tool_calls.length > 0 ? (
                              <>
                                <span>{t("aiAgent.chat.toolsUsed")}</span>
                                {msg.tool_calls.map((tc, tIdx) => (
                                  <span
                                    key={`${tc.name}-${tIdx}`}
                                    className="rounded bg-surface-container px-1.5 py-0.5 font-mono text-[10px] text-secondary"
                                  >
                                    {tc.name}
                                  </span>
                                ))}
                              </>
                            ) : null}
                          </div>
                          {persistenceAvailable ? (
                            <button
                              type="button"
                              onClick={() => handlePinAnswer(msg)}
                              disabled={Boolean(pinnedIds[msg.id])}
                              className="inline-flex items-center gap-1 rounded-lg border border-outline-variant px-2 py-0.5 text-[11px] text-on-surface hover:bg-surface-container-high disabled:opacity-50"
                            >
                              <span className="material-symbols-outlined text-[13px]">
                                push_pin
                              </span>
                              {pinnedIds[msg.id]
                                ? t("aiAgent.memory.pinned")
                                : t("aiAgent.chat.pinAnswer")}
                            </button>
                          ) : null}
                        </div>
                      </>
                    )}
                  </div>
                </div>
              ))
            )}

            {loading ? (
              <div className="flex items-center gap-2 text-xs text-outline px-2">
                <span className="h-2 w-2 rounded-full bg-secondary animate-pulse" />
                <span>{t("aiAgent.chat.thinking")}</span>
              </div>
            ) : null}

            {fallbackNotice ? (
              <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs text-amber-900 dark:text-amber-200">
                {fallbackNotice}
              </div>
            ) : null}

            {error ? (
              <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-900 dark:text-rose-200">
                {error}
              </div>
            ) : null}

            <div ref={bottomRef} />
          </div>

          {suggestedFollowUps.length > 0 && !loading ? (
            <div className="flex flex-wrap gap-1.5 border-t border-outline-variant/60 bg-surface-container-low/60 px-4 py-2">
              {suggestedFollowUps.map((f) => (
                <button
                  key={f}
                  type="button"
                  onClick={() => handleSend(f)}
                  className="rounded-full border border-outline-variant bg-surface-container px-3 py-1 text-[11px] text-on-surface hover:border-secondary/60"
                >
                  {f}
                </button>
              ))}
            </div>
          ) : null}

          <form
            onSubmit={(e) => {
              e.preventDefault();
              void handleSend();
            }}
            className="flex items-center gap-2 border-t border-outline-variant bg-surface-container-low p-3"
          >
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder={t("aiAgent.chat.placeholder")}
              disabled={loading}
              className="flex-1 rounded-xl border border-outline-variant bg-surface-container px-3.5 py-2.5 text-sm text-on-surface placeholder:text-outline focus:border-secondary focus:outline-none"
            />
            <button
              type="submit"
              disabled={loading || !input.trim()}
              className="inline-flex items-center gap-1.5 rounded-xl bg-primary px-4 py-2.5 text-sm font-medium text-on-primary disabled:opacity-40"
            >
              <span className="material-symbols-outlined text-[18px]">send</span>
              {t("aiAgent.chat.send")}
            </button>
          </form>
        </section>

        {/* Right Drawer: Supabase Memory */}
        {memoryOpen ? (
          <MemoryDrawer
            notes={memoryNotes}
            persistenceAvailable={persistenceAvailable}
            onNotesChange={setMemoryNotes}
            onClose={() => setMemoryOpen(false)}
          />
        ) : null}
      </div>
    </div>
  );
}
