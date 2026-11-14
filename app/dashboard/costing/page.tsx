export const metadata = {
  title: "Costing & Stone Margin Engine | WireCut OS",
  description: "Unit economic analysis, diamond wire amortized cost, electricity tariffs, labor rates, and margin per stone",
};

export default function CostingPage() {
  const stoneCostings = [
    {
      stone: "Spanish Emperador (H:10)",
      wireCostM2: "$17.22",
      powerCostM2: "$1.51",
      laborCostM2: "$2.80",
      overheadM2: "$1.40",
      totalCostM2: "$22.93",
      sellingPriceM2: "$48.00",
      grossMargin: "52.2%",
      marginStatus: "HIGH MARGIN",
      marginColor: "text-tertiary bg-tertiary/10 border-tertiary/30",
    },
    {
      stone: "Botticino Classico (H:7)",
      wireCostM2: "$16.09",
      powerCostM2: "$1.30",
      laborCostM2: "$2.50",
      overheadM2: "$1.25",
      totalCostM2: "$21.14",
      sellingPriceM2: "$42.00",
      grossMargin: "49.7%",
      marginStatus: "HEALTHY",
      marginColor: "text-secondary bg-secondary/10 border-secondary/30",
    },
    {
      stone: "Volakas White (H:6)",
      wireCostM2: "$15.13",
      powerCostM2: "$1.16",
      laborCostM2: "$2.30",
      overheadM2: "$1.15",
      totalCostM2: "$19.74",
      sellingPriceM2: "$55.00",
      grossMargin: "64.1%",
      marginStatus: "PREMIUM",
      marginColor: "text-tertiary bg-tertiary/10 border-tertiary/30",
    },
    {
      stone: "Bianco Carrara C12 (H:5)",
      wireCostM2: "$14.21",
      powerCostM2: "$1.02",
      laborCostM2: "$2.10",
      overheadM2: "$1.05",
      totalCostM2: "$18.38",
      sellingPriceM2: "$38.00",
      grossMargin: "51.6%",
      marginStatus: "HIGH MARGIN",
      marginColor: "text-tertiary bg-tertiary/10 border-tertiary/30",
    },
    {
      stone: "Turkish Piatra Grey (H:8)",
      wireCostM2: "$16.93",
      powerCostM2: "$1.45",
      laborCostM2: "$2.70",
      overheadM2: "$1.35",
      totalCostM2: "$22.43",
      sellingPriceM2: "$36.00",
      grossMargin: "37.7%",
      marginStatus: "TIGHT MARGIN",
      marginColor: "text-warning bg-warning/10 border-warning/30",
    },
  ];

  return (
    <div className="p-space-lg space-y-space-lg max-w-[1720px] mx-auto w-full">
      {/* Header Banner */}
      <div className="bg-surface-container-low rounded-xl p-space-md flex flex-wrap items-center justify-between gap-space-md border border-outline-variant/60">
        <div className="flex items-center gap-space-md min-w-0">
          <div className="w-10 h-10 rounded-lg bg-surface-container-highest flex items-center justify-center shrink-0 text-secondary">
            <span className="material-symbols-outlined text-[24px]">request_quote</span>
          </div>
          <div>
            <div className="flex items-center gap-space-sm flex-wrap">
              <h1 className="font-headline-md text-headline-md text-on-surface tracking-tight font-semibold">
                Costing &amp; Gross Margin Engine
              </h1>
              <span className="px-2 py-0.5 rounded-full bg-secondary/15 text-secondary font-label-sm text-[10px] tracking-wider uppercase font-bold">
                ERP PHASE 2 FINANCIALS
              </span>
            </div>
            <p className="font-body-sm text-body-sm text-outline mt-0.5">
              Cost allocation per cut operation and per m²: diamond wire amortized consumption, TOU electricity, labour, and stone margin.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-space-sm">
          <button className="px-space-sm py-1.5 rounded bg-surface-container hover:bg-surface-container-high text-on-surface font-label-sm text-label-sm uppercase flex items-center gap-1 transition-colors">
            <span className="material-symbols-outlined text-[15px]">tune</span>
            Rate Parameters
          </button>
          <button className="px-space-sm py-1.5 rounded bg-secondary text-on-secondary font-label-sm text-label-sm uppercase font-semibold flex items-center gap-1 hover:bg-secondary-fixed transition-colors">
            <span className="material-symbols-outlined text-[15px]">file_download</span>
            Export Margin Report
          </button>
        </div>
      </div>

      {/* KPI Blocks */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-space-sm">
        <div className="bg-surface-container rounded-lg p-space-sm border border-outline-variant/60">
          <span className="font-label-sm text-[10px] uppercase text-outline">Mean Production Cost</span>
          <div className="font-data-display text-data-display text-on-surface font-bold mt-1">
            $20.92 <span className="text-[14px] font-normal text-on-surface-variant">/ m²</span>
          </div>
          <span className="font-mono text-[11px] text-tertiary mt-1">Wire represents 77.2%</span>
        </div>

        <div className="bg-surface-container rounded-lg p-space-sm border border-outline-variant/60">
          <span className="font-label-sm text-[10px] uppercase text-outline">Blended Plant Margin</span>
          <div className="font-data-display text-data-display text-tertiary font-bold mt-1">
            51.1%
          </div>
          <span className="font-mono text-[11px] text-tertiary mt-1">+2.4% vs 2023 Benchmark</span>
        </div>

        <div className="bg-surface-container rounded-lg p-space-sm border border-outline-variant/60">
          <span className="font-label-sm text-[10px] uppercase text-outline">Diamond Wire Unit Rate</span>
          <div className="font-data-display text-data-display text-secondary font-bold mt-1">
            $4.18 <span className="text-[14px] font-normal text-on-surface-variant">/ m</span>
          </div>
          <span className="font-mono text-[11px] text-outline mt-1">Amortized purchase index</span>
        </div>

        <div className="bg-surface-container rounded-lg p-space-sm border border-outline-variant/60">
          <span className="font-label-sm text-[10px] uppercase text-outline">Electricity Tariff Average</span>
          <div className="font-data-display text-data-display text-primary font-bold mt-1">
            $0.082 <span className="text-[14px] font-normal text-on-surface-variant">/ kWh</span>
          </div>
          <span className="font-mono text-[11px] text-outline mt-1">Blended TOU Mid-Peak</span>
        </div>
      </div>

      {/* Cost Table */}
      <div className="bg-surface-container rounded-xl p-space-md border border-outline-variant/60 space-y-space-md">
        <div className="flex items-center justify-between pb-1">
          <h2 className="font-headline-sm text-headline-sm text-on-surface font-semibold">
            Unit Cost &amp; Profitability by Marble Variety
          </h2>
          <span className="font-mono text-[11px] text-outline">
            Unit formulas: Wire consumption (m/m²) × $4.18/m + Energy intensity (kWh/m²) × $0.082/kWh + Labor
          </span>
        </div>

        <div className="overflow-x-auto rounded-lg bg-surface-container-lowest">
          <table className="w-full text-left border-collapse text-body-sm">
            <thead>
              <tr className="bg-surface-container-low text-outline font-label-sm text-[11px] uppercase tracking-wider h-9">
                <th className="px-4 py-2">Stone Variety</th>
                <th className="px-4 py-2 text-right">Wire Cost / m²</th>
                <th className="px-4 py-2 text-right">Power Cost / m²</th>
                <th className="px-4 py-2 text-right">Labor / m²</th>
                <th className="px-4 py-2 text-right">Overhead / m²</th>
                <th className="px-4 py-2 text-right">Total Cost / m²</th>
                <th className="px-4 py-2 text-right">Sale Price / m²</th>
                <th className="px-4 py-2 text-right">Gross Margin</th>
                <th className="px-4 py-2 text-right">Tier</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-surface-container-high/40 font-mono text-[12px]">
              {stoneCostings.map((cost) => (
                <tr key={cost.stone} className="hover:bg-surface-container-high/40 transition-colors">
                  <td className="px-4 py-2.5 text-on-surface font-sans font-semibold">
                    {cost.stone}
                  </td>
                  <td className="px-4 py-2.5 text-right text-secondary font-bold">
                    {cost.wireCostM2}
                  </td>
                  <td className="px-4 py-2.5 text-right text-primary">
                    {cost.powerCostM2}
                  </td>
                  <td className="px-4 py-2.5 text-right text-outline">
                    {cost.laborCostM2}
                  </td>
                  <td className="px-4 py-2.5 text-right text-outline">
                    {cost.overheadM2}
                  </td>
                  <td className="px-4 py-2.5 text-right text-on-surface font-bold">
                    {cost.totalCostM2}
                  </td>
                  <td className="px-4 py-2.5 text-right text-on-surface font-semibold">
                    {cost.sellingPriceM2}
                  </td>
                  <td className="px-4 py-2.5 text-right text-tertiary font-bold">
                    {cost.grossMargin}
                  </td>
                  <td className="px-4 py-2.5 text-right">
                    <span className={`px-2 py-0.5 rounded text-[10px] font-bold border ${cost.marginColor}`}>
                      {cost.marginStatus}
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
