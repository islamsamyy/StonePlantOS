# Full Arabic Translation, RTL Support & Header Language Switcher — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add complete industrial Arabic (`ar`) translation, RTL layout mirroring, and an instant per-user `EN / عربي` Header & Login language switcher across all 23 dashboard modules, shared chrome, alerts, and print views in WireCut OS.

**Architecture:** A zero-dependency, cookie-backed typed i18n layer (`lib/i18n/`) resolves locale with precedence `wirecut_locale cookie > settings.localization_config.locale > "en"` on SSR (`app/layout.tsx` and Server Components) and client (`LocaleProvider`), switching both Client Components (immediately) and Server Components (`router.refresh()`) without changing URL paths. Modular TypeScript dictionaries split by domain enforce 100% EN↔AR key and `{var}` placeholder parity at compile time and via Vitest, while Tailwind v4 logical classes (`start-*`, `ps-*`, `border-e`, `rtl:translate-x-full`) and RTL typography rules in `app/globals.css` ensure clean RTL mirroring.

**Tech Stack:** Next.js 16.4.6 (App Router, async `cookies()`, `next build --webpack`), React 19.3.0, TypeScript 5, Tailwind CSS v4, Recharts 3, Supabase SSR, Vitest 4.

**Spec:** `docs/superpowers/specs/2026-11-28-arabic-i18n-header-switcher-design.md`

## Global Constraints

- Zero new npm dependencies — implement entirely under `lib/i18n/` and `app/components/`.
- Terminology policy (Option A): translate all labels, headings, menus, buttons, statuses, and descriptions into clear industrial Arabic while preserving Western digits (`0-9`), machine/wire/order/block codes (`MWS-01`, `ORD-`, `WO-`), and standard engineering units/acronyms (`m²`, `kWh`, `mm/min`, `m/s`, `OEE`, `SPC`, `MTBF`, `MTTR`, `Cp/Cpk`, `CSV`, `ETL`).
- Locale precedence: `wirecut_locale` cookie (`"en" | "ar"`) > `settings.localization_config.locale` > `"en"`.
- `LocaleProvider` is the single client owner of `document.documentElement.lang` and `document.documentElement.dir`; `PlatformConfigProvider` must never overwrite them.
- Keep `"WireCut OS"` visible in the Login `<h1>` so `e2e/smoke.spec.ts` passes in both languages.
- Enforce `letter-spacing: 0` across Arabic text under `html[dir="rtl"]` so Arabic cursive ligatures never break.
- Wrap Recharts `<ResponsiveContainer>` charts in `dir="ltr"` containers while translating chart titles, legends, axes, and tooltips.
- Preserve `HARD RULE 1`: `null` / `undefined` / `NaN` metrics always render `"—"`.
- All verification commands (`npm run typecheck`, `npm run lint`, `npm test`, `npm run build` in `D:\maddi marbl\maadi`) must pass.

## Review Focus

- Invalid or tampered `wirecut_locale` cookie values (e.g., `"fr"`, `""`, `undefined`) must safely fall back to plant default or `"en"`, never emit an invalid `lang`/`dir` attribute or throw.
- When no `wirecut_locale` cookie exists and the admin sets `localization_config.locale = "ar"`, both Server Components and Client Components must resolve `"ar"` / `dir="rtl"`, and clicking the Header switcher must write `wirecut_locale=en` and override it immediately without reverting on re-render.
- Missing or mismatched `{placeholder}` tokens between `EN` and `AR` dictionaries must fail `tests/i18n.test.ts` automatically.
- `buildSmartAlerts` called without a `locale` argument (existing callers and `tests/alert-center.test.ts`) must keep default English output intact, while passing `locale: "ar"` must emit Arabic alert titles and details preserving codes (`MWS-01`, `ORD-...`).
- RTL mobile and desktop sidebar slide-out transitions must slide off to the right (`rtl:translate-x-full`) and never overlap `#main-content` (`lg:ps-[252px]`).

---

### Task 1: Core i18n Engine, Cookie Resolver & Parity Test Suite

