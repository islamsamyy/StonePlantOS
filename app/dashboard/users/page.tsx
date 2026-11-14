export const metadata = {
  title: "Users, Roles & Security Access | WireCut OS",
  description: "Plant manager, shift supervisor, machine operator, and accountant access roles with immutable audit log",
};

export default function UsersPage() {
  const users = [
    {
      id: "USR-01",
      name: "Ahmed Mostafa",
      email: "ahmed.mostafa@marbelila.com",
      role: "Plant Manager",
      roleBadge: "bg-primary/10 text-primary border-primary/30",
      permissions: "Full Admin (Upload, Ingest, Overhaul, Settings, Audits)",
      lastActive: "Active Now",
      status: "ENABLED",
    },
    {
      id: "USR-02",
      name: "Mahmoud Reda",
      email: "m.reda@marbelila.com",
      role: "Shift Supervisor",
      roleBadge: "bg-secondary/10 text-secondary border-secondary/30",
      permissions: "Supervisory (Log Upload, Overrides, WO Create)",
      lastActive: "15 min ago",
      status: "ENABLED",
    },
    {
      id: "USR-03",
      name: "Tarek Mansour",
      email: "t.mansour@marbelila.com",
      role: "Machine Operator",
      roleBadge: "bg-tertiary/10 text-tertiary border-tertiary/30",
      permissions: "Operational (Saw Telemetry, Job Start, Note Entry)",
      lastActive: "2 hours ago",
      status: "ENABLED",
    },
    {
      id: "USR-04",
      name: "Nader Samir",
      email: "n.samir@marbelila.com",
      role: "Accountant",
      roleBadge: "bg-warning/10 text-warning border-warning/30",
      permissions: "Financial (Costing, Tariff Rates, Order Invoicing)",
      lastActive: "Yesterday",
      status: "ENABLED",
    },
    {
      id: "USR-05",
      name: "Kareem Fathy",
      email: "k.fathy@marbelila.com",
      role: "Viewer",
      roleBadge: "bg-surface-container-high text-outline border-outline-variant",
      permissions: "Read-Only (Dashboards, KPIs, Stone Reports)",
      lastActive: "3 days ago",
      status: "ENABLED",
    },
  ];

  return (
    <div className="p-space-lg space-y-space-lg max-w-[1720px] mx-auto w-full">
      {/* Header Banner */}
      <div className="bg-surface-container-low rounded-xl p-space-md flex flex-wrap items-center justify-between gap-space-md border border-outline-variant/60">
        <div className="flex items-center gap-space-md min-w-0">
          <div className="w-10 h-10 rounded-lg bg-surface-container-highest flex items-center justify-center shrink-0 text-secondary">
            <span className="material-symbols-outlined text-[24px]">manage_accounts</span>
          </div>
          <div>
            <div className="flex items-center gap-space-sm flex-wrap">
              <h1 className="font-headline-md text-headline-md text-on-surface tracking-tight font-semibold">
                Users &amp; Role-Based Security Access
              </h1>
              <span className="px-2 py-0.5 rounded-full bg-secondary/15 text-secondary font-label-sm text-[10px] tracking-wider uppercase font-bold">
                5 SPECIFIED ROLES (AGENTS22.md §1)
              </span>
            </div>
            <p className="font-body-sm text-body-sm text-outline mt-0.5">
              Role permissions matrix: plant manager, shift supervisor, machine operator, accountant, viewer. Service-role key server-only.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-space-sm">
          <button className="px-space-sm py-1.5 rounded bg-surface-container hover:bg-surface-container-high text-on-surface font-label-sm text-label-sm uppercase flex items-center gap-1 transition-colors">
            <span className="material-symbols-outlined text-[15px]">security</span>
            Security Audit Log
          </button>
          <button className="px-space-sm py-1.5 rounded bg-secondary text-on-secondary font-label-sm text-label-sm uppercase font-semibold flex items-center gap-1 hover:bg-secondary-fixed transition-colors">
            <span className="material-symbols-outlined text-[15px]">person_add</span>
            Invite User
          </button>
        </div>
      </div>

      {/* Users Table */}
      <div className="bg-surface-container rounded-xl p-space-md border border-outline-variant/60 space-y-space-md">
        <div className="flex items-center justify-between pb-1">
          <h2 className="font-headline-sm text-headline-sm text-on-surface font-semibold">
            Authorized Personnel Directory
          </h2>
          <span className="font-mono text-[11px] text-outline">
            Row Level Security (RLS) active on all factory tables
          </span>
        </div>

        <div className="overflow-x-auto rounded-lg bg-surface-container-lowest">
          <table className="w-full text-left border-collapse text-body-sm">
            <thead>
              <tr className="bg-surface-container-low text-outline font-label-sm text-[11px] uppercase tracking-wider h-9">
                <th className="px-4 py-2">User ID</th>
                <th className="px-4 py-2">Full Name</th>
                <th className="px-4 py-2">Email Address</th>
                <th className="px-4 py-2">Assigned Role</th>
                <th className="px-4 py-2">Granted Capabilities</th>
                <th className="px-4 py-2">Last Activity</th>
                <th className="px-4 py-2 text-right">Access Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-surface-container-high/40 font-mono text-[12px]">
              {users.map((u) => (
                <tr key={u.id} className="hover:bg-surface-container-high/40 transition-colors">
                  <td className="px-4 py-2.5 text-secondary font-bold font-mono">
                    {u.id}
                  </td>
                  <td className="px-4 py-2.5 text-on-surface font-sans font-semibold">
                    {u.name}
                  </td>
                  <td className="px-4 py-2.5 text-outline text-[11px]">
                    {u.email}
                  </td>
                  <td className="px-4 py-2.5">
                    <span className={`px-2 py-0.5 rounded text-[10px] font-bold border font-sans ${u.roleBadge}`}>
                      {u.role}
                    </span>
                  </td>
                  <td className="px-4 py-2.5 text-on-surface-variant font-sans text-[11px]">
                    {u.permissions}
                  </td>
                  <td className="px-4 py-2.5 text-outline text-[11px]">
                    {u.lastActive}
                  </td>
                  <td className="px-4 py-2.5 text-right">
                    <span className="px-2 py-0.5 rounded text-[10px] font-bold text-tertiary bg-tertiary/10 border border-tertiary/30">
                      {u.status}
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
