# Graph Report - maadi  (2026-12-16)

## Corpus Check
- 406 files · ~490,417 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 8 file(s) not represented in the graph (top: .csv 2, .example 1, (none) 1)

## Summary
- 2982 nodes · 9839 edges · 124 communities (108 shown, 16 thin omitted)
- Extraction: 95% EXTRACTED · 5% INFERRED · 0% AMBIGUOUS · INFERRED: 500 edges (avg confidence: 0.94)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `7e062b16`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- supabase/server.ts
- requireRole
- useToast
- createL
- OperationKpiRow
- WiresExplorer.tsx
- ai-agent/types.ts
- Header.tsx
- parseMachineLogCsv
- SettingsWorkbench.tsx
- tools.ts
- Sidebar.tsx
- roller-groove-map.ts
- vitest
- GrooveSheetClient.tsx
- createUserServerClient
- OptimizationWorkbench.tsx
- IntelligenceHubClient.tsx
- 2. Core Functional Domains
- CompanyAppearanceTabs.tsx
- wire-guard/page.tsx
- groove-intelligence.ts
- platform-config.ts
- OrdersExplorer.tsx
- public.roller_drums
- offline-queue.ts
- UploadClientForm.tsx
- machine-log.ts
- ReportsCatalogClient
- dashboard/page.tsx
- orders/actions.ts
- telemetry-summary.ts
- capture-screenshots.ts
- BlockYardExplorer.tsx
- live-telemetry-ingest.ts
- loaders.ts
- react
- operator-shifts.ts
- settings/actions.ts
- BlockYardPanels.tsx
- wire-break-guard.ts
- 003_production_erp_rls.sql
- Roller & Groove Management Module — Design Document
- ToastProvider.tsx
- steps
- 5. System Architecture & Component Design
- analytics-and-reports.test.ts
- public.operations
- downtime/page.tsx
- AiAgentWorkspace
- public.rename_operation_id
- WireCut OS — AI Agent Module (Manager Analyst & Supabase Memory) Design
- dependencies
- devDependencies
- 3. Reference
- MachinesShiftsTabs.tsx
- DashboardShell.tsx
- 014_platform_settings.sql
- compilerOptions
- OperatorsDirectoryPanel.tsx
- safeAction
- Full Arabic Translation, RTL Support & Header Language Switcher — Design Spec
- BenchmarkingWorkbench.tsx
- wire-break-calibration.ts
- alert-center.ts
- ingest/route.ts
- lean.ts
- WireCut OS — Financial & Business Logic Specification
- kpi.ts
- ModulesSystemTabs.tsx
- createSupabaseLiveTelemetryStore
- next.config.ts
- README.md
- engine.ts
- 013_shifts_and_operator_logs.sql
- test-ingest.ts
- WireCut OS — System Architecture & Technical Specification
- Operator Roller Groove Sheet (`/dashboard/groove-sheet`) — Design Specification
- Roller & Groove Full Control (4-Drum × 736-Groove × 6-Set Centered-Block System)
- 008_architecture_hardening.sql
- WireCut OS — Commercial & Engineering Proposal | بربوزال تجاري وهندسي
- live-telemetry-agent.mjs
- 5. Detailed Design Decisions
- trends.ts
- ReadabilityToggle.tsx
- Operations Explorer Workspace — Design Spec
- deterministic.ts
- scripts
- 023_lean_manufacturing_suite.sql
- ActiveSawCards.tsx
- forecasts.ts
- @supabase/supabase-js
- BenchmarkingWorkbench.tsx
- kpi-scorecard.ts
- WireCut OS — Production Operations & Security Runbook
- OperatorShiftForm.tsx
- 016_block_yard_slabs_and_or.sql
- test-machine.ts
- NoopWebSocket
- operations/[id]/page.tsx
- [template]/print/page.tsx
- .from
- createMockSupabase
- Roller & Groove Management Module Implementation Plan
- public.offline_sync_receipts
- LocaleProvider.tsx
- WireCut OS — Agent Instructions
- DowntimeExplorer.tsx
- .claude/CLAUDE.md
- 5. Database Schema, Migrations & SQL Views
- WallboardClient.tsx
- postcss.config.mjs
- sw.js
- GrooveSheetClient
- useLocale
- index.ts
- 3. Energy & Machine Health Logic
- fmt

## God Nodes (most connected - your core abstractions)
1. `createUserServerClient()` - 238 edges
2. `useLocale()` - 208 edges
3. `next` - 144 edges
4. `fmt()` - 120 edges
5. `createL()` - 120 edges
6. `fmtInt()` - 94 edges
7. `requireRole()` - 93 edges
8. `safeAction()` - 93 edges
9. `getDashboardLocale()` - 90 edges
10. `react` - 86 edges

## Surprising Connections (you probably didn't know these)
- `5.5 Alert Center & Server Action Messages` --references--> `SmartAlert`  [INFERRED]
  docs/superpowers/specs/2026-11-28-arabic-i18n-header-switcher-design.md → lib/alert-center.ts
- `7. Governance, Auditability & Data Quality` --references--> `requireRole()`  [INFERRED]
  docs/FINANCIAL_AND_BUSINESS_LOGIC.md → lib/auth.ts
- `1. Environment Variables (`lib/env.ts`)` --references--> `requireRole()`  [INFERRED]
  PRODUCTION.md → lib/auth.ts
- `Global Constraints` --references--> `fmt()`  [INFERRED]
  docs/superpowers/plans/2026-11-29-roller-groove-module.md → lib/kpi.ts
- `Read Order for Agents (Fast Orientation)` --references--> `fmt()`  [INFERRED]
  .specify/README.md → lib/kpi.ts

## Import Cycles
- None detected.

## Communities (124 total, 16 thin omitted)

### Community 0 - "supabase/server.ts"
Cohesion: 0.14
Nodes (15): DashboardLocaleSync(), ToastProvider(), DashboardLayout(), generateMetadata(), Global Constraints, WireCut OS AI Agent Module Implementation Plan, 4. Constraints & Architecture, getPublicEnv() (+7 more)