**Files:**
- Create: `lib/i18n/types.ts`
- Create: `lib/i18n/server.ts`
- Create: `lib/i18n/dictionaries/common.ts`
- Create: `lib/i18n/dictionaries/nav.ts`
- Create: `lib/i18n/dictionaries/login.ts`
- Create: `lib/i18n/dictionaries/alerts.ts`
- Create: `lib/i18n/index.ts`
- Test: `tests/i18n.test.ts`

**Interfaces:**
- Produces (`lib/i18n/types.ts`):
  - `export type Locale = "en" | "ar"`
  - `export const LOCALE_COOKIE = "wirecut_locale"`
  - `export function isLocale(value: unknown): value is Locale`
  - `export function resolveLocale(cookieValue: unknown, plantDefault?: unknown): Locale`
  - `export function getDir(locale: Locale): "ltr" | "rtl"`
- Produces (`lib/i18n/server.ts`):
  - `export async function getServerLocale(fallback?: Locale): Promise<Locale>`
  - `export async function getDashboardLocale(): Promise<Locale>`
- Produces (`lib/i18n/index.ts`):
  - `export type TranslationKey = keyof typeof EN_DICTIONARY`
  - `export type Translator = (key: TranslationKey, vars?: Record<string, string | number>) => string`
  - `export const DICTIONARIES: Record<Locale, Record<TranslationKey, string>>`
  - `export function createTranslator(locale: Locale): Translator`
  - `export function translateRole(role: string, locale: Locale): string`
  - `export function translateStatus(status: string, locale: Locale): string`
  - `export function translateDowntimeCategory(category: string, locale: Locale): string`
  - `export function translateInventoryCategory(category: string, locale: Locale): string`
  - `export function translateCondition(condition: string, locale: Locale): string`
  - `export function translateDayOfWeek(dow: number, locale: Locale): string`

- [ ] **Step 1: Write the failing unit tests in `tests/i18n.test.ts`**

