import { redirect } from "next/navigation";
import { createUserServerClient } from "@/lib/supabase/server";
import { getDashboardLocale } from "@/lib/i18n/server";
import { createL } from "@/lib/i18n";
import { getPlatformConfig } from "@/lib/platform-config-server";
import { fmt } from "@/lib/kpi";
import { PageHeroBanner } from "../components/PageHeroBanner";
import {
  SlabsRegistryClient,
  type SlabCostKpiRow,
} from "./SlabsRegistryClient";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "QR Slab Registry | WireCut OS",
  description:
    "Individual QR-serialized marble slab registry with net dimensions, grade, current stage, accumulated cost per m², and printable QR labels",
};

interface UntypedSelectQuery {
  select: (cols: string) => {
    order: (col: string, opts?: { ascending?: boolean }) => {
      limit: (n: number) => Promise<{
        data: unknown[] | null;
        error: { message: string } | null;
      }>;
    };
  };
}

export default async function SlabsRegistryPage() {
  const [supabase, config, locale] = await Promise.all([
    createUserServerClient(),
    getPlatformConfig(),
    getDashboardLocale(),
  ]);

  if (!config.feature_flags.modules.slab_qr_registry) {
    redirect("/dashboard");
  }

  const l = createL(locale);

  const db = supabase as unknown as {
    from: (table: string) => UntypedSelectQuery;
  };

  const { data, error } = await db
    .from("slab_cost_kpis")
    .select("*")
    .order("slab_id", { ascending: false })
    .limit(300);

  if (error) {
    console.error("[slabs] slab_cost_kpis query failed:", error.message);
  }

  const slabs: SlabCostKpiRow[] = (
    (data ?? []) as Array<Record<string, unknown>>
  ).map((row) => ({
    slab_id: Number(row.slab_id),
    slab_code: String(row.slab_code ?? ""),
    bundle_id: Number(row.bundle_id ?? 0),
    bundle_code: String(row.bundle_code ?? ""),
    slab_index: Number(row.slab_index ?? 0),
    stone_id: row.stone_id != null ? Number(row.stone_id) : null,
    stone_name: String(row.stone_name ?? ""),
    net_length_mm:
      row.net_length_mm != null ? Number(row.net_length_mm) : null,
    net_width_mm: row.net_width_mm != null ? Number(row.net_width_mm) : null,
    thickness_mm: row.thickness_mm != null ? Number(row.thickness_mm) : null,
    net_area_m2: row.net_area_m2 != null ? Number(row.net_area_m2) : null,
    grade: String(row.grade ?? "A"),
    current_stage: String(row.current_stage ?? "raw_sawn"),
    status: String(row.status ?? "in_stock"),
    total_accumulated_cost:
      row.total_accumulated_cost != null
        ? Number(row.total_accumulated_cost)
        : null,
    effective_cost_per_m2:
      row.effective_cost_per_m2 != null
        ? Number(row.effective_cost_per_m2)
        : null,
  }));

  const totalAreaM2 = slabs.reduce(
    (sum, s) => sum + (s.net_area_m2 ?? 0),
    0
  );

  return (
    <div className="p-space-lg space-y-space-lg max-w-[1720px] mx-auto w-full">
      <PageHeroBanner
        icon="qr_code_2"
        sectionTag={l("QR TRACEABILITY", "تتبع الألواح بالباركود QR")}
        title={l("QR Slab Registry", "سجل ألواح QR")}
        badge={
          <div className="flex items-center gap-2 flex-wrap">
            <span className="px-2.5 py-0.5 rounded-full bg-secondary/15 text-secondary font-label-sm text-[10px] tracking-wider uppercase font-bold">
              {slabs.length} {l("SLABS", "لوح")} · {fmt(totalAreaM2, 1, "m²")}
            </span>
            {slabs.length === 0 && (
              <span className="px-2.5 py-0.5 rounded-full bg-amber-500/15 text-amber-400 border border-amber-500/30 font-label-sm text-[10px] tracking-wider uppercase font-bold">
                {l("IN IMPLEMENTATION", "قيد التطبيق")}
              </span>
            )}
          </div>
        }
        description={l(
          "Inspect individual serialized slabs with net trimmed dimensions, quality grade, current production stage, cumulative cost/m², and printable QR labels.",
          "استعراض الألواح المرقّمة بالأبعاد الصافية، درجة الجودة، مرحلة الإنتاج الحالية، التكلفة التراكمية للمتر المربع، وطباعة ملصقات QR."
        )}
      />

      <SlabsRegistryClient
        slabs={slabs}
        loc={config.localization_config}
      />
    </div>
  );
}
