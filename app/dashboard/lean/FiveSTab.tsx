"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useLocale } from "@/app/components/LocaleProvider";
import type { FiveSAuditRow, FiveSSummary } from "@/lib/lean";
import { createFiveSAuditAction, deleteFiveSAuditAction } from "./actions";

const PILLARS = [
  {
    key: "sort" as const,
    field: "sortScore",
    en: "1. Sort (Seiri)",
    ar: "1. الفرز (إزالة غير الضروري)",
    hintEn: "No unused wires, scrap wedges, or broken tools around saw",
    hintAr: "خلو محيط المنشار من الأسلاك التالفة والخوابير والأدوات الزائدة",
  },
  {
    key: "setInOrder" as const,
    field: "setInOrderScore",
    en: "2. Set in Order (Seiton)",
    ar: "2. الترتيب (لكل أداة مكان)",
    hintEn: "Shadow boards, labeled wire spools, clear trolley paths",
    hintAr: "لوحات أدوات مرتبة وبكرات سلك معرّفة وممرات عربات خالية",
  },
  {
    key: "shine" as const,
    field: "shineScore",
    en: "3. Shine (Seiso)",
    ar: "3. التنظيف (النظافة والفحص)",
    hintEn: "Slurry drains clean, rollers washed, no oil/water leaks",
    hintAr: "مجاري الروبة نظيفة، الرولر مغسول، ولا توجد تسريبات زيت أو مياه",
  },
  {
    key: "standardize" as const,
    field: "standardizeScore",
    en: "4. Standardize (Seiketsu)",
    ar: "4. التنميط (توحيد المعايير)",
    hintEn: "Visual checklists, groove sheets & SOP posted at station",
    hintAr: "تعليمات النشر وقائمة الفحص وورقة الجروف معلّقة ومطبقة",
  },
  {
    key: "sustain" as const,
    field: "sustainScore",
    en: "5. Sustain (Shitsuke)",
    ar: "5. الاستدامة (الانضباط المستمر)",
    hintEn: "Consistent shift-to-shift handover & daily 5S discipline",
    hintAr: "التزام ثابت بين الورديات عند التسليم والاستلام يومياً",
  },
];