### Community 1 - "requireRole"
Cohesion: 0.07
Nodes (62): 30-Second Orientation, buildTitleFromMessage(), POST(), DELETE(), GET(), GET(), DELETE(), PATCH() (+54 more)

### Community 2 - "useToast"
Cohesion: 0.15
Nodes (20): createInventoryItemAction(), createItemSchema, createLocationSchema, createWarehouseLocationAction(), deleteInventoryItemAction(), deleteWarehouseLocationAction(), recordInventoryMovementAction(), recordMovementSchema (+12 more)

### Community 3 - "createL"
Cohesion: 0.06
Nodes (85): AuditDiffViewer(), AuditLogPage(), AuditLogPageProps, dynamic, metadata, BenchmarkingWorkbench(), TabKey, TOOLTIP_STYLE (+77 more)

### Community 4 - "OperationKpiRow"
Cohesion: 0.09
Nodes (51): DeltaBadge(), OperationCard(), OperationFeedRow(), OperationItemProps, StatusPill(), OperationCompareModal(), OperationCompareModalProps, BenchmarkRow() (+43 more)

### Community 5 - "WiresExplorer.tsx"
Cohesion: 0.06
Nodes (54): useToast(), StonesExplorerProps, RawStoneRecord, WiresExplorer(), toggleCompare(), WiresExplorerProps, dynamic, metadata (+46 more)

### Community 6 - "ai-agent/types.ts"
Cohesion: 0.16
Nodes (18): metadata, Task 1: Supabase Memory Migration (`019_ai_agent_memory.sql`), Database Types & Shared Schemas, DEFAULT_MODELS, AiConversationRow, AiMemoryNoteRow, AiMessageRow, AiMode, AiProviderKind (+10 more)

### Community 7 - "Header.tsx"
Cohesion: 0.12
Nodes (24): LanguageSwitcher(), LanguageSwitcherProps, MaadiLogo(), MaadiLogoProps, useTheme(), ThemeToggle(), ThemeToggleProps, getSearchSnapshot() (+16 more)

### Community 8 - "parseMachineLogCsv"
Cohesion: 0.15
Nodes (35): Review Focus, Task 1: Excel Fractional Time Support & Zero-Dependency `.xlsx` Reader, Task 2: Machine Log Cleaner (`cleanMachineLogCsv`) & Footer Spool Extraction, Task 3: Operator Process Notes (`read_me.txt` / `process id :75..110`) Parser, 3.2 Normalization & Cleaning (`lib/clean.ts`), addDays(), ARABIC_INDIC_MAP, cleanDate() (+27 more)

### Community 9 - "SettingsWorkbench.tsx"
Cohesion: 0.19
Nodes (15): PlatformConfigContextValue, deleteStoneCostInputAction(), upsertCostInputAction(), SettingsWorkbench(), TAB_IDS, TabId, CostInputRow, DeleteCostOverrideBtn() (+7 more)

### Community 10 - "tools.ts"
Cohesion: 0.28
Nodes (22): runDeterministicAnalyst(), runVercelAiSdkTurn(), fmtNum(), getCostingAndMargins(), money(), getDowntimeAndStops(), getExecutiveOverview(), getMachineHealthAndEnergy() (+14 more)

### Community 11 - "Sidebar.tsx"
Cohesion: 0.13
Nodes (19): PlatformConfigContext, PlatformConfigProvider(), usePlatformConfig(), COMMAND_ITEMS, CommandItem, CommandPalette(), handleKeyDown(), handleSelect() (+11 more)

### Community 12 - "roller-groove-map.ts"
Cohesion: 0.08
Nodes (48): upsertGrooveStatesAction(), MapViewMode, RollerGrooveMapPanel(), handleApplyGrooveStates(), handleSaveUnitsSpecs(), RollerGrooveMapPanelProps, SET_COLORS, STATUS_BADGE (+40 more)

### Community 13 - "vitest"
Cohesion: 0.07
Nodes (39): applyCalibratedThresholdsAction(), upgradeArchivedWireLogsAction(), File Structure, Modified Files, New Files, Task 1: Database Migration `024_wire_break_guard.sql`, Types, Config Thresholds & Andon Isolation, Task 7: Dedicated Wire Break Guard Hub (`/dashboard/wire-guard`), Server Actions, Sidebar & i18n, Task 8: Operator Log Pre-Cut Advisory, Live Jobs Risk Badge & Settings Threshold Controls (+31 more)

### Community 14 - "GrooveSheetClient.tsx"
Cohesion: 0.05
Nodes (78): POST(), syncEnvelopeSchema, saveDowntimeReasonResultAction(), saveDowntimeReasonSchema, assertGrooveIsAvailable(), deleteDummyGrooveSheetAction(), LOCKED_STATUSES, markGrooveWornAction() (+70 more)

### Community 15 - "createUserServerClient"
Cohesion: 0.06
Nodes (54): updateCostInputsSchema, updateGlobalCostInputsAction(), bulkResolveChecksAction(), bulkResolveSchema, resolveCheckSchema, updateCheckStatusAction(), acknowledgeAndonCallAction(), createAndonCallAction() (+46 more)

### Community 16 - "OptimizationWorkbench.tsx"
Cohesion: 0.10
Nodes (33): OptimizationWorkbench(), money(), OrTab, OrWorkbenchProps, StoneRateBenchmark, BlockAllocationMatch, computeCommercialQuote(), OpenOrderLineInput (+25 more)

### Community 17 - "IntelligenceHubClient.tsx"
Cohesion: 0.14
Nodes (34): IntelligenceHubClient(), money(), IntelligenceHubProps, IntelTab, TABS, dynamic, IntelligencePage(), metadata (+26 more)

### Community 18 - "2. Core Functional Domains"
Cohesion: 0.06
Nodes (32): This is NOT the Next.js you know, WireCut OS — Agent Spec Kit (Read First), 2. Role-Based Access Control (`lib/auth.ts`), 3. Mandatory Verification Gates, WireCut OS — Project Constitution, Deep-Dive Existing Docs (`docs/` & root), Maintenance Rule, Read Order for Agents (Fast Orientation) (+24 more)

