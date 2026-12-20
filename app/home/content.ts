import type { Locale } from "@/lib/i18n/types";

export interface BilingualText {
  en: string;
  ar: string;
}

export function pickText(text: BilingualText, locale: Locale): string {
  return locale === "ar" ? text.ar : text.en;
}

export interface StatItem {
  value: string;
  unit?: string;
  label: BilingualText;
  detail: BilingualText;
}

export interface GrowthPillar {
  metric: string;
  badge: BilingualText;
  title: BilingualText;
  description: BilingualText;
}

export interface ProductionStation {
  id: string;
  number: string;
  icon: string;
  name: BilingualText;
  machines: BilingualText;
  costComponent: BilingualText;
  addedCostPerM2: number;
  sqlView: string;
  description: BilingualText;
  outputs: BilingualText[];
}

export interface BreakthroughItem {
  number: string;
  tag: BilingualText;
  icon: string;
  title: BilingualText;
  before: BilingualText;
  after: BilingualText;
  highlight: BilingualText;
}

export interface ComparisonFeature {
  feature: BilingualText;
  spreadsheets: "no" | "partial" | "yes";
  genericErp: "no" | "partial" | "yes";
  plcOnly: "no" | "partial" | "yes";
  wirecutOs: "yes";
}

export interface TransformationScenario {
  id: string;
  label: BilingualText;
  icon: string;
  beforeTitle: BilingualText;
  beforeSteps: BilingualText[];
  beforeOutcome: BilingualText;
  afterTitle: BilingualText;
  afterSteps: BilingualText[];
  afterOutcome: BilingualText;
  impactBadge: BilingualText;
}

export interface GrowthMilestone {
  phase: BilingualText;
  window: BilingualText;
  title: BilingualText;
  description: BilingualText;
  deliverables: BilingualText[];
}

export interface PersonaCard {
  id: "manufacturers" | "engineers";
  badge: BilingualText;
  title: BilingualText;
  subtitle: BilingualText;
  summary: BilingualText;
  highlights: {
    icon: string;
    title: BilingualText;
    description: BilingualText;
    metric: BilingualText;
  }[];
}

export interface FormulaCard {
  code: string;
  title: BilingualText;
  expression: string;
  explanation: BilingualText;
  sqlSource: string;
}

export interface ModuleGroup {
  id: string;
  label: BilingualText;
  headline: BilingualText;
  description: BilingualText;
  audience: BilingualText;
  modules: {
    name: BilingualText;
    route: string;
    summary: BilingualText;
  }[];
}

export interface RolePermission {
  role: string;
  title: BilingualText;
  scope: BilingualText;
  kpis: boolean;
  ingest: boolean;
  masterData: boolean;
  costing: boolean;
  admin: boolean;
}

export interface FaqItem {
  question: BilingualText;
  answer: BilingualText;
}

export const NAV_LINKS: { href: string; label: BilingualText }[] = [
  { href: "#production-line", label: { en: "5-Station Line", ar: "خط الإنتاج" } },
  { href: "#breakthroughs", label: { en: "Breakthroughs", ar: "التطورات" } },
  { href: "#roi-calculator", label: { en: "ROI Calculator", ar: "حاسبة العائد" } },
  { href: "#pricing", label: { en: "Pricing", ar: "الباقات والأسعار" } },
  { href: "#modules", label: { en: "Modules", ar: "الوحدات" } },
];

export const HERO_COPY = {
  eyebrow: {
    en: "BUILT FOR MULTI-WIRE DIAMOND SAW PLANTS · PROVEN ACROSS 142 REAL CUTTING OPERATIONS",
    ar: "نظام تشغيل مصانع الرخام والجرانيت (Multi-Wire Diamond Saws) · مجرّب على 142 عملية قطع فعلية",
  },
  titleLead: {
    en: "Run Your Marble Plant From Block Yard to Export —",
    ar: "تحكّم في مصنع الرخام من البلوك لحد التصدير —",
  },
  titleHighlight: {
    en: "Before a Wire Breaks.",
    ar: "قبل ما السلك يتقطع أو البلوك يضيع.",
  },
  subtitle: {
    en: "StonePlant OS combines MES, PLC Historian, Production ERP, and Operations Research (OR) in one platform built specifically for multi-wire diamond saw factories. Turn raw machine CSVlog.CSV files into optimal cutting recipes, early wire-break alerts, and true cost-per-m² profitability.",
    ar: "StonePlant OS هو نظام تشغيل متكامل (MES + PLC Historian + Production ERP + AI) مصمم خصيصاً لماكينات السلك الماسي متعدد الأسلاك. يقرأ ملفات الـ CSVlog.CSV من الماكينة، يخطّط مزيج السماكات ووصفة التقطيع ببحوث العمليات (OR)، ينبّهك قبل انعواج أو قطع السلك، ويحسب لك التكلفة والربح الحقيقي لكل متر مربع ولكل طلبية.",
  },
  ctaDashboard: {
    en: "Launch Command Center",
    ar: "تشغيل لوحة القيادة",
  },
  ctaSignIn: {
    en: "Get a Free 48-Hour Log Audit",
    ar: "ابعت ملف CSVlog.CSV وخد تقرير مجاني في 48 ساعة",
  },
  ctaRoi: {
    en: "Calculate Factory ROI",
    ar: "احسب عائد مصنعك",
  },
  ctaExplore: {
    en: "Book a 20-Min Live Demo",
    ar: "احجز ديمو لايف (20 دقيقة)",
  },
  trustLine: {
    en: "MES + PLC Historian + Production ERP + Operations Research (OR) + AI Data Agent",
    ar: "MES + أرشفة PLC + Production ERP + بحوث العمليات (OR) + مساعد الذكاء الاصطناعي",
  },
};

export const PROOF_BAR_ITEMS: { value: string; label: BilingualText }[] = [
  {
    value: "142",
    label: {
      en: "Documented cutting operations at Maadi Marble",
      ar: "عملية قطع موثقة في Maadi Marble",
    },
  },
  {
    value: "65,432 m²",
    label: {
      en: "Marble area cut & logged",
      ar: "مساحة رخام مقطوعة ومسجلة",
    },
  },
  {
    value: "14,162",
    label: {
      en: "Slabs · 41 diamond wires · 18 stone types",
      ar: "بلاطة · 41 سلك ماسي · 18 نوع حجر",
    },
  },
  {
    value: "16 A4",
    label: {
      en: "Bilingual EN/AR reports · 5 RBAC roles",
      ar: "تقرير A4 عربي/إنجليزي · 5 مستويات صلاحيات",
    },
  },
];

export interface SavingsRow {
  item: BilingualText;
  impact: BilingualText;
  estimate: BilingualText;
  isTotal?: boolean;
}

export const ESTIMATED_SAVINGS_ROWS: SavingsRow[] = [
  {
    item: { en: "1. Diamond Wire Waste Reduction", ar: "1. تقليل هدر السلك الماسي" },
    impact: {
      en: "Lower excess wear and prevent mid-block snaps",
      ar: "خفض الاستهلاك الزائد ومنع القطع المفاجئ",
    },
    estimate: { en: "$1,500 – $3,000 / mo", ar: "$1,500 – $3,000 / شهر" },
  },
  {
    item: { en: "2. Recover Hidden Downtime Hours", ar: "2. استرجاع ساعات التوقف المخفية" },
    impact: {
      en: "Lift machine utilization & throughput by 10%–15%",
      ar: "رفع استغلال الماكينة وزيادة الإنتاجية 10%–15%",
    },
    estimate: { en: "$3,000 – $6,000 / mo", ar: "$3,000 – $6,000 / شهر" },
  },
  {
    item: { en: "3. Accurate Pricing & Margin Protection", ar: "3. ضبط التسعير ومنع التسرب المالي" },
    impact: {
      en: "Surface high-cost stones and protect 3%–5% margin",
      ar: "كشف الأحجار ذات التكلفة المرتفعة وتحسين الهامش 3%–5%",
    },
    estimate: { en: "$1,500 – $2,500 / mo", ar: "$1,500 – $2,500 / شهر" },
  },
  {
    item: { en: "4. Fewer Damaged Blocks & Emergency Repairs", ar: "4. تقليل تلف البلوكات والصيانة الطارئة" },
    impact: {
      en: "Detect wire tension & roller groove drift early",
      ar: "اكتشاف مشاكل الشد والدرافيل مبكراً",
    },
    estimate: { en: "$500 – $1,500 / mo", ar: "$500 – $1,500 / شهر" },
  },
  {
    item: { en: "Estimated Monthly Total (1 Saw)", ar: "الإجمالي التقديري (لماكينة واحدة)" },
    impact: {
      en: "Subscription covered by preventing a single wire snap",
      ar: "تغطية الاشتراك من منع عطل أو قطع سلك واحد",
    },
    estimate: { en: "$6,500 – $13,000 / mo", ar: "$6,500 – $13,000 / شهر" },
    isTotal: true,
  },
];

export interface PricingTier {
  id: string;
  name: BilingualText;
  badge?: BilingualText;
  monthly: BilingualText;
  annual: BilingualText;
  setup: BilingualText;
  summary: BilingualText;
  highlighted?: boolean;
}

export const PRICING_TIERS: PricingTier[] = [
  {
    id: "per-machine",
    name: { en: "Per-Machine Monthly", ar: "اشتراك شهري للماكينة" },
    badge: { en: "SIMPLE PRICING", ar: "تسعير بسيط وواضح" },
    monthly: { en: "$200 / mo", ar: "$200 / شهر" },
    annual: { en: "Per machine · All modules included", ar: "للماكينة الواحدة · شامل كافة الوحدات" },
    setup: { en: "Flexible monthly billing", ar: "اشتراك شهري مرن" },
    summary: {
      en: "Full StonePlant OS access for one multi-wire saw or production machine: PLC log.CSV import, Wire Break Guard, 5-station costing, Block Yard & QR, OR Suite, and AI Agent.",
      ar: "وصول كامل لنظام StonePlant OS لماكينة واحدة: استيراد ملفات الـ PLC، حارس انقطاع السلك، التكلفة التراكمية، ساحة البلوكات والـ QR، بحوث العمليات، والمساعد الذكي.",
    },
    highlighted: true,
  },
  {
    id: "one-time-setup",
    name: { en: "One-Time Setup", ar: "رسوم التأسيس (مرة واحدة)" },
    monthly: { en: "$1,000", ar: "$1,000" },
    annual: { en: "Paid once per factory", ar: "تُدفع لمرة واحدة فقط" },
    setup: { en: "Onboarding + calibration", ar: "تأسيس + معايرة + تدريب" },
    summary: {
      en: "One-time factory onboarding covering machine setup, PLC CSVlog.CSV calibration, roller groove & wire spec configuration, team training, and live rollout.",
      ar: "تأسيس كامل للمصنع لمرة واحدة يشمل إعداد الماكينات، معايرة ملفات CSVlog.CSV، ضبط مواصفات الدرافيل والأسلاك، وتدريب فريق التشغيل والإدارة.",
    },
  },
];

