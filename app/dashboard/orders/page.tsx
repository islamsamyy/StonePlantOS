export const metadata = {
  title: "Orders & Customers Fulfillment | WireCut OS",
  description: "Customer sales orders, slab allocation from completed cut operations, and fulfillment tracking",
};

export default function OrdersPage() {
  const orders = [
    {
      id: "SO-2024-89",
      customer: "Al-Ahram Architectural Finishes",
      stone: "Spanish Emperador",
      thickness: "20 mm",
      targetArea: "4,500 m²",
      allocatedArea: "3,225 m²",
      fulfillment: "71.7%",
      dueDate: "2024-11-15",
      status: "CUTTING IN PROGRESS",
      statusColor: "text-secondary bg-secondary/10 border-secondary/30",
    },
    {
      id: "SO-2024-88",
      customer: "Nile Luxury Marble Exports",
      stone: "Volakas White",
      thickness: "20 mm",
      targetArea: "2,800 m²",
      allocatedArea: "2,800 m²",
      fulfillment: "100.0%",
      dueDate: "2024-11-05",
      status: "READY FOR PACKING",
      statusColor: "text-tertiary bg-tertiary/10 border-tertiary/30",
    },
    {
      id: "SO-2024-87",
      customer: "Cairo Modern Stone Ltd",
      stone: "Botticino Classico",
      thickness: "30 mm",
      targetArea: "3,200 m²",
      allocatedArea: "1,600 m²",
      fulfillment: "50.0%",
      dueDate: "2024-11-20",
      status: "QUEUED FOR SAW #02",
      statusColor: "text-warning bg-warning/10 border-warning/30",
    },
    {
      id: "SO-2024-86",
      customer: "Red Sea Resorts Development",
      stone: "Bianco Carrara C12",
      thickness: "20 mm",
      targetArea: "5,000 m²",
      allocatedArea: "5,000 m²",
      fulfillment: "100.0%",
      dueDate: "2024-10-31",
      status: "DISPATCHED",
      statusColor: "text-primary bg-primary/10 border-primary/30",
    },
  ];

  return (
    <div className="p-space-lg space-y-space-lg max-w-[1720px] mx-auto w-full">
      {/* Header Banner */}
      <div className="bg-surface-container-low rounded-xl p-space-md flex flex-wrap items-center justify-between gap-space-md border border-outline-variant/60">
        <div className="flex items-center gap-space-md min-w-0">
          <div className="w-10 h-10 rounded-lg bg-surface-container-highest flex items-center justify-center shrink-0 text-secondary">
            <span className="material-symbols-outlined text-[24px]">receipt_long</span>
          </div>
          <div>
            <div className="flex items-center gap-space-sm flex-wrap">
              <h1 className="font-headline-md text-headline-md text-on-surface tracking-tight font-semibold">
                Customer Orders &amp; Slab Allocation
              </h1>
              <span className="px-2 py-0.5 rounded-full bg-secondary/15 text-secondary font-label-sm text-[10px] tracking-wider uppercase font-bold">
                ERP PHASE 2 SALES
              </span>
            </div>
            <p className="font-body-sm text-body-sm text-outline mt-0.5">
              Sales order lines, slab reservation from cut operations (operation_stones), customer accounts, and dispatch tracking.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-space-sm">
          <button className="px-space-sm py-1.5 rounded bg-surface-container hover:bg-surface-container-high text-on-surface font-label-sm text-label-sm uppercase flex items-center gap-1 transition-colors">
            <span className="material-symbols-outlined text-[15px]">people</span>
            Customer Directory
          </button>
          <button className="px-space-sm py-1.5 rounded bg-secondary text-on-secondary font-label-sm text-label-sm uppercase font-semibold flex items-center gap-1 hover:bg-secondary-fixed transition-colors">
            <span className="material-symbols-outlined text-[15px]">add</span>
            New Sales Order
          </button>
        </div>
      </div>

      {/* KPI Blocks */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-space-sm">
        <div className="bg-surface-container rounded-lg p-space-sm border border-outline-variant/60">
          <span className="font-label-sm text-[10px] uppercase text-outline">Open Contract Volume</span>
          <div className="font-data-display text-data-display text-on-surface font-bold mt-1">
            15,500 <span className="text-[14px] font-normal text-on-surface-variant">m²</span>
          </div>
          <span className="font-mono text-[11px] text-tertiary mt-1">12,625 m² Allocated (81.5%)</span>
        </div>

        <div className="bg-surface-container rounded-lg p-space-sm border border-outline-variant/60">
          <span className="font-label-sm text-[10px] uppercase text-outline">Ready for Dispatch</span>
          <div className="font-data-display text-data-display text-tertiary font-bold mt-1">
            2,800 <span className="text-[14px] font-normal text-on-surface-variant">m²</span>
          </div>
          <span className="font-mono text-[11px] text-tertiary mt-1">Nile Luxury Exports</span>
        </div>

        <div className="bg-surface-container rounded-lg p-space-sm border border-outline-variant/60">
          <span className="font-label-sm text-[10px] uppercase text-outline">Active Cutting Allocation</span>
          <div className="font-data-display text-data-display text-secondary font-bold mt-1">
            4,825 <span className="text-[14px] font-normal text-on-surface-variant">m²</span>
          </div>
          <span className="font-mono text-[11px] text-outline mt-1">Saws #01, #02, #03 Slicing</span>
        </div>

        <div className="bg-surface-container rounded-lg p-space-sm border border-outline-variant/60">
          <span className="font-label-sm text-[10px] uppercase text-outline">On-Time Delivery Rate</span>
          <div className="font-data-display text-data-display text-primary font-bold mt-1">
            96.8%
          </div>
          <span className="font-mono text-[11px] text-outline mt-1">Past 90 Days</span>
        </div>
      </div>

      {/* Orders Table */}
      <div className="bg-surface-container rounded-xl p-space-md border border-outline-variant/60 space-y-space-md">
        <div className="flex items-center justify-between pb-1">
          <h2 className="font-headline-sm text-headline-sm text-on-surface font-semibold">
            Sales Orders &amp; Material Allocation Ledger
          </h2>
          <span className="font-mono text-[11px] text-outline">
            Slabs allocated directly from completed operations and verified loop inventory
          </span>
        </div>

        <div className="overflow-x-auto rounded-lg bg-surface-container-lowest">
          <table className="w-full text-left border-collapse text-body-sm">
            <thead>
              <tr className="bg-surface-container-low text-outline font-label-sm text-[11px] uppercase tracking-wider h-9">
                <th className="px-4 py-2">Order #</th>
                <th className="px-4 py-2">Client / Project</th>
                <th className="px-4 py-2">Stone Specification</th>
                <th className="px-4 py-2 text-right">Target m²</th>
                <th className="px-4 py-2 text-right">Allocated m²</th>
                <th className="px-4 py-2 text-center">Fulfillment</th>
                <th className="px-4 py-2 text-center">Due Date</th>
                <th className="px-4 py-2 text-right">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-surface-container-high/40 font-mono text-[12px]">
              {orders.map((ord) => (
                <tr key={ord.id} className="hover:bg-surface-container-high/40 transition-colors">
                  <td className="px-4 py-2.5 text-secondary font-bold font-mono">
                    {ord.id}
                  </td>
                  <td className="px-4 py-2.5 text-on-surface font-sans font-semibold">
                    {ord.customer}
                  </td>
                  <td className="px-4 py-2.5 text-on-surface-variant font-sans text-[11px]">
                    {ord.stone} ({ord.thickness})
                  </td>
                  <td className="px-4 py-2.5 text-right text-on-surface font-bold">
                    {ord.targetArea}
                  </td>
                  <td className="px-4 py-2.5 text-right text-secondary font-bold">
                    {ord.allocatedArea}
                  </td>
                  <td className="px-4 py-2.5 text-center text-tertiary font-bold">
                    {ord.fulfillment}
                  </td>
                  <td className="px-4 py-2.5 text-center text-outline">
                    {ord.dueDate}
                  </td>
                  <td className="px-4 py-2.5 text-right">
                    <span className={`px-2 py-0.5 rounded text-[10px] font-bold border ${ord.statusColor}`}>
                      {ord.status}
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