### Community 19 - "CompanyAppearanceTabs.tsx"
Cohesion: 0.29
Nodes (15): updateAppearanceAction(), updateCompanyBrandingAction(), updateKpiCalibrationAction(), updateLocalizationAction(), ActionStatusBanner(), AdminOnlyNotice(), INPUT_CLS, LABEL_CLS (+7 more)

### Community 20 - "wire-guard/page.tsx"
Cohesion: 0.21
Nodes (13): dynamic, metadata, LiveMachineGuardCard, NearMissOpItem, PreCutGrooveOption, PreCutStoneOption, PreCutWireOption, riskBadgeClass() (+5 more)

### Community 21 - "groove-intelligence.ts"
Cohesion: 0.08
Nodes (49): GrooveSetInlineEditForm(), LogGrooveEventForm(), MachineOption, MountSwapDrumForm(), RegisterDrumForm(), StatusFeedback(), GrooveQualityPanel(), GrooveSchedulerPanel() (+41 more)

### Community 22 - "platform-config.ts"
Cohesion: 0.08
Nodes (25): AppearanceConfig, CompanyMeta, CURRENCY_PRESETS, DAY_OF_WEEK_OPTIONS, DEFAULT_CONDITION_OPTIONS, DEFAULT_DOWNTIME_CATEGORIES, DEFAULT_INVENTORY_CATEGORIES, DEFAULT_INVENTORY_UNITS (+17 more)

### Community 23 - "OrdersExplorer.tsx"
Cohesion: 0.15
Nodes (23): OrdersExplorer(), renderOrderItem(), toggleCompare(), urgencyStyle(), OrdersExplorerProps, OrderLineRecord, dynamic, metadata (+15 more)

### Community 24 - "public.roller_drums"
Cohesion: 0.09
Nodes (41): idx_operation_details_groove_set_id, idx_operation_details_roller_drum_id, idx_roller_drums_active_machine_pos, idx_roller_drums_mounted_machine, idx_roller_drums_status, idx_roller_groove_events_drum_performed, idx_roller_groove_events_groove_set_id, idx_roller_groove_events_work_order_id (+33 more)

### Community 25 - "offline-queue.ts"
Cohesion: 0.12
Nodes (28): BeforeInstallPromptEvent, detectIosNonStandalone(), getOnlineSnapshot(), getServerOnlineSnapshot(), PwaOfflineManager(), handleDismissInstall(), handleRemovePending(), subscribeOnline() (+20 more)

### Community 26 - "UploadClientForm.tsx"
Cohesion: 0.09
Nodes (27): NewOperationDrawer(), emptyStep(), emptyStone(), OperationDataForm(), handleSubmit(), syncSpoolsAndDirection(), toNumOrNull(), OperationFormInitialData (+19 more)

### Community 27 - "machine-log.ts"
Cohesion: 0.10
Nodes (46): FileIngestReport, Task 3: Telemetry Stability Preservation in `machine-log.ts`, `telemetry-summary.ts`, Ingest & Backfill, API Contract (`app/api/telemetry/live/route.ts`), ALERTS_AR, ALERTS_EN, COMMON_AR, COMMON_EN, DASHBOARD_AR (+38 more)

### Community 29 - "dashboard/page.tsx"
Cohesion: 0.21
Nodes (16): ActiveSawCards(), AdvancedKPIPanel(), Tile, OperationsTable(), SectionHeader(), KPICard(), KPICardProps, ProductionKPIGrid() (+8 more)

### Community 30 - "orders/actions.ts"
Cohesion: 0.10
Nodes (34): addOrderLineAction(), addOrderLineSchema, allocateOperationToOrderLineAction(), allocateOrderSchema, createCustomerAction(), createCustomerSchema, createOrderSchema, createOrderWithLineAction() (+26 more)

### Community 31 - "telemetry-summary.ts"
Cohesion: 0.09
Nodes (26): CuttingDirectionChart(), TOOLTIP_STYLE, activeLineSpeed(), AdvancedDetailsInput, AdvancedKpiSummary, AdvancedOpInput, AdvancedStopInput, computeAdvancedKpis() (+18 more)

### Community 32 - "capture-screenshots.ts"
Cohesion: 0.22
Nodes (8): main(), OUT_DIR, ROUTES, waitForServer(), main(), OUT_DIR, ROUTES, waitForServer()

### Community 33 - "BlockYardExplorer.tsx"
Cohesion: 0.16
Nodes (26): RawBlockRecord, SlabBundleRecord, BlockCompareModalProps, BlockInspectorDrawerProps, BundleInspectorDrawerProps, BlockYardExplorerProps, dynamic, metadata (+18 more)

### Community 34 - "live-telemetry-ingest.ts"
Cohesion: 0.11
Nodes (12): liveSampleSchema, LiveStepInput, liveStepSchema, LiveTelemetryIngestResponse, LiveTelemetryPayload, liveTelemetryPayloadSchema, LiveTelemetryStore, normalizeIsoTs() (+4 more)

### Community 35 - "loaders.ts"
Cohesion: 0.18
Nodes (27): BenchmarkingSuite, PlantForecastSuite, ComparisonPeriodKey, PeriodComparisonSummary, OperationCostKpiRow, OperationInOpStopSummary, ExecutiveScorecard, summarizeOperations() (+19 more)

### Community 36 - "react"
Cohesion: 0.27
Nodes (12): BadgeProps, badgeVariants, CardContent, CardDescription, CardFooter, CardHeader, CardTitle, Input (+4 more)

### Community 37 - "operator-shifts.ts"
Cohesion: 0.29
Nodes (15): buildDefaultShiftWindow(), computeOperationOperatorBreakdown(), DEFAULT_WORK_SHIFTS, detectShiftForTimestamp(), formatNaiveIso(), getActiveShifts(), OperationOperatorBreakdown, OperatorHoursSummary (+7 more)

### Community 38 - "settings/actions.ts"
Cohesion: 0.13
Nodes (19): alertRuleSchema, calibrationPayloadSchema, companyBrandingSchema, configImportSchema, costOverrideSchema, formatZodError(), holidaySchema, importPlatformConfigJsonAction() (+11 more)

