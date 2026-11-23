# WireCut OS — Commercial & Engineering Proposal | بربوزال تجاري وهندسي

> **Project / المشروع:** WireCut OS — Industrial MES, PLC Telemetry Historian & Production ERP for Multi-Wire Diamond Saw Operations (`MWS-01`)  
> **Target Facility / الجهة المستفيدة:** Marbelila / Maadi Marble (`ماكينات تقطيع الرخام متعددة الأسلاك`)  
> **Architecture / البنية التقنية:** Next.js 16 (App Router, React 19, TypeScript) · Supabase (PostgreSQL 15+, RLS, Auth, Storage) · Tailwind CSS 4 · Recharts 3  

---

## 1. Executive Summary | الملخص التنفيذي

### English
**WireCut OS** is a purpose-built Manufacturing Execution System (MES), PLC Telemetry Historian, and Production ERP engineered specifically for **multi-wire diamond saw marble block cutting (`MWS-01`)**. Unlike generic ERPs or manual Excel sheets, WireCut OS bridges the gap between the factory floor PLC (`log.CSV`), operator shift logbooks, warehouse consumables, preventive maintenance, unit-level financial costing, and customer order fulfillment in a single auditable PostgreSQL platform.

### العربية
نظام **WireCut OS** هو نظام متكامل لإدارة التنفيذ الصناعي (MES)، وأرشفة قراءات الـ PLC، وتخطيط موارد الإنتاج (ERP) مصمم خصيصاً لعمليات **تقطيع بلوكات الرخام بماكينات السلك الماسي متعدد الأسلاك (`MWS-01`)**. يربط النظام بشكل مباشر بين مخرجات الـ PLC (`log.CSV`)، وسجلات المشغلين، ومخزون الأسلاك والمستلزمات، والصيانة الوقائية، ومحرك حساب التكلفة والربحية للمتر المربع، وأوامر توريد العملاء داخل قاعدة بيانات مركزية مؤمّنة بالكامل.

---

## 2. Operational Pain Points & Business Impact | التحديات التشغيلية والأثر المالي

| # | Factory Floor Problem (المشكلة في المصنع) | WireCut OS Solution (الحل الهندسي في النظام) | Business & Financial Benefit (العائد التجاري والمالي) |
| :-: | :--- | :--- | :--- |
| **1** | **تآكل السلك الماسي غير محسوب بدقة**<br>عدم معرفة استهلاك السلك الفعلي لكل متر مربع ($m/m^2$) عبر الاستخدام الأول والثاني للبكرة. | تتبع دورة حياة كل بكرة سلك (`wire_kpis`) عبر حالتي `First use` و `Second use` مع ربطها بنوع الحجر ومعدل التغذية. | خفض هدر السلك الماسي بنسبة قابلة للقياس، واكتشاف البكرات المعيبة أو الإجهاد المبكر قبل انقطاع السلك أثناء القطع. |
| **2** | **توقفات الماكينة المخفية بين الورديات وداخل التشغيل**<br>خلط وقت راحة الماكينة (`Machine Rest`) مع الإجازات (`Holiday`) والتوقفات الطارئة أثناء القطع. | فصل آلي عبر SQL (`downtime_gaps`) و (`operation_stops`): توقفات أثناء القطع (سرعة = 0)، راحة الماكينة ($<24\text{h}$)، والإجازات ($\ge 24\text{h}$). | قياس نسبة الاستغلال الحقيقية (`Working Utilization %`) ومعدل الإنتاج الصافي (`Net Active Output Rate m²/h`). |
| **3** | **فجوة بين خطة الـ PLC والتنفيذ الفعلي**<br>ملفات الـ PLC تحتوي على الخطة والـ 28 قناة استشعار كل 5 ثوانٍ لكنها لا تُقارن بسجل المشغل. | مطابقة آلية (`plan_vs_actual`) بين جدول `machine_jobs` وأداء المشغلين مع تحليل 28 قناة استشعار مجمّعة كل 60 ثانية. | كشف انحرافات الشد (`A1/A2 Tension`)، وهبوط سرعة التغذية، واختلاف عدد الحلقات (`loops_diff`) قبل تلف البلوك. |
| **4** | **تسعير تقديري وتسرب في هوامش الربح**<br>حساب تكلفة المتر المربع واللوح بشكل تقديري دون ربط السلك والكهرباء والعمالة والإهلاك بكل نوع حجر. | محرك تكاليف (`operation_cost_kpis`) يدمج `cost_inputs` (الافتراضية والمخصصة لكل نوع حجر) مع المساحة المحسوبة ($L \times W \times H \times 52$). | معرفة **التكلفة الفعلية للمتر المربع ($\$/m^2$)** و**هامش الربح الإجمالي (`Gross Margin %`)** لكل عملية قطع ولكل طلب عميل. |
| **5** | **غياب الحوكمة وسجل التدقيق في ملفات Excel**<br>تعديل الأرقام أو فقدان ملفات الـ CSV الأصلية دون أثر. | أرشفة إلزامية للملف الأصلي في `raw-logs`، وفحص جودة البيانات (`data_checks`)، وسجل تدقيق غير قابل للتعديل (`audit_log`). | منع التلاعب أو الحذف الصامت، وتوفير مسار تدقيق كامل للإدارة المالية والتشغيلية. |

