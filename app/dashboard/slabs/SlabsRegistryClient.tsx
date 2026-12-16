"use client";

import React, { useMemo, useState } from "react";
import { QrCode, Search, X } from "lucide-react";
import { useLocale } from "../../components/LocaleProvider";
import {
  QrScannerModal,
  normalizeScannedQrCode,
} from "../../components/QrScannerModal";
import {
  QrLabelSheet,
  type QrLabelItem,
} from "../../components/QrLabelSheet";
import { fmt, fmtInt } from "../../../lib/kpi";
import type { LocalizationConfig } from "../../../lib/platform-config";
import { getStageLabel } from "../../../lib/stoneplant";

export interface SlabCostKpiRow {
  slab_id: number;
  slab_code: string;
  bundle_id: number;
  bundle_code: string;
  slab_index: number;
  stone_id: number | null;
  stone_name: string;
  net_length_mm: number | null;
  net_width_mm: number | null;
  thickness_mm: number | null;
  net_area_m2: number | null;
  grade: string;
  current_stage: string;
  status: string;
  total_accumulated_cost: number | null;
  effective_cost_per_m2: number | null;
}

export interface SlabsRegistryClientProps {
  slabs: SlabCostKpiRow[];
  loc: LocalizationConfig;
}

export function SlabsRegistryClient({ slabs, loc }: SlabsRegistryClientProps) {
  const { locale, l, dir } = useLocale();
  const [query, setQuery] = useState("");
  const [gradeFilter, setGradeFilter] = useState("ALL");
  const [stageFilter, setStageFilter] = useState("ALL");
  const [scannerOpen, setScannerOpen] = useState(false);
  const [selectedIds, setSelectedIds] = useState<number[]>(() =>
    slabs.slice(0, 12).map((s) => s.slab_id)
  );

  const uniqueStages = useMemo(
    () => Array.from(new Set(slabs.map((s) => s.current_stage))).sort(),
    [slabs]
  );

  const filteredSlabs = useMemo(() => {
    const q = query.trim().toLowerCase();
    return slabs.filter((s) => {
      if (gradeFilter !== "ALL" && s.grade !== gradeFilter) return false;
      if (stageFilter !== "ALL" && s.current_stage !== stageFilter) return false;
      if (q) {
        const hit =
          s.slab_code.toLowerCase().includes(q) ||
          s.bundle_code.toLowerCase().includes(q) ||
          s.stone_name.toLowerCase().includes(q);
        if (!hit) return false;
      }
      return true;
    });
  }, [slabs, query, gradeFilter, stageFilter]);

  const selectedSet = useMemo(() => new Set(selectedIds), [selectedIds]);

  const labelItems: QrLabelItem[] = useMemo(
    () =>
      filteredSlabs
        .filter((s) => selectedSet.has(s.slab_id))
        .map((s) => ({
          code: s.slab_code,
          title: `${s.stone_name} · ${l("Grade", "درجة")} ${s.grade}`,
          subtitle: `${s.bundle_code} · ${fmt(s.net_area_m2, 2, "m²")} · ${getStageLabel(s.current_stage, locale)}`,
        })),
    [filteredSlabs, selectedSet, l, locale]
  );

  const toggleSlabSelection = (id: number) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const selectAllFiltered = () => {
    setSelectedIds(filteredSlabs.map((s) => s.slab_id));
  };

  const clearSelection = () => {
    setSelectedIds([]);
  };

  const handleQrScan = (rawCode: string) => {
    const normalized = normalizeScannedQrCode(rawCode);
    setQuery(normalized);
    setScannerOpen(false);
  };

  return (
    <div dir={dir} className="space-y-space-lg">
      {/* Filter & QR Scan Toolbar */}
      <div className="print:hidden rounded-2xl border border-outline-variant bg-surface-container p-4 flex flex-wrap items-center gap-3">
        <div className="relative flex-1 min-w-[220px]">
          <Search
            className="h-4 w-4 text-outline absolute start-3 top-1/2 -translate-y-1/2 pointer-events-none"
            aria-hidden="true"
          />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={l(
              "Filter by slab QR code, bundle, or stone...",
              "تصفية بكود اللوح QR أو الحزمة أو الحجر..."
            )}
            className="w-full min-h-[40px] rounded-xl border border-outline-variant bg-surface-container-lowest ps-9 pe-8 text-sm text-on-surface"
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery("")}
              aria-label={l("Clear filter", "مسح التصفية")}
              className="absolute end-2.5 top-1/2 -translate-y-1/2 text-outline hover:text-on-surface cursor-pointer"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          )}
        </div>

        <button
          type="button"
          onClick={() => setScannerOpen(true)}
          className="min-h-[40px] inline-flex items-center gap-2 rounded-xl bg-secondary px-4 text-xs font-bold text-on-secondary hover:bg-secondary-fixed cursor-pointer"
        >
          <QrCode className="h-4 w-4" aria-hidden="true" />
          <span>{l("Scan QR Filter", "مسح QR للتصفية")}</span>
        </button>

        <select
          aria-label={l("Grade Filter", "تصفية الدرجة")}
          value={gradeFilter}
          onChange={(e) => setGradeFilter(e.target.value)}
          className="min-h-[40px] rounded-xl border border-outline-variant bg-surface-container-lowest px-3 text-xs text-on-surface"
        >
          <option value="ALL">{l("All Grades", "كل الدرجات")}</option>
          {["A", "B", "C", "reject", "broken"].map((g) => (
            <option key={g} value={g}>
              {l(`Grade ${g}`, `درجة ${g}`)}
            </option>
          ))}
        </select>

        <select
          aria-label={l("Stage Filter", "تصفية المرحلة")}
          value={stageFilter}
          onChange={(e) => setStageFilter(e.target.value)}
          className="min-h-[40px] rounded-xl border border-outline-variant bg-surface-container-lowest px-3 text-xs text-on-surface"
        >
          <option value="ALL">{l("All Stages", "كل المراحل")}</option>
          {uniqueStages.map((st) => (
            <option key={st} value={st}>
              {getStageLabel(st, locale)}
            </option>
          ))}
        </select>

        <div className="flex items-center gap-2 ms-auto">
          <button
            type="button"
            onClick={selectAllFiltered}
            className="min-h-[36px] rounded-lg border border-outline-variant bg-surface-container-lowest px-3 text-xs font-medium text-on-surface hover:border-secondary cursor-pointer"
          >
            {l("Select Filtered", "تحديد الكل")}
          </button>
          <button
            type="button"
            onClick={clearSelection}
            className="min-h-[36px] rounded-lg border border-outline-variant bg-surface-container-lowest px-3 text-xs font-medium text-outline hover:text-on-surface cursor-pointer"
          >
            {l("Clear", "مسح")}
          </button>
        </div>
      </div>

      {/* Slabs Cost & Traceability Table */}
      <div className="print:hidden rounded-2xl border border-outline-variant bg-surface-container overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-xs text-start">
            <thead className="bg-surface-container-high/70 border-b border-outline-variant text-[10px] uppercase tracking-wider text-outline">
              <tr>
                <th className="px-3 py-3 text-center w-10">{l("QR", "QR")}</th>
                <th className="px-3 py-3 text-start">{l("Slab Code", "كود اللوح")}</th>
                <th className="px-3 py-3 text-start">{l("Bundle", "الحزمة")}</th>
                <th className="px-3 py-3 text-start">{l("Stone", "الحجر")}</th>
                <th className="px-3 py-3 text-end">{l("Net Dims (mm)", "الأبعاد الصافية (mm)")}</th>
                <th className="px-3 py-3 text-end">{l("Net Area", "المساحة الصافية")}</th>
                <th className="px-3 py-3 text-center">{l("Grade", "الدرجة")}</th>
                <th className="px-3 py-3 text-start">{l("Stage", "المرحلة")}</th>
                <th className="px-3 py-3 text-end">
                  {l(`Accum. Cost (${loc.currency_symbol})`, `التكلفة المتراكمة (${loc.currency_symbol})`)}
                </th>
                <th className="px-3 py-3 text-end">
                  {l(`Cost / m² (${loc.currency_symbol})`, `التكلفة / m² (${loc.currency_symbol})`)}
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-outline-variant/40">
              {filteredSlabs.length === 0 ? (
                <tr>
                  <td
                    colSpan={10}
                    className="px-4 py-10 text-center text-sm text-outline"
                  >
                    {l(
                      "No serialized QR slabs match the current filters.",
                      "لا توجد ألواح QR مطابقة لعوامل التصفية الحالية."
                    )}
                  </td>
                </tr>
              ) : (
                filteredSlabs.map((slab) => (
                  <tr
                    key={slab.slab_id}
                    className="hover:bg-surface-container-lowest/60 transition-colors"
                  >
                    <td className="px-3 py-2.5 text-center">
                      <input
                        type="checkbox"
                        aria-label={`Select ${slab.slab_code}`}
                        checked={selectedSet.has(slab.slab_id)}
                        onChange={() => toggleSlabSelection(slab.slab_id)}
                        className="h-4 w-4 accent-secondary cursor-pointer"
                      />
                    </td>
                    <td className="px-3 py-2.5 font-mono font-bold text-secondary" dir="ltr">
                      {slab.slab_code}
                    </td>
                    <td className="px-3 py-2.5 font-mono text-on-surface-variant" dir="ltr">
                      {slab.bundle_code}
                    </td>
                    <td className="px-3 py-2.5 font-medium text-on-surface">
                      {slab.stone_name}
                    </td>
                    <td className="px-3 py-2.5 text-end font-mono text-on-surface-variant" dir="ltr">
                      {fmtInt(slab.net_length_mm)} × {fmtInt(slab.net_width_mm)} ×{" "}
                      {fmtInt(slab.thickness_mm)}
                    </td>
                    <td className="px-3 py-2.5 text-end font-mono text-on-surface" dir="ltr">
                      {fmt(slab.net_area_m2, 2, "m²")}
                    </td>
                    <td className="px-3 py-2.5 text-center">
                      <span className="inline-flex rounded-full border border-outline-variant bg-surface-container-lowest px-2 py-0.5 font-mono text-[11px] font-bold">
                        {slab.grade}
                      </span>
                    </td>
                    <td className="px-3 py-2.5 text-on-surface-variant font-medium">
                      {getStageLabel(slab.current_stage, locale)}
                    </td>
                    <td className="px-3 py-2.5 text-end font-mono text-on-surface" dir="ltr">
                      {fmt(slab.total_accumulated_cost, 2)}
                    </td>
                    <td className="px-3 py-2.5 text-end font-mono font-bold text-tertiary" dir="ltr">
                      {fmt(slab.effective_cost_per_m2, 2)}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Printable QR Label Sheet */}
      <QrLabelSheet items={labelItems} />

      <QrScannerModal
        open={scannerOpen}
        onClose={() => setScannerOpen(false)}
        onScan={handleQrScan}
        title={l("Scan Slab QR Code", "مسح كود اللوح QR")}
      />
    </div>
  );
}

export default SlabsRegistryClient;
