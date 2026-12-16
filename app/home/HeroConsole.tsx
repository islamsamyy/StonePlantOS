"use client";

import { useState } from "react";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { useLocale } from "@/app/components/LocaleProvider";
import { BorderBeam } from "./MagicUi";

const PLC_TELEMETRY_SERIES = [
  { t: "00:00", tension: 238, feed: 17.6, current: 58 },
  { t: "02:00", tension: 241, feed: 18.0, current: 60 },
  { t: "04:00", tension: 244, feed: 18.4, current: 61 },
  { t: "06:00", tension: 249, feed: 18.1, current: 63 },
  { t: "08:00", tension: 246, feed: 18.3, current: 62 },
  { t: "10:00", tension: 243, feed: 18.5, current: 60 },
  { t: "12:00", tension: 245, feed: 18.2, current: 61 },
  { t: "14:00", tension: 242, feed: 18.4, current: 59 },
];

const STATION_COST_SERIES = [
  { station: "01 Yard", cost: 14.2, color: "var(--primary)" },
  { station: "02 Sawing", cost: 11.8, color: "var(--primary)" },
  { station: "03 Epoxy", cost: 4.6, color: "var(--tertiary)" },
  { station: "04 Polish", cost: 5.4, color: "var(--tertiary)" },
  { station: "05 CNC", cost: 6.5, color: "var(--warning)" },
];

interface AiPromptSample {
  id: string;
  question: { en: string; ar: string };
  sqlView: string;
  answer: { en: string; ar: string };
  metrics: { label: { en: string; ar: string }; value: string; tone?: "good" | "warn" }[];
}

const AI_SAMPLES: AiPromptSample[] = [
  {
    id: "margin",
    question: {
      en: "Which marble delivered the highest gross margin after breakage?",
      ar: "أي نوع رخام حقق أعلى هامش ربح بعد خصم الكسر؟",
    },
    sqlView: "SELECT * FROM bundle_cost_kpis",
    answer: {
      en: "Galala Extra led with 59.8% cumulative gross margin ($28.94/m² across all 5 stations vs. $72.00/m² revenue). Sunny Menia dropped to 44.1% after 2 slabs cracked on the polisher.",
      ar: "تصدّر جلالة إكسترا بهامش ربح تراكمي 59.8% (تكلفة 28.94$/م² عبر الـ 5 محطات مقابل بيع 72.00$/م²). بينما انخفض صني منيا إلى 44.1% بعد كسر لوحين على الجلاية.",
    },
    metrics: [
      { label: { en: "Cumulative Margin", ar: "الهامش التراكمي" }, value: "59.8%", tone: "good" },
      { label: { en: "5-Station Cost", ar: "تكلفة 5 محطات" }, value: "$28.94 /m²" },
      { label: { en: "Breakage Alert", ar: "تنبيه كسر" }, value: "2 Slabs", tone: "warn" },
    ],
  },
  {
    id: "wire",
    question: {
      en: "Which wire spool or roller groove set needs attention next?",
      ar: "أي بكرة سلك أو مجموعة مجاري درافيل تحتاج تدخل الصيانة؟",
    },
    sqlView: "SELECT * FROM wire_kpis JOIN roller_groove_kpis",
    answer: {
      en: "Second-use Spool #W-089 reached 0.98 m/m² wear (+16% above plant median). DX3623J Groove Set #4 is at 88% life—schedule stagger shift to Set #5 after Block #B-418.",
      ar: "وصلت البكرة #W-089 (استخدام ثانٍ) إلى تآكل 0.98 م/م² (+16% فوق المتوسط). مجموعة المجاري #4 وصلت 88% من عمرها—يُنصح بالانتقال للمجموعة #5 بعد البلوك #B-418.",
    },
    metrics: [
      { label: { en: "Spool #W-089 Wear", ar: "تآكل #W-089" }, value: "0.98 m/m²", tone: "warn" },
      { label: { en: "Groove Set #4", ar: "مجموعة المجاري #4" }, value: "88% Life", tone: "warn" },
      { label: { en: "Next Stagger Set", ar: "المجموعة التالية" }, value: "Set #5 / 7", tone: "good" },
    ],
  },
  {
    id: "floor",
    question: {
      en: "How many QR export slabs & offline terminal runs synced today?",
      ar: "كم لوح تصدير QR وتشغيلة أوفلاين تمت مزامنتها اليوم؟",
    },
    sqlView: "SELECT * FROM slabs JOIN stage_runs",
    answer: {
      en: "42 individual QR slabs were serialized for Export Container #EX-19, 1 Grade-B sub-bundle (5 slabs) auto-split cleanly, and 18 offline floor-terminal scans synced with zero conflicts.",
      ar: "تم ترقيم 42 لوح تصدير فردي بـ QR للحاوية #EX-19، وتقسيم طاولة درجة B (5 ألواح) تلقائياً، ومزامنة 18 عملية مسح كاميرا أوفلاين من تابلت المصنع بدون أي تعارض.",
    },
    metrics: [
      { label: { en: "QR Export Slabs", ar: "ألواح تصدير QR" }, value: "42 Slabs", tone: "good" },
      { label: { en: "Auto-Split Grade B", ar: "تقسيم درجة B" }, value: "5 Slabs" },
      { label: { en: "Offline Sync", ar: "مزامنة أوفلاين" }, value: "18 / 18 OK", tone: "good" },
    ],
  },
];