### Community 39 - "BlockYardPanels.tsx"
Cohesion: 0.17
Nodes (23): createBlockSchema, createBundleSchema, createRawBlockAction(), createSlabBundleAction(), deleteRawBlockAction(), deleteSlabBundleAction(), updateBlockSchema, updateBundleSchema (+15 more)

### Community 40 - "wire-break-guard.ts"
Cohesion: 0.15
Nodes (36): Task 2: Physics-Based Wire Break Guard Engine (`lib/wire-break-guard.ts`), Task 5: Live Telemetry Ingestion API (`POST /api/telemetry/live`) & Edge Agent (`scripts/live-telemetry-agent.mjs`), RiskTier, advanceLiveDebounceState(), createInitialDebounceState(), buildRecommendedActions(), classifySignal(), evaluateWireBreakWindow() (+28 more)

### Community 41 - "003_production_erp_rls.sql"
Cohesion: 0.06
Nodes (42): idx_audit_log_created_at, idx_data_checks_operation_id, idx_data_checks_status_severity, idx_inventory_movements_item, idx_operation_details_groove, idx_operation_details_op_start, idx_operation_steps_op_id, idx_operation_stones_op_id (+34 more)

### Community 42 - "Roller & Groove Management Module — Design Document"
Cohesion: 0.08
Nodes (23): 1. Intent & Why, 2. Goals, Non-Goals & Anti-Goals, 3. Approaches Considered, 4.1 Database Migration (`supabase/migrations/018_roller_groove_module.sql`), 4. Technical Architecture & Data Model, 6.1 Navigation, Feature Flags & i18n, 6.2 Main Page: `/dashboard/grooves`, 6.3 Drum Drill-Down Page: `/dashboard/grooves/[serial]` (+15 more)

### Community 43 - "ToastProvider.tsx"
Cohesion: 0.40
Nodes (4): ToastContext, ToastContextValue, ToastItem, ToastVariant

### Community 44 - "steps"
Cohesion: 0.09
Nodes (22): NEXT_PUBLIC_SUPABASE_ANON_KEY, NEXT_PUBLIC_SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, jobs, verify, name, on, pull_request (+14 more)

### Community 45 - "5. System Architecture & Component Design"
Cohesion: 0.10
Nodes (20): 1. Intent & Why, 2. Goals, Non-Goals & Anti-Goals, 4. Approaches Considered, 5.1 Telemetry Stability Signal Preservation (`lib/machine-log.ts` & `lib/telemetry-summary.ts`), 5.2 Physics-Based Wire Break Guard Engine (`lib/wire-break-guard.ts`), 5.3 Historical Pre-Break Forensics & Calibration (`lib/analytics/wire-break-calibration.ts`), 5.4 Pre-Cut Risk Checker (`evaluatePreCutWireRisk`), 5.5 Database Migration (`supabase/migrations/024_wire_break_guard.sql`) (+12 more)

### Community 46 - "analytics-and-reports.test.ts"
Cohesion: 0.16
Nodes (15): MiniSparkline(), SparklineTrendsPanel(), SortKey, buildStonePerformanceMatrix(), inferSlabThicknessMm(), snapThicknessMm(), STANDARD_THICKNESSES, StoneMatrixBlockInput (+7 more)

### Community 47 - "public.operations"
Cohesion: 0.18
Nodes (28): public.data_checks, public.operation_details, public.operation_steps, public.operation_stones, public.operation_wire, public.operations, public.settings, public.stones (+20 more)

### Community 48 - "downtime/page.tsx"
Cohesion: 0.19
Nodes (19): DowntimeChart(), ParetoChartPanel(), ParetoDatasetTab, DowntimePage(), dynamic, metadata, OperationDetailPage(), buildDefectAndAbortPareto() (+11 more)

### Community 49 - "AiAgentWorkspace"
Cohesion: 0.14
Nodes (9): AiAgentWorkspace(), handleDeleteConversation(), handleNewChat(), renderFormattedText(), ALERT_CLASS, EvidenceCard(), TONE_CLASS, MemoryDrawer() (+1 more)

### Community 50 - "public.rename_operation_id"
Cohesion: 0.11
Nodes (14): public.quality_records, idx_operation_stops_op_id, public.operation_stops, trg_audit_operation_stops, idx_op_telem_summary_computed_at, public.operation_telemetry_summary, idx_live_telem_buffer_op_ts, idx_wire_guard_events_machine_triggered (+6 more)

### Community 51 - "WireCut OS — AI Agent Module (Manager Analyst & Supabase Memory) Design"
Cohesion: 0.09
Nodes (24): Task 2: Provider Resolution & Read-Only Supabase Domain Tools, 10. Verification & What's Left to the Builder, 1. Intent & Why, 2. Goals, Non-Goals & Anti-Goals, 3. Approaches Considered, 5.1 `public.ai_conversations`, 5.2 `public.ai_messages`, 5.3 `public.ai_memory_notes` (+16 more)

### Community 52 - "dependencies"
Cohesion: 0.06
Nodes (31): dependencies, ai@^6.0.340, @ai-sdk/anthropic@^3.0.146, @ai-sdk/google@^3.0.152, @ai-sdk/openai@^3.0.147, class-variance-authority@^0.7.1, clsx@^2.1.1, lucide-react@^1.73.0 (+23 more)

### Community 53 - "devDependencies"
Cohesion: 0.07
Nodes (32): eslintConfig, devDependencies, eslint@^9, eslint-config-next@16.4.6, @playwright/test@^1.65.1, tailwindcss@4.3.3, @tailwindcss/postcss@^4.3.5, @tailwindcss/turbopack@4.3.3 (+24 more)

### Community 54 - "3. Reference"
Cohesion: 0.07
Nodes (27): 1. Your Job, 2. The Workflow, 3. Reference, 4. Fix Tool Issues Upstream, Agent directives, Claude Code Overlay, Commit tracking, Desloppify (+19 more)

