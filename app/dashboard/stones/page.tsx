import Link from "next/link";
import { getCurrentProfile } from "@/lib/auth";
import { createUserServerClient } from "@/lib/supabase/server";
import { fmt, fmtInt, type StoneKpiRow } from "@/lib/kpi";
import { addStoneAliasAction, createStoneAction } from "./actions";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Stones & Raw Blocks Analytics | WireCut OS",
  description:
    "Marble & granite catalog, stone hardness indices, cutting speed (m²/h), and block yield analytics",
};

export default async function StonesPage() {
  const [profile, supabase] = await Promise.all([
    getCurrentProfile(),
    createUserServerClient(),
  ]);

  const canManage =
    profile?.role === "admin" || profile?.role === "supervisor";

  const [stoneKpisRes, stonesTableRes, settingsRes] = await Promise.all([
    supabase
      .from("stone_kpis")
      .select("*")
      .order("total_area_m2", { ascending: false }),
    supabase.from("stones").select("*").order("name", { ascending: true }),
    supabase.from("settings").select("slab_factor").maybeSingle(),
  ]);

  const stones = (stoneKpisRes.data ?? []) as StoneKpiRow[];
  const rawStones = stonesTableRes.data ?? [];
  const slabFactor = settingsRes.data?.slab_factor ?? 53;

  const stoneMetaMap = new Map<
    number,
    { aliases: string[]; hardness: number | null }
  >();
  for (const rs of rawStones) {
    stoneMetaMap.set(rs.id, {
      aliases: rs.aliases ?? [],
      hardness: rs.hardness,
    });
  }

  const totalArea = stones.reduce((acc, s) => acc + (s.total_area_m2 ?? 0), 0);
  const totalSlabs = stones.reduce((acc, s) => acc + (s.total_slabs ?? 0), 0);
  const totalHours = stones.reduce(
    (acc, s) => acc + (s.allocated_hours ?? 0),
    0
  );

  const fleetMeanRate =
    totalArea > 0 && totalHours > 0 ? totalArea / totalHours : null;

  const stonesWithWire = stones.filter(
    (s) => s.line_per_m2 !== null && s.line_per_m2 > 0
  );
  const fleetMeanWirePerM2 =
    stonesWithWire.length > 0
      ? stonesWithWire.reduce((acc, s) => acc + (s.line_per_m2 ?? 0), 0) /
        stonesWithWire.length
      : null;

  return (
    <div className="p-space-lg space-y-space-lg max-w-[1720px] mx-auto w-full">
      {/* Header Banner */}
      <div className="bg-surface-container-low rounded-xl p-space-md flex flex-wrap items-center justify-between gap-space-md border border-outline-variant/60">
        <div className="flex items-center gap-space-md min-w-0">
          <div className="w-10 h-10 rounded-lg bg-surface-container-highest flex items-center justify-center shrink-0 text-secondary">
            <span className="material-symbols-outlined text-[24px]">
              view_in_ar
            </span>
          </div>
          <div>
            <div className="flex items-center gap-space-sm flex-wrap">
              <h1 className="font-headline-md text-headline-md text-on-surface tracking-tight font-semibold">
                Stones &amp; Raw Marble Blocks Catalog
              </h1>
              <span className="px-2 py-0.5 rounded-full bg-secondary/15 text-secondary font-label-sm text-[10px] tracking-wider uppercase font-bold">
                {stones.length} REGISTERED VARIETIES
              </span>
            </div>
            <p className="font-body-sm text-body-sm text-outline mt-0.5">
              Production yield, Mohs hardness classification, pro-rata cutting speed (m²/h), and diamond wire consumption index from <code className="font-mono">stone_kpis</code>.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-space-sm">
          <a
            href="/api/export?dataset=stones"
            className="px-space-sm py-1.5 rounded bg-surface-container hover:bg-surface-container-high text-on-surface font-label-sm text-label-sm uppercase flex items-center gap-1.5 border border-outline-variant/40 transition-colors"
          >
            <span className="material-symbols-outlined text-[15px]">
              file_download
            </span>
            Export Stone KPIs
          </a>
        </div>
      </div>

      {/* Top Metric Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-space-sm">
        <div className="bg-surface-container rounded-lg p-space-sm border border-outline-variant/60 flex flex-col justify-between">
          <span className="font-label-sm text-[10px] uppercase text-outline">
            Total Marble Cut (stone_kpis)
          </span>
          <div className="font-data-display text-data-display text-secondary font-bold mt-1">
            {fmt(totalArea, 1)}{" "}
            <span className="text-[14px] font-normal text-on-surface-variant">
              m²
            </span>
          </div>
          <span className="font-mono text-[11px] text-tertiary mt-1">
            {fmtInt(totalSlabs)} Verified Slabs Cut
          </span>
        </div>

        <div className="bg-surface-container rounded-lg p-space-sm border border-outline-variant/60 flex flex-col justify-between">
          <span className="font-label-sm text-[10px] uppercase text-outline">
            Fleet Mean Cutting Speed
          </span>
          <div className="font-data-display text-data-display text-on-surface font-bold mt-1">
            {fmt(fleetMeanRate, 2)}{" "}
            <span className="text-[14px] font-normal text-on-surface-variant">
              m²/h
            </span>
          </div>
          <span className="font-mono text-[11px] text-outline mt-1">
            {fmt(totalHours, 1, "h")} Allocated Cutting Time
          </span>
        </div>

        <div className="bg-surface-container rounded-lg p-space-sm border border-outline-variant/60 flex flex-col justify-between">
          <span className="font-label-sm text-[10px] uppercase text-outline">
            Diamond Wire Consumption
          </span>
          <div className="font-data-display text-data-display text-tertiary font-bold mt-1">
            {fmt(fleetMeanWirePerM2, 2)}{" "}
            <span className="text-[14px] font-normal text-on-surface-variant">
              m/m²
            </span>
          </div>
          <span className="font-mono text-[11px] text-tertiary mt-1">
            Pro-rata across recipe-logged jobs
          </span>
        </div>

        <div className="bg-surface-container rounded-lg p-space-sm border border-outline-variant/60 flex flex-col justify-between">
          <span className="font-label-sm text-[10px] uppercase text-outline">
            Standard Slicing Pitch (slab_factor)
          </span>
          <div className="font-data-display text-data-display text-primary font-bold mt-1">
            {fmtInt(slabFactor)}{" "}
            <span className="text-[14px] font-normal text-on-surface-variant">
              slabs/m
            </span>
          </div>
          <span className="font-mono text-[11px] text-outline mt-1">
            Configured in settings table
          </span>
        </div>
      </div>

      {/* Stone Alias Manager (Supervisor / Admin) */}
      {canManage && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-space-md">
          <form
            action={addStoneAliasAction}
            className="bg-surface-container rounded-xl p-space-md border border-outline-variant/60 space-y-3"
          >
            <div className="flex items-center justify-between">
              <h2 className="font-headline-sm text-headline-sm text-on-surface font-semibold">
                Add Alias / Update Hardness for Existing Stone
              </h2>
              <span className="font-mono text-[10px] uppercase text-secondary bg-secondary/10 px-2 py-0.5 rounded">
                Alias Normalizer
              </span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-4 gap-2 font-mono text-xs">
              <select
                name="stoneId"
                required
                className="sm:col-span-2 bg-surface-container-lowest border border-outline-variant rounded px-2.5 py-1.5 text-on-surface"
              >
                {rawStones.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name} (H:{s.hardness ?? "—"})
                  </option>
                ))}
              </select>
              <input
                type="text"
                name="alias"
                required
                placeholder="New spelling alias (e.g. volks)"
                className="bg-surface-container-lowest border border-outline-variant rounded px-2.5 py-1.5 text-on-surface"
              />
              <div className="flex gap-1.5">
                <input
                  type="number"
                  name="hardness"
                  min={1}
                  max={10}
                  placeholder="H (1-10)"
                  className="w-20 bg-surface-container-lowest border border-outline-variant rounded px-2 py-1.5 text-on-surface"
                />
                <button
                  type="submit"
                  className="flex-1 bg-secondary text-on-secondary rounded px-3 py-1.5 font-semibold uppercase hover:bg-secondary-fixed transition-colors"
                >
                  Save
                </button>
              </div>
            </div>
          </form>

          <form
            action={createStoneAction}
            className="bg-surface-container rounded-xl p-space-md border border-outline-variant/60 space-y-3"
          >
            <div className="flex items-center justify-between">
              <h2 className="font-headline-sm text-headline-sm text-on-surface font-semibold">
                Register New Canonical Stone Variety
              </h2>
              <span className="font-mono text-[10px] uppercase text-tertiary bg-tertiary/10 px-2 py-0.5 rounded">
                Master Catalog
              </span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-4 gap-2 font-mono text-xs">
              <input
                type="text"
                name="name"
                required
                placeholder="Canonical Stone Name"
                className="bg-surface-container-lowest border border-outline-variant rounded px-2.5 py-1.5 text-on-surface"
              />
              <input
                type="text"
                name="aliases"
                placeholder="Comma-separated aliases"
                className="sm:col-span-2 bg-surface-container-lowest border border-outline-variant rounded px-2.5 py-1.5 text-on-surface"
              />
              <div className="flex gap-1.5">
                <input
                  type="number"
                  name="hardness"
                  min={1}
                  max={10}
                  defaultValue={5}
                  className="w-16 bg-surface-container-lowest border border-outline-variant rounded px-2 py-1.5 text-on-surface"
                />
                <button
                  type="submit"
                  className="flex-1 bg-primary text-on-primary rounded px-3 py-1.5 font-semibold uppercase hover:bg-primary-fixed transition-colors"
                >
                  Create
                </button>
              </div>
            </div>
          </form>
        </div>
      )}

      {/* Stone Performance Table */}
      <div className="bg-surface-container rounded-xl p-space-md border border-outline-variant/60 space-y-space-md">
        <div className="flex items-center justify-between pb-1 flex-wrap gap-2">
          <h2 className="font-headline-sm text-headline-sm text-on-surface font-semibold">
            Stone Performance Metrics (stone_kpis SQL View)
          </h2>
          <span className="font-mono text-[11px] text-outline">
            Hours &amp; wire consumption allocated pro-rata by area share inside each multi-block operation
          </span>
        </div>

        <div className="overflow-x-auto rounded-lg bg-surface-container-lowest">
          <table className="w-full text-left border-collapse text-body-sm">
            <thead>
              <tr className="bg-surface-container-low text-outline font-label-sm text-[11px] uppercase tracking-wider h-9">
                <th className="px-4 py-2">Stone Variety</th>
                <th className="px-4 py-2">Recognized Aliases</th>
                <th className="px-4 py-2 text-center">Hardness</th>
                <th className="px-4 py-2 text-center">Ops Count</th>
                <th className="px-4 py-2 text-right">Slabs Cut</th>
                <th className="px-4 py-2 text-right">Total Area (m²)</th>
                <th className="px-4 py-2 text-right">Allocated Hours</th>
                <th className="px-4 py-2 text-right">Avg Speed (m²/h)</th>
                <th className="px-4 py-2 text-right">Wire Wear (m/m²)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-surface-container-high/40 font-mono text-[12px]">
              {stones.map((stone) => {
                const meta = stoneMetaMap.get(stone.stone_id ?? 0);
                const h = meta?.hardness ?? 5;
                return (
                  <tr
                    key={stone.stone_id}
                    className="hover:bg-surface-container-high/40 transition-colors"
                  >
                    <td className="px-4 py-2.5 text-on-surface font-sans font-semibold">
                      <Link
                        href={`/dashboard/operations?stone=${encodeURIComponent(
                          stone.stone_name ?? ""
                        )}`}
                        className="text-secondary hover:underline"
                      >
                        {stone.stone_name}
                      </Link>
                    </td>
                    <td className="px-4 py-2.5 text-outline font-sans text-[11px] max-w-xs truncate">
                      {(meta?.aliases ?? []).join(", ") || "—"}
                    </td>
                    <td className="px-4 py-2.5 text-center font-bold">
                      <span
                        className={`px-2 py-0.5 rounded ${
                          h >= 8
                            ? "text-error bg-error/10"
                            : h >= 6
                            ? "text-warning bg-warning/10"
                            : "text-tertiary bg-tertiary/10"
                        }`}
                      >
                        H:{meta?.hardness ?? "—"}
                      </span>
                    </td>
                    <td className="px-4 py-2.5 text-center text-on-surface font-semibold">
                      {fmtInt(stone.operations_count)}
                    </td>
                    <td className="px-4 py-2.5 text-right text-on-surface">
                      {fmtInt(stone.total_slabs)}
                    </td>
                    <td className="px-4 py-2.5 text-right text-secondary font-bold">
                      {fmt(stone.total_area_m2, 2, "m²")}
                    </td>
                    <td className="px-4 py-2.5 text-right text-outline">
                      {fmt(stone.allocated_hours, 2, "h")}
                    </td>
                    <td className="px-4 py-2.5 text-right text-on-surface font-semibold">
                      {fmt(stone.speed_m2_h, 2)}
                    </td>
                    <td className="px-4 py-2.5 text-right text-tertiary font-semibold">
                      {fmt(stone.line_per_m2, 2)}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
