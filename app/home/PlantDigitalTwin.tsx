"use client";

import { useState } from "react";
import { useLocale } from "@/app/components/LocaleProvider";

interface PlantNode {
  id: string;
  code: string;
  title: { en: string; ar: string };
  subtitle: { en: string; ar: string };
  x: string;
  y: string;
  cardPosition: string;
  metric1Label: { en: string; ar: string };
  metric1Value: string;
  metric2Label: { en: string; ar: string };
  metric2Value: string;
  sqlView: string;
  utilizationPct: number;
  bars: { label: string; value: number }[];
  activeBarIdx: number;
}

const PLANT_NODES: PlantNode[] = [
  {
    id: "yard",
    code: "ST-01",
    title: { en: "Block Yard & Squaring", ar: "ساحة البلوكات والترويس" },
    subtitle: { en: "Gantry Crane · Squaring Saw", ar: "الونش العلوي · منشار الترويس" },
    x: "24%",
    y: "34%",
    cardPosition: "top-3 start-3",
    metric1Label: { en: "Landed Cost", ar: "التكلفة الواصلة" },
    metric1Value: "$14.2 / m²",
    metric2Label: { en: "Registry", ar: "السجل" },
    metric2Value: "raw_blocks",
    sqlView: "raw_blocks · bundle_cost_kpis",
    utilizationPct: 78,
    bars: [
      { label: "S1", value: 45 },
      { label: "S2", value: 62 },
      { label: "S3", value: 58 },
      { label: "S4", value: 84 },
      { label: "S5", value: 70 },
      { label: "S6", value: 64 },
      { label: "S7", value: 52 },
      { label: "S8", value: 68 },
    ],
    activeBarIdx: 3,
  },
  {
    id: "sawing",
    code: "ST-02",
    title: { en: "Multi-Wire Saw (MWS-01)", ar: "منشار المالتي واير (MWS-01)" },
    subtitle: { en: "28ch PLC · 736-Groove Drum", ar: "28 قناة PLC · درافيل 736 مجرى" },
    x: "46%",
    y: "50%",
    cardPosition: "top-3 end-3",
    metric1Label: { en: "PLC Telemetry", ar: "قراءات PLC" },
    metric1Value: "28ch @ 5s",
    metric2Label: { en: "Wire Guard", ar: "حارس السلك" },
    metric2Value: "Active",
    sqlView: "operation_kpis · wire_kpis",
    utilizationPct: 86,
    bars: [
      { label: "S1", value: 55 },
      { label: "S2", value: 72 },
      { label: "S3", value: 68 },
      { label: "S4", value: 92 },
      { label: "S5", value: 79 },
      { label: "S6", value: 74 },
      { label: "S7", value: 66 },
      { label: "S8", value: 81 },
    ],
    activeBarIdx: 3,
  },
  {
    id: "finishing",
    code: "ST-03/04",
    title: { en: "Resin Oven & Line Polisher", ar: "فرن الإيبوكسي والجلاية" },
    subtitle: { en: "Epoxy Mesh · Auto Polisher", ar: "شبك وإيبوكسي · جلاية أوتوماتيك" },
    x: "64%",
    y: "38%",
    cardPosition: "bottom-3 start-3",
    metric1Label: { en: "Breakage Rule", ar: "إعادة توزيع الكسر" },
    metric1Value: "Auto SQL",
    metric2Label: { en: "Added Cost", ar: "التكلفة المضافة" },
    metric2Value: "$10.0 / m²",
    sqlView: "bundle_cost_kpis",
    utilizationPct: 72,
    bars: [
      { label: "S1", value: 48 },
      { label: "S2", value: 58 },
      { label: "S3", value: 74 },
      { label: "S4", value: 66 },
      { label: "S5", value: 88 },
      { label: "S6", value: 61 },
      { label: "S7", value: 54 },
      { label: "S8", value: 69 },
    ],
    activeBarIdx: 4,
  },
  {
    id: "cnc",
    code: "ST-05",
    title: { en: "CNC Bridge Saw & QR Export", ar: "فريزة CNC وتصدير QR" },
    subtitle: { en: "Cut-to-Size · Offline QR Slabs", ar: "تفصيل المقاسات · ألواح QR" },
    x: "76%",
    y: "62%",
    cardPosition: "bottom-3 end-3",
    metric1Label: { en: "Floor Terminal", ar: "شاشة المصنع" },
    metric1Value: "Offline QR",
    metric2Label: { en: "Order Margin", ar: "هامش الطلبية" },
    metric2Value: "Breakage-Adj.",
    sqlView: "slab_cost_kpis · orders",
    utilizationPct: 81,
    bars: [
      { label: "S1", value: 52 },
      { label: "S2", value: 64 },
      { label: "S3", value: 60 },
      { label: "S4", value: 71 },
      { label: "S5", value: 68 },
      { label: "S6", value: 90 },
      { label: "S7", value: 76 },
      { label: "S8", value: 73 },
    ],
    activeBarIdx: 5,
  },
];

