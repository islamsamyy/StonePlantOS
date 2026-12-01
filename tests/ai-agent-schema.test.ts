import { describe, it, expect } from "vitest";
import fs from "node:fs";
import path from "node:path";
import {
  chatRequestSchema,
  createMemoryNoteSchema,
  updateMemoryNoteSchema,
  MANAGER_AI_ROLES,
} from "../lib/ai-agent/types";

describe("AI Agent schema & migration", () => {
  it("validates chat requests and rejects blank messages", () => {
    expect(chatRequestSchema.safeParse({ message: "   " }).success).toBe(false);
    const ok = chatRequestSchema.safeParse({
      message: "Show costing summary for last 30 days",
      locale: "en",
      days: 30,
    });
    expect(ok.success).toBe(true);
  });

  it("validates memory note create/update payloads", () => {
    expect(
      createMemoryNoteSchema.safeParse({
        title: "Wire W-12 wear",
        content: "Faster wear on Galala blocks",
        category: "wire",
        scope: "plant",
      }).success
    ).toBe(true);
    expect(
      updateMemoryNoteSchema.safeParse({ is_pinned: true }).success
    ).toBe(true);
    expect(MANAGER_AI_ROLES).toEqual(["admin", "supervisor", "accountant"]);
  });

  it("defines idempotent RLS-protected tables in 019_ai_agent_memory.sql", () => {
    const sqlPath = path.join(
      process.cwd(),
      "supabase/migrations/019_ai_agent_memory.sql"
    );
    const sql = fs.readFileSync(sqlPath, "utf8");
    expect(sql).toContain("CREATE TABLE IF NOT EXISTS public.ai_conversations");
    expect(sql).toContain("CREATE TABLE IF NOT EXISTS public.ai_messages");
    expect(sql).toContain("CREATE TABLE IF NOT EXISTS public.ai_memory_notes");
    expect(sql).toContain("ALTER TABLE public.ai_conversations ENABLE ROW LEVEL SECURITY");
    expect(sql).toContain("ALTER TABLE public.ai_messages ENABLE ROW LEVEL SECURITY");
    expect(sql).toContain("ALTER TABLE public.ai_memory_notes ENABLE ROW LEVEL SECURITY");
    expect(sql).toContain("(SELECT public.get_my_role()) IN ('admin', 'supervisor', 'accountant')");
  });
});
