"use client";

import { useState } from "react";
import { useLocale } from "@/app/components/LocaleProvider";

interface ArchLayer {
  id: string;
  level: string;
  yOffset: number;
  icon: string;
  title: { en: string; ar: string };
  subtitle: { en: string; ar: string };
  highlights: { en: string; ar: string }[];
  badge: { en: string; ar: string };
}

const ARCH_LAYERS: ArchLayer[] = [
  {
    id: "exec",
    level: "L4",
    yOffset: 62,
    icon: "auto_awesome",
    title: {
      en: "Executive Profit, AI Agent & 16 A4 Reports",
      ar: "الربحية التنفيذية، المساعد الذكي و16 تقرير A4",
    },
    subtitle: {
      en: "Decisions & Commercial Margin",
      ar: "القرارات الإدارية وهامش الربح الحقيقي",
    },
    highlights: [
      { en: "Bilingual EN/AR AI Data Agent on live SQL", ar: "مساعد ذكاء اصطناعي عربي/إنجليزي على بياناتك" },
      { en: "16 print-ready A4 management & costing reports", ar: "16 تقرير A4 جاهز للطباعة والإدارة" },
      { en: "Live Executive TV Wallboard & Order Net Margin %", ar: "شاشة TV تنفيذية وصافي ربح كل طلبية" },
    ],
    badge: { en: "OUTPUT · PROFIT & AI", ar: "المخرجات · الربح والذكاء الاصطناعي" },
  },
  {
    id: "core",
    level: "L3",
    yOffset: 152,
    icon: "hub",
    title: {
      en: "SQL-First Costing & Operations Research (OR) Core",
      ar: "محرك التكلفة التراكمية (SQL) وبحوث العمليات (OR)",
    },
    subtitle: {
      en: "Zero-Drift Engine + RLS Security",
      ar: "معادلات موحّدة بدون تضارب + صلاحيات 5 أدوار",
    },
    highlights: [
      { en: "bundle_cost_kpis & slab_cost_kpis auto breakage redistribution", ar: "إعادة توزيع تلقائية لتكلفة الكسر والهالك بـ SQL" },
      { en: "OR-1 Thickness Mix Yield, Gantt Scheduler & Monte Carlo", ar: "تعظيم قيمة البلوك وجدولة Gantt ومحاكاة Monte Carlo" },
      { en: "5-Role RBAC + immutable Audit Log", ar: "5 مستويات صلاحيات + سجل تدقيق غير قابل للمسح" },
    ],
    badge: { en: "ENGINE · SQL + OR", ar: "المحرك · SQL وبحوث العمليات" },
  },
  {
    id: "edge",
    level: "L2",
    yOffset: 242,
    icon: "qr_code_scanner",
    title: {
      en: "Edge Telemetry, Wire Break Guard & Offline PWA",
      ar: "حارس انقطاع السلك وتابلت أرض المصنع أوفلاين",
    },
    subtitle: {
      en: "Real-Time Protection & Shop-Floor Capture",
      ar: "حماية لحظية وتشغيل فعلي من أرض المصنع",
    },
    highlights: [
      { en: "Wire Break Guard Near-Miss & Risk Score alerts", ar: "إنذار مبكر قبل انعواج أو انقطاع السلك الماسي" },
      { en: "Offline PWA Floor Terminal + Camera QR scanning", ar: "شاشة عمال أوفلاين بالكاميرا ومسح QR" },
      { en: "Immutable raw CSVlog.CSV archive + auto-sync", ar: "أرشفة دائمة لملفات CSVlog.CSV ومزامنة تلقائية" },
    ],
    badge: { en: "CAPTURE · GUARD & PWA", ar: "الالتقاط · الحماية والأوفلاين" },
  },
  {
    id: "plant",
    level: "L1",
    yOffset: 332,
    icon: "precision_manufacturing",
    title: {
      en: "Physical 5-Station Stone Plant & PLC Machines",
      ar: "المصنع الفعلي: 5 محطات وماكينات السلك الماسي",
    },
    subtitle: {
      en: "Block Yard → Multi-Wire → Resin → Polisher → CNC",
      ar: "ساحة البلوكات ← المالتي واير ← الإيبوكسي ← الجلاية ← الفريزة",
    },
    highlights: [
      { en: "28-channel PLC CSVlog.CSV @ 5s → 60s buckets", ar: "قراءة 28 قناة PLC كل 5 ثوانٍ من الماكينة" },
      { en: "736-groove roller drums (Grooves 1–6) & wire spools", ar: "تتبع درافيل الـ 736 مجرى وبكرات السلك الماسي" },
      { en: "142 documented operations · 65,432 m² logged at Maadi Marble", ar: "142 عملية قطع موثقة · 65,432 م² في Maadi Marble" },
    ],
    badge: { en: "SOURCE · REAL MACHINES", ar: "المصدر · الماكينات الحقيقية" },
  },
];

