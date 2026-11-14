export const metadata = {
  title: "Operators & Shift Analytics | WireCut OS",
  description: "Shift supervisor and machine operator performance, sawn volume per operator, and handover logs",
};

export default function OperatorsPage() {
  const operators = [
    {
      name: "Ahmed Mostafa",
      role: "Shift Supervisor / Plant Mgr",
      shift: "Shift 1 (06:00 - 14:00)",
      totalJobs: 54,
      totalArea: "174,150 m²",
      avgCutSpeed: "3.42 m²/h",
      downtimePerJob: "28 min",
      compliance: "99.4%",
      status: "ACTIVE ON DUTY",
    },
    {
      name: "Mahmoud Reda",
      role: "Senior Machine Operator",
      shift: "Shift 2 (14:00 - 22:00)",
      totalJobs: 48,
      totalArea: "155,220 m²",
      avgCutSpeed: "3.28 m²/h",
      downtimePerJob: "32 min",
      compliance: "98.8%",
      status: "ACTIVE ON DUTY",
    },
    {
      name: "Tarek Mansour",
      role: "Multi-Wire Saw Operator",
      shift: "Shift 3 (22:00 - 06:00)",
      totalJobs: 36,
      totalArea: "116,400 m²",
      avgCutSpeed: "3.10 m²/h",
      downtimePerJob: "41 min",
      compliance: "97.5%",
      status: "OFF DUTY",
    },
    {
      name: "Hassan El-Sayed",
      role: "Wire Stringing & Rigging Tech",
      shift: "Day Maintenance",
      totalJobs: 28,
      totalArea: "89,644 m²",
      avgCutSpeed: "3.35 m²/h",
      downtimePerJob: "35 min",
      compliance: "98.2%",
      status: "OFF DUTY",
    },
  ];

  return (
    <div className="p-space-lg space-y-space-lg max-w-[1720px] mx-auto w-full">
      {/* Header Banner */}
      <div className="bg-surface-container-low rounded-xl p-space-md flex flex-wrap items-center justify-between gap-space-md border border-outline-variant/60">
        <div className="flex items-center gap-space-md min-w-0">
          <div className="w-10 h-10 rounded-lg bg-surface-container-highest flex items-center justify-center shrink-0 text-secondary">
            <span className="material-symbols-outlined text-[24px]">badge</span>
          </div>
          <div>
            <div className="flex items-center gap-space-sm flex-wrap">
              <h1 className="font-headline-md text-headline-md text-on-surface tracking-tight font-semibold">
                Operators &amp; Shift Performance
              </h1>
              <span className="px-2 py-0.5 rounded-full bg-tertiary/15 text-tertiary font-label-sm text-[10px] tracking-wider uppercase font-bold flex items-center gap-1.5">
                <span className="w-1.5 h-1.5 rounded-full bg-tertiary animate-pulse" />
                2 SHIFTS CURRENTLY STAFFED
              </span>
            </div>
            <p className="font-body-sm text-body-sm text-outline mt-0.5">
              Production output by operator, handover checklist audits, mean cutting speed, and changeover downtime.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-space-sm">
          <button className="px-space-sm py-1.5 rounded bg-surface-container hover:bg-surface-container-high text-on-surface font-label-sm text-label-sm uppercase flex items-center gap-1 transition-colors">
            <span className="material-symbols-outlined text-[15px]">assignment_turned_in</span>
            Handover Logbook
          </button>
          <button className="px-space-sm py-1.5 rounded bg-secondary text-on-secondary font-label-sm text-label-sm uppercase font-semibold flex items-center gap-1 hover:bg-secondary-fixed transition-colors">
            <span className="material-symbols-outlined text-[15px]">person_add</span>
            Add Operator
          </button>
        </div>
      </div>

      {/* Operators Cards Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-space-md">
        {operators.map((op) => (
          <div
            key={op.name}
            className="bg-surface-container rounded-xl p-space-md border border-outline-variant/60 space-y-space-md flex flex-col justify-between hover:bg-surface-container-high transition-colors"
          >
            <div>
              <div className="flex items-start justify-between">
                <div className="flex items-center gap-2.5">
                  <div className="w-10 h-10 rounded-full bg-surface-container-highest border border-outline-variant flex items-center justify-center text-primary font-bold">
                    <span className="material-symbols-outlined text-[20px]">person</span>
                  </div>
                  <div>
                    <h3 className="font-headline-sm text-body-lg text-on-surface font-semibold leading-tight">
                      {op.name}
                    </h3>
                    <span className="font-label-sm text-[10px] text-outline uppercase block mt-0.5">
                      {op.role}
                    </span>
                  </div>
                </div>
              </div>

              <div className="mt-3 px-2 py-1 bg-surface-container-low rounded font-mono text-[11px] text-outline flex items-center justify-between">
                <span>{op.shift}</span>
                <span className={`font-bold ${op.status === "ACTIVE ON DUTY" ? "text-tertiary" : "text-outline"}`}>
                  {op.status}
                </span>
              </div>

              <div className="mt-4 grid grid-cols-2 gap-2 font-mono text-[11px]">
                <div className="bg-surface-container-lowest p-2 rounded">
                  <span className="text-[10px] text-outline block">OUTPUT AREA</span>
                  <span className="text-secondary font-bold text-body-md mt-0.5 block">{op.totalArea}</span>
                  <span className="text-outline text-[10px]">{op.totalJobs} jobs sawn</span>
                </div>
                <div className="bg-surface-container-lowest p-2 rounded">
                  <span className="text-[10px] text-outline block">AVG SPEED</span>
                  <span className="text-on-surface font-bold text-body-md mt-0.5 block">{op.avgCutSpeed}</span>
                  <span className="text-tertiary text-[10px]">{op.compliance} audit score</span>
                </div>
              </div>
            </div>

            <div className="pt-2 border-t border-outline-variant/40 flex items-center justify-between text-[11px] font-mono text-outline">
              <span>Changeover: <strong className="text-on-surface">{op.downtimePerJob}</strong></span>
              <button className="text-secondary hover:underline uppercase text-[10px] font-bold">
                Shift Log
              </button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
