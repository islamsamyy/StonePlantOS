# Operator Roller Groove Sheet (`/dashboard/groove-sheet`) — Design Specification

**Date:** 2026-12-05
**Status:** Draft — awaiting user approval
**Target App:** WireCut OS (`d:\maddi marbl\maadi`)

---

## 1. Intent & Why

Machine operators currently maintain a paper log sheet (`1号线锯罗拉记录表`) taped next to each multi-wire saw to track which roller groove (`1..N`) is used on every cut, how many slabs were cut, which stone/block type was processed, and—most critically—which grooves have worn out and must no longer be used (marked by drawing a thick blue vertical marker line from the failure cut all the way down to the bottom of the sheet).

Digitizing this exact sheet inside WireCut OS eliminates paper loss and double-entry, gives every shift an instant live view of remaining usable grooves, and keeps the existing Roller & Groove Management analytics (`/dashboard/grooves`) and Operations database (`operations` / `operation_details`) automatically synchronized.

---

## 2. Goals, Non-Goals & Anti-Goals

### Goals
- Provide a clean, fast, shop-floor-friendly **matrix sheet** mirroring the paper form:
  - Header: Machine selector, mounted Roller Drum serial & diameter (e.g., `320 Ø`), groove count (`1..N`), active vs worn summary, and Print button.
  - Rows: Cut / Operation numbers in ascending order (just like `117, 118, ...` on the paper sheet), pulled directly from `operations` for the selected machine (defaulting to the current regroove cycle or latest 40 cuts, with "Show more").
  - Groove columns `1..N`: Single click/tap to check (`✓`) the groove used for that cut, immediately saving to `operation_details.groove_set` (which automatically links `roller_drum_id` and `groove_set_id` via existing trigger `trg_resolve_operation_groove_links`).
  - **Blue "Worn / خلاص" vertical marker**: Marking a groove as worn at a specific cut draws a continuous blue vertical stripe from that cut all the way down to the bottom of the sheet, locks that groove column for subsequent rows, updates `roller_groove_sets.status = 'worn'`, and logs an `inspection` event in `roller_groove_events`.
  - Right-side columns: **Slabs** (displaying per-block counts like `88 / 24` when multiple blocks were cut in one operation) and **Block / Stone Type** (e.g., `S.E`, `Italian Carrara`, `Daino`).
  - **Quick-Add Cut Row**: Operators can add a new cut directly from the bottom of the sheet if the operation hasn't been entered yet (creating real `operations`, `operation_details`, and `operation_stones` rows).
- Full Arabic / English bilingual support (`createL` / `LocaleProvider`) and RTL/LTR layout compatibility.
- Print-ready styling so supervisors can print a clean copy if ever needed.

### Non-Goals
- Replacing `/dashboard/grooves` (management analytics, coating wear, cost amortization, drum mounting/regrooving remain there).
- Full cutting-step telemetry or wire tension entry (handled in `/dashboard/upload` and `/dashboard/operations`).

### Anti-Goals
- Cluttering the operator's screen with financial KPIs, charts, or multi-step wizard dialogs.
- Allowing operators to delete operations or alter regrooving/recoating financial records.

---

## 3. Approaches Considered

1. **Dedicated Operator Page `/dashboard/groove-sheet` *(Chosen)***
   - Added to the Production section of the sidebar (next to `/dashboard/operator-log`), with quick-access buttons from `/dashboard/grooves` and `/dashboard/operator-log`.
   - **Pros:** Fast, uncluttered, tablet/mobile-friendly shop-floor UX; clean print layout; zero visual noise from admin analytics.
   - **Trade-offs:** Adds one navigation entry under Production.
2. **Tab inside `/dashboard/grooves` *(Rejected)***
   - **Pros:** Keeps all groove features under one URL.
   - **Trade-offs:** `/dashboard/grooves` loads heavy fleet-wide cost/quality analytics and management forms, making it slower and noisier for operators standing at the machine.

---

## 4. Database & Permission Design (`020_groove_sheet_operator_log.sql`)

### Schema Extensions
1. **`public.roller_groove_sets`**: Add three nullable columns to record exactly where the blue vertical worn line begins:
   - `worn_at_operation_id bigint REFERENCES public.operations(id) ON DELETE SET NULL`
   - `worn_at timestamp without time zone`
   - `worn_by text`
