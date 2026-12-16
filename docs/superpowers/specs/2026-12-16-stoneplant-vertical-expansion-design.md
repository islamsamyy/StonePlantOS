# وثيقة التصميم المعماري: التحول الرأسي من WireCut OS إلى StonePlant OS

> **التاريخ:** 2026-12-16  
> **الحالة:** مسودة تصميم للمراجعة والاعتماد  
> **النطاق:** مشروع كامل (توسيع نواة المنصة لتغطية خط إنتاج مصانع الأحجار بالكامل من المحجر وحتى التسليم)

---

## 1. الهدف والسبب (Intent & Why)

تم بناء **WireCut OS** حالياً كنظام MES/ERP وتحليل PLC مخصص لمرحلة نشر بلوكات الرخام عبر مناشير السلك الماسي (`MWS-01`)، مع بنية متعددة الشركات (`tenants` + RLS في `028_multi_tenancy_rls.sql`) وإعدادات مرنة (`PlatformConfig` في `lib/platform-config.ts`).

**السبب التجاري للتوسع:**  
صاحب مصنع الرخام أو الجرانيت أو الكوارتز الصناعي لا يكتفي بمتابعة مرحلة النشر فقط؛ لأن هامش الربح الفعلي يتسرب في المراحل اللاحقة (هالك المعالجة، تكلفة الإيبوكسي والشبك، تآكل أحجار الجلي، وهالك التفصيل والقص). التحول إلى **`StonePlant OS`** يرفع قيمة الاشتراك (ARPU) من أداة لمتابعة منشار واحد إلى **نظام تشغيل وتكلفة وحدة تراكمية (Cumulative Unit Costing)** للمصنع بالكامل.

---

## 2. الأهداف، غير الأهداف، وموانع الفشل (Goals, Non-Goals & Anti-Goals)

### الأهداف (Goals)
1. **تغطية سلسلة القيمة الرأسية كاملة:** المحجر/استلام البلوك ← النشر (مالتي واير / شاسيه / مونو واير / ديسك) ← المعالجة (شبك وإيبوكسي وفرن) ← تشطيب السطح (جلاية / رمالة / بشردة) ← التفصيل والمقاسات (فريزة Bridge Saw / CNC / Waterjet).
2. **نموذج التتبع الهجين (طاولة + لوح فردي QR):** تشغيل سريع على مستوى الطاولة (`slab_bundles`) كوضع افتراضي، مع إمكانية تفريد أي طاولة إلى ألواح فردية (`slabs`) برقم تسلسلي و`QR Code` ومقاس صافي وصورة عند الحاجة.
3. **التكلفة التراكمية للمتر المربع (Cumulative Costing):** حساب تكلفة المتر المربع بعد كل محطة (خامة + نشر + كيماويات + جلي + تفصيل + هالك) عبر `SQL Views` بنفس مبدأ `security_invoker = true`.
4. **واجهة تشغيل تابلت/موبايل للعمال (Tablet-First Entry):** تسجيل سريع لأوامر التشغيل للمراحل غير المربوطة بـ PLC (وقت التشغيل + عداد الأمتار/الكمية + المستهلكات + الفرز/الكسر)، متوافقة مع وضع الـ Offline PWA الموجود.
5. **الجاهزية المستقبلية للـ PLC:** تصميم جداول التشغيل والماكينات بحيث يمكن ربط ملفات PLC أو حساسات لأي مرحلة لاحقاً عبر إضافة Parser في `lib/` بدون إعادة بناء الجداول.

### غير الأهداف (Non-Goals)
- **عدم بناء قارئات PLC جديدة الآن** لماكينات الجلاية أو الإيبوكسي أو الفريزة (الاكتفاء بإدخال التابلت مع إبقاء البنية جاهزة للـ PLC).
- **عدم تغيير منطق أو شاشات `MWS-01` الحالية** أو كسر أي تقارير أو KPIs قائمة لعملاء المالتي واير.
- **عدم التوسع خارج قطاع الأحجار والمواد الصلبة** (معادن/بلاستيك/أخشاب) في هذه المرحلة.

### موانع الفشل (Anti-Goals)
- إجبار العمال على مسح باركود كل لوح في المصانع التجارية السريعة (يجب أن يظل التتبع على مستوى الطاولة هو الافتراضي السريع).
- تكرار حسابات الكهرباء أو التوقفات أو التكاليف في شاشات React؛ يجب أن تظل PostgreSQL Views هي المصدر الوحيد للحقيقة.
- كسر عزل الشركات (`tenant_id`) أو مفاتيح التعريف المعزولة التي أضيفت في `028` و`029`.

---

## 3. القيود التقنية (Constraints)