export const PRODUCTION_STATIONS: ProductionStation[] = [
  {
    id: "yard",
    number: "01",
    icon: "view_in_ar",
    name: { en: "Block Yard & Squaring", ar: "استلام البلوك وترويسه" },
    machines: { en: "Yard Registry · Squaring Saw", ar: "ساحة البلوكات · منشار الترويس" },
    costComponent: { en: "Raw Block + Freight + Squaring", ar: "خامة البلوك + النقل + الترويس" },
    addedCostPerM2: 14.2,
    sqlView: "raw_blocks · bundle_cost_kpis",
    description: {
      en: "Registers incoming quarry blocks with purchase price, transport cost, net squared dimensions, and squaring waste before the block ever reaches the saw.",
      ar: "يسجّل البلوكات الواردة من المحجر بتكلفة الشراء والنقل والمقاسات الصافية بعد الترويس وهالك التربيع قبل دخول النشر.",
    },
    outputs: [
      { en: "Quarry block lineage & landed cost", ar: "تتبع مصدر البلوك والتكلفة الواصلة" },
      { en: "Squared volume & waste tracking", ar: "حساب الحجم الصافي وهالك الترويس" },
    ],
  },
  {
    id: "sawing",
    number: "02",
    icon: "precision_manufacturing",
    name: { en: "Primary Sawing", ar: "النشر والتقطيع" },
    machines: { en: "Multi-Wire (MWS-01) · Gang Saw · Mono-Wire · Disc", ar: "مالتي واير · شاسيه · مونو واير · ديسك" },
    costComponent: { en: "Diamond Wire + Power + Labor + Depr.", ar: "السلك الماسي + الكهرباء + العمالة + الإهلاك" },
    addedCostPerM2: 11.8,
    sqlView: "operation_kpis · operation_cost_kpis",
    description: {
      en: "Ingests 28-channel PLC telemetry, tracks First/Second-use diamond wire wear (m/m²), 736-groove roller drums, and Wire Break Guard early-warning alerts.",
      ar: "يستقبل 28 قناة PLC، ويتتبع تآكل السلك الماسي (م/م²) ومجاري الدرافيل (736 مجرى) وحارس انقطاع السلك اللحظي.",
    },
    outputs: [
      { en: "Slab bundles (L×W×H×52) created automatically", ar: "إنشاء طاولات الألواح (slab_bundles) تلقائياً" },
      { en: "28ch PLC historian + Wire Break Guard", ar: "أرشفة 28 قناة PLC وحماية السلك" },
    ],
  },
  {
    id: "treatment",
    number: "03",
    icon: "science",
    name: { en: "Resin & Curing Treatment", ar: "المعالجة (شبك وإيبوكسي وفرن)" },
    machines: { en: "Netting Line · Epoxy Resin · Curing Oven", ar: "خط الشبك · الإيبوكسي · فرن التجفيف" },
    costComponent: { en: "Epoxy Chemicals + Mesh + Oven Energy", ar: "كيماويات الإيبوكسي + الشبك + طاقة الفرن" },
    addedCostPerM2: 4.6,
    sqlView: "bundle_cost_kpis",
    description: {
      en: "Logs fiberglass mesh, resin/hardener ratios, and oven curing cycles per bundle—adding exact chemical and thermal costs into the running m² ledger.",
      ar: "يسجّل استهلاك الشبك وكيماويات الإيبوكسي ودورات فرن المعالجة لكل طاولة ويضيف تكلفتها مباشرة على المتر المربع.",
    },
    outputs: [
      { en: "Exact resin & mesh cost per m²", ar: "تكلفة الإيبوكسي والشبك بدقة للمتر" },
      { en: "Batch curing quality & cycle trace", ar: "تتبع جودة المعالجة ودورات الفرن" },
    ],
  },
  {
    id: "finishing",
    number: "04",
    icon: "auto_fix_high",
    name: { en: "Surface Finishing", ar: "التشطيب (جلاية · رمالة · بشردة)" },
    machines: { en: "Line Polisher · Sandblaster · Bush-Hammer", ar: "جلاية أوتوماتيك · رمالة · بشردة" },
    costComponent: { en: "Polishing Abrasives + Water + Breakage", ar: "أحجار الجلي + الطاقة + إعادة توزيع الكسر" },
    addedCostPerM2: 5.4,
    sqlView: "bundle_cost_kpis · slab_cost_kpis",
    description: {
      en: "Tracks abrasive consumption and surface finish grade. If slabs crack or break on the polisher, the SQL engine automatically redistributes their cost onto surviving intact m².",
      ar: "يتتبع استهلاك أحجار الجلي ودرجة التشطيب. وإذا انكسر أي لوح على الجلاية، يعيد النظام توزيع تكلفته تلقائياً على الأمتار السليمة المتبقية.",
    },
    outputs: [
      { en: "Auto-split Grade B sub-bundles (zero friction)", ar: "تقسيم تلقائي لدرجة B بدون تعطيل العامل" },
      { en: "Auto breakage cost redistribution", ar: "إعادة توزيع تلقائية لتكلفة الألواح المكسورة" },
    ],
  },
  {
    id: "fabrication",
    number: "05",
    icon: "carpenter",
    name: { en: "Cut-to-Size & Fabrication", ar: "التفصيل والمقاسات والتصدير" },
    machines: { en: "Bridge Saw · 5-Axis CNC · Waterjet", ar: "فريزة Bridge Saw · CNC · Waterjet" },
    costComponent: { en: "Blade Wear + Cutting Waste + QR Export", ar: "تآكل القرص + هالك التفصيل + ملصقات QR" },
    addedCostPerM2: 6.5,
    sqlView: "slab_cost_kpis · orders",
    description: {
      en: "Converts bundles into individual QR-labeled export slabs with net dimensions & photos, absorbs bridge-saw offcut waste, and locks final net margin on customer orders.",
      ar: "يحوّل الطاولات بضغطة زر إلى ألواح فردية بصورة ومقاس صافي وملصق QR، ويحسب هالك الفريزة ليُظهر صافي ربح الطلبية الحقيقي.",
    },
    outputs: [
      { en: "Individual QR slabs with photo & net size", ar: "ألواح فردية بملصق QR وصورة ومقاس صافي" },
      { en: "True final order Gross Margin %", ar: "هامش الربح النهائي الحقيقي للطلبية" },
    ],
  },
];

export const BREAKTHROUGHS: BreakthroughItem[] = [
  {
    number: "01",
    tag: { en: "END-TO-END LINE", ar: "خط إنتاج متكامل" },
    icon: "conveyor_belt",
    title: {
      en: "From Single Saw Tracking to Complete 5-Station Factory Control",
      ar: "من «متابعة ماكينة واحدة» إلى «خط إنتاج متكامل من 5 محطات»",
    },
    before: {
      en: "Visibility stopped the moment a slab bundle left the multi-wire saw (MWS-01).",
      ar: "قبل: كان النظام يتوقف عند خروج الطاولة من منشار السلك (MWS-01) فقط.",
    },
    after: {
      en: "Tracks every stone seamlessly across 5 sequential stations: Yard & Squaring → Sawing (Multi-Wire, Gang, Mono, Disc) → Resin & Oven → Finishing (Polisher, Sandblast, Bush-Hammer) → Fabrication (Bridge Saw, CNC, Waterjet).",
      ar: "بعد: يتابع الحجر عبر 5 محطات متتالية: استلام البلوك وترويسه ← النشر (مالتي واير، شاسيه، مونو، ديسك) ← المعالجة (شبك وإيبوكسي وفرن) ← التشطيب (جلاية، رمالة، بشردة) ← التفصيل والمقاسات (Bridge Saw / CNC / Waterjet).",
    },
    highlight: { en: "Full 5-Station Floor Coverage", ar: "تغطية شاملة لـ 5 محطات إنتاج" },
  },
  {
    number: "02",
    tag: { en: "CUMULATIVE COSTING", ar: "التكلفة التراكمية والهالك" },
    icon: "account_balance",
    title: {
      en: "True Cumulative Cost per m² + Automatic Breakage Redistribution",
      ar: "تكلفة المتر المربع الحقيقية «التراكمية» وإعادة توزيع الكسر تلقائياً",
    },
    before: {
      en: "You only knew raw block cost plus wire and electricity during sawing.",
      ar: "قبل: كنت تعرف تكلفة البلوك + تكلفة السلك والكهرباء في النشر فقط.",
    },
    after: {
      en: "SQL Views (bundle_cost_kpis & slab_cost_kpis) accumulate Raw Block + Freight + Squaring + Sawing + Epoxy + Abrasives + Fabrication. If 2 slabs break on the polisher or waste rises on the CNC, cost automatically redistributes across surviving intact m².",
      ar: "بعد: تحسب عروض SQL (bundle_cost_kpis وslab_cost_kpis) التكلفة المتراكمة بعد كل محطة، وإذا انكسر لوحان أثناء الجلي أو زاد الهالك في الفريزة، يعيد النظام توزيع التكلفة على الأمتار السليمة تلقائياً.",
    },
    highlight: { en: "Zero Hidden Breakage Losses", ar: "لا خسائر مخفية بسبب الكسر أو الهالك" },
  },
  {
    number: "03",
    tag: { en: "BUNDLE + QR SLABS", ar: "الطاولة + اللوح الفردي" },
    icon: "qr_code_2",
    title: {
      en: "Dual-Mode Flexibility: Fast Bundle Auto-Split + Luxury Export QR Slabs",
      ar: "مرونة كاملة للعمال والبيع: نظام «الطاولة + اللوح الفردي + التقسيم التلقائي»",
    },
    before: {
      en: "Rigid systems either force slow barcoding on every slab or lose track of graded/export pieces.",
      ar: "قبل: الأنظمة إما تعطل العمال بطباعة باركود لكل لوح أو تفقد تتبع الألواح الفاخرة ودرجات الفرز.",
    },
    after: {
      en: "Fast Mode: Workers run on slab_bundles; sorting 5 Grade-B slabs out of 30 auto-splits a sub-bundle with zero barcode friction. Export Mode: One click converts any bundle into individual slabs with net size, photo & QR label.",
      ar: "الوضع السريع: العمل على مستوى الطاولة مع تقسيم تلقائي لدرجة B بدون تعطيل. الوضع الفاخر/التصدير: بضغطة زر تتحول أي طاولة إلى ألواح فردية (slabs) لكل لوح مقاس صافي وصورة وملصق QR Code.",
    },
    highlight: { en: "Zero Shop-Floor Friction", ar: "سرعة للعمال + فخامة للتصدير" },
  },
  {
    number: "04",
    tag: { en: "OFFLINE TERMINAL", ar: "تابلت المصنع بالكاميرا" },
    icon: "qr_code_scanner",
    title: {
      en: "Real Shop-Floor Execution With Offline Tablet & Camera QR Scanning",
      ar: "تشغيل فعلي من أرض المصنع بالتابلت والكاميرا (حتى بدون إنترنت)",
    },
    before: {
      en: "Workers relied on paper sheets and delayed office data entry whenever Wi-Fi dropped.",
      ar: "قبل: اعتماد على الأوراق وإدخال متأخر للبيانات عند انقطاع الشبكة داخل المصنع.",
    },
    after: {
      en: "Dedicated /dashboard/floor-terminal features oversized glove-friendly buttons, full offline PWA queueing with automatic sync, and live mobile/tablet camera QR scanning to start/finish runs or audit stock instantly.",
      ar: "شاشة مبسطة للعمال (/dashboard/floor-terminal) بأزرار كبيرة تعمل Offline وتُزامن تلقائياً، مع قراءة الـ QR بالكاميرا مباشرة لبدء أو إنهاء التشغيلة أو جرد اللوح فوراً.",
    },
    highlight: { en: "Offline-First + Camera QR", ar: "يعمل أوفلاين + كاميرا QR" },
  },
];