Write tests verifying:
1. `isLocale` and `resolveLocale` precedence (`cookie > plantDefault > "en"`, rejecting invalid strings like `"fr"` or `""`).
2. `getDir("en") === "ltr"` and `getDir("ar") === "rtl"`.
3. `createTranslator` interpolates `{var}` tokens accurately in both `"en"` and `"ar"`.
4. 100% key parity between `DICTIONARIES.en` and `DICTIONARIES.ar`, zero empty values in either dictionary, and identical `{placeholder}` variable sets for every key.
5. `translateRole`, `translateStatus`, `translateDowntimeCategory`, `translateInventoryCategory`, `translateCondition`, and `translateDayOfWeek` return Arabic labels in `"ar"`, preserve unknown strings gracefully, and return English labels in `"en"`.

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run tests/i18n.test.ts` (cwd: `D:\maddi marbl\maadi`)
Expected: FAIL because `lib/i18n` files do not exist yet.

- [ ] **Step 3: Implement `lib/i18n/types.ts`, `lib/i18n/server.ts`, initial dictionaries (`common.ts`, `nav.ts`, `login.ts`, `alerts.ts`), and `lib/i18n/index.ts`**

- `types.ts`: Implement `Locale`, `LOCALE_COOKIE = "wirecut_locale"`, `isLocale`, `resolveLocale`, `getDir`.
- `server.ts`: Read `await cookies()` from `next/headers`; `getServerLocale(fallback)` calls `resolveLocale(cookieStore.get(LOCALE_COOKIE)?.value, fallback)`; `getDashboardLocale()` checks cookie first and only falls back to `(await getPlatformConfig()).localization_config.locale`.
- `dictionaries/common.ts`, `nav.ts`, `login.ts`, `alerts.ts`: Export `*_EN` (`as const`) and `*_AR` (`satisfies Record<keyof typeof *_EN, string>`) with complete industrial Arabic translations.
- `index.ts`: Merge dictionaries into `DICTIONARIES`, export `createTranslator` and the six domain display helpers (`translateRole`, `translateStatus`, `translateDowntimeCategory`, `translateInventoryCategory`, `translateCondition`, `translateDayOfWeek`).

- [ ] **Step 4: Run tests and typecheck to verify Task 1 passes**

Run: `npx vitest run tests/i18n.test.ts && npm run typecheck`
Expected: PASS (all assertions green, zero TS errors).

- [ ] **Step 5: Commit**

```bash
git add lib/i18n tests/i18n.test.ts
git commit -m "feat(i18n): add typed cookie i18n engine, core dictionaries, and parity tests"
```

---

### Task 2: `LocaleProvider`, `LanguageSwitcher`, RTL CSS & Root / Auth / Shell / Alerts Integration

**Files:**
- Create: `app/components/LocaleProvider.tsx`
- Create: `app/components/LanguageSwitcher.tsx`
- Modify: `app/globals.css`
- Modify: `app/layout.tsx`
- Modify: `app/components/PlatformConfigProvider.tsx`
- Modify: `app/components/ThemeToggle.tsx`
- Modify: `app/components/ReadabilityToggle.tsx`
- Modify: `app/components/PrintToolbar.tsx`
- Modify: `app/components/MaadiLogo.tsx`
- Modify: `app/login/LoginForm.tsx`
- Modify: `app/not-found.tsx`
- Modify: `app/dashboard/error.tsx`
- Modify: `app/dashboard/loading.tsx`
- Modify: `app/dashboard/layout.tsx`
- Modify: `app/dashboard/components/DashboardShell.tsx`
- Modify: `app/dashboard/components/Header.tsx`
- Modify: `app/dashboard/components/Sidebar.tsx`
- Modify: `app/dashboard/components/CommandPalette.tsx`
- Modify: `app/dashboard/components/AlertCenterDrawer.tsx`
- Modify: `app/dashboard/components/PageHeroBanner.tsx`
- Modify: `lib/alert-center.ts`
- Modify: `lib/alert-center-server.ts`
- Test: `tests/alert-center.test.ts`

**Interfaces:**
- Consumes: `lib/i18n/types.ts`, `lib/i18n/server.ts`, `lib/i18n/index.ts`.
- Produces (`app/components/LocaleProvider.tsx`):
  - `export function LocaleProvider({ initialLocale, children }: { initialLocale: Locale; children: ReactNode })`
  - `export function DashboardLocaleSync({ locale }: { locale: Locale })`
  - `export function useLocale(): { locale: Locale; dir: "ltr" | "rtl"; isRtl: boolean; isPending: boolean; setLocale: (next: Locale) => void; toggleLocale: () => void; t: Translator }`
- Produces (`app/components/LanguageSwitcher.tsx`):
  - `export default function LanguageSwitcher({ variant = "header", className = "" }: { variant?: "header" | "pill"; className?: string })`

- [ ] **Step 1: Add Arabic localization test to `tests/alert-center.test.ts`**

Add a test case calling `buildSmartAlerts({ ..., locale: "ar" })` asserting that PM overdue, wire end-of-life, stockout, and overdue order titles/details render in Arabic while preserving machine/wire/order codes (`MWS-01`, `ORD-...`), and verifying default calls without `locale` still emit English.

- [ ] **Step 2: Run alert-center test to verify the new test fails**

Run: `npx vitest run tests/alert-center.test.ts`
Expected: FAIL because `SmartAlertInputs` does not yet accept `locale`.

- [ ] **Step 3: Implement `LocaleProvider.tsx`, `LanguageSwitcher.tsx`, and RTL CSS in `app/globals.css`**

- `LocaleProvider.tsx`: Store `locale` state initialized from `initialLocale`; `setLocale(next)` writes `document.cookie = "${LOCALE_COOKIE}=${next}; path=/; max-age=31536000; samesite=lax"`, sets `document.documentElement.lang = next` and `document.documentElement.dir = getDir(next)`, updates React state, and calls `startTransition(() => router.refresh())`. Bind `Alt+L` to `toggleLocale()`. Export `DashboardLocaleSync` which syncs plant default locale only when no `wirecut_locale` cookie is set in `document.cookie`.
- `LanguageSwitcher.tsx`: Compact `header` variant (`h-9 px-2.5 rounded-lg` with `translate` icon + `عربي` / `EN`) and `pill` variant (`العربية` / `English`).
- `app/globals.css`: Under `html[dir="rtl"]`, set `"Cairo", "Inter", sans-serif` on `html, body, h1, h2, h3, h4, input, select, textarea` and `letter-spacing: 0 !important` (except `.font-mono, [dir="ltr"]`), and fix `@media print #main-content { padding-inline-start: 0 !important; }`.

