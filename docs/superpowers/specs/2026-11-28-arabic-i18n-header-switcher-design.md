# Full Arabic Translation, RTL Support & Header Language Switcher — Design Spec

## 1. Intent & Why

**WireCut OS** (Maadi Marble Multi-Wire Saw ERP) currently runs exclusively in English across its 23 dashboard modules, login flow, command palette, alert center, and print sheets. Although the codebase already loads the `Cairo` Arabic font (`app/layout.tsx`), defines an initial `html[dir="rtl"]` font rule (`app/globals.css`), and stores an admin-only `localization_config.locale` (`"en" | "ar"`) setting, switching that setting today only flips `dir="rtl"` without translating a single UI string and leaves hardcoded `left-*` / `lg:pl-[252px]` shell layouts broken in RTL.

Operators, shift supervisors, accountants, and plant management need a complete, natural industrial Arabic experience across every section of the platform, plus an instant **Header Language Switcher** (and Login switcher) so any user can toggle between English and Arabic at any time without needing admin privileges or changing URLs.

## 2. Goals, Non-Goals & Anti-Goals

### Goals
1. **Header & Login Language Switcher:**
   - Add an instant `EN / عربي` switcher button in `Header.tsx` (beside `ReadabilityToggle` and `ThemeToggle`) and on `LoginForm.tsx`.
   - Persist per-user language preference in cookie `wirecut_locale` (`en` | `ar`, 1-year `Max-Age`, `SameSite=Lax`, `Path=/`), taking precedence over the plant-wide DB default (`localization_config.locale`).
   - Support keyboard shortcut `Alt+L` to toggle language (parallel to `Alt+T` for theme).
   - Switch both Client Components (instant via React context) and Next.js Server Components (seamless via `router.refresh()`) with zero URL changes and zero SSR hydration mismatch.
2. **Complete Industrial Arabic Translation Across All Platform Sections (Option A):**
   - Translate all UI chrome, headings, subtitles, navigation, filters, KPI cards, table headers, forms, placeholders, validation/feedback banners, drawers, modals, tooltips, print sheets, error/404 pages, and dynamic status/role/category labels across every section:
     - **Auth & Root:** Login (`Sign In`, `First Setup`, `Reset Pass`), Not Found, Error boundary, Loading state.
     - **Shell & Global Controls:** Header, Sidebar, DashboardShell skip-link, Command Palette (with Arabic & English search keywords), Smart Alert Center drawer, ThemeToggle, ReadabilityToggle, PrintToolbar, PageHeroBanner.
     - **Production (7 modules):** Main Production Dashboard (+ all 8 chart/KPI/table subcomponents), Operations & Cut Tracking (+ Detail page, TelemetryZoomChart, Operation Print Sheet, NewOperationDrawer, OperationDataForm), Live Jobs (+ RealtimeBar), Wires & Diamond Wear (+ WireManagerPanel), Stones & Blocks, Machine Operators, Operator Shift Log (+ Workspace & Form).
     - **Analytics (4 modules):** KPI Scorecard & SPC, Machine Health & Predictive, Energy & Power, Downtime & Stoppage.
     - **Optimization (1 module):** OR Suite & Scheduler (+ OptimizationWorkbench).
     - **Data (3 modules):** Upload Log & CSV ETL (+ UploadClientForm, OperatorSheetForm, RemoveBatchButton), Import History (+ ReimportButton), Data Quality.
     - **ERP (5 modules):** Block Yard & Slab Stock (+ BlockYardPanels), Inventory & Spares (+ WarehousePanels), Maintenance (+ PmSchedulePanel), Costing, Orders & Customers (+ OrderWorkbenchPanels & Order Print Sheet).
     - **Admin (3 modules):** Users & Roles, Audit Log (+ AuditDiffViewer), Settings Control Center (+ SettingsWorkbench & all 10 settings tabs).
   - **Terminology & Formatting Policy (Option A):**
     - Clear, standard industrial Arabic for all prose, labels, menus, buttons, statuses, and explanations.
     - Keep Western digits (`0-9`), machine/wire/order/block identifiers (`MWS-01`, `ORD-`, `WO-`), and standard engineering units/acronyms (`m²`, `kWh`, `mm/min`, `m/s`, `OEE`, `SPC`, `MTBF`, `MTTR`, `Cp/Cpk`, `CSV`, `ETL`) readable as-is, accompanied by Arabic labels/explanations.