export const GROWTH_PILLARS: GrowthPillar[] = [
  {
    metric: "+14% – 22% (Modeled)",
    badge: { en: "MODELED REVENUE LIFT", ar: "نمو إيرادات تقديري" },
    title: { en: "More Billable m² Across All 5 Stations", ar: "مزيد من الأمتار المربعة عبر الـ 5 محطات" },
    description: {
      en: "Recover hidden downtime in sawing, curing, polishing, and CNC—turning existing machines into higher monthly revenue without new capex.",
      ar: "استعد ساعات التوقف المخفية في النشر والمعالجة والجلي والفريزة، وحوّل ماكيناتك الحالية إلى إيرادات شهرية أعلى دون شراء معدات جديدة.",
    },
  },
  {
    metric: "−10% – 18% (Modeled)",
    badge: { en: "MODELED COST COMPRESSION", ar: "خفض تكاليف تقديري" },
    title: { en: "Lower Wire, Epoxy & Abrasive Spend", ar: "خفض هدر السلك والإيبوكسي وأحجار الجلي" },
    description: {
      en: "Track diamond wire wear (m/m²), Wire Break Guard alerts, epoxy chemical ratios, and polishing abrasives per stone variety.",
      ar: "تتبّع تآكل السلك الماسي، وتنبيهات حارس السلك، ونسب الإيبوكسي، وأحجار الجلي لكل نوع حجر بدقة.",
    },
  },
  {
    metric: "Breakage-Adjusted",
    badge: { en: "BREAKAGE-ADJUSTED MARGIN", ar: "هامش ربح بعد الكسر" },
    title: { en: "Zero Blind Spots From Breakage or Waste", ar: "صفر مفاجآت من الكسر وهالك الفريزة" },
    description: {
      en: "Automatic SQL cost redistribution absorbs cracked slabs and CNC offcuts into remaining intact m² so every quote defends real net profit.",
      ar: "إعادة توزيع تلقائية لتكلفة الألواح المكسورة وهالك الفريزة على الأمتار السليمة لتعرف هامش الربح الحقيقي لكل طلبية.",
    },
  },
  {
    metric: "5 Stations",
    badge: { en: "MODULAR SAAS SCALE", ar: "توسع SaaS مرن" },
    title: { en: "Toggle Any Stage via PlatformConfig", ar: "فعّل المراحل حسب حجم مصنعك" },
    description: {
      en: "Deploy for a single Multi-Wire saw, a Polishing/Bridge-Saw workshop, or a multi-plant enterprise—all on one offline-ready platform.",
      ar: "شغّله لمصنع مالتي واير فقط، أو ورشة جلي وفريزة، أو مجموعة مصانع متكاملة على منصة واحدة تعمل أوفلاين.",
    },
  },
];

export const PLATFORM_STATS: StatItem[] = [
  {
    value: "5",
    unit: "Stations",
    label: { en: "End-to-End Stone Line", ar: "محطات إنتاج متتالية" },
    detail: {
      en: "Block Yard → Sawing → Resin/Oven → Finishing → Bridge Saw/CNC.",
      ar: "ساحة البلوكات ← النشر ← الإيبوكسي والفرن ← الجلي ← الفريزة وCNC.",
    },
  },
  {
    value: "28",
    unit: "ch @ 5s",
    label: { en: "PLC Sensor Channels", ar: "قناة استشعار PLC" },
    detail: {
      en: "5-second raw telemetry downsampled to 60s buckets with Wire Break Guard.",
      ar: "قراءات كل 5 ثوانٍ مجمّعة في فواصل 60 ثانية مع حارس انقطاع السلك.",
    },
  },
  {
    value: "SQL-First",
    unit: "Views",
    label: { en: "Cumulative Cost Views", ar: "تكلفة تراكمية بـ SQL" },
    detail: {
      en: "bundle_cost_kpis & slab_cost_kpis auto-redistribute breakage & waste.",
      ar: "عروض bundle_cost_kpis وslab_cost_kpis تعيد توزيع الكسر والهالك تلقائياً.",
    },
  },
  {
    value: "Offline",
    unit: "QR PWA",
    label: { en: "Floor Terminal & Camera", ar: "تابلت المصنع بالكاميرا" },
    detail: {
      en: "Oversized worker buttons + camera QR scanning with automatic sync.",
      ar: "أزرار كبيرة للعمال + مسح QR بالكاميرا مع مزامنة تلقائية عند عودة الشبكة.",
    },
  },
];

export const COMPARISON_FEATURES: ComparisonFeature[] = [
  {
    feature: {
      en: "5-Station End-to-End Stone Tracking (Yard → Saw → Epoxy → Polisher → CNC)",
      ar: "تتبع متكامل لـ 5 محطات (بلوك ← نشر ← إيبوكسي ← جلي ← فريزة CNC)",
    },
    spreadsheets: "no",
    genericErp: "partial",
    plcOnly: "no",
    wirecutOs: "yes",
  },
  {
    feature: {
      en: "Cumulative SQL Costing + Automatic Breakage & Waste Cost Redistribution",
      ar: "تكلفة تراكمية عبر SQL + إعادة توزيع تلقائية لتكلفة الكسر والهالك",
    },
    spreadsheets: "no",
    genericErp: "no",
    plcOnly: "no",
    wirecutOs: "yes",
  },
  {
    feature: {
      en: "Dual-Mode Inventory: Fast Bundle Auto-Split + Luxury Export QR Slabs",
      ar: "مرونة مزدوجة: تقسيم تلقائي للطاولات + تحويل بضغطة زر لألواح فردية بـ QR",
    },
    spreadsheets: "no",
    genericErp: "no",
    plcOnly: "no",
    wirecutOs: "yes",
  },
  {
    feature: {
      en: "Native 3-Block PLC log.CSV Parser (28ch @ 5s) + Live Wire Break Guard",
      ar: "قراءة تلقائية لملفات PLC log.CSV (28 قناة) + حارس انقطاع السلك اللحظي",
    },
    spreadsheets: "no",
    genericErp: "no",
    plcOnly: "partial",
    wirecutOs: "yes",
  },
  {
    feature: {
      en: "Changsha Beto DX3623J 736-Groove Drum & First/Second-Use Wire Lifecycle",
      ar: "تتبع درافيل الـ 736 مجرى ودورة حياة السلك الماسي للاستخدام الأول والثاني",
    },
    spreadsheets: "no",
    genericErp: "no",
    plcOnly: "no",
    wirecutOs: "yes",
  },
  {
    feature: {
      en: "Offline Shop-Floor Tablet Terminal (/dashboard/floor-terminal) + Camera QR",
      ar: "شاشة عمال أوفلاين (/dashboard/floor-terminal) + قراءة QR بالكاميرا مباشرة",
    },
    spreadsheets: "no",
    genericErp: "no",
    plcOnly: "no",
    wirecutOs: "yes",
  },
  {
    feature: {
      en: "Built-In Operations Research (Scheduler, Yield, Monte Carlo) + AI Analyst",
      ar: "بحوث عمليات مدمجة (جدولة، تحسين العائد، مونت كارلو) + محلل ذكاء اصطناعي",
    },
    spreadsheets: "no",
    genericErp: "no",
    plcOnly: "no",
    wirecutOs: "yes",
  },
  {
    feature: {
      en: "Modular SaaS (PlatformConfig) + Native Bilingual EN/AR RTL",
      ar: "منتج SaaS مرن (تفعيل/إخفاء المراحل) + دعم أصلي عربي/إنجليزي RTL",
    },
    spreadsheets: "no",
    genericErp: "partial",
    plcOnly: "no",
    wirecutOs: "yes",
  },
];