- [ ] **Step 4: Wire Root Layout, Auth, Shell, Header Switcher, Sidebar, Command Palette, Alert Center, and Shared Components**

- `app/layout.tsx`: Make async, read `const initialLocale = await getServerLocale()`, set `<html lang={initialLocale} dir={getDir(initialLocale)} ...>`, wrap children in `<LocaleProvider initialLocale={initialLocale}>`.
- `app/components/PlatformConfigProvider.tsx`: Remove `root.lang` / `root.dir` assignments so `LocaleProvider` is the sole owner.
- `app/dashboard/layout.tsx`: Resolve `const locale = await getDashboardLocale()`, pass `locale` to `getSmartAlertFeed(supabase, locale)`, render `<DashboardLocaleSync locale={locale} />`, localize `generateMetadata()` fallback titles.
- `lib/alert-center.ts` & `lib/alert-center-server.ts`: Accept optional `locale?: Locale` (default `"en"`), localize alert titles/details using `lib/i18n/dictionaries/alerts.ts`.
- Translate and RTL-mirror: `Header.tsx` (add `<LanguageSwitcher variant="header" />`, logical `lg:start-[252px]`, `start-2.5`, `ps-8 pe-16`, `end-10`, `end-2`, `-end-1`, `text-end`), `Sidebar.tsx` (`start-0`, `border-e`, `rtl:translate-x-full`, `start-0 rounded-e-full`, `rtl:rotate-180`), `DashboardShell.tsx` (`lg:ps-[252px]`, `focus:start-3`), `CommandPalette.tsx` (bilingual EN+AR search keywords, translated labels/sections), `AlertCenterDrawer.tsx` (`border-s`, `rtl:rotate-180`, translated UI), `PageHeroBanner.tsx` (`end-6`), `ThemeToggle.tsx`, `ReadabilityToggle.tsx`, `PrintToolbar.tsx` (`rtl:rotate-180`), `MaadiLogo.tsx` (`pe-1`), `LoginForm.tsx` (add `<LanguageSwitcher variant="pill" />` at `end-4`, keep `"WireCut OS"` in `<h1>`), `app/not-found.tsx` (async Server Component using `getServerLocale()`), `app/dashboard/error.tsx`, `app/dashboard/loading.tsx`.

- [ ] **Step 5: Run tests and typecheck to verify Task 2 passes**

Run: `npx vitest run tests/i18n.test.ts tests/alert-center.test.ts && npm run typecheck`
Expected: PASS.

- [ ] **Step 6: Commit**

```bash
git add app/globals.css app/layout.tsx app/not-found.tsx app/components app/login/LoginForm.tsx app/dashboard/layout.tsx app/dashboard/error.tsx app/dashboard/loading.tsx app/dashboard/components lib/alert-center.ts lib/alert-center-server.ts lib/i18n tests/alert-center.test.ts
git commit -m "feat(i18n): wire LocaleProvider, header/login language switcher, RTL shell, and localized alerts"
```

---

### Task 3: Main Production Dashboard & All 8 Dashboard Subcomponents

**Files:**
- Create: `lib/i18n/dictionaries/dashboard.ts`
- Modify: `lib/i18n/index.ts`
- Modify: `app/dashboard/page.tsx`
- Modify: `app/dashboard/components/ProductionKPIGrid.tsx`
- Modify: `app/dashboard/components/AdvancedKPIPanel.tsx`
- Modify: `app/dashboard/components/ActiveSawCards.tsx`
- Modify: `app/dashboard/components/DowntimeChart.tsx`
- Modify: `app/dashboard/components/DashboardAnalyticsSuite.tsx`
- Modify: `app/dashboard/components/AnalyticsCharts.tsx`
- Modify: `app/dashboard/components/CuttingDirectionChart.tsx`
- Modify: `app/dashboard/components/OperationsTable.tsx`

