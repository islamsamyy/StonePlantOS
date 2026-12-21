"use client";

import { useState } from "react";
import { useLocale } from "@/app/components/LocaleProvider";

interface ArchLayer {
  id: string;
  level: string;
  yOffset: number;
  plateLabel: string;
  icon: string;
  title: { en: string; ar: string };
  subtitle: { en: string; ar: string };
  highlights: { en: string; ar: string }[];
  badge: { en: string; ar: string };
}

const ARCH_LAYERS: ArchLayer[] = [
  {
    id: "ai-reports",
    level: "L6",
    yOffset: 44,
    plateLabel: "AI AGENT · WALLBOARD · 16 A4 REPORTS",
    icon: "auto_awesome",
    title: {
      en: "AI Data Agent, TV Wallboard & 16 A4 Reports",
      ar: "المساعد الذكي AI، شاشة الـ TV، و16 تقرير A4",
    },
    subtitle: {
      en: "Executive Decisions, Bilingual EN/AR & SaaS",
      ar: "قرارات الإدارة الفورية والهوية العربية وتصدير التقارير",
    },
    highlights: [
      { en: "Bilingual EN/AR AI Data Agent querying live SQL", ar: "مساعد ذكاء اصطناعي عربي/إنجليزي يسأل قاعدة البيانات مباشرة" },
      { en: "16 print-ready A4 management & costing reports", ar: "16 تقرير A4 جاهز للطباعة والإدارة بالعربي والإنجليزي" },
      { en: "Live Executive TV Wallboard + SaaS & Stripe billing", ar: "شاشة TV تنفيذية حية للمصنع + باقات SaaS وStripe" },
    ],
    badge: { en: "L6 · EXECUTIVE & AI", ar: "L6 · الإدارة والذكاء الاصطناعي" },
  },
  {
    id: "lean-governance",
    level: "L5",
    yOffset: 128,
    plateLabel: "LEAN HUB · OEE & SPC · 5-ROLE RBAC",
    icon: "verified_user",
    title: {
      en: "Lean Hub, OEE / SPC & 5-Role Security",
      ar: "منظومة Lean Hub، لوحة OEE وSPC، والحوكمة",
    },
    subtitle: {
      en: "Continuous Improvement & Immutable Audit Log",
      ar: "التحسين المستمر وصلاحيات الـ 5 أدوار بدون تلاعب",
    },
    highlights: [
      { en: "Andon, 5S, Kaizen, SMED & Kanban operational suite", ar: "أدوات Andon و5S وKaizen وSMED وKanban لتحسين التشغيل" },
      { en: "OEE (Availability × Performance × Quality) + SPC charts", ar: "لوحة OEE (التوافر × الأداء × الجودة) وخرائط التحكم SPC" },
      { en: "5-Role RBAC (Admin, Supervisor, Accountant, Operator, Viewer) + Audit Log", ar: "5 مستويات صلاحيات + سجل تدقيق غير قابل للمسح لكل تعديل" },
    ],
    badge: { en: "L5 · LEAN & SECURITY", ar: "L5 · الجودة والحوكمة" },
  },
  {
    id: "costing-or",
    level: "L4",
    yOffset: 212,
    plateLabel: "SQL COSTING · OR OPTIMIZATION SUITE",
    icon: "hub",
    title: {
      en: "SQL-First Costing & Operations Research (OR)",
      ar: "محرك التكلفة التراكمية (SQL) وبحوث العمليات (OR)",
    },
    subtitle: {
      en: "Zero-Drift Unit Economics & Mathematical Planning",
      ar: "حساب التكلفة الحقيقية وتعظيم قيمة كل بلوك رياضياً",
    },
    highlights: [
      { en: "bundle_cost_kpis & slab_cost_kpis auto breakage redistribution", ar: "إعادة توزيع تلقائية لتكلفة الكسر والهالك بـ SQL" },
      { en: "OR-1 Thickness Mix Yield, OR-2/3 Gantt Scheduler & Monte Carlo", ar: "تعظيم عائد البلوك وجدولة Gantt ومحاكاة مواعيد التسليم" },
      { en: "True cost/m² (Wire + Power kWh/m² + Labor + Depreciation)", ar: "التكلفة الفعلية للمتر (سلك + كهرباء + عمالة + إهلاك)" },
    ],
    badge: { en: "L4 · COSTING & OR", ar: "L4 · التكاليف وبحوث العمليات" },
  },
  {
    id: "erp-yard",
    level: "L3",
    yOffset: 296,
    plateLabel: "BLOCK YARD · QR SLABS · ORDERS & ERP",
    icon: "warehouse",
    title: {
      en: "Block Yard, QR Slabs, Orders & Maintenance",
      ar: "ساحة البلوكات، ألواح الـ QR، الطلبيات والصيانة",
    },
    subtitle: {
      en: "Dual-Mode Inventory & Order Margin Tracking",
      ar: "تتبع البلوك والألواح وربطها بأوامر البيع والعملاء",
    },
    highlights: [
      { en: "Raw block intake (L × W × H), stone type & QR Code", ar: "تسجيل البلوكات بأبعادها ونوع الحجر وإصدار QR Code" },
      { en: "Fast Bundle Auto-Split + 1-click individual QR export slabs", ar: "تقسيم تلقائي للطاولات + تحويل بضغطة زر لألواح تصدير QR" },
      { en: "Sales orders, consumables inventory (EOQ/ABC) & PM schedules", ar: "أوامر البيع وصافي ربح الطلبية ومخزون المستلزمات والصيانة" },
    ],
    badge: { en: "L3 · INVENTORY & ERP", ar: "L3 · المخازن والطلبيات" },
  },
  {
    id: "edge-pwa",
    level: "L2",
    yOffset: 380,
    plateLabel: "WIRE BREAK GUARD · OFFLINE FLOOR PWA",
    icon: "qr_code_scanner",
    title: {
      en: "Wire Break Guard & Offline Floor Terminal",
      ar: "حارس انقطاع السلك وشاشة أرض المصنع أوفلاين",
    },
    subtitle: {
      en: "Real-Time Protection & Shop-Floor Execution",
      ar: "إنذار مبكر قبل الكارثة وتشغيل بدون إنترنت من المصنع",
    },
    highlights: [
      { en: "Near-Miss & Risk Score alerts before wire bends or snaps", ar: "إنذار مبكر قبل انعواج أو انقطاع السلك الماسي وسط البلوك" },
      { en: "Offline PWA Floor Terminal + Camera QR scanning & auto-sync", ar: "شاشة عمال أوفلاين بالكاميرا ومسح QR ومزامنة تلقائية" },
      { en: "Operator & shift performance comparison (m²/hr & adherence)", ar: "تقييم الورديات والمشغلين في الالتزام بالوصفة ومعدل القطع" },
    ],
    badge: { en: "L2 · EDGE & FLOOR PWA", ar: "L2 · الحماية وأرض المصنع" },
  },
  {
    id: "physical-plc",
    level: "L1",
    yOffset: 464,
    plateLabel: "5-STATION PLANT · 28CH PLC · GROOVES",
    icon: "precision_manufacturing",
    title: {
      en: "5-Station Stone Plant & 28ch PLC Telemetry",
      ar: "المصنع الفعلي: 5 محطات وقراءات PLC (28 قناة)",
    },
    subtitle: {
      en: "Yard → Multi-Wire → Resin → Polisher → CNC",
      ar: "ساحة البلوكات ← المالتي واير ← الإيبوكسي ← الجلاية ← الفريزة",
    },
    highlights: [
      { en: "CSVlog.CSV ingestion: 28 channels @ 5s → 60s buckets", ar: "قراءة ملفات CSVlog.CSV لـ 28 قناة كل 5 ثوانٍ من الماكينة" },
      { en: "736-groove roller drums (Grooves 1–6) & wire spool lifecycle", ar: "تتبع مجاري الدرافيل (1–6) وعمر البكرة (استخدام أول وثاني)" },
      { en: "142 documented operations · 65,432 m² logged at Maadi Marble", ar: "142 عملية قطع موثقة · 65,432 م² مسجلة في Maadi Marble" },
    ],
    badge: { en: "L1 · MACHINES & PLC", ar: "L1 · الماكينات والـ PLC" },
  },
];

