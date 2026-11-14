export const metadata = {
  title: "Factory Consumables & Diamond Wire Inventory | WireCut OS",
  description: "Diamond wire reels, guide rollers, diamond beads, coolant slurry, and spare parts warehouse tracking",
};

export default function InventoryPage() {
  const inventoryItems = [
    {
      sku: "DW-60W-P12",
      name: "Pellegrini 60-Wire Diamond Reel Set",
      category: "Diamond Wire",
      location: "Warehouse Bay 3A",
      stock: "12,400 m",
      minLevel: "6,000 m",
      unitCost: "$4.18 / m",
      status: "IN STOCK",
      statusColor: "text-tertiary bg-tertiary/10 border-tertiary/30",
    },
    {
      sku: "GR-SET-104",
      name: "Polyurethane Guide Roller Grooves (Sets 1-6)",
      category: "Guide Rollers",
      location: "Tool Crib Rack 2",
      stock: "18 sets",
      minLevel: "8 sets",
      unitCost: "$680.00 / set",
      status: "IN STOCK",
      statusColor: "text-tertiary bg-tertiary/10 border-tertiary/30",
    },
    {
      sku: "BD-HIP-4050",
      name: "Sintered Cobalt-Bronze Diamond Beads (40-50 Mesh)",
      category: "Diamond Consumables",
      location: "Secure Vault 1",
      stock: "4,500 pcs",
      minLevel: "2,000 pcs",
      unitCost: "$1.85 / pc",
      status: "IN STOCK",
      statusColor: "text-tertiary bg-tertiary/10 border-tertiary/30",
    },
    {
      sku: "SL-CHEM-FL9",
      name: "Coolant & Anti-Rust Cutting Flocculant Fluid",
      category: "Slurry & Coolant",
      location: "Chemical Store Tank 2",
      stock: "850 L",
      minLevel: "1,200 L",
      unitCost: "$3.40 / L",
      status: "REORDER LEVEL",
      statusColor: "text-warning bg-warning/10 border-warning/30",
    },
    {
      sku: "BRG-SKF-7320",
      name: "Main Drive Spindle Bearings (SKF Explorer)",
      category: "Mechanical Spares",
      location: "Tool Crib Rack 4",
      stock: "4 units",
      minLevel: "2 units",
      unitCost: "$1,450.00 / unit",
      status: "IN STOCK",
      statusColor: "text-tertiary bg-tertiary/10 border-tertiary/30",
    },
  ];

  return (
    <div className="p-space-lg space-y-space-lg max-w-[1720px] mx-auto w-full">
      {/* Header Banner */}
      <div className="bg-surface-container-low rounded-xl p-space-md flex flex-wrap items-center justify-between gap-space-md border border-outline-variant/60">
        <div className="flex items-center gap-space-md min-w-0">
          <div className="w-10 h-10 rounded-lg bg-surface-container-highest flex items-center justify-center shrink-0 text-secondary">
            <span className="material-symbols-outlined text-[24px]">inventory_2</span>
          </div>
          <div>
            <div className="flex items-center gap-space-sm flex-wrap">
              <h1 className="font-headline-md text-headline-md text-on-surface tracking-tight font-semibold">
                Factory Consumables &amp; Diamond Wire Inventory
              </h1>
              <span className="px-2 py-0.5 rounded-full bg-secondary/15 text-secondary font-label-sm text-[10px] tracking-wider uppercase font-bold">
                ERP PHASE 2 WAREHOUSE
              </span>
            </div>
            <p className="font-body-sm text-body-sm text-outline mt-0.5">
              Stock levels for diamond wire reels, guide rollers (sets 1–6), diamond beads, lubricants, and spare parts.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-space-sm">
          <button className="px-space-sm py-1.5 rounded bg-surface-container hover:bg-surface-container-high text-on-surface font-label-sm text-label-sm uppercase flex items-center gap-1 transition-colors">
            <span className="material-symbols-outlined text-[15px]">sync_alt</span>
            Stock Movement
          </button>
          <button className="px-space-sm py-1.5 rounded bg-secondary text-on-secondary font-label-sm text-label-sm uppercase font-semibold flex items-center gap-1 hover:bg-secondary-fixed transition-colors">
            <span className="material-symbols-outlined text-[15px]">add</span>
            Receive Item
          </button>
        </div>
      </div>

      {/* KPI Blocks */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-space-sm">
        <div className="bg-surface-container rounded-lg p-space-sm border border-outline-variant/60">
          <span className="font-label-sm text-[10px] uppercase text-outline">Total Inventory Value</span>
          <div className="font-data-display text-data-display text-secondary font-bold mt-1">
            $184,350 <span className="text-[14px] font-normal text-on-surface-variant">USD</span>
          </div>
          <span className="font-mono text-[11px] text-outline mt-1">Diamond wire represents 77.4%</span>
        </div>

        <div className="bg-surface-container rounded-lg p-space-sm border border-outline-variant/60">
          <span className="font-label-sm text-[10px] uppercase text-outline">Active Wire on Standby</span>
          <div className="font-data-display text-data-display text-on-surface font-bold mt-1">
            12,400 <span className="text-[14px] font-normal text-on-surface-variant">m</span>
          </div>
          <span className="font-mono text-[11px] text-tertiary mt-1">3 Full Gang Replacements Ready</span>
        </div>

        <div className="bg-surface-container rounded-lg p-space-sm border border-outline-variant/60">
          <span className="font-label-sm text-[10px] uppercase text-outline">Items Under Reorder Point</span>
          <div className="font-data-display text-data-display text-warning font-bold mt-1">
            1 <span className="text-[14px] font-normal text-on-surface-variant">item alert</span>
          </div>
          <span className="font-mono text-[11px] text-warning/80 mt-1">Coolant Flocculant Fluid (850L)</span>
        </div>

        <div className="bg-surface-container rounded-lg p-space-sm border border-outline-variant/60">
          <span className="font-label-sm text-[10px] uppercase text-outline">Guide Roller Grooves</span>
          <div className="font-data-display text-data-display text-tertiary font-bold mt-1">
            Sets 1–6
          </div>
          <span className="font-mono text-[11px] text-outline mt-1">Tracked via groove_use_no</span>
        </div>
      </div>

      {/* Inventory Table */}
      <div className="bg-surface-container rounded-xl p-space-md border border-outline-variant/60 space-y-space-md">
        <div className="flex items-center justify-between pb-1">
          <h2 className="font-headline-sm text-headline-sm text-on-surface font-semibold">
            Warehouse Master Ledger
          </h2>
          <span className="font-mono text-[11px] text-outline">
            Wire serials link directly between inventory and wire_kpis
          </span>
        </div>

        <div className="overflow-x-auto rounded-lg bg-surface-container-lowest">
          <table className="w-full text-left border-collapse text-body-sm">
            <thead>
              <tr className="bg-surface-container-low text-outline font-label-sm text-[11px] uppercase tracking-wider h-9">
                <th className="px-4 py-2">Item SKU</th>
                <th className="px-4 py-2">Item Description</th>
                <th className="px-4 py-2">Category</th>
                <th className="px-4 py-2">Location</th>
                <th className="px-4 py-2 text-right">In Stock</th>
                <th className="px-4 py-2 text-right">Min Level</th>
                <th className="px-4 py-2 text-right">Unit Value</th>
                <th className="px-4 py-2 text-right">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-surface-container-high/40 font-mono text-[12px]">
              {inventoryItems.map((item) => (
                <tr key={item.sku} className="hover:bg-surface-container-high/40 transition-colors">
                  <td className="px-4 py-2.5 text-secondary font-bold font-mono">
                    {item.sku}
                  </td>
                  <td className="px-4 py-2.5 text-on-surface font-sans font-semibold">
                    {item.name}
                  </td>
                  <td className="px-4 py-2.5 text-outline font-sans text-[11px]">
                    {item.category}
                  </td>
                  <td className="px-4 py-2.5 text-on-surface-variant font-sans text-[11px]">
                    {item.location}
                  </td>
                  <td className="px-4 py-2.5 text-right text-on-surface font-bold">
                    {item.stock}
                  </td>
                  <td className="px-4 py-2.5 text-right text-outline">
                    {item.minLevel}
                  </td>
                  <td className="px-4 py-2.5 text-right text-tertiary">
                    {item.unitCost}
                  </td>
                  <td className="px-4 py-2.5 text-right">
                    <span className={`px-2 py-0.5 rounded text-[10px] font-bold border ${item.statusColor}`}>
                      {item.status}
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