**Interfaces:**
- Consumes: `getDashboardLocale()`, `createTranslator()` (server) and `useLocale()` (client) from Tasks 1–2.
- Produces: `DASHBOARD_EN` / `DASHBOARD_AR` merged into `lib/i18n/index.ts`.

- [ ] **Step 1: Add `lib/i18n/dictionaries/dashboard.ts` and register it in `lib/i18n/index.ts`**

Define all keys for the main dashboard banner, 12 KPI cards, Advanced KPI panel, Active Saw cards, Downtime chart, Executive Costing & Factory Intelligence Suite, Analytics charts, Cutting Direction chart, and Operations table in both `DASHBOARD_EN` and `DASHBOARD_AR`.

- [ ] **Step 2: Translate `app/dashboard/page.tsx` and all 8 dashboard components + RTL-safe chart wrappers**

- Use `getDashboardLocale()` + `createTranslator()` in `app/dashboard/page.tsx`.
- Use `useLocale()` in all 8 client components (`ProductionKPIGrid`, `AdvancedKPIPanel`, `ActiveSawCards`, `DowntimeChart`, `DashboardAnalyticsSuite`, `AnalyticsCharts`, `CuttingDirectionChart`, `OperationsTable`).
- Wrap every Recharts `<ResponsiveContainer>` block in `<div dir="ltr">` while translating titles, subtitles, axis/series labels, and tooltips.
- Replace physical alignment/padding classes (`text-left` → `text-start`, `text-right` → `text-end`, `pl-*`/`pr-*` on icons → `ps-*`/`pe-*`) where needed for clean RTL reading.

- [ ] **Step 3: Run i18n parity tests and typecheck**

Run: `npx vitest run tests/i18n.test.ts && npm run typecheck`
Expected: PASS.

- [ ] **Step 4: Commit**

```bash
git add lib/i18n app/dashboard/page.tsx app/dashboard/components
git commit -m "feat(i18n): translate main production dashboard and all analytics/table subcomponents"
```

---

### Task 4: Production Section Modules (7 Routes + Forms + Print Sheet)

**Files:**
- Create: `lib/i18n/dictionaries/production.ts`
- Modify: `lib/i18n/index.ts`
- Modify: `app/dashboard/operations/page.tsx`
- Modify: `app/dashboard/operations/NewOperationDrawer.tsx`
- Modify: `app/dashboard/operations/OperationDataForm.tsx`
- Modify: `app/dashboard/operations/[id]/page.tsx`
- Modify: `app/dashboard/operations/[id]/TelemetryZoomChart.tsx`
- Modify: `app/dashboard/operations/[id]/print/page.tsx`
- Modify: `app/dashboard/live-jobs/page.tsx`
- Modify: `app/dashboard/live-jobs/LiveJobsRealtimeBar.tsx`
- Modify: `app/dashboard/wires/page.tsx`
- Modify: `app/dashboard/wires/WireManagerPanel.tsx`
- Modify: `app/dashboard/stones/page.tsx`
- Modify: `app/dashboard/operators/page.tsx`
- Modify: `app/dashboard/operator-log/page.tsx`
- Modify: `app/dashboard/operator-log/OperatorLogWorkspace.tsx`
- Modify: `app/dashboard/operator-log/OperatorShiftForm.tsx`

**Interfaces:**
- Consumes: `getDashboardLocale()`, `createTranslator()`, `translateStatus()`, `translateDowntimeCategory()`, `translateCondition()`, and `useLocale()`.
- Produces: `PRODUCTION_EN` / `PRODUCTION_AR` merged into `lib/i18n/index.ts`.

- [ ] **Step 1: Add `lib/i18n/dictionaries/production.ts` and register it in `lib/i18n/index.ts`**

