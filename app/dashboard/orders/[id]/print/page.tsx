import { notFound, redirect } from "next/navigation";
import { getCurrentProfile } from "@/lib/auth";
import { createUserServerClient } from "@/lib/supabase/server";
import { fmt, fmtDate, fmtInt } from "@/lib/kpi";
import { formatMoney } from "@/lib/platform-config";
import { getPlatformConfig } from "@/lib/platform-config-server";
import PrintToolbar from "@/app/components/PrintToolbar";
import { getDashboardLocale } from "@/lib/i18n/server";
import { createL, translateStatus } from "@/lib/i18n";

export const dynamic = "force-dynamic";

export default async function OrderPrintPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const orderId = Number(id);
  if (!Number.isFinite(orderId) || orderId <= 0) notFound();

  const [profile, supabase, config, locale] = await Promise.all([
    getCurrentProfile(),
    createUserServerClient(),
    getPlatformConfig(),
    getDashboardLocale(),
  ]);
  const tr = createL(locale);

  if (
    !profile ||
    !["admin", "supervisor", "accountant"].includes(profile.role)
  ) {
    redirect("/dashboard");
  }

  const [orderRes, linesRes] = await Promise.all([
    supabase.from("orders").select("*").eq("id", orderId).maybeSingle(),
    supabase
      .from("order_lines")
      .select("*")
      .eq("order_id", orderId)
      .order("id", { ascending: true }),
  ]);

  const order = orderRes.data;
  if (!order) notFound();

  const lines = linesRes.data ?? [];
  const lineIds = lines.map((l) => l.id);

  const [customerRes, allocsRes] = await Promise.all([
    supabase
      .from("customers")
      .select("*")
      .eq("id", order.customer_id)
      .maybeSingle(),
    lineIds.length > 0
      ? supabase
          .from("order_allocations")
          .select("*")
          .in("order_line_id", lineIds)
          .order("allocated_at", { ascending: true })
      : Promise.resolve({ data: [] }),
  ]);

  const customer = customerRes.data;
  const allocations = allocsRes.data ?? [];
  const loc = config.localization_config;
  const meta = config.company_meta;

  const allocByLine = new Map<number, typeof allocations>();
  for (const al of allocations) {
    const arr = allocByLine.get(al.order_line_id) ?? [];
    arr.push(al);
    allocByLine.set(al.order_line_id, arr);
  }

  const totalReqArea = lines.reduce((a, l) => a + (l.required_area_m2 ?? 0), 0);
  const totalAllocArea = allocations.reduce(
    (a, al) => a + (al.allocated_area_m2 ?? 0),
    0
  );
  const totalAllocSlabs = allocations.reduce(
    (a, al) => a + (al.allocated_slabs ?? 0),
    0
  );
  const subtotalValue = lines.reduce(
    (a, l) => a + (l.required_area_m2 ?? 0) * (l.unit_price_per_m2 ?? 0),
    0
  );

  return (
    <div className="min-h-screen bg-slate-100 text-slate-900 print:bg-white">
      <PrintToolbar
        backHref="/dashboard/orders"
        backLabel={tr("Back to Orders", "العودة إلى الطلبات")}
        documentTitle={tr("Print Proforma / Packing List", "طباعة الفاتورة المبدئية / قائمة التعبئة")}
      />

      <article className="max-w-[900px] mx-auto my-6 print:my-0 bg-white p-8 sm:p-10 shadow-md print:shadow-none border border-slate-200 print:border-0 space-y-6">
        {/* Letterhead */}
        <header className="flex items-start justify-between gap-6 pb-5 border-b-2 border-slate-900">
          <div className="flex items-start gap-4">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={config.logo_url || "/stoneplant-logo.png"}
              alt={config.company_name}
              className="h-14 w-auto object-contain"
            />
            <div>
              <h1 className="text-xl font-bold tracking-tight text-slate-950">
                {config.company_name}
              </h1>
              <p className="text-xs font-medium text-slate-600">
                {config.plant_name} · {config.platform_title}
              </p>
              {meta.address && (
                <p className="text-[11px] text-slate-500 mt-0.5">{meta.address}</p>
              )}
              <p className="text-[11px] text-slate-500">
                {[meta.phone, meta.email, meta.tax_id ? `${tr("Tax ID:", "الرقم الضريبي:")} ${meta.tax_id}` : ""]
                  .filter(Boolean)
                  .join(" · ")}
              </p>
            </div>
          </div>

          <div className="text-end font-mono">
            <div className="text-[10px] uppercase tracking-widest text-slate-500">
              {tr("SALES ORDER / PACKING LIST", "طلب مبيعات / قائمة تعبئة")}
            </div>
            <div className="text-2xl font-bold text-slate-950 mt-0.5">
              {order.order_number}
            </div>
            <div className="text-xs text-slate-600 mt-1">
              {tr("Status:", "الحالة:")}{" "}
              <span className="uppercase font-bold">{translateStatus(order.status, locale)}</span>
            </div>
            <div className="text-[11px] text-slate-500">
              {tr("Created:", "تاريخ الإنشاء:")} {fmtDate(order.created_at)}
            </div>
            {order.due_date && (
              <div className="text-[11px] text-slate-700 font-semibold">
                {tr("Due Date:", "تاريخ التسليم:")} {order.due_date}
              </div>
            )}
          </div>
        </header>

        {/* Customer Block */}
        <section className="grid grid-cols-2 gap-4 bg-slate-50 p-4 rounded-lg border border-slate-200 text-xs">
          <div>
            <div className="text-[10px] font-bold uppercase text-slate-500 mb-1">
              {tr("Bill / Deliver To", "العميل / التسليم إلى")}
            </div>
            <div className="text-sm font-bold text-slate-950">
              {customer?.name ?? tr("Customer", "العميل")}
            </div>
            {customer?.contact_name && (
              <div className="text-slate-600">{tr("Attn:", "عناية:")} {customer.contact_name}</div>
            )}
            <div className="text-slate-600">
              {[customer?.phone, customer?.email].filter(Boolean).join(" · ") || "—"}
            </div>
          </div>
          <div className="text-end font-mono">
            <div className="text-[10px] font-bold uppercase text-slate-500 mb-1">
              {tr("Commercial Summary", "الملخص التجاري")}
            </div>
            <div>{tr("Currency:", "العملة:")} {loc.currency_code}</div>
            <div>{tr("Requested Area:", "المساحة المطلوبة:")} {fmt(totalReqArea, 2, "m²")}</div>
            <div>
              {tr("Allocated Area:", "المساحة المخصصة:")} {fmt(totalAllocArea, 2, "m²")} (
              {fmtInt(totalAllocSlabs)} {tr("slabs", "لوح")})
            </div>
          </div>
        </section>

        {/* Lines Table */}
        <section>
          <h2 className="text-xs font-bold uppercase tracking-wider text-slate-700 mb-2">
            {tr("Order Specification Lines", "بنود ومواصفات الطلب")} ({lines.length})
          </h2>
          <table className="w-full text-start border-collapse text-xs border border-slate-300">
            <thead>
              <tr className="bg-slate-900 text-white font-mono text-[10px] uppercase">
                <th className="px-3 py-2">#</th>
                <th className="px-3 py-2">{tr("Stone Variety", "نوع الحجر")}</th>
                <th className="px-3 py-2 text-center">{tr("Thickness", "السماكة")}</th>
                <th className="px-3 py-2 text-end">{tr("Target m²", "المستهدف m²")}</th>
                <th className="px-3 py-2 text-end">{tr("Allocated m²", "المخصص m²")}</th>
                <th className="px-3 py-2 text-end">{tr("Unit Price", "سعر الوحدة")}</th>
                <th className="px-3 py-2 text-end">{tr("Line Value", "إجمالي البند")}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 font-mono">
              {lines.map((line, idx) => {
                const lineAllocs = allocByLine.get(line.id) ?? [];
                const allocArea = lineAllocs.reduce(
                  (s, a) => s + (a.allocated_area_m2 ?? 0),
                  0
                );
                const lineVal =
                  (line.required_area_m2 ?? 0) * (line.unit_price_per_m2 ?? 0);
                return (
                  <tr key={line.id}>
                    <td className="px-3 py-2 text-slate-500">{idx + 1}</td>
                    <td className="px-3 py-2 font-sans font-semibold text-slate-900">
                      {line.stone_name}
                    </td>
                    <td className="px-3 py-2 text-center">{line.thickness_mm} mm</td>
                    <td className="px-3 py-2 text-end font-semibold">
                      {fmt(line.required_area_m2, 2)}
                    </td>
                    <td className="px-3 py-2 text-end">
                      {fmt(allocArea, 2)}
                    </td>
                    <td className="px-3 py-2 text-end">
                      {formatMoney(line.unit_price_per_m2, loc)}
                    </td>
                    <td className="px-3 py-2 text-end font-bold">
                      {formatMoney(lineVal, loc)}
                    </td>
                  </tr>
                );
              })}
            </tbody>
            <tfoot>
              <tr className="bg-slate-100 font-mono font-bold text-slate-950 border-t-2 border-slate-400">
                <td colSpan={3} className="px-3 py-2.5 text-end uppercase">
                  {tr("Totals", "الإجمالي")}
                </td>
                <td className="px-3 py-2.5 text-end">{fmt(totalReqArea, 2)} m²</td>
                <td className="px-3 py-2.5 text-end">{fmt(totalAllocArea, 2)} m²</td>
                <td className="px-3 py-2.5" />
                <td className="px-3 py-2.5 text-end">
                  {formatMoney(subtotalValue, loc)}
                </td>
              </tr>
            </tfoot>
          </table>
        </section>

        {/* Slab Allocation Traceability */}
        {allocations.length > 0 && (
          <section>
            <h2 className="text-xs font-bold uppercase tracking-wider text-slate-700 mb-2">
              {tr("Production Lot Traceability (Allocated Operations)", "تتبع دفعات الإنتاج (العمليات المخصصة)")}
            </h2>
            <table className="w-full text-start border-collapse text-xs font-mono border border-slate-300">
              <thead>
                <tr className="bg-slate-100 text-slate-700 text-[10px] uppercase border-b border-slate-300">
                  <th className="px-3 py-1.5">{tr("Cut Operation", "عملية القص")}</th>
                  <th className="px-3 py-1.5 text-end">{tr("Allocated Slabs", "الألواح المخصصة")}</th>
                  <th className="px-3 py-1.5 text-end">{tr("Allocated Area (m²)", "المساحة المخصصة (m²)")}</th>
                  <th className="px-3 py-1.5 text-end">{tr("Allocated At", "تاريخ التخصيص")}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {allocations.map((al) => (
                  <tr key={al.id}>
                    <td className="px-3 py-1.5 font-bold">{tr(`OP #${al.operation_id}`, `عملية #${al.operation_id}`)}</td>
                    <td className="px-3 py-1.5 text-end">{fmtInt(al.allocated_slabs)}</td>
                    <td className="px-3 py-1.5 text-end font-semibold">
                      {fmt(al.allocated_area_m2, 2)} m²
                    </td>
                    <td className="px-3 py-1.5 text-end text-slate-500">
                      {fmtDate(al.allocated_at)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
        )}

        {/* Signatures & Footer */}
        <footer className="pt-8 grid grid-cols-3 gap-6 text-xs text-slate-600 border-t border-slate-200">
          <div>
            <div className="border-b border-slate-400 h-8 mb-1" />
            <div className="font-semibold text-slate-800">{tr("Prepared By (Sales / ERP)", "إعداد (المبيعات / ERP)")}</div>
          </div>
          <div>
            <div className="border-b border-slate-400 h-8 mb-1" />
            <div className="font-semibold text-slate-800">{tr("Quality Control Approval", "اعتماد مراقبة الجودة")}</div>
          </div>
          <div>
            <div className="border-b border-slate-400 h-8 mb-1" />
            <div className="font-semibold text-slate-800">{tr("Customer / Dispatch Sign-Off", "توقيع العميل / الاستلام")}</div>
          </div>
          <div className="col-span-3 text-center text-[10px] text-slate-400 pt-2">
            {meta.footer_note ||
              `${tr("Generated from", "صادر من")} ${config.platform_title} · ${config.company_name}`}
          </div>
        </footer>
      </article>
    </div>
  );
}
