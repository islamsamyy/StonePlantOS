"use client";

import React, { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import {
  CheckCircle2,
  Package,
  Plus,
  QrCode,
  Scissors,
  Trash2,
  WifiOff,
} from "lucide-react";
import { useLocale } from "../../components/LocaleProvider";
import { useToast } from "../../components/ToastProvider";
import {
  QrScannerModal,
  normalizeScannedQrCode,
} from "../../components/QrScannerModal";
import { fmt } from "../../../lib/kpi";
import {
  enqueueOfflineMutation,
  isBrowserOffline,
  isLikelyNetworkError,
} from "../../../lib/offline-queue";
import {
  SLAB_GRADES,
  STAGE_TYPES,
  getStageLabel,
  type SlabGrade,
  type StageRunCompleteInput,
  type StageType,
} from "../../../lib/stoneplant";
import { completeStageRunAction } from "./actions";

export interface FloorMachineOption {
  code: string;
  name: string;
  stage_type: StageType;
  machine_type: string;
}

export interface FloorBundleOption {
  id: number;
  bundle_code: string;
  stone_name: string;
  grade: string;
  slab_count: number;
  area_m2: number;
  current_stage: string;
  is_serialized: boolean;
}

export interface FloorSlabOption {
  id: number;
  slab_code: string;
  bundle_id: number;
  stone_name: string;
  net_area_m2: number;
  grade: string;
  current_stage: string;
  status: string;
}

export interface FloorBlockOption {
  id: number;
  block_code: string;
  stone_name: string;
  status: string;
}

export interface FloorInventoryOption {
  id: number;
  item_code: string;
  name: string;
  category: string;
  unit: string;
  unit_cost: number;
  stock_qty: number;
}

export interface FloorTerminalClientProps {
  machines: FloorMachineOption[];
  bundles: FloorBundleOption[];
  slabs: FloorSlabOption[];
  blocks?: FloorBlockOption[];
  inventoryItems: FloorInventoryOption[];
  currencySymbol?: string;
}

interface SelectedConsumableRow {
  inventory_item_id: number;
  qty_used: string;
}

const STAGE_LABELS: Record<StageType, { en: string; ar: string }> = {
  quarry_prep: { en: "Quarry Prep / Squaring", ar: "تجهيز وتربيع البلوك" },
  sawing: { en: "Multi-Wire / Gang Sawing", ar: "النشر بالسلك / الجاتير" },
  resin: { en: "Resin & Netting", ar: "الريزن والشبك" },
  polishing: { en: "Polishing / Honing", ar: "الجلي والتلميع" },
  cut_to_size: { en: "Cut-to-Size / CNC", ar: "التفصيل والقص" },
};

export function FloorTerminalClient({
  machines,
  bundles,
  slabs,
  blocks = [],
  inventoryItems,
  currencySymbol = "$",
}: FloorTerminalClientProps) {
  const { locale, l, dir } = useLocale();
  const { pushToast } = useToast();
  const router = useRouter();
  const [isPending, startTransition] = useTransition();

  const [machineCode, setMachineCode] = useState<string>(
    machines[0]?.code ?? ""
  );
  const [stageType, setStageType] = useState<StageType>(
    machines[0]?.stage_type ?? "resin"
  );
  const [targetType, setTargetType] = useState<"bundle" | "slab" | "block">(
    bundles.length > 0 ? "bundle" : slabs.length > 0 ? "slab" : "block"
  );
  const [selectedBundleId, setSelectedBundleId] = useState<string>(
    bundles[0] ? String(bundles[0].id) : ""
  );
  const [selectedSlabId, setSelectedSlabId] = useState<string>(
    slabs[0] ? String(slabs[0].id) : ""
  );
  const [selectedBlockId, setSelectedBlockId] = useState<string>(
    blocks[0] ? String(blocks[0].id) : ""
  );

  const [meterAreaM2, setMeterAreaM2] = useState<string>("");
  const [durationHours, setDurationHours] = useState<string>("1.5");
  const [powerKwh, setPowerKwh] = useState<string>("");
  const [brokenCount, setBrokenCount] = useState<string>("0");
  const [autoSplitEnabled, setAutoSplitEnabled] = useState<boolean>(false);
  const [autoSplitSlabs, setAutoSplitSlabs] = useState<string>("1");
  const [autoSplitGrade, setAutoSplitGrade] = useState<SlabGrade>("B");
  const [autoDeductInventory, setAutoDeductInventory] = useState<boolean>(true);
  const [notes, setNotes] = useState<string>("");

  const [consumables, setConsumables] = useState<SelectedConsumableRow[]>(() =>
    inventoryItems[0]
      ? [{ inventory_item_id: inventoryItems[0].id, qty_used: "1" }]
      : []
  );
  const [scannerOpen, setScannerOpen] = useState(false);
  const [lastScannedCode, setLastScannedCode] = useState<string | null>(null);
  const [queuedOfflineCount, setQueuedOfflineCount] = useState<number>(0);

  const selectedBundle = useMemo(
    () => bundles.find((b) => String(b.id) === selectedBundleId) ?? null,
    [bundles, selectedBundleId]
  );

  const selectedSlab = useMemo(
    () => slabs.find((s) => String(s.id) === selectedSlabId) ?? null,
    [slabs, selectedSlabId]
  );

  const handleMachineChange = (code: string) => {
    setMachineCode(code);
    const found = machines.find((m) => m.code === code);
    if (found) {
      setStageType(found.stage_type);
    }
  };

  const handleQrScanned = (rawCode: string) => {
    const code = normalizeScannedQrCode(rawCode);
    setScannerOpen(false);
    setLastScannedCode(code);

    const matchedSlab = slabs.find(
      (s) => normalizeScannedQrCode(s.slab_code) === code
    );
    if (matchedSlab) {
      setTargetType("slab");
      setSelectedSlabId(String(matchedSlab.id));
      pushToast(
        l(
          `Selected slab ${matchedSlab.slab_code}`,
          `تم تحديد اللوح ${matchedSlab.slab_code}`
        ),
        "success"
      );
      return;
    }

    const matchedBundle = bundles.find(
      (b) => normalizeScannedQrCode(b.bundle_code) === code
    );
    if (matchedBundle) {
      setTargetType("bundle");
      setSelectedBundleId(String(matchedBundle.id));
      pushToast(
        l(
          `Selected bundle ${matchedBundle.bundle_code}`,
          `تم تحديد الحزمة ${matchedBundle.bundle_code}`
        ),
        "success"
      );
      return;
    }

    const matchedBlock = blocks.find(
      (blk) => normalizeScannedQrCode(blk.block_code) === code
    );
    if (matchedBlock) {
      setTargetType("block");
      setSelectedBlockId(String(matchedBlock.id));
      pushToast(
        l(
          `Selected block ${matchedBlock.block_code}`,
          `تم تحديد البلوك ${matchedBlock.block_code}`
        ),
        "success"
      );
      return;
    }

    pushToast(
      l(
        `No matching bundle, slab, or block found for ${code}`,
        `لم يتم العثور على حزمة أو لوح أو بلوك مطابق للكود ${code}`
      ),
      "error"
    );
  };

  const addConsumableRow = () => {
    if (inventoryItems.length === 0) return;
    setConsumables((prev) => [
      ...prev,
      { inventory_item_id: inventoryItems[0].id, qty_used: "1" },
    ]);
  };

  const removeConsumableRow = (index: number) => {
    setConsumables((prev) => prev.filter((_, idx) => idx !== index));
  };

  const updateConsumableRow = (
    index: number,
    patch: Partial<SelectedConsumableRow>
  ) => {
    setConsumables((prev) =>
      prev.map((row, idx) => (idx === index ? { ...row, ...patch } : row))
    );
  };

  const queueRunOffline = async (
    payload: StageRunCompleteInput,
    summary: string
  ) => {
    await enqueueOfflineMutation({
      type: "stage_run_complete",
      summary,
      payload,
    });
    setQueuedOfflineCount((c) => c + 1);
    pushToast(
      l(
        "Offline detected — stage run queued for sync when back online.",
        "لا يوجد اتصال — تم حفظ التشغيل في قائمة الانتظار للمزامنة لاحقاً."
      ),
      "success"
    );
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();

    if (!machineCode) {
      pushToast(l("Select a machine first.", "اختر الماكينة أولاً."), "error");
      return;
    }

    const parsedDuration = Number(durationHours);
    if (!Number.isFinite(parsedDuration) || parsedDuration < 0) {
      pushToast(
        l("Enter a valid duration in hours.", "أدخل مدة صالحة بالساعات."),
        "error"
      );
      return;
    }

    const parsedMeterArea =
      meterAreaM2.trim() === "" ? null : Number(meterAreaM2);
    const parsedPower = powerKwh.trim() === "" ? null : Number(powerKwh);
    const parsedBroken = Math.max(0, Math.trunc(Number(brokenCount || 0)));

    const inputItem: StageRunCompleteInput["inputs"][number] =
      targetType === "bundle"
        ? {
            bundle_id: Number(selectedBundleId),
            broken_count: parsedBroken,
            output_area_m2: parsedMeterArea,
            new_grade: null,
          }
        : targetType === "slab"
          ? {
              slab_id: Number(selectedSlabId),
              broken_count: parsedBroken,
              output_area_m2: parsedMeterArea,
              new_grade: autoSplitEnabled ? autoSplitGrade : null,
            }
          : {
              raw_block_id: Number(selectedBlockId),
              broken_count: parsedBroken,
              output_area_m2: parsedMeterArea,
            };

    if (
      (targetType === "bundle" && !inputItem.bundle_id) ||
      (targetType === "slab" && !inputItem.slab_id) ||
      (targetType === "block" && !inputItem.raw_block_id)
    ) {
      pushToast(
        l(
          "Select a bundle, slab, or raw block target.",
          "اختر حزمة أو لوحاً أو بلوكاً مستهدفاً."
        ),
        "error"
      );
      return;
    }

    let autoSplitPayload: StageRunCompleteInput["auto_split"] = null;
    if (
      autoSplitEnabled &&
      targetType === "bundle" &&
      selectedBundle &&
      !selectedBundle.is_serialized
    ) {
      const splitCount = Math.trunc(Number(autoSplitSlabs));
      const remainingAfterBreakage = Math.max(
        0,
        selectedBundle.slab_count - parsedBroken
      );
      if (splitCount <= 0 || splitCount >= remainingAfterBreakage) {
        pushToast(
          l(
            `Auto-split slab count must be between 1 and ${Math.max(1, remainingAfterBreakage - 1)}.`,
            `يجب أن يكون عدد ألواح التقسيم بين 1 و ${Math.max(1, remainingAfterBreakage - 1)}.`
          ),
          "error"
        );
        return;
      }
      autoSplitPayload = {
        bundle_id: selectedBundle.id,
        slabs_to_split: splitCount,
        new_grade: autoSplitGrade,
      };
    }

    const itemMap = new Map(inventoryItems.map((it) => [it.id, it]));
    const parsedConsumptions: StageRunCompleteInput["consumptions"] = consumables
      .map((row) => {
        const qty = Number(row.qty_used);
        const item = itemMap.get(row.inventory_item_id);
        if (!Number.isFinite(qty) || qty <= 0 || !item) return null;
        return {
          inventory_item_id: row.inventory_item_id,
          qty_used: qty,
          unit_cost_snapshot: item.unit_cost,
        };
      })
      .filter(
        (v): v is NonNullable<typeof v> => v !== null
      );

    const payload: StageRunCompleteInput = {
      machine_code: machineCode,
      stage_type: stageType,
      duration_hours: parsedDuration,
      meter_area_m2: parsedMeterArea,
      power_kwh: parsedPower,
      source: "tablet",
      notes: notes.trim() || null,
      inputs: [inputItem],
      consumptions: parsedConsumptions,
      auto_deduct_inventory: autoDeductInventory,
      auto_split: autoSplitPayload,
    };

    const summary = `${machineCode} · ${stageType} (${
      targetType === "bundle"
        ? selectedBundle?.bundle_code ?? selectedBundleId
        : targetType === "slab"
          ? selectedSlab?.slab_code ?? selectedSlabId
          : selectedBlockId
    })`;

    startTransition(async () => {
      if (isBrowserOffline()) {
        await queueRunOffline(payload, summary);
        return;
      }

      try {
        const res = await completeStageRunAction(payload);
        if (!res.ok) {
          pushToast(res.error, "error");
          return;
        }

        pushToast(
          res.childBundleId
            ? l(
                `Stage run ${res.runCode} completed & split into bundle #${res.childBundleId}.`,
                `تم إتمام التشغيل ${res.runCode} وتقسيم الحزمة إلى #${res.childBundleId}.`
              )
            : l(
                `Stage run ${res.runCode} completed.`,
                `تم إتمام التشغيل ${res.runCode} بنجاح.`
              ),
          "success"
        );
        setMeterAreaM2("");
        setBrokenCount("0");
        setNotes("");
        router.refresh();
      } catch (err) {
        if (isLikelyNetworkError(err)) {
          await queueRunOffline(payload, summary);
          return;
        }
        pushToast(
          err instanceof Error
            ? err.message
            : l("Failed to complete stage run.", "فشل تسجيل التشغيل."),
          "error"
        );
      }
    });
  };

  return (
    <div dir={dir} className="space-y-space-md">
      {queuedOfflineCount > 0 && (
        <div className="flex items-center gap-2 rounded-xl border border-amber-500/40 bg-amber-500/10 px-4 py-3 text-xs text-amber-300">
          <WifiOff className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>
            {l(
              `${queuedOfflineCount} stage run(s) queued offline for automatic sync.`,
              `يوجد ${queuedOfflineCount} تشغيل محفوظ في وضع عدم الاتصال للمزامنة التلقائية.`
            )}
          </span>
        </div>
      )}

      <form
        onSubmit={handleSubmit}
        className="rounded-2xl border border-outline-variant bg-surface-container p-4 sm:p-6 space-y-6"
      >
        {/* Top Row: Machine, Stage, and Camera QR Scan */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 items-end">
          <div className="space-y-1.5">
            <label
              htmlFor="floor-machine"
              className="block text-xs font-semibold uppercase tracking-wider text-outline"
            >
              {l("Machine", "الماكينة")}
            </label>
            <select
              id="floor-machine"
              value={machineCode}
              onChange={(e) => handleMachineChange(e.target.value)}
              className="w-full min-h-[44px] rounded-xl border border-outline-variant bg-surface-container-lowest px-3 text-sm font-medium text-on-surface"
            >
              {machines.length === 0 ? (
                <option value="">{l("No machines registered", "لا توجد ماكينات")}</option>
              ) : (
                machines.map((m) => (
                  <option key={m.code} value={m.code}>
                    {m.code} — {m.name}
                  </option>
                ))
              )}
            </select>
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="floor-stage"
              className="block text-xs font-semibold uppercase tracking-wider text-outline"
            >
              {l("Production Stage", "مرحلة الإنتاج")}
            </label>
            <select
              id="floor-stage"
              value={stageType}
              onChange={(e) => setStageType(e.target.value as StageType)}
              className="w-full min-h-[44px] rounded-xl border border-outline-variant bg-surface-container-lowest px-3 text-sm font-medium text-on-surface"
            >
              {STAGE_TYPES.map((st) => (
                <option key={st} value={st}>
                  {l(STAGE_LABELS[st].en, STAGE_LABELS[st].ar)}
                </option>
              ))}
            </select>
          </div>

          <div>
            <button
              type="button"
              onClick={() => setScannerOpen(true)}
              className="w-full min-h-[44px] inline-flex items-center justify-center gap-2 rounded-xl bg-secondary px-4 text-sm font-bold text-on-secondary shadow-sm hover:bg-secondary-fixed transition-colors cursor-pointer"
            >
              <QrCode className="h-5 w-5" aria-hidden="true" />
              <span>{l("Scan QR", "مسح QR")}</span>
            </button>
          </div>
        </div>

        {lastScannedCode && (
          <div className="rounded-lg bg-surface-container-lowest border border-outline-variant/70 px-3 py-2 text-xs font-mono text-secondary">
            {l("Last Scanned QR:", "آخر كود ممسوح:")} {lastScannedCode}
          </div>
        )}

        {/* Target Picker: Bundle / Slab / Raw Block */}
        <div className="space-y-3 rounded-xl border border-outline-variant/70 bg-surface-container-lowest p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-outline">
              <Package className="h-4 w-4 text-secondary" aria-hidden="true" />
              <span>{l("Target Material", "الخامة / الحزمة المستهدفة")}</span>
            </div>
            <div className="inline-flex rounded-lg border border-outline-variant bg-surface-container p-0.5 text-xs">
              {(["bundle", "slab", "block"] as const).map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => setTargetType(t)}
                  className={`px-3 py-1.5 rounded-md font-semibold transition-colors cursor-pointer ${
                    targetType === t
                      ? "bg-secondary text-on-secondary"
                      : "text-on-surface-variant hover:text-on-surface"
                  }`}
                >
                  {t === "bundle"
                    ? l("Bundle", "حزمة")
                    : t === "slab"
                      ? l("QR Slab", "لوح QR")
                      : l("Raw Block", "بلوك خام")}
                </button>
              ))}
            </div>
          </div>

          {targetType === "bundle" && (
            <div className="space-y-2">
              <select
                aria-label={l("Select Bundle", "اختر الحزمة")}
                value={selectedBundleId}
                onChange={(e) => setSelectedBundleId(e.target.value)}
                className="w-full min-h-[44px] rounded-xl border border-outline-variant bg-surface-container px-3 text-sm text-on-surface font-mono"
              >
                {bundles.length === 0 ? (
                  <option value="">{l("No bundles available", "لا توجد حزم متاحة")}</option>
                ) : (
                  bundles.map((b) => (
                    <option key={b.id} value={String(b.id)}>
                      {b.bundle_code} · {b.stone_name} · {b.slab_count}{" "}
                      {l("slabs", "لوح")} ({fmt(b.area_m2, 1, "m²")}) ·{" "}
                      {l("Grade", "درجة")} {b.grade}
                    </option>
                  ))
                )}
              </select>
              {selectedBundle && (
                <p className="text-xs text-outline font-mono">
                  {l("Stage", "المرحلة")}: {getStageLabel(selectedBundle.current_stage, locale)} ·{" "}
                  {selectedBundle.is_serialized
                    ? l("Serialized QR Slabs", "ألواح مرقمة QR")
                    : l("Bulk Bundle", "حزمة مجمعة")}
                </p>
              )}
            </div>
          )}

          {targetType === "slab" && (
            <select
              aria-label={l("Select QR Slab", "اختر اللوح")}
              value={selectedSlabId}
              onChange={(e) => setSelectedSlabId(e.target.value)}
              className="w-full min-h-[44px] rounded-xl border border-outline-variant bg-surface-container px-3 text-sm text-on-surface font-mono"
            >
              {slabs.length === 0 ? (
                <option value="">{l("No QR slabs available", "لا توجد ألواح QR")}</option>
              ) : (
                slabs.map((s) => (
                  <option key={s.id} value={String(s.id)}>
                    {s.slab_code} · {s.stone_name} · {fmt(s.net_area_m2, 2, "m²")} ·{" "}
                    {l("Grade", "درجة")} {s.grade} ({getStageLabel(s.current_stage, locale)})
                  </option>
                ))
              )}
            </select>
          )}

          {targetType === "block" && (
            <select
              aria-label={l("Select Raw Block", "اختر البلوك الخام")}
              value={selectedBlockId}
              onChange={(e) => setSelectedBlockId(e.target.value)}
              className="w-full min-h-[44px] rounded-xl border border-outline-variant bg-surface-container px-3 text-sm text-on-surface font-mono"
            >
              {blocks.length === 0 ? (
                <option value="">{l("No raw blocks available", "لا توجد بلوكات خام")}</option>
              ) : (
                blocks.map((blk) => (
                  <option key={blk.id} value={String(blk.id)}>
                    {blk.block_code} · {blk.stone_name} ({blk.status})
                  </option>
                ))
              )}
            </select>
          )}
        </div>

        {/* Measurements: Meter Area, Duration, Power, Breakage */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="space-y-1.5">
            <label
              htmlFor="floor-meter-area"
              className="block text-xs font-semibold uppercase tracking-wider text-outline"
            >
              {l("Meter Area (m²)", "مساحة العداد (m²)")}
            </label>
            <input
              id="floor-meter-area"
              type="number"
              step="0.01"
              min="0"
              value={meterAreaM2}
              onChange={(e) => setMeterAreaM2(e.target.value)}
              placeholder={l("e.g. 42.5", "مثال: 42.5")}
              className="w-full min-h-[44px] rounded-xl border border-outline-variant bg-surface-container-lowest px-3 font-mono text-sm text-on-surface"
            />
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="floor-duration"
              className="block text-xs font-semibold uppercase tracking-wider text-outline"
            >
              {l("Duration (hours)", "المدة (ساعات)")}
            </label>
            <input
              id="floor-duration"
              type="number"
              step="0.1"
              min="0"
              required
              value={durationHours}
              onChange={(e) => setDurationHours(e.target.value)}
              className="w-full min-h-[44px] rounded-xl border border-outline-variant bg-surface-container-lowest px-3 font-mono text-sm text-on-surface"
            />
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="floor-power"
              className="block text-xs font-semibold uppercase tracking-wider text-outline"
            >
              {l("Power (kWh)", "الكهرباء (kWh)")}
            </label>
            <input
              id="floor-power"
              type="number"
              step="0.1"
              min="0"
              value={powerKwh}
              onChange={(e) => setPowerKwh(e.target.value)}
              placeholder={l("Optional", "اختياري")}
              className="w-full min-h-[44px] rounded-xl border border-outline-variant bg-surface-container-lowest px-3 font-mono text-sm text-on-surface"
            />
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="floor-breakage"
              className="block text-xs font-semibold uppercase tracking-wider text-outline"
            >
              {l("Breakage Count", "عدد الألواح المكسورة")}
            </label>
            <input
              id="floor-breakage"
              type="number"
              min="0"
              step="1"
              value={brokenCount}
              onChange={(e) => setBrokenCount(e.target.value)}
              className="w-full min-h-[44px] rounded-xl border border-outline-variant bg-surface-container-lowest px-3 font-mono text-sm text-on-surface"
            />
          </div>
        </div>

        {/* Auto-Split Grade Controls */}
        <div className="rounded-xl border border-outline-variant/70 bg-surface-container-lowest p-4 space-y-3">
          <label className="inline-flex items-center gap-2.5 text-sm font-semibold text-on-surface cursor-pointer">
            <input
              type="checkbox"
              checked={autoSplitEnabled}
              onChange={(e) => setAutoSplitEnabled(e.target.checked)}
              className="h-4 w-4 rounded border-outline-variant accent-secondary"
            />
            <Scissors className="h-4 w-4 text-secondary" aria-hidden="true" />
            <span>
              {l(
                "Auto-Split / Re-Grade Output",
                "تقسيم تلقائي / تغيير درجة الجودة"
              )}
            </span>
          </label>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1">
              <label
                htmlFor="floor-split-count"
                className="block text-xs text-outline"
              >
                {l("Slabs to Auto-Split", "عدد الألواح للتقسيم")}
              </label>
              <input
                id="floor-split-count"
                type="number"
                min="1"
                step="1"
                disabled={!autoSplitEnabled}
                value={autoSplitSlabs}
                onChange={(e) => setAutoSplitSlabs(e.target.value)}
                className="w-full min-h-[44px] rounded-xl border border-outline-variant bg-surface-container px-3 font-mono text-sm text-on-surface disabled:opacity-50"
              />
            </div>

            <div className="space-y-1">
              <label
                htmlFor="floor-split-grade"
                className="block text-xs text-outline"
              >
                {l("New Grade", "الدرجة الجديدة")}
              </label>
              <select
                id="floor-split-grade"
                disabled={!autoSplitEnabled}
                value={autoSplitGrade}
                onChange={(e) => setAutoSplitGrade(e.target.value as SlabGrade)}
                className="w-full min-h-[44px] rounded-xl border border-outline-variant bg-surface-container px-3 text-sm text-on-surface disabled:opacity-50"
              >
                {SLAB_GRADES.map((g) => (
                  <option key={g} value={g}>
                    {l(`Grade ${g}`, `درجة ${g}`)}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </div>

        {/* Consumables Picker */}
        <div className="rounded-xl border border-outline-variant/70 bg-surface-container-lowest p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-xs font-semibold uppercase tracking-wider text-outline">
                {l("Stage Consumables", "مستهلكات المرحلة")}
              </h3>
              <label className="mt-1 inline-flex items-center gap-2 text-xs text-on-surface-variant cursor-pointer">
                <input
                  type="checkbox"
                  checked={autoDeductInventory}
                  onChange={(e) => setAutoDeductInventory(e.target.checked)}
                  className="h-3.5 w-3.5 accent-secondary"
                />
                <span>
                  {l(
                    "Auto-deduct from Inventory",
                    "خصم تلقائي من المخزون"
                  )}
                </span>
              </label>
            </div>

            <button
              type="button"
              onClick={addConsumableRow}
              disabled={inventoryItems.length === 0}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-outline-variant bg-surface-container px-3 text-xs font-semibold text-on-surface hover:border-secondary disabled:opacity-50 cursor-pointer"
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{l("Add Consumable", "إضافة مستهلك")}</span>
            </button>
          </div>

          {consumables.length === 0 ? (
            <p className="text-xs text-outline">
              {l("No consumables added.", "لم تتم إضافة مستهلكات.")}
            </p>
          ) : (
            <div className="space-y-2">
              {consumables.map((row, idx) => (
                <div
                  key={`${row.inventory_item_id}-${idx}`}
                  className="grid grid-cols-1 sm:grid-cols-[1fr_140px_44px] gap-2 items-center"
                >
                  <select
                    aria-label={l("Consumable Item", "الصنف المستهلك")}
                    value={row.inventory_item_id}
                    onChange={(e) =>
                      updateConsumableRow(idx, {
                        inventory_item_id: Number(e.target.value),
                      })
                    }
                    className="min-h-[44px] rounded-xl border border-outline-variant bg-surface-container px-3 text-xs text-on-surface"
                  >
                    {inventoryItems.map((it) => (
                      <option key={it.id} value={it.id}>
                        {it.name} ({it.item_code}) · {fmt(it.stock_qty, 1, it.unit)} · {currencySymbol}
                        {fmt(it.unit_cost, 2)}
                      </option>
                    ))}
                  </select>

                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    aria-label={l("Quantity Used", "الكمية المستخدمة")}
                    value={row.qty_used}
                    onChange={(e) =>
                      updateConsumableRow(idx, { qty_used: e.target.value })
                    }
                    className="min-h-[44px] rounded-xl border border-outline-variant bg-surface-container px-3 font-mono text-xs text-on-surface"
                  />

                  <button
                    type="button"
                    onClick={() => removeConsumableRow(idx)}
                    aria-label={l("Remove consumable", "حذف المستهلك")}
                    className="min-h-[44px] inline-flex items-center justify-center rounded-xl border border-error/30 bg-error/10 text-error hover:bg-error/20 cursor-pointer"
                  >
                    <Trash2 className="h-4 w-4" aria-hidden="true" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Notes & Submit */}
        <div className="flex flex-col sm:flex-row gap-3 items-stretch sm:items-end">
          <div className="flex-1 space-y-1.5">
            <label
              htmlFor="floor-notes"
              className="block text-xs font-semibold uppercase tracking-wider text-outline"
            >
              {l("Operator Notes", "ملاحظات المشغّل")}
            </label>
            <input
              id="floor-notes"
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder={l(
                "Optional batch notes or quality remarks...",
                "ملاحظات اختيارية حول الدفعة أو الجودة..."
              )}
              className="w-full min-h-[44px] rounded-xl border border-outline-variant bg-surface-container-lowest px-3 text-sm text-on-surface"
            />
          </div>

          <button
            type="submit"
            disabled={isPending}
            className="min-h-[48px] inline-flex items-center justify-center gap-2 rounded-xl bg-tertiary px-6 text-sm font-bold text-on-tertiary shadow-md hover:opacity-95 disabled:opacity-50 cursor-pointer"
          >
            <CheckCircle2 className="h-5 w-5" aria-hidden="true" />
            <span>
              {isPending
                ? l("Recording...", "جارٍ التسجيل...")
                : l("Complete Stage Run", "إتمام وتسجيل المرحلة")}
            </span>
          </button>
        </div>
      </form>

      <QrScannerModal
        open={scannerOpen}
        onClose={() => setScannerOpen(false)}
        onScan={handleQrScanned}
        title={l("Scan Bundle, Slab, or Block QR", "مسح كود الحزمة أو اللوح أو البلوك")}
      />
    </div>
  );
}

export default FloorTerminalClient;
