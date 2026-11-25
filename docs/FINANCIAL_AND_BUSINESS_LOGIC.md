# WireCut OS — Financial & Business Logic Specification

> **System:** Marbelila / Maadi Marble Multi-Wire Diamond Saw Operations (`MWS-01`)  
> **Source of Truth:** PostgreSQL Views (`supabase/migrations/001_schema.sql` – `012_friday_downtime_logic.sql`) & `lib/kpi.ts`  
> **Design Principle:** *SQL-First Single Source of Truth* — all production, wear, downtime, energy, and unit-cost formulas are computed in PostgreSQL `security_invoker = true` views so every dashboard card, table, and CSV export is mathematically identical.

---

## 1. Core Geometric & Production Logic

### 1.1 Block Dimensions & Slab Area (`operation_stones`)
Each raw marble block cut in an operation is recorded in `public.operation_stones` with dimensions in millimeters (`length_mm`, `width_mm`, `height_mm`), slab count (`slabs`), and the plant's authoritative `slab_factor` (default **`52`**, updated from `53` in `007_update_slab_factor_52.sql`).

* **Unit Normalization (`lib/clean.ts`):**
  * Operator inputs in centimeters (e.g. `288`, `193`) or with unit suffixes (`2500mm`, `272,5`, Arabic-Indic numerals `٠-٩`) are normalized to millimeters (`mm`).
* **Area Formula (Generated / Computed in SQL):**
  $$\text{Area}\ (m^2) = \frac{L_{mm} \times W_{mm} \times H_{mm} \times \text{slab\_factor}}{1{,}000{,}000{,}000}$$
  Equivalently, with dimensions in meters:
  $$\text{Area}\ (m^2) = L_m \times W_m \times H_m \times 52$$
* **Dynamic Sync Trigger (`008_architecture_hardening.sql`):**
  * Updating `public.settings.slab_factor` fires `trg_sync_slab_factor` (`sync_slab_factor_to_stones()`), automatically synchronizing `operation_stones.slab_factor` across historical and active records.
* **Native PLC Fallback (`006_machine_log_kpi_visibility.sql` & `008_architecture_hardening.sql`):**
  * Native PLC `log.CSV` files do not include stone names or block dimensions, so `operation_kpis` falls back to `machine_jobs.planned_area_m2` and `machine_jobs.max_slices` when `operation_stones` rows are absent.

### 1.2 Cutting Duration & Productivity (`operation_kpis`)
* **Cycle Duration (`hours`):**
  $$\text{hours} = \frac{\text{EXTRACT(EPOCH FROM } (\text{ended\_at} - \text{started\_at}))}{3600}$$
  *(Falls back to `machine_jobs.planned_minutes / 60.0` if `duration_hours` is null/zero.)*
* **Gross Output Rate (`rate_m2_h`):**
  $$\text{Output Rate}\ (m^2/h) = \frac{\text{area\_m2}}{\text{duration\_hours}} \quad (\text{when status} = \text{'completed' and } \text{duration\_hours} > 0)$$
* **Net Active Output Rate (`lib/kpi.ts` — `summarizeOperations`):**
  * Excludes in-operation stoppages (zero-velocity periods from PLC telemetry or `operation_stops` / step overruns) to compute **Active Cutting Hours** and **Net Active Output Rate ($m^2/h$)**.

---

## 2. Diamond Wire & Roller Groove Wear Logic

### 2.1 Wire Consumption (`operation_steps_calc` & `operation_kpis`)
* **Line Consumption (`line_m`):** Sum of wire travel (`cost_line_m` or `machine_cost_line_m`) across all steps in `operation_steps_calc`, falling back to `machine_jobs.planned_line_cost_m` for native PLC logs.
* **Specific Wire Wear (`line_per_m2`):**
  $$\text{Wire Wear}\ (m/m^2) = \frac{\text{line\_m}}{\text{area\_m2}}$$
* **Wire Spool Lifecycle (`wire_kpis`):**
  * Tracks every diamond wire spool (`wires.serial`) across `First use` and `Second use` states (`operation_details.wire_state`), aggregating lifetime `area_m2`, total `line_m` consumed, operation count, and cumulative wear rate ($m/m^2$).
  * **Loop Integrity Check (`loops_diff`):**
    $$\text{loops\_diff} = \text{total\_loops} - \text{total\_slabs}$$
    Flags loop mismatches (`loops_diff != 0`) to catch miscounted slabs or wire-loop anomalies.

### 2.2 Roller Groove Wear (`roller_groove_kpis`)
* The multi-wire saw uses **6 roller groove sets** (`roller_grooves.groove_set` = `1..6`).
* Each groove set tracks `max_uses` (configurable threshold), `manual_offset_uses`, `status`, and `last_inspected_at`.
* **Current Uses Formula:**
  $$\text{current\_uses} = \max(\text{groove\_use\_no}, \text{logged\_operations}) + \text{manual\_offset\_uses}$$