### Community 55 - "MachinesShiftsTabs.tsx"
Cohesion: 0.31
Nodes (15): createPlantHolidayAction(), deleteMachineAction(), deletePlantHolidayAction(), deleteWorkShiftAction(), emptyToUndef(), revalidateAllDashboard(), updateScheduleConfigAction(), upsertMachineAction() (+7 more)

### Community 56 - "DashboardShell.tsx"
Cohesion: 0.13
Nodes (26): applyThemeToDocument(), ThemeContext, ThemeContextValue, ThemeMode, ThemeProvider(), AlertCenterDrawer(), handleRestoreAll(), handleSnooze() (+18 more)

### Community 57 - "014_platform_settings.sql"
Cohesion: 0.14
Nodes (15): idx_plant_holidays_active_dates, idx_plant_holidays_machine_code, idx_settings_updated_by, public.calc_offshift_excluded_hours(), public.machines, public.plant_holidays, trg_audit_machines, trg_audit_plant_holidays (+7 more)

### Community 58 - "compilerOptions"
Cohesion: 0.11
Nodes (18): compilerOptions, allowJs, esModuleInterop, incremental, isolatedModules, jsx, lib, module (+10 more)

### Community 59 - "OperatorsDirectoryPanel.tsx"
Cohesion: 0.25
Nodes (14): deleteOperatorDirectoryAction(), OperatorActionResult, upsertOperatorDirectoryAction(), OperatorProfileEditor(), handleDelete(), handleProfileEditSubmit(), OperatorProfileEditorProps, OperatorsDirectoryPanel() (+6 more)

### Community 60 - "safeAction"
Cohesion: 0.11
Nodes (32): addAliasSchema, addStoneAliasResultAction(), createStoneResultAction(), createStoneSchema, deleteStoneAction(), mergeStonesAction(), parseAliasList(), revalidateStonePaths() (+24 more)

### Community 61 - "Full Arabic Translation, RTL Support & Header Language Switcher — Design Spec"
Cohesion: 0.12
Nodes (15): 1. Intent & Why, 2. Goals, Non-Goals & Anti-Goals, 3. Constraints, 4. Approaches Considered, 5.1 Locale Resolution & Precedence, 5.2 Core i18n Module (`lib/i18n/`), 5.3 Client Context & Header Switcher (`app/components/`), 5.4 RTL CSS & Layout Updates (+7 more)

### Community 62 - "BenchmarkingWorkbench.tsx"
Cohesion: 0.19
Nodes (11): BenchmarkCostInput, BenchmarkOpInput, BenchmarkShiftLogInput, BenchmarkSummaryInput, computeBenchmarkingSuite(), MachineBenchmarkRow, mean(), OperatorBenchmarkRow (+3 more)

### Community 63 - "wire-break-calibration.ts"
Cohesion: 0.21
Nodes (19): Task 4: Historical Pre-Break Forensics & Calibration Engine (`lib/analytics/wire-break-calibration.ts`), calibratePair(), CalibrationBreakInput, CalibrationOperationTelemetry, ChannelCalibrationStat, clamp(), computeWireBreakCalibration(), extractPreBreakWindow() (+11 more)

### Community 64 - "alert-center.ts"
Cohesion: 0.22
Nodes (15): Task 6: Global Realtime STOP Banner, Wallboard Realtime Upgrade & Alert Center Integration, AlertCategory, AlertSeverity, AlertSummaryCounts, buildSmartAlerts(), CATEGORY_RANK, SmartAlertFeed, SEVERITY_RANK (+7 more)

### Community 65 - "ingest/route.ts"
Cohesion: 0.13
Nodes (22): checkRateLimit(), ingestOptionsSchema, isBinaryOrGarbage(), POST(), processSingleCsvText(), Task 4: Wire Cleaned Machine Log & `.xlsx` / `.txt` Support into API Routes & UI, 5.5 UI & API Updates, 3.1 Supported Formats (+14 more)

### Community 66 - "lean.ts"
Cohesion: 0.05
Nodes (61): FiveSTab(), handleDelete(), handleSubmit(), PILLARS, FISHBONE_6M, KAIZEN_CATEGORIES, KaizenTab(), handleCreate() (+53 more)

### Community 67 - "WireCut OS — Financial & Business Logic Specification"
Cohesion: 0.12
Nodes (16): 1.1 Block Dimensions & Slab Area (`operation_stones`), 1.2 Cutting Duration & Productivity (`operation_kpis`), 1. Core Geometric & Production Logic, 2.1 Wire Consumption (`operation_steps_calc` & `operation_kpis`), 2.2 Roller Groove Wear (`roller_groove_kpis`), 2. Diamond Wire & Roller Groove Wear Logic, 4. Differentiated Downtime & Utilization Model, 5.1 Cost Parameters (`public.cost_inputs`) (+8 more)

### Community 68 - "kpi.ts"
Cohesion: 0.11
Nodes (19): EnergyTrendChart(), StoneSpeedChart(), WireEfficiencyChart(), DashboardAnalyticsSuite(), DataQualityPageProps, dynamic, metadata, dynamic (+11 more)

### Community 69 - "ModulesSystemTabs.tsx"
Cohesion: 0.20
Nodes (14): isSafePublicWebhookUrl(), resetSettingsSectionAction(), testWebhookAction(), updateModulesAndIntegrationsAction(), upsertAlertRuleFromSettingsAction(), AlertRuleRow, AlertRuleRowForm(), AuditEventRow (+6 more)

### Community 72 - "README.md"
Cohesion: 0.12
Nodes (16): 1. What It Does & Why It Matters, 2. Screenshots, 4. CSV & PLC Ingestion Pipeline (`/api/ingest`), 6. Dashboard Modules & API Routes, 7. Access Control, Security & Operations, 8. Local Setup & Verification, API Endpoints (`app/api/`), Contents (+8 more)

### Community 73 - "engine.ts"
Cohesion: 0.16
Nodes (12): AiAgentPage(), Review Focus, Task 3: Bilingual Deterministic Analyst & Dual-Mode Agent Engine, Task 5: Navigation, Platform Config & Bilingual i18n Wiring, AgentTurnOutput, runAiAgentTurn(), RunAiAgentTurnParams, hasKey() (+4 more)

