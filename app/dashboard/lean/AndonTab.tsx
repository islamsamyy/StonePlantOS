"use client";

import { useEffect, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useLocale } from "@/app/components/LocaleProvider";
import { ANDON_PRESETS, type AndonPreset } from "@/lib/lean";
import {
  acknowledgeAndonCallAction,
  createAndonCallAction,
  deleteAndonCallAction,
  resolveAndonCallAction,
} from "./actions";
import type { AndonCallRow } from "./types";

function parseUtcMs(ts: string): number {
  const normalized = ts.includes("T") ? ts : ts.replace(" ", "T");
  const withZ = normalized.endsWith("Z") || /[+-]\d\d:\d\d$/.test(normalized)
    ? normalized
    : `${normalized}Z`;
  const parsed = Date.parse(withZ);
  return Number.isFinite(parsed) ? parsed : Date.now();
}

export default function AndonTab({
  calls,
  machines,
  activeOperations,
  canWrite,
  canDelete,
  onFeedback,
}: {
  calls: AndonCallRow[];
  machines: Array<{ code: string; name: string; status: string }>;
  activeOperations: Array<{
    operation_id: number;
    machine_code: string;
    stone_names: string | null;
  }>;
  canWrite: boolean;
  canDelete: boolean;
  onFeedback: (ok: boolean, message: string) => void;
}) {
  const { l } = useLocale();
  const router = useRouter();
  const [isPending, startTransition] = useTransition();

  const [machineCode, setMachineCode] = useState(
    machines[0]?.code ?? "MWS-01"
  );
  const [operationId, setOperationId] = useState<string>(
    activeOperations[0]?.operation_id ? String(activeOperations[0].operation_id) : ""
  );
  const [notes, setNotes] = useState("");
  const [resolveNotes, setResolveNotes] = useState<Record<number, string>>({});
  const [nowMs, setNowMs] = useState(() => Date.now());

  const openCalls = calls.filter(
    (c) => c.status === "open" || c.status === "acknowledged"
  );
  const resolvedCalls = calls.filter((c) => c.status === "resolved");

  useEffect(() => {
    if (openCalls.length === 0) return;
    const t = setInterval(() => setNowMs(Date.now()), 15000);
    return () => clearInterval(t);
  }, [openCalls.length]);

  const handleRaise = (preset: AndonPreset) => {
    if (!canWrite) return;
    startTransition(async () => {
      const res = await createAndonCallAction({
        machineCode,
        operationId: operationId ? Number(operationId) : null,
        callType: preset.type,
        severity: preset.defaultSeverity,
        notes: notes.trim() || undefined,
      });
      onFeedback(res.ok, res.message);
      if (res.ok) {
        setNotes("");
        router.refresh();
      }
    });
  };

  const handleAck = (id: number) => {
    startTransition(async () => {
      const res = await acknowledgeAndonCallAction(id);
      onFeedback(res.ok, res.message);
      if (res.ok) router.refresh();
    });
  };

  const handleResolve = (id: number) => {
    startTransition(async () => {
      const res = await resolveAndonCallAction(id, resolveNotes[id]);
      onFeedback(res.ok, res.message);
      if (res.ok) {
        setResolveNotes((prev) => {
          const next = { ...prev };
          delete next[id];
          return next;
        });
        router.refresh();
      }
    });
  };

  const handleDelete = (id: number) => {
    startTransition(async () => {
      const res = await deleteAndonCallAction(id);
      onFeedback(res.ok, res.message);
      if (res.ok) router.refresh();
    });
  };

  const presetOf = (type: string) =>
    ANDON_PRESETS.find((p) => p.type === type);

  return (
    <div className="space-y-5">
      {/* Live Escalation Strip + Wallboard link */}
      <div className="flex flex-wrap items-center justify-between gap-3 bg-surface-container-low border border-outline-variant/70 rounded-xl p-4">
        <div className="flex items-center gap-3">
          <div
            className={`w-10 h-10 rounded-xl flex items-center justify-center ${
              openCalls.length > 0
                ? "bg-error/15 text-error animate-pulse"
                : "bg-tertiary/15 text-tertiary"
            }`}
          >
            <span className="material-symbols-outlined text-[22px]">
              {openCalls.length > 0 ? "campaign" : "verified"}
            </span>
          </div>
          <div>
            <h3 className="text-sm font-semibold text-on-surface">
              {l(
                "Shop-Floor Andon Escalation (Synced to TV Wallboard)",
                "نظام أندون التفاعلي لصالة الإنتاج (مربوط مباشرة بشاشة المصنع)"
              )}
            </h3>
            <p className="text-xs text-on-surface-variant">
              {openCalls.length > 0
                ? l(
                    `${openCalls.length} active call(s) currently broadcasting on Executive Wallboard.`,
                    `يوجد ${openCalls.length} استدعاء نشط معروض الآن على الشاشة التنفيذية.`
                  )
                : l(
                    "All saws running clear — zero open Andon calls.",
                    "جميع المناشير تعمل بأمان — لا توجد استدعاءات أندون مفتوحة."
                  )}
            </p>
          </div>
        </div>
        <Link
          href="/dashboard/wallboard"
          className="px-3 py-2 rounded-lg bg-surface-container-high hover:bg-surface-container-highest border border-outline-variant/60 text-xs font-semibold text-on-surface inline-flex items-center gap-1.5"
        >
          <span className="material-symbols-outlined text-[16px] text-secondary">
            tv
          </span>
          {l("Open TV Wallboard", "فتح الشاشة التنفيذية")}
        </Link>
      </div>

      {/* 1-Tap Andon Pull Cord Panel */}
      {canWrite && (
        <section className="bg-surface-container-low border border-outline-variant/70 rounded-xl p-4 sm:p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h4 className="text-sm font-semibold text-on-surface flex items-center gap-2">
                <span className="material-symbols-outlined text-[18px] text-error">
                  emergency_home
                </span>
                {l("Raise 1-Tap Andon Call", "إطلاق نداء أندون بضغطة واحدة")}
              </h4>
              <p className="text-xs text-on-surface-variant">
                {l(
                  "Select saw & optional active cut, then tap the issue button. Resolving a linked call auto-logs the classified stop.",
                  "اختر المنشار والعملية الجارية (اختياري) ثم اضغط زر المشكلة. عند إغلاق النداء المرتبط بعملية يتم تسجيل التوقف مصنفاً تلقائياً."
                )}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <label className="space-y-1 text-xs">
              <span className="text-on-surface-variant font-medium">
                {l("Saw / Machine", "المنشار / الماكينة")}
              </span>
              <select
                value={machineCode}
                onChange={(e) => setMachineCode(e.target.value)}
                className="w-full rounded-lg bg-surface-container border border-outline-variant/70 px-3 py-2 text-xs text-on-surface"
              >
                {machines.map((m) => (
                  <option key={m.code} value={m.code}>
                    {m.code} — {m.name}
                  </option>
                ))}
              </select>
            </label>

            <label className="space-y-1 text-xs">
              <span className="text-on-surface-variant font-medium">
                {l("Linked Active Operation (Optional)", "ربط بعملية جارية (اختياري)")}
              </span>
              <select
                value={operationId}
                onChange={(e) => setOperationId(e.target.value)}
                className="w-full rounded-lg bg-surface-container border border-outline-variant/70 px-3 py-2 text-xs text-on-surface"
              >
                <option value="">
                  {l("No linked operation", "بدون ربط بعملية")}
                </option>
                {activeOperations.map((op) => (
                  <option key={op.operation_id} value={String(op.operation_id)}>
                    OP #{op.operation_id} ({op.machine_code})
                    {op.stone_names ? ` · ${op.stone_names}` : ""}
                  </option>
                ))}
              </select>
            </label>

            <label className="space-y-1 text-xs">
              <span className="text-on-surface-variant font-medium">
                {l("Quick Note", "ملاحظة سريعة")}
              </span>
              <input
                type="text"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder={l(
                  "e.g. Wire #4 snapped at groove 18...",
                  "مثال: انقطاع السلك رقم 4 عند الجروف 18..."
                )}
                className="w-full rounded-lg bg-surface-container border border-outline-variant/70 px-3 py-2 text-xs text-on-surface"
              />
            </label>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
            {ANDON_PRESETS.map((preset) => (
              <button
                key={preset.type}
                type="button"
                disabled={isPending}
                onClick={() => handleRaise(preset)}
                className={`flex flex-col items-center justify-center gap-1.5 rounded-xl border px-3 py-4 text-center transition cursor-pointer disabled:opacity-50 ${preset.toneClass}`}
              >
                <span className="material-symbols-outlined text-[26px]">
                  {preset.icon}
                </span>
                <span className="text-xs font-bold leading-tight">
                  {l(preset.labelEn, preset.labelAr)}
                </span>
                <span className="text-[10px] font-mono uppercase opacity-80">
                  {preset.defaultSeverity}
                </span>
              </button>
            ))}
          </div>
        </section>
      )}

      {/* Active Open / Acknowledged Calls */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h4 className="text-sm font-semibold text-on-surface flex items-center gap-2">
            <span className="material-symbols-outlined text-[18px] text-warning">
              notifications_active
            </span>
            {l("Active Andon Queue", "نداءات أندون النشطة حالياً")}
            <span className="px-2 py-0.5 rounded-full text-[11px] font-mono bg-surface-container-high text-on-surface-variant">
              {openCalls.length}
            </span>
          </h4>
        </div>

        {openCalls.length === 0 ? (
          <div className="rounded-xl border border-outline-variant/60 bg-surface-container-low p-6 text-center text-xs text-on-surface-variant">
            {l(
              "No open Andon calls. Floor is operating smoothly.",
              "لا توجد نداءات أندون مفتوحة حالياً. التشغيل يسير بانتظام."
            )}
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
            {openCalls.map((call) => {
              const preset = presetOf(call.call_type);
              const elapsedMin = Math.max(
                0,
                Math.round((nowMs - parseUtcMs(call.created_at)) / 60000)
              );
              const isOpen = call.status === "open";
              return (
                <div
                  key={call.id}
                  className={`rounded-xl border p-4 space-y-3 ${
                    call.severity === "critical"
                      ? "bg-error/10 border-error/45"
                      : "bg-warning/10 border-warning/40"
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span
                        className={`material-symbols-outlined text-[24px] ${
                          call.severity === "critical"
                            ? "text-error"
                            : "text-warning"
                        }`}
                      >
                        {preset?.icon ?? "warning"}
                      </span>
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-mono text-xs font-bold px-2 py-0.5 rounded bg-surface-container-highest text-on-surface">
                            {call.machine_code}
                          </span>
                          <span className="text-sm font-bold text-on-surface">
                            {preset
                              ? l(preset.labelEn, preset.labelAr)
                              : call.call_type}
                          </span>
                          {call.operation_id && (
                            <span className="font-mono text-[11px] text-secondary">
                              OP #{call.operation_id}
                            </span>
                          )}
                        </div>
                        <p className="text-[11px] text-on-surface-variant mt-0.5">
                          {l("Raised by:", "بواسطة:")}{" "}
                          {call.raised_by || "—"}
                          {call.acknowledged_by && (
                            <>
                              {" · "}
                              {l("Ack by:", "استجاب:")} {call.acknowledged_by}
                            </>
                          )}
                        </p>
                      </div>
                    </div>

                    <div className="text-end shrink-0">
                      <span
                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${
                          isOpen
                            ? "bg-error text-white"
                            : "bg-warning text-black"
                        }`}
                      >
                        {isOpen
                          ? l("OPEN", "مفتوح")
                          : l("ACKNOWLEDGED", "جاري التعامل")}
                      </span>
                      <div
                        className="font-mono text-xs font-bold text-on-surface mt-1 tabular-nums"
                        dir="ltr"
                      >
                        {elapsedMin} min
                      </div>
                    </div>
                  </div>

                  {call.notes && (
                    <p className="text-xs text-on-surface bg-surface-container/60 rounded-lg px-3 py-2 border border-outline-variant/40">
                      {call.notes}
                    </p>
                  )}

                  {canWrite && (
                    <div className="flex flex-wrap items-center gap-2 pt-1">
                      {isOpen && (
                        <button
                          type="button"
                          disabled={isPending}
                          onClick={() => handleAck(call.id)}
                          className="px-3 py-1.5 rounded-lg bg-warning text-black hover:opacity-90 text-xs font-bold inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
                        >
                          <span className="material-symbols-outlined text-[15px]">
                            front_hand
                          </span>
                          {l("Acknowledge", "استلام النداء")}
                        </button>
                      )}
                      <input
                        type="text"
                        value={resolveNotes[call.id] ?? ""}
                        onChange={(e) =>
                          setResolveNotes((prev) => ({
                            ...prev,
                            [call.id]: e.target.value,
                          }))
                        }
                        placeholder={l(
                          "Resolution note (optional)",
                          "ملاحظة الحل (اختياري)"
                        )}
                        className="flex-1 min-w-[140px] rounded-lg bg-surface-container border border-outline-variant/70 px-2.5 py-1.5 text-xs text-on-surface"
                      />
                      <button
                        type="button"
                        disabled={isPending}
                        onClick={() => handleResolve(call.id)}
                        className="px-3 py-1.5 rounded-lg bg-tertiary text-on-tertiary hover:opacity-90 text-xs font-bold inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
                      >
                        <span className="material-symbols-outlined text-[15px]">
                          check_circle
                        </span>
                        {l("Resolve", "إنهاء وإغلاق")}
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Resolved Andon History */}
      <section className="bg-surface-container-low border border-outline-variant/70 rounded-xl overflow-hidden">
        <div className="px-4 py-3 border-b border-outline-variant/50 flex items-center justify-between">
          <h4 className="text-xs font-semibold uppercase tracking-wider text-on-surface-variant">
            {l("Recent Resolved Andon Calls", "سجل نداءات أندون المغلقة")}
          </h4>
          <span className="font-mono text-xs text-on-surface-variant">
            {resolvedCalls.length}
          </span>
        </div>
        {resolvedCalls.length === 0 ? (
          <div className="p-5 text-xs text-on-surface-variant text-center">
            {l("No resolved calls yet.", "لا يوجد سجل نداءات مغلقة بعد.")}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead className="bg-surface-container text-on-surface-variant">
                <tr>
                  <th className="text-start px-3 py-2 font-medium">
                    {l("Machine", "الماكينة")}
                  </th>
                  <th className="text-start px-3 py-2 font-medium">
                    {l("Type", "النوع")}
                  </th>
                  <th className="text-start px-3 py-2 font-medium">
                    {l("Response", "الاستجابة")}
                  </th>
                  <th className="text-start px-3 py-2 font-medium">
                    {l("Resolution", "مدة الحل")}
                  </th>
                  <th className="text-start px-3 py-2 font-medium">
                    {l("Notes", "ملاحظات")}
                  </th>
                  <th className="text-start px-3 py-2 font-medium">
                    {l("By", "بواسطة")}
                  </th>
                  {canDelete && <th className="px-3 py-2" />}
                </tr>
              </thead>
              <tbody className="divide-y divide-outline-variant/40">
                {resolvedCalls.slice(0, 20).map((c) => {
                  const p = presetOf(c.call_type);
                  return (
                    <tr key={c.id} className="hover:bg-surface-container/40">
                      <td className="px-3 py-2 font-mono font-semibold">
                        {c.machine_code}
                        {c.operation_id ? ` · #${c.operation_id}` : ""}
                      </td>
                      <td className="px-3 py-2">
                        {p ? l(p.labelEn, p.labelAr) : c.call_type}
                      </td>
                      <td className="px-3 py-2 font-mono" dir="ltr">
                        {c.response_min !== null ? `${c.response_min}m` : "—"}
                      </td>
                      <td className="px-3 py-2 font-mono font-semibold" dir="ltr">
                        {c.resolution_min !== null ? `${c.resolution_min}m` : "—"}
                      </td>
                      <td className="px-3 py-2 text-on-surface-variant max-w-[260px] truncate">
                        {c.notes || "—"}
                      </td>
                      <td className="px-3 py-2 text-on-surface-variant">
                        {c.resolved_by || c.raised_by || "—"}
                      </td>
                      {canDelete && (
                        <td className="px-3 py-2 text-end">
                          <button
                            type="button"
                            disabled={isPending}
                            onClick={() => handleDelete(c.id)}
                            aria-label={l("Delete call", "حذف النداء")}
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
