import Link from "next/link";
import { getCurrentProfile } from "@/lib/auth";
import { createUserServerClient } from "@/lib/supabase/server";
import NewOperationDrawer from "./NewOperationDrawer";
import { PageHeroBanner } from "../components/PageHeroBanner";
import { getDashboardLocale } from "@/lib/i18n/server";
import { createL } from "@/lib/i18n";
import type { ExplorerFilters, ExplorerSort } from "@/lib/operations-explorer";
import { OperationsExplorer } from "./components/OperationsExplorer";

export const metadata = {
  title: "Operations & Cut Tracking | WireCut OS",
  description:
    "Interactive operations explorer with smart cards, stone/wire grouping, instant quick-inspect drawer, and side-by-side comparison",
};

interface OperationsPageProps {
  searchParams: Promise<{
    page?: string;
    q?: string;
    stone?: string;
    wire?: string;
    operator?: string;
    status?: string;
    groove?: string;
    sort?: string;
    range?: string;
    machine?: string;
  }>;
}

const VALID_SORTS = new Set<ExplorerSort>([
  "id_desc",
  "started_asc",
  "area_desc",
  "rate_desc",
  "hours_desc",
  "wire_eff_asc",
]);

export default async function OperationsPage({
  searchParams,
}: OperationsPageProps) {
  const params = await searchParams;
  const [profile, supabase, locale] = await Promise.all([
    getCurrentProfile(),
    createUserServerClient(),
    getDashboardLocale(),
  ]);
  const l = createL(locale);
  const canCreateOp =
    profile?.role === "admin" ||
    profile?.role === "supervisor" ||
    profile?.role === "operator";

  const [opsRes, stonesRes, wiresRes, shiftsRes] = await Promise.all([
    supabase
      .from("operation_kpis")
      .select("*")
      .order("started_at", { ascending: false, nullsFirst: false })
      .order("operation_id", { ascending: false })
      .limit(2000),
    supabase.from("stones").select("name").order("name", { ascending: true }).limit(500),
    supabase.from("wires").select("serial").order("serial", { ascending: true }).limit(500),
    supabase
      .from("operation_operator_shifts")
      .select("operation_id, operator_name")
      .limit(5000),
  ]);

  const operations = opsRes.data ?? [];
  const nextSuggestedOpId =
    operations.reduce((maxId, o) => Math.max(maxId, o.operation_id ?? 0), 0) + 1;

  const operatorShiftMap: Record<number, string[]> = {};
  for (const row of shiftsRes.data ?? []) {
    if (typeof row.operation_id !== "number" || !row.operator_name) continue;
    const list = operatorShiftMap[row.operation_id] ?? [];
    list.push(row.operator_name);
    operatorShiftMap[row.operation_id] = list;
  }

  const initialSort: ExplorerSort =
    params.sort && VALID_SORTS.has(params.sort as ExplorerSort)
      ? (params.sort as ExplorerSort)
      : "id_desc";

  const initialFilters: Partial<ExplorerFilters> = {
    q: params.q ?? "",
    stone: params.stone ?? "all",
    wire: params.wire ?? "all",
    operator: params.operator ?? "all",
    status: params.status ?? "all",
    groove: params.groove ?? "all",
    sort: initialSort,
    range: params.range ?? "all",
    machine: params.machine ?? "all",
  };

  const stoneOptions = (stonesRes.data ?? []).map((s) => s.name);
  const wireOptions = (wiresRes.data ?? []).map((w) => w.serial);

  return (
    <main className="p-space-lg space-y-space-lg max-w-[1720px] mx-auto w-full">
      <PageHeroBanner
        icon="precision_manufacturing"
        sectionTag={l("PRODUCTION", "الإنتاج")}
        title={l("Operations Explorer", "متصفح العمليات وتتبع النشر")}
        badge={
          <span className="px-2.5 py-0.5 rounded-full bg-secondary/15 text-secondary text-[11px] font-semibold">
            {l(`${operations.length} total operations`, `${operations.length} عملية مسجلة`)}
          </span>
        }
        description={l(
          "Instant visual browsing across all cutting runs — group by stone or wire, quick-inspect with ↑/↓ keyboard navigation, and compare runs side by side.",
          "تصفح بصري فوري لجميع عمليات النشر — تجميع حسب الحجر أو السلك، معاينة سريعة بالأسهم ↑/↓ بدون مغادرة الصفحة، ومقارنة العمليات جنباً إلى جنب."
        )}
        actions={
          <>
            <Link
              href="/dashboard/upload"
              className="h-9 px-3 rounded-lg bg-surface-container hover:bg-surface-container-high text-on-surface text-xs font-medium flex items-center gap-1.5 transition-colors border border-outline-variant"
            >
              <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                upload_file
              </span>
              {l("Import CSV", "استيراد CSV")}
            </Link>
            {canCreateOp && (
              <NewOperationDrawer
                nextSuggestedOpId={nextSuggestedOpId}
                stoneOptions={stoneOptions}
                wireOptions={wireOptions}
              />
            )}
          </>
        }
      />

      <OperationsExplorer
        operations={operations}
        stoneOptions={stoneOptions}
        wireOptions={wireOptions}
        operatorShiftMap={operatorShiftMap}
        initialFilters={initialFilters}
      />
    </main>
  );
}
