import Link from "next/link";
import { getCurrentProfile } from "@/lib/auth";
import { createUserServerClient } from "@/lib/supabase/server";
import { fmt, fmtInt, fmtDate } from "@/lib/kpi";
import { formatMoney } from "@/lib/platform-config";
import { getPlatformConfig } from "@/lib/platform-config-server";
import {
  createCustomerAction,
  createOrderWithLineAction,
  allocateOperationToOrderLineAction,
  createQualityRecordAction,
} from "./actions";
import {
  AddOrderLinePanel,
  CustomersDirectoryPanel,
  DeleteOrderLineButton,
  OrderLineEditAndDeleteControls,
  OrderStatusControl,
  QualityRecordRowActions,
} from "./OrderWorkbenchPanels";
import { PageHeroBanner } from "../components/PageHeroBanner";
import { getDashboardLocale } from "@/lib/i18n/server";
import { createL, translateStatus } from "@/lib/i18n";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Orders, Customers & Quality Fulfillment | WireCut OS",
  description:
    "Customer sales orders, slab allocation from completed cut operations, and slab quality inspection tracking",
};

export default async function OrdersPage() {
  const [profile, supabase, locale] = await Promise.all([
    getCurrentProfile(),
    createUserServerClient(),
    getDashboardLocale(),
  ]);
  const tr = createL(locale);

  const canManageOrders =
    profile?.role === "admin" ||
    profile?.role === "supervisor" ||
    profile?.role === "accountant";
  const canLogQuality =
    profile?.role === "admin" ||
    profile?.role === "supervisor" ||
    profile?.role === "operator";

  const [
    customersRes,
    ordersRes,
    linesRes,
    allocationsRes,
    qualityRes,
    stonesRes,
    opsRes,
    platformConfig,
  ] = await Promise.all([
    supabase.from("customers").select("*").order("id", { ascending: false }),
    supabase.from("orders").select("*").order("created_at", { ascending: false }),
    supabase.from("order_lines").select("*").order("id", { ascending: false }),
    supabase
      .from("order_allocations")
      .select("*")
      .order("allocated_at", { ascending: false }),
    supabase
      .from("quality_records")
      .select("*")
      .order("created_at", { ascending: false })
      .limit(20),
    supabase.from("stones").select("id, name").order("name", { ascending: true }),
    supabase
      .from("operation_kpis")
      .select("operation_id, stone_names, area_m2, slabs")
      .eq("status", "completed")
      .order("operation_id", { ascending: false })
      .limit(30),
    getPlatformConfig(),
  ]);

  const loc = platformConfig.localization_config;
  const erpCfg = platformConfig.erp_config;

  const customers = customersRes.data ?? [];
  const orders = ordersRes.data ?? [];
  const lines = linesRes.data ?? [];
  const allocations = allocationsRes.data ?? [];
  const qualityRecords = qualityRes.data ?? [];
  const stones = stonesRes.data ?? [];
  const recentOps = opsRes.data ?? [];

  const customerMap = new Map<number, string>();
  for (const c of customers) customerMap.set(c.id, c.name);

  const stoneMap = new Map<number, string>();
  for (const s of stones) stoneMap.set(s.id, s.name);

  const orderMap = new Map<
    number,
    NonNullable<typeof ordersRes.data>[number]
  >();
  for (const o of orders) orderMap.set(o.id, o);

  const allocatedByLine = new Map<number, number>();
  for (const al of allocations) {
    allocatedByLine.set(
      al.order_line_id,
      (allocatedByLine.get(al.order_line_id) ?? 0) + (al.allocated_area_m2 ?? 0)
    );
  }

  const totalRequestedArea = lines.reduce(
    (acc, l) => acc + (l.required_area_m2 ?? 0),
    0
  );
  const totalAllocatedArea = allocations.reduce(
    (acc, a) => acc + (a.allocated_area_m2 ?? 0),
    0
  );
  const fulfillmentPct =
    totalRequestedArea > 0
      ? Math.min(100, (totalAllocatedArea / totalRequestedArea) * 100)
      : null;

  return (
    <div className="p-space-lg space-y-space-lg max-w-[1720px] mx-auto w-full">
      {/* Header Banner */}
      <PageHeroBanner
        icon="receipt_long"
        sectionTag={tr("ERP ORDERS", "طلبات ERP")}
        title={tr("Customer Orders, Slab Allocation & Quality", "طلبات العملاء وتخصيص الألواح ومراقبة الجودة")}
        badge={
          <span className="px-2 py-0.5 rounded-full bg-secondary/15 text-secondary font-label-sm text-[10px] tracking-wider uppercase font-bold">
            {orders.length} {tr("ORDERS", "طلب")} • {customers.length} {tr("CUSTOMERS", "عميل")}
          </span>
        }
        description={
          <>
            {tr("Sales order lines", "بنود طلبات المبيعات")} (
            <code className="font-mono">orders / order_lines</code>)
            {tr(", slab allocation from completed cut operations", "، وتخصيص الألواح من العمليات المكتملة")} (
            <code className="font-mono">order_allocations</code>)
            {tr(", and slab quality inspection", "، وفحص جودة الألواح")} (
            <code className="font-mono">quality_records</code>).
          </>
        }
        actions={
          <a
            href="/api/export?dataset=orders"
            className="px-space-sm py-1.5 rounded-lg bg-surface-container hover:bg-surface-container-high text-on-surface font-label-sm text-label-sm uppercase flex items-center gap-1.5 border border-outline-variant/60 transition-colors"
          >
            <span className="material-symbols-outlined text-[15px]">
              file_download
            </span>
            {tr("Export Orders CSV", "تصدير الطلبات CSV")}
          </a>
        }
      />

      {/* KPI Blocks */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-space-sm font-mono">
        <div className="bg-surface-container rounded-lg p-space-sm border border-outline-variant/60">
          <span className="font-label-sm text-[10px] uppercase text-outline">
            {tr("Open Contract Volume", "إجمالي حجم التعاقدات المفتوحة")}
          </span>
          <div className="font-data-display text-data-display text-on-surface font-bold mt-1">
            {fmt(totalRequestedArea, 1, "m²")}
          </div>
          <span className="text-[11px] text-outline mt-1 block">
            {tr(`Across ${lines.length} order line(s)`, `عبر ${lines.length} بند طلب`)}
          </span>
        </div>

        <div className="bg-surface-container rounded-lg p-space-sm border border-outline-variant/60">
          <span className="font-label-sm text-[10px] uppercase text-outline">
            {tr("Allocated Sawn Area", "المساحة المخصصة")}
          </span>
          <div className="font-data-display text-data-display text-secondary font-bold mt-1">
            {fmt(totalAllocatedArea, 1, "m²")}
          </div>
          <span className="text-[11px] text-tertiary mt-1 block">
            {tr(`${allocations.length} operation allocation(s)`, `${allocations.length} عملية تخصيص`)}
          </span>
        </div>

        <div className="bg-surface-container rounded-lg p-space-sm border border-outline-variant/60">
          <span className="font-label-sm text-[10px] uppercase text-outline">
            {tr("Fulfillment Progress", "نسبة الإنجاز والتغطية")}
          </span>
          <div className="font-data-display text-data-display text-tertiary font-bold mt-1">
            {fmt(fulfillmentPct, 1)}%
          </div>
          <span className="text-[11px] text-outline mt-1 block">
            {tr("Allocated / Requested m²", "المخصص / المطلوب m²")}
          </span>
        </div>

        <div className="bg-surface-container rounded-lg p-space-sm border border-outline-variant/60">
          <span className="font-label-sm text-[10px] uppercase text-outline">
            {tr("Quality Inspections Logged", "فحوصات الجودة المسجلة")}
          </span>
          <div className="font-data-display text-data-display text-primary font-bold mt-1">
            {fmtInt(qualityRecords.length)}
          </div>
          <span className="text-[11px] text-outline mt-1 block">
            {tr("In public.quality_records", "في جدول quality_records")}
          </span>
        </div>
      </div>

      {/* CRUD Forms */}
      {canManageOrders && (
        <div className="grid grid-cols-1 xl:grid-cols-3 gap-space-md font-mono text-xs">
          {/* 1. Create Customer */}
          <form
            action={createCustomerAction}
            className="bg-surface-container rounded-xl p-space-md border border-outline-variant/60 space-y-2.5"
          >
            <div className="flex items-center justify-between">
              <h2 className="font-headline-sm text-headline-sm text-on-surface font-semibold font-sans">
                {tr("1. Add Customer", "1. إضافة عميل")}
              </h2>
              <span className="text-[10px] uppercase text-secondary">
                customers
              </span>
            </div>
            <input
              type="text"
              name="name"
              required
              placeholder={tr("Customer / Company Name", "اسم العميل / الشركة")}
              className="w-full bg-surface-container-lowest border border-outline-variant rounded px-2.5 py-1.5 text-on-surface"
            />
            <div className="grid grid-cols-2 gap-2">
              <input
                type="text"
                name="contactName"
                placeholder={tr("Contact Person", "جهة الاتصال")}
                className="bg-surface-container-lowest border border-outline-variant rounded px-2.5 py-1.5 text-on-surface"
              />
              <input
                type="text"
                name="phone"
                placeholder={tr("Phone", "الهاتف")}
                className="bg-surface-container-lowest border border-outline-variant rounded px-2.5 py-1.5 text-on-surface"
              />
            </div>
            <button
              type="submit"
              className="w-full py-1.5 rounded bg-secondary text-on-secondary font-bold uppercase hover:bg-secondary-fixed transition-colors"
            >
              {tr("Register Customer", "تسجيل العميل")}
            </button>
          </form>

          {/* 2. Create Sales Order & Line */}
          <form
            action={createOrderWithLineAction}
            className="bg-surface-container rounded-xl p-space-md border border-outline-variant/60 space-y-2.5"
          >
            <div className="flex items-center justify-between">
              <h2 className="font-headline-sm text-headline-sm text-on-surface font-semibold font-sans">
                {tr("2. Create Sales Order", "2. إنشاء طلب مبيعات")}
              </h2>
              <span className="text-[10px] uppercase text-tertiary">
                orders + order_lines
              </span>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <input
                type="text"
                name="orderNumber"
                required
                defaultValue={`${erpCfg.order_prefix}${orders.length + 101}`}
                placeholder={tr(`Order # (e.g. ${erpCfg.order_prefix}101)`, `رقم الطلب (${erpCfg.order_prefix}101)`)}
                className="bg-surface-container-lowest border border-outline-variant rounded px-2.5 py-1.5 text-on-surface"
              />
              <select
                name="customerId"
                required
                className="bg-surface-container-lowest border border-outline-variant rounded px-2.5 py-1.5 text-on-surface"
              >
                <option value="">{tr("Select Customer...", "اختر العميل...")}</option>
                {customers.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>
            <div className="grid grid-cols-3 gap-2">
              <select
                name="stoneId"
                className="bg-surface-container-lowest border border-outline-variant rounded px-2 py-1.5 text-on-surface"
              >
                <option value="">{tr("Any Stone", "أي حجر")}</option>
                {stones.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
              <input
                type="number"
                step="0.1"
                name="requestedAreaM2"
                required
                placeholder={tr("Target m²", "المساحة m²")}
                className="bg-surface-container-lowest border border-outline-variant rounded px-2 py-1.5 text-on-surface"
              />
              <input
                type="date"
                name="dueDate"
                className="bg-surface-container-lowest border border-outline-variant rounded px-2 py-1.5 text-on-surface"
              />
            </div>
            <button
              type="submit"
              disabled={customers.length === 0}
              className="w-full py-1.5 rounded bg-primary text-on-primary font-bold uppercase hover:bg-primary-fixed transition-colors disabled:opacity-50"
            >
              {tr("Create Sales Order", "إنشاء الطلب")}
            </button>
          </form>

          {/* 3. Allocate Operation Output to Order Line */}
          <form
            action={allocateOperationToOrderLineAction}
            className="bg-surface-container rounded-xl p-space-md border border-outline-variant/60 space-y-2.5"
          >
            <div className="flex items-center justify-between">
              <h2 className="font-headline-sm text-headline-sm text-on-surface font-semibold font-sans">
                {tr("3. Allocate Sawn Operation", "3. تخصيص إنتاج عملية")}
              </h2>
              <span className="text-[10px] uppercase text-secondary">
                order_allocations
              </span>
            </div>
            <select
              name="orderLineId"
              required
              className="w-full bg-surface-container-lowest border border-outline-variant rounded px-2.5 py-1.5 text-on-surface"
            >
              <option value="">{tr("Select Order Line...", "اختر بند الطلب...")}</option>
              {lines.map((l) => {
                const ord = orderMap.get(l.order_id);
                return (
                  <option key={l.id} value={l.id}>
                    {ord?.order_number ?? `${tr("Order", "طلب")} #${l.order_id}`} —{" "}
                    {l.stone_id ? stoneMap.get(l.stone_id) ?? l.stone_name : l.stone_name} (
                    {l.required_area_m2} m²)
                  </option>
                );
              })}
            </select>
            <div className="grid grid-cols-3 gap-2">
              <select
                name="operationId"
                required
                className="bg-surface-container-lowest border border-outline-variant rounded px-2 py-1.5 text-on-surface"
              >
                <option value="">{tr("Operation...", "العملية...")}</option>
                {recentOps.map((op) => (
                  <option key={op.operation_id ?? 0} value={op.operation_id ?? 0}>
                    {tr(`OP #${op.operation_id}`, `عملية #${op.operation_id}`)} ({fmt(op.area_m2, 0)}m²)
                  </option>
                ))}
              </select>
              <input
                type="number"
                name="allocatedSlabs"
                placeholder={tr("Slabs", "الألواح")}
                className="bg-surface-container-lowest border border-outline-variant rounded px-2 py-1.5 text-on-surface"
              />
              <input
                type="number"
                step="0.01"
                name="allocatedAreaM2"
                required
                placeholder={tr("Area m²", "المساحة m²")}
                className="bg-surface-container-lowest border border-outline-variant rounded px-2 py-1.5 text-on-surface"
              />
            </div>
            <button
              type="submit"
              disabled={lines.length === 0}
              className="w-full py-1.5 rounded bg-tertiary text-on-tertiary font-bold uppercase hover:bg-tertiary-fixed transition-colors disabled:opacity-50"
            >
              {tr("Allocate Slabs", "تخصيص الألواح")}
            </button>
          </form>
        </div>
      )}

      {/* Multi-line Order Extension Panel */}
      {canManageOrders && (
        <AddOrderLinePanel
          orders={orders.map((o) => ({
            id: o.id,
            order_number: o.order_number,
            customerName: customerMap.get(o.customer_id) ?? "Customer",
          }))}
          stones={stones}
          defaultThicknessMm={erpCfg.default_slab_thickness_mm}
          defaultUnitPrice={erpCfg.default_selling_price_per_m2}
          currencySymbol={loc.currency_symbol}
        />
      )}

      {/* Orders & Lines Table */}
      <div className="bg-surface-container rounded-xl p-space-md border border-outline-variant/60 space-y-space-md">
        <div className="flex items-center justify-between pb-1">
          <h2 className="font-headline-sm text-headline-sm text-on-surface font-semibold">
            {tr("Sales Order Lines & Material Allocation Ledger", "دفتر بنود طلبات المبيعات وتخصيص الخامات")}
          </h2>
          <span className="font-mono text-[11px] text-outline">
            {tr(`Showing ${lines.length} order line(s)`, `عرض ${lines.length} بند طلب`)}
          </span>
        </div>

        <div className="overflow-x-auto rounded-lg bg-surface-container-lowest">
          <table className="w-full text-start border-collapse text-body-sm">
            <thead>
              <tr className="bg-surface-container-low text-outline font-label-sm text-[11px] uppercase tracking-wider h-9">
                <th className="px-3 py-2">{tr("Order #", "طلب #")}</th>
                <th className="px-3 py-2">{tr("Customer", "العميل")}</th>
                <th className="px-3 py-2">{tr("Stone Specification", "مواصفات الحجر")}</th>
                <th className="px-3 py-2 text-end">{tr("Target m²", "المستهدف m²")}</th>
                <th className="px-3 py-2 text-end">{tr("Allocated m²", "المخصص m²")}</th>
                <th className="px-3 py-2 text-end">{tr("Line Value", "قيمة البند")}</th>
                <th className="px-3 py-2 text-center">{tr("Fulfillment", "الإنجاز")}</th>
                <th className="px-3 py-2 text-center">{tr("Due Date", "موعد التسليم")}</th>
                <th className="px-3 py-2 text-end">{tr("Status & Print", "الحالة والطباعة")}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-surface-container-high/40 font-mono text-[12px]">
              {lines.length === 0 ? (
                <tr>
                  <td colSpan={9} className="px-4 py-8 text-center text-outline">
                    {tr(
                      "No customer orders created yet. Add a customer and sales order above.",
                      "لم تُنشأ طلبات عملاء بعد. أضف عميلاً وطلب مبيعات أعلاه."
                    )}
                  </td>
                </tr>
              ) : (
                lines.map((line) => {
                  const ord = orderMap.get(line.order_id);
                  const allocM2 = allocatedByLine.get(line.id) ?? 0;
                  const lineVal =
                    (line.required_area_m2 ?? 0) * (line.unit_price_per_m2 ?? 0);
                  const pct =
                    line.required_area_m2 > 0
                      ? Math.min(100, (allocM2 / line.required_area_m2) * 100)
                      : 0;
                  return (
                    <tr
                      key={line.id}
                      className="hover:bg-surface-container-high/40 transition-colors"
                    >
                      <td className="px-3 py-2.5 text-secondary font-bold">
                        {ord?.order_number ?? `#${line.order_id}`}
                      </td>
                      <td className="px-3 py-2.5 text-on-surface font-sans font-semibold">
                        {ord
                          ? customerMap.get(ord.customer_id) ?? "—"
                          : "—"}
                      </td>
                      <td className="px-3 py-2.5 text-on-surface-variant font-sans text-[11px]">
                        {line.stone_id
                          ? stoneMap.get(line.stone_id) ?? line.stone_name
                          : line.stone_name}{" "}
                        ({line.thickness_mm} mm)
                      </td>
                      <td className="px-3 py-2.5 text-end text-on-surface font-bold">
                        {fmt(line.required_area_m2, 1)}
                      </td>
                      <td className="px-3 py-2.5 text-end text-secondary font-bold">
                        {fmt(allocM2, 1)}
                      </td>
                      <td className="px-3 py-2.5 text-end text-on-surface">
                        {formatMoney(lineVal, loc, { decimals: 0 })}
                      </td>
                      <td className="px-3 py-2.5 text-center text-tertiary font-bold">
                        {fmt(pct, 1)}%
                      </td>
                      <td className="px-3 py-2.5 text-center text-outline">
                        {ord?.due_date ?? "—"}
                      </td>
                      <td className="px-3 py-2.5 text-end">
                        <div className="inline-flex items-center justify-end gap-1.5 flex-wrap">
                          {canManageOrders && ord ? (
                            <OrderStatusControl
                              orderId={ord.id}
                              currentStatus={ord.status}
                            />
                          ) : (
                            <span className="uppercase font-bold text-secondary">
                              {translateStatus(ord?.status ?? "confirmed", locale)}
                            </span>
                          )}
                          {ord && (
                            <Link
                              href={`/dashboard/orders/${ord.id}/print`}
                              title={tr("Print Proforma & Packing List", "طباعة الفاتورة المبدئية وقائمة التعبئة")}
                              className="px-2 py-0.5 rounded bg-surface-container border border-outline-variant hover:border-secondary text-[10px] font-bold uppercase text-on-surface inline-flex items-center gap-1"
                            >
                              <span className="material-symbols-outlined text-[13px]">
                                print
                              </span>
                              PDF
                            </Link>
                          )}
                          {canManageOrders && ord && (
                            <OrderLineEditAndDeleteControls
                              line={line}
                              orderNumber={ord.order_number}
                              dueDate={ord.due_date}
                              stones={stones}
                              currencySymbol={loc.currency_symbol}
                              canDeleteOrder={allocM2 === 0}
                            />
                          )}
                          {canManageOrders && allocM2 === 0 && (
                            <DeleteOrderLineButton lineId={line.id} />
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Customers Directory (Edit / Delete) */}
      <CustomersDirectoryPanel
        customers={customers}
        canManage={canManageOrders}
      />

      {/* Slab Quality Inspection Section (quality_records) */}
      <div className="bg-surface-container rounded-xl p-space-md border border-outline-variant/60 space-y-space-md">
        <div className="flex items-center justify-between flex-wrap gap-2">
          <div>
            <h2 className="font-headline-sm text-headline-sm text-on-surface font-semibold">
              {tr("Slab Quality & Thickness Inspection", "فحص جودة وسماكة الألواح")} (quality_records)
            </h2>
            <p className="font-mono text-[11px] text-outline">
              {tr(
                "Record caliper thickness range and rejected slabs per operation",
                "سجّل نطاق سماكة الألواح وعدد الألواح المرفوضة لكل عملية"
              )}
            </p>
          </div>
        </div>

        {canLogQuality && (
          <form
            action={createQualityRecordAction}
            className="grid grid-cols-2 sm:grid-cols-6 gap-2 font-mono text-xs bg-surface-container-low p-3 rounded-lg border border-outline-variant/40"
          >
            <select
              name="operationId"
              required
              className="bg-surface-container-lowest border border-outline-variant rounded px-2 py-1.5 text-on-surface"
            >
              <option value="">{tr("Select Operation...", "اختر العملية...")}</option>
              {recentOps.map((op) => (
                <option key={op.operation_id ?? 0} value={op.operation_id ?? 0}>
                  {tr(`OP #${op.operation_id}`, `عملية #${op.operation_id}`)} ({op.stone_names || tr("Stone", "حجر")})
                </option>
              ))}
            </select>
            <input
              type="number"
              name="rejectedSlabs"
              defaultValue={0}
              placeholder={tr("Rejected Slabs", "الألواح المرفوضة")}
              className="bg-surface-container-lowest border border-outline-variant rounded px-2 py-1.5 text-on-surface"
            />
            <input
              type="number"
              step="0.1"
              name="thicknessMinMm"
              defaultValue={19.8}
              placeholder={tr("Min Thickness (mm)", "أقل سماكة (mm)")}
              className="bg-surface-container-lowest border border-outline-variant rounded px-2 py-1.5 text-on-surface"
            />
            <input
              type="number"
              step="0.1"
              name="thicknessMaxMm"
              defaultValue={20.2}
              placeholder={tr("Max Thickness (mm)", "أقصى سماكة (mm)")}
              className="bg-surface-container-lowest border border-outline-variant rounded px-2 py-1.5 text-on-surface"
            />
            <input
              type="text"
              name="defectReason"
              placeholder={tr("Defect notes...", "ملاحظات العيوب...")}
              className="bg-surface-container-lowest border border-outline-variant rounded px-2 py-1.5 text-on-surface font-sans"
            />
            <button
              type="submit"
              className="bg-secondary text-on-secondary rounded px-3 py-1.5 font-bold uppercase hover:bg-secondary-fixed transition-colors"
            >
              {tr("Log Quality", "تسجيل الفحص")}
            </button>
          </form>
        )}

        <div className="overflow-x-auto rounded-lg bg-surface-container-lowest">
          <table className="w-full text-start border-collapse text-body-sm">
            <thead>
              <tr className="bg-surface-container-low text-outline font-label-sm text-[11px] uppercase tracking-wider h-8">
                <th className="px-3 py-1.5">{tr("Record #", "سجل #")}</th>
                <th className="px-3 py-1.5">{tr("Operation", "العملية")}</th>
                <th className="px-3 py-1.5 text-end">{tr("Rejected Slabs", "الألواح المرفوضة")}</th>
                <th className="px-3 py-1.5 text-end">{tr("Measured Min / Max", "المقاس أدنى / أقصى")}</th>
                <th className="px-3 py-1.5">{tr("Defect Notes", "ملاحظات العيوب")}</th>
                <th className="px-3 py-1.5 text-center">{tr("Status", "الحالة")}</th>
                <th className="px-3 py-1.5">{tr("Logged At", "وقت التسجيل")}</th>
                {canLogQuality && (
                  <th className="px-3 py-1.5 text-end">{tr("Actions", "إجراءات")}</th>
                )}
              </tr>
            </thead>
            <tbody className="divide-y divide-surface-container-high/40 font-mono text-[12px]">
              {qualityRecords.length === 0 ? (
                <tr>
                  <td colSpan={canLogQuality ? 8 : 7} className="px-4 py-6 text-center text-outline">
                    {tr("No quality records logged yet.", "لم تُسجل فحوصات جودة بعد.")}
                  </td>
                </tr>
              ) : (
                qualityRecords.map((q) => (
                  <tr key={q.id}>
                    <td className="px-3 py-2 text-secondary font-bold">
                      QC-{q.id}
                    </td>
                    <td className="px-3 py-2">
                      <Link
                        href={`/dashboard/operations/${q.operation_id}`}
                        className="text-secondary hover:underline font-bold"
                      >
                        {tr(`OP #${q.operation_id}`, `عملية #${q.operation_id}`)}
                      </Link>
                    </td>
                    <td className="px-3 py-2 text-end text-error font-bold">
                      {fmtInt(q.rejected_slabs)}
                    </td>
                    <td className="px-3 py-2 text-end text-tertiary">
                      {fmt(q.measured_min_mm, 1)} / {fmt(q.measured_max_mm, 1)} mm
                    </td>
                    <td className="px-3 py-2 text-outline font-sans">
                      {q.reject_cause ?? "—"}
                    </td>
                    <td className="px-3 py-2 text-center uppercase text-secondary font-bold">
                      {translateStatus(q.status, locale)}
                    </td>
                    <td className="px-3 py-2 text-outline text-[11px]">
                      {fmtDate(q.created_at)}
                    </td>
                    {canLogQuality && (
                      <td className="px-3 py-2 text-end">
                        <QualityRecordRowActions
                          record={q}
                          canDelete={
                            profile?.role === "admin" ||
                            profile?.role === "supervisor"
                          }
                        />
                      </td>
                    )}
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
