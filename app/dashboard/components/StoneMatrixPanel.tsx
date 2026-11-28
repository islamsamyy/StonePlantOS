"use client";

import { useMemo, useState } from "react";
import type { StoneMatrixRow } from "@/lib/analytics/stone-matrix";
import { formatMoney, type KpiConfig, type LocalizationConfig } from "@/lib/platform-config";
import { useLocale } from "@/app/components/LocaleProvider";

type SortKey = "totalAreaM2" | "speedM2H" | "wirePerM2" | "costPerM2" | "marginPerM2";

export default function StoneMatrixPanel({
  rows,
  kpiConfig,
  loc,
}: {
  rows: StoneMatrixRow[];
  kpiConfig: KpiConfig;
  loc: LocalizationConfig;
}) {
  const { l } = useLocale();
  const [selectedThickness, setSelectedThickness] = useState<number | "all">("all");
  const [sortKey, setSortKey] = useState<SortKey>("totalAreaM2");

  const thicknesses = useMemo(() => {
    const set = new Set(rows.map((r) => r.thicknessMm));
    return Array.from(set).sort((a, b) => a - b);
  }, [rows]);

  const filtered = useMemo(() => {
    const base =
      selectedThickness === "all"
        ? rows
        : rows.filter((r) => r.thicknessMm === selectedThickness);
    return [...base].sort((a, b) => (b[sortKey] ?? -999999) - (a[sortKey] ?? -999999));
  }, [rows, selectedThickness, sortKey]);

  return (
    <section className="bg-surface-container rounded-xl p-space-md border border-outline-variant/60 space-y-4">
      <div className="flex items-start justify-between flex-wrap gap-3">
        <div>
          <h2 className="font-headline-sm text-headline-sm text-on-surface font-semibold">
            {l(
              "Stone-Type × Thickness Performance Matrix",
              "مصفوفة أداء أنواع الحجر × السماكة"
            )}
          </h2>
          <p className="font-mono text-[11px] text-outline mt-0.5">
            {l(
              "Cutting speed (m²/h), diamond wire wear (m/m²), energy (kWh/m²), full cost/m², and block recovery segmented by material and slab thickness.",
              "سرعة النشر (m²/h)، استهلاك السلك (m/m²)، الطاقة (kWh/m²)، التكلفة الكلية/m²، ومعدل استخلاص الكتلة مصنفة حسب نوع الرخام والسماكة."
            )}
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <div className="inline-flex rounded-lg bg-surface-container-lowest p-1 border border-outline-variant/60 gap-1">
            <button
              type="button"
              onClick={() => setSelectedThickness("all")}
              className={`px-2.5 py-1 rounded text-xs font-mono font-semibold cursor-pointer ${
                selectedThickness === "all"
                  ? "bg-secondary text-on-secondary"
                  : "text-on-surface-variant hover:text-on-surface"
              }`}
            >
              {l("All", "الكل")}
            </button>
            {thicknesses.map((th) => (
              <button
                key={th}
                type="button"
                onClick={() => setSelectedThickness(th)}
                className={`px-2.5 py-1 rounded text-xs font-mono font-semibold cursor-pointer ${
                  selectedThickness === th
                    ? "bg-secondary text-on-secondary"
                    : "text-on-surface-variant hover:text-on-surface"
                }`}
              >
                {th} mm
              </button>
            ))}
          </div>

          <select
            aria-label={l("Sort matrix by", "ترتيب المصفوفة حسب")}
            value={sortKey}
            onChange={(e) => setSortKey(e.target.value as SortKey)}
            className="bg-surface-container-lowest border border-outline-variant rounded-lg px-2.5 py-1.5 text-xs font-mono text-on-surface"
          >
            <option value="totalAreaM2">{l("Sort: Area (m²)", "ترتيب: المساحة")}</option>
            <option value="speedM2H">{l("Sort: Speed (m²/h)", "ترتيب: السرعة")}</option>
            <option value="wirePerM2">{l("Sort: Wire (m/m²)", "ترتيب: استهلاك السلك")}</option>
            <option value="costPerM2">{l("Sort: Cost / m²", "ترتيب: التكلفة / m²")}</option>
            <option value="marginPerM2">{l("Sort: Margin / m²", "ترتيب: الهامش / m²")}</option>
          </select>
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="py-8 text-center text-sm text-outline bg-surface-container-lowest rounded-lg border border-outline-variant/40">
          {l("No stone-thickness records available yet.", "لا توجد سجلات حجر وسماكة متاحة حالياً.")}
        </div>
      ) : (
        <div className="overflow-x-auto rounded-lg bg-surface-container-lowest border border-outline-variant/40">
          <table className="w-full text-start border-collapse text-xs font-mono">
            <thead>
              <tr className="bg-surface-container-low text-outline text-[10px] uppercase tracking-wider">
                <th className="px-3 py-2.5 text-start">{l("Stone Variety", "نوع الحجر")}</th>
                <th className="px-2.5 py-2.5 text-center">{l("Thick", "السماكة")}</th>
                <th className="px-2.5 py-2.5 text-center">{l("Hardness", "الصلابة")}</th>
                <th className="px-2.5 py-2.5 text-end">{l("Ops / Area", "عمليات / مساحة")}</th>
                <th className="px-2.5 py-2.5 text-end">{l("Speed (m²/h)", "السرعة")}</th>
                <th className="px-2.5 py-2.5 text-end">{l("Wire (m/m²)", "السلك")}</th>
                <th className="px-2.5 py-2.5 text-end">{l("Power (kWh/m²)", "الطاقة")}</th>
                <th className="px-2.5 py-2.5 text-end">{l("Cost / m²", "التكلفة / m²")}</th>
                <th className="px-2.5 py-2.5 text-end">{l("Margin / m²", "الهامش / m²")}</th>
                <th className="px-2.5 py-2.5 text-end">{l("Yield (m²/m³)", "الاستخلاص")}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-outline-variant/30">
              {filtered.map((r) => {
                const speedGood =
                  r.speedM2H !== null && r.speedM2H >= kpiConfig.target_rate_m2_h;
                const wireWarn =
                  r.wirePerM2 !== null && r.wirePerM2 > kpiConfig.max_wire_per_m2;
                const costWarn =
                  r.costPerM2 !== null && r.costPerM2 > kpiConfig.max_cost_per_m2;

                return (
                  <tr key={r.key} className="hover:bg-surface-container-high/35">
                    <td className="px-3 py-2.5 font-sans font-semibold text-on-surface">
                      {r.stoneName}
                    </td>
                    <td className="px-2.5 py-2.5 text-center">
                      <span className="px-2 py-0.5 rounded bg-secondary/15 text-secondary font-bold">
                        {r.thicknessMm} mm
                      </span>
                    </td>
                    <td className="px-2.5 py-2.5 text-center text-on-surface-variant">
                      {r.hardness !== null ? `${r.hardness}/10` : "—"}
                    </td>
                    <td className="px-2.5 py-2.5 text-end">
                      <span className="text-on-surface font-semibold">
                        {r.totalAreaM2.toFixed(1)} m²
                      </span>
                      <span className="text-outline text-[10px] block">
                        {r.opsCount} {l("ops", "عملية")} · {r.totalSlabs} {l("slabs", "لوح")}
                      </span>
                    </td>
                    <td
                      className={`px-2.5 py-2.5 text-end font-bold ${
                        r.speedM2H === null
                          ? "text-outline"
                          : speedGood
                            ? "text-tertiary bg-tertiary/8"
                            : "text-warning bg-warning/8"
                      }`}
                    >
                      {r.speedM2H !== null ? r.speedM2H.toFixed(2) : "—"}
                    </td>
                    <td
                      className={`px-2.5 py-2.5 text-end font-bold ${
                        r.wirePerM2 === null
                          ? "text-outline"
                          : wireWarn
                            ? "text-error bg-error/8"
                            : "text-tertiary"
                      }`}
                    >
                      {r.wirePerM2 !== null ? r.wirePerM2.toFixed(2) : "—"}
                    </td>
                    <td className="px-2.5 py-2.5 text-end text-on-surface">
                      {r.kwhPerM2 !== null ? r.kwhPerM2.toFixed(2) : "—"}
                    </td>
                    <td
                      className={`px-2.5 py-2.5 text-end font-semibold ${
                        costWarn ? "text-error bg-error/8" : "text-on-surface"
                      }`}
                    >
                      {formatMoney(r.costPerM2, loc)}
                    </td>
                    <td
                      className={`px-2.5 py-2.5 text-end font-bold ${
                        r.marginPerM2 === null
                          ? "text-outline"
                          : r.marginPerM2 >= 0
                            ? "text-tertiary"
                            : "text-error"
                      }`}
                    >
                      {formatMoney(r.marginPerM2, loc)}
                    </td>
                    <td className="px-2.5 py-2.5 text-end text-on-surface-variant">
                      {r.blockYieldM2PerM3 !== null
                        ? r.blockYieldM2PerM3.toFixed(1)
                        : "—"}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
