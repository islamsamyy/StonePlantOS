export const metadata = {
  title: "Data Quality & Validation Audit | WireCut OS",
  description: "Automated integrity checks, sensor anomaly resolution, and data quality scoring",
};

export default function DataQualityPage() {
  const checks = [
    {
      id: "CHK-892",
      opId: "OP #108",
      severity: "Check",
      severityColor: "text-warning bg-warning/10 border-warning/30",
      field: "wire_spool_coverage",
      value: "Planned Wire (12,647m) > A1 (6,066m)",
      message: "Planned line cost exceeds wire on larger spool; reversal required",
      status: "Confirmed",
      statusColor: "text-tertiary bg-tertiary/10",
      rule: "Rule 8 (Spool Capacity)",
    },
    {
      id: "CHK-891",
      opId: "OP #105",
      severity: "Check",
      severityColor: "text-warning bg-warning/10 border-warning/30",
      field: "power_before",
      value: "84,120 kWh (Prev: 84,210 kWh)",
      message: "Power meter reading lower than previous operation; check meter reset",
      status: "Open",
      statusColor: "text-error bg-error/10 animate-pulse",
      rule: "Rule 5 (Meter Monotonicity)",
    },
    {
      id: "CHK-890",
      opId: "OP #101",
      severity: "Info",
      severityColor: "text-secondary bg-secondary/10 border-secondary/30",
      field: "cutting_number",
      value: "1970010115",
      message: "Cutting number starts with 1970; machine RTC clock was not set",
      status: "Ignored",
      statusColor: "text-outline bg-surface-container-high",
      rule: "Rule 8 (Clock Sync)",
    },
    {
      id: "CHK-889",
      opId: "OP #098",
      severity: "Check",
      severityColor: "text-warning bg-warning/10 border-warning/30",
      field: "total_loops",
      value: "Note: 60 | Slabs: 58",
      message: "Sum of slabs (58) differs from Total Loops note (60) in operator log",
      status: "Fixed",
      statusColor: "text-tertiary bg-tertiary/10",
      rule: "Rule 6 (Slab Reconcile)",
    },
  ];

  return (
    <div className="p-space-lg space-y-space-lg max-w-[1720px] mx-auto w-full">
      {/* Header Banner */}
      <div className="bg-surface-container-low rounded-xl p-space-md flex flex-wrap items-center justify-between gap-space-md border border-outline-variant/60">
        <div className="flex items-center gap-space-md min-w-0">
          <div className="w-10 h-10 rounded-lg bg-surface-container-highest flex items-center justify-center shrink-0 text-secondary">
            <span className="material-symbols-outlined text-[24px]">verified</span>
          </div>
          <div>
            <div className="flex items-center gap-space-sm flex-wrap">
              <h1 className="font-headline-md text-headline-md text-on-surface tracking-tight font-semibold">
                Data Quality &amp; Integrity Hub
              </h1>
              <span className="px-2 py-0.5 rounded-full bg-tertiary/15 text-tertiary font-label-sm text-[10px] tracking-wider uppercase font-bold flex items-center gap-1.5">
                <span className="w-1.5 h-1.5 rounded-full bg-tertiary" />
                INTEGRITY SCORE: 98.4%
              </span>
            </div>
            <p className="font-body-sm text-body-sm text-outline mt-0.5">
              Automated validation against AGENTS22.md §4 rules: never silently fix data; track Open → Confirmed / Fixed / Ignored.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-space-sm">
          <button className="px-space-sm py-1.5 rounded bg-surface-container hover:bg-surface-container-high text-on-surface font-label-sm text-label-sm uppercase flex items-center gap-1 transition-colors">
            <span className="material-symbols-outlined text-[15px]">refresh</span>
            Re-run All Checks
          </button>
        </div>
      </div>

      {/* KPI Blocks */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-space-sm">
        <div className="bg-surface-container rounded-lg p-space-sm border border-outline-variant/60">
          <span className="font-label-sm text-[10px] uppercase text-outline">Data Quality Score</span>
          <div className="font-data-display text-data-display text-tertiary font-bold mt-1">
            98.4%
          </div>
          <span className="font-mono text-[11px] text-outline mt-1">Formula: 1 − (3E + 1C) / (3 × Ops)</span>
        </div>

        <div className="bg-surface-container rounded-lg p-space-sm border border-outline-variant/60">
          <span className="font-label-sm text-[10px] uppercase text-outline">Open Actions Required</span>
          <div className="font-data-display text-data-display text-error font-bold mt-1">
            1 <span className="text-[14px] font-normal text-on-surface-variant">check pending</span>
          </div>
          <span className="font-mono text-[11px] text-error/80 mt-1">Power Meter Monotonicity</span>
        </div>

        <div className="bg-surface-container rounded-lg p-space-sm border border-outline-variant/60">
          <span className="font-label-sm text-[10px] uppercase text-outline">Resolved Checks</span>
          <div className="font-data-display text-data-display text-on-surface font-bold mt-1">
            42 <span className="text-[14px] font-normal text-on-surface-variant">confirmed/fixed</span>
          </div>
          <span className="font-mono text-[11px] text-tertiary mt-1">Zero Silent Mutations</span>
        </div>

        <div className="bg-surface-container rounded-lg p-space-sm border border-outline-variant/60">
          <span className="font-label-sm text-[10px] uppercase text-outline">Critical Pipeline Errors</span>
          <div className="font-data-display text-data-display text-tertiary font-bold mt-1">
            0
          </div>
          <span className="font-mono text-[11px] text-outline mt-1">Zero Dropped Records</span>
        </div>
      </div>

      {/* Data Checks Table */}
      <div className="bg-surface-container rounded-xl p-space-md border border-outline-variant/60 space-y-space-md">
        <div className="flex items-center justify-between pb-1">
          <h2 className="font-headline-sm text-headline-sm text-on-surface font-semibold">
            Validation Ledger (data_checks)
          </h2>
          <span className="font-mono text-[11px] text-outline">
            Workflow: Open → Confirmed | Fixed | Ignored
          </span>
        </div>

        <div className="overflow-x-auto rounded-lg bg-surface-container-lowest">
          <table className="w-full text-left border-collapse text-body-sm">
            <thead>
              <tr className="bg-surface-container-low text-outline font-label-sm text-[11px] uppercase tracking-wider h-9">
                <th className="px-4 py-2">Check ID</th>
                <th className="px-4 py-2">Operation</th>
                <th className="px-4 py-2 text-center">Severity</th>
                <th className="px-4 py-2">Field &amp; Discrepancy</th>
                <th className="px-4 py-2">Diagnostic Message</th>
                <th className="px-4 py-2 text-center">Status</th>
                <th className="px-4 py-2 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-surface-container-high/40 font-mono text-[12px]">
              {checks.map((chk) => (
                <tr key={chk.id} className="hover:bg-surface-container-high/40 transition-colors">
                  <td className="px-4 py-2.5 text-secondary font-bold font-mono">
                    {chk.id}
                  </td>
                  <td className="px-4 py-2.5 text-on-surface font-sans font-semibold">
                    {chk.opId}
                  </td>
                  <td className="px-4 py-2.5 text-center">
                    <span className={`px-2 py-0.5 rounded text-[10px] font-bold border ${chk.severityColor}`}>
                      {chk.severity}
                    </span>
                  </td>
                  <td className="px-4 py-2.5">
                    <div className="text-on-surface font-bold text-[11px]">{chk.field}</div>
                    <div className="text-outline text-[10px]">{chk.value}</div>
                  </td>
                  <td className="px-4 py-2.5 text-on-surface-variant font-sans text-[11px] max-w-sm">
                    {chk.message}
                  </td>
                  <td className="px-4 py-2.5 text-center">
                    <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${chk.statusColor}`}>
                      {chk.status}
                    </span>
                  </td>
                  <td className="px-4 py-2.5 text-right font-sans">
                    {chk.status === "Open" ? (
                      <div className="flex items-center justify-end gap-1.5">
                        <button className="px-2 py-0.5 bg-tertiary text-on-tertiary font-bold text-[10px] rounded uppercase hover:bg-tertiary-fixed">
                          Confirm
                        </button>
                        <button className="px-2 py-0.5 bg-surface-container-high text-on-surface text-[10px] rounded uppercase hover:bg-surface-container-highest">
                          Ignore
                        </button>
                      </div>
                    ) : (
                      <span className="text-outline text-[11px]">Audit Logged</span>
                    )}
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
