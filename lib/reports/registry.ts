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
  | "inventory-quality";

export type ReportCategory =
  | "production"
  | "management"
  | "reliability"
  | "commercial"
  | "materials";

export type ReportLangMode = "bilingual" | "en" | "ar";
export type ReportOrientation = "portrait" | "landscape";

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
