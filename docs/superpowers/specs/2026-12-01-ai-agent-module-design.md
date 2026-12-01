# WireCut OS — AI Agent Module (Manager Analyst & Supabase Memory) Design

**Date:** 2026-12-01  
**Status:** Draft (Pending Approval)  
**Target Audience:** Factory / Operations Managers (`admin`, `supervisor`, `accountant` roles)  
**Route:** `/dashboard/ai-agent`

---

## 1. Intent & Why

WireCut OS already consolidates PLC logs, operator sheets, wire wear, roller grooves, downtime, energy, costing, block yard inventory, and customer orders into 28+ PostgreSQL tables and 12 RLS-enforced SQL KPI views. However, managers still have to jump across 15+ dashboard pages to connect dots—such as why cost per $m^2$ rose this week, which wire batch is wearing fastest on a given stone, or how unplanned stops affected delivery targets.

The **AI Agent** module adds a bilingual (English & Arabic) conversational analyst directly inside WireCut OS. Managers can ask questions in plain language, get answers grounded directly in live Supabase views, and build a persistent **Supabase-backed factory memory** (conversation history + pinned operational insights/decisions) that the agent recalls in future sessions.

---

## 2. Goals, Non-Goals & Anti-Goals

### Goals
1. **Manager-ready conversational analytics** covering executive KPIs, costing & gross margins, diamond wire wear, roller drums & grooves, downtime & in-operation stops, stone & block yard yield, machine health & energy, operator shift performance, orders & inventory, and active smart alerts.
2. **Supabase as Memory:** Persist all chat threads (`ai_conversations`), messages with structured evidence (`ai_messages`), and long-term factory knowledge/decisions (`ai_memory_notes`) in PostgreSQL with full Row Level Security (RLS).
3. **Works Immediately Without an API Key (Approach C):** Provide a built-in deterministic bilingual (EN/AR) manager analyst that queries live Supabase views right away with zero external API keys, and automatically upgrades to full LLM multi-step tool-calling (via Vercel AI SDK) the moment an API key (`GOOGLE_GENERATIVE_AI_API_KEY`, `OPENAI_API_KEY`, or `ANTHROPIC_API_KEY`) is added to the server environment.
4. **Native WireCut OS Integration:** Bilingual EN/AR with RTL support, dark/light theme parity, sidebar navigation, `Ctrl+K` Quick Jump command palette, and RBAC enforcement.

### Non-Goals
- **No ERP mutations from chat:** The agent is strictly **read-only** on operational tables (`operations`, `orders`, `inventory_items`, `cost_inputs`, `work_orders`, etc.). It only writes to its own `ai_*` tables.
- **No arbitrary raw SQL generation or `pgvector` embeddings in v1:** Pre-built domain tools guarantee formula fidelity and prevent SQL errors; semantic vector search can be added in v2 if memory grows to thousands of notes.
- **Not a replacement for existing dashboards or printable reports.**

### Anti-Goals
- **Never hallucinate or recompute divergent KPIs:** Always read from WireCut OS's existing SQL views (`operation_cost_kpis`, `wire_kpis`, `downtime_gaps`, etc.) so `slab_factor = 52`, Friday downtime logic, and currency/KPI targets stay 100% consistent.
- **Never bypass Supabase RLS:** All analytical queries execute through `createUserServerClient()`, never the `service_role` client.
- **Never expose financial/costing chat to unauthorized roles:** Restricted to `admin`, `supervisor`, and `accountant`.
- **Never crash or block the app when LLM env vars are unset.**

---

## 3. Approaches Considered

| Approach | Summary | Trade-offs | Decision |
| :--- | :--- | :--- | :--- |
| **Approach A** — Curated Domain-Tool Agent + Supabase Memory Tables | Vercel AI SDK calling typed read-only Supabase view tools + 3 `ai_*` memory tables. | Fast, safe, exact SQL view fidelity; requires an LLM API key before it can be used at all. | Good foundation, but blocked until key is added. |
| **Approach B** — Approach A + `pgvector` Semantic Memory & Guarded Read-Only SQL | Adds `pgvector` embeddings and an ad-hoc read-only SQL RPC. | Maximum flexibility for unusual ad-hoc queries; requires `pgvector`, embedding model key, and stricter SQL guardrails. | Over-scoped for v1; clean upgrade path for v2. |
| **Approach C (Selected)** — Approach A + Offline/No-Key Deterministic Fallback | Same Supabase memory tables, UI, and domain tools as Approach A, plus a bilingual deterministic intent router that answers manager questions with no API key and auto-upgrades when an LLM key is configured. | Usable immediately on day one with zero external keys; small deterministic router to maintain alongside LLM tools. | **Selected by user.** |