export const TRANSFORMATION_SCENARIOS: TransformationScenario[] = [
  {
    id: "breakage-cost",
    label: { en: "2 Slabs Break on Polisher", ar: "كسر لوحين أثناء الجلي" },
    icon: "auto_fix_high",
    beforeTitle: {
      en: "Traditional Factory: Hidden Loss Destroys Order Margin",
      ar: "المصنع التقليدي: خسارة مخفية تلتهم ربح الطلبية",
    },
    beforeSteps: [
      {
        en: "2 slabs out of a 30-slab bundle crack on the line polisher after already consuming block, wire, and epoxy costs.",
        ar: "ينكسر لوحان من طاولة 30 لوحاً على الجلاية بعد أن استهلكا بالفعل خامة البلوك والسلك والإيبوكسي.",
      },
      {
        en: "Accounting still uses the original sawing cost per m²—completely ignoring the 6.7% yield loss.",
        ar: "تستمر الحسابات باستخدام تكلفة النشر القديمة للمتر المربع متجاهلة تماماً خسارة 6.7% من الكمية.",
      },
      {
        en: "Sales ships the order believing it made 25% margin while real net profit silently drops.",
        ar: "تشحن المبيعات الطلبية معتقدة أن الربح 25% بينما تآكل صافي الربح الحقيقي بصمت.",
      },
    ],
    beforeOutcome: {
      en: "Fake margin reports and silent profit leakage on every fragile stone.",
      ar: "تقارير أرباح وهمية وتسرب صامت للأرباح في كل حجر قابل للكسر.",
    },
    afterTitle: {
      en: "StonePlant OS: Instant Automatic Cost Redistribution",
      ar: "مع StonePlant OS: إعادة توزيع تلقائية وفورية للتكلفة",
    },
    afterSteps: [
      {
        en: "Operator taps 2 broken slabs on /dashboard/floor-terminal (even offline) or scans the bundle QR.",
        ar: "يسجّل العامل كسر لوحين بضغطة زر على شاشة أرض المصنع (حتى أوفلاين) أو بمسح الـ QR.",
      },
      {
        en: "bundle_cost_kpis & slab_cost_kpis automatically redistribute all accumulated costs onto the 28 intact slabs.",
        ar: "تعيد عروض SQL تلقائياً توزيع كافة التكاليف المتراكمة على الـ 28 لوحاً السليمة المتبقية.",
      },
      {
        en: "Management and Sales immediately see the exact updated $/m² and true Gross Margin % before invoicing.",
        ar: "ترى الإدارة والمبيعات فوراً التكلفة المحدّثة للمتر المربع وهامش الربح الحقيقي قبل الفوترة.",
      },
    ],
    afterOutcome: {
      en: "Breakage-adjusted unit economics and instant protection of order profitability.",
      ar: "تكلفة وحدة معدّلة بعد الكسر وحماية فورية لربحية كل طلبية.",
    },
    impactBadge: { en: "Auto-Recalculates $/m² Live", ar: "إعادة حساب فورية لتكلفة المتر" },
  },
  {
    id: "bundle-split",
    label: { en: "Grade-B Sort & Export QR", ar: "فرز درجة B وتصدير QR" },
    icon: "qr_code_2",
    beforeTitle: {
      en: "Traditional Factory: Slow Barcoding or Lost Inventory",
      ar: "المصنع التقليدي: تعطيل العمال أو ضياع المخزون",
    },
    beforeSteps: [
      {
        en: "Workers sort 5 Grade-B slabs out of a 30-slab bundle; nobody updates the office spreadsheet.",
        ar: "يفرز العمال 5 ألواح درجة B من طاولة 30 لوحاً دون تحديث شيت المكتب.",
      },
      {
        en: "Export buyers ask for individual slab photos and net dimensions, requiring hours of manual WhatsApp photos.",
        ar: "يطلب عميل التصدير صوراً ومقاسات صافية لكل لوح مما يستغرق ساعات من التصوير اليدوي.",
      },
      {
        en: "Grade-A and Grade-B slabs get mixed in the yard, causing costly customer disputes.",
        ar: "تختلط ألواح الدرجة A وB في الساحة مما يسبب خلافات مكلفة مع العملاء.",
      },
    ],
    beforeOutcome: {
      en: "Inventory chaos, slow export sales, and frustrated shop-floor crews.",
      ar: "فوضى مخزنية، وبطء في مبيعات التصدير، وإرهاق لعمال المصنع.",
    },
    afterTitle: {
      en: "StonePlant OS: Zero-Friction Auto-Split + 1-Click QR Slabs",
      ar: "مع StonePlant OS: تقسيم تلقائي فوري + ألواح QR بضغطة زر",
    },
    afterSteps: [
      {
        en: "Fast Mode: Worker grades 5 slabs as Grade B; StonePlant OS auto-splits a sub-bundle with zero barcode printing.",
        ar: "الوضع السريع: يحدد العامل 5 ألواح درجة B فيقوم النظام بتقسيمها تلقائياً لطاولة فرعية بدون باركود.",
      },
      {
        en: "Luxury/Export Mode: One click converts any premium bundle into individual slabs with net size, photo & QR.",
        ar: "الوضع الفاخر: بضغطة زر تتحول أي طاولة لألواح فردية بصورة ومقاس صافي وملصق QR Code.",
      },
      {
        en: "Any worker scans a QR with their phone camera to verify stock, start CNC cutting, or load a container.",
        ar: "يمسح العامل الـ QR بكاميرا هاتفه لجرد اللوح أو بدء التفصيل أو تحميل الحاوية فوراً.",
      },
    ],
    afterOutcome: {
      en: "Low-friction shop-floor workflow paired with export-ready slab presentation.",
      ar: "سير عمل سريع للعمال مع عرض وتصدير احترافي للألواح.",
    },
    impactBadge: { en: "Dual-Mode Bundle + QR Slabs", ar: "نظام مزدوج: طاولة + لوح QR" },
  },
  {
    id: "tension-spike",
    label: { en: "Mid-Cut Tension Anomaly", ar: "ارتفاع مفاجئ في شد السلك" },
    icon: "shield",
    beforeTitle: {
      en: "Traditional Factory: Blind Until the Wire Snaps",
      ar: "المصنع التقليدي: لا أحد يعلم حتى ينقطع السلك",
    },
    beforeSteps: [
      {
        en: "A1/A2 wire tension drifts upward during a hard marble vein; nobody watches the PLC screen continuously.",
        ar: "يرتفع شد السلك A1/A2 تدريجياً داخل عرق رخام صلب دون مراقبة لحظية مستمرة.",
      },
      {
        en: "Diamond wire snaps mid-block, damaging half-cut slabs and halting the saw for hours of re-threading.",
        ar: "ينقطع السلك الماسي في منتصف البلوك فتتلف الألواح وتتوقف الماكينة لساعات لإعادة التركيب.",
      },
      {
        en: "Root cause is lost; the same wire batch or aggressive feed recipe repeats on the next shift.",
        ar: "يضيع السبب الجذري ويتكرر نفس الخطأ في الوردية التالية مع نفس البكرة أو وصفة التغذية.",
      },
    ],
    beforeOutcome: {
      en: "Lost marble block + destroyed wire spool + 4–8 hours unplanned downtime.",
      ar: "خسارة بلوك رخام + تلف بكرة سلك + توقف غير مخطط من 4 إلى 8 ساعات.",
    },
    afterTitle: {
      en: "StonePlant OS: Wire Break Guard & Instant Escalation",
      ar: "مع StonePlant OS: حارس السلك وتصعيد فوري قبل الكسر",
    },
    afterSteps: [
      {
        en: "Live edge agent scores tension & motor load drift every 5 seconds inside Wire Break Guard.",
        ar: "يقيّم الوكيل الطرفي انحراف الشد وحمل المحرك كل 5 ثوانٍ داخل حارس انقطاع السلك.",
      },
      {
        en: "Risk threshold triggers an instant Andon alert on the TV Wallboard so operators adjust feed velocity in time.",
        ar: "يُطلق تنبيه أندون فوري على شاشة المصنع ليقوم المشغل بتعديل سرعة التغذية قبل الانقطاع.",
      },
      {
        en: "60s telemetry and wire_kpis archive the event for engineers to refine the 12-slot step recipe.",
        ar: "تُحفظ قراءات الـ 60 ثانية ليقوم المهندسون بتحسين وصفة الخطوات ذات الـ 12 مرحلة.",
      },
    ],
    afterOutcome: {
      en: "Block saved, wire life extended, and recipe permanently improved.",
      ar: "إنقاذ البلوك، وإطالة عمر السلك، وتحسين وصفة القطع بشكل دائم.",
    },
    impactBadge: { en: "Prevents $3,000–$8,000 per snap", ar: "يمنع خسائر 3,000–8,000$ لكل انقطاع" },
  },
  {
    id: "executive-review",
    label: { en: "Executive Monthly Review", ar: "مراجعة الإدارة الشهرية" },
    icon: "auto_awesome",
    beforeTitle: {
      en: "Traditional Factory: 5 Days Merging Broken Spreadsheets",
      ar: "المصنع التقليدي: 5 أيام لتجميع شيتات إكسل متضاربة",
    },
    beforeSteps: [
      {
        en: "Accountants, production managers, and engineers bring three different Excel totals to the board meeting.",
        ar: "يحضر المحاسب ومدير الإنتاج والمهندس بثلاثة أرقام مختلفة للإنتاج والتكلفة في اجتماع الإدارة.",
      },
      {
        en: "Missing values are filled with 0s, distorting wire wear and energy averages across stone types.",
        ar: "تُملأ الخلايا الفارغة بأصفار فتشوّه متوسطات تآكل السلك وكثافة الطاقة.",
      },
      {
        en: "Strategic expansion decisions stall because leadership lacks trustworthy unit-economics data.",
        ar: "تتأخر قرارات التوسع وشراء الماكينات لغياب بيانات مالية وتشغيلية موثوقة.",
      },
    ],
    beforeOutcome: {
      en: "Slow decisions, internal friction, and zero audit trail.",
      ar: "قرارات بطيئة، وتضارب بين الأقسام، وغياب كامل لسجل التدقيق.",
    },
    afterTitle: {
      en: "StonePlant OS: Single Source of Truth + AI Data Agent",
      ar: "مع StonePlant OS: مصدر حقيقة واحد ومحلل ذكاء اصطناعي",
    },
    afterSteps: [
      {
        en: "All PostgreSQL KPI views guarantee UI, printable A4 reports, and CSV exports match to the decimal.",
        ar: "تضمن عروض PostgreSQL تطابق الشاشات والتقارير المطبوعة وملفات التصدير حتى آخر رقم عشري.",
      },
      {
        en: "Leadership asks the AI Data Agent in Arabic or English for instant root-cause and margin breakdowns.",
        ar: "يسأل المديرون محلل الذكاء الاصطناعي بالعربية أو الإنجليزية للحصول على تحليلات فورية من البيانات.",
      },
      {
        en: "Every uploaded file is archived immutably in raw-logs with full JSON diff audit history.",
        ar: "كل ملف أصلي محفوظ للأبد في الأرشيف مع سجل تدقيق تفصيلي غير قابل للتعديل.",
      },
    ],
    afterOutcome: {
      en: "Board-ready financial & engineering clarity in seconds, not weeks.",
      ar: "وضوح مالي وهندسي جاهز لمجلس الإدارة في ثوانٍ بدلاً من أسابيع.",
    },
    impactBadge: { en: "Single Source of Truth", ar: "مصدر حقيقة واحد بلا تضارب" },
  },
];

export const GROWTH_ROADMAP: GrowthMilestone[] = [
  {
    phase: { en: "PHASE 01", ar: "المرحلة 01" },
    window: { en: "Day 1", ar: "اليوم الأول" },
    title: { en: "Configure Your Stations & Upload Logs", ar: "تفعيل محطات مصنعك ورفع أول بيانات" },
    description: {
      en: "Toggle your active stations in PlatformConfig (Multi-Wire only, Finishing/CNC only, or Full 5-Station Plant) and upload your first log.CSV or block registry.",
      ar: "اختر محطات مصنعك من PlatformConfig (مالتي واير فقط، أو جلي وفريزة، أو 5 محطات كاملة) وارفع أول ملفات الـ PLC والبلوكات في دقائق.",
    },
    deliverables: [
      { en: "Live m², wire wear & cumulative cost baseline", ar: "مؤشرات المساحة وتآكل السلك والتكلفة التراكمية" },
      { en: "Arabic-Indic numeral & CSV auto-detection", ar: "تنظيف الأرقام العربية واستيراد تلقائي" },
      { en: "Immutable raw-logs CSV archive", ar: "أرشيف دائم للملفات الأصلية" },
    ],
  },
  {
    phase: { en: "PHASE 02", ar: "المرحلة 02" },
    window: { en: "Week 2", ar: "الأسبوع الثاني" },
    title: { en: "Offline Floor Terminal, QR & Wire Guard", ar: "تابلت المصنع أوفلاين وQR وحارس السلك" },
    description: {
      en: "Hand tablets to operators on /dashboard/floor-terminal with camera QR scanning, activate Bundle Auto-Split, DX3623J 736-groove tracking, and Wire Break Guard.",
      ar: "سلّم العمال التابلت على شاشة أرض المصنع بكاميرا الـ QR، وفعّل التقسيم التلقائي للطاولات، وتتبع الـ 736 مجرى، وحارس انقطاع السلك.",
    },
    deliverables: [
      { en: "Offline tablet runs + camera QR scanning", ar: "تشغيل أوفلاين بالتابلت ومسح QR بالكاميرا" },
      { en: "Automatic breakage cost redistribution", ar: "إعادة توزيع تلقائية لتكلفة الكسر والهالك" },
      { en: "Wire Break Guard & TV Andon Wallboard", ar: "حارس انقطاع السلك وشاشة الأندون الحية" },
    ],
  },
  {
    phase: { en: "PHASE 03", ar: "المرحلة 03" },
    window: { en: "Day 30+", ar: "اليوم 30+" },
    title: { en: "Autonomous Scaling, OR & AI Analyst", ar: "التوسع الذكي وبحوث العمليات والذكاء الاصطناعي" },
    description: {
      en: "Run Operations Research job scheduling, slab yield optimization, Monte Carlo delivery forecasts, Export QR catalogs, and AI Data Agent insights across multiple plants.",
      ar: "شغّل جدولة بحوث العمليات، ومحسّن العائد، وتوقعات مونت كارلو، وكتالوجات التصدير بالـ QR، ومحلل الذكاء الاصطناعي عبر عدة مصانع.",
    },
    deliverables: [
      { en: "OR Scheduler & Commercial Quoting", ar: "جدولة بحوث العمليات والتسعير التجاري" },
      { en: "Luxury Export individual QR slab catalog", ar: "كتالوج ألواح التصدير الفردية بـ QR وصور" },
      { en: "Multi-machine & multi-tenant RLS scale", ar: "توسع لعدة ماكينات ومصانع بعزل RLS" },
    ],
  },
];