---

## 3. Engineering Architecture & Technical Stack | البنية الهندسية والتقنية

WireCut OS adopts a **SQL-First / Server-First Architecture** so that all mathematical formulas live inside PostgreSQL `security_invoker = true` views, guaranteeing zero discrepancy between UI dashboards, API responses, and CSV exports.

```mermaid
flowchart TB
    subgraph UI["1. Presentation Layer (Next.js 16 + React 19 + Recharts 3)"]
        Dash["20+ Operational, Telemetry, ERP & Admin Pages"]
        Upload["Multi-Format CSV Upload / Paste / Preview"]
        Zoom["60s PLC Telemetry Zoom & Step Recipe Charts"]
    end

    subgraph Gate["2. Security & Auth Gate"]
        MW["middleware.ts (Supabase SSR Session Verification)"]
        RBAC["5-Role RBAC: admin, supervisor, accountant, operator, viewer"]
        Headers["CSP, HSTS, X-Frame-Options: DENY, nosniff"]
    end

    subgraph Core["3. ETL & Server Logic (TypeScript Strict)"]
        ETL["Auto-Detect CSV Engine (Native log.CSV, Flat Ops, Flat Steps)"]
        Clean["Arabic-Indic Digit & Locale Normalizer (lib/clean.ts)"]
        API["8 REST Endpoints + Server Actions"]
    end

    subgraph DB["4. PostgreSQL 15+ & Storage (Supabase)"]
        Bucket["Private Bucket: raw-logs (Immutable CSV Archive)"]
        RPC["Atomic RPCs: import_log_payload() & create_order_with_line()"]
        Tables["29 Relational & ERP Tables + audit_log_trigger()"]
        Views["12 SQL KPI Views (security_invoker = true)"]
    end

    UI --> Gate --> Core --> DB
```

### Key Engineering Differentiators | أبرز المميزات الهندسية
1. **3-Format Auto-Detect ETL (`/api/ingest`):**
   * **Native PLC `log.CSV` (`Block A + B + C`):** Parses machine header, 12-slot cutting step recipe, and 28-channel 5-second sensor telemetry downsampled into 60-second mean buckets.
   * **Flat Operations Log:** Supports multi-block operations, Arabic-Indic numerals (`٠-٩`), European/Arabic decimal commas (`272,5`), unit suffixes (`2500mm`, `21h`), and Excel serial dates.
   * **Flat Steps Log:** Upserts step-level feed position (`mm`), feed velocity (`mm/min`), line speed (`m/s`), and A1/A2 tension (`N`).
2. **Atomic Persistence & Batch Lineage:**
   * Every ingestion creates an immutable `upload_batches` record, archives the raw file in `raw-logs`, and executes `import_log_payload(jsonb)` atomically with 500-row telemetry chunking.
3. **Zero Placeholder / Zero Fake Data Policy:**
   * Missing or inapplicable metrics render strictly as `"—"` (`lib/kpi.ts`), never `0` or `NaN`.

---

## 4. Financial & Unit-Economics Model | النموذج المالي ومنطق الحسابات

### 4.1 Slab Area & Production Yield | معادلة المساحة والإنتاجية
$$\text{Area}\ (m^2) = \frac{L_{mm} \times W_{mm} \times H_{mm} \times \text{slab\_factor}}{1{,}000{,}000{,}000} \quad (\text{Default } \text{slab\_factor} = 52)$$

