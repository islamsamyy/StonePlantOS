"use client";

import { useState } from "react";
import Link from "next/link";
import {
  REPORT_TEMPLATES,
  type ReportCategory,
  type ReportLangMode,
  type ReportOrientation,
} from "@/lib/reports/registry";
import { useLocale } from "@/app/components/LocaleProvider";

export default function ReportsCatalogClient({
  machines,
  wires = [],
}: {
  machines: Array<{ code: string; name: string }>;
  wires?: Array<{ serial: string; opsCount: number; status: string }>;
}) {
  const { l } = useLocale();
  const [range, setRange] = useState("30d");
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const [machine, setMachine] = useState("all");
  const [selectedWire, setSelectedWire] = useState("all");
  const [langMode, setLangMode] = useState<ReportLangMode>("bilingual");
  const [orientationOverride, setOrientationOverride] = useState<ReportOrientation | "auto">("auto");
  const [category, setCategory] = useState<ReportCategory | "all">("all");

  const filtered =
    category === "all"
      ? REPORT_TEMPLATES
      : REPORT_TEMPLATES.filter((r) => r.category === category);

  const buildPrintHref = (templateId: string, defaultOrientation: ReportOrientation) => {
    const params = new URLSearchParams();
    params.set("lang", langMode);
    params.set(
      "orientation",
      orientationOverride === "auto" ? defaultOrientation : orientationOverride
    );
    if (fromDate || toDate) {
      if (fromDate) params.set("from", fromDate);
      if (toDate) params.set("to", toDate);
    } else if (templateId === "wire-operations" && selectedWire !== "all") {
      params.set("range", "all");
    } else {
      params.set("range", range);
    }
    if (machine !== "all") params.set("machine", machine);
    if (templateId === "wire-operations" && selectedWire !== "all") {
      params.set("wire", selectedWire);
    }
    return `/dashboard/reports/${templateId}/print?${params.toString()}`;
  };

  const categoryLabels: Array<{ key: ReportCategory | "all"; en: string; ar: string }> = [
    {
      key: "all",
      en: `All Reports (${REPORT_TEMPLATES.length})`,
      ar: `كل التقارير (${REPORT_TEMPLATES.length})`,
    },
    { key: "management", en: "Management", ar: "الإدارة التنفيذية" },
    { key: "production", en: "Production", ar: "الإنتاج" },
    { key: "reliability", en: "Reliability & Energy", ar: "الاعتمادية والطاقة" },
    { key: "commercial", en: "Commercial & Costing", ar: "المبيعات والتكاليف" },
    { key: "materials", en: "Wires & Inventory", ar: "الأسلاك والمخزون" },
  ];

  return (
    <div className="space-y-space-lg">
      {/* Global Print Report Configuration Bar */}
      <section className="bg-surface-container rounded-xl p-space-md border border-outline-variant/60 space-y-4">
        <div className="flex items-center justify-between flex-wrap gap-2">
          <div>
            <h2 className="font-headline-sm text-sm font-semibold text-on-surface flex items-center gap-1.5">
              <span className="material-symbols-outlined text-secondary text-[18px]">tune</span>
              {l("Report Scope & Print Format Settings", "إعدادات نطاق التقرير وتنسيق الطباعة")}
            </h2>
            <p className="text-[11px] font-mono text-outline">
              {l(
                "Configure date window, machine filter, bilingual/single-language layout, and A4 orientation before opening Print / Save PDF.",
                "حدّد الفترة الزمنية والماكينة ونمط اللغة (ثنائي اللغة أو لغة واحدة) واتجاه صفحة A4 قبل فتح معاينة الطباعة / حفظ PDF."
              )}
            </p>
          </div>
          <span className="px-2.5 py-1 rounded-full bg-tertiary/15 text-tertiary font-mono text-[11px] font-bold">
            {langMode === "bilingual"
              ? l("Bilingual EN + AR Mode Active", "وضع ثنائي اللغة EN + عربي مفعّل")
              : langMode === "en"
                ? "English Only"
                : "العربية فقط"}
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3 font-mono text-xs">
          <div>
            <label className="text-[10px] font-sans uppercase text-outline block mb-1">
              {l("Quick Period", "الفترة السريعة")}
            </label>
            <select
              value={range}
              onChange={(e) => {
                setRange(e.target.value);
                setFromDate("");
                setToDate("");
              }}
              className="w-full bg-surface-container-lowest border border-outline-variant rounded-lg px-2.5 py-2 text-on-surface"
            >
              <option value="7d">{l("Last 7 Days", "آخر 7 أيام")}</option>
              <option value="30d">{l("Last 30 Days", "آخر 30 يوماً")}</option>
              <option value="90d">{l("Last 90 Days", "آخر 90 يوماً")}</option>
              <option value="365d">{l("Last 365 Days", "آخر 365 يوماً")}</option>
              <option value="all">{l("All Time", "كل الفترات")}</option>
            </select>
          </div>

          <div>
            <label className="text-[10px] font-sans uppercase text-outline block mb-1">
              {l("Custom From", "من تاريخ")}
            </label>
            <input
              type="date"
              value={fromDate}
              onChange={(e) => setFromDate(e.target.value)}
              className="w-full bg-surface-container-lowest border border-outline-variant rounded-lg px-2.5 py-2 text-on-surface"
            />
          </div>

          <div>
            <label className="text-[10px] font-sans uppercase text-outline block mb-1">
              {l("Custom To", "إلى تاريخ")}
            </label>
            <input
              type="date"
              value={toDate}
              onChange={(e) => setToDate(e.target.value)}
              className="w-full bg-surface-container-lowest border border-outline-variant rounded-lg px-2.5 py-2 text-on-surface"
            />
          </div>

          <div>
            <label className="text-[10px] font-sans uppercase text-outline block mb-1">
              {l("Machine / Saw", "الماكينة / المنشار")}
            </label>
            <select
              value={machine}
              onChange={(e) => setMachine(e.target.value)}
              className="w-full bg-surface-container-lowest border border-outline-variant rounded-lg px-2.5 py-2 text-on-surface"
            >
              <option value="all">{l("All Machines", "كل الماكينات")}</option>
              {machines.map((m) => (
                <option key={m.code} value={m.code}>
                  {m.code} — {m.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="text-[10px] font-sans uppercase text-outline block mb-1">
              {l("Print Language", "لغة التقرير")}
            </label>
            <select
              value={langMode}
              onChange={(e) => setLangMode(e.target.value as ReportLangMode)}
              className="w-full bg-surface-container-lowest border border-outline-variant rounded-lg px-2.5 py-2 text-on-surface"
            >
              <option value="bilingual">{l("Bilingual (EN + عربي)", "ثنائي اللغة (EN + عربي)")}</option>
              <option value="en">English Only</option>
              <option value="ar">العربية فقط</option>
            </select>
          </div>

          <div>
            <label className="text-[10px] font-sans uppercase text-outline block mb-1">
              {l("A4 Orientation", "اتجاه صفحة A4")}
            </label>
            <select
              value={orientationOverride}
              onChange={(e) =>
                setOrientationOverride(e.target.value as ReportOrientation | "auto")
              }
              className="w-full bg-surface-container-lowest border border-outline-variant rounded-lg px-2.5 py-2 text-on-surface"
            >
              <option value="auto">{l("Auto (Recommended)", "تلقائي (موصى به)")}</option>
              <option value="portrait">{l("A4 Portrait", "عمودي Portrait")}</option>
              <option value="landscape">{l("A4 Landscape", "أفقي Landscape")}</option>
            </select>
          </div>
        </div>
      </section>

      {/* Category Pills */}
      <div className="flex items-center gap-1.5 flex-wrap">
        {categoryLabels.map((cat) => (
          <button
            key={cat.key}
            type="button"
            onClick={() => setCategory(cat.key)}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
              category === cat.key
                ? "bg-secondary text-on-secondary"
                : "bg-surface-container text-on-surface-variant border border-outline-variant/60 hover:text-on-surface"
            }`}
          >
            {l(cat.en, cat.ar)}
          </button>
        ))}
      </div>

      {/* Report Templates Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-space-md">
        {filtered.map((tpl) => {
          const href = buildPrintHref(tpl.id, tpl.defaultOrientation);
          return (
            <div
              key={tpl.id}
              className="bg-surface-container rounded-xl p-space-md border border-outline-variant/60 hover:border-secondary/60 transition-colors flex flex-col justify-between gap-4"
            >
              <div className="space-y-2.5">
                <div className="flex items-start justify-between gap-2">
                  <div className="w-10 h-10 rounded-lg bg-secondary/12 text-secondary flex items-center justify-center shrink-0">
                    <span className="material-symbols-outlined text-[22px]">{tpl.icon}</span>
                  </div>
                  <div className="flex items-center gap-1.5 font-mono text-[10px]">
                    <span className="px-2 py-0.5 rounded bg-surface-container-high text-on-surface font-bold">
                      {tpl.docCode}
                    </span>
                    <span className="px-2 py-0.5 rounded bg-surface-container-lowest border border-outline-variant/60 text-outline uppercase">
                      {tpl.defaultOrientation}
                    </span>
                  </div>
                </div>

                <div>
                  <h3 className="font-headline-sm text-base font-bold text-on-surface leading-snug">
                    {l(tpl.titleEn, tpl.titleAr)}
                  </h3>
                  <p className="text-xs text-on-surface-variant mt-1 leading-relaxed">
                    {l(tpl.descEn, tpl.descAr)}
                  </p>
                </div>

                <div className="flex flex-wrap gap-1.5 pt-1">
                  {(l("en", "ar") === "ar" ? tpl.highlightsAr : tpl.highlightsEn).map((h) => (
                    <span
                      key={h}
                      className="px-2 py-0.5 rounded-full bg-surface-container-lowest border border-outline-variant/50 text-[10px] font-mono text-outline"
                    >
                      ✓ {h}
                    </span>
                  ))}
                </div>

                {tpl.id === "wire-operations" && wires.length > 0 && (
                  <div className="pt-2">
                    <label className="text-[10px] font-sans uppercase text-outline block mb-1">
                      {l("Select Diamond Wire", "اختر السلك الماسي")}
                    </label>
                    <select
                      value={selectedWire}
                      onChange={(e) => setSelectedWire(e.target.value)}
                      className="w-full bg-surface-container-lowest border border-outline-variant rounded-lg px-2.5 py-1.5 font-mono text-xs text-on-surface"
                    >
                      <option value="all">
                        {l(
                          `All Wires (${wires.length} — per-wire pages)`,
                          `كل الأسلاك (${wires.length} — تقرير مفصل لكل سلك)`
                        )}
                      </option>
                      {wires.map((w) => (
                        <option key={w.serial} value={w.serial}>
                          {w.serial} ({w.opsCount} {l("ops", "عملية")})
                        </option>
                      ))}
                    </select>
                  </div>
                )}
              </div>

              <div className="pt-3 border-t border-outline-variant/40 flex items-center justify-between gap-2">
                <span className="text-[10px] font-mono text-outline uppercase">
                  A4 · {langMode === "bilingual" ? "EN + AR" : langMode.toUpperCase()}
                </span>
                <Link
                  href={href}
                  className="px-3.5 py-2 rounded-lg bg-secondary text-on-secondary hover:bg-secondary-fixed font-semibold text-xs inline-flex items-center gap-1.5 transition-colors"
                >
                  <span className="material-symbols-outlined text-[16px]">print</span>
                  {l("Print / Save PDF", "معاينة والطباعة PDF")}
                </Link>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
