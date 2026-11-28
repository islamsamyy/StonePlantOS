"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import type {
  ReportFilterKey,
  ReportLangMode,
  ReportOrientation,
  ReportTemplateId,
} from "@/lib/reports/registry";
import type { ReportFilterOptions } from "@/lib/reports/queries";

function getStatusOptions(templateId: ReportTemplateId): Array<{ value: string; label: string }> {
  if (templateId === "order-delivery") {
    return [
      { value: "draft", label: "Draft / مسودة" },
      { value: "confirmed", label: "Confirmed / مؤكد" },
      { value: "in_production", label: "In Production / قيد الإنتاج" },
      { value: "qc_pending", label: "QC Pending / بانتظار الجودة" },
      { value: "ready", label: "Ready / جاهز" },
      { value: "fulfilled", label: "Fulfilled / مكتمل" },
      { value: "dispatched", label: "Dispatched / مشحون" },
      { value: "cancelled", label: "Cancelled / ملغى" },
    ];
  }
  if (templateId === "wire-consumption") {
    return [
      { value: "active", label: "Active / نشط" },
      { value: "worn", label: "Worn / متآكل" },
      { value: "retired", label: "Retired / متقاعد" },
    ];
  }
  if (templateId === "maintenance-pm") {
    return [
      { value: "open", label: "Open / مفتوح" },
      { value: "in_progress", label: "In Progress / قيد التنفيذ" },
      { value: "completed", label: "Completed / مكتمل" },
      { value: "cancelled", label: "Cancelled / ملغى" },
    ];
  }
  return [
    { value: "completed", label: "Completed / مكتمل" },
    { value: "in_progress", label: "In Progress / قيد التشغيل" },
    { value: "aborted", label: "Aborted / ملغى" },
  ];
}

