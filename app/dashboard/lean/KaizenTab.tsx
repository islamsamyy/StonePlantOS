"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useLocale } from "@/app/components/LocaleProvider";
import {
  createKaizenAction,
  deleteKaizenAction,
  updateKaizenStatusAction,
} from "./actions";
import type { KaizenActionRow } from "./types";

const KAIZEN_CATEGORIES = [
  { id: "downtime", en: "Downtime / Stops", ar: "التوقفات والأعطال" },
  { id: "wire_wear", en: "Diamond Wire Wear", ar: "تآكل السلك الماسي" },
  { id: "changeover", en: "Changeover (SMED)", ar: "التبديل والتجهيز" },
  { id: "quality", en: "Slab Quality", ar: "جودة الألواح" },
  { id: "energy", en: "Energy Efficiency", ar: "كفاءة الطاقة" },
  { id: "safety", en: "Safety", ar: "السلامة والأمان" },
  { id: "5s", en: "5S Workplace", ar: "تنظيم 5S" },
] as const;

const FISHBONE_6M = [
  { id: "machine", en: "Machine", ar: "الماكينة" },
  { id: "method", en: "Method", ar: "طريقة العمل" },
  { id: "material", en: "Material (Stone/Wire)", ar: "الخامات (الرخام/السلك)" },
  { id: "man", en: "Man (Operator)", ar: "العنصر البشري" },
  { id: "measurement", en: "Measurement", ar: "القياس والمعايرة" },
  { id: "environment", en: "Environment (Water/Slurry)", ar: "بيئة العمل والمياه" },
] as const;

const PDCA_STAGES = [
  { id: "plan", en: "PLAN", ar: "خطّط", cls: "bg-sky-500/15 text-sky-400 border-sky-500/40" },
  { id: "do", en: "DO", ar: "نفّذ", cls: "bg-secondary/15 text-secondary border-secondary/40" },
  { id: "check", en: "CHECK", ar: "تحقّق", cls: "bg-warning/15 text-warning border-warning/40" },
  { id: "act", en: "ACT", ar: "عمّم", cls: "bg-primary/15 text-primary border-primary/40" },
  { id: "closed", en: "CLOSED", ar: "مغلق", cls: "bg-tertiary/15 text-tertiary border-tertiary/40" },
] as const;