### Community 74 - "013_shifts_and_operator_logs.sql"
Cohesion: 0.27
Nodes (14): idx_op_operator_shifts_created_by, idx_op_operator_shifts_op_id, idx_op_operator_shifts_operator_id, idx_op_operator_shifts_operator_name, idx_op_operator_shifts_shift_code, idx_operators_active_name, idx_operators_default_shift, public.operation_operator_shifts (+6 more)

### Community 75 - "test-ingest.ts"
Cohesion: 0.15
Nodes (12): detectedOps, detectedSteps, opsCsv, opsCsvPath, opsResult, stepsCsv, stepsCsvPath, stepsResult (+4 more)

### Community 76 - "WireCut OS — System Architecture & Technical Specification"
Cohesion: 0.14
Nodes (13): 1. Executive Summary & Business Utility, 2. High-Level Architecture, 4.1 Migrations History, 4.2 Authoritative SQL KPI Views (12 Views), 4. Database Schema & SQL KPI Views (`supabase/migrations/`), 5.1 Dashboard Pages (`app/dashboard/`), 5.2 API Endpoints (`app/api/`), 5. Application Modules & Route Map (+5 more)

### Community 77 - "Operator Roller Groove Sheet (`/dashboard/groove-sheet`) — Design Specification"
Cohesion: 0.14
Nodes (13): 1. Intent & Why, 2. Goals, Non-Goals & Anti-Goals, 3. Approaches Considered, 4. Database & Permission Design (`020_groove_sheet_operator_log.sql`), 5. UI & Interaction Design, 6. Calls Made by Assistant (For Your Review), Anti-Goals, Goals (+5 more)

### Community 78 - "Roller & Groove Full Control (4-Drum × 736-Groove × 6-Set Centered-Block System)"
Cohesion: 0.14
Nodes (13): 1. Intent & Why, 2. Goals, Non-Goals & Anti-Goals, 3. Approaches Considered, 4.1 Mathematical Model (`lib/roller-groove-map.ts`), 4.2 Database Migration (`supabase/migrations/026_roller_groove_full_control.sql`), 4.3 UI & Integration, 4. Technical Design, 5. Verification Plan (+5 more)

### Community 79 - "008_architecture_hardening.sql"
Cohesion: 0.19
Nodes (9): public.order_allocations, idx_upload_batches_actor_created, public.apply_inventory_movement(), public.check_order_allocation_capacity(), public.record_audit_log(), public.sync_slab_factor_to_stones(), trg_apply_inventory_movement, trg_check_order_allocation_capacity (+1 more)

### Community 80 - "WireCut OS — Commercial & Engineering Proposal | بربوزال تجاري وهندسي"
Cohesion: 0.15
Nodes (12): 1. Executive Summary | الملخص التنفيذي, 2. Operational Pain Points & Business Impact | التحديات التشغيلية والأثر المالي, 3. Engineering Architecture & Technical Stack | البنية الهندسية والتقنية, 4.1 Slab Area & Production Yield | معادلة المساحة والإنتاجية, 4.2 Costing Engine (`operation_cost_kpis`) | محرك التكلفة لكل عملية, 4. Financial & Unit-Economics Model | النموذج المالي ومنطق الحسابات, 5. Complete Module Scope | نطاق وحدات النظام الكامل, 6. Commercial Value & Expected ROI | القيمة التجارية والعائد المتوقع (+4 more)

### Community 81 - "live-telemetry-agent.mjs"
Cohesion: 0.29
Nodes (10): addDaysYmd(), localYmd(), parseHmsToSec(), parseLiveCsvSnapshot(), parseNum(), findNewestCsv(), parseCliArgs(), postBatch() (+2 more)

### Community 82 - "5. Detailed Design Decisions"
Cohesion: 0.12
Nodes (16): Cleaned Machine Log Output & Operator Process Notes Implementation Plan, Global Constraints, 1. Intent & Why, 2. Goals, Non-Goals & Anti-Goals, 3. Constraints, 4. Approaches Considered, 5.1 `lib/clean.ts` — Excel Fractional Time Enhancement, 5.2 `lib/xlsx-reader.ts` — Zero-Dependency `.xlsx` to CSV Converter (+8 more)

### Community 83 - "trends.ts"
Cohesion: 0.24
Nodes (11): buildDelta(), computePeriodComparisons(), buildSparklines(), makeComparison(), PeriodBucketStats, PeriodMetricDelta, SparkPoint, summarizeBucket() (+3 more)

### Community 84 - "ReadabilityToggle.tsx"
Cohesion: 0.25
Nodes (10): BADGES, getServerSnapshot(), getSnapshot(), listeners, ORDER, ReadabilityToggle(), cycleScale(), setTextScale() (+2 more)

### Community 85 - "Operations Explorer Workspace — Design Spec"
Cohesion: 0.18
Nodes (10): 1. Intent & Why, 2. Goals, Non-Goals, and Anti-Goals, 3. Approaches Considered, 4. Architecture & Component Structure, 5. Decisions Made (Builder Calls), Anti-Goals, Goals, Non-Goals (+2 more)

### Community 86 - "deterministic.ts"
Cohesion: 0.25
Nodes (8): AgentIntent, buildFollowUps(), detectIntentAndParams(), extractDaysOverride(), inferMemoryCategory(), ParsedIntent, summarizeToolResult(), MemoryCategory

### Community 87 - "scripts"
Cohesion: 0.20
Nodes (10): scripts, build, dev, lint, seed:logs, start, test, test:e2e (+2 more)

### Community 88 - "023_lean_manufacturing_suite.sql"
Cohesion: 0.24
Nodes (13): idx_andon_calls_machine, idx_andon_calls_status_created, idx_five_s_audits_created, idx_kaizen_actions_status, idx_smed_changeovers_created, public.andon_calls, public.five_s_audits, public.kaizen_actions (+5 more)

