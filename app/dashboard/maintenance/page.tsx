export const metadata = {
  title: "Preventive Maintenance & Work Orders | WireCut OS",
  description: "Operating hours & m² cut maintenance schedules, overhaul backlog, and component replacement tracking",
};

export default function MaintenancePage() {
  const maintenanceSchedules = [
    {
      id: "PM-102",
      machine: "Saw #06 (DF2000)",
      task: "Spindle Flywheel Bearing Lubrication & Replacement",
      trigger: "Temperature > 55°C & Vibration > 0.40 mm/s",
      dueIn: "OVERDUE (3h)",
      priority: "CRITICAL",
      priorityColor: "text-error bg-error/10 border-error/30",
      assignedTo: "H. El-Sayed",
    },
    {
      id: "PM-103",
      machine: "Saw #01 (DF2000)",
      task: "Hydraulic Cylinder Seal Kit Inspection & Pressure Calibration",
      trigger: "Every 500 Operating Hours",
      dueIn: "18h 40m",
      priority: "HIGH",
      priorityColor: "text-warning bg-warning/10 border-warning/30",
      assignedTo: "A. Mostafa",
    },
    {
      id: "PM-104",
      machine: "Saw #02 (GM72)",
      task: "Guide Roller Polyurethane Liners Groove Set 3 Overhaul",
      trigger: "Every 25,000 m² Sawn Area",
      dueIn: "42 Operating Hours",
      priority: "MEDIUM",
      priorityColor: "text-secondary bg-secondary/10 border-secondary/30",
      assignedTo: "T. Mansour",
    },
    {
      id: "PM-105",
      machine: "Saw #03 (Pedrini)",
      task: "Slurry Chiller Heat Exchanger Descaling & Decanter Flush",
      trigger: "Bi-Weekly Schedule",
      dueIn: "5 Days",
      priority: "LOW",
      priorityColor: "text-outline bg-surface-container-high border-outline-variant",
      assignedTo: "M. Reda",
    },
  ];

  return (
    <div className="p-space-lg space-y-space-lg max-w-[1720px] mx-auto w-full">
      {/* Header Banner */}
      <div className="bg-surface-container-low rounded-xl p-space-md flex flex-wrap items-center justify-between gap-space-md border border-outline-variant/60">
        <div className="flex items-center gap-space-md min-w-0">
          <div className="w-10 h-10 rounded-lg bg-surface-container-highest flex items-center justify-center shrink-0 text-secondary">
            <span className="material-symbols-outlined text-[24px]">build</span>
          </div>
          <div>
            <div className="flex items-center gap-space-sm flex-wrap">
              <h1 className="font-headline-md text-headline-md text-on-surface tracking-tight font-semibold">
                Preventive Maintenance &amp; Work Orders
              </h1>
              <span className="px-2 py-0.5 rounded-full bg-surface-container-high text-on-surface font-label-sm text-[10px] tracking-wider uppercase font-bold">
                HOURS &amp; M² TRIGGERED
              </span>
            </div>
            <p className="font-body-sm text-body-sm text-outline mt-0.5">
              Automated service triggers from machine health telemetry, work order dispatch, and equipment maintenance history.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-space-sm">
          <button className="px-space-sm py-1.5 rounded bg-surface-container hover:bg-surface-container-high text-on-surface font-label-sm text-label-sm uppercase flex items-center gap-1 transition-colors">
            <span className="material-symbols-outlined text-[15px]">event</span>
            Service Calendar
          </button>
          <button className="px-space-sm py-1.5 rounded bg-secondary text-on-secondary font-label-sm text-label-sm uppercase font-semibold flex items-center gap-1 hover:bg-secondary-fixed transition-colors">
            <span className="material-symbols-outlined text-[15px]">add_task</span>
            Create Work Order
          </button>
        </div>
      </div>

      {/* KPI Blocks */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-space-sm">
        <div className="bg-surface-container rounded-lg p-space-sm border border-outline-variant/60">
          <span className="font-label-sm text-[10px] uppercase text-outline">Open Work Orders</span>
          <div className="font-data-display text-data-display text-on-surface font-bold mt-1">
            4 <span className="text-[14px] font-normal text-on-surface-variant">active</span>
          </div>
          <span className="font-mono text-[11px] text-error mt-1">1 Critical Overdue</span>
        </div>

        <div className="bg-surface-container rounded-lg p-space-sm border border-outline-variant/60">
          <span className="font-label-sm text-[10px] uppercase text-outline">Mean Time Between Failures</span>
          <div className="font-data-display text-data-display text-tertiary font-bold mt-1">
            342 <span className="text-[14px] font-normal text-on-surface-variant">hours</span>
          </div>
          <span className="font-mono text-[11px] text-tertiary mt-1">+18h vs September</span>
        </div>

        <div className="bg-surface-container rounded-lg p-space-sm border border-outline-variant/60">
          <span className="font-label-sm text-[10px] uppercase text-outline">Mean Time to Repair</span>
          <div className="font-data-display text-data-display text-secondary font-bold mt-1">
            42 <span className="text-[14px] font-normal text-on-surface-variant">min</span>
          </div>
          <span className="font-mono text-[11px] text-outline mt-1">Target &lt; 60 min</span>
        </div>

        <div className="bg-surface-container rounded-lg p-space-sm border border-outline-variant/60">
          <span className="font-label-sm text-[10px] uppercase text-outline">Scheduled Overhaul</span>
          <div className="font-data-display text-data-display text-primary font-bold mt-1">
            18h 40m
          </div>
          <span className="font-mono text-[11px] text-outline mt-1">Saw #01 Hydraulic Service</span>
        </div>
      </div>

      {/* Schedules Table */}
      <div className="bg-surface-container rounded-xl p-space-md border border-outline-variant/60 space-y-space-md">
        <div className="flex items-center justify-between pb-1">
          <h2 className="font-headline-sm text-headline-sm text-on-surface font-semibold">
            Active Work Orders &amp; Service Backlog
          </h2>
          <span className="font-mono text-[11px] text-outline">
            One-click creation from Machine Health alerts and automated telemetry triggers
          </span>
        </div>

        <div className="overflow-x-auto rounded-lg bg-surface-container-lowest">
          <table className="w-full text-left border-collapse text-body-sm">
            <thead>
              <tr className="bg-surface-container-low text-outline font-label-sm text-[11px] uppercase tracking-wider h-9">
                <th className="px-4 py-2">WO #</th>
                <th className="px-4 py-2">Machine Unit</th>
                <th className="px-4 py-2">Service Task Description</th>
                <th className="px-4 py-2">Trigger Threshold</th>
                <th className="px-4 py-2 text-center">Due / Remaining</th>
                <th className="px-4 py-2 text-center">Priority</th>
                <th className="px-4 py-2">Assigned Tech</th>
                <th className="px-4 py-2 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-surface-container-high/40 font-mono text-[12px]">
              {maintenanceSchedules.map((wo) => (
                <tr key={wo.id} className="hover:bg-surface-container-high/40 transition-colors">
                  <td className="px-4 py-2.5 text-secondary font-bold font-mono">
                    {wo.id}
                  </td>
                  <td className="px-4 py-2.5 text-on-surface font-sans font-semibold">
                    {wo.machine}
                  </td>
                  <td className="px-4 py-2.5 text-on-surface font-sans text-[12px]">
                    {wo.task}
                  </td>
                  <td className="px-4 py-2.5 text-outline text-[11px]">
                    {wo.trigger}
                  </td>
                  <td className="px-4 py-2.5 text-center font-bold text-on-surface">
                    {wo.dueIn}
                  </td>
                  <td className="px-4 py-2.5 text-center">
                    <span className={`px-2 py-0.5 rounded text-[10px] font-bold border ${wo.priorityColor}`}>
                      {wo.priority}
                    </span>
                  </td>
                  <td className="px-4 py-2.5 text-on-surface-variant font-sans text-[12px]">
                    {wo.assignedTo}
                  </td>
                  <td className="px-4 py-2.5 text-right font-sans">
                    <button className="px-2 py-1 bg-surface-container-high hover:bg-surface-container-highest text-secondary text-[11px] rounded font-semibold transition-colors">
                      Complete WO
                    </button>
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