* Aggregates cumulative `total_area_m2` and `total_hours` per groove set to schedule preventive re-grooving before wire tracking degrades cut straightness.

---

## 3. Energy & Machine Health Logic

### 3.1 Electrical Energy Intensity (`operation_kpis`)
* **Meter Delta Calculation (Window Function `LEAD`):**
  * Uses `power_before` on the current operation and `next_power_before` (`LEAD(d.power_before) OVER (PARTITION BY machine_code ORDER BY started_at, id)`) from the subsequent operation:
    $$\text{power\_used\_kwh} = \text{next\_power\_before} - \text{power\_before} \quad (\text{when } > 0)$$
  * **Meter Reset Detection:** `power_meter_reset = (next_power_before < power_before)` prevents negative kWh readings when a meter rolls over or resets.
* **Specific Energy Consumption (`power_per_m2_kwh`):**
  $$\text{Energy Intensity}\ (kWh/m^2) = \frac{\text{power\_used\_kwh}}{\text{area\_m2}}$$

### 3.2 PLC Telemetry & Plan-vs-Actual (`machine_health_kpis`, `plan_vs_actual`)
* **5-Second to 60-Second Downsampling (`lib/machine-log.ts`):**
  * Block C of native PLC `log.CSV` exports 28 sensor channels every 5 seconds. The ETL pipeline aggregates these into 60-second mean buckets stored in `public.telemetry`.
* **Machine Health Aggregation (`machine_health_kpis`):**
  * Computes per-operation averages and peaks for wire tension (A1/A2), feed velocity (`mm/min`), line velocity (`m/s`), motor current/voltage, and spindle/vibration metrics.
* **Plan vs. Actual (`plan_vs_actual`):**
  * Joins PLC `machine_jobs` (`planned_minutes`, `planned_area_m2`, `planned_line_cost_m`, `max_slices`) against actual `operation_kpis` to expose time overruns, wire over-consumption, and slice variances.

---

## 4. Differentiated Downtime & Utilization Model

WireCut OS separates downtime into **three distinct operational categories** (`012_friday_downtime_logic.sql`, `lib/kpi.ts`, `downtime_gaps` SQL view, and `operation_stops` table):

| Category | Source | Rule | Business Meaning |
| :--- | :--- | :--- | :--- |
| **1. In-Operation Stops** | `operation_stops` & 0-velocity telemetry | Velocity = 0 during an active cut, or `actual_hours > calc_time_min/60 + 0.08h` | Unplanned mid-cut stoppages (wire snap, tension fault, power trip, water/slurry check). |
| **2. Machine Rest & Countable Downtime** | `operation_kpis` / `downtime_gaps` (`downtime_before_h`) | $\max(0,\ \text{raw\_gap\_h} - \text{weekend\_excluded\_h})$ (and not manually tagged Holiday/Off-Shift) | Normal inter-block turnaround (unloading slabs, loading next block, wire dressing) and any unplanned non-Friday stoppage (including ≥ 24h weekday breakdowns). |
| **3. Friday Off-Shift & Holidays** | `calc_friday_weekend_excluded_hours()` + `downtime_reasons` | Weekly overlap with **`[Friday 00:00 → Saturday 08:00]`** (32h/week), plus gaps explicitly tagged `"Holiday / Off-Shift"` | Scheduled Friday weekend off-shift and public holidays. An operation ending on Friday (even at `23:59`) accrues `0h` downtime until Saturday `08:00 AM`; if the machine has not started by Saturday `08:00 AM`, downtime begins counting from `08:00 AM` until `started_at`. |
| **4. Timestamp Overlap** | `downtime_gaps` | `gap_hours < 0` (`weekend_excluded_h = 0`) | Data-quality anomaly flagged in `data_checks` for review. |

* **Gross Utilization (%):** Total cutting hours divided by total calendar span (`cutting + all inter-op gaps`).
* **Working Utilization (%):** Total cutting hours divided by working span (`calendar_span - excluded_friday_and_holiday_hours`), excluding Friday off-shift windows and tagged holidays so shift performance is evaluated fairly.

---

## 5. Financial & Unit-Costing Engine (`cost_inputs` & `operation_cost_kpis`)

### 5.1 Cost Parameters (`public.cost_inputs`)
Cost parameters can be defined **globally** (`stone_id IS NULL`) and overridden **per stone type** (`stone_id = <id>`):