Cover Operations list, New Operation drawer, full Operation Data Entry form (including stone blocks, steps, telemetry preview banner, stops, wire/groove/power fields), Operation Detail page, Telemetry Zoom Chart, Operation Print Sheet, Live Jobs + Realtime bar, Wires + Wire Manager panel, Stones, Operators, and Operator Shift Log + Handover form.

- [ ] **Step 2: Translate all 7 Production routes and their client components + RTL polish**

- Wire `getDashboardLocale()` + `createTranslator()` in all 8 Server Components (`operations/page.tsx`, `operations/[id]/page.tsx`, `operations/[id]/print/page.tsx`, `live-jobs/page.tsx`, `wires/page.tsx`, `stones/page.tsx`, `operators/page.tsx`, `operator-log/page.tsx`).
- Wire `useLocale()` in all 7 Client Components (`NewOperationDrawer`, `OperationDataForm`, `TelemetryZoomChart`, `LiveJobsRealtimeBar`, `WireManagerPanel`, `OperatorLogWorkspace`, `OperatorShiftForm`).
- Keep `TelemetryZoomChart` Recharts canvas `dir="ltr"` and set `dir={getDir(locale)}` cleanly on `operations/[id]/print/page.tsx`.

- [ ] **Step 3: Run i18n parity tests and typecheck**

Run: `npx vitest run tests/i18n.test.ts && npm run typecheck`
Expected: PASS.

- [ ] **Step 4: Commit**

```bash
git add lib/i18n app/dashboard/operations app/dashboard/live-jobs app/dashboard/wires app/dashboard/stones app/dashboard/operators app/dashboard/operator-log
git commit -m "feat(i18n): translate all Production section modules, forms, telemetry chart, and print sheet"
```

---

### Task 5: Analytics & Optimization Sections (5 Routes + OR Workbench)

**Files:**
- Create: `lib/i18n/dictionaries/analytics.ts`
- Create: `lib/i18n/dictionaries/optimization.ts`
- Modify: `lib/i18n/index.ts`
- Modify: `app/dashboard/kpi-scorecard/page.tsx`
- Modify: `app/dashboard/machine-health/page.tsx`
- Modify: `app/dashboard/energy/page.tsx`
- Modify: `app/dashboard/downtime/page.tsx`
- Modify: `app/dashboard/optimization/page.tsx`
- Modify: `app/dashboard/optimization/OptimizationWorkbench.tsx`

**Interfaces:**
- Consumes: `getDashboardLocale()`, `createTranslator()`, `translateDowntimeCategory()`, `translateStatus()`, and `useLocale()`.
- Produces: `ANALYTICS_EN`/`AR` and `OPTIMIZATION_EN`/`AR` merged into `lib/i18n/index.ts`.

- [ ] **Step 1: Add `analytics.ts` and `optimization.ts` dictionaries and register them in `lib/i18n/index.ts`**

Cover Executive KPI Scorecard & SPC (`OEE`, `MTBF`, `MTTR`, `Cp/Cpk`, `OTD`, kerf/yield explanations in Arabic), Machine Health & Predictive Maintenance, Energy & Power Analytics, Downtime & Stoppage Analysis (inter-operation gaps + in-operation stops + weekend exclusions), and the full Operations Research & Optimization Workbench (Yield/Knapsack, Scheduler/Gantt, Allocation & Quote, Reliability/EOQ, Demand Forecast / Monte Carlo).

- [ ] **Step 2: Translate all 5 Analytics & Optimization pages and `OptimizationWorkbench.tsx`**

- Wire Server Components with `getDashboardLocale()` + `createTranslator()` and `OptimizationWorkbench.tsx` with `useLocale()`.
- Keep any SVG/chart timelines or Recharts widgets wrapped in `dir="ltr"` with Arabic labels.

- [ ] **Step 3: Run i18n parity tests and typecheck**

Run: `npx vitest run tests/i18n.test.ts && npm run typecheck`
Expected: PASS.

- [ ] **Step 4: Commit**

```bash
git add lib/i18n app/dashboard/kpi-scorecard app/dashboard/machine-health app/dashboard/energy app/dashboard/downtime app/dashboard/optimization
git commit -m "feat(i18n): translate Analytics and Operations Research Optimization sections"
```

