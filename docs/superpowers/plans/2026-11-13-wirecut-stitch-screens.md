# WireCut OS Stitch Screens Conversion Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Ingest all 6 Stitch project screens and assets for WireCut OS Marble ERP (`12223356030547633808`), store the raw HTML/images, and convert them into modular, type-safe Next.js App Router TSX pages with a unified dark industrial dashboard shell.

**Architecture:** Shared layout shell (`app/dashboard/layout.tsx`) containing the industrial sidebar navigation, status pills, and top header bar. Six modular App Router route pages mapping 1:1 to the Stitch screens (`/dashboard`, `/dashboard/operations`, `/dashboard/upload`, `/dashboard/wires`, `/dashboard/machine-health`, `/dashboard/energy`), backed by shared TypeScript interfaces and UI components.

**Tech Stack:** Next.js 16 (App Router, TypeScript strict) · Tailwind CSS · React 19 · Material Symbols Outlined · Recharts / SVG charts · JetBrains Mono & Inter typography

**Spec:** `maadi/AGENTS22.md`

## Global Constraints

- Industrial dark UI theme tokens: surface `#10131d`, surface-container `#1c1f29`, surface-container-low `#181b25`, primary `#acedff`, secondary `#4cd7f6`, tertiary `#6ffbbe` / `#4edea3`, error `#ffb4ab`.
- Monospace numbers, IDs, and tabular figures rendered with `font-mono` / `JetBrains Mono` and right-aligned where appropriate.
- Units and KPI labels must match `AGENTS22.md` glossary and formulas ($m^2$, $m/m^2$, $mm/min$, $kW$, $kWh/m^2$).
- TypeScript strict mode: no untyped `any`. Clean Next.js navigation with `<Link>` replacing raw anchors.
- All code resides within the `maadi` Next.js application directory.

## Review Focus

1. **Font & Icon Loading**: Google Fonts and Material Symbols Outlined must load without breaking offline/sandboxed Next.js builds.
2. **Path & Route Continuity**: Sidebar navigation links must cleanly route between all 6 dashboard modules without full page reloads or broken anchors.
3. **Responsive Grid Layouts**: High-density telemetry cards, sparklines, and tables must maintain layout integrity across desktop viewport sizes (1280px to 2560px).
4. **Unit and Suffix Formatting**: Units ($mm$, $m/s$, $m/m^2$, $kg$) must follow clean separation from raw values for numerical formatting.
5. **Interactive UI State**: Tab switchers (e.g. Valid vs Flagged outliers in upload, chart interval toggles) must update client-side state without runtime errors.

---

### Task 1: Stitch Screens & Assets Ingestion

**Files:**
- Create: `stitch-assets/screens.json`
- Create: `stitch-assets/raw-html/f0721e_upload_ingestor.html`
- Create: `stitch-assets/raw-html/c285f8_operations_tracking.html`
- Create: `stitch-assets/raw-html/ffdbc3_production_dashboard.html`
- Create: `stitch-assets/raw-html/aec468_wire_management.html`
- Create: `stitch-assets/raw-html/456fff_machine_health.html`
- Create: `stitch-assets/raw-html/37e0cb_energy_analytics.html`
- Create: `public/stitch/screenshots/` (all 6 screen PNGs)

**Interfaces:**
- Consumes: Stitch Project `12223356030547633808` screen IDs via Stitch MCP tools
- Produces: Complete raw HTML files and screenshots on disk for developer reference and design verification

- [ ] **Step 1: Download raw HTML and screenshot metadata for all 6 screens via Stitch MCP**
- [ ] **Step 2: Save the HTML files into `stitch-assets/raw-html/`**
- [ ] **Step 3: Download screenshot images into `public/stitch/screenshots/`**
- [ ] **Step 4: Verify all 6 HTML and image files exist and are non-empty**
- [ ] **Step 5: Commit ingested assets**

---

### Task 2: Design System Setup & Shared Dashboard Layout Shell

**Files:**
- Create: `app/dashboard/layout.tsx`
- Create: `app/dashboard/components/Sidebar.tsx`
- Create: `app/dashboard/components/Header.tsx`
- Modify: `app/globals.css` (custom design tokens and font utilities)
- Modify: `app/layout.tsx` (Material Symbols link and font variables)

