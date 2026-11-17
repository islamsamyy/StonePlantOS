# Wirecut (`wirecut-`) — Industrial Wire-Saw Operations & Costing Analytics Platform

An enterprise-grade Next.js 16 and Supabase operations intelligence platform (`maadi`) designed for marble/stone wire-cut factories to ingest production logs, validate data quality, monitor active saws, and analyze costing, downtime, energy usage, and inventory.

---

## 1. Executive Summary & Purpose
`wirecut-` solves a common industrial bottleneck: production data trapped in fragmented Excel/CSV shift logs. Plant engineers and executives can upload raw logs into an audited ingestion pipeline, automatically flag anomalies, inspect live KPIs across active wire saws, and export verified operational reports—backed by SQL analytical views and full audit logging.

---

## 2. System Architecture & Layers

```mermaid
flowchart TB
    subgraph L1["1. Presentation & Visualization Layer"]
        Dash["/dashboard/* (Costing, Downtime, Energy, Inventory)"]
        Comps["ActiveSawCards • AnalyticsCharts • DowntimeChart • ProductionKPIGrid • OperationsTable"]
    end

    subgraph L2["2. Ingestion, Validation & API Layer"]
        Ingest["/api/ingest (upload, preview, reimport, download, delete)"]
        OpsAPI["/api/operations/save & /api/export & /api/health"]
        Parsers["papaparse (CSV) + xlsx (Excel) + zod Schema Validation"]
    end

    subgraph L3["3. Domain & Server Actions Layer"]
        CostAct["dashboard/costing/actions.ts"]
        Quality["Data Quality & Audit Trail Engine"]
    end

    subgraph L4["4. Persistence & Verification Layer"]
        Supa["Supabase Postgres + SQL Analytical Views"]
        Tests["Vitest (unit) • tsx (SQL views) • Playwright (E2E)"]
    end

    L1 --> L2 --> L3 --> L4
```

| Layer | Responsibility | Key Components |
| :--- | :--- | :--- |
| **Presentation & BI Layer** | Interactive Recharts visualizations, KPI grids, saw status cards, and editable operations tables | `app/dashboard/components/{ActiveSawCards,AnalyticsCharts,DowntimeChart,OperationsTable,ProductionKPIGrid}.tsx` |
| **Ingestion & Export API Layer** | Multi-format log ingestion (`CSV`/`XLSX`), dry-run preview, re-import, download, deletion, and export | `app/api/ingest/{route,preview,reimport,download,delete}/route.ts`, `app/api/export/route.ts`, `app/api/operations/save/route.ts` |
| **Validation & Security Layer** | Strict runtime schema validation via `zod`, route protection via `middleware.ts`, and server-only service keys | `middleware.ts`, `lib/`, `app/login/page.tsx` |
| **Data & SQL Views Layer** | Supabase Postgres tables, SQL analytical views, and seed scripts | `supabase/`, `scripts/seed-real-logs.ts`, `scripts/test-sql-views.ts` |
| **Quality Assurance Layer** | Three-tier automated testing (unit, SQL view integrity, browser E2E) | `tests/`, `scripts/test-sql-views.ts`, `e2e/`, `playwright.config.ts` |

---

## 3. Core Functionality & Modules
- **Log Ingestion Pipeline (`/api/ingest/*`, `/dashboard/import-history`)**:
  - Parse CSV (`papaparse`) and Excel (`xlsx`) shift logs.
  - Preview records before commit (`/api/ingest/preview`), re-import batches (`/api/ingest/reimport`), download original files (`/api/ingest/download`), or roll back imports (`/api/ingest/delete`).
- **Production & Costing Dashboards (`/dashboard/*`)**:
  - **Costing (`/dashboard/costing`)**: Per-slab/per-cut unit economics, wire wear, and material yield analysis.
  - **Downtime (`/dashboard/downtime`)**: Breakdown of planned vs. unplanned machine stoppages via `DowntimeChart`.
  - **Energy (`/dashboard/energy`)**: Power consumption efficiency per machine and shift.
  - **Inventory (`/dashboard/inventory`)**: Raw block and finished slab stock tracking.
  - **Data Quality (`/dashboard/data-quality`)**: Surfaces missing fields, outliers, and validation warnings.
  - **Audit Log (`/dashboard/audit-log`)**: Immutable trail of manual saves (`/api/operations/save`) and batch imports.
- **Health & Monitoring (`/api/health`)**: Endpoint for uptime and database connectivity checks.

---

## 4. Project Structure
```text
├── app/
│   ├── api/
│   │   ├── export/         # Export analytical datasets
│   │   ├── health/         # Service health check
│   │   ├── ingest/         # Upload, preview, reimport, download, delete
│   │   └── operations/save/# Persist operational adjustments
│   ├── dashboard/          # costing, downtime, energy, inventory, data-quality, import-history, audit-log
│   └── login/              # Authenticated operator/manager login
├── lib/                    # Supabase clients, parsers, validation schemas
├── scripts/                # test-sql-views.ts, seed-real-logs.ts
├── samples/                # Sample CSV/XLSX production logs
├── supabase/               # Postgres migrations & SQL views
├── tests/                  # Vitest unit/integration tests
├── e2e/                    # Playwright E2E specs
└── docs/                   # Technical & operational docs (see PRODUCTION.md)
```

---

## 5. Getting Started

### Prerequisites
- Node.js 20+ and npm
- Supabase project

### Setup & Environment Variables
```bash
git clone https://github.com/islamsamyy/wirecut-.git
cd wirecut-
npm install
cp .env.example .env.local
```

```env
NEXT_PUBLIC_SUPABASE_URL=https://your-project-ref.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=sb_publishable_your_key_here
SUPABASE_SERVICE_ROLE_KEY=sb_secret_your_key_here
```

### Scripts
| Command | Description |
| :--- | :--- |
| `npm run dev` | Start Next.js development server |
| `npm run build` | Production build (`next build --webpack`) |
| `npm run typecheck` | TypeScript strict check (`tsc --noEmit`) |
| `npm run lint` | Run ESLint |
| `npm test` | Run Vitest suite |
| `npm run test:sql` | Verify SQL views (`tsx scripts/test-sql-views.ts`) |
| `npm run test:e2e` | Run Playwright E2E tests |
| `npm run seed:logs` | Seed realistic production log data |

---

## 6. Business Value & Growth Opportunities
- **Immediate Cost Reduction**: Pinpointing high-downtime saws and energy spikes typically saves stone processing plants 10–20% in wasted electricity, diamond wire wear, and idle labor.
- **Commercialization as Vertical SaaS**: Package `wirecut-` as a multi-tenant Manufacturing Execution & Costing SaaS for quarries and marble factories across MENA and Europe (subscription per active saw/plant).
- **IoT / PLC Telemetry Upgrade**: Replace manual CSV/XLSX uploads with automated MQTT/OPC-UA edge connectors streaming live amperage, cutting speed, and spindle status directly into `/api/ingest`.
- **Predictive Maintenance Alerts**: Use historical downtime and energy anomalies to trigger automated maintenance tickets before wire breakage or motor failure occurs.