---

### Task 6: Data Section (Upload ETL, Operator Sheet Form, Import History, Data Quality)

**Files:**
- Create: `lib/i18n/dictionaries/data.ts`
- Modify: `lib/i18n/index.ts`
- Modify: `app/dashboard/upload/page.tsx`
- Modify: `app/dashboard/upload/UploadClientForm.tsx`
- Modify: `app/dashboard/upload/OperatorSheetForm.tsx`
- Modify: `app/dashboard/upload/RemoveBatchButton.tsx`
- Modify: `app/dashboard/import-history/page.tsx`
- Modify: `app/dashboard/import-history/ReimportButton.tsx`
- Modify: `app/dashboard/data-quality/page.tsx`

**Interfaces:**
- Consumes: `getDashboardLocale()`, `createTranslator()`, `translateStatus()`, and `useLocale()`.
- Produces: `DATA_EN` / `DATA_AR` merged into `lib/i18n/index.ts`.

- [ ] **Step 1: Add `lib/i18n/dictionaries/data.ts` and register it in `lib/i18n/index.ts`**

Cover Upload Log & CSV ETL (file upload, paste, operator sheet tabs, strict mode, cleaned CSV download, preview banners, ingestion summary), Operator Sheet form, Remove Batch confirmation, Import History + Re-import button, and Data Quality & Anomaly Rules page.

- [ ] **Step 2: Translate all Data section Server & Client Components**

- Wire `upload/page.tsx`, `import-history/page.tsx`, `data-quality/page.tsx` with `getDashboardLocale()` + `createTranslator()`.
- Wire `UploadClientForm.tsx`, `OperatorSheetForm.tsx`, `RemoveBatchButton.tsx`, `ReimportButton.tsx` with `useLocale()`.

- [ ] **Step 3: Run i18n parity tests and typecheck**

Run: `npx vitest run tests/i18n.test.ts && npm run typecheck`
Expected: PASS.

- [ ] **Step 4: Commit**

```bash
git add lib/i18n app/dashboard/upload app/dashboard/import-history app/dashboard/data-quality
git commit -m "feat(i18n): translate Data ETL, Upload, Import History, and Data Quality sections"
```

---

### Task 7: ERP Section (Block Yard, Inventory, Maintenance, Costing, Orders & Print Sheet)

**Files:**
- Create: `lib/i18n/dictionaries/erp.ts`
- Modify: `lib/i18n/index.ts`
- Modify: `app/dashboard/block-yard/page.tsx`
- Modify: `app/dashboard/block-yard/BlockYardPanels.tsx`
- Modify: `app/dashboard/inventory/page.tsx`
- Modify: `app/dashboard/inventory/WarehousePanels.tsx`
- Modify: `app/dashboard/maintenance/page.tsx`
- Modify: `app/dashboard/maintenance/PmSchedulePanel.tsx`
- Modify: `app/dashboard/costing/page.tsx`
- Modify: `app/dashboard/orders/page.tsx`
- Modify: `app/dashboard/orders/OrderWorkbenchPanels.tsx`
- Modify: `app/dashboard/orders/[id]/print/page.tsx`

**Interfaces:**
- Consumes: `getDashboardLocale()`, `createTranslator()`, `translateStatus()`, `translateInventoryCategory()`, `translateCondition()`, and `useLocale()`.
- Produces: `ERP_EN` / `ERP_AR` merged into `lib/i18n/index.ts`.

- [ ] **Step 1: Add `lib/i18n/dictionaries/erp.ts` and register it in `lib/i18n/index.ts`**

Cover Raw Block Yard & Finished Slab Stock, Inventory & Spares + Warehouse Locations/Movements, Preventive Maintenance & Work Orders + PM Schedule, Wire Cutting Cost Analysis & Margins, and Customer Orders & Slab Allocations + Order Print Sheet.

- [ ] **Step 2: Translate all 5 ERP routes, panels, and Order Print Sheet**