---

## 4. Constraints & Architecture

- **Stack:** Next.js 16 (App Router), React 19, TypeScript, Tailwind CSS 4, Supabase (`@supabase/ssr`, `@supabase/supabase-js`), Zod 4.
- **AI Packages (for LLM mode):** `ai`, `@ai-sdk/google`, `@ai-sdk/openai`, `@ai-sdk/anthropic` (installed in `package.json`; loaded lazily on the server only when a provider key is present).
- **Environment Variables (all optional on server):**
  - `AI_PROVIDER`: `"google" | "openai" | "anthropic" | "auto"` (default `"auto"` — picks the first configured key in order: Google Gemini → OpenAI → Anthropic; falls back to `"deterministic"` if none are set).
  - `AI_MODEL`: Optional model override (sensible defaults per provider: `gemini-2.5-flash`, `gpt-4o-mini`, `claude-3-5-haiku-latest`).
  - `GOOGLE_GENERATIVE_AI_API_KEY`, `OPENAI_API_KEY`, `ANTHROPIC_API_KEY`.
  - Existing `getPublicEnv()` / `getServerEnv()` in `lib/env.ts` remain untouched so existing deployments never fail startup validation.
- **RBAC:** Enforced at three layers:
  1. Page Server Component (`/dashboard/ai-agent/page.tsx`) checks `getCurrentProfile()` and restricts to `["admin", "supervisor", "accountant"]` (redirects or renders access-denied card for `operator` / `viewer`).
  2. API routes (`/api/ai-agent/*`) call `requireRole(["admin", "supervisor", "accountant"])`.
  3. PostgreSQL RLS policies on `ai_conversations`, `ai_messages`, and `ai_memory_notes` enforce role and ownership at the database level.

---

## 5. Supabase Database Schema (`supabase/migrations/019_ai_agent_memory.sql`)

Three new tables with RLS enabled and explicit grants to `authenticated`:

### 5.1 `public.ai_conversations`
Stores each manager's chat sessions.
- `id uuid PRIMARY KEY DEFAULT gen_random_uuid()`
- `user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE`
- `title text NOT NULL DEFAULT 'New Analysis'`
- `locale text NOT NULL DEFAULT 'en' CHECK (locale IN ('en', 'ar'))`
- `machine_code text REFERENCES public.machines(code) ON UPDATE CASCADE ON DELETE SET NULL`
- `created_at timestamptz NOT NULL DEFAULT now()`
- `updated_at timestamptz NOT NULL DEFAULT now()`
- Index: `idx_ai_conversations_user_updated (user_id, updated_at DESC)`

### 5.2 `public.ai_messages`
Stores user and assistant turns along with structured analytical evidence cards and tool metadata.
- `id bigserial PRIMARY KEY`
- `conversation_id uuid NOT NULL REFERENCES public.ai_conversations(id) ON DELETE CASCADE`
- `role text NOT NULL CHECK (role IN ('user', 'assistant'))`
- `content text NOT NULL`
- `mode text NOT NULL DEFAULT 'deterministic' CHECK (mode IN ('llm', 'deterministic'))`
- `provider text` (e.g., `'google'`, `'openai'`, `'anthropic'`, `'local'`)
- `tool_calls jsonb NOT NULL DEFAULT '[]'::jsonb` (list of tool names & parameters executed)
- `evidence jsonb NOT NULL DEFAULT '[]'::jsonb` (structured KPI cards / compact data tables rendered in UI)
- `created_at timestamptz NOT NULL DEFAULT now()`
- Index: `idx_ai_messages_conv_created (conversation_id, created_at ASC)`

### 5.3 `public.ai_memory_notes`
Persistent factory memory grounded in Supabase—facts, recurring issues, supplier observations, or manager decisions that the agent injects into context across conversations.
- `id bigserial PRIMARY KEY`
- `created_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL`
- `scope text NOT NULL DEFAULT 'plant' CHECK (scope IN ('plant', 'personal'))`
- `category text NOT NULL DEFAULT 'general' CHECK (category IN ('general', 'wire', 'groove', 'stone', 'costing', 'downtime', 'machine', 'order', 'shift'))`
- `title text NOT NULL`
- `content text NOT NULL`
- `machine_code text REFERENCES public.machines(code) ON UPDATE CASCADE ON DELETE SET NULL`
- `source_conversation_id uuid REFERENCES public.ai_conversations(id) ON DELETE SET NULL`
- `is_pinned boolean NOT NULL DEFAULT false`
- `is_active boolean NOT NULL DEFAULT true`
- `created_at timestamptz NOT NULL DEFAULT now()`
- `updated_at timestamptz NOT NULL DEFAULT now()`
- Index: `idx_ai_memory_notes_active_pinned (is_active, is_pinned DESC, updated_at DESC)`