1. **Multi-Tenancy & RLS:** كل جدول جديد وView جديد يجب أن يحمل `tenant_id` (مربوط بـ `public.current_tenant_id()`)، وقيود `UNIQUE` على الأكواد الطبيعية يجب أن تكون مركبة `(tenant_id, code)` كما في `029_scope_natural_keys_and_billing.sql`.
2. **SQL-First KPIs:** جميع حسابات التكلفة التراكمية والهالك والإنتاجية تحسب في PostgreSQL Views بـ `security_invoker = true`.
3. **Audit Trail & Bilingual UI:** ربط الجداول الجديدة بـ `record_audit_log()` ودعم العربية والإنجليزية (`ar`/`en`) في الواجهات.
4. **Backward Compatibility:** بيانات `operations` و`slab_bundles` و`raw_blocks` الحالية يجب أن تظل صالحة وتعمل بدون أخطاء بعد الترحيل.

---

## 4. البدائل المعمارية التي تمت دراستها (Approaches)

1. **المسار الأول (المختار): توسيع النواة الحالية بشكل موحّد (Unified Stage & Lot Architecture)**
   - توسيع `public.machines` بأنواع الماكينات وأنماط الإدخال، وتعميم دورة التشغيل عبر `stage_runs` (أو تعميم `operations` مع `stage_type`)، وإضافة جدول `slabs` اختياري مرتبط بـ `slab_bundles`، مع توحيد استهلاك المراحل في `stage_consumptions`.
   - **سبب الاختيار:** يستفيد من 100% من البنية الحالية (Offline PWA، حسابات الكهرباء والتوقفات، الـ AI Agent، RLS، والتقارير) ويمنع تكرار الكود، كما يجعل إضافة قارئات PLC مستقبلاً مجرد إضافة Parser جديد في `lib/`.
2. **المسار الثاني (المستبعد): موديولات منفصلة لكل مرحلة فوق النواة الحالية**
   - بناء جداول وشاشات مستقلة للريزن والجلاية والفريزة.
   - **سبب الاستبعاد:** يؤدي لتكرار منطق التوقفات والورديات والكهرباء في 4 أماكن ويصعّب حساب التكلفة التراكمية الموحدة.
3. **المسار الثالث (المستبعد): محرك تدفقات ديناميكي Schema-less (`JSONB`)**
   - **سبب الاستبعاد:** يكسر قوة الـ SQL Views الصارمة ويبطئ التحليلات ويعقّد الـ AI Agent بدون حاجة فعلية في قطاع متجانس.

---

## 5. التصميم التفصيلي للنظام (Detailed Design)

### 5.1 الماكينات وتنوع المراحل (`public.machines`)
توسيع جدول `public.machines` (من `014_platform_settings.sql`) بإضافة:
- `machine_type`: `'multi_wire' | 'gang_saw' | 'mono_wire' | 'block_cutter' | 'resin_line' | 'polisher' | 'bush_hammer' | 'bridge_saw' | 'cnc_waterjet'`
- `stage_type`: `'quarry_prep' | 'sawing' | 'resin' | 'polishing' | 'cut_to_size'`
- `input_mode`: `'plc_csv' | 'tablet_manual' | 'hybrid'` (الافتراضي `'plc_csv'` للـ `MWS-01` و`'tablet_manual'` لباقي الماكينات الجديدة، مما يتيح تفعيل `'hybrid'` مستقبلاً عند ربط الـ PLC).
- `depreciation_per_h` و`labour_rate_per_h` (`numeric`, اختياري): معدلات إهلاك وعمالة خاصة بالماكينة، وفي حال تركها فارغة يرجع النظام تلقائياً للمعدل العام في `public.cost_inputs` *(قرار معماري معتمد)*.
- `consumable_profile` (`jsonb`): تعريف افتراضيات المرحلة (مثل نوع الأداة: سلك ماس / أسلحة شاسيه / إيبوكسي / أحجار جلي / ديسك).

### 5.2 تطوير استلام البلوكات من المحجر (`public.raw_blocks`)
توسيع جدول `raw_blocks` (من `016_block_yard_slabs_and_or.sql`) لدعم واقع المحاجر والحجّارين:
- إضافة أبعاد القائم مقابل الصافي: `gross_length_mm`, `gross_width_mm`, `gross_height_mm` (حيث `length_mm/width_mm/height_mm` الحالية تمثل **المقاس الصافي التجاري** الذي يدخل في حسابات الإنتاج).
- إضافة عناصر التكلفة التمهيدية قبل المنشار: `transport_cost`, `squaring_cost` (تكلفة ترويس البلوك بالمونو واير).
- **قاعدة منع الازدواج (`quarry_prep`):** إذا سُجلت تشغيلات ترويس (`stage_type = 'quarry_prep'`) مرتبطة بالبلوك عبر `stage_run_inputs.raw_block_id`، تُحسب تكلفة الترويس من تلك التشغيلات؛ وإلا تُستخدم القيمة اليدوية `raw_blocks.squaring_cost` *(قرار معماري معتمد)*.