### Community 89 - "ActiveSawCards.tsx"
Cohesion: 0.28
Nodes (6): TabsContent, TabsList, TabsTrigger, PlanVsActualRow, @radix-ui/react-tabs@^1.2.1, @radix-ui/react-tabs

### Community 90 - "forecasts.ts"
Cohesion: 0.36
Nodes (7): addDaysIso(), computePlantForecasts(), MonthlyOutputForecast, OrderEtaForecastRow, WireStockForecast, forecastExponentialSmoothing(), ForecastPoint

### Community 91 - "@supabase/supabase-js"
Cohesion: 0.28
Nodes (7): @supabase/supabase-js@^2.109.0, papaparse, @supabase/supabase-js, loadEnvLocal(), run(), loadEnvLocal(), verifyAndSetSimplePasswords()

### Community 92 - "BenchmarkingWorkbench.tsx"
Cohesion: 0.22
Nodes (9): computePredictiveMaintenance(), linearSlopePerDay(), MotorHealthPoint, MotorPredictiveForecast, PredictiveMaintenanceSummary, PredictiveRisk, TelemetrySummaryTrendInput, recharts@^3.10.1 (+1 more)

### Community 93 - "kpi-scorecard.ts"
Cohesion: 0.25
Nodes (8): computeExecutiveScorecard(), computeSpcAndCpk(), ScorecardCostRow, ScorecardOpRow, ScorecardOrderRow, ScorecardQualityRow, ScorecardWorkOrderRow, SpcSummary

### Community 94 - "WireCut OS — Production Operations & Security Runbook"
Cohesion: 0.25
Nodes (7): 1. Environment Variables (`lib/env.ts`), 2. Database Migrations (`supabase/migrations/`), 3. Role-Based Access Control (RBAC & RLS Matrix), 4. Storage Policy & Raw File Retention, 5. Security Headers & Bundle Verification, 6. Backups, Monitoring & Recovery, WireCut OS — Production Operations & Security Runbook

### Community 95 - "OperatorShiftForm.tsx"
Cohesion: 0.12
Nodes (24): PreCutChecklist(), EnrichedShiftLog, OperatorLogWorkspace(), nowDatetimeLocal(), OperationChoice, OperatorShiftForm(), applyFixedShiftPreset(), handleStartChange() (+16 more)

### Community 96 - "016_block_yard_slabs_and_or.sql"
Cohesion: 0.27
Nodes (12): idx_operation_stones_raw_block_id, idx_or_runs_module_created, idx_raw_blocks_status, idx_raw_blocks_stone_id, idx_slab_bundles_operation_id, idx_slab_bundles_status, idx_slab_bundles_stone_id, public.or_runs (+4 more)

### Community 97 - "test-machine.ts"
Cohesion: 0.29
Nodes (6): activeSteps, csvText, logPath, result, sumStepLineCost, sumStepTimeMin

### Community 99 - "operations/[id]/page.tsx"
Cohesion: 0.10
Nodes (25): RecipeAdherenceChart(), StepComparisonChart(), TOOLTIP_STYLE, QuickStopClassifier(), handleBulkClassify(), handleQuickTap(), addOperationStopAction(), addStopSchema (+17 more)

### Community 100 - "[template]/print/page.tsx"
Cohesion: 0.12
Nodes (26): bi(), BilingualHeading(), BilingualReportLayout(), PrintSvgBarChart(), getStatusOptions(), ReportPrintToolbar(), dynamic, generateMetadata() (+18 more)

### Community 104 - "Roller & Groove Management Module Implementation Plan"
Cohesion: 0.50
Nodes (3): Global Constraints, Review Focus, Roller & Groove Management Module Implementation Plan

### Community 105 - "public.offline_sync_receipts"
Cohesion: 0.83
Nodes (3): idx_offline_sync_receipts_created_at, idx_offline_sync_receipts_user_id, public.offline_sync_receipts

### Community 106 - "LocaleProvider.tsx"
Cohesion: 0.11
Nodes (31): applyLocaleToDocument(), defaultPicker, defaultTranslator, LocaleContext, LocaleContextValue, LocaleProvider(), readCookieLocale(), writeCookieLocale() (+23 more)

### Community 108 - "DowntimeExplorer.tsx"
Cohesion: 0.20
Nodes (18): DowntimeExplorer(), handleClassify(), openItem(), renderItem(), startRapidTriage(), DowntimeExplorerProps, DEFAULT_DOWNTIME_FILTERS, DowntimeExplorerItem (+10 more)

### Community 113 - "5. Database Schema, Migrations & SQL Views"
Cohesion: 0.67
Nodes (3): 12 SQL KPI Views (`security_invoker = true`), 5. Database Schema, Migrations & SQL Views, Migrations (`supabase/migrations/`)

### Community 115 - "WallboardClient.tsx"
Cohesion: 0.21
Nodes (9): dynamic, metadata, WallboardAndonCall, WallboardClient(), toggleWallboardSound(), WallboardKpiTile, WallboardSawCard, RagStatus (+1 more)

### Community 122 - "GrooveSheetClient"
Cohesion: 0.20
Nodes (13): DowntimeReasonForm(), handleSubmit(), queueOffline(), GrooveSheetClient(), handleAssignGroove(), handleDeleteDemo(), handleMarkWorn(), handleQuickAddSubmit() (+5 more)

### Community 124 - "useLocale"
Cohesion: 0.13
Nodes (13): useLocale(), DashboardError(), PmRowActions(), PmScheduleTable(), usePmToast(), RemoveBatchButton(), Global Constraints, Operator Roller Groove Sheet Implementation Plan (+5 more)

### Community 129 - "index.ts"
Cohesion: 0.17
Nodes (14): AI_AGENT_AR, AI_AGENT_EN, NAV_AR, NAV_EN, AR_DICTIONARY, CONDITION_AR, DAYS_AR, DAYS_EN (+6 more)

### Community 130 - "3. Energy & Machine Health Logic"
Cohesion: 0.67
Nodes (3): 3.1 Electrical Energy Intensity (`operation_kpis`), 3.2 PLC Telemetry & Plan-vs-Actual (`machine_health_kpis`, `plan_vs_actual`), 3. Energy & Machine Health Logic