export default function ReportPrintToolbar({
  backHref = "/dashboard/reports",
  docCode,
  templateId,
  langMode,
  orientation,
  supportedFilters = [],
  filterOptions,
  activeFilterCount = 0,
}: {
  backHref?: string;
  docCode: string;
  templateId: ReportTemplateId;
  langMode: ReportLangMode;
  orientation: ReportOrientation;
  supportedFilters?: ReportFilterKey[];
  filterOptions?: ReportFilterOptions;
  activeFilterCount?: number;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [filtersOpen, setFiltersOpen] = useState(false);

  const [draft, setDraft] = useState<Record<string, string>>(() => {
    const init: Record<string, string> = {
      range: searchParams.get("range") ?? "30d",
      from: searchParams.get("from") ?? "",
      to: searchParams.get("to") ?? "",
    };
    for (const k of supportedFilters) {
      init[k] = searchParams.get(k) ?? (k === "q" ? "" : k === "lowStockOnly" ? "0" : "all");
    }
    return init;
  });

  const updateParam = (key: string, value: string) => {
    const params = new URLSearchParams(searchParams.toString());
    params.set(key, value);
    router.replace(`${pathname}?${params.toString()}`);
  };

  const applyFilters = () => {
    const params = new URLSearchParams();
    params.set("lang", langMode);
    params.set("orientation", orientation);
    if (draft.from || draft.to) {
      if (draft.from) params.set("from", draft.from);
      if (draft.to) params.set("to", draft.to);
    } else if (draft.range) {
      params.set("range", draft.range);
    }
    for (const k of supportedFilters) {
      const val = (draft[k] ?? "").trim();
      if (val && val !== "all" && val !== "0") {
        params.set(k, val);
      }
    }
    router.replace(`${pathname}?${params.toString()}`);
  };

  const resetFilters = () => {
    const next: Record<string, string> = { range: "30d", from: "", to: "" };
    for (const k of supportedFilters) {
      next[k] = k === "q" ? "" : k === "lowStockOnly" ? "0" : "all";
    }
    setDraft(next);
    const params = new URLSearchParams();
    params.set("lang", langMode);
    params.set("orientation", orientation);
    params.set("range", "30d");
    router.replace(`${pathname}?${params.toString()}`);
  };

  const setField = (key: string, value: string) => {
    setDraft((prev) => ({ ...prev, [key]: value }));
  };

  const isInventoryCategory = templateId === "inventory-quality";
  const categoryOptions = isInventoryCategory
    ? (filterOptions?.inventoryCategories ?? [])
    : (filterOptions?.downtimeCategories ?? []);

  const inputCls =
    "w-full bg-neutral-900 border border-neutral-700 rounded-md px-2 py-1.5 text-[11px] font-mono text-neutral-100 focus:border-emerald-400 outline-none";

  return (
    <div className="print:hidden no-print sticky top-0 z-30 bg-neutral-950 text-neutral-100 border-b border-neutral-800 shadow-md">
      <div className="flex items-center justify-between flex-wrap gap-3 px-5 py-3">
        <div className="flex items-center gap-3">
          <Link
            href={backHref}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-neutral-400 hover:text-white transition-colors"
          >
            <span className="material-symbols-outlined text-[16px] rtl:rotate-180">arrow_back</span>
            <span>Reports Center / مركز التقارير</span>
          </Link>
          <span className="hidden sm:inline text-neutral-600">|</span>
          <span className="hidden sm:inline font-mono text-[11px] px-2 py-0.5 rounded bg-neutral-800 text-neutral-200">
            {docCode}
          </span>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          {filterOptions && (
            <button
              type="button"
              onClick={() => setFiltersOpen((v) => !v)}
              className={`px-3 py-1.5 rounded-lg border text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
                filtersOpen || activeFilterCount > 0
                  ? "bg-sky-500/20 border-sky-400/60 text-sky-200"
                  : "bg-neutral-900 border-neutral-700 text-neutral-200 hover:text-white"
              }`}
            >
              <span className="material-symbols-outlined text-[16px]">filter_alt</span>
              <span>Filters / الفلاتر</span>
              {activeFilterCount > 0 && (
                <span className="px-1.5 py-0.2 rounded-full bg-sky-400 text-black font-mono text-[10px] font-bold">
                  {activeFilterCount}
                </span>
              )}
            </button>
          )}

          {/* Language Mode Switcher */}
          <div className="inline-flex rounded-lg bg-neutral-900 border border-neutral-700 p-0.5 text-[11px] font-semibold">
            {(
              [
                { id: "bilingual", label: "EN + عربي" },
                { id: "en", label: "EN" },
                { id: "ar", label: "عربي" },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => updateParam("lang", opt.id)}
                className={`px-2.5 py-1 rounded-md transition-colors cursor-pointer ${
                  langMode === opt.id
                    ? "bg-white text-black font-bold"
                    : "text-neutral-400 hover:text-white"
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          {/* Orientation Switcher */}
          <div className="inline-flex rounded-lg bg-neutral-900 border border-neutral-700 p-0.5 text-[11px] font-semibold">
            {(
              [
                { id: "portrait", label: "A4 Portrait" },
                { id: "landscape", label: "A4 Landscape" },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => updateParam("orientation", opt.id)}
                className={`px-2.5 py-1 rounded-md transition-colors cursor-pointer ${
                  orientation === opt.id
                    ? "bg-white text-black font-bold"
                    : "text-neutral-400 hover:text-white"
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => window.print()}
            className="px-4 py-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-black font-bold text-xs uppercase inline-flex items-center gap-1.5 cursor-pointer shadow-xs"
          >
            <span className="material-symbols-outlined text-[16px]">print</span>
            <span>Print / Save PDF · طباعة</span>
          </button>
        </div>
      </div>

      {/* Collapsible Per-Report Filter Strip */}
      {filtersOpen && filterOptions && (
        <div className="px-5 py-3.5 bg-neutral-900/95 border-t border-neutral-800 space-y-3">
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-2.5">
            {/* Period & Custom Dates */}
            <div>
              <label className="text-[10px] text-neutral-400 block mb-1">Period / الفترة</label>
              <select
                value={draft.range ?? "30d"}
                onChange={(e) => {
                  setField("range", e.target.value);
                  setField("from", "");
                  setField("to", "");
                }}
                className={inputCls}
              >
                <option value="7d">Last 7 Days / 7 أيام</option>
                <option value="30d">Last 30 Days / 30 يوماً</option>
                <option value="90d">Last 90 Days / 90 يوماً</option>
                <option value="365d">Last 365 Days / سنة</option>
                <option value="all">All Time / الكل</option>
              </select>
            </div>
            <div>
              <label className="text-[10px] text-neutral-400 block mb-1">From / من</label>
              <input
                type="date"
                value={draft.from ?? ""}
                onChange={(e) => setField("from", e.target.value)}
                className={inputCls}
              />
            </div>
            <div>
              <label className="text-[10px] text-neutral-400 block mb-1">To / إلى</label>
              <input
                type="date"
                value={draft.to ?? ""}
                onChange={(e) => setField("to", e.target.value)}
                className={inputCls}
              />
            </div>

            {supportedFilters.includes("machine") && (
              <div>
                <label className="text-[10px] text-neutral-400 block mb-1">Machine / الماكينة</label>
                <select
                  value={draft.machine ?? "all"}
                  onChange={(e) => setField("machine", e.target.value)}
                  className={inputCls}
                >
                  <option value="all">All / الكل</option>
                  {filterOptions.machines.map((m) => (
                    <option key={m.code} value={m.code}>
                      {m.code} — {m.name}
                    </option>
                  ))}
                </select>
              </div>
            )}

            {supportedFilters.includes("stone") && (
              <div>
                <label className="text-[10px] text-neutral-400 block mb-1">Stone / الحجر</label>
                <select
                  value={draft.stone ?? "all"}
                  onChange={(e) => setField("stone", e.target.value)}
                  className={inputCls}
                >
                  <option value="all">All Stones / الكل</option>
                  {filterOptions.stones.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
              </div>
            )}

            {supportedFilters.includes("operator") && (
              <div>
                <label className="text-[10px] text-neutral-400 block mb-1">Operator / المشغل</label>
                <select
                  value={draft.operator ?? "all"}
                  onChange={(e) => setField("operator", e.target.value)}
                  className={inputCls}
                >
                  <option value="all">All Operators / الكل</option>
                  {filterOptions.operators.map((op) => (
                    <option key={op} value={op}>
                      {op}
                    </option>
                  ))}
                </select>
              </div>
            )}

            {supportedFilters.includes("wire") && (
              <div>
                <label className="text-[10px] text-neutral-400 block mb-1">Wire / السلك</label>
                <select
                  value={draft.wire ?? "all"}
                  onChange={(e) => setField("wire", e.target.value)}
                  className={inputCls}
                >
                  <option value="all">All Wires / الكل</option>
                  {filterOptions.wires.map((w) => (
                    <option key={w.serial} value={w.serial}>
                      {w.serial} ({w.opsCount})
                    </option>
                  ))}
                </select>
              </div>
            )}

            {supportedFilters.includes("shift") && (
              <div>
                <label className="text-[10px] text-neutral-400 block mb-1">Shift / الوردية</label>
                <select
                  value={draft.shift ?? "all"}
                  onChange={(e) => setField("shift", e.target.value)}
                  className={inputCls}
                >
                  <option value="all">All Shifts / الكل</option>
                  {filterOptions.shifts.map((s) => (
                    <option key={s.code} value={s.code}>
                      {s.name} ({s.code})
                    </option>
                  ))}
                </select>
              </div>
            )}

            {supportedFilters.includes("customer") && (
              <div>
                <label className="text-[10px] text-neutral-400 block mb-1">Customer / العميل</label>
                <select
                  value={draft.customer ?? "all"}
                  onChange={(e) => setField("customer", e.target.value)}
                  className={inputCls}
                >
                  <option value="all">All Customers / الكل</option>
                  {filterOptions.customers.map((c) => (
                    <option key={c.id} value={String(c.id)}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>
            )}

            {supportedFilters.includes("status") && (
              <div>
                <label className="text-[10px] text-neutral-400 block mb-1">Status / الحالة</label>
                <select
                  value={draft.status ?? "all"}
                  onChange={(e) => setField("status", e.target.value)}
                  className={inputCls}
                >
                  <option value="all">All / الكل</option>
                  {getStatusOptions(templateId).map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>
            )}

            {supportedFilters.includes("category") && (
              <div>
                <label className="text-[10px] text-neutral-400 block mb-1">Category / الفئة</label>
                <select
                  value={draft.category ?? "all"}
                  onChange={(e) => setField("category", e.target.value)}
                  className={inputCls}
                >
                  <option value="all">All / الكل</option>
                  {categoryOptions.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>
            )}

            {supportedFilters.includes("thickness") && (
              <div>
                <label className="text-[10px] text-neutral-400 block mb-1">Thickness / السماكة</label>
                <select
                  value={draft.thickness ?? "all"}
                  onChange={(e) => setField("thickness", e.target.value)}
                  className={inputCls}
                >
                  <option value="all">All / الكل</option>
                  {filterOptions.thicknesses.map((t) => (
                    <option key={t} value={String(t)}>
                      {t} mm
                    </option>
                  ))}
                </select>
              </div>
            )}

            {supportedFilters.includes("stopType") && (
              <div>
                <label className="text-[10px] text-neutral-400 block mb-1">Stop Source / نوع التوقف</label>
                <select
                  value={draft.stopType ?? "all"}
                  onChange={(e) => setField("stopType", e.target.value)}
                  className={inputCls}
                >
                  <option value="all">Both (Gaps + In-Op) / الكل</option>
                  <option value="inter_op">Inter-Op Gaps Only / بين العمليات</option>
                  <option value="in_op">In-Op Stops Only / أثناء القص</option>
                </select>
              </div>
            )}

            {supportedFilters.includes("qcStatus") && (
              <div>
                <label className="text-[10px] text-neutral-400 block mb-1">QC Result / نتيجة الجودة</label>
                <select
                  value={draft.qcStatus ?? "all"}
                  onChange={(e) => setField("qcStatus", e.target.value)}
                  className={inputCls}
                >
                  <option value="all">All / الكل</option>
                  <option value="pass">Pass / ناجح</option>
                  <option value="fail">Fail / راسب</option>
                  <option value="rejected">With Rejected Slabs / به مرفوضات</option>
                </select>
              </div>
            )}

            {supportedFilters.includes("pmState") && (
              <div>
                <label className="text-[10px] text-neutral-400 block mb-1">PM Urgency / حالة الوقائية</label>
                <select
                  value={draft.pmState ?? "all"}
                  onChange={(e) => setField("pmState", e.target.value)}
                  className={inputCls}
                >
                  <option value="all">All / الكل</option>
                  <option value="overdue">Overdue / متأخر</option>
                  <option value="due_soon">Due Soon / مستحق قريباً</option>
                  <option value="ok">Healthy / سليم</option>
                </select>
              </div>
            )}

            {supportedFilters.includes("blockStatus") && (
              <div>
                <label className="text-[10px] text-neutral-400 block mb-1">Yard Status / حالة الكتلة</label>
                <select
                  value={draft.blockStatus ?? "all"}
                  onChange={(e) => setField("blockStatus", e.target.value)}
                  className={inputCls}
                >
                  <option value="all">All / الكل</option>
                  <option value="in_yard">In Yard / في الساحة</option>
                  <option value="on_saw">On Saw / على المنشار</option>
                  <option value="consumed">Consumed / مستهلكة</option>
                </select>
              </div>
            )}

            {supportedFilters.includes("lowStockOnly") && (
              <div className="flex items-end pb-1">
                <label className="inline-flex items-center gap-2 text-xs text-neutral-200 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={draft.lowStockOnly === "1"}
                    onChange={(e) => setField("lowStockOnly", e.target.checked ? "1" : "0")}
                    className="accent-emerald-400"
                  />
                  <span>Low Stock Only / المنخفض فقط</span>
                </label>
              </div>
            )}

            {supportedFilters.includes("q") && (
              <div>
                <label className="text-[10px] text-neutral-400 block mb-1">Keyword / بحث نصي</label>
                <input
                  type="text"
                  value={draft.q ?? ""}
                  onChange={(e) => setField("q", e.target.value)}
                  placeholder="OP #, block, note..."
                  className={inputCls}
                />
              </div>
            )}
          </div>

          <div className="flex items-center justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={resetFilters}
              className="px-3 py-1.5 rounded-md bg-neutral-800 hover:bg-neutral-700 text-neutral-300 text-xs font-semibold cursor-pointer"
            >
              Reset / إعادة تعيين
            </button>
            <button
              type="button"
              onClick={applyFilters}
              className="px-4 py-1.5 rounded-md bg-sky-500 hover:bg-sky-400 text-black text-xs font-bold cursor-pointer"
            >
              Apply Filters / تطبيق الفلاتر
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
