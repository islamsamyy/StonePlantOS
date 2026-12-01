# WireCut OS AI Agent Module Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add a manager-only, bilingual (EN/AR) AI Agent module (`/dashboard/ai-agent`) backed by Supabase memory tables (`ai_conversations`, `ai_messages`, `ai_memory_notes`), read-only analytical tools over existing RLS-enforced KPI views, and a dual-mode engine (Vercel AI SDK LLM + automatic offline/no-key deterministic fallback).

**Architecture:** All operational queries execute through `createUserServerClient()` against existing SQL KPI views (`operation_cost_kpis`, `wire_kpis`, `roller_drum_kpis`, `downtime_gaps`, `machine_health_kpis`, `stone_kpis`, `operator_kpis`, `daily_kpis`, etc.). Persistent conversations, messages with structured `evidence` blocks, and pinned factory memory notes live in three new RLS-protected Postgres tables (`019_ai_agent_memory.sql`). A unified server engine runs multi-step LLM tool-calling when any provider API key is set and automatically falls back to a bilingual deterministic intent router when no key is configured or an upstream LLM call fails.

**Tech Stack:** Next.js 16 (App Router), React 19, TypeScript, Tailwind CSS 4, Supabase (`@supabase/ssr`, `@supabase/supabase-js`), Zod 4, Vercel AI SDK (`ai`, `@ai-sdk/google`, `@ai-sdk/openai`, `@ai-sdk/anthropic`), Vitest.

**Spec:** `docs/superpowers/specs/2026-12-01-ai-agent-module-design.md`

## Global Constraints

- Next.js 16 App Router, React 19, TypeScript strict mode, Tailwind CSS 4 (`npm run typecheck`, `npm run lint`, `npm run test`, `npm run build` must all pass).
- RBAC restricted to `["admin", "supervisor", "accountant"]` on page, API routes (`requireRole`), and Postgres RLS (`(SELECT public.get_my_role())`).
- Strictly read-only on all existing ERP tables/views; writes are permitted only to `ai_conversations`, `ai_messages`, and `ai_memory_notes`.
- Every Supabase query uses `createUserServerClient()` (never `service_role`).
- Optional LLM env vars (`AI_PROVIDER`, `AI_MODEL`, `GOOGLE_GENERATIVE_AI_API_KEY`, `OPENAI_API_KEY`, `ANTHROPIC_API_KEY`); never break `getPublicEnv()` or `getServerEnv()` when unset.
- Full bilingual EN/AR support with RTL parity and dark/light WireCut OS theme tokens (`bg-surface-container`, `border-outline-variant`, `text-on-surface`, `text-outline`, `text-secondary`).

## Review Focus

- **Unapplied migration (`019_ai_agent_memory.sql`):** If `ai_*` tables do not yet exist in Supabase (`42P01` / `PGRST205`), `/dashboard/ai-agent` and `/api/ai-agent/chat` must surface a clear non-crashing setup notice and still return live read-only analysis. (Pinned in Task 4 tests.)
- **Unauthorized role (`operator` / `viewer`):** Must receive `403 Forbidden` from `/api/ai-agent/*` and an access-denied screen on `/dashboard/ai-agent` with zero leaked costing or memory data. (Pinned in Task 4 tests.)
- **Upstream LLM failure (quota / bad key / timeout):** `runAiAgentTurn()` must catch provider errors and automatically fall back to deterministic mode with a visible notice instead of failing the turn. (Pinned in Task 3 tests.)
- **Empty Supabase database (`0` rows / `null` view aggregates):** Every domain tool and formatter must handle empty arrays and nulls without `NaN` or division-by-zero. (Pinned in Task 2 tests.)
- **Arabic RTL & mixed AR/EN queries (`"ما هي تكلفة المتر آخر 7 أيام؟"`, `"تذكر: السلك W-12 تآكل بسرعة"`):** Intent classifier, time-window extractor, and memory-save parser must detect Arabic intents and respond in Arabic. (Pinned in Task 3 tests.)

---

### Task 1: Supabase Memory Migration (`019_ai_agent_memory.sql`), Database Types & Shared Schemas