### Community 133 - "fmt"
Cohesion: 0.14
Nodes (31): PrintToolbar(), BlockCompareModal(), BlockInspectorDrawer(), BundleInspectorDrawer(), BlockYardExplorer(), blockStatusStyle(), renderBlockItem(), renderBundleItem() (+23 more)

## Knowledge Gaps
- **16 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `next` connect `requireRole` to `supabase/server.ts`, `useToast`, `createL`, `OperationKpiRow`, `fmt`, `ai-agent/types.ts`, `Header.tsx`, `WiresExplorer.tsx`, `SettingsWorkbench.tsx`, `tools.ts`, `Sidebar.tsx`, `vitest`, `GrooveSheetClient.tsx`, `createUserServerClient`, `IntelligenceHubClient.tsx`, `CompanyAppearanceTabs.tsx`, `wire-guard/page.tsx`, `groove-intelligence.ts`, `OrdersExplorer.tsx`, `offline-queue.ts`, `UploadClientForm.tsx`, `dashboard/page.tsx`, `orders/actions.ts`, `BlockYardExplorer.tsx`, `settings/actions.ts`, `BlockYardPanels.tsx`, `dependencies`, `devDependencies`, `MachinesShiftsTabs.tsx`, `DashboardShell.tsx`, `OperatorsDirectoryPanel.tsx`, `safeAction`, `ingest/route.ts`, `lean.ts`, `kpi.ts`, `ModulesSystemTabs.tsx`, `next.config.ts`, `ActiveSawCards.tsx`, `BenchmarkingWorkbench.tsx`, `OperatorShiftForm.tsx`, `operations/[id]/page.tsx`, `[template]/print/page.tsx`, `LocaleProvider.tsx`, `DowntimeExplorer.tsx`, `WallboardClient.tsx`, `GrooveSheetClient`, `useLocale`?**
  _High betweenness centrality (0.096) - this node is a cross-community bridge._
- **Are the 11 inferred relationships involving `createUserServerClient()` (e.g. with `30-Second Orientation` and `Task 4: Server Actions for Roller Drums, Groove Sets & Service Events`) actually correct?**
  _`createUserServerClient()` has 11 INFERRED edges - model-reasoned connections that need verification._
- **Should `supabase/server.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.13852813852813853 - nodes in this community are weakly interconnected._
- **Why does `createUserServerClient()` connect `createUserServerClient` to `supabase/server.ts`, `requireRole`, `useToast`, `createL`, `OperationKpiRow`, `fmt`, `ai-agent/types.ts`, `WiresExplorer.tsx`, `Header.tsx`, `SettingsWorkbench.tsx`, `roller-groove-map.ts`, `GrooveSheetClient.tsx`, `IntelligenceHubClient.tsx`, `CompanyAppearanceTabs.tsx`, `wire-guard/page.tsx`, `groove-intelligence.ts`, `OrdersExplorer.tsx`, `dashboard/page.tsx`, `orders/actions.ts`, `BlockYardExplorer.tsx`, `settings/actions.ts`, `BlockYardPanels.tsx`, `downtime/page.tsx`, `WireCut OS — AI Agent Module (Manager Analyst & Supabase Memory) Design`, `MachinesShiftsTabs.tsx`, `OperatorsDirectoryPanel.tsx`, `safeAction`, `lean.ts`, `kpi.ts`, `ModulesSystemTabs.tsx`, `engine.ts`, `WireCut OS — Production Operations & Security Runbook`, `OperatorShiftForm.tsx`, `operations/[id]/page.tsx`, `[template]/print/page.tsx`, `WallboardClient.tsx`?**
  _High betweenness centrality (0.094) - this node is a cross-community bridge._
- **Are the 12 inferred relationships involving `useLocale()` (e.g. with `Task 3: Main Production Dashboard & All 8 Dashboard Subcomponents` and `Task 4: Production Section Modules (7 Routes + Forms + Print Sheet)`) actually correct?**
  _`useLocale()` has 12 INFERRED edges - model-reasoned connections that need verification._
- **Should `requireRole` be split into smaller, more focused modules?**
  _Cohesion score 0.06593406593406594 - nodes in this community are weakly interconnected._
- **Why does `useLocale()` connect `useLocale` to `supabase/server.ts`, `requireRole`, `useToast`, `createL`, `OperationKpiRow`, `fmt`, `ai-agent/types.ts`, `Header.tsx`, `WiresExplorer.tsx`, `SettingsWorkbench.tsx`, `Sidebar.tsx`, `roller-groove-map.ts`, `GrooveSheetClient.tsx`, `createUserServerClient`, `OptimizationWorkbench.tsx`, `IntelligenceHubClient.tsx`, `CompanyAppearanceTabs.tsx`, `wire-guard/page.tsx`, `groove-intelligence.ts`, `OrdersExplorer.tsx`, `offline-queue.ts`, `UploadClientForm.tsx`, `ReportsCatalogClient`, `dashboard/page.tsx`, `orders/actions.ts`, `telemetry-summary.ts`, `BlockYardExplorer.tsx`, `BlockYardPanels.tsx`, `ToastProvider.tsx`, `analytics-and-reports.test.ts`, `downtime/page.tsx`, `AiAgentWorkspace`, `MachinesShiftsTabs.tsx`, `DashboardShell.tsx`, `OperatorsDirectoryPanel.tsx`, `safeAction`, `Full Arabic Translation, RTL Support & Header Language Switcher — Design Spec`, `lean.ts`, `kpi.ts`, `ModulesSystemTabs.tsx`, `ReadabilityToggle.tsx`, `Operations Explorer Workspace — Design Spec`, `ActiveSawCards.tsx`, `BenchmarkingWorkbench.tsx`, `OperatorShiftForm.tsx`, `operations/[id]/page.tsx`, `[template]/print/page.tsx`, `LocaleProvider.tsx`, `DowntimeExplorer.tsx`, `WallboardClient.tsx`, `GrooveSheetClient`?**
  _High betweenness centrality (0.087) - this node is a cross-community bridge._