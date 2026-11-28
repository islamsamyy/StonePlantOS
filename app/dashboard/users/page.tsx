import { createUserServerClient } from "@/lib/supabase/server";
import { getCurrentProfile } from "@/lib/auth";
import {
  updateUserRoleAction,
  toggleUserActiveAction,
  createOrInviteUserAction,
} from "./actions";
import { PageHeroBanner } from "../components/PageHeroBanner";
import { getDashboardLocale } from "@/lib/i18n/server";
import { createL, translateRole } from "@/lib/i18n";

export const metadata = {
  title: "Users, Roles & Security Audit Log | WireCut OS",
  description:
    "Plant manager, shift supervisor, machine operator, accountant, and viewer access roles with immutable audit log",
};

export default async function UsersPage() {
  const [currentProfile, supabase, locale] = await Promise.all([
    getCurrentProfile(),
    createUserServerClient(),
    getDashboardLocale(),
  ]);
  const l = createL(locale);
  const isAdmin = currentProfile?.role === "admin";

  const roleCapabilities: Record<string, string> = {
    admin: l(
      "Full Admin (All tables, Users & Roles, Settings, Storage, Audit Log)",
      "مدير كامل (جميع الجداول، المستخدمين والصلاحيات، الإعدادات، التخزين، سجل التدقيق)"
    ),
    supervisor: l(
      "Supervisor (Upload logs, Resolve Data Checks, Edit Stones/Wires/ERP)",
      "مشرف (رفع السجلات، مراجعة جودة البيانات، تعديل الأحجار/الأسلاك/ERP)"
    ),
    operator: l(
      "Operator (Read all + Upload Machine/Operations/Steps CSV Logs, Work Orders)",
      "مشغل (قراءة الكل + رفع سجلات CSV للماكينة والعمليات والخطوات، أوامر العمل)"
    ),
    accountant: l(
      "Accountant (Read all + Edit Costing Inputs, Customers, Orders & Allocations)",
      "محاسب (قراءة الكل + تعديل مدخلات التكلفة، العملاء، الطلبات والتخصيصات)"
    ),
    viewer: l(
      "Viewer (Read-Only Dashboards, KPIs, Stone & Wire Reports)",
      "مشاهد (عرض فقط للوحات الأداء ومؤشرات KPI وتقارير الحجر والسلك)"
    ),
  };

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
      <PageHeroBanner
        icon="manage_accounts"
        sectionTag={l("ADMIN", "الإدارة")}
        title={l("Users, Role-Based Access & Audit Log", "المستخدمون والصلاحيات وسجل التدقيق")}
        badge={
          <span className="px-2 py-0.5 rounded-full bg-secondary/15 text-secondary font-label-sm text-[10px] tracking-wider uppercase font-bold">
            {l("LIVE SUPABASE AUTH & RLS", "مصادقة مباشرة وصلاحيات RLS")}
          </span>
        }
        description={l(
          "Roles enforced in Postgres RLS: admin · supervisor · operator · accountant · viewer.",
          "الأدوار المطبقة على مستوى قاعدة البيانات RLS: مدير · مشرف · مشغل · محاسب · مشاهد."
        )}
      />

      {/* Admin Invite / Create User Form */}
      {isAdmin && (
        <div className="bg-surface-container rounded-xl p-space-md border border-outline-variant/60 space-y-space-sm">
          <h2 className="font-headline-sm text-headline-sm text-on-surface font-semibold">
            {l("Provision New Factory User Account", "إنشاء حساب مستخدم جديد بالمصنع")}
          </h2>
          <form
            action={createOrInviteUserAction}
            className="grid grid-cols-1 md:grid-cols-5 gap-space-sm items-end"
          >
            <div>
              <label className="block font-label-sm text-[10px] uppercase text-outline mb-1">
                {l("Full Name", "الاسم الكامل")}
              </label>
              <input
                type="text"
                name="fullName"
                required
                placeholder={l("e.g. Mahmoud Reda", "مثال: محمود رضا")}
                className="w-full h-9 px-3 rounded bg-surface-container-lowest border border-outline-variant text-on-surface text-body-sm"
              />
            </div>
            <div>
              <label className="block font-label-sm text-[10px] uppercase text-outline mb-1">
                {l("Email Address", "البريد الإلكتروني")}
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
                {l("Initial Password", "كلمة المرور المبدئية")}
              </label>
              <input
                type="password"
                name="password"
                required
                minLength={6}
                placeholder={l("Min 6 chars", "6 أحرف على الأقل")}
                className="w-full h-9 px-3 rounded bg-surface-container-lowest border border-outline-variant text-on-surface text-body-sm"
              />
            </div>
            <div>
              <label className="block font-label-sm text-[10px] uppercase text-outline mb-1">
                {l("Assigned Role", "الدور الوظيفي")}
              </label>
              <select
                name="role"
                defaultValue="operator"
                className="w-full h-9 px-2 rounded bg-surface-container-lowest border border-outline-variant text-on-surface text-body-sm"
              >
                <option value="admin">{translateRole("admin", locale)}</option>
                <option value="supervisor">{translateRole("supervisor", locale)}</option>
                <option value="operator">{translateRole("operator", locale)}</option>
                <option value="accountant">{translateRole("accountant", locale)}</option>
                <option value="viewer">{translateRole("viewer", locale)}</option>
              </select>
            </div>
            <button
              type="submit"
              className="h-9 px-4 rounded bg-secondary text-on-secondary font-label-sm text-label-sm uppercase font-semibold hover:bg-secondary-fixed transition-colors"
            >
              {l("+ Create User", "+ إنشاء مستخدم")}
            </button>
          </form>
        </div>
      )}

      {/* Users Table */}
      <div className="bg-surface-container rounded-xl p-space-md border border-outline-variant/60 space-y-space-md">
        <div className="flex items-center justify-between pb-1">
          <h2 className="font-headline-sm text-headline-sm text-on-surface font-semibold">
            {l("Authorized Personnel Directory", "دليل المستخدمين المصرّح لهم")} ({profiles.length})
          </h2>
          <span className="font-mono text-[11px] text-outline">
            {l(
              "Row Level Security (RLS) active on all 28 tables & 12 views",
              "حماية مستوى الصفوف (RLS) مفعّلة على جميع الجداول والعروض"
            )}
          </span>
        </div>

        <div className="overflow-x-auto rounded-lg bg-surface-container-lowest">
          <table className="w-full text-start border-collapse text-body-sm">
            <thead>
              <tr className="bg-surface-container-low text-outline font-label-sm text-[11px] uppercase tracking-wider h-9">
                <th className="px-4 py-2">{l("User UUID", "معرّف المستخدم")}</th>
                <th className="px-4 py-2">{l("Full Name", "الاسم الكامل")}</th>
                <th className="px-4 py-2">{l("Email Address", "البريد الإلكتروني")}</th>
                <th className="px-4 py-2">{l("Assigned Role", "الدور")}</th>
                <th className="px-4 py-2">{l("Granted Capabilities", "الصلاحيات الممنوحة")}</th>
                <th className="px-4 py-2">{l("Created", "تاريخ الإنشاء")}</th>
                <th className="px-4 py-2 text-end">{l("Status / Actions", "الحالة / إجراءات")}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-surface-container-high/40 font-mono text-[12px]">
              {profiles.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-4 py-8 text-center text-outline font-sans">
                    {l("No user profiles found in Supabase.", "لا توجد حسابات مستخدمين في قاعدة البيانات.")}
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
                            aria-label={`${l("Role for", "دور")} ${u.email}`}
                            className="h-7 px-2 rounded bg-surface-container border border-outline-variant text-on-surface text-xs font-sans"
                          >
                            <option value="admin">{translateRole("admin", locale)}</option>
                            <option value="supervisor">{translateRole("supervisor", locale)}</option>
                            <option value="operator">{translateRole("operator", locale)}</option>
                            <option value="accountant">{translateRole("accountant", locale)}</option>
                            <option value="viewer">{translateRole("viewer", locale)}</option>
                          </select>
                          <button
                            type="submit"
                            className="px-2 py-1 rounded bg-primary-container text-on-primary-container text-[10px] font-sans uppercase font-semibold"
                          >
                            {l("Save", "حفظ")}
                          </button>
                        </form>
                      ) : (
                        <span className="px-2 py-0.5 rounded text-[10px] font-bold border font-sans bg-primary/10 text-primary border-primary/30 uppercase">
                          {translateRole(u.role, locale)}
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-2.5 text-on-surface-variant font-sans text-[11px]">
                      {roleCapabilities[u.role] ?? "—"}
                    </td>
                    <td className="px-4 py-2.5 text-outline text-[11px]">
                      {u.created_at ? u.created_at.slice(0, 10) : "—"}
                    </td>
                    <td className="px-4 py-2.5 text-end">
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
                            {u.is_active
                              ? l("ACTIVE (CLICK TO DISABLE)", "نشط (انقر للتعطيل)")
                              : l("DISABLED (CLICK TO ENABLE)", "معطّل (انقر للتفعيل)")}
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
                          {u.is_active ? l("ACTIVE", "نشط") : l("DISABLED", "معطّل")}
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
            {l("Database Write Audit Log (Latest 50 Mutations)", "سجل تدقيق قاعدة البيانات (أحدث 50 عملية تعديل)")}
          </h2>
          <span className="font-mono text-[11px] text-outline">
            {l(
              "Automatic Postgres AFTER INSERT/UPDATE/DELETE Triggers (`public.audit_log`)",
              "مشغّلات Postgres التلقائية للتدقيق (`public.audit_log`)"
            )}
          </span>
        </div>

        <div className="overflow-x-auto rounded-lg bg-surface-container-lowest">
          <table className="w-full text-start border-collapse text-body-sm">
            <thead>
              <tr className="bg-surface-container-low text-outline font-label-sm text-[11px] uppercase tracking-wider h-9">
                <th className="px-4 py-2">{l("Audit ID", "معرّف التدقيق")}</th>
                <th className="px-4 py-2">{l("Timestamp", "الوقت")}</th>
                <th className="px-4 py-2">{l("Action", "الإجراء")}</th>
                <th className="px-4 py-2">{l("Table", "الجدول")}</th>
                <th className="px-4 py-2">{l("Row ID", "معرّف الصف")}</th>
                <th className="px-4 py-2">{l("Actor Role", "دور المنفّذ")}</th>
                <th className="px-4 py-2">{l("Actor UUID", "معرّف المنفّذ")}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-surface-container-high/40 font-mono text-[12px]">
              {auditLogs.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-4 py-8 text-center text-outline font-sans">
                    {l(
                      "No audit log entries visible (requires admin or supervisor role).",
                      "لا توجد سجلات تدقيق مرئية (يتطلب صلاحية مدير أو مشرف)."
                    )}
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
                    <td className="px-4 py-2 text-outline uppercase">
                      {a.actor_role ? translateRole(a.actor_role, locale) : l("system", "النظام")}
                    </td>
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