export default function KaizenTab({
  items,
  operators,
  canWrite,
  canDelete,
  onFeedback,
}: {
  items: KaizenActionRow[];
  operators: string[];
  canWrite: boolean;
  canDelete: boolean;
  onFeedback: (ok: boolean, message: string) => void;
}) {
  const { l } = useLocale();
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [showForm, setShowForm] = useState(items.length === 0);
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [afterDrafts, setAfterDrafts] = useState<Record<number, string>>({});

  const filtered =
    statusFilter === "all"
      ? items
      : items.filter((k) => k.status === statusFilter);

  const openCount = items.filter((k) => k.status !== "closed").length;
  const closedCount = items.filter((k) => k.status === "closed").length;

  const handleCreate = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const form = e.currentTarget;
    const fd = new FormData(form);
    startTransition(async () => {
      const res = await createKaizenAction(null, fd);
      onFeedback(res.ok, res.message);
      if (res.ok) {
        form.reset();
        setShowForm(false);
        router.refresh();
      }
    });
  };

  const handleStageChange = (
    id: number,
    stage: "plan" | "do" | "check" | "act" | "closed"
  ) => {
    startTransition(async () => {
      const res = await updateKaizenStatusAction(id, stage, afterDrafts[id]);
      onFeedback(res.ok, res.message);
      if (res.ok) router.refresh();
    });
  };

  const handleDelete = (id: number) => {
    startTransition(async () => {
      const res = await deleteKaizenAction(id);
      onFeedback(res.ok, res.message);
      if (res.ok) router.refresh();
    });
  };

  return (
    <div className="space-y-5">
      {/* Header & PDCA Filter Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 bg-surface-container-low border border-outline-variant/70 rounded-xl p-4">
        <div className="flex items-center gap-3 flex-wrap">
          <div>
            <h3 className="text-sm font-semibold text-on-surface flex items-center gap-2">
              <span className="material-symbols-outlined text-[18px] text-primary">
                psychology
              </span>
              {l(
                "Kaizen, 5-Whys Root Cause & PDCA Tracker",
                "متتبع كايزن وتحليل الـ 5-Whys ودورة PDCA"
              )}
            </h3>
            <p className="text-xs text-on-surface-variant">
              {l(
                `${openCount} active improvement(s) · ${closedCount} standardized & closed`,
                `${openCount} تحسين نشط · ${closedCount} مكتمل ومُعمّم`
              )}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <div className="flex items-center gap-1 bg-surface-container rounded-lg p-1 border border-outline-variant/50">
            <button
              type="button"
              onClick={() => setStatusFilter("all")}
              className={`px-2 py-1 rounded text-[11px] font-semibold cursor-pointer ${
                statusFilter === "all"
                  ? "bg-primary text-on-primary"
                  : "text-on-surface-variant hover:text-on-surface"
              }`}
            >
              {l("All", "الكل")} ({items.length})
            </button>
            {PDCA_STAGES.map((st) => (
              <button
                key={st.id}
                type="button"
                onClick={() => setStatusFilter(st.id)}
                className={`px-2 py-1 rounded text-[11px] font-semibold cursor-pointer ${
                  statusFilter === st.id
                    ? "bg-primary text-on-primary"
                    : "text-on-surface-variant hover:text-on-surface"
                }`}
              >
                {l(st.en, st.ar)}
              </button>
            ))}
          </div>

          {canWrite && (
            <button
              type="button"
              onClick={() => setShowForm((v) => !v)}
              className="px-3 py-1.5 rounded-lg bg-primary text-on-primary text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <span className="material-symbols-outlined text-[16px]">
                {showForm ? "close" : "add"}
              </span>
              {showForm
                ? l("Close Form", "إغلاق النموذج")
                : l("New Kaizen / 5-Whys", "مبادرة كايزن جديدة")}
            </button>
          )}
        </div>
      </div>

      {/* Create Kaizen / 5-Whys Form */}
      {canWrite && showForm && (
        <form
          onSubmit={handleCreate}
          className="rounded-xl bg-surface-container-low border border-outline-variant/70 p-4 sm:p-5 space-y-4"
        >
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <label className="md:col-span-1 space-y-1 text-xs">
              <span className="text-on-surface-variant font-medium">
                {l("Problem / Improvement Title *", "عنوان المشكلة أو التحسين *")}
              </span>
              <input
                required
                name="title"
                type="text"
                placeholder={l(
                  "e.g. Frequent wire slip on hard granite cuts",
                  "مثال: انزلاق متكرر للسلك عند نشر الجرانيت الصلب"
                )}
                className="w-full rounded-lg bg-surface-container border border-outline-variant/70 px-3 py-2 text-xs text-on-surface"
              />
            </label>

            <label className="space-y-1 text-xs">
              <span className="text-on-surface-variant font-medium">
                {l("Category", "التصنيف")}
              </span>
              <select
                name="category"
                defaultValue="downtime"
                className="w-full rounded-lg bg-surface-container border border-outline-variant/70 px-3 py-2 text-xs text-on-surface"
              >
                {KAIZEN_CATEGORIES.map((c) => (
                  <option key={c.id} value={c.id}>
                    {l(c.en, c.ar)}
                  </option>
                ))}
              </select>
            </label>

            <label className="space-y-1 text-xs">
              <span className="text-on-surface-variant font-medium">
                {l("Fishbone 6M Cause", "تصنيف عظمة السمكة (6M)")}
              </span>
              <select
                name="fishboneCause"
                defaultValue="machine"
                className="w-full rounded-lg bg-surface-container border border-outline-variant/70 px-3 py-2 text-xs text-on-surface"
              >
                {FISHBONE_6M.map((m) => (
                  <option key={m.id} value={m.id}>
                    {l(m.en, m.ar)}
                  </option>
                ))}
              </select>
            </label>
          </div>

          {/* 5-Whys Ladder */}
          <div className="rounded-lg bg-surface-container/60 border border-outline-variant/50 p-3 space-y-2">
            <div className="text-xs font-semibold text-on-surface flex items-center gap-1.5">
              <span className="material-symbols-outlined text-[16px] text-secondary">
                account_tree
              </span>
              {l("5-Whys Root Cause Analysis", "تحليل الجذور (لماذا × 5)")}
            </div>
            <div className="grid grid-cols-1 md:grid-cols-5 gap-2">
              {[1, 2, 3, 4, 5].map((n) => (
                <input
                  key={n}
                  name={`why${n}`}
                  type="text"
                  placeholder={l(`Why #${n}?`, `لماذا #${n}؟`)}
                  className="rounded-lg bg-surface-container border border-outline-variant/70 px-2.5 py-2 text-xs text-on-surface"
                />
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <label className="space-y-1 text-xs">
              <span className="text-on-surface-variant font-medium">
                {l("Confirmed Root Cause", "السبب الجذري المؤكد")}
              </span>
              <input
                name="rootCause"
                type="text"
                placeholder={l(
                  "What fundamentally caused the waste?",
                  "ما السبب الجذري الفعلي للمشكلة؟"
                )}
                className="w-full rounded-lg bg-surface-container border border-outline-variant/70 px-3 py-2 text-xs text-on-surface"
              />
            </label>
            <label className="space-y-1 text-xs">
              <span className="text-on-surface-variant font-medium">
                {l("Countermeasure / Action", "الإجراء التصحيحي (Kaizen)")}
              </span>
              <input
                name="countermeasure"
                type="text"
                placeholder={l(
                  "Standardized fix to prevent recurrence",
                  "الإجراء القياسي لمنع تكرار المشكلة"
                )}
                className="w-full rounded-lg bg-surface-container border border-outline-variant/70 px-3 py-2 text-xs text-on-surface"
              />
            </label>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <label className="space-y-1 text-xs">
              <span className="text-on-surface-variant">{l("Owner", "المسؤول")}</span>
              <input
                name="ownerName"
                list="kaizen-owners"
                type="text"
                placeholder={l("Responsible engineer / lead", "اسم المسؤول")}
                className="w-full rounded-lg bg-surface-container border border-outline-variant/70 px-3 py-2 text-xs text-on-surface"
              />
              <datalist id="kaizen-owners">
                {operators.map((op) => (
                  <option key={op} value={op} />
                ))}
              </datalist>
            </label>
            <label className="space-y-1 text-xs">
              <span className="text-on-surface-variant">{l("Target Date", "تاريخ الاستحقاق")}</span>
              <input
                name="dueDate"
                type="date"
                className="w-full rounded-lg bg-surface-container border border-outline-variant/70 px-3 py-2 text-xs font-mono text-on-surface"
              />
            </label>
            <label className="space-y-1 text-xs">
              <span className="text-on-surface-variant">
                {l("Before KPI Baseline", "المؤشر قبل التحسين")}
              </span>
              <input
                name="beforeKpi"
                type="text"
                placeholder={l("e.g. 68 min changeover", "مثال: 68 دقيقة تبديل")}
                className="w-full rounded-lg bg-surface-container border border-outline-variant/70 px-3 py-2 text-xs text-on-surface"
              />
            </label>
          </div>

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={isPending}
              className="px-4 py-2 rounded-lg bg-primary text-on-primary text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              <span className="material-symbols-outlined text-[16px]">save</span>
              {l("Save Kaizen Initiative", "حفظ مبادرة كايزن")}
            </button>
          </div>
        </form>
      )}

      {/* Kaizen Cards */}
      {filtered.length === 0 ? (
        <div className="rounded-xl border border-outline-variant/60 bg-surface-container-low p-8 text-center text-xs text-on-surface-variant">
          {l(
            "No Kaizen items in this view. Capture your first 5-Whys problem above.",
            "لا توجد مبادرات كايزن هنا. أضف أول تحليل 5-Whys من الأعلى."
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {filtered.map((item) => {
            const cat = KAIZEN_CATEGORIES.find((c) => c.id === item.category);
            const fb = FISHBONE_6M.find((f) => f.id === item.fishbone_cause);
            const whys = [
              item.why_1,
              item.why_2,
              item.why_3,
              item.why_4,
              item.why_5,
            ].filter(Boolean);

            return (
              <article
                key={item.id}
                className="rounded-xl bg-surface-container-low border border-outline-variant/70 p-4 space-y-3"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-surface-container-highest text-on-surface-variant">
                        #{item.id}
                      </span>
                      <span className="text-[10px] font-semibold px-2 py-0.5 rounded bg-secondary/15 text-secondary">
                        {cat ? l(cat.en, cat.ar) : item.category}
                      </span>
                      <span className="text-[10px] font-semibold px-2 py-0.5 rounded bg-surface-container text-on-surface-variant border border-outline-variant/50">
                        6M: {fb ? l(fb.en, fb.ar) : item.fishbone_cause}
                      </span>
                    </div>
                    <h4 className="text-sm font-bold text-on-surface mt-1.5">
                      {item.title}
                    </h4>
                    <p className="text-[11px] text-on-surface-variant">
                      {l("Owner:", "المسؤول:")} {item.owner_name || "—"}
                      {item.due_date ? ` · ${l("Due:", "الموعد:")} ${item.due_date}` : ""}
                    </p>
                  </div>

                  {canDelete && (
                    <button
                      type="button"
                      disabled={isPending}
                      onClick={() => handleDelete(item.id)}
                      aria-label={l("Delete Kaizen", "حذف كايزن")}
                      className="text-on-surface-variant hover:text-error cursor-pointer"
                    >
                      <span className="material-symbols-outlined text-[17px]">
                        delete
                      </span>
                    </button>
                  )}
                </div>

                {whys.length > 0 && (
                  <ol className="space-y-1 bg-surface-container/60 rounded-lg p-2.5 border border-outline-variant/40 text-[11px] text-on-surface-variant">
                    {whys.map((w, idx) => (
                      <li key={idx} className="flex gap-1.5">
                        <span className="font-mono font-bold text-secondary shrink-0">
                          W{idx + 1}:
                        </span>
                        <span className="text-on-surface">{w}</span>
                      </li>
                    ))}
                  </ol>
                )}

                {(item.root_cause || item.countermeasure) && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                    {item.root_cause && (
                      <div className="rounded-lg bg-error/5 border border-error/25 p-2.5">
                        <div className="text-[10px] font-bold uppercase text-error">
                          {l("Root Cause", "السبب الجذري")}
                        </div>
                        <p className="text-on-surface mt-0.5">{item.root_cause}</p>
                      </div>
                    )}
                    {item.countermeasure && (
                      <div className="rounded-lg bg-tertiary/5 border border-tertiary/25 p-2.5">
                        <div className="text-[10px] font-bold uppercase text-tertiary">
                          {l("Countermeasure", "الإجراء التصحيحي")}
                        </div>
                        <p className="text-on-surface mt-0.5">{item.countermeasure}</p>
                      </div>
                    )}
                  </div>
                )}

                {/* Before / After KPI */}
                <div className="flex flex-wrap items-center gap-2 text-[11px]">
                  <span className="px-2 py-1 rounded bg-surface-container border border-outline-variant/50">
                    <strong className="text-on-surface-variant">
                      {l("Before:", "قبل:")}
                    </strong>{" "}
                    {item.before_kpi || "—"}
                  </span>
                  {canWrite ? (
                    <input
                      type="text"
                      defaultValue={item.after_kpi ?? ""}
                      onChange={(e) =>
                        setAfterDrafts((prev) => ({
                          ...prev,
                          [item.id]: e.target.value,
                        }))
                      }
                      placeholder={l("After KPI result...", "النتيجة بعد التحسين...")}
                      className="flex-1 min-w-[140px] rounded bg-surface-container border border-outline-variant/60 px-2.5 py-1 text-[11px] text-on-surface"
                    />
                  ) : (
                    item.after_kpi && (
                      <span className="px-2 py-1 rounded bg-tertiary/10 border border-tertiary/30 text-tertiary">
                        <strong>{l("After:", "بعد:")}</strong> {item.after_kpi}
                      </span>
                    )
                  )}
                </div>

                {/* PDCA Stage Switcher */}
                <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-outline-variant/40">
                  {PDCA_STAGES.map((st) => {
                    const active = item.status === st.id;
                    return (
                      <button
                        key={st.id}
                        type="button"
                        disabled={!canWrite || isPending}
                        onClick={() => handleStageChange(item.id, st.id)}
                        className={`px-2.5 py-1 rounded-full text-[10px] font-bold border transition cursor-pointer disabled:cursor-default ${
                          active
                            ? st.cls
                            : "bg-surface-container border-outline-variant/50 text-on-surface-variant hover:text-on-surface"
                        }`}
                      >
                        {l(st.en, st.ar)}
                      </button>
                    );
                  })}
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