export default function PlantDigitalTwin() {
  const { locale } = useLocale();
  const isAr = locale === "ar";
  const [selectedId, setSelectedId] = useState<string>("sawing");

  const active = PLANT_NODES.find((n) => n.id === selectedId) ?? PLANT_NODES[1];
  const totalSegments = 28;
  const litSegments = Math.round((active.utilizationPct / 100) * totalSegments);

  return (
    <div className="rounded-2xl border border-outline/45 bg-[#0b0e13] text-[#e2e8f0] overflow-hidden shadow-2xl">
      {/* Top Industrial Console Bar */}
      <div className="px-4 sm:px-6 py-3.5 border-b border-white/10 bg-[#0e121a] flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <span className="h-2.5 w-2.5 rounded-full bg-[#f5b800] animate-pulse" />
          <span className="font-mono text-xs font-bold uppercase tracking-wider text-white">
            {isAr
              ? "التوأم الرقمي لمصنع الأحجار · محطات الإنتاج الخمس"
              : "STONE PLANT DIGITAL TWIN · 5-STATION TELEMETRY"}
          </span>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-mono text-[10px] font-bold uppercase tracking-wider px-2.5 py-0.5 rounded-full border border-[#f5b800]/40 bg-[#f5b800]/10 text-[#f5b800]">
            {isAr ? "معاينة توضيحية" : "ILLUSTRATIVE PREVIEW"}
          </span>
        </div>
      </div>

      {/* Main Bento Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 divide-y lg:divide-y-0 lg:divide-x rtl:lg:divide-x-reverse divide-white/10">
        {/* Left: Isometric 3D Stone Plant + Interactive Pins */}
        <div className="lg:col-span-8 p-4 sm:p-5 flex flex-col gap-4 bg-[#0b0e13]">
          {/* Station Selector Pills */}
          <div className="flex flex-wrap items-center gap-2">
            {PLANT_NODES.map((node) => {
              const isSelected = node.id === active.id;
              return (
                <button
                  key={node.id}
                  type="button"
                  onClick={() => setSelectedId(node.id)}
                  className={`px-3 py-1.5 rounded-lg font-mono text-xs font-bold transition-all cursor-pointer border ${
                    isSelected
                      ? "bg-[#f5b800] text-[#0b0e13] border-[#f5b800] shadow-sm"
                      : "bg-[#11161f] text-[#cbd5e1] border-white/10 hover:border-[#f5b800]/50 hover:text-white"
                  }`}
                >
                  {node.code} · {isAr ? node.title.ar : node.title.en}
                </button>
              );
            })}
          </div>

          {/* 3D Isometric Plant Canvas */}
          <div className="relative w-full aspect-[16/10] rounded-xl overflow-hidden border border-white/10 bg-[#070a0e]">
            {/* Crisp 3D Isometric Stone Factory Digital Twin SVG */}
            <svg
              viewBox="0 0 800 500"
              className="w-full h-full"
              role="img"
              aria-label={
                isAr
                  ? "تصور ثلاثي الأبعاد توضيحي لمصنع الرخام والأحجار"
                  : "Illustrative 3D isometric stone factory digital twin"
              }
            >
              <defs>
                <radialGradient id="plantGlow" cx="50%" cy="50%" r="55%">
                  <stop offset="0%" stopColor="#f5b800" stopOpacity="0.16" />
                  <stop offset="55%" stopColor="#1e293b" stopOpacity="0.08" />
                  <stop offset="100%" stopColor="#070a0e" stopOpacity="0" />
                </radialGradient>
                <linearGradient id="isoTop" x1="0%" y1="0%" x2="100%" y2="100%">
                  <stop offset="0%" stopColor="#263244" />
                  <stop offset="100%" stopColor="#161f2e" />
                </linearGradient>
                <linearGradient id="isoLeft" x1="0%" y1="0%" x2="0%" y2="100%">
                  <stop offset="0%" stopColor="#172030" />
                  <stop offset="100%" stopColor="#0d131d" />
                </linearGradient>
                <linearGradient id="isoRight" x1="0%" y1="0%" x2="0%" y2="100%">
                  <stop offset="0%" stopColor="#111824" />
                  <stop offset="100%" stopColor="#090d14" />
                </linearGradient>
                <linearGradient id="yellowGlow" x1="0%" y1="0%" x2="100%" y2="0%">
                  <stop offset="0%" stopColor="#ca8a04" />
                  <stop offset="50%" stopColor="#f5b800" />
                  <stop offset="100%" stopColor="#fde047" />
                </linearGradient>
                <filter id="neonYellow" x="-30%" y="-30%" width="160%" height="160%">
                  <feGaussianBlur stdDeviation="4" result="blur" />
                  <feMerge>
                    <feMergeNode in="blur" />
                    <feMergeNode in="SourceGraphic" />
                  </feMerge>
                </filter>
              </defs>

              {/* Radial Ambient Glow */}
              <rect width="800" height="500" fill="#070a0e" />
              <ellipse cx="400" cy="260" rx="340" ry="190" fill="url(#plantGlow)" />

              {/* Isometric Diamond Base Platform */}
              <polygon
                points="400,72 720,252 400,432 80,252"
                fill="#0d121a"
                stroke="#263244"
                strokeWidth="1.5"
              />
              <polygon
                points="400,432 720,252 720,264 400,444"
                fill="#090d14"
                stroke="#1e293b"
                strokeWidth="1"
              />
              <polygon
                points="400,432 80,252 80,264 400,444"
                fill="#111824"
                stroke="#1e293b"
                strokeWidth="1"
              />

              {/* Subtle Isometric Grid Lines on Platform */}
              <g stroke="#1e293b" strokeWidth="0.75" opacity="0.65">
                <line x1="160" y1="207" x2="480" y2="387" />
                <line x1="240" y1="162" x2="560" y2="342" />
                <line x1="320" y1="117" x2="640" y2="297" />
                <line x1="640" y1="207" x2="320" y2="387" />
                <line x1="560" y1="162" x2="240" y2="342" />
                <line x1="480" y1="117" x2="160" y2="297" />
              </g>

              {/* Glowing Yellow Energy / Material Flow Conduits */}
              <g fill="none" stroke="url(#yellowGlow)" strokeWidth="3" filter="url(#neonYellow)">
                <path d="M 215 190 L 350 265" strokeDasharray="6 4" />
                <path d="M 385 265 L 495 205" strokeDasharray="6 4" />
                <path d="M 525 220 L 605 290" strokeDasharray="6 4" />
              </g>

              {/* STATION 01: Block Yard & Gantry Crane (Top-Left) */}
              <g
                onClick={() => setSelectedId("yard")}
                className="cursor-pointer transition-opacity"
                opacity={active.id === "yard" ? 1 : 0.82}
              >
                {/* Marble Blocks Stack */}
                <polygon points="195,165 235,143 275,165 235,187" fill="#e2e8f0" stroke={active.id === "yard" ? "#f5b800" : "#64748b"} strokeWidth="1.5" />
                <polygon points="195,165 235,187 235,212 195,190" fill="#94a3b8" />
                <polygon points="275,165 235,187 235,212 275,190" fill="#64748b" />
                {/* Yellow Gantry Crane Frame */}
                <path d="M 165 185 L 165 130 L 285 130 L 285 175" fill="none" stroke="#f5b800" strokeWidth="3.5" />
                <line x1="165" y1="138" x2="285" y2="138" stroke="#ca8a04" strokeWidth="2" />
              </g>

              {/* STATION 02: Multi-Wire Saw Hall MWS-01 (Center) */}
              <g
                onClick={() => setSelectedId("sawing")}
                className="cursor-pointer transition-opacity"
                opacity={active.id === "sawing" ? 1 : 0.82}
              >
                <polygon
                  points="365,205 445,250 365,295 285,250"
                  fill="url(#isoTop)"
                  stroke={active.id === "sawing" ? "#f5b800" : "#334155"}
                  strokeWidth={active.id === "sawing" ? "2.5" : "1.5"}
                />
                <polygon points="285,250 365,295 365,335 285,290" fill="url(#isoLeft)" stroke="#1e293b" />
                <polygon points="445,250 365,295 365,335 445,290" fill="url(#isoRight)" stroke="#1e293b" />
                {/* Glowing Yellow Saw Core Skylight */}
                <polygon points="365,224 410,250 365,276 320,250" fill="#f5b800" opacity="0.25" stroke="#f5b800" strokeWidth="1.5" />
                <line x1="338" y1="250" x2="392" y2="250" stroke="#fde047" strokeWidth="2" />
                <line x1="348" y1="242" x2="382" y2="242" stroke="#f5b800" strokeWidth="1.5" />
                <line x1="348" y1="258" x2="382" y2="258" stroke="#f5b800" strokeWidth="1.5" />
              </g>

              {/* STATION 03/04: Resin Oven & Line Polisher (Top-Right) */}
              <g
                onClick={() => setSelectedId("finishing")}
                className="cursor-pointer transition-opacity"
                opacity={active.id === "finishing" ? 1 : 0.82}
              >
                <polygon
                  points="510,145 585,187 510,230 435,187"
                  fill="url(#isoTop)"
                  stroke={active.id === "finishing" ? "#f5b800" : "#334155"}
                  strokeWidth={active.id === "finishing" ? "2.5" : "1.5"}
                />
                <polygon points="435,187 510,230 510,262 435,219" fill="url(#isoLeft)" stroke="#1e293b" />
                <polygon points="585,187 510,230 510,262 585,219" fill="url(#isoRight)" stroke="#1e293b" />
                {/* Oven Exhaust Stacks */}
                <rect x="492" y="116" width="10" height="44" rx="2" fill="#334155" stroke="#64748b" />
                <rect x="514" y="124" width="10" height="40" rx="2" fill="#334155" stroke="#64748b" />
                <circle cx="497" cy="116" r="4" fill="#f5b800" opacity="0.8" />
                <circle cx="519" cy="124" r="4" fill="#f5b800" opacity="0.8" />
              </g>

              {/* STATION 05: CNC Bridge Saw & QR Export Bay (Front-Right) */}
              <g
                onClick={() => setSelectedId("cnc")}
                className="cursor-pointer transition-opacity"
                opacity={active.id === "cnc" ? 1 : 0.82}
              >
                <polygon
                  points="605,255 675,295 605,335 535,295"
                  fill="url(#isoTop)"
                  stroke={active.id === "cnc" ? "#f5b800" : "#334155"}
                  strokeWidth={active.id === "cnc" ? "2.5" : "1.5"}
                />
                <polygon points="535,295 605,335 605,365 535,325" fill="url(#isoLeft)" stroke="#1e293b" />
                <polygon points="675,295 605,335 605,365 675,325" fill="url(#isoRight)" stroke="#1e293b" />
                {/* Yellow CNC Laser Accent */}
                <polygon points="605,275 638,295 605,315 572,295" fill="#f5b800" opacity="0.2" stroke="#f5b800" strokeWidth="1.5" />
              </g>
            </svg>
            <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#070a0e]/75 via-transparent to-[#070a0e]/30" />

            {/* Interactive Glowing Yellow Pins */}
            {PLANT_NODES.map((node) => {
              const isSelected = node.id === active.id;
              return (
                <button
                  key={node.id}
                  type="button"
                  onClick={() => setSelectedId(node.id)}
                  style={{ left: node.x, top: node.y }}
                  aria-label={isAr ? node.title.ar : node.title.en}
                  className="absolute -translate-x-1/2 -translate-y-1/2 group cursor-pointer z-10"
                >
                  <span
                    className={`absolute inset-0 rounded-full animate-ping ${
                      isSelected ? "bg-[#f5b800]/75" : "bg-[#f5b800]/35"
                    }`}
                  />
                  <span
                    className={`relative flex items-center justify-center rounded-full border-2 transition-transform ${
                      isSelected
                        ? "h-6 w-6 bg-[#f5b800] border-white text-[#0b0e13] scale-110 shadow-[0_0_18px_rgba(245,184,0,0.85)]"
                        : "h-4 w-4 bg-[#11161f]/90 border-[#f5b800] hover:scale-125"
                    }`}
                  >
                    {isSelected && (
                      <span className="h-2 w-2 rounded-full bg-[#0b0e13]" />
                    )}
                  </span>
                </button>
              );
            })}

            {/* Floating Glassmorphic Telemetry Callout for Selected Station */}
            <div
              className={`hidden sm:block absolute ${active.cardPosition} z-20 w-60 rounded-xl border border-[#f5b800]/45 bg-[#0b0e13]/85 backdrop-blur-md p-3.5 shadow-xl`}
            >
              <div className="flex items-center justify-between gap-2 mb-1.5">
                <span className="font-mono text-[10px] font-bold uppercase text-[#f5b800]">
                  {active.code}
                </span>
                <span className="h-1.5 w-1.5 rounded-full bg-[#f5b800]" />
              </div>
              <p className="font-display text-xs font-bold text-white leading-snug">
                {isAr ? active.title.ar : active.title.en}
              </p>
              <p className="text-[11px] text-[#94a3b8] mb-2.5">
                {isAr ? active.subtitle.ar : active.subtitle.en}
              </p>
              <div className="space-y-1 border-t border-white/10 pt-2 font-mono text-[11px]">
                <div className="flex items-center justify-between">
                  <span className="text-[#94a3b8]">
                    {isAr ? active.metric1Label.ar : active.metric1Label.en}
                  </span>
                  <span className="font-bold text-[#f5b800]" dir="ltr">
                    {active.metric1Value}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-[#94a3b8]">
                    {isAr ? active.metric2Label.ar : active.metric2Label.en}
                  </span>
                  <span className="font-bold text-white" dir="ltr">
                    {active.metric2Value}
                  </span>
                </div>
              </div>
            </div>
          </div>

          {/* Bottom 2 Telemetry Summary Cards (like PROTEC bottom row) */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="rounded-xl border border-white/10 bg-[#11161f] p-4 space-y-2">
              <div className="flex items-center justify-between">
                <span className="font-mono text-[11px] font-bold uppercase text-[#94a3b8]">
                  {isAr ? "عرض SQL النشط" : "ACTIVE SQL COSTING VIEW"}
                </span>
                <span className="font-mono text-[10px] font-bold text-[#f5b800]">
                  {active.code}
                </span>
              </div>
              <p className="font-mono text-sm font-bold text-white" dir="ltr">
                {active.sqlView}
              </p>
              <p className="text-xs text-[#94a3b8]">
                {isAr
                  ? "تكلفة تراكمية محدثة تلقائياً عبر PostgreSQL مع إعادة توزيع الكسر."
                  : "Cumulative PostgreSQL view with automatic breakage cost redistribution."}
              </p>
            </div>

            <div className="rounded-xl border border-white/10 bg-[#11161f] p-4 space-y-2">
              <div className="flex items-center justify-between">
                <span className="font-mono text-[11px] font-bold uppercase text-[#94a3b8]">
                  {isAr ? "مؤشر المحطة المختارة" : "SELECTED STATION SPEC"}
                </span>
                <span className="font-mono text-xs font-bold text-[#f5b800]" dir="ltr">
                  {active.metric1Value}
                </span>
              </div>
              <p className="font-display text-sm font-bold text-white">
                {isAr ? active.title.ar : active.title.en}
              </p>
              <p className="text-xs text-[#94a3b8]">
                {isAr ? active.subtitle.ar : active.subtitle.en}
              </p>
            </div>
          </div>
        </div>

        {/* Right: Engineering Telemetry Panel (like PROTEC Maintenance Analytics) */}
        <div className="lg:col-span-4 p-4 sm:p-5 flex flex-col justify-between gap-5 bg-[#0e121a]">
          {/* Vertical Bar Telemetry Chart */}
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-sm font-bold text-white">
                {isAr ? "تحليلات المحطة (توضيحي)" : "Station Telemetry (Illustrative)"}
              </h3>
              <span className="font-mono text-[11px] font-bold text-[#f5b800]" dir="ltr">
                {active.code}
              </span>
            </div>

            <div className="rounded-xl border border-white/10 bg-[#11161f] p-4">
              <div className="h-36 flex items-end justify-between gap-2 pt-4" dir="ltr">
                {active.bars.map((bar, idx) => {
                  const isHighlight = idx === active.activeBarIdx;
                  return (
                    <div
                      key={bar.label}
                      className="flex-1 flex flex-col items-center gap-1.5 h-full justify-end"
                    >
                      <div
                        style={{ height: `${bar.value}%` }}
                        className={`w-full rounded-t-md transition-all duration-300 ${
                          isHighlight
                            ? "bg-gradient-to-t from-[#ca8a04] via-[#f5b800] to-[#fde047] shadow-[0_0_16px_rgba(245,184,0,0.45)]"
                            : "bg-white/10 hover:bg-white/20"
                        }`}
                      />
                      <span
                        className={`font-mono text-[10px] ${
                          isHighlight ? "text-[#f5b800] font-bold" : "text-[#94a3b8]"
                        }`}
                      >
                        {bar.label}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Engineering Spec Table */}
          <div className="rounded-xl border border-white/10 bg-[#11161f] p-4 space-y-2.5">
            <p className="font-mono text-[11px] font-bold uppercase text-[#94a3b8]">
              {isAr ? "مواصفات المنصة الهندسية" : "ENGINEERING ARCHITECTURE"}
            </p>
            <div className="divide-y divide-white/10 text-xs">
              <div className="py-2 flex items-center justify-between">
                <span className="text-[#94a3b8]">
                  {isAr ? "قنوات PLC" : "PLC Historian"}
                </span>
                <span className="font-mono font-bold text-white" dir="ltr">
                  28ch @ 5s → 60s
                </span>
              </div>
              <div className="py-2 flex items-center justify-between">
                <span className="text-[#94a3b8]">
                  {isAr ? "درافيل السلك" : "Roller Drum QC"}
                </span>
                <span className="font-mono font-bold text-[#f5b800]" dir="ltr">
                  736-Groove · ±0.02mm
                </span>
              </div>
              <div className="py-2 flex items-center justify-between">
                <span className="text-[#94a3b8]">
                  {isAr ? "تابلت المصنع" : "Floor Terminal"}
                </span>
                <span className="font-mono font-bold text-white" dir="ltr">
                  Offline PWA + QR
                </span>
              </div>
            </div>
          </div>

          {/* Segmented LED Capacity Bar (like PROTEC Storage Optimization) */}
          <div className="rounded-xl border border-white/10 bg-[#11161f] p-4 space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="font-mono text-[11px] font-bold uppercase text-[#94a3b8]">
                {isAr ? "مؤشر استغلال المحطة (توضيحي)" : "STATION LOAD INDEX (ILLUSTRATIVE)"}
              </span>
              <span className="font-mono text-xs font-extrabold text-[#f5b800]" dir="ltr">
                {active.utilizationPct}%
              </span>
            </div>
            <div className="flex items-center gap-1 h-5" dir="ltr">
              {Array.from({ length: totalSegments }).map((_, idx) => (
                <span
                  key={idx}
                  className={`flex-1 h-full rounded-[2px] transition-colors duration-300 ${
                    idx < litSegments
                      ? "bg-[#f5b800] shadow-[0_0_6px_rgba(245,184,0,0.45)]"
                      : "bg-white/10"
                  }`}
                />
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
