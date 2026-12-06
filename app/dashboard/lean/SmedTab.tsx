"use client";

import { useEffect, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useLocale } from "@/app/components/LocaleProvider";
import {
  SMED_DEFAULT_STEPS,
  type SmedLogRow,
  type SmedStepItem,
  type SmedSummary,
} from "@/lib/lean";
import { deleteSmedChangeoverAction, saveSmedChangeoverAction } from "./actions";

export default function SmedTab({
  logs,
  summary,
  machines,
  operators,
  canWrite,
  canDelete,
  onFeedback,
}: {
  logs: SmedLogRow[];
  summary: SmedSummary;
  machines: Array<{ code: string; name: string; status: string }>;
  operators: string[];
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
  const [operatorName, setOperatorName] = useState(operators[0] ?? "");
  const [targetMin, setTargetMin] = useState<number>(45);
  const [notes, setNotes] = useState("");
  const [steps, setSteps] = useState<SmedStepItem[]>(() =>
    SMED_DEFAULT_STEPS.map((s) => ({ ...s, durationMin: 0 }))
  );

  // Live per-step stopwatch state
  const [runningStepId, setRunningStepId] = useState<string | null>(null);
  const [stepStartedAtMs, setStepStartedAtMs] = useState<number | null>(null);
  const [nowMs, setNowMs] = useState(() => Date.now());

  useEffect(() => {
    if (!runningStepId) return;
    const t = setInterval(() => setNowMs(Date.now()), 500);
    return () => clearInterval(t);
  }, [runningStepId]);

  const liveExtraMin = (stepId: string): number => {
    if (runningStepId !== stepId || !stepStartedAtMs) return 0;
    return Math.max(0, (nowMs - stepStartedAtMs) / 60000);
  };

  const commitActiveTimer = (): SmedStepItem[] => {
    if (!runningStepId || !stepStartedAtMs) return steps;
    const elapsedMin = Math.max(0, (Date.now() - stepStartedAtMs) / 60000);
    const updated = steps.map((s) =>
      s.id === runningStepId
        ? { ...s, durationMin: Math.round((s.durationMin + elapsedMin) * 10) / 10 }
        : s
    );
    setSteps(updated);
    setRunningStepId(null);
    setStepStartedAtMs(null);
    return updated;
  };

  const toggleStepTimer = (stepId: string) => {
    if (runningStepId === stepId) {
      commitActiveTimer();
    } else {
      commitActiveTimer();
      const now = Date.now();
      setRunningStepId(stepId);
      setStepStartedAtMs(now);
      setNowMs(now);
    }
  };

  const toggleStepType = (stepId: string) => {
    setSteps((prev) =>
      prev.map((s) =>
        s.id === stepId
          ? { ...s, type: s.type === "internal" ? "external" : "internal" }
          : s
      )
    );
  };

  const updateStepMinutes = (stepId: string, val: number) => {
    setSteps((prev) =>
      prev.map((s) =>
        s.id === stepId
          ? { ...s, durationMin: Number.isFinite(val) ? Math.max(0, val) : 0 }
          : s
      )
    );
  };

  const loadTemplateEstimates = () => {
    commitActiveTimer();
    setSteps(SMED_DEFAULT_STEPS.map((s) => ({ ...s })));
  };

  const resetTimer = () => {
    setRunningStepId(null);
    setStepStartedAtMs(null);
    setSteps(SMED_DEFAULT_STEPS.map((s) => ({ ...s, durationMin: 0 })));
  };

  const internalMin = steps
    .filter((s) => s.type === "internal")
    .reduce((acc, s) => acc + s.durationMin + liveExtraMin(s.id), 0);
  const externalMin = steps
    .filter((s) => s.type === "external")
    .reduce((acc, s) => acc + s.durationMin + liveExtraMin(s.id), 0);
  const totalMin = internalMin + externalMin;
  const externalPct = totalMin > 0 ? Math.round((externalMin / totalMin) * 100) : 0;

  const handleSave = () => {
    if (!canWrite) return;
    const finalized = commitActiveTimer();
    const finalInt = finalized
      .filter((s) => s.type === "internal")
      .reduce((a, s) => a + s.durationMin, 0);
    const finalExt = finalized
      .filter((s) => s.type === "external")
      .reduce((a, s) => a + s.durationMin, 0);

    if (finalInt + finalExt <= 0) {
      onFeedback(
        false,
        l(
          "Record at least one step duration before saving.",
          "سجّل مدة خطوة واحدة على الأقل قبل الحفظ."
        )
      );
      return;
    }

    startTransition(async () => {
      const res = await saveSmedChangeoverAction({
        machineCode,
        operatorName: operatorName || undefined,
        targetMin,
        internalMin: finalInt,
        externalMin: finalExt,
        steps: finalized,
        notes: notes.trim() || undefined,
      });
      onFeedback(res.ok, res.message);
      if (res.ok) {
        resetTimer();
        setNotes("");
        router.refresh();
      }
    });
  };

  const handleDelete = (id: number) => {
    startTransition(async () => {
      const res = await deleteSmedChangeoverAction(id);
      onFeedback(res.ok, res.message);
      if (res.ok) router.refresh();
    });
  };

  return (
    <div className="space-y-5">
      {/* SMED KPI Row */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="rounded-xl bg-surface-container-low border border-outline-variant/70 p-4">
          <div className="text-[11px] text-on-surface-variant">
            {l("Avg Internal (Saw Stopped)", "متوسط التبديل الداخلي (توقف المنشار)")}
          </div>
          <div className="font-mono text-2xl font-bold text-on-surface mt-1" dir="ltr">
            {summary.avgInternalMin !== null ? `${summary.avgInternalMin} min` : "—"}
          </div>
        </div>
        <div className="rounded-xl bg-surface-container-low border border-outline-variant/70 p-4">
          <div className="text-[11px] text-on-surface-variant">
            {l("Avg External (Offline Prep)", "متوسط التجهيز الخارجي (أثناء العمل)")}
          </div>
          <div className="font-mono text-2xl font-bold text-tertiary mt-1" dir="ltr">
            {summary.avgExternalMin !== null ? `${summary.avgExternalMin} min` : "—"}
          </div>
        </div>
        <div className="rounded-xl bg-surface-container-low border border-outline-variant/70 p-4">
          <div className="text-[11px] text-on-surface-variant">
            {l("On-Target Changeovers", "التبديلات ضمن الهدف")}
          </div>
          <div className="font-mono text-2xl font-bold text-secondary mt-1" dir="ltr">
            {summary.underTargetPct !== null ? `${summary.underTargetPct}%` : "—"}
          </div>
        </div>
        <div className="rounded-xl bg-surface-container-low border border-outline-variant/70 p-4">
          <div className="text-[11px] text-on-surface-variant">
            {l("Externalized Work Share", "نسبة الأعمال المحوّلة لخارجية")}
          </div>
          <div className="font-mono text-2xl font-bold text-primary mt-1" dir="ltr">
            {summary.externalSharePct !== null ? `${summary.externalSharePct}%` : "—"}
          </div>
        </div>
      </div>

      {/* Live SMED Stopwatch */}
      {canWrite && (
        <section className="rounded-xl bg-surface-container-low border border-outline-variant/70 p-4 sm:p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-semibold text-on-surface flex items-center gap-2">
                <span className="material-symbols-outlined text-[18px] text-secondary">
                  timer
                </span>
                {l(
                  "SMED Changeover Stopwatch (Internal vs External)",
                  "مؤقت SMED لتقليل وقت التبديل (داخلي مقابل خارجي)"
                )}
              </h3>
              <p className="text-xs text-on-surface-variant">
                {l(
                  "Time each changeover step live or enter minutes. Click the Internal/External badge to convert steps offline.",
                  "احسب وقت كل خطوة تبديل مباشرة أو أدخل الدقائق يدوياً. اضغط على شارة داخلي/خارجي لتحويل الخطوات لتجهيز خارجي."
                )}
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={loadTemplateEstimates}
                className="px-2.5 py-1.5 rounded-lg bg-surface-container-high border border-outline-variant/60 text-[11px] font-medium text-on-surface hover:bg-surface-container-highest cursor-pointer"
              >
                {l("Load Benchmark Defaults", "تحميل القيم القياسية")}
              </button>
              <button
                type="button"
                onClick={resetTimer}
                className="px-2.5 py-1.5 rounded-lg bg-surface-container border border-outline-variant/60 text-[11px] font-medium text-on-surface-variant hover:text-on-surface cursor-pointer"
              >
                {l("Reset", "تصفير")}
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
            <label className="space-y-1 text-xs">
              <span className="text-on-surface-variant">{l("Machine", "المنشار")}</span>
              <select
                value={machineCode}
                onChange={(e) => setMachineCode(e.target.value)}
                className="w-full rounded-lg bg-surface-container border border-outline-variant/70 px-3 py-2 text-xs text-on-surface"
              >
                {machines.map((m) => (
                  <option key={m.code} value={m.code}>
                    {m.code}
                  </option>
                ))}
              </select>
            </label>
            <label className="space-y-1 text-xs">
              <span className="text-on-surface-variant">{l("Operator", "المشغل")}</span>
              <input
                type="text"
                list="smed-operators"
                value={operatorName}
                onChange={(e) => setOperatorName(e.target.value)}
                placeholder={l("Operator name", "اسم المشغل")}
                className="w-full rounded-lg bg-surface-container border border-outline-variant/70 px-3 py-2 text-xs text-on-surface"
              />
              <datalist id="smed-operators">
                {operators.map((op) => (
                  <option key={op} value={op} />
                ))}
              </datalist>
            </label>
            <label className="space-y-1 text-xs">
              <span className="text-on-surface-variant">
                {l("Target Internal (min)", "الهدف الداخلي (دقيقة)")}
              </span>
              <input
                type="number"
                min={5}
                max={300}
                value={targetMin}
                onChange={(e) => setTargetMin(Math.max(5, Number(e.target.value) || 45))}
                className="w-full rounded-lg bg-surface-container border border-outline-variant/70 px-3 py-2 text-xs font-mono text-on-surface"
              />
            </label>
            <label className="space-y-1 text-xs">
              <span className="text-on-surface-variant">{l("Notes", "ملاحظات")}</span>
              <input
                type="text"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder={l("Optional changeover note", "ملاحظة اختيارية")}
                className="w-full rounded-lg bg-surface-container border border-outline-variant/70 px-3 py-2 text-xs text-on-surface"
              />
            </label>
          </div>

          {/* Live Summary Bar */}
          <div className="rounded-xl bg-surface-container border border-outline-variant/60 p-3.5 space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="flex items-center gap-4 flex-wrap">
                <span>
                  {l("Internal (Stopped):", "داخلي (توقف):")}{" "}
                  <strong
                    className={`font-mono ${
                      internalMin > targetMin ? "text-error" : "text-warning"
                    }`}
                    dir="ltr"
                  >
                    {internalMin.toFixed(1)} min
                  </strong>
                </span>
                <span>
                  {l("External (Prep):", "خارجي (تجهيز):")}{" "}
                  <strong className="font-mono text-tertiary" dir="ltr">
                    {externalMin.toFixed(1)} min
                  </strong>
                </span>
                <span>
                  {l("Total:", "الإجمالي:")}{" "}
                  <strong className="font-mono text-on-surface" dir="ltr">
                    {totalMin.toFixed(1)} min
                  </strong>
                </span>
              </div>
              <span className="font-mono text-[11px] text-on-surface-variant">
                {l("External Share:", "نسبة الخارجي:")} {externalPct}% ·{" "}
                {l("Target ≤", "الهدف ≤")} {targetMin}m
              </span>
            </div>
            <div className="h-2.5 w-full rounded-full bg-surface-container-highest overflow-hidden flex">
              <div
                className="h-full bg-warning transition-all"
                style={{
                  width: `${totalMin > 0 ? (internalMin / totalMin) * 100 : 0}%`,
                }}
              />
              <div
                className="h-full bg-tertiary transition-all"
                style={{
                  width: `${totalMin > 0 ? (externalMin / totalMin) * 100 : 0}%`,
                }}
              />
            </div>
          </div>

          {/* Steps List */}
          <div className="space-y-2">
            {steps.map((step) => {
              const isRunning = runningStepId === step.id;
              const liveMin = step.durationMin + liveExtraMin(step.id);
              return (
                <div
                  key={step.id}
                  className={`flex flex-wrap items-center justify-between gap-2 rounded-lg border px-3 py-2.5 ${
                    isRunning
                      ? "bg-secondary/10 border-secondary/50"
                      : "bg-surface-container/60 border-outline-variant/50"
                  }`}
                >
                  <div className="flex items-center gap-2.5 min-w-0 flex-1">
                    <button
                      type="button"
                      onClick={() => toggleStepType(step.id)}
                      className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase shrink-0 cursor-pointer border ${
                        step.type === "internal"
                          ? "bg-warning/15 text-warning border-warning/40"
                          : "bg-tertiary/15 text-tertiary border-tertiary/40"
                      }`}
                      title={l(
                        "Click to toggle Internal / External",
                        "اضغط للتبديل بين داخلي وخارجي"
                      )}
                    >
                      {step.type === "internal"
                        ? l("INTERNAL", "داخلي")
                        : l("EXTERNAL", "خارجي")}
                    </button>
                    <span className="text-xs text-on-surface truncate">
                      {l(step.labelEn, step.labelAr)}
                    </span>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <input
                      type="number"
                      step="0.5"
                      min={0}
                      value={Number(liveMin.toFixed(1))}
                      disabled={isRunning}
                      onChange={(e) =>
                        updateStepMinutes(step.id, Number(e.target.value))
                      }
                      aria-label={l("Step duration in minutes", "مدة الخطوة بالدقائق")}
                      className="w-20 rounded-md bg-surface-container-highest border border-outline-variant/60 px-2 py-1 text-xs font-mono text-end text-on-surface"
                      dir="ltr"
                    />
                    <span className="text-[11px] text-on-surface-variant">min</span>
                    <button
                      type="button"
                      onClick={() => toggleStepTimer(step.id)}
                      className={`px-2.5 py-1 rounded-md text-xs font-bold inline-flex items-center gap-1 cursor-pointer ${
                        isRunning
                          ? "bg-error text-white"
                          : "bg-secondary/15 text-secondary hover:bg-secondary/25"
                      }`}
                    >
                      <span className="material-symbols-outlined text-[15px]">
                        {isRunning ? "stop" : "play_arrow"}
                      </span>
                      {isRunning ? l("Stop", "إيقاف") : l("Start", "ابدأ")}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>

          <div className="flex justify-end">
            <button
              type="button"
              disabled={isPending}
              onClick={handleSave}
              className="px-4 py-2 rounded-lg bg-primary text-on-primary hover:opacity-90 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              <span className="material-symbols-outlined text-[16px]">save</span>
              {l("Save SMED Changeover Log", "حفظ سجل تبديل SMED")}
            </button>
          </div>
        </section>
      )}

      {/* SMED History Table */}
      <section className="rounded-xl bg-surface-container-low border border-outline-variant/70 overflow-hidden">
        <div className="px-4 py-3 border-b border-outline-variant/50 flex items-center justify-between">
          <h4 className="text-xs font-semibold uppercase tracking-wider text-on-surface-variant">
            {l("SMED Changeover History", "سجل عمليات التبديل (SMED)")}
          </h4>
          <span className="font-mono text-xs text-on-surface-variant">
            {logs.length}
          </span>
        </div>
        {logs.length === 0 ? (
          <div className="p-6 text-center text-xs text-on-surface-variant">
            {l(
              "No SMED changeovers logged yet. Time your next block swap above.",
              "لا توجد سجلات تبديل بعد. ابدأ بقياس أول تبديل بلوك من الأعلى."
            )}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead className="bg-surface-container text-on-surface-variant">
                <tr>
                  <th className="text-start px-3 py-2 font-medium">{l("Date", "التاريخ")}</th>
                  <th className="text-start px-3 py-2 font-medium">{l("Machine", "الماكينة")}</th>
                  <th className="text-start px-3 py-2 font-medium">{l("Operator", "المشغل")}</th>
                  <th className="text-start px-3 py-2 font-medium">{l("Internal", "داخلي")}</th>
                  <th className="text-start px-3 py-2 font-medium">{l("External", "خارجي")}</th>
                  <th className="text-start px-3 py-2 font-medium">{l("Target", "الهدف")}</th>
                  <th className="text-start px-3 py-2 font-medium">{l("Status", "الحالة")}</th>
                  {canDelete && <th className="px-3 py-2" />}
                </tr>
              </thead>
              <tbody className="divide-y divide-outline-variant/40">
                {logs.map((log) => {
                  const ok = Number(log.internal_min) <= Number(log.target_min);
                  return (
                    <tr key={log.id} className="hover:bg-surface-container/40">
                      <td className="px-3 py-2 font-mono text-on-surface-variant" dir="ltr">
                        {log.created_at.slice(0, 16).replace("T", " ")}
                      </td>
                      <td className="px-3 py-2 font-mono font-semibold">{log.machine_code}</td>
                      <td className="px-3 py-2">{log.operator_name || "—"}</td>
                      <td className="px-3 py-2 font-mono font-bold text-warning" dir="ltr">
                        {log.internal_min}m
                      </td>
                      <td className="px-3 py-2 font-mono text-tertiary" dir="ltr">
                        {log.external_min}m
                      </td>
                      <td className="px-3 py-2 font-mono text-on-surface-variant" dir="ltr">
                        ≤ {log.target_min}m
                      </td>
                      <td className="px-3 py-2">
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                            ok
                              ? "bg-tertiary/15 text-tertiary"
                              : "bg-error/15 text-error"
                          }`}
                        >
                          {ok ? l("ON TARGET", "ضمن الهدف") : l("OVER TARGET", "تجاوز الهدف")}
                        </span>
                      </td>
                      {canDelete && (
                        <td className="px-3 py-2 text-end">
                          <button
                            type="button"
                            disabled={isPending}
                            onClick={() => handleDelete(log.id)}
                            aria-label={l("Delete SMED log", "حذف السجل")}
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