| Parameter | Column | Default Value | Unit |
| :--- | :--- | :---: | :--- |
| **Diamond Wire Price** | `wire_price_per_m` | `18.50` | `$/m` |
| **Electricity Tariff** | `electricity_price_per_kwh` | `0.14` | `$/kWh` |
| **Direct Labor Rate** | `labour_rate_per_h` | `32.00` | `$/h` |
| **Machine Depreciation & Overhead** | `depreciation_per_h` | `45.00` | `$/h` |
| **Target Selling Price** | `selling_price_per_m2` | `68.00` | `$/m²` |

### 5.2 Area-Weighted Stone Cost Resolution (`008_architecture_hardening.sql`)
When a single cutting operation processes multiple blocks of different stone types in `operation_stones`, `operation_cost_kpis` computes an **area-weighted effective rate** for each cost component:
$$r_{\text{eff}} = \frac{\sum_{i} \left(\text{area}_{i} \times \text{COALESCE}(\text{ci}_i.\text{rate}, \text{dc}.\text{rate}, \text{default})\right)}{\sum_{i} \text{area}_{i}}$$

### 5.3 Per-Operation Financial Formulas (`operation_cost_kpis`)
1. **Wire Cost:**
   $$\text{wire\_cost} = \text{COALESCE}(\text{line\_m}, 0) \times r_{\text{eff, wire}}$$
2. **Power Cost:**
   $$\text{power\_cost} = \text{COALESCE}(\text{power\_used\_kwh}, 0) \times r_{\text{eff, elec}}$$
3. **Labor Cost:**
   $$\text{labour\_cost} = \text{COALESCE}(\text{hours}, 0) \times r_{\text{eff, labour}}$$
4. **Depreciation & Overhead Cost:**
   $$\text{depreciation\_cost} = \text{COALESCE}(\text{hours}, 0) \times r_{\text{eff, depr}}$$
5. **Total Operation Cost:**
   $$\text{total\_cost} = \text{wire\_cost} + \text{power\_cost} + \text{labour\_cost} + \text{depreciation\_cost}$$
6. **Unit Production Cost (`cost_per_m2`):**
   $$\text{cost\_per\_m2} = \frac{\text{total\_cost}}{\text{area\_m2}} \quad (\text{when } \text{area\_m2} > 0)$$
7. **Estimated Revenue:**
   $$\text{estimated\_revenue} = \text{COALESCE}(\text{area\_m2}, 0) \times r_{\text{eff, selling}}$$
8. **Blended Plant Gross Margin (`app/dashboard/costing/page.tsx`):**
   $$\text{Blended Margin (\%)} = \frac{\sum \text{estimated\_revenue} - \sum \text{total\_cost}}{\sum \text{estimated\_revenue}} \times 100$$

---

## 6. Commercial Order Fulfillment & Inventory Logic

### 6.1 Sales Orders & Atomic Creation (`009_order_rpc_and_batch_lineage.sql`)
* **Entities:** `customers` $\rightarrow$ `orders` (`draft`, `confirmed`, `in_production`, `fulfilled`, `cancelled`) $\rightarrow$ `order_lines` (`stone_id`, `thickness_mm`, `required_area_m2`, `required_slabs`, `unit_price_per_m2`) $\rightarrow$ `order_allocations` (linking produced `operations.id` to `order_lines.id`).
* **Atomic Creation:** `create_order_with_line()` RPC creates the order header and initial line in a single database transaction.
* **Over-Allocation Guard (`008_architecture_hardening.sql`):**
  * Trigger `check_order_allocation_capacity()` prevents allocating more `allocated_area_m2` from an operation than the operation's actual produced `area_m2`.
* **Quality Traceability (`quality_records`):**
  * Links slab thickness variation and reject counts directly to `operation_id`.

### 6.2 Inventory & Maintenance Integration
* **Inventory (`inventory_locations`, `inventory_items`, `inventory_movements`):** Tracks diamond wire spools, consumables, and spare parts across warehouse locations with auditable movement logs.
* **Maintenance (`maintenance_tasks`, `work_orders`, `machine_alert_rules`):** Links preventive schedules, roller groove inspections, and telemetry threshold alerts to actionable work orders assigned to operators/supervisors.

---

## 7. Governance, Auditability & Data Quality

* **Data Quality Scoring (`data_quality_score` & `data_checks`):** Every ingested row is validated against schema, unit, timestamp-overlap, and loop-consistency rules (`Error`, `Check`, `Info`), producing a live dataset health score (`%`).
* **Immutable Audit Trail (`audit_log`):** Every `INSERT`, `UPDATE`, and `DELETE` across all operational and ERP tables fires `audit_log_trigger()` / `record_audit_log()`, capturing `actor_id`, `actor_role`, `old_data`, and `new_data` JSON diffs.
* **Role-Based Access Control (5 Roles):** `viewer`, `operator`, `accountant`, `supervisor`, and `admin` enforced at both the Next.js server layer (`requireRole()`) and PostgreSQL Row Level Security (`RLS`).
