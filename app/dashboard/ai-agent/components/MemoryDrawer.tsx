"use client";

import { useState } from "react";
import {
  MEMORY_CATEGORIES,
  type AiMemoryNoteRow,
  type MemoryCategory,
  type MemoryScope,
} from "@/lib/ai-agent/types";
import { useLocale } from "@/app/components/LocaleProvider";

export default function MemoryDrawer({
  notes,
  persistenceAvailable,
  onNotesChange,
  onClose,
}: {
  notes: AiMemoryNoteRow[];
  persistenceAvailable: boolean;
  onNotesChange: (next: AiMemoryNoteRow[]) => void;
  onClose: () => void;
}) {
  const { t } = useLocale();
  const [adding, setAdding] = useState(false);
  const [saving, setSaving] = useState(false);
  const [filterCat, setFilterCat] = useState<string>("all");
  const [title, setTitle] = useState("");
  const [content, setContent] = useState("");
  const [category, setCategory] = useState<MemoryCategory>("general");
  const [scope, setScope] = useState<MemoryScope>("plant");
  const [error, setError] = useState<string | null>(null);

  const visibleNotes =
    filterCat === "all"
      ? notes
      : notes.filter((n) => n.category === filterCat);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !content.trim()) return;
    setSaving(true);
    setError(null);
    try {
      const res = await fetch("/api/ai-agent/memory", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: title.trim(),
          content: content.trim(),
          category,
          scope,
          is_pinned: true,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? "Failed to save note");
        return;
      }
      onNotesChange([data.note as AiMemoryNoteRow, ...notes]);
      setTitle("");
      setContent("");
      setAdding(false);
    } catch {
      setError("Network error while saving memory note.");
    } finally {
      setSaving(false);
    }
  };

  const handleTogglePin = async (note: AiMemoryNoteRow) => {
    try {
      const res = await fetch(`/api/ai-agent/memory/${note.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ is_pinned: !note.is_pinned }),
      });
      if (!res.ok) return;
      const data = await res.json();
      onNotesChange(
        notes
          .map((n) => (n.id === note.id ? (data.note as AiMemoryNoteRow) : n))
          .sort((a, b) => Number(b.is_pinned) - Number(a.is_pinned))
      );
    } catch {
      // ignore transient error
    }
  };

  const handleDelete = async (id: number) => {
    try {
      const res = await fetch(`/api/ai-agent/memory/${id}`, {
        method: "DELETE",
      });
      if (!res.ok) return;
      onNotesChange(notes.filter((n) => n.id !== id));
    } catch {
      // ignore transient error
    }
  };

  return (
    <aside className="w-full lg:w-80 xl:w-96 shrink-0 flex flex-col rounded-2xl border border-outline-variant bg-surface-container overflow-hidden">
      <div className="flex items-center justify-between gap-2 border-b border-outline-variant px-4 py-3 bg-surface-container-low">
        <div className="flex items-center gap-2">
          <span className="material-symbols-outlined text-secondary text-[20px]">
            neurology
          </span>
          <h2 className="text-sm font-semibold text-on-surface">
            {t("aiAgent.memory.title")}
          </h2>
          <span className="rounded-full bg-surface-container-high px-2 py-0.5 text-[11px] text-outline">
            {notes.length}
          </span>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="rounded-lg p-1 text-outline hover:bg-surface-container-high hover:text-on-surface"
          aria-label="Close memory drawer"
        >
          <span className="material-symbols-outlined text-[18px]">close</span>
        </button>
      </div>

      <div className="flex items-center gap-2 border-b border-outline-variant/60 px-3 py-2">
        <select
          value={filterCat}
          onChange={(e) => setFilterCat(e.target.value)}
          className="flex-1 rounded-lg border border-outline-variant bg-surface-container-low px-2.5 py-1.5 text-xs text-on-surface focus:outline-none"
        >
          <option value="all">All</option>
          {MEMORY_CATEGORIES.map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </select>
        <button
          type="button"
          disabled={!persistenceAvailable}
          onClick={() => setAdding((v) => !v)}
          className="inline-flex items-center gap-1 rounded-lg bg-primary px-2.5 py-1.5 text-xs font-medium text-on-primary disabled:opacity-40"
        >
          <span className="material-symbols-outlined text-[16px]">add</span>
          {t("aiAgent.memory.add")}
        </button>
      </div>

      {adding ? (
        <form
          onSubmit={handleCreate}
          className="space-y-2 border-b border-outline-variant bg-surface-container-low/70 p-3"
        >
          <input
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder={t("aiAgent.memory.titlePlaceholder")}
            className="w-full rounded-lg border border-outline-variant bg-surface-container px-2.5 py-1.5 text-xs text-on-surface placeholder:text-outline focus:outline-none"
            required
          />
          <textarea
            rows={3}
            value={content}
            onChange={(e) => setContent(e.target.value)}
            placeholder={t("aiAgent.memory.contentPlaceholder")}
            className="w-full rounded-lg border border-outline-variant bg-surface-container px-2.5 py-1.5 text-xs text-on-surface placeholder:text-outline focus:outline-none resize-none"
            required
          />
          <div className="flex gap-2">
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value as MemoryCategory)}
              className="flex-1 rounded-lg border border-outline-variant bg-surface-container px-2 py-1.5 text-xs text-on-surface"
            >
              {MEMORY_CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
            <select
              value={scope}
              onChange={(e) => setScope(e.target.value as MemoryScope)}
              className="flex-1 rounded-lg border border-outline-variant bg-surface-container px-2 py-1.5 text-xs text-on-surface"
            >
              <option value="plant">{t("aiAgent.memory.scopePlant")}</option>
              <option value="personal">{t("aiAgent.memory.scopePersonal")}</option>
            </select>
          </div>
          {error ? <p className="text-xs text-rose-400">{error}</p> : null}
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setAdding(false)}
              className="rounded-lg border border-outline-variant px-2.5 py-1 text-xs text-outline hover:text-on-surface"
            >
              {t("aiAgent.memory.cancel")}
            </button>
            <button
              type="submit"
              disabled={saving}
              className="rounded-lg bg-primary px-3 py-1 text-xs font-medium text-on-primary disabled:opacity-50"
            >
              {t("aiAgent.memory.save")}
            </button>
          </div>
        </form>
      ) : null}

      <div className="flex-1 overflow-y-auto p-3 space-y-2">
        {visibleNotes.length === 0 ? (
          <div className="py-10 text-center text-xs text-outline">
            {t("aiAgent.memory.empty")}
          </div>
        ) : (
          visibleNotes.map((note) => (
            <div
              key={note.id}
              className="rounded-xl border border-outline-variant/80 bg-surface-container-low p-3 space-y-1.5"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <span className="rounded bg-surface-container-high px-1.5 py-0.5 text-[10px] uppercase tracking-wider text-secondary">
                      {note.category}
                    </span>
                    <span className="text-[10px] text-outline">
                      {note.scope === "plant"
                        ? t("aiAgent.memory.scopePlant")
                        : t("aiAgent.memory.scopePersonal")}
                    </span>
                  </div>
                  <div className="mt-1 text-xs font-semibold text-on-surface">
                    {note.title}
                  </div>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={() => handleTogglePin(note)}
                    title={
                      note.is_pinned
                        ? t("aiAgent.memory.unpin")
                        : t("aiAgent.memory.pin")
                    }
                    className={`rounded p-1 transition-colors ${
                      note.is_pinned
                        ? "text-amber-400 bg-amber-500/10"
                        : "text-outline hover:text-on-surface"
                    }`}
                  >
                    <span className="material-symbols-outlined text-[16px]">
                      push_pin
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDelete(note.id)}
                    className="rounded p-1 text-outline hover:text-rose-400"
                    aria-label="Delete memory note"
                  >
                    <span className="material-symbols-outlined text-[16px]">
                      delete
                    </span>
                  </button>
                </div>
              </div>
              <p className="text-xs leading-relaxed text-on-surface/85 whitespace-pre-wrap">
                {note.content}
              </p>
            </div>
          ))
        )}
      </div>
    </aside>
  );
}
