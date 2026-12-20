"use client";

import { useEffect, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useLocale } from "@/app/components/LocaleProvider";
import { createL } from "@/lib/i18n";
import type { ActionResult } from "@/lib/platform-config";
import {
  BETO_DX3623J_SPECS,
  canReopenGrooveSet,
  computeGrooveCapacity,
  computeGrooveCellState,
  isGrooveColumnLockedAtRow,
  parseQuickBlocks,
  type GrooveSheetSetInfo,
} from "@/lib/groove-sheet";
import {
  deleteDummyGrooveSheetAction,
  markGrooveWornAction,
  quickAddCutRowAction,
  reopenGrooveAction,
  seedDummyGrooveSheetAction,
  setOperationGrooveAction,
} from "./actions";
import {
  enqueueOfflineMutation,
  isBrowserOffline,
  isLikelyNetworkError,
} from "@/lib/offline-queue";

export interface SheetMachineOption {
  code: string;
  name: string;
}

export interface SheetDrumInfo {
  id: number;
  serial: string;
  name: string;
  initial_diameter_mm?: number | null;
  current_diameter_mm: number | null;
  min_diameter_mm: number | null;
  groove_sets_count: number;
  drawing_no?: string | null;
  slot_pitch_mm?: number | null;
  total_grooves?: number | null;
  set_pieces_count?: number | null;
}

export interface SheetOperationRow {
  operation_id: number;
  started_at: string;
  status: string;
  groove_set: number | null;
  slabs_label: string;
  stones_label: string;
  notes: string | null;
}

interface GrooveSheetClientProps {
  machines: SheetMachineOption[];
  selectedMachineCode: string;
  drum: SheetDrumInfo | null;
  grooveSets: GrooveSheetSetInfo[];
  operations: SheetOperationRow[];
  stoneOptions: string[];
  nextSuggestedOpId: number;
  userRole: string;
  canEdit: boolean;
  rowLimit: number;
  hasDemoData: boolean;
}