### 4.2 Costing Engine (`operation_cost_kpis`) | محرك التكلفة لكل عملية
The system resolves **area-weighted effective rates** per stone type (`cost_inputs` where `stone_id = os.stone_id`, falling back to global `stone_id IS NULL` defaults):

| Cost Component | Formula in PostgreSQL (`operation_cost_kpis`) | Default Rate |
| :--- | :--- | :---: |
| **Diamond Wire Cost** | $\text{line\_m} \times r_{\text{eff, wire}}$ | `$18.50 / m` |
| **Electricity Cost** | $\text{power\_used\_kwh} \times r_{\text{eff, elec}}$ | `$0.14 / kWh` |
| **Direct Labor Cost** | $\text{hours} \times r_{\text{eff, labour}}$ | `$32.00 / h` |
| **Machine Depreciation & Overhead** | $\text{hours} \times r_{\text{eff, depr}}$ | `$45.00 / h` |
| **Total Production Cost** | $\text{wire\_cost} + \text{power\_cost} + \text{labour\_cost} + \text{depreciation\_cost}$ | — |
| **Unit Cost per $m^2$** | $\text{total\_cost} / \text{area\_m2}$ | — |
| **Estimated Revenue** | $\text{area\_m2} \times r_{\text{eff, selling}}$ | `$68.00 / m²` |
| **Blended Gross Margin (%)** | $(\sum \text{Revenue} - \sum \text{Total Cost}) / \sum \text{Revenue} \times 100$ | — |

---

## 5. Complete Module Scope | نطاق وحدات النظام الكامل

| Domain (المجال) | Modules Included (الوحدات المتضمنة) | Key Capabilities (القدرات الرئيسية) |
| :--- | :--- | :--- |
| **Production & MES** | Overview, Operations Registry, Operation Deep-Dive, Live Jobs, Wires, Stones, Operators | End-to-end cut tracking, 60s telemetry zoom, step recipe comparison, wire lifecycle, stone hardness analytics, shift handoffs. |
| **Analytics & Reliability** | Machine Health, Energy Analytics, Downtime & Stops | 28-channel PLC health alerts, kWh/m² meter-reset-safe tracking, 3-tier downtime classification (In-Op, Machine Rest, Holiday). |
| **Data & Quality** | CSV Upload & Preview, Import History, Data Quality | Drag-and-drop & paste ingestion, raw CSV archive download, one-click re-import, automated `Error`/`Check`/`Info` anomaly resolution. |
| **ERP & Commercial** | Costing & Margin Engine, Customer Orders & Quality, Inventory, Maintenance | Per-stone unit costing, atomic sales orders (`create_order_with_line`), over-allocation guard, roller groove wear (`1..6`), work orders. |
| **Security & Admin** | User & RBAC Management, Audit Log, Settings | 5-role RLS enforcement, JSON diff audit log across all 29 tables, dynamic `slab_factor` sync trigger. |

---

## 6. Commercial Value & Expected ROI | القيمة التجارية والعائد المتوقع

1. **Diamond Wire Cost Reduction (خفض تكلفة السلك الماسي):** Identifying high-wear stone/feed combinations and premature spool swaps directly reduces the largest variable consumable cost in multi-wire sawing.
2. **Increased Machine Utilization (رفع كفاءة تشغيل الماكينة):** Exposing hidden inter-block setup delays and mid-cut zero-velocity stops turns unmeasured idle hours into recoverable cutting capacity.
3. **Zero Margin Blind Spots (إحكام الرقابة على هوامش الربح):** Real-time $\text{Cost}/m^2$ per stone type empowers sales and finance teams to price custom orders accurately and protect gross margins.
4. **Full Operational Traceability (تتبع تشغيلي ومالي متكامل):** From raw marble block (`block_no`) and wire spool (`wire_serial`) to customer sales order (`order_number`) and slab quality inspection (`quality_records`).
5. **Rapid Deployment & Low TCO (سرعة التشغيل وانخفاض تكلفة الملكية):** Cloud-native serverless architecture (Next.js + Supabase) with automated CI/CD, PITR backups, and zero on-premise server maintenance.
