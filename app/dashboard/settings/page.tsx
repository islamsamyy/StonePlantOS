export const metadata = {
  title: "Factory Settings & Algorithm Calibration | WireCut OS",
  description: "Reversal overhead factors, slab slicing constants, telemetry down-sampling intervals, and factory parameters",
};

export default function SettingsPage() {
  return (
    <div className="p-space-lg space-y-space-lg max-w-[1720px] mx-auto w-full">
      {/* Header Banner */}
      <div className="bg-surface-container-low rounded-xl p-space-md flex flex-wrap items-center justify-between gap-space-md border border-outline-variant/60">
        <div className="flex items-center gap-space-md min-w-0">
          <div className="w-10 h-10 rounded-lg bg-surface-container-highest flex items-center justify-center shrink-0 text-secondary">
            <span className="material-symbols-outlined text-[24px]">settings</span>
          </div>
          <div>
            <div className="flex items-center gap-space-sm flex-wrap">
              <h1 className="font-headline-md text-headline-md text-on-surface tracking-tight font-semibold">
                Factory Settings &amp; KPI Calibration
              </h1>
              <span className="px-2 py-0.5 rounded-full bg-surface-container-high text-outline font-label-sm text-[10px] tracking-wider uppercase font-bold">
                SYSTEM CONFIG (settings table)
              </span>
            </div>
            <p className="font-body-sm text-body-sm text-outline mt-0.5">
              Authoritative parameters from AGENTS22.md §5: slab factors, reversal overhead, telemetry down-sampling, and database connections.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-space-sm">
          <button className="px-space-sm py-1.5 rounded bg-surface-container hover:bg-surface-container-high text-on-surface font-label-sm text-label-sm uppercase flex items-center gap-1 transition-colors">
            <span className="material-symbols-outlined text-[15px]">restart_alt</span>
            Reset Defaults
          </button>
          <button className="px-space-sm py-1.5 rounded bg-secondary text-on-secondary font-label-sm text-label-sm uppercase font-semibold flex items-center gap-1 hover:bg-secondary-fixed transition-colors">
            <span className="material-symbols-outlined text-[15px]">save</span>
            Save Calibration
          </button>
        </div>
      </div>

      {/* Settings Grid */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-space-md">
        {/* Core Mathematical Factors (AGENTS22.md §5) */}
        <div className="bg-surface-container rounded-xl p-space-md border border-outline-variant/60 space-y-space-md">
          <div className="flex items-center gap-2 pb-2 border-b border-outline-variant/40">
            <span className="material-symbols-outlined text-secondary text-[20px]">calculate</span>
            <h2 className="font-headline-sm text-headline-sm text-on-surface font-semibold">
              KPI Mathematical Constants (settings table)
            </h2>
          </div>

          <div className="space-y-4 text-body-sm">
            <div>
              <label className="font-label-sm text-[11px] uppercase text-outline block mb-1">
                Slab Factor (slab_factor)
              </label>
              <div className="flex items-center gap-3">
                <input
                  type="number"
                  defaultValue={53}
                  className="w-32 bg-surface-container-lowest border border-outline-variant rounded px-3 py-1.5 font-mono text-on-surface text-body-sm focus:border-secondary focus:outline-none"
                />
                <span className="text-[12px] text-outline">
                  Slices per metre of block width in factory workbook (Area = L×W×H × factor / 10⁹)
                </span>
              </div>
            </div>

            <div>
              <label className="font-label-sm text-[11px] uppercase text-outline block mb-1">
                Reversal Overhead (reversal_overhead_min)
              </label>
              <div className="flex items-center gap-3">
                <input
                  type="number"
                  step="0.05"
                  defaultValue={0.2}
                  className="w-32 bg-surface-container-lowest border border-outline-variant rounded px-3 py-1.5 font-mono text-on-surface text-body-sm focus:border-secondary focus:outline-none"
                />
                <span className="text-[12px] text-outline">
                  Minutes added per cycle for direction reversals (From A1 to A2 / A2 to A1)
                </span>
              </div>
            </div>

            <div>
              <label className="font-label-sm text-[11px] uppercase text-outline block mb-1">
                Telemetry Storage Down-Sample Interval
              </label>
              <div className="flex items-center gap-3">
                <select
                  defaultValue="60"
                  className="w-32 bg-surface-container-lowest border border-outline-variant rounded px-3 py-1.5 font-mono text-on-surface text-body-sm focus:border-secondary focus:outline-none"
                >
                  <option value="10">10 seconds</option>
                  <option value="30">30 seconds</option>
                  <option value="60">60 seconds (Default)</option>
                  <option value="120">120 seconds</option>
                </select>
                <span className="text-[12px] text-outline">
                  Mean per bucket down-sampling (AGENTS22.md §5 &amp; §10.7) to prevent DB bloat
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* Plant Operational Boundaries */}
        <div className="bg-surface-container rounded-xl p-space-md border border-outline-variant/60 space-y-space-md">
          <div className="flex items-center gap-2 pb-2 border-b border-outline-variant/40">
            <span className="material-symbols-outlined text-secondary text-[20px]">tune</span>
            <h2 className="font-headline-sm text-headline-sm text-on-surface font-semibold">
              Thresholds &amp; Anomaly Alarm Boundaries
            </h2>
          </div>

          <div className="space-y-4 text-body-sm">
            <div>
              <label className="font-label-sm text-[11px] uppercase text-outline block mb-1">
                Diamond Wire Retirement Caliper (mm)
              </label>
              <div className="flex items-center gap-3">
                <input
                  type="number"
                  step="0.05"
                  defaultValue={5.80}
                  className="w-32 bg-surface-container-lowest border border-outline-variant rounded px-3 py-1.5 font-mono text-on-surface text-body-sm focus:border-secondary focus:outline-none"
                />
                <span className="text-[12px] text-outline">
                  Wires with bead diameter below this limit automatically transition to RETIRED
                </span>
              </div>
            </div>

            <div>
              <label className="font-label-sm text-[11px] uppercase text-outline block mb-1">
                Peak Demand Capacity Ceiling (kW)
              </label>
              <div className="flex items-center gap-3">
                <input
                  type="number"
                  defaultValue={600}
                  className="w-32 bg-surface-container-lowest border border-outline-variant rounded px-3 py-1.5 font-mono text-on-surface text-body-sm focus:border-secondary focus:outline-none"
                />
                <span className="text-[12px] text-outline">
                  Contractual ceiling for Cairo Helwan substation load-shedding warning trigger
                </span>
              </div>
            </div>

            <div>
              <label className="font-label-sm text-[11px] uppercase text-outline block mb-1">
                Bearing Temperature Trip Point (°C)
              </label>
              <div className="flex items-center gap-3">
                <input
                  type="number"
                  defaultValue={65.0}
                  className="w-32 bg-surface-container-lowest border border-outline-variant rounded px-3 py-1.5 font-mono text-on-surface text-body-sm focus:border-secondary focus:outline-none"
                />
                <span className="text-[12px] text-outline">
                  Main 1–4 motor bearing temperature trip threshold
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
