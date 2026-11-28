export type ReportTemplateId =
  | "daily-production"
  | "management-summary"
  | "operator-benchmark"
  | "machine-reliability"
  | "wire-consumption"
  | "wire-operations"
  | "order-delivery"
  | "cost-stone-matrix"
  | "energy-efficiency"
  | "inventory-quality"
  | "downtime-stops-log"
  | "quality-spc"
  | "maintenance-pm"
  | "stone-blocks-ledger"
  | "operator-shifts-ledger"
  | "aborted-anomalies";

export type ReportCategory =
  | "production"
  | "management"
  | "reliability"
  | "commercial"
  | "materials";

export type ReportLangMode = "bilingual" | "en" | "ar";
export type ReportOrientation = "portrait" | "landscape";

export type ReportFilterKey =
  | "machine"
  | "stone"
  | "operator"
  | "wire"
  | "shift"
  | "customer"
  | "status"
  | "category"
  | "thickness"
  | "stopType"
  | "qcStatus"
  | "pmState"
  | "blockStatus"
  | "lowStockOnly"
  | "q";

export interface ReportTemplateMeta {
  id: ReportTemplateId;
  docCode: string;
  category: ReportCategory;
  icon: string;
  titleEn: string;
  titleAr: string;
  descEn: string;
  descAr: string;
  defaultOrientation: ReportOrientation;
  highlightsEn: string[];
  highlightsAr: string[];
  supportedFilters: ReportFilterKey[];
}

