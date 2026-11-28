"use client";

import { useState } from "react";
import Link from "next/link";
import {
  REPORT_TEMPLATES,
  type ReportCategory,
  type ReportFilterKey,
  type ReportLangMode,
  type ReportOrientation,
  type ReportTemplateId,
} from "@/lib/reports/registry";
import type { ReportFilterOptions } from "@/lib/reports/queries";
import { useLocale } from "@/app/components/LocaleProvider";

function getStatusOptions(templateId: ReportTemplateId, isAr: boolean): Array<{ value: string; label: string }> {
  if (templateId === "order-delivery") {
    return [
      { value: "draft", label: isAr ? "مسودة" : "Draft" },
      { value: "confirmed", label: isAr ? "مؤكد" : "Confirmed" },
      { value: "in_production", label: isAr ? "قيد الإنتاج" : "In Production" },
      { value: "qc_pending", label: isAr ? "بانتظار الجودة" : "QC Pending" },
      { value: "ready", label: isAr ? "جاهز" : "Ready" },
      { value: "fulfilled", label: isAr ? "مكتمل" : "Fulfilled" },
      { value: "dispatched", label: isAr ? "مشحون" : "Dispatched" },
      { value: "cancelled", label: isAr ? "ملغى" : "Cancelled" },
    ];
  }
  if (templateId === "wire-consumption") {
    return [
      { value: "active", label: isAr ? "نشط" : "Active" },
      { value: "worn", label: isAr ? "متآكل" : "Worn" },
      { value: "retired", label: isAr ? "متقاعد" : "Retired" },
    ];
  }
  if (templateId === "maintenance-pm") {
    return [
      { value: "open", label: isAr ? "مفتوح" : "Open" },
      { value: "in_progress", label: isAr ? "قيد التنفيذ" : "In Progress" },
      { value: "completed", label: isAr ? "مكتمل" : "Completed" },
      { value: "cancelled", label: isAr ? "ملغى" : "Cancelled" },
    ];
  }
  return [
    { value: "completed", label: isAr ? "مكتمل" : "Completed" },
    { value: "in_progress", label: isAr ? "قيد التشغيل" : "In Progress" },
    { value: "aborted", label: isAr ? "ملغى" : "Aborted" },
  ];
}

