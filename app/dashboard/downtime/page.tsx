export const metadata = {
  title: "Downtime Analytics & Gantt Timeline | WireCut OS",
  description: "Machine gap analysis, block setup changeovers, diamond wire stringing downtime, and MTBF / MTTR metrics",
};

export default function DowntimePage() {
  const downtimeEvents = [
    {
      id: "DT-441",
      saw: "Saw #01 (DF2000)",
      category: "Blade / Wire Reversal",
      start: "2024-10-31 04:15",
      end: "2024-10-31 04:45",
      duration: "30 min",
      impact: "Planned Overhead (0.2h factor)",
      operator: "A. Mostafa",
      reason: "Wire direction switched from A1 to A2 at step 6",
      status: "APPROVED",
      statusColor: "text-tertiary bg-tertiary/10",
    },
    {
      id: "DT-440",
      saw: "Saw #02 (GM72)",
      category: "Block Positioning",
      start: "2024-10-30 22:30",
      end: "2024-10-30 23:15",
      duration: "45 min",
      impact: "Normal Changeover",
      operator: "M. Reda",
      reason: "Crane positioning of 28-tonne Volakas White raw block",
      status: "APPROVED",
      statusColor: "text-tertiary bg-tertiary/10",
    },
    {
      id: "DT-439",
      saw: "Saw #06 (DF2000)",
      category: "Unplanned Hydraulic Check",
      start: "2024-10-30 14:10",
      end: "2024-10-30 15:40",
      duration: "1h 30m",
      impact: "Critical Deviation Stop",
      operator: "H. El-Sayed",
      reason: "High bearing temperature on Flywheel 2 + hydraulic clamp check",
      status: "MAINTENANCE FLAGGED",
      statusColor: "text-error bg-error/10",
    },
    {
      id: "DT-438",
      saw: "Saw #04 (Simec)",
      category: "Diamond Wire Stringing",
      start: "2024-10-30 08:00",
      end: "2024-10-30 10:15",
      duration: "2h 15m",
      impact: "Full Wire Loop Replacement",
      operator: "T. Mansour",
      reason: "Retirement of wire set BL60LF240812 after 142,000 m² cut",
      status: "ROUTINE",
      statusColor: "text-secondary bg-secondary/10",
    },
  ];

  return (
    <div className="p-space-lg space-y-space-lg max-w-[1720px] mx-auto w-full">
      {/* Header Banner */}
      <div className="bg-surface-container-low rounded-xl p-space-md flex flex-wrap items-center justify-between gap-space-md border border-outline-variant/60">
        <div className="flex items-center gap-space-md min-w-0">
          <div className="w-10 h-10 rounded-lg bg-surface-container-highest flex items-center justify-center shrink-0 text-warning">
            <span className="material-symbols-outlined text-[24px]">timer_off</span>
          </div>
          <div>
            <div className="flex items-center gap-space-sm flex-wrap">
              <h1 className="font-headline-md text-headline-md text-on-surface tracking-tight font-semibold">
                Downtime Analytics &amp; Changeover Timeline
              </h1>
              <span className="px-2 py-0.5 rounded-full bg-surface-container-high text-on-surface font-label-sm text-[10px] tracking-wider uppercase font-bold">
                MTBF 342h • MTTR 42m
              </span>
            </div>
            <p className="font-body-sm text-body-sm text-outline mt-0.5">
              Gaps between operations, block mounting changeover, diamond wire reversals, and unassigned downtime analysis.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-space-sm">
          <button className="px-space-sm py-1.5 rounded bg-surface-container hover:bg-surface-container-high text-on-surface font-label-sm text-label-sm uppercase flex items-center gap-1 transition-colors">
            <span className="material-symbols-outlined text-[15px]">tune</span>
            Downtime Thresholds
          </button>
          <button className="px-space-sm py-1.5 rounded bg-secondary text-on-secondary font-label-sm text-label-sm uppercase font-semibold flex items-center gap-1 hover:bg-secondary-fixed transition-colors">
            <span className="material-symbols-outlined text-[15px]">add</span>
            Log Downtime Reason
          </button>
        </div>
      </div>

      {/* KPI Blocks */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-space-sm">
        <div className="bg-surface-container rounded-lg p-space-sm border border-outline-variant/60">
          <span className="font-label-sm text-[10px] uppercase text-outline">Mean Downtime Between Ops</span>
          <div className="font-data-display text-data-display text-on-surface font-bold mt-1">
            38.4 <span className="text-[14px] font-normal text-on-surface-variant">min</span>
          </div>
          <span className="font-mono text-[11px] text-tertiary mt-1">-6.2 min vs September Avg</span>
        </div>

        <div className="bg-surface-container rounded-lg p-space-sm border border-outline-variant/60">
          <span className="font-label-sm text-[10px] uppercase text-outline">Total Plant Utilization</span>
          <div className="font-data-display text-data-display text-tertiary font-bold mt-1">
            91.4%
          </div>
          <span className="font-mono text-[11px] text-outline mt-1">2,140 Operating Hours MTD</span>
        </div>

        <div className="bg-surface-container rounded-lg p-space-sm border border-outline-variant/60">
          <span className="font-label-sm text-[10px] uppercase text-outline">Unplanned Breakdowns</span>
          <div className="font-data-display text-data-display text-error font-bold mt-1">
            3h 12m
          </div>
          <span className="font-mono text-[11px] text-error/80 mt-1">Saw #06 Flywheel Vibration</span>
        </div>

        <div className="bg-surface-container rounded-lg p-space-sm border border-outline-variant/60">
          <span className="font-label-sm text-[10px] uppercase text-outline">Reversal Overhead Factor</span>
          <div className="font-data-display text-data-display text-secondary font-bold mt-1">
            0.2 <span className="text-[14px] font-normal text-on-surface-variant">h / cycle</span>
          </div>
          <span className="font-mono text-[11px] text-outline mt-1">AGENTS22.md §5 standard</span>
        </div>
      </div>

      {/* Downtime Events Ledger */}
      <div className="bg-surface-container rounded-xl p-space-md border border-outline-variant/60 space-y-space-md">
        <div className="flex items-center justify-between pb-1">
          <h2 className="font-headline-sm text-headline-sm text-on-surface font-semibold">
            Downtime &amp; Changeover Event Log
          </h2>
          <span className="font-mono text-[11px] text-outline">
            Negative overlaps flagged as data errors; non-negative gaps tracked in KPI averages
          </span>
        </div>

        <div className="overflow-x-auto rounded-lg bg-surface-container-lowest">
          <table className="w-full text-left border-collapse text-body-sm">
            <thead>
              <tr className="bg-surface-container-low text-outline font-label-sm text-[11px] uppercase tracking-wider h-9">
                <th className="px-4 py-2">Log ID</th>
                <th className="px-4 py-2">Machine Unit</th>
                <th className="px-4 py-2">Downtime Category</th>
                <th className="px-4 py-2">Start → End Time</th>
                <th className="px-4 py-2 text-center">Duration</th>
                <th className="px-4 py-2">Reason / Operator Notes</th>
                <th className="px-4 py-2 text-right">Audit Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-surface-container-high/40 font-mono text-[12px]">
              {downtimeEvents.map((ev) => (
                <tr key={ev.id} className="hover:bg-surface-container-high/40 transition-colors">
                  <td className="px-4 py-2.5 text-secondary font-bold font-mono">
                    {ev.id}
                  </td>
                  <td className="px-4 py-2.5 text-on-surface font-sans font-semibold">
                    {ev.saw}
                  </td>
                  <td className="px-4 py-2.5 text-on-surface-variant font-sans">
                    {ev.category}
                  </td>
                  <td className="px-4 py-2.5 text-outline text-[11px]">
                    {ev.start} → {ev.end}
                  </td>
                  <td className="px-4 py-2.5 text-center text-primary font-bold">
                    {ev.duration}
                  </td>
                  <td className="px-4 py-2.5 text-on-surface-variant font-sans text-[12px] max-w-xs truncate">
                    {ev.reason}
                  </td>
                  <td className="px-4 py-2.5 text-right">
                    <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${ev.statusColor}`}>
                      {ev.status}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
