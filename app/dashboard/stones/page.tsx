export const metadata = {
  title: "Stones & Raw Blocks Analytics | WireCut OS",
  description: "Marble & granite catalog, stone hardness indices, cutting speed (m²/h), and block yield analytics",
};

export default function StonesPage() {
  const stones = [
    {
      name: "Spanish Emperador",
      aliases: ["Emperador Dark", "Marron Emperador"],
      hardness: 10,
      totalOps: 42,
      totalArea: "135,466 m²",
      totalSlabs: 2436,
      avgSpeed: "2.85 m²/h",
      wireConsumption: "4.12 m/m²",
      status: "HEAVY ABRASIVE",
      statusColor: "text-error bg-error/10 border-error/30",
    },
    {
      name: "Botticino Classico",
      aliases: ["Botticino", "Bottocino"],
      hardness: 7,
      totalOps: 38,
      totalArea: "122,565 m²",
      totalSlabs: 2204,
      avgSpeed: "3.20 m²/h",
      wireConsumption: "3.85 m/m²",
      status: "NOMINAL",
      statusColor: "text-tertiary bg-tertiary/10 border-tertiary/30",
    },
    {
      name: "Volakas White",
      aliases: ["Volax", "Volaks", "Volks"],
      hardness: 6,
      totalOps: 29,
      totalArea: "93,536 m²",
      totalSlabs: 1682,
      avgSpeed: "3.45 m²/h",
      wireConsumption: "3.62 m/m²",
      status: "OPTIMAL",
      statusColor: "text-tertiary bg-tertiary/10 border-tertiary/30",
    },
    {
      name: "Daino Reale",
      aliases: ["Dyno", "Daino", "Breccia Sarda"],
      hardness: 7,
      totalOps: 24,
      totalArea: "77,410 m²",
      totalSlabs: 1392,
      avgSpeed: "3.15 m²/h",
      wireConsumption: "3.90 m/m²",
      status: "NOMINAL",
      statusColor: "text-secondary bg-secondary/10 border-secondary/30",
    },
    {
      name: "Bianco Carrara C12",
      aliases: ["Carrara", "White Carrara"],
      hardness: 5,
      totalOps: 18,
      totalArea: "58,057 m²",
      totalSlabs: 1044,
      avgSpeed: "3.80 m²/h",
      wireConsumption: "3.40 m/m²",
      status: "FAST CUT",
      statusColor: "text-primary bg-primary/10 border-primary/30",
    },
    {
      name: "Turkish Piatra Grey",
      aliases: ["Piatra Gray", "Turkish Grey"],
      hardness: 8,
      totalOps: 15,
      totalArea: "48,380 m²",
      totalSlabs: 870,
      avgSpeed: "2.95 m²/h",
      wireConsumption: "4.05 m/m²",
      status: "HARD",
      statusColor: "text-warning bg-warning/10 border-warning/30",
    },
  ];

  return (
    <div className="p-space-lg space-y-space-lg max-w-[1720px] mx-auto w-full">
      {/* Header Banner */}
      <div className="bg-surface-container-low rounded-xl p-space-md flex flex-wrap items-center justify-between gap-space-md border border-outline-variant/60">
        <div className="flex items-center gap-space-md min-w-0">
          <div className="w-10 h-10 rounded-lg bg-surface-container-highest flex items-center justify-center shrink-0 text-secondary">
            <span className="material-symbols-outlined text-[24px]">view_in_ar</span>
          </div>
          <div>
            <div className="flex items-center gap-space-sm flex-wrap">
              <h1 className="font-headline-md text-headline-md text-on-surface tracking-tight font-semibold">
                Stones &amp; Raw Marble Blocks Catalog
              </h1>
              <span className="px-2 py-0.5 rounded-full bg-secondary/15 text-secondary font-label-sm text-[10px] tracking-wider uppercase font-bold">
                16 REGISTERED VARIETIES
              </span>
            </div>
            <p className="font-body-sm text-body-sm text-outline mt-0.5">
              Production yield, Mohs hardness classification, cutting speed per stone ($m^2/h$), and diamond wire consumption index.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-space-sm">
          <button className="px-space-sm py-1.5 rounded bg-surface-container hover:bg-surface-container-high text-on-surface font-label-sm text-label-sm uppercase flex items-center gap-1 transition-colors">
            <span className="material-symbols-outlined text-[15px]">file_download</span>
            Export Stone KPIs
          </button>
          <button className="px-space-sm py-1.5 rounded bg-secondary text-on-secondary font-label-sm text-label-sm uppercase font-semibold flex items-center gap-1 hover:bg-secondary-fixed transition-colors">
            <span className="material-symbols-outlined text-[15px]">add</span>
            Register Stone Alias
          </button>
        </div>
      </div>

      {/* Top Metric Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-space-sm">
        <div className="bg-surface-container rounded-lg p-space-sm border border-outline-variant/60 flex flex-col justify-between">
          <span className="font-label-sm text-[10px] uppercase text-outline">Total Marble Cut</span>
          <div className="font-data-display text-data-display text-secondary font-bold mt-1">
            535,414 <span className="text-[14px] font-normal text-on-surface-variant">m²</span>
          </div>
          <span className="font-mono text-[11px] text-tertiary mt-1">172 Verified Stone Blocks</span>
        </div>

        <div className="bg-surface-container rounded-lg p-space-sm border border-outline-variant/60 flex flex-col justify-between">
          <span className="font-label-sm text-[10px] uppercase text-outline">Fleet Mean Cutting Speed</span>
          <div className="font-data-display text-data-display text-on-surface font-bold mt-1">
            3.23 <span className="text-[14px] font-normal text-on-surface-variant">m²/h</span>
          </div>
          <span className="font-mono text-[11px] text-outline mt-1">Across Mohs 5 to 10</span>
        </div>

        <div className="bg-surface-container rounded-lg p-space-sm border border-outline-variant/60 flex flex-col justify-between">
          <span className="font-label-sm text-[10px] uppercase text-outline">Diamond Wire Consumption</span>
          <div className="font-data-display text-data-display text-tertiary font-bold mt-1">
            3.88 <span className="text-[14px] font-normal text-on-surface-variant">m/m²</span>
          </div>
          <span className="font-mono text-[11px] text-tertiary mt-1">Below Factory Max 4.10</span>
        </div>

        <div className="bg-surface-container rounded-lg p-space-sm border border-outline-variant/60 flex flex-col justify-between">
          <span className="font-label-sm text-[10px] uppercase text-outline">Standard Slicing Pitch</span>
          <div className="font-data-display text-data-display text-primary font-bold mt-1">
            53 <span className="text-[14px] font-normal text-on-surface-variant">slabs/m</span>
          </div>
          <span className="font-mono text-[11px] text-outline mt-1">Standard 20mm Slabs + Kerf</span>
        </div>
      </div>

      {/* Stone Performance Table */}
      <div className="bg-surface-container rounded-xl p-space-md border border-outline-variant/60 space-y-space-md">
        <div className="flex items-center justify-between pb-1">
          <h2 className="font-headline-sm text-headline-sm text-on-surface font-semibold">
            Stone Performance Metrics (stone_kpis SQL View)
          </h2>
          <span className="font-mono text-[11px] text-outline">
            Hours allocated pro-rata by area share inside each cut operation
          </span>
        </div>

        <div className="overflow-x-auto rounded-lg bg-surface-container-lowest">
          <table className="w-full text-left border-collapse text-body-sm">
            <thead>
              <tr className="bg-surface-container-low text-outline font-label-sm text-[11px] uppercase tracking-wider h-9">
                <th className="px-4 py-2">Stone Variety</th>
                <th className="px-4 py-2">Recognized Aliases</th>
                <th className="px-4 py-2 text-center">Mohs Hardness</th>
                <th className="px-4 py-2 text-center">Total Ops</th>
                <th className="px-4 py-2 text-right">Total Area Sawn</th>
                <th className="px-4 py-2 text-right">Avg Speed (m²/h)</th>
                <th className="px-4 py-2 text-right">Wire Wear (m/m²)</th>
                <th className="px-4 py-2 text-right">Abrasive Class</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-surface-container-high/40 font-mono text-[12px]">
              {stones.map((stone) => (
                <tr key={stone.name} className="hover:bg-surface-container-high/40 transition-colors">
                  <td className="px-4 py-2.5 text-on-surface font-sans font-semibold">
                    {stone.name}
                  </td>
                  <td className="px-4 py-2.5 text-outline font-sans text-[11px]">
                    {stone.aliases.join(", ")}
                  </td>
                  <td className="px-4 py-2.5 text-center font-bold">
                    <span className={`px-2 py-0.5 rounded ${stone.hardness >= 9 ? "text-error bg-error/10" : stone.hardness >= 7 ? "text-warning bg-warning/10" : "text-tertiary bg-tertiary/10"}`}>
                      H:{stone.hardness}
                    </span>
                  </td>
                  <td className="px-4 py-2.5 text-center text-on-surface font-semibold">
                    {stone.totalOps}
                  </td>
                  <td className="px-4 py-2.5 text-right text-secondary font-bold">
                    {stone.totalArea}
                  </td>
                  <td className="px-4 py-2.5 text-right text-on-surface">
                    {stone.avgSpeed}
                  </td>
                  <td className="px-4 py-2.5 text-right text-tertiary font-semibold">
                    {stone.wireConsumption}
                  </td>
                  <td className="px-4 py-2.5 text-right">
                    <span className={`px-2 py-0.5 rounded text-[10px] font-bold border ${stone.statusColor}`}>
                      {stone.status}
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