export default function HeroConsole() {
  const { locale } = useLocale();
  const isAr = locale === "ar";
  const [view, setView] = useState<"telemetry" | "economics" | "ai">("telemetry");
  const [selectedPromptId, setSelectedPromptId] = useState<string>(AI_SAMPLES[0].id);

  const activePrompt =
    AI_SAMPLES.find((p) => p.id === selectedPromptId) ?? AI_SAMPLES[0];

  return (
    <div className="relative rounded-2xl border border-outline/45 bg-surface-container overflow-hidden shadow-2xl">
      <BorderBeam durationSec={10} />

      {/* Window chrome */}
      <div className="relative z-10 flex flex-wrap items-center justify-between gap-2 px-4 py-3 border-b border-outline/30 bg-surface-container-low">
        <div className="flex items-center gap-2.5">
          <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full border border-tertiary/50 bg-tertiary/15 text-tertiary font-mono text-[11px] font-bold">
            <span className="h-1.5 w-1.5 rounded-full bg-tertiary animate-pulse" />
            MWS-01 · {isAr ? "قيد التشغيل" : "CUTTING"}
          </span>
          <span className="font-mono text-xs text-on-surface/80 hidden md:inline" dir="ltr">
            {view === "telemetry"
              ? "recharts://plc-28ch · 60s buckets"
              : view === "economics"
              ? "recharts://bundle_cost_kpis · 5 stations"
              : "ai://supabase-analyst · deterministic + LLM"}
          </span>
        </div>

        {/* Segmented 3-way switcher */}
        <div
          role="tablist"
          aria-label={isAr ? "تبديل عرض المعاينة" : "Preview mode switcher"}
          className="inline-flex items-center rounded-xl border border-outline/40 bg-surface p-1"
        >
          <button
            type="button"
            role="tab"
            aria-selected={view === "telemetry"}
            onClick={() => setView("telemetry")}
            className={`px-3 py-1 rounded-lg text-xs font-bold transition-all cursor-pointer ${
              view === "telemetry"
                ? "bg-primary text-on-primary shadow-xs"
                : "text-on-surface hover:text-primary"
            }`}
          >
            {isAr ? "المهندس · PLC" : "Engineer · PLC"}
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={view === "economics"}
            onClick={() => setView("economics")}
            className={`px-3 py-1 rounded-lg text-xs font-bold transition-all cursor-pointer ${
              view === "economics"
                ? "bg-primary text-on-primary shadow-xs"
                : "text-on-surface hover:text-primary"
            }`}
          >
            {isAr ? "التكلفة التراكمية" : "5-Station Costing"}
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={view === "ai"}
            onClick={() => setView("ai")}
            className={`px-3 py-1 rounded-lg text-xs font-bold transition-all cursor-pointer ${
              view === "ai"
                ? "bg-primary text-on-primary shadow-xs"
                : "text-on-surface hover:text-primary"
            }`}
          >
            {isAr ? "محلل الذكاء الاصطناعي" : "AI Analyst"}
          </button>
        </div>
      </div>

      {view === "telemetry" && (
        <div className="relative z-10 p-5 sm:p-6 space-y-5 animate-panel-enter">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="rounded-xl border border-outline/35 bg-surface-container-low p-3">
              <p className="text-[11px] font-bold text-on-surface/80 uppercase tracking-wider">
                {isAr ? "سرعة السلك" : "Line Speed"}
              </p>
              <p className="mt-1 font-mono text-lg font-extrabold text-primary" dir="ltr">
                31.4 <span className="text-xs font-normal text-on-surface/70">m/s</span>
              </p>
              <p className="mt-0.5 font-mono text-[11px] font-semibold text-tertiary">
                {isAr ? "ضمن النطاق" : "Nominal"}
              </p>
            </div>
            <div className="rounded-xl border border-outline/35 bg-surface-container-low p-3">
              <p className="text-[11px] font-bold text-on-surface/80 uppercase tracking-wider">
                {isAr ? "سرعة التغذية" : "Feed Velocity"}
              </p>
              <p className="mt-1 font-mono text-lg font-extrabold text-primary" dir="ltr">
                18.2 <span className="text-xs font-normal text-on-surface/70">cm/h</span>
              </p>
              <p className="mt-0.5 font-mono text-[11px] text-on-surface">
                {isAr ? "المرحلة 06 / 12" : "Step 06 / 12"}
              </p>
            </div>
            <div className="rounded-xl border border-outline/35 bg-surface-container-low p-3">
              <p className="text-[11px] font-bold text-on-surface/80 uppercase tracking-wider">
                {isAr ? "شد السلك A1 / A2" : "A1 / A2 Tension"}
              </p>
              <p className="mt-1 font-mono text-lg font-extrabold text-primary" dir="ltr">
                245 <span className="text-xs font-normal text-on-surface/70">N</span>
              </p>
              <p className="mt-0.5 font-mono text-[11px] font-semibold text-tertiary" dir="ltr">
                Δ 1.8% · OK
              </p>
            </div>
            <div className="rounded-xl border border-outline/35 bg-surface-container-low p-3">
              <p className="text-[11px] font-bold text-on-surface/80 uppercase tracking-wider">
                {isAr ? "حارس انقطاع السلك" : "Wire Break Guard"}
              </p>
              <p className="mt-1 font-mono text-lg font-extrabold text-tertiary" dir="ltr">
                12 <span className="text-xs font-normal text-on-surface/70">/ 100</span>
              </p>
              <p className="mt-0.5 font-mono text-[11px] font-semibold text-tertiary">
                {isAr ? "مخاطرة منخفضة" : "Low Risk"}
              </p>
            </div>
          </div>

          {/* Real Interactive Recharts AreaChart */}
          <div className="rounded-xl border border-outline/35 bg-surface p-4">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
              <span className="font-mono text-xs font-semibold text-primary">
                {isAr
                  ? "مخطط Recharts التفاعلي: شد السلك (N) وتيار المحرك (A)"
                  : "Interactive Recharts Telemetry: Wire Tension (N) & Motor Current (A)"}
              </span>
              <span className="font-mono text-[11px] text-tertiary font-semibold" dir="ltr">
                DX3623J Set #4 · 736 grooves
              </span>
            </div>
            <div className="h-44 w-full" dir="ltr">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={PLC_TELEMETRY_SERIES} margin={{ top: 8, right: 8, left: -18, bottom: 0 }}>
                  <defs>
                    <linearGradient id="tensionGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="var(--tertiary)" stopOpacity={0.38} />
                      <stop offset="95%" stopColor="var(--tertiary)" stopOpacity={0.02} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--outline-variant)" />
                  <XAxis dataKey="t" tick={{ fill: "var(--on-surface-variant)", fontSize: 11 }} />
                  <YAxis domain={[50, 265]} tick={{ fill: "var(--on-surface-variant)", fontSize: 11 }} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: "var(--surface-container)",
                      borderColor: "var(--outline)",
                      borderRadius: "10px",
                      color: "var(--primary)",
                      fontSize: "12px",
                    }}
                  />
                  <Area
                    type="monotone"
                    dataKey="tension"
                    name="Tension (N)"
                    stroke="var(--tertiary)"
                    strokeWidth={2.2}
                    fill="url(#tensionGrad)"
                  />
                  <Area
                    type="monotone"
                    dataKey="current"
                    name="Motor (A)"
                    stroke="var(--primary)"
                    strokeWidth={1.8}
                    fill="transparent"
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>
      )}

      {view === "economics" && (
        <div className="relative z-10 p-5 sm:p-6 space-y-5 animate-panel-enter">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="rounded-xl border border-outline/35 bg-surface-container-low p-3">
              <p className="text-[11px] font-bold text-on-surface/80 uppercase tracking-wider">
                {isAr ? "تراكمي 5 محطات" : "5-Station Total"}
              </p>
              <p className="mt-1 font-mono text-lg font-extrabold text-primary" dir="ltr">
                $42.50 <span className="text-xs font-normal text-on-surface/70">/m²</span>
              </p>
              <p className="mt-0.5 font-mono text-[11px] font-semibold text-tertiary">
                bundle_cost_kpis
              </p>
            </div>
            <div className="rounded-xl border border-outline/35 bg-surface-container-low p-3">
              <p className="text-[11px] font-bold text-on-surface/80 uppercase tracking-wider">
                {isAr ? "بعد كسر لوحين" : "After 2 Broken"}
              </p>
              <p className="mt-1 font-mono text-lg font-extrabold text-warning" dir="ltr">
                $45.54 <span className="text-xs font-normal text-on-surface/70">/m²</span>
              </p>
              <p className="mt-0.5 font-mono text-[11px] text-warning font-semibold">
                {isAr ? "+$3.04 إعادة توزيع" : "+$3.04 redistributed"}
              </p>
            </div>
            <div className="rounded-xl border border-outline/35 bg-surface-container-low p-3">
              <p className="text-[11px] font-bold text-on-surface/80 uppercase tracking-wider">
                {isAr ? "سعر البيع" : "Export Price"}
              </p>
              <p className="mt-1 font-mono text-lg font-extrabold text-primary" dir="ltr">
                $72.00 <span className="text-xs font-normal text-on-surface/70">/m²</span>
              </p>
              <p className="mt-0.5 font-mono text-[11px] text-on-surface">
                {isAr ? "28/30 لوح سليم" : "28/30 intact slabs"}
              </p>
            </div>
            <div className="rounded-xl border border-outline/35 bg-surface-container-low p-3">
              <p className="text-[11px] font-bold text-on-surface/80 uppercase tracking-wider">
                {isAr ? "صافي الهامش الحقيقي" : "True Net Margin"}
              </p>
              <p className="mt-1 font-mono text-lg font-extrabold text-tertiary" dir="ltr">
                36.8%
              </p>
              <p className="mt-0.5 font-mono text-[11px] font-semibold text-tertiary">
                {isAr ? "محسوب بعد الهالك" : "Breakage-adjusted"}
              </p>
            </div>
          </div>

          {/* Real Interactive Recharts BarChart */}
          <div className="rounded-xl border border-outline/35 bg-surface p-4">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
              <span className="font-mono text-xs font-semibold text-primary">
                {isAr
                  ? "تكلفة كل محطة مضافة ($/م²) عبر خط الإنتاج"
                  : "Added Cost per Production Station ($/m²)"}
              </span>
              <span className="font-mono text-[11px] text-tertiary font-semibold" dir="ltr">
                slab_cost_kpis · QR Ready
              </span>
            </div>
            <div className="h-44 w-full" dir="ltr">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={STATION_COST_SERIES} margin={{ top: 8, right: 8, left: -18, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--outline-variant)" />
                  <XAxis dataKey="station" tick={{ fill: "var(--on-surface-variant)", fontSize: 11 }} />
                  <YAxis tick={{ fill: "var(--on-surface-variant)", fontSize: 11 }} />
                  <Tooltip
                    formatter={(val) => [`$${Number(val ?? 0).toFixed(2)} /m²`, "Added Cost"]}
                    contentStyle={{
                      backgroundColor: "var(--surface-container)",
                      borderColor: "var(--outline)",
                      borderRadius: "10px",
                      color: "var(--primary)",
                      fontSize: "12px",
                    }}
                  />
                  <Bar dataKey="cost" radius={[6, 6, 0, 0]}>
                    {STATION_COST_SERIES.map((entry) => (
                      <Cell key={entry.station} fill={entry.color} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>
      )}

      {view === "ai" && (
        <div className="relative z-10 p-5 sm:p-6 space-y-4 animate-panel-enter">
          <div className="flex flex-wrap gap-2">
            {AI_SAMPLES.map((sample) => {
              const active = sample.id === activePrompt.id;
              return (
                <button
                  key={sample.id}
                  type="button"
                  onClick={() => setSelectedPromptId(sample.id)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors cursor-pointer text-start ${
                    active
                      ? "bg-primary text-on-primary border-primary"
                      : "bg-surface-container-low text-on-surface border-outline/40 hover:border-primary"
                  }`}
                >
                  {isAr ? sample.question.ar : sample.question.en}
                </button>
              );
            })}
          </div>

          <div className="rounded-xl border border-outline/40 bg-surface p-4 space-y-4 text-start">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-outline/25 pb-2.5">
              <span className="inline-flex items-center gap-1.5 font-mono text-xs font-bold text-tertiary">
                <span className="material-symbols-outlined text-[16px]">auto_awesome</span>
                {isAr ? "إجابة محلل StonePlant OS الذكي" : "StonePlant OS AI Data Agent"}
              </span>
              <code className="font-mono text-[11px] text-on-surface/80" dir="ltr">
                {activePrompt.sqlView}
              </code>
            </div>

            <p className="text-sm text-primary leading-relaxed font-medium">
              {isAr ? activePrompt.answer.ar : activePrompt.answer.en}
            </p>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              {activePrompt.metrics.map((m) => (
                <div
                  key={m.value}
                  className="rounded-lg border border-outline/35 bg-surface-container-low px-3 py-2 flex items-center justify-between gap-2"
                >
                  <span className="text-xs font-medium text-on-surface">
                    {isAr ? m.label.ar : m.label.en}
                  </span>
                  <span
                    dir="ltr"
                    className={`font-mono text-xs font-bold ${
                      m.tone === "good"
                        ? "text-tertiary"
                        : m.tone === "warn"
                        ? "text-warning"
                        : "text-primary"
                    }`}
                  >
                    {m.value}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
