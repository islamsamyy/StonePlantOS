"use client";

import { useMemo, useState, useTransition } from "react";
import { useLocale } from "@/app/components/LocaleProvider";
import { createL } from "@/lib/i18n";
import { evaluateFourRollerMatch } from "@/lib/groove-sheet";
import {
  computeDrumWearHeatmap,
  DEFAULT_DRUM_UNIT_DEFS,
  DX3623J_80_SPEC,
  estimateSlabsFromBlockWidthCm,
  evaluateCutPlan,
  getGroovesForSet,
  parseGrooveRangeInput,
  type DrumUnitPosition,
  type DrumUnitSpec,
  type GrooveConditionStatus,
  type GrooveStateRecord,
  type SetWearMeta,
  type WearOperationInput,
} from "@/lib/roller-groove-map";
import { updateDrumUnitsAction, upsertGrooveStatesAction } from "./actions";

interface RollerGrooveMapPanelProps {
  assemblyDrumId: number;
  assemblySerial: string;
  totalGrooves: number;
  setsCount: number;
  slotPitchMm: number;
  drawingNo: string;
  coreDiameterMm: number;
  initialUnits: DrumUnitSpec[];
  unitsPersisted: boolean;
  initialGrooveStates: GrooveStateRecord[];
  operations: WearOperationInput[];
  setMetaByNumber: Record<number, SetWearMeta>;
  canInspect: boolean;
  canManage: boolean;
}

type MapViewMode = "wear" | "set" | "status";

const SET_COLORS: Record<number, string> = {
  1: "#3b82f6", // blue
  2: "#10b981", // emerald
  3: "#f59e0b", // amber
  4: "#8b5cf6", // violet
  5: "#ec4899", // pink
  6: "#06b6d4", // cyan
  7: "#64748b", // slate
};

const STATUS_BADGE: Record<
  GrooveConditionStatus,
  { en: string; ar: string; bg: string; dot: string }
> = {
  healthy: {
    en: "Healthy",
    ar: "سليم",
    bg: "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30",
    dot: "#10b981",
  },
  worn: {
    en: "Worn",
    ar: "متآكل",
    bg: "bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/30",
    dot: "#f59e0b",
  },
  chipped: {
    en: "Chipped",
    ar: "مكسور",
    bg: "bg-rose-500/15 text-rose-700 dark:text-rose-300 border-rose-500/30",
    dot: "#f43f5e",
  },
  blocked: {
    en: "Blocked",
    ar: "متوقف",
    bg: "bg-red-600/20 text-red-700 dark:text-red-300 border-red-600/40",
    dot: "#dc2626",
  },
  repaired: {
    en: "Repaired",
    ar: "تم إصلاحه",
    bg: "bg-sky-500/15 text-sky-700 dark:text-sky-300 border-sky-500/30",
    dot: "#0ea5e9",
  },
};

function wearColor(wearPct: number): string {
  if (wearPct <= 0) return "rgba(148, 163, 184, 0.22)";
  if (wearPct < 35) return "#10b981";
  if (wearPct < 70) return "#f59e0b";
  return "#ef4444";
}

const ZOOM_WINDOW = 48;
const MINIMAP_BINS = 92;