- Wire all 6 Server Components (`block-yard/page.tsx`, `inventory/page.tsx`, `maintenance/page.tsx`, `costing/page.tsx`, `orders/page.tsx`, `orders/[id]/print/page.tsx`) with `getDashboardLocale()` + `createTranslator()`.
- Wire all 4 Client Components (`BlockYardPanels`, `WarehousePanels`, `PmSchedulePanel`, `OrderWorkbenchPanels`) with `useLocale()`.

- [ ] **Step 3: Run i18n parity tests and typecheck**

Run: `npx vitest run tests/i18n.test.ts && npm run typecheck`
Expected: PASS.

- [ ] **Step 4: Commit**

```bash
git add lib/i18n app/dashboard/block-yard app/dashboard/inventory app/dashboard/maintenance app/dashboard/costing app/dashboard/orders
git commit -m "feat(i18n): translate all ERP modules (Block Yard, Inventory, Maintenance, Costing, Orders)"
```

---

### Task 8: Admin Section (Users, Audit Log, Settings 10 Tabs) & Full End-to-End Verification

**Files:**
- Create: `lib/i18n/dictionaries/admin.ts`
- Modify: `lib/i18n/index.ts`
- Modify: `app/dashboard/users/page.tsx`
- Modify: `app/dashboard/audit-log/page.tsx`
- Modify: `app/dashboard/audit-log/AuditDiffViewer.tsx`
- Modify: `app/dashboard/settings/page.tsx`
- Modify: `app/dashboard/settings/SettingsWorkbench.tsx`
- Modify: `app/dashboard/settings/components/SettingsFormFeedback.tsx`
- Modify: `app/dashboard/settings/tabs/CompanyAppearanceTabs.tsx`
- Modify: `app/dashboard/settings/tabs/LocalizationCalibrationTabs.tsx`
- Modify: `app/dashboard/settings/tabs/MachinesShiftsTabs.tsx`
- Modify: `app/dashboard/settings/tabs/ErpLookupsTabs.tsx`
- Modify: `app/dashboard/settings/tabs/ModulesSystemTabs.tsx`

**Interfaces:**
- Consumes: `getDashboardLocale()`, `createTranslator()`, `translateRole()`, `translateStatus()`, `translateDayOfWeek()`, and `useLocale()`.
- Produces: `ADMIN_EN` / `ADMIN_AR` merged into `lib/i18n/index.ts`.

- [ ] **Step 1: Add `lib/i18n/dictionaries/admin.ts` and register it in `lib/i18n/index.ts`**

Cover Users & Roles, Security & Audit Log + Diff Viewer, and the complete Settings Control Center (sidebar filter, all 10 tab names/descriptions, Company & Identity, Branding & Theme, Currency & Locale, Machines & Grooves, Shifts & Holidays, KPI Calibration, Costing & ERP Rules, Dropdowns & Lists, Modules & Alerts, System & Backup, and SettingsFormFeedback banners/buttons).

- [ ] **Step 2: Translate Users, Audit Log, and Settings Control Center + RTL logical alignment**

- Wire `users/page.tsx`, `audit-log/page.tsx`, `AuditDiffViewer.tsx`, and `settings/page.tsx` with server locale/translator.
- Wire `SettingsWorkbench.tsx` (fix `left-2.5` → `start-2.5`, `pl-8 pr-2.5` → `ps-8 pe-2.5`, `text-left` → `text-start`), `SettingsFormFeedback.tsx`, and all 5 tab bundle files with `useLocale()`.

- [ ] **Step 3: Run full verification suite**

Run in `D:\maddi marbl\maadi`:
1. `npm run typecheck` — Expected: exit code 0, zero TypeScript errors.
2. `npm run lint` — Expected: exit code 0, zero ESLint errors.
3. `npm test` — Expected: all Vitest suites pass including `tests/i18n.test.ts` and `tests/alert-center.test.ts`.
4. `npm run build` — Expected: clean Next.js production build with zero missing keys or SSR errors.

- [ ] **Step 4: Commit**

```bash
git add lib/i18n app/dashboard/users app/dashboard/audit-log app/dashboard/settings
git commit -m "feat(i18n): translate Admin section (Users, Audit Log, Settings 10 tabs) and verify build"
```
