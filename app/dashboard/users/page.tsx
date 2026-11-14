import { createUserServerClient } from "@/lib/supabase/server";
import { getCurrentProfile } from "@/lib/auth";
import {
  updateUserRoleAction,
  toggleUserActiveAction,
  createOrInviteUserAction,
} from "./actions";

export const metadata = {
  title: "Users, Roles & Security Audit Log | WireCut OS",
  description:
    "Plant manager, shift supervisor, machine operator, accountant, and viewer access roles with immutable audit log",
};

const ROLE_CAPABILITIES: Record<string, string> = {
  admin: "Full Admin (All tables, Users & Roles, Settings, Storage, Audit Log)",
  supervisor: "Supervisor (Upload logs, Resolve Data Checks, Edit Stones/Wires/ERP)",
  operator: "Operator (Read all + Upload Machine/Operations/Steps CSV Logs, Work Orders)",
  accountant: "Accountant (Read all + Edit Costing Inputs, Customers, Orders & Allocations)",
  viewer: "Viewer (Read-Only Dashboards, KPIs, Stone & Wire Reports)",
};

export default async function UsersPage() {
  const currentProfile = await getCurrentProfile();
  const isAdmin = currentProfile?.role === "admin";
  const supabase = await createUserServerClient();

  const [profilesRes, auditRes] = await Promise.all([
    supabase
      .from("profiles")
      .select("id, email, full_name, role, is_active, created_at, updated_at")
      .order("created_at", { ascending: true }),
    supabase
      .from("audit_log")
      .select("id, actor_id, actor_role, action, table_name, row_id, created_at")
      .order("created_at", { ascending: false })
      .limit(50),
  ]);

  const profiles = profilesRes.data ?? [];
  const auditLogs = auditRes.data ?? [];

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
                Users, Role-Based Access &amp; Audit Log
              </h1>
              <span className="px-2 py-0.5 rounded-full bg-secondary/15 text-secondary font-label-sm text-[10px] tracking-wider uppercase font-bold">
                LIVE SUPABASE AUTH &amp; RLS
              </span>
            </div>
            <p className="font-body-sm text-body-sm text-outline mt-0.5">
              Roles enforced in Postgres RLS: admin · supervisor · operator · accountant · viewer.
            </p>
          </div>
        </div>
      </div>

      {/* Admin Invite / Create User Form */}
      {isAdmin && (
        <div className="bg-surface-container rounded-xl p-space-md border border-outline-variant/60 space-y-space-sm">
          <h2 className="font-headline-sm text-headline-sm text-on-surface font-semibold">
            Provision New Factory User Account
          </h2>
          <form
            action={createOrInviteUserAction}
            className="grid grid-cols-1 md:grid-cols-5 gap-space-sm items-end"
          >
            <div>
              <label className="block font-label-sm text-[10px] uppercase text-outline mb-1">
                Full Name
              </label>
              <input
                type="text"
                name="fullName"
                required
                placeholder="e.g. Mahmoud Reda"
                className="w-full h-9 px-3 rounded bg-surface-container-lowest border border-outline-variant text-on-surface text-body-sm"
              />
            </div>
            <div>
              <label className="block font-label-sm text-[10px] uppercase text-outline mb-1">
                Email Address
              </label>
              <input
                type="email"
                name="email"
                required
                placeholder="m.reda@marbelila.com"
                className="w-full h-9 px-3 rounded bg-surface-container-lowest border border-outline-variant text-on-surface text-body-sm"
              />
            </div>
            <div>
              <label className="block font-label-sm text-[10px] uppercase text-outline mb-1">
                Initial Password
              </label>
              <input
                type="password"
                name="password"
                required
                minLength={6}
                placeholder="Min 6 chars"
                className="w-full h-9 px-3 rounded bg-surface-container-lowest border border-outline-variant text-on-surface text-body-sm"
              />
            </div>
            <div>
              <label className="block font-label-sm text-[10px] uppercase text-outline mb-1">
                Assigned Role
              </label>
              <select
                name="role"
                defaultValue="operator"
                className="w-full h-9 px-2 rounded bg-surface-container-lowest border border-outline-variant text-on-surface text-body-sm"
              >
                <option value="admin">admin</option>
                <option value="supervisor">supervisor</option>
                <option value="operator">operator</option>
                <option value="accountant">accountant</option>
                <option value="viewer">viewer</option>
              </select>
            </div>
            <button
              type="submit"
              className="h-9 px-4 rounded bg-secondary text-on-secondary font-label-sm text-label-sm uppercase font-semibold hover:bg-secondary-fixed transition-colors"
            >
              + Create User
            </button>
          </form>
        </div>
      )}

      {/* Users Table */}
      <div className="bg-surface-container rounded-xl p-space-md border border-outline-variant/60 space-y-space-md">
        <div className="flex items-center justify-between pb-1">
          <h2 className="font-headline-sm text-headline-sm text-on-surface font-semibold">
            Authorized Personnel Directory ({profiles.length})
          </h2>
          <span className="font-mono text-[11px] text-outline">
            Row Level Security (RLS) active on all 28 tables &amp; 12 views
          </span>
        </div>

        <div className="overflow-x-auto rounded-lg bg-surface-container-lowest">
          <table className="w-full text-left border-collapse text-body-sm">
            <thead>
              <tr className="bg-surface-container-low text-outline font-label-sm text-[11px] uppercase tracking-wider h-9">
                <th className="px-4 py-2">User UUID</th>
                <th className="px-4 py-2">Full Name</th>
                <th className="px-4 py-2">Email Address</th>
                <th className="px-4 py-2">Assigned Role</th>
                <th className="px-4 py-2">Granted Capabilities</th>
                <th className="px-4 py-2">Created</th>
                <th className="px-4 py-2 text-right">Status / Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-surface-container-high/40 font-mono text-[12px]">
              {profiles.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-4 py-8 text-center text-outline font-sans">
                    No user profiles found in Supabase.
                  </td>
                </tr>
              ) : (
                profiles.map((u) => (
                  <tr key={u.id} className="hover:bg-surface-container-high/40 transition-colors">
                    <td className="px-4 py-2.5 text-secondary font-bold font-mono">
                      {u.id.slice(0, 8)}…
                    </td>
                    <td className="px-4 py-2.5 text-on-surface font-sans font-semibold">
                      {u.full_name || "—"}
                    </td>
                    <td className="px-4 py-2.5 text-outline text-[11px]">{u.email}</td>
                    <td className="px-4 py-2.5">
                      {isAdmin ? (
                        <form action={updateUserRoleAction} className="inline-flex items-center gap-1.5">
                          <input type="hidden" name="userId" value={u.id} />
                          <select
                            name="role"
                            defaultValue={u.role}
                            aria-label={`Role for ${u.email}`}
                            className="h-7 px-2 rounded bg-surface-container border border-outline-variant text-on-surface text-xs font-sans"
                          >
                            <option value="admin">admin</option>
                            <option value="supervisor">supervisor</option>
                            <option value="operator">operator</option>
                            <option value="accountant">accountant</option>
                            <option value="viewer">viewer</option>
                          </select>
                          <button
                            type="submit"
                            className="px-2 py-1 rounded bg-primary-container text-on-primary-container text-[10px] font-sans uppercase font-semibold"
                          >
                            Save
                          </button>
                        </form>
                      ) : (
                        <span className="px-2 py-0.5 rounded text-[10px] font-bold border font-sans bg-primary/10 text-primary border-primary/30 uppercase">
                          {u.role}
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-2.5 text-on-surface-variant font-sans text-[11px]">
                      {ROLE_CAPABILITIES[u.role] ?? "—"}
                    </td>
                    <td className="px-4 py-2.5 text-outline text-[11px]">
                      {u.created_at ? u.created_at.slice(0, 10) : "—"}
                    </td>
                    <td className="px-4 py-2.5 text-right">
                      {isAdmin ? (
                        <form action={toggleUserActiveAction} className="inline">
                          <input type="hidden" name="userId" value={u.id} />
                          <input
                            type="hidden"
                            name="isActive"
                            value={u.is_active ? "false" : "true"}
                          />
                          <button
                            type="submit"
                            className={`px-2 py-0.5 rounded text-[10px] font-bold border ${
                              u.is_active
                                ? "text-tertiary bg-tertiary/10 border-tertiary/30"
                                : "text-error bg-error/10 border-error/30"
                            }`}
                          >
                            {u.is_active ? "ACTIVE (CLICK TO DISABLE)" : "DISABLED (CLICK TO ENABLE)"}
                          </button>
                        </form>
                      ) : (
                        <span
                          className={`px-2 py-0.5 rounded text-[10px] font-bold border ${
                            u.is_active
                              ? "text-tertiary bg-tertiary/10 border-tertiary/30"
                              : "text-error bg-error/10 border-error/30"
                          }`}
                        >
                          {u.is_active ? "ACTIVE" : "DISABLED"}
                        </span>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Immutable Audit Log Table */}
      <div className="bg-surface-container rounded-xl p-space-md border border-outline-variant/60 space-y-space-md">
        <div className="flex items-center justify-between pb-1">
          <h2 className="font-headline-sm text-headline-sm text-on-surface font-semibold">
            Database Write Audit Log (Latest 50 Mutations)
          </h2>
          <span className="font-mono text-[11px] text-outline">
            Automatic Postgres AFTER INSERT/UPDATE/DELETE Triggers (`public.audit_log`)
          </span>
        </div>

        <div className="overflow-x-auto rounded-lg bg-surface-container-lowest">
          <table className="w-full text-left border-collapse text-body-sm">
            <thead>
              <tr className="bg-surface-container-low text-outline font-label-sm text-[11px] uppercase tracking-wider h-9">
                <th className="px-4 py-2">Audit ID</th>
                <th className="px-4 py-2">Timestamp</th>
                <th className="px-4 py-2">Action</th>
                <th className="px-4 py-2">Table</th>
                <th className="px-4 py-2">Row ID</th>
                <th className="px-4 py-2">Actor Role</th>
                <th className="px-4 py-2">Actor UUID</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-surface-container-high/40 font-mono text-[12px]">
              {auditLogs.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-4 py-8 text-center text-outline font-sans">
                    No audit log entries visible (requires admin or supervisor role).
                  </td>
                </tr>
              ) : (
                auditLogs.map((a) => (
                  <tr key={a.id} className="hover:bg-surface-container-high/40">
                    <td className="px-4 py-2 text-secondary">#{a.id}</td>
                    <td className="px-4 py-2 text-on-surface">
                      {a.created_at.replace("T", " ").slice(0, 19)}
                    </td>
                    <td className="px-4 py-2">
                      <span
                        className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                          a.action === "INSERT"
                            ? "bg-tertiary/15 text-tertiary"
                            : a.action === "UPDATE"
                            ? "bg-secondary/15 text-secondary"
                            : "bg-error/15 text-error"
                        }`}
                      >
                        {a.action}
                      </span>
                    </td>
                    <td className="px-4 py-2 text-primary">{a.table_name}</td>
                    <td className="px-4 py-2 text-on-surface-variant">{a.row_id ?? "—"}</td>
                    <td className="px-4 py-2 text-outline uppercase">{a.actor_role ?? "system"}</td>
                    <td className="px-4 py-2 text-outline">
                      {a.actor_id ? `${a.actor_id.slice(0, 8)}…` : "service_role"}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