export default function FiveSTab({
  audits,
  summary,
  machines,
  canWrite,
  canDelete,
  onFeedback,
}: {
  audits: FiveSAuditRow[];
  summary: FiveSSummary;
  machines: Array<{ code: string; name: string; status: string }>;
  canWrite: boolean;
  canDelete: boolean;
  onFeedback: (ok: boolean, message: string) => void;
}) {
  const { l } = useLocale();
  const router = useRouter();
  const [isPending, startTransition] = useTransition();

  const defaultZones = [
    ...machines.map((m) => `${m.code} Saw Bay`),
    "Block Yard",
    "Wire & Roller Room",
    "Finished Slab Warehouse",
  ];

  const [zone, setZone] = useState(defaultZones[0] ?? "MWS-01 Saw Bay");
  const [scores, setScores] = useState<Record<string, number>>({
    sort: 4,
    setInOrder: 4,
    shine: 4,
    standardize: 4,
    sustain: 4,
  });
  const [notes, setNotes] = useState("");

  const liveTotal =
    scores.sort +
    scores.setInOrder +
    scores.shine +
    scores.standardize +
    scores.sustain;
  const livePct = Math.round((liveTotal / 25) * 100);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canWrite) return;
    const fd = new FormData();
    fd.set("zone", zone);
    fd.set("sortScore", String(scores.sort));
    fd.set("setInOrderScore", String(scores.setInOrder));
    fd.set("shineScore", String(scores.shine));
    fd.set("standardizeScore", String(scores.standardize));
    fd.set("sustainScore", String(scores.sustain));
    fd.set("notes", notes);

    startTransition(async () => {
      const res = await createFiveSAuditAction(null, fd);
      onFeedback(res.ok, res.message);
      if (res.ok) {
        setNotes("");
        router.refresh();
      }
    });
  };

  const handleDelete = (id: number) => {
    startTransition(async () => {
      const res = await deleteFiveSAuditAction(id);
      onFeedback(res.ok, res.message);
      if (res.ok) router.refresh();
    });
  };

  const weakestLabel = PILLARS.find((p) => p.key === summary.weakestPillar);

  return (
    <div className="space-y-5">
      {/* 5S Plant Scorecard */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div className="lg:col-span-4 rounded-xl bg-surface-container-low border border-outline-variant/70 p-4 flex flex-col justify-between">
          <div>
            <div className="text-xs text-on-surface-variant font-medium">
              {l("Plant 5S Readiness Score", "متوسط تقييم المصنع (5S)")}
            </div>
            <div className="flex items-baseline gap-2 mt-2" dir="ltr">
              <span className="font-mono text-4xl font-extrabold text-on-surface">
                {summary.avgTotalScore !== null ? summary.avgTotalScore : "—"}
              </span>
              <span className="font-mono text-sm text-on-surface-variant">/ 25</span>
              {summary.avgPct !== null && (
                <span
                  className={`ms-auto px-2 py-0.5 rounded-full text-xs font-mono font-bold ${
                    summary.avgPct >= 80
                      ? "bg-tertiary/15 text-tertiary"
                      : summary.avgPct >= 60
                        ? "bg-warning/15 text-warning"
                        : "bg-error/15 text-error"
                  }`}
                >
                  {summary.avgPct}%
                </span>
              )}
            </div>
          </div>
          <div className="pt-3 mt-3 border-t border-outline-variant/40 text-xs text-on-surface-variant">
            {weakestLabel ? (
              <span>
                {l("Focus area (weakest pillar):", "أضعف محور يحتاج تركيز:")}{" "}
                <strong className="text-warning">
                  {l(weakestLabel.en, weakestLabel.ar)}
                </strong>
              </span>
            ) : (
              l("Log your first weekly 5S audit to establish a baseline.", "سجّل أول تقييم أسبوعي لـ 5S لإنشاء خط الأساس.")
            )}
          </div>
        </div>

        {/* Per-pillar bars */}
        <div className="lg:col-span-8 rounded-xl bg-surface-container-low border border-outline-variant/70 p-4 space-y-2.5">
          <div className="text-xs font-semibold text-on-surface-variant uppercase tracking-wider">
            {l("5S Pillar Breakdown (Avg / 5.0)", "تفصيل محاور الـ 5S (المتوسط من 5)")}
          </div>
          {PILLARS.map((p) => {
            const val = summary.pillars[p.key];
            const pct = val !== null ? (val / 5) * 100 : 0;
            const isWeakest = summary.weakestPillar === p.key;
            return (
              <div key={p.key} className="space-y-1">
                <div className="flex items-center justify-between text-xs">
                  <span className={isWeakest ? "font-bold text-warning" : "text-on-surface"}>
                    {l(p.en, p.ar)}
                  </span>
                  <span className="font-mono font-semibold text-on-surface-variant" dir="ltr">
                    {val !== null ? `${val} / 5` : "—"}
                  </span>
                </div>
                <div className="h-2 rounded-full bg-surface-container-highest overflow-hidden">
                  <div
                    className={`h-full rounded-full ${
                      isWeakest ? "bg-warning" : "bg-tertiary"
                    }`}
                    style={{ width: `${pct}%` }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Interactive 5S Audit Form */}
      {canWrite && (
        <form
          onSubmit={handleSubmit}
          className="rounded-xl bg-surface-container-low border border-outline-variant/70 p-4 sm:p-5 space-y-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-semibold text-on-surface flex items-center gap-2">
                <span className="material-symbols-outlined text-[18px] text-tertiary">
                  cleaning_services
                </span>
                {l("Record 5S Shop-Floor Audit", "تسجيل تقييم 5S ميداني")}
              </h3>
              <p className="text-xs text-on-surface-variant">
                {l(
                  "Score each pillar from 1 (poor) to 5 (world-class).",
                  "قيّم كل محور من 1 (ضعيف) إلى 5 (ممتاز قياسي)."
                )}
              </p>
            </div>
            <div className="px-3 py-1.5 rounded-lg bg-surface-container border border-outline-variant/60 font-mono text-sm font-bold text-on-surface" dir="ltr">
              {liveTotal} / 25 ({livePct}%)
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label className="space-y-1 text-xs">
              <span className="text-on-surface-variant font-medium">
                {l("Plant Zone", "منطقة المصنع")}
              </span>
              <input
                type="text"
                list="five-s-zones"
                required
                value={zone}
                onChange={(e) => setZone(e.target.value)}
                className="w-full rounded-lg bg-surface-container border border-outline-variant/70 px-3 py-2 text-xs text-on-surface"
              />
              <datalist id="five-s-zones">
                {defaultZones.map((z) => (
                  <option key={z} value={z} />
                ))}
              </datalist>
            </label>
            <label className="space-y-1 text-xs">
              <span className="text-on-surface-variant font-medium">
                {l("Findings / Action Notes", "ملاحظات التفتيش")}
              </span>
              <input
                type="text"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder={l(
                  "e.g. Slurry tray needs cleaning near trolley rail",
                  "مثال: مجرى الروبة يحتاج تنظيف بجوار قضيب العربة"
                )}
                className="w-full rounded-lg bg-surface-container border border-outline-variant/70 px-3 py-2 text-xs text-on-surface"
              />
            </label>
          </div>

          <div className="space-y-2">
            {PILLARS.map((p) => (
              <div
                key={p.key}
                className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-surface-container/60 border border-outline-variant/50 px-3 py-2.5"
              >
                <div className="min-w-0 flex-1">
                  <div className="text-xs font-semibold text-on-surface">
                    {l(p.en, p.ar)}
                  </div>
                  <div className="text-[11px] text-on-surface-variant">
                    {l(p.hintEn, p.hintAr)}
                  </div>
                </div>
                <div className="flex items-center gap-1.5 shrink-0" dir="ltr">
                  {[1, 2, 3, 4, 5].map((n) => {
                    const selected = scores[p.key] === n;
                    return (
                      <button
                        key={n}
                        type="button"
                        onClick={() =>
                          setScores((prev) => ({ ...prev, [p.key]: n }))
                        }
                        className={`w-8 h-8 rounded-lg font-mono text-xs font-bold border transition cursor-pointer ${
                          selected
                            ? n >= 4
                              ? "bg-tertiary text-on-tertiary border-tertiary"
                              : n === 3
                                ? "bg-warning text-black border-warning"
                                : "bg-error text-white border-error"
                            : "bg-surface-container-highest text-on-surface-variant border-outline-variant/60 hover:text-on-surface"
                        }`}
                      >
                        {n}
                      </button>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={isPending}
              className="px-4 py-2 rounded-lg bg-primary text-on-primary text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              <span className="material-symbols-outlined text-[16px]">
                fact_check
              </span>
              {l("Submit 5S Audit", "حفظ تقييم 5S")}
            </button>
          </div>
        </form>
      )}

      {/* 5S Audit History */}
      <section className="rounded-xl bg-surface-container-low border border-outline-variant/70 overflow-hidden">
        <div className="px-4 py-3 border-b border-outline-variant/50 flex items-center justify-between">
          <h4 className="text-xs font-semibold uppercase tracking-wider text-on-surface-variant">
            {l("5S Audit History", "سجل تقييمات 5S")}
          </h4>
          <span className="font-mono text-xs text-on-surface-variant">
            {audits.length}
          </span>
        </div>
        {audits.length === 0 ? (
          <div className="p-6 text-center text-xs text-on-surface-variant">
            {l("No 5S audits recorded yet.", "لا توجد تقييمات 5S مسجلة بعد.")}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead className="bg-surface-container text-on-surface-variant">
                <tr>
                  <th className="text-start px-3 py-2 font-medium">{l("Date", "التاريخ")}</th>
                  <th className="text-start px-3 py-2 font-medium">{l("Zone", "المنطقة")}</th>
                  <th className="text-start px-3 py-2 font-medium">{l("Auditor", "المقيّم")}</th>
                  <th className="text-center px-2 py-2 font-mono">S1</th>
                  <th className="text-center px-2 py-2 font-mono">S2</th>
                  <th className="text-center px-2 py-2 font-mono">S3</th>
                  <th className="text-center px-2 py-2 font-mono">S4</th>
                  <th className="text-center px-2 py-2 font-mono">S5</th>
                  <th className="text-start px-3 py-2 font-medium">{l("Total", "الإجمالي")}</th>
                  <th className="text-start px-3 py-2 font-medium">{l("Notes", "ملاحظات")}</th>
                  {canDelete && <th className="px-3 py-2" />}
                </tr>
              </thead>
              <tbody className="divide-y divide-outline-variant/40">
                {audits.map((a) => {
                  const total =
                    a.total_score ??
                    a.sort_score +
                      a.set_in_order_score +
                      a.shine_score +
                      a.standardize_score +
                      a.sustain_score;
                  return (
                    <tr key={a.id} className="hover:bg-surface-container/40">
                      <td className="px-3 py-2 font-mono text-on-surface-variant" dir="ltr">
                        {a.created_at.slice(0, 10)}
                      </td>
                      <td className="px-3 py-2 font-semibold">{a.zone}</td>
                      <td className="px-3 py-2 text-on-surface-variant">{a.auditor_name || "—"}</td>
                      <td className="px-2 py-2 text-center font-mono">{a.sort_score}</td>
                      <td className="px-2 py-2 text-center font-mono">{a.set_in_order_score}</td>
                      <td className="px-2 py-2 text-center font-mono">{a.shine_score}</td>
                      <td className="px-2 py-2 text-center font-mono">{a.standardize_score}</td>
                      <td className="px-2 py-2 text-center font-mono">{a.sustain_score}</td>
                      <td className="px-3 py-2 font-mono font-bold" dir="ltr">
                        <span
                          className={
                            total >= 20
                              ? "text-tertiary"
                              : total >= 15
                                ? "text-warning"
                                : "text-error"
                          }
                        >
                          {total}/25
                        </span>
                      </td>
                      <td className="px-3 py-2 text-on-surface-variant max-w-[200px] truncate">
                        {a.notes || "—"}
                      </td>
                      {canDelete && (
                        <td className="px-3 py-2 text-end">
                          <button
                            type="button"
                            disabled={isPending}
                            onClick={() => handleDelete(a.id)}
                            aria-label={l("Delete audit", "حذف التقييم")}
                            className="text-on-surface-variant hover:text-error cursor-pointer"
                          >
                            <span className="material-symbols-outlined text-[16px]">
                              delete
                            </span>
                          </button>
                        </td>
                      )}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