**Interfaces:**
- Consumes: Route pathname from `next/navigation`
- Produces: Persistent dashboard shell containing the WireCut OS sidebar, top bar, MQTT status pill, and breadcrumbs

- [ ] **Step 1: Configure Tailwind CSS color tokens and Material Symbols in `app/globals.css` & `app/layout.tsx`**
- [ ] **Step 2: Create `app/dashboard/components/Sidebar.tsx` with sections: Production, Analytics, Data, ERP, and Admin**
- [ ] **Step 3: Create `app/dashboard/components/Header.tsx` with global search, date range filter, saw filter, upload CTA, and user profile**
- [ ] **Step 4: Create `app/dashboard/layout.tsx` wrapping all sub-routes with `Sidebar` and `Header`**
- [ ] **Step 5: Verify build compiles and navigation renders with `npm run build -- --webpack`**
- [ ] **Step 6: Commit shared layout shell**

---

### Task 3: Screen 3 — Operations & Multi-Wire Production Dashboard

**Files:**
- Create: `app/dashboard/page.tsx`
- Create: `app/dashboard/components/ProductionKPIGrid.tsx`
- Create: `app/dashboard/components/ActiveSawCards.tsx`
- Create: `app/dashboard/components/DowntimeChart.tsx`
- Modify: `app/page.tsx` (redirect or link to `/dashboard`)

**Interfaces:**
- Consumes: Screen `ffdbc38d3a544bc6972fcccd0f8d2100` HTML structure
- Produces: Main dashboard page with 12 KPI cards, active multi-wire saw statuses, production rates ($m^2/h$), and downtime charts

- [ ] **Step 1: Create `ProductionKPIGrid.tsx` with 12 KPI cards matching the Stitch design**
- [ ] **Step 2: Create `ActiveSawCards.tsx` displaying saw status, block type, feed rate, and cutting completion**
- [ ] **Step 3: Create `DowntimeChart.tsx` and rate analytics breakdown**
- [ ] **Step 4: Assemble `app/dashboard/page.tsx` and set root `app/page.tsx` redirect**
- [ ] **Step 5: Verify TypeScript compilation and visual structure**
- [ ] **Step 6: Commit main dashboard conversion**

---

### Task 4: Screen 1 — Upload Log & CSV ETL Ingestor

**Files:**
- Create: `app/dashboard/upload/page.tsx`
- Create: `app/dashboard/upload/components/DropzoneArea.tsx`
- Create: `app/dashboard/upload/components/SchemaMappingTable.tsx`
- Create: `app/dashboard/upload/components/StagedTelemetryTable.tsx`

**Interfaces:**
- Consumes: Screen `f0721e168bdb4e18ac359e0fc80ac3ef` HTML structure
- Produces: Upload & ETL staging interface with dropzone, hardware presets, schema mapping, and interactive outlier filters

- [ ] **Step 1: Create `DropzoneArea.tsx` with drag-and-drop zone and hardware presets (DF2000, Gaspari Menotti, Breton, MQTT)**
- [ ] **Step 2: Create `SchemaMappingTable.tsx` with 14-column connector mapping and data type casting preview**
- [ ] **Step 3: Create `StagedTelemetryTable.tsx` with interactive tab toggling (Valid Records vs Flagged Outliers)**
- [ ] **Step 4: Assemble `app/dashboard/upload/page.tsx` with velocity drift sparkline and job metadata strip**
- [ ] **Step 5: Verify typecheck passes and interactive tab state functions smoothly**
- [ ] **Step 6: Commit upload & ETL screen conversion**

---

### Task 5: Screen 2 — Operations & Cut Tracking

**Files:**
- Create: `app/dashboard/operations/page.tsx`
- Create: `app/dashboard/operations/components/OperationsTable.tsx`
- Create: `app/dashboard/operations/components/CuttingTelemetryBar.tsx`

**Interfaces:**
- Consumes: Screen `c285f87d7aff46aabd93547175640b28` HTML structure
- Produces: Cut tracking dashboard with real-time saw operations, active block cutting parameters, and operation history

