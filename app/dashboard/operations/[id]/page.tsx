import Link from "next/link";

export function generateStaticParams() {
  return [{ id: "108" }, { id: "109" }, { id: "110" }];
}

interface OperationDetailProps {
  params: Promise<{ id: string }>;
}

export async function generateMetadata({ params }: OperationDetailProps) {
  const { id } = await params;
  return {
    title: `Operation #${id} Details | WireCut OS`,
    description: `Deep telemetry, stone cut lines, and recipe step comparison for Operation #${id}`,
  };
}

export default async function OperationDetailPage({ params }: OperationDetailProps) {
  const { id } = await params;

  // Mock domain data adhering strictly to AGENTS22.md test fixtures (§3.1, §3.2, §3.3)
  const isSampleJob = id === "108" || id === "1970010115";

  return (
    <div className="p-space-lg space-y-space-lg max-w-[1720px] mx-auto w-full">
      {/* Breadcrumb & Navigation */}
      <div className="flex flex-wrap items-center justify-between gap-space-sm pb-1">
        <div className="flex items-center gap-space-sm text-body-sm">
          <Link
            href="/dashboard/operations"
            className="text-secondary hover:underline flex items-center gap-1 font-medium"
          >
            <span className="material-symbols-outlined text-[16px]">arrow_back</span>
            Operations Tracking
          </Link>
          <span className="text-outline">/</span>
          <span className="text-on-surface font-mono font-semibold">OP #{id}</span>
          <span className="px-2 py-0.5 rounded-full bg-tertiary/15 text-tertiary font-label-sm text-[10px] uppercase font-bold flex items-center gap-1">
            <span className="w-1.5 h-1.5 rounded-full bg-tertiary animate-pulse" />
            {isSampleJob ? "INSPECTION ACTIVE (78%)" : "COMPLETED AUDIT"}
          </span>
        </div>

        <div className="flex items-center gap-space-xs">
          <button className="px-space-sm py-1.5 rounded bg-surface-container hover:bg-surface-container-high text-on-surface font-label-sm text-label-sm uppercase flex items-center gap-1 transition-colors">
            <span className="material-symbols-outlined text-[15px] text-outline">print</span>
            Job Sheet PDF
          </button>
          <button className="px-space-sm py-1.5 rounded bg-secondary text-on-secondary font-label-sm text-label-sm uppercase font-semibold flex items-center gap-1 hover:bg-secondary-fixed transition-colors">
            <span className="material-symbols-outlined text-[15px]">download</span>
            Export Raw Telemetry
          </button>
        </div>
      </div>

      {/* Top Machine Plan vs Actual Summary Bar */}
      <div className="bg-surface-container rounded-xl p-space-md grid grid-cols-2 lg:grid-cols-6 gap-space-md text-body-sm border border-outline-variant/60">
        <div>
          <span className="font-label-sm text-[10px] uppercase text-outline block">Cutting Unit</span>
          <div className="font-data-metric text-on-surface font-semibold flex items-center gap-1 mt-0.5">
            <span className="material-symbols-outlined text-secondary text-[16px]">precision_manufacturing</span>
            Saw #01 (DF2000-60W)
          </div>
          <span className="font-label-sm text-[10px] text-outline">Groove Set #3 (Use #4)</span>
        </div>

        <div>
          <span className="font-label-sm text-[10px] uppercase text-outline block">Wire Serial</span>
          <div className="font-data-metric text-secondary font-mono font-semibold mt-0.5">
            BL60LF25121507CEB
          </div>
          <span className="font-label-sm text-[10px] text-tertiary">First Use • From A1 to A2</span>
        </div>

        <div>
          <span className="font-label-sm text-[10px] uppercase text-outline block">Cutting Duration</span>
          <div className="font-data-metric text-on-surface font-semibold mt-0.5">
            16h 40m <span className="text-outline text-[11px]">/ 21h 28m Plan</span>
          </div>
          <span className="font-label-sm text-[10px] text-tertiary">77.6% Plan Elapsed</span>
        </div>

        <div>
          <span className="font-label-sm text-[10px] uppercase text-outline block">Wire Consumed</span>
          <div className="font-data-metric text-on-surface font-semibold mt-0.5">
            12,647.17 m <span className="text-outline text-[11px]">(3.92 m/m²)</span>
          </div>
          <span className="font-label-sm text-[10px] text-outline">Spool A1: 6,066m | A2: 404m</span>
        </div>

        <div>
          <span className="font-label-sm text-[10px] uppercase text-outline block">Area Sawn</span>
          <div className="font-data-display text-[22px] leading-tight text-secondary font-bold mt-0.5">
            3,225.4 <span className="text-[12px] font-normal text-on-surface-variant">m²</span>
          </div>
          <span className="font-label-sm text-[10px] text-outline">58 Slabs (Factor: 53)</span>
        </div>

        <div>
          <span className="font-label-sm text-[10px] uppercase text-outline block">Shift Operators</span>
          <div className="font-body-sm text-on-surface font-semibold mt-0.5">
            A. Mostafa → M. Reda
          </div>
          <span className="font-label-sm text-[10px] text-outline">Shift 1 & 2 Handover OK</span>
        </div>
      </div>

      {/* Two Column Layout: Recipe Steps Table & Machine Telemetry Overview */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-space-lg">
        {/* Left Column: Stone Lines & Recipe Steps (7 cols) */}
        <div className="xl:col-span-7 space-y-space-md">
          {/* Stone Lines Card */}
          <div className="bg-surface-container rounded-xl p-space-md border border-outline-variant/60">
            <div className="flex items-center justify-between pb-2 border-b border-outline-variant/40">
              <div className="flex items-center gap-2">
                <span className="material-symbols-outlined text-secondary text-[18px]">view_in_ar</span>
                <h3 className="font-headline-sm text-headline-sm text-on-surface font-semibold">
                  Raw Marble Blocks Sawn (operation_stones)
                </h3>
              </div>
              <span className="font-label-sm text-[10px] uppercase text-outline bg-surface-container-high px-2 py-0.5 rounded font-mono">
                1 BLOCK • TRUE MM SCALE
              </span>
            </div>

            <div className="overflow-x-auto mt-2">
              <table className="w-full text-left border-collapse text-body-sm">
                <thead>
                  <tr className="bg-surface-container-low text-outline font-label-sm text-[10px] uppercase tracking-wider h-8">
                    <th className="px-3 py-1">Block #</th>
                    <th className="px-3 py-1">Stone Type</th>
                    <th className="px-3 py-1">Dimensions (L × W × H mm)</th>
                    <th className="px-3 py-1 text-center">Slabs</th>
                    <th className="px-3 py-1 text-center">Hardness</th>
                    <th className="px-3 py-1 text-right">Computed Area</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-surface-container-high/40 font-mono text-data-table">
                  <tr className="hover:bg-surface-container-high/30">
                    <td className="px-3 py-2 text-primary font-bold">BL-8841</td>
                    <td className="px-3 py-2 text-on-surface font-sans">Spanish Emperador</td>
                    <td className="px-3 py-2 text-on-surface-variant">2500 × 2000 × 2000 mm</td>
                    <td className="px-3 py-2 text-center text-on-surface font-semibold">58</td>
                    <td className="px-3 py-2 text-center text-error font-bold">10 / 10</td>
                    <td className="px-3 py-2 text-right text-secondary font-bold">3,225.40 m²</td>
                  </tr>
                </tbody>
              </table>
            </div>
            <div className="mt-2 text-[11px] text-outline font-mono flex items-center justify-between pt-1 border-t border-surface-variant/40">
              <span>Formula: L×W×H × 53 / 10⁹ (AGENTS22.md §6 authoritative formula)</span>
              <span className="text-tertiary">100% Reconciled to Max Slices</span>
            </div>
          </div>

          {/* Planned Recipe Steps Table (operation_steps) */}
          <div className="bg-surface-container rounded-xl p-space-md border border-outline-variant/60">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-outline-variant/40">
              <div className="flex items-center gap-2">
                <span className="material-symbols-outlined text-secondary text-[18px]">format_list_numbered</span>
                <h3 className="font-headline-sm text-headline-sm text-on-surface font-semibold">
                  Planned Recipe Steps vs Machine Cost Line
                </h3>
              </div>
              <span className="font-label-sm text-[10px] text-tertiary bg-tertiary/10 px-2 py-0.5 rounded uppercase font-mono">
                Σ Step Cost: 12,647.17 m • Σ Time: 1,288 min
              </span>
            </div>

            <div className="overflow-x-auto mt-2">
              <table className="w-full text-left border-collapse text-body-sm">
                <thead>
                  <tr className="bg-surface-container-low text-outline font-label-sm text-[10px] uppercase tracking-wider h-8">
                    <th className="px-2 py-1">Step</th>
                    <th className="px-2 py-1">Feed Pos (mm)</th>
                    <th className="px-2 py-1">Feed Vel (mm/min)</th>
                    <th className="px-2 py-1">Line Spd (m/s)</th>
                    <th className="px-2 py-1">For / Back (m)</th>
                    <th className="px-2 py-1 text-center">Tension A1/A2</th>
                    <th className="px-2 py-1 text-right">Step Time</th>
                    <th className="px-2 py-1 text-right">Machine Cost Line</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-surface-container-high/40 font-mono text-[11px]">
                  {[
                    { step: 1, pos: "120", vel: "1.8", line: "32.0", forw: "1200", back: "200", tens: "2450 / 2440 N", time: "66.7 min", cost: "542.2 m" },
                    { step: 2, pos: "350", vel: "2.4", line: "32.0", forw: "1200", back: "200", tens: "2450 / 2440 N", time: "115.0 min", cost: "1,120.4 m" },
                    { step: 3, pos: "720", vel: "3.2", line: "34.0", forw: "1400", back: "250", tens: "2480 / 2460 N", time: "154.2 min", cost: "1,680.0 m" },
                    { step: 4, pos: "1100", vel: "3.4", line: "34.0", forw: "1400", back: "250", tens: "2480 / 2460 N", time: "158.3 min", cost: "1,720.5 m" },
                    { step: 5, pos: "1450", vel: "3.1", line: "34.0", forw: "1400", back: "250", tens: "2450 / 2450 N", time: "145.8 min", cost: "1,580.2 m" },
                    { step: 6, pos: "1750", vel: "2.8", line: "32.0", forw: "1200", back: "200", tens: "2420 / 2410 N", time: "125.0 min", cost: "1,310.6 m" },
                    { step: 7, pos: "1920", vel: "2.2", line: "30.0", forw: "1200", back: "200", tens: "2400 / 2400 N", time: "97.1 min", cost: "980.4 m" },
                    { step: 8, pos: "1980", vel: "1.6", line: "28.0", forw: "1000", back: "150", tens: "2380 / 2380 N", time: "42.8 min", cost: "410.2 m" },
                    { step: 9, pos: "2000", vel: "1.0", line: "26.0", forw: "1000", back: "150", tens: "2350 / 2350 N", time: "20.0 min", cost: "185.0 m" },
                  ].map((row) => (
                    <tr key={row.step} className="hover:bg-surface-container-high/40">
                      <td className="px-2 py-1.5 text-secondary font-bold">Step {row.step}</td>
                      <td className="px-2 py-1.5 text-on-surface">{row.pos} mm</td>
                      <td className="px-2 py-1.5 text-on-surface-variant">{row.vel}</td>
                      <td className="px-2 py-1.5 text-on-surface-variant">{row.line}</td>
                      <td className="px-2 py-1.5 text-outline">{row.forw} / {row.back}</td>
                      <td className="px-2 py-1.5 text-center text-outline">{row.tens}</td>
                      <td className="px-2 py-1.5 text-right text-on-surface">{row.time}</td>
                      <td className="px-2 py-1.5 text-right text-tertiary font-semibold">{row.cost}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>

        {/* Right Column: Real-Time Telemetry Curve & Data Checks Raised (5 cols) */}
        <div className="xl:col-span-5 space-y-space-md">
          {/* Telemetry Stream Chart (Down-sampled 60s per AGENTS22.md §5) */}
          <div className="bg-surface-container rounded-xl p-space-md border border-outline-variant/60">
            <div className="flex items-center justify-between pb-2 border-b border-outline-variant/40">
              <div className="space-y-0.5">
                <span className="font-label-sm text-[10px] uppercase text-outline">TELEMETRY STREAM (60s MEAN)</span>
                <h3 className="font-headline-sm text-headline-sm text-on-surface font-semibold">
                  Downfeed Velocity &amp; Motor kW
                </h3>
              </div>
              <span className="px-2 py-0.5 rounded bg-surface-container-high text-secondary font-mono text-[10px]">
                1,438 TELEMETRY ROWS
              </span>
            </div>

            <div className="py-3">
              <svg className="w-full h-44" viewBox="0 0 500 160" fill="none">
                <defs>
                  <linearGradient id="opTelemetryGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#4cd7f6" stopOpacity="0.25" />
                    <stop offset="100%" stopColor="#4cd7f6" stopOpacity="0.0" />
                  </linearGradient>
                </defs>
                {/* Grid guidelines */}
                <line x1="0" y1="40" x2="500" y2="40" stroke="#3d494c" strokeDasharray="3 3" />
                <line x1="0" y1="80" x2="500" y2="80" stroke="#3d494c" strokeDasharray="3 3" />
                <line x1="0" y1="120" x2="500" y2="120" stroke="#3d494c" strokeDasharray="3 3" />

                {/* Shaded Area */}
                <path
                  d="M0,130 L40,115 L90,95 L140,70 L200,65 L260,68 L320,80 L380,100 L440,118 L500,125 L500,150 L0,150 Z"
                  fill="url(#opTelemetryGrad)"
                />
                {/* Curve Line */}
                <path
                  d="M0,130 L40,115 L90,95 L140,70 L200,65 L260,68 L320,80 L380,100 L440,118 L500,125"
                  stroke="#4cd7f6"
                  strokeWidth="2.5"
                  strokeLinecap="round"
                />
                {/* Active Tooltip Ping at Cut Depth 1,560mm */}
                <circle cx="380" cy="100" r="4" fill="#4cd7f6" />
                <circle cx="380" cy="100" r="8" stroke="#4cd7f6" strokeWidth="1.5" className="animate-ping" opacity="0.6" />
              </svg>

              <div className="grid grid-cols-3 gap-2 text-center font-mono text-[11px] pt-2 border-t border-outline-variant/40">
                <div className="bg-surface-container-low p-2 rounded">
                  <span className="text-outline text-[10px] block">CUT SPEED (PEAK)</span>
                  <span className="text-secondary font-bold">3.4 mm/min</span>
                </div>
                <div className="bg-surface-container-low p-2 rounded">
                  <span className="text-outline text-[10px] block">MAIN MOTOR POWER</span>
                  <span className="text-on-surface font-bold">84.2 kW</span>
                </div>
                <div className="bg-surface-container-low p-2 rounded">
                  <span className="text-outline text-[10px] block">AVG WIRE TENSION</span>
                  <span className="text-tertiary font-bold">2,450 N</span>
                </div>
              </div>
            </div>
          </div>

          {/* Data Checks Raised on this Job (data_checks) */}
          <div className="bg-surface-container rounded-xl p-space-md border border-outline-variant/60">
            <div className="flex items-center justify-between pb-2 border-b border-outline-variant/40">
              <div className="flex items-center gap-2">
                <span className="material-symbols-outlined text-warning text-[18px]">rule</span>
                <h3 className="font-headline-sm text-headline-sm text-on-surface font-semibold">
                  Data Quality Checks (data_checks)
                </h3>
              </div>
              <span className="font-label-sm text-[10px] text-tertiary bg-tertiary/10 px-2 py-0.5 rounded font-mono">
                1 CHECK CONFIRMED
              </span>
            </div>

            <div className="space-y-2 mt-3">
              <div className="bg-surface-container-low p-3 rounded border-l-2 border-l-secondary text-body-sm space-y-1">
                <div className="flex items-center justify-between">
                  <span className="font-label-sm text-[11px] font-bold text-secondary font-mono">
                    RULE #8: PLANNED WIRE &gt; SPOOL A1 CAPACITY
                  </span>
                  <span className="px-1.5 py-0.5 rounded bg-tertiary/10 text-tertiary font-mono text-[10px]">
                    CONFIRMED
                  </span>
                </div>
                <p className="text-[12px] text-on-surface-variant">
                  Planned line cost (12,647.17 m) exceeds spool A1 capacity (6,066.34 m). A mid-cut reversal
                  from A2 to A1 is scheduled at feed pos 1,100 mm.
                </p>
                <div className="font-mono text-[10px] text-outline pt-1">
                  Checked by: Ahmed Mostafa (Plant Manager) • Status: Confirmed Normal
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
