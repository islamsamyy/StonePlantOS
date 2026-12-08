<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

---

## WireCut OS — Agent Spec Kit (Read First)

To minimize analysis time and avoid re-scanning the codebase, read the **Spec Kit** in `.specify/` before exploring files:

1. **Constitution & Hard Rules:** [`.specify/memory/constitution.md`](.specify/memory/constitution.md)
2. **Fast-Lookup File Map:** [`.specify/specs/001-wirecut-os/architecture-map.md`](.specify/specs/001-wirecut-os/architecture-map.md)
3. **Database & Migrations (001–024):** [`.specify/specs/001-wirecut-os/data-model.md`](.specify/specs/001-wirecut-os/data-model.md)
4. **API, Ingestion, Guard & AI Contracts:** [`.specify/specs/001-wirecut-os/contracts.md`](.specify/specs/001-wirecut-os/contracts.md)
5. **Domain Spec, Formulas, OR & Lean:** [`.specify/specs/001-wirecut-os/spec.md`](.specify/specs/001-wirecut-os/spec.md)

### 30-Second Orientation
- **Project:** WireCut OS — Multi-wire diamond saw (`MWS-01`) MES, PLC telemetry historian, OR optimizer, and Production ERP for Maadi Marble.
- **Stack:** Next.js 16.4.6 (App Router, React 19, TypeScript strict) · Supabase (PostgreSQL 15+, RLS, Auth, Storage) · Tailwind CSS 4 · Recharts 3 · Vercel AI SDK 6 · Vitest 4 · Playwright.
- **Critical Invariants:**
  - Format all numeric KPIs with `fmt()` / `fmtInt()` in `lib/kpi.ts` (`"—"` for missing/NaN, never `0`).
  - Keep KPI formulas in PostgreSQL views (`security_invoker = true`), with `slab_factor = 52`.
  - Use `createUserServerClient()` (`lib/supabase/server.ts`) by default; only use `createServiceRoleClient()` (`lib/db.ts`) server-side after `requireRole()` (`lib/auth.ts`).
  - Keep `AGENTS.md` and `.specify/` updated when adding migrations, routes, or modules.
- **Verification Commands (run in `maadi/`):**
  - `npm run typecheck` · `npm run lint` · `npm test` · `npm run build`