export const PERSONAS: PersonaCard[] = [
  {
    id: "manufacturers",
    badge: { en: "FOR MANUFACTURERS & PLANT OWNERS", ar: "للمصانع وأصحاب الإنتاج والإدارة" },
    title: {
      en: "Know True Cumulative Profit Across Every Station & Order.",
      ar: "اعرف صافي الربح التراكمي الحقيقي عبر كل محطة وطلبية.",
    },
    subtitle: {
      en: "Built for Factory Owners, Plant Directors, Production Managers & Finance Teams",
      ar: "مصمم لمالكي المصانع، ومديري التشغيل والإنتاج، والإدارات المالية والمبيعات",
    },
    summary: {
      en: "Stop pricing marble from sawing costs alone. StonePlant OS accumulates Raw Block, Freight, Squaring, Sawing, Epoxy, Polishing Abrasives, and CNC Fabrication—and automatically redistributes breakage & waste onto surviving intact m².",
      ar: "توقف عن تسعير الرخام بتكلفة النشر فقط. يجمع StonePlant OS تكلفة البلوك والنقل والترويس والنشر والإيبوكسي وأحجار الجلي والفريزة—ويعيد توزيع الكسر والهالك تلقائياً على الأمتار السليمة.",
    },
    highlights: [
      {
        icon: "account_balance",
        title: { en: "5-Station Cumulative Costing & Breakage", ar: "التكلفة التراكمية لـ 5 محطات وإعادة توزيع الكسر" },
        description: {
          en: "SQL views (bundle_cost_kpis & slab_cost_kpis) track every dollar added per station and auto-redistribute cracked slab losses onto remaining intact m².",
          ar: "تتبع كل دولار يُضاف في كل محطة وإعادة توزيع تلقائية لتكلفة الألواح المكسورة وهالك الفريزة على الأمتار السليمة المتبقية.",
        },
        metric: { en: "True Net Margin %", ar: "صافي الربح الحقيقي %" },
      },
      {
        icon: "qr_code_2",
        title: { en: "Fast Bundle Auto-Split + Luxury Export QR", ar: "تقسيم تلقائي للطاولات + ألواح تصدير QR" },
        description: {
          en: "Grade 5 Grade-B slabs out of 30 to auto-split a sub-bundle with zero friction, or convert any premium bundle into individual QR slabs with net size & photos.",
          ar: "فرز 5 ألواح درجة B يقسّم الطاولة تلقائياً بدون تعطيل، وبضغطة زر تحوّل أي طاولة لألواح تصدير فردية بصورة ومقاس وQR.",
        },
        metric: { en: "slab_bundles + slabs QR", ar: "طاولات + ألواح فردية QR" },
      },
      {
        icon: "trending_down",
        title: { en: "Cut Diamond Wire & Chemical Waste", ar: "خفض هدر السلك الماسي والكيماويات" },
        description: {
          en: "Compare wire suppliers across First/Second use (m/m²), epoxy resin consumption, and polishing abrasive efficiency objectively per stone hardness.",
          ar: "قارن موردي الأسلاك (م/م²) واستهلاك الإيبوكسي وأحجار الجلي بموضوعية لكل نوع رخام.",
        },
        metric: { en: "Modeled: −10% to −18% consumables", ar: "تقدير نموذجي: وفر 10%–18% في المستلزمات" },
      },
      {
        icon: "schedule",
        title: { en: "Recover Hidden Machine Capacity", ar: "استعادة الطاقة الإنتاجية المهدورة" },
        description: {
          en: "3-tier SQL downtime separates real setup/stop delays from Fri–Sat off-shifts and holidays—modeled to unlock +14%–22% more billable m².",
          ar: "يفصل التوقفات الفعلية عن العطلات الأسبوعية والرسمية—بنموذج تقديري لتحرير +14% إلى 22% طاقة إنتاجية إضافية.",
        },
        metric: { en: "Modeled: +14%–22% capacity lift", ar: "تقدير نموذجي: +14%–22% طاقة إنتاجية" },
      },
      {
        icon: "tune",
        title: { en: "Modular SaaS for Any Factory Setup", ar: "منصة مرنة تناسب أي مصنع أحجار" },
        description: {
          en: "Enable or hide any station in PlatformConfig—whether you run Multi-Wire only, Polisher + Bridge Saw, or a full 5-station industrial complex.",
          ar: "فعّل أو أخفِ أي محطة من الإعدادات سواء كان مصنعك مالتي واير فقط أو جلاية وفريزة أو خطاً متكاملاً.",
        },
        metric: { en: "PlatformConfig Modular", ar: "إعدادات مرنة لكل مصنع" },
      },
      {
        icon: "tv",
        title: { en: "Executive Wallboard & AI Data Analyst", ar: "شاشة العرض التنفيذية ومحلل الذكاء الاصطناعي" },
        description: {
          en: "Live TV wallboard for Andon escalations and takt pace, plus a manager-only AI Data Agent answering Arabic/English questions directly from SQL.",
          ar: "شاشة متابعة حية للمصنع مع مساعد ذكاء اصطناعي للمديرين يجيب بالعربية والإنجليزية من قاعدة البيانات مباشرة.",
        },
        metric: { en: "Real-time AI + Wallboard", ar: "رؤية لحظية وذكاء اصطناعي" },
      },
    ],
  },
  {
    id: "engineers",
    badge: { en: "FOR ENGINEERS & TECHNICAL TEAMS", ar: "للمهندسين والفرق الفنية والتشغيل" },
    title: {
      en: "PLC Telemetry, Offline Floor Terminals & Operations Research.",
      ar: "قراءات PLC دقيقة، وتابلت أرض المصنع أوفلاين، وبحوث عمليات.",
    },
    subtitle: {
      en: "Built for PLC, Mechanical, Industrial, Process & Maintenance Engineers",
      ar: "مصمم لمهندسي التحكم PLC، والميكانيكا، والهندسة الصناعية، والعمليات، والصيانة",
    },
    summary: {
      en: "From 28-channel 5s multi-wire PLC streams and 736-groove drum geometry to offline camera QR floor terminals and future-ready Polisher/CNC PLC ingestion—all backed by SQL-first security_invoker views.",
      ar: "من قراءات 28 قناة PLC وهندسة درافيل الـ 736 مجرى، إلى تابلت أرض المصنع الأوفلاين بكاميرا الـ QR، وجاهزية استقبال PLC الجلايات والفريزات—كل ذلك فوق عروض SQL محكمة.",
    },
    highlights: [
      {
        icon: "monitoring",
        title: { en: "28-Channel PLC Historian & Future-Ready Schema", ar: "مؤرخ 28 قناة PLC وبنية جاهزة للجلايات والفريزات" },
        description: {
          en: "Ingests 3-block MWS-01 log.CSV (12-slot recipes + 5s→60s telemetry) today, with schema ready to ingest Polisher & Bridge Saw/CNC PLC logs with zero DB changes.",
          ar: "يستورد ملفات MWS-01 اليوم، مع بنية قاعدة بيانات جاهزة لاستقبال ملفات PLC الجلايات والفريزات مستقبلاً دون أي تعديل.",
        },
        metric: { en: "Multi-Machine PLC Ready", ar: "جاهز لكل ماكينات المصنع" },
      },
      {
        icon: "qr_code_scanner",
        title: { en: "Offline Floor Terminal + Camera QR", ar: "شاشة أرض المصنع أوفلاين + كاميرا QR" },
        description: {
          en: "/dashboard/floor-terminal gives operators glove-friendly buttons, offline PWA queuing with idempotent sync, and instant camera QR scanning.",
          ar: "شاشة /dashboard/floor-terminal بأزرار كبيرة تعمل أوفلاين وتزامن تلقائياً مع قراءة QR بالكاميرا لبدء وإنهاء التشغيلات.",
        },
        metric: { en: "Offline PWA + Camera QR", ar: "أوفلاين + مسح QR فوري" },
      },
      {
        icon: "shield",
        title: { en: "Wire Break Guard (Live Edge Telemetry)", ar: "حارس انقطاع السلك (قراءات لحظية)" },
        description: {
          en: "Streams live saw readings over Bearer-authenticated API, scores tension/load break risk in real time, and escalates anomalies directly to Andon calls.",
          ar: "يبث قراءات الماكينة لحظياً، ويقيّم خطر انقطاع السلك فورياً، ويصعّد الانحرافات تلقائياً إلى نظام الأندون.",
        },
        metric: { en: "Early-warning guardrails", ar: "إنذار مبكر قبل الانقطاع" },
      },
      {
        icon: "precision_manufacturing",
        title: { en: "Changsha Beto 736-Groove Drum Spec", ar: "مواصفات درافيل Changsha Beto (736 مجرى)" },
        description: {
          en: "Tracks DX3623J.50.5-22 blueprint: 330mm initial OD, 272mm core, 290mm min recoat, 3.10mm pitch, 7 staggered groove sets for 20mm slabs, ±0.02mm QC.",
          ar: "تتبع دقيق لمخطط DX3623J: قطر 330مم، قلب 272مم، حد إعادة التغطية 290مم، 7 مجموعات مجاري متداخلة وفحص ±0.02مم.",
        },
        metric: { en: "736-groove lifecycle", ar: "تتبع عمر الدرافيل والمجاري" },
      },
      {
        icon: "hub",
        title: { en: "Operations Research & Lean SPC Suite", ar: "بحوث العمليات والتصنيع الرشيق وSPC" },
        description: {
          en: "Cutting scheduler, thickness yield optimizer, Monte Carlo due-date risk, SPC control charts, SMED changeovers, Kaizen, 5S audits, and VSM.",
          ar: "مجدول عمليات، ومحسّن سماكات، ومحاكاة مونت كارلو، وخرائط SPC، وSMED، وكايزن، و5S، وخريطة تدفق القيمة.",
        },
        metric: { en: "OR + Lean + SPC", ar: "بحوث عمليات + Lean + SPC" },
      },
      {
        icon: "database",
        title: { en: "SQL-First Zero-Drift Architecture", ar: "معمارية SQL-First بدون أي تضارب" },
        description: {
          en: "All costing, yield, and downtime formulas execute in PostgreSQL security_invoker views so UI, reports, AI Agent, and exports never drift.",
          ar: "جميع معادلات التكلفة والعائد والتوقف تعمل داخل عروض PostgreSQL لضمان تطابق الشاشات والتقارير والذكاء الاصطناعي.",
        },
        metric: { en: "Zero formula drift", ar: "تطابق حسابي موحّد" },
      },
    ],
  },
];

