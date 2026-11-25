import Link from "next/link";
import { getCurrentProfile } from "@/lib/auth";
import { createUserServerClient } from "@/lib/supabase/server";
import { fmt, fmtInt, fmtDate, type WireKpiRow } from "@/lib/kpi";
import { formatMoney } from "@/lib/platform-config";
import { getPlatformConfig } from "@/lib/platform-config-server";
import { predictWireRemainingLife } from "@/lib/wire-life";
import { PageHeroBanner } from "../components/PageHeroBanner";
import {
  RegisterWireForm,
  WireInlineEditForm,
  type RawWireRecord,
} from "./WireManagerPanel";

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

  const [profile, supabase] = await Promise.all([
    getCurrentProfile(),
    createUserServerClient(),
  ]);
  const canManage =
    profile?.role === "admin" || profile?.role === "supervisor";

  const [wiresRes, rawWiresRes, costInputsRes, platformConfig] = await Promise.all([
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
  ]);

  const allWires = (wiresRes.data ?? []) as WireKpiRow[];
  const rawWireBySerial = new Map<string, RawWireRecord>();
  for (const rw of (rawWiresRes.data ?? []) as RawWireRecord[]) {
    rawWireBySerial.set(rw.serial, rw);
  }
  const loc = platformConfig.localization_config;
  const kpiCfg = platformConfig.kpi_config;
  const wirePricePerM =
    costInputsRes.data?.wire_price_per_m ??
    platformConfig.erp_config.default_wire_price_per_m;

  const filteredWires = allWires.filter((w) => {
    if (
      search &&
      !(w.wire_serial ?? "").toLowerCase().includes(search.toLowerCase())
    ) {
      return false;
    }
    if (statusFilter && statusFilter !== "ALL" && w.wire_status !== statusFilter) {
      return false;
    }
    return true;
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
          sectionTag="PRODUCTION"
          title="Diamond Wire Management & Wear Ledger"
          badge={
            <span className="px-2 py-0.5 rounded-full bg-secondary/15 text-secondary font-label-sm text-[10px] tracking-wider uppercase font-bold">
              {allWires.length} REGISTERED WIRE SERIALS
            </span>
          }
          description={
            <>
              Live telemetry from <code className="font-mono">wire_kpis</code> SQL view: cumulative area cut, cutting hours, estimated bead diameter, and m/m² wear rate.
            </>
          }
          actions={
            <>
              <a
                href="/api/export?dataset=wires"
                className="px-space-sm py-1.5 rounded-lg bg-surface-container hover:bg-surface-container-high text-on-surface font-label-sm text-label-sm uppercase flex items-center gap-1.5 border border-outline-variant/60 transition-colors"
              >
                <span className="material-symbols-outlined text-[15px]">
                  file_download
                </span>
                Export Wires CSV
              </a>
              <Link
                href="/dashboard/inventory"
                className="px-space-sm py-1.5 rounded-lg bg-secondary text-on-secondary font-label-sm text-label-sm uppercase font-semibold flex items-center gap-1.5 hover:bg-secondary-fixed transition-colors"
              >
                <span className="material-symbols-outlined text-[15px]">
                  inventory_2
                </span>
                Wire Inventory
              </Link>
            </>
          }
        />

        {/* TOP KPI CARDS */}
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-space-sm font-mono">
          {/* Card 1 */}
          <div className="bg-surface-container rounded p-space-md flex flex-col justify-between border border-outline-variant/30">
            <div className="flex items-center justify-between">
              <span className="font-label-sm text-label-sm uppercase text-outline">
                Registered Diamond Wires
              </span>
              <span className="material-symbols-outlined text-[18px] text-secondary">
                cable
              </span>
            </div>
            <div className="my-space-xs flex items-baseline gap-2">
              <span className="font-data-display text-data-display text-on-surface font-bold tabular-nums">
                {fmtInt(allWires.length)}
              </span>
              <span className="font-label-md text-label-md text-outline">
                WIRE SETS
              </span>
            </div>
            <div className="flex items-center justify-between font-label-sm text-label-sm">
              <span className="text-on-surface-variant font-data-metric">
                {activeWires.length} Active · {inspectionWires.length} Inspection
              </span>
              <span className="text-tertiary font-data-metric font-semibold">
                {retiredWires.length} Retired
              </span>
            </div>
          </div>

          {/* Card 2 */}
          <div className="bg-surface-container rounded p-space-md flex flex-col justify-between border border-outline-variant/30">
            <div className="flex items-center justify-between">
              <span className="font-label-sm text-label-sm uppercase text-outline">
                Avg Output per Wire Set
              </span>
              <span className="material-symbols-outlined text-[18px] text-tertiary">
                square_foot
              </span>
            </div>
            <div className="my-space-xs flex items-baseline gap-2">
              <span className="font-data-display text-data-display text-on-surface font-bold tabular-nums">
                {fmt(avgAreaPerWire, 1)}
              </span>
              <span className="font-label-md text-label-md text-outline">
                m² / wire
              </span>
            </div>
            <div className="flex items-center justify-between font-label-sm text-label-sm">
              <span className="text-outline font-data-metric">
                Total Area: {fmt(totalAreaSawnM2, 0, "m²")}
              </span>
              <span className="text-tertiary font-data-metric bg-tertiary-container/10 px-1 rounded font-semibold">
                VERIFIED
              </span>
            </div>
          </div>

          {/* Card 3 */}
          <div className="bg-surface-container rounded p-space-md flex flex-col justify-between border border-outline-variant/30">
            <div className="flex items-center justify-between">
              <span className="font-label-sm text-label-sm uppercase text-outline">
                Line Cost per m² (Recipe Logs)
              </span>
              <span className="material-symbols-outlined text-[18px] text-primary">
                speed
              </span>
            </div>
            <div className="my-space-xs flex items-baseline gap-2">
              <span className="font-data-display text-data-display text-on-surface font-bold tabular-nums">
                {fmt(fleetAvgLinePerM2, 2)}
              </span>
              <span className="font-label-md text-label-md text-outline">
                m / m²
              </span>
            </div>
            <div className="flex items-center justify-between font-label-sm text-label-sm text-outline">
              <span>Logged line: {fmt(totalLineUsedM, 0, "m")}</span>
              <span className="font-data-metric text-on-surface font-semibold">
                Rate: {formatMoney(wirePricePerM, loc, { decimals: 2 })}/m
              </span>
            </div>
          </div>

          {/* Card 4 */}
          <div className="bg-surface-container rounded p-space-md flex flex-col justify-between border border-error/30">
            <div className="flex items-center justify-between">
              <span className="font-label-sm text-label-sm uppercase text-error">
                Inspection &amp; Retirement Queue
              </span>
              <span className="material-symbols-outlined text-[18px] text-error">
                warning
              </span>
            </div>
            <div className="my-space-xs flex items-baseline gap-2">
              <span className="font-data-display text-data-display text-error font-bold tabular-nums">
                {fmtInt(inspectionWires.length + retiredWires.length)}
              </span>
              <span className="font-label-md text-label-md text-outline">
                WIRES FLAGGED
              </span>
            </div>
            <div className="flex items-center justify-between font-label-sm text-label-sm">
              <span className="text-outline font-data-metric">
                {inspectionWires.length} Inspection (&lt;6.15 mm)
              </span>
              <span className="text-error font-data-metric font-semibold bg-error-container/20 px-1 rounded">
                {retiredWires.length} Retired (&lt;5.80 mm)
              </span>
            </div>
          </div>
        </div>

        {/* MIDDLE SECTION: TOP WIRES BY CUMULATIVE AREA & BEAD DIAMETER DISTRIBUTION */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-space-md">
          {/* Left 7 Cols: Cumulative Area Cut by Wire */}
          <div className="lg:col-span-7 bg-surface-container rounded-xl p-space-md border border-outline-variant/60 space-y-3">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="font-headline-sm text-headline-sm text-on-surface font-semibold">
                  Top Diamond Wires by Cumulative Area Cut
                </h2>
                <p className="text-[11px] font-mono text-outline">
                  Calculated in <code className="text-secondary">wire_kpis</code> from completed operations
                </p>
              </div>
              <span className="font-mono text-[11px] text-tertiary">
                Top {topWiresByArea.length} of {allWires.length}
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
                        href={`/dashboard/operations?wire=${encodeURIComponent(
                          w.wire_serial ?? ""
                        )}`}
                        className="text-secondary hover:underline font-bold"
                      >
                        {w.wire_serial}
                      </Link>
                      <div className="flex items-center gap-3">
                        <span className="text-outline">
                          {fmtInt(w.operations_count)} ops · {fmt(w.total_hours, 1)} h
                        </span>
                        <span className="text-on-surface font-bold">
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

          {/* Right 5 Cols: Bead Diameter Degradation Summary */}
          <div className="lg:col-span-5 bg-surface-container rounded-xl p-space-md border border-outline-variant/60 flex flex-col justify-between space-y-3">
            <div>
              <h2 className="font-headline-sm text-headline-sm text-on-surface font-semibold">
                Estimated Bead Diameter &amp; Lifecycle Status
              </h2>
              <p className="text-[11px] font-mono text-outline mt-0.5">
                Nominal new bead: 7.30 mm · Inspection: &lt; 6.15 mm · Retirement: &lt; 5.80 mm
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
                        <div className="font-bold text-on-surface truncate">
                          {w.wire_serial}
                        </div>
                        <div className="text-[10px] text-outline">
                          Last use: {fmtDate(w.last_use_at)}
                        </div>
                      </div>
                      <div className="text-right shrink-0">
                        <div className="font-bold text-tertiary">
                          Ø {fmt(w.estimated_bead_diameter_mm, 2, "mm")}
                        </div>
                        <div className="text-[10px] text-outline">
                          {fmt(lifePct, 0)}% Est. Bead Life
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="pt-2 border-t border-outline-variant/30 flex items-center justify-between text-[11px] font-mono text-outline">
              <span>Click any wire serial to inspect all operations</span>
              <Link href="/dashboard/operations" className="text-secondary hover:underline">
                Operations Filter →
              </Link>
            </div>
          </div>
        </div>

        {/* REGISTER NEW WIRE SPOOL */}
        {canManage && (
          <RegisterWireForm
            defaultBeadInitialMm={kpiCfg.default_bead_initial_mm}
            defaultBeadMinMm={kpiCfg.default_bead_min_mm}
          />
        )}

        {/* MASTER REGISTRY: WIRE INVENTORY TABLE */}
        <div className="bg-surface-container rounded-xl p-space-md border border-outline-variant/60 space-y-space-md">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="font-headline-sm text-headline-sm text-on-surface font-semibold">
                Master Diamond Wire Ledger (wire_kpis SQL View)
              </h2>
              <span className="font-mono text-[11px] text-outline">
                Showing {filteredWires.length} of {allWires.length} registered wires
              </span>
            </div>

            <form method="GET" className="flex items-center gap-2 font-mono text-xs">
              <input
                type="text"
                name="q"
                defaultValue={search}
                placeholder="Filter wire serial..."
                className="bg-surface-container-lowest border border-outline-variant rounded px-2.5 py-1 text-on-surface focus:border-secondary focus:outline-none"
              />
              <select
                name="status"
                defaultValue={statusFilter || "ALL"}
                className="bg-surface-container-lowest border border-outline-variant rounded px-2.5 py-1 text-on-surface focus:border-secondary focus:outline-none"
              >
                <option value="ALL">All Statuses</option>
                <option value="ACTIVE">ACTIVE</option>
                <option value="INSPECTION">INSPECTION</option>
                <option value="RETIRED">RETIRED</option>
              </select>
              <button
                type="submit"
                className="px-3 py-1 rounded bg-secondary text-on-secondary font-semibold uppercase"
              >
                Apply
              </button>
            </form>
          </div>

          <div className="overflow-x-auto rounded-lg bg-surface-container-lowest">
            <table className="w-full text-left border-collapse text-body-sm">
              <thead>
                <tr className="bg-surface-container-low text-outline font-label-sm text-[11px] uppercase tracking-wider h-9">
                  <th className="px-4 py-2">Wire Serial</th>
                  <th className="px-4 py-2 text-center">Ops Count</th>
                  <th className="px-4 py-2 text-right">Total Area (m²)</th>
                  <th className="px-4 py-2 text-right">Cutting Hours</th>
                  <th className="px-4 py-2 text-right">Line Used (m)</th>
                  <th className="px-4 py-2 text-right">Wear (m/m²)</th>
                  <th className="px-4 py-2 text-right">Est. Bead Ø</th>
                  <th className="px-4 py-2 text-right">Est. Rem. Life</th>
                  <th className="px-4 py-2">First → Last Use</th>
                  <th className="px-4 py-2 text-right">Status</th>
                  {canManage && <th className="px-4 py-2 text-right">Manage (Init/Min Ø · Status)</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-surface-container-high/40 font-mono text-[12px]">
                {filteredWires.length === 0 ? (
                  <tr>
                    <td colSpan={canManage ? 11 : 10} className="px-4 py-8 text-center text-outline">
                      No diamond wires match your filter criteria.
                    </td>
                  </tr>
                ) : (
                  filteredWires.map((w) => {
                    const rawWire = w.wire_serial ? rawWireBySerial.get(w.wire_serial) : undefined;
                    const pred = predictWireRemainingLife(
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
                    const statusBadge =
                      w.wire_status === "RETIRED" || pred.urgency === "retire"
                        ? "text-error bg-error/10 border-error/30"
                        : w.wire_status === "INSPECTION" || pred.urgency === "inspect"
                        ? "text-warning bg-warning/10 border-warning/30"
                        : "text-tertiary bg-tertiary/10 border-tertiary/30";

                    return (
                      <tr
                        key={w.wire_serial}
                        className="hover:bg-surface-container-high/40 transition-colors"
                      >
                        <td className="px-4 py-2.5 text-secondary font-bold">
                          <Link
                            href={`/dashboard/operations?wire=${encodeURIComponent(
                              w.wire_serial ?? ""
                            )}`}
                            className="hover:underline"
                          >
                            {w.wire_serial}
                          </Link>
                        </td>
                        <td className="px-4 py-2.5 text-center text-on-surface font-semibold">
                          {fmtInt(w.operations_count)}
                        </td>
                        <td className="px-4 py-2.5 text-right text-secondary font-bold">
                          {fmt(w.total_area_m2, 2)}
                        </td>
                        <td className="px-4 py-2.5 text-right text-on-surface">
                          {fmt(w.total_hours, 2, "h")}
                        </td>
                        <td className="px-4 py-2.5 text-right text-outline">
                          {fmt(w.total_line_used_m, 1)}
                        </td>
                        <td className="px-4 py-2.5 text-right text-tertiary font-semibold">
                          {fmt(w.line_per_m2, 2)}
                        </td>
                        <td className="px-4 py-2.5 text-right text-on-surface font-bold">
                          {fmt(w.estimated_bead_diameter_mm, 2, "mm")}
                        </td>
                        <td className="px-4 py-2.5 text-right">
                          <div className="font-bold text-on-surface">
                            {fmt(pred.lifeRemainingPct, 0)}%
                          </div>
                          <div className="text-[10px] text-outline">
                            {pred.estimatedRemainingM2 !== null
                              ? `~${fmt(pred.estimatedRemainingM2, 0)} m² left`
                              : "Insufficient wear"}
                          </div>
                        </td>
                        <td className="px-4 py-2.5 text-outline text-[11px]">
                          {fmtDate(w.first_use_at)} → {fmtDate(w.last_use_at)}
                        </td>
                        <td className="px-4 py-2.5 text-right">
                          <span
                            className={`px-2 py-0.5 rounded text-[10px] font-bold border ${statusBadge}`}
                          >
                            {w.wire_status ?? "ACTIVE"}
                          </span>
                        </td>
                        {canManage && (
                          <td className="px-4 py-2.5 text-right">
                            {rawWire ? <WireInlineEditForm wire={rawWire} /> : "—"}
                          </td>
                        )}
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </main>
  );
}