- [ ] **Step 1: Create `CuttingTelemetryBar.tsx` showing active downfeed velocity, blade travel, and wire tensions**
- [ ] **Step 2: Create `OperationsTable.tsx` with operation ID, block number, stone type, dimensions, slabs, and status**
- [ ] **Step 3: Assemble `app/dashboard/operations/page.tsx` with filter controls and summary metric cards**
- [ ] **Step 4: Verify typecheck and responsive table display**
- [ ] **Step 5: Commit operations tracking conversion**

---

### Task 6: Screen 4 — Wire Management & Diamond Wear

**Files:**
- Create: `app/dashboard/wires/page.tsx`
- Create: `app/dashboard/wires/components/WireInventoryTable.tsx`
- Create: `app/dashboard/wires/components/DiamondWearChart.tsx`

**Interfaces:**
- Consumes: Screen `aec4682b481140f38b9e5086c8714335` HTML structure
- Produces: Wire management dashboard tracking serial numbers (`BL60LF...`), spools A1/A2, wear rate ($m/m^2$), and yield ($m^2$)

- [ ] **Step 1: Create `WireInventoryTable.tsx` with wire serials, state (First/Second use), direction, and spool lengths**
- [ ] **Step 2: Create `DiamondWearChart.tsx` displaying wire life curves, diamond bead degradation, and replacement forecasts**
- [ ] **Step 3: Assemble `app/dashboard/wires/page.tsx` with summary wear cards**
- [ ] **Step 4: Verify typecheck and table rendering**
- [ ] **Step 5: Commit wire management conversion**

---

### Task 7: Screen 5 — Machine Health & Predictive Maintenance

**Files:**
- Create: `app/dashboard/machine-health/page.tsx`
- Create: `app/dashboard/machine-health/components/MotorTelemetryGrid.tsx`
- Create: `app/dashboard/machine-health/components/BearingVibrationGauge.tsx`

**Interfaces:**
- Consumes: Screen `456fffa65a1a44dd9ec964328580c824` HTML structure
- Produces: Machine health page with Main1–4 motor temperatures/torque, bearing vibration diagnostics, and dancer tension telemetry

- [ ] **Step 1: Create `MotorTelemetryGrid.tsx` for Main1–4 motors and A1/A2 winder drive temperatures and torque loads**
- [ ] **Step 2: Create `BearingVibrationGauge.tsx` and predictive anomaly alert cards**
- [ ] **Step 3: Assemble `app/dashboard/machine-health/page.tsx` with hydraulic circuit and dancer telemetry**
- [ ] **Step 4: Verify typecheck and card layout**
- [ ] **Step 5: Commit machine health conversion**

---

### Task 8: Screen 6 — Energy & Power Analytics

**Files:**
- Create: `app/dashboard/energy/page.tsx`
- Create: `app/dashboard/energy/components/EnergyConsumptionChart.tsx`
- Create: `app/dashboard/energy/components/PowerIntensityMetrics.tsx`

**Interfaces:**
- Consumes: Screen `37e0cb72351945999556696b5f600f60` HTML structure
- Produces: Energy analytics dashboard tracking real-time $kW$ load, $kWh/m^2$ energy intensity, peak demand, and cost per cut

- [ ] **Step 1: Create `PowerIntensityMetrics.tsx` for energy per square metre, power factor, and total kWh**
- [ ] **Step 2: Create `EnergyConsumptionChart.tsx` with daily/shift power consumption profiles and stone hardness correlations**
- [ ] **Step 3: Assemble `app/dashboard/energy/page.tsx` with tariff breakdown and energy alert cards**
- [ ] **Step 4: Verify typecheck and chart rendering**
- [ ] **Step 5: Commit energy analytics conversion**

---

### Task 9: Full Integration Verification & Polish

**Files:**
- Modify: `app/page.tsx`
- Verify: All 6 routes (`/dashboard`, `/dashboard/operations`, `/dashboard/upload`, `/dashboard/wires`, `/dashboard/machine-health`, `/dashboard/energy`)

- [ ] **Step 1: Run TypeScript compiler `npx tsc --noEmit` across all new files**
- [ ] **Step 2: Run Next.js production build `npx next build --webpack` to ensure zero compilation or bundling errors**
- [ ] **Step 3: Verify all routes load with correct titles and components**
- [ ] **Step 4: Final commit and summary documentation**