export default function SystemArchitecture3D() {
  const { locale } = useLocale();
  const isAr = locale === "ar";
  const [activeId, setActiveId] = useState<string>("core");

  const activeLayer = ARCH_LAYERS.find((l) => l.id === activeId) ?? ARCH_LAYERS[1];

  return (
    <div className="mb-10 rounded-2xl border border-outline/40 bg-surface-container/60 overflow-hidden shadow-lg">
      {/* Header Strip */}
      <div className="px-4 sm:px-6 py-3 border-b border-outline/30 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="h-2 w-2 rounded-full bg-tertiary animate-pulse" />
          <span className="font-mono text-xs font-bold uppercase tracking-wider text-primary">
            {isAr
              ? "معمارية النظام ثلاثية الأبعاد · من الماكينة إلى صافي الربح"
              : "3D SYSTEM ARCHITECTURE · FROM MACHINE TELEMETRY TO NET PROFIT"}
          </span>
        </div>
        <span className="font-mono text-[10px] font-bold uppercase tracking-wider px-2.5 py-0.5 rounded-full border border-tertiary/40 bg-tertiary/10 text-tertiary">
          {isAr ? "اضغط على أي طبقة للاستكشاف" : "CLICK ANY LAYER TO INSPECT"}
        </span>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 divide-y lg:divide-y-0 lg:divide-x rtl:lg:divide-x-reverse divide-outline/30">
        {/* Left: 3D Isometric Stacked Architecture SVG */}
        <div className="lg:col-span-7 p-4 sm:p-5 bg-[#070a0e] flex items-center justify-center">
          <svg
            viewBox="0 0 720 460"
            className="w-full h-[280px] sm:h-[340px]"
            role="img"
            aria-label={
              isAr
                ? "رسم ثلاثي الأبعاد لمعمارية نظام StonePlant OS"
                : "3D isometric architecture diagram of StonePlant OS"
            }
          >
            <defs>
              <radialGradient id="archGlow" cx="50%" cy="50%" r="55%">
                <stop offset="0%" stopColor="#f5b800" stopOpacity="0.18" />
                <stop offset="65%" stopColor="#1e293b" stopOpacity="0.06" />
                <stop offset="100%" stopColor="#070a0e" stopOpacity="0" />
              </radialGradient>
              <linearGradient id="layerTopActive" x1="0%" y1="0%" x2="100%" y2="100%">
                <stop offset="0%" stopColor="#f5b800" stopOpacity="0.32" />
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

            <rect width="720" height="460" fill="#070a0e" />
            <ellipse cx="360" cy="240" rx="290" ry="185" fill="url(#archGlow)" />

            {/* Vertical Glowing Data-Flow Pillars connecting L1 -> L4 */}
            <g stroke="#f5b800" strokeWidth="2" strokeDasharray="5 5" opacity="0.55">
              <line x1="360" y1="360" x2="360" y2="90" />
              <line x1="250" y1="360" x2="250" y2="90" opacity="0.35" />
              <line x1="470" y1="360" x2="470" y2="90" opacity="0.35" />
            </g>

            {/* Animated Data Packets flowing upward */}
            <circle cx="360" cy="360" r="4.5" fill="#fde047" filter="url(#archNeon)">
              <animate attributeName="cy" from="365" to="95" dur="2.6s" repeatCount="indefinite" />
              <animate attributeName="opacity" values="0;1;1;0" dur="2.6s" repeatCount="indefinite" />
            </circle>
            <circle cx="250" cy="360" r="3.5" fill="#f5b800" filter="url(#archNeon)">
              <animate attributeName="cy" from="365" to="95" dur="3.1s" begin="0.8s" repeatCount="indefinite" />
              <animate attributeName="opacity" values="0;0.9;0.9;0" dur="3.1s" begin="0.8s" repeatCount="indefinite" />
            </circle>
            <circle cx="470" cy="360" r="3.5" fill="#f5b800" filter="url(#archNeon)">
              <animate attributeName="cy" from="365" to="95" dur="2.9s" begin="1.4s" repeatCount="indefinite" />
              <animate attributeName="opacity" values="0;0.9;0.9;0" dur="2.9s" begin="1.4s" repeatCount="indefinite" />
            </circle>

            {/* Render 4 Isometric 3D Layers from bottom (L1) to top (L4) */}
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
                  {/* 3D Slab Side Thickness (Left & Right) */}
                  <polygon
                    points={`150,${y + 42} 360,${y + 104} 360,${y + 118} 150,${y + 56}`}
                    fill={isSelected ? "#ca8a04" : "#111827"}
                    stroke={isSelected ? "#f5b800" : "#1e293b"}
                    strokeWidth="1"
                  />
                  <polygon
                    points={`570,${y + 42} 360,${y + 104} 360,${y + 118} 570,${y + 56}`}
                    fill={isSelected ? "#854d0e" : "#0b1120"}
                    stroke={isSelected ? "#f5b800" : "#1e293b"}
                    strokeWidth="1"
                  />
                  {/* 3D Top Diamond Plate */}
                  <polygon
                    points={`360,${y - 20} 570,${y + 42} 360,${y + 104} 150,${y + 42}`}
                    fill={isSelected ? "url(#layerTopActive)" : "url(#layerTopIdle)"}
                    stroke={isSelected ? "#f5b800" : "#334155"}
                    strokeWidth={isSelected ? "2.5" : "1.25"}
                    filter={isSelected ? "url(#archNeon)" : undefined}
                  />
                  {/* Layer Code Pill on Left Corner */}
                  <circle
                    cx={198}
                    cy={y + 42}
                    r={isSelected ? 14 : 11}
                    fill={isSelected ? "#f5b800" : "#11161f"}
                    stroke={isSelected ? "#ffffff" : "#f5b800"}
                    strokeWidth="2"
                  />
                  <text
                    x={198}
                    y={y + 46}
                    textAnchor="middle"
                    fill={isSelected ? "#0b0e13" : "#f5b800"}
                    fontSize="11"
                    fontWeight="800"
                    fontFamily="monospace"
                  >
                    {layer.level}
                  </text>
                  {/* Layer Short Label Centered on Plate */}
                  <text
                    x={360}
                    y={y + 46}
                    textAnchor="middle"
                    fill={isSelected ? "#ffffff" : "#cbd5e1"}
                    fontSize="13"
                    fontWeight="700"
                    fontFamily="monospace"
                  >
                    {layer.id === "plant"
                      ? "5-STATION PLANT · 28CH PLC"
                      : layer.id === "edge"
                      ? "WIRE BREAK GUARD · OFFLINE PWA"
                      : layer.id === "core"
                      ? "SQL COSTING · OR OPTIMIZER"
                      : "AI DATA AGENT · 16 A4 REPORTS"}
                  </text>
                </g>
              );
            })}
          </svg>
        </div>

        {/* Right: Interactive Layer Inspector */}
        <div className="lg:col-span-5 p-5 sm:p-6 flex flex-col justify-between gap-4 bg-surface-container">
          {/* Layer Tabs */}
          <div className="grid grid-cols-4 gap-1.5">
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
