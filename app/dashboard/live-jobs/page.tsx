import Link from "next/link";

export const metadata = {
  title: "Live Saw Operations & Real-Time Jobs | WireCut OS",
  description: "Real-time gang execution, live telemetry streams, active step tracking, and alert triggers",
};

export default function LiveJobsPage() {
  const activeJobs = [
    {
      id: "OP-108",
      saw: "Saw #01",
      machineModel: "DF2000-60W (Pellegrini)",
      stone: "Spanish Emperador",
      blockNo: "BL-8841",
      hardness: 10,
      progress: 78,
      depth: "1,560 / 2,000 mm",
      feedVel: "3.12 mm/min",
      step: "Step 6 of 9",
      elapsed: "16h 40m",
      eta: "04:48 AM",
      tension: "2,450 N",
      kw: "84.2 kW",
      slurry: "152 L/min",
      status: "OPTIMAL",
      statusColor: "text-tertiary bg-tertiary/10",
      wire: "BL60LF25121507CEB",
    },
    {
      id: "OP-109",
      saw: "Saw #02",
      machineModel: "GM72-72W (Gaspari Menotti)",
      stone: "Volakas White",
      blockNo: "BL-9012",
      hardness: 6,
      progress: 42,
      depth: "840 / 2,000 mm",
      feedVel: "2.85 mm/min",
      step: "Step 4 of 9",
      elapsed: "09h 15m",
      eta: "11:30 AM",
      tension: "2,410 N",
      kw: "78.0 kW",
      slurry: "148 L/min",
      status: "OPTIMAL",
      statusColor: "text-tertiary bg-tertiary/10",
      wire: "BL72LF24091802PED",
    },
    {
      id: "OP-110",
      saw: "Saw #03",
      machineModel: "M900-68W (Pedrini)",
      stone: "Botticino Classico",
      blockNo: "BL-7734",
      hardness: 7,
      progress: 15,
      depth: "300 / 2,000 mm",
      feedVel: "2.20 mm/min",
      step: "Step 2 of 9",
      elapsed: "03h 10m",
      eta: "07:20 PM",
      tension: "2,380 N",
      kw: "72.4 kW",
      slurry: "140 L/min",
      status: "STABILIZING",
      statusColor: "text-secondary bg-secondary/10",
      wire: "BL68LF24110301SIM",
    },
  ];

  return (
    <div className="p-space-lg space-y-space-lg max-w-[1720px] mx-auto w-full">
      {/* Ribbon Header */}
      <div className="bg-surface-container-low rounded-xl p-space-md flex flex-wrap items-center justify-between gap-space-md border border-outline-variant/60">
        <div className="flex items-center gap-space-md min-w-0">
          <div className="w-10 h-10 rounded-lg bg-surface-container-highest flex items-center justify-center shrink-0 text-secondary">
            <span className="material-symbols-outlined text-[24px]">timelapse</span>
          </div>
          <div>
            <div className="flex items-center gap-space-sm flex-wrap">
              <h1 className="font-headline-md text-headline-md text-on-surface tracking-tight font-semibold">
                Live Saw Operations &amp; Running Jobs
              </h1>
              <span className="px-2 py-0.5 rounded-full bg-tertiary/15 text-tertiary font-label-sm text-[10px] tracking-wider uppercase font-bold flex items-center gap-1.5">
                <span className="w-1.5 h-1.5 rounded-full bg-tertiary animate-pulse" />
                3 ACTIVE CUTS IN PROGRESS
              </span>
            </div>
            <p className="font-body-sm text-body-sm text-outline mt-0.5">
              Real-time multi-wire diamond saw feed positions, downfeed telemetry, recipe step execution, and live cut supervision.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-space-sm">
          <div className="px-space-sm py-1.5 rounded bg-surface-container font-mono text-[11px] text-on-surface-variant flex items-center gap-2">
            <span className="material-symbols-outlined text-secondary text-[16px]">sensors</span>
            <span>MQTT 100Hz: <strong className="text-tertiary">STREAM SYNC OK</strong></span>
          </div>
          <Link
            href="/dashboard/operations"
            className="px-space-sm py-1.5 rounded bg-secondary text-on-secondary font-label-sm text-label-sm uppercase font-semibold flex items-center gap-1.5 hover:bg-secondary-fixed transition-colors"
          >
            <span className="material-symbols-outlined text-[16px]">view_timeline</span>
            Operations History
          </Link>
        </div>
      </div>

      {/* Active Jobs Grid */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-space-md">
        {activeJobs.map((job) => (
          <div
            key={job.id}
            className="bg-surface-container rounded-xl p-space-md border border-outline-variant/60 flex flex-col justify-between space-y-space-md hover:bg-surface-container-high transition-colors"
          >
            {/* Header */}
            <div>
              <div className="flex items-start justify-between">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-headline-sm text-headline-sm text-secondary font-mono font-bold">
                      {job.id}
                    </span>
                    <span className={`px-2 py-0.5 rounded font-label-sm text-[10px] uppercase font-bold flex items-center gap-1 ${job.statusColor}`}>
                      <span className="w-1.5 h-1.5 rounded-full bg-current" />
                      {job.status} ({job.progress}%)
                    </span>
                  </div>
                  <div className="font-body-sm text-on-surface-variant mt-0.5">
                    {job.saw} • <span className="font-mono text-outline text-[12px]">{job.machineModel}</span>
                  </div>
                </div>
                <div className="text-right font-mono text-primary font-bold text-body-sm">
                  {job.elapsed} <span className="text-outline text-[11px] font-normal">elapsed</span>
                </div>
              </div>

              {/* Progress Bar */}
              <div className="mt-3 space-y-1">
                <div className="flex justify-between font-mono text-[11px] text-outline">
                  <span>Z-DEPTH: {job.depth}</span>
                  <span className="text-secondary font-bold">ETA {job.eta}</span>
                </div>
                <div className="w-full bg-surface-container-lowest h-2 rounded-full overflow-hidden">
                  <div
                    className="bg-secondary h-full rounded-full transition-all duration-500 relative"
                    style={{ width: `${job.progress}%` }}
                  >
                    <div className="absolute right-0 top-0 bottom-0 w-2 bg-white/40 animate-pulse" />
                  </div>
                </div>
              </div>

              {/* Block Details */}
              <div className="mt-3 bg-surface-container-low rounded p-2 flex items-center justify-between text-body-sm">
                <div className="flex items-center gap-2 min-w-0">
                  <span className="material-symbols-outlined text-outline text-[16px]">view_in_ar</span>
                  <span className="font-bold text-on-surface font-mono">{job.blockNo}</span>
                  <span className="text-outline truncate">{job.stone}</span>
                </div>
                <div className="flex items-center gap-1.5 shrink-0 font-mono text-[11px]">
                  <span className="px-1.5 py-0.5 rounded bg-surface-container-highest text-error font-bold">
                    H:{job.hardness}
                  </span>
                  <span className="text-tertiary">{job.step}</span>
                </div>
              </div>
            </div>

            {/* Live Metrics Matrix */}
            <div>
              <div className="grid grid-cols-4 gap-1.5 text-center bg-surface-container-lowest p-2 rounded font-mono text-[11px]">
                <div className="flex flex-col">
                  <span className="text-[10px] text-outline uppercase">Downfeed</span>
                  <span className="text-secondary font-bold mt-0.5">{job.feedVel}</span>
                </div>
                <div className="flex flex-col">
                  <span className="text-[10px] text-outline uppercase">Tension</span>
                  <span className="text-on-surface font-bold mt-0.5">{job.tension}</span>
                </div>
                <div className="flex flex-col">
                  <span className="text-[10px] text-outline uppercase">Spindle kW</span>
                  <span className="text-tertiary font-bold mt-0.5">{job.kw}</span>
                </div>
                <div className="flex flex-col">
                  <span className="text-[10px] text-outline uppercase">Coolant</span>
                  <span className="text-on-surface font-bold mt-0.5">{job.slurry}</span>
                </div>
              </div>

              {/* Actions */}
              <div className="mt-3 flex items-center justify-between pt-2 border-t border-outline-variant/40">
                <span className="font-mono text-[10px] text-outline truncate max-w-[140px]">
                  Wire: {job.wire}
                </span>
                <Link
                  href={`/dashboard/operations/${job.id.replace("OP-", "")}`}
                  className="px-2 py-1 rounded bg-surface-container-high hover:bg-surface-container-highest text-secondary font-label-sm text-[11px] uppercase font-semibold flex items-center gap-1 transition-colors"
                >
                  <span className="material-symbols-outlined text-[14px]">tune</span>
                  Deep Diagnostics
                </Link>
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