export const REPORT_TEMPLATES: ReportTemplateMeta[] = [
  {
    id: "daily-production",
    docCode: "RPT-PRD",
    category: "production",
    icon: "factory",
    titleEn: "Daily Production & Shift Report",
    titleAr: "تقرير الإنتاج اليومي والورديات",
    descEn: "Complete shift-by-shift cutting output, slabs produced, operating hours, wire used, and in-operation stops.",
    descAr: "تقرير شامل للإنتاج حسب الوردية: المساحة المنشورة، عدد الألواح، ساعات التشغيل، السلك المستهلك، والتوقفات.",
    defaultOrientation: "landscape",
    highlightsEn: ["Operations ledger", "Shift output split", "Speed & wire per cut"],
    highlightsAr: ["سجل العمليات", "توزيع إنتاج الورديات", "السرعة والسلك لكل عملية"],
    supportedFilters: ["machine", "stone", "operator", "wire", "shift", "status", "q"],
  },
  {
    id: "management-summary",
    docCode: "RPT-MGT",
    category: "management",
    icon: "analytics",
    titleEn: "Executive Management KPI & Trends Summary",
    titleAr: "الملخص التنفيذي لمؤشرات الأداء والاتجاهات",
    descEn: "Board-ready OEE, RAG target scorecard, WoW/MoM/YTD deltas, throughput accounting, defects Pareto, and monthly output forecast.",
    descAr: "تقرير إداري شامل للفعالية OEE وحالة الأهداف ومقارنات الفترات ومحاسبة الإنتاجية وباريتو العيوب وتوقع الإنتاج الشهري.",
    defaultOrientation: "portrait",
    highlightsEn: ["OEE & RAG targets", "WoW / MoM / YTD", "Monthly forecast"],
    highlightsAr: ["OEE والأهداف", "أسبوعي / شهري / سنوي", "توقع الإنتاج الشهري"],
    supportedFilters: ["machine", "stone", "operator"],
  },
  {
    id: "operator-benchmark",
    docCode: "RPT-OPR",
    category: "production",
    icon: "leaderboard",
    titleEn: "Operator, Machine, Shift & Recipe Benchmark",
    titleAr: "تقرير المقارنة المعيارية للمشغلين والماكينات والوصفات",
    descEn: "Hardness-normalized operator rankings, multi-saw comparison, shift utilization, and best-practice cutting recipes.",
    descAr: "تصنيف المشغلين المعاير بصلابة الحجر، مقارنة المناشير، استغلال الورديات، وأفضل إعدادات الوصفات.",
    defaultOrientation: "landscape",
    highlightsEn: ["Hardness-normalized ranks", "Shift utilization", "Best-practice recipes"],
    highlightsAr: ["تصنيف معاير بالصلابة", "استغلال الورديات", "أفضل الوصفات"],
    supportedFilters: ["machine", "operator", "shift", "stone"],
  },
  {
    id: "operator-shifts-ledger",
    docCode: "RPT-SHF",
    category: "production",
    icon: "assignment_ind",
    titleEn: "Operator Shift Handover & Attendance Ledger",
    titleAr: "سجل ورديات المشغلين وتسليم الوردية",
    descEn: "Detailed shift-by-shift operator handover log: hours worked, power meter start/end, wire spool readings, machine/stone condition, and notes.",
    descAr: "سجل تفصيلي لتسليم الورديات: ساعات العمل، قراءات عداد الكهرباء وبكرات السلك، حالة الماكينة والحجر، وملاحظات المشغلين.",
    defaultOrientation: "landscape",
    highlightsEn: ["Shift handover notes", "Power & spool readings", "Operator hours totals"],
    highlightsAr: ["ملاحظات تسليم الوردية", "قراءات العداد والبكرات", "إجمالي ساعات المشغلين"],
    supportedFilters: ["machine", "operator", "shift", "q"],
  },
  {
    id: "machine-reliability",
    docCode: "RPT-REL",
    category: "reliability",
    icon: "monitor_heart",
    titleEn: "Machine Reliability, Downtime Pareto & Predictive Health",
    titleAr: "تقرير اعتمادية الماكينات وباريتو الأعطال والصيانة التنبؤية",
    descEn: "MTBF/MTTR, PM compliance, 80/20 downtime Pareto breakdown, motor temp/torque peaks, and predictive Days-to-Service.",
    descAr: "مؤشرات MTBF و MTTR، الالتزام بالصيانة الوقائية، باريتو التوقفات 80/20، وذروات المحركات والأيام المتبقية للصيانة.",
    defaultOrientation: "portrait",
    highlightsEn: ["80/20 Downtime Pareto", "Motor Days-to-Service", "MTBF / MTTR / PM %"],
    highlightsAr: ["باريتو التوقفات 80/20", "الأيام المتبقية للصيانة", "MTBF / MTTR / الوقائية"],
    supportedFilters: ["machine", "category"],
  },
  {
    id: "downtime-stops-log",
    docCode: "RPT-DWN",
    category: "reliability",
    icon: "timer_off",
    titleEn: "Downtime Gaps & In-Operation Stops Detailed Log",
    titleAr: "سجل التوقفات التفصيلي والفواصل بين العمليات",
    descEn: "Full ledger of inter-operation downtime gaps (net vs weekend excluded) and zero-velocity in-op stops with root causes and reasons.",
    descAr: "سجل شامل للفواصل بين العمليات (الصافي ومستبعد الإجازات) وتوقفات منتصف القص مع التصنيف والأسباب.",
    defaultOrientation: "landscape",
    highlightsEn: ["Inter-op gap ledger", "In-op stop timestamps", "Planned vs unplanned %"],
    highlightsAr: ["سجل فواصل العمليات", "توقفات أثناء القص", "المخطط مقابل غير المخطط"],
    supportedFilters: ["machine", "category", "stopType", "operator", "wire", "q"],
  },
  {
    id: "quality-spc",
    docCode: "RPT-QCS",
    category: "reliability",
    icon: "verified",
    titleEn: "Quality Control, Thickness SPC & Slab Rejections",
    titleAr: "تقرير ضبط الجودة الإحصائي (SPC) وسماكة الألواح والمرفوضات",
    descEn: "Caliper thickness inspection ledger (min/max/bow deflection), Cp/Cpk capability stats, rejected slab counts, and defects Pareto.",
    descAr: "سجل فحص سماكة الألواح والانحناء، مؤشرات القدرة الإحصائية Cp/Cpk، الألواح المرفوضة، ومخطط باريتو العيوب.",
    defaultOrientation: "landscape",
    highlightsEn: ["Cp / Cpk / UCL / LCL", "Caliper & bow ledger", "Defect causes Pareto"],
    highlightsAr: ["مؤشرات Cp / Cpk", "سجل قياسات السماكة", "باريتو أسباب الرفض"],
    supportedFilters: ["machine", "stone", "qcStatus", "q"],
  },
  {
    id: "maintenance-pm",
    docCode: "RPT-MNT",
    category: "reliability",
    icon: "build",
    titleEn: "Preventive Maintenance Schedule, Work Orders & Grooves",
    titleAr: "تقرير جدول الصيانة الوقائية وأوامر العمل ومجاري البكرات",
    descEn: "PM schedule compliance (overdue & due soon tasks), reactive vs PM work orders ledger with MTTR, and roller groove wear status.",
    descAr: "حالة جدول الصيانة الوقائية (المتأخر والمستحق قريباً)، سجل أوامر العمل، وحالة تآكل مجاري البكرات.",
    defaultOrientation: "landscape",
    highlightsEn: ["PM overdue / due soon", "Work orders & MTTR", "Roller groove life"],
    highlightsAr: ["مهام الوقائية المتأخرة", "أوامر العمل و MTTR", "عمر مجاري البكرات"],
    supportedFilters: ["machine", "pmState", "status", "q"],
  },
  {
    id: "wire-consumption",
    docCode: "RPT-WIR",
    category: "materials",
    icon: "line_weight",
    titleEn: "Diamond Wire Consumption, Wear & Stock Forecast",
    titleAr: "تقرير استهلاك وتآكل السلك الماسي وتوقعات المخزون",
    descEn: "Per-wire m/m² efficiency, remaining bead diameter life, spool vs planned delta, and wire stock runway days.",
    descAr: "كفاءة كل سلك (m/m²)، العمر المتبقي للخرز الماسي، مقارنة الفعلي بالمخطط، وتغطية مخزون السلك بالأيام.",
    defaultOrientation: "landscape",
    highlightsEn: ["Bead life remaining", "Wire runway days", "Actual vs plan m/m²"],
    highlightsAr: ["العمر المتبقي للخرز", "أيام تغطية المخزون", "الفعلي مقابل المخطط"],
    supportedFilters: ["machine", "wire", "status"],
  },
  {
    id: "wire-operations",
    docCode: "RPT-WOP",
    category: "materials",
    icon: "cable",
    titleEn: "Diamond Wire Operations & Hours Ledger",
    titleAr: "تقرير السلك الماسي وعملياته وساعات التشغيل",
    descEn: "Dedicated per-wire operations report: total production (m² & slabs), total operating hours with stops, in-operation stop time, and net cutting hours without stops.",
    descAr: "تقرير تفصيلي لكل سلك ماسي وعملياته: إجمالي الإنتاج (م² والألواح)، إجمالي ساعات التشغيل بالتوقفات، وقت التوقفات، وساعات التشغيل الصافية بدون توقفات.",
    defaultOrientation: "landscape",
    highlightsEn: ["Per-wire operations", "Hours w/ & w/o stops", "Total production & stops"],
    highlightsAr: ["عمليات كل سلك", "الساعات بالتوقفات وبدونها", "إجمالي الإنتاج والتوقفات"],
    supportedFilters: ["wire", "machine", "stone", "status"],
  },
  {
    id: "stone-blocks-ledger",
    docCode: "RPT-BLK",
    category: "materials",
    icon: "view_in_ar",
    titleEn: "Cut Stone Blocks, Raw Block Yard & Slab Bundles",
    titleAr: "سجل الكتل الحجرية المنشورة وساحة الكتل ومخزون الألواح",
    descEn: "Cut block dimensions, volume m³, recovery yield (m²/m³), raw block yard inventory by quarry/supplier, and finished slab bundles.",
    descAr: "أبعاد وحجم الكتل المنشورة ومعدل الاستخلاص (m²/m³)، ومخزون ساحة الكتل الخام وحزم الألواح التامة.",
    defaultOrientation: "landscape",
    highlightsEn: ["Cut blocks & m²/m³ yield", "Raw yard stock by status", "Finished slab bundles"],
    highlightsAr: ["الكتل المنشورة والاستخلاص", "مخزون الساحة حسب الحالة", "حزم الألواح الجاهزة"],
    supportedFilters: ["machine", "stone", "blockStatus", "q"],
  },
  {
    id: "order-delivery",
    docCode: "RPT-ORD",
    category: "commercial",
    icon: "receipt_long",
    titleEn: "Customer Orders, OTD & Delivery ETA Forecast",
    titleAr: "تقرير طلبات العملاء والالتزام بالتسليم ومواعيد الإنجاز",
    descEn: "Open & fulfilled order status, on-time delivery %, average order cycle days, backlog, and predicted completion dates.",
    descAr: "حالة الطلبات المفتوحة والمنجزة، نسبة التسليم في الموعد، دورة الطلب، المتراكم، وتواريخ الإنجاز المتوقعة.",
    defaultOrientation: "landscape",
    highlightsEn: ["OTD % & cycle days", "Predicted order ETAs", "Late / At-risk flags"],
    highlightsAr: ["نسبة التسليم ودورة الطلب", "مواعيد الإنجاز المتوقعة", "تنبيهات التأخير"],
    supportedFilters: ["customer", "status", "q"],
  },
  {
    id: "cost-stone-matrix",
    docCode: "RPT-CST",
    category: "commercial",
    icon: "request_quote",
    titleEn: "Cost, Margin & Stone-Thickness Matrix Report",
    titleAr: "تقرير التكاليف والهوامش ومصفوفة الحجر والسماكة",
    descEn: "Full cost/m² decomposition (wire, energy, labor, depreciation), profit margins, and Stone × Thickness performance matrix.",
    descAr: "تفصيل التكلفة الكلية/m² (سلك، طاقة، عمالة، إهلاك)، هوامش الربح، ومصفوفة الأداء حسب نوع الحجر والسماكة.",
    defaultOrientation: "landscape",
    highlightsEn: ["Cost/m² decomposition", "Stone × Thickness matrix", "Block yield m²/m³"],
    highlightsAr: ["تحليل التكلفة / m²", "مصفوفة الحجر × السماكة", "استخلاص الكتل m²/m³"],
    supportedFilters: ["machine", "stone", "thickness", "wire"],
  },
  {
    id: "energy-efficiency",
    docCode: "RPT-ENG",
    category: "reliability",
    icon: "bolt",
    titleEn: "Energy Consumption & Power Intensity Report",
    titleAr: "تقرير استهلاك الطاقة وكثافة القدرة الكهربائية",
    descEn: "Total kWh used, kWh/m² intensity vs plant limit, daily energy trend, and power cost per cut and per stone.",
    descAr: "إجمالي استهلاك kWh، كثافة الطاقة kWh/m² مقابل حد المصنع، الاتجاه اليومي للطاقة، وتكلفة الكهرباء لكل عملية.",
    defaultOrientation: "portrait",
    highlightsEn: ["kWh/m² vs target", "Daily power trend", "Power cost share"],
    highlightsAr: ["kWh/m² مقابل الحد", "الاتجاه اليومي للطاقة", "حصة تكلفة الكهرباء"],
    supportedFilters: ["machine", "stone", "operator", "wire"],
  },
  {
    id: "inventory-quality",
    docCode: "RPT-INV",
    category: "materials",
    icon: "inventory_2",
    titleEn: "Inventory Valuation, Block Yard & Data Quality Audit",
    titleAr: "تقرير تقييم المخزون وساحة الكتل وتدقيق جودة البيانات",
    descEn: "Warehouse stock valuation & low-stock alerts, raw block yard volume, finished slab bundles, and data quality audit score.",
    descAr: "تقييم رصيد المستودع وتنبيهات الحد الأدنى، حجم كتل الساحة، حزم الألواح الجاهزة، ومؤشر جودة البيانات.",
    defaultOrientation: "portrait",
    highlightsEn: ["Stock valuation & ROP", "Raw blocks & slabs", "DQ score & open checks"],
    highlightsAr: ["تقييم المخزون والحد الأدنى", "الكتل والألواح الجاهزة", "مؤشر جودة البيانات"],
    supportedFilters: ["category", "lowStockOnly", "q"],
  },
  {
    id: "aborted-anomalies",
    docCode: "RPT-ANM",
    category: "management",
    icon: "crisis_alert",
    titleEn: "Operational Anomalies, Aborted Cuts & Plan-vs-Actual",
    titleAr: "تقرير الشذوذ التشغيلي والعمليات الملغاة وفروق المخطط والفعلي",
    descEn: "Active line-speed drops, motor temp/torque outliers, wire overuse anomalies, aborted operation audit, and plan-vs-actual variance table.",
    descAr: "تنبيهات انخفاض السرعة وارتفاع حرارة وعزم المحركات وتجاوز السلك، وتدقيق العمليات الملغاة، ومقارنة المخطط بالفعلي.",
    defaultOrientation: "landscape",
    highlightsEn: ["Telemetry anomalies", "Aborted cuts audit", "Plan vs Actual %"],
    highlightsAr: ["شذوذ القياسات والتشغيل", "تدقيق العمليات الملغاة", "المخطط مقابل الفعلي %"],
    supportedFilters: ["machine", "stone", "operator", "wire", "q"],
  },
];

export function getReportTemplate(id: string): ReportTemplateMeta | null {
  return REPORT_TEMPLATES.find((r) => r.id === id) ?? null;
}

export function isReportLangMode(val: string | undefined): val is ReportLangMode {
  return val === "bilingual" || val === "en" || val === "ar";
}

export function isReportOrientation(val: string | undefined): val is ReportOrientation {
  return val === "portrait" || val === "landscape";
}