export const FORMULAS: FormulaCard[] = [
  {
    code: "F-01",
    title: { en: "5-Station Cumulative Cost & Breakage Redistribution", ar: "التكلفة التراكمية وإعادة توزيع الكسر" },
    expression: "True $/m² = (Block + Freight + Square + Saw + Epoxy + Polish + CNC) / Surviving_Intact_m²",
    explanation: {
      en: "When slabs break on the polisher or waste rises on the Bridge Saw, accumulated cost automatically redistributes over remaining intact m².",
      ar: "عند كسر أي ألواح في الجلاية أو زيادة الهالك في الفريزة، تُعاد توزيع كافة التكاليف المتراكمة تلقائياً على الأمتار السليمة المتبقية.",
    },
    sqlSource: "bundle_cost_kpis · slab_cost_kpis",
  },
  {
    code: "F-02",
    title: { en: "Slab Production Area", ar: "معادلة مساحة الألواح المنتجة" },
    expression: "Area (m²) = (L_mm × W_mm × H_mm × 52) / 1,000,000,000",
    explanation: {
      en: "Configurable slab_factor (default 52) auto-syncs across operation_stones via trigger; native PLC logs gracefully fall back to planned area.",
      ar: "معامل الألواح القابل للتعديل (الافتراضي 52) يتزامن تلقائياً عبر جميع العمليات مع بديل آمن لملفات الـ PLC.",
    },
    sqlSource: "operation_stones · operation_kpis",
  },
  {
    code: "F-03",
    title: { en: "Specific Wire Wear & Loop Integrity", ar: "معدل تآكل السلك وسلامة الحلقات" },
    expression: "Wear = line_m / area_m2  |  loops_diff = total_loops − total_slabs",
    explanation: {
      en: "Tracks diamond wire consumption (m/m²) across First & Second use spools while immediately flagging any mismatch between wire loops and slabs.",
      ar: "يقيس استهلاك السلك الماسي (م/م²) عبر الاستخدام الأول والثاني ويكشف فوراً أي اختلاف بين عدد الحلقات والألواح.",
    },
    sqlSource: "wire_kpis · operation_kpis",
  },
  {
    code: "F-04",
    title: { en: "Meter-Reset-Safe Energy Intensity", ar: "كثافة الطاقة الآمنة من تصفير العداد" },
    expression: "kWh = LEAD(power_before) − power_before  →  kWh/m² = kWh / area_m2",
    explanation: {
      en: "PostgreSQL window functions compute exact power consumption per cut and automatically guard against negative deltas when utility meters reset.",
      ar: "دوال النوافذ في PostgreSQL تحسب استهلاك الكهرباء لكل عملية مع حماية تلقائية عند تصفير العداد.",
    },
    sqlSource: "operation_kpis",
  },
];

export const MODULE_GROUPS: ModuleGroup[] = [
  {
    id: "production-line",
    label: { en: "5-Station Line & Floor", ar: "خط الـ 5 محطات وأرض المصنع" },
    headline: {
      en: "Control every stone station—from quarry block to camera QR terminal.",
      ar: "تحكّم في كل محطة حجر—من البلوك الخام حتى تابلت الكاميرا وQR.",
    },
    description: {
      en: "Run the entire factory line with offline glove-friendly worker terminals, fast bundle auto-split, and one-click export QR slab conversion.",
      ar: "شغّل خط المصنع بالكامل عبر شاشات عمال أوفلاين، وتقسيم تلقائي للطاولات، وتحويل فوري لألواح تصدير بـ QR.",
    },
    audience: { en: "Plant Managers · Floor Workers · Export Sales", ar: "مديرو المصنع · عمال التشغيل · مبيعات التصدير" },
    modules: [
      {
        name: { en: "Offline Shop-Floor Terminal + Camera QR", ar: "شاشة أرض المصنع أوفلاين + كاميرا QR" },
        route: "/dashboard/floor-terminal",
        summary: {
          en: "Large-button worker UI that works offline, scans QR codes via camera, and auto-syncs.",
          ar: "واجهة مبسطة بأزرار كبيرة تعمل أوفلاين، وتمسح الـ QR بالكاميرا لبدء وإنهاء التشغيلات والجرد.",
        },
      },
      {
        name: { en: "Block Yard, Bundles & Individual QR Slabs", ar: "ساحة البلوكات والطاولات وألواح QR الفردية" },
        route: "/dashboard/block-yard",
        summary: {
          en: "Auto-split Grade-B sub-bundles in Fast Mode or convert any bundle into photo + QR export slabs.",
          ar: "تقسيم تلقائي لدرجة B في الوضع السريع أو تحويل بضغطة زر لألواح فردية بصورة ومقاس وملصق QR.",
        },
      },
      {
        name: { en: "Executive Command Overview", ar: "لوحة القيادة التنفيذية" },
        route: "/dashboard",
        summary: {
          en: "Real-time KPIs across all 5 stations: m² output, wire wear, utilization, and net margin.",
          ar: "مؤشرات لحظية عبر المحطات الـ 5: الإنتاجية، وتآكل السلك، والاستغلال، وصافي الربح.",
        },
      },
      {
        name: { en: "Operations Registry & 60s Telemetry", ar: "سجل العمليات وقراءات 60 ثانية" },
        route: "/dashboard/operations",
        summary: {
          en: "Multi-saw registry (Multi-Wire, Gang, Mono, Disc) with 28-channel telemetry zoom charts.",
          ar: "سجل متعدد المناشير مع مقارنة خطة الخطوات ومخططات زووم لـ 28 قناة استشعار.",
        },
      },
    ],
  },
  {
    id: "costing-erp",
    label: { en: "Cumulative Costing & ERP", ar: "التكلفة التراكمية والـ ERP" },
    headline: {
      en: "True cumulative $/m² with automatic breakage cost redistribution.",
      ar: "التكلفة التراكمية الحقيقية للمتر المربع مع إعادة توزيع الكسر تلقائياً.",
    },
    description: {
      en: "Accumulate costs from Block Yard through CNC Fabrication inside SQL views, protect margins from breakage/waste, and link directly to customer orders.",
      ar: "اجمع التكاليف من البلوك حتى الفريزة داخل SQL، واحمِ هوامشك من الكسر والهالك، واربطها بأوامر العملاء.",
    },
    audience: { en: "Factory Owners · Accountants · Sales", ar: "أصحاب المصانع · المحاسبون · المبيعات" },
    modules: [
      {
        name: { en: "5-Station Cumulative Costing Engine", ar: "محرك التكلفة التراكمية لـ 5 محطات" },
        route: "/dashboard/costing",
        summary: {
          en: "bundle_cost_kpis & slab_cost_kpis accumulate every station cost and auto-redistribute breakage.",
          ar: "يحسب التكلفة المتراكمة بعد كل محطة ويعيد توزيع تكلفة الألواح المكسورة تلقائياً على السليم.",
        },
      },
      {
        name: { en: "Customer Orders & Quality Allocation", ar: "أوامر العملاء وتخصيص الجودة" },
        route: "/dashboard/orders",
        summary: {
          en: "Atomic order creation, bundle/slab allocation with over-allocation guards, and QC records.",
          ar: "إنشاء ذري للأوامر، وتخصيص الطاولات والألواح مع منع التخصيص الزائد وتوثيق الجودة.",
        },
      },
      {
        name: { en: "Consumables Inventory (Wire, Epoxy, Abrasives)", ar: "مخزون المستلزمات (سلك، إيبوكسي، جلي)" },
        route: "/dashboard/inventory",
        summary: {
          en: "Track diamond wires, resin chemicals, polishing abrasives, spare parts, and reorder lead times.",
          ar: "متابعة أرصدة الأسلاك وكيماويات الإيبوكسي وأحجار الجلي وقطع الغيار وفترات التوريد.",
        },
      },
      {
        name: { en: "Preventive Maintenance & Work Orders", ar: "الصيانة الوقائية وأوامر الشغل" },
        route: "/dashboard/maintenance",
        summary: {
          en: "Scheduled maintenance across saws, ovens, polishers, and bridge saws with full audit history.",
          ar: "جداول صيانة وقائية للمناشير والأفران والجلايات والفريزات مع سجل تدقيق كامل.",
        },
      },
    ],
  },
  {
    id: "wires-rollers",
    label: { en: "Wires, Rollers & Guard", ar: "الأسلاك والدرافيل والحماية" },
    headline: {
      en: "Protect your highest-cost consumables and precision saw hardware.",
      ar: "احمِ أعلى مستلزماتك تكلفة ومعداتك الميكانيكية الدقيقة.",
    },
    description: {
      en: "Manage diamond wire spools across First and Second use, track Changsha Beto DX3623J 736-groove roller drums, and detect break risk before a wire snaps.",
      ar: "أدِر بكرات السلك الماسي، وتتبّع درافيل الـ 736 مجرى، واكتشف خطر انقطاع السلك لحظياً قبل وقوعه.",
    },
    audience: { en: "Mechanical Engineers · Maintenance · Procurement", ar: "مهندسو الميكانيكا · الصيانة · المشتريات" },
    modules: [
      {
        name: { en: "Wire Break Guard (Live Telemetry)", ar: "حارس انقطاع السلك (لحظي)" },
        route: "/dashboard/wire-guard",
        summary: {
          en: "Streams live edge readings, scores tension/load break risk, and triggers Andon escalations.",
          ar: "يستقبل القراءات الحية، ويقيّم خطر انقطاع السلك، ويرفع تنبيهات الأندون تلقائياً.",
        },
      },
      {
        name: { en: "Diamond Wire Spool Lifecycle", ar: "دورة حياة بكرات السلك الماسي" },
        route: "/dashboard/wires",
        summary: {
          en: "Tracks cumulative m², linear meters consumed, wear rate (m/m²), and First vs. Second use.",
          ar: "يتتبع المساحة التراكمية والأمتار المستهلكة ومعدل التآكل وحالة الاستخدام الأول والثاني.",
        },
      },
      {
        name: { en: "Roller Drums & 736-Groove Manager", ar: "إدارة الدرافيل والـ 736 مجرى" },
        route: "/dashboard/grooves",
        summary: {
          en: "Blueprint-aligned tracking for 330mm OD, 290mm recoat limit, 7 staggered sets, ±0.02mm QC.",
          ar: "تتبع دقيق للقطر الخارجي 330مم وحد إعادة التغطية 290مم والـ 7 مجموعات المتداخلة.",
        },
      },
      {
        name: { en: "Shop-Floor Groove Sheet", ar: "شيت المجاري لأرضية المصنع" },
        route: "/dashboard/groove-sheet",
        summary: {
          en: "Touch-friendly technician sheet for logging groove swaps, diameter measurements, and wear events.",
          ar: "واجهة سهلة للفنيين لتسجيل تبديل المجاري وقياسات الأقطار وأحداث التآكل.",
        },
      },
    ],
  },
  {
    id: "or-lean-ai",
    label: { en: "OR, Lean & AI Agent", ar: "بحوث العمليات وLean والذكاء الاصطناعي" },
    headline: {
      en: "Mathematical optimization, Lean execution, and AI analytics in one place.",
      ar: "التحسين الرياضي والتصنيع الرشيق ومحلل الذكاء الاصطناعي في مكان واحد.",
    },
    description: {
      en: "Schedule cutting queues, run Monte Carlo due-date forecasts, manage Andon/SMED/5S, and ask the AI Data Agent anything in Arabic or English.",
      ar: "جدوِل طوابير القطع، وشغّل توقعات مونت كارلو، وأدِر الأندون وSMED و5S، واسأل محلل الذكاء الاصطناعي بالعربية أو الإنجليزية.",
    },
    audience: { en: "Industrial Engineers · Executives · Operations", ar: "مهندسو الصناعة · التنفيذيون · العمليات" },
    modules: [
      {
        name: { en: "AI Data Agent & Persistent Memory", ar: "وكيل البيانات الذكي والذاكرة الدائمة" },
        route: "/dashboard/ai-agent",
        summary: {
          en: "Manager-only analyst supporting LLM providers or zero-key deterministic SQL mode.",
          ar: "محلل ذكي للمديرين يدعم نماذج الذكاء الاصطناعي أو الوضع المحلي الحتمي المباشر على SQL.",
        },
      },
      {
        name: { en: "Operations Research (OR) Optimizer", ar: "مُحسّن بحوث العمليات (OR)" },
        route: "/dashboard/optimization",
        summary: {
          en: "Job scheduler, what-if capacity simulator, thickness mix yield optimizer, and commercial quote engine.",
          ar: "مجدول عمليات، ومحاكي طاقة إنتاجية، ومحسّن عائد السماكات، ومحرك تسعير تجاري.",
        },
      },
      {
        name: { en: "Lean Suite & Executive TV Wallboard", ar: "التصنيع الرشيق وشاشة العرض التلفزيونية" },
        route: "/dashboard/lean",
        summary: {
          en: "Interactive Andon calls, SMED changeover analytics, Kaizen actions, 5S audits, and TV display.",
          ar: "نداءات أندون تفاعلية، وتحليل أزمنة التبديل SMED، وكايزن، و5S، وشاشة متابعة حية.",
        },
      },
      {
        name: { en: "PlatformConfig Modular Settings & RBAC", ar: "إعدادات المراحل المرنة والصلاحيات" },
        route: "/dashboard/settings",
        summary: {
          en: "Enable/hide any of the 5 stations per plant, manage 5-role RLS, white-label branding & audit logs.",
          ar: "تفعيل/إخفاء أي محطة حسب المصنع، وإدارة 5 أدوار وظيفية، والهوية البصرية، وسجل التدقيق.",
        },
      },
    ],
  },
];