export default function ReportsCatalogClient({
  filterOptions,
}: {
  filterOptions: ReportFilterOptions;
}) {
  const { l, locale } = useLocale();
  const isAr = locale === "ar";
  const [range, setRange] = useState("30d");
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const [globalMachine, setGlobalMachine] = useState("all");
  const [langMode, setLangMode] = useState<ReportLangMode>("bilingual");
  const [orientationOverride, setOrientationOverride] = useState<ReportOrientation | "auto">("auto");
  const [category, setCategory] = useState<ReportCategory | "all">("all");
  const [reportSearch, setReportSearch] = useState("");

  // Per-report filter values & expanded drawer state
  const [openCards, setOpenCards] = useState<Record<string, boolean>>({
    "wire-operations": true,
  });
  const [cardFilters, setCardFilters] = useState<Record<string, Record<string, string>>>({});

  const setCardFilter = (templateId: string, key: string, value: string) => {
    setCardFilters((prev) => ({
      ...prev,
      [templateId]: {
        ...(prev[templateId] ?? {}),
        [key]: value,
      },
    }));
  };

  const resetCardFilters = (templateId: string) => {
    setCardFilters((prev) => {
      const copy = { ...prev };
      delete copy[templateId];
      return copy;
    });
  };

  const getActiveCardFilterCount = (templateId: string, supported: ReportFilterKey[]): number => {
    const cf = cardFilters[templateId] ?? {};
    let count = 0;
    for (const k of supported) {
      const val = (cf[k] ?? "").trim();
      if (val && val !== "all" && val !== "0") count += 1;
    }
    return count;
  };

  const filtered = REPORT_TEMPLATES.filter((r) => {
    if (category !== "all" && r.category !== category) return false;
    if (reportSearch.trim()) {
      const q = reportSearch.trim().toLowerCase();
      const hay = `${r.docCode} ${r.titleEn} ${r.titleAr} ${r.descEn} ${r.descAr}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  const buildPrintHref = (
    templateId: ReportTemplateId,
    defaultOrientation: ReportOrientation,
    supported: ReportFilterKey[]
  ) => {
    const params = new URLSearchParams();
    const cf = cardFilters[templateId] ?? {};
    params.set("lang", langMode);
    params.set(
      "orientation",
      orientationOverride === "auto" ? defaultOrientation : orientationOverride
    );

    const cardRange = cf.range || "";
    const cardFrom = cf.from || fromDate;
    const cardTo = cf.to || toDate;

    if (cardFrom || cardTo) {
      if (cardFrom) params.set("from", cardFrom);
      if (cardTo) params.set("to", cardTo);
    } else if (cardRange) {
      params.set("range", cardRange);
    } else if (templateId === "wire-operations" && cf.wire && cf.wire !== "all") {
      params.set("range", "all");
    } else {
      params.set("range", range);
    }

    const effectiveMachine =
      cf.machine && cf.machine !== "all" ? cf.machine : globalMachine;
    if (effectiveMachine !== "all" && supported.includes("machine")) {
      params.set("machine", effectiveMachine);
    }

    for (const k of supported) {
      if (k === "machine") continue;
      const val = (cf[k] ?? "").trim();
      if (val && val !== "all" && val !== "0") {
        params.set(k, val);
      }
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
    { key: "reliability", en: "Reliability, QC & Energy", ar: "الاعتمادية والجودة والطاقة" },
    { key: "commercial", en: "Commercial & Costing", ar: "المبيعات والتكاليف" },
    { key: "materials", en: "Wires, Blocks & Stock", ar: "الأسلاك والكتل والمخزون" },
  ];

  const miniInputCls =
    "w-full bg-surface-container-lowest border border-outline-variant rounded-md px-2 py-1.5 font-mono text-[11px] text-on-surface";

  return (
    <div className="space-y-space-lg">
      {/* Global Print Report Configuration Bar */}
      <section className="bg-surface-container rounded-xl p-space-md border border-outline-variant/60 space-y-4">
        <div className="flex items-center justify-between flex-wrap gap-2">
          <div>
            <h2 className="font-headline-sm text-sm font-semibold text-on-surface flex items-center gap-1.5">
              <span className="material-symbols-outlined text-secondary text-[18px]">tune</span>
              {l("Default Report Period & Print Format", "إعدادات الفترة الافتراضية وتنسيق الطباعة")}
            </h2>
            <p className="text-[11px] font-mono text-outline">
              {l(
                "Set default date window, machine, language, and A4 orientation — or click 'Filter Report' on any card to customize filters for that specific report.",
                "حدّد الفترة الافتراضية والماكينة واللغة واتجاه A4 — أو اضغط 'تصفية التقرير' على أي بطاقة لتخصيص فلاتر ذلك التقرير بشكل مستقل."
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
              {l("Default Machine / Saw", "الماكينة الافتراضية")}
            </label>
            <select
              value={globalMachine}
              onChange={(e) => setGlobalMachine(e.target.value)}
              className="w-full bg-surface-container-lowest border border-outline-variant rounded-lg px-2.5 py-2 text-on-surface"
            >
              <option value="all">{l("All Machines", "كل الماكينات")}</option>
              {filterOptions.machines.map((m) => (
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

      {/* Category Pills + Catalog Search */}
      <div className="flex items-center justify-between flex-wrap gap-3">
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

        <div className="relative w-full sm:w-64">
          <span className="material-symbols-outlined absolute start-2.5 top-1/2 -translate-y-1/2 text-outline text-[16px]">
            search
          </span>
          <input
            type="text"
            value={reportSearch}
            onChange={(e) => setReportSearch(e.target.value)}
            placeholder={l("Search reports...", "ابحث في التقارير...")}
            className="w-full ps-8 pe-3 py-1.5 rounded-lg bg-surface-container border border-outline-variant/60 text-xs text-on-surface placeholder:text-outline"
          />
        </div>
      </div>

      {/* Report Templates Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-space-md">
        {filtered.map((tpl) => {
          const href = buildPrintHref(tpl.id, tpl.defaultOrientation, tpl.supportedFilters);
          const isOpen = Boolean(openCards[tpl.id]);
          const cf = cardFilters[tpl.id] ?? {};
          const activeCount = getActiveCardFilterCount(tpl.id, tpl.supportedFilters);
          const isInvCat = tpl.id === "inventory-quality";
          const catList = isInvCat
            ? filterOptions.inventoryCategories
            : filterOptions.downtimeCategories;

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
                  {(isAr ? tpl.highlightsAr : tpl.highlightsEn).map((h) => (
                    <span
                      key={h}
                      className="px-2 py-0.5 rounded-full bg-surface-container-lowest border border-outline-variant/50 text-[10px] font-mono text-outline"
                    >
                      ✓ {h}
                    </span>
                  ))}
                </div>

                {/* Per-Report Collapsible Filter Drawer */}
                <div className="pt-2">
                  <div className="flex items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        setOpenCards((prev) => ({ ...prev, [tpl.id]: !prev[tpl.id] }))
                      }
                      className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-semibold border transition-colors cursor-pointer ${
                        isOpen || activeCount > 0
                          ? "bg-secondary/12 border-secondary/40 text-secondary"
                          : "bg-surface-container-lowest border-outline-variant/60 text-on-surface-variant hover:text-on-surface"
                      }`}
                    >
                      <span className="material-symbols-outlined text-[15px]">filter_alt</span>
                      <span>{l("Filter This Report", "تصفية هذا التقرير")}</span>
                      {activeCount > 0 && (
                        <span className="px-1.5 py-0.2 rounded-full bg-secondary text-on-secondary font-mono text-[10px] font-bold">
                          {activeCount}
                        </span>
                      )}
                      <span className="material-symbols-outlined text-[14px]">
                        {isOpen ? "expand_less" : "expand_more"}
                      </span>
                    </button>

                    {activeCount > 0 && (
                      <button
                        type="button"
                        onClick={() => resetCardFilters(tpl.id)}
                        className="text-[10px] font-mono text-outline hover:text-error underline cursor-pointer"
                      >
                        {l("Clear", "مسح")}
                      </button>
                    )}
                  </div>

                  {isOpen && (
                    <div className="mt-2.5 p-3 rounded-lg bg-surface-container-lowest/90 border border-outline-variant/60 grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {tpl.supportedFilters.includes("machine") && (
                        <div>
                          <label className="text-[9px] uppercase text-outline block mb-0.5">
                            {l("Machine", "الماكينة")}
                          </label>
                          <select
                            value={cf.machine ?? "all"}
                            onChange={(e) => setCardFilter(tpl.id, "machine", e.target.value)}
                            className={miniInputCls}
                          >
                            <option value="all">{l("Default / All", "الافتراضي / الكل")}</option>
                            {filterOptions.machines.map((m) => (
                              <option key={m.code} value={m.code}>
                                {m.code}
                              </option>
                            ))}
                          </select>
                        </div>
                      )}

                      {tpl.supportedFilters.includes("stone") && (
                        <div>
                          <label className="text-[9px] uppercase text-outline block mb-0.5">
                            {l("Stone Variety", "نوع الحجر")}
                          </label>
                          <select
                            value={cf.stone ?? "all"}
                            onChange={(e) => setCardFilter(tpl.id, "stone", e.target.value)}
                            className={miniInputCls}
                          >
                            <option value="all">{l("All Stones", "كل الأحجار")}</option>
                            {filterOptions.stones.map((s) => (
                              <option key={s} value={s}>
                                {s}
                              </option>
                            ))}
                          </select>
                        </div>
                      )}

                      {tpl.supportedFilters.includes("operator") && (
                        <div>
                          <label className="text-[9px] uppercase text-outline block mb-0.5">
                            {l("Operator", "المشغل")}
                          </label>
                          <select
                            value={cf.operator ?? "all"}
                            onChange={(e) => setCardFilter(tpl.id, "operator", e.target.value)}
                            className={miniInputCls}
                          >
                            <option value="all">{l("All Operators", "كل المشغلين")}</option>
                            {filterOptions.operators.map((op) => (
                              <option key={op} value={op}>
                                {op}
                              </option>
                            ))}
                          </select>
                        </div>
                      )}

                      {tpl.supportedFilters.includes("wire") && (
                        <div>
                          <label className="text-[9px] uppercase text-outline block mb-0.5">
                            {l("Diamond Wire", "السلك الماسي")}
                          </label>
                          <select
                            value={cf.wire ?? "all"}
                            onChange={(e) => setCardFilter(tpl.id, "wire", e.target.value)}
                            className={miniInputCls}
                          >
                            <option value="all">{l("All Wires", "كل الأسلاك")}</option>
                            {filterOptions.wires.map((w) => (
                              <option key={w.serial} value={w.serial}>
                                {w.serial} ({w.opsCount})
                              </option>
                            ))}
                          </select>
                        </div>
                      )}

                      {tpl.supportedFilters.includes("shift") && (
                        <div>
                          <label className="text-[9px] uppercase text-outline block mb-0.5">
                            {l("Shift", "الوردية")}
                          </label>
                          <select
                            value={cf.shift ?? "all"}
                            onChange={(e) => setCardFilter(tpl.id, "shift", e.target.value)}
                            className={miniInputCls}
                          >
                            <option value="all">{l("All Shifts", "كل الورديات")}</option>
                            {filterOptions.shifts.map((s) => (
                              <option key={s.code} value={s.code}>
                                {s.name}
                              </option>
                            ))}
                          </select>
                        </div>
                      )}

                      {tpl.supportedFilters.includes("customer") && (
                        <div>
                          <label className="text-[9px] uppercase text-outline block mb-0.5">
                            {l("Customer", "العميل")}
                          </label>
                          <select
                            value={cf.customer ?? "all"}
                            onChange={(e) => setCardFilter(tpl.id, "customer", e.target.value)}
                            className={miniInputCls}
                          >
                            <option value="all">{l("All Customers", "كل العملاء")}</option>
                            {filterOptions.customers.map((c) => (
                              <option key={c.id} value={String(c.id)}>
                                {c.name}
                              </option>
                            ))}
                          </select>
                        </div>
                      )}

                      {tpl.supportedFilters.includes("status") && (
                        <div>
                          <label className="text-[9px] uppercase text-outline block mb-0.5">
                            {l("Status", "الحالة")}
                          </label>
                          <select
                            value={cf.status ?? "all"}
                            onChange={(e) => setCardFilter(tpl.id, "status", e.target.value)}
                            className={miniInputCls}
                          >
                            <option value="all">{l("All Statuses", "كل الحالات")}</option>
                            {getStatusOptions(tpl.id, isAr).map((opt) => (
                              <option key={opt.value} value={opt.value}>
                                {opt.label}
                              </option>
                            ))}
                          </select>
                        </div>
                      )}

                      {tpl.supportedFilters.includes("category") && (
                        <div>
                          <label className="text-[9px] uppercase text-outline block mb-0.5">
                            {l("Category", "الفئة")}
                          </label>
                          <select
                            value={cf.category ?? "all"}
                            onChange={(e) => setCardFilter(tpl.id, "category", e.target.value)}
                            className={miniInputCls}
                          >
                            <option value="all">{l("All Categories", "كل الفئات")}</option>
                            {catList.map((c) => (
                              <option key={c} value={c}>
                                {c}
                              </option>
                            ))}
                          </select>
                        </div>
                      )}

                      {tpl.supportedFilters.includes("thickness") && (
                        <div>
                          <label className="text-[9px] uppercase text-outline block mb-0.5">
                            {l("Slab Thickness", "سماكة اللوح")}
                          </label>
                          <select
                            value={cf.thickness ?? "all"}
                            onChange={(e) => setCardFilter(tpl.id, "thickness", e.target.value)}
                            className={miniInputCls}
                          >
                            <option value="all">{l("All Thicknesses", "كل السماكات")}</option>
                            {filterOptions.thicknesses.map((t) => (
                              <option key={t} value={String(t)}>
                                {t} mm
                              </option>
                            ))}
                          </select>
                        </div>
                      )}

                      {tpl.supportedFilters.includes("stopType") && (
                        <div>
                          <label className="text-[9px] uppercase text-outline block mb-0.5">
                            {l("Stop Source", "نوع التوقف")}
                          </label>
                          <select
                            value={cf.stopType ?? "all"}
                            onChange={(e) => setCardFilter(tpl.id, "stopType", e.target.value)}
                            className={miniInputCls}
                          >
                            <option value="all">{l("Both (Gaps + In-Op)", "الكل (فواصل + أثناء القص)")}</option>
                            <option value="inter_op">{l("Inter-Op Gaps Only", "فواصل بين العمليات فقط")}</option>
                            <option value="in_op">{l("In-Op Stops Only", "توقفات أثناء القص فقط")}</option>
                          </select>
                        </div>
                      )}

                      {tpl.supportedFilters.includes("qcStatus") && (
                        <div>
                          <label className="text-[9px] uppercase text-outline block mb-0.5">
                            {l("QC Result", "نتيجة الفحص")}
                          </label>
                          <select
                            value={cf.qcStatus ?? "all"}
                            onChange={(e) => setCardFilter(tpl.id, "qcStatus", e.target.value)}
                            className={miniInputCls}
                          >
                            <option value="all">{l("All Inspections", "كل الفحوصات")}</option>
                            <option value="pass">{l("Pass Only", "الناجح فقط")}</option>
                            <option value="fail">{l("Fail Only", "الراسب فقط")}</option>
                            <option value="rejected">{l("With Rejected Slabs", "به ألواح مرفوضة")}</option>
                          </select>
                        </div>
                      )}

                      {tpl.supportedFilters.includes("pmState") && (
                        <div>
                          <label className="text-[9px] uppercase text-outline block mb-0.5">
                            {l("PM Urgency", "حالة الصيانة")}
                          </label>
                          <select
                            value={cf.pmState ?? "all"}
                            onChange={(e) => setCardFilter(tpl.id, "pmState", e.target.value)}
                            className={miniInputCls}
                          >
                            <option value="all">{l("All Tasks", "كل المهام")}</option>
                            <option value="overdue">{l("Overdue Only", "المتأخرة فقط")}</option>
                            <option value="due_soon">{l("Due Soon", "مستحقة قريباً")}</option>
                            <option value="ok">{l("Healthy", "سليمة")}</option>
                          </select>
                        </div>
                      )}

                      {tpl.supportedFilters.includes("blockStatus") && (
                        <div>
                          <label className="text-[9px] uppercase text-outline block mb-0.5">
                            {l("Yard Status", "حالة الكتلة")}
                          </label>
                          <select
                            value={cf.blockStatus ?? "all"}
                            onChange={(e) => setCardFilter(tpl.id, "blockStatus", e.target.value)}
                            className={miniInputCls}
                          >
                            <option value="all">{l("All Statuses", "كل الحالات")}</option>
                            <option value="in_yard">{l("In Yard", "في الساحة")}</option>
                            <option value="on_saw">{l("On Saw", "على المنشار")}</option>
                            <option value="consumed">{l("Consumed", "مستهلكة")}</option>
                          </select>
                        </div>
                      )}

                      {tpl.supportedFilters.includes("lowStockOnly") && (
                        <div className="sm:col-span-2 flex items-center pt-1">
                          <label className="inline-flex items-center gap-2 text-[11px] text-on-surface cursor-pointer">
                            <input
                              type="checkbox"
                              checked={cf.lowStockOnly === "1"}
                              onChange={(e) =>
                                setCardFilter(tpl.id, "lowStockOnly", e.target.checked ? "1" : "0")
                              }
                              className="accent-secondary"
                            />
                            <span>{l("Low Stock / Reorder Items Only", "الأصناف المنخفضة فقط")}</span>
                          </label>
                        </div>
                      )}

                      {tpl.supportedFilters.includes("q") && (
                        <div className="sm:col-span-2">
                          <label className="text-[9px] uppercase text-outline block mb-0.5">
                            {l("Keyword Search", "بحث نصي")}
                          </label>
                          <input
                            type="text"
                            value={cf.q ?? ""}
                            onChange={(e) => setCardFilter(tpl.id, "q", e.target.value)}
                            placeholder={l("OP #, block #, owner, note...", "رقم العملية، الكتلة، ملاحظة...")}
                            className={miniInputCls}
                          />
                        </div>
                      )}
                    </div>
                  )}
                </div>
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