### 5.4 RLS Policies
Using `(SELECT public.get_my_role())` and `(SELECT auth.uid())` (initPlan-safe pattern matching `018_roller_groove_module.sql`):
- `ai_conversations`: Manager roles (`admin`, `supervisor`, `accountant`) can SELECT/INSERT/UPDATE/DELETE rows where `user_id = (SELECT auth.uid())`.
- `ai_messages`: Manager roles can SELECT/INSERT/DELETE rows whose parent `conversation_id` belongs to `(SELECT auth.uid())`.
- `ai_memory_notes`:
  - SELECT: Manager roles can read active `scope = 'plant'` notes and their own `scope = 'personal'` notes.
  - INSERT: Manager roles can insert notes with `created_by = (SELECT auth.uid())`.
  - UPDATE / DELETE: Owner (`created_by = (SELECT auth.uid())`) or `admin` for `scope = 'plant'`.

---

## 6. Domain Analytical Tools (`lib/ai-agent/tools.ts`)

All tools accept the user-scoped `supabase` client plus optional filters (`days` default 30, `machineCode`, `limit`), query existing RLS-enforced views/tables, and return both a concise summary object (for LLM reasoning / deterministic formatter) and structured `EvidenceBlock[]` (KPI metric cards or compact tables) for the UI:

1. `get_executive_overview` — `daily_kpis`, `operation_kpis`, `data_quality_score`, `getSmartAlertFeed()`
2. `get_costing_and_margins` — `operation_cost_kpis`, `cost_inputs` (unit cost/$m^2$, gross margin, top costly operations)
3. `get_wire_performance` — `wire_kpis`, `wires` (consumption $m/m^2$, bead wear, worst/best spools)
4. `get_roller_groove_status` — `roller_drum_kpis`, `roller_groove_set_kpis` (mounted drums, remaining groove life, regroove alerts)
5. `get_downtime_and_stops` — `downtime_gaps`, `operation_stops`, `downtime_reasons` (top stop categories, total idle hours, utilization)
6. `get_stone_and_block_analytics` — `stone_kpis`, `raw_blocks`, `slab_bundles` (cut rate & wear by stone type, yard stock)
7. `get_orders_and_inventory` — `orders`, `customers`, `inventory_items` (open/overdue orders, low-stock consumables)
8. `get_machine_health_and_energy` — `machine_health_kpis`, `plan_vs_actual`, `work_orders` (kWh/$m^2$, plan adherence, open maintenance)
9. `get_operator_performance` — `operator_kpis` (output, cut rate, adherence by operator)
10. `search_factory_memory` — Queries active `ai_memory_notes` (pinned notes + keyword match on title/content/category)
11. `save_factory_memory` — Inserts a new `ai_memory_notes` row when the manager explicitly asks to remember something

---

## 7. Dual-Mode Agent Engine (`lib/ai-agent/engine.ts`)

### Mode Selection (Our Call)
- On each chat request, the server checks `resolveAiProvider()` (from server env) and an optional per-request `preferOffline?: boolean` flag.
- **LLM Mode:** Uses Vercel AI SDK (`generateText` with `stopWhen: stepCountIs(5)`), passing:
  - A manager-focused bilingual system prompt containing plant name, currency, KPI targets from `getPlatformConfig()`, current user role, active machine/date filter, and the top pinned/relevant `ai_memory_notes`.
  - Recent conversation history (last 12 messages from `ai_messages`) for multi-turn context.
  - All 11 domain & memory tools.
  - Collects any `EvidenceBlock` objects produced by invoked tools so the UI renders rich KPI cards alongside the LLM's markdown explanation.
- **Deterministic Fallback Mode:** Runs automatically when no API key is configured (or if `preferOffline` is toggled, or if an LLM call fails with a graceful fallback notice):
  - Bilingual (EN + AR) intent & time-window classifier (`lib/ai-agent/deterministic.ts`) detects:
    - Memory write commands (`"remember: ..."`, `"save note: ..."`, `"تذكر: ..."`, `"احفظ ملاحظة: ..."`) → calls `save_factory_memory`.
    - Memory recall (`"memory"`, `"notes"`, `"what do you remember"`, `"الذاكرة"`, `"الملاحظات"`) → calls `search_factory_memory`.
    - Domain intents (costing/margin, wires, grooves/drums, downtime/stops, stones/blocks, orders/inventory, energy/health/maintenance, operators, alerts/quality, executive overview/summary) — supports multi-intent questions by invoking up to 3 relevant tools in parallel.
    - Time windows (`today` / `اليوم`, `7 days` / `أسبوع`, `30 days` / `شهر`, `90 days`, `all`).
  - Synthesizes a clean bilingual (EN or AR matching user message / UI locale) markdown response with concrete figures from the live Supabase query results, plus the same structured `EvidenceBlock[]` cards and contextual follow-up prompt suggestions.

