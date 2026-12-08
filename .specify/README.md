# WireCut OS — Spec Kit (`.specify`)

This directory is the **single-source-of-truth Spec Kit** for **WireCut OS** (`d:\maddi marbl\maadi`), designed so any AI coding agent or engineer can understand the entire system in seconds without re-scanning dozens of files.

## Read Order for Agents (Fast Orientation)

1. **[memory/constitution.md](memory/constitution.md)** — Non-negotiable engineering rules, security boundaries, domain invariants (`slab_factor = 52`, `fmt()` `"—"`, SQL-first KPIs), and verification commands.
2. **[specs/001-wirecut-os/architecture-map.md](specs/001-wirecut-os/architecture-map.md)** — Exact file-path index for every route, API handler, `lib/` module, test, and script.
3. **[specs/001-wirecut-os/data-model.md](specs/001-wirecut-os/data-model.md)** — Complete map of migrations `001`–`024`, tables, `security_invoker` KPI views, RPCs, and storage buckets.
4. **[specs/001-wirecut-os/contracts.md](specs/001-wirecut-os/contracts.md)** — HTTP API contracts, CSV/PLC ingestion pipeline, Wire Break Guard signals, AI Agent tools, and offline sync envelope.
5. **[specs/001-wirecut-os/spec.md](specs/001-wirecut-os/spec.md)** — Full functional specification, exact financial/SQL formulas, OR & Lean engines, and CI gates.

## Deep-Dive Existing Docs (`docs/` & root)

- `docs/FINANCIAL_AND_BUSINESS_LOGIC.md` — Exact SQL formulas for area, wire wear, energy intensity, 3-tier downtime, and per-stone costing.
- `docs/SYSTEM_ARCHITECTURE.md` — Detailed ETL and earlier architecture diagrams (note: predates migrations `012`–`024`; use `.specify/` for current state).
- `PRODUCTION.md` — Deployment, env validation, RBAC, and backup/recovery runbook.

## Maintenance Rule

Whenever you add a new migration (`supabase/migrations/025_*.sql`), API route, `lib/` module, or `/dashboard/*` page, update `architecture-map.md` and `data-model.md` in the same PR/task so the Spec Kit stays authoritative.
