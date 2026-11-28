"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { useLocale } from "@/app/components/LocaleProvider";

interface SheetBlockRow {
  stone_name: string;
  block_no: string;
  length_cm: string;
  width_cm: string;
  height_cm: string;
  block_owner: string;
  slabs: string;
}

interface SheetStepRow {
  step_no: number;
  feed_pos_mm: string;
  line_vel_m_s: string;
  feed_vel_mm_min: string;
  for_length_m: string;
  back_length_m: string;
  cut_status: string;
  recorder_name: string;
}

const emptyBlock = (): SheetBlockRow => ({
  stone_name: "",
  block_no: "",
  length_cm: "",
  width_cm: "",
  height_cm: "",
  block_owner: "",
  slabs: "",
});

const defaultSteps = (): SheetStepRow[] =>
  Array.from({ length: 6 }, (_, i) => ({
    step_no: i + 1,
    feed_pos_mm: "",
    line_vel_m_s: "22",
    feed_vel_mm_min: "",
    for_length_m: "1700",
    back_length_m: "",
    cut_status: "جيدة",
    recorder_name: "",
  }));

export default function OperatorSheetForm({
  nextSuggestedOpId,
  stoneOptions = [],
  wireOptions = [],
  onSaved,
}: {
  nextSuggestedOpId: number;
  stoneOptions?: string[];
  wireOptions?: string[];
  onSaved?: (opId: number) => void;
}) {
  const router = useRouter();
  const { l: tr } = useLocale();
  const [cutDate, setCutDate] = useState(() =>
    new Date().toISOString().slice(0, 10)
  );
  const [operationId, setOperationId] = useState("");
  const [operatorName, setOperatorName] = useState("");

  // 1. السلك (Wire)
  const [wireSerial, setWireSerial] = useState("");
  const [wireDiameterMm, setWireDiameterMm] = useState("0.55");
  const [a1StartM, setA1StartM] = useState("");
  const [a2StartM, setA2StartM] = useState("");

  // 2. الرولر (Roller)
  const [rollerDiameterMm, setRollerDiameterMm] = useState("320");
  const [grooveSet, setGrooveSet] = useState("");

  // 3. البلوك (Blocks)
  const [blocks, setBlocks] = useState<SheetBlockRow[]>([
    emptyBlock(),
    emptyBlock(),
  ]);

  // 4. الفحص قبل القطع + الملاحظات
  const [totalLoops, setTotalLoops] = useState("");
  const [spoolA1Cond, setSpoolA1Cond] = useState("سليمة");
  const [spoolA2Cond, setSpoolA2Cond] = useState("سليمة");
  const [cuttingDirection, setCuttingDirection] = useState<
    "From A1 to A2" | "From A2 to A1"
  >("From A1 to A2");
  const [notes, setNotes] = useState("");

  // 5. خطوات القطع (Steps)
  const [steps, setSteps] = useState<SheetStepRow[]>(defaultSteps);

  // 6. القراءات والحالة بعد القطع
  const [startTime, setStartTime] = useState("08:00");
  const [endTime, setEndTime] = useState("");
  const [powerBefore, setPowerBefore] = useState("");
  const [powerAfter, setPowerAfter] = useState("");
  const [a1EndM, setA1EndM] = useState("");
  const [a2EndM, setA2EndM] = useState("");

  const [tablesCondition, setTablesCondition] = useState("سليمة");
  const [cutStraightness, setCutStraightness] = useState("سليمة");
  const [cabinPulleysCondition, setCabinPulleysCondition] = useState("سليمة");
  const [rollerCondition, setRollerCondition] = useState("سليمة");

  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [savedId, setSavedId] = useState<number | null>(null);

  const toNumOrNull = (v: string) => {
    const t = v.trim();
    if (!t) return null;
    const n = Number(t);
    return Number.isFinite(n) ? n : null;
  };

  const handlePrint = () => {
    const esc = (s: string) =>
      s
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;");

    const opLabel = savedId
      ? `#${savedId}`
      : operationId.trim()
        ? `#${operationId.trim()}`
        : `Auto (#${nextSuggestedOpId})`;

    const activeBlocks = blocks.filter(
      (b) =>
        b.stone_name.trim() ||
        b.block_no.trim() ||
        b.length_cm.trim() ||
        b.width_cm.trim() ||
        b.height_cm.trim()
    );

    const activeSteps = steps.filter(
      (st) => st.feed_pos_mm.trim() || st.feed_vel_mm_min.trim()
    );

    const html = `<!doctype html>
<html lang="ar" dir="rtl">
<head>
<meta charset="utf-8" />
<title>تسجيل عملية قطع واحدة - ${esc(opLabel)}</title>
<style>
  @page { size: A4; margin: 10mm; }
  body { font-family: Arial, Tahoma, sans-serif; color: #111; font-size: 11px; margin: 0; }
  .hdr { background: #1e293b; color: #fff; padding: 8px 12px; text-align: center; border-radius: 4px; margin-bottom: 8px; }
  .hdr h1 { margin: 0; font-size: 15px; }
  .hdr p { margin: 2px 0 0; font-size: 10px; opacity: 0.85; }
  table { width: 100%; border-collapse: collapse; margin-bottom: 8px; }
  th, td { border: 1px solid #334155; padding: 4px 6px; text-align: center; }
  th { background: #f1f5f9; font-weight: 700; font-size: 10px; }
  .sec-title { background: #e2e8f0; font-weight: 700; padding: 4px 8px; border: 1px solid #334155; border-bottom: none; font-size: 11px; }
  .notes { border: 1px solid #334155; padding: 6px 8px; min-height: 28px; margin-bottom: 8px; text-align: right; }
</style>
</head>
<body>
  <div class="hdr">
    <h1>تسجيل عملية قطع واحدة - مكينة السلك 1 (Maadi Marble / WireCut OS)</h1>
    <p>Operation ${esc(opLabel)} • Date: ${esc(cutDate)}</p>
  </div>

  <table>
    <tr>
      <th>التاريخ / Date</th><td>${esc(cutDate)}</td>
      <th>رقم العملية / Op ID</th><td><strong>${esc(opLabel)}</strong></td>
      <th>اسم المشغل / Operator</th><td>${esc(operatorName || "—")}</td>
    </tr>
  </table>

  <div class="sec-title">1. السلك (Wire) &amp; 2. الرولر (Roller)</div>
  <table>
    <tr>
      <th>كود السلك</th><td>${esc(wireSerial || "—")}</td>
      <th>قطر السلك (mm)</th><td>${esc(wireDiameterMm || "—")}</td>
      <th>طول A1 (m)</th><td>${esc(a1StartM || "—")}</td>
      <th>طول A2 (m)</th><td>${esc(a2StartM || "—")}</td>
    </tr>
    <tr>
      <th>قطر البكره (mm)</th><td>${esc(rollerDiameterMm || "—")}</td>
      <th>مجموعة الجرووف</th><td>${esc(grooveSet ? `#${grooveSet}` : "—")}</td>
      <th>عدد اللوبات</th><td>${esc(totalLoops || "—")}</td>
      <th>اتجاه القطع</th><td>${esc(cuttingDirection)}</td>
    </tr>
  </table>

  <div class="sec-title">3. البلوك (Blocks)</div>
  <table>
    <tr>
      <th>#</th><th>اسم بلوك</th><th>رقم بلوك</th><th>طول (cm)</th><th>عرض (cm)</th><th>ارتفاع (cm)</th><th>شرائح</th><th>Block Owner</th>
    </tr>
    ${
      activeBlocks.length === 0
        ? `<tr><td colspan="8">—</td></tr>`
        : activeBlocks
            .map(
              (b, i) => `<tr>
                <td>${i + 1}</td>
                <td>${esc(b.stone_name || "—")}</td>
                <td>${esc(b.block_no || "—")}</td>
                <td>${esc(b.length_cm || "—")}</td>
                <td>${esc(b.width_cm || "—")}</td>
                <td>${esc(b.height_cm || "—")}</td>
                <td>${esc(b.slabs || "—")}</td>
                <td>${esc(b.block_owner || "—")}</td>
              </tr>`
            )
            .join("")
    }
  </table>

  <div class="sec-title">4. الفحص قبل القطع وملاحظات المشغل</div>
  <table>
    <tr>
      <th>حالة البكر A1</th><td>${esc(spoolA1Cond)}</td>
      <th>حالة البكر A2</th><td>${esc(spoolA2Cond)}</td>
    </tr>
  </table>
  <div class="notes"><strong>ملاحظات المشغل:</strong> ${esc(notes || "—")}</div>

  <div class="sec-title">5. خطوات القطع ونتيجة العملية (Cutting Steps)</div>
  <table>
    <tr>
      <th>#</th><th>عمق القطع (mm)</th><th>سرعة السلك (m/s)</th><th>معدل التغذية</th><th>ذهاب (m)</th><th>رجوع (m)</th><th>حالة القطع</th><th>المسجل</th>
    </tr>
    ${
      activeSteps.length === 0
        ? `<tr><td colspan="8">—</td></tr>`
        : activeSteps
            .map(
              (st) => `<tr>
                <td>${st.step_no}</td>
                <td>${esc(st.feed_pos_mm || "—")}</td>
                <td>${esc(st.line_vel_m_s || "—")}</td>
                <td>${esc(st.feed_vel_mm_min || "—")}</td>
                <td>${esc(st.for_length_m || "—")}</td>
                <td>${esc(st.back_length_m || "—")}</td>
                <td>${esc(st.cut_status || "—")}</td>
                <td>${esc(st.recorder_name || operatorName || "—")}</td>
              </tr>`
            )
            .join("")
    }
  </table>

  <div class="sec-title">6. القراءات والحالة بعد القطع (Readings &amp; Post-Cut Checklist)</div>
  <table>
    <tr>
      <th>وقت البداية</th><td>${esc(startTime || "—")}</td>
      <th>وقت النهاية</th><td>${esc(endTime || "—")}</td>
      <th>القدرة بداية (kWh)</th><td>${esc(powerBefore || "—")}</td>
      <th>القدرة نهاية (kWh)</th><td>${esc(powerAfter || "—")}</td>
    </tr>
    <tr>
      <th>نهاية طول A1 (m)</th><td>${esc(a1EndM || "—")}</td>
      <th>نهاية طول A2 (m)</th><td>${esc(a2EndM || "—")}</td>
      <th>حالة الطاولات</th><td>${esc(tablesCondition)}</td>
      <th>استقامة القطع</th><td>${esc(cutStraightness)}</td>
    </tr>
    <tr>
      <th>حالة البكر في الكبينه</th><td colspan="3">${esc(cabinPulleysCondition)}</td>
      <th>حالة الرولر</th><td colspan="3">${esc(rollerCondition)}</td>
    </tr>
  </table>
  <script>window.onload = function() { window.print(); };</script>
</body>
</html>`;

    const win = window.open("", "_blank", "width=960,height=1100");
    if (!win) {
      setErrorMsg("Please allow pop-ups in your browser to print the sheet.");
      return;
    }
    win.document.open();
    win.document.write(html);
    win.document.close();
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setErrorMsg(null);
    setSavedId(null);

    try {
      const startedAt = `${cutDate}T${startTime || "08:00"}:00`;
      const endedAt = endTime ? `${cutDate}T${endTime}:00` : null;

      const validBlocks = blocks
        .filter(
          (b) =>
            b.stone_name.trim().length > 0 ||
            b.block_no.trim().length > 0 ||
            b.length_cm.trim().length > 0
        )
        .map((b) => {
          const l = toNumOrNull(b.length_cm);
          const w = toNumOrNull(b.width_cm);
          const h = toNumOrNull(b.height_cm);
          return {
            stone_name: b.stone_name.trim() || "Unclassified",
            block_no: b.block_no.trim() || null,
            length_mm: l !== null ? Math.round(l * 10 * 100) / 100 : null,
            width_mm: w !== null ? Math.round(w * 10 * 100) / 100 : null,
            height_mm: h !== null ? Math.round(h * 10 * 100) / 100 : null,
            slabs: toNumOrNull(b.slabs),
            block_owner: b.block_owner.trim() || null,
          };
        });

      const validSteps = steps
        .filter(
          (st) =>
            st.feed_pos_mm.trim().length > 0 ||
            st.feed_vel_mm_min.trim().length > 0
        )
        .map((st) => ({
          step_no: st.step_no,
          feed_pos_mm: Number(st.feed_pos_mm || 0),
          feed_vel_mm_min: Number(st.feed_vel_mm_min || 0),
          line_vel_m_s: Number(st.line_vel_m_s || 0),
          for_length_m: Number(st.for_length_m || 0),
          back_length_m: Number(st.back_length_m || 0),
          cut_status: st.cut_status.trim() || null,
          recorder_name: st.recorder_name.trim() || operatorName.trim() || null,
        }));

      const nA1 = toNumOrNull(a1StartM);
      const nA2 = toNumOrNull(a2StartM);
      const spoolsTotal =
        nA1 !== null || nA2 !== null ? (nA1 ?? 0) + (nA2 ?? 0) : null;

      const res = await fetch("/api/operations/save", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          operation_id: toNumOrNull(operationId),
          machine_code: "MWS-01",
          started_at: startedAt,
          ended_at: endedAt,
          status: endedAt ? "completed" : "running",
          wire_serial: wireSerial.trim() || null,
          operator_start: operatorName.trim() || null,
          operator_end: operatorName.trim() || null,
          groove_set: toNumOrNull(grooveSet),
          cutting_direction: cuttingDirection,
          a1_length_m: nA1,
          a2_length_m: nA2,
          wire_on_spools_m: spoolsTotal,
          power_before: toNumOrNull(powerBefore),
          power_after: toNumOrNull(powerAfter),
          a1_length_end_m: toNumOrNull(a1EndM),
          a2_length_end_m: toNumOrNull(a2EndM),
          total_loops: toNumOrNull(totalLoops),
          notes: notes.trim() || null,
          wire_diameter_mm: toNumOrNull(wireDiameterMm),
          roller_diameter_mm: toNumOrNull(rollerDiameterMm),
          spool_a1_condition: spoolA1Cond,
          spool_a2_condition: spoolA2Cond,
          tables_condition: tablesCondition,
          cut_straightness: cutStraightness,
          cabin_pulleys_condition: cabinPulleysCondition,
          roller_condition: rollerCondition,
          stones: validBlocks,
          steps: validSteps,
        }),
      });

      const json = (await res.json()) as {
        ok?: boolean;
        error?: string;
        operation_id?: number;
      };

      if (!res.ok || !json.ok || !json.operation_id) {
        setErrorMsg(json.error ?? "Failed to save operator sheet.");
      } else {
        setSavedId(json.operation_id);
        router.refresh();
        if (onSaved) onSaved(json.operation_id);
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Network error");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <form
      onSubmit={handleSubmit}
      className="bg-surface-container rounded-xl p-space-lg border border-outline-variant/60 space-y-space-lg"
    >
      {/* Sheet Header */}
      <div className="border-b border-outline-variant/40 pb-3 flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="font-headline-sm text-headline-sm text-on-surface font-semibold">
            {tr(
              "Operator Single-Cut Sheet (Multi-Wire Saw 1)",
              "نموذج تسجيل عملية قطع واحدة — مكينة السلك 1"
            )}
          </h2>
          <p className="text-[12px] text-outline mt-0.5">
            {tr(
              "Digitized version of the factory paper sheet. All fields save directly into Supabase.",
              "نسخة رقمية من نموذج التشغيل الورقي بالمصنع. تُحفظ جميع الحقول مباشرة في قاعدة البيانات."
            )}
          </p>
        </div>
        <span className="px-2.5 py-1 rounded bg-secondary/15 text-secondary font-mono text-[10px] font-bold uppercase">
          {tr("Paper-to-DB Form", "نموذج ورقي رقمي")}
        </span>
      </div>

      {/* Top Metadata: Date, Operation ID, Operator Name */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-space-md font-mono text-xs">
        <div>
          <label className="block text-[10px] uppercase text-outline mb-1">
            Date / التاريخ *
          </label>
          <input
            type="date"
            value={cutDate}
            onChange={(e) => setCutDate(e.target.value)}
            required
            className="w-full h-9 px-3 rounded bg-surface-container-lowest border border-outline-variant text-on-surface"
          />
        </div>
        <div>
          <label className="block text-[10px] uppercase text-outline mb-1">
            Operation ID / رقم العملية (Blank = Auto #{nextSuggestedOpId})
          </label>
          <input
            type="number"
            min={1}
            value={operationId}
            onChange={(e) => setOperationId(e.target.value)}
            placeholder={`Auto (#${nextSuggestedOpId}) e.g. 123`}
            className="w-full h-9 px-3 rounded bg-surface-container-lowest border border-outline-variant text-on-surface"
          />
        </div>
        <div>
          <label className="block text-[10px] uppercase text-outline mb-1">
            Operator Name / اسم المشغل
          </label>
          <input
            type="text"
            value={operatorName}
            onChange={(e) => setOperatorName(e.target.value)}
            placeholder="e.g. محمد / Ahmed"
            className="w-full h-9 px-3 rounded bg-surface-container-lowest border border-outline-variant text-on-surface"
          />
        </div>
      </div>

      {/* 1. السلك (Wire) & 2. الرولر (Roller) */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-space-md">
        <div className="bg-surface-container-low p-space-md rounded-lg border border-outline-variant/40 space-y-3 font-mono text-xs">
          <div className="text-secondary font-bold uppercase text-[11px]">
            1. السلك (Wire Details)
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="col-span-2 sm:col-span-1">
              <label className="block text-[10px] uppercase text-outline mb-1">
                Wire Code / كود السلك
              </label>
              <input
                type="text"
                list="sheet-wire-options"
                value={wireSerial}
                onChange={(e) => setWireSerial(e.target.value)}
                placeholder="e.g. B560LF26061408CEB"
                className="w-full h-8 px-2.5 rounded bg-surface-container-lowest border border-outline-variant text-on-surface"
              />
              {wireOptions.length > 0 && (
                <datalist id="sheet-wire-options">
                  {wireOptions.map((w) => (
                    <option key={w} value={w} />
                  ))}
                </datalist>
              )}
            </div>
            <div>
              <label className="block text-[10px] uppercase text-outline mb-1">
                Wire Diameter (mm) / قطر السلك
              </label>
              <input
                type="number"
                step="any"
                value={wireDiameterMm}
                onChange={(e) => setWireDiameterMm(e.target.value)}
                placeholder="0.55"
                className="w-full h-8 px-2.5 rounded bg-surface-container-lowest border border-outline-variant text-on-surface"
              />
            </div>
            <div>
              <label className="block text-[10px] uppercase text-outline mb-1">
                Start A1 Length (m) / طول A1
              </label>
              <input
                type="number"
                step="any"
                value={a1StartM}
                onChange={(e) => setA1StartM(e.target.value)}
                className="w-full h-8 px-2.5 rounded bg-surface-container-lowest border border-outline-variant text-on-surface"
              />
            </div>
            <div>
              <label className="block text-[10px] uppercase text-outline mb-1">
                Start A2 Length (m) / طول A2
              </label>
              <input
                type="number"
                step="any"
                value={a2StartM}
                onChange={(e) => setA2StartM(e.target.value)}
                className="w-full h-8 px-2.5 rounded bg-surface-container-lowest border border-outline-variant text-on-surface"
              />
            </div>
          </div>
        </div>

        <div className="bg-surface-container-low p-space-md rounded-lg border border-outline-variant/40 space-y-3 font-mono text-xs">
          <div className="text-secondary font-bold uppercase text-[11px]">
            2. الرولر (Roller &amp; Groove)
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-[10px] uppercase text-outline mb-1">
                Roller Diameter (mm) / قطر البكره
              </label>
              <input
                type="number"
                step="any"
                value={rollerDiameterMm}
                onChange={(e) => setRollerDiameterMm(e.target.value)}
                placeholder="320"
                className="w-full h-8 px-2.5 rounded bg-surface-container-lowest border border-outline-variant text-on-surface"
              />
            </div>
            <div>
              <label className="block text-[10px] uppercase text-outline mb-1">
                Groove Set (1–6) / مجموعة الجرووف المستخدمة
              </label>
              <select
                value={grooveSet}
                onChange={(e) => setGrooveSet(e.target.value)}
                className="w-full h-8 px-2 rounded bg-surface-container-lowest border border-outline-variant text-on-surface"
              >
                <option value="">—</option>
                {[1, 2, 3, 4, 5, 6].map((g) => (
                  <option key={g} value={String(g)}>
                    Groove #{g}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-[10px] uppercase text-outline mb-1">
                Total Loops / عدد اللوبات
              </label>
              <input
                type="number"
                min={0}
                value={totalLoops}
                onChange={(e) => setTotalLoops(e.target.value)}
                placeholder="e.g. 105"
                className="w-full h-8 px-2.5 rounded bg-surface-container-lowest border border-outline-variant text-on-surface"
              />
            </div>
            <div>
              <label className="block text-[10px] uppercase text-outline mb-1">
                Cutting Direction / اتجاه القطع
              </label>
              <select
                value={cuttingDirection}
                onChange={(e) =>
                  setCuttingDirection(
                    e.target.value as "From A1 to A2" | "From A2 to A1"
                  )
                }
                className="w-full h-8 px-2 rounded bg-surface-container-lowest border border-outline-variant text-on-surface"
              >
                <option value="From A1 to A2">A1 → A2</option>
                <option value="From A2 to A1">A2 → A1</option>
              </select>
            </div>
          </div>
        </div>
      </div>

      {/* 3. البلوك (Blocks) */}
      <div className="space-y-2">
        <div className="flex items-center justify-between">
          <div className="font-label-sm text-xs uppercase text-secondary font-bold">
            3. البلوك (Blocks — dimensions in cm)
          </div>
          <button
            type="button"
            onClick={() => setBlocks((prev) => [...prev, emptyBlock()])}
            className="px-2.5 py-1 rounded bg-surface-container-high border border-outline-variant text-on-surface font-mono text-[11px] hover:border-secondary"
          >
            {tr("+ Add Block", "+ إضافة بلوك")}
          </button>
        </div>

        {stoneOptions.length > 0 && (
          <datalist id="sheet-stone-options">
            {stoneOptions.map((s) => (
              <option key={s} value={s} />
            ))}
          </datalist>
        )}

        <div className="space-y-2">
          {blocks.map((blk, idx) => (
            <div
              key={idx}
              className="grid grid-cols-2 sm:grid-cols-8 gap-2 items-end bg-surface-container-lowest p-2.5 rounded border border-outline-variant/50 font-mono text-xs"
            >
              <div className="col-span-2 sm:col-span-1">
                <label className="block text-[9px] text-outline uppercase mb-0.5">
                  Block {idx + 1} Stone / اسم بلوك
                </label>
                <input
                  type="text"
                  list="sheet-stone-options"
                  value={blk.stone_name}
                  onChange={(e) => {
                    const v = e.target.value;
                    setBlocks((prev) =>
                      prev.map((r, i) => (i === idx ? { ...r, stone_name: v } : r))
                    );
                  }}
                  placeholder="كرارة ايطالي"
                  className="w-full h-8 px-2 rounded bg-surface-container-low border border-outline-variant text-on-surface"
                />
              </div>
              <div>
                <label className="block text-[9px] text-outline uppercase mb-0.5">
                  Block # / رقم بلوك
                </label>
                <input
                  type="text"
                  value={blk.block_no}
                  onChange={(e) => {
                    const v = e.target.value;
                    setBlocks((prev) =>
                      prev.map((r, i) => (i === idx ? { ...r, block_no: v } : r))
                    );
                  }}
                  placeholder="27715"
                  className="w-full h-8 px-2 rounded bg-surface-container-low border border-outline-variant text-on-surface"
                />
              </div>
              <div>
                <label className="block text-[9px] text-outline uppercase mb-0.5">
                  Length cm / طول
                </label>
                <input
                  type="number"
                  step="any"
                  value={blk.length_cm}
                  onChange={(e) => {
                    const v = e.target.value;
                    setBlocks((prev) =>
                      prev.map((r, i) => (i === idx ? { ...r, length_cm: v } : r))
                    );
                  }}
                  className="w-full h-8 px-2 rounded bg-surface-container-low border border-outline-variant text-on-surface"
                />
              </div>
              <div>
                <label className="block text-[9px] text-outline uppercase mb-0.5">
                  Width cm / عرض
                </label>
                <input
                  type="number"
                  step="any"
                  value={blk.width_cm}
                  onChange={(e) => {
                    const v = e.target.value;
                    setBlocks((prev) =>
                      prev.map((r, i) => (i === idx ? { ...r, width_cm: v } : r))
                    );
                  }}
                  className="w-full h-8 px-2 rounded bg-surface-container-low border border-outline-variant text-on-surface"
                />
              </div>
              <div>
                <label className="block text-[9px] text-outline uppercase mb-0.5">
                  Height cm / ارتفاع
                </label>
                <input
                  type="number"
                  step="any"
                  value={blk.height_cm}
                  onChange={(e) => {
                    const v = e.target.value;
                    setBlocks((prev) =>
                      prev.map((r, i) => (i === idx ? { ...r, height_cm: v } : r))
                    );
                  }}
                  className="w-full h-8 px-2 rounded bg-surface-container-low border border-outline-variant text-on-surface"
                />
              </div>
              <div>
                <label className="block text-[9px] text-outline uppercase mb-0.5">
                  Slabs / شرائح
                </label>
                <input
                  type="number"
                  min={0}
                  value={blk.slabs}
                  onChange={(e) => {
                    const v = e.target.value;
                    setBlocks((prev) =>
                      prev.map((r, i) => (i === idx ? { ...r, slabs: v } : r))
                    );
                  }}
                  className="w-full h-8 px-2 rounded bg-surface-container-low border border-outline-variant text-on-surface"
                />
              </div>
              <div>
                <label className="block text-[9px] text-outline uppercase mb-0.5">
                  Block Owner
                </label>
                <input
                  type="text"
                  value={blk.block_owner}
                  onChange={(e) => {
                    const v = e.target.value;
                    setBlocks((prev) =>
                      prev.map((r, i) =>
                        i === idx ? { ...r, block_owner: v } : r
                      )
                    );
                  }}
                  className="w-full h-8 px-2 rounded bg-surface-container-low border border-outline-variant text-on-surface"
                />
              </div>
              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={() =>
                    setBlocks((prev) =>
                      prev.length > 1
                        ? prev.filter((_, i) => i !== idx)
                        : [emptyBlock()]
                    )
                  }
                  className="h-8 px-2.5 rounded bg-error/15 text-error hover:bg-error/25 text-[11px]"
                >
                  {tr("Remove", "حذف")}
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* 4. الفحص قبل القطع وملاحظات المشغل */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-space-md bg-surface-container-low p-space-md rounded-lg border border-outline-variant/40 font-mono text-xs">
        <div>
          <label className="block text-[10px] uppercase text-outline mb-1">
            A1 Spool Condition / حالة البكر A1
          </label>
          <select
            value={spoolA1Cond}
            onChange={(e) => setSpoolA1Cond(e.target.value)}
            className="w-full h-8 px-2 rounded bg-surface-container-lowest border border-outline-variant text-on-surface"
          >
            <option value="سليمة">سليمة (Healthy)</option>
            <option value="ملاحظة">ملاحظة (Needs Check)</option>
          </select>
        </div>
        <div>
          <label className="block text-[10px] uppercase text-outline mb-1">
            A2 Spool Condition / حالة البكر A2
          </label>
          <select
            value={spoolA2Cond}
            onChange={(e) => setSpoolA2Cond(e.target.value)}
            className="w-full h-8 px-2 rounded bg-surface-container-lowest border border-outline-variant text-on-surface"
          >
            <option value="سليمة">سليمة (Healthy)</option>
            <option value="ملاحظة">ملاحظة (Needs Check)</option>
          </select>
        </div>
        <div>
          <label className="block text-[10px] uppercase text-outline mb-1">
            Operator Notes / ملاحظات المشغل
          </label>
          <input
            type="text"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="ملاحظات المشغل أثناء القطع..."
            className="w-full h-8 px-2.5 rounded bg-surface-container-lowest border border-outline-variant text-on-surface"
          />
        </div>
      </div>

      {/* 5. خطوات القطع (Steps Table) */}
      <div className="space-y-2">
        <div className="flex items-center justify-between">
          <div className="font-label-sm text-xs uppercase text-tertiary font-bold">
            5. خطوات القطع ونتيجة العملية (Cutting Steps 1–{steps.length})
          </div>
          <button
            type="button"
            onClick={() =>
              setSteps((prev) => [
                ...prev,
                {
                  step_no: prev.length + 1,
                  feed_pos_mm: "",
                  line_vel_m_s: "22",
                  feed_vel_mm_min: "",
                  for_length_m: "1700",
                  back_length_m: "",
                  cut_status: "جيدة",
                  recorder_name: "",
                },
              ])
            }
            className="px-2.5 py-1 rounded bg-surface-container-high border border-outline-variant text-on-surface font-mono text-[11px] hover:border-tertiary"
          >
            {tr("+ Add Step Row", "+ إضافة خطوة")}
          </button>
        </div>

        <div className="overflow-x-auto rounded border border-outline-variant/50 bg-surface-container-lowest">
          <table className="w-full text-start font-mono text-[11px]">
            <thead>
              <tr className="bg-surface-container-low text-outline uppercase text-[10px]">
                <th className="p-2">#</th>
                <th className="p-2">عمق القطع (mm)</th>
                <th className="p-2">سرعة السلك (m/s)</th>
                <th className="p-2">معدل التغذية</th>
                <th className="p-2">سلك ذهاب (m)</th>
                <th className="p-2">سلك رجوع (m)</th>
                <th className="p-2">حالة القطع</th>
                <th className="p-2">المسجل</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-surface-container-high/40">
              {steps.map((st, idx) => (
                <tr key={st.step_no}>
                  <td className="p-1.5 font-bold text-secondary">
                    {st.step_no}
                  </td>
                  <td className="p-1.5">
                    <input
                      type="number"
                      step="any"
                      value={st.feed_pos_mm}
                      onChange={(e) => {
                        const v = e.target.value;
                        setSteps((prev) =>
                          prev.map((r, i) =>
                            i === idx ? { ...r, feed_pos_mm: v } : r
                          )
                        );
                      }}
                      placeholder="423.0"
                      className="w-24 h-7 px-1.5 rounded bg-surface-container-low border border-outline-variant"
                    />
                  </td>
                  <td className="p-1.5">
                    <input
                      type="number"
                      step="any"
                      value={st.line_vel_m_s}
                      onChange={(e) => {
                        const v = e.target.value;
                        setSteps((prev) =>
                          prev.map((r, i) =>
                            i === idx ? { ...r, line_vel_m_s: v } : r
                          )
                        );
                      }}
                      className="w-16 h-7 px-1.5 rounded bg-surface-container-low border border-outline-variant"
                    />
                  </td>
                  <td className="p-1.5">
                    <input
                      type="number"
                      step="any"
                      value={st.feed_vel_mm_min}
                      onChange={(e) => {
                        const v = e.target.value;
                        setSteps((prev) =>
                          prev.map((r, i) =>
                            i === idx ? { ...r, feed_vel_mm_min: v } : r
                          )
                        );
                      }}
                      placeholder="1.8"
                      className="w-20 h-7 px-1.5 rounded bg-surface-container-low border border-outline-variant"
                    />
                  </td>
                  <td className="p-1.5">
                    <input
                      type="number"
                      step="any"
                      value={st.for_length_m}
                      onChange={(e) => {
                        const v = e.target.value;
                        setSteps((prev) =>
                          prev.map((r, i) =>
                            i === idx ? { ...r, for_length_m: v } : r
                          )
                        );
                      }}
                      className="w-20 h-7 px-1.5 rounded bg-surface-container-low border border-outline-variant"
                    />
                  </td>
                  <td className="p-1.5">
                    <input
                      type="number"
                      step="any"
                      value={st.back_length_m}
                      onChange={(e) => {
                        const v = e.target.value;
                        setSteps((prev) =>
                          prev.map((r, i) =>
                            i === idx ? { ...r, back_length_m: v } : r
                          )
                        );
                      }}
                      placeholder="1672"
                      className="w-20 h-7 px-1.5 rounded bg-surface-container-low border border-outline-variant"
                    />
                  </td>
                  <td className="p-1.5">
                    <input
                      type="text"
                      value={st.cut_status}
                      onChange={(e) => {
                        const v = e.target.value;
                        setSteps((prev) =>
                          prev.map((r, i) =>
                            i === idx ? { ...r, cut_status: v } : r
                          )
                        );
                      }}
                      className="w-20 h-7 px-1.5 rounded bg-surface-container-low border border-outline-variant"
                    />
                  </td>
                  <td className="p-1.5">
                    <input
                      type="text"
                      value={st.recorder_name}
                      onChange={(e) => {
                        const v = e.target.value;
                        setSteps((prev) =>
                          prev.map((r, i) =>
                            i === idx ? { ...r, recorder_name: v } : r
                          )
                        );
                      }}
                      placeholder={operatorName || "المسجل"}
                      className="w-24 h-7 px-1.5 rounded bg-surface-container-low border border-outline-variant"
                    />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* 6. القراءات والحالة بعد القطع */}
      <div className="bg-surface-container-low p-space-md rounded-lg border border-outline-variant/40 space-y-4 font-mono text-xs">
        <div className="text-secondary font-bold uppercase text-[11px]">
          6. القراءات والحالة بعد القطع (Readings &amp; Post-Cut Checklist)
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
          <div>
            <label className="block text-[10px] uppercase text-outline mb-1">
              وقت البداية / Start Time
            </label>
            <input
              type="time"
              value={startTime}
              onChange={(e) => setStartTime(e.target.value)}
              className="w-full h-8 px-2 rounded bg-surface-container-lowest border border-outline-variant text-on-surface"
            />
          </div>
          <div>
            <label className="block text-[10px] uppercase text-outline mb-1">
              وقت النهاية / End Time
            </label>
            <input
              type="time"
              value={endTime}
              onChange={(e) => setEndTime(e.target.value)}
              className="w-full h-8 px-2 rounded bg-surface-container-lowest border border-outline-variant text-on-surface"
            />
          </div>
          <div>
            <label className="block text-[10px] uppercase text-outline mb-1">
              القدرة بداية القطع (kWh)
            </label>
            <input
              type="number"
              step="any"
              value={powerBefore}
              onChange={(e) => setPowerBefore(e.target.value)}
              className="w-full h-8 px-2 rounded bg-surface-container-lowest border border-outline-variant text-on-surface"
            />
          </div>
          <div>
            <label className="block text-[10px] uppercase text-outline mb-1">
              القدرة نهاية القطع (kWh)
            </label>
            <input
              type="number"
              step="any"
              value={powerAfter}
              onChange={(e) => setPowerAfter(e.target.value)}
              className="w-full h-8 px-2 rounded bg-surface-container-lowest border border-outline-variant text-on-surface"
            />
          </div>
          <div>
            <label className="block text-[10px] uppercase text-outline mb-1">
              نهاية القطع طول A1 (m)
            </label>
            <input
              type="number"
              step="any"
              value={a1EndM}
              onChange={(e) => setA1EndM(e.target.value)}
              className="w-full h-8 px-2 rounded bg-surface-container-lowest border border-outline-variant text-on-surface"
            />
          </div>
          <div>
            <label className="block text-[10px] uppercase text-outline mb-1">
              نهاية القطع طول A2 (m)
            </label>
            <input
              type="number"
              step="any"
              value={a2EndM}
              onChange={(e) => setA2EndM(e.target.value)}
              className="w-full h-8 px-2 rounded bg-surface-container-lowest border border-outline-variant text-on-surface"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 pt-2 border-t border-outline-variant/30">
          {[
            {
              label: "حالة الطاولات (Tables)",
              val: tablesCondition,
              set: setTablesCondition,
            },
            {
              label: "استقامة طول القطع (Straightness)",
              val: cutStraightness,
              set: setCutStraightness,
            },
            {
              label: "حالة البكر في الكبينه (Cabin Pulleys)",
              val: cabinPulleysCondition,
              set: setCabinPulleysCondition,
            },
            {
              label: "حالة الرولر (Roller)",
              val: rollerCondition,
              set: setRollerCondition,
            },
          ].map((chk) => (
            <div key={chk.label}>
              <label className="block text-[10px] uppercase text-outline mb-1">
                {chk.label}
              </label>
              <select
                value={chk.val}
                onChange={(e) => chk.set(e.target.value)}
                className="w-full h-8 px-2 rounded bg-surface-container-lowest border border-outline-variant text-on-surface"
              >
                <option value="سليمة">سليمة (Healthy)</option>
                <option value="ملاحظة">ملاحظة (Has Note)</option>
              </select>
            </div>
          ))}
        </div>
      </div>

      {errorMsg && (
        <div className="p-3 rounded bg-error/15 border border-error/40 text-error font-mono text-xs">
          {errorMsg}
        </div>
      )}

      {savedId && (
        <div className="p-3 rounded bg-tertiary/15 border border-tertiary/40 text-tertiary font-mono text-xs flex flex-wrap items-center justify-between gap-2">
          <span>
            {tr(
              `✅ Saved Operator Paper Sheet as Operation #${savedId} to Supabase!`,
              `✅ تم حفظ نموذج التشغيل كعملية #${savedId} في قاعدة البيانات!`
            )}
          </span>
          <Link
            href={`/dashboard/operations/${savedId}`}
            className="px-3 py-1 rounded bg-secondary text-on-secondary font-bold"
          >
            {tr(`Inspect Operation #${savedId} →`, `فحص العملية #${savedId} ←`)}
          </Link>
        </div>
      )}

      <div className="flex flex-wrap items-center justify-end gap-2">
        <button
          type="button"
          onClick={handlePrint}
          className="px-4 py-2.5 rounded bg-surface-container-high border border-outline-variant text-on-surface font-label-sm text-label-sm uppercase font-bold flex items-center gap-2 hover:border-secondary transition-colors"
        >
          <span className="material-symbols-outlined text-[18px]">print</span>
          {tr("Print Sheet", "طباعة النموذج")}
        </button>
        <button
          type="submit"
          disabled={submitting}
          className="px-5 py-2.5 rounded bg-secondary text-on-secondary font-label-sm text-label-sm uppercase font-bold flex items-center gap-2 hover:bg-secondary-fixed transition-colors disabled:opacity-50"
        >
          <span className="material-symbols-outlined text-[18px]">
            fact_check
          </span>
          {submitting
            ? tr("Saving Operator Sheet...", "جارٍ حفظ نموذج التشغيل...")
            : tr("Save Operator Paper Sheet to System", "حفظ نموذج التشغيل في النظام")}
        </button>
      </div>
    </form>
  );
}