export default function SystemArchitecture3D() {
  const { locale } = useLocale();
  const isAr = locale === "ar";
  const [activeId, setActiveId] = useState<string>("costing-or");

  const activeLayer = ARCH_LAYERS.find((l) => l.id === activeId) ?? ARCH_LAYERS[2];

  return (
    <div className="rounded-2xl border border-outline/40 bg-surface-container/60 overflow-hidden shadow-lg">
      {/* Header Strip */}
      <div className="px-4 sm:px-6 py-3 border-b border-outline/30 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="h-2 w-2 rounded-full bg-tertiary animate-pulse" />
          <span className="font-mono text-xs font-bold uppercase tracking-wider text-primary">
            {isAr
              ? "معمارية النظام الكاملة (6 طبقات ثلاثية الأبعاد) · من الماكينة إلى صافي الربح"
              : "FULL 6-LAYER 3D SYSTEM ARCHITECTURE · FROM MACHINE PLC TO NET PROFIT"}
          </span>
        </div>
        <span className="font-mono text-[10px] font-bold uppercase tracking-wider px-2.5 py-0.5 rounded-full border border-tertiary/40 bg-tertiary/10 text-tertiary">
          {isAr ? "اضغط على أي طبقة L1–L6 للاستكشاف" : "CLICK ANY LAYER L1–L6 TO INSPECT"}
        </span>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 divide-y lg:divide-y-0 lg:divide-x rtl:lg:divide-x-reverse divide-outline/30">
        {/* Left: 3D Isometric Stacked 6-Layer Architecture SVG */}
        <div className="lg:col-span-7 p-4 sm:p-5 bg-[#070a0e] flex items-center justify-center">
          <svg
            viewBox="0 0 720 600"
            className="w-full h-[320px] sm:h-[400px]"
            role="img"
            aria-label={
              isAr
                ? "رسم ثلاثي الأبعاد لجميع طبقات نظام StonePlant OS الست"
                : "3D isometric architecture diagram of all 6 StonePlant OS layers"
            }
          >
            <defs>
              <radialGradient id="archGlow" cx="50%" cy="50%" r="55%">
                <stop offset="0%" stopColor="#f5b800" stopOpacity="0.18" />
                <stop offset="65%" stopColor="#1e293b" stopOpacity="0.06" />
                <stop offset="100%" stopColor="#070a0e" stopOpacity="0" />
              </radialGradient>
              <linearGradient id="layerTopActive" x1="0%" y1="0%" x2="100%" y2="100%">
                <stop offset="0%" stopColor="#f5b800" stopOpacity="0.34" />
                <stop offset="100%" stopColor="#ca8a04" stopOpacity="0.14" />
              </linearGradient>
              <linearGradient id="layerTopIdle" x1="0%" y1="0%" x2="100%" y2="100%">
                <stop offset="0%" stopColor="#1e293b" stopOpacity="0.92" />
                <stop offset="100%" stopColor="#0f172a" stopOpacity="0.92" />
              </linearGradient>
              <filter id="archNeon" x="-25%" y="-25%" width="150%" height="150%">
                <feGaussianBlur stdDeviation="3.5" result="blur" />
                <feMerge>
                  <feMergeNode in="blur" />
                  <feMergeNode in="SourceGraphic" />
                </feMerge>
              </filter>
            </defs>

            <rect width="720" height="600" fill="#070a0e" />
            <ellipse cx="360" cy="300" rx="300" ry="240" fill="url(#archGlow)" />

            {/* Vertical Glowing Data-Flow Pillars connecting L1 -> L6 */}
            <g stroke="#f5b800" strokeWidth="2" strokeDasharray="5 5" opacity="0.5">
              <line x1="360" y1="520" x2="360" y2="75" />
              <line x1="250" y1="520" x2="250" y2="75" opacity="0.35" />
              <line x1="470" y1="520" x2="470" y2="75" opacity="0.35" />
            </g>

            {/* Animated Data Packets flowing upward L1 -> L6 */}
            <circle cx="360" cy="520" r="4.5" fill="#fde047" filter="url(#archNeon)">
              <animate attributeName="cy" from="525" to="75" dur="3.2s" repeatCount="indefinite" />
              <animate attributeName="opacity" values="0;1;1;0" dur="3.2s" repeatCount="indefinite" />
            </circle>
            <circle cx="250" cy="520" r="3.5" fill="#f5b800" filter="url(#archNeon)">
              <animate attributeName="cy" from="525" to="75" dur="3.8s" begin="1s" repeatCount="indefinite" />
              <animate attributeName="opacity" values="0;0.9;0.9;0" dur="3.8s" begin="1s" repeatCount="indefinite" />
            </circle>
            <circle cx="470" cy="520" r="3.5" fill="#f5b800" filter="url(#archNeon)">
              <animate attributeName="cy" from="525" to="75" dur="3.5s" begin="1.8s" repeatCount="indefinite" />
              <animate attributeName="opacity" values="0;0.9;0.9;0" dur="3.5s" begin="1.8s" repeatCount="indefinite" />
            </circle>

            {/* Render all 6 Isometric 3D Layers from bottom (L1) to top (L6) */}
            {[...ARCH_LAYERS].reverse().map((layer) => {
              const isSelected = layer.id === activeLayer.id;
              const y = layer.yOffset;
              return (
                <g
                  key={layer.id}
                  onClick={() => setActiveId(layer.id)}
                  role="button"
                  tabIndex={0}
                  aria-label={isAr ? layer.title.ar : layer.title.en}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      setActiveId(layer.id);
                    }
                  }}
                  className="cursor-pointer outline-none"
                >
                  {/* 3D Slab Side Thickness */}
                  <polygon
                    points={`145,${y + 40} 360,${y + 98} 360,${y + 111} 145,${y + 53}`}
                    fill={isSelected ? "#ca8a04" : "#111827"}
                    stroke={isSelected ? "#f5b800" : "#1e293b"}
                    strokeWidth="1"
                  />
                  <polygon
                    points={`575,${y + 40} 360,${y + 98} 360,${y + 111} 575,${y + 53}`}
                    fill={isSelected ? "#854d0e" : "#0b1120"}
                    stroke={isSelected ? "#f5b800" : "#1e293b"}
                    strokeWidth="1"
                  />
                  {/* 3D Top Diamond Plate */}
                  <polygon
                    points={`360,${y - 18} 575,${y + 40} 360,${y + 98} 145,${y + 40}`}
                    fill={isSelected ? "url(#layerTopActive)" : "url(#layerTopIdle)"}
                    stroke={isSelected ? "#f5b800" : "#334155"}
                    strokeWidth={isSelected ? "2.5" : "1.25"}
                    filter={isSelected ? "url(#archNeon)" : undefined}
                  />
                  {/* Layer Code Pill */}
                  <circle
                    cx={192}
                    cy={y + 40}
                    r={isSelected ? 13 : 10.5}
                    fill={isSelected ? "#f5b800" : "#11161f"}
                    stroke={isSelected ? "#ffffff" : "#f5b800"}
                    strokeWidth="2"
                  />
                  <text
                    x={192}
                    y={y + 44}
                    textAnchor="middle"
                    fill={isSelected ? "#0b0e13" : "#f5b800"}
                    fontSize="10.5"
                    fontWeight="800"
                    fontFamily="monospace"
                  >
                    {layer.level}
                  </text>
                  {/* Layer Short Label */}
                  <text
                    x={365}
                    y={y + 44}
                    textAnchor="middle"
                    fill={isSelected ? "#ffffff" : "#cbd5e1"}
                    fontSize="11.5"
                    fontWeight="700"
                    fontFamily="monospace"
                  >
                    {layer.plateLabel}
                  </text>
                </g>
              );
            })}
          </svg>
        </div>

        {/* Right: Interactive Layer Inspector */}
        <div className="lg:col-span-5 p-5 sm:p-6 flex flex-col justify-between gap-4 bg-surface-container">
          {/* 6 Layer Selector Tabs */}
          <div className="grid grid-cols-3 sm:grid-cols-6 gap-1.5">
            {ARCH_LAYERS.map((layer) => {
              const isSelected = layer.id === activeLayer.id;
              return (
                <button
                  key={layer.id}
                  type="button"
                  onClick={() => setActiveId(layer.id)}
                  className={`py-1.5 rounded-lg font-mono text-xs font-extrabold border transition-all cursor-pointer ${
                    isSelected
                      ? "bg-tertiary text-on-tertiary border-tertiary shadow-sm"
                      : "bg-surface text-on-surface border-outline/40 hover:border-tertiary/50"
                  }`}
                >
                  {layer.level}
                </button>
              );
            })}
          </div>

          {/* Active Layer Details */}
          <div className="space-y-3 flex-1 flex flex-col justify-center">
            <div className="flex items-center justify-between gap-2">
              <span className="font-mono text-[11px] font-bold uppercase tracking-wider px-2.5 py-0.5 rounded-full border border-tertiary/40 bg-tertiary/10 text-tertiary">
                {isAr ? activeLayer.badge.ar : activeLayer.badge.en}
              </span>
              <span className="material-symbols-outlined text-[24px] text-tertiary">
                {activeLayer.icon}
              </span>
            </div>

            <div className="space-y-1">
              <h3 className="font-display text-lg sm:text-xl font-extrabold text-primary leading-snug">
                {isAr ? activeLayer.title.ar : activeLayer.title.en}
              </h3>
              <p className="text-xs sm:text-sm font-medium text-on-surface-variant">
                {isAr ? activeLayer.subtitle.ar : activeLayer.subtitle.en}
              </p>
            </div>

            <ul className="space-y-2.5 pt-2 border-t border-outline/25 text-sm text-on-surface">
              {activeLayer.highlights.map((item, idx) => (
                <li key={idx} className="flex items-start gap-2.5">
                  <span className="material-symbols-outlined text-[16px] text-tertiary shrink-0 mt-0.5">
                    check_circle
                  </span>
                  <span>{isAr ? item.ar : item.en}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </div>
    </div>
  );
}