2. **Views**: Append `worn_at_operation_id`, `worn_at`, `worn_by` to the end of `public.roller_groove_set_kpis` and `public.roller_groove_kpis` (preserving all existing column positions/names).
3. **Reset on Regroove / Recoat**: Update `public.log_roller_groove_event` so `regroove` and `recoat` events automatically clear `worn_at_operation_id = NULL`, `worn_at = NULL`, `worn_by = NULL` along with setting `status = 'active'`.

### RLS-Safe RPCs (Operator Empowerment with Guardrails)
Currently, `roller_groove_sets` only allows `admin` and `supervisor` to `UPDATE`. To let operators safely mark a groove as worn without opening broad `UPDATE` permissions on `roller_groove_sets`:
- **`public.mark_groove_set_worn(p_groove_set_id bigint, p_operation_id bigint DEFAULT NULL, p_performed_by text DEFAULT NULL, p_notes text DEFAULT NULL)`** (`SECURITY DEFINER`):
  - Allowed roles: `admin`, `supervisor`, `operator`.
  - Sets `status = 'worn'`, `worn_at_operation_id = p_operation_id`, `worn_at = now()`, `worn_by = ...`, and appends an `inspection` row to `roller_groove_events` (cost `0`) for full auditability.
- **`public.reopen_groove_set(p_groove_set_id bigint, p_performed_by text DEFAULT NULL, p_notes text DEFAULT NULL)`** (`SECURITY DEFINER`):
  - Allowed roles: `admin` and `supervisor` anytime; **`operator` only within 15 minutes of `worn_at`** (allows quick undo of an accidental tap while preserving supervisor control over worn grooves). *(My call — confirm or adjust if you prefer supervisor-only or unlimited operator undo.)*
  - Resets `status = 'active'`, `worn_at_operation_id = NULL`, `worn_at = NULL`, `worn_by = NULL`, and logs an `inspection` event.

---

## 5. UI & Interaction Design

### Page Structure (`/dashboard/groove-sheet`)
- **Top Bar**:
  - Machine selector dropdown (defaults to the first machine with a mounted drum, or `?machine=MWS-01`).
  - Mounted Drum info strip: Serial, Diameter (`320 Ø`), Pitch/Thickness, and live groove availability badge (e.g., `2 / 7 متاح`).
  - Action buttons: `+ قصة سريعة` (scrolls to / focuses quick-add row), `طباعة` (Print), and link to `إدارة الرولر` (`/dashboard/grooves`).
- **Interactive Matrix Grid**:
  - **Column Headers**: `رقم القصة` | `1` .. `N` (each showing usage count `used/max`, active/worn indicator, and header menu to mark worn / reopen) | `الطاولات` | `نوع البلوك`.
  - **Cell Interactions**:
    - Empty active cell → click to set `✓` (immediately calls server action `setOperationGrooveAction` with optimistic feedback).
    - Checked cell (`✓`) → click to open compact popover with:
      - `تعليم الجروف باظ من هنا (أزرق)` (Mark worn from this cut)
      - `إلغاء الصح` (Clear groove selection)
    - Worn groove cells (from `worn_at_operation_id` downward, or all rows if marked worn without a specific cut) → rendered with a continuous **thick blue vertical bar (`bg-blue-600`)** + subtle blue column shading (`bg-blue-500/10`), disabled from new selection, with a rounded blue start cap on the failure row.
  - **Slabs & Block Type Cells**:
    - Shows per-block slabs joined by ` / ` (e.g. `88 / 24`) and stone names joined by ` / ` (e.g. `Daino / S.E`), with click-to-open link on the Cut # to `/dashboard/operations/[id]`.
- **Quick-Add Row (Bottom of Sheet)**:
  - Pre-fills next Cut # (`max(id) + 1`).
  - Lets operator pick an active Groove # (worn grooves disabled), enter Slabs (e.g. `90` or `88/24`), pick/type Stone name(s) (with autocomplete from `stones` table), and press Enter / Save.
  - Creates real `operations` (status `running` or `completed` — defaults to `completed` with current Cairo timestamp), `operation_details` (with `groove_set` & `operator_start`), and `operation_stones` rows.

---

## 6. Calls Made by Assistant (For Your Review)
1. **Undo / Reopen rule**: Supervisors and admins can reopen any worn groove anytime; operators can undo an accidental "worn" mark within 15 minutes.
2. **Default row ordering**: Ascending by Cut # (oldest at top, newest at bottom, with the Quick-Add row at the bottom) so the blue vertical line flows downward naturally just like the paper sheet.
3. **Multi-block input syntax**: Typing `88/24` in the Slabs field and `Daino / S.E` in the Block Type field automatically splits into 2 `operation_stones` rows linked to that operation.
