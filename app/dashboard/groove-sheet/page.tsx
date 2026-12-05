import { getCurrentProfile } from "@/lib/auth";
import { createUserServerClient } from "@/lib/supabase/server";
import { getDashboardLocale } from "@/lib/i18n/server";
import { createL } from "@/lib/i18n";
import { PageHeroBanner } from "../components/PageHeroBanner";
import {
  DEMO_DRUM_SERIAL,
  DEMO_GROOVE_SHEET_TAG,
  formatOperationSlabsAndStones,
  type GrooveSheetSetInfo,
} from "@/lib/groove-sheet";
import GrooveSheetClient, {
  type SheetDrumInfo,
  type SheetMachineOption,
  type SheetOperationRow,
} from "./GrooveSheetClient";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Operator Roller Groove Sheet | WireCut OS",
  description:
    "Digital shop-floor roller groove tracking sheet for operators — mark grooves used, lock worn grooves in blue, and log slabs & block types per cut",
};

interface GrooveSheetPageProps {
  searchParams: Promise<{
    machine?: string;
    limit?: string;
  }>;
}

export default async function GrooveSheetPage({
  searchParams,
}: GrooveSheetPageProps) {
  const sp = await searchParams;
  const parsedLimit = sp.limit ? Number.parseInt(sp.limit, 10) : 40;
  const rowLimit =
    Number.isFinite(parsedLimit) && parsedLimit > 0 && parsedLimit <= 500
      ? parsedLimit
      : 40;

  const [profile, supabase, locale] = await Promise.all([
    getCurrentProfile(),
    createUserServerClient(),
    getDashboardLocale(),
  ]);
  const l = createL(locale);

  const userRole = profile?.role ?? "viewer";
  const canEdit =
    userRole === "admin" || userRole === "supervisor" || userRole === "operator";

  const [machinesRes, drumsRes, stonesRes, maxOpRes, demoCheckRes] = await Promise.all([
    supabase
      .from("machines")
      .select("code, name, is_default, status")
      .neq("status", "retired")
      .order("is_default", { ascending: false })
      .order("code", { ascending: true }),
    supabase
      .from("roller_drums")
      .select(
        "id, serial, name, roller_position, initial_diameter_mm, current_diameter_mm, min_diameter_mm, groove_sets_count, mounted_machine_code, status, drawing_no, slot_pitch_mm, total_grooves, set_pieces_count"
      )
      .eq("status", "mounted")
      .order("mounted_at", { ascending: false }),
    supabase.from("stones").select("name").order("name", { ascending: true }),
    supabase
      .from("operations")
      .select("id")
      .order("id", { ascending: false })
      .limit(1)
      .maybeSingle(),
    supabase
      .from("operation_details")
      .select("operation_id")
      .ilike("notes", `%${DEMO_GROOVE_SHEET_TAG}%`)
      .limit(1),
  ]);

  const hasDemoData =
    (demoCheckRes.data?.length ?? 0) > 0 ||
    (drumsRes.data ?? []).some((d) => d.serial === DEMO_DRUM_SERIAL);

  const machines: SheetMachineOption[] = (machinesRes.data ?? []).map((m) => ({
    code: m.code,
    name: m.name,
  }));

  const requestedMachine = sp.machine?.trim() ?? "";
  const selectedMachineCode =
    machines.find((m) => m.code === requestedMachine)?.code ??
    machines[0]?.code ??
    "MWS-01";

  const mountedDrumsForMachine = (drumsRes.data ?? []).filter(
    (d) => d.mounted_machine_code === selectedMachineCode
  );
  const primaryDrumRow =
    mountedDrumsForMachine.find((d) => d.roller_position === "main_set") ??
    mountedDrumsForMachine[0] ??
    null;

  const drum: SheetDrumInfo | null = primaryDrumRow
    ? {
        id: primaryDrumRow.id,
        serial: primaryDrumRow.serial,
        name: primaryDrumRow.name,
        initial_diameter_mm: primaryDrumRow.initial_diameter_mm,
        current_diameter_mm: primaryDrumRow.current_diameter_mm,
        min_diameter_mm: primaryDrumRow.min_diameter_mm,
        groove_sets_count: primaryDrumRow.groove_sets_count,
        drawing_no: primaryDrumRow.drawing_no,
        slot_pitch_mm: primaryDrumRow.slot_pitch_mm,
        total_grooves: primaryDrumRow.total_grooves,
        set_pieces_count: primaryDrumRow.set_pieces_count,
      }
    : null;

  const [setsRes, opsRes] = await Promise.all([
    drum
      ? supabase
          .from("roller_groove_set_kpis")
          .select(
            "groove_set_id, groove_set, status, current_uses, max_uses, worn_at_operation_id, worn_at, worn_by, notes"
          )
          .eq("drum_id", drum.id)
          .order("groove_set", { ascending: true })
      : Promise.resolve({ data: [], error: null }),
    supabase
      .from("operations")
      .select("id, started_at, status")
      .eq("machine_code", selectedMachineCode)
      .order("id", { ascending: false })
      .limit(rowLimit),
  ]);

  const grooveSets: GrooveSheetSetInfo[] = (setsRes.data ?? [])
    .filter(
      (s): s is typeof s & { groove_set_id: number; groove_set: number } =>
        s.groove_set_id !== null && s.groove_set !== null
    )
    .map((s) => ({
      id: s.groove_set_id,
      groove_set: s.groove_set,
      status: s.status ?? "active",
      current_uses: s.current_uses ?? 0,
      max_uses: s.max_uses ?? 30,
      worn_at_operation_id: s.worn_at_operation_id ?? null,
      worn_at: s.worn_at ?? null,
      worn_by: s.worn_by ?? null,
      notes: s.notes ?? null,
    }));

  // Sort ascending by Cut # so the sheet reads top-to-bottom like the paper sheet
  const rawOps = [...(opsRes.data ?? [])].sort((a, b) => a.id - b.id);
  const opIds = rawOps.map((o) => o.id);

  const [detailsRes, opStonesRes] =
    opIds.length > 0
      ? await Promise.all([
          supabase
            .from("operation_details")
            .select("operation_id, groove_set, notes")
            .in("operation_id", opIds),
          supabase
            .from("operation_stones")
            .select("operation_id, stone_name, slabs")
            .in("operation_id", opIds)
            .order("id", { ascending: true }),
        ])
      : [
          { data: [], error: null },
          { data: [], error: null },
        ];

  const detailsByOp = new Map<
    number,
    { groove_set: number | null; notes: string | null }
  >();
  for (const d of detailsRes.data ?? []) {
    detailsByOp.set(d.operation_id, {
      groove_set: d.groove_set,
      notes: d.notes,
    });
  }

  const stonesByOp = new Map<
    number,
    Array<{ stone_name: string; slabs: number | null }>
  >();
  for (const st of opStonesRes.data ?? []) {
    const list = stonesByOp.get(st.operation_id) ?? [];
    list.push({ stone_name: st.stone_name, slabs: st.slabs });
    stonesByOp.set(st.operation_id, list);
  }

  const operations: SheetOperationRow[] = rawOps.map((o) => {
    const det = detailsByOp.get(o.id);
    const { slabsLabel, stonesLabel } = formatOperationSlabsAndStones(
      stonesByOp.get(o.id) ?? []
    );
    return {
      operation_id: o.id,
      started_at: o.started_at,
      status: o.status,
      groove_set: det?.groove_set ?? null,
      slabs_label: slabsLabel,
      stones_label: stonesLabel,
      notes:
        det?.notes && det.notes.includes(DEMO_GROOVE_SHEET_TAG)
          ? l("Demo", "تجريبي")
          : (det?.notes ?? null),
    };
  });

  const stoneOptions = (stonesRes.data ?? []).map((s) => s.name);
  const nextSuggestedOpId = (maxOpRes.data?.id ?? 0) + 1;

  return (
    <div className="p-space-lg space-y-space-md max-w-[1720px] mx-auto w-full print:p-2">
      <div className="print:hidden">
        <PageHeroBanner
          icon="grid_on"
          sectionTag={l("OPERATOR PORTAL · ROLLER LOG", "بوابة المشغل · سجل الرولر")}
          title={l("Operator Roller Groove Sheet", "ورقة سجل جروف الرولر للمشغلين")}
          description={l(
            "Digital replacement for the machine-side paper groove sheet. Tap a cell to mark the active groove (✓), lock worn grooves with a continuous blue line, and review slabs & block types synchronized with Operations.",
            "البديل الرقمي لورقة سجل الجروف المعلّقة عند الماكينة. اضغط على الخلية لوضع علامة صح (✓) على الجروف المستخدم، وعلّم الجروف اللي يبوظ بالخط الأزرق الممتد لآخر الجدول، مع ربط تلقائي بعدد الطاولات ونوع البلوك من العمليات."
          )}
        />
      </div>

      <GrooveSheetClient
        machines={machines}
        selectedMachineCode={selectedMachineCode}
        drum={drum}
        grooveSets={grooveSets}
        operations={operations}
        stoneOptions={stoneOptions}
        nextSuggestedOpId={nextSuggestedOpId}
        userRole={userRole}
        canEdit={canEdit}
        rowLimit={rowLimit}
        hasDemoData={hasDemoData}
      />
    </div>
  );
}