export function RollerGrooveMapPanel({
  assemblyDrumId,
  assemblySerial,
  totalGrooves,
  setsCount,
  slotPitchMm,
  drawingNo,
  coreDiameterMm,
  initialUnits,
  unitsPersisted,
  initialGrooveStates,
  operations,
  setMetaByNumber,
  canInspect,
  canManage,
}: RollerGrooveMapPanelProps) {
  const { locale } = useLocale();
  const l = createL(locale);

  const safeSetsCount = Math.max(1, Math.min(24, setsCount || 6));
  const safeTotalGrooves = Math.max(1, totalGrooves || 736);
  const safePitch = slotPitchMm > 0 ? slotPitchMm : DX3623J_80_SPEC.slotPitchMm;

  const [units, setUnits] = useState<DrumUnitSpec[]>(initialUnits);
  const [grooveStates, setGrooveStates] =
    useState<GrooveStateRecord[]>(initialGrooveStates);

  // Planner controls
  const [selectedSet, setSelectedSet] = useState<number>(1);
  const [inputMode, setInputMode] = useState<"slabs" | "width">("slabs");
  const [slabsInput, setSlabsInput] = useState<number>(80);
  const [blockWidthCm, setBlockWidthCm] = useState<number>(150);
  const [centerOffsetGrooves, setCenterOffsetGrooves] = useState<number>(0);

  // Map view & zoom window (default centered around groove #368)
  const [viewMode, setViewMode] = useState<MapViewMode>("wear");
  const [zoomStart, setZoomStart] = useState<number>(
    Math.max(1, Math.floor(safeTotalGrooves / 2) - Math.floor(ZOOM_WINDOW / 2))
  );

  // Selected groove editor state
  const [selectedPos, setSelectedPos] =
    useState<DrumUnitPosition>("right_upper");
  const [grooveRangeText, setGrooveRangeText] = useState<string>(
    String(Math.floor(safeTotalGrooves / 2))
  );
  const [editStatus, setEditStatus] =
    useState<GrooveConditionStatus>("chipped");
  const [editDepthMm, setEditDepthMm] = useState<string>("");
  const [editNotes, setEditNotes] = useState<string>("");

  // 4-drum OD editor toggle
  const [showUnitsEditor, setShowUnitsEditor] = useState<boolean>(false);
  const [unitDrafts, setUnitDrafts] = useState(() =>
    initialUnits.map((u) => ({
      position: u.position,
      current_diameter_mm:
        u.current_diameter_mm !== null ? String(u.current_diameter_mm) : "",
      set1_start_groove: String(u.set1_start_groove),
      unit_serial: u.unit_serial ?? "",
    }))
  );

  const [feedback, setFeedback] = useState<{
    ok: boolean;
    message: string;
  } | null>(null);
  const [isPending, startTransition] = useTransition();

  const effectiveSlabs =
    inputMode === "slabs"
      ? Math.max(1, slabsInput)
      : estimateSlabsFromBlockWidthCm(blockWidthCm, safePitch, safeSetsCount);

  const heatmap = useMemo(
    () =>
      computeDrumWearHeatmap({
        units,
        operations,
        grooveStates,
        setMetaByNumber,
        totalGrooves: safeTotalGrooves,
        setsCount: safeSetsCount,
        slotPitchMm: safePitch,
      }),
    [
      units,
      operations,
      grooveStates,
      setMetaByNumber,
      safeTotalGrooves,
      safeSetsCount,
      safePitch,
    ]
  );

  const cutPlan = useMemo(
    () =>
      evaluateCutPlan({
        units,
        setNumber: selectedSet,
        slabsCount: effectiveSlabs,
        centerOffsetGrooves,
        grooveStates,
        operations,
        setMetaByNumber,
        totalGrooves: safeTotalGrooves,
        setsCount: safeSetsCount,
        slotPitchMm: safePitch,
      }),
    [
      units,
      selectedSet,
      effectiveSlabs,
      centerOffsetGrooves,
      grooveStates,
      operations,
      setMetaByNumber,
      safeTotalGrooves,
      safeSetsCount,
      safePitch,
    ]
  );

  const fourRollerMatch = useMemo(
    () => evaluateFourRollerMatch(units.map((u) => u.current_diameter_mm)),
    [units]
  );

  // Active groove sets per position for quick highlight lookup
  const activeGrooveSetByPos = useMemo(() => {
    const map = {} as Record<DrumUnitPosition, Set<number>>;
    for (const s of cutPlan.unitSlices) {
      map[s.position] = new Set(s.slice.activeGrooves);
    }
    return map;
  }, [cutPlan]);

  const zoomEnd = Math.min(safeTotalGrooves, zoomStart + ZOOM_WINDOW - 1);
  const visibleGrooveNumbers = useMemo(() => {
    const arr: number[] = [];
    for (let g = zoomStart; g <= zoomEnd; g++) arr.push(g);
    return arr;
  }, [zoomStart, zoomEnd]);

  const selectedUnit = units.find((u) => u.position === selectedPos) ?? units[0];

  function jumpZoomTo(startGroove: number) {
    const clamped = Math.max(
      1,
      Math.min(safeTotalGrooves - ZOOM_WINDOW + 1, Math.floor(startGroove))
    );
    setZoomStart(clamped);
  }

  function handleGrooveCellClick(pos: DrumUnitPosition, grooveNo: number) {
    setSelectedPos(pos);
    setGrooveRangeText(String(grooveNo));
    const cell = heatmap.byUnit[pos]?.grooves[grooveNo - 1];
    if (cell) {
      setEditStatus(cell.manualStatus);
      setEditDepthMm(
        cell.measuredDepthMm !== null ? String(cell.measuredDepthMm) : ""
      );
      setEditNotes(cell.notes ?? "");
    }
  }

  function handleApplyGrooveStates() {
    if (!selectedUnit) return;
    if (!unitsPersisted || selectedUnit.id < 0) {
      setFeedback({
        ok: false,
        message: l(
          "Apply Supabase migration 026_roller_groove_full_control.sql to save individual groove states.",
          "قم بتطبيق ملف الترحيل 026_roller_groove_full_control.sql لحفظ حالات الجروفات الفردية."
        ),
      });
      return;
    }

    const grooveNos = parseGrooveRangeInput(grooveRangeText, safeTotalGrooves);
    if (grooveNos.length === 0) {
      setFeedback({
        ok: false,
        message: l(
          "Enter at least one valid groove number (e.g. 365 or 360-370).",
          "أدخل رقم جروف صحيح واحد على الأقل (مثال: 365 أو 360-370)."
        ),
      });
      return;
    }

    const parsedDepth =
      editDepthMm.trim() !== "" && Number.isFinite(Number(editDepthMm))
        ? Number(editDepthMm)
        : null;

    startTransition(async () => {
      const res = await upsertGrooveStatesAction({
        drumUnitId: selectedUnit.id,
        assemblySerial,
        grooveNos,
        status: editStatus,
        measuredDepthMm: parsedDepth,
        notes: editNotes.trim(),
      });
      setFeedback(res);

      if (res.ok) {
        const nowIso = new Date().toISOString();
        setGrooveStates((prev) => {
          const targetSet = new Set(grooveNos);
          const filtered = prev.filter(
            (r) =>
              !(r.drum_unit_id === selectedUnit.id && targetSet.has(r.groove_no))
          );
          if (
            editStatus === "healthy" &&
            parsedDepth === null &&
            editNotes.trim() === ""
          ) {
            return filtered;
          }
          const added: GrooveStateRecord[] = grooveNos.map((gNo) => ({
            drum_unit_id: selectedUnit.id,
            groove_no: gNo,
            status: editStatus,
            measured_depth_mm: parsedDepth,
            notes: editNotes.trim() || null,
            updated_by: "You",
            updated_at: nowIso,
          }));
          return [...filtered, ...added];
        });
      }
    });
  }

  function handleSaveUnitsSpecs() {
    if (!unitsPersisted) {
      setFeedback({
        ok: false,
        message: l(
          "Apply migration 026_roller_groove_full_control.sql first.",
          "قم بتطبيق ملف الترحيل 026 أولاً."
        ),
      });
      return;
    }

    const payload = unitDrafts.map((d) => ({
      position: d.position,
      current_diameter_mm:
        d.current_diameter_mm.trim() !== "" &&
        Number.isFinite(Number(d.current_diameter_mm))
          ? Number(d.current_diameter_mm)
          : null,
      set1_start_groove: Math.max(
        1,
        Math.min(24, Number.parseInt(d.set1_start_groove, 10) || 1)
      ),
      unit_serial: d.unit_serial.trim() || null,
    }));

    startTransition(async () => {
      const res = await updateDrumUnitsAction({
        assemblyDrumId,
        assemblySerial,
        units: payload,
      });
      setFeedback(res);
      if (res.ok) {
        setUnits((prev) =>
          prev.map((u) => {
            const updated = payload.find((p) => p.position === u.position);
            if (!updated) return u;
            return {
              ...u,
              current_diameter_mm:
                updated.current_diameter_mm ?? u.current_diameter_mm,
              set1_start_groove: updated.set1_start_groove,
              unit_serial: updated.unit_serial ?? u.unit_serial,
            };
          })
        );
      }
    });
  }

  const wireSpacingMm = Math.round(safeSetsCount * safePitch * 100) / 100;
  const binSize = Math.ceil(safeTotalGrooves / MINIMAP_BINS);

  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900/90 space-y-5">
      {/* Header & Blueprint Spec Bar */}
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-200 pb-4 dark:border-slate-800">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-lg font-bold text-slate-900 dark:text-white">
              {l(
                "4-Drum Full Groove Control & Centered-Block Map",
                "التحكم الكامل في جروفات الـ 4 بكرات وخريطة البلوك المركزي"
              )}
            </h2>
            <span className="rounded-full border border-indigo-500/30 bg-indigo-500/10 px-2.5 py-0.5 text-xs font-semibold text-indigo-700 dark:text-indigo-300">
              {drawingNo || DX3623J_80_SPEC.drawingNo}
            </span>
            {!unitsPersisted && (
              <span className="rounded-full border border-amber-500/40 bg-amber-500/10 px-2.5 py-0.5 text-xs font-medium text-amber-700 dark:text-amber-300">
                {l("Preview Mode (Run Migration 026 to persist)", "وضع معاينة (شغّل Migration 026 للحفظ)")}
              </span>
            )}
          </div>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            {l(
              `OD Ø330 mm · Core Ø${coreDiameterMm} mm · Length 2410 mm · Coating 2300 mm · ${safeTotalGrooves} Grooves @ ${safePitch} mm · ${safeSetsCount} Sets (${wireSpacingMm} mm spacing / ~18 mm slab)`,
              `قطر خارجي Ø330 مم · قلب Ø${coreDiameterMm} مم · طول 2410 مم · تغطية 2300 مم · ${safeTotalGrooves} جروف × ${safePitch} مم · ${safeSetsCount} مجموعات (مسافة ${wireSpacingMm} مم / طاولة ~18 مم)`
            )}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div
            className={`rounded-lg border px-3 py-1.5 text-xs font-semibold ${
              fourRollerMatch.withinSpec
                ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
                : "border-rose-500/40 bg-rose-500/10 text-rose-700 dark:text-rose-300"
            }`}
          >
            {l("4-Drum OD Spread:", "فرق أقطار الـ 4 بكرات:")}{" "}
            {fourRollerMatch.spreadMm !== null
              ? `${fourRollerMatch.spreadMm.toFixed(3)} mm`
              : "—"}{" "}
            ({fourRollerMatch.withinSpec ? "≤ ±0.02 mm OK" : "> ±0.02 mm!"})
          </div>
          {canManage && (
            <button
              type="button"
              onClick={() => setShowUnitsEditor((v) => !v)}
              className="rounded-lg border border-slate-300 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
            >
              {showUnitsEditor
                ? l("Hide 4-Drum Specs", "إخفاء أقطار البكرات")
                : l("Edit 4-Drum ODs & Offsets", "تعديل أقطار وبدايات الـ 4 بكرات")}
            </button>
          )}
        </div>
      </div>

      {/* Collapsible 4-Drum Unit Specs & OD Match Editor */}
      {showUnitsEditor && canManage && (
        <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 dark:border-slate-800 dark:bg-slate-950/60 space-y-3">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {unitDrafts.map((draft, idx) => {
              const def = DEFAULT_DRUM_UNIT_DEFS[draft.position];
              return (
                <div
                  key={draft.position}
                  className="rounded-lg border border-slate-200 bg-white p-3 dark:border-slate-800 dark:bg-slate-900 space-y-2"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-slate-900 dark:text-white">
                      {l(def.labelEn, def.labelAr)}
                    </span>
                    <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-mono font-bold text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                      {def.shortCode}
                    </span>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <label className="text-[11px] text-slate-500 dark:text-slate-400">
                      {l("OD (mm)", "القطر (مم)")}
                      <input
                        type="number"
                        step="0.005"
                        value={draft.current_diameter_mm}
                        onChange={(e) => {
                          const val = e.target.value;
                          setUnitDrafts((prev) =>
                            prev.map((item, i) =>
                              i === idx
                                ? { ...item, current_diameter_mm: val }
                                : item
                            )
                          );
                        }}
                        className="mt-1 w-full rounded border border-slate-300 bg-white px-2 py-1 text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                      />
                    </label>
                    <label className="text-[11px] text-slate-500 dark:text-slate-400">
                      {l("Set 1 Start", "بداية Set 1")}
                      <input
                        type="number"
                        min={1}
                        max={safeSetsCount}
                        value={draft.set1_start_groove}
                        onChange={(e) => {
                          const val = e.target.value;
                          setUnitDrafts((prev) =>
                            prev.map((item, i) =>
                              i === idx
                                ? { ...item, set1_start_groove: val }
                                : item
                            )
                          );
                        }}
                        className="mt-1 w-full rounded border border-slate-300 bg-white px-2 py-1 text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                      />
                    </label>
                  </div>
                </div>
              );
            })}
          </div>
          <div className="flex justify-end">
            <button
              type="button"
              disabled={isPending}
              onClick={handleSaveUnitsSpecs}
              className="rounded-lg bg-indigo-600 px-4 py-1.5 text-xs font-semibold text-white hover:bg-indigo-500 disabled:opacity-50"
            >
              {isPending
                ? l("Saving...", "جاري الحفظ...")
                : l("Save 4-Drum Specs", "حفظ مواصفات الـ 4 بكرات")}
            </button>
          </div>
        </div>
      )}

      {/* Centered-Block Cut Planner */}
      <div className="rounded-xl border border-slate-200 bg-slate-50/80 p-4 dark:border-slate-800 dark:bg-slate-950/50 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-xs font-bold text-slate-700 dark:text-slate-300 me-1">
              {l("Select Set:", "اختر Set:")}
            </span>
            {Array.from({ length: safeSetsCount }, (_, i) => i + 1).map((s) => {
              const rank = cutPlan.setRankings.find((r) => r.setNumber === s);
              const hasConflicts = (rank?.conflictCount ?? 0) > 0;
              const isSelected = selectedSet === s;
              return (
                <button
                  key={s}
                  type="button"
                  onClick={() => setSelectedSet(s)}
                  className={`relative rounded-lg border px-3 py-1.5 text-xs font-bold transition ${
                    isSelected
                      ? "border-indigo-600 bg-indigo-600 text-white shadow-sm"
                      : "border-slate-300 bg-white text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                  }`}
                >
                  Set {s}
                  {hasConflicts && (
                    <span className="ms-1.5 inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-rose-500 px-1 text-[10px] font-bold text-white">
                      {rank?.conflictCount}
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          {/* Slabs / Width & Center Shift Controls */}
          <div className="flex flex-wrap items-center gap-3">
            <div className="flex items-center rounded-lg border border-slate-300 bg-white p-0.5 text-xs dark:border-slate-700 dark:bg-slate-900">
              <button
                type="button"
                onClick={() => setInputMode("slabs")}
                className={`rounded-md px-2 py-1 font-semibold ${
                  inputMode === "slabs"
                    ? "bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900"
                    : "text-slate-600 dark:text-slate-400"
                }`}
              >
                {l("Slabs", "عدد الطاولات")}
              </button>
              <button
                type="button"
                onClick={() => setInputMode("width")}
                className={`rounded-md px-2 py-1 font-semibold ${
                  inputMode === "width"
                    ? "bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900"
                    : "text-slate-600 dark:text-slate-400"
                }`}
              >
                {l("Block Width (cm)", "عرض البلوك (سم)")}
              </button>
            </div>

            {inputMode === "slabs" ? (
              <label className="flex items-center gap-1.5 text-xs font-medium text-slate-600 dark:text-slate-300">
                <input
                  type="number"
                  min={1}
                  max={123}
                  value={slabsInput}
                  onChange={(e) =>
                    setSlabsInput(Math.max(1, Number(e.target.value) || 1))
                  }
                  className="w-16 rounded-lg border border-slate-300 bg-white px-2 py-1 text-center text-xs font-bold text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                />
                <span>{l("slabs", "طاولة")}</span>
              </label>
            ) : (
              <label className="flex items-center gap-1.5 text-xs font-medium text-slate-600 dark:text-slate-300">
                <input
                  type="number"
                  min={10}
                  max={228}
                  value={blockWidthCm}
                  onChange={(e) =>
                    setBlockWidthCm(Math.max(10, Number(e.target.value) || 10))
                  }
                  className="w-16 rounded-lg border border-slate-300 bg-white px-2 py-1 text-center text-xs font-bold text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                />
                <span>
                  {l(`cm (~${effectiveSlabs} slabs)`, `سم (~${effectiveSlabs} طاولة)`)}
                </span>
              </label>
            )}

            <label className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300">
              <span>{l("Shift:", "إزاحة:")}</span>
              <input
                type="range"
                min={-20}
                max={20}
                value={centerOffsetGrooves}
                onChange={(e) => setCenterOffsetGrooves(Number(e.target.value))}
                className="w-24 accent-indigo-600"
              />
              <span className="w-12 font-mono text-[11px] font-bold">
                {centerOffsetGrooves === 0
                  ? l("Center", "المنتصف")
                  : `${centerOffsetGrooves > 0 ? "+" : ""}${centerOffsetGrooves}`}
              </span>
              {centerOffsetGrooves !== 0 && (
                <button
                  type="button"
                  onClick={() => setCenterOffsetGrooves(0)}
                  className="text-[11px] font-semibold text-indigo-600 hover:underline dark:text-indigo-400"
                >
                  {l("Reset", "تصفير")}
                </button>
              )}
            </label>
          </div>
        </div>

        {/* Conflict & Recommendation Banner */}
        {cutPlan.isClear ? (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-xs text-emerald-800 dark:text-emerald-200">
            <span className="font-semibold">
              {l(
                `Set ${selectedSet} is CLEAR for ${effectiveSlabs} centered slabs across all 4 drums (0 damaged grooves in cutting zone).`,
                `المجموعة Set ${selectedSet} سليمة تمامًا لـ ${effectiveSlabs} طاولة في المنتصف على الـ 4 بكرات (0 جروفات تالفة في منطقة البلوك).`
              )}
            </span>
            <span className="font-mono text-[11px]">
              {l("Span:", "عرض القطع:")}{" "}
              {cutPlan.unitSlices[0]?.slice.spanMm.toFixed(1) ?? "0"} mm
            </span>
          </div>
        ) : (
          <div className="rounded-lg border border-rose-500/40 bg-rose-500/10 px-3 py-2.5 text-xs text-rose-800 dark:text-rose-200 space-y-1.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-bold">
                {l(
                  `WARNING: ${cutPlan.conflicts.length} damaged groove(s) inside centered block zone on Set ${selectedSet}!`,
                  `تحذير: يوجد ${cutPlan.conflicts.length} جروف تالف داخل منطقة البلوك في المنتصف على Set ${selectedSet}!`
                )}
              </span>
              {cutPlan.recommendedSet !== selectedSet && (
                <button
                  type="button"
                  onClick={() => setSelectedSet(cutPlan.recommendedSet)}
                  className="rounded-md bg-rose-600 px-2.5 py-1 text-[11px] font-bold text-white hover:bg-rose-500"
                >
                  {l(
                    `Switch to Cleanest: Set ${cutPlan.recommendedSet}`,
                    `التبديل للأنظف: Set ${cutPlan.recommendedSet}`
                  )}
                </button>
              )}
            </div>
            <div className="flex flex-wrap gap-1.5">
              {cutPlan.conflicts.slice(0, 8).map((c) => (
                <button
                  key={`${c.position}-${c.grooveNo}`}
                  type="button"
                  onClick={() => {
                    jumpZoomTo(c.grooveNo - Math.floor(ZOOM_WINDOW / 2));
                    handleGrooveCellClick(c.position, c.grooveNo);
                  }}
                  className="rounded border border-rose-500/40 bg-white/80 px-2 py-0.5 font-mono text-[11px] font-semibold text-rose-800 hover:bg-white dark:bg-slate-900 dark:text-rose-200"
                >
                  {DEFAULT_DRUM_UNIT_DEFS[c.position].shortCode} G#{c.grooveNo} (
                  {c.status}) @ {c.fromCoatingEdgeMm} mm
                </button>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* 4-Drum Ruler Minimap (Always LTR to match physical drum) */}
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 text-xs">
            <span className="font-bold text-slate-700 dark:text-slate-300">
              {l("Map View:", "وضع العرض:")}
            </span>
            {(
              [
                ["wear", "Wear Heatmap", "خريطة التآكل"],
                ["set", "By Set (1–6)", "حسب الـ Set"],
                ["status", "Defects Only", "الأعطال فقط"],
              ] as const
            ).map(([mode, en, ar]) => (
              <button
                key={mode}
                type="button"
                onClick={() => setViewMode(mode)}
                className={`rounded-md border px-2.5 py-1 font-semibold ${
                  viewMode === mode
                    ? "border-indigo-600 bg-indigo-600 text-white"
                    : "border-slate-300 bg-white text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"
                }`}
              >
                {l(en, ar)}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
            <button
              type="button"
              onClick={() => jumpZoomTo(1)}
              className="rounded border border-slate-300 px-2 py-1 font-semibold text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
            >
              {l("Left Edge", "الطرف الأيسر")}
            </button>
            <button
              type="button"
              onClick={() =>
                jumpZoomTo(
                  Math.floor(safeTotalGrooves / 2) - Math.floor(ZOOM_WINDOW / 2)
                )
              }
              className="rounded border border-indigo-400/50 bg-indigo-500/10 px-2 py-1 font-semibold text-indigo-700 hover:bg-indigo-500/20 dark:text-indigo-300"
            >
              {l("Center Zone (G#368)", "منطقة المنتصف (G#368)")}
            </button>
            <button
              type="button"
              onClick={() => jumpZoomTo(safeTotalGrooves - ZOOM_WINDOW + 1)}
              className="rounded border border-slate-300 px-2 py-1 font-semibold text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
            >
              {l("Right Edge", "الطرف الأيمن")}
            </button>
          </div>
        </div>

        {/* Physical Ruler Minimap Container (LTR) */}
        <div
          dir="ltr"
          className="rounded-xl border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-950/70 space-y-2.5"
        >
          {/* Ruler Scale Header */}
          <div className="flex items-center gap-3 text-[10px] font-mono text-slate-500 dark:text-slate-400">
            <div className="w-40 shrink-0 font-sans font-bold uppercase tracking-wider">
              Drum / Offset
            </div>
            <div className="relative flex-1 flex justify-between">
              <span>G#1 (10 mm)</span>
              <span>G#184 (577 mm)</span>
              <span className="font-bold text-indigo-600 dark:text-indigo-400">
                ▼ CENTER G#368 (1149 mm)
              </span>
              <span>G#552 (1718 mm)</span>
              <span>G#{safeTotalGrooves} (2288.5 mm)</span>
            </div>
          </div>

          {/* 4 Synchronized Drum Tracks */}
          {heatmap.orderedUnits.map((unitMap) => {
            const pos = unitMap.unit.position;
            const def = DEFAULT_DRUM_UNIT_DEFS[pos];
            const planSlice = cutPlan.unitSlices.find((s) => s.position === pos);
            const firstActivePct = planSlice
              ? ((planSlice.slice.firstGrooveNo - 1) / safeTotalGrooves) * 100
              : 0;
            const lastActivePct = planSlice
              ? (planSlice.slice.lastGrooveNo / safeTotalGrooves) * 100
              : 0;
            const zoomLeftPct = ((zoomStart - 1) / safeTotalGrooves) * 100;
            const zoomWidthPct = (ZOOM_WINDOW / safeTotalGrooves) * 100;

            return (
              <div key={pos} className="flex items-center gap-3">
                <div className="w-40 shrink-0">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-slate-800 dark:text-slate-100">
                      {def.shortCode} · {l(def.labelEn.replace(" Drum", ""), def.labelAr)}
                    </span>
                  </div>
                  <div className="flex items-center gap-2 text-[10px] font-mono text-slate-500 dark:text-slate-400">
                    <span>
                      S1→#{unitMap.unit.set1_start_groove} ({planSlice?.setCapacity ?? 122})
                    </span>
                    <span>·</span>
                    <span>
                      Ctr:{unitMap.centerZoneAvgCuts} / Edg:{unitMap.edgeZoneAvgCuts}
                    </span>
                  </div>
                </div>

                {/* Clickable 92-Bin Track */}
                <div
                  className="relative flex h-8 flex-1 cursor-pointer overflow-hidden rounded-md border border-slate-300 bg-white dark:border-slate-700 dark:bg-slate-900"
                  onClick={(e) => {
                    const rect = e.currentTarget.getBoundingClientRect();
                    const ratio = Math.max(
                      0,
                      Math.min(1, (e.clientX - rect.left) / rect.width)
                    );
                    const targetGroove = Math.round(ratio * safeTotalGrooves);
                    jumpZoomTo(targetGroove - Math.floor(ZOOM_WINDOW / 2));
                  }}
                >
                  {/* Binned Cells */}
                  {Array.from({ length: MINIMAP_BINS }, (_, bIdx) => {
                    const gStart = bIdx * binSize + 1;
                    const gEnd = Math.min(safeTotalGrooves, (bIdx + 1) * binSize);
                    let maxWear = 0;
                    let hasDefect = false;
                    let setColor = SET_COLORS[selectedSet] ?? "#3b82f6";
                    let hasSelectedSet = false;

                    for (let g = gStart; g <= gEnd; g++) {
                      const cell = unitMap.grooves[g - 1];
                      if (!cell) continue;
                      if (cell.wearPct > maxWear) maxWear = cell.wearPct;
                      if (
                        cell.manualStatus === "chipped" ||
                        cell.manualStatus === "blocked" ||
                        cell.manualStatus === "worn"
                      ) {
                        hasDefect = true;
                      }
                      if (cell.setNo === selectedSet) {
                        hasSelectedSet = true;
                        setColor = SET_COLORS[cell.setNo] ?? "#3b82f6";
                      }
                    }

                    let bg = "transparent";
                    if (viewMode === "wear") {
                      bg = hasDefect ? "#e11d48" : wearColor(maxWear);
                    } else if (viewMode === "set") {
                      bg = hasDefect
                        ? "#e11d48"
                        : hasSelectedSet
                        ? setColor
                        : "rgba(148,163,184,0.18)";
                    } else {
                      bg = hasDefect ? "#e11d48" : "rgba(148,163,184,0.12)";
                    }

                    return (
                      <div
                        key={bIdx}
                        style={{ backgroundColor: bg }}
                        className="h-full flex-1 border-r border-white/10 last:border-r-0"
                        title={`G#${gStart}–${gEnd} · Max Wear ${maxWear}%${hasDefect ? " · DEFECT" : ""}`}
                      />
                    );
                  })}

                  {/* Centered Block Zone Overlay */}
                  <div
                    style={{
                      left: `${firstActivePct}%`,
                      width: `${Math.max(1, lastActivePct - firstActivePct)}%`,
                    }}
                    className="pointer-events-none absolute inset-y-0 border-x-2 border-indigo-500 bg-indigo-500/15"
                  />

                  {/* Centerline Marker */}
                  <div className="pointer-events-none absolute inset-y-0 left-1/2 w-0.5 -translate-x-1/2 bg-indigo-600/80" />

                  {/* Current Zoom Viewport Bracket */}
                  <div
                    style={{
                      left: `${zoomLeftPct}%`,
                      width: `${zoomWidthPct}%`,
                    }}
                    className="pointer-events-none absolute inset-y-0 border-2 border-slate-900 bg-white/10 dark:border-white"
                  />
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Zoomed 48-Groove Inspector Strip (LTR) */}
      <div className="space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="text-xs font-bold text-slate-800 dark:text-slate-100">
            {l(
              `Magnified Groove Inspector: G#${zoomStart} – G#${zoomEnd} (Click any groove to inspect or flag)`,
              `المكبر التفصيلي للجروفات: G#${zoomStart} – G#${zoomEnd} (اضغط على أي جروف لفحصه أو تعديل حالته)`
            )}
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => jumpZoomTo(zoomStart - 24)}
              disabled={zoomStart <= 1}
              className="rounded border border-slate-300 px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-40 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              ◀ -24
            </button>
            <button
              type="button"
              onClick={() => jumpZoomTo(zoomStart + 24)}
              disabled={zoomEnd >= safeTotalGrooves}
              className="rounded border border-slate-300 px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-40 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              +24 ▶
            </button>
          </div>
        </div>

        <div
          dir="ltr"
          className="overflow-x-auto rounded-xl border border-slate-200 bg-white p-3 dark:border-slate-800 dark:bg-slate-950/60"
        >
          <div className="min-w-[820px] space-y-1.5">
            {/* Groove Number Ruler */}
            <div className="flex items-center gap-2">
              <div className="w-16 shrink-0 text-[10px] font-mono font-bold text-slate-500">
                GROOVE
              </div>
              <div
                className="grid flex-1 gap-0.5"
                style={{
                  gridTemplateColumns: `repeat(${visibleGrooveNumbers.length}, minmax(0, 1fr))`,
                }}
              >
                {visibleGrooveNumbers.map((gNo) => (
                  <div
                    key={gNo}
                    className={`text-center text-[9px] font-mono ${
                      gNo === Math.floor(safeTotalGrooves / 2)
                        ? "font-bold text-indigo-600 dark:text-indigo-400"
                        : gNo % 6 === 1
                        ? "font-semibold text-slate-700 dark:text-slate-300"
                        : "text-slate-400"
                    }`}
                  >
                    {gNo % 2 === 1 ? gNo : ""}
                  </div>
                ))}
              </div>
            </div>

            {/* 4 Drum Zoom Rows */}
            {heatmap.orderedUnits.map((unitMap) => {
              const pos = unitMap.unit.position;
              const def = DEFAULT_DRUM_UNIT_DEFS[pos];
              const activeSet = activeGrooveSetByPos[pos];

              return (
                <div key={pos} className="flex items-center gap-2">
                  <div className="w-16 shrink-0 text-[11px] font-mono font-bold text-slate-700 dark:text-slate-200">
                    {def.shortCode} (S1:{unitMap.unit.set1_start_groove})
                  </div>
                  <div
                    className="grid flex-1 gap-0.5"
                    style={{
                      gridTemplateColumns: `repeat(${visibleGrooveNumbers.length}, minmax(0, 1fr))`,
                    }}
                  >
                    {visibleGrooveNumbers.map((gNo) => {
                      const cell = unitMap.grooves[gNo - 1];
                      if (!cell) return null;
                      const isActiveInPlan = activeSet?.has(gNo) ?? false;
                      const isSelectedCell =
                        selectedPos === pos &&
                        grooveRangeText.trim() === String(gNo);

                      let cellBg = "bg-slate-100 dark:bg-slate-800/80";
                      if (cell.manualStatus === "chipped") {
                        cellBg = "bg-rose-500 text-white";
                      } else if (cell.manualStatus === "blocked") {
                        cellBg = "bg-red-600 text-white";
                      } else if (cell.manualStatus === "worn") {
                        cellBg = "bg-amber-500 text-white";
                      } else if (cell.manualStatus === "repaired") {
                        cellBg = "bg-sky-500 text-white";
                      } else if (isActiveInPlan) {
                        cellBg = "bg-indigo-600 text-white";
                      } else if (cell.setNo === selectedSet) {
                        cellBg =
                          "bg-indigo-500/20 text-indigo-800 dark:text-indigo-200";
                      }

                      return (
                        <button
                          key={gNo}
                          type="button"
                          onClick={() => handleGrooveCellClick(pos, gNo)}
                          title={`${def.labelEn} · G#${gNo} · Set ${cell.setNo} · ${cell.fromCoatingEdgeMm} mm · Cuts: ${cell.cutCount} (${cell.wearPct}%) · Status: ${cell.manualStatus}${cell.notes ? ` · ${cell.notes}` : ""}`}
                          className={`h-7 rounded-[3px] text-[9px] font-mono font-bold transition hover:scale-110 ${cellBg} ${
                            isSelectedCell
                              ? "ring-2 ring-slate-950 dark:ring-white"
                              : ""
                          }`}
                        >
                          {cell.setNo}
                        </button>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Individual / Range Groove Control Action Bar */}
      {canInspect && (
        <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 dark:border-slate-800 dark:bg-slate-950/60 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-xs font-bold uppercase tracking-wide text-slate-700 dark:text-slate-300">
              {l(
                "Update Individual Groove / Range Status",
                "تحديث حالة جروف فردي أو نطاق جروفات"
              )}
            </h3>
            <button
              type="button"
              onClick={() => {
                if (!selectedUnit) return;
                const setGrooves = getGroovesForSet(
                  selectedUnit.set1_start_groove,
                  selectedSet,
                  safeTotalGrooves,
                  safeSetsCount
                );
                setGrooveRangeText(setGrooves.join(", "));
              }}
              className="text-[11px] font-semibold text-indigo-600 hover:underline dark:text-indigo-400"
            >
              {l(
                `Select all grooves in Set ${selectedSet} on ${DEFAULT_DRUM_UNIT_DEFS[selectedPos].shortCode}`,
                `تحديد كل جروفات Set ${selectedSet} على ${DEFAULT_DRUM_UNIT_DEFS[selectedPos].shortCode}`
              )}
            </button>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
            <label className="text-xs font-medium text-slate-600 dark:text-slate-300">
              {l("Drum Unit", "البكرة")}
              <select
                value={selectedPos}
                onChange={(e) =>
                  setSelectedPos(e.target.value as DrumUnitPosition)
                }
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
              >
                {units.map((u) => {
                  const def = DEFAULT_DRUM_UNIT_DEFS[u.position];
                  return (
                    <option key={u.position} value={u.position}>
                      {def.shortCode} — {l(def.labelEn, def.labelAr)} (S1:#
                      {u.set1_start_groove})
                    </option>
                  );
                })}
              </select>
            </label>

            <label className="text-xs font-medium text-slate-600 dark:text-slate-300">
              {l("Groove # or Range", "رقم الجروف أو النطاق")}
              <input
                type="text"
                value={grooveRangeText}
                onChange={(e) => setGrooveRangeText(e.target.value)}
                placeholder="365 or 360-370"
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 font-mono text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
              />
            </label>

            <label className="text-xs font-medium text-slate-600 dark:text-slate-300">
              {l("Status", "الحالة")}
              <select
                value={editStatus}
                onChange={(e) =>
                  setEditStatus(e.target.value as GrooveConditionStatus)
                }
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
              >
                {(Object.keys(STATUS_BADGE) as GrooveConditionStatus[]).map(
                  (st) => (
                    <option key={st} value={st}>
                      {l(STATUS_BADGE[st].en, STATUS_BADGE[st].ar)}
                    </option>
                  )
                )}
              </select>
            </label>

            <label className="text-xs font-medium text-slate-600 dark:text-slate-300">
              {l("Depth (mm, spec 1.20)", "العمق (مم، القياسي 1.20)")}
              <input
                type="number"
                step="0.01"
                value={editDepthMm}
                onChange={(e) => setEditDepthMm(e.target.value)}
                placeholder="1.20"
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
              />
            </label>

            <label className="text-xs font-medium text-slate-600 dark:text-slate-300">
              {l("Notes", "ملاحظات")}
              <input
                type="text"
                value={editNotes}
                onChange={(e) => setEditNotes(e.target.value)}
                placeholder={l("Optional inspection note", "ملاحظة فحص اختيارية")}
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
              />
            </label>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-500 dark:text-slate-400">
              <span className="inline-flex items-center gap-1">
                <span className="h-2.5 w-2.5 rounded-sm bg-indigo-600" />
                {l("Active in Centered Block", "نشط في البلوك المركزي")}
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="h-2.5 w-2.5 rounded-sm bg-amber-500" />
                {l("Worn", "متآكل")}
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="h-2.5 w-2.5 rounded-sm bg-rose-500" />
                {l("Chipped", "مكسور")}
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="h-2.5 w-2.5 rounded-sm bg-red-600" />
                {l("Blocked", "متوقف")}
              </span>
            </div>

            <button
              type="button"
              disabled={isPending}
              onClick={handleApplyGrooveStates}
              className="rounded-lg bg-indigo-600 px-4 py-1.5 text-xs font-semibold text-white hover:bg-indigo-500 disabled:opacity-50"
            >
              {isPending
                ? l("Saving...", "جاري الحفظ...")
                : l("Apply Groove Status", "حفظ حالة الجروف")}
            </button>
          </div>

          {feedback && (
            <div
              className={`rounded-lg border px-3 py-2 text-xs font-medium ${
                feedback.ok
                  ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
                  : "border-rose-500/40 bg-rose-500/10 text-rose-700 dark:text-rose-300"
              }`}
            >
              {feedback.message}
            </div>
          )}
        </div>
      )}
    </section>
  );
}