export const RBAC_ROLES: RolePermission[] = [
  {
    role: "admin",
    title: { en: "Admin", ar: "مدير النظام" },
    scope: { en: "Full plant control, PlatformConfig stages, users & calibration", ar: "تحكم كامل بالمصنع وتفعيل المراحل والمستخدمين والمعايرة" },
    kpis: true,
    ingest: true,
    masterData: true,
    costing: true,
    admin: true,
  },
  {
    role: "supervisor",
    title: { en: "Supervisor", ar: "مشرف التشغيل" },
    scope: { en: "All 5 stations, uploads, bundle splits, orders & AI Agent", ar: "المحطات الـ 5 والاستيراد وتقسيم الطاولات والأوامر والذكاء الاصطناعي" },
    kpis: true,
    ingest: true,
    masterData: true,
    costing: true,
    admin: false,
  },
  {
    role: "accountant",
    title: { en: "Accountant", ar: "المحاسب المالي" },
    scope: { en: "Cumulative costing, breakage impact, margins & financial exports", ar: "التكلفة التراكمية وأثر الكسر والهوامش والتقارير المالية" },
    kpis: true,
    ingest: false,
    masterData: false,
    costing: true,
    admin: false,
  },
  {
    role: "operator",
    title: { en: "Operator", ar: "مشغل المحطة" },
    scope: { en: "Offline Floor Terminal, camera QR scans, shift logs & QC entries", ar: "شاشة أرض المصنع أوفلاين، مسح QR بالكاميرا، سجلات الوردية والجودة" },
    kpis: true,
    ingest: true,
    masterData: false,
    costing: false,
    admin: false,
  },
  {
    role: "viewer",
    title: { en: "Viewer", ar: "مشاهد (قراءة فقط)" },
    scope: { en: "Read-only access to dashboards, KPIs, wallboard & reports", ar: "صلاحية قراءة فقط للوحات والمؤشرات وشاشة العرض والتقارير" },
    kpis: true,
    ingest: false,
    masterData: false,
    costing: false,
    admin: false,
  },
];

export const FAQ_ITEMS: FaqItem[] = [
  {
    question: {
      en: "Do I need to replace my machine or install new sensors to use StonePlant OS?",
      ar: "هل لازم أغير الماكينة أو أركّب حساسات جديدة عشان أشتغل بالنظام؟",
    },
    answer: {
      en: "No. StonePlant OS works immediately with the CSVlog.CSV files your multi-wire diamond saw already exports, and can connect directly to the PLC later depending on your plan.",
      ar: "لأ. النظام يشتغل فوراً بملفات الـ CSVlog.CSV اللي ماكينة السلك الماسي بتطلعها بالفعل، وممكن يرتبط لاحقاً بالـ PLC مباشرة حسب الباقة.",
    },
  },
  {
    question: {
      en: "Does the system still work if Wi-Fi drops on the factory floor?",
      ar: "هل النظام يشتغل لو الإنترنت فصل في أرضية المصنع؟",
    },
    answer: {
      en: "Yes. The operator Floor Terminal (/dashboard/floor-terminal) supports Offline PWA mode and automatically syncs data once connectivity returns.",
      ar: "نعم، واجهة المشغلين (Floor Terminal) تدعم وضع Offline PWA وترفع البيانات تلقائياً عند عودة الاتصال.",
    },
  },
  {
    question: {
      en: "What is the difference between StonePlant OS and Odoo or a generic ERP?",
      ar: "إيه الفرق بينكم وبين Odoo أو أي ERP تاني؟",
    },
    answer: {
      en: "Generic ERPs are built for invoices and general warehouses—they do not understand multi-wire diamond saw logs, wire wear (m/m²), roller drum grooves (1–6), or block thickness-mix optimization. StonePlant OS is purpose-built for marble & stone manufacturing.",
      ar: "الـ ERP العام مصمم للفواتير والمخازن العامة ولا يفهم ملفات ماكينات السلك الماسي، ولا تآكل السلك (m/m²)، ولا مجاري الدرافيل، ولا خوارزميات تقطيع البلوك. StonePlant OS مبني مخصوص لصناعة الرخام.",
    },
  },
  {
    question: {
      en: "How can I verify it fits my factory before paying?",
      ar: "إزاي أتأكد إنه مناسب لمصنعي قبل ما أدفع؟",
    },
    answer: {
      en: "Send us one week of CSVlog.CSV files from your machine, and within 48 hours we deliver a free audit report showing wire wear, hidden downtime, and actual cost per m² on your own data.",
      ar: "ابعتلنا ملف CSVlog.CSV لأسبوع واحد من ماكينتك، وخلال 48 ساعة بنسلمك تقرير مجاني يوريك استهلاك السلك، التوقفات، وتكلفة المتر الفعلية على بيانات مصنعك.",
    },
  },
];

export interface BlockJourneyStep {
  number: string;
  icon: string;
  title: BilingualText;
  description: BilingualText;
}

export const BLOCK_JOURNEY_STEPS: BlockJourneyStep[] = [
  {
    number: "01",
    icon: "qr_code_2",
    title: {
      en: "Block Yard & QR Intake",
      ar: "استلام البلوك والساحة (Block Yard & QR)",
    },
    description: {
      en: "Register every incoming block with its dimensions and stone type, assign a QR Code, and track resulting slabs in inventory.",
      ar: "تسجيل كل بلوك بأبعاده ونوع حجره مع QR Code، ومتابعة الألواح الناتجة في المخزن.",
    },
  },
  {
    number: "02",
    icon: "hub",
    title: {
      en: "Pre-Cut Planning (OR Suite)",
      ar: "تخطيط القطع قبل التشغيل (OR Suite)",
    },
    description: {
      en: "Select the highest-yield thickness mix, cutting recipe, and machine schedule with lowest diamond wire cost.",
      ar: "تحديد أفضل مزيج سماكات من البلوك ووصفة التقطيع والجدول الزمني بأعلى عائد وأقل تكلفة سلك.",
    },
  },
  {
    number: "03",
    icon: "monitoring",
    title: {
      en: "Live Cut Monitoring (PLC Telemetry & Wire Guard)",
      ar: "مراقبة القطع لحظة بلحظة (PLC Telemetry & Wire Guard)",
    },
    description: {
      en: "Read CSVlog.CSV streams and monitor wire tension, line speed, amperage, spool wear, and roller grooves for early warnings.",
      ar: "قراءة ملفات الـ CSVlog.CSV ومراقبة شد السلك، السرعة الخطية، الأمبير، وتآكل البكرة ومجاري الدرافيل للإنذار المبكر.",
    },
  },
  {
    number: "04",
    icon: "account_balance",
    title: {
      en: "Costing, Margin & OEE (Costing & Intelligence)",
      ar: "حساب التكلفة والربحية والـ OEE (Costing & Intelligence)",
    },
    description: {
      en: "Surface true downtime, energy consumption, recipe adherence, and net profit margin per operation and order.",
      ar: "كشف التوقفات الحقيقية، استهلاك الطاقة، التزام المشغل بالوصفة، وصافي هامش الربح لكل عملية وطلبية.",
    },
  },
  {
    number: "05",
    icon: "auto_awesome",
    title: {
      en: "Instant Decisions & Reports (AI Agent & Reports)",
      ar: "القرارات والتقارير الفورية (AI Agent & Reports)",
    },
    description: {
      en: "Ask the AI assistant in Arabic or English about any factory metric, and print 16 management-ready A4 reports.",
      ar: "اسأل المساعد الذكي بالعربي أو الإنجليزي عن أي رقم في مصنعك، واطبع 16 تقرير A4 جاهز للإدارة.",
    },
  },
];