export default function GrooveSheetClient({
  machines,
  selectedMachineCode,
  drum,
  grooveSets: initialGrooveSets,
  operations: initialOperations,
  stoneOptions,
  nextSuggestedOpId,
  userRole,
  canEdit,
  rowLimit,
  hasDemoData,
}: GrooveSheetClientProps) {
  const router = useRouter();
  const { locale } = useLocale();
  const l = createL(locale);

  const [grooveSets, setGrooveSets] = useState<GrooveSheetSetInfo[]>(initialGrooveSets);
  const [operations, setOperations] = useState<SheetOperationRow[]>(initialOperations);
  const [activePopover, setActivePopover] = useState<{
    operationId: number;
    grooveSet: number;
  } | null>(null);
  const [quickGroove, setQuickGroove] = useState<number | null>(null);
  const [quickSlabsText, setQuickSlabsText] = useState("");
  const [targetThicknessMm, setTargetThicknessMm] = useState<18 | 20 | 30>(18);
  const [feedback, setFeedback] = useState<ActionResult | null>(null);
  const [isPending, startTransition] = useTransition();

  const capacity = computeGrooveCapacity({
    slotPitchMm: drum?.slot_pitch_mm ?? BETO_DX3623J_SPECS.slotPitchMm,
    totalGrooves: drum?.total_grooves ?? BETO_DX3623J_SPECS.totalGrooves,
    targetSlabThicknessMm: targetThicknessMm,
  });

  const quickSlabsTotal = parseQuickBlocks(quickSlabsText, "").reduce(
    (sum, b) => sum + (b.slabs ?? 0),
    0
  );
  const exceedsRollerCapacity =
    quickSlabsTotal > 0 && quickSlabsTotal > capacity.maxSlabs;

  const [isAdding, startAddTransition] = useTransition();

  function handleQuickAddSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const fd = new FormData(form);
    const opIdNum = Number(fd.get("operationId"));
    const grooveRaw = fd.get("grooveSet");
    const grooveNum =
      grooveRaw !== null && String(grooveRaw).trim() !== ""
        ? Number(grooveRaw)
        : null;
    const offlinePayload = {
      operationId: opIdNum,
      machineCode: String(fd.get("machineCode") ?? selectedMachineCode),
      grooveSet: grooveNum !== null && Number.isFinite(grooveNum) ? grooveNum : null,
      slabsInput: String(fd.get("slabsInput") ?? ""),
      stonesInput: String(fd.get("stonesInput") ?? ""),
      notes: String(fd.get("notes") ?? "") || undefined,
    };

    const queueCutOffline = async () => {
      await enqueueOfflineMutation({
        type: "groove_cut_row",
        summary: `Groove Cut #${offlinePayload.operationId} · ${offlinePayload.machineCode}${offlinePayload.grooveSet ? ` G#${offlinePayload.grooveSet}` : ""}`,
        payload: offlinePayload,
      });
      setQuickGroove(null);
      setQuickSlabsText("");
      form.reset();
      setFeedback({
        ok: true,
        message: l(
          `Cut #${offlinePayload.operationId} saved offline — will sync automatically when Wi-Fi returns.`,
          `تم حفظ القطع #${offlinePayload.operationId} أوفلاين — سيتم الرفع تلقائياً فور عودة الواي فاي.`
        ),
      });
    };

    startAddTransition(async () => {
      if (isBrowserOffline()) {
        await queueCutOffline();
        return;
      }
      try {
        const res = await quickAddCutRowAction(null, fd);
        setFeedback(res);
        if (res.ok) {
          setQuickGroove(null);
          setQuickSlabsText("");
          form.reset();
          router.refresh();
        }
      } catch (err) {
        if (isLikelyNetworkError(err)) {
          await queueCutOffline();
        } else {
          setFeedback({
            ok: false,
            message:
              err instanceof Error
                ? err.message
                : l("Failed to add cut row.", "فشل إضافة صف القطع."),
          });
        }
      }
    });
  }

  // Sync props when server revalidates or machine/limit changes
  useEffect(() => {
    queueMicrotask(() => setGrooveSets(initialGrooveSets));
  }, [initialGrooveSets]);

  useEffect(() => {
    queueMicrotask(() => setOperations(initialOperations));
  }, [initialOperations]);

  useEffect(() => {
    if (!feedback) return;
    const t = setTimeout(() => setFeedback(null), 4500);
    return () => clearTimeout(t);
  }, [feedback]);

  const activeGroovesCount = grooveSets.filter(
    (g) => g.status === "active" || g.status === "standby"
  ).length;
  const wornGroovesCount = grooveSets.filter(
    (g) => g.status === "worn" || g.status === "regrooving" || g.status === "retired"
  ).length;

  const handleMachineChange = (code: string) => {
    const params = new URLSearchParams();
    params.set("machine", code);
    if (rowLimit !== 40) params.set("limit", String(rowLimit));
    router.push(`/dashboard/groove-sheet?${params.toString()}`);
  };

  const handleLimitChange = (limit: number) => {
    const params = new URLSearchParams();
    params.set("machine", selectedMachineCode);
    params.set("limit", String(limit));
    router.push(`/dashboard/groove-sheet?${params.toString()}`);
  };

  const handleAssignGroove = (operationId: number, grooveSet: number | null) => {
    if (!canEdit) return;
    const prevOps = operations;
    setActivePopover(null);
    setOperations((curr) =>
      curr.map((op) =>
        op.operation_id === operationId ? { ...op, groove_set: grooveSet } : op
      )
    );

    startTransition(async () => {
      const res = await setOperationGrooveAction({
        operationId,
        machineCode: selectedMachineCode,
        grooveSet,
      });
      setFeedback(res);
      if (!res.ok) {
        setOperations(prevOps);
      }
    });
  };

  const handleMarkWorn = (grooveSetInfo: GrooveSheetSetInfo, operationId: number | null) => {
    if (!canEdit) return;
    const prevSets = grooveSets;
    setActivePopover(null);
    const nowIso = new Date().toISOString();
    setGrooveSets((curr) =>
      curr.map((g) =>
        g.id === grooveSetInfo.id
          ? {
              ...g,
              status: "worn",
              worn_at_operation_id: operationId ?? g.worn_at_operation_id,
              worn_at: nowIso,
            }
          : g
      )
    );

    startTransition(async () => {
      const res = await markGrooveWornAction({
        grooveSetId: grooveSetInfo.id,
        operationId,
      });
      setFeedback(res);
      if (!res.ok) {
        setGrooveSets(prevSets);
      }
    });
  };

  const handleReopenGroove = (grooveSetInfo: GrooveSheetSetInfo) => {
    if (!canEdit) return;
    const prevSets = grooveSets;
    setGrooveSets((curr) =>
      curr.map((g) =>
        g.id === grooveSetInfo.id
          ? {
              ...g,
              status: "active",
              worn_at_operation_id: null,
              worn_at: null,
              worn_by: null,
            }
          : g
      )
    );

    startTransition(async () => {
      const res = await reopenGrooveAction({ grooveSetId: grooveSetInfo.id });
      setFeedback(res);
      if (!res.ok) {
        setGrooveSets(prevSets);
      }
    });
  };

  const handleSeedDemo = () => {
    if (!canEdit) return;
    startTransition(async () => {
      const res = await seedDummyGrooveSheetAction(selectedMachineCode);
      setFeedback(res);
      if (res.ok) {
        router.refresh();
      }
    });
  };

  const handleDeleteDemo = () => {
    if (!canEdit) return;
    startTransition(async () => {
      const res = await deleteDummyGrooveSheetAction();
      setFeedback(res);
      if (res.ok) {
        router.refresh();
      }
    });
  };

  const todayLabel = new Date().toLocaleDateString(
    locale === "ar" ? "ar-EG" : "en-US",
    { year: "numeric", month: "short", day: "numeric" }
  );

  return (
    <div className="space-y-space-md">
      {/* Top Paper-Style Sheet Header Bar */}
      <div className="bg-surface-container rounded-xl border border-outline-variant/70 p-space-md space-y-3 print:border-black print:bg-white print:text-black">
        <div className="flex flex-wrap items-center justify-between gap-3">
          {/* Machine selector & Drum Specs */}
          <div className="flex flex-wrap items-center gap-3">
            <div className="flex items-center gap-2">
              <label
                htmlFor="sheet-machine-select"
                className="text-xs font-mono uppercase text-outline print:text-black"
              >
                {l("Machine", "الماكينة")}
              </label>
              <select
                id="sheet-machine-select"
                value={selectedMachineCode}
                onChange={(e) => handleMachineChange(e.target.value)}
                className="bg-surface-container-lowest border border-outline-variant rounded-lg px-3 py-1.5 text-sm font-mono font-bold text-on-surface print:border-none print:bg-transparent"
              >
                {machines.map((m) => (
                  <option key={m.code} value={m.code}>
                    {m.code} — {m.name}
                  </option>
                ))}
              </select>
            </div>

            {drum ? (
              <div className="flex flex-wrap items-center gap-2 font-mono text-xs">
                <span className="px-2.5 py-1 rounded-lg bg-surface-container-high border border-outline-variant/60 text-on-surface font-semibold">
                  {drum.serial}
                </span>
                <span
                  className="px-2.5 py-1 rounded-lg bg-primary/15 text-primary border border-primary/30 font-bold"
                  dir="ltr"
                >
                  {drum.initial_diameter_mm &&
                  drum.current_diameter_mm &&
                  drum.initial_diameter_mm !== drum.current_diameter_mm
                    ? `${drum.initial_diameter_mm}→${drum.current_diameter_mm} Ø`
                    : `${drum.current_diameter_mm ?? "—"} Ø`}
                </span>
                <span
                  className="px-2.5 py-1 rounded-lg bg-surface-container-high border border-outline-variant/60 text-on-surface-variant"
                  dir="ltr"
                  title={drum.drawing_no ?? BETO_DX3623J_SPECS.drawingNo}
                >
                  {drum.slot_pitch_mm ?? BETO_DX3623J_SPECS.slotPitchMm} mm ·{" "}
                  {drum.total_grooves ?? BETO_DX3623J_SPECS.totalGrooves}G
                </span>
                <button
                  type="button"
                  onClick={() =>
                    setTargetThicknessMm((prev) =>
                      prev === 18 ? 20 : prev === 20 ? 30 : 18
                    )
                  }
                  title={l(
                    "Click to cycle 18mm (6 sets) / 20mm (7 sets) / 30mm (10 sets)",
                    "اضغط للتبديل بين سعة طاولات 18 مم (6 جروف) و 20 مم (7 جروف) و 30 مم (10 جروف)"
                  )}
                  className="px-2.5 py-1 rounded-lg bg-secondary/15 text-secondary border border-secondary/30 font-semibold cursor-pointer print:hidden"
                  dir="ltr"
                >
                  {targetThicknessMm}mm → {capacity.grooveStep} {l("Sets", "جروف")} ·{" "}
                  {l("Max", "حد")} {capacity.maxSlabs}
                </button>
                <Link
                  href={`/dashboard/grooves/${encodeURIComponent(drum.serial)}#groove-map`}
                  className="px-2.5 py-1 rounded-lg bg-indigo-500/15 text-indigo-600 dark:text-indigo-300 border border-indigo-500/30 font-semibold hover:bg-indigo-500/25 transition print:hidden"
                >
                  {l("4-Drum Map (736G)", "خريطة الـ 4 بكرات (736)")}
                </Link>
                <span className="px-2.5 py-1 rounded-lg bg-emerald-500/15 text-emerald-400 border border-emerald-500/30 font-semibold">
                  {l(
                    `${activeGroovesCount} / ${grooveSets.length} Active`,
                    `${activeGroovesCount} / ${grooveSets.length} متاح`
                  )}
                </span>
                {wornGroovesCount > 0 && (
                  <span className="px-2.5 py-1 rounded-lg bg-blue-600/15 text-blue-400 border border-blue-500/40 font-semibold">
                    {l(
                      `${wornGroovesCount} Worn (Blue)`,
                      `${wornGroovesCount} مُستهلك (أزرق)`
                    )}
                  </span>
                )}
              </div>
            ) : (
              <span className="text-xs font-mono text-amber-400">
                {l(
                  "No roller drum mounted on this machine",
                  "لا توجد أسطوانة رولر مُركّبة على هذه الماكينة"
                )}
              </span>
            )}
          </div>

          {/* Right Controls: Row limit, Print, Link to Analytics */}
          <div className="flex flex-wrap items-center gap-2 print:hidden">
            <div className="flex items-center rounded-lg border border-outline-variant/60 overflow-hidden text-xs font-mono">
              {[40, 100, 250].map((lim) => (
                <button
                  key={lim}
                  type="button"
                  onClick={() => handleLimitChange(lim)}
                  className={`px-2.5 py-1.5 transition cursor-pointer ${
                    rowLimit === lim
                      ? "bg-primary text-on-primary font-bold"
                      : "bg-surface-container-lowest text-on-surface-variant hover:bg-surface-container-high"
                  }`}
                >
                  {lim === 250 ? l("All", "الكل") : lim}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={() => window.print()}
              className="px-3 py-1.5 rounded-lg bg-surface-container-high hover:bg-surface-container-highest text-on-surface text-xs font-semibold border border-outline-variant/60 flex items-center gap-1.5 cursor-pointer"
            >
              <span className="material-symbols-outlined text-[16px]">print</span>
              {l("Print Sheet", "طباعة الورقة")}
            </button>

            <Link
              href="/dashboard/grooves"
              className="px-3 py-1.5 rounded-lg bg-surface-container-high hover:bg-surface-container-highest text-on-surface text-xs font-semibold border border-outline-variant/60 flex items-center gap-1.5"
            >
              <span className="material-symbols-outlined text-[16px]">donut_large</span>
              {l("Drum Manager", "إدارة الرولر")}
            </Link>

            {canEdit &&
              (hasDemoData ? (
                <button
                  type="button"
                  disabled={isPending}
                  onClick={handleDeleteDemo}
                  className="px-3 py-1.5 rounded-lg bg-error/15 hover:bg-error/25 text-error text-xs font-semibold border border-error/40 flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  <span className="material-symbols-outlined text-[16px]">
                    delete_sweep
                  </span>
                  {l("Delete Demo Data", "حذف البيانات التجريبية")}
                </button>
              ) : process.env.NODE_ENV !== "production" ? (
                <button
                  type="button"
                  disabled={isPending}
                  onClick={handleSeedDemo}
                  className="px-3 py-1.5 rounded-lg bg-amber-500/15 hover:bg-amber-500/25 text-amber-400 text-xs font-semibold border border-amber-500/40 flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  <span className="material-symbols-outlined text-[16px]">
                    science
                  </span>
                  {l("Load Demo Data", "إضافة بيانات تجريبية")}
                </button>
              ) : null)}
          </div>
        </div>

        {/* Legend Strip */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-outline-variant/40 text-[11px] text-outline">
          <div className="flex flex-wrap items-center gap-4">
            <span className="flex items-center gap-1.5">
              <span className="inline-flex items-center justify-center w-5 h-5 rounded bg-emerald-500/15 text-emerald-400 font-bold text-xs">
                ✓
              </span>
              {l("Tap cell to mark groove used", "اضغط على الخلية لوضع صح (✓)")}
            </span>
            <span className="flex items-center gap-1.5">
              <span className="inline-flex items-center justify-center w-5 h-5 rounded bg-blue-600/20">
                <span className="w-1.5 h-4 rounded-full bg-blue-600" />
              </span>
              {l(
                "Blue vertical line = Groove worn / finished (locked)",
                "الخط الأزرق الممتد = الجروف مُستهلك / منتهٍ (مُغلق)"
              )}
            </span>
          </div>
          <div className="font-mono text-[11px]">{todayLabel}</div>
        </div>
      </div>

      {/* Live Feedback Banner */}
      {feedback && (
        <div
          className={`px-4 py-2.5 rounded-xl border text-xs font-mono flex items-center justify-between gap-3 print:hidden ${
            feedback.ok
              ? "bg-emerald-500/10 border-emerald-500/40 text-emerald-400"
              : "bg-error/10 border-error/40 text-error"
          }`}
        >
          <span>{feedback.message}</span>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            className="opacity-70 hover:opacity-100 cursor-pointer"
          >
            ✕
          </button>
        </div>
      )}

      {/* Main Paper-Style Matrix Table */}
      {!drum || grooveSets.length === 0 ? (
        <div className="bg-surface-container rounded-xl border border-outline-variant/60 p-8 text-center space-y-3">
          <span className="material-symbols-outlined text-4xl text-outline">
            donut_large
          </span>
          <p className="text-sm text-on-surface font-semibold">
            {l(
              "No mounted roller drum found for this machine.",
              "لا توجد أسطوانة رولر مُركّبة على هذه الماكينة حالياً."
            )}
          </p>
          <p className="text-xs text-outline">
            {l(
              "Mount a roller drum in Roller Drums & Groove Management to activate the Operator Groove Sheet.",
              "قم بتركيب أسطوانة رولر من صفحة إدارة الرولر والأخاديد لتفعيل ورقة سجل الجروف."
            )}
          </p>
          <Link
            href="/dashboard/grooves"
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-primary text-on-primary text-xs font-semibold"
          >
            {l("Go to Roller Drums", "الذهاب لإدارة الرولر")}
          </Link>
        </div>
      ) : (
        <div className="bg-surface-container rounded-xl border border-outline-variant/70 overflow-hidden print:border-black print:rounded-none">
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-sm">
              <thead>
                <tr className="bg-surface-container-high border-b-2 border-outline-variant/80 text-xs font-mono">
                  <th className="py-3 px-3 text-center border-e border-outline-variant/60 w-24 sticky start-0 bg-surface-container-high z-10">
                    <div className="font-bold text-on-surface">
                      {l("Cut #", "رقم القصة")}
                    </div>
                  </th>

                  {grooveSets.map((g) => {
                    const isWorn =
                      g.status === "worn" ||
                      g.status === "regrooving" ||
                      g.status === "retired";
                    const canReopen =
                      canEdit && isWorn && canReopenGrooveSet(userRole, g.worn_at);

                    return (
                      <th
                        key={g.id}
                        className={`py-2 px-1.5 text-center border-e border-outline-variant/50 min-w-[68px] align-top transition-colors ${
                          isWorn ? "bg-blue-600/15" : ""
                        }`}
                      >
                        <div className="flex flex-col items-center gap-1">
                          <span
                            className={`text-base font-bold leading-none ${
                              isWorn ? "text-blue-400" : "text-on-surface"
                            }`}
                          >
                            {g.groove_set}
                          </span>

                          <span
                            className="text-[10px] text-outline leading-none"
                            dir="ltr"
                          >
                            {g.current_uses}/{g.max_uses}
                          </span>

                          {isWorn ? (
                            <div className="flex flex-col items-center gap-1 mt-0.5">
                              <span className="px-1.5 py-0.5 rounded bg-blue-600 text-white text-[9px] font-bold uppercase tracking-wider">
                                {l("Worn", "مُستهلك")}
                              </span>
                              {canReopen && (
                                <button
                                  type="button"
                                  disabled={isPending}
                                  onClick={() => handleReopenGroove(g)}
                                  title={l(
                                    "Reopen this groove",
                                    "إعادة فتح هذا الجروف"
                                  )}
                                  className="text-[10px] text-blue-400 hover:text-blue-300 underline cursor-pointer print:hidden"
                                >
                                  {l("Undo", "فتح")}
                                </button>
                              )}
                            </div>
                          ) : (
                            canEdit && (
                              <button
                                type="button"
                                disabled={isPending}
                                onClick={() => {
                                  const latestOpId =
                                    operations.length > 0
                                      ? operations[operations.length - 1].operation_id
                                      : null;
                                  handleMarkWorn(g, latestOpId);
                                }}
                                title={l(
                                  "Mark this groove worn (blue line)",
                                  "تعليم هذا الجروف كمُستهلك (خط أزرق)"
                                )}
                                className="mt-0.5 px-1.5 py-0.5 rounded text-[9px] text-outline hover:text-blue-400 hover:bg-blue-600/15 border border-transparent hover:border-blue-500/40 transition cursor-pointer print:hidden"
                              >
                                {l("Mark Worn", "مُستهلك")}
                              </button>
                            )
                          )}
                        </div>
                      </th>
                    );
                  })}

                  <th className="py-3 px-3 text-center border-e border-outline-variant/60 min-w-[100px]">
                    <div className="font-bold text-on-surface">
                      {l("Slabs", "عدد الطاولات")}
                    </div>
                  </th>

                  <th className="py-3 px-3 text-start min-w-[160px]">
                    <div className="font-bold text-on-surface">
                      {l("Block Type", "نوع البلوك")}
                    </div>
                  </th>
                </tr>
              </thead>

              <tbody>
                {operations.length === 0 ? (
                  <tr>
                    <td
                      colSpan={grooveSets.length + 3}
                      className="py-10 text-center text-xs text-outline font-mono"
                    >
                      {l(
                        "No cuts logged for this machine yet. Add the first cut below.",
                        "لا توجد قصّات مسجلة لهذه الماكينة بعد. أضف أول قصة من الصف بالأسفل."
                      )}
                    </td>
                  </tr>
                ) : (
                  operations.map((op) => (
                    <tr
                      key={op.operation_id}
                      className="border-b border-outline-variant/40 hover:bg-surface-container-high/40 transition-colors"
                    >
                      {/* Cut # */}
                      <td className="py-2 px-3 text-center font-mono font-bold border-e border-outline-variant/60 sticky start-0 bg-surface-container z-10">
                        <Link
                          href={`/dashboard/operations/${op.operation_id}`}
                          className="inline-flex items-center gap-1.5 text-on-surface hover:text-secondary hover:underline"
                          dir="ltr"
                        >
                          {op.status === "running" && (
                            <span
                              className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse print:hidden"
                              title={l("Running", "يعمل الآن")}
                            />
                          )}
                          {op.operation_id}
                        </Link>
                      </td>

                      {/* Groove Cells 1..N */}
                      {grooveSets.map((g) => {
                        const cellState = computeGrooveCellState({
                          operationId: op.operation_id,
                          opGrooveSet: op.groove_set,
                          grooveSetInfo: g,
                        });
                        const isLocked = isGrooveColumnLockedAtRow(op.operation_id, g);
                        const isPopoverOpen =
                          activePopover?.operationId === op.operation_id &&
                          activePopover?.grooveSet === g.groove_set;

                        return (
                          <td
                            key={g.id}
                            className={`relative p-0 h-11 text-center border-e border-outline-variant/40 select-none ${
                              cellState === "worn_line" ||
                              cellState === "worn_start" ||
                              cellState === "checked_then_worn"
                                ? "bg-blue-600/12"
                                : ""
                            }`}
                          >
                            {/* Continuous Blue Vertical Marker Line (matches paper sheet!) */}
                            {cellState === "worn_line" && (
                              <div
                                className="absolute inset-0 flex justify-center pointer-events-none"
                                title={l(
                                  `Groove #${g.groove_set} worn — locked`,
                                  `جروف #${g.groove_set} مُستهلك — مُغلق`
                                )}
                              >
                                <div className="w-2 h-full bg-blue-600 print:bg-blue-700" />
                              </div>
                            )}

                            {(cellState === "worn_start" ||
                              cellState === "checked_then_worn") && (
                              <div
                                className="absolute inset-0 flex flex-col items-center pointer-events-none"
                                title={l(
                                  `Groove #${g.groove_set} marked worn from Cut #${op.operation_id}`,
                                  `جروف #${g.groove_set} مُستهلك بداية من قصة #${op.operation_id}`
                                )}
                              >
                                <div className="h-1/2 flex items-end justify-center">
                                  <span className="w-4 h-4 rounded-full bg-blue-600 ring-2 ring-blue-400/50 translate-y-2 z-10" />
                                </div>
                                <div className="w-2 h-1/2 bg-blue-600 print:bg-blue-700" />
                              </div>
                            )}

                            {/* Checkmark overlay when checked_then_worn */}
                            {cellState === "checked_then_worn" && (
                              <span className="absolute top-0.5 start-1.5 text-emerald-400 font-bold text-xs z-10 pointer-events-none">
                                ✓
                              </span>
                            )}

                            {/* Interactive Button for Active / Pre-Worn Cells */}
                            {!isLocked && (
                              <button
                                type="button"
                                disabled={!canEdit || isPending}
                                onClick={() => {
                                  if (!canEdit) return;
                                  if (cellState === "checked") {
                                    setActivePopover(
                                      isPopoverOpen
                                        ? null
                                        : {
                                            operationId: op.operation_id,
                                            grooveSet: g.groove_set,
                                          }
                                    );
                                  } else {
                                    handleAssignGroove(op.operation_id, g.groove_set);
                                  }
                                }}
                                aria-label={l(
                                  `Cut ${op.operation_id} Groove ${g.groove_set}`,
                                  `قصة ${op.operation_id} جروف ${g.groove_set}`
                                )}
                                className={`w-full h-full flex items-center justify-center transition-colors ${
                                  canEdit ? "cursor-pointer" : "cursor-default"
                                } ${
                                  cellState === "checked"
                                    ? "bg-emerald-500/12 text-emerald-400 font-bold text-xl"
                                    : "hover:bg-primary/10 text-transparent hover:text-outline/50 text-base"
                                }`}
                              >
                                ✓
                              </button>
                            )}

                            {/* Inline Popover when clicking an existing checkmark */}
                            {isPopoverOpen && canEdit && (
                              <div className="absolute top-full start-1/2 -translate-x-1/2 mt-1 z-30 w-44 rounded-xl bg-surface-container-highest border border-outline-variant shadow-xl p-1.5 flex flex-col gap-1 print:hidden">
                                <button
                                  type="button"
                                  onClick={() => handleMarkWorn(g, op.operation_id)}
                                  className="w-full text-start px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-blue-600/20 hover:bg-blue-600/30 text-blue-300 flex items-center gap-1.5 cursor-pointer"
                                >
                                  <span className="w-2.5 h-2.5 rounded-full bg-blue-500 shrink-0" />
                                  {l("Mark Worn Here (Blue)", "تعليم كمُستهلك من هنا (أزرق)")}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleAssignGroove(op.operation_id, null)}
                                  className="w-full text-start px-2.5 py-1.5 rounded-lg text-xs text-on-surface-variant hover:bg-surface-container flex items-center gap-1.5 cursor-pointer"
                                >
                                  <span className="material-symbols-outlined text-[14px]">
                                    close
                                  </span>
                                  {l("Clear Checkmark", "إلغاء الصح")}
                                </button>
                              </div>
                            )}
                          </td>
                        );
                      })}

                      {/* Slabs Count */}
                      <td
                        className="py-2 px-3 text-center font-mono font-semibold text-on-surface border-e border-outline-variant/60 whitespace-nowrap"
                        dir="ltr"
                      >
                        {op.slabs_label}
                      </td>

                      {/* Block / Stone Type */}
                      <td className="py-2 px-3 text-start text-on-surface font-medium truncate max-w-[240px]">
                        <span>{op.stones_label}</span>
                        {op.notes && (
                          <span className="ms-2 text-[11px] text-outline font-mono">
                            ({op.notes})
                          </span>
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          {/* Bottom Quick-Add Cut Row (Operators / Supervisors / Admins) */}
          {canEdit && (
            <form
              onSubmit={handleQuickAddSubmit}
              className="border-t-2 border-outline-variant/80 bg-surface-container-low p-space-md space-y-3 print:hidden"
            >
              <input type="hidden" name="machineCode" value={selectedMachineCode} />
              <input
                type="hidden"
                name="grooveSet"
                value={quickGroove !== null ? String(quickGroove) : ""}
              />

              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-xs font-mono font-bold uppercase text-secondary">
                  <span className="material-symbols-outlined text-[18px]">
                    add_circle
                  </span>
                  {l("Quick-Add New Cut Row", "إضافة قصة جديدة بسرعة")}
                </div>
                <span className="text-[11px] text-outline">
                  {l(
                    "For 2 blocks in one cut, separate with / (e.g. 88/24 and Daino / S.E)",
                    "لو فيه بلوكين في نفس القصة افصل بينهم بـ / (مثال: 88/24 و Daino / S.E)"
                  )}
                </span>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end">
                {/* Cut # */}
                <label className="md:col-span-2 space-y-1">
                  <span className="text-[10px] font-mono uppercase text-outline block">
                    {l("Cut # *", "رقم القصة *")}
                  </span>
                  <input
                    type="number"
                    name="operationId"
                    required
                    min={1}
                    defaultValue={nextSuggestedOpId}
                    key={nextSuggestedOpId}
                    className="w-full bg-surface-container-lowest border border-outline-variant rounded-lg px-3 py-2 text-sm font-mono font-bold text-on-surface"
                  />
                </label>

                {/* Active Groove Selector Pills */}
                <div className="md:col-span-4 space-y-1">
                  <span className="text-[10px] font-mono uppercase text-outline block">
                    {l("Select Groove (✓)", "اختيار الجروف (✓)")}
                  </span>
                  <div className="flex flex-wrap gap-1.5">
                    {grooveSets.map((g) => {
                      const isWorn =
                        g.status === "worn" ||
                        g.status === "regrooving" ||
                        g.status === "retired";
                      const isSelected = quickGroove === g.groove_set;
                      return (
                        <button
                          key={g.id}
                          type="button"
                          disabled={isWorn}
                          onClick={() =>
                            setQuickGroove(isSelected ? null : g.groove_set)
                          }
                          title={
                            isWorn
                              ? l("Worn (locked)", "مُستهلك (مُغلق)")
                              : l(`Groove #${g.groove_set}`, `جروف #${g.groove_set}`)
                          }
                          className={`w-9 h-9 rounded-lg font-mono text-sm font-bold border transition flex items-center justify-center ${
                            isWorn
                              ? "bg-blue-600/15 border-blue-500/40 text-blue-400/50 line-through cursor-not-allowed"
                              : isSelected
                              ? "bg-emerald-500 text-white border-emerald-400 shadow-sm cursor-pointer"
                              : "bg-surface-container-lowest border-outline-variant text-on-surface hover:border-primary cursor-pointer"
                          }`}
                        >
                          {g.groove_set}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Slabs */}
                <label className="md:col-span-2 space-y-1">
                  <span className="text-[10px] font-mono uppercase text-outline block">
                    {l("Slabs", "عدد الطاولات")}
                  </span>
                  <input
                    type="text"
                    name="slabsInput"
                    value={quickSlabsText}
                    onChange={(e) => setQuickSlabsText(e.target.value)}
                    placeholder="88 / 24"
                    dir="ltr"
                    className={`w-full bg-surface-container-lowest border rounded-lg px-3 py-2 text-sm font-mono text-on-surface ${
                      exceedsRollerCapacity
                        ? "border-amber-500 ring-1 ring-amber-500/40"
                        : "border-outline-variant"
                    }`}
                  />
                  {exceedsRollerCapacity && (
                    <span className="text-[10px] font-mono text-amber-400 block">
                      {l(
                        `⚠ ${quickSlabsTotal} > max ${capacity.maxSlabs} slabs`,
                        `⚠ ${quickSlabsTotal} يتجاوز سعة الرولر (${capacity.maxSlabs})`
                      )}
                    </span>
                  )}
                </label>

                {/* Block / Stone Type */}
                <label className="md:col-span-3 space-y-1">
                  <span className="text-[10px] font-mono uppercase text-outline block">
                    {l("Block Type", "نوع البلوك")}
                  </span>
                  <input
                    type="text"
                    name="stonesInput"
                    list="groove-sheet-stones-list"
                    placeholder={l("e.g. S.E / Daino", "مثال: S.E أو Daino")}
                    className="w-full bg-surface-container-lowest border border-outline-variant rounded-lg px-3 py-2 text-sm text-on-surface"
                  />
                  <datalist id="groove-sheet-stones-list">
                    {stoneOptions.map((s) => (
                      <option key={s} value={s} />
                    ))}
                  </datalist>
                </label>

                {/* Submit */}
                <div className="md:col-span-1">
                  <button
                    type="submit"
                    disabled={isAdding}
                    className="w-full py-2 px-3 rounded-lg bg-primary text-on-primary font-semibold text-sm hover:opacity-90 disabled:opacity-50 transition cursor-pointer"
                  >
                    {isAdding ? "..." : l("Add", "إضافة")}
                  </button>
                </div>
              </div>
            </form>
          )}
        </div>
      )}
    </div>
  );
}
