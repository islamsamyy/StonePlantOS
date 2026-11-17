# Wirecut — Industrial Operations & Costing Analytics Platform

An enterprise-grade Next.js and Supabase operations intelligence platform for tracking wire-cut / stone-processing production logs, machine downtime, energy consumption, inventory, costing, and data quality.

## Executive Summary & Purpose
`wirecut-` (package `maadi`) transforms raw CSV/Excel production logs into actionable operational KPIs. It provides plant managers and engineers with an ingestion pipeline, automated data-quality validation, SQL-backed analytical views, and interactive dashboards for costing, downtime, energy, and inventory.

## Core Functionality & Features
- **Data Ingestion Pipeline (`/api/ingest`)**:
  - Upload, preview (`/api/ingest/preview`), re-import (`/api/ingest/reimport`), download (`/api/ingest/download`), and delete (`/api/ingest/delete`) CSV/XLSX production logs using `papaparse` and `xlsx`, validated with `zod`.
- **Operations Dashboards (`/dashboard`)**:
  - **Costing (`/dashboard/costing`)**: Unit cost, material yield, and operational expense tracking.
  - **Downtime (`/dashboard/downtime`)**: Machine stoppage analysis and root-cause breakdowns.
  - **Energy (`/dashboard/energy`)**: Power consumption metrics per shift/machine.
  - **Inventory (`/dashboard/inventory`)**: Stock levels and material movement.
  - **Data Quality (`/dashboard/data-quality`)**: Validation anomalies and ingestion health.
  - **Import History & Audit Log (`/dashboard/import-history`, `/dashboard/audit-log`)**: Full traceability of data imports and operational edits.
- **Data Export (`/api/export`) & Health (`/api/health`)**: Exportable reports and service health checks.

## Architecture & Tech Stack
- **Framework**: Next.js 16 (`16.4.6`) App Router & React 19 (`19.3.0`)
- **Language**: TypeScript 5
- **Database & Auth**: Supabase (`@supabase/supabase-js`, `@supabase/ssr`)
- **Data & Visualization**: `recharts`, `papaparse`, `xlsx`, `zod`, `lucide-react`
- **Styling**: Tailwind CSS 4
- **Testing**: Vitest (unit/integration), `tsx` (SQL view tests), Playwright (E2E)

```mermaid
flowchart LR
    CSV[CSV / XLSX Logs] --> Ingest[/api/ingest]
    Ingest --> Zod[Zod Validation]
    Zod --> Supabase[(Supabase Postgres & SQL Views)]
    Supabase --> Dashboard[Recharts Dashboards]
    Supabase --> Export[/api/export]
```

## Project Structure
```text
├── app/
│   ├── api/
│   │   ├── export/       # Report export endpoints
│   │   ├── health/       # Health check endpoint
│   │   ├── ingest/       # File upload, preview, reimport, download, delete
│   │   └── operations/   # Operational save endpoints
│   ├── dashboard/        # Costing, downtime, energy, inventory, audit-log, data-quality
│   └── login/            # Authentication
├── lib/                  # Supabase clients, parsers, validators
├── scripts/              # SQL view tests & log seeding (seed-real-logs.ts)
├── supabase/             # Database schema & SQL views
├── tests/                # Vitest unit/integration tests
├── e2e/                  # Playwright end-to-end tests
└── middleware.ts         # Auth & route protection
```

## Getting Started

### Prerequisites
- Node.js 20+
- npm
- Supabase project

### Installation
```bash
git clone https://github.com/islamsamyy/wirecut-.git
cd wirecut-
npm install
cp .env.example .env.local
```

### Available Scripts
| Command | Description |
| :--- | :--- |
| `npm run dev` | Start development server |
| `npm run build` | Production build (`next build --webpack`) |
| `npm run start` | Start production server |
| `npm run typecheck` | Run TypeScript type checking (`tsc --noEmit`) |
| `npm run lint` | Run ESLint |
| `npm test` | Run Vitest suite |
| `npm run test:sql` | Run SQL view verification (`tsx scripts/test-sql-views.ts`) |
| `npm run test:e2e` | Run Playwright E2E tests |
| `npm run seed:logs` | Seed sample production logs |