3. **Full RTL Visual & Layout Integrity:**
   - Render `<html lang={locale} dir={locale === "ar" ? "rtl" : "ltr"}>` on the server in `app/layout.tsx` (zero RTL flash on reload).
   - Migrate hardcoded physical shell classes (`left-0`, `lg:left-[252px]`, `lg:pl-[252px]`, `-translate-x-full`, `border-r`, `border-l`, `right-6`, `pl-8 pr-16`, `text-right`) to RTL-safe logical utilities (`start-0`, `lg:start-[252px]`, `lg:ps-[252px]`, `rtl:translate-x-full`, `border-e`, `border-s`, `end-6`, `ps-8 pe-16`, `text-end`).
   - Fix Arabic typography in `app/globals.css`: ensure `html[dir="rtl"]` overrides `letter-spacing: 0` across headings (`h1-h4`), table headers (`thead th`), and tracked uppercase labels so Arabic cursive ligatures never break, while keeping `Cairo` active on display headings too.
   - Keep Recharts SVG containers in `dir="ltr"` while translating chart titles, subtitles, legends, axis labels, and tooltip content so SVG coordinate geometry never breaks in RTL.
4. **Compile-Time & Test-Time Completeness Verification:**
   - Enforce identical key sets between `en` and `ar` via TypeScript types.
   - Add `tests/i18n.test.ts` validating 100% EN↔AR key parity, zero empty translations, and matching `{var}` interpolation placeholders across all dictionaries.

### Non-Goals
- Translating user-entered database values (stone names, operator names, customer names, free-text operator notes, filenames, raw CSV headers).
- Translating backend SQL views, database enum values stored in PostgreSQL, or CSV ingest column headers (only their UI display labels are translated).
- URL-prefixed locale routing (`/ar/dashboard/...`).

### Anti-Goals
- Never break existing routes, bookmarks, middleware redirects, or `e2e/smoke.spec.ts` (note: keep `"WireCut OS"` visible in the Login `<h1>` so smoke test `expect(page.locator("h1")).toContainText("WireCut OS")` continues to pass in both languages).
- Never let `PlatformConfigProvider` overwrite the user's active header-switched locale back to the DB default on re-render.
- Never apply non-zero CSS `letter-spacing` to Arabic text (which disconnects Arabic characters).
- Never break `HARD RULE 1` (`null`/`undefined`/`NaN` metrics always render `"—"`).

## 3. Constraints

- **Tech Stack:** Next.js `16.4.6` (App Router, `next build --webpack`, async `cookies()`), React `19.3.0`, TypeScript 5, Tailwind CSS v4, Recharts 3, Supabase SSR, Vitest 4.
- **Zero New Dependencies:** Implement cleanly in TypeScript under `lib/i18n/` without adding third-party i18n packages or webpack plugins.
- **Existing Tests Must Pass:** `npm run typecheck`, `npm run lint`, `npm test`, and `npm run build` must all pass cleanly.

## 4. Approaches Considered

1. **Approach 1 (Selected): Built-in Typed Cookie i18n (`lib/i18n/`) + RTL Logical CSS**
   - Cookie `wirecut_locale` read on SSR (`getServerLocale()`) and client (`LocaleProvider`), modular domain dictionaries in TypeScript, `t(key, vars)` helper for both Server and Client Components, and Tailwind v4 logical classes for RTL mirroring.
   - *Why selected:* Zero dependency/build-plugin risk on Next.js 16.4 + React 19, compile-time key safety, instant client switching + seamless Server Component refresh, matches existing `ThemeProvider` / `PlatformConfigProvider` architecture.
2. **Approach 2: `next-intl` in Cookie Mode**
   - Adds external plugin wrapping `next.config.ts` and JSON message files.
   - *Tradeoff / Why not selected:* Unnecessary dependency overhead on Next.js 16.4 `--webpack` build and weaker compile-time key checking compared to typed TS dictionaries.