**Files:**
- Create: `supabase/migrations/019_ai_agent_memory.sql`
- Create: `lib/ai-agent/types.ts`
- Modify: `lib/database.types.ts` (add `ai_conversations`, `ai_messages`, `ai_memory_notes` table types)
- Test: `tests/ai-agent-schema.test.ts`

**Interfaces:**
- Consumes: `public.profiles(id)`, `public.machines(code)`, `public.get_my_role()`
- Produces:
  - SQL tables: `public.ai_conversations`, `public.ai_messages`, `public.ai_memory_notes`
  - Types & schemas in `lib/ai-agent/types.ts`:
    - `MANAGER_AI_ROLES: readonly ["admin", "supervisor", "accountant"]`
    - `EvidenceMetric`, `EvidenceTable`, `EvidenceBlock` (`kind: "metrics" | "table" | "alert"`)
    - `AiProviderKind` (`"google" | "openai" | "anthropic" | "deterministic"`)
    - `AiProviderStatus` (`{ mode: "llm" | "deterministic"; provider: AiProviderKind; model: string | null; configuredProviders: AiProviderKind[] }`)
    - `AiConversationRow`, `AiMessageRow`, `AiMemoryNoteRow`
    - `chatRequestSchema`, `createMemoryNoteSchema`, `updateMemoryNoteSchema`

- [ ] **Step 1: Write the failing test in `tests/ai-agent-schema.test.ts`**

```ts
import { describe, it, expect } from "vitest";
import fs from "node:fs";
import path from "node:path";
import {
  chatRequestSchema,
  createMemoryNoteSchema,
  updateMemoryNoteSchema,
  MANAGER_AI_ROLES,
} from "@/lib/ai-agent/types";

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
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run tests/ai-agent-schema.test.ts`
Expected: FAIL because `lib/ai-agent/types.ts` and `019_ai_agent_memory.sql` do not exist yet.

- [ ] **Step 3: Create `supabase/migrations/019_ai_agent_memory.sql`, `lib/ai-agent/types.ts`, and update `lib/database.types.ts`**

- `019_ai_agent_memory.sql`: Create `ai_conversations`, `ai_messages`, `ai_memory_notes` matching Section 5 of the spec, with indexes, `GRANT`s to `authenticated`, `DROP POLICY IF EXISTS` + `CREATE POLICY` using `(SELECT public.get_my_role())` and `(SELECT auth.uid())`, and `updated_at` trigger if helper exists or standard timestamp defaults.
- `lib/ai-agent/types.ts`: Export `MANAGER_AI_ROLES`, `EvidenceBlock` union, `AiProviderKind`, `AiProviderStatus`, row interfaces, and Zod schemas (`chatRequestSchema`, `createMemoryNoteSchema`, `updateMemoryNoteSchema`, `MEMORY_CATEGORIES`).
- `lib/database.types.ts`: Add `ai_conversations`, `ai_messages`, and `ai_memory_notes` under `Database["public"]["Tables"]`.

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run tests/ai-agent-schema.test.ts`
Expected: PASS (3/3 tests).

- [ ] **Step 5: Commit**

```bash
git add supabase/migrations/019_ai_agent_memory.sql lib/ai-agent/types.ts lib/database.types.ts tests/ai-agent-schema.test.ts
git commit -m "feat(ai-agent): add Supabase memory migration and shared types"
```

---

### Task 2: Provider Resolution & Read-Only Supabase Domain Tools

**Files:**
- Create: `lib/ai-agent/provider.ts`
- Create: `lib/ai-agent/tools.ts`
- Modify: `.env.example` (document optional `AI_PROVIDER`, `AI_MODEL`, `GOOGLE_GENERATIVE_AI_API_KEY`, `OPENAI_API_KEY`, `ANTHROPIC_API_KEY`)
- Test: `tests/ai-agent-tools.test.ts`

**Interfaces:**
- Consumes: `lib/ai-agent/types.ts`, `lib/alert-center-server.ts` (`getSmartAlertFeed`), `lib/platform-config.ts` (`PlatformConfig`, `formatMoney`), `SupabaseClient<Database>`
- Produces:
  - `resolveAiProvider(env?: NodeJS.ProcessEnv): AiProviderStatus` in `lib/ai-agent/provider.ts`
  - `ToolExecutionResult` (`{ toolName: string; summary: Record<string, unknown>; evidence: EvidenceBlock[]; memoryWarning?: string }`)
  - `AiToolContext` (`{ supabase: SupabaseClient<Database>; userId: string; locale: "en" | "ar"; machineCode?: string | null; days: number; config: PlatformConfig }`)
  - 11 functions in `lib/ai-agent/tools.ts`:
    - `getExecutiveOverview(ctx)`
    - `getCostingAndMargins(ctx)`
    - `getWirePerformance(ctx)`
    - `getRollerGrooveStatus(ctx)`
    - `getDowntimeAndStops(ctx)`
    - `getStoneAndBlockAnalytics(ctx)`
    - `getOrdersAndInventory(ctx)`
    - `getMachineHealthAndEnergy(ctx)`
    - `getOperatorPerformance(ctx)`
    - `searchFactoryMemory(ctx, query?: string)`
    - `saveFactoryMemory(ctx, input: { title: string; content: string; category?: MemoryCategory; scope?: "plant" | "personal"; isPinned?: boolean; sourceConversationId?: string | null })`
    - `isMissingRelationError(err: unknown): boolean`

- [ ] **Step 1: Write the failing test in `tests/ai-agent-tools.test.ts`**

```ts
import { describe, it, expect } from "vitest";
import { resolveAiProvider } from "@/lib/ai-agent/provider";
import {
  getCostingAndMargins,
  getWirePerformance,
  searchFactoryMemory,
  isMissingRelationError,
} from "@/lib/ai-agent/tools";
import { DEFAULT_PLATFORM_CONFIG } from "@/lib/platform-config";