### 5.3 التتبع الهجين: الطاولة (`slab_bundles`) + التفريد (`slabs`) + التقسيم التلقائي (Auto-Split)
- **توسيع `public.slab_bundles`:**
  - إضافة `parent_bundle_id` (`REFERENCES slab_bundles(id) ON DELETE SET NULL`) لتتبع نسب الطاولات المقسّمة.
  - توسيع `status` ليشمل `'in_stock' | 'in_process' | 'reserved' | 'consumed' | 'shipped'`.
  - إضافة `current_stage`: `'raw_sawn' | 'resining' | 'resined' | 'polishing' | 'polished' | 'cut_to_size' | 'ready' | 'shipped'`.
  - إضافة `is_serialized` (`boolean`, default `false`): يحدد هل تم تفريد الطاولة لألواح فردية أم لا.
- **التقسيم التلقائي للطاولة (`split_bundle` RPC) — قرار معتمد:**
  - عند حدوث فرز جزئي في طاولة غير مفردة (مثلاً 5 ألواح من 30 تحولت لدرجة `B`) أو سحب جزئي لمرحلة التفصيل، لا يُجبر العامل على تفريد الطاولة؛ بل تُستدعى دالة `split_bundle(p_bundle_id, p_slabs_to_split, p_new_grade, ...)` لتوليد طاولة فرعية (`BND-01-B`) ترث التكلفة التراكمية المتناسبة وتستمر الطاولة الأصلية بالكمية المتبقية.
- **جدول جديد `public.slabs` (الألواح الفردية):**
  - الأعمدة: `id`, `tenant_id`, `slab_code` (`UNIQUE(tenant_id, slab_code)` ويُطبع كـ `QR Code`), `bundle_id` (`REFERENCES slab_bundles(id) ON DELETE CASCADE`), `slab_index` (ترتيب اللوح لدعم الـ Book-match), `net_length_mm`, `net_width_mm`, `thickness_mm`, `net_area_m2` (محسوب تلقائياً), `grade` (`'A' | 'B' | 'C' | 'reject' | 'broken'`), `current_stage`, `defect_notes`, `photo_url` (اختياري في Supabase Storage), `status` (`'in_stock' | 'in_process' | 'reserved' | 'consumed' | 'shipped' | 'scrapped'`).
  - **مزامنة الطاولة المفردة:** عند تفعيل `is_serialized = true` عبر `serialize_bundle_to_slabs()`، تحدّث triggers/RPCs عداد `slab_bundles.slab_count` و`area_m2` وحالتها تلقائياً من جدول `slabs` بحيث تظل تقارير المخزون متطابقة.

### 5.4 تشغيلات المراحل والمستهلكات (`stage_runs` & `stage_consumptions`)
- **جدول جديد `public.stage_runs` (أوامر تشغيل المراحل):**
  - يغطي كافة المراحل: `'quarry_prep' | 'sawing' | 'resin' | 'polishing' | 'cut_to_size'`.
  - الأعمدة: `id`, `tenant_id`, `run_code` (`UNIQUE(tenant_id, run_code)`), `machine_code`, `stage_type`, `operator_id`, `shift_id`, `started_at`, `ended_at`, `duration_hours`, `meter_area_m2`, `power_kwh` (اختياري؛ وإذا تُرك فارغاً تُقدّر الكهرباء في الـ View عبر `machines.power_rating_kw * duration_hours` *(قرار معماري معتمد)*), `status` (`'running' | 'completed' | 'paused' | 'aborted'`), `source` (`'tablet' | 'plc_import'`), `legacy_operation_id` (`REFERENCES operations(id)`).
- **جدول `public.stage_run_inputs` (المدخلات والمخرجات):**
  - يربط `stage_run_id` بـ `raw_block_id` (في `quarry_prep` والنشر غير الـ MWS) أو `bundle_id` أو `slab_id`.
  - يخزن لقطات المساحة (`input_area_m2`, `output_area_m2`)، عدد الكسور (`broken_count`)، وتغيير الدرجة أو طلب تقسيم الطاولة تلقائياً.
  - في مرحلة التفصيل (`cut_to_size`): يسجل `output_order_line_id` و`delivered_area_m2` لحساب **الهالك الفعلي (`waste_m2 = consumed_area_m2 - delivered_area_m2`)**.