---

## 8. API Contract (Our Call)

All routes live under `app/api/ai-agent/` and enforce `requireRole(["admin", "supervisor", "accountant"])`:

- `POST /api/ai-agent/chat`
  - Body: `{ conversationId?: string, message: string, locale?: 'en' | 'ar', machineCode?: string | null, days?: number, preferOffline?: boolean }`
  - Flow: creates conversation if omitted (auto-titling from first message), inserts user `ai_messages` row, loads recent history + pinned memory, executes engine, inserts assistant `ai_messages` row, updates `ai_conversations.updated_at`.
  - Returns JSON: `{ conversation, userMessage, assistantMessage, suggestedFollowUps, providerStatus }`.
  - *(Design call: structured JSON response rather than raw text streaming so both LLM and Deterministic modes share one unified contract with typed `evidence` cards, reliable DB persistence, and straightforward Vitest coverage.)*
- `GET /api/ai-agent/conversations` — Lists the current user's conversations (ordered by `updated_at DESC`).
- `GET /api/ai-agent/conversations/[id]` — Loads a conversation and its `ai_messages`.
- `DELETE /api/ai-agent/conversations/[id]` — Deletes a conversation (cascades messages).
- `GET /api/ai-agent/memory` — Lists active `ai_memory_notes` visible to the manager.
- `POST /api/ai-agent/memory` — Creates a manual memory note (or pins an assistant insight).
- `PATCH /api/ai-agent/memory/[id]` — Toggles `is_pinned`, edits title/content/category, or archives (`is_active = false`).
- `DELETE /api/ai-agent/memory/[id]` — Deletes a memory note.

---

## 9. UI & Navigation (`/dashboard/ai-agent`)

- **Navigation:**
  - Add `"nav.item.aiAgent"` / `"nav.title.aiAgent"` to `lib/i18n/dictionaries/nav.ts` (EN: `"AI Data Agent"` / AR: `"المساعد الذكي للبيانات"`).
  - Add to `Sidebar.tsx` under `nav.section.analytics` with `icon: "smart_toy"` and `roles: ["admin", "supervisor", "accountant"]`.
  - Add to `CommandPalette.tsx` (`Ctrl+K`) and `lib/platform-config.ts` module list (enabled by default).
- **Workspace Layout:**
  - **Header bar:** Status pill showing active mode (`AI Connected · Gemini/OpenAI/Anthropic` or `Supabase Local Analyst · Add API key for LLM`), date-window selector (`7d / 30d / 90d / All`), machine selector, and toggle button for the **Factory Memory** drawer.
  - **Left Rail (Conversations):** "New Chat" button + list of saved Supabase conversations with delete action.
  - **Center Chat Canvas:**
    - Empty state with 6 bilingual manager quick-prompt chips (Executive Summary, Cost & Margin Analysis, Wire Wear Report, Downtime Causes, Roller Groove Health, Open Alerts & Orders).
    - Message bubbles with clean markdown formatting, tool badges showing which Supabase views were queried, inline structured KPI/table `EvidenceBlock` cards, and a one-click **"Pin to Memory"** button on assistant answers.
    - Input composer with Enter-to-send and suggested follow-up chips.
  - **Right Drawer (Supabase Factory Memory):**
    - Search/filter by category, Add Memory Note form, pin/unpin toggle, and delete action.

---

## 10. Verification & What's Left to the Builder

### Verification
- `npm run typecheck`, `npm run lint`, `npm run test`, and `npm run build` must all pass cleanly.
- Unit tests (`tests/ai-agent-deterministic.test.ts` and `tests/ai-agent-tools.test.ts`) covering:
  - Bilingual (EN + AR) intent classification, time-window parsing, and memory-save command parsing.
  - Provider resolution (`google` / `openai` / `anthropic` / `deterministic` fallback when no keys are set).
  - Evidence block formatting and graceful empty-data handling.
- Migration `019_ai_agent_memory.sql` validated for syntax, idempotency (`IF NOT EXISTS`, `DROP POLICY IF EXISTS`), and `lib/database.types.ts` updated with the three new tables.

### Left to the Builder
- Exact Tailwind styling, spacing, and responsive drawer breakpoints matching existing WireCut OS pages.
- Exact wording of Arabic/English dictionary entries and starter prompt copy.
- Component breakdown inside `app/dashboard/ai-agent/components/`.