export interface DetailedModuleCard {
  number: string;
  icon: string;
  title: BilingualText;
  bullets: BilingualText[];
}

export const DETAILED_CAPABILITY_MODULES: DetailedModuleCard[] = [
  {
    number: "01",
    icon: "monitoring",
    title: {
      en: "PLC Telemetry & Live Jobs",
      ar: "قراءة عقل الماكينة وتحليل الـ PLC (PLC Telemetry & Live Jobs)",
    },
    bullets: [
      {
        en: "Import CSVlog.CSV files from multi-wire diamond saws (up to 28 sensor channels every 5s: tension, feed rate, amps, volts, line speed).",
        ar: "قراءة واستيراد ملفات الـ CSVlog.CSV القادمة من ماكينة السلك الماسي متعدد الأسلاك (حتى 28 قناة استشعار كل 5 ثوانٍ: شد السلك، سرعة التغذية، الأمبير، الفولت، والسرعة الخطية).",
      },
      {
        en: "Automatic Plan vs. Actual comparison for every cutting operation.",
        ar: "مقارنة أوتوماتيكية بين الخطة (Plan) والتنفيذ الفعلي (Actual) لكل عملية قطع.",
      },
      {
        en: "Detect speed, tension, or reversal anomalies live or historically.",
        ar: "كشف الانحرافات في السرعة أو الشد أو الارتداد (Reversals) لحظياً أو عبر التحليل التاريخي.",
      },
      {
        en: "Full record per operation (start/end time, wire count, cut area, and operator).",
        ar: "توثيق كامل لكل عملية (تاريخ البداية والنهاية، عدد الأسلاك، المساحة المقطوعة، والمشغل).",
      },
    ],
  },
  {
    number: "02",
    icon: "shield",
    title: {
      en: "Wire Break Guard & Grooves",
      ar: "الحماية من قطع السلك والدرافيل (Wire Break Guard & Grooves)",
    },
    bullets: [
      {
        en: "Early-warning Near-Miss & Risk Score alerts before a wire bends or snaps mid-block.",
        ar: "إنذار مبكر قبل الكارثة: تحليل مستمر لعلامات الخطر (Near-Miss & Risk Score) لتنبيه المشغل قبل ما السلك ينعوج أو يتقطع وسط البلوك.",
      },
      {
        en: "Spool lifecycle tracking (1st & 2nd use), actual output (m²), and wear rate (m/m²).",
        ar: "متابعة عمر البكرة: تتبع كل بكرة سلك (الاستخدام الأول والثاني) وإنتاجيتها الفعلية (m²) ومعدل التآكل (m/m²).",
      },
      {
        en: "Roller groove monitoring (Grooves 1–6) to prevent vibration and sudden wire breaks.",
        ar: "مراقبة مجاري الدرافيل (Grooves 1–6): تتبع حالة المجرى وعمره لمنع الاهتزاز أو قطع السلك المفاجئ.",
      },
    ],
  },
  {
    number: "03",
    icon: "hub",
    title: {
      en: "OR Optimization Suite",
      ar: "محرك بحوث العمليات والتخطيط الذكي (OR Optimization Suite)",
    },
    bullets: [
      {
        en: "OR-1 Yield & Thickness Mix: compare 20mm vs. 30mm vs. optimal mix ($21,475 vs. $22,911 modeled example on the same block).",
        ar: "تعظيم قيمة البلوك (OR-1 Yield & Thickness Mix): يحسب لك بالأرقام: هل تقطّع البلوك 20 مم ولا 30 مم ولا مزيج سماكات؟ (مثال من النظام: نفس البلوك يعطي $21,475 في تقطيع 20 مم، مقابل $22,911 بالمزيج الأمثل).",
      },
      {
        en: "OR-2 & OR-3 Block assignment & Gantt scheduling to cut changeover time.",
        ar: "تخصيص البلوكات والجدولة (OR-2 & OR-3): توزيع البلوكات على الماكينات وبناء جدول تشغيل (Gantt) يقلل وقت التغيير والضبط.",
      },
      {
        en: "OR-4 & OR-10 Order quoting and Monte Carlo delivery-date simulation.",
        ar: "التسعير والوعد بالتسليم (OR-4 & OR-10): تسعير دقيق للطلبيات ومحاكاة مواعيد التسليم بـ Monte Carlo.",
      },
      {
        en: "OR-8, OR-9, OR-11 Forecasting, EOQ/ABC reorder points, and What-If capacity scenarios.",
        ar: "التنبؤ وإدارة المخزون (OR-8, OR-9, OR-11): نقاط إعادة الطلب للسلك والمستلزمات (EOQ/ABC) وسيناريوهات طاقة المصنع (What-If).",
      },
    ],
  },
  {
    number: "04",
    icon: "bolt",
    title: {
      en: "Downtime & Energy Analytics",
      ar: "كشف التوقفات واستهلاك الطاقة (Downtime & Energy Analytics)",
    },
    bullets: [
      {
        en: "Auto-classifies active sawing, in-cut stops (zero speed), setup time, breaks, and off-days.",
        ar: "تصنيف تلقائي للتوقفات: يفصل بين وقت النشر الفعلي، التوقفات أثناء القطع (عندما تصل السرعة لصفر)، أوقات ضبط الماكينة، الراحة، والإجازات.",
      },
      {
        en: "Identifies top downtime drivers by hours and percentage.",
        ar: "تحديد أكبر سبب هدر: يكشف لك بالأرقام أكتر سبب بيوقّف الماكينة (مثل ضبط الماكينة أو أعطال معينة) بالساعة والنسبة المئوية.",
      },
      {
        en: "Tracks real electricity intensity (kWh/m²) tied directly to each operation's cost.",
        ar: "مراقبة الكهرباء: حساب استهلاك الطاقة الفعلي لكل متر مربع (kWh/m²) وربطه بتكلفة كل عملية.",
      },
    ],
  },
  {
    number: "05",
    icon: "warehouse",
    title: {
      en: "Block Yard, Slabs & Orders",
      ar: "ساحة البلوكات ومخزون الألواح والـ QR (Block Yard, Slabs & Orders)",
    },
    bullets: [
      {
        en: "Register every incoming block (L × W × H), stone type, and generate its QR Code.",
        ar: "تسجيل كل بلوك عند دخوله الساحة بأبعاده (L × W × H) ونوع الحجر وإصدار QR Code خاص به.",
      },
      {
        en: "Convert sawn blocks into m²-tracked slab and tile inventory.",
        ar: "تحويل البلوك بعد النشر إلى رصيد ألواح وبلاطات مسجلة بالمتر المربع في المخزن.",
      },
      {
        en: "Link production directly to sales orders, net margins, and preventive maintenance.",
        ar: "ربط الإنتاج مباشرة بأوامر البيع والعملاء وحساب صافي ربح كل طلبية، مع موديول صيانة وقائية مجدولة.",
      },
    ],
  },
  {
    number: "06",
    icon: "tv",
    title: {
      en: "Floor Terminal, Wallboard & Offline PWA",
      ar: "أرضية المصنع، المشغلين، وشاشة الـ TV (Floor Terminal, Wallboard & Offline PWA)",
    },
    bullets: [
      {
        en: "Touch-friendly Floor Terminal for shifts and notes that runs Offline PWA if Wi-Fi drops.",
        ar: "واجهة مشغلين مرنة (Floor Terminal): شاشة سهلة لتسجيل الوردية والملاحظات وتشتغل حتى في وضع Offline PWA لو الإنترنت فصل في المصنع.",
      },
      {
        en: "Fair shift & operator comparison on recipe adherence, m²/hr, and wire wear.",
        ar: "تقييم المشغلين والورديات: مقارنة عادلة بين الورديات والمشغلين في الالتزام بالوصفة، معدل القطع (m²/hr)، وهدر السلك.",
      },
      {
        en: "Live Executive TV Wallboard displaying real-time output, alerts, and OEE.",
        ar: "شاشة المصنع (Executive Wallboard): عرض حي للأداء والتنبيهات والـ OEE على شاشة TV داخل المصنع أو مكتب الإدارة.",
      },
    ],
  },
  {
    number: "07",
    icon: "request_quote",
    title: {
      en: "Costing Engine & Lean Hub",
      ar: "محرك التكاليف والأرباح والـ Lean Hub (Costing Engine & Quality)",
    },
    bullets: [
      {
        en: "True cost per m² combining diamond wire depreciation + electricity + labor + machine depreciation.",
        ar: "حساب التكلفة الحقيقية للمتر المربع: يجمع (إهلاك السلك الماسي + الكهرباء + العمالة + إهلاك الماكينة) لكل عملية ولكل نوع رخام.",
      },
      {
        en: "Instantly spot profitable stone types vs. margin-leaking orders.",
        ar: "كشف التسرب المالي: يوضح لك فوراً أي نوع حجر أو طلبية بتكسب وأي نوع تكلفته أعلى من المتوقع.",
      },
      {
        en: "Full Lean Hub & KPI Scorecard: Andon, 5S, Kaizen, SMED, Kanban, OEE, and SPC.",
        ar: "منظومة التحسين المستمر (Lean Hub & KPI Scorecard): أدوات Andon, 5S, Kaizen, SMED, Kanban مع لوحة OEE (التوافر × الأداء × الجودة) والتحكم الإحصائي (SPC).",
      },
    ],
  },
  {
    number: "08",
    icon: "auto_awesome",
    title: {
      en: "AI Agent, RBAC & Localization",
      ar: "المساعد الذكي والحوكمة والعمل مع الواقع العربي (AI Agent, RBAC & Localization)",
    },
    bullets: [
      {
        en: "Ask the AI Data Agent in Arabic or English about any factory number or anomaly.",
        ar: "مساعد ذكاء اصطناعي (AI Data Agent): اسأله بالعربي أو الإنجليزي عن أي رقم أو شذوذ في مصنعك ويرد عليك فوراً من بياناتك.",
      },
      {
        en: "5-role RBAC (Admin, Supervisor, Accountant, Operator, Viewer) with immutable Audit Log.",
        ar: "حوكمة وصلاحيات (RBAC & Audit Log): 5 أدوار محددة (Admin, Supervisor, Accountant, Operator, Viewer) مع سجل تدقيق غير قابل للمسح لكل تعديل.",
      },
      {
        en: "Built for Arab & Egyptian factories: full EN/AR RTL, Arabic numerals (٠-٩), mixed Excel/CSV, SaaS & Stripe.",
        ar: "مصمم لواقع المصانع العربية والمصرية: واجهة عربي/إنجليزي كاملة، دعم الأرقام العربية (٠-٩) والفاصلة العشرية، والتعامل مع ملفات Excel وCSV المتنوعة، مع تفعيل SaaS سريع وربط Stripe.",
      },
    ],
  },
];