3. **Approach 3: URL-Prefixed Routing (`/en/...`, `/ar/...`)**
   - *Why rejected:* Forces moving all 23 routes under `app/[locale]/`, rewriting `middleware.ts` auth redirects, updating all `<Link>` hrefs, and breaking bookmarks and E2E tests.

## 5. Architecture & Detailed Design

### 5.1 Locale Resolution & Precedence
1. **Cookie (`wirecut_locale`):** `"en"` or `"ar"` — explicit per-user choice set by the Header / Login switcher.
2. **Plant Default (`settings.localization_config.locale`):** Used on authenticated dashboard requests when the user has not set `wirecut_locale`.
3. **Fallback:** `"en"`.

Single source of truth for `<html lang dir>`:
- **Server (`app/layout.tsx`):** Calls `getServerLocale()` (reads `await cookies()`) and sets `<html lang={locale} dir={dir}>` directly on SSR.
- **Dashboard (`app/dashboard/layout.tsx`):** Resolves effective locale via `getDashboardLocale(platformConfig.localization_config.locale)` (cookie > plant default > `"en"`) and syncs it into `LocaleProvider` when no user cookie is present.
- **Client (`LocaleProvider`):** Owns `document.documentElement.lang` and `document.documentElement.dir`. Remove the direct `root.lang` / `root.dir` mutation from `PlatformConfigProvider.tsx` so it never conflicts with the header switcher.

### 5.2 Core i18n Module (`lib/i18n/`)
- `lib/i18n/types.ts`: `Locale = "en" | "ar"`, `LOCALE_COOKIE = "wirecut_locale"`, `isLocale(v)`, `getDir(locale)`.
- `lib/i18n/server.ts`:
  - `getServerLocale(fallback?: Locale): Promise<Locale>` (reads Next.js 16 async `cookies()`).
  - `getDashboardLocale(): Promise<Locale>` (reads cookie; if missing, uses cached `getPlatformConfig().localization_config.locale`).
- `lib/i18n/dictionaries/`: Split by functional area so no single file becomes unwieldy:
  - `common.ts` — shared labels, buttons, statuses, roles, time ranges, filter labels, downtime/inventory/condition display maps, days of week, errors, print toolbar, theme/readability labels.
  - `nav.ts` — sidebar section headings, all 23 sidebar nav items, `Header` route titles/sections, `CommandPalette` items & bilingual search keywords.
  - `login.ts` — login / signup / password reset UI & role descriptions.
  - `dashboard.ts` — dashboard status banner, 12 KPI cards, Advanced KPI panel, Active Saw cards, Downtime chart, Analytics suite, Cutting direction chart, Operations table.
  - `production.ts` — Operations list/detail/print/drawer/form/telemetry, Live Jobs, Wires, Stones, Operators, Operator Shift Log.
  - `analytics.ts` — KPI Scorecard & SPC, Machine Health, Energy, Downtime.
  - `optimization.ts` — OR Suite & Scheduler workbench (yield, scheduler, quote, reliability/EOQ, forecast).
  - `data.ts` — Upload Log & CSV ETL, Operator Sheet form, Import History, Data Quality.
  - `erp.ts` — Block Yard, Inventory, Maintenance, Costing, Orders & Print Sheet.
  - `admin.ts` — Users & Roles, Audit Log, Settings Workbench + all 10 settings tabs.
  - `alerts.ts` — Alert Center drawer UI + alert category labels & server-side smart alert message localization (`lib/alert-center.ts` accepts `locale?: Locale` or localizes in `AlertCenterDrawer` / `alert-center-server.ts`).
- `lib/i18n/index.ts`:
  - Merges domain dictionaries into `EN` and `AR` with `satisfies Record<keyof typeof EN, string>`.
  - `createTranslator(locale: Locale)` → `t(key, vars?)` substituting `{varName}` tokens.
  - Domain value display helpers: `translateRole(role, locale)`, `translateStatus(status, locale)`, `translateDowntimeCategory(cat, locale)`, `translateInventoryCategory(cat, locale)`, `translateCondition(cond, locale)`, `translateDayOfWeek(dow, locale)`.