- **جدول `public.stage_consumptions` (مستهلكات المرحلة):**
  - يربط `stage_run_id` بـ `inventory_items`، ويسجل `qty_used` و`unit_cost_snapshot`، مع خيار الخصم التلقائي من المخزون (`erp_config.auto_deduct_inventory`).

### 5.5 محرك التكلفة التراكمية والصلاحيات (SQL KPI Views & RBAC)
بناء View جديد `bundle_cost_kpis` (و`slab_cost_kpis` للألواح المفردة) بـ `security_invoker = true`:
1. **تكلفة الخامة الأساسية:** توزيع `raw_blocks.landed_cost` على الطاولات الناتجة **موزوناً بالحجم (`area_m2 * thickness_mm`)** لضمان عدالة التكلفة عند نشر سمكات مختلفة من نفس البلوك *(قرار معماري معتمد)*.
2. **تكلفة النشر:** دمج (`UNION`) بين `operation_cost_kpis` (لماكينات `MWS-01`) وتشغيلات `stage_runs` (للشاسيه والديسك والمونو واير) بدون الحاجة لنسخ بيانات `operations` *(قرار معماري معتمد)*.
3. **تكلفة المراحل اللاحقة وتوزيعها:** `(مستهلكات المرحلة + الكهرباء الفعلية أو المقدرة + العمالة + إهلاك الماكينة)` تُوزع على الطاولات/الألواح المشاركة في نفس الـ `stage_run` بنسبة `output_area_m2` السليمة (`SUM(inputs.output_area_m2)` هو المقام المعتمد) *(قرار معماري معتمد)*.
4. **معدل التعديل للهالك/الكسر:** إذا انكسر لوحان أثناء الجلي، تتوزع التكلفة التراكمية على الأمتار السليمة المتبقية تلقائياً (`effective_cost_per_m2 = total_accumulated_cost / good_area_m2`).
5. **صلاحيات المشغلين (RBAC):** يُسمح لدور `operator` على التابلت بإنشاء/إنهاء `stage_runs`، تسجيل الكسور والمستهلكات، تنفيذ `split_bundle` و`serialize_bundle_to_slabs`، وخصم المخزون المرتبط بالتشغيلة؛ بينما يظل تعديل أسعار التكلفة أو حذف التشغيلات/إتلاف الألواح إدارياً (`scrapped` override) محصوراً في `supervisor` و`admin` *(قرار معماري معتمد)*.

### 5.6 واجهات المستخدم، التابلت، وقراءة الـ QR بالكاميرا (UI & Camera QR)
1. **إعدادات الصناعة والوحدات (`PlatformConfig`):** إضافة موديولات جديدة في `MODULE_KEYS` داخل `lib/platform-config.ts`: `stage_resin`, `stage_polishing`, `stage_cut_to_size`, `slab_qr_registry` لإتاحة إخفاء/إظهار أي مرحلة حسب تجهيزات كل مصنع.
2. **شاشة التابلت وقراءة الـ QR بالكاميرا (`/dashboard/floor-terminal`):**
   - واجهة بأزرار كبيرة مناسبة للمصنع والتابلت تعمل Online وOffline (عبر `offline-sync` الحالي).
   - **ماسح QR مدمج بالكاميرا (Camera QR Scanner):** زر مسح فوري بالكاميرا داخل شاشة التابلت وشاشة المخزون لقراءة باركود اللوح (`slab_code`) أو الطاولة (`bundle_code`) مباشرة (باستخدام `BarcodeDetector` أو مكتبة مسح متصفح مثل `html5-qrcode` كبديل متوافق مع iOS/Android) لفتح بطاقة اللوح أو إدخاله في أمر التشغيل بلمسة واحدة.
3. **شاشة تتبع الرحلة واللوح الفردي:**
   - صفحة للطاولة تعرض خط سيرها وتكلفتها المتراكمة مرحلة بمرحلة، مع أزرار **"تقسيم طاولة"** و**"تفريد إلى ألواح (Generate QR Slabs)"** وطباعة ملصقات QR.

---

## 6. ما يُترك للمنفّذ (What's Left to the Builder)

- اختيار مكتبة قراءة الـ QR المتوافقة مع كاميرا الموبايل/التابلت (iOS/Android) وتنسيق قالب طباعة ملصقات الـ QR.
- كتابة اختبارات Vitest وPlaywright للتحقق من معادلات التكلفة التراكمية، التقسيم التلقائي للطاولات، وعزل `tenant_id` في الـ Views الجديدة.
- ترجمة كافة المفاتيح الجديدة في ملفات الـ i18n (`ar` و`en`).
- تصميم هيكل الـ API routes لربط `stage_runs` مع `offline-sync` الموجود.