function createMockSupabase(tableData: Record<string, { data: unknown; error?: unknown }>) {
  const buildChain = (table: string) => {
    const res = tableData[table] ?? { data: [], error: null };
    const chain: Record<string, unknown> = {
      select: () => chain,
      eq: () => chain,
      gte: () => chain,
      order: () => chain,
      limit: () => chain,
      maybeSingle: () => Promise.resolve(res),
      single: () => Promise.resolve(res),
      then: (resolve: (v: unknown) => void) => Promise.resolve(res).then(resolve),
    };
    return chain;
  };
  return { from: (table: string) => buildChain(table) } as never;
}

describe("AI Agent provider resolution & domain tools", () => {
  it("falls back to deterministic mode when no API keys are configured", () => {
    const status = resolveAiProvider({});
    expect(status.mode).toBe("deterministic");
    expect(status.provider).toBe("deterministic");
    expect(status.configuredProviders).toEqual([]);
  });

  it("auto-selects Google > OpenAI > Anthropic and respects AI_PROVIDER override", () => {
    const auto = resolveAiProvider({
      GOOGLE_GENERATIVE_AI_API_KEY: "test-google-key",
      OPENAI_API_KEY: "test-openai-key",
    });
    expect(auto.mode).toBe("llm");
    expect(auto.provider).toBe("google");

    const forced = resolveAiProvider({
      AI_PROVIDER: "openai",
      AI_MODEL: "gpt-4o",
      GOOGLE_GENERATIVE_AI_API_KEY: "test-google-key",
      OPENAI_API_KEY: "test-openai-key",
    });
    expect(forced.provider).toBe("openai");
    expect(forced.model).toBe("gpt-4o");
  });

  it("handles empty Supabase tables gracefully without NaN", async () => {
    const supabase = createMockSupabase({
      operation_cost_kpis: { data: [], error: null },
      cost_inputs: { data: [], error: null },
      wire_kpis: { data: [], error: null },
    });
    const ctx = {
      supabase,
      userId: "00000000-0000-0000-0000-000000000001",
      locale: "en" as const,
      days: 30,
      config: DEFAULT_PLATFORM_CONFIG,
    };
    const cost = await getCostingAndMargins(ctx);
    expect(cost.summary.operationsCount).toBe(0);
    expect(Number.isNaN(cost.summary.avgCostPerM2 as number)).toBe(false);

    const wire = await getWirePerformance(ctx);
    expect(wire.summary.totalWires).toBe(0);
  });

  it("detects missing migration tables gracefully in searchFactoryMemory", async () => {
    const missingErr = { code: "42P01", message: 'relation "public.ai_memory_notes" does not exist' };
    expect(isMissingRelationError(missingErr)).toBe(true);
    const supabase = createMockSupabase({
      ai_memory_notes: { data: null, error: missingErr },
    });
    const res = await searchFactoryMemory({
      supabase,
      userId: "00000000-0000-0000-0000-000000000001",
      locale: "en",
      days: 30,
      config: DEFAULT_PLATFORM_CONFIG,
    });
    expect(res.summary.notes).toEqual([]);
    expect(res.memoryWarning).toBeTruthy();
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run tests/ai-agent-tools.test.ts`
Expected: FAIL because `lib/ai-agent/provider.ts` and `lib/ai-agent/tools.ts` do not exist yet.

- [ ] **Step 3: Implement `lib/ai-agent/provider.ts`, `lib/ai-agent/tools.ts`, and update `.env.example`**

- `lib/ai-agent/provider.ts`: Implement `resolveAiProvider(env = process.env)` checking `GOOGLE_GENERATIVE_AI_API_KEY`, `OPENAI_API_KEY`, `ANTHROPIC_API_KEY`, optional `AI_PROVIDER` (`auto` | `google` | `openai` | `anthropic` | `deterministic`), and `AI_MODEL` defaults (`gemini-2.5-flash`, `gpt-4o-mini`, `claude-3-5-haiku-latest`).
- `lib/ai-agent/tools.ts`: Implement all 11 read-only / memory tools querying exact view columns from `lib/database.types.ts` (`daily_kpis`, `operation_kpis`, `operation_cost_kpis`, `cost_inputs`, `wire_kpis`, `roller_drum_kpis`, `roller_groove_set_kpis`, `downtime_gaps`, `operation_stops`, `stone_kpis`, `raw_blocks`, `slab_bundles`, `orders`, `inventory_items`, `machine_health_kpis`, `plan_vs_actual`, `work_orders`, `operator_kpis`, `data_quality_score`, `getSmartAlertFeed`, `ai_memory_notes`). Every aggregation guards against division-by-zero and `null`.
- `.env.example`: Append commented optional AI provider env vars.

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run tests/ai-agent-tools.test.ts`
Expected: PASS (4/4 tests).

- [ ] **Step 5: Commit**

```bash
git add lib/ai-agent/provider.ts lib/ai-agent/tools.ts .env.example tests/ai-agent-tools.test.ts
git commit -m "feat(ai-agent): add provider resolver and read-only Supabase domain tools"
```

---

### Task 3: Bilingual Deterministic Analyst & Dual-Mode Agent Engine

**Files:**
- Modify: `package.json` (install `ai`, `@ai-sdk/google`, `@ai-sdk/openai`, `@ai-sdk/anthropic`)
- Create: `lib/ai-agent/deterministic.ts`
- Create: `lib/ai-agent/engine.ts`
- Test: `tests/ai-agent-deterministic.test.ts`

**Interfaces:**
- Consumes: `lib/ai-agent/types.ts`, `lib/ai-agent/provider.ts`, `lib/ai-agent/tools.ts`
- Produces:
  - `detectIntentAndParams(message: string, fallbackLocale: "en" | "ar"): { locale: "en" | "ar"; intents: AgentIntent[]; daysOverride: number | null; memorySavePayload: { title: string; content: string; category: MemoryCategory } | null }` in `lib/ai-agent/deterministic.ts`
  - `runDeterministicAnalyst(ctx: AiToolContext, message: string, sourceConversationId?: string | null): Promise<AgentTurnOutput>` in `lib/ai-agent/deterministic.ts`
  - `AgentTurnOutput` (`{ content: string; mode: "llm" | "deterministic"; provider: AiProviderKind; toolCalls: Array<{ name: string; args: Record<string, unknown> }>; evidence: EvidenceBlock[]; suggestedFollowUps: string[]; fallbackNotice?: string }`)
  - `runAiAgentTurn(params: { ctx: AiToolContext; message: string; history: Array<{ role: "user" | "assistant"; content: string }>; conversationId?: string | null; preferOffline?: boolean; llmRunner?: () => Promise<AgentTurnOutput> }): Promise<AgentTurnOutput>` in `lib/ai-agent/engine.ts`

- [ ] **Step 1: Install Vercel AI SDK packages**

Run: `npm install ai @ai-sdk/google @ai-sdk/openai @ai-sdk/anthropic` (in `d:\maddi marbl\maadi`)
Expected: Packages added cleanly to `package.json` and `package-lock.json`.

- [ ] **Step 2: Write the failing test in `tests/ai-agent-deterministic.test.ts`**

```ts
import { describe, it, expect } from "vitest";
import { detectIntentAndParams } from "@/lib/ai-agent/deterministic";
import { runAiAgentTurn } from "@/lib/ai-agent/engine";
import { DEFAULT_PLATFORM_CONFIG } from "@/lib/platform-config";

function createEmptySupabase() {
  const chain: Record<string, unknown> = {
    select: () => chain,
    eq: () => chain,
    gte: () => chain,
    order: () => chain,
    limit: () => chain,
    insert: () => chain,
    maybeSingle: () => Promise.resolve({ data: null, error: null }),
    single: () => Promise.resolve({ data: null, error: null }),
    then: (resolve: (v: unknown) => void) => Promise.resolve({ data: [], error: null }).then(resolve),
  };
  return { from: () => chain } as never;
}

describe("AI Agent bilingual deterministic classifier & engine fallback", () => {
  it("classifies English costing and wire intents with time window", () => {
    const parsed = detectIntentAndParams("Show costing margin and wire wear over last 7 days", "en");
    expect(parsed.locale).toBe("en");
    expect(parsed.daysOverride).toBe(7);
    expect(parsed.intents).toContain("costing");
    expect(parsed.intents).toContain("wires");
  });

  it("classifies Arabic queries and Arabic memory-save commands", () => {
    const costAr = detectIntentAndParams("ما هي تكلفة المتر والتوقفات آخر 7 أيام؟", "en");
    expect(costAr.locale).toBe("ar");
    expect(costAr.daysOverride).toBe(7);
    expect(costAr.intents).toContain("costing");
    expect(costAr.intents).toContain("downtime");

    const memAr = detectIntentAndParams("تذكر: السلك W-12 تآكل بسرعة على رخام الجلالة", "ar");
    expect(memAr.memorySavePayload).not.toBeNull();
    expect(memAr.memorySavePayload?.content).toContain("W-12");
  });

  it("falls back to deterministic analyst when LLM runner throws", async () => {
    const out = await runAiAgentTurn({
      ctx: {
        supabase: createEmptySupabase(),
        userId: "00000000-0000-0000-0000-000000000001",
        locale: "en",
        days: 30,
        config: DEFAULT_PLATFORM_CONFIG,
      },
      message: "Give me an executive overview",
      history: [],
      preferOffline: false,
      llmRunner: async () => {
        throw new Error("Simulated provider timeout");
      },
    });
    expect(out.mode).toBe("deterministic");
    expect(out.fallbackNotice).toBeTruthy();
    expect(out.content.length).toBeGreaterThan(10);
  });
});
```

- [ ] **Step 3: Run test to verify it fails**

Run: `npx vitest run tests/ai-agent-deterministic.test.ts`
Expected: FAIL because `deterministic.ts` and `engine.ts` do not exist yet.

- [ ] **Step 4: Implement `lib/ai-agent/deterministic.ts` and `lib/ai-agent/engine.ts`**

- `lib/ai-agent/deterministic.ts`:
  - Detect Arabic script (`[\u0600-\u06FF]`) to auto-select `ar` vs `en` reply language.
  - Parse `"remember: ..."`, `"save note: ..."`, `"تذكر: ..."`, `"احفظ ملاحظة: ..."` into `memorySavePayload` (inferring category from keywords).
  - Parse time windows (`today`/`اليوم` → 1, `7 days`/`week`/`أسبوع` → 7, `30 days`/`month`/`شهر` → 30, `90 days`/`quarter`/`ربع` → 90, `all`/`الكل` → 3650).
  - Match up to 3 domain intents in parallel (`overview`, `costing`, `wires`, `grooves`, `downtime`, `stones`, `orders`, `health`, `operators`, `memory`), defaulting to `overview` when general.
  - Format crisp bilingual markdown summary + collect `evidence` blocks + generate 3 contextual follow-up prompts.
- `lib/ai-agent/engine.ts`:
  - Check `resolveAiProvider()` and `preferOffline`.
  - In LLM mode: dynamically instantiate the active `@ai-sdk/*` provider model, load pinned/recent `ai_memory_notes` into the system prompt alongside `PlatformConfig` KPI targets & currency, bind all 11 tools using Vercel AI SDK `tool()` + `zod`, run `generateText({ model, system, messages, tools, stopWhen: stepCountIs(5) })`, and collect `evidence` & `toolCalls` from tool invocations.
  - Wrap LLM execution in `try/catch`; on any provider error, fall back to `runDeterministicAnalyst()` and attach a bilingual `fallbackNotice`.

- [ ] **Step 5: Run test to verify it passes**

Run: `npx vitest run tests/ai-agent-deterministic.test.ts`
Expected: PASS (3/3 tests).

- [ ] **Step 6: Commit**

```bash
git add package.json package-lock.json lib/ai-agent/deterministic.ts lib/ai-agent/engine.ts tests/ai-agent-deterministic.test.ts
git commit -m "feat(ai-agent): add bilingual deterministic analyst and dual-mode LLM engine"
```

---

### Task 4: Manager-Only API Routes (`/api/ai-agent/*`)

**Files:**
- Create: `app/api/ai-agent/chat/route.ts`
- Create: `app/api/ai-agent/conversations/route.ts`
- Create: `app/api/ai-agent/conversations/[id]/route.ts`
- Create: `app/api/ai-agent/memory/route.ts`
- Create: `app/api/ai-agent/memory/[id]/route.ts`
- Test: `tests/ai-agent-api.test.ts`

**Interfaces:**
- Consumes: `lib/auth.ts` (`requireRole`, `AuthError`, `ForbiddenError`), `lib/supabase/server.ts` (`createUserServerClient`), `lib/platform-config-server.ts` (`getPlatformConfig`), `lib/ai-agent/types.ts`, `lib/ai-agent/provider.ts`, `lib/ai-agent/engine.ts`, `lib/ai-agent/tools.ts` (`isMissingRelationError`)
- Produces:
  - `POST /api/ai-agent/chat` → `{ conversation, userMessage, assistantMessage, suggestedFollowUps, providerStatus, persistenceAvailable, fallbackNotice? }`
  - `GET /api/ai-agent/conversations` → `{ conversations, persistenceAvailable }`
  - `GET /api/ai-agent/conversations/[id]` → `{ conversation, messages }`
  - `DELETE /api/ai-agent/conversations/[id]` → `{ deleted: true }`
  - `GET /api/ai-agent/memory` → `{ notes, persistenceAvailable }`
  - `POST /api/ai-agent/memory` → `{ note }`
  - `PATCH /api/ai-agent/memory/[id]` → `{ note }`
  - `DELETE /api/ai-agent/memory/[id]` → `{ deleted: true }`

- [ ] **Step 1: Write the failing test in `tests/ai-agent-api.test.ts`**

```ts
import { describe, it, expect, vi, beforeEach } from "vitest";
import { NextRequest } from "next/server";
import { ForbiddenError } from "@/lib/auth";

const mockRequireRole = vi.fn();
vi.mock("@/lib/auth", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/auth")>();
  return { ...actual, requireRole: (...args: unknown[]) => mockRequireRole(...args) };
});

import { POST as chatPost } from "@/app/api/ai-agent/chat/route";
import { GET as memoryGet } from "@/app/api/ai-agent/memory/route";

describe("AI Agent API routes RBAC & validation", () => {
  beforeEach(() => {
    mockRequireRole.mockReset();
  });

  it("returns 403 when an operator or viewer calls /api/ai-agent/chat or /memory", async () => {
    mockRequireRole.mockRejectedValue(new ForbiddenError("Permission denied"));
    const req = new NextRequest("http://localhost/api/ai-agent/chat", {
      method: "POST",
      body: JSON.stringify({ message: "Show margins" }),
    });
    const res = await chatPost(req);
    expect(res.status).toBe(403);

    const memRes = await memoryGet();
    expect(memRes.status).toBe(403);
  });

  it("returns 400 on invalid chat payload", async () => {
    mockRequireRole.mockResolvedValue({
      id: "00000000-0000-0000-0000-000000000001",
      email: "mgr@maadi.local",
      full_name: "Manager",
      role: "admin",
      is_active: true,
    });
    const req = new NextRequest("http://localhost/api/ai-agent/chat", {
      method: "POST",
      body: JSON.stringify({ message: "" }),
    });
    const res = await chatPost(req);
    expect(res.status).toBe(400);
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run tests/ai-agent-api.test.ts`
Expected: FAIL because route files do not exist yet.

- [ ] **Step 3: Implement all 5 API route files under `app/api/ai-agent/`**

- Enforce `requireRole(["admin", "supervisor", "accountant"])` in every handler, mapping `AuthError` → `401` and `ForbiddenError` → `403`.
- In `POST /api/ai-agent/chat`: validate with `chatRequestSchema`, load/create conversation in `ai_conversations`, persist user & assistant turns in `ai_messages`; if `isMissingRelationError(err)` occurs on `ai_*` tables, still run `runAiAgentTurn()` and return `{ persistenceAvailable: false, ... }` with ephemeral in-memory message objects so the manager still gets live Supabase analysis.
- In `GET /api/ai-agent/conversations` and `GET /api/ai-agent/memory`: return `{ ..., persistenceAvailable: false }` gracefully if migration `019` has not been applied yet.

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run tests/ai-agent-api.test.ts`
Expected: PASS (2/2 tests).

- [ ] **Step 5: Commit**

```bash
git add app/api/ai-agent tests/ai-agent-api.test.ts
git commit -m "feat(ai-agent): add manager-only chat, conversations, and memory API routes"
```

---

### Task 5: Navigation, Platform Config & Bilingual i18n Wiring

**Files:**
- Create: `lib/i18n/dictionaries/ai-agent.ts`
- Modify: `lib/i18n/dictionaries/nav.ts` (add `nav.item.aiAgent`, `nav.title.aiAgent` in `NAV_EN` & `NAV_AR`)
- Modify: `lib/i18n/index.ts` (merge `AI_AGENT_EN` & `AI_AGENT_AR`)
- Modify: `lib/platform-config.ts` (add `ai_agent: z.boolean().default(true)` in `featureFlagsSchema.modules` and `"/dashboard/ai-agent": "ai_agent"` in `ROUTE_TO_MODULE_KEY`)
- Modify: `app/dashboard/components/Sidebar.tsx` (add AI Data Agent under `nav.section.analytics`, `icon: "smart_toy"`, `roles: ["admin", "supervisor", "accountant"]`)
- Modify: `app/dashboard/components/Header.tsx` (add `/dashboard/ai-agent` to `ROUTE_META`)
- Modify: `app/dashboard/components/CommandPalette.tsx` (add AI Data Agent entry with EN/AR keywords and manager roles)
- Test: `tests/ai-agent-i18n.test.ts`

**Interfaces:**
- Consumes: `lib/i18n/index.ts`, `lib/platform-config.ts`
- Produces: Translation keys `nav.item.aiAgent`, `nav.title.aiAgent`, and `aiAgent.*` in both `en` and `ar`; `isModuleEnabled("/dashboard/ai-agent")` returning `true` by default.

- [ ] **Step 1: Write the failing test in `tests/ai-agent-i18n.test.ts`**

```ts
import { describe, it, expect } from "vitest";
import { AI_AGENT_EN, AI_AGENT_AR } from "@/lib/i18n/dictionaries/ai-agent";
import { NAV_EN, NAV_AR } from "@/lib/i18n/dictionaries/nav";
import { isModuleEnabled, DEFAULT_PLATFORM_CONFIG } from "@/lib/platform-config";

describe("AI Agent i18n & platform config wiring", () => {
  it("has matching EN and AR keys for nav and ai-agent dictionaries", () => {
    expect(NAV_EN["nav.item.aiAgent"]).toBeTruthy();
    expect(NAV_AR["nav.item.aiAgent"]).toBeTruthy();
    expect(NAV_EN["nav.title.aiAgent"]).toBeTruthy();
    expect(NAV_AR["nav.title.aiAgent"]).toBeTruthy();
    expect(Object.keys(AI_AGENT_EN).sort()).toEqual(Object.keys(AI_AGENT_AR).sort());
  });

  it("enables /dashboard/ai-agent by default in platform config", () => {
    expect(isModuleEnabled("/dashboard/ai-agent", DEFAULT_PLATFORM_CONFIG.feature_flags)).toBe(true);
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run tests/ai-agent-i18n.test.ts`
Expected: FAIL because `ai-agent.ts` dictionary and nav keys do not exist yet.

- [ ] **Step 3: Implement i18n dictionary, nav/header/palette entries, and `platform-config.ts` flag**

- Create `lib/i18n/dictionaries/ai-agent.ts` with complete EN and AR labels for header, status pills, starter prompts, conversation rail, memory drawer, pin-to-memory button, offline toggle, access denied card, and migration setup notice.
- Wire into `lib/i18n/index.ts`, `nav.ts`, `platform-config.ts`, `Sidebar.tsx`, `Header.tsx`, and `CommandPalette.tsx`.

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run tests/ai-agent-i18n.test.ts`
Expected: PASS (2/2 tests).

- [ ] **Step 5: Commit**

```bash
git add lib/i18n lib/platform-config.ts app/dashboard/components/Sidebar.tsx app/dashboard/components/Header.tsx app/dashboard/components/CommandPalette.tsx tests/ai-agent-i18n.test.ts
git commit -m "feat(ai-agent): wire sidebar, quick jump, platform config, and EN/AR i18n"
```

---

### Task 6: Bilingual Manager AI Agent Workspace UI (`/dashboard/ai-agent`) & Full Verification

**Files:**
- Create: `app/dashboard/ai-agent/page.tsx`
- Create: `app/dashboard/ai-agent/components/EvidenceCard.tsx`
- Create: `app/dashboard/ai-agent/components/MemoryDrawer.tsx`
- Create: `app/dashboard/ai-agent/components/AiAgentWorkspace.tsx`

**Interfaces:**
- Consumes: `lib/auth.ts` (`getCurrentProfile`), `lib/supabase/server.ts`, `lib/platform-config-server.ts` (`getMachinesRegistry`), `lib/ai-agent/provider.ts` (`resolveAiProvider`), `lib/ai-agent/types.ts`, `/api/ai-agent/*` endpoints, `useLocale()`, `useToast()`
- Produces: `/dashboard/ai-agent` responsive 3-pane bilingual manager workspace with conversation history, streaming/loading state, markdown + `EvidenceCard` rendering, one-click Pin to Memory, and `MemoryDrawer`.

- [ ] **Step 1: Implement `EvidenceCard.tsx`, `MemoryDrawer.tsx`, `AiAgentWorkspace.tsx`, and `app/dashboard/ai-agent/page.tsx`**

- `page.tsx` (Server Component):
  - Calls `getCurrentProfile()`. If role is not in `MANAGER_AI_ROLES`, renders a clean bilingual access-denied card (no data fetched).
  - Loads `machines`, `providerStatus = resolveAiProvider()`, initial `ai_conversations` (top 30), and active `ai_memory_notes` (handling `isMissingRelationError` gracefully so the UI shows a non-blocking migration setup notice).
- `EvidenceCard.tsx`: Renders `"metrics"` (KPI stat grid), `"table"` (compact scrollable data table), and `"alert"` (status callout) blocks using WireCut OS Tailwind tokens.
- `MemoryDrawer.tsx`: Search + category filter, Add Memory Note form (`title`, `content`, `category`, `scope`, `is_pinned`), pin/unpin toggle, and delete action wired to `/api/ai-agent/memory`.
- `AiAgentWorkspace.tsx`:
  - Top bar: Active mode pill (`Live AI · <Provider>` vs `Supabase Local Analyst`), optional offline toggle (when LLM key is present), date range selector (`7d / 30d / 90d / All`), machine selector, and Memory Drawer toggle with active note count badge.
  - Left rail: New Chat button + saved Supabase conversations with delete icon.
  - Center chat: Empty state with 6 bilingual starter prompt chips; message thread with markdown rendering, tool badges, `EvidenceCard` list, "Pin to Memory" button on assistant replies, suggested follow-up chips, and Enter-to-send composer.

- [ ] **Step 2: Run full verification suite**

Run:
- `npm run typecheck`
- `npm run lint`
- `npm run test`
- `npm run build`
Expected: All four commands exit `0` with zero errors.

- [ ] **Step 3: Commit**

```bash
git add app/dashboard/ai-agent
git commit -m "feat(ai-agent): add bilingual manager AI Agent workspace UI"
```
