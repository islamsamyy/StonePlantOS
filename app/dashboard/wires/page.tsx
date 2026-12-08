import Link from "next/link";
import { getCurrentProfile } from "@/lib/auth";
import { createUserServerClient } from "@/lib/supabase/server";
import { fmt, fmtInt, fmtDate, type WireKpiRow } from "@/lib/kpi";
import { formatMoney } from "@/lib/platform-config";
import { getPlatformConfig } from "@/lib/platform-config-server";
import { predictWireRemainingLife } from "@/lib/wire-life";
import { PageHeroBanner } from "../components/PageHeroBanner";
import {
  MergeWiresPanel,
  RegisterWireForm,
  type RawWireRecord,
} from "./WireManagerPanel";
import { WiresExplorer } from "./components/WiresExplorer";
import type { WireExplorerItem } from "@/lib/wires-explorer";
import { getDashboardLocale } from "@/lib/i18n/server";
import { createL } from "@/lib/i18n";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Wire Management & Diamond Wear | WireCut OS",
  description:
    "Diamond wire lifecycle analytics, bead diameter degradation, m/m² consumption, and wire inventory tracking",
};

interface WiresPageProps {
  searchParams: Promise<{ q?: string; status?: string }>;
}

export default async function WireManagementPage({ searchParams }: WiresPageProps) {
  const params = await searchParams;
  const search = params.q?.trim() ?? "";
  const statusFilter = params.status?.trim() ?? "";

  const [profile, supabase, locale] = await Promise.all([
    getCurrentProfile(),
    createUserServerClient(),
    getDashboardLocale(),
  ]);
  const l = createL(locale);
  const canManage =
    profile?.role === "admin" || profile?.role === "supervisor";

  const [wiresRes, rawWiresRes, costInputsRes, platformConfig, opsRes, breakStopsRes] =
    await Promise.all([
      supabase
        .from("wire_kpis")
        .select("*")
        .order("total_area_m2", { ascending: false }),
      supabase
        .from("wires")
        .select("id, serial, bead_diameter_initial_mm, bead_diameter_min_mm, initial_length_m, status")
        .order("serial", { ascending: true }),
      supabase
        .from("cost_inputs")
        .select("wire_price_per_m")
        .is("stone_id", null)
        .maybeSingle(),
      getPlatformConfig(),
      supabase
        .from("operation_kpis")
        .select("operation_id, wire_serial, stone_names, area_m2, rate_m2_h, line_per_m2, started_at, status")
        .order("operation_id", { ascending: false })
        .limit(2000),
      supabase
        .from("operation_stops")
        .select("operation_id, category")
        .ilike("category", "%wire%break%")
        .limit(2000),
    ]);

  const allWires = (wiresRes.data ?? []) as WireKpiRow[];
  const loc = platformConfig.localization_config;
  const kpiCfg = platformConfig.kpi_config;
  const wirePricePerM =
    costInputsRes.data?.wire_price_per_m ??
    platformConfig.erp_config.default_wire_price_per_m;

  const rawWireMap: Record<string, RawWireRecord> = {};
  for (const rw of (rawWiresRes.data ?? []) as RawWireRecord[]) {
    rawWireMap[rw.serial] = rw;
  }

  // Map wire breaks and recent ops / wear curve per wire_serial
  const breaksByOpId = new Map<number, number>();
  for (const st of breakStopsRes.data ?? []) {
    if (typeof st.operation_id === "number") {
      breaksByOpId.set(st.operation_id, (breaksByOpId.get(st.operation_id) ?? 0) + 1);
    }
  }

  const opsByWire = new Map<
    string,
    Array<{
      operationId: number;
      stoneNames: string | null;
      areaM2: number | null;
      rateM2H: number | null;
      linePerM2: number | null;
      startedAt: string | null;
      status: string | null;
    }>
  >();
  const breaksByWire = new Map<string, number>();

  for (const op of opsRes.data ?? []) {
    const serial = op.wire_serial?.trim();
    if (!serial || typeof op.operation_id !== "number") continue;
    const list = opsByWire.get(serial) ?? [];
    list.push({
      operationId: op.operation_id,
      stoneNames: op.stone_names ?? null,
      areaM2: op.area_m2 ?? null,
      rateM2H: op.rate_m2_h ?? null,
      linePerM2: op.line_per_m2 ?? null,
      startedAt: op.started_at ?? null,
      status: op.status ?? null,
    });
    opsByWire.set(serial, list);
    const bCount = breaksByOpId.get(op.operation_id) ?? 0;
    if (bCount > 0) {
      breaksByWire.set(serial, (breaksByWire.get(serial) ?? 0) + bCount);
    }
  }

  const explorerItems: WireExplorerItem[] = allWires
    .filter((w): w is WireKpiRow & { wire_serial: string } => Boolean(w.wire_serial))
    .map((w) => {
      const rawWire = rawWireMap[w.wire_serial];
      const prediction = predictWireRemainingLife(
        {
          initialBeadMm: rawWire?.bead_diameter_initial_mm,
          minBeadMm: rawWire?.bead_diameter_min_mm,
          currentBeadMm: w.estimated_bead_diameter_mm,
          totalAreaM2: w.total_area_m2,
          dbStatus: rawWire?.status ?? w.wire_status,
        },
        {
          initialBeadMm: kpiCfg.default_bead_initial_mm,
          minBeadMm: kpiCfg.default_bead_min_mm,
        }
      );
      const avgRateM2H =
        w.total_area_m2 && w.total_hours && w.total_hours > 0
          ? w.total_area_m2 / w.total_hours
          : null;
      const costPerM2 =
        w.line_per_m2 && w.line_per_m2 > 0 && wirePricePerM > 0
          ? w.line_per_m2 * wirePricePerM
          : null;

      const initDiam = rawWire?.bead_diameter_initial_mm ?? w.bead_diameter_initial_mm;
      const initLen = rawWire?.initial_length_m ?? w.initial_length_m;
      const specParts: string[] = [];
      if (initDiam) specParts.push(`Ø ${initDiam.toFixed(1)}mm`);
      if (initLen) specParts.push(`${Math.round(initLen)}m`);
      const specLabel = specParts.length > 0 ? specParts.join(" · ") : "Standard Spec";

      const wireOps = opsByWire.get(w.wire_serial) ?? [];
      const recentOps = wireOps.slice(0, 6);
      const wearCurve = [...wireOps]
        .reverse()
        .filter((o): o is typeof o & { linePerM2: number } => typeof o.linePerM2 === "number" && Number.isFinite(o.linePerM2) && o.linePerM2 > 0)
        .slice(-16)
        .map((o) => ({
          operationId: o.operationId,
          linePerM2: o.linePerM2,
          areaM2: o.areaM2,
        }));

      return {
        kpi: w,
        serial: w.wire_serial,
        status: rawWire?.status ?? w.wire_status ?? "ACTIVE",
        specLabel,
        breakCount: breaksByWire.get(w.wire_serial) ?? 0,
        recentOps,
        wearCurve,
        prediction,
        avgRateM2H,
        costPerM2,
      };
    });

  const activeWires = allWires.filter((w) => w.wire_status === "ACTIVE");
  const inspectionWires = allWires.filter((w) => w.wire_status === "INSPECTION");
  const retiredWires = allWires.filter((w) => w.wire_status === "RETIRED");

  const totalLineUsedM = allWires.reduce(
    (acc, w) => acc + (w.total_line_used_m ?? 0),
    0
  );
  const totalAreaSawnM2 = allWires.reduce(
    (acc, w) => acc + (w.total_area_m2 ?? 0),
    0
  );
  const fleetAvgLinePerM2 =
    totalLineUsedM > 0 && totalAreaSawnM2 > 0
      ? totalLineUsedM / totalAreaSawnM2
      : null;

  const avgAreaPerWire =
    allWires.length > 0 ? totalAreaSawnM2 / allWires.length : null;

  const topWiresByArea = [...allWires]
    .filter((w) => (w.total_area_m2 ?? 0) > 0)
    .sort((a, b) => (b.total_area_m2 ?? 0) - (a.total_area_m2 ?? 0))
    .slice(0, 8);
  const maxWireArea = Math.max(
    1,
    ...topWiresByArea.map((w) => w.total_area_m2 ?? 0)
  );

  return (
    <main className="relative bg-surface min-h-[calc(100vh-3.5rem)]">
      <div className="flex flex-col w-full p-space-lg space-y-space-md max-w-[1720px] mx-auto text-on-surface">
        {/* Header Banner */}
        <PageHeroBanner
          icon="cable"
          sectionTag={l("PRODUCTION", "الإنتاج")}
          title={l("Diamond Wire Management & Wear Ledger", "إدارة الأسلاك الماسية وسجل التآكل")}
          badge={
            <span className="px-2 py-0.5 rounded-full bg-secondary/15 text-secondary font-label-sm text-[10px] tracking-wider uppercase font-bold">
              {l(`${allWires.length} REGISTERED WIRE SERIALS`, `${allWires.length} سلك مسجل`)}
            </span>
          }
          description={l(
            "Live telemetry from wire_kpis: cumulative area cut, cutting hours, estimated bead diameter, and m/m² wear rate.",
            "قياسات حية للأسلاك الماسية: المساحة التراكمية المنشورة، ساعات النشر، قطر الخرز المقدر، ومعدل التآكل m/m²."
          )}
          actions={
            <>
              <Link
                href="/dashboard/reports/wire-operations/print?range=all&lang=bilingual&orientation=landscape"
                className="px-space-sm py-1.5 rounded-lg bg-tertiary text-on-tertiary font-label-sm text-label-sm uppercase font-semibold flex items-center gap-1.5 hover:opacity-90 transition-opacity"
              >
                <span className="material-symbols-outlined text-[15px]">
                  print
                </span>
                {l("Print Wires Report", "طباعة تقرير الأسلاك")}
              </Link>
              <a
                href="/api/export?dataset=wires"
                className="px-space-sm py-1.5 rounded-lg bg-surface-container hover:bg-surface-container-high text-on-surface font-label-sm text-label-sm uppercase flex items-center gap-1.5 border border-outline-variant/60 transition-colors"
              >
                <span className="material-symbols-outlined text-[15px]">
                  file_download
                </span>
                {l("Export Wires CSV", "تصدير الأسلاك CSV")}
              </a>
              <Link
                href="/dashboard/inventory"
                className="px-space-sm py-1.5 rounded-lg bg-secondary text-on-secondary font-label-sm text-label-sm uppercase font-semibold flex items-center gap-1.5 hover:bg-secondary-fixed transition-colors"
              >
                <span className="material-symbols-outlined text-[15px]">
                  inventory_2
                </span>
                {l("Wire Inventory", "مخزون الأسلاك")}
              </Link>
            </>
          }
        />

        {/* TOP KPI CARDS */}
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-space-sm font-mono">
          {/* Card 1 */}
          <div className="bg-surface-container rounded p-space-md flex flex-col justify-between border border-outline-variant/30">
            <div className="flex items-center justify-between">
              <span className="font-label-sm text-label-sm uppercase text-outline font-sans">
                {l("Registered Diamond Wires", "الأسلاك الماسية المسجلة")}
              </span>
              <span className="material-symbols-outlined text-[18px] text-secondary">
                cable
              </span>
            </div>
            <div className="my-space-xs flex items-baseline gap-2">
              <span className="font-data-display text-data-display text-on-surface font-bold tabular-nums">
                {fmtInt(allWires.length)}
              </span>
              <span className="font-label-md text-label-md text-outline font-sans">
                {l("WIRE SETS", "طقم سلك")}
              </span>
            </div>
            <div className="flex items-center justify-between font-label-sm text-label-sm">
              <span className="text-on-surface-variant font-data-metric">
                {l(
                  `${activeWires.length} Active · ${inspectionWires.length} Inspection`,
                  `${activeWires.length} نشط · ${inspectionWires.length} فحص`
                )}
              </span>
              <span className="text-tertiary font-data-metric font-semibold">
                {l(`${retiredWires.length} Retired`, `${retiredWires.length} متقاعد`)}
              </span>
            </div>
          </div>

          {/* Card 2 */}
          <div className="bg-surface-container rounded p-space-md flex flex-col justify-between border border-outline-variant/30">
            <div className="flex items-center justify-between">
              <span className="font-label-sm text-label-sm uppercase text-outline font-sans">
                {l("Avg Output per Wire Set", "متوسط الإنتاج لكل طقم سلك")}
              </span>
              <span className="material-symbols-outlined text-[18px] text-tertiary">
                square_foot
              </span>
            </div>
            <div className="my-space-xs flex items-baseline gap-2" dir="ltr">
              <span className="font-data-display text-data-display text-on-surface font-bold tabular-nums">
                {fmt(avgAreaPerWire, 1)}
              </span>
              <span className="font-label-md text-label-md text-outline">
                {l("m² / wire", "m² / سلك")}
              </span>
            </div>
            <div className="flex items-center justify-between font-label-sm text-label-sm">
              <span className="text-outline font-data-metric">
                {l("Total Area:", "إجمالي المساحة:")} <span dir="ltr">{fmt(totalAreaSawnM2, 0, "m²")}</span>
              </span>
              <span className="text-tertiary font-data-metric bg-tertiary-container/10 px-1 rounded font-semibold">
                {l("VERIFIED", "موثّق")}
              </span>
            </div>
          </div>

          {/* Card 3 */}
          <div className="bg-surface-container rounded p-space-md flex flex-col justify-between border border-outline-variant/30">
            <div className="flex items-center justify-between">
              <span className="font-label-sm text-label-sm uppercase text-outline font-sans">
                {l("Line Cost per m² (Recipe Logs)", "استهلاك السلك لكل m² (سجل الوصفة)")}
              </span>
              <span className="material-symbols-outlined text-[18px] text-primary">
                speed
              </span>
            </div>
            <div className="my-space-xs flex items-baseline gap-2" dir="ltr">
              <span className="font-data-display text-data-display text-on-surface font-bold tabular-nums">
                {fmt(fleetAvgLinePerM2, 2)}
              </span>
              <span className="font-label-md text-label-md text-outline">
                m / m²
              </span>
            </div>
            <div className="flex items-center justify-between font-label-sm text-label-sm text-outline">
              <span>{l("Logged line:", "السلك المسجل:")} <span dir="ltr">{fmt(totalLineUsedM, 0, "m")}</span></span>
              <span className="font-data-metric text-on-surface font-semibold" dir="ltr">
                {l("Rate:", "السعر:")} {formatMoney(wirePricePerM, loc, { decimals: 2 })}/m
              </span>
            </div>
          </div>

          {/* Card 4 */}
          <div className="bg-surface-container rounded p-space-md flex flex-col justify-between border border-error/30">
            <div className="flex items-center justify-between">
              <span className="font-label-sm text-label-sm uppercase text-error font-sans">
                {l("Inspection & Retirement Queue", "قائمة الفحص والإحالة للتقاعد")}
              </span>
              <span className="material-symbols-outlined text-[18px] text-error">
                warning
              </span>
            </div>
            <div className="my-space-xs flex items-baseline gap-2">
              <span className="font-data-display text-data-display text-error font-bold tabular-nums">
                {fmtInt(inspectionWires.length + retiredWires.length)}
              </span>
              <span className="font-label-md text-label-md text-outline font-sans">
                {l("WIRES FLAGGED", "أسلاك مميزة")}
              </span>
            </div>
            <div className="flex items-center justify-between font-label-sm text-label-sm">
              <span className="text-outline font-data-metric">
                {l(`${inspectionWires.length} Inspection (<6.15 mm)`, `${inspectionWires.length} فحص (<6.15 mm)`)}
              </span>
              <span className="text-error font-data-metric font-semibold bg-error-container/20 px-1 rounded">
                {l(`${retiredWires.length} Retired (<5.80 mm)`, `${retiredWires.length} متقاعد (<5.80 mm)`)}
              </span>
            </div>
          </div>
        </div>

        {/* MIDDLE SECTION */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-space-md">
          <div className="lg:col-span-7 bg-surface-container rounded-xl p-space-md border border-outline-variant/60 space-y-3">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="font-headline-sm text-headline-sm text-on-surface font-semibold">
                  {l("Top Diamond Wires by Cumulative Area Cut", "أعلى الأسلاك الماسية حسب المساحة المنشورة التراكمية")}
                </h2>
                <p className="text-[11px] font-mono text-outline">
                  {l("Calculated from completed operations", "محسوبة تلقائياً من العمليات المكتملة")}
                </p>
              </div>
              <span className="font-mono text-[11px] text-tertiary">
                {l(`Top ${topWiresByArea.length} of ${allWires.length}`, `أعلى ${topWiresByArea.length} من ${allWires.length}`)}
              </span>
            </div>

            <div className="space-y-2.5 pt-1">
              {topWiresByArea.map((w) => {
                const area = w.total_area_m2 ?? 0;
                const widthPct = Math.min(100, Math.round((area / maxWireArea) * 100));
                return (
                  <div key={w.wire_serial} className="space-y-1 font-mono text-[11px]">
                    <div className="flex items-center justify-between">
                      <Link
                        href={`/dashboard/wires/${encodeURIComponent(
                          w.wire_serial ?? ""
                        )}`}
                        className="text-secondary hover:underline font-bold"
                        dir="ltr"
                      >
                        {w.wire_serial}
                      </Link>
                      <div className="flex items-center gap-3">
                        <span className="text-outline">
                          {fmtInt(w.operations_count)} {l("ops", "عملية")} · {fmt(w.total_hours, 1)} h
                        </span>
                        <span className="text-on-surface font-bold" dir="ltr">
                          {fmt(w.total_area_m2, 1, "m²")}
                        </span>
                      </div>
                    </div>
                    <div className="w-full h-2 bg-surface-container-lowest rounded-full overflow-hidden">
                      <div
                        className="h-full bg-secondary rounded-full"
                        style={{ width: `${widthPct}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="lg:col-span-5 bg-surface-container rounded-xl p-space-md border border-outline-variant/60 flex flex-col justify-between space-y-3">
            <div>
              <h2 className="font-headline-sm text-headline-sm text-on-surface font-semibold">
                {l("Estimated Bead Diameter & Lifecycle Status", "قطر الخرز المقدر وحالة دورة الحياة")}
              </h2>
              <p className="text-[11px] font-mono text-outline mt-0.5">
                {l(
                  "Nominal new bead: 7.30 mm · Inspection: < 6.15 mm · Retirement: < 5.80 mm",
                  "القطر القياسي الجديد: 7.30 mm · الفحص: < 6.15 mm · الإحالة: < 5.80 mm"
                )}
              </p>

              <div className="mt-4 space-y-2 font-mono text-[12px]">
                {allWires.slice(0, 6).map((w) => {
                  const diam = w.estimated_bead_diameter_mm ?? 7.3;
                  const lifePct = Math.max(
                    0,
                    Math.min(100, ((diam - 5.6) / (7.3 - 5.6)) * 100)
                  );
                  return (
                    <div
                      key={w.wire_serial}
                      className="p-2 rounded bg-surface-container-lowest border border-outline-variant/40 flex items-center justify-between gap-3"
                    >
                      <div className="min-w-0">
                        <Link
                          href={`/dashboard/wires/${encodeURIComponent(
                            w.wire_serial ?? ""
                          )}`}
                          className="font-bold text-secondary hover:underline truncate block"
                          dir="ltr"
                        >
                          {w.wire_serial}
                        </Link>
                        <div className="text-[10px] text-outline">
                          {l("Last use:", "آخر استخدام:")} <span dir="ltr">{fmtDate(w.last_use_at)}</span>
                        </div>
                      </div>
                      <div className="text-end shrink-0">
                        <div className="font-bold text-tertiary" dir="ltr">
                          Ø {fmt(w.estimated_bead_diameter_mm, 2, "mm")}
                        </div>
                        <div className="text-[10px] text-outline">
                          {l(`${fmt(lifePct, 0)}% Est. Bead Life`, `متبقي ${fmt(lifePct, 0)}% من العمر`)}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="pt-2 border-t border-outline-variant/30 flex items-center justify-between text-[11px] font-mono text-outline">
              <span>{l("Click any wire serial to open its dedicated profile", "اضغط على رقم أي سلك لفتح صفحته التفصيلية")}</span>
              <Link href="/dashboard/operations" className="text-secondary hover:underline">
                {l("Operations Filter →", "تصفية العمليات ←")}
              </Link>
            </div>
          </div>
        </div>

        {/* REGISTER NEW WIRE SPOOL & MERGE DUPLICATES */}
        {canManage && (
          <>
            <RegisterWireForm
              defaultBeadInitialMm={kpiCfg.default_bead_initial_mm}
              defaultBeadMinMm={kpiCfg.default_bead_min_mm}
            />
            <MergeWiresPanel wires={(rawWiresRes.data ?? []) as RawWireRecord[]} />
          </>
        )}

        {/* MASTER REGISTRY: INTERACTIVE WIRE EXPLORER */}
        <WiresExplorer
          items={explorerItems}
          rawWireMap={rawWireMap}
          canManage={canManage}
          fleetAvgLinePerM2={fleetAvgLinePerM2}
          avgAreaPerWire={avgAreaPerWire}
          loc={loc}
          initialQuery={search}
          initialStatus={statusFilter || "ALL"}
        />
      </div>
    </main>
  );
}