### 5.3 Client Context & Header Switcher (`app/components/`)
- **`LocaleProvider.tsx`:**
  - Wraps app in `app/layout.tsx` (`initialLocale` from server).
  - Exposes `useLocale()` returning `{ locale, dir, isRtl, setLocale, toggleLocale, t }`.
  - `setLocale(next)`: writes cookie `wirecut_locale`, updates `document.documentElement.lang` & `dir`, updates React state, calls `router.refresh()`.
  - Listens for `Alt+L` to toggle language.
  - Also exposes a small client sync helper `<DashboardLocaleSync locale={effectiveLocale} />` used inside `app/dashboard/layout.tsx` so if no cookie exists and the admin set plant default to `"ar"`, client context initializes to `"ar"`.
- **`LanguageSwitcher.tsx`:**
  - Placed in `Header.tsx` alongside `ReadabilityToggle` and `ThemeToggle` (`variant="header"`): `h-9 px-2.5 rounded-lg bg-surface-container-lowest border border-outline-variant`, `translate` Material icon + bold `عربي` (when `locale === "en"`) or `EN` (when `locale === "ar"`), with tooltip showing current/target language and `(Alt+L)`.
  - Placed on `LoginForm.tsx` alongside `ThemeToggle` (`variant="pill"`).

### 5.4 RTL CSS & Layout Updates
- **`app/globals.css`:**
  - Under `html[dir="rtl"]`: apply `"Cairo", "Inter", sans-serif` to `html`, `body`, `h1`, `h2`, `h3`, `h4`, `input`, `select`, `textarea`, and set `letter-spacing: 0 !important` for Arabic text elements (preserving `dir="ltr"` / `.font-mono` code blocks).
  - Update `@media print #main-content` to reset `padding-inline-start: 0 !important`.
- **Shell & Drawers:**
  - `Sidebar.tsx`: `start-0`, `border-e`, `mobileOpen ? "translate-x-0" : "-translate-x-full rtl:translate-x-full"`, `desktopOpen ? "lg:translate-x-0" : "lg:-translate-x-full lg:rtl:translate-x-full"`, active bar `start-0 rounded-e-full`, collapse chevron `rtl:rotate-180`.
  - `Header.tsx`: `lg:start-[252px]` / `lg:start-0`, search input `start-2.5` / `ps-8 pe-16` / `end-10` / `end-2`, notification badge `-end-1`, profile block `text-end` / `ps-space-xs`.
  - `DashboardShell.tsx`: `lg:ps-[252px]` / `lg:ps-0`, skip link `focus:start-3`.
  - `AlertCenterDrawer.tsx`: `border-s`, `arrow_forward` icon with `rtl:rotate-180`.
  - `PageHeroBanner.tsx`: watermark `end-6`.
  - `SettingsWorkbench.tsx`: search icon `start-2.5`, input `ps-8 pe-2.5`, tab buttons `text-start`.
  - `LoginForm.tsx`: top-right floating controls `end-4` (with `LanguageSwitcher` + `ThemeToggle`).
- **Tables & Charts:**
  - Standardize `text-left` / `text-right` on data tables where appropriate (`text-start` for labels, `text-end` for numeric columns) so RTL tables scan naturally right-to-left.
  - Wrap Recharts `<ResponsiveContainer>` blocks in `dir="ltr"` containers while rendering translated card headers, legend labels, and custom tooltips in RTL-friendly markup.

### 5.5 Alert Center & Server Action Messages
- **`lib/alert-center.ts` / `lib/alert-center-server.ts`:** Accept `locale: Locale = "en"` when building `SmartAlert` titles/details so the Smart Alert Center drawer displays fully translated alert titles and descriptions in Arabic (with machine/wire/order codes kept verbatim).
- **Server Actions (`actions.ts` files):** Existing server actions return English status strings (`message` / `error`); keep core DB error messages safe and translate UI feedback banners/labels cleanly, and pass `locale` or localize key user-facing action messages in `settings/actions.ts` and `login/actions.ts` where practical.

## 6. Left to the Builder

- Exact key naming conventions within each `lib/i18n/dictionaries/*.ts` module.
- Phased implementation order across the 23 dashboard modules (recommended: Core i18n + Shell/Header/Sidebar/Login → Main Dashboard → Production → Analytics & Optimization → Data → ERP → Admin/Settings → Verification).
- Exact Tailwind logical-class adjustments inside individual page tables, drawers, and print views encountered during translation.
